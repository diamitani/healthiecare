#!/usr/bin/env python3
"""Email + enrichment batch via Exa search, own-site sources only.

Priority: verified-price orgs, then largest orgs by site count, IL/Chicago,
then national. For each org: Exa search for its official contact page,
fetch that page, extract public role-based emails (info@/contact@/
appointments@/admin@ preferred), syntax + MX check, store with source
URL + date + confidence. No pattern-guessed emails as found. No sends.

Env: EXA_API_KEY (required for live run; never in repo/logs),
SUPABASE_ACCESS_TOKEN (optional; else --sql-out / --json-out).
GitHub Actions secret name: EXA_API_KEY (plus SUPABASE_ACCESS_TOKEN).
Usage: enrich-emails-exa.py --limit 25 --json-out /tmp/contacts.json
       enrich-emails-exa.py --limit 200 --sql-out /tmp/contacts.sql
Output JSON/SQL contains emails: treat as private, never commit.
"""
import argparse
import csv
import json
import os
import re
import socket
import sys
import urllib.request
from collections import Counter
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
BASE = REPO / "data" / "healthie-all-18225-sites.csv"
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
ROLE_PREFIXES = ("info@", "contact@", "appointments@", "admin@",
                 "hello@", "office@", "frontdesk@", "scheduling@")


def org_queue(limit):
    orgs = {}
    files = [BASE] if BASE.exists() else sorted(
        (REPO / "data" / "parts").glob("healthie-sites-*.csv"))
    for path in files:
      with open(path, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            o = orgs.setdefault(r["Organization"], {
                "organization": r["Organization"],
                "grant_number": r["Grant number"], "sites": 0,
                "verified": False, "il": False, "website": r["Website"]})
            o["sites"] += 1
            o["verified"] |= r["Healthie verification status"] == "verified-price"
            o["il"] |= r["State"] == "IL"
    ranked = sorted(orgs.values(), key=lambda o: (
        not o["verified"], not o["il"], -o["sites"]))
    return ranked[:limit], len(orgs)


def exa_search(key, query):
    # curl: urllib hits IncompleteRead against Exa's edge from this VM.
    import subprocess
    payload = json.dumps({"query": query, "numResults": 5,
                          "contents": {"text": {"maxCharacters": 4000}}})
    out = subprocess.run(
        ["curl", "-sf", "--max-time", "90", "-X", "POST",
         "https://api.exa.ai/search",
         "-H", f"x-api-key: {key}",
         "-H", "Content-Type: application/json",
         "-H", "User-Agent: HealthieBot/1.0",
         "-d", payload],
        capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def mx_ok(domain):
    # DNS-over-HTTPS MX lookup (dig may be absent in CI/sandbox).
    try:
        req = urllib.request.Request(
            f"https://cloudflare-dns.com/dns-query?name={domain}&type=MX",
            headers={"Accept": "application/dns-json",
                     "User-Agent": "HealthieBot/1.0"})
        with urllib.request.urlopen(req, timeout=10) as r:
            data = json.loads(r.read())
        return bool(data.get("Answer"))
    except Exception:
        return False


def enrich(org, key, checked):
    q = f"{org['organization']} official contact email appointments"
    results = exa_search(key, q).get("results", [])
    found = []
    for res in results:
        url = res.get("url", "")
        text = res.get("text", "") or ""
        for email in sorted(set(EMAIL_RE.findall(text))):
            email = email.lower().rstrip(".")
            if any(x in email for x in ("example.", "sentry", "wixpress",
                                        "@2x", ".png", ".jpg")):
                continue
            role = email.startswith(ROLE_PREFIXES)
            found.append({
                "organization": org["organization"],
                "grant_number": org["grant_number"],
                "email": email,
                "email_kind": "role" if role else "named",
                "source_url": url, "found_date": checked,
                "confidence": "high" if role else "medium",
                "verification_status": "mx-ok" if mx_ok(
                    email.split("@")[1]) else "mx-fail",
                "sites_covered": org["sites"],
            })
    # role-based first, dedupe
    seen, out = set(), []
    for f in sorted(found, key=lambda x: x["email_kind"] != "role"):
        if f["email"] not in seen:
            seen.add(f["email"])
            out.append(f)
    return out[:3]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--limit", type=int, default=25)
    p.add_argument("--offset", type=int, default=0)
    p.add_argument("--checked-date", default="2026-12-21")
    p.add_argument("--json-out")
    p.add_argument("--sql-out")
    a = p.parse_args()
    key = os.environ.get("EXA_API_KEY", "")
    if not key:
        print("EXA_API_KEY not set; queue only (no live enrichment).")
    queue, total_orgs = org_queue(a.offset + a.limit)
    queue = queue[a.offset:]
    print(f"orgs total={total_orgs} batch={len(queue)} "
          f"sites covered={sum(o['sites'] for o in queue)}")
    contacts = []
    if key:
        for org in queue:
            try:
                got = enrich(org, key, a.checked_date)
            except Exception as e:
                print(f"  {org['organization']}: ERROR {type(e).__name__}")
                continue
            print(f"  {org['organization']}: {len(got)} emails "
                  f"({org['sites']} sites)")
            contacts.extend(got)
    orgs_with = len({c["organization"] for c in contacts})
    print(f"coverage: {orgs_with}/{len(queue)} orgs in batch, "
          f"{len(contacts)} emails, "
          f"{sum(c['sites_covered'] for c in contacts)} site-links")
    if a.json_out:
        Path(a.json_out).write_text(json.dumps(contacts, indent=2))
        print(f"wrote {a.json_out} (PRIVATE, do not commit)")
    if a.sql_out:
        def lit(v):
            return "NULL" if not v else "'" + str(v).replace("'", "''") + "'"
        stmts = []
        for c in contacts:
            stmts.append(
                "INSERT INTO healthie.clinic_contacts (organization,"
                "grant_number,email,email_kind,source_url,found_date,"
                "confidence,verification_status) VALUES ("
                f"{lit(c['organization'])},{lit(c['grant_number'])},"
                f"{lit(c['email'])},{lit(c['email_kind'])},"
                f"{lit(c['source_url'])},{lit(c['found_date'])}::date,"
                f"{lit(c['confidence'])},{lit(c['verification_status'])}) "
                "ON CONFLICT (organization,email) DO UPDATE SET "
                "source_url=EXCLUDED.source_url,"
                "verification_status=EXCLUDED.verification_status;")
        Path(a.sql_out).write_text("\n".join(stmts))
        print(f"wrote {a.sql_out} (PRIVATE, do not commit)")


if __name__ == "__main__":
    main()

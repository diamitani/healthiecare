"""Shared ingest library for Healthie directory sources.

Each source script fetches its official bulk file/API, normalizes rows to
the directory_listings shape, dedupes against the HRSA base
(data/parts/healthie-sites-*.csv, or local data/healthie-all-18225-sites.csv), writes data/directories/<key>.csv,
and upserts into master Supabase healthie.directory_listings.

Guardrails: prices only with source+checked date (fee_note is sourced
text only), "free" only when the source says free, no invented listings,
every row carries source_directory, source_url, checked_date,
platform_key='healthie'.

Modes (env/flags handled by runner): --dry-run counts only;
--sql-out DIR writes batched SQL; default POSTs to Supabase Management
API with SUPABASE_ACCESS_TOKEN from env (never printed, never in repo).
"""
import csv
import hashlib
import json
import os
import re
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
BASE_CSV = REPO / "data" / "healthie-all-18225-sites.csv"
OUT_DIR = REPO / "data" / "directories"
REGISTRY = REPO / "data" / "directories-registry.json"
DEFAULT_REF = "zuhacughnenhongixfre"
BATCH = 400
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
      "AppleWebKit/537.36 Chrome/120 Safari/537.36")

FIELDS = ["source_key", "source_directory", "platform_key", "name",
          "organization", "address", "city", "state", "zip", "county",
          "phone", "website", "lat", "lng", "services", "eligibility",
          "fee_note", "source_url", "checked_date", "dedupe_of"]


def fetch(url, timeout=120):
    # curl first: some federal hosts (data.hrsa.gov) 403 urllib's TLS
    # fingerprint while accepting curl with a browser UA.
    import subprocess
    try:
        out = subprocess.run(
            ["curl", "-sfL", "--http1.1", "-A", UA,
             "-H", "Referer: https://data.hrsa.gov/data/download",
             "--max-time", str(timeout), url],
            capture_output=True, check=True)
        if out.stdout:
            return out.stdout
    except Exception:
        pass
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def norm(s):
    return re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip()


def zip5(s):
    m = re.search(r"\d{5}", s or "")
    return m.group(0) if m else ""


def dedupe_keys(name, address, zip_code):
    z = zip5(zip_code)
    keys = set()
    if name and z:
        keys.add(f"name::{norm(name)}::{z}")
    if address and z:
        keys.add(f"addr::{norm(address)}::{z}")
    return keys


def base_index():
    """Map dedupe key -> base clinic identifier (name|zip) for HRSA base."""
    idx = {}
    files = [BASE_CSV] if BASE_CSV.exists() else sorted(
        (REPO / "data" / "parts").glob("healthie-sites-*.csv"))
    for path in files:
      with open(path, encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            ident = f"{row.get('Clinic site','')}|{zip5(row.get('ZIP',''))}"
            for k in dedupe_keys(row.get("Clinic site"), row.get("Address"),
                                 row.get("ZIP")):
                idx.setdefault(k, ident)
            for k in dedupe_keys(row.get("Organization"), None, row.get("ZIP")):
                idx.setdefault(k, ident)
    return idx


def finalize(source_key, rows, checked_date):
    """Attach source_key/platform/dedupe; return (rows, stats)."""
    idx = base_index()
    seen, out, deduped = set(), [], 0
    for r in rows:
        r = dict(r)
        r["source_directory"] = source_key
        r["platform_key"] = "healthie"
        r["checked_date"] = checked_date
        r["zip"] = zip5(r.get("zip"))
        raw = "|".join([source_key, norm(r.get("name")),
                        norm(r.get("address")), r["zip"]])
        r["source_key"] = hashlib.sha256(raw.encode()).hexdigest()
        if r["source_key"] in seen:
            continue
        seen.add(r["source_key"])
        hit = None
        for k in dedupe_keys(r.get("name"), r.get("address"), r["zip"]):
            if k in idx:
                hit = idx[k]
                break
        r["dedupe_of"] = hit or ""
        if hit:
            deduped += 1
        out.append(r)
    stats = {"source_rows": len(rows), "unique_rows": len(out),
             "deduped": deduped, "net_new": len(out) - deduped}
    return out, stats


def write_csv(source_key, rows):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"{source_key}.csv"
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            rr = dict(r)
            rr["services"] = ";".join(r.get("services") or [])
            w.writerow(rr)
    return path


def sql_literal(v):
    if v is None or v == "":
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def upsert_sql(rows):
    stmts = []
    cols = [c for c in FIELDS if c != "services"] + ["services"]
    for i in range(0, len(rows), BATCH):
        vals = []
        for r in rows[i:i + BATCH]:
            parts = []
            for c in cols:
                if c == "services":
                    svcs = r.get("services") or []
                    parts.append("ARRAY[" + ",".join(
                        sql_literal(s) for s in svcs) + "]::text[]"
                        if svcs else "'{}'::text[]")
                elif c in ("lat", "lng"):
                    parts.append(sql_literal(r.get(c)) if r.get(c) not in
                                 (None, "") else "NULL")
                elif c == "checked_date":
                    parts.append(sql_literal(r.get(c)) + "::date")
                else:
                    parts.append(sql_literal(r.get(c)))
            vals.append("(" + ",".join(parts) + ")")
        updates = ",".join(f"{c}=EXCLUDED.{c}" for c in cols
                           if c != "source_key")
        stmts.append(
            f"INSERT INTO healthie.directory_listings ({','.join(cols)}) "
            f"VALUES {','.join(vals)} ON CONFLICT (source_key) "
            f"DO UPDATE SET {updates}, updated_at=NOW();")
    return stmts


def registry_sql(entry):
    cols = ["source_key", "name", "owner", "url", "access_method",
            "license_note", "refresh_cadence", "status", "row_count",
            "net_new_count", "deduped_count", "eligibility_note",
            "blocked_reason", "last_checked", "platform_key"]
    vals = []
    for c in cols:
        v = entry.get(c)
        if c in ("row_count", "net_new_count", "deduped_count"):
            vals.append(str(int(v or 0)))
        elif c == "last_checked":
            vals.append(sql_literal(v) + "::date" if v else "NULL")
        else:
            vals.append(sql_literal(v))
    updates = ",".join(f"{c}=EXCLUDED.{c}" for c in cols if c != "source_key")
    return (f"INSERT INTO healthie.directory_sources ({','.join(cols)}) "
            f"VALUES ({','.join(vals)}) ON CONFLICT (source_key) "
            f"DO UPDATE SET {updates}, updated_at=NOW();")


def post_management(sql, ref=DEFAULT_REF):
    token = os.environ.get("SUPABASE_ACCESS_TOKEN", "")
    if not token:
        raise RuntimeError("SUPABASE_ACCESS_TOKEN not set")
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{ref}/database/query",
        data=json.dumps({"query": sql}).encode(),
        headers={"Authorization": f"Bearer {token}",
                 "Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.status


def run(source_key, entry, rows, checked_date, dry_run=False, sql_out=None):
    rows, stats = finalize(source_key, rows, checked_date)
    path = write_csv(source_key, rows)
    entry = dict(entry)
    entry.update({"source_key": source_key, "status": "ingested",
                  "row_count": stats["unique_rows"],
                  "net_new_count": stats["net_new"],
                  "deduped_count": stats["deduped"],
                  "last_checked": checked_date, "platform_key": "healthie"})
    print(f"{source_key}: {stats} -> {path}")
    if dry_run:
        return entry, stats
    stmts = [registry_sql(entry)] + upsert_sql(rows)
    if sql_out:
        out = Path(sql_out)
        out.mkdir(parents=True, exist_ok=True)
        (out / f"{source_key}.sql").write_text("\n".join(stmts))
        print(f"  wrote {len(stmts)} statements to {out}/{source_key}.sql")
    else:
        for i, s in enumerate(stmts, 1):
            post_management(s)
            print(f"  batch {i}/{len(stmts)} ok")
    return entry, stats

#!/usr/bin/env python3
"""Self-update: fetch latest HRSA sites, regenerate Healthie CSV parts.

Preserves enrichment: verified prices/services, UDS service lines, sources
and checked dates are carried over from the existing CSV (matched by site
identity, then by grant number for organization-level enrichment) and are
NEVER overwritten by the base HRSA refresh. New sites arrive 'unverified'
(or 'uds-services-only' if their grant already has UDS data on file).

Fails loudly (nonzero exit, no files written) on count anomalies: fewer
than 15,000 usable sites, or a swing of more than 5% vs the current CSV.

Usage:
  python3 scripts/refresh-hrsa.py              # fetch + rewrite data/parts
  python3 scripts/refresh-hrsa.py --check      # fetch + report diff only
  python3 scripts/refresh-hrsa.py --source-file data/hrsa-cache.csv
"""

import argparse
import csv
import io
import json
import sys
import urllib.request
from collections import Counter
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
PARTS = REPO / "data" / "parts"
HRSA_URL = ("https://data.hrsa.gov/DataDownload/DD_Files/"
            "Health_Center_Service_Delivery_and_LookAlike_Sites.csv")

HEADERS = [
    "Clinic site", "Organization", "Grant number", "Address", "City",
    "State", "ZIP", "County", "Phone", "Website", "Center type", "Setting",
    "Location type", "Hours per week (HRSA)", "Distance miles",
    "Healthie verification status",
    "Healthie verified services (organization-level)",
    "UDS-reported services (organization-level)", "UDS reporting year",
    "Languages (Healthie-verified)", "Sliding schedule (as posted)",
    "What the fee includes", "What the fee excludes / extra charges",
    "Source(s)", "Source date / effective", "Healthie checked date",
    "Notes / conflicts",
]
ENRICHMENT = HEADERS[15:]  # status + everything enrichment-owned


def site_key(r):
    return (r["Grant number"].strip(), r["Clinic site"].strip().lower(),
            r["Address"].strip().lower(), r["ZIP"].strip()[:5])


def load_existing():
    rows = []
    for part in sorted(PARTS.glob("healthie-sites-*.csv")):
        with open(part, encoding="utf-8-sig", newline="") as f:
            rows.extend(csv.DictReader(f))
    return rows


def map_hrsa(raw_rows):
    out, skipped = [], 0
    for r in raw_rows:
        if (r.get("Site Status Description") or "").strip().lower() not in (
                "active", ""):
            skipped += 1
            continue
        city = (r.get("Site City") or "").strip()
        state = (r.get("Site State Abbreviation") or "").strip()
        address = (r.get("Site Address") or "").strip()
        if not (city and state and address):
            skipped += 1
            continue
        center = (r.get("Health Center Type") or "").strip()
        website = (r.get("Site Web Address") or "").strip()
        if website and not website.startswith("http"):
            website = "https://" + website
        hours = (r.get("Operating Hours per Week") or "").strip()
        try:
            hours = str(int(float(hours))) if float(hours) == int(float(hours)) \
                else str(float(hours))
        except ValueError:
            hours = ""
        row = {h: "" for h in HEADERS}
        row.update({
            "Clinic site": (r.get("Site Name") or "").strip(),
            "Organization": (r.get("Health Center Name") or "").strip(),
            "Grant number": (r.get("Health Center Number") or "").strip(),
            "Address": address, "City": city, "State": state,
            "ZIP": (r.get("Site Postal Code") or "").strip(),
            "County": (r.get("Complete County Name") or "").strip(),
            "Phone": (r.get("Site Telephone Number") or "").strip(),
            "Website": website,
            "Center type": "Look-Alike" if "Look" in center else "FQHC",
            "Setting": (r.get(
                "Health Center Service Delivery Site Location Setting "
                "Description") or "").strip(),
            "Location type": (r.get(
                "Health Center Location Type Description") or "").strip(),
            "Hours per week (HRSA)": hours,
            "Healthie verification status": "unverified",
        })
        out.append(row)
    return out, skipped


def merge_enrichment(new_rows, existing):
    by_site = {site_key(r): r for r in existing}
    by_grant = {}
    for r in existing:
        if r["Healthie verification status"] != "unverified":
            by_grant.setdefault(r["Grant number"], r)
    carried = 0
    for row in new_rows:
        old = by_site.get(site_key(row))
        if old is not None:
            for col in ENRICHMENT:
                row[col] = old[col]
            carried += 1
            continue
        org = by_grant.get(row["Grant number"])
        if org is not None:
            # Organization-level enrichment applies to the org's new sites.
            for col in ENRICHMENT:
                row[col] = org[col]
            carried += 1
    return carried


def write_parts(rows):
    PARTS.mkdir(parents=True, exist_ok=True)
    for old in PARTS.glob("healthie-sites-*.csv"):
        old.unlink()
    per = (len(rows) + 5) // 6
    for i in range(6):
        chunk = rows[i * per:(i + 1) * per]
        if not chunk:
            break
        with open(PARTS / f"healthie-sites-{i + 1:02d}.csv", "w",
                  newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=HEADERS)
            w.writeheader()
            w.writerows(chunk)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--source-file", type=Path)
    args = ap.parse_args()

    if args.source_file:
        text = args.source_file.read_text(encoding="utf-8-sig")
    else:
        req = urllib.request.Request(
            HRSA_URL, headers={"User-Agent": "healthie-refresh/1.0"})
        with urllib.request.urlopen(req, timeout=180) as resp:
            text = resp.read().decode("utf-8-sig", errors="replace")
    raw = list(csv.DictReader(io.StringIO(text)))
    new_rows, skipped = map_hrsa(raw)
    existing = load_existing()

    print(f"hrsa rows: {len(raw)}  usable: {len(new_rows)}  "
          f"skipped: {skipped}  current csv: {len(existing)}")
    if len(new_rows) < 15000:
        sys.exit(f"ANOMALY: only {len(new_rows)} usable sites (<15,000); "
                 "refusing to write.")
    if existing and abs(len(new_rows) - len(existing)) / len(existing) > 0.05:
        sys.exit(f"ANOMALY: count swing {len(existing)} -> {len(new_rows)} "
                 "(>5%); refusing to write. Investigate HRSA file.")

    carried = merge_enrichment(new_rows, existing)
    counts = Counter(r["Healthie verification status"] for r in new_rows)
    print(f"enrichment carried: {carried}  status mix: {dict(counts)}")
    summary = {"sites": len(new_rows), "skipped": skipped,
               "previous_sites": len(existing), "status_mix": dict(counts)}
    if args.check:
        print("check only:", json.dumps(summary))
        return
    new_rows.sort(key=lambda r: (r["State"], r["City"], r["Clinic site"]))
    write_parts(new_rows)
    (REPO / "data" / "refresh-summary.json").write_text(
        json.dumps(summary, indent=2) + "\n")
    print("wrote data/parts + data/refresh-summary.json")


if __name__ == "__main__":
    main()

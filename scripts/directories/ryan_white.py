#!/usr/bin/env python3
"""HRSA Ryan White HIV/AIDS recipients/subrecipients (public domain CC0).
Official bulk CSV, annual refresh. Eligibility: people living with HIV,
low-income. No prices posted in source -> fee_note says call to confirm."""
import csv
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import fetch, run

URL = "https://data.hrsa.gov/DataDownload/DD_Files/HAB_Recipient_and_Subrecipient.csv"
ENTRY = {
    "name": "HRSA Ryan White HIV/AIDS Providers",
    "owner": "HRSA HIV/AIDS Bureau",
    "url": "https://data.hrsa.gov/data/download",
    "access_method": "bulk-csv",
    "license_note": "Public domain (CC0), data.gov HRSA-HAB-4",
    "refresh_cadence": "annual",
    "eligibility_note": "People living with HIV; low-income. Call to confirm services and cost.",
}


def rows():
    text = fetch(URL).decode("utf-8-sig", errors="replace")
    out = []
    for r in csv.DictReader(io.StringIO(text)):
        name = (r.get("Recipient/Sub-Recipient Name") or "").strip()
        if not name:
            continue
        services = [s.strip() for s in
                    (r.get("RWHAP Funded Services") or "").split(";")
                    if s.strip()]
        out.append({
            "name": name.title() if name.isupper() else name,
            "organization": name,
            "address": r.get("Recipient/Sub-Recipient Address"),
            "city": r.get("Recipient/Sub-Recipient City"),
            "state": r.get("Recipient/Sub-Recipient State Abbreviation"),
            "zip": r.get("Recipient/Sub-Recipient ZIP Code"),
            "county": r.get("County or County Equivalent Name"),
            "phone": "", "website": "",
            "lat": r.get("Geocoding Artifact Address Primary Y Coordinate"),
            "lng": r.get("Geocoding Artifact Address Primary X Coordinate"),
            "services": services or ["HIV/AIDS care"],
            "eligibility": "People living with HIV; low-income",
            "fee_note": "Price not posted in source. Call to confirm.",
            "source_url": URL,
        })
    return out


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--sql-out")
    p.add_argument("--checked-date", default="2026-12-21")
    a = p.parse_args()
    run("ryan-white", ENTRY, rows(), a.checked_date, a.dry_run, a.sql_out)

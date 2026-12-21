#!/usr/bin/env python3
"""Dental + dental-hygiene schools via NCES IPEDS bulk data (federal).
HD (institution directory) joined to Completions CIP 51.0401 Dentistry
and 51.0602 Dental Hygiene. IPEDS proves the program exists; it does
NOT prove a public patient clinic or fees. Listings are labeled
'verify patient clinic and fees on school site' until checked.
ADEA/CODA remain link-out verification sources in the registry."""
import csv
import io
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import fetch, run

HD_URL = "https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip"
C_URL = "https://nces.ed.gov/ipeds/datacenter/data/C2024_A.zip"
ENTRY = {
    "name": "Dental & Hygiene Schools (IPEDS)",
    "owner": "NCES IPEDS (U.S. Dept. of Education)",
    "url": "https://nces.ed.gov/ipeds/use-the-data",
    "access_method": "bulk-csv",
    "license_note": "Federal public data; cite NCES/IPEDS",
    "refresh_cadence": "annual",
    "eligibility_note": "Student clinics often lower cost; patient clinic and fees vary by school. Verify on school site.",
}


def read_zip_csv(url):
    z = zipfile.ZipFile(io.BytesIO(fetch(url)))
    name = [n for n in z.namelist() if n.lower().endswith(".csv")][0]
    text = z.read(name).decode("utf-8-sig", errors="replace")
    return list(csv.DictReader(io.StringIO(text)))


def rows():
    programs = {}
    for r in read_zip_csv(C_URL):
        cip = (r.get("CIPCODE") or "").strip()
        if cip in ("51.0401", "51.0602"):
            programs.setdefault(r["UNITID"], set()).add(
                "Dental school clinic" if cip == "51.0401"
                else "Dental hygiene clinic")
    out = []
    for r in read_zip_csv(HD_URL):
        if r["UNITID"] not in programs:
            continue
        out.append({
            "name": r.get("INSTNM"), "organization": r.get("INSTNM"),
            "address": r.get("ADDR"), "city": r.get("CITY"),
            "state": r.get("STABBR"), "zip": r.get("ZIP"),
            "county": r.get("COUNTYNM"), "phone": r.get("GENTELE"),
            "website": r.get("WEBADDR"),
            "lat": r.get("LATITUDE"), "lng": r.get("LONGITUD"),
            "services": sorted(programs[r["UNITID"]]) + ["Dental"],
            "eligibility": "Verify patient clinic, eligibility, and fees on school site",
            "fee_note": "Fees not in source. Student clinics often lower cost; call to confirm.",
            "source_url": HD_URL,
        })
    return out


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--sql-out")
    p.add_argument("--checked-date", default="2026-12-21")
    a = p.parse_args()
    run("dental-schools-ipeds", ENTRY, rows(), a.checked_date,
        a.dry_run, a.sql_out)

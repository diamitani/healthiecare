#!/usr/bin/env python3
"""Indian Health Service facilities via official IHS GIS ArcGIS REST.
Public consumption/download per maps.ihs.gov. Eligibility-restricted:
AI/AN eligible populations; labeled, never general-access.
Personal contact fields (poc_name/poc_email) dropped on ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import fetch, run

BASE = ("https://maps.ihs.gov/hostserver/rest/services/Hosted/"
        "IHS_Health_Facilities_DEC_2024_view/FeatureServer/70/query")
ENTRY = {
    "name": "Indian Health Service Facilities",
    "owner": "Indian Health Service",
    "url": "https://maps.ihs.gov/",
    "access_method": "api-arcgis",
    "license_note": "IHS GIS public consumption/download; layer vintage Dec 2024",
    "refresh_cadence": "monthly-check",
    "eligibility_note": "American Indian/Alaska Native eligible populations only",
}


def rows():
    out, offset = [], 0
    while True:
        url = (f"{BASE}?where=1=1&outFields=*&returnGeometry=true"
               f"&resultRecordCount=1000&resultOffset={offset}&f=geojson")
        data = json.loads(fetch(url))
        feats = data.get("features", [])
        if not feats:
            break
        for f in feats:
            p = f.get("properties", {})
            if (p.get("status") or "Active") != "Active":
                continue
            services = []
            for flag, label in [("bh_flag", "Behavioral health"),
                                ("dental_fla", "Dental"),
                                ("pharm_flag", "Pharmacy"),
                                ("women_flag", "Women's health"),
                                ("er_flag", "Emergency"),
                                ("urg_flag", "Urgent care")]:
                if p.get(flag) in (1, "1", True, "Y", "Yes"):
                    services.append(label)
            coords = (f.get("geometry") or {}).get("coordinates") or [None, None]
            out.append({
                "name": p.get("facility_n"), "organization": p.get("tribal_ent") or p.get("facility_n"),
                "address": p.get("physical_s"), "city": p.get("city"),
                "state": p.get("state"), "zip": p.get("zip"),
                "county": p.get("county"), "phone": p.get("phone"),
                "website": p.get("website_ur"),
                "lat": p.get("latitude") or coords[1],
                "lng": p.get("longitude") or coords[0],
                "services": services or ["Primary care"],
                "eligibility": "American Indian/Alaska Native eligible populations only",
                "fee_note": "Eligibility-restricted. Price not posted. Call to confirm.",
                "source_url": BASE,
            })
        offset += len(feats)
        if len(feats) < 1000:
            break
    return out


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--sql-out")
    p.add_argument("--checked-date", default="2026-12-21")
    a = p.parse_args()
    run("ihs", ENTRY, rows(), a.checked_date, a.dry_run, a.sql_out)

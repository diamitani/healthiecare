#!/usr/bin/env python3
"""HHS OPA Title X Family Planning Directory (official PDF, monthly).
Parses the service-site rows from the published directory PDF.
Title X: family planning + preventive care regardless of ability to pay;
sliding scale by income. No dollar prices in source."""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import fetch, run

# Latest directory PDF; update when OPA publishes a new month.
URL = "https://opa.hhs.gov/sites/default/files/2026-10/title-x-directory-august-2026.pdf"
ENTRY = {
    "name": "HHS Title X Family Planning Clinics",
    "owner": "HHS Office of Population Affairs",
    "url": "https://opa.hhs.gov/grant-programs/title-x-service-grants/current-title-x-service-grant-recipients",
    "access_method": "bulk-pdf",
    "license_note": "Federal government publication; directory published for public clinic lookup",
    "refresh_cadence": "monthly",
    "eligibility_note": "Family planning and preventive care regardless of ability to pay; sliding scale by income.",
}

ROW = re.compile(
    r"^(Grantee|Subrecipient|Service Site)\s+(.+?)\s{2,}(.+?)\s{2,}"
    r"([A-Za-z .'-]+?)\s{2,}([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\s+"
    r"(\d{3}[-.]\d{3}[-.]\d{4})?\s*$")


def rows():
    pdf = fetch(URL)
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "titlex.pdf"
        p.write_bytes(pdf)
        txt = subprocess.run(["pdftotext", "-layout", str(p), "-"],
                             capture_output=True, text=True,
                             check=True).stdout
    out, pending = [], None
    for line in txt.splitlines():
        m = ROW.match(line.rstrip())
        if m:
            cat, name, addr, city, state, zipc, phone = m.groups()
            if cat != "Service Site":
                pending = None
                continue
            pending = {
                "name": name.strip(), "organization": name.strip(),
                "address": addr.strip(), "city": city.strip(),
                "state": state, "zip": zipc, "county": "",
                "phone": phone or "", "website": "", "lat": "", "lng": "",
                "services": ["Family planning", "Preventive health",
                             "Cancer screening"],
                "eligibility": "Regardless of ability to pay; sliding scale by income",
                "fee_note": "Sliding scale by income; exact fee not posted. Call to confirm.",
                "source_url": URL,
            }
            out.append(pending)
        elif pending is not None and line.startswith(" " * 21):
            # wrapped name/address continuation lines: append to name if
            # the row name looks truncated (no street number in address)
            cont = line.strip()
            if cont and not re.match(r"^(Region|Category|Title X)", cont):
                pending["name"] = (pending["name"] + " " + cont).strip()
                pending["organization"] = pending["name"]
        else:
            pending = None
    return out


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--sql-out")
    p.add_argument("--checked-date", default="2026-12-21")
    a = p.parse_args()
    run("title-x", ENTRY, rows(), a.checked_date, a.dry_run, a.sql_out)

#!/usr/bin/env python3
"""Load all Healthie clinic sites into the master Supabase project.

Target: shared master project (ref zuhacughnenhongixfre), schema `healthie`
(tables healthie.clinics / healthie.org_profiles / healthie.import_runs).
Healthie shares this project with Patrick's other apps until the Oracle
migration; the schema is plain PostgreSQL so the tables port as-is.

Source: data/healthie-all-18225-sites.csv (18,225 HRSA sites, dataset
2026-12-20, with Healthie verified-price/services enrichment). All 27 CSV
columns are preserved. Upsert key is a deterministic sha256 of the full
source row (plus an occurrence ordinal for byte-identical duplicates), so
re-running this script is idempotent and never duplicates rows.

Modes:
  --dry-run            Parse + count only. No network, no writes.
  --sql-out FILE       Write the full SQL bundle (DDL + batched upserts +
                       verification) to FILE for the Supabase SQL editor.
  (default)            POST batched SQL to the Supabase Management API.
                       Requires SUPABASE_ACCESS_TOKEN (personal access
                       token scoped to the master project's org) in env.
                       Optional: SUPABASE_PROJECT_REF (default master).
  --database-url URL   Direct Postgres via psycopg if installed
                       (e.g. after the Oracle migration, any Postgres).

No secrets are read from or written to the repo. The token comes from the
environment only and is never printed.
"""

import argparse
import csv
import hashlib
import json
import os
import re
import sys
import urllib.request
from collections import Counter
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DEFAULT_CSV = REPO / "data" / "healthie-all-18225-sites.csv"
DDL_FILE = REPO / "supabase" / "migrations" / "20261221010900_healthie_schema.sql"
DEFAULT_REF = "zuhacughnenhongixfre"  # master project, shared until Oracle
BATCH = 500

# CSV header -> (column, kind). kind: text | numeric | int | date | list
FIELDS = [
    ("Clinic site", "clinic_site", "text"),
    ("Organization", "organization", "text"),
    ("Grant number", "grant_number", "text"),
    ("Address", "address", "text"),
    ("City", "city", "text"),
    ("State", "state", "text"),
    ("ZIP", "zip", "text"),
    ("County", "county", "text"),
    ("Phone", "phone", "text"),
    ("Website", "website", "text"),
    ("Center type", "center_type", "text"),
    ("Setting", "setting", "text"),
    ("Location type", "location_type", "text"),
    ("Hours per week (HRSA)", "hours_per_week", "numeric"),
    ("Distance miles", "distance_miles", "numeric"),
    ("Healthie verification status", "verification_status", "text"),
    ("Healthie verified services (organization-level)", "verified_services", "text"),
    ("UDS-reported services (organization-level)", "uds_services", "text"),
    ("UDS reporting year", "uds_reporting_year", "int"),
    ("Languages (Healthie-verified)", "languages", "text"),
    ("Sliding schedule (as posted)", "sliding_schedule", "text"),
    ("What the fee includes", "fee_includes", "text"),
    ("What the fee excludes / extra charges", "fee_excludes", "text"),
    ("Source(s)", "sources", "text"),
    ("Source date / effective", "source_date_effective", "text"),
    ("Healthie checked date", "checked_date", "date"),
    ("Notes / conflicts", "notes", "text"),
]
COLUMNS = ["source_key", "slug"] + [c for _, c, _ in FIELDS] + [
    "verified_service_list", "uds_service_list",
]


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug[:80] or "clinic"


def load_rows(csv_path: Path):
    # Repo stores the CSV split in data/parts/ (push size limits); a single
    # assembled file also works. Parts each carry the header row.
    if csv_path.is_dir():
        files = sorted(csv_path.glob("healthie-sites-*.csv"))
    elif csv_path.exists():
        files = [csv_path]
    else:
        files = sorted((REPO / "data" / "parts").glob("healthie-sites-*.csv"))
    if not files:
        raise SystemExit(f"No CSV found at {csv_path} or data/parts/")
    raw = []
    for part in files:
        with open(part, encoding="utf-8-sig", newline="") as f:
            raw.extend(csv.DictReader(f))
    headers = list(raw[0].keys()) if raw else []
    expected = [h for h, _, _ in FIELDS]
    if headers != expected:
        raise SystemExit(f"CSV header mismatch.\n got: {headers}\nwant: {expected}")
    seen = Counter()
    rows = []
    for r in raw:
        digest = hashlib.sha256(
            "\x1f".join((r[h] or "").strip() for h in expected).encode()
        ).hexdigest()
        seen[digest] += 1
        source_key = digest if seen[digest] == 1 else f"{digest}#{seen[digest]}"
        row = {"source_key": source_key}
        row["slug"] = (
            f"{slugify(r['Clinic site'])}-{slugify(r['City'])}-"
            f"{r['State'].lower()}-{digest[:8]}"
            + ("" if seen[digest] == 1 else f"-{seen[digest]}")
        )
        for header, col, kind in FIELDS:
            value = (r[header] or "").strip()
            row[col] = value or None
        row["verified_service_list"] = split_list(r[FIELDS[16][0]])
        row["uds_service_list"] = split_list(r[FIELDS[17][0]])
        rows.append(row)
    return rows


def split_list(value):
    return [v.strip() for v in (value or "").split(";") if v.strip()]


def sql_literal(value, kind="text"):
    if value is None or value == "":
        return "NULL"
    if kind == "list":
        items = ",".join("'" + v.replace("'", "''") + "'" for v in value)
        return f"ARRAY[{items}]::text[]" if items else "'{}'::text[]"
    if kind in ("numeric", "int"):
        return str(value)  # validated numeric at parse time below
    return "'" + str(value).replace("'", "''") + "'"


def validate_typed(rows):
    for row in rows:
        for _, col, kind in FIELDS:
            v = row[col]
            if v is None:
                continue
            if kind == "numeric":
                float(v)
            elif kind == "int":
                int(v)
            elif kind == "date":
                if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
                    raise SystemExit(f"Bad checked_date: {v!r}")


def clinic_upsert_sql(rows):
    kinds = {c: k for _, c, k in FIELDS}
    kinds.update({"source_key": "text", "slug": "text",
                  "verified_service_list": "list", "uds_service_list": "list"})
    updates = ", ".join(
        f"{c} = EXCLUDED.{c}" for c in COLUMNS if c != "source_key"
    )
    statements = []
    for i in range(0, len(rows), BATCH):
        batch = rows[i:i + BATCH]
        values = ",\n".join(
            "(" + ", ".join(sql_literal(r[c], kinds[c]) for c in COLUMNS) + ")"
            for r in batch
        )
        statements.append(
            f"INSERT INTO healthie.clinics ({', '.join(COLUMNS)}) VALUES\n"
            f"{values}\nON CONFLICT (source_key) DO UPDATE SET {updates}, "
            f"updated_at = NOW();"
        )
    return statements


def org_profile_sql(rows):
    orgs = {}
    for r in rows:
        if r["verification_status"] in ("verified-price", "services-only"):
            key = (r["grant_number"], r["organization"])
            orgs.setdefault(key, {**r, "site_count": 0})
            orgs[key]["site_count"] += 1
    cols = ["grant_number", "organization", "verification_status",
            "verified_services", "languages", "sliding_schedule",
            "fee_includes", "fee_excludes", "sources",
            "source_date_effective", "checked_date", "notes", "site_count"]
    values = ",\n".join(
        "(" + ", ".join(
            str(o[c]) if c == "site_count" else sql_literal(o[c])
            for c in cols) + ")"
        for o in orgs.values()
    )
    updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in cols[2:])
    return [(
        f"INSERT INTO healthie.org_profiles ({', '.join(cols)}) VALUES\n"
        f"{values}\nON CONFLICT (grant_number, organization) DO UPDATE SET "
        f"{updates}, updated_at = NOW();"
    )], len(orgs)


VERIFY_SQL = """
SELECT verification_status, COUNT(*) AS sites
FROM healthie.clinics GROUP BY verification_status ORDER BY 1;
SELECT COUNT(*) AS total_sites FROM healthie.clinics;
SELECT clinic_site, city, zip, verification_status, sliding_schedule
FROM healthie.clinics
WHERE organization LIKE 'Tapestry%' AND zip LIKE '60626%'
ORDER BY clinic_site LIMIT 5;
"""


def build_statements(rows, csv_name):
    counts = Counter(r["verification_status"] for r in rows)
    org_sql, org_count = org_profile_sql(rows)
    run_sql = (
        "INSERT INTO healthie.import_runs (source_file, source_rows, "
        "loaded_rows, verified_price_sites, services_only_sites, "
        "uds_services_only_sites, unverified_sites) "
        f"SELECT '{csv_name}', {len(rows)}, COUNT(*), "
        f"{counts['verified-price']}, {counts['services-only']}, "
        f"{counts['uds-services-only']}, {counts['unverified']} "
        "FROM healthie.clinics;"
    )
    return counts, org_count, clinic_upsert_sql(rows) + org_sql + [run_sql]


def post_management(ref, token, sql):
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{ref}/database/query",
        data=json.dumps({"query": sql}).encode(),
        headers={"Authorization": f"Bearer {token}",
                 "Content-Type": "application/json",
                 "User-Agent": "healthie-import/1.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.loads(resp.read() or b"[]")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--csv", type=Path, default=DEFAULT_CSV)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--sql-out", type=Path)
    ap.add_argument("--database-url", default=os.environ.get("DATABASE_URL"))
    ap.add_argument("--project-ref",
                    default=os.environ.get("SUPABASE_PROJECT_REF", DEFAULT_REF))
    args = ap.parse_args()

    rows = load_rows(args.csv)
    validate_typed(rows)
    assert len({r["source_key"] for r in rows}) == len(rows), "key collision"
    assert len({r["slug"] for r in rows}) == len(rows), "slug collision"
    counts, org_count, statements = build_statements(rows, args.csv.name)
    print(f"source rows: {len(rows)}  status mix: {dict(counts)}")
    print(f"org profiles: {org_count}  sql statements: {len(statements)}")

    if args.dry_run:
        print("dry-run: no writes")
        return

    ddl = DDL_FILE.read_text()
    if args.sql_out:
        bundle = ddl + "\n\n" + "\n\n".join(statements) + "\n" + VERIFY_SQL
        args.sql_out.write_text(bundle)
        print(f"wrote {args.sql_out} ({len(bundle)} bytes)")
        return

    if args.database_url:
        import psycopg  # optional; only for direct-Postgres mode
        with psycopg.connect(args.database_url) as conn:
            conn.execute(ddl)
            for stmt in statements:
                conn.execute(stmt)
            for row in conn.execute(
                    "SELECT verification_status, COUNT(*) FROM "
                    "healthie.clinics GROUP BY 1 ORDER BY 1"):
                print("loaded:", row)
        return

    token = os.environ.get("SUPABASE_ACCESS_TOKEN")
    if not token:
        raise SystemExit(
            "SUPABASE_ACCESS_TOKEN not set. Use a personal access token "
            "scoped to the master project's org, or --sql-out for the "
            "dashboard SQL editor.")
    print(f"applying DDL to project {args.project_ref} ...")
    post_management(args.project_ref, token, ddl)
    for i, stmt in enumerate(statements, 1):
        post_management(args.project_ref, token, stmt)
        print(f"  batch {i}/{len(statements)} ok")
    result = post_management(
        args.project_ref, token,
        "SELECT verification_status, COUNT(*) AS sites FROM "
        "healthie.clinics GROUP BY 1 ORDER BY 1;")
    print("loaded counts:", result)
    total = sum(r["sites"] for r in result)
    if total != len(rows):
        raise SystemExit(f"COUNT MISMATCH: loaded {total} != source {len(rows)}")
    print(f"verified: {total} sites loaded")


if __name__ == "__main__":
    main()

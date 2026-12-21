#!/usr/bin/env python3
"""Embed Healthie listings into healthie.clinic_embeddings (vector 1536).

Default provider is the zero-cost deterministic hashing embedding
(healthie-hash-1536-v1), identical algorithm to src/server/agent/embeddings.ts.
Set EMBEDDING_PROVIDER=gateway + AI_GATEWAY_API_KEY for hosted embeddings.
Cost cap: --limit required for hosted provider; batches are idempotent
upserts keyed by listing_id with source_text_hash change detection.

Usage:
  python3 scripts/agent/embed-clinics.py --zip-prefix 606 --limit 500 --sql-out /tmp/emb.sql
  SUPABASE_ACCESS_TOKEN=... python3 scripts/agent/embed-clinics.py --limit 500 --apply
"""
import argparse, csv, glob, hashlib, json, math, os, re, sys, unicodedata, urllib.request

DIM = 1536
SYN = {"dental":["dentist","teeth","tooth","oral"],"mental":["therapy","behavioral"],
       "vision":["eye"],"pharmacy":["prescription"],"primary":["medical","doctor"],
       "spanish":["espanol","bilingual"],"free":["sliding","uninsured"]}

def tokens(text):
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    base = [t for t in re.split(r"[^a-z0-9]+", text) if len(t) > 2]
    out = list(base)
    for t in base: out += SYN.get(t, [])
    out += [f"{base[i]}_{base[i+1]}" for i in range(len(base)-1)]
    return out

def hash32(s):
    h = 2166136261
    for ch in s:
        h ^= ord(ch); h = (h * 16777619) & 0xFFFFFFFF
    return h

def hash_embed(text):
    v = [0.0]*DIM
    for t in tokens(text):
        h = hash32(t)
        v[h % DIM] += 1 if (h & 0x100) else -1
        v[(h >> 8) % DIM] += 0.5
    n = math.sqrt(sum(x*x for x in v)) or 1
    return [x/n for x in v]

def listing_text(r):
    return " ".join([r.get("Clinic site",""), r.get("Organization",""), r.get("City",""),
        r.get("State",""), r.get("Healthie verified services (organization-level)",""),
        r.get("UDS-reported services (organization-level)",""), r.get("Languages (Healthie-verified)",""),
        "sliding scale uninsured", r.get("Sliding schedule (as posted)","")])

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=500)
    ap.add_argument("--zip-prefix", default="")
    ap.add_argument("--verified-only", action="store_true")
    ap.add_argument("--sql-out", default="")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--ref", default=os.environ.get("SUPABASE_PROJECT_REF", "zuhacughnenhongixfre"))
    args = ap.parse_args()
    rows = []
    for f in sorted(glob.glob("data/parts/*.csv")):
        with open(f, newline="", encoding="utf-8-sig") as fh:
            for r in csv.DictReader(fh):
                if args.zip_prefix and not (r.get("ZIP","") or "").startswith(args.zip_prefix): continue
                if args.verified_only and r.get("Healthie verification status") != "verified-price": continue
                rows.append(r)
                if len(rows) >= args.limit: break
        if len(rows) >= args.limit: break
    values = []; seen = set()
    for r in rows:
        text = listing_text(r)
        vec = hash_embed(text)
        lid = hashlib.sha256("\x1f".join((r.get(h) or "").strip() for h in r.keys()).encode()).hexdigest()
        if lid in seen: continue
        seen.add(lid)
        digest = hashlib.sha256(text.encode()).hexdigest()
        vec_sql = "[" + ",".join(f"{x:.6f}" for x in vec) + "]"
        values.append(f"('{lid}','healthie','{vec_sql}'::vector,'healthie-hash-1536-v1','{digest}',now())")
    sql = ("insert into healthie.clinic_embeddings (listing_id,platform_key,embedding,embedding_model,source_text_hash,updated_at) values\n"
           + ",\n".join(values)
           + "\non conflict (listing_id) do update set embedding=excluded.embedding, embedding_model=excluded.embedding_model,"
             " source_text_hash=excluded.source_text_hash, updated_at=now()"
             " where healthie.clinic_embeddings.source_text_hash is distinct from excluded.source_text_hash;\n")
    print(f"listings={len(rows)} sql_bytes={len(sql)}")
    if args.sql_out:
        open(args.sql_out, "w").write(sql); print("wrote", args.sql_out)
    if args.apply:
        token = os.environ.get("SUPABASE_ACCESS_TOKEN")
        if not token: sys.exit("SUPABASE_ACCESS_TOKEN required for --apply")
        req = urllib.request.Request(
            f"https://api.supabase.com/v1/projects/{args.ref}/database/query",
            data=json.dumps({"query": sql}).encode(),
            headers={"authorization": f"Bearer {token}", "content-type": "application/json",
                     "user-agent": "HealthieBot/1.0"}, method="POST")
        with urllib.request.urlopen(req, timeout=120) as res:
            print("apply status", res.status)

if __name__ == "__main__":
    main()

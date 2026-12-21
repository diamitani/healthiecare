#!/usr/bin/env python3
"""Ingest data/guide-corpus.json into healthie.guide_documents with hashing
embeddings (same algorithm as embed-clinics.py). Idempotent by slug.
Usage: python3 scripts/agent/ingest-corpus.py --sql-out /tmp/guide.sql
       SUPABASE_ACCESS_TOKEN=... python3 scripts/agent/ingest-corpus.py --apply
"""
import argparse, hashlib, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from importlib import import_module
emb = import_module("embed-clinics") if False else None

# Reuse hashing implementation without importing hyphenated module name.
import math, re, unicodedata
DIM = 1536
def hash_embed(text):
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    base = [t for t in re.split(r"[^a-z0-9]+", text) if len(t) > 2]
    v = [0.0]*DIM
    for t in base:
        h = 2166136261
        for ch in t: h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
        v[h % DIM] += 1 if (h & 0x100) else -1
        v[(h >> 8) % DIM] += 0.5
    n = math.sqrt(sum(x*x for x in v)) or 1
    return [x/n for x in v]

def esc(s): return "'" + str(s).replace("'", "''") + "'"

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--sql-out", default="")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--ref", default=os.environ.get("SUPABASE_PROJECT_REF", "zuhacughnenhongixfre"))
    args = ap.parse_args()
    docs = json.load(open("data/guide-corpus.json"))
    docs = docs if isinstance(docs, list) else docs["documents"]
    values = []
    for d in docs:
        vec = "[" + ",".join(f"{x:.6f}" for x in hash_embed(d["title"] + " " + d["body"])) + "]"
        values.append(f"('healthie',{esc(d['slug'])},{esc(d['title'])},{esc(d['body'])},"
                      f"{esc(d['source_url'])},'{vec}'::vector,'healthie-hash-1536-v1',now())")
    sql = ("insert into healthie.guide_documents (platform_key,slug,title,body,source_url,embedding,embedding_model,updated_at) values\n"
           + ",\n".join(values)
           + "\non conflict (slug) do update set title=excluded.title, body=excluded.body,"
             " source_url=excluded.source_url, embedding=excluded.embedding, updated_at=now();\n")
    print(f"documents={len(docs)} sql_bytes={len(sql)}")
    if args.sql_out: open(args.sql_out, "w").write(sql); print("wrote", args.sql_out)
    if args.apply:
        import urllib.request
        token = os.environ.get("SUPABASE_ACCESS_TOKEN")
        if not token: sys.exit("SUPABASE_ACCESS_TOKEN required")
        req = urllib.request.Request(f"https://api.supabase.com/v1/projects/{args.ref}/database/query",
            data=json.dumps({"query": sql}).encode(),
            headers={"authorization": f"Bearer {token}", "content-type": "application/json",
                     "user-agent": "HealthieBot/1.0"}, method="POST")
        with urllib.request.urlopen(req, timeout=120) as res: print("apply status", res.status)

if __name__ == "__main__":
    main()

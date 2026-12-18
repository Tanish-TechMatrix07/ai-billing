#!/usr/bin/env bash
# One-time import into a NEW EMPTY store only. Never merge active ledgers.
set -euo pipefail
input=$(realpath "${1:?Supply a trusted VisionCart database backup}")
test -s "$input"
cd /opt/visioncart
docker compose stop api
trap 'docker compose up -d api' EXIT
docker compose run --rm --no-deps -T api python -c '
import os,shutil,sqlite3,sys,tempfile
from contextlib import closing
dest="/var/data/store/visioncart.db"
with tempfile.TemporaryDirectory() as tmp:
    p=tmp+"/input.db"
    with open(p,"wb") as f:
        shutil.copyfileobj(sys.stdin.buffer,f)
    with closing(sqlite3.connect("file:"+p+"?mode=ro",uri=True)) as source, closing(sqlite3.connect(dest)) as target:
        source.execute("PRAGMA trusted_schema=OFF")
        if source.execute("PRAGMA integrity_check").fetchone()[0]!="ok" or source.execute("PRAGMA foreign_key_check").fetchone():
            raise SystemExit("Backup failed integrity check")
        if source.execute("SELECT 1 FROM products WHERE profile IS NOT ? OR length(embedding)!=3584 LIMIT 1",("lite",)).fetchone():
            raise SystemExit("Requires a lite catalog")
        for table in ("products","photos","customers","bills","sales"):
            if target.execute("SELECT 1 FROM "+table+" LIMIT 1").fetchone():
                raise SystemExit("Destination already has data. Import refused.")
            print(table,source.execute("SELECT count(*) FROM "+table).fetchone()[0])
        source.backup(target)
        print("Imported")
' < "$input"

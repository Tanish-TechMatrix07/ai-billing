#!/usr/bin/env bash
set -euo pipefail
cd /opt/visioncart
docker compose exec -T api python - <<'PY'
import os,sqlite3,tempfile,sys,shutil
from contextlib import closing
with tempfile.TemporaryDirectory() as d:
    p=os.path.join(d,'snapshot.db')
    with closing(sqlite3.connect('file:/var/data/store/visioncart.db?mode=ro',uri=True)) as src, closing(sqlite3.connect(p)) as dst:
        src.backup(dst)
        if dst.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise SystemExit("Backup integrity check failed")
    with open(p,"rb") as f:
        shutil.copyfileobj(f,sys.stdout.buffer)
PY

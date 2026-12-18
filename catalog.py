"""Images and embeddings share one SQLite transaction, including profile migrations."""
from contextlib import contextmanager, closing
import sqlite3
from io import BytesIO

import cv2
import numpy as np
from PIL import Image, ImageOps
from runtime_config import DB, PROFILE
from database import setup_db
from utils.embedding_fusion import cosine_similarity


@contextmanager
def connect(path=DB):
    with closing(sqlite3.connect(path)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        yield db


def decode(raw):
    try:
        with Image.open(BytesIO(raw), formats=["JPEG", "PNG"]) as im:
            if min(im.size)<48 or max(im.size)>4096 or im.width*im.height>8000000 or getattr(im,"is_animated",False):
                raise ValueError()
            im = ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((960,960))
            return cv2.cvtColor(np.asarray(im),cv2.COLOR_RGB2BGR)
    except (ValueError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ValueError("Use a valid JPEG/PNG, 48–4096 pixels per side, at most 8 MP") from exc


def check_profile():
    with connect() as db:
        length = (896 if PROFILE=="lite" else 1280)*4
        if db.execute("SELECT 1 FROM products WHERE profile IS NOT ? OR length(embedding)!=?",(PROFILE,length)).fetchone():
            raise RuntimeError("Incompatible catalog. Re-index offline before changing profile.")


def values(features):
    emb = np.mean([f[0] for f in features],axis=0)
    _, shape, color, diameter, _ = features[0]
    return (emb.astype("float32").tobytes(), shape.tobytes(), color.tobytes(), float(diameter), PROFILE)


def register(counter, product, price, stock, parent, angles):
    features = [f for raw,f in angles]
    fields = values(features)
    if counter.product_ids:
        scores = cosine_similarity(np.frombuffer(fields[0],np.float32),counter.db_embeddings)[0]
        for i,score in enumerate(scores):
            if score>.995 or (score>.95 and not (parent and counter.parent_ids[i]==parent)):
                raise ValueError("Duplicate or indistinguishable packaging")
    with connect() as db:
        row = db.execute("""INSERT INTO products
            (product_id,price,stock,parent_id,embedding,shape_feat,color_hist,real_diameter_mm,profile)
            VALUES (?,?,?,?,?,?,?,?,?)""",(product,price,stock,parent or None,*fields))
        db.executemany("INSERT INTO photos VALUES(?,?,?)",
                       [(row.lastrowid,i,raw) for i,(raw,f) in enumerate(angles)])


if __name__ == "__main__":
    import sys
    from pathlib import Path
    from customer_checkout_backend import CheckoutCounter
    dest = Path(sys.argv[1])
    with dest.open("xb"):
        pass
    try:
        with connect() as source, connect(dest) as db:
            source.backup(db)
            counter = CheckoutCounter()
            db.execute("BEGIN IMMEDIATE")
            for row in db.execute("SELECT id FROM products").fetchall():
                photos = db.execute("SELECT image FROM photos WHERE product=? ORDER BY angle",(row[0],)).fetchall()
                if not photos:
                    raise ValueError(f"Missing original photos for product {row[0]}")
                features = [counter.features(decode(photo[0])) for photo in photos]
                db.execute("""UPDATE products SET embedding=?,shape_feat=?,color_hist=?,
                              real_diameter_mm=?,profile=? WHERE id=?""",(*values(features),row[0]))
            if db.execute("PRAGMA integrity_check").fetchone()[0]!="ok":
                raise ValueError("Integrity check failed")
    except BaseException:
        dest.unlink()
        raise
    print("Review the new database before switching:",dest)

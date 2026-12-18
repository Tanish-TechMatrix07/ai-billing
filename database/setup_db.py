import sqlite3

import os
from pathlib import Path
directory = Path(os.getenv("DATA_DIR","database"))
directory.mkdir(parents=True,exist_ok=True)
conn = sqlite3.connect(directory / "visioncart.db")
cursor = conn.cursor()

# Main products table
cursor.execute("""
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT UNIQUE NOT NULL,
    parent_id TEXT DEFAULT NULL,
    price REAL NOT NULL,
    stock INTEGER NOT NULL,
    embedding BLOB NOT NULL,
    color_hist BLOB,
    shape_feat BLOB,
    real_diameter_mm REAL DEFAULT 0.0,
    image_path TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)
""")

# Sales history table
cursor.execute("""
CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    price_per_unit REAL NOT NULL,
    total_amount REAL NOT NULL,
    sold_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)
""")


columns = {r[1] for r in cursor.execute("pragma table_info(products)")}
for key, kind in {"parent_id":"TEXT","color_hist":"BLOB","shape_feat":"BLOB",
                  "real_diameter_mm":"REAL DEFAULT 0.0","profile":"TEXT"}.items():
    if key not in columns:
        cursor.execute(f"ALTER TABLE products ADD COLUMN {key} {kind}")
cursor.execute("""CREATE TABLE IF NOT EXISTS photos (
    product INTEGER REFERENCES products(id) ON DELETE CASCADE,
    angle INTEGER, image BLOB NOT NULL, PRIMARY KEY(product,angle))""")

cursor.executescript("""
CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER REFERENCES customers(id),
    total_paise INTEGER NOT NULL CHECK(total_paise >= 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS bills_by_customer ON bills(customer_id,id);
""")
if 'bill_id' not in {r[1] for r in cursor.execute("PRAGMA table_info(sales)")}:
    cursor.execute("ALTER TABLE sales ADD COLUMN bill_id INTEGER REFERENCES bills(id)")
cursor.execute("CREATE INDEX IF NOT EXISTS sales_by_bill ON sales(bill_id)")
conn.commit()
conn.close()

"""Prints a fingerprint of a Job Manager database, read-only.

Run it before and after a migration on a copy of the real database. Data that the migration
must not change has to keep the same hashes. The hash covers every column, also the stored
mail files. A BLOB column enters the hash as the SHA-256 of each value, so the script never
holds all files in memory.

Usage: python tools/db-snapshot.py <jobs.db>
"""
import hashlib
import json
import pathlib
import sqlite3
import sys


def digest(rows):
    return hashlib.sha256(repr(rows).encode()).hexdigest()[:16]


def blob_digest(value):
    return None if value is None else hashlib.sha256(value).hexdigest()


db = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True)
db.create_function("blob_sha256", 1, blob_digest, deterministic=True)
tables = [row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
result = {"user_version": db.execute("PRAGMA user_version").fetchone()[0], "tables": {}}
for table in tables:
    info = list(db.execute(f"PRAGMA table_info({table})"))
    columns = [row[1] for row in info]
    selected = [f"blob_sha256({row[1]})" if row[2].upper() == "BLOB" else row[1] for row in info]
    rows = db.execute(f"SELECT {', '.join(selected)} FROM {table} ORDER BY 1").fetchall()
    result["tables"][table] = {"rows": len(rows), "hash": digest(rows), "columns": columns}
print(json.dumps(result, indent=2))

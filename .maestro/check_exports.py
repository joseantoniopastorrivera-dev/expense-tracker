"""Checks the .db and .csv files pulled from the app after the export flows."""
import csv
import sqlite3
import sys
from pathlib import Path

results = Path(sys.argv[1])

[db_file] = results.glob("export-db/*.db")
db = sqlite3.connect(db_file)
assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
rows = db.execute(
    "SELECT tipo, importe, impacto_neto, categoria_principal, cuenta FROM v_movimientos_metabase"
).fetchall()
print(db_file.name, rows)
assert rows == [("gasto", 12.5, -12.5, "Alimentación", "Cuenta Principal")]
assert not list(results.glob("export-db/*-wal")), "the export needs a side file"

[csv_file] = results.glob("export-csv/*.csv")
with csv_file.open(encoding="utf-8-sig", newline="") as f:
    rows = list(csv.DictReader(f))
print(csv_file.name, rows)
assert [(r["importe"], r["categoria"]) for r in rows] == [("12.50", "Alimentación")]

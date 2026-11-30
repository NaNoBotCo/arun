#!/usr/bin/env python3
"""Overture building outlines for the whole drawn ground (the terrain grid: lon 104.85-105.00, lat 11.50-11.62)
-> data/raw/buildings.parquet (id, height, num_floors, src, wkt). About 3 minutes; reads the public Overture bucket.
Then: python3 tools/make-buildings.py

Until 30 Nov 2026 the cut was lon 104.890-104.965, lat 11.525-11.600, an 8 km square round the centre:
91,807 of the 216,189 buildings Overture has on the drawn ground.
"""
import duckdb, json, os
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
RELEASE = '2026-11-18.0'
# a city (ARUN_CITY=<id>): the pack's extent, files under cities/<id>/raw; Phnom Penh: the terrain grid, files under data/raw
city = os.environ.get('ARUN_CITY')
if city:
    g = json.loads((ROOT / 'cities' / city / 'city.json').read_text())['extent']
    RAW = ROOT / 'cities' / city / 'raw'
else:
    g = json.loads((ROOT / 'data/terrain.json').read_text())['grid']
    RAW = ROOT / 'data/raw'
con = duckdb.connect()
con.execute("install httpfs; load httpfs; install spatial; load spatial; set s3_region='us-west-2';")
out = RAW / 'buildings.parquet'
out.parent.mkdir(parents=True, exist_ok=True)
con.execute(f"""copy (select id, height, num_floors, sources[1].dataset as src, ST_AsText(geometry) as wkt
  from read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type=building/*', hive_partitioning=1)
  where bbox.xmin > {g['west']} and bbox.xmax < {g['east']} and bbox.ymin > {g['south']} and bbox.ymax < {g['north']})
  to '{out}' (format parquet)""")
print(con.execute(f"select count(*) from '{out}'").fetchone()[0], 'buildings ->', out)

#!/usr/bin/env python3
"""Water polygons (rivers, lakes, ponds) from the Overture Maps base theme for a city's drawn ground
-> cities/<id>/raw/water.json: {release, features: [{id, subtype, class, wkt}]}, each clipped to the extent plus 0.01 degrees.
ARUN_CITY=<id> python3 tools/fetch-water.py   (Phnom Penh's water comes from the Phnom Penh map files; this is for a city pack)
Overture Maps base theme: ODbL 1.0 (OpenStreetMap and Daylight sources)."""
import duckdb, json, os
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
RELEASE = '2026-11-18.0'
city = os.environ['ARUN_CITY']
g = json.loads((ROOT / 'cities' / city / 'city.json').read_text())['extent']
PAD = 0.01
W, S, E, N = g['west'] - PAD, g['south'] - PAD, g['east'] + PAD, g['north'] + PAD
con = duckdb.connect()
con.execute("install httpfs; load httpfs; install spatial; load spatial; set s3_region='us-west-2';")
rows = con.execute(f"""select id, subtype, class, sources[1].dataset, sources[1].license, ST_AsText(ST_Intersection(geometry, ST_MakeEnvelope({W}, {S}, {E}, {N}))) as wkt
  from read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=base/type=water/*', hive_partitioning=1)
  where bbox.xmin < {E} and bbox.xmax > {W} and bbox.ymin < {N} and bbox.ymax > {S}
    and ST_GeometryType(geometry) in ('POLYGON', 'MULTIPOLYGON') and coalesce(subtype, '') <> 'human_made'""").fetchall()
feats = [{'id': r[0], 'subtype': r[1], 'class': r[2], 'dataset': r[3], 'license': r[4], 'wkt': r[5]} for r in rows if r[5] and (r[5].startswith('POLYGON') or r[5].startswith('MULTIPOLYGON'))]
out = ROOT / 'cities' / city / 'raw' / 'water.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps({'release': RELEASE, 'features': feats}))
kinds, lic = {}, {}
for f in feats:
    kinds[f['subtype']] = kinds.get(f['subtype'], 0) + 1; k = f'{f["dataset"]} {f["license"]}'; lic[k] = lic.get(k, 0) + 1
print(len(feats), 'water polygons', json.dumps(kinds), 'licence fields in the data:', json.dumps(lic), '->', out)

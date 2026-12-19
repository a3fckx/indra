"""Build the offline tile locator from the unmodified Source Cooperative index on stdin.

curl -fsS https://data.source.coop/tge-labs/aef/v1/annual/aef_index.csv | python3 scripts/index-alphaearth.py
The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind.
Source Cooperative / Taylor Geospatial, CC BY 4.0. Only tile IDs and coverage are retained.
"""
from hashlib import sha256
import gzip
import json
from pathlib import Path
import re
import sys

digest = sha256()
index = {}
for i, line in enumerate(sys.stdin.buffer):
    digest.update(line)
    if not i:
        continue
    crs, path, year, zone, w, s, e, n, *_ = line.decode().split('",')[-1].split(',')
    x, y = int(w) - 500000, int(s) - (10000000 if zone.endswith('S') else 0)
    assert x % 81920 == y % 81920 == 0
    assert int(e) - int(w) == int(n) - int(s) == 81920
    x, y = x // 81920, y // 81920
    name, dy, dx = path.split('/')[-1].split('-')
    assert re.fullmatch('x[a-z0-9]{16}', name)
    assert dy == f'{(y % 2)*8192:010d}' and dx == f'{(x % 2)*8192:010d}.tiff'
    key = f'{year}/{zone}/{x//2}/{y//2}'
    parent = index.setdefault(key, [name, 0])
    assert parent[0] == name
    parent[1] |= 1 << ((y % 2)*2 + x % 2)
if digest.hexdigest() != 'fbd62784d9375d60188a2765cc0b4280a9ff72e12c3bc8f97123953b2fa5a276':
    raise ValueError("Source index changed. Review coverage and orientation before updating.")
dest = Path(__file__).resolve().parents[1] / "prototype/service/earth/tiles.json.gz"
data = json.dumps(index, sort_keys=True, separators=(',', ':')).encode()
with gzip.GzipFile(filename='', mode='wb', fileobj=dest.open('wb'), mtime=0) as out:
    out.write(data)
print(i, 'tiles', len(index), 'parents', sha256(data).hexdigest())

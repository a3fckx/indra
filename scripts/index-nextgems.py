# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.2.6", "numcodecs==0.15.1"]
# ///
"""Index one public NextGEMS store for fast, checked plotting without a login."""
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlencode

import numpy as np
from numcodecs import Blosc

SEARCH = "https://gems.dkrz.de/api/freva-nextgen/databrowser/data-search/nextgems/uri"
SOURCE = "https://s3.waterpark.dkrz.de/nextgems/healpix/ngc3028/P1D/level_3.zarr"
PLAN = dict(
    filters=dict(project="waterpark", experiment_id="nextgems", simulation_id="ngc3028",
                 frequency="1day", variable_id="tas"),
    source=SOURCE, grid="HEALPix NSIDE 8 NESTED", days=2010, cells=768, unit="K",
    statistic="Daily equal-area mean and percentage of cells strictly above 300 K",
    check="Daily mean equals the mean of 12 equal-sized face means",
    tolerance=1e-10,
)
digest = lambda raw: hashlib.sha256(raw).hexdigest()
encode = lambda item: json.dumps(item, sort_keys=True, separators=(",", ":")).encode()
plan_digest = digest(encode(PLAN))
print("Registered", plan_digest, flush=True)
hashes = {}

def read(url, limit):
    with urlopen(url, timeout=55) as response:
        raw = response.read(limit + 1)
    if len(raw) > limit:
        raise ValueError("Unexpected object size")
    return raw

def fetch(name):
    value = read(SOURCE + "/" + name, 10_000_000)
    hashes[name] = digest(value)
    return value

matches = read(SEARCH + "?" + urlencode(PLAN["filters"]), 32_768).decode().splitlines()
if matches.count(SOURCE) != 1:
    raise ValueError("Run missing from the public catalogue")
meta = json.loads(fetch(".zmetadata"))["metadata"]
grid = meta["crs/.zattrs"]
assert grid["grid_mapping_name"] == "healpix" and grid["healpix_nside"] == 8
assert grid["healpix_order"] == "nest"
assert meta["time/.zattrs"]["units"] == "seconds since 1970-01-01"
assert meta["time/.zattrs"]["calendar"] == "proleptic_gregorian"
assert meta["tas/.zattrs"]["units"] == "K"
assert meta["tas/.zattrs"]["_ARRAY_DIMENSIONS"] == ["time", "cell"]

def column(name, shape, dtype):
    schema = meta[name + "/.zarray"]
    assert schema["shape"] == schema["chunks"] == shape
    assert schema["dtype"] == dtype and schema["order"] == "C"
    assert schema["compressor"]["id"] == "blosc" and not schema["filters"]
    data = Blosc().decode(fetch(name + "/0" * len(shape)))
    return np.frombuffer(data, dtype).reshape(shape)

time = column("time", [2010], "<i4").astype("datetime64[s]")
assert np.all(np.diff(time) == np.timedelta64(1, "D"))
values = column("tas", [2010, 768], "<f4").astype(float)
assert np.isfinite(values).all()
means = values.mean(axis=1)
faces = values.reshape(2010, 12, 64).mean(axis=2).mean(axis=1)
np.testing.assert_allclose(means, faces, rtol=0, atol=PLAN["tolerance"])
counts = (values > 300).sum(axis=1)
days = [[str(day), float(mean), int(n)] for day, mean, n in zip(time.astype("datetime64[D]"), means, counts)]
packet = dict(plan=PLAN, planDigest=plan_digest, hashes=hashes, days=days)
path = Path(__file__).resolve().parents[1] / "prototype/service/nextgems.json"
path.write_bytes(encode(packet))
print(digest(path.read_bytes()), days[0], days[-1])

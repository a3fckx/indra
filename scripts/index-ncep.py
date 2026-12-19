# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.2.6", "netCDF4==1.7.2"]
# ///
"""Import 60 complete years of monthly precipitation rates from NOAA PSL."""

import calendar
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

import netCDF4 as nc
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "prototype"
PLAN = dict(
    source="https://downloads.psl.noaa.gov/Datasets/ncep.reanalysis.derived/surface_gauss/prate.sfc.mon.mean.nc",
    years=[1961, 2020],
    units="kg m-2 s-1",
    field="prate",
    scale=86400,
    grid="Gaussian 94 x 192",
    temporal="Gregorian day-weighted complete calendar years",
    check="Annual global mean from the zonal profile matches direct area and day weighted monthly means",
    tolerance=1e-10,
    coordinateToleranceDegrees=0.001,
    plausibleGlobalRangeMmDay=[1, 5],
)


def encode(x):
    return json.dumps(
        x, sort_keys=True, allow_nan=False, separators=(",", ":")
    ).encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, label):
    if not condition:
        raise ValueError(label)


def download():
    # The provider supports byte ranges. Require one consistent representation
    # and check every interval before opening the NetCDF or committing a cache.
    url = PLAN["source"]
    with urlopen(Request(url, method="HEAD"), timeout=60) as response:
        size = int(response.headers["Content-Length"])
        stamp = response.headers["Last-Modified"]
    require(stamp and 0 < size < 100 * 1024**2, "Unexpected source headers")
    step = 1024**2

    def part(start):
        end = min(start + step, size) - 1
        req = Request(url, headers={"Range": f"bytes={start}-{end}"})
        for attempt in range(3):
            try:
                with urlopen(req, timeout=90) as r:
                    require(
                        r.status == 206
                        and r.headers["Content-Range"] == f"bytes {start}-{end}/{size}"
                        and r.headers["Last-Modified"] == stamp,
                        "Inconsistent source ranges",
                    )
                    chunk = r.read(step + 1)
                if len(chunk) == end - start + 1:
                    return chunk
            except OSError:
                if attempt == 2:
                    raise
        raise ValueError("Incomplete precipitation data")

    with ThreadPoolExecutor(max_workers=4) as pool:
        return b"".join(pool.map(part, range(0, size, step)))


def main():
    plan_digest = digest(encode(PLAN))
    print("Plan", plan_digest, flush=True)
    filename = ROOT / ".indra/figures/noaa.nc"
    if not filename.exists():
        filename.parent.mkdir(parents=True, exist_ok=True)
        filename.write_bytes(download())
    with nc.Dataset(filename) as ds:
        t = ds["time"]
        require(
            getattr(t, "calendar", "standard")
            in ("standard", "gregorian", "proleptic_gregorian"),
            "Calendar",
        )
        stamps = [(d.year, d.month) for d in nc.num2date(t[:], t.units)]
        var = ds[PLAN["field"]]
        require(
            ds.dataset_title == "NCEP-NCAR Reanalysis 1"
            and var.statistic == "Mean"
            and var.level_desc == "Surface"
            and var.dimensions == ("time", "lat", "lon")
            and var.units.lower() in ("kg/m^2/s", "kg m-2 s-1"),
            "Precipitation rate",
        )
        lat = ds["lat"][:][::-1]
        nodes, weights = np.polynomial.legendre.leggauss(94)
        require(
            np.allclose(
                lat,
                np.rad2deg(np.arcsin(nodes)),
                atol=PLAN["coordinateToleranceDegrees"],
                rtol=0,
            )
            and np.allclose(ds["lon"][:], np.arange(192) * 360 / 192),
            "Grid",
        )
        start, end = PLAN["years"]
        expected = [(year, m) for year in range(start, end + 1) for m in range(1, 13)]
        first = stamps.index(expected[0])
        require(
            stamps[first : first + len(expected)] == expected
            and len(set(stamps)) == len(stamps),
            "Incomplete months",
        )
        values = var[first : first + len(expected), ::-1, :]
        require(
            not np.ma.is_masked(values) and np.isfinite(values).all(),
            "Missing precipitation",
        )
        values = np.asarray(values, dtype=float)
    records = []
    for i, year in enumerate(range(start, end + 1)):
        days = [calendar.monthrange(year, m)[1] for m in range(1, 13)]
        block = values[i * 12 : i * 12 + 12]
        zonal = np.average(block.mean(axis=2), axis=0, weights=days)
        global_mean = np.average(zonal, weights=weights) * PLAN["scale"]
        reference = (
            np.average(
                np.average(block, axis=1, weights=weights).mean(axis=1), weights=days
            )
            * PLAN["scale"]
        )
        low, high = PLAN["plausibleGlobalRangeMmDay"]
        require(
            low < global_mean < high
            and abs(global_mean - reference) < PLAN["tolerance"],
            "Global check",
        )
        records.append([year, sum(days), zonal.tolist()])
    payload = encode(
        dict(
            plan=PLAN,
            planDigest=plan_digest,
            lat=lat.tolist(),
            weights=weights.tolist(),
            pr=records,
            hashes={"prate.sfc.mon.mean.nc": digest(filename.read_bytes())},
        )
    )
    print("Snapshot", digest(payload))
    (ROOT / "service/ncep.json").write_bytes(payload)


if __name__ == "__main__":
    main()

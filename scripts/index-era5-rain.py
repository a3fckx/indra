# /// script
# requires-python = ">=3.9"
# dependencies = ["numpy==1.26.4", "numcodecs==0.12.1"]
# ///
"""Rebuild ERA5 annual precipitation using daily tp and an hourly reference.

Contains modified Copernicus Climate Change Service information, via DKRZ
Waterpark. ERA5 hourly single levels, DOI 10.24381/cds.adbb2d47, CC BY 4.0.
The European Commission and ECMWF are not responsible for this use.
"""
from datetime import date
from hashlib import sha256
import io
import json
import os
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from numcodecs import Blosc

root = Path(__file__).resolve().parents[1] / "prototype"
cache = Path(os.environ.get("INDRA_ERA5_CACHE", root / ".indra/era5/precipitation"))
reference = Path(os.environ.get("INDRA_ERA5_REFERENCE", cache / "hourly1"))
base = "https://s3.waterpark.dkrz.de/reanalysis/healpix/era5/"
plan = dict(source=base + "P1D/level_4.zarr", reference=base + "PT1H/level_0.zarr",
            hourly=base + "PT1H/level_4.zarr",
            years=[1961, 2020], field="pr", original="tp", units="mm/day",
            grid="HEALPix NSIDE 16, sorted by latitude then longitude, annual means",
            conversion="Reverse 1000/3600 to recover daily depth in m, multiply by 1000 for mm",
            check="Each day's 12 parent means vs sum of hourly depths ending 01 through 00 UTC",
            repair="Rebuild complete years failing the daily check from hourly depths at the same resolution",
            tolerance_mm_day=0.05, arithmetic_mm_day=1e-10)
encode = lambda v: json.dumps(v, sort_keys=True, allow_nan=False, separators=(",", ":")).encode()
digest = lambda data: sha256(data).hexdigest()
hashes = {}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fetch(key, source):
    folder = {"reference": reference, "source": cache / "daily16", "hourly": cache / "hourly16"}[source]
    name = ("hourly-" if source == "reference" else "") + key.replace("/", "-")
    path = folder / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(plan[source] + "/" + key, timeout=300) as response:
            data = response.read(32 * 1024**2)
            require(response.status == 200 and len(data) == int(response.headers.get("Content-Length", len(data))),
                    "Incomplete response for " + key)
        require(0 < len(data) < 32 * 1024**2, key)
        path.write_bytes(data)
    data = path.read_bytes()
    hashes[source + "/" + key] = digest(data)
    return data


def read_grid(source):
    hours = source != "source"
    meta = json.loads(fetch(".zmetadata", source))["metadata"]
    crs, tp, time = (meta[k + "/.zattrs"] for k in ["crs", "pr", "time"])
    nside = 1 if source == "reference" else 16
    require(meta[".zattrs"]["source_id"] == "ERA-5" and
            crs["healpix_nside"] == nside and crs["healpix_order"] == "nested" and
            tp["orig_short_name"] == "tp" and tp["orig_units"] == "m" and
            tp["conversion"] == "1000.0/3600.0" and tp["units"] == "kg m-2 s-1" and
            tp["_ARRAY_DIMENSIONS"] == ["time", "cell"] and
            not {"add_offset", "scale_factor"}.intersection(tp) and
            time["calendar"] == "proleptic_gregorian" and
            time["units"] == ("hours since 1940-01-01" if hours else "days since 1940-01-01T12:00:00"),
            "Unexpected source grid, calendar or accumulation convention")

    def read(name, start, end):
        spec = meta[name + "/.zarray"]
        shape = spec["chunks"]
        require(spec["order"] == "C" and spec["compressor"]["id"] == "blosc" and
                spec["dtype"] == ("<i8" if name == "time" else "<f8") and not spec["filters"] and
                spec["shape"][0] >= end and (name != "pr" or
                (shape[1:] == spec["shape"][1:] == [12 * nside**2] and spec["fill_value"] == "NaN")),
                "Unexpected Zarr layout")
        size = shape[0]
        for i in range(start // size, (end - 1) // size + 1):
            key = f"{name}/{i}" + (".0" if len(shape) == 2 else "")
            raw = Blosc().decode(fetch(key, source))
            arr = np.frombuffer(raw, dtype=spec["dtype"]).reshape(shape)
            block = arr[max(0, start - i * size):end - i * size]
            require(np.isfinite(block).all(), "Missing data in " + key)
            yield block
    return read


def main():
    print("Plan", digest(encode(plan)), flush=True)
    daily, hour = read_grid("source"), read_grid("reference")
    first, last = plan["years"]
    offsets = [(date(y, 1, 1) - date(1940, 1, 1)).days for y in range(first, last + 2)]
    start, end = offsets[0], offsets[-1]
    lo, hi = start * 24 + 1, end * 24 + 1
    for read, a, b in [(daily, start, end), (hour, lo, hi)]:
        require(np.array_equal(np.concatenate(list(read("time", a, b))), np.arange(a, b)),
                "Incomplete or duplicate dates")
    # Sum the 24 hour-ending accumulations for each UTC day. Never read P1M.
    ref = np.concatenate(list(hour("pr", lo, hi))).reshape(-1, 24, 12).sum(axis=1) * 3600
    lat, lon = (np.concatenate(list(daily(k, 0, 3072))) for k in ["latitude", "longitude"])
    lon = (lon + 180) % 360 - 180
    rings, counts = np.unique(lat, return_counts=True)
    order = np.lexsort((lon, lat))
    starts = np.cumsum(counts) - counts
    require(len(rings) == 63 and np.allclose(rings, -rings[::-1]) and np.max(np.abs(rings)) < 90, "HEALPix rings")
    for i, n in zip(starts, counts):
        require(np.allclose(np.diff(lon[order[i:i+n]]), 360 / n), "Longitude spacing")
    fine = read_grid("hourly")
    for key in ["latitude", "longitude"]:
        require(np.array_equal(np.concatenate(list(daily(key, 0, 3072))),
                               np.concatenate(list(fine(key, 0, 3072)))),
                "Daily and hourly cells differ")

    def depths(read, a, b):
        result = np.empty((b - a, len(order)))
        pos = 0
        for block in read("pr", a, b):
            result[pos:pos+len(block)] = block * 3600
            pos += len(block)
        require(pos == b - a, "Missing samples")
        return result

    def parents(values):
        return values.reshape(len(values), 12, 256).mean(axis=2)

    mm = depths(daily, start, end)
    error = np.abs(parents(mm) - ref)
    failed = error > plan["tolerance_mm_day"]
    rebuilt = []
    for year, a, b in zip(range(first, last+1), offsets, offsets[1:]):
        if not failed[a-start:b-start].any():
            continue
        left, right = a * 24 + 1, b * 24 + 1
        require(np.array_equal(np.concatenate(list(fine("time", left, right))),
                               np.arange(left, right)), "Hourly time mismatch")
        mm[a-start:b-start] = depths(fine, left, right).reshape(-1, 24, len(order)).sum(axis=1)
        rebuilt.append(year)
    residual = parents(mm) - ref
    maximum = float(np.abs(residual).max())
    require(maximum <= plan["tolerance_mm_day"], "Daily audit failed")
    months = np.array([(date(y, m, 1) - date(first, 1, 1)).days
                       for y in range(first, last+1) for m in range(1, 13)])
    monthly = np.add.reduceat(residual, months, axis=0) / np.diff(np.r_[months, len(mm)])[:, None]
    month_max = float(np.abs(monthly).max())
    require(month_max <= plan["tolerance_mm_day"], "Monthly audit failed")
    checks = dict(rawFailures=int(failed.sum()), rawMax=float(error.max()), rebuilt=rebuilt,
                  daily=int(ref.size), dailyMax=maximum, monthly=int(monthly.size), monthlyMax=month_max)
    print(checks, flush=True)

    years = np.array([mm[a-start:b-start].mean(axis=0)[order] for a, b in zip(offsets, offsets[1:])])
    profiles = np.add.reduceat(years, starts, axis=1) / counts
    require(np.all(years >= 0) and np.allclose(np.average(profiles, axis=1, weights=counts),
            years.mean(axis=1), rtol=0, atol=plan["arithmetic_mm_day"]), "Zonal means")
    buf = io.StringIO()
    header = "latitude,longitude," + ",".join(map(str, range(first, last+1)))
    np.savetxt(buf, np.column_stack([lat[order], lon[order], years.T]), fmt="%.8f",
               delimiter=",", header=header, comments="")
    output = buf.getvalue().encode("ascii")
    buf.seek(0)
    saved = np.loadtxt(buf, skiprows=1, delimiter=",")
    require(np.max(np.abs(saved[:, 2:].T - years)) < 5.1e-9 and
            len(np.unique(saved[:, 0])) == len(rings), "CSV precision")
    metadata = dict(
        label="ERA5 total precipitation (tp)", start=f"{first}-01-01", end=f"{last}-12-31",
        url="https://doi.org/10.24381/cds.adbb2d47", unit=plan["units"],
        note=("Annual mean daily total precipitation rate in mm/day. One equal-area HEALPix NSIDE 16 "
              "cell per row, global coverage. latitude and longitude are cell centres in degrees, "
              "longitude in [-180,180). 63 latitude rings, equal cell weights, no cosine correction. "
              "Remaining column names are calendar years as strings. Weight annual rates by calendar "
              "days in each year for period averages. No subannual values or country masks."),
        attribution="Contains modified Copernicus Climate Change Service information via DKRZ Waterpark. "
                    "CC BY 4.0. The European Commission and ECMWF are not responsible for this use.",
        sha256=digest(output), rows=len(saved), plan=plan, planDigest=digest(encode(plan)),
        checks=checks, hashes=hashes)
    dest = root / "service/tables"
    dest.mkdir(exist_ok=True)
    (dest / "era5-tp.csv").write_bytes(output)
    (dest / "era5-tp.json").write_text(json.dumps(metadata, indent=2, sort_keys=True, allow_nan=False) + "\n")
    print("Verified", metadata["sha256"], len(output), "bytes")


if __name__ == "__main__":
    main()

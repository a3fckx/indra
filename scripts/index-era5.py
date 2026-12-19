# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.2.6", "numcodecs==0.15.1"]
# ///
"""Rebuild the bounded, public ERA5 inputs for Indra. No credentials required."""

import sys
import calendar
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from numcodecs import Blosc

ROOT = Path(__file__).resolve().parents[1] / "prototype"
BASE = "https://s3.waterpark.dkrz.de/reanalysis/healpix/era5/P1M/level_5.zarr"
HOURLY = "https://s3.waterpark.dkrz.de/reanalysis/healpix/era5/PT1H/level_0.zarr"
PLAN = dict(
    source=BASE,
    hourly=HOURLY,
    monthlyFactor=3600,
    hourlyFactor=86400,
    checkHourly="Require every monthly parent cell within 0.05 mm/day of the hourly stream",
    maxHourlyDifference=0.05,
    grid="HEALPix nested NSIDE 32",
    calendar="proleptic_gregorian",
    pr=[1961, 2020],
    tas=[2023, 2023],
    units={"pr": "kg m-2 s-1", "tas": "K"},
    reduction="Complete monthly means weighted by days. Average pr over equal-area rings.",
    check="Ring means weighted by population must recover each global mean",
    tolerance=1e-10,
)
# The optional audit is separate from the temperature-only public snapshot.
AUDIT = "--audit-precipitation" in sys.argv
if not AUDIT:
    PLAN = dict(
        source=BASE,
        grid=PLAN["grid"],
        calendar=PLAN["calendar"],
        tas=[2023, 2023],
        units={"tas": "K"},
        reduction="Gregorian day-weighted mean of 12 complete months",
        check="Global annual temperature must equal the day-weighted mean of monthly global means",
        tolerance=1e-10,
    )
encode = lambda obj: json.dumps(
    obj, sort_keys=True, allow_nan=False, separators=(",", ":")
).encode()
digest = lambda raw: hashlib.sha256(raw).hexdigest()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def main():
    plan_digest = digest(encode(PLAN))
    print("Plan", plan_digest, flush=True)
    cache = ROOT / ".indra/era5" / plan_digest
    cache.mkdir(parents=True, exist_ok=True)
    hashes = {}

    def fetch(key, base=BASE):
        name = ("hourly-" if base == HOURLY else "") + key
        path = cache / name.replace("/", "-")
        if not path.exists():
            with urlopen(base + "/" + key, timeout=90) as response:
                data = response.read(32 * 1024**2)
            require(0 < len(data) < 32 * 1024**2, key)
            path.write_bytes(data)
        data = path.read_bytes()
        hashes[name] = digest(data)
        return data

    meta = json.loads(fetch(".zmetadata"))["metadata"]
    crs = meta["crs/.zattrs"]
    require(
        crs["grid_mapping_name"] == "healpix"
        and crs["healpix_nside"] == 32
        and crs["healpix_order"] == "nested",
        "Unexpected grid",
    )
    require(meta[".zattrs"]["source_id"] == "ERA-5", "Expected ERA5")
    time = meta["time/.zattrs"]
    require(
        time["calendar"] == PLAN["calendar"]
        and time["units"] == "days since 1940-01-01 12:00:00",
        "Time units",
    )

    def chunk(name, index, base=BASE):
        spec = (meta if base == BASE else hour)[name + "/.zarray"]
        shape = spec["chunks"]
        require(
            spec["order"] == "C"
            and spec["compressor"]["id"] == "blosc"
            and not spec["filters"]
            and spec["dtype"] == ("<i8" if name == "time" else "<f8"),
            name,
        )
        raw = fetch(f"{name}/{index}" + (".0" if len(shape) == 2 else ""), base)
        return np.frombuffer(Blosc().decode(raw), dtype=spec["dtype"]).reshape(shape)

    months = meta["time/.zarray"]["shape"][0]
    size = meta["time/.zarray"]["chunks"][0]
    times = np.concatenate(
        [chunk("time", i) for i in range((months + size - 1) // size)]
    )[:months]
    dates = [
        (dt.date(1940, 1, 1) + dt.timedelta(days=int(n))).strftime("%Y-%m")
        for n in times
    ]
    lat, lon = (chunk(name, 0) for name in ("latitude", "longitude"))
    rings, group, counts = np.unique(lat, return_inverse=True, return_counts=True)
    require(
        len(lat) == len(lon) == 12288
        and len(rings) == 127
        and np.allclose(rings, -rings[::-1])
        and np.all(np.abs(lat) <= 90),
        "Ring coordinates",
    )
    lon = (lon + 180) % 360 - 180
    order = np.lexsort((lon, lat))
    starts = np.cumsum(counts) - counts
    for i, n in zip(starts, counts):
        require(
            np.allclose(np.diff(lon[order[i : i + n]]), 360 / n),
            "Uneven longitude spacing",
        )

    if AUDIT:
        # Monthly source tp is m/day, but this snapshot reports the hourly
        # conversion 1000/3600. Test the inverse transformation against PT1H
        # before accepting ANY of the monthly records. Never infer it by magnitude.
        hour = json.loads(fetch(".zmetadata", HOURLY))["metadata"]
        require(
            hour["crs/.zattrs"]["healpix_nside"] == 1
            and hour["crs/.zattrs"]["healpix_order"] == "nested"
            and hour[".zattrs"]["source_id"] == "ERA-5"
            and hour["pr/.zattrs"]["units"] == "kg m-2 s-1"
            and hour["pr/.zarray"]["chunks"] == [174762, 12]
            and hour["pr/.zarray"]["dtype"] == "<f8"
            and hour["time/.zattrs"]["units"] == "hours since 1940-01-01"
            and hour["time/.zattrs"]["calendar"] == PLAN["calendar"],
            "Hourly reference",
        )

        # Hour-ending accumulations cover 01:00 through 00:00 the next day.
        def hour_start(year):
            return (dt.date(year, 1, 1) - dt.date(1940, 1, 1)).days * 24 + 1

        lower, upper = hour_start(1961), hour_start(2021)

        def interval(name):
            size = hour[f"{name}/.zarray"]["chunks"][0]
            start = lower // size
            indices = range(start, (upper - 1) // size + 1)
            with ThreadPoolExecutor(max_workers=4) as pool:
                buf = np.concatenate(
                    list(pool.map(lambda i: chunk(name, i, HOURLY), indices))
                )
            return buf[lower % size : lower % size + upper - lower]

        require(
            np.array_equal(interval("time"), np.arange(lower, upper)),
            "Hourly calendar mismatch",
        )
        hourly = interval("pr")
        require(
            hourly.shape == (upper - lower, 12) and np.isfinite(hourly).all(),
            "Missing hours",
        )
        validation = []
        monthly_attrs = meta["pr/.zattrs"]
        require(
            monthly_attrs["orig_short_name"] == "tp"
            and monthly_attrs["orig_units"] == "m"
            and monthly_attrs["conversion"] == "1000.0/3600.0",
            "Recheck monthly unit conversion",
        )

    def annual(name):
        attrs, spec = (meta[name + "/" + suffix] for suffix in (".zattrs", ".zarray"))
        require(
            attrs["units"] == PLAN["units"][name]
            and attrs["frequency"] == "mon"
            and attrs["_ARRAY_DIMENSIONS"] == ["time", "cell"]
            and "time: mean" in attrs["cell_methods"]
            and spec["shape"] == [months, 12288]
            and spec["chunks"][1] == 12288
            and spec["fill_value"] == "NaN"
            and not {"scale_factor", "add_offset"}.intersection(attrs),
            name,
        )
        first, last = PLAN[name]
        expected = [f"{y}-{m:02}" for y in range(first, last + 1) for m in range(1, 13)]
        start = dates.index(expected[0])
        require(
            dates[start : start + len(expected)] == expected
            and len(set(dates)) == len(dates),
            "Incomplete or duplicate calendar",
        )
        width = spec["chunks"][0]
        indices = range(start // width, (start + len(expected) - 1) // width + 1)
        with ThreadPoolExecutor(max_workers=3) as pool:
            data = np.concatenate(list(pool.map(lambda i: chunk(name, i), indices)))
        data = data[start % width : start % width + len(expected)]
        require(np.isfinite(data).all(), "Missing values")
        for offset, year in enumerate(range(first, last + 1)):
            weights = [calendar.monthrange(year, m)[1] for m in range(1, 13)]
            if name == "pr":
                pos = hour_start(year) - lower
                for i, days in enumerate(weights):
                    coarse = (
                        data[offset * 12 + i].reshape(12, 1024).mean(axis=1)
                        * PLAN["monthlyFactor"]
                    )
                    ref = (
                        hourly[pos : pos + days * 24].mean(axis=0)
                        * PLAN["hourlyFactor"]
                    )
                    pos += days * 24
                    validation.extend(abs(coarse - ref).tolist())
            values = np.average(
                data[offset * 12 : offset * 12 + 12], axis=0, weights=weights
            )
            reference = np.average(
                data[offset * 12 : offset * 12 + 12].mean(axis=1), weights=weights
            )
            require(
                abs(values.mean() - reference) < PLAN["tolerance"],
                "Annual mean mismatch",
            )
            yield year, sum(weights), values

    if AUDIT:
        for year, days, field in annual("pr"):
            profile = np.bincount(group, weights=field) / counts
            require(
                abs(np.average(profile, weights=counts) - field.mean())
                * PLAN["monthlyFactor"]
                < PLAN["tolerance"],
                "Global mean",
            )
        misses = sum(v > PLAN["maxHourlyDifference"] for v in validation)
        print(
            "Hourly cross-check",
            len(validation),
            "max error",
            max(validation),
            "misses",
            misses,
        )
        require(
            len(validation) == 8640 and np.isfinite(validation).all() and not misses,
            "Monthly vs hourly units failed",
        )
        return
    _, _, temperature = next(annual("tas"))
    result = dict(
        plan=PLAN,
        planDigest=plan_digest,
        hashes=hashes,
        lat=rings.tolist(),
        count=counts.tolist(),
        west=lon[order[starts]].tolist(),
        tas=temperature[order].tolist(),
    )
    payload = encode(result)
    print("Snapshot", digest(payload))
    (ROOT / "service/era5.json").write_bytes(payload)


if __name__ == "__main__":
    main()

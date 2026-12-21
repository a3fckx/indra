# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["cdsapi==0.7.7", "earthkit-data==1.4.0", "xarray==2026.12.0", "netcdf4==1.7.3"]
# ///
"""Monthly ERA5 2 m temperature. Run with uv run era5-cds.py --help.
Review https://cds.climate.copernicus.eu/how-to-api and accept the dataset
terms in your own CDS account before using --retrieve. Keep credentials local.
"""
import argparse
import hashlib
import json
from pathlib import Path

DATASET = "reanalysis-era5-single-levels-monthly-means"


def request(year):
    return {
        "product_type": ["monthly_averaged_reanalysis"],
        "variable": ["2m_temperature"],
        "year": [str(year)],
        "month": [f"{m:02}" for m in range(1, 13)],
        "time": ["00:00"],
        "data_format": "grib",
        "download_format": "unarchived",
    }


def main():
    parser = argparse.ArgumentParser(description="Print a CDS plan by default. No network request until --retrieve.")
    parser.add_argument("--year", type=int, default=2023)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--retrieve", action="store_true", help="Retrieve GRIB with your configured CDS account")
    modes.add_argument("--file", type=Path, help="Open an existing GRIB with Earthkit offline")
    args = parser.parse_args()
    if not 1940 <= args.year <= 9999:
        parser.error("Use a four-digit ERA5 year from 1940 onwards.")
    plan = {"dataset": DATASET, "request": request(args.year)}
    digest = hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()
    if not args.file:
        print(json.dumps({**plan, "plan_sha256": digest}, indent=2))
    if args.retrieve:
        import cdsapi
        target = Path(f"era5-t2m-{args.year}-{digest[:8]}.grib")
        if target.exists():
            parser.error("Target exists. Use --file to inspect it.")
        cdsapi.Client().retrieve(DATASET, plan["request"], str(target))
    elif args.file:
        target = args.file
    else:
        return
    import earthkit.data as ekd
    with target.open("rb") as stream:
        print("GRIB SHA-256", hashlib.file_digest(stream, "sha256").hexdigest())
    fields = ekd.from_source("file", str(target))
    print(fields.to_xarray())


if __name__ == "__main__":
    main()

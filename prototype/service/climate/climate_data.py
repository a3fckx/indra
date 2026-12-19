"""Read the bundled climate snapshots with ordinary NumPy, pandas and xarray."""
from pathlib import Path
import json
import numpy as np
import pandas as pd
import xarray as xr

root = Path(__file__).resolve().parent / "inputs"
def load(name):
    return json.loads((root / name).read_text())

def rain():
    meta = load("ncep.json")
    values = np.fromfile(root / "ncep-annual.f64", dtype="<f8").reshape(60,94,192)
    return xr.DataArray(values, dims=["year","lat","lon"],
        coords={"year":np.arange(1961,2021), "lat":meta["lat"],
                "lon":(np.arange(192)*360/192+180)%360-180,
                "weight":("lat", meta["weights"])},
        attrs={"units":"mm/day","source":"NCEP/NCAR Reanalysis 1"},name="prate").sortby("lon")

def era5():
    r = load("era5.json")
    lon = np.concatenate([west + np.arange(n)*360/n for n,west in zip(r["count"],r["west"])])
    return pd.DataFrame({"lat": np.repeat(r["lat"],r["count"]), "lon":(lon+180)%360-180,
                         "temperature_C":np.asarray(r["tas"])-273.15})

def nextgems():
    df = pd.DataFrame(load("nextgems.json")["days"], columns=["date","temperature_K","hot_cells"])
    df["date"] = pd.to_datetime(df.date)
    return df.set_index("date").loc["2021":"2024"]

def eerie():
    series = [pd.Series(dict(member["rows"]),name=member["id"].split(".")[2][:2])
              for member in load("dkrz.json")["series"]]
    df = pd.concat(series,axis=1)
    df.index = pd.to_datetime(df.index)
    return df.loc["2016":"2030"]

def coasts(ax):
    limits = ax.get_xlim(), ax.get_ylim()
    for line in load("coast.json"):
        ax.plot(*np.array(line).T, color="#273c40", linewidth=0.65)
    ax.set_xlim(*limits[0])
    ax.set_ylim(*limits[1])


def mpi():
    """CMIP6 MPI-ESM1-2-LR r1i1p1f1, annual precipitation, 1961–2020."""
    meta = load("mpi.json")
    grid = np.fromfile(root / "mpi-annual.f64", dtype="<f8").reshape(60,96,192)
    years = np.arange(1961,2021)
    return xr.DataArray(grid, dims=["year","lat","lon"],
        coords={"year":years,"lat":meta["lat"],"lon":(np.array(meta["lon"])+180)%360-180,
                "weight":("lat",meta["area"]),
                "experiment":("year",np.where(years<=2014,"historical","ssp245"))},
        name="pr", attrs={"units":"mm/day","source":meta["attribution"],
        "member":"r1i1p1f1","model":"MPI-ESM1-2-LR"}).sortby("lon")


def ifs():
    """EERIE IFS-FESOM2-SR SSP2-4.5 monthly global 2 m temperature in °C."""
    frame = pd.read_csv(root / "ifs-2023.csv", index_col="month", parse_dates=["month"])
    return frame

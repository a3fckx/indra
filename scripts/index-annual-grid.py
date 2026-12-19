# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.2.6", "netCDF4==1.7.2"]
# ///
"""Build the annual spatial kernel input from the same pinned file as index-ncep.py."""
import calendar, hashlib, json
from pathlib import Path
import numpy as np
import netCDF4 as nc

base = Path(__file__).resolve().parents[1]/"prototype"
sha = lambda b: hashlib.sha256(b).hexdigest()
plan = dict(source="0dd5bf2985db448c47b73df2fe0c8000fd75638a9b4c9a91f6a8d905c2517780",
            reference="79d4c644f5583e51f504286a5e426726311d2f283635480a816eb0b62294ac20",
            hypothesis="Every day-weighted annual grid reproduces the registered zonal profile",
            tolerance_mm_day=1e-10, shape=[60,94,192], first_year=1961,
            units="mm/day", order="year, latitude ascending, longitude east from zero", dtype="<f8")
print("Plan", sha(json.dumps(plan, sort_keys=True).encode()), flush=True)
path = base/".indra/figures/noaa.nc"
ref = (base/"service/ncep.json").read_bytes()
assert sha(path.read_bytes()) == plan["source"] and sha(ref) == plan["reference"]
ref = json.loads(ref)
with nc.Dataset(path) as ds:
    time = ds["time"]
    dates = [(d.year,d.month) for d in nc.num2date(time[:],time.units)]
    first = dates.index((1961,1))
    assert dates[first:first+720] == [(y,m) for y in range(1961,2021) for m in range(1,13)]
    assert np.array_equal(ds["lat"][::-1],ref["lat"]) and np.array_equal(ds["lon"][:],np.arange(192)*360/192)
    raw = ds["prate"][first:first+720,::-1,:]
    assert not np.ma.is_masked(raw) and np.isfinite(raw).all()
    fields = []
    for i,(year,nd,zonal) in enumerate(ref["pr"]):
        days = [calendar.monthrange(year,m)[1] for m in range(1,13)]
        assert year == 1961+i and sum(days) == nd
        annual = np.average(np.array(raw[i*12:i*12+12],float),axis=0,weights=days)*86400
        assert np.max(abs(annual.mean(axis=1)-np.array(zonal)*86400)) < plan["tolerance_mm_day"]
        fields.append(annual)
out = np.asarray(fields,dtype=plan["dtype"])
assert list(out.shape) == plan["shape"]
print("Grid",sha(out.tobytes()))
out.tofile(base/"service/ncep-annual.f64")

# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["xarray==2026.12.0", "numpy==2.5.5", "zarr==3.4.2", "numcodecs==0.17.1", "requests==2.34.2", "pandas==3.1.2"]
# ///
"""Recompute the ICON comparison from pinned public chunks without changing the record."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import csv, io, json, math, struct, sys, tempfile
from pathlib import Path
import numpy as np
import requests
import xarray as xr
from numcodecs import get_codec
from requests.adapters import HTTPAdapter

HERE = Path(__file__).resolve().parent
ROOT = 'https://s3.waterpark.dkrz.de/misc/wcrp-hackathon/ICON/d3hp003.zarr/P1D_mean_z{z}_atm/'
WINDOWS = {'first': 0, 'later': 200}
KEYS = ['.zmetadata', 'time/0'] + [f'tas/{start//4+i}.0' for start in WINDOWS.values() for i in range(8)]
MANIFEST = json.loads((HERE/'inputs.json').read_text())

def require(test, reason):
    if not test:
        raise ValueError(reason)

def materialize(base, path):
    z, key = path.split('/', 1)
    dst = base/path
    if not dst.exists():
        with requests.Session() as session:
            session.mount('https://', HTTPAdapter(max_retries=2))
            resp = session.get(ROOT.format(z=z)+key, timeout=30)
            resp.raise_for_status()
            data = resp.content
        require(sha256(data).hexdigest() == MANIFEST[path]['sha256'], 'Source changed '+path)
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(data)
    require(sha256(dst.read_bytes()).hexdigest() == MANIFEST[path]['sha256'], 'Checksum mismatch '+path)

def read_window(base, z, start):
    folder = base/str(z)
    meta = json.loads((folder/'.zmetadata').read_bytes())['metadata']
    for key in ('.zgroup','.zattrs'):
        (folder/key).write_text(json.dumps(meta[key]))
    n = 12 * 4**z
    crs = meta['crs/.zattrs']
    require((crs['grid_mapping_name'],crs['healpix_order'],crs['healpix_nside']) ==
            ('healpix','nest',2**z), 'Grid mismatch')
    require(meta['time/.zattrs']['calendar']=='proleptic_gregorian', 'Calendar mismatch')
    with xr.open_zarr(str(folder), consolidated=True, chunks=None, zarr_format=2) as ds:
        field = ds.tas.isel(time=slice(start,start+32)).load().astype('float64')
        require(field.attrs['units']=='K' and field.attrs['hiopy::time_method']=='mean', 'Wrong quantity')
        require(field.dims==('time','cell') and field.shape==(32,n), 'Incomplete coverage')
        require(np.isfinite(field.values).all(), 'Nonfinite values')
        require((np.diff(field.time.values)==np.timedelta64(1,'D')).all(), 'Time gap')
        means = field.mean('cell').values
        area = (field>300).mean('cell').values * 100
        stamps = field.time.values
    # Separate raw array reading and arithmetic. Both routes share the Blosc codec and source.
    arr = meta['tas/.zarray']
    require(arr['chunks']==[4,n] and arr['dtype']=='<f4' and arr['order']=='C', 'Unexpected layout')
    codec = get_codec(arr['compressor'])
    for block in range(8):
        raw = codec.decode((folder/f'tas/{start//4+block}.0').read_bytes())
        for j,row in enumerate(struct.iter_unpack(f'<{n}f',raw)):
            idx = block*4+j
            require(abs(math.fsum(row)/n-means[idx])<1e-10, 'Mean mismatch')
            require(abs(100*sum(x>300 for x in row)/n-area[idx])<1e-10, 'Area mismatch')
    return stamps, means, area, field.values

def compare(base):
    paths = [f'{z}/{k}' for z in [0,3] for k in KEYS]
    require(set(paths)==set(MANIFEST), 'Unexpected manifest')
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda path: materialize(base,path), paths))
    buf = io.StringIO()
    out = csv.writer(buf,lineterminator='\n')
    out.writerow(['window','record','time_label','z0_K','z3_K','abs_K','z0_pct','z3_pct','abs_pp'])
    for name,start in WINDOWS.items():
        t,m,a,v = read_window(base,0,start)
        t3,m3,a3,v3 = read_window(base,3,start)
        require(np.array_equal(t,t3), 'Misaligned time')
        d,e = abs(m-m3),abs(a-a3)
        print(name,t[0],t[-1], 'mean passes',sum(d<=.001),'worst K',d.max(),
              'area passes',sum(e<=1),'worst pp',e.max(),'average pp',e.mean(),
              'max parent error K',abs(v-v3.reshape(32,12,64).mean(2)).max())
        for i in range(32):
            out.writerow([name,start+i,str(t[i]).split('.')[0]] + [f'{x[i]:.12f}' for x in (m,m3,d,a,a3,e)])
    return buf.getvalue()

if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as work:
        result = compare(Path(work))
    require(result==(HERE/'daily.csv').read_text(), 'Recalculation differs from daily.csv')
    print('All 64 records matched the archived table.')

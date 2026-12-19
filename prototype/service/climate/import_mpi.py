# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy==2.2.6", "numcodecs==0.15.1"]
# ///
"""Run with uv run import_mpi.py CACHE. The cache holds public Zarr chunks.
Reproduce the derived snapshot only if the published input hashes still match.
"""
import calendar
import datetime as dt
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

import numcodecs
import numpy as np

ROOT = Path(__file__).resolve().parent
CACHE = Path(sys.argv[1])
CACHE.mkdir(parents=True, exist_ok=True)
source = 'https://storage.googleapis.com/cmip6/CMIP6'
experiments = [('CMIP', 'historical', 1961, 2014), ('ScenarioMIP', 'ssp245', 2015, 2020)]
urls = {exp: f'{source}/{group}/MPI-M/MPI-ESM1-2-LR/{exp}/r1i1p1f1/Amon/pr/gn/v20190710/'
        for group, exp, _, _ in experiments}
plan = dict(protocol='indra.mpi-pr/1', urls=urls, experiments=experiments,
            member='r1i1p1f1', grid='gn', input='monthly mean pr (kg m-2 s-1), areacella (m2)',
            output='annual daily rate (mm/day), native grid, Gregorian day weights',
            check='Compare monthly-first and grid-first area-weighted global means per year',
            coordinate_tolerance_deg=1e-10,tolerance_mm_day=1e-10)
digest = lambda b: sha256(b).hexdigest()
plan_hash = digest(json.dumps(plan, sort_keys=True).encode())
print('Registered import', plan_hash, flush=True)
manifest = ROOT / 'mpi.json'
pinned = json.loads(manifest.read_text()) if manifest.exists() else None
if pinned and plan_hash != pinned['digest']:
    raise ValueError('The import plan changed')
hashes = {}

def fetch(n, key, area=False):
    url = urls[n]
    if area:
        url = url.replace('/Amon/pr/', '/fx/areacella/')
    file = CACHE / (n + ('-area-' + key.replace('/', '_') if area else
                         '.json' if key == '.zmetadata' else '-' + key.replace('/', '_')))
    if not file.exists():
        data = subprocess.check_output(['curl', '-fsS', '--max-time','100','--retry','2',
                                        '--max-filesize','80000000',url+key])
        file.write_bytes(data)
    raw = file.read_bytes()
    hashes[url+key] = digest(raw)
    if pinned and hashes[url+key] != pinned['hashes'][url+key]:
        raise ValueError('Changed source: ' + url + key)
    return raw

def require(condition, label):
    if not condition:
        raise ValueError(label)

def load(exp, start, end):
    metadata = [json.loads(fetch(exp, '.zmetadata', area))['metadata'] for area in (False, True)]
    for md in metadata:
        a = md['.zattrs']
        require((a['experiment_id'],a['variant_label'],a['source_id'],a['grid_label']) ==
                (exp, plan['member'], 'MPI-ESM1-2-LR', 'gn'), 'member or grid mismatch')
    md, fixed = metadata
    if exp == 'ssp245':
        a = md['.zattrs']
        require(a['parent_experiment_id']=='historical' and a['parent_variant_label']==plan['member']
                and a['parent_source_id']=='MPI-ESM1-2-LR' and a['branch_time_in_parent']==60265, 'branch mismatch')
    def array(var, i=0, area=False):
        s = metadata[area][var+'/.zarray']
        require(s['order']=='C' and s['compressor']['id']=='blosc' and not s['filters'], 'encoding')
        key=var+'/'+str(i)+'.0'*(len(s['shape'])-1)
        raw = numcodecs.Blosc().decode(fetch(exp,key,area))
        return np.frombuffer(raw,dtype=s['dtype']).reshape(s['chunks'])
    lat, lon, cell = array('lat'),array('lon'),array('areacella',area=True)
    require(np.allclose(array('lat',area=True),lat,rtol=0,atol=plan['coordinate_tolerance_deg']) and np.array_equal(array('lon',area=True),lon)
            and np.all(np.diff(lat)>0) and len(lat)==96 and np.array_equal(lon,np.arange(192)*1.875), 'coordinates')
    require(fixed['areacella/.zattrs']['units']=='m2' and np.all(cell>0) and
            np.all(cell==cell[:,:1]) and 5e14<cell.sum(dtype=float)<5.2e14, 'cell area')
    v = md['pr/.zattrs']
    require(v['units']=='kg m-2 s-1' and v['standard_name']=='precipitation_flux' and
            v['_ARRAY_DIMENSIONS']==['time','lat','lon'] and 'time: mean' in v['cell_methods'], 'pr')
    t, bounds = array('time'), array('time_bnds')
    require(md['time_bnds/.zattrs']['units']=='days since 1850-01-01' and
            md['time/.zattrs']['calendar']=='proleptic_gregorian','calendar')
    origin = dt.datetime.fromisoformat(md['time/.zattrs']['units'].split('hours since ')[1])
    since = dt.datetime(1850,1,1)
    stride = md['pr/.zarray']['chunks'][0]
    weights = cell.astype(float)
    weights /= weights.sum()
    fields, errors = [], []
    chunk = -1
    for year in range(start,end+1):
        annual = np.zeros(cell.shape)
        monthly = 0.
        days = 365+calendar.isleap(year)
        for month in range(1,13):
            first = dt.datetime(year,month,1)
            length = calendar.monthrange(year,month)[1]
            day = (first-since).days
            idx, = np.flatnonzero(bounds[:,0]==day)
            require(bounds[idx,1]==day+length and
                    origin+dt.timedelta(hours=int(t[idx]))==first+dt.timedelta(days=length/2), 'time coverage')
            if idx//stride!=chunk:
                chunk = idx//stride
                block = array('pr',chunk)
            rate = block[idx%stride].astype(float)*86400
            require(np.isfinite(rate).all() and rate.min()>-0.001 and rate.max()<1000,'missing or implausible pr')
            annual += rate*length/days
            monthly += float(np.sum(rate*weights))*length/days
        fields.append(annual)
        errors.append(abs(float(np.sum(annual*weights))-monthly))
    require(max(errors)<plan['tolerance_mm_day'],'aggregation')
    return lat,lon,cell[:,0],fields,max(errors)

if __name__=='__main__':
    h,s = [load(exp, start, end) for _,exp,start,end in experiments]
    require(all(np.array_equal(x,y) for x,y in zip(h[:3],s[:3])), 'experiments have different grids')
    grid=np.array(h[3]+s[3],dtype='<f8')
    require(grid.shape==(60,96,192),'annual coverage')
    raw=grid.tobytes()
    if pinned:
        require(digest(raw)==pinned['annual_sha256'],'snapshot mismatch')
    receipt=dict(plan=plan,digest=plan_hash,hashes=hashes,annual_sha256=digest(raw),lat=h[0].tolist(),
                 lon=h[1].tolist(),area=h[2].tolist(),max_error=max(h[-1],s[-1]),
                 attribution='Wieners et al. (2019), MPI-M MPI-ESM1.2-LR, ESGF CMIP6. Native monthly pr reduced to annual means by Indra, CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/',
                 citations=['https://doi.org/10.22033/ESGF/CMIP6.6595','https://doi.org/10.22033/ESGF/CMIP6.6693'])
    (ROOT/'mpi-annual.f64').write_bytes(raw)
    manifest.write_text(json.dumps(receipt,indent=2,sort_keys=True)+'\n')
    print('Verified',grid.shape,receipt['max_error'],receipt['annual_sha256'])

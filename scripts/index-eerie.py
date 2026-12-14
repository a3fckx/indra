# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numcodecs==0.17.1", "numpy==2.5.5"]
# ///
"""Refresh the bounded public cloud index and two EERIE monthly series atomically."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
import json, math, struct, subprocess
from numcodecs import blosc

BASE = "https://km-scale-cloud.dkrz.de/datasets"
GUIDE = "https://easy.gems.dkrz.de/simulations/EERIE/eerie_data-access_online.html"
IDS = [f"icon-esm-er.highres-future-ssp245.r{i}i1p1f1.atmos.native.mon" for i in (2, 3)]
PLAN = dict(provider=BASE, ids=IDS, variable="tas_gmean", units="K",
            hypothesis="The mean of monthly r3 minus r2 over shared calendar months is within 0.1 K of zero.",
            toleranceK=0.1, minimumMonths=12, weighting="one vote per shared month")
TARGET = Path(__file__).resolve().parents[1] / 'prototype/service/dkrz.json'

def digest(b):
    return sha256(b).hexdigest()

def fetch(url, limit):
    return subprocess.check_output(["curl","-fsS","--retry","2","--max-time","50",
                                    "--max-filesize",str(limit),url], timeout=160)

def member(name):
    url = BASE + '/' + name + '/kerchunk/'
    raw = fetch(url+'.zmetadata', 1000000)
    hashes = {'.zmetadata':digest(raw)}
    meta = json.loads(raw)['metadata']
    time = meta['time/.zattrs']
    var = meta['tas_gmean/.zattrs']
    if (var['units'] != 'K' or var['long_name'] != 'global mean temperature at 2m'
        or time['calendar'] != 'gregorian' or not time['units'].startswith('minutes since ')):
        raise ValueError('Unexpected time or temperature convention')
    origin = datetime.fromisoformat(time['units'].split('since ')[1])
    def column(key, typ, fmt, tail):
        spec=meta[key+'/.zarray']
        n=spec['shape'][0]
        if (spec['dtype']!=typ or spec['shape'] != [n]+tail or not 12 <= n <= 2000
                or spec['compressor']['id']!='blosc' or spec['filters']
                or spec['chunks'][1:]!=tail or spec['order']!='C'):
            raise ValueError('Changed Zarr layout')
        step=spec['chunks'][0]
        if not 1<=step<=2000 or math.ceil(n/step)>8:
            raise ValueError('Refusing large read')
        values=[]
        for i in range(math.ceil(n/step)):
            part=key+'/'+str(i)+'.0'*len(tail)
            chunk=fetch(url+part, 65536)
            hashes[part]=digest(chunk)
            if int.from_bytes(chunk[4:8],'little')!=step*struct.calcsize('<'+fmt):
                raise ValueError('Unexpected Blosc size')
            values.extend(struct.unpack('<'+str(step)+fmt,blosc.decompress(chunk)))
        return values[:n]
    dates=column('time','<f8','d',[])
    temps=column('tas_gmean','<f4','f',[1,1])
    rows=[[(origin+timedelta(minutes=t)).isoformat(),v] for t,v in zip(dates,temps,strict=True)]
    if any(not math.isfinite(v) or not 200<v<350 for _,v in rows):
        raise ValueError('Missing or invalid temperature')
    months=[d[:7] for d,_ in rows]
    if months!=sorted(set(months)):
        raise ValueError('Nonunique monthly coordinates')
    return dict(id=name,hashes=hashes,rows=rows)

def main():
    planHash=digest(json.dumps(PLAN,sort_keys=True).encode())
    print('plan',planHash,flush=True)
    raw=fetch(BASE,2000000)
    catalog=json.loads(raw)
    if not set(IDS).issubset(catalog) or not all(isinstance(x,str) and 0<len(x)<300 for x in catalog):
        raise ValueError("Dataset IDs changed")
    with ThreadPoolExecutor(2) as pool:
        series=list(pool.map(member, IDS))
    a,b=({d[:7]:v for d,v in s['rows']} for s in series)
    delta=[b[k]-a[k] for k in sorted(a.keys() & b.keys())]
    if len(delta)<PLAN['minimumMonths']:
        raise ValueError('Insufficient overlap')
    result=dict(shared=len(delta),differenceK=sum(delta)/len(delta))
    snapshot=dict(guide=GUIDE,plan=PLAN,planHash=planHash,at=datetime.now(timezone.utc).isoformat(),
                  catalogueHash=digest(raw),catalog=sorted(set(catalog)),series=series,result=result)
    temp=TARGET.with_suffix('.tmp')
    temp.write_text(json.dumps(snapshot,allow_nan=False,indent=1)+'\n')
    temp.replace(TARGET)
    print(len(snapshot['catalog']),[(s['id'],len(s['rows']),s['rows'][0][0],s['rows'][-1][0]) for s in series],result)
if __name__=='__main__':
    main()

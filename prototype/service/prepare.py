"""Run inside the check.py environment. Read the same verified ICON objects."""
from pathlib import Path
import sys, tempfile, hashlib
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'research/icon'))
import check
with tempfile.TemporaryDirectory() as tmp:
    folder=Path(sys.argv[1] if len(sys.argv)>1 else tmp)
    if check.compare(folder)!=(check.HERE/'daily.csv').read_text():
        raise RuntimeError('Snapshot failed to reproduce the published CSV')
    data=b''.join(check.read_window(folder,z,start)[3].astype('<f4').tobytes()
                  for z in (0,3) for start in (0,200))
    Path(__file__).with_name('icon.f32').write_bytes(data)
    print(hashlib.sha256(data).hexdigest())

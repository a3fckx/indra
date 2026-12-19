"""Capture positive model/experiment availability counts, never the climate fields."""

import hashlib
import json
from pathlib import Path
import re
from urllib.request import urlopen

source = "https://www.climate-resource.com/tools/esm-model/cmip7-availability"
plan = {"url": source, "scope": "availability table only", "version": 1}
plan_hash = hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()
print("Plan", plan_hash, flush=True)
with urlopen(source, timeout=180) as response:
    raw = response.read()
html = raw.decode()
stamp = re.search(r'Index built.*?<time dateTime="([^"]+)"', html)
pattern = (
    r'aria-label="([\w.-]+) ([\w.-]+): ([\d,]+) requests?, '
    r'([\d,]+) datasets?, ([\d,]+) members?"'
)
rows = [
    [m, exp, *(int(v.replace(",", "")) for v in counts)]
    for m, exp, *counts in re.findall(pattern, html)
]
if not stamp or not rows or len(set((r[0], r[1]) for r in rows)) != len(rows):
    raise ValueError("Unexpected availability table")
result = dict(
    plan=plan,
    digest=plan_hash,
    at=stamp.group(1),
    rows=rows,
    hash=hashlib.sha256(raw).hexdigest(),
)
print(len(rows), "model and experiment pairs")
target = Path(__file__).resolve().parents[1] / "prototype/service/cmip7.json"
target.write_text(json.dumps(result, separators=(",", ":")) + "\n")

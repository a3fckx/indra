"""Indra portable ICON comparison. Run with Python 3.9+ using only the standard library.

Derived simulated temperatures, MPI-M ICON d3hp003, CC BY 4.0.
Karl-Hermann Wieners, Marco Giorgietta and Siddhant Tibrewal.
https://digital-earths-global-hackathon.github.io/catalog/
https://doi.org/10.1186/s40645-024-00668-1
The embedded binary is a little-endian copy of 64 records at HEALPix zooms 0 and 3.
This checks a calculation against the same fields. It cannot verify weather accuracy.
"""

import base64
import hashlib
import json
import math
import struct
import zlib


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify(payload):
    raw = zlib.decompress(base64.b64decode(payload["data"]))
    if digest(raw) != payload["input"]:
        raise ValueError("Snapshot mismatch")
    result = base64.b64decode(payload["result"])
    if digest(result) != payload["output"]:
        raise ValueError("Comparison digest mismatch")
    reference = json.loads(result)
    field = struct.unpack("<49920f", raw)
    settings = payload["parameters"]
    zoom = settings["zoom"]
    group = 4 ** (3 - zoom)
    method = settings["metric"]
    passed = 0
    worst = 0
    indices = {"both": range(64), "winter": range(32), "summer": range(32, 64)}[
        settings["window"]
    ]

    def mean(x):
        return math.fsum(x) / len(x)

    def hot(x):
        return [100 if v > settings["threshold"] else 0 for v in x]

    def pool(x):
        return [mean(x[k : k + group]) for k in range(0, len(x), group)]

    if len(indices) != len(reference["rows"]):
        raise ValueError("Wrong row count")
    for i, saved in zip(indices, reference["rows"]):
        start = 768 + i * 768
        fine = field[start : start + 768]
        coarse = pool(fine) if zoom else field[i * 12 : i * 12 + 12]
        original = mean(fine if method == "mean" else hot(fine))
        if method == "first":
            test = mean(pool(hot(fine)))
        else:
            test = mean(coarse if method == "mean" else hot(coarse))
        gap = abs(test - original)
        good = gap <= settings["tolerance"]
        passed += good
        worst = max(worst, gap)
        for key, value in [
            ("record", i if i < 32 else 200 + i - 32),
            ("measured", test),
            ("reference", original),
            ("gap", gap),
            ("pass", good),
        ]:
            if not math.isclose(saved[key], value, rel_tol=0, abs_tol=1e-10):
                raise ValueError(f"Mismatch at {i} in {key}")
    verdict = "WITHIN_TOLERANCE" if passed == len(indices) else "OUTSIDE_TOLERANCE"
    if (passed, len(indices), verdict) != (
        reference["passed"],
        reference["total"],
        reference["verdict"],
    ) or abs(worst - reference["maxAbsDifference"]) > 1e-10:
        raise ValueError("Summary mismatch")
    return dict(
        run=payload["id"],
        matched=len(indices),
        passed=passed,
        verdict=verdict,
        worst=worst,
    )


if __name__ == "__main__":
    encoded = "INDRA_PACKAGE"
    print(json.dumps(verify(json.loads(base64.b64decode(encoded)))))

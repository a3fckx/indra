"""Optional local Shunya worker. Accept only scalar examples and typed expressions."""
import hashlib
import json
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(sys.argv[1]) / "src"))
from shunya.kernel import typed_dsl as kernel

revision = hashlib.sha256(Path(kernel.__file__).read_bytes()).hexdigest()


def evaluate(program, pairs):
    def matches(row):
        a, b, expected = row
        result = kernel.run_program(program, [float(a), float(b)], max_steps=32)
        return (result.ok and type(result.value) is float and math.isfinite(result.value)
                and math.isclose(result.value, expected, rel_tol=1e-12, abs_tol=1e-12))
    return sum(map(matches, pairs))


def learn(job):
    rows = job["rows"]
    split = len(rows) // 2
    revisions = []
    if job.get("prior"):
        # The incumbent is frozen. Never retrain on a failed transfer.
        program = kernel.parse_program(job["prior"], ["float", "float"])
        split = 0
    else:
        samples = [([float(a), float(b)], float(y)) for a, b, y in rows[:split]]
        # A bounded counterexample search can use the training window only.
        # All three pair contracts are symmetric under exchange of arguments.
        swapped = [(b, a, y) for a, b, y in rows[:split]]
        for attempt in range(3):
            fit = kernel.synthesize(samples, prims=["add", "sub", "abs", "min", "max"],
                                    enumerate_size=5, enumerate_evals=2500,
                                    population_size=4, generations=0, seed=13)
            program = fit.best.program
            failure = next((pair for pair in swapped if not evaluate(program, [pair])), None)
            if failure is None or attempt == 2:
                break
            revisions.append(dict(rejected=str(program), counterexample=failure))
            a, b, y = failure
            samples.append(([float(a), float(b)], float(y)))
    swapped = [(b, a, y) for a, b, y in rows[:split]]
    return dict(program=str(program), revisions=revisions, symmetric=evaluate(program, swapped)==split, fit=split, fitMatches=evaluate(program, rows[:split]),
                held=len(rows)-split, matches=evaluate(program, rows[split:]),
                probes=len(job["probes"]), probeMatches=evaluate(program, job["probes"]))


def forecast(job):
    # Only historical counts are passed here. No candidate measurements.
    values = [float(x) for x in job["counts"]]
    assert 1 <= len(values) <= 5 and all(0 <= x <= 32 for x in values)
    predictions = []
    for source in job["programs"]:
        assert len(source) <= 320
        program = kernel.parse_program(source, ["float"] * len(values))
        result = kernel.run_program(program, values, max_steps=32)
        if not result.ok or type(result.value) is not float or not 0 <= result.value <= 32:
            raise ValueError("Invalid count forecast")
        predictions.append(result.value)
    return predictions


jobs = json.load(sys.stdin)
if isinstance(jobs, dict) and jobs.get("kind") == "figure":
    op = jobs["op"]
    if op not in ("sub", "mul") or not 1 <= len(jobs["rows"]) <= 12288:
        raise ValueError("Invalid figure operation")
    program = kernel.parse_program(f"({op} x0 x1)", ["float", "float"])
    print(json.dumps(dict(revision=revision, program=str(program),
                          matches=evaluate(program, jobs["rows"]))))
    sys.exit(0)
if isinstance(jobs, dict):
    print(json.dumps(dict(revision=revision, predictions=forecast(jobs))))
    sys.exit(0)
assert len(jobs) <= 24
print(json.dumps(dict(revision=revision, results=[learn(job) for job in jobs])))

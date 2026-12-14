#!/usr/bin/env python3
"""Check UI files against the Indra design system.

Usage: python3 design/check_design.py path/to/file_or_dir [...]
Exit code 1 when a rule fails, so agents and CI can gate on it.

Rules
  1. Colours come from tokens: every #hex in CSS/HTML/TSX must be a token value.
  2. Controls are not pills: border-radius above 10px on a button or input is flagged.
  3. Text is at least 11px.
  4. Every token pair the system promises (text on ground, label on fill) meets WCAG AA 4.5:1 in both themes.
"""
import json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
TOKENS = json.loads((HERE / "tokens.json").read_text())
VALUES = {}
for t in TOKENS["color"]["tokens"]:
    v = t["value"]
    for theme, hexv in (v.items() if isinstance(v, dict) else [("all", v)]):
        if isinstance(hexv, str) and hexv.startswith("#"):
            VALUES[hexv.upper()] = t["name"]
ALLOWED = set(VALUES) | {"#FFFFFF", "#FFF", "#000000"}

def lum(h):
    h = h.lstrip("#")
    if len(h) == 3: h = "".join(c * 2 for c in h)
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

def tok(name, theme):
    for t in TOKENS["color"]["tokens"]:
        if t["name"] == name:
            v = t["value"]
            v = v.get(theme, v.get("paper")) if isinstance(v, dict) else v
            if isinstance(v, str) and v.startswith("{"):
                return tok(v[1:-1], theme)
            return v
    raise KeyError(name)

PAIRS = [("ink", "ground-0"), ("ink", "ground-1"), ("ink-muted", "ground-0"), ("ink-muted", "ground-1"),
         ("ink-faint", "ground-1"), ("fern-ink", "fern"), ("fern-text", "fern-wash"), ("ai", "ground-1"),
         ("heat", "ground-1"), ("moss", "ground-1"), ("ochre", "ground-1")]

def check_pairs():
    bad = []
    for theme in ("paper", "night"):
        for fg, bg in PAIRS:
            r = ratio(tok(fg, theme), tok(bg, theme))
            if r < 4.5:
                bad.append(f"contrast {theme}: {fg} on {bg} = {r:.2f}:1 (needs 4.5)")
    return bad

def check_file(p):
    s = p.read_text(errors="replace")
    out = []
    for m in re.finditer(r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b", s):
        h = m.group(0).upper()
        if h not in ALLOWED:
            line = s.count("\n", 0, m.start()) + 1
            out.append(f"{p}:{line}: colour {h} is outside the tokens")
    for m in re.finditer(r"(button|\.btn|input|select)[^{]*\{[^}]*border-radius:\s*(\d+)px", s):
        if int(m.group(2)) > 10:
            line = s.count("\n", 0, m.start()) + 1
            out.append(f"{p}:{line}: control radius {m.group(2)}px; use 7, 8 or 10px")
    for m in re.finditer(r"font-size:\s*(\d+(?:\.\d+)?)px", s):
        if float(m.group(1)) < 11:
            line = s.count("\n", 0, m.start()) + 1
            out.append(f"{p}:{line}: text {m.group(1)}px is below 11px")
    return out

def main(args):
    problems = check_pairs()
    for a in args or ["."]:
        p = pathlib.Path(a)
        files = [p] if p.is_file() else [f for f in p.rglob("*") if f.suffix in {".css", ".html", ".tsx", ".jsx", ".svelte", ".vue"}]
        for f in files:
            if f.name in {"tokens.css", "components.css"}:
                continue
            problems += check_file(f)
    print("\n".join(problems) if problems else "design check passed")
    return 1 if problems else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

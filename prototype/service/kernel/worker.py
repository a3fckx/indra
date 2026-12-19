"""One disposable Docker container per researcher/project/chat.
The container, not the Python interpreter, is the isolation boundary.
"""
import ast
import base64
from contextlib import redirect_stdout, redirect_stderr
from io import BytesIO, StringIO
import json
from pathlib import Path
import sys
import traceback

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import xarray as xr

sys.path.insert(0,"/opt")
from figure_review import review_image
from climate_data import rain, era5, nextgems, eerie, coasts, mpi, ifs

scope = dict(__name__="__main__", np=np, pd=pd, xr=xr, plt=plt, rain=rain, mpi=mpi, ifs=ifs,
             era5=era5, nextgems=nextgems, eerie=eerie, coasts=coasts)
class Log(StringIO):
    def write(self,text):
        super().write(text[:max(0,6000-self.tell())])
        return len(text)

def run(cell):
    out, images, visual = Log(), [], []
    plt.close("all")
    plt.rcdefaults()
    plt.rcParams.update({"figure.figsize":(8,4.6), "figure.dpi":110, "axes.spines.top":False,
        "axes.spines.right":False, "axes.titlelocation":"left", "axes.titlepad":12,
        "axes.prop_cycle":plt.cycler(color=["#166556","#43549a","#b65530","#b28a20"])})
    code = cell["code"]
    try:
        with redirect_stdout(out), redirect_stderr(out):
            for name, body in cell["files"].items():
                Path("/tmp",name).write_text(body)
            if cell.get("csv"):
                scope["data"] = pd.read_csv(cell["csv"])
            tree = ast.parse(code,filename="cell.py")
            last = tree.body.pop().value if tree.body and isinstance(tree.body[-1],ast.Expr) else None
            exec(compile(tree,"cell.py","exec"),scope)
            if last is not None:
                value = eval(compile(ast.Expression(last),"cell.py","eval"),scope)
                if value is not None and not plt.get_fignums():
                    print(repr(value)[:3000])
            if len(plt.get_fignums()) > 3:
                raise ValueError("Use up to three figures per cell.")
            for n in plt.get_fignums():
                fig = plt.figure(n)
                if max(fig.get_size_inches()) > 20:
                    raise ValueError("Keep the figure within 20 inches.")
                png = BytesIO()
                fig.savefig(png, format="png", dpi=120, bbox_inches="tight")
                visual.append(review_image(fig, png))
                images.append(base64.b64encode(png.getvalue()).decode())
            if sum(map(len,images)) > 1400000:
                raise ValueError("Reduce the figure size or number of panels.")
        return {"output":out.getvalue(),"images":images,"visual":visual,"error":""}
    except BaseException as exc:
        return {"output":out.getvalue(),"images":[],"error": "".join(traceback.format_exception(exc,limit=-4))[-1600:]}
    finally:
        plt.close("all")

for line in sys.stdin:
    cell = json.loads(line)
    result = run(cell)
    print(json.dumps(dict(result,nonce=cell["nonce"])),flush=True)

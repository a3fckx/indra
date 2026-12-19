"""Inspect the rendered artists and pixels. These are presentation checks only."""
from itertools import combinations

import matplotlib.pyplot as plt
import numpy as np
from PIL import Image


def visible_labels(labels, renderer):
    return [t.get_window_extent(renderer) for t in labels if t.get_visible() and t.get_text().strip()]


def collision(a, b):
    return (min(a.x1, b.x1) - max(a.x0, b.x0) > 2 and
            min(a.y1, b.y1) - max(a.y0, b.y0) > 2)


def scan(fig):
    fig.canvas.draw()
    renderer = fig.canvas.get_renderer()
    issues = set()
    labels = visible_labels(fig.texts, renderer)
    axes = [ax for ax in fig.axes if ax.get_visible() and ax.get_label() != "<colorbar>"]
    if not any(ax.has_data() or ax.tables for ax in axes):
        issues.add("empty")
    for ax in axes:
        if not ax.axison:
            continue
        for axis, key in ((ax.xaxis, "x_ticks"), (ax.yaxis, "y_ticks")):
            if not axis.get_visible():
                continue
            ticks = visible_labels(axis.get_ticklabels(), renderer)
            if any(collision(a, b) for a, b in zip(ticks, ticks[1:])):
                issues.add(key)
            labels.extend(visible_labels([axis.label, axis.get_offset_text()], renderer))
        labels.extend(visible_labels([ax.title, ax._left_title, ax._right_title], renderer))
        if ax.get_legend() is not None:
            labels.append(ax.get_legend().get_window_extent(renderer))
        lines = [line for line in ax.lines if line.get_visible()]
        if lines and not (ax.collections or ax.images or ax.patches):
            if not any(np.isfinite(line.get_xydata()).all(axis=1).any() for line in lines):
                issues.add("no_values")
    labels.extend(legend.get_window_extent(renderer) for legend in fig.legends)
    if any(collision(a, b) for a, b in combinations(labels, 2)):
        issues.add("labels")
    if any(b.width > fig.bbox.width * 1.02 for b in labels):
        issues.add("wide")
    return issues


def refine_figures():
    """Resolve common layout defects without dropping values or changing units."""
    from figure_layout import fit_captions
    for number in plt.get_fignums():
        fig = plt.figure(number)
        before = scan(fig)
        fig._indra_initial_layout = before
        if "x_ticks" in before:
            for ax in fig.axes:
                if ax.get_label() != "<colorbar>":
                    ax.tick_params(axis="x", labelrotation=45)
                    for tick in ax.get_xticklabels():
                        tick.set_ha("right")
        if "labels" in before or "wide" in before or fig.texts:
            fit_captions()
        if "x_ticks" in scan(fig):
            for ax in fig.axes:
                if ax.get_label() != "<colorbar>":
                    ax.tick_params(axis="x", labelrotation=90)
                    for tick in ax.get_xticklabels():
                        tick.set_ha("center")
        if "x_ticks" in before:
            fit_captions()


def review_image(fig, png):
    """Check the actual PNG as well as artist positions in display coordinates."""
    try:
        issues = scan(fig)
        png.seek(0)
        with Image.open(png) as image:
            image.thumbnail((512, 512))
            if image.convert("L").getextrema()[0] == image.convert("L").getextrema()[1]:
                issues.add("blank")
        initial = getattr(fig, "_indra_initial_layout", set())
        return {"issues": sorted(issues), "corrected": sorted(initial - issues)}
    except Exception:
        return {"issues": ["unavailable"], "corrected": []}

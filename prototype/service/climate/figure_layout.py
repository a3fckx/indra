"""Keep figure-level source notes legible when saving with bbox_inches='tight'."""
import textwrap
import matplotlib.pyplot as plt


def fit_captions():
    """Measure and, when necessary, wrap footnotes below the axes and labels."""
    for number in plt.get_fignums():
        fig = plt.figure(number)
        if not fig.axes or not fig.texts:
            continue
        fig.canvas.draw()
        renderer = fig.canvas.get_renderer()
        axes = [a for a in fig.axes if a.get_visible()]
        bounds = [a.get_tightbbox(renderer) for a in axes]
        bounds = [b for b in bounds if b is not None]
        if not bounds:
            continue
        width, height = fig.bbox.size
        floor = min(b.y0 for b in bounds)
        baseline = min(a.bbox.y0 for a in axes)
        notes = [t for t in fig.texts if t.get_visible() and t.get_text().strip()
                 and t.get_transform() is fig.transFigure and not t.get_rotation()
                 and t.get_window_extent(renderer).y0 < baseline]
        for note in sorted(notes, key=lambda t: t.get_position()[1], reverse=True):
            box = note.get_window_extent(renderer)
            if box.y1 > floor - 4 or box.x0 < 0 or box.x1 > width:
                if box.width > width * .94:
                    lines = note.get_text().splitlines()
                    limit = max(10, int(max(map(len, lines)) * width * .88 / box.width))
                    note.set_wrap(False)
                    lines = [textwrap.fill(s, limit, break_long_words=False,
                                           break_on_hyphens=False) for s in lines]
                    note.set_text("\n".join(lines))
                note.set(ha="left", va="top", x=.03, y=(floor-10)/height)
            floor = min(floor, note.get_window_extent(renderer).y0)

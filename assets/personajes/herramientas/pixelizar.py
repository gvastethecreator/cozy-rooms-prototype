"""Turn a 3x3 seated turnaround sheet (magenta bg) into a 64px pixel-art sprite sheet.

Usage: python pixelizar.py <source.png> <out_dir> <target_height_px> [colors] [modo]
modo: caja (default, BOX average) | mayoria (most common colour per cell, thin dark strokes win; idea from ToPixel).
Source grid: columns = frente, espalda, izquierda; rows = quieto, habla, escucha.
Output hoja.png columns: N, Nb (breath), T (talk), L (listen), Lb; rows: frente, espalda, izquierda.
"""
import sys, json
import numpy as np
from PIL import Image

CELL = 64
BASE = 61          # feet baseline row inside the cell
OUTLINE = (24, 18, 22)

def fg_mask(rgb):
    r, g, b = [rgb[..., i].astype(int) for i in range(3)]
    # magenta-ness: high red and blue, low green
    mag = np.minimum(r, b) - g
    return ~((mag > 90) & (r > 120) & (b > 120))

def panels(img):
    rgb = np.asarray(img.convert('RGB'))
    mask = fg_mask(rgb)
    h, w = mask.shape
    out = {}
    prof = mask.sum(1)
    cuts = [0]
    for k in (1, 2):                                                # split rows at the emptiest line near the nominal edge
        n = k * h // 3; lo, hi = n - h // 12, n + h // 12
        cuts.append(lo + int(np.argmin(prof[lo:hi] + 0.001 * np.abs(np.arange(lo, hi) - n))))
    cuts.append(h)
    for row in range(3):
        for col in range(3):
            y0, y1, x0, x1 = cuts[row], cuts[row + 1], col * w // 3, (col + 1) * w // 3
            m = mask[y0:y1, x0:x1].copy()
            # drop sparse noise: keep rows/cols with a few pixels
            ys = np.where(m.sum(1) > 2)[0]; xs = np.where(m.sum(0) > 2)[0]
            by0, by1, bx0, bx1 = y0 + ys[0], y0 + ys[-1] + 1, x0 + xs[0], x0 + xs[-1] + 1
            edge = (ys[0] == 0) or (ys[-1] == m.shape[0] - 1) or (xs[0] == 0) or (xs[-1] == m.shape[1] - 1)
            rgba = np.dstack([rgb[by0:by1, bx0:bx1], (mask[by0:by1, bx0:bx1] * 255).astype(np.uint8)])
            out[(row, col)] = (Image.fromarray(rgba, 'RGBA'), edge)
    return out

def shrink(im, scale):
    w, h = max(1, round(im.width * scale)), max(1, round(im.height * scale))
    a = np.asarray(im).astype(float) / 255
    pre = a.copy(); pre[..., :3] *= pre[..., 3:4]                  # premultiply so magenta fringe can't bleed
    small = np.asarray(Image.fromarray((pre * 255).astype(np.uint8), 'RGBA').resize((w, h), Image.BOX)).astype(float) / 255
    alpha = small[..., 3]
    rgb = np.where(alpha[..., None] > 0, small[..., :3] / np.maximum(alpha[..., None], 1e-6), 0)
    solid = despeckle(alpha >= 0.5)
    return np.clip(rgb * 255, 0, 255).astype(np.uint8), solid

def despeckle(solid, min_px=6):
    """Remove detached blobs smaller than min_px (8-connected)."""
    h, w = solid.shape; seen = np.zeros_like(solid)
    for y0, x0 in zip(*np.nonzero(solid)):
        if seen[y0, x0]: continue
        comp, stack = [], [(y0, x0)]; seen[y0, x0] = True
        while stack:
            y, x = stack.pop(); comp.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True; stack.append((ny, nx))
        if len(comp) < min_px:
            for y, x in comp: solid[y, x] = False
    return solid

def shrink_mayoria(im, scale, npal=28, dark_frac=0.38):
    """Per target pixel: dominant palette colour of the source block; if >= dark_frac of it is dark, take the dominant dark colour."""
    a = np.asarray(im); h0, w0 = a.shape[:2]
    w, h = max(1, round(w0 * scale)), max(1, round(h0 * scale))
    alpha = a[..., 3] > 127
    q = Image.fromarray(a[..., :3]).quantize(colors=npal, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    lab = np.asarray(q); pal = np.asarray(q.getpalette()[:npal * 3], np.uint8).reshape(-1, 3)
    darkpal = (pal @ np.array([.299, .587, .114])) < 70
    ys = np.linspace(0, h0, h + 1).astype(int); xs = np.linspace(0, w0, w + 1).astype(int)
    out = np.zeros((h, w, 3), np.uint8); solid = np.zeros((h, w), bool)
    for j in range(h):
        for i in range(w):
            sl = (slice(ys[j], max(ys[j + 1], ys[j] + 1)), slice(xs[i], max(xs[i + 1], xs[i] + 1)))
            m = alpha[sl]
            if m.mean() < 0.5: continue
            solid[j, i] = True; l = lab[sl][m]
            pick = l[darkpal[l]] if darkpal[l].mean() >= dark_frac else (l[~darkpal[l]] if (~darkpal[l]).any() else l)
            out[j, i] = pal[np.bincount(pick).argmax()]
    return out, despeckle(solid)

def anchor_x(solid):
    ys, xs = np.nonzero(solid)
    low = ys >= ys.min() + 0.6 * (ys.max() - ys.min())               # legs/seat region: stable across poses
    return xs[low].mean()

def place(rgb, solid, ax):
    cell = np.zeros((CELL, CELL, 4), np.uint8)
    ys, xs = np.nonzero(solid)
    dy = BASE - ys.max(); dx = round(CELL / 2 - ax)
    ny, nx = ys + dy, xs + dx
    ok = (ny >= 1) & (ny < CELL - 1) & (nx >= 1) & (nx < CELL - 1)
    cell[ny[ok], nx[ok], :3] = rgb[ys[ok], xs[ok]]; cell[ny[ok], nx[ok], 3] = 255
    return cell, int((~ok).sum())

def outline(cell):
    a = cell[..., 3] > 0
    grow = a.copy()
    grow[1:] |= a[:-1]; grow[:-1] |= a[1:]; grow[:, 1:] |= a[:, :-1]; grow[:, :-1] |= a[:, 1:]
    ring = grow & ~a
    cell[ring, :3] = OUTLINE; cell[ring, 3] = 255
    return cell

def breathe(cell, frac=0.55):
    """Inhale: lift everything above the waist by 1px (duplicate the waist row)."""
    a = cell[..., 3] > 0
    ys = np.nonzero(a.any(1))[0]
    cut = int(ys.min() + frac * (ys.max() - ys.min()))
    out = cell.copy()
    out[ys.min() - 1:cut] = cell[ys.min():cut + 1]
    return out

def quantize(cells, colors):
    strip = np.concatenate(cells, axis=1)
    im = Image.fromarray(strip, 'RGBA')
    opaque = strip[..., 3] > 0
    from PIL import ImageEnhance
    rgbim = ImageEnhance.Color(im.convert('RGB')).enhance(1.35)           # keep saturated hues through the palette cut
    rgbim = ImageEnhance.Contrast(rgbim).enhance(1.08)
    q = rgbim.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, kmeans=3, dither=Image.Dither.NONE)
    rgb = np.asarray(q.convert('RGB')).copy()
    rgb[~opaque] = 0
    out = np.dstack([rgb, np.where(opaque, 255, 0).astype(np.uint8)])
    return np.split(out, len(cells), axis=1)

def main(src, out_dir, target, colors=16, modo='caja'):
    shr_fn = shrink_mayoria if modo == 'mayoria' else shrink
    img = Image.open(src)
    ps = panels(img)
    edges = [k for k, (_, e) in ps.items() if e]
    idle_h = np.median([ps[(0, c)][0].height for c in range(3)])
    scale = target / idle_h
    cells, overflow = {}, 0
    for col in range(3):
        shr = {row: shr_fn(ps[(row, col)][0], scale) for row in range(3)}
        ax = anchor_x(shr[0][1])                                    # one anchor per view so rows don't jitter
        for row in range(3):
            rgb, solid = shr[row]
            ax_row = anchor_x(solid) if col != 2 else ax              # side view: keep the idle anchor
            c, lost = place(rgb, solid, ax_row)
            overflow += lost
            cells[(row, col)] = c
    keys = sorted(cells)
    q = dict(zip(keys, quantize([cells[k] for k in keys], colors - 1)))
    rows = []
    for col in range(3):                                            # sheet row = view
        N, T, L = (outline(q[(r, col)].copy()) for r in range(3))
        rows.append(np.concatenate([N, breathe(N), T, L, breathe(L)], axis=1))
    sheet = np.concatenate(rows, axis=0)
    Image.fromarray(sheet, 'RGBA').save(f'{out_dir}/hoja.png', optimize=True)
    print(json.dumps({'scale': round(scale, 4), 'idle_px': target, 'edge_panels': edges, 'overflow_px': overflow,
                      'colors': int(len(np.unique(sheet[sheet[..., 3] > 0][:, :3], axis=0)))}))

if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], a[1], float(a[2]), int(a[3]) if len(a) > 3 else 16, a[4] if len(a) > 4 else 'caja')

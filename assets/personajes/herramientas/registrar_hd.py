"""Record source UVs in the existing seated 64px coordinate space. Writes JSON only.

Run from any directory: python assets/personajes/herramientas/registrar_hd.py
Uses the original pixelizer's geometry to retain the measured seat contacts.
Source images and existing sprite sheets are never changed.
"""
import hashlib
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image
from pixelizar import fg_mask, shrink, shrink_mayoria, anchor_x


def register(folder):
    manifest = json.loads((folder / 'manifest.json').read_text(encoding='utf-8'))
    post = manifest['generacion']['post']
    target = int(re.search(r'<carpeta>\s+(\d+)', post).group(1))
    shrink_fn = shrink_mayoria if 'mayoria' in post else shrink
    image = Image.open(folder / 'fuente.webp').convert('RGB')
    rgb = np.asarray(image)
    mask = fg_mask(rgb)
    h, w = mask.shape
    profile = mask.sum(1)
    cuts = [0]
    for k in (1, 2):
        n = k * h // 3
        lo, hi = n - h // 12, n + h // 12
        cuts.append(lo + int(np.argmin(profile[lo:hi] + .001 * np.abs(np.arange(lo, hi) - n))))
    cuts.append(h)
    panels = {}
    for row in range(3):
        for col in range(3):
            y0, y1, x0, x1 = cuts[row], cuts[row + 1], col * w // 3, (col + 1) * w // 3
            m = mask[y0:y1, x0:x1]
            ys, xs = np.where(m.sum(1) > 2)[0], np.where(m.sum(0) > 2)[0]
            box = [int(x0 + xs[0]), int(y0 + ys[0]), int(xs[-1] - xs[0] + 1), int(ys[-1] - ys[0] + 1)]
            x, y, cw, ch = box
            rgba = np.dstack([rgb[y:y+ch, x:x+cw], (mask[y:y+ch, x:x+cw] * 255).astype(np.uint8)])
            panels[row, col] = (box, Image.fromarray(rgba, 'RGBA'))
    scale = target / np.median([panels[0, c][1].height for c in range(3)])
    frames = []
    for col in range(3):
        small = [shrink_fn(panels[row, col][1], scale) for row in range(3)]
        anchor = anchor_x(small[0][1])
        view = []
        for row in range(3):
            _, solid = small[row]
            ys = np.nonzero(solid)[0]
            dx = round(32 - (anchor if col == 2 else anchor_x(solid)))
            dy = 61 - int(ys.max())
            view.append({'origen': panels[row, col][0], 'destino': [dx, dy, int(solid.shape[1]), int(solid.shape[0])]})
        frames.append(view)
    return {'tamano': [w, h], 'vistas': frames, 'sha256': hashlib.sha256((folder / 'fuente.webp').read_bytes()).hexdigest()}


if __name__ == '__main__':
    root = Path(__file__).resolve().parent.parent
    ids = json.loads((root / 'catalogo.json').read_text(encoding='utf-8'))
    entries = {name: register(root / name) for name in ids}
    (root / 'registro-hd.json').write_text(json.dumps(entries, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'Registered {len(entries)} original sources and {len(entries) * 9} poses; no images modified.')

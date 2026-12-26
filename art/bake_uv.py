"""Finds the separate pieces of a texture layout and packs them onto a new sheet."""
import numpy as np


def corners(piece):
    start = np.concatenate([[0], np.cumsum([len(f) for f in piece.f])])[:-1]
    return np.concatenate([list(f) for f in piece.f]), start, np.array([len(f) for f in piece.f])


def charts(vi, uv, start, count):
    """Which piece of cloth each face belongs to: faces that share an edge in the picture."""
    parent = list(range(len(start)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a

    key = [(int(v), round(float(a), 5), round(float(b), 5)) for v, (a, b) in zip(vi, uv)]
    edges = {}
    for f, (s, n) in enumerate(zip(start, count)):
        for k in range(n):
            e = frozenset((key[s + k], key[s + (k + 1) % n]))
            if e in edges:
                parent[find(f)] = find(edges[e])
            else:
                edges[e] = f
    return np.array([find(f) for f in range(len(start))])


def shelves(sizes, side, pad=4, density=4096.0):
    """Places rectangles (in any unit) on a square sheet, as large as they fit. Returns [(x, y, turned)] and the scale."""
    while True:
        rects = []
        for i, s in enumerate(sizes):
            w, h = np.maximum(np.ceil(s * density), 1) + 1 + pad
            rects.append((max(w, h), min(w, h), i, h > w))
        rects.sort(key=lambda r: (-r[1], -r[0]))
        rows, top, place = [], 0, {}
        for w, h, i, turned in rects:
            for s in rows:
                if h <= s[1] and s[2] + w <= side:
                    place[i] = (s[2], s[0], turned); s[2] += w
                    break
            else:
                if top + h > side or w > side:
                    break
                rows.append([top, h, w]); place[i] = (0, top, turned); top += h
        if len(place) == len(sizes):
            return place, density
        density *= .97


def pack(pieces, side):
    """Gives every piece a new_uv on one shared sheet."""
    items = []
    for n, (p, weight) in enumerate(pieces):
        vi, start, count = corners(p)
        group = charts(vi, p.uv, start, count)
        p.new_uv = np.zeros_like(p.uv)
        for g in np.unique(group):
            idx = np.concatenate([np.arange(start[f], start[f] + count[f]) for f in np.nonzero(group == g)[0]])
            q = p.uv[idx] - p.uv[idx].min(0)
            items.append((p, idx, q * weight))
    place, density = shelves([q.max(0) for _, _, q in items], side, 6)
    for i, (p, idx, q) in enumerate(items):
        x, y, turned = place[i]
        q = q * density
        p.new_uv[idx] = ((q[:, ::-1] if turned else q) + [x + 3.5, y + 3.5]) / side

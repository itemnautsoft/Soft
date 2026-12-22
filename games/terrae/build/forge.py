"""TERRÆ character forge: sculpt with signed distance fields, paint crisp colour zones, draw ink lines, skin, export GLB."""
import numpy as np, json, struct
from skimage.measure import marching_cubes
import fast_simplification as fs

A = lambda *v: np.array(v, float)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)
def hexc(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
def srgb2lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

# ---------- primitives: each returns f(P)->distance ----------
def cone(a, b, r0, r1, sq=None):
    """tapered capsule; sq=(sx,sy,sz) squashes space around the axis midpoint (>1 = thinner on that axis)"""
    a, b = A(*a), A(*b); ab = b - a; L = ab @ ab + 1e-12; m = (a + b) / 2
    s = None if sq is None else A(*sq)
    def f(P):
        Q = P if s is None else m + (P - m) * s
        aa, bb = (a, b) if s is None else (m + (a - m) * s, m + (b - m) * s)
        d = bb - aa; h = np.clip(((Q - aa) @ d) / (d @ d + 1e-12), 0, 1)
        r = np.linalg.norm(Q - aa - h[:, None] * d, axis=1) - (r0 + (r1 - r0) * h)
        return r if s is None else r / s.max()
    return f
def ell(c, r, rot=None):
    c, r = A(*c), A(*r)
    def f(P):
        Q = P - c
        if rot is not None: Q = Q @ rot
        k0 = np.linalg.norm(Q / r, axis=1); k1 = np.linalg.norm(Q / (r * r), axis=1) + 1e-9
        return k0 * (k0 - 1) / k1
    return f
def box(c, h, r=0.01, rot=None):
    c, h = A(*c), A(*h) - r
    def f(P):
        Q = P - c
        if rot is not None: Q = Q @ rot
        q = np.abs(Q) - h
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return f
def tube(pts, radii, sq=None):
    pts = [A(*p) for p in pts]; segs = [cone(pts[i], pts[i + 1], radii[i], radii[i + 1], sq) for i in range(len(pts) - 1)]
    return lambda P: np.min([s(P) for s in segs], axis=0)
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25
def rotm(x=0, y=0, z=0):
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return A([cy, 0, sy], [0, 1, 0], [-sy, 0, cy]) @ A([1, 0, 0], [0, cx, -sx], [0, sx, cx]) @ A([cz, -sz, 0], [sz, cz, 0], [0, 0, 1])
def spline(pts, n):
    p = np.array(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); m = len(p) - 3; out = []
    for t in np.linspace(0, m - 1e-9, n):
        i = int(t); u = t - i; a, b, c, d = p[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)

class Body:
    """A group of prims joined with smooth unions; each prim is tied to a bone, which also drives skinning."""
    def __init__(s): s.p = []; s.cut = []
    def add(s, f, bone, k=.04): s.p.append((f, bone, k)); return s
    def sub(s, f, k=.01): s.cut.append((f, k)); return s
    def __call__(s, P):
        d = None
        for f, b, k in s.p: v = f(P); d = v if d is None else smin(d, v, k)
        for f, k in s.cut: d = -smin(-d, f(P), k)
        return d
    def grad(s, P, e=.002):
        g = np.stack([s(P + e * np.eye(3)[i]) - s(P - e * np.eye(3)[i]) for i in range(3)], 1)
        return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)
    def project(s, P, it=4):
        P = P.copy()
        for _ in range(it): P -= s.grad(P) * np.clip(s(P), -.03, .03)[:, None]
        return P

class Model:
    def __init__(s, skel):
        s.skel = skel; s.names = list(skel); s.idx = {n: i for i, n in enumerate(s.names)}
        s.main = []; s.ink = []; s.glow = []
        s.adj = {n: {n, skel[n][0]} | {m for m in skel if skel[m][0] == n} for n in skel}
    # ---- skinning
    def weights(s, P, body=None, bone=None, sigma=.022):
        n = len(P)
        if bone is not None:
            J = np.zeros((n, 4), int); W = np.zeros((n, 4)); W[:, 0] = 1
            if isinstance(bone, dict):
                for j, (b, w) in enumerate(bone.items()): J[:, j] = s.idx[b]; W[:, j] = w(P) if callable(w) else w
                W /= W.sum(1, keepdims=True)
            else: J[:, 0] = s.idx[bone]
            return J, W
        bones = sorted({b for _, b, _ in body.p}, key=lambda b: s.idx[b]); D = np.full((n, len(bones)), 9.)
        for f, b, k in body.p: i = bones.index(b); D[:, i] = np.minimum(D[:, i], f(P))
        D -= D.min(1, keepdims=True); W = np.exp(-(D / sigma)); top = D.argmin(1)
        for i, b in enumerate(bones):
            ok = np.array([c in s.adj[b] for c in bones]); W[top == i] *= ok
        o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w[w < .03] = 0; w /= w.sum(1, keepdims=True)
        J = np.array([s.idx[b] for b in bones])[o]
        if J.shape[1] < 4: J = np.pad(J, ((0, 0), (0, 4 - J.shape[1]))); w = np.pad(w, ((0, 0), (0, 4 - w.shape[1])))
        return J, w
    # ---- sculpt
    def sculpt(s, body, lo, hi, h, tris, color, paints=(), bone=None, sigma=.022, keep=None, leafy=0.):
        lo, hi = A(*lo), A(*hi); n = np.ceil((hi - lo) / h).astype(int) + 1
        ax = [lo[i] + h * np.arange(n[i]) for i in range(3)]
        G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
        V = np.concatenate([body(c) for c in np.array_split(G, max(1, len(G) // 200000))]).reshape(n)
        v, f, _, _ = marching_cubes(V, 0, spacing=(h,) * 3); v += lo; f = f[:, ::-1] if _flip(v, f) else f
        if len(f) > tris: v, f = fs.simplify(v.astype(np.float32), f.astype(np.int32), target_count=tris, agg=2); v = v.astype(float); f = f.astype(int)
        v = body.project(v)
        col = np.tile(np.asarray(hexc(color)), (len(f), 1))
        for pt in paints:
            fn, c, w, fine = (list(pt) + [.007, 0][len(pt) - 2:])[:4]
            for _ in range(3 if fine else 0): v, f, col = _refine(v, f, col, fn, fine)
            if fine: v = body.project(v, 2)
            v, f, col, segs = _paint(v, f, col, fn, c)
            if w > 0: s._ribbons(segs, body, w, bone, sigma)
        if keep is not None:
            v, f, col, segs = _paint(v, f, col, keep, -1); m = col[:, 0] >= 0; f, col = f[m], col[m]
            s._ribbons(segs, body, .012, bone, sigma)
        v = body.project(v, 2); N = body.grad(v); J, W = s.weights(v, body, bone, sigma)
        s.main.append((v[f].reshape(-1, 3), N[f].reshape(-1, 3), np.repeat(col, 3, 0), J[f].reshape(-1, 4), W[f].reshape(-1, 4), np.full(len(f) * 3, leafy)))
        return v, f
    def _ribbons(s, segs, body, w, bone, sigma):
        for poly, closed in _chain(segs):
            if len(poly) < 3: continue
            L = np.linalg.norm(np.diff(poly, axis=0), axis=1).sum()
            if L < .03: continue
            m = max(6, int(L / .018)); poly = _resample(np.vstack([poly, poly[:1]]) if closed else poly, m)
            for _ in range(2): poly[1:-1] = (poly[:-2] + 2 * poly[1:-1] + poly[2:]) / 4
            s.ribbon(body, poly, w, taper=0 if closed else .5, bone=bone, sigma=sigma)
    def ribbon(s, body, pts, w, taper=1., bone=None, sigma=.022, off=.0035, target=None):
        P = body.project(np.asarray(pts, float)); N = body.grad(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        S = np.cross(N, T); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9; u = np.linspace(0, 1, len(P))
        ww = w * .5 * ((1 - taper) + taper * np.sin(np.pi * np.clip(u, .02, .98)) ** .6)
        a = P + S * ww[:, None] + N * off; b = P - S * ww[:, None] + N * off
        J, W = s.weights(P, body, bone, sigma); i = np.arange(len(P) - 1); q = []
        for x, k in ((a, i), (b, i), (a, i + 1), (a, i + 1), (b, i), (b, i + 1)): q.append((x[k], N[k], J[k], W[k]))
        st = lambda j: np.stack([c[j] for c in q], 1).reshape(-1, q[0][j].shape[1])
        (s.ink if target is None else target).append((st(0), st(1), np.zeros((len(st(0)), 3)), st(2), st(3)))
    def line(s, body, pts, w=.008, n=14, **k): s.ribbon(body, spline(pts, n), w, **k)
    # ---- explicit polygons (sword, face, star…)
    def poly(s, verts, faces, color, bone, smooth=None, to='main'):
        v = np.asarray(verts, float); T = []; 
        for f in faces:
            for i in range(1, len(f) - 1): T.append((f[0], f[i], f[i + 1]))
        T = np.array(T); tv = v[T]; fn = np.cross(tv[:, 1] - tv[:, 0], tv[:, 2] - tv[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
        if smooth is not None: N = np.array([unit(p - A(*smooth)) for p in tv.reshape(-1, 3)])
        else: N = np.repeat(fn, 3, 0)
        P = tv.reshape(-1, 3); J, W = s.weights(P, bone=bone); c = np.tile(hexc(color), (len(P), 1))
        getattr(s, to).append((P, N, c, J, W))
    # ---- a broad pointed leaf that belongs to a mass (its shading normal comes from the mass)
    def leaf(s, base, d, up, L, w, color, bone, curve=0., mass=None, blend=.8, thick=.24, segs=3, sides=6):
        base, d, up = A(*base), unit(d), A(*up); x = unit(np.cross(up, d)); y = unit(np.cross(d, x)); rings = []
        for i in range(segs):
            t = i / segs; c = base + d * L * t + y * curve * L * t * t; ww = w * .5 * (1 - t) ** .8 * (1 + .55 * np.sin(np.pi * min(1, t * 1.15)))
            a = np.arange(sides) / sides * 2 * np.pi
            rings.append(c + np.outer(np.cos(a), x) * ww + np.outer(np.sin(a), y) * ww * thick * 2)
        tip = base + d * L + y * curve * L; V = np.vstack(rings + [tip[None]]); F = []
        for i in range(segs - 1):
            for j in range(sides): k = (j + 1) % sides; F += [(i * sides + j, i * sides + k, (i + 1) * sides + k), (i * sides + j, (i + 1) * sides + k, (i + 1) * sides + j)]
        for j in range(sides): F.append(((segs - 1) * sides + j, (segs - 1) * sides + (j + 1) % sides, len(V) - 1))
        F = np.array(F); P = V[F].reshape(-1, 3); fn = np.cross(V[F][:, 1] - V[F][:, 0], V[F][:, 2] - V[F][:, 0])
        ax = base + d * L * .4; 
        if (fn * (V[F].mean(1) - ax)).sum() < 0: F = F[:, ::-1]; P = V[F].reshape(-1, 3)
        cen = V[:len(V) - 1].reshape(segs, sides, 3).mean(1); own = P - cen[np.clip(np.argmin(((P[:, None] - cen[None]) ** 2).sum(2), 1), 0, segs - 1)]
        own /= np.linalg.norm(own, axis=1, keepdims=True) + 1e-9
        if mass is not None: m = P - A(*mass); m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-9; N = own * (1 - blend) + m * blend; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        else: N = own
        J, W = s.weights(P, bone=bone); s.main.append((P, N, np.tile(hexc(color), (len(P), 1)), J, W, np.ones(len(P))))
    # ---- export
    def export(s, path, name):
        blob = b''; views = []; acc = []; prims = []; mats = ['main', 'ink', 'glow']
        def put(a, ty, ct, target=None, mm=False, norm=False):
            nonlocal blob
            while len(blob) % 4: blob += b'\0'
            views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, **({'target': target} if target else {}))); blob += a.tobytes()
            e = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=ty)
            if mm: e['min'] = a.min(0).tolist(); e['max'] = a.max(0).tolist()
            if norm: e['normalized'] = True
            acc.append(e); return len(acc) - 1
        tot = 0
        for mi, m in enumerate(mats):
            L = getattr(s, m)
            if not L: continue
            P, N, C, J, W = [np.concatenate([q[i] for q in L]) for i in range(5)]; LF = np.concatenate([q[5] if len(q) > 5 else np.zeros(len(q[0])) for q in L])
            ON = _onormals(P, N) if m == 'main' else N
            Wq = np.round(W * 255).astype(int); Wq[:, 0] += 255 - Wq.sum(1)
            C8 = np.round(np.c_[np.clip(C, 0, 1), np.ones(len(C))] * 255).astype(np.uint8)
            key = np.c_[np.round(P * 1e5), np.round(N * 100), C8, J, Wq].astype(np.int64); _, u, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
            n8 = lambda v, w: np.c_[np.round(np.clip(v, -1, 1) * 127), w * 127].astype(np.int8)
            pr = dict(attributes=dict(POSITION=put(P[u].astype(np.float32), 'VEC3', 5126, 34962, True), NORMAL=put(N[u].astype(np.float32), "VEC3", 5126, 34962),
                      COLOR_0=put(np.c_[srgb2lin(C[u]), np.ones(len(u))].astype(np.float32) if False else _c16(C[u]), 'VEC4', 5123, 34962, norm=True),
                      _ONORMAL=put(n8(ON[u], LF[u]), 'VEC4', 5120, 34962, norm=True), JOINTS_0=put(J[u].astype(np.uint8), 'VEC4', 5121, 34962), WEIGHTS_0=put(Wq[u].astype(np.uint8), 'VEC4', 5121, 34962, norm=True)),
                      indices=put(inv.astype(np.uint16 if len(u) < 65536 else np.uint32), 'SCALAR', 5123 if len(u) < 65536 else 5125, 34963), material=mi); prims.append(pr); tot += len(P) // 3
        ibm = []; nodes = []
        for i, n in enumerate(s.names):
            pa, pos = s.skel[n]; loc = A(*pos) - (A(*s.skel[pa][1]) if pa else 0)
            ch = [s.idx[m] for m in s.names if s.skel[m][0] == n]; nodes.append(dict(name=n, translation=np.round(loc, 5).tolist(), **({'children': ch} if ch else {})))
            M = np.eye(4); M[:3, 3] = -A(*pos); ibm.append(M.T.reshape(-1))
        im = put(np.array(ibm, np.float32), 'MAT4', 5126)
        nodes.append(dict(name=name, mesh=0, skin=0))
        g = dict(asset=dict(version='2.0', generator='TERRAE forge'), scene=0, scenes=[dict(nodes=[0, len(nodes) - 1])], nodes=nodes, meshes=[dict(name=name, primitives=prims)],
                 skins=[dict(joints=list(range(len(s.names))), inverseBindMatrices=im, skeleton=0)], materials=[dict(name=m, doubleSided=m != 'main', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1, baseColorFactor=[1, 1, 1, 1])) for m in mats],
                 accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
        js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob += b'\0' * (-len(blob) % 4)
        open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
        print(f'{name}: {tot} tris, {len(open(path, "rb").read()) // 1024} KB')

def _c16(c): return np.round(np.c_[np.clip(srgb2lin(c), 0, 1), np.ones(len(c))] * 65535).astype(np.uint16)
def _flip(v, f): t = v[f]; return np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() < 0
def _onormals(P, N):
    k = np.round(P * 2000).astype(int); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.reshape(-1)
    S = np.zeros((inv.max() + 1, 3)); np.add.at(S, inv, N); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9; return S[inv]
def _paint(v, f, col, fn, c):
    d = fn(v); d = np.where(np.abs(d) < 1e-6, 1e-6, d); v = list(v); d = list(d); F = []; C = []; segs = []; cache = {}
    cc = np.array([-1., -1, -1]) if isinstance(c, int) and c == -1 else hexc(c)
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            t = d[a] / (d[a] - d[b]); t = min(.97, max(.03, t)); cache[k] = len(v); v.append(v[a] + (v[b] - v[a]) * t); d.append(0.)
        return cache[k]
    for t, k in zip(f, col):
        s = [d[i] < 0 for i in t]
        if all(s): F.append(t); C.append(cc); continue
        if not any(s): F.append(t); C.append(k); continue
        lone = [i for i in range(3) if s.count(s[i]) == 1][0]; a, b, e = t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]; m, n = mid(a, b), mid(a, e)
        ca, cb = (cc, k) if s[lone] else (k, cc); F += [(a, m, n), (m, b, e), (m, e, n)]; C += [ca, cb, cb]; segs.append((m, n))
    v = np.array(v); return v, np.array(F), np.array(C), [(v[a], v[b]) for a, b in segs]
def _refine(v, f, col, fn, L):
    d = np.abs(fn(v)); v = list(v); cache = {}; F = []; C = []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k in cache: return cache[k]
        l = np.linalg.norm(v[a] - v[b]); cache[k] = None
        if l > L and min(d[a], d[b]) < l * 1.1: cache[k] = len(v); v.append((v[a] + v[b]) / 2)
        return cache[k]
    for t, k in zip(f, col):
        a, b, c = t; m = [mid(a, b), mid(b, c), mid(c, a)]; n = sum(q is not None for q in m)
        if n == 0: N = [(a, b, c)]
        elif n == 3: N = [(a, m[0], m[2]), (m[0], b, m[1]), (m[2], m[1], c), (m[0], m[1], m[2])]
        else:
            while not (m[0] is not None and (n == 1 or m[1] is not None)): a, b, c = b, c, a; m = m[1:] + m[:1]
            N = [(a, m[0], c), (m[0], b, c)] if n == 1 else [(m[0], b, m[1]), (a, m[0], m[1]), (a, m[1], c)]
        F += N; C += [k] * len(N)
    return np.array(v), np.array(F), np.array(C)
def _chain(segs):
    key = lambda p: tuple(np.round(p * 1e6).astype(int)); nb = {}; pos = {}
    for a, b in segs:
        ka, kb = key(a), key(b)
        if ka == kb: continue
        pos[ka] = a; pos[kb] = b; nb.setdefault(ka, []).append(kb); nb.setdefault(kb, []).append(ka)
    seen = set(); out = []
    for st in sorted(nb, key=lambda k: len(nb[k]) == 2):
        if st in seen: continue
        path = [st]; seen.add(st); cur = st
        while True:
            nx = [n for n in nb[cur] if n not in seen]
            if not nx: break
            cur = nx[0]; seen.add(cur); path.append(cur)
        out.append((np.array([pos[k] for k in path]), len(path) > 3 and st in nb[cur]))
    return out
def _resample(p, n):
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, L[-1], n); return np.stack([np.interp(t, L, p[:, i]) for i in range(3)], 1)

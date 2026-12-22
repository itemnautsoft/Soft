"""The red form (transformation sheet, last frame) and the UFO crew, types A to F (UFO Crew sheet)."""
from forge import *
import sys
RED, BLU, YEL, BLK, LIME, INK, WHT, ORG = 0xE8262B, 0x2C93E4, 0xFFD61F, 0x15161C, 0xA9D63A, 0x14120F, 0xF6F8EE, 0xFF9A1C
ax_ = np.abs
def skel(sx, shy, el, wr, hip, hx, kn, an, neck, head, extra=()):
    S = dict(root=(None, (0, 0, 0)), pelvis=('root', (0, hip, 0)), spine=('pelvis', (0, hip + .1, 0)), chest=('spine', (0, shy - .2, 0)), neck=('chest', (0, neck, 0)), head=('neck', (0, head, 0)))
    for s, x in (('L', 1), ('R', -1)):
        S['sh' + s] = ('chest', (sx * x, shy, 0)); S['el' + s] = ('sh' + s, (el[0] * x, el[1], -.01)); S['ha' + s] = ('el' + s, (wr[0] * x, wr[1], .01))
        S['th' + s] = ('pelvis', (hx * x, hip - .015, 0)); S['kn' + s] = ('th' + s, (kn[0] * x, kn[1], .015)); S['ft' + s] = ('kn' + s, (an[0] * x, an[1], -.005)); S['to' + s] = ('ft' + s, (an[0] * x * 1.2, .04, .13)); S['col' + s] = ('chest', (sx * .55 * x, shy + .05, 0))
    S.update(extra); return S
def decal(M, B, c, rx, ry, rot, color, to='main', off=.004, n=14, front=1, shape=None, bone=None):
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]; R = np.ones(n) if shape is None else np.array(shape); u, v = np.cos(a) * rx * R, np.sin(a) * ry * R; cr, sr = np.cos(rot), np.sin(rot)
    rings = [np.c_[c[0] + (u * cr - v * sr) * k, c[1] + (u * sr + v * cr) * k, np.full(n, c[2])] for k in (1, .5)]; P = np.vstack(rings + [np.array([c], float)])
    for _ in range(40): P[:, 2] -= np.clip(B(P), -.05, .05) * .9
    N = B.grad(P); P += N * off; F = []
    for i in range(n): j = (i + 1) % n; F += [(i, j, n + j), (i, n + j, n + i), (n + i, n + j, 2 * n)]
    t = P[np.array(F)]; ok = np.einsum('ij,ij->i', np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), N[np.array(F)[:, 0]]) > 0; F = [f if o else f[::-1] for f, o in zip(F, ok)]
    q = P[np.array(F)].reshape(-1, 3); J, W = M.weights(q, B, bone); getattr(M, to).append((q, N[np.array(F)].reshape(-1, 3), np.tile(hexc(color), (len(q), 1)), J, W))
    return np.vstack([P[:n], P[:1]])
def hand(M, s, x, fist, color, k=1., b=None):
    W = A(*M.skel['ha' + s][1]); H = Body(); b = 'ha' + s; p = lambda a, y, z: tuple(W + A(a * x, y, z) * k)
    H.add(cone(p(0, .03, 0), p(0, -.03, 0), .034 * k, .036 * k), b, .03).add(ell(p(.002, -.072, 0), (.034 * k, .055 * k, .054 * k)), b, .035)
    for i, z in enumerate((.039, .013, -.013, -.037)):
        r = (.018, .019, .0185, .017)[i] * k; pts = [(.004, -.105, z), (-.018, -.142, z), (-.052, -.142, z), (-.066, -.112, z)] if fist else [(.004, -.108, z), (.002, -.15, z * 1.06), (-.014, -.184, z * 1.06), (-.034, -.2 + abs(i - 1.2) * .006, z)]
        H.add(tube([p(*q) for q in pts], [r + .002, r, r, r * .85]), b, .008)
    H.add(tube([p(*q) for q in ((-.01, -.04, .045), (-.028, -.08, .074), (-.046, -.115, .068))], [.021 * k, .019 * k, .016 * k]), b, .012)
    M.sculpt(H, W - .24 * k, W + .11 * k, .0075 * k, 620, color, bone=b)
def lines(M, B, L, w=.0075, both=True):
    for pts in L:
        M.line(B, pts, w)
        if both: M.line(B, [(-x, y, z) for x, y, z in pts], w)
MUSC = [[(.012, 1.50, .2), (.07, 1.485, .2), (.13, 1.52, .2)]]

# ==================== the red form ====================
def devil():
    ex = {}
    for i in range(7): ex[f'tail{i}'] = ('pelvis' if i == 0 else f'tail{i-1}', (0, 1.15 - .05 * i, -.09 - .15 * i))
    ex.update(hairL=('head', (.05, 2.0, 0)), hairR=('head', (-.05, 2.0, 0)), hairB=('head', (0, 2.0, -.05)), star=('head', (0, 2.37, 0)))
    M = Model(skel(.215, 1.655, (.30, 1.345), (.355, 1.06), 1.17, .085, (.108, .68), (.13, .13), 1.74, 2.0, ex)); g = lambda n: M.skel[n][1]; B = Body()
    B.add(ell((0, 1.58, 0), (.17, .135, .105)), 'chest', .06).add(cone((0, 1.46, 0), (0, 1.3, 0), .115, .098, (1, 1, 1.15)), 'spine', .07).add(ell((0, 1.18, 0), (.128, .11, .095)), 'pelvis', .07)
    B.add(cone((0, 1.68, 0), (0, 1.84, .005), .062, .054), 'neck', .05).add(cone((0, 1.84, .005), (0, 2.08, .008), .056, .074), 'head', .03).add(ell((0, 2.12, 0), (.07, .115, .078)), 'head', .03)
    for x in (1, -1): B.add(ell((.085 * x, 1.6, .075), (.085, .062, .042)), 'chest', .03)
    for s, x in (('L', 1), ('R', -1)):
        sh, el, ha, th, kn, ft = [g(b + s) for b in ('sh', 'el', 'ha', 'th', 'kn', 'ft')]; m = lambda a, b, t: tuple(A(*a) * (1 - t) + A(*b) * t)
        B.add(ell((sh[0], sh[1] + .01, 0), (.088, .082, .08)), 'sh' + s, .05).add(cone(sh, m(sh, el, .5), .066, .068), 'sh' + s, .04).add(cone(m(sh, el, .55), el, .05, .045), 'sh' + s, .012).add(cone(el, m(el, ha, .35), .045, .055), 'el' + s, .02).add(cone(m(el, ha, .35), ha, .055, .038), 'el' + s, .02)
        B.add(cone(th, m(th, kn, .35), .078, .08), 'th' + s, .05).add(cone(m(th, kn, .35), kn, .08, .05), 'th' + s, .03).add(cone(m(kn, ft, -.06), m(kn, ft, .1), .058, .06), 'kn' + s, .012).add(cone(m(kn, ft, .1), m(kn, ft, .4), .06, .056), 'kn' + s, .02).add(cone(m(kn, ft, .4), ft, .056, .038), 'kn' + s, .03)
        B.add(cone((el[0] + .032 * x, el[1] + .05, -.01), (ha[0] + .02 * x, ha[1] + .1, 0), .03, .036), 'el' + s, .012)
    fr = lambda P: -P[:, 2] * 4; X = lambda P: ax_(P[:, 0])
    ea = lambda P: (P[:, 1] - (g('elL')[1] + g('shL')[1]) / 2 + .02 + (X(P) - .24) * .35)
    chev = lambda yc, sl, hw, w: (lambda P: np.maximum.reduce([ax_(P[:, 1] - yc - sl * X(P)) - w, X(P) - hw, fr(P)]))
    arm = lambda P: np.maximum(.225 - X(P), 1.03 - P[:, 1])
    outer = lambda P: np.maximum(arm(P), np.maximum(P[:, 1] - 1.405, -(X(P) - .335 - (1.345 - P[:, 1]) * .2)))
    thigh = lambda P: np.maximum.reduce([np.hypot((X(P) - .125 - (1.0 - P[:, 1]) * .0) / .052, (P[:, 1] - .96) / .185) - 1, -(P[:, 2] + .035) * 9])
    pts = [(lambda P: np.maximum(arm(P), ea(P)), BLU), (outer, RED), (thigh, BLU), (chev(1.535, -.24, .135, .021), LIME, .007, .014)]
    for y in (1.425, 1.345, 1.265): pts.append((chev(y, .55, .07, .0145), BLU, .006, .011))
    pts += [(lambda P: np.maximum.reduce([X(P) - .0095, ax_(P[:, 1] - 1.35) - .1, fr(P)]), BLU, .005, .011), (lambda P: np.maximum.reduce([ax_(P[:, 1] - 1.945) - .012, X(P) - .05, fr(P)]), 0x6DBB4C, .005, .011),
            (lambda P: np.maximum(X(P) * 1.1 + ax_(P[:, 1] - 1.765) - .032, fr(P)), BLU, .005, .011), (lambda P: np.maximum(X(P) * 1.15 + np.where(P[:, 1] > 1.862, (P[:, 1] - 1.862) * 1.6 - X(P) * .7, 1.862 - P[:, 1]) - .036, fr(P)), ORG, .005, .011)]
    M.sculpt(B, (-.48, .06, -.2), (.48, 2.28, .2), .0135, 5600, RED, paints=pts, sigma=.024)
    for x in (1, -1):
        decal(M, B, (.086 * x, 1.612, .3), .066, .037, .55 * x, LIME, off=.004); decal(M, B, (.083 * x, 1.61, .3), .036, .021, .55 * x, YEL, off=.007)
        e = decal(M, B, (.086 * x, 1.612, .3), .068, .039, .55 * x, LIME, off=.002); M.ribbon(B, e, .008, 0)
        decal(M, B, (.04 * x, 2.075, .3), .032, .0125, .05 * x, 0xFFE83A, 'glow', .006); M.ribbon(B, decal(M, B, (.04 * x, 2.075, .3), .037, .017, .05 * x, INK, off=.003), .005, 0)
    # horns, hair, star
    for x in (1, -1):
        Hn = Body(); q = spline([(.03 * x, 2.145, 0), (.15 * x, 2.135, 0), (.262 * x, 2.165, .0), (.27 * x, 2.265, 0), (.2 * x, 2.335, 0), (.115 * x, 2.365, 0)], 16); r = np.interp(np.linspace(0, 1, 16), [0, .35, .62, .85, 1], [.04, .046, .044, .024, .009]); Hn.add(tube(q, r), 'head')
        M.sculpt(Hn, (min(0, .34 * x), 2.06, -.08), (max(0, .34 * x), 2.42, .08), .011, 420, RED, bone='head')
        for d, L, w in (((.88, -.62, .05), .31, .105), ((.62, -.86, .12), .25, .085), ((.36, -.95, -.1), .24, .08)): M.leaf((.035 * x, 2.03, -.012), (d[0] * x, d[1], d[2]), (x * .5, .5, .3), L, w, RED, 'hairL' if x > 0 else 'hairR', .22, (0, 2.0, -.03), .5, .3, 4)
    for a in (-.4, 0, .4): M.leaf((.05 * a, 2.04, -.05), (a * .8, -.85, -.45), (0, .4, -.8), .3, .11, RED, 'hairB', .15, (0, 2.0, 0), .5, .3, 4)
    a = np.arange(10) / 10 * 2 * np.pi + np.pi / 2; r = np.where(np.arange(10) % 2, .032, .075); o = np.c_[np.cos(a) * r, np.sin(a) * r + 2.37]
    V = [A(0, 2.37, .03), A(0, 2.37, -.03)] + [A(x, y, 0) for x, y in o]; M.poly(V, [(0, 2 + i, 2 + (i + 1) % 10) for i in range(10)] + [(1, 2 + (i + 1) % 10, 2 + i) for i in range(10)], YEL, 'star')
    T = Body()
    for i in range(7): a0 = g(f'tail{i}'); a1 = g(f'tail{i+1}') if i < 6 else (0, 1.15 - .05 * 7.4, -.09 - .15 * 7.4); T.add(cone(a0, a1, .033 - i * .003, .030 - i * .0035), f'tail{i}', .02)
    M.sculpt(T, (-.07, .68, -1.26), (.07, 1.24, -.02), .012, 700, RED, sigma=.03)
    # claws: thick C-shaped hands, hot yellow inside
    for s, x in (('L', 1), ('R', -1)):
        W = A(*g('ha' + s)); H = Body(); b = 'ha' + s; p = lambda a, y, z: tuple(W + A(a * x, y, z))
        H.add(box(p(.012, -.075, 0), (.04, .082, .078), .025), b, .02).add(cone(p(0, .035, 0), p(0, -.02, 0), .04, .055), b, .02)
        for z in (.055, .0, -.055): H.add(tube([p(.016, -.14, z), p(-.022, -.2, z), p(-.088, -.2, z * .95), p(-.122, -.158, z * .9)], [.034, .035, .031, .018]), b, .009)
        H.add(tube([p(-.01, -.03, .03), p(-.075, -.032, .045), p(-.12, -.075, .04)], [.034, .031, .018]), b, .012); C = W + A(-.072 * x, -.118, 0)
        M.sculpt(H, W - .28, W + .17, .0092, 1100, RED, bone=b, paints=[(lambda P: np.maximum(np.hypot(P[:, 0] - C[0], P[:, 1] - C[1]) - .079, (P[:, 0] - C[0]) * x - .06), YEL)])
        f = A(*g('ft' + s)); F = Body(); q = lambda a, y, z: (f[0] + (a + z * .5) * x, y, z)
        F.add(cone((f[0], .24, 0), (f[0], .1, 0), .038, .05), 'ft' + s, .04).add(ell(q(0, .06, -.04), (.05, .06, .062)), 'ft' + s, .05).add(cone(q(0, .085, .0), q(0, .045, .16), .052, .042), 'ft' + s, .05).add(tube([q(0, .045, .15), q(0, .04, .22), q(0, .058, .275), q(0, .1, .3)], [.042, .034, .022, .006]), 'to' + s, .02).sub(box((f[0], -.1, .1), (.5, .1, .5), .002), .01)
        M.sculpt(F, (f[0] - .26, -.02, -.14), (f[0] + .26, .28, .36), .0095, 900, RED, sigma=.03, paints=[(lambda P: np.maximum(ax_((P[:, 0] - f[0]) * x - P[:, 2] * .5) - .016, np.maximum(.07 - P[:, 2], P[:, 2] - .16) * .6) if False else np.maximum.reduce([ax_((P[:, 0] - f[0]) * x - .012 - P[:, 2] * .5) - .017, ax_(P[:, 1] - .14) - .075, .012 - P[:, 2]]), BLU, .006, .012), (lambda P: P[:, 1] - .042 - np.clip(P[:, 2] - .16, 0, 1) * .75, YEL)])
    M.export('../devil.glb', 'devil')

# ==================== UFO crew ====================
def crew(t):
    mus = t in 'DF'; fem = t == 'E'; slim = t in 'AE'; sx = dict(A=.168, B=.2, C=.195, D=.222, E=.158, F=.222)[t]
    M = Model(skel(sx, 1.64, (sx + .065, 1.345), (sx + .105, 1.075), 1.14, .092, (.122, .66), (.14, .11), 1.72, 1.80)); g = lambda n: M.skel[n][1]; B = Body(); k = .86 if slim else 1.0; mm = lambda a, b, u: tuple(A(*a) * (1 - u) + A(*b) * u)
    B.add(ell((0, 1.56, 0), (.142 * k if not mus else .172, .14, .1 * k)), 'chest', .06).add(cone((0, 1.44, 0), (0, 1.29, 0), .105 * k, .092 * k, (1, 1, 1.15)), 'spine', .07).add(ell((0, 1.15, 0), (.128 if not fem else .142, .1, .098)), 'pelvis', .07).add(cone((0, 1.66, 0), (0, 1.8, .005), .055, .047), 'neck', .04)
    if mus or fem:
        for x in (1, -1): B.add(ell((.075 * x, 1.555, .07), (.085, .062, .045) if mus else (.055, .055, .055)), 'chest', .02 if mus else .03)
    for s, x in (('L', 1), ('R', -1)):
        sh, el, ha, th, kn, ft = [g(b + s) for b in ('sh', 'el', 'ha', 'th', 'kn', 'ft')]; a = .85 if slim else 1.1 if mus else 1
        B.add(ell(sh, (.068 * a,) * 3), 'sh' + s, .05).add(cone(sh, el, .054 * a, .043 * a), 'sh' + s, .04).add(cone(el, ha, .045 * a, .035), 'el' + s, .025)
        B.add(cone(th, mm(th, kn, .3), .083, .084 * (1.02 if fem else a)), 'th' + s, .05).add(cone(mm(th, kn, .3), kn, .082 * a, .052), 'th' + s, .03).add(cone(kn, mm(kn, ft, .35), .052, .058 * a), 'kn' + s, .03).add(cone(mm(kn, ft, .35), ft, .057 * a, .038), 'kn' + s, .03)
    X = lambda P: ax_(P[:, 0]); fr = lambda P: -P[:, 2] * 4; Y = lambda P: P[:, 1]; leg = lambda P: np.maximum(Y(P) - 1.08, .01 - X(P)); isarm = lambda P: sx - .012 - X(P) + np.clip(1.56 - Y(P), 0, .5) * -.08; mx = lambda *f: (lambda P: np.maximum.reduce([q(P) for q in f]))
    upper = mx(isarm, lambda P: 1.36 - Y(P)); lower = mx(isarm, lambda P: Y(P) - 1.36); inner = mx(leg, lambda P: np.hypot((X(P) - .045) / .062, (Y(P) - .96) / .2) - 1); dia = lambda c, w, h: (lambda P: np.maximum(X(P) / w + ax_(Y(P) - c) / h - 1, fr(P)))
    trunk = lambda yb, sl: mx(lambda P: Y(P) - 1.225 - X(P) * .12, lambda P: yb + X(P) * sl - Y(P), lambda P: X(P) - .2)
    side = lambda s: (lambda P: -P[:, 0] * s)
    base, pt = RED, []
    if t == 'A': pt = [(dia(1.36, .062, .15), BLU), (mx(leg, side(1), lambda P: Y(P) - .86 - .2 * X(P)), BLU), (mx(leg, side(-1), lambda P: ax_(Y(P) - .74) - .075), BLU), (mx(leg, lambda P: np.hypot((X(P) - .15) / .058, (Y(P) - .98) / .17) - 1), YEL), (dia(1.07, .025, .045), BLU, .006, .012)]
    if t == 'B': pt = [(lambda P: np.maximum(1.235 - .5 * X(P) - Y(P) + np.where(X(P) < .04, .05 - X(P), 0), X(P) - .19), BLU), (upper, BLK), (lower, BLU), (inner, BLK)]
    if t == 'C': base = BLU; pt = [(mx(lambda P: X(P) - .02 - (Y(P) - 1.26) * .62, lambda P: 1.25 - Y(P), lambda P: X(P) - .18), RED), (dia(1.66, .06, .12), ORG, .006, .014), (mx(leg, lambda P: .118 + (Y(P) - .85) * .12 - X(P), lambda P: .84 - Y(P)), RED), (trunk(1.0, .9), YEL)]
    if t == 'D': pt = [(inner, BLK), (trunk(1.0, 1.0), BLU), (mx(trunk(1.0, 1.0), lambda P: X(P) - .05 - np.clip(Y(P) - 1.1, 0, 1) * 1.1), YEL), (dia(1.205, .045, .035), BLU, .006, .013), (mx(lambda P: 1.575 + .12 * X(P) - Y(P), lambda P: .035 - X(P) + (1.66 - Y(P)) * .3, lambda P: X(P) - .2, fr), YEL)]
    if t == 'E': pt = [(mx(lambda P: 1.03 + X(P) * 1.5 - Y(P), lambda P: X(P) - .155), BLU), (dia(1.69, .045, .12), RED, .006), (mx(leg, lambda P: np.hypot((X(P) - .145) / .05, (Y(P) - .93) / .17) - 1), YEL)]
    if t == 'F': pt = [(inner, BLK), (trunk(1.0, 1.05), YEL), (dia(1.2, .028, .045), ORG, .006, .012)]
    M.sculpt(B, (-.42, .05, -.19), (.42, 1.86, .19), .014, 3600, base, paints=pt, sigma=.026)
    if mus: lines(M, B, [[(.012, 1.505, .2), (.075, 1.488, .2), (.145, 1.525, .2)], [(.05, 1.40, .2), (.075, 1.37, .2)]]); lines(M, B, [[(0, 1.6, .2), (0, 1.51, .2)], [(0, 1.44, .2), (0, 1.27, .2)]], both=False)
    elif fem: lines(M, B, [[(.025, 1.515, .2), (.07, 1.5, .2), (.115, 1.535, .2)]])
    else: lines(M, B, [[(.03, 1.5, .2), (.08, 1.49, .2), (.12, 1.51, .2)]]); lines(M, B, [[(0, 1.42, .2), (0, 1.3, .2)]], both=False)
    # ---- head
    H = Body(); hc = 0x000000
    H.add(ell((0, 1.925, -.005), (.086, .1, .105)), 'head').add(cone((0, 1.9, .03), (0, 1.79, .062), .066, .017), 'head', .04)
    if t == 'A': H = Body(); H.add(ell((0, 1.92, 0), (.1, .13, .105)), 'head').add(cone((0, 1.97, 0), (0, 2.1, -.01), .075, .018), 'head', .05).add(cone((0, 1.85, .03), (0, 1.74, .05), .095, .085), 'head', .04)
    hp = []
    if t == 'A': hp = [(lambda P: np.maximum(X(P) - .062 * np.clip((2.12 - Y(P)) / .15, 0, 1) + np.clip(1.93 - Y(P), 0, 1) * .8, fr(P)), BLU), (lambda P: np.maximum(Y(P) - 1.885 + X(P) * -.25, fr(P) + .06), BLU)]
    if t in 'BC': hp = [(lambda P: np.maximum(1.9 + X(P) * .75 - Y(P) - .02, fr(P) * .5 - .1), YEL)]
    if t == 'E': hp = [(lambda P: np.maximum(1.93 + X(P) * -.3 - Y(P), .02 - X(P)), YEL), (lambda P: np.maximum(X(P) - .012, fr(P)), ORG, .006, .011)]
    M.sculpt(H, (-.17, 1.62, -.17), (.17, 2.16, .2), .0105, 1000, RED, paints=hp, bone='head')
    for x in (1, -1):
        if t == 'A':
            E = Body(); E.add(ell((.077 * x, 1.955, .068), (.036, .03, .04)), 'head'); M.sculpt(E, (.077 * x - .06, 1.9, 0), (.077 * x + .06, 2.01, .13), .01, 130, YEL, bone='head')
        else:
            M.ribbon(H, decal(M, H, (.042 * x, 1.915, .3), .035, .0155, .28 * x, INK, off=.003), .006, 0); decal(M, H, (.042 * x, 1.915, .3), .029, .0105, .28 * x, 0xFFFBD0, 'glow', .006)
    # ---- horns
    def horn(pts, r, col, sq=None, n=14, tri=360, paints=()):
        for x in (1, -1):
            G = Body(); q = spline(pts, n) if n else np.array(pts); q = q * A(x, 1, 1); G.add(tube(q, np.interp(np.linspace(0, 1, len(q)), np.linspace(0, 1, len(r)), r), sq), 'head'); lo, hi = q.min(0) - max(r) - .02, q.max(0) + max(r) + .02; M.sculpt(G, lo, hi, .0115, tri, col if not isinstance(col, tuple) else col[x < 0], bone='head', paints=paints)
    if t == 'A': horn([(.07, 1.99, 0), (.165, 2.0, 0), (.245, 2.10, 0), (.19, 2.2, 0), (.115, 2.33, 0)], [.03, .032, .036, .024, .009], RED, n=0)
    if t == 'B': horn([(.07, 1.98, .02), (.15, 2.02, .0), (.2, 2.12, -.02), (.16, 2.2, -.02), (.17, 2.31, -.03)], [.05, .05, .042, .034, .013], (YEL, BLU), n=14)
    if t == 'C': horn([(.05, 1.98, .02), (.2, 2.14, .01), (.36, 2.33, 0)], [.062, .05, .02], YEL, (1, 1, 1.5), n=0)
    if t == 'D': horn([(.06, 1.95, 0), (.13, 2.03, -.01), (.2, 2.1, -.03), (.33, 2.125, -.06)], [.05, .06, .05, .012], RED, (1, 1, 1.7))
    if t == 'E': horn([(.045, 1.99, .02), (.13, 2.09, .01), (.165, 2.17, 0), (.15, 2.28, -.01), (.105, 2.4, -.02)], [.045, .042, .034, .024, .009], YEL, paints=[(lambda P: np.maximum(2.24 - Y(P) - (X(P) - .14) * 2.5, 0 * Y(P) - .01), RED)])
    if t == 'F': horn([(.055, 1.96, 0), (.135, 2.03, 0), (.16, 2.14, 0), (.145, 2.26, 0), (.09, 2.385, 0)], [.045, .046, .036, .025, .009], RED)
    # ---- shoulders and collars
    for s, x in (('L', 1), ('R', -1)):
        P_ = Body(); b = 'col' + s
        if t == 'A': P_.add(tube([(.02 * x, 1.7, 0), (.15 * x, 1.7, 0), (.25 * x, 1.755, 0)], [.075, .07, .008], (1, 1.5, .9)), b); c = RED
        elif t == 'B': P_.add(tube([(.04 * x, 1.69, 0), (.2 * x, 1.7, 0), (.38 * x, 1.575, 0)], [.06, .1, .03], (1, 1.15, .85)), b).add(cone((.36 * x, 1.56, 0), (.4 * x, 1.535, 0), .04, .01), b, .04); c = RED
        elif t == 'C': P_.add(tube([(.06 * x, 1.68, 0), (.2 * x, 1.68, 0), (.29 * x, 1.73, 0), (.315 * x, 1.79, 0)], [.06, .09, .045, .006], (1, 1.1, .9)), b); c = BLU
        else: P_.add(tube([(.07 * x, 1.70, 0), (.2 * x, 1.685, 0), (.32 * x, 1.72, 0), (.39 * x, 1.785, 0)] if t != 'E' else [(.05 * x, 1.7, 0), (.15 * x, 1.7, 0), (.24 * x, 1.74, 0), (.29 * x, 1.79, 0)], [.055, .1, .062, .006] if t != 'E' else [.045, .075, .045, .005], (1, 1.05, .85)), b); c = BLU
        M.sculpt(P_, (min(0, .44 * x) - .02, 1.48, -.16), (max(0, .44 * x) + .02, 1.84, .16), .013, 420, c, bone=b)
        if t in 'AE':
            sh = g('sh' + s); E = Body(); E.add(ell((sh[0] + .025 * x, sh[1] - .015, 0), (.066, .07, .066)), 'sh' + s); M.sculpt(E, (sh[0] - .1, 1.52, -.09), (sh[0] + .12, 1.74, .09), .014, 160, YEL, bone='sh' + s)
    if t in 'BC':
        N_ = Body(); N_.add(lambda P: np.hypot(np.hypot(P[:, 0], (P[:, 2] - .012) * 1.05) - .082, (P[:, 1] - 1.745 - P[:, 2] * -.35) * (.75 if t == 'C' else 1.05)) - .026, 'chest'); M.sculpt(N_, (-.14, 1.64, -.14), (.14, 1.85, .15), .0115, 520, BLU if t == 'C' else YEL, bone='chest')
    # ---- gauntlets, boots, hands, feet
    gc = dict(A=YEL, B=YEL, C=YEL, D=YEL, E=YEL, F=YEL)[t]; hcol = dict(A=BLU, B=BLU, C=YEL, D=RED, E=BLU, F=RED)[t]; bc = dict(A=None, B=RED, C=RED, D=YEL, E=YEL, F=YEL)[t]; fc = dict(A=BLU, B=RED, C=RED, D=RED, E=YEL, F=YEL)[t]
    for s, x in (('L', 1), ('R', -1)):
        el, ha, kn, ft = [A(*g(b + s)) for b in ('el', 'ha', 'kn', 'ft')]; G = Body(); d = ha - el; G.add(cone(el + d * .12, el + d * .9, .066 * (.88 if slim else 1), .046), 'el' + s); ax = unit(d); top = lambda P: ((P - el) @ ax) - .045 + np.clip((P[:, 0] - el[0]) * x, -1, 1) * .8
        pn = {'B': [(lambda P: (P[:, 0] - el[0] - (el[1] - P[:, 1]) * .12 * x) * x, BLU)], 'D': [(lambda P: np.maximum(ax_(P[:, 2] - .0) * 0 - 1, (P[:, 0] - el[0]) * -x + .012 + (el[1] - P[:, 1]) * .12), RED), (lambda P: (P[:, 0] - el[0]) * x + .012 - (el[1] - P[:, 1]) * .12, BLU)], 'E': [(lambda P: (P[:, 0] - el[0]) * x + .0 - (el[1] - P[:, 1]) * .12, RED)]}.get(t, [])
        M.sculpt(G, np.minimum(el, ha) - .1, np.maximum(el, ha) + .1, .0125, 380, gc, bone='el' + s, paints=pn, keep=top)
        hand(M, s, x, False, hcol, .92 if slim else 1.05)
        if bc:
            e2 = ft - kn; G = Body(); G.add(cone(kn + e2 * -.12, kn + e2 * .38, .076, .076), 'kn' + s).add(cone(kn + e2 * .38, ft + A(0, .02, 0), .075, .05), 'kn' + s, .03)
            if t == 'B': G.add(ell(kn + A(0, -.06, .02), (.105, .135, .1)), 'kn' + s, .02)
            tp = lambda P: (kn[1] + .045 + np.clip(P[:, 2], -.02, .1) * .8 - ax_(P[:, 0] - kn[0]) * .15) - P[:, 1]
            pn = {'B': [(lambda P: np.maximum((P[:, 0] - kn[0] - .03) * -1 + np.clip(.6 - P[:, 1], 0, 1) * .5, ax_(P[:, 1] - .62) - .17) if x > 0 else np.ones(len(P)), YEL)], 'D': [(lambda P: np.maximum(.035 - (P[:, 0] - kn[0]) * x + np.clip(P[:, 1] - .45, 0, 1) * .3, P[:, 1] - .6), RED), (lambda P: np.maximum(.032 + (P[:, 0] - kn[0]) * x + np.clip(P[:, 1] - .45, 0, 1) * .3, P[:, 1] - .6), BLU)]}.get(t, [])
            M.sculpt(G, np.minimum(kn, ft) - A(.13, .05, .13), np.maximum(kn, ft) + A(.13, .17, .15), .0135, 620, bc, bone='kn' + s, paints=[q for q in pn], keep=tp)
        F = Body(); q = lambda a, y, z: (ft[0] + (a + z * .3) * x, y, z); hl = t == 'E'
        F.add(cone((ft[0], .22, 0), (ft[0], .1, 0), .045, .05), 'ft' + s, .04).add(ell(q(0, .055 if not hl else .08, -.035), (.047, .058, .06)), 'ft' + s, .04).add(cone(q(0, .085 if not hl else .1, .0), q(0, .038, .17), .05, .036, (.9, 1, 1)), 'ft' + s, .05).add(cone(q(0, .036, .16), q(0, .02, .235), .036, .012), 'to' + s, .03)
        if hl: F.add(cone(q(0, .06, -.06), q(0, .0, -.065), .022, .014), 'ft' + s, .02)
        F.sub(box((ft[0], -.1, .1), (.5, .1, .5), .002), .008); M.sculpt(F, (ft[0] - .2, -.02, -.13), (ft[0] + .2, .26, .28), .0105, 520, fc, sigma=.03)
        if t == 'A':
            E = Body(); E.add(tube(spline([(.13 * x, 1.1, .03), (.175 * x, 1.0, .03), (.17 * x, .9, .035), (.225 * x, .78, .03)], 8), [.03, .045, .05, .045, .036, .026, .015, .003], (1, 1, 1.6)), 'th' + s); M.sculpt(E, (min(.05 * x, .27 * x), .74, -.06), (max(.05 * x, .27 * x), 1.16, .11), .012, 240, YEL, bone='th' + s)
    M.export(f'../crew_{t.lower()}.glb', 'crew_' + t)
if __name__ == '__main__':
    w = sys.argv[1] if len(sys.argv) > 1 else 'SABCDEF'
    if 'S' in w: devil()
    for t in w.replace('S', ''): crew(t)

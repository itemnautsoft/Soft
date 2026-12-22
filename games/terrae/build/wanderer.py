"""The Wanderer, from the TERRÆ model sheet (page 7) and the hero pose in the transformation sheet."""
from forge import *
YEL, GRN, INK, BLU, GOLD, PINK = 0xF8C42E, 0x72AC4C, 0x14180F, 0x1F78DC, 0xF6C62C, 0xE84A78
def skeleton():
    S = dict(root=(None, (0, 0, 0)), pelvis=('root', (0, .98, 0)), spine=('pelvis', (0, 1.08, 0)), chest=('spine', (0, 1.22, 0)), neck=('chest', (0, 1.43, 0)), head=('neck', (0, 1.55, 0)), jaw=('head', (0, 1.68, .02)),
             hoodA=('head', (0, 1.80, -.08)), hoodB=('hoodA', (0, 1.84, -.2)))
    for s, x in (('L', 1), ('R', -1)):
        S['sh' + s] = ('chest', (.195 * x, 1.375, 0)); S['el' + s] = ('sh' + s, (.27 * x, 1.115, -.005)); S['ha' + s] = ('el' + s, (.32 * x, .875, .01))
        S['th' + s] = ('pelvis', (.1 * x, .965, 0)); S['kn' + s] = ('th' + s, (.145 * x, .55, .012)); S['ft' + s] = ('kn' + s, (.175 * x, .12, -.005)); S['to' + s] = ('ft' + s, (.215 * x, .045, .14))
        S['col' + s] = ('chest', (.13 * x, 1.47, 0)); S['sk' + s] = ('pelvis', (.13 * x, 1.04, 0))
    S['colF'] = ('chest', (0, 1.46, .09)); S['colB'] = ('chest', (0, 1.47, -.09)); S['skF'] = ('pelvis', (0, 1.04, .1)); S['skB'] = ('pelvis', (0, 1.04, -.1))
    S['sword'] = ('haL', (.32 - .044, .875 - .112, .01)); return S
def mirror(p, x): return (p[0] * x, p[1], p[2])
M = Model(skeleton()); sk = {k: v[1] for k, v in M.skel.items()}
# ---------- skin ----------
B = Body()
B.add(ell((0, 1.30, 0), (.158, .135, .098)), 'chest', .06).add(cone((0, 1.24, .004), (0, 1.12, .004), .108, .1, (1, 1, 1.12)), 'spine', .07).add(ell((0, 1.0, 0), (.132, .1, .098)), 'pelvis', .07).add(cone((0, 1.38, 0), (0, 1.5, .0), .062, .055), 'neck', .05)
B.add(ell((.066, 1.335, .062), (.075, .05, .04)), 'chest', .03).add(ell((-.066, 1.335, .062), (.075, .05, .04)), 'chest', .03)
for s, x in (('L', 1), ('R', -1)):
    sh, el, ha, th, kn, ft = [sk[b + s] for b in ('sh', 'el', 'ha', 'th', 'kn', 'ft')]
    B.add(ell(sh, (.068, .066, .064)), 'sh' + s, .05).add(cone(sh, el, .056, .047), 'sh' + s, .04).add(cone(el, ha, .05, .042), 'el' + s, .03)
    B.add(cone(th, kn, .079, .057), 'th' + s, .05).add(cone(kn, ft, .057, .046), 'kn' + s, .03).add(ell((kn[0], kn[1] + .005, .04), (.04, .045, .035)), 'kn' + s, .03)
M.sculpt(B, (-.46, .05, -.2), (.46, 1.6, .2), .0125, 3000, YEL, paints=[(lambda P: 1.43 - P[:, 1], INK, 0)], sigma=.026)
for x in (1, -1):
    M.line(B, [(.03 * x, 1.292, .15), (.075 * x, 1.283, .15), (.12 * x, 1.31, .15)], .009)
    M.line(B, [(.05 * x, 1.235, .15), (.066 * x, 1.2, .15), (.074 * x, 1.165, .15)], .007)
    M.line(B, [(.10 * x + .012, .69, .2), (.10 * x - .012, .675, .2)], .008, n=6)
M.line(B, [(0, 1.32, .2), (0, 1.27, .2)], .007, n=6); M.line(B, [(0, 1.15, .2), (0, 1.13, .2)], .011, n=6)
M.line(B, [(0, 1.38, -.2), (0, 1.25, -.2), (0, 1.12, -.2)], .008)
# ---------- hands and feet ----------
def hand(s, x, fist):
    W = A(*sk['ha' + s]); H = Body(); b = 'ha' + s; p = lambda a, y, z: tuple(W + A(a * x, y, z))
    H.add(cone(p(0, .03, 0), p(0, -.03, 0), .042, .046), b, .03).add(ell(p(.004, -.08, 0), (.044, .06, .066)), b, .04)
    for i, z in enumerate((.046, .016, -.015, -.044)):
        r = (.0235, .0245, .024, .022)[i]
        pts = [(.006, -.115, z), (-.022, -.158, z), (-.066, -.158, z), (-.084, -.122, z)] if fist else [(.006, -.12, z), (.002, -.165, z * 1.06), (-.022, -.2, z * 1.06), (-.05, -.212 + abs(i - 1.2) * .006, z * 1.04)]
        H.add(tube([p(*q) for q in pts], [r + .003, r, r, r - .003]), b, .009)
    th = [(-.02, -.05, .05), (-.055, -.09, .072), (-.088, -.125, .05)] if fist else [(-.012, -.045, .055), (-.03, -.09, .092), (-.05, -.13, .088)]
    H.add(tube([p(*q) for q in th], [.028, .025, .021]), b, .014)
    M.sculpt(H, W - A(.13, .25, .13), W + A(.13, .07, .13), .0068, 900, YEL, bone=b)
hand('L', 1, True); hand('R', -1, False)
for s, x in (('L', 1), ('R', -1)):
    F = Body(); f = A(*sk['ft' + s]); q = lambda a, y, z: (f[0] + (a + z * .32) * x, y, z)
    F.add(cone((f[0], .19, -.005), (f[0], .11, -.005), .05, .056), 'ft' + s, .05).add(ell(q(0, .055, -.045), (.057, .058, .062)), 'ft' + s, .05).add(cone(q(0, .085, .0), q(.004, .045, .16), .062, .05, (.86, 1, 1)), 'ft' + s, .06)
    for a, z, r in ((-.058, .212, .041), (-.012, .232, .033), (.029, .216, .031), (.064, .188, .03)): F.add(cone(q(a * .75, .042, z - .08), q(a, .034, z), r * .9, r), 'to' + s, .005)
    F.sub(box((f[0], -.1, .1), (.5, .1, .5), .002), .012)
    M.sculpt(F, (f[0] - .2, -.02, -.14), (f[0] + .2, .22, .3), .0075, 1300, YEL, sigma=.03)
# ---------- face: the yellow diamond, mouth line, dot eyes, fangs pointing up ----------
YM, ZC, HW, UP, DN = 1.672, .05, .137, .168, .15
def fpt(u, t, low):
    w = HW * (1 - t ** 1.25); yy = YM + (-DN if low else UP) * t; front = .175 * np.cos(u * 1.22) ** .8; back = .055 if not low else .07
    return A(w * u, yy, ZC + front * (1 - t ** 1.35) + back * t ** 1.35)
for low, bone in ((0, 'head'), (1, 'jaw')):
    U, T = 12, 7; V = [fpt(-1 + 2 * i / U, j / T, low) for j in range(T + 1) for i in range(U + 1)]; Fc = []
    for j in range(T):
        for i in range(U): a = j * (U + 1) + i; q = (a, a + 1, a + U + 2, a + U + 1); Fc.append(q if not low else q[::-1])
    M.poly(V, Fc, YEL, bone, smooth=(0, YM, -.03))
    e = [fpt(-1 + 2 * i / U, 0, 0) for i in range(U + 1)]; M.poly(e + [A(0, YM, ZC - .02)], [((i, i + 1, U + 1) if low else (i + 1, i, U + 1)) for i in range(U)], 0x7A1420, bone)
def strip(P, N, w, bone, taper=.5):
    P = np.array(P); T_ = np.gradient(P, axis=0); S = np.cross(N, T_); S /= np.linalg.norm(S, axis=1, keepdims=True); u = np.linspace(0, 1, len(P)); ww = (w / 2 * ((1 - taper) + taper * np.sin(np.pi * np.clip(u, .03, .97))))[:, None]
    V = np.vstack([P + S * ww, P - S * ww]); n = len(P); M.poly(V, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], INK, bone, to='ink')
mo = np.array([fpt(u, 0, 0) for u in np.linspace(-1, 1, 21)]); nn = mo - A(0, YM, -.02); nn /= np.linalg.norm(nn, axis=1, keepdims=True); strip(mo + nn * .004, nn, .013, 'head', .25)
for x in (1, -1):
    c = fpt(.3 * x, .4, 0) + A(0, 0, .006); r = A(.0115, .027); V = [c + A(np.cos(a) * r[0], np.sin(a) * r[1], -np.sin(a) * .010) for a in np.linspace(0, 2 * np.pi, 13)[:-1]]; M.poly(V, [tuple(range(12))], INK, 'head', to='ink')
    b0, b1, b2 = fpt(.87 * x, .0, 0), fpt(.47 * x, .0, 0), fpt(.68 * x, .0, 0); n = unit(b2 - A(0, YM, 0)); tp = fpt(.70 * x, .36, 0) + n * .012; tp[1] += .012; o = n * .024
    V = [b0, b1, b2 + o, tp]; Fc = [(0, 2, 3), (2, 1, 3), (0, 1, 2)]; M.poly(V, Fc if x < 0 else [q[::-1] for q in Fc], 0xFFFFFF, 'jaw')
    for e0, e1 in ((b0, tp), (tp, b1)):
        ed = np.array([e0 + (e1 - e0) * q for q in np.linspace(0, 1, 4)]) + n * .008; strip(ed, np.tile(n, (4, 1)), .0085, 'jaw', .3)
# ---------- leaves ----------
rnd = np.random.default_rng(11); j = lambda a: 1 + (rnd.random() - .5) * a
def crease(base, d, up, L, w, bone, curve, thick, a=.12, b=.62):
    base, d, up = A(*base), unit(d), A(*up); x = unit(np.cross(up, d)); y = unit(np.cross(d, x)); sgn = 1; t = np.linspace(a, b, 5); ww = w * .5 * (1 - t) ** .8 * (1 + .55 * np.sin(np.pi * np.minimum(1, t * 1.15)))
    P = np.array([base + d * L * q + y * curve * L * q * q + y * (h * thick * 2 + .003) for q, h in zip(t, ww)]); strip(P, np.tile(y, (5, 1)), .007, bone, .9)
def leaf(base, d, up, L, w, bone, curve=0, mass=None, blend=.8, thick=.24, ink=.2, col=GRN):
    L *= j(.22); w *= j(.12); d = unit(d) + (rnd.random(3) - .5) * .12
    M.leaf(base, d, up, L, w, col, bone, curve, mass, blend, thick)
    if rnd.random() < ink: crease(base, d, up, L, w, bone, curve, thick)
# hood
HC = A(0, 1.735, -.035); Hd = Body(); Hd.add(ell(HC, (.186, .2, .178)), 'head').add(ell((0, 1.875, .085), (.07, .06, .085)), 'head', .1).add(ell((0, 1.64, -.06), (.15, .12, .13)), 'head', .06)
Vd = Body(); Vd.add(ell((0, 1.69, .01), (.13, .15, .1)), 'head'); M.sculpt(Vd, (-.2, 1.5, -.15), (.2, 1.9, .15), .02, 200, INK, bone='head')
opening = lambda P: np.maximum(.035 - P[:, 2] - np.clip(1.66 - P[:, 1], 0, .1) * .3, np.abs(P[:, 0]) - .158 * np.clip((1.888 - P[:, 1]) / .2, 0, 1) ** .74)
M.sculpt(Hd, (-.24, 1.48, -.26), (.24, 1.98, .24), .014, 700, GRN, bone={'head': 1}, keep=opening, leafy=1.)
for k in range(-4, 5):
    a = np.radians(k * 30.5); o = A(np.sin(a), np.cos(a), 0); top = np.cos(a / 2) ** 2
    leaf(HC + o * (.115, .13, 0) + A(0, 0, .035), o + A(0, .06, -.22), (0, 0, 1), .235 + .09 * top, .215, 'head' if abs(k) > 2 else 'hoodA', -.1, HC, ink=.0)
for k in range(-3, 4):
    a = np.radians(k * 36 + 15); o = A(np.sin(a), np.cos(a), 0)
    leaf(HC + o * (.1, .115, 0) + A(0, 0, -.07), o * .85 + A(0, .02, -.62), (o * .5 + A(0, 0, .6)), .28, .21, 'hoodA', -.08, HC, ink=.3)
for k in range(6):
    a = np.radians(k * 60 + 10); o = A(np.sin(a), np.cos(a), 0)
    leaf(HC + o * .06 + A(0, 0, -.12), o * .75 + A(0, .02, -.72), o + A(0, 0, .3), .26, .19, 'hoodB', .05, HC, ink=.3)
for x in (1, -1):
    leaf(HC + A(.13 * x, -.09, .05), (.62 * x, -.8, .12), (x * .4, 0, 1), .17, .1, 'head', 0, HC); leaf(HC + A(.12 * x, -.12, -.03), (.75 * x, -.6, -.25), (x * .4, .2, .8), .18, .11, 'head', 0, HC)
for a in (-.5, 0, .5): leaf(HC + A(a * .15, -.1, -.1), (a * .6, -.75, -.65), (0, .5, -.8), .19, .12, 'hoodA', 0, HC)
# collar
CC = A(0, 1.40, 0); C = Body(); C.add(ell((0, 1.455, -.005), (.165, .07, .13)), 'chest')
for x in (1, -1): C.add(cone((.05 * x, 1.455, 0), (.2 * x, 1.415, 0), .085, .072), 'chest', .05)
M.sculpt(C, (-.32, 1.3, -.2), (.32, 1.58, .2), .016, 500, GRN, bone={'chest': 1}, leafy=1.)
cb = lambda th: 'colF' if np.cos(th) > .75 else 'colB' if np.cos(th) < -.75 else 'colL' if np.sin(th) > 0 else 'colR'
for k in range(14):
    th = 2 * np.pi * (k + .5) / 14; o = A(np.sin(th), 0, np.cos(th)); sd = abs(o[0]) ** 1.3
    leaf((o[0] * (.12 + .1 * sd), 1.445 - .035 * (1 - sd), o[2] * .095), o * (.34 + .85 * sd) + A(0, -.95 + .72 * sd, 0), o * (1 - sd) + A(0, .35 + sd, 0), .145 + .13 * sd, .155, cb(th), -.12, CC, ink=.3)
for k in range(12):
    th = 2 * np.pi * k / 12; o = A(np.sin(th), 0, np.cos(th)); sd = abs(o[0])
    leaf((o[0] * (.1 + .07 * sd), 1.485, o[2] * .085), o * .9 + A(0, -.38 + .62 * sd, 0), A(0, 1, 0) + o * .4, .17 + .06 * sd, .125, cb(th), -.1, CC, ink=.3)
# skirt
SC = A(0, 1.0, 0); K = Body(); K.add(ell((0, 1.035, 0), (.15, .062, .118)), 'pelvis').add(ell((0, .975, 0), (.165, .085, .132)), 'pelvis', .05)
M.sculpt(K, (-.24, .86, -.2), (.24, 1.16, .2), .016, 450, GRN, bone={'pelvis': 1}, leafy=1.)
sb = lambda th: 'sk' + ('F' if np.cos(th) > .7 else 'B' if np.cos(th) < -.7 else 'L' if np.sin(th) > 0 else 'R')
for (n, y, r, out, dn, L, w, ph) in ((12, .97, .85, .34, -1, .18, .125, .5), (11, 1.03, .85, .85, -.62, .15, .115, 0), (10, 1.08, .8, .75, .55, .1, .1, .5)):
    for k in range(n):
        th = 2 * np.pi * (k + ph) / n; o = A(np.sin(th), 0, np.cos(th)); leaf((o[0] * .165 * r, y, o[2] * .128 * r), o * out + A(0, dn, 0), o + A(0, .3, 0), L, w, sb(th), -.08, SC, ink=.3)
# cuffs: right forearm and both shins, like little pine trees
def furry(a, b, ra, rb, rows, bone, n, L, w, up, dn):
    a, b = A(*a), A(*b); ax = unit(b - a); e1 = unit(np.cross(ax, (0, 0, 1))); e2 = np.cross(ax, e1); G = Body(); G.add(cone(a, b, ra, rb), bone); lo = np.minimum(a, b) - max(ra, rb) - .03; hi = np.maximum(a, b) + max(ra, rb) + .03
    M.sculpt(G, lo, hi, .017, 300, GRN, bone={bone: 1}, leafy=1.)
    for i in range(rows):
        t = i / (rows - 1); c = a + (b - a) * t; r = ra + (rb - ra) * t; al = up + (dn - up) * t ** .8
        for k in range(n):
            th = 2 * np.pi * (k + .5 * (i % 2)) / n + i; o = e1 * np.cos(th) + e2 * np.sin(th); leaf(c + o * r * .78, o * np.cos(al) + ax * np.sin(al), o - ax * .2, L * (.8 if i == 0 else 1), w, bone, -.06, c - ax * .02, .75, ink=.2)
eR, hR = A(*sk['elR']), A(*sk['haR']); furry(eR + (hR - eR) * .12, eR + (hR - eR) * .8, .066, .072, 4, 'elR', 7, .125, .095, -.75, .8)
for s in 'LR':
    kn, ft = A(*sk['kn' + s]), A(*sk['ft' + s]); furry(kn + (ft - kn) * .06, kn + (ft - kn) * .84, .078, .112, 5, 'kn' + s, 8, .14, .115, -.85, 1.12)
# ---------- blue armband with gold rings (left forearm) ----------
eL, hL = A(*sk['elL']), A(*sk['haL']); ax = unit(hL - eL); p = lambda t: eL + (hL - eL) * t
for c, segs in ((BLU, [(p(.22), p(.86), .06, .058)]), (GOLD, [(p(.16), p(.2), .066, .066), (p(.86), p(.92), .066, .066)])):
    for a, b, r0, r1 in segs:
        G = Body(); mid = (a + b) / 2; hh = np.linalg.norm(b - a) / 2
        G.add(lambda P, mid=mid, hh=hh, r0=r0: (lambda q: np.linalg.norm(np.maximum(np.stack([np.linalg.norm(q - (q @ ax)[:, None] * ax, axis=1) - r0 + .012, np.abs(q @ ax) - hh], 1), 0), axis=1) - .012 + np.minimum(np.maximum(np.linalg.norm(q - (q @ ax)[:, None] * ax, axis=1) - r0 + .012, np.abs(q @ ax) - hh), 0))(P - mid), 'elL')
        M.sculpt(G, mid - .16, mid + .16, .01, 260, c, bone='elL')
# ---------- sword ----------
G0 = A(*sk['sword']); z = lambda a, y=0, x=0: tuple(G0 + A(x, y, a)); SW = 'sword'
g = Body(); g.add(cone(z(-.085), z(.07), .027, .021), SW).add(ell(z(-.125), (.036, .036, .045)), SW, .03); M.sculpt(g, A(*z(-.2)) - .06, A(*z(.09)) + .06, .009, 420, BLU, bone=SW)
for zz in (.082, .205):
    g = Body(); g.add(cone(z(zz, -.012), z(zz, .012), .03, .03), SW); M.sculpt(g, A(*z(zz)) - .07, A(*z(zz)) + .07, .01, 160, GOLD, bone=SW)
g = Body(); g.add(ell(z(.143), (.034, .068, .068)), SW); M.sculpt(g, A(*z(.143)) - .09, A(*z(.143)) + .09, .01, 380, 0xDDF1FF, bone=SW, paints=[(lambda P: np.hypot(P[:, 1] - G0[1], P[:, 2] - G0[2] - .143) - .047, 0x5AA8EE, .006), (lambda P: np.hypot(P[:, 1] - G0[1], P[:, 2] - G0[2] - .143) - .03, PINK, .006)])
hw, th, z0, z1, z2 = .064, .015, .215, 1.02, 1.17
V = [z(z0, hw), z(z0, 0, th), z(z0, -hw), z(z0, 0, -th), z(z1, hw), z(z1, 0, th), z(z1, -hw), z(z1, 0, -th), z(z2)]
for f, c in (((1, 5, 4, 0), 0xF4FBFF), ((2, 6, 5, 1), 0x8CCBF4), ((3, 7, 6, 2), 0x8CCBF4), ((0, 4, 7, 3), 0xF4FBFF), ((5, 8, 4), 0xD4ECFC), ((6, 8, 5), 0x6FB6EA), ((7, 8, 6), 0x6FB6EA), ((4, 8, 7), 0xD4ECFC)): M.poly(V, [f[::-1]], c, SW)
if __name__ == '__main__': M.export('../wanderer.glb', 'wanderer')

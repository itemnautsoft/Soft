# TERRÆ trailer edit: 60 s, 1080x1920, 30 fps, cut on the music's bars (108 BPM).
import os, sys, glob, math, random, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

R = '/home/claude/trailer2'; FR = f'{R}/frames'; OUT = f'{R}/scenes'; os.makedirs(OUT, exist_ok=True)
W, H, FPS = 1920, 1080, 30
BAR = 60 / 108 * 4
ARCH = '/usr/share/fonts/truetype/google-fonts/ofl/archivoblack/ArchivoBlack-Regular.ttf'
CJK = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
INK = (13, 18, 13); PAPER = (244, 236, 216); YEL = (255, 200, 26); RED = (232, 32, 42); GRN = (95, 174, 60)
random.seed(7)

def font(sz, cjk=False): return ImageFont.truetype(CJK, sz, index=0) if cjk else ImageFont.truetype(ARCH, sz)

def sticker(text, size=78, fg=INK, bg=(255, 255, 255), cjk=False, pad=(30, 16), border=8, shadow=12):
    f = font(size, cjk); b = f.getbbox(text); tw, th = b[2] - b[0], b[3] - b[1]
    w, h = tw + pad[0] * 2 + border * 2, th + pad[1] * 2 + border * 2
    im = Image.new('RGBA', (w + shadow, h + shadow), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle([shadow, shadow, w + shadow - 1, h + shadow - 1], fill=INK)
    d.rectangle([0, 0, w - 1, h - 1], fill=INK); d.rectangle([border, border, w - border - 1, h - border - 1], fill=bg)
    d.text((border + pad[0] - b[0], border + pad[1] - b[1]), text, font=f, fill=fg)
    return im

def logo(scale=1.0):
    # TERRÆ in yellow with a heavy ink outline and hard shadow, like the artbook covers
    f = font(int(250 * scale)); t = 'TERRÆ'; b = f.getbbox(t); tw, th = b[2] - b[0], b[3] - b[1]
    sw = int(16 * scale); sh = int(22 * scale)
    im = Image.new('RGBA', (tw + sw * 2 + sh + 10, th + sw * 2 + sh + 10), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.text((sw - b[0] + sh, sw - b[1] + sh), t, font=f, fill=INK, stroke_width=sw, stroke_fill=INK)
    d.text((sw - b[0], sw - b[1]), t, font=f, fill=YEL, stroke_width=sw, stroke_fill=INK)
    return im

def big_kanji(t, size=520, fg=RED):
    f = font(size, True); b = f.getbbox(t); tw, th = b[2] - b[0], b[3] - b[1]; sw = 22
    im = Image.new('RGBA', (tw + sw * 2 + 30, th + sw * 2 + 30), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.text((sw - b[0] + 26, sw - b[1] + 26), t, font=f, fill=INK, stroke_width=sw, stroke_fill=INK)
    d.text((sw - b[0], sw - b[1]), t, font=f, fill=fg, stroke_width=sw, stroke_fill=INK)
    return im

# ---------- the timeline (all on the song's bars) ----------
def S(t, size=78, **k): return sticker(t, size, **k)
SC = []
def scene(name, src, n, ov=(), punch=(), flash=(), first=0, dim=0.0, grade=None):
    SC.append(dict(name=name, src=src, n=n, ov=list(ov), punch=list(punch), flash=list(flash), first=first, dim=dim, grade=grade))
LL = lambda im, x: x + im.width / 2   # place by left edge
def L(t, size, x, y, tilt, s0, s1=None, **k): im = S(t, size, **k); return (s0, s1, im, (LL(im, x), y), tilt)
def Rr(t, size, x, y, tilt, s0, s1=None, **k): im = S(t, size, **k); return (s0, s1, im, (x - im.width / 2, y), tilt)
WH = (255, 255, 255)
scene('01_vista', 'vista', 133, ov=[L('THE ANCIENT GREEN', 78, 110, 830, -2, 18), L('…IS NOT ALONE.', 70, 190, 950, 2, 75, bg=YEL)])
scene('02_beam', 'beam', 133, ov=[L('SOMETHING CAME', 74, 110, 820, 2, 12), L('FROM THE SKY.', 80, 180, 940, -2, 64, fg=WH, bg=(196, 58, 168))])
scene('03_doom', 'doom', 133, flash=[3], punch=[0], ov=[(2, 30, S('DOOM', 130, bg=YEL), (1500, 250), -4), (40, None, 'LOGO', (525, 400), -2), (58, None, S('THE WANDERER', 66), (560, 600), 2)])
teach = [('run', 'RUNS ON ALL FOURS'), ('leap', 'LEAPS 10× HIS HEIGHT'), ('wall', 'RUNS UP WALLS'), ('swing', 'SWINGS ON VINES'), ('slam', 'WRECKING BALL'), ('cut', 'ONE SWING. CLEAN CUT.')]
for i, (k, t) in enumerate(teach):
    o = L(t, 70, 100, 940, (-2, 2, -2, 2, -2, 2)[i], 1) if k != 'cut' else Rr(t, 70, 1820, 140, 2, 12)
    scene(f'{4 + i:02d}_{k}', k, 67, punch=[12] if k == 'cut' else [], ov=[o])
scene('10_crew', 'crew', 67, ov=[(4, None, S('THE UFO CREW', 92, fg=WH, bg=RED), (960, 135), -2), (30, None, S('SIX KINDS. ALL HOSTILE.', 60), (980, 955), 1)])
for k, n, t, tl, x, y, a in [('f1', 34, 'ZAN!', -4, 1500, 190, 8), ('f2', 34, 'SPIN!', 3, 1440, 200, 9), ('f3', 33, 'SLICE!', -3, 420, 210, 10), ('f4', 32, 'LUNGE!', 4, 420, 200, 9)]:
    scene('11_' + k, k, n, punch=[a], ov=[(a - 2, None, S(t, 120, bg=YEL), (x, y), tl)])
scene('12_stand', 'stand', 67, ov=[Rr('OUTNUMBERED?', 88, 1800, 930, -2, 10)])
scene('13_henshin', 'henshin', 200, flash=[133], punch=[133], ov=[L('THEN HE CHANGES.', 72, 110, 940, -2, 60, 133), (134, None, 'HENSHIN', (440, 330), -3), (150, None, S('TRANSFORM', 78, fg=WH, bg=RED), (470, 610), 2)])
scene('14_punch', 'punch', 67, punch=[8], ov=[Rr('NO SWORD.', 92, 1810, 940, -2, 2)])
scene('15_chain', 'chain', 67, punch=[12], ov=[L('EVERYTHING HE HITS…', 76, 110, 940, 2, 2)])
scene('16_dive', 'dive', 66, punch=[12], ov=[L('…GOES BOOM.', 104, 110, 180, -3, 14, bg=YEL)])
scene('17_stills', 'STILLS', 133, ov=[(0, None, S('THE CAMERAMAN', 80, fg=WH, bg=INK), (470, 120), -2), (66, None, S('CATCHES EVERY MOMENT', 66, bg=YEL), (1330, 965), 2)])
scene('18_end', 'end', 200, dim=0.38, ov=[(0, None, 'LOGO', (1180, 290), -2), (12, None, S('PLAY FREE', 96, bg=YEL), (1180, 520), 2),
      (24, None, S('on your phone, in your browser', 46), (1180, 660), -1), (36, None, S('itemnautsoft.github.io/Soft', 50, bg=PAPER), (1180, 780), 1), (52, None, S('a game by itemnaut', 42, fg=WH, bg=INK), (1180, 900), -2)])

total = sum(s['n'] for s in SC)
print('frames', total, 'seconds', round(total / FPS, 2))

LOGO = logo(0.95); HENSHIN = big_kanji('変身', 330)
def overlay_img(o):
    return LOGO if o == 'LOGO' else HENSHIN if o == 'HENSHIN' else o

def pop(base, img, cx, cy, tilt, age):
    # pop in over 5 frames: overshoot scale, then settle
    k = min(1, age / 5); s = 1.25 - 0.25 * (1 - (1 - k) ** 3) if age < 5 else 1.0
    if age < 2: s = 1.35
    im = img.rotate(tilt, resample=Image.BICUBIC, expand=True)
    if s != 1: im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.BICUBIC)
    if age < 5: a = im.split()[3].point(lambda v: int(v * min(1, (age + 1) / 3))); im.putalpha(a)
    base.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))

PV = os.environ.get('PREV')
if PV: FR = f'{R}/prev'; OUT = f'{R}/pscenes'; os.makedirs(OUT, exist_ok=True)
def stills_list():
    order = ['run_gallop', 'leap_leap', 'swing_swing', 'cut_multicut', 'f2_multicut', 'henshin_henshin', 'chain_boom', 'dive_divekick']
    d = 'pstills' if PV else 'stills'; return [f for o in order for f in sorted(glob.glob(f'{R}/{d}/{o}*.jpg'))[:1]]
_pile = {}
TILT = [-5, 4, -2, 6, -4, 3, -6, 2]; OFF = [(-150, 20), (170, -10), (-60, -30), (90, 30), (-190, 0), (150, 10), (-40, 20), (60, -10)]
def table():
    im = Image.new('RGB', (W, H), PAPER); d = ImageDraw.Draw(im)
    for y in range(0, H, 54): d.line([(0, y), (W, y)], fill=(230, 220, 196), width=2)
    return im
def print_img(f, pw=1180):   # a photo print: white border, ink edge, hard shadow
    ph = round(pw * 9 / 16); b = 26; c = Image.new('RGBA', (pw + b * 2 + 30, ph + b * 2 + 30), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    d.rectangle([14, 14, pw + b * 2 + 13, ph + b * 2 + 13], fill=INK); d.rectangle([0, 0, pw + b * 2, ph + b * 2], fill=(255, 255, 255), outline=INK, width=6)
    c.paste(Image.open(f).convert('RGB').resize((pw, ph), Image.LANCZOS), (b, b)); return c
def lay(im, f, k, z=1.0):
    p = print_img(f, int(1180 * z)).rotate(TILT[k % 8], Image.BICUBIC, expand=True); ox, oy = OFF[k % 8]; im = im.convert('RGBA'); im.alpha_composite(p, (max(0, int(W / 2 + ox - p.width / 2)), max(0, int(H / 2 + oy - p.height / 2)))); return im.convert('RGB')
def frame_img(sc, i, stills):
    if sc['src'] == 'STILLS':   # the cameraman's own shots slapped down on the table, one per beat
        beat = 60 / 108 * FPS; k = min(len(stills) - 1, int(i // beat)); j = i - k * beat
        if k not in _pile:
            im = table() if k == 0 else _pile[k - 1]; _pile[k] = lay(im, stills[k], k); 
        base = table() if k == 0 else _pile[k - 1]
        im = lay(base, stills[k], k, 1.14 - 0.14 * min(1, (j + 1) / 4)) if j < 3 else _pile[k]
        if j < 3: im = Image.blend(im, Image.new('RGB', (W, H), (255, 255, 255)), 0.75 - j * 0.25)
        return im
    if PV:
        fs = sorted(glob.glob(f"{FR}/{sc['src']}/*.jpg")); return Image.open(min(fs, key=lambda f: abs(int(f[-8:-4]) - i))).convert('RGB').resize((W, H))
    path = f"{FR}/{sc['src']}/{i:04d}.jpg"
    if not os.path.exists(path): path = sorted(glob.glob(f"{FR}/{sc['src']}/*.jpg"))[-1]
    return Image.open(path).convert('RGB')

def render_scene(sc, stills):
    tmp = f"{OUT}/{sc['name']}.tmp.mp4"; dst = f"{OUT}/{sc['name']}.mp4"
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), tmp], stdin=subprocess.PIPE)
    for i in range(sc['n']):
        im = frame_img(sc, i, stills)
        # punch-in on hits
        for pf in sc['punch']:
            a = i - pf
            if 0 <= a < 7:
                z = 1 + 0.07 * (1 - a / 7); im = im.resize((int(W * z), int(H * z)), Image.BICUBIC); ox, oy = (im.width - W) // 2, (im.height - H) // 2; im = im.crop((ox, oy, ox + W, oy + H))
        if sc['dim']: im = ImageEnhance.Brightness(im).enhance(1 - sc['dim'])
        base = im.convert('RGBA')
        for (s0, s1, img, (cx, cy), tilt) in sc['ov']:
            if i >= s0 and (s1 is None or i < s1): pop(base, overlay_img(img), cx, cy, tilt, i - s0)
        im = base.convert('RGB')
        for ff in sc['flash']:
            a = i - ff
            if 0 <= a < 6: im = Image.blend(im, Image.new('RGB', (W, H), (255, 255, 255)), max(0, 0.9 - a * 0.17))
        p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait()
    if p.returncode == 0: os.replace(tmp, dst)
    return dst

if __name__ == '__main__' and PV:
    st = stills_list(); ims = []
    import types
    for sc in SC:
        if sc['src'] == 'STILLS': [frame_img(sc, round(q * 60 / 108 * FPS) + 4, st) for q in range(8)]
        i = sc['n'] - 6; im = frame_img(sc, i, st)
        if sc['dim']: im = ImageEnhance.Brightness(im).enhance(1 - sc['dim'])
        b = im.convert('RGBA')
        for (s0, s1, img, (cx, cy), tl) in sc['ov']:
            if s1 is None or i < s1 or True: pop(b, overlay_img(img), cx, cy, tl, 99)
        ims.append(b.convert('RGB').resize((640, 360)))
    S_ = Image.new('RGB', (4 * 644, 364 * ((len(ims) + 3) // 4)), 'white')
    for q, im in enumerate(ims): S_.paste(im, (q % 4 * 644, q // 4 * 364))
    S_.save('/tmp/ov.jpg', quality=88)
elif __name__ == '__main__':
    only = sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] != 'all' else None
    st = stills_list(); print('stills', len(st))
    for sc in SC:
        if only and not any(sc['name'].startswith(o) or sc['src'] == o for o in only): continue
        render_scene(sc, st); print('scene', sc['name'], flush=True)
    with open(f'{OUT}/list.txt', 'w') as f:
        for sc in SC: f.write(f"file '{OUT}/{sc['name']}.mp4'\n")

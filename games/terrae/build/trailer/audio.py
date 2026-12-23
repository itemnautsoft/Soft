# Music cut on bars + synthesized SFX, mixed and normalized (~-15 LUFS).
import numpy as np, glob, subprocess, scipy.io.wavfile as wf
from PIL import Image
import edit
R = edit.R; SR = 44100; FPS = 30
MUS = '/home/claude/soft/games/terrae/music.mp3'
TOTAL = sum(s['n'] for s in edit.SC) / FPS

# ---- music: trailer 0–35.56 ← song 8.89–44.44; 35.56–53.33 ← song 102.22–120.0; 53.33–end ← song 142.22– (fade)
BAR = edit.BAR
segs = [(4 * BAR, 20 * BAR), (46 * BAR, 54 * BAR), (64 * BAR, 64 * BAR + (TOTAL - 24 * BAR))]
flt = []
for i, (a, b) in enumerate(segs):
    flt.append(f'[0:a]atrim={a:.4f}:{b:.4f},asetpts=PTS-STARTPTS,afade=t=in:d=0.012,afade=t=out:st={b - a - 0.015:.4f}:d=0.015[m{i}]')
flt.append(''.join(f'[m{i}]' for i in range(len(segs))) + f'concat=n={len(segs)}:v=0:a=1,afade=t=out:st={TOTAL - 2.6:.3f}:d=2.6[mo]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', MUS, '-filter_complex', ';'.join(flt), '-map', '[mo]', '-ar', str(SR), '-ac', '2', f'{R}/music_cut.wav'], check=True)

# ---- sfx synth
rng = np.random.default_rng(3)
def env(n, a=0.005, r=None):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4));
    if r: e *= np.exp(-t / r)
    return e
from scipy.signal import lfilter
def lp(x, fc):
    k = 1 - np.exp(-2 * np.pi * fc / SR); return lfilter([k], [1, -(1 - k)], x)
def lp_sweep(x, f0, f1):
    fc = np.geomspace(f0, f1, len(x)); k = 1 - np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = 0.0
    for i in range(len(x)): s += k[i] * (x[i] - s); y[i] = s
    return y
def sweep(f0, f1, d, kind='sin'):
    n = int(d * SR); f = np.geomspace(f0, f1, n); ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) if kind == 'sin' else 2 * (ph / (2 * np.pi) % 1) - 1
def noise(d): return rng.uniform(-1, 1, int(d * SR))
def boom(big=1.0):
    d = 1.1 + 0.4 * big; n = int(d * SR)
    x = lp_sweep(noise(d), 3000, 60) * 1.4 + sweep(120, 28, d) * 0.9
    return x * env(n, 0.003, 0.35 + 0.15 * big) * big
def shing():
    d = 0.35; n = int(d * SR); x = sweep(2600, 1500, d) * 0.5 + (noise(d) - lp(noise(d), 3000)) * 0.6
    return x * env(n, 0.002, 0.09)
def whoosh(d=0.32):
    n = int(d * SR); x = lp_sweep(noise(d), 500, 4000) - lp(noise(d), 200) * 0.2; t = np.linspace(0, 1, n)
    return x * np.sin(np.pi * t) ** 2 * 0.8
def hit():
    d = 0.35; n = int(d * SR); return (sweep(160, 45, d) * 0.9 + lp(noise(d), 1800) * 0.8) * env(n, 0.002, 0.08)
def shutter():
    a = (noise(0.012) * env(int(0.012 * SR), 0.0005, 0.003)); out = np.zeros(int(0.09 * SR)); out[:len(a)] += a; out[int(0.055 * SR):int(0.055 * SR) + len(a)] += a * 0.8; return out * 0.9
def crackle(): d = 0.05; n = int(d * SR); return (noise(d) - lp(noise(d), 4000)) * env(n, 0.001, 0.012) * 0.9
def riser(d):
    n = int(d * SR); t = np.linspace(0, 1, n); return (lp_sweep(noise(d), 300, 9000) * 0.6 + sweep(160, 1400, d, 'saw') * 0.15) * t ** 2
def thunder(): d = 1.6; n = int(d * SR); return (lp_sweep(noise(d), 5000, 80) * 1.6 + sweep(70, 26, d) * 0.8) * env(n, 0.002, 0.5)

track = np.zeros(int((TOTAL + 2) * SR))
def put(t, x, g=1.0):
    i = int(t * SR); j = min(len(track), i + len(x)); track[i:j] += x[:j - i] * g

# scene start times
start = {}; t = 0
for sc in edit.SC: start[sc['src'] if sc['src'] != 'STILLS' else 'stills'] = t; t += sc['n'] / FPS
fs = lambda k, f: start[k] + f / FPS

def spikes(k, thr=12, gap=6):
    files = sorted(glob.glob(f'{edit.FR}/{k}/*.jpg')); m = [np.asarray(Image.open(f).convert('L').resize((96, 54))).mean() for f in files]
    out = [];
    for i in range(1, len(m)):
        if m[i] - m[i - 1] > thr and (not out or i - out[-1] > gap): out.append(i)
    return out

put(start['beam'], sweep(220, 660, 2.4) * env(int(2.4 * SR), 0.3) * 0.25)
put(fs('doom', 0), boom(1.4), 0.9); put(fs('doom', 0), hit(), 0.8); put(fs('doom', 36), hit(), 0.6)
for k in ['run', 'leap', 'wall', 'swing', 'slam', 'cut']: put(start[k] - 0.12, whoosh(0.28), 0.35)
put(fs('leap', 2), whoosh(0.5), 0.6)
put(fs('swing', 22), whoosh(0.6), 0.6)
for f in [18, 27, 33, 39, 45, 52]: put(fs('slam', f), hit(), 0.45); put(fs('slam', f), crackle(), 0.5)
put(fs('cut', 8), whoosh(0.25), 0.6); put(fs('cut', 12), shing(), 0.9); put(fs('cut', 46), hit(), 0.6); put(fs('cut', 52), hit(), 0.45)
put(start['crew'], sweep(90, 60, 0.8, 'saw') * env(int(0.8 * SR), 0.02, 0.4) * 0.25)
for k, a in [('f1', 4), ('f2', 4), ('f3', 6), ('f4', 5)]: put(fs(k, a), whoosh(0.22), 0.6); put(fs(k, a + 4), shing(), 0.8); put(fs(k, a + 4), hit(), 0.5)
# transformation: crackles building, riser, thunder on the drop
for f in range(0, 117, 2):
    if rng.random() < 0.15 + f / 150: put(fs('henshin', f), crackle(), 0.6)
put(fs('henshin', 133) - 2.4, riser(2.4), 0.55)
put(fs('henshin', 133), thunder(), 1.0); put(fs('henshin', 133), boom(1.2), 0.7)
for k in ['punch', 'chain', 'dive']:
    sp = spikes(k); print(k, 'booms at', sp)
    for f in ([] if k == 'dive' else sp[:4]): put(fs(k, f), boom(1.0), 0.75)
put(fs('punch', 5), hit(), 0.8); put(fs('chain', 7), hit(), 0.9); put(fs('dive', 0), whoosh(0.45), 0.7); put(fs('dive', 10), boom(1.3), 0.9)
beat = 60 / 108
for i in range(8): put(start['stills'] + i * beat, shutter(), 0.9)
put(start['end'], hit(), 0.7)
track = np.tanh(track * 0.9) * 0.9
st = np.stack([track, track], 1)
wf.write(f'{R}/sfx.wav', SR, (st * 32767).astype(np.int16))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{R}/music_cut.wav', '-i', f'{R}/sfx.wav', '-filter_complex',
                f'[0:a]volume=0.85[m];[1:a]volume=0.55[s];[m][s]amix=inputs=2:normalize=0:duration=first,atrim=0:{TOTAL:.3f},loudnorm=I=-14:TP=-1.5:LRA=11[o]',
                '-map', '[o]', '-ar', str(SR), '-ac', '2', f'{R}/mix.wav'], check=True)
print('audio ok', TOTAL)

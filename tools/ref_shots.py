"""Cut detection + camera contact sheets for a reference video.
Usage: py ref_shots.py "D:\\youtube_shorts\\reference\\<video>"   [--thr 14]
Needs <video>\\images\\frame_X.XXs.jpg (0.1 s). Writes <video>\\camera_analysis\\
  shots.json  [{shot,start,end,dur}]  and  sheet_NN.jpg (one tile per 0.8 s of each shot, labelled S<shot> t<sec>).
Then look at every sheet and label each shot with a camera type from the skill's camera rules."""
import glob, json, os, sys
from PIL import Image, ImageDraw
root = sys.argv[1]; thr = float(sys.argv[sys.argv.index('--thr')+1]) if '--thr' in sys.argv else 14
fs = sorted(glob.glob(os.path.join(root, 'images', 'frame_*.jpg')), key=lambda f: float(os.path.basename(f)[6:-5]))
out = os.path.join(root, 'camera_analysis'); os.makedirs(out, exist_ok=True)
prev = None; cuts = [0]
for i, f in enumerate(fs):
    px = Image.open(f).convert('L').resize((64, 36)).tobytes()
    if prev is not None and sum(abs(a-b) for a, b in zip(px, prev))/len(px) > thr and i-cuts[-1] >= 3: cuts.append(i)
    prev = px
ends = cuts[1:]+[len(fs)]
shots = [{'shot': j, 'start': round(s*.1, 1), 'end': round(e*.1, 1), 'dur': round((e-s)*.1, 1)} for j, (s, e) in enumerate(zip(cuts, ends))]
json.dump(shots, open(os.path.join(out, 'shots.json'), 'w'), indent=1)
pick = [(k, j) for j, (s, e) in enumerate(zip(cuts, ends)) for k in (range(s+1, e, 8) if e-s > 1 else [s])]
W, H, C, P = 384, 216, 5, 30
for n in range(0, len(pick), P):
    g = pick[n:n+P]; sh = Image.new('RGB', (W*C, H*((len(g)+C-1)//C))); dr = ImageDraw.Draw(sh)
    for i, (k, j) in enumerate(g):
        x, y = (i % C)*W, (i//C)*H; sh.paste(Image.open(fs[k]).resize((W, H)), (x, y))
        dr.rectangle([x, y, x+120, y+22], fill=(0, 0, 0)); dr.text((x+4, y+5), f'S{j} t{k*.1:.1f}', fill=(255, 255, 0))
    sh.save(os.path.join(out, f'sheet_{n//P:02d}.jpg'), quality=80)
d = [s['dur'] for s in shots]
print(f'{len(fs)} frames, {len(shots)} shots, mean {sum(d)/len(d):.2f}s -> {out}')

# Splits an in-game "아이템 컬렉션" screen recording into one still per opened collection,
# and makes contact sheets for reading them. Needs ffmpeg, Python with numpy + Pillow.
#
#   python tools/collection-video.py <video.mp4> <out-dir>
#
# out-dir/states.json   one entry per opened collection: t0, t1, dur (seconds)
# out-dir/frames/NNN.jpg full frame from the middle of each state
# out-dir/titles_K.jpg  panel title + effect + page number per state (to read the order)
# out-dir/panels_K.jpg  whole detail panel per state (item names with +N; text colour = grade)
# out-dir/list_K.jpg    left list column from every 3rd state (to check nothing was skipped:
#                       the list is one continuous scroll, so compare its order with the opened order)
#
# Layout assumes a 2560x1440 recording of the PC client (other sizes are scaled to that first).
# Changes are found from the panel title + effect lines (mean frame difference > 1.5): the title line alone misses
# titles that differ only in Ⅰ/Ⅱ. Still compare with the list: a collection held under 0.1s can merge.
import io, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw

V, OUT = sys.argv[1], sys.argv[2]
os.makedirs(f'{OUT}/frames', exist_ok=True)
SCALE = 'scale=2560:1440'
FPS = 20

raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', V, '-vf', f'fps={FPS},{SCALE},crop=820:150:1670:282,format=gray',
                      '-f', 'rawvideo', '-'], capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, 150, 820).astype(np.int16)
d = np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2))
cuts = [0] + [i + 1 for i, v in enumerate(d) if v > 1.5] + [len(fr)]
states = [{'t0': a / FPS, 't1': b / FPS, 'dur': round((b - a) / FPS, 2)} for a, b in zip(cuts, cuts[1:]) if b - a >= 2]
json.dump(states, open(f'{OUT}/states.json', 'w'), indent=0)

def grab(t):
    png = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{t:.2f}', '-i', V, '-frames:v', '1', '-vf', SCALE,
                          '-f', 'image2pipe', '-vcodec', 'png', '-'], capture_output=True).stdout
    return Image.open(io.BytesIO(png)).convert('RGB')

def sheets(tiles, w, h, cols, rows, name):
    per = cols * rows
    for s in range(0, len(tiles), per):
        ch = tiles[s:s + per]
        sh = Image.new('RGB', (w * cols, h * ((len(ch) + cols - 1) // cols)), (40, 40, 40))
        for j, t in enumerate(ch): sh.paste(t, ((j % cols) * w, (j // cols) * h))
        sh.save(f'{OUT}/{name}_{s // per}.jpg', quality=90)

titles, panels, lists = [], [], []
for n, s in enumerate(states):
    im = grab(s['t0'] + min(s['dur'] * 0.7, s['dur'] - 0.05))   # late in the state: prices and fades have settled
    im.save(f'{OUT}/frames/{n:03d}.jpg', quality=88)
    row = Image.new('RGB', (580, 75)); row.paste(im.crop((1670, 280, 2490, 430)).resize((410, 75)), (40, 0))
    row.paste(im.crop((1360, 1270, 1600, 1360)).resize((120, 45)), (455, 15))
    ImageDraw.Draw(row).text((2, 28), str(n), fill=(255, 255, 0)); titles.append(row)
    p = Image.new('RGB', (620, 700)); p.paste(im.crop((1660, 270, 2500, 1180)).resize((620, 672)), (0, 28))
    ImageDraw.Draw(p).text((5, 8), f'#{n}', fill=(255, 255, 0)); panels.append(p)
    if n % 3 == 0:
        t = Image.new('RGB', (470, 520)); t.paste(im.crop((60, 270, 1000, 1250)).resize((470, 490)), (0, 30))
        ImageDraw.Draw(t).text((5, 8), f'state {n}', fill=(255, 255, 0)); lists.append(t)

sheets(titles, 580, 75, 4, 32, 'titles')
sheets(panels, 620, 700, 4, 3, 'panels')
sheets(lists, 470, 520, 6, 4, 'list')
print(len(states), 'states; shortest', sorted(x['dur'] for x in states)[:5])

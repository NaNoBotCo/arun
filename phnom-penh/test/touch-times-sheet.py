# Contact sheets from test/touch-times.mjs frames: python3 -I test/touch-times-sheet.py <dir> [<before dir>]
# One sheet per size and pose; with a second folder, before on the top row and after under it.
import sys, os
from PIL import Image, ImageDraw
d = sys.argv[1]; before = sys.argv[2] if len(sys.argv) > 2 else None
TIMES = ['0520', '0550', '0620', '0740', '1200', '1555', '1625', '1710', '1810', '2030', '0200']
if os.path.exists(os.path.join(d, 'phone-open-0540.png')): TIMES = ['0520', '0540', '0550', '0600', '0610', '0620', '0630', '0645', '0700', '0720', '0740']
for size, h in (('phone', 520), ('laptop', 300)):
    for pose in ('open', 'close', 'low'):
        rows = []
        for src in ([before] if before else []) + [d]:
            ims = []
            for t in TIMES:
                p = os.path.join(src, f'{size}-{pose}-{t}.png')
                if not os.path.exists(p): continue
                im = Image.open(p).convert('RGB'); im = im.resize((int(im.width * h / im.height), h))
                ImageDraw.Draw(im).text((6, 4), t[:2] + ':' + t[2:], fill=(255, 255, 0))
                ims.append(im)
            if ims: rows.append(ims)
        if not rows: continue
        # laptops are wide: split each row in two so the sheet stays readable
        per = 6 if size == 'laptop' else 11
        strips = []
        for k in range(0, len(TIMES), per):
            for r in rows:
                part = r[k:k + per]
                if not part: continue
                W = sum(i.width for i in part) + 6 * (len(part) - 1)
                s = Image.new('RGB', (W, h), (30, 30, 30)); x = 0
                for im in part: s.paste(im, (x, 0)); x += im.width + 6
                strips.append(s)
        W = max(s.width for s in strips); H = sum(s.height for s in strips) + 6 * (len(strips) - 1)
        sheet = Image.new('RGB', (W, H), (60, 60, 60)); y = 0
        for s in strips: sheet.paste(s, (0, y)); y += s.height + 6
        out = os.path.join(d, f'sheet-{size}-{pose}.jpg'); sheet.save(out, quality=84); print(out, sheet.size)

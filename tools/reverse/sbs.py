import sys
from PIL import Image
a, b, d, out = sys.argv[1:5]
box = tuple(map(int, sys.argv[5].split(',')))
ims = [Image.open(x).convert('RGB').crop(box) for x in (a, b, d)]
W, H = ims[0].size
o = Image.new('RGB', (W * 3 + 16, H), 'black')
for i, im in enumerate(ims):
    o.paste(im, (i * (W + 8), 0))
o.save(out)

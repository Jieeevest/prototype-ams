import sys
from PIL import Image, ImageChops
a, b, out = sys.argv[1], sys.argv[2], sys.argv[3]
boxes = [tuple(map(int, x.split(','))) for x in sys.argv[4:]] or [None]
A, B = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
for box in boxes:
    ca, cb = (A.crop(box), B.crop(box)) if box else (A, B)
    d = ImageChops.difference(ca, cb)
    bbox = d.getbbox()
    px = sum(1 for p in d.getdata() if max(p) > 40)
    print(box, 'diff bbox', bbox, 'pixels>40:', px)
d = ImageChops.difference(A, B).point(lambda v: 255 if v > 40 else 0)
Image.composite(Image.new('RGB', A.size, (255, 0, 0)), A, d.convert('L')).save(out)

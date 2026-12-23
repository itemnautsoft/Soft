import sys,glob
from PIL import Image,ImageDraw
ks=sys.argv[1].split(','); S=Image.new('RGB',(8*322,len(ks)*184),'white'); d=ImageDraw.Draw(S)
for r,k in enumerate(ks):
    f=sorted(glob.glob(f'prev/{k}/*.jpg'))
    for i in range(8):
        p=f[round(i*(len(f)-1)/7)]; S.paste(Image.open(p).resize((320,180)),(i*322,r*184)); d.text((i*322+4,r*184+3),k+' '+p[-8:-4],fill='yellow',stroke_width=2,stroke_fill='black')
S.save(sys.argv[2],quality=88)

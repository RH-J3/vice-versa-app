# our own signs, posters, plates, floor marks and the night outside. All drawn here; made-up names only
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
A, OUT = sys.argv[1], sys.argv[2].rstrip('/')+'/'; F = A+'/fonts/'; os.makedirs(OUT, exist_ok=True)
R = random.Random(7); npr = np.random.default_rng(7)
font = lambda n, s: ImageFont.truetype(F+n+'.ttf', s)
def fit(d, box, t, f, col, stroke=0, sc=None):
    x0, y0, x1, y1 = box; s = 400
    while s > 8:
        fo = font(f, s); b = d.textbbox((0, 0), t, font=fo, stroke_width=stroke)
        if b[2]-b[0] <= x1-x0 and b[3]-b[1] <= y1-y0: break
        s -= 3
    d.text(((x0+x1)/2-(b[0]+b[2])/2, (y0+y1)/2-(b[1]+b[3])/2), t, font=fo, fill=col, stroke_width=stroke, stroke_fill=sc)
def worn(im, k=1.0, rust=True):                               # chips, scratches and rust from the edges
    w, h = im.size; a = np.asarray(im.convert('RGB')).astype(float)
    n = Image.fromarray((npr.random((h//24+2, w//24+2))*255).astype('u1')).resize((w, h), Image.BICUBIC); n2 = Image.fromarray((npr.random((h//5+2, w//5+2))*255).astype('u1')).resize((w, h), Image.BICUBIC)
    n = np.asarray(n)/255*.6+np.asarray(n2)/255*.4
    yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(xx, w-xx), np.minimum(yy, h-yy))/min(w, h)
    chip = np.clip((n-(.66+np.clip(e*2.2, 0, .24)))*14*k, 0, 1)[..., None]
    a = a*(1-chip)+np.array([92, 58, 40] if rust else [120, 118, 112])*chip
    a *= (.80+.28*np.asarray(n2)[..., None]/255)
    im = Image.fromarray(a.clip(0, 255).astype('u1')); d = ImageDraw.Draw(im)
    for _ in range(int(26*k)): x, y, l, t = R.random()*w, R.random()*h, R.random()*w*.2, R.random()*6.3; d.line((x, y, x+l*math.cos(t), y+l*math.sin(t)), fill=(70, 62, 56), width=1)
    return im
def base(w, h, c): im = Image.new('RGB', (w, h), c); return im, ImageDraw.Draw(im)
# 1 big tire sign
im, d = base(1200, 480, '#13406b'); d.rectangle((16, 16, 1183, 463), outline='#f1e4c4', width=10); fit(d, (60, 40, 820, 320), 'TIRES', 'Bungee', '#ffc531', 6, '#7c1d18'); fit(d, (60, 340, 820, 430), 'MOUNTED  ·  BALANCED', 'BebasNeue', '#f1e4c4')
d.ellipse((860, 80, 1150, 370), fill='#17181a'); d.ellipse((925, 145, 1085, 305), fill='#d9d4c6'); d.ellipse((975, 195, 1035, 255), fill='#17181a')
for k in range(5): a = k*1.2566; d.line((1005, 225, 1005+74*math.cos(a), 225+74*math.sin(a)), fill='#6b6a66', width=20)
fit(d, (850, 385, 1160, 440), 'WHILE YOU WAIT', 'BebasNeue', '#ffc531'); worn(im).save(OUT+'tires.png')
# 2 round oil sign
im, d = base(700, 700, '#000000'); d.ellipse((6, 6, 694, 694), fill='#b3221c'); d.ellipse((40, 40, 660, 660), outline='#f4ead2', width=16); fit(d, (110, 250, 590, 430), 'KEYLINE', 'AlfaSlabOne', '#f4ead2'); fit(d, (190, 450, 510, 540), 'MOTOR OIL', 'BebasNeue', '#f4ead2')
d.polygon([(350, 95), (300, 185), (400, 185)], fill='#f4ead2'); d.ellipse((296, 150, 404, 240), fill='#f4ead2')
w = worn(im).convert('RGBA'); m = Image.new('L', im.size, 0); ImageDraw.Draw(m).ellipse((6, 6, 694, 694), fill=255); w.putalpha(m); w.save(OUT+'oil.png')
# 3 brakes, 4 no smoking, 5 hours, 6 wash hands, 7 parts
im, d = base(900, 600, '#e9b51f'); d.rectangle((0, 0, 899, 150), fill='#1b1b1d'); fit(d, (40, 20, 860, 135), 'GULFSIDE', 'BowlbyOne', '#e9b51f'); fit(d, (50, 175, 850, 400), 'BRAKES', 'Bungee', '#1b1b1d'); fit(d, (50, 430, 850, 560), 'SHOCKS & STRUTS', 'BebasNeue', '#a51d17'); worn(im).save(OUT+'brakes.png')
im, d = base(640, 480, '#eee9de'); d.rectangle((0, 0, 639, 110), fill='#b81f1a'); fit(d, (30, 14, 610, 100), 'DANGER', 'BebasNeue', '#ffffff'); fit(d, (40, 140, 600, 290), 'NO SMOKING', 'BebasNeue', '#1b1b1d'); fit(d, (40, 320, 600, 430), 'FUEL VAPORS', 'BebasNeue', '#1b1b1d'); worn(im, .7).save(OUT+'smoke.png')
im, d = base(560, 760, '#1d5a52'); d.rectangle((18, 18, 541, 741), outline='#eadfc3', width=7); fit(d, (50, 50, 510, 190), 'OPEN', 'Bungee', '#eadfc3')
for k, t in enumerate(['MON - FRI   8 - 8', 'SAT   9 - 10', 'SUN   GONE FISHING']): fit(d, (60, 240+k*130, 500, 330+k*130), t, 'BebasNeue', '#eadfc3')
fit(d, (60, 650, 500, 715), 'CASH IS KING', 'BebasNeue', '#ffc531'); worn(im, .8).save(OUT+'hours.png')
im, d = base(1100, 420, '#d8432b'); d.polygon([(0, 420), (0, 300), (1100, 120), (1100, 420)], fill='#f3a51f'); fit(d, (50, 30, 1050, 250), 'SUN COAST', 'AlfaSlabOne', '#fff3d8', 8, '#5e1711'); fit(d, (430, 285, 1050, 395), 'SPEED PARTS', 'BebasNeue', '#5e1711'); worn(im).save(OUT+'parts.png')
im, d = base(900, 300, '#23262b'); fit(d, (40, 30, 860, 170), 'CUSTOMERS STAY', 'BebasNeue', '#f2efe6'); fit(d, (40, 165, 860, 280), 'BEHIND THE LINE', 'BebasNeue', '#ffc531'); worn(im, .6, False).save(OUT+'line.png')
# plates
for i, (t, a, b, s) in enumerate([('BCH 771', '#e9eef0', '#145a4a', 'LEONIDA'), ('7K9 PLM', '#f7d8c8', '#8d1f4a', 'SUNSHINE'), ('SLO 044', '#dfe7f2', '#1b2f6b', 'GULF COAST'), ('VC 1986', '#ffd9a1', '#7a2417', 'OCEAN SIDE')]):
    im, d = base(620, 310, a); d.rounded_rectangle((8, 8, 611, 301), 30, outline=b, width=6); fit(d, (40, 80, 580, 240), t, 'BebasNeue', b); fit(d, (170, 20, 450, 68), s, 'BebasNeue', b)
    for x in (70, 550):
        for y in (40, 272): d.ellipse((x-9, y-9, x+9, y+9), fill='#5b5a57')
    worn(im, .8).save(OUT+f'plate{i}.png')
# posters: a night race, a sunset, a wheel
def sun(w, h, c0, c1, c2):
    y = np.linspace(0, 1, h)[:, None, None]; a, b, c = (np.array([int(q[i:i+2], 16) for i in (1, 3, 5)], float) for q in (c0, c1, c2))
    return Image.fromarray(np.broadcast_to(np.where(y < .6, a+(b-a)*(y/.6), b+(c-b)*((y-.6)/.4)), (h, w, 3)).astype('u1').copy())
im = sun(700, 1000, '#1a1040', '#e4407a', '#ffb14a'); d = ImageDraw.Draw(im); d.ellipse((190, 430, 510, 750), fill='#ffd977')
for k in range(7): d.rectangle((180, 610+k*22, 520, 616+k*22+k), fill='#e8567a')
def palm(d, x, y, s, c):
    d.line([(x+math.sin(t/9)*s*.06, y-t*s/22) for t in range(23)], fill=c, width=max(3, int(s*.035)))
    for k in range(11):
        a = math.pi*(k/10)+.0; pts = [(x+math.cos(a)*s*.42*u, y-s*1.02-math.sin(a)*s*.2*u+s*.34*u*u) for u in [i/12 for i in range(13)]]; d.line(pts, fill=c, width=max(2, int(s*.02)))
        for p, q in zip(pts[2:], pts[3:]):
            for sg in (-1, 1): d.line((p[0], p[1], p[0]+sg*s*.02+(q[0]-p[0]), p[1]+s*.085), fill=c, width=max(1, int(s*.009)))
palm(d, 150, 1000, 560, '#160a22'); palm(d, 610, 1000, 430, '#160a22'); fit(d, (40, 40, 660, 220), 'MIDNIGHT', 'Bungee', '#fff0d2'); fit(d, (150, 225, 550, 300), 'PIER RUN', 'BebasNeue', '#ffd977'); fit(d, (60, 905, 640, 975), 'NO ENTRY FEE   NO REFUNDS', 'BebasNeue', '#ffd977'); worn(im, .25, False).save(OUT+'poster0.png')
im = sun(700, 1000, '#0c1a2e', '#0f6f78', '#e9dcae'); d = ImageDraw.Draw(im); d.ellipse((120, 330, 580, 790), outline='#f4ead2', width=26); d.ellipse((300, 510, 400, 610), fill='#f4ead2')
for k in range(10): a = k*.6283; d.line((350+55*math.cos(a), 560+55*math.sin(a), 350+215*math.cos(a), 560+215*math.sin(a)), fill='#f4ead2', width=22)
fit(d, (50, 60, 650, 240), 'DEEP DISH', 'BowlbyOne', '#ffb14a'); fit(d, (90, 850, 610, 950), 'WHEELS SINCE 1979', 'BebasNeue', '#0c1a2e'); worn(im, .25, False).save(OUT+'poster1.png')
im = sun(700, 1000, '#ff7a3c', '#ff4f8b', '#5a1c6e'); d = ImageDraw.Draw(im); palm(d, 350, 940, 760, '#2a0c33'); fit(d, (50, 60, 650, 200), 'KEEP IT', 'Bungee', '#fff0d2'); fit(d, (50, 200, 650, 330), 'COASTAL', 'Bungee', '#fff0d2'); worn(im, .25, False).save(OUT+'poster2.png')
# exit sign
im, d = base(600, 260, '#2a0503'); fit(d, (40, 30, 560, 230), 'EXIT', 'BebasNeue', '#ff3b22'); im.save(OUT+'exit.png')
# the floor's own marks, 12.4 x 12.5 m: old paint, spots of colour, rubber, oil, bay lines. Colour + how much
W = 4096; H = 4129; px = W/12.4; X = lambda x: (x+6.2)*px; Z = lambda z: (z+6.5)*px
dec = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(dec, 'RGBA')
def lay(col, a, draw):                                        # one layer, worn away by noise
    m = Image.new('L', (W, H), 0); draw(ImageDraw.Draw(m)); n = np.asarray(Image.fromarray((npr.random((H//9, W//9))*255).astype('u1')).resize((W, H), Image.BICUBIC)).astype(float)/255
    n2 = np.asarray(Image.fromarray((npr.random((H//70, W//70))*255).astype('u1')).resize((W, H), Image.BICUBIC)).astype(float)/255
    k = np.clip((n*.55+n2*.45-.36)*5, 0, 1)*(np.asarray(m)/255)*a; L = Image.new('RGBA', (W, H), tuple(int(col[i:i+2], 16) for i in (1, 3, 5))+(255,)); L.putalpha(Image.fromarray((k*255).astype('u1'))); dec.alpha_composite(L)
lay('#c79a1e', .75, lambda q: [q.rectangle((X(x)-.05*px, Z(-4.2), X(x)+.05*px, Z(3.6)), fill=255) for x in (-2.25, 2.25)] + [q.rectangle((X(-2.25), Z(3.6)-.05*px, X(2.25), Z(3.6)+.05*px), fill=255)])
lay('#d9d5cb', .5, lambda q: [q.rectangle((X(x)-.04*px, Z(-6), X(x)+.04*px, Z(5.5)), fill=255) for x in (-4.6, 4.75)])
def hazard(q):
    for k in range(-2, 60): x = X(5.55); y = Z(-1.0)+k*.2*px; q.polygon([(x, y), (x+.22*px, y-.2*px), (x+.22*px, y-.1*px), (x, y+.1*px)], fill=255)
lay('#d8a51c', .7, hazard)
# tire marks: two pairs of arcs from the door to the bay
def tyre(q):
    for off in (-.8, .8):
        for wob in (0, .35):
            pts = [(X(5.9-5.0*t+wob*t), Z(1.6+off*(1-.1*t)-3.2*t*t+wob)) for t in [i/60 for i in range(61)]]; q.line(pts, fill=150, width=int(.19*px))
lay('#0b0b0c', .55, tyre)
for _ in range(16):                                            # oil: soft dark pools
    x, z, r = R.uniform(-1.4, 1.4) if R.random() < .6 else R.uniform(-5.5, 5.5), R.uniform(-3, 5), R.uniform(.05, .32); L = Image.new('RGBA', (W, H)) if False else None
    s = int(r*px*2.4); b = Image.new('L', (s*2, s*2), 0); q = ImageDraw.Draw(b)
    for _ in range(9): a, t, k = R.random()*6.3, R.random()*.45*s, R.uniform(.25, .6)*s; q.ellipse((s+t*math.cos(a)-k, s+t*math.sin(a)-k*.8, s+t*math.cos(a)+k, s+t*math.sin(a)+k*.8), fill=R.randint(110, 215))
    b = b.filter(ImageFilter.GaussianBlur(s*.16)).point(lambda v: int(v*.62)); o = Image.new('RGBA', b.size, (12, 11, 11, 255)); o.putalpha(b); dec.alpha_composite(o, (max(0, min(W-2*s, int(X(x))-s)), max(0, min(H-2*s, int(Z(z))-s))))
COL = ['#e8e6df', '#e8e6df', '#e8e6df', '#d9cf4a', '#2fae6a', '#e05aa8', '#2f8fc4', '#c8332a', '#7a4bc0']
d = ImageDraw.Draw(dec, 'RGBA')
for _ in range(2600):                                          # spots of paint, thick where cars are sprayed
    if R.random() < .72: a, r = R.random()*6.283, abs(R.gauss(0, 1.5)); x, z = r*math.cos(a)*.9-.4, -2.4+r*math.sin(a)*1.1
    else: x, z = R.uniform(-6, 6), R.uniform(-6.3, 5.8)
    c = COL[int(R.random()**1.5*len(COL))]; s = (.0034+.013*R.random()**5)*px; c = tuple(int(c[i:i+2], 16) for i in (1, 3, 5)); d.ellipse((X(x)-s, Z(z)-s*R.uniform(.7, 1), X(x)+s, Z(z)+s), fill=c+(R.randint(60, 170),))
for _ in range(26):                                            # splashes
    x, z = R.gauss(-.5, 2.2), R.gauss(-2, 2); c = COL[int(R.random()*len(COL))]; c = tuple(int(c[i:i+2], 16) for i in (1, 3, 5)); n = R.randint(20, 70); k = R.uniform(.05, .22)
    for _ in range(n): a, r = R.random()*6.3, abs(R.gauss(0, k)); s = R.uniform(.002, .02)*px*(1-r); d.ellipse((X(x+r*math.cos(a))-s, Z(z+r*math.sin(a))-s, X(x+r*math.cos(a))+s, Z(z+r*math.sin(a))+s), fill=c+(R.randint(90, 190),))
dec.save(OUT+'floor.png', compress_level=3)
# the night outside, out of focus: haze, low buildings, windows, a strip of neon, street lights
W, H = 3072, 1024; y = np.linspace(0, 1, H)[:, None, None]; a = np.array([7., 8, 18]); b = np.array([46., 26, 62]); c = np.array([96., 44, 74])
im = Image.fromarray(np.broadcast_to(np.where(y < .45, a+(b-a)*(y/.45)**2, b+(c-b)*np.clip((y-.45)/.25, 0, 1)), (H, W, 3)).astype('u1').copy()); d = ImageDraw.Draw(im)
x = 0
while x < W:
    w, h = R.randint(120, 380), R.randint(120, 430) if R.random() < .8 else R.randint(430, 640); g = R.randint(9, 19); d.rectangle((x, 720-h, x+w, 760), fill=(g, g, int(g*1.5)))
    for i in range(int(w/26)):
        for j in range(int(h/34)):
            if R.random() < .26: q = R.choice([(255, 196, 120), (255, 214, 160), (190, 215, 255), (255, 150, 90)]); f = R.uniform(.25, .9); d.rectangle((x+8+i*26, 728-h+j*34, x+20+i*26, 742-h+j*34), fill=tuple(int(v*f) for v in q))
    if R.random() < .3: q = R.choice([(255, 60, 150), (40, 220, 255), (255, 120, 40)]); d.rectangle((x+6, 716-h, x+w-6, 726-h), fill=q)
    x += w+R.randint(-10, 60)
d.rectangle((0, 742, W, H), fill=(13, 12, 17))
for k in range(26): x = R.randint(0, W); y0 = R.randint(610, 700); q = (255, 180, 100) if R.random() < .7 else (255, 70, 60); d.ellipse((x-13, y0-13, x+13, y0+13), fill=q)
im.filter(ImageFilter.GaussianBlur(6)).save(OUT+'night.jpg', quality=92)
print('signs done')

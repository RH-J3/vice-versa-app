# the dressing room at night: an open closet, a window on the street, a lamp in the corner. Seen from +z only: whoever
# is dressed stands in the middle, looking at +z
import sys, math, random, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
FLOOR = 2048                                                            # the size of the floor's picture
X0, X1, Z0, Z1, H, D0 = -4.4, 4.4, -2.6, 5.4, 2.8, -3.3               # walls; D0: how deep the closet goes
CX, CH, ROD, SHELF = 1.62, 2.36, 1.80, 1.96                             # the closet: half its width, its height, its rail, its shelf
def pictures(A, PIC):                                                   # what is drawn for this room: rug, board, posters, the street
    from PIL import Image, ImageDraw, ImageFilter
    r = np.random.RandomState(5)
    def grain(im, k): a = np.asarray(im, 'f4'); n = r.normal(0, k, a.shape[:2])[..., None]; return Image.fromarray(np.clip(a+n, 0, 255).astype('u1'))
    W, Hh = 1400, 1000; im = Image.new('RGB', (W, Hh), '#2a1416'); d = ImageDraw.Draw(im)
    for m, c in ((34, '#c9b48a'), (46, '#2a1416'), (92, '#b8543c'), (104, '#2a1416'), (120, '#c9b48a'), (126, '#3a1a1c')): d.rectangle((m, m, W-m, Hh-m), fill=c)
    for k in range(-9, 10):
        for j in range(-6, 7):
            x, y = W/2+k*66, Hh/2+j*66
            if 150 < x < W-150 and 150 < y < Hh-150:
                q = 26 if (k+j) % 2 == 0 else 12; d.polygon([(x, y-q), (x+q, y), (x, y+q), (x-q, y)], fill='#b8543c' if q > 20 else '#c9b48a'); 
                if q > 20: d.polygon([(x, y-12), (x+12, y), (x, y+12), (x-12, y)], fill='#1d4a50')
    grain(im.resize((700, 500)).resize((W, Hh)), 9).save(PIC+'rug.png')
    im = Image.new('RGB', (512, 2048)); d = ImageDraw.Draw(im)
    top, bot = np.array([255, 93, 104]), np.array([255, 196, 92])
    for y in range(2048): t = y/2047; d.line((0, y, 512, y), fill=tuple(int(v) for v in top*(1-t)+bot*t))
    for k, c in enumerate(('#fff4dc', '#14606a', '#fff4dc')): d.polygon([(0, 1250+k*70), (512, 900+k*70), (512, 955+k*70), (0, 1305+k*70)], fill=c)
    d.ellipse((166, 330, 346, 510), fill='#fff4dc'); d.rectangle((254, 0, 258, 2048), fill='#e8c79a'); im.save(PIC+'board.png')
class Den(Room):
    # ---- soft things: a mesh from rings of points, with its cloth laid along it
    def rings(s, name, R, uv, mat, px=1.0, close=True, smooth=True):    # R[i][j]: points; uv[i][j]
        n, m = len(R), len(R[0]); V = [P(*p) for r in R for p in r]; F = [(i*m+j, i*m+(j+1) % m, (i+1)*m+(j+1) % m, (i+1)*m+j) for i in range(n-1) for j in range(m if close else m-1)]
        me = D.meshes.new(name); me.from_pydata(V, [], F); me.materials.append(s.mats[mat]); l = me.uv_layers.new(name='UVMap'); k = 0
        for i in range(n-1):
            for j in range(m if close else m-1):
                for a, b in ((i, j), (i, j+1), (i+1, j+1), (i+1, j)): l.data[k].uv = uv(a, b); k += 1
        if smooth: me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
        me.update(); o = D.objects.new(name, me); s.sc.collection.objects.link(o); o['px'] = px; s.props.append(o); return o
    def garment(s, x, z, mat, L, W=.215, thick=.03, sleeve=.56, yaw=0, seed=0, puff=1.0):
        q = random.Random(seed); y0 = ROD-.055; N, M = 30, 30; c, sn = math.cos(math.radians(yaw)), math.sin(math.radians(yaw)); p = [q.uniform(0, 6.3) for _ in range(6)]
        T = lambda a, y, b: (x+a*c+b*sn, y, z-a*sn+b*c)
        s.tube(T(0, y0-.01, 0), T(0, ROD+.012, 0), .0028, 'steel', 6); s.tube(T(0, y0-.004, 0), T(0, y0-.068, W*.93), .008, 'hanger', 6); s.tube(T(0, y0-.004, 0), T(0, y0-.068, -W*.93), .008, 'hanger', 6)
        R = []
        for i in range(N+1):
            u = i/N; drop = .012+L*(u**1.25); dz = min(W, .05+drop/math.tan(math.radians(21))); u2 = max(0, (drop-.1)/L); dz *= 1-.05*math.sin(min(1, u2*1.4)*math.pi)+.03*u2
            tx = (.010+min(1, drop/.12)*thick*.62+u2*thick*.5)*puff; r = []
            for j in range(M):
                a = 2*math.pi*j/M; ca, sa = math.cos(a), math.sin(a); b = dz*sa; wave = u2**.8*(.020*math.sin(b*21+p[0]+u*1.3)+.010*math.sin(b*46+p[1]-u*2.1))
                fold = 1+.20*u2*math.sin(a*5+p[2]+u*3)+.10*math.sin(a*9+p[3]+u*7)*min(1, drop/.2); r.append(T(tx*math.copysign(abs(ca)**.8, ca)*fold+wave, y0-drop-.012*u2*math.sin(b*30+p[4]), b))
            R.append(r)
        per = 4*W; s.rings('garment', R, lambda i, j: (j/M*per*1.05, -i/N*L), mat, px=1.15)
        if sleeve:
            for sg in (1, -1):                                               # sleeves hang straight, in two or three long folds, creased at the elbow
                R = []; n, m = 26, 20; bend = q.uniform(-.012, .012); f = [q.uniform(0, 6.3) for _ in range(4)]; elbow = q.uniform(.46, .58)
                for i in range(n+2):
                    u = min(i, n)/n; y = y0-.060-sleeve*u; rad = (.060-.018*u)*puff*min(1, .62+u*4)*(.8 if i > n else 1); r = []; bent = math.exp(-((u-elbow)/.07)**2) if sleeve > .4 else 0
                    for j in range(m):
                        a = 2*math.pi*j/m; k = 1+min(1, u*3)*(.15*math.sin(a*3+f[0]+u*.8)+.09*math.sin(a*5+f[1]-u*1.5))+bent*.05*math.sin(u*70+a*1.5+f[2])
                        r.append(T(rad*.54*math.cos(a)*k+bend*u*3, y+(.012 if i > n else 0), sg*(W-.014+.016*u+.008*math.sin(u*2.6))+rad*.95*math.sin(a)*k))
                    R.append(r)
                s.rings('sleeve', R, lambda i, j: (j/m*.34, -min(i, n)/n*sleeve), mat, px=1.25)
    def folded(s, x, y, z, w, d, h, mat, rot=0, seed=0):                  # one folded piece: a soft slab
        q = random.Random(seed); c, sn = math.cos(math.radians(rot)), math.sin(math.radians(rot)); M = 40; R = []
        for i, (yy, k) in enumerate(((0, .90), (.0, .955), (.18, .99), (.5, 1.0), (.82, .985), (1.0, .945), (1.0, .55), (1.0, .02))):
            r = []
            for j in range(M):
                a = 2*math.pi*j/M; ca, sa = math.cos(a), math.sin(a); e = .28; X, Z = w/2*math.copysign(abs(ca)**e, ca)*k, d/2*math.copysign(abs(sa)**e, sa)*k; t = .0018*math.sin(j*1.7+seed)+.0014*math.sin(j*.9+i)
                r.append((x+X*c+Z*sn, y+yy*h+t*(yy > .1)*3*(1-abs(k-.55)), z-X*sn+Z*c))
            R.append(r)
        s.rings('fold', R, lambda i, j: ((j/M)*2*(w+d), i*.05) , mat, px=.9)
    def drape(s, x0, x1, y0, y1, z, amp, waves, mat, seed=0, px=.8):         # a hanging curtain
        q = random.Random(seed); n, m = 10, waves*10; p = q.uniform(0, 6); R = []
        for i in range(n+1):
            u = i/n; r = []
            for j in range(m+1):
                v = j/m; r.append((x0+(x1-x0)*v+.012*math.sin(v*waves*6.28*2+p)*u, y0+(y1-y0)*u, z+amp*(.75+.35*u)*math.sin(v*waves*6.28+.5*math.sin(u*2+p+v*5))))
            R.append(r)
        s.rings('drape', R, lambda i, j: (j/m*abs(x1-x0)*1.7, -i/n*abs(y1-y0)), mat, px=px, close=False)
    def shade(s, name, x, y, z, r0, r1, h, col, L):                       # a lit lamp shade
        n = 28; me = D.meshes.new(name); V = []; F = []
        for k in range(n): a = 2*math.pi*k/n; V += [P(x+r0*math.cos(a), y, z+r0*math.sin(a)), P(x+r1*math.cos(a), y+h, z+r1*math.sin(a))]
        for k in range(n): F.append((2*k, 2*((k+1) % n), 2*((k+1) % n)+1, 2*k+1))
        me.from_pydata(V, [], F); s.mats.get(f'E{col}{L}') or s.mat(f'E{col}{L}', emit=col, L=L); me.materials.append(s.mats[f'E{col}{L}']); o = D.objects.new(name, me); s.sc.collection.objects.link(o); o['lamp'] = 1; s.lamps.append(dict(name=name, col=col, L=L)); return o
def build(A, OUT, PIC, spp=64):
    os.makedirs(PIC, exist_ok=True); s = Den(A, OUT, spp); pictures(A, PIC); m = s.mat; R = random.Random(4); s.decal_scale = (1, 1, 1); s.decal_off = (0, 0, 0)
    m('floor', 'plank_flooring_03', '#8a5f45', rough_mul=.75, nor=.9, tile=2.2, sat=.8); m('wall', 'white_planks_clean', '#3f7f7c', tile=1.9, nor=1.1, sat=.25); m('side', 'painted_plaster_wall', '#4a8683', tile=2.4, nor=1.1, sat=.2)
    m('ceil', 'painted_plaster_wall', '#b9b4a8', tile=2.4, nor=.6, sat=.2); m('trim', 'Wood066', '#e6ddcd', tile=1.4, sat=.15, rough_mul=.7); m('in', 'wood_table_001', '#6d4a33', tile=1.3, sat=.8); m('shelf', 'wood_table_001', '#9a6a45', tile=1.1, sat=.8)
    m('steel', tint='#a9adb2', rough=.28, metal=1); m('brass', tint='#c79a4e', rough=.3, metal=1); m('black', tint='#101114', rough=.4); m('hanger', 'Wood066', '#b98a58', tile=.4); m('slat', tint='#cfc8ba', rough=.5); m('white', tint='#ddd8ce', rough=.6); m('curtain', 'rough_linen', '#8d5a52', tile=.6, sat=.4, nor=1.2)
    s.picture('rug', PIC+'rug.png', rough=.95); s.picture('board', PIC+'board.png', rough=.12); s.picture('night', PIC+'night.jpg', glow=.55)
    for k in range(3): s.picture(f'poster{k}', PIC+f'poster{k}.png', rough=.35)
    cloth = [('denim_fabric', '#ffffff', .5), ('denim_fabric_03', '#8f9cb4', .5), ('cotton_jersey', '#e9e4da', .35), ('cotton_jersey', '#1a1b20', .35), ('jersey_melange', '#8b8f96', .35), ('rough_linen', '#d9c7a4', .5), ('rough_linen', '#d9766b', .5), ('floral_jacquard', '#f0b6c0', .6),
             ('floral_jacquard', '#5fc4c0', .6), ('gingham_check', '#d8504a', .45), ('knitted_fleece', '#c9603c', .5), ('velour_velvet', '#7a1f3a', .5), ('fabric_leather_01', '#2a2624', .6), ('brown_leather', '#8a5a38', .7), ('fabric_leather_01', '#a3262a', .6), ('crepe_satin', '#f3a6bd', .5),
             ('wool_boucle', '#e6dccb', .5), ('quatrefoil_jacquard_fabric', '#d9b15e', .6), ('poly_wool_herringbone', '#7c848f', .5), ('cotton_jersey', '#ff7f5c', .35), ('cotton_jersey', '#3fa7a3', .35), ('crepe_satin', '#2b4a8c', .5)]
    for k, (t, c, sz) in enumerate(cloth): m(f'c{k}', t, c, tile=sz, nor=1.2, rough_mul=.6 if 'leather' in t or 'satin' in t else 1)
    # ---- the floor (its own picture), the walls round it
    me = D.meshes.new('floor'); me.from_pydata([P(X0, 0, Z0), P(X0, 0, Z1), P(X1, 0, Z1), P(X1, 0, Z0)], [], [(0, 1, 2, 3)]); me.materials.append(s.mats['floor']); a, l = me.uv_layers.new(name='UVMap'), me.uv_layers.new(name='LM')
    for k, (u, v) in enumerate([(0, 0), (0, 1), (1, 1), (1, 0)]): a.data[k].uv = ((v*(Z1-Z0)), u*(X1-X0)); l.data[k].uv = (u, 1-v)
    fl = D.objects.new('floor', me); s.sc.collection.objects.link(fl); s.floor = fl
    WX0, WX1, WY0, WY1 = -3.72, -2.36, .98, 2.2                                     # the window
    def back(x0, x1, y0, y1, px=1): s.quad((x0, y0, Z0), (x1-x0, 0, 0), (0, y1-y0, 0), 'wall', uo=(x0, y0), px=px)
    back(X0, WX0, 0, H); back(WX0, WX1, 0, WY0); back(WX0, WX1, WY1, H); back(WX1, -CX, 0, H); back(-CX, CX, CH, H); back(CX, X1, 0, H)
    s.quad((X0, 0, Z1), (0, 0, Z0-Z1), (0, H, 0), 'side', px=.55); s.quad((X1, 0, Z0), (0, 0, Z1-Z0), (0, H, 0), 'side', px=.55); s.quad((X1, 0, Z1), (X0-X1, 0, 0), (0, H, 0), 'side', px=.15); s.quad((X0, H, Z0), (X1-X0, 0, 0), (0, 0, Z1-Z0), 'ceil', px=.25)
    # ---- the closet: a lined recess with a white frame, a rail, a shelf above and one for shoes below
    s.quad((-CX, 0, D0), (2*CX, 0, 0), (0, CH, 0), 'in', px=.8); s.quad((-CX, 0, Z0), (0, 0, D0-Z0), (0, CH, 0), 'in', px=.8); s.quad((CX, 0, D0), (0, 0, Z0-D0), (0, CH, 0), 'in', px=.8); s.quad((-CX, .02, Z0), (2*CX, 0, 0), (0, 0, D0-Z0), 'in', px=.7); s.quad((-CX, CH, D0), (2*CX, 0, 0), (0, 0, Z0-D0), 'in', px=.5)
    for x in (-CX-.045, CX+.045): s.box(x, CH/2+.02, Z0+.02, .09, CH+.05, .05, 'trim', px=1.1)
    s.box(0, CH+.05, Z0+.02, 2*CX+.18, .10, .05, 'trim', px=1.1); s.box(0, CH+.115, Z0+.035, 2*CX+.26, .03, .09, 'trim', px=1.1); s.box(0, .035, Z0-.01, 2*CX, .05, .06, 'trim')
    s.box(0, SHELF, D0+.31, 2*CX, .028, .58, 'shelf', px=1.1); s.box(0, .34, D0+.28, 2*CX, .026, .52, 'shelf', px=1.1); s.box(.52, .17, D0+.28, .026, .32, .5, 'shelf'); s.box(-.52, .17, D0+.28, .026, .32, .5, 'shelf')
    s.tube((-CX, ROD, D0+.33), (CX, ROD, D0+.33), .014, 'brass', 12)
    order = [12, 3, 0, 7, 5, 13, 20, 2, 9, 18, 1, 11, 16, 8, 14, 4, 6, 10, 21, 17, 15, 19]; x = -CX+.10; k = 0
    while x < CX-.07:
        c = order[k % len(order)]; t = cloth[c][0]; coat = 'leather' in t or 'denim' in t or 'wool' in t; L = R.uniform(.60, .72) if coat else R.uniform(.66, .92) if t != 'crepe_satin' else 1.08
        th = R.uniform(.034, .044) if coat else R.uniform(.022, .032); s.garment(x, D0+.33+R.uniform(-.012, .012), f'c{c}', L, W=R.uniform(.205, .23), thick=th, sleeve=R.uniform(.54, .6) if coat or k % 3 else (.20 if k % 2 else 0), yaw=R.uniform(-16, 16), seed=k, puff=1.25 if coat else 1.05)
        x += th*1.9+R.uniform(.028, .062)+(.07 if k in (6, 14) else 0); k += 1
    # on the shelf: folded piles, boxes, a suitcase, hats
    y = SHELF+.014
    for x, n, seed in ((-1.36, 5, 1), (-1.0, 4, 2), (.42, 5, 3), (.78, 3, 4)):
        h = 0
        for j in range(n): t = R.uniform(.036, .056); s.folded(x+R.uniform(-.008, .008), y+h, D0+.34, R.uniform(.28, .31), .30, t, f'c{R.choice([0, 1, 2, 4, 5, 6, 8, 10, 16, 18, 19, 20])}', rot=R.uniform(-4, 4), seed=seed*10+j); h += t*.93
    s.prop('vintage_suitcase', -.36, y, D0+.30, 0, .95, keep=5000, only='_01_'); s.prop('fishermans_hat', .78, y+.13, D0+.36, 20, 1, keep=4000)
    boxes = [('#b8402c', '#e4ded2'), ('#1c1f25', '#1c1f25'), ('#c26a30', '#e4ded2'), ('#2a7a77', '#e4ded2'), ('#cfc8ba', '#b8402c'), ('#94365a', '#1c1f25')]
    for k, (a, b) in enumerate(boxes): m(f'bx{k}', tint=a, rough=.55); m(f'bl{k}', tint=b, rough=.55)
    def shoebox(x, y, z, k, rot=0):
        s.box(x, y+.052, z, .32, .104, .2, f'bx{k}', rotY=rot, px=1.0); s.box(x, y+.103, z, .33, .032, .21, f'bl{k}', rotY=rot, px=1.0); c, q = math.cos(math.radians(rot)), math.sin(math.radians(rot)); s.box(x+.09*c+.1005*q, y+.045, z-.09*q+.1005*c, .07, .045, .002, 'white', rotY=rot, px=1.4)
    for x, n in ((1.18, 2), (1.18, 0)):
        for j in range(n): shoebox(x+R.uniform(-.01, .01), y+j*.12, D0+.40, (j+1) % 6, R.uniform(-3, 3))
    q = 0
    for x in (-1.38, -1.02, -.30, .06, .76, 1.12, 1.42):
        for j in range(2 if x not in (-.30, .76) else 1): shoebox(min(x, 1.44), .353+j*.12, D0+.42, q % 6, R.uniform(-3, 3)); q += 1
    for x, n in ((-1.28, 2), (-.86, 1), (-.22, 2), (.2, 2), (.86, 2), (1.3, 1)):
        for j in range(n): shoebox(x, .02+j*.12, D0+.42, (q+j) % 6, R.uniform(-4, 4))
        q += 1
    s.prop('american_football', -.30, .353+.12+.09, D0+.42, 70, 1, keep=2000); s.prop('baseball_01', .72, .353+.137, D0+.45, 0, 1, keep=900); [s.prop('rubber_boots', -.90+k*.12, .02+.12, D0+.44, 8-k*14, .8, keep=2500, only=n) for k, n in enumerate(('boots_l', 'boots_r'))]
    # ---- the window: frame, blinds half open, curtains, the street behind
    s.quad((WX0-1.6, .1, Z0-3.2), (WX1-WX0+3.6, 0, 0), (0, 3.1, 0), 'night', fit=True, px=.35)
    for x in (WX0, WX1): s.box(x, (WY0+WY1)/2, Z0-.03, .07, WY1-WY0+.07, .16, 'trim')
    for y in (WY0, WY1): s.box((WX0+WX1)/2, y, Z0-.03, WX1-WX0, .07, .16, 'trim')
    s.box((WX0+WX1)/2, (WY0+WY1)/2, Z0-.075, .035, WY1-WY0, .03, 'trim'); s.box((WX0+WX1)/2, WY0-.045, Z0+.05, WX1-WX0+.22, .03, .16, 'trim')
    n = 24
    for k in range(n):
        y = WY0+.05+(WY1-WY0-.1)*k/(n-1); M = Matrix.Translation(Vector(((WX0+WX1)/2, y, Z0+.012))) @ Matrix.Rotation(math.radians(24), 4, 'X'); s.box(0, 0, 0, WX1-WX0-.06, .0022, .046, 'slat', M=M, px=.7)
    for x in (WX0+.25, WX1-.25): s.tube((x, WY0, Z0+.036), (x, WY1, Z0+.036), .0016, 'slat', 4)
    s.tube((WX0-.42, 2.36, Z0+.13), (WX1+.42, 2.36, Z0+.13), .013, 'brass', 10); s.drape(WX0-.40, WX0+.04, 2.36, .06, Z0+.13, .035, 4, 'curtain', 1); s.drape(WX1-.04, WX1+.36, 2.36, .06, Z0+.13, .035, 4, 'curtain', 2)
    # ---- left: a low cabinet with the night's things; right: the board, a chair with the lamp, a plant, pictures
    s.prop('modern_wooden_cabinet', -3.16, 0, Z0+.29, 0, .9, keep=12000); s.prop('boombox', -2.62, .612, Z0+.27, -8, .95, keep=6000); s.prop('potted_plant_04', -2.2, .612, Z0+.30, 30, 1.35, keep=8000)
    s.prop('mid_century_lounge_chair', 2.50, 0, -1.62, -28, .92, keep=12000); s.prop('throw_pillows_01', 2.52, .50, -1.66, -28, .8, keep=3000, only='pillow01'); s.prop('pachira_aquatica_01', -3.95, 0, -1.55, 20, 1, keep=26000, only='_d')
    # the rug
    s.box(0, .006, .15, 2.9, .012, 2.05, 'white', faces='+x-x+z-z', px=.5); s.quad((-1.45, .0125, 1.175), (2.9, 0, 0), (0, 0, -2.05), 'rug', fit=True, px=1.0)
    # ---- LIGHT: warm strips in the closet, a warm lamp in the corner, a soft light over the rug, the street's neon through the blinds
    s.box(0, SHELF-.03, Z0-.075, 2*CX-.1, .02, .022, 'steel'); s.lamp('strip', 0, SHELF-.042, Z0-.075, 2*CX-.16, .006, .014, '#ffb066', 260, faces=['-y', '-z']); s.lamp('strip2', 0, CH-.012, Z0-.06, 2*CX-.16, .006, .014, '#ffb066', 130, faces=['-y', '-z']); s.lamp('strip3', 0, .318, D0+.52, 2*CX-.16, .006, .012, '#ffb066', 90, faces=['-y', '-z'])
    s.lamp('over', 0, H-.02, .7, .9, .012, .5, '#ffe2c0', 80, faces=['-y']); s.lamp('front', -.6, 2.5, 4.9, 2.4, .7, .02, '#ffd9b8', 8, rotX=-24, faces=['-z'])
    # the corner lamp: a pole, a cloth shade, its light on the wall
    s.tube((3.12, .02, -2.2), (3.12, 1.5, -2.2), .012, 'brass', 10); s.box(3.12, .012, -2.2, .28, .024, .28, 'brass'); s.shade('corner', 3.12, 1.44, -2.2, .23, .15, .27, '#ffb46a', 7)
    s.lamp('bulb', 3.12, 1.55, -2.2, .06, .08, .06, '#ffb46a', 300)
    s.lamp('neonA', -5.2, 3.1, Z0-2.4, .5, .9, .1, '#ff2f8a', 520, rotY=28, faces=['+z']); s.lamp('neonB', -2.2, 2.6, Z0-3.0, .3, 1.2, .1, '#19c7ff', 260, rotY=-18, faces=['+z'])
    PK, GR = '#ff2f8a', '#23e0c8'; px, py = 2.42, 1.62; w = lambda pts: [(px+a, py+b, Z0+.05) for a, b in pts]
    s.neon('palm0', w([(.02+.055*math.sin(t*.16), -.36+t*.05) for t in range(11)]), .009, PK, 26)
    for k, (a, L, q) in enumerate(((168, .34, .20), (142, .30, .10), (100, .24, .03), (48, .29, .10), (14, .34, .20))):
        b = math.radians(a); s.neon(f'palm{k+1}', w([(.075+L*u*math.cos(b), .15+L*u*math.sin(b)-q*u*u) for u in (0, .2, .4, .6, .8, 1)]), .009, GR, 20)
    s.neon('sun', w([(.075+.30*math.cos(math.radians(v)), -.03+.30*math.sin(math.radians(v))) for v in range(200, 341, 14)]), .009, '#ffb03a', 24)
    return s
if __name__ == '__main__':
    A, OUT, PIC, WHAT = sys.argv[1:5]; import time; t = time.time()
    s = build(A, OUT, PIC); o = s.shell(4096); print('built', round(time.time()-t, 1), 's; charts', len(s.charts), 'density', round(s.density), 'props', len(s.props), 'tris', sum(len(p.data.polygons) for p in s.props), flush=True)
    shots = dict(wide=((0, 1.05, 4.25), (0, 1.0, 0), 30), tall=((0, 1.05, 4.25), (0, 1.0, 0), 30), face=((.1, 1.62, 1.35), (0, 1.58, 0), 30), closet=((-.4, 1.5, .3), (.2, 1.3, -3), 50))
    W, H_, SP = (int(v) for v in (sys.argv[5:8] if len(sys.argv) > 7 else (960, 540, 48)))
    for n in WHAT.split(','):
        t = time.time(); e, a, f = shots[n]; w, h = (int(H_*.62), H_) if n == 'tall' else (W, H_); s.shot(n, e, a, fov=f, w=w, h=h, spp=SP); print(n, round(time.time()-t, 1), 's', flush=True)

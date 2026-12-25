# The fine structure of cloth and skin for the character view, as small repeating pictures:
#   python make.py SCANS OUT        SCANS: one folder per fabric scan (col.jpg, nor.jpg, info.json), as get.py fetches them
# Every picture holds two grey tiles, one over the other: how high the threads stand, and how light they are. The page
# makes the bumps from the first (ui/wardrobe/viewer-cloth.js), so nothing is lost to a colour picture's compression.
# Scans: Poly Haven (CC0). The skin's pores are drawn here.
import json, os, sys, numpy as np
from PIL import Image
SRC, OUT, N = sys.argv[1], sys.argv[2], 1024
os.makedirs(OUT, exist_ok=True)
# name: scan, size of the finished tile in pixels
FABRICS = dict(denim=('denim_fabric_04', 1024), denimdark=('denim_fabric_05', 1024), jersey=('cotton_jersey', 1024), heather=('jersey_melange', 1024), poplin=('stretch_poplin', 1024), linen=('rough_linen', 1024),
               stretch=('bi_stretch', 1024), fleece=('jogging_melange', 1024), knit=('knitted_fleece', 1024), canvas=('hessian_380', 1024), leather=('leather_white', 1024),
               suede=('scuba_suede', 1024), velvet=('velour_velvet', 1024), satin=('crepe_satin', 1024), wool=('poly_wool_herringbone', 1024), cord=('ribbed_corduroy', 1024))
def low(a, s):                                                # a smooth copy that wraps round the edges
    f = np.fft.rfft2(a); y = np.fft.fftfreq(a.shape[0])[:, None]; x = np.fft.rfftfreq(a.shape[1])[None]
    return np.fft.irfft2(f*np.exp(-2*(np.pi*s)**2*(x*x+y*y)), a.shape)
def grey(p, n): return np.asarray(Image.open(p).convert('L').resize((n, n), Image.LANCZOS), 'f4')/255
def height(d, n):
    # from the bumps themselves (more depth in them than in the grey height picture): the surface whose slopes they are
    q = np.asarray(Image.open(f'{d}/nor.jpg').convert('RGB').resize((n, n), Image.LANCZOS), 'f4')/255*2-1
    gx, gy = -q[..., 0]/np.maximum(q[..., 2], .2), q[..., 1]/np.maximum(q[..., 2], .2)
    gx -= gx.mean(); gy -= gy.mean(); u, v = np.fft.fftfreq(n)[None]*2*np.pi, np.fft.fftfreq(n)[:, None]*2*np.pi
    F = (-1j*u*np.fft.fft2(gx)-1j*v*np.fft.fft2(gy))/np.maximum(u*u+v*v, 1e-9); F[0, 0] = 0
    return np.real(np.fft.ifft2(F))                           # in pixels
def fit(a, k=3.2): s = a.std() or 1; return np.clip(a/(2*k*s)+.5, 0, 1), 2*k*s
meta = {}
def save(name, h, b, size):
    h = h-low(h, h.shape[0]/14); H, depth = fit(h)
    im = Image.fromarray((np.vstack([H, np.clip(b, 0, 1)])*255+.5).astype('u1')); im.save(f'{OUT}/{name}.webp', quality=58, method=6)
    meta[name] = dict(size=round(size, 4), deep=round(float(depth), 3)); print(name, meta[name], os.path.getsize(f'{OUT}/{name}.webp')//1024, 'KB')
for name, (scan, n) in FABRICS.items():
    d = f'{SRC}/{scan}'; c = grey(f'{d}/col.jpg', n); size = json.load(open(f'{d}/info.json'))['dimensions'][0]/1000
    c = c/np.maximum(low(c, n/10), 1e-3); save(name, height(d, n), c/c.mean()*.5, size)
# skin: pores as round pits of uneven size between fine creases that run two ways, 20 mm across
r = np.random.RandomState(3); n = 512; Y, X = np.mgrid[0:n, 0:n].astype('f4'); h = np.zeros((n, n), 'f4'); P = []
while len(P) < 1500:
    p = r.rand(2)*n
    if all((min(abs(p[0]-q[0]), n-abs(p[0]-q[0])))**2+(min(abs(p[1]-q[1]), n-abs(p[1]-q[1])))**2 > 8.2**2 for q in P[-1500:]): P.append(p)
    elif r.rand() < .02: P.append(p)
for y, x in P:
    s = r.uniform(1.5, 2.9); a = r.uniform(.5, 1); R = 9; yy, xx = np.arange(int(y)-R, int(y)+R+1), np.arange(int(x)-R, int(x)+R+1)
    g = a*np.exp(-((yy[:, None]-y)**2+(xx[None]-x)**2)/(2*s*s)); np.subtract.at(h, (yy[:, None] % n, xx[None] % n), g)
pore = np.clip(1+h, 0, 1)
for ang, k in ((.5, .30), (2.2, .24), (1.3, .16)):             # creases: noise stretched along a direction
    z = np.fft.fft2(r.randn(n, n)); fy, fx = np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]; a, b = fx*np.cos(ang)+fy*np.sin(ang), -fx*np.sin(ang)+fy*np.cos(ang)
    w = np.real(np.fft.ifft2(z*np.exp(-(a/.012)**2-((abs(b)-.075)/.035)**2))); h += k*w/w.std()*.5
save('skin', h, .5*(.55+.45*pore)/(.55+.45*pore).mean(), .02)
json.dump(meta, open(f'{OUT}/cloth.json', 'w'), separators=(',', ':'))

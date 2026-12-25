# bakes a room's light into pictures and writes its shape for the page:  python bake.py ROOM ASSETS OUT SIZE SAMPLES [shell,props,floor,shade,shape]
# ROOM: workshop or den
import gzip, importlib, json, os, struct, sys, time
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
room = importlib.import_module(sys.argv[1]); A, OUT, SIZE, SPP = sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]); WHAT = (sys.argv[6] if len(sys.argv) > 6 else 'shape,floor,shade,shell,props').split(',')
SCALE = 2.0; t0 = time.time(); say = lambda *a: print(f'{time.time()-t0:7.1f}s', *a, flush=True)
def save(name, a, q=88):                                      # brightness 0 to SCALE as its cube root: fine steps in the dark
    im = Image.fromarray((np.clip(a/SCALE, 0, 1)**(1/3)*255+.5).astype('u1')); im.save(f'{OUT}/{name}.webp', quality=q, method=6)
    if im.width > 2048: im.resize((im.width//2, im.height//2), Image.LANCZOS).save(f'{OUT}/{name}-s.webp', quality=q-4, method=6)
s = room.build(A, OUT, OUT+'/pics/', SPP); shell = s.shell(SIZE); say('shell', len(s.charts), 'pieces,', round(s.density), 'px a metre'); props = s.atlas(SIZE); say('models', round(s.pdens), 'px a metre,', len(props.data.polygons), 'faces')
if 'shape' in WHAT:
    parts = dict(shell=s.shape(shell), props=s.shape(props)); lamps = []; head = {'scale': SCALE, 'parts': {}}; blob = b''
    for n, p in parts.items():
        d = np.diff(p['idx'], prepend=0); z = ((d << 1) ^ (d >> 31)).astype('u4'); head['parts'][n] = dict(v=len(p['q']), i=len(z), lo=p['lo'], hi=p['hi'], at=len(blob))
        blob += p['q'].T.astype('<u2').tobytes(); blob += b'\0'*(-len(blob) % 4)+z.astype('<u4').tobytes()
    L = [o for o in s.sc.collection.objects if o.get('lamp')]; P3, C3, I3 = [], [], []; n = 0
    for o in L:
        me = o.data; me.calc_loop_triangles(); v = np.array([(q.x, q.z, -q.y) for q in (o.matrix_world @ w.co for w in me.vertices)], 'f4'); e = next(x for x in me.materials[0].node_tree.nodes if x.type == 'EMISSION')
        P3.append(v); C3.append(np.tile(np.array(e.inputs['Color'].default_value[:3], 'f4')*e.inputs['Strength'].default_value, (len(v), 1))); I3 += [n+i for t in me.loop_triangles for i in t.vertices]; n += len(v)
    head['lamps'] = dict(v=n, i=len(I3), at=len(blob)); blob += np.concatenate(P3).astype('<f4').tobytes()+np.concatenate(C3).astype('<f4').tobytes()+np.array(I3, '<u4').tobytes()
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' '*(-len(h) % 4)
    with open(f'{OUT}/room.gz', 'wb') as f: f.write(gzip.compress(struct.pack('<I', len(h))+h+blob, 9, mtime=0))
    say('shape', {k: (v['v'], v['i']//3) for k, v in head['parts'].items()}, os.path.getsize(f'{OUT}/room.gz')//1024, 'KB')
if 'floor' in WHAT: save('floor', s.bake(s.floor, getattr(room, 'FLOOR', SIZE), SPP, gloss=False), 90); say('floor')
if 'shade' in WHAT and hasattr(room, 'car'):                                           # how a car darkens the floor: with it divided by without
    a = s.bake(s.floor, 1024, SPP*2, gloss=False); C = room.car(s, '#2a2a2c'); b = s.bake(s.floor, 1024, SPP*2, gloss=False); [setattr(o, 'hide_render', True) for o in C]
    r = np.clip(b.mean(2)/np.maximum(a.mean(2), 1e-4), 0, 1.1)/1.1; X = lambda x: round((x+6.2)/12.4*1024); Z = lambda z: round((z+6.5)/12.5*1024)
    Image.fromarray((r[Z(-5):Z(5), X(-4):X(4)]*255+.5).astype('u1')).resize((384, 480), Image.BICUBIC).save(f'{OUT}/shade.webp', quality=92, method=6); say('shade')
if 'shell' in WHAT: save('shell', s.bake(shell, SIZE, SPP)); say('shell')
if 'props' in WHAT: save('props', s.bake(props, SIZE, SPP)); say('models')

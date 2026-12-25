# building blocks for rooms made and lit by script. Page axes everywhere: metres, x right, y up, z toward the back wall
import bpy, math, os, json, random, numpy as np
from mathutils import Matrix, Vector
D, O = bpy.data, bpy.ops
P = lambda x, y, z: Vector((x, -z, y))
def lin(h):
    return [c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4 for c in (int(h[i:i+2], 16)/255 for i in (1, 3, 5))]
class Room:
    def __init__(s, assets, out, spp=64):
        s.A, s.OUT = assets, out; os.makedirs(out, exist_ok=True)
        O.wm.read_factory_settings(use_empty=True)
        s.sc = bpy.context.scene; s.VL = bpy.context.view_layer
        s.sc.render.engine = 'CYCLES'; cy = s.cy = s.sc.cycles; cy.device = 'CPU'
        for k, v in dict(samples=spp, use_adaptive_sampling=True, adaptive_threshold=.03, use_light_tree=True, use_guiding=False,
                         max_bounces=8, diffuse_bounces=5, glossy_bounces=3, transmission_bounces=2, sample_clamp_direct=0, sample_clamp_indirect=3,
                         caustics_reflective=False, caustics_refractive=False, use_denoising=True, denoiser='OPENIMAGEDENOISE',
                         denoising_input_passes='RGB_ALBEDO_NORMAL', denoising_prefilter='ACCURATE', tile_size=4096).items(): setattr(cy, k, v)
        s.sc.world = D.worlds.new('W'); s.sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
        s.mats = {}; s.lamps = []; s.props = []
        # the shell: one mesh, collected face by face; every flat piece is a chart of its own in the baked picture
        s.v, s.f, s.uvt, s.ch, s.fm, s.ml, s.charts = [], [], [], [], [], [], []
    # ---- surfaces
    def img(s, path, data=False):
        i = D.images.load(path, check_existing=True)
        if data: i.colorspace_settings.name = 'Non-Color'
        return i
    def mat(s, name, tex=None, tint='#ffffff', rough=.8, rough_mul=1, metal=0, nor=1.0, emit=None, L=0, decal=None, tile=1.0, sat=1.0, coat=0):
        m = D.materials.new(name); N, K = m.node_tree.nodes, m.node_tree.links; N.clear()
        out = N.new('ShaderNodeOutputMaterial'); b = N.new('ShaderNodeBsdfPrincipled'); K.new(b.outputs[0], out.inputs[0])
        b.inputs['Base Color'].default_value = (*lin(tint), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        if coat: b.inputs['Coat Weight'].default_value = coat
        uvn = N.new('ShaderNodeUVMap'); uvn.uv_map = 'UVMap'
        if tex:
            d = f'{s.A}/tex_{tex}' if '/' not in tex else None
            mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1/tile, 1/tile, 1); K.new(uvn.outputs[0], mp.inputs[0])
            c = N.new('ShaderNodeTexImage'); c.image = s.img(f'{d}/col.jpg' if d else tex); K.new(mp.outputs[0], c.inputs[0])
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
            hs = N.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = sat; K.new(c.outputs[0], hs.inputs['Color'])
            K.new(hs.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (*lin(tint), 1); src = mx.outputs[2]
            if decal:
                dt = N.new('ShaderNodeTexImage'); dt.image = s.img(decal); K.new(uvn.outputs[0], (dm := N.new('ShaderNodeMapping')).inputs[0]); dm.inputs['Scale'].default_value = s.decal_scale; dm.inputs['Location'].default_value = s.decal_off
                K.new(dm.outputs[0], dt.inputs[0]); m2 = N.new('ShaderNodeMix'); m2.data_type = 'RGBA'; K.new(dt.outputs[1], m2.inputs['Factor']); K.new(src, m2.inputs[6]); K.new(dt.outputs[0], m2.inputs[7]); src = m2.outputs[2]
            K.new(src, b.inputs['Base Color'])
            if d and os.path.exists(f'{d}/rough.jpg'):
                r = N.new('ShaderNodeTexImage'); r.image = s.img(f'{d}/rough.jpg', True); K.new(mp.outputs[0], r.inputs[0])
                mm = N.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = rough_mul; K.new(r.outputs[0], mm.inputs[0]); K.new(mm.outputs[0], b.inputs['Roughness'])
            if d and nor and os.path.exists(f'{d}/nor.jpg'):
                n = N.new('ShaderNodeTexImage'); n.image = s.img(f'{d}/nor.jpg', True); K.new(mp.outputs[0], n.inputs[0])
                nm = N.new('ShaderNodeNormalMap'); nm.uv_map = 'UVMap'; nm.inputs['Strength'].default_value = nor; K.new(n.outputs[0], nm.inputs['Color']); K.new(nm.outputs[0], b.inputs['Normal'])
        if emit:
            N.remove(b); e = N.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*lin(emit), 1); e.inputs['Strength'].default_value = L; K.new(e.outputs[0], out.inputs[0])
        s.mats[name] = m; return m
    def picture(s, name, path, glow=0, rough=.5):             # a flat picture (sign, poster); glow: it also shines
        m = D.materials.new(name); N, K = m.node_tree.nodes, m.node_tree.links; N.clear()
        out = N.new('ShaderNodeOutputMaterial'); b = N.new('ShaderNodeBsdfPrincipled'); K.new(b.outputs[0], out.inputs[0])
        t = N.new('ShaderNodeTexImage'); t.image = s.img(path); t.extension = 'EXTEND'; u = N.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; K.new(u.outputs[0], t.inputs[0])
        K.new(t.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
        if glow: K.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glow
        if t.image.channels == 4 and t.image.depth == 32: K.new(t.outputs[1], b.inputs['Alpha'])
        s.mats[name] = m; return m
    def mi(s, name):
        if name not in s.ml: s.ml.append(name)
        return s.ml.index(name)
    # ---- shell geometry: a quad from a corner and two edges (page axes). uv in metres, or 0-1 with fit=True
    def quad(s, o, eu, ev, mat, fit=False, uo=(0, 0), M=None, px=1.0):   # px: how sharp this piece is in the baked picture
        o, eu, ev = Vector(o), Vector(eu), Vector(ev)
        if M: R3 = M.to_3x3(); o, eu, ev = M @ o, R3 @ eu, R3 @ ev
        w, h = eu.length, ev.length; i = len(s.v); c = len(s.charts); s.charts.append((w*px, h*px))
        pts = [o, o+eu, o+eu+ev, o+ev]; s.v += [P(*p) for p in pts]; s.f.append((i, i+1, i+2, i+3)); s.fm.append(s.mi(mat))
        U = [(0, 0), (1, 0), (1, 1), (0, 1)]
        s.uvt.append([(a, b) if fit else (uo[0]+a*w, uo[1]+b*h) for a, b in U]); s.ch.append([(c, a, b) for a, b in U])
    def box(s, x, y, z, w, h, d, mat, rotY=0, faces='+x-x+y-y+z-z', M=None, uo=None, px=.8):   # centre and size
        a, b, c = w/2, h/2, d/2
        T = Matrix.Translation(Vector((x, y, z))) @ Matrix.Rotation(math.radians(rotY), 4, 'Y'); T = M @ T if M else T
        F = {'+z': ((-a, -b, c), (w, 0, 0), (0, h, 0)), '-z': ((a, -b, -c), (-w, 0, 0), (0, h, 0)), '+x': ((a, -b, c), (0, 0, -d), (0, h, 0)),
             '-x': ((-a, -b, -c), (0, 0, d), (0, h, 0)), '+y': ((-a, b, c), (w, 0, 0), (0, 0, -d)), '-y': ((-a, -b, -c), (w, 0, 0), (0, 0, d))}
        for k in (faces[i:i+2] for i in range(0, len(faces), 2)):
            q = F[k]; s.quad(*q, mat, M=T, uo=uo or ((x*.37+z*.61) % 1, (y*.53+x*.29) % 1) if uo is None else uo, px=px)
    def tube(s, a, b, r, mat, n=8, caps=False):               # a round bar between two points
        a, b = Vector(a), Vector(b); d = b-a; L = d.length; q = d.to_track_quat('Z', 'Y').to_matrix(); i0 = len(s.v); c = len(s.charts); s.charts.append((2*math.pi*r*.7, L*.7))
        for k in range(n+1):
            t = 2*math.pi*k/n; e = q @ Vector((math.cos(t)*r, math.sin(t)*r, 0)); s.v += [P(*(a+e)), P(*(b+e))]
        for k in range(n):
            j = i0+2*k; s.f.append((j, j+2, j+3, j+1)); s.fm.append(s.mi(mat)); u0, u1 = k/n, (k+1)/n
            s.uvt.append([(u0*2*math.pi*r, 0), (u1*2*math.pi*r, 0), (u1*2*math.pi*r, L), (u0*2*math.pi*r, L)]); s.ch.append([(c, u0, 0), (c, u1, 0), (c, u1, 1), (c, u0, 1)])
    def pack(s, size, pad=2):                                 # shelf packing of all charts, the largest density that fits
        order = sorted(range(len(s.charts)), key=lambda i: -min(s.charts[i])); dens = 420.0
        def rect(i, d):
            w, h = s.charts[i]; r = h > w; a, b = (h, w) if r else (w, h); return max(2, math.ceil(a*d)), max(2, math.ceil(b*d)), r
        while True:
            x = y = pad; row = 0; pos = {}; ok = True
            for i in order:
                a, b, r = rect(i, dens)
                if a+2*pad > size: ok = False; break
                if x+a+pad > size: x = pad; y += row+2*pad; row = 0
                if y+b+pad > size: ok = False; break
                pos[i] = (x, y, a, b, r); x += a+2*pad; row = max(row, b)
            if ok: break
            dens *= .985
        s.density = dens; s.pos = pos; return pos
    def shell(s, size):
        me = D.meshes.new('shell'); me.from_pydata(s.v, [], s.f); s.pack(size)
        for n in s.ml: me.materials.append(s.mats[n])
        u, l = me.uv_layers.new(name='UVMap'), me.uv_layers.new(name='LM'); k = 0
        for fi, pl in enumerate(me.polygons):
            pl.material_index = s.fm[fi]
            for j in range(len(s.f[fi])):
                u.data[k].uv = s.uvt[fi][j]; c, a, b = s.ch[fi][j]; x, y, w, h, r = s.pos[c]
                if r: a, b = b, 1-a
                l.data[k].uv = ((x+.5+a*(w-1))/size, (y+.5+b*(h-1))/size); k += 1
        me.update(); o = D.objects.new('shell', me); s.sc.collection.objects.link(o)
        return o
    # ---- lamps: glowing meshes, noted for the page
    def lamp(s, name, x, y, z, w, h, d, col, L, rotY=0, rotX=0, faces=None, seen=True):
        me = D.meshes.new(name); a, b, c = w/2, h/2, d/2
        V = [(-a, -b, -c), (a, -b, -c), (a, b, -c), (-a, b, -c), (-a, -b, c), (a, -b, c), (a, b, c), (-a, b, c)]
        F = {'-z': (1, 0, 3, 2), '+z': (4, 5, 6, 7), '-x': (0, 4, 7, 3), '+x': (5, 1, 2, 6), '+y': (7, 6, 2, 3), '-y': (0, 1, 5, 4)}
        M = Matrix.Translation(Vector((x, y, z))) @ Matrix.Rotation(math.radians(rotY), 4, 'Y') @ Matrix.Rotation(math.radians(rotX), 4, 'X')
        fs = [F[k] for k in (faces or list(F))]; me.from_pydata([P(*(M @ Vector(v))) for v in V], [], fs)
        if f'E{col}{L}' not in s.mats: s.mat(f'E{col}{L}', emit=col, L=L)
        me.materials.append(s.mats[f'E{col}{L}']); o = D.objects.new(name, me); s.sc.collection.objects.link(o); o['lamp'] = 1
        s.lamps.append(dict(name=name, col=col, L=L)); return o
    def neon(s, name, pts, r, col, L, n=6):                   # a glass tube along points
        cu = D.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.use_fill_caps = True
        sp = cu.splines.new('POLY'); sp.points.add(len(pts)-1)
        for q, p in zip(sp.points, pts): q.co = (*P(*p), 1)
        o = D.objects.new(name, cu); s.sc.collection.objects.link(o); s.sel([o]); O.object.convert(target='MESH'); o = s.VL.objects.active
        if f'E{col}{L}' not in s.mats: s.mat(f'E{col}{L}', emit=col, L=L)
        o.data.materials.clear(); o.data.materials.append(s.mats[f'E{col}{L}']); o['lamp'] = 1; s.lamps.append(dict(name=name, col=col, L=L)); return o
    # ---- free models
    def sel(s, obs):
        O.object.select_all(action='DESELECT')
        for o in obs: o.select_set(True)
        s.VL.objects.active = obs[0]
    def load(s, i, keep=None, only=None):                    # only: one piece of a file that holds several, stood on its own middle
        c = s.__dict__.setdefault('cache', {})
        if (i, keep, only) in c: return c[(i, keep, only)]
        old = set(D.objects); O.import_scene.gltf(filepath=f'{s.A}/{i}/{i}.gltf'); s.VL.update()
        new = [o for o in D.objects if o not in old]; ms = [o for o in new if o.type == 'MESH' and (not only or only in o.name)]
        for o in ms: w = o.matrix_world.copy(); o.animation_data_clear(); o.parent = None; o.matrix_world = w
        for o in new:
            if o not in ms: D.objects.remove(o)
        s.sel(ms)
        if len(ms) > 1: O.object.join()
        o = s.VL.objects.active; O.object.transform_apply(location=True, rotation=True, scale=True)
        if only:
            q = np.array([v.co for v in o.data.vertices]); lo, hi = q.min(0), q.max(0); o.data.transform(Matrix.Translation((-(lo[0]+hi[0])/2, -(lo[1]+hi[1])/2, -lo[2])))
        t = sum(len(p.vertices)-2 for p in o.data.polygons)
        if keep and t > keep: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = keep/t; O.object.modifier_apply(modifier='d')
        if o.data.uv_layers: o.data.uv_layers[0].name = 'UVMap'
        c[(i, keep, only)] = o; o.hide_render = True; o.hide_viewport = False; s.sc.collection.objects.unlink(o); return o
    def prop(s, i, x, y, z, rotY=0, scale=1, keep=None, rotX=0, rotZ=0, tint=None, px=1.0, only=None):
        keep = keep or 4000; keep = int(keep*.6) if keep > 2000 else keep
        src = s.load(i, keep, only); o = src.copy(); o.data = src.data.copy(); o.hide_render = False; s.sc.collection.objects.link(o)
        R = Matrix.Rotation(math.radians(rotY), 4, 'Z') @ Matrix.Rotation(math.radians(-rotZ), 4, 'Y') @ Matrix.Rotation(math.radians(rotX), 4, 'X')
        o.matrix_world = Matrix.Translation(P(x, y, z)) @ R @ Matrix.Scale(scale, 4)
        if tint:
            for k, m in enumerate(o.data.materials):
                m = m.copy(); o.data.materials[k] = m; N, L = m.node_tree.nodes, m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
                ln = b.inputs['Base Color'].links
                if ln:
                    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1; f = ln[0].from_socket; L.new(f, mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1); L.new(mx.outputs[2], b.inputs['Base Color'])
        o['px'] = px; s.props.append(o); return o
    # ---- pictures to judge the look
    def shot(s, name, eye, at, fov=43, w=960, h=540, spp=None):
        c = D.objects.get('cam') or D.objects.new('cam', D.cameras.new('cam'))
        if c.name not in s.sc.collection.objects: s.sc.collection.objects.link(c)
        s.sc.camera = c; c.data.sensor_fit = 'VERTICAL'; c.data.lens_unit = 'FOV'; c.data.angle_y = math.radians(fov); c.data.clip_start = .05
        e, a = P(*eye), P(*at); c.matrix_world = Matrix.Translation(e) @ (a-e).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
        r = s.sc.render; r.resolution_x, r.resolution_y = w, h; i = r.image_settings; i.file_format = 'JPEG'; i.quality = 92
        s.sc.view_settings.view_transform = 'ACES 1.3' if 'ACES 1.3' in [x.name for x in bpy.types.ColorManagedViewSettings.bl_rna.properties['view_transform'].enum_items] else 'AgX'
        old = s.cy.samples; s.cy.samples = spp or old; r.filepath = f'{s.OUT}/{name}.jpg'; O.render.render(write_still=True); s.cy.samples = old
    # ---- the models share one picture: each keeps its own layout in a cell sized by how large it is in the room
    def atlas(s, size, pad=3):
        from PIL import Image, ImageDraw
        cells = []
        for o in s.props:
            me = o.data
            while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
            for tries in (0, 1):
                me.calc_loop_triangles(); T = np.empty(len(me.loop_triangles)*3, 'i4'); me.loop_triangles.foreach_get('loops', T); V = np.empty(len(me.loop_triangles)*3, 'i4'); me.loop_triangles.foreach_get('vertices', V)
                uv = np.empty(len(me.loops)*2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); lo, hi = uv.min(0), uv.max(0); n = (uv-lo)/np.maximum(hi-lo, 1e-6)
                q = n[T].reshape(-1, 3, 2); e1, e2 = q[:, 1]-q[:, 0], q[:, 2]-q[:, 0]; ua = np.abs(e1[:, 0]*e2[:, 1]-e1[:, 1]*e2[:, 0]).sum()/2
                im = Image.new('1', (384, 384)); d = ImageDraw.Draw(im)
                for tr in (q*383): d.polygon([tuple(p) for p in tr], fill=1)
                fill = np.asarray(im).mean()
                if tries or (ua <= fill*1.12+.02 and (hi-lo).max() <= 1.02): break
                s.sc.collection.objects.link(o) if o.name not in s.sc.collection.objects else None; s.sel([o]); O.object.mode_set(mode='EDIT'); O.mesh.select_all(action='SELECT')
                keepuv = me.uv_layers[0].name; l2 = me.uv_layers.new(name='LM'); me.uv_layers.active = l2; O.uv.smart_project(angle_limit=1.15, island_margin=.004); O.object.mode_set(mode='OBJECT')
                uv2 = np.empty(len(me.loops)*2, 'f4'); me.uv_layers['LM'].data.foreach_get('uv', uv2); o['own'] = 1; lay = uv2.reshape(-1, 2); lo, hi = lay.min(0), lay.max(0); n = (lay-lo)/np.maximum(hi-lo, 1e-6); fill = .6; break
            co = np.empty(len(me.vertices)*3, 'f4'); me.vertices.foreach_get('co', co); w = (np.c_[co.reshape(-1, 3), np.ones(len(me.vertices))] @ np.array(o.matrix_world).T)[:, :3]
            a = w[V].reshape(-1, 3, 3); area = np.linalg.norm(np.cross(a[:, 1]-a[:, 0], a[:, 2]-a[:, 0]), axis=1).sum()/2; asp = float((hi-lo)[0]/max((hi-lo)[1], 1e-6)) if not o.get('own') else 1.0; asp = min(4, max(.25, asp))
            side = math.sqrt(area/max(fill, .08))*o['px']; cells.append((side*math.sqrt(asp), side/math.sqrt(asp), n))
        order = sorted(range(len(cells)), key=lambda i: -cells[i][1]); dens = 900.0
        while True:
            x = y = pad; row = 0; pos = {}; ok = True
            for i in order:
                a, b = max(6, math.ceil(cells[i][0]*dens)), max(6, math.ceil(cells[i][1]*dens))
                if a+2*pad > size: ok = False; break
                if x+a+pad > size: x = pad; y += row+2*pad; row = 0
                if y+b+pad > size: ok = False; break
                pos[i] = (x, y, a, b); x += a+2*pad; row = max(row, b)
            if ok: break
            dens *= .985
        for i, o in enumerate(s.props):
            me = o.data; l = me.uv_layers.get('LM') or me.uv_layers.new(name='LM'); x, y, a, b = pos[i]; n = cells[i][2]
            l.data.foreach_set('uv', (np.c_[(x+.5+n[:, 0]*(a-1))/size, (y+.5+n[:, 1]*(b-1))/size]).astype('f4').ravel())
        for o in s.props: o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
        s.sel(s.props); O.object.join(); o = s.VL.objects.active; s.pdens = dens; return o
    # ---- the light, written into a picture through the LM layout: everything that reaches the surface, with its colour
    def bake(s, o, size, spp, gloss=True, margin=5):
        im = D.images.new(o.name+str(size), size, size, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Linear Rec.709'
        for m in o.data.materials:
            N = m.node_tree.nodes; n = N.get('BAKE') or N.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = im; n.select = True; N.active = n
        o.data.uv_layers.active = o.data.uv_layers['LM']; s.sel([o]); s.cy.samples = spp
        O.object.bake(type='COMBINED', pass_filter={'COLOR', 'DIRECT', 'INDIRECT', 'DIFFUSE', 'TRANSMISSION', 'EMIT'} | ({'GLOSSY'} if gloss else set()), width=size, height=size, margin=margin, margin_type='EXTEND', uv_layer='LM', use_clear=True, target='IMAGE_TEXTURES', save_mode='INTERNAL')
        a = np.empty(size*size*4, 'f4'); im.pixels.foreach_get(a); D.images.remove(im); return a.reshape(size, size, 4)[::-1, :, :3]
    # ---- the shape for the page: places in 16 bit, corners shared, order kept close so it packs well
    def shape(s, o):
        me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); T, V = np.empty(n*3, 'i4'), np.empty(n*3, 'i4'); me.loop_triangles.foreach_get('loops', T); me.loop_triangles.foreach_get('vertices', V)
        co = np.empty(len(me.vertices)*3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); W = np.array(o.matrix_world); co = co @ W[:3, :3].T+W[:3, 3]; p = np.c_[co[:, 0], co[:, 2], -co[:, 1]][V]
        uv = np.empty(len(me.loops)*2, 'f4'); me.uv_layers['LM'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[T]
        lo, hi = p.min(0), p.max(0); q = np.c_[np.round((p-lo)/np.maximum(hi-lo, 1e-6)*65535), np.round(uv.clip(0, 1)*65535)].astype('u2')
        _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); order = np.argsort(first); rank = np.empty(len(order), 'i4'); rank[order] = np.arange(len(order))
        return dict(q=q[first[order]], idx=rank[inv], lo=lo.tolist(), hi=hi.tolist())

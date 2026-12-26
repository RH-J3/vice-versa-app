# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Vice Versa's own parts of the 3D stage: one garment over another (viewer.js coverAll, viewer3d.js cull), the way the
bumps of a cloth are lit (viewer-look.js fixTangents), hair that lies on the head and falls over the shoulders
(viewer-fit.js) and is worn, not hung up (viewer-style.js), grown eyebrows (viewer-brow.js), the muscles of the standing pose (viewer-muscle.js) and which fabric a
piece is made of (viewer-cloth.js). Made-up shapes only, in Node with the page's own three.js; no page, no graphics card."""
import json
import unittest

from test_wardrobe3d_viewer import NODE, OURS, UI, WD, Sandbox, node, url

COVER = '''
globalThis.window = globalThis; globalThis.location = {href: 'http://127.0.0.1/', origin: 'http://127.0.0.1'};
const THREE = await import('three'), V = await import('./viewer3d.js'), fs = await import('node:fs');
const src = fs.readFileSync(new URL(%s), 'utf8'), a0 = src.indexOf('  const COVER = Object.freeze'), a1 = src.indexOf('  async function coverAll()'), a2 = src.indexOf('\\n  }\\n', a1) + 5;
const make = new Function('M', 'abortErr', 'slicer', 'emit', 'NAME', 'isAbort', `let view = null; ${src.slice(a0, a2)}; return {coverAll, set(v) { view = v; }};`);
const bones = ['SKEL_Pelvis', 'SKEL_L_UpperArm', 'SKEL_L_Forearm', 'SKEL_L_Hand', 'SKEL_R_UpperArm', 'SKEL_R_Forearm', 'SKEL_R_Hand'];
const at = [[0, 0, 0], [0.2, 0.5, 0], [0.5, 0.5, 0], [0.75, 0.5, 0], [-0.2, 0.5, 0], [-0.5, 0.5, 0], [-0.75, 0.5, 0]];
const skeleton = {bones: bones.map(name => ({name})), boneInverses: at.map(p => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))};
// a tube of rings round a line: r wide, from s0 to s1 along it, open between the angles gap; reg(s, angle): its region
function tube({r, s0, s1, axis = 'y', gap = null, reg = () => 0, bone = 0, n = 36, rows = 24, layer = '', off = [0, 0, 0]}) {
  const P = [], N = [], R = [], I = [], S = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const t = gap ? gap[1] + (gap[0] + 2 * Math.PI - gap[1]) * i / n : 2 * Math.PI * i / n, s = s0 + (s1 - s0) * j / rows, c = Math.cos(t), d = Math.sin(t), R0 = typeof r === 'function' ? r(s) : r;
    P.push(...(axis === 'y' ? [R0 * d, s, R0 * c] : [s, R0 * d, R0 * c]).map((x, k) => x + off[k])); N.push(...(axis === 'y' ? [d, 0, c] : [0, d, c])); R.push(reg(s, t), 0, 0, 0); S.push(s);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; I.push(...(axis === 'y' ? [a, b, c, b, d, c] : [a, c, b, b, c, d])); }
  const g = new THREE.BufferGeometry(), v = P.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color_1', new THREE.BufferAttribute(new Uint8Array(R), 4, true)); g.setIndex(I);
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({length: v}, () => [bone, 0, 0, 0]).flat(), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({length: v}, () => [1, 0, 0, 0]).flat(), 4));
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); o.isSkinnedMesh = true; o.skeleton = skeleton; o.userData.sgLayer = layer; o.userData.along = S; return o;
}
const group = (...l) => { const g = new THREE.Group(); g.add(...l); return g; };
// what is still drawn of a mesh: the middle of each triangle
const left = o => { const g = o.geometry, p = g.getAttribute('position'), k = o.visible ? g.userData.sgCount ?? g.index.count : 0, out = []; for (let t = 0; t < k; t += 3) out.push([0, 1, 2].map(c => (p.getComponent(g.index.array[t], c) + p.getComponent(g.index.array[t + 1], c) + p.getComponent(g.index.array[t + 2], c)) / 3)); return out; };
async function wear(body, slots) {
  const v = {base: {root: body}, slots: new Map(Object.entries(slots)), render() {}, cull(d) { V.Viewer.prototype.cull.call(v, d); }};
  const C = make({THREE, V: {underLeg: () => false}}, () => new Error('abort'), {yield: async () => {}}, (...a) => { throw new Error(JSON.stringify(a)); }, 'viewer', () => false);
  C.set(v); v.cull(false); await C.coverAll(); return v;
}
''' % url('viewer.js')


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Layers(unittest.TestCase):
    def test_a_garment_taken_off_meanwhile_is_no_problem(self):
        """the hair is laid over the clothes in slices: one that goes in between (a finer file in its place) has no points left"""
        with Sandbox() as d:
            out = node('''
const THREE = await import('three'), F = await import(%s);
const g = new THREE.BufferGeometry(), n = 9001, v = i => [Math.sin(i) * 0.1, 1.4 + (i %% 100) / 1000, Math.cos(i) * 0.1];
const all = f => new THREE.Float32BufferAttribute(Array.from({length: n}, (_, i) => f(i)).flat(), 3);
g.setAttribute('position', all(v)); g.setAttribute('normal', all(i => [Math.sin(i), 0, Math.cos(i)]));
g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({length: n}, () => [1, 0, 0, 0]).flat(), 4));
const b = new THREE.Bone(), o = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()); o.add(b); o.bind(new THREE.Skeleton([b])); o.updateMatrixWorld(true);
const shape = {D: new Float32Array(8), box: [-1, 0, -1], size: [2, 2, 2], cell: 1, n: [0, 0, 1], at(x, y, z) { this.n = [Math.sin(1), 0, Math.cos(1)]; return 0.01; }};
let waits = 0, said = '';
try { await F.dressed(THREE, shape, [o], {yieldFn: async () => { if (++waits === 1) for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.deleteAttribute(k); }}); } catch (e) { said = String(e?.message || e); }
console.log(JSON.stringify({waits, said}));
''' % url('viewer-fit.js'), d)
        self.assertGreaterEqual(out['waits'], 1)
        self.assertEqual(out['said'], '')

    def test_what_only_makes_the_picture_finer_shows_no_problem_line(self):
        import re
        src = (WD / 'viewer.js').read_text(encoding='utf-8')
        said = [m for m in re.findall(r"emit\('error', \{module: NAME, code: ([^}]*)", src) if re.match(r"'(cover|hair-pose|hair-fall)'|e\?\.code \|\| 'hd'", m)]
        self.assertEqual(len(said), 4)
        self.assertTrue(all('quiet: true' in x for x in said), said)
        self.assertIn('if (d?.quiet ||', (WD / 'index.js').read_text(encoding='utf-8'))

    def test_a_hem_hides_what_lies_under_it_and_no_more(self):
        with Sandbox() as d:
            out = node(COVER + '''
const skin = tube({r: 0.1, s0: 0, s1: 1, rows: 100, layer: 'b'}), top = tube({r: 0.112, s0: 0.5, s1: 1, rows: 50});
// one that stands off at the hem, like a loose shirt's: more of the skin behind it can be seen from below
const skin2 = tube({r: 0.1, s0: 0, s1: 1, rows: 100, layer: 'b'}), loose = tube({r: s => 0.112 + 0.05 * Math.max(0, 0.6 - s) / 0.1, s0: 0.5, s1: 1, rows: 50});
await wear(group(skin), {top: {root: group(top), layer: 't', hides: [['b', '2']]}});
await wear(group(skin2), {top: {root: group(loose), layer: 't', hides: [['b', '2']]}});
const all = l => l.map(p => p[1]);
console.log(JSON.stringify({under: all(left(skin)).filter(y => y > 0.56 && y < 0.9).length, bare: all(left(skin)).filter(y => y < 0.49).length, high: [left(skin), left(skin2)].map(l => Math.max(...all(l).filter(y => y < 0.75)))}));''', cwd=d)
        self.assertEqual(out['under'], 0, 'skin well under the top is not drawn, so it cannot come through')
        self.assertEqual(out['bare'], 49 * 36 * 2, 'all the skin below the hem is')
        self.assertGreater(out['high'][1], out['high'][0] + 0.01, 'a hem that stands off shows more of what is behind it')

    def test_what_an_open_jacket_shows_stays(self):
        with Sandbox() as d:
            out = node(COVER + '''
// the game's mask takes the whole shirt away (region 1) under a jacket that is open in front (angle 0 is the front)
const shirt = tube({r: 0.1, s0: 0, s1: 1, layer: 's', reg: () => 1}), jacket = tube({r: 0.115, s0: 0, s1: 1, gap: [-0.9, 0.9]});
const mask = '1', v = await wear(group(tube({r: 0.05, s0: 0, s1: 1})), {shirt: {root: group(shirt), layer: 's', hides: []}, jacket: {root: group(jacket), layer: 'j', hides: [['s', mask]]}});
const l = left(shirt), side = p => Math.abs(Math.atan2(p[0], p[2]));
// the same without the look past the jacket's edges: nothing left
shirt.userData.sgShow = shirt.userData.sgCover = null; v.cull(false);
console.log(JSON.stringify({front: l.filter(p => side(p) < 0.75).length, back: l.filter(p => side(p) > 1.5 && p[1] > 0.1 && p[1] < 0.9).length, before: left(shirt).length}));''', cwd=d)
        self.assertGreater(out['front'], 24 * 6 * 2, 'the shirt shows in the open front')
        self.assertEqual(out['back'], 0, 'and not through the back')
        self.assertEqual(out['before'], 0)

    def test_a_wide_sleeve_stays_inside_a_slim_one(self):
        with Sandbox() as d:
            out = node(COVER + '''
const sleeve = (r, s0, s1, bone, o = {}) => tube({r, s0, s1, axis: 'x', bone, off: [0, 0.5, 0], ...o});
const tee = sleeve(0.09, 0.22, 0.42, 1, {layer: 's'}), long = sleeve(0.09, 0.22, 0.74, 1, {layer: 's'}), coat = sleeve(0.06, 0.2, 0.7, 1), vest = tube({r: 0.15, s0: 0, s1: 0.5});
const body = () => group(tube({r: 0.05, s0: 0, s1: 1})), hides = [['s', '2']];
await wear(body(), {tee: {root: group(tee), layer: 's', hides: []}, coat: {root: group(coat), layer: 'j', hides}});
await wear(body(), {tee: {root: group(long), layer: 's', hides: []}, coat: {root: group(coat), layer: 'j', hides}});
const cuff = left(long).map(p => p[0]);
const free = sleeve(0.09, 0.22, 0.42, 1, {layer: 's'});
await wear(body(), {tee: {root: group(free), layer: 's', hides: []}, vest: {root: group(vest), layer: 'j', hides}});
console.log(JSON.stringify({tee: left(tee).length, cuff: [cuff.length, Math.min(...cuff)], free: left(free).length, all: free.geometry.index.count / 3}));''', cwd=d)
        self.assertEqual(out['tee'], 0, 'a wide short sleeve does not hang out through the sleeve over it')
        self.assertGreater(out['cuff'][0], 0, 'a longer one looks out at the end')
        self.assertGreater(out['cuff'][1], 0.63)
        self.assertEqual(out['free'], out['all'], 'under a vest it is all there')

    def test_mostly_hidden_goes_whole_counted_over_all_its_meshes(self):
        with Sandbox() as d:
            out = node(COVER + '''
const run = (rowsA, rowsB, show) => {
  const a = tube({r: 0.1, s0: 0, s1: 1, rows: rowsA, layer: 's', reg: () => 1}), b = tube({r: 0.1, s0: 1, s1: 2, rows: rowsB, layer: 's', reg: () => 2});
  if (show) for (const o of [a, b]) o.userData.sgShow = new Uint8Array(o.geometry.getAttribute('position').count).fill(show === 'some' ? 0 : 1);
  V.Viewer.prototype.cull.call({base: {root: new THREE.Group()}, slots: new Map([['s', {root: group(a, b), hides: []}], ['j', {root: new THREE.Group(), hides: [['s', '1']]}]]), render() {}}, false);
  return [left(a).length > 0, left(b).length > 0];
};
console.log(JSON.stringify([run(4, 10), run(10, 4), run(10, 4, 'some'), run(10, 4, 'all')]));''', cwd=d)
        self.assertEqual(out[0], [False, True], 'a mesh of a piece that goes does not take the rest with it')
        self.assertEqual(out[1], [False, False], 'a piece that is mostly gone goes whole')
        self.assertEqual(out[2], [False, True], 'not once it was looked at: what is left can be seen')
        self.assertEqual(out[3], [True, True])


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Bumps(unittest.TestCase):
    def test_tangents_follow_the_picture(self):
        with Sandbox() as d:
            out = node('''
const THREE = await import('three');
const L = await import(%s);
// two squares facing the front; the picture's right is +x, its top is up (glTF: v runs down)
const sheet = (t, repeat = [1, 1]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); if (t) g.setAttribute('tangent', new THREE.Float32BufferAttribute([t, t, t, t].flat(), 4));
  const map = new THREE.Texture(); map.repeat.set(...repeat); return new THREE.Mesh(g, new THREE.MeshStandardMaterial({normalMap: map})); };
const frame = o => { const a = o.geometry.getAttribute('tangent'); if (!a) return null; const t = [a.getX(0), a.getY(0), a.getZ(0)], w = a.getW(0); return [...t.map(x => Math.round(x)), ...new THREE.Vector3(0, 0, 1).cross(new THREE.Vector3(...t)).multiplyScalar(w).toArray().map(x => Math.round(x))]; };
const run = o => { const g = new THREE.Group(); g.add(o); const n = L.fixTangents(THREE, g); return [n, L.fixTangents(THREE, g), frame(o)]; };
console.log(JSON.stringify({right: run(sheet([1, 0, 0, 1])), down: run(sheet([1, 0, 0, -1])), back: run(sheet([-1, 0, 0, -1])), both: run(sheet([-1, 0, 0, 1])), none: run(sheet(null)), mirrored: run(sheet([1, 0, 0, 1], [-1, 1]))}));''' % url('viewer-look.js'), cwd=d)
        up = [1, 0, 0, 0, 1, 0]
        self.assertEqual(out['right'], [0, 0, up], 'a right one stays as it is')
        for k in ('down', 'back', 'both'):
            self.assertEqual(out[k], [1, 0, up], k)
        self.assertEqual(out['none'], [0, 0, None], 'a piece without tangents gets them from the page')
        self.assertEqual(out['mirrored'][2], [-1, 0, 0, 0, 1, 0], 'a picture laid on mirrored')

    def test_the_viewer_sets_them_right(self):
        self.assertRegex((WD / 'viewer.js').read_text('utf-8'), r'fixNormals\([^\n]+\n\s*L\.fixTangents\(THREE, obj\);')


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Hair(unittest.TestCase):
    HEAD = '''
const THREE = await import('three');
const F = await import(%s);
// a head (a ball) on a neck and shoulders (a wide ball under it), skin all over
const ball = (r, y, squash = 1) => { const g = new THREE.SphereGeometry(r, 64, 48); g.scale(1, squash, 1); g.translate(0, y, 0); g.computeVertexNormals(); const o = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({name: 'skin'})), b = new THREE.Bone(); o.add(b); o.updateMatrixWorld(true); o.bind(new THREE.Skeleton([b])); return o; };
const root = new THREE.Group(); root.add(ball(0.1, 0.6), ball(0.17, 0.33, 0.6)); root.updateMatrixWorld(true);
const head = await F.headShape(THREE, root, m => m.name === 'skin');
const dist = p => head.at(p[0], p[1], p[2]);
''' % url('viewer-fit.js')

    def test_strands_come_out_of_the_skin(self):
        with Sandbox() as d:
            out = node(self.HEAD + '''
// twenty strands from the top of the head down its side, running 8 mm inside it half way
const strands = []; for (let k = 0; k < 20; k++) { const a = k / 20 * 2 * Math.PI, s = []; for (let i = 0; i <= 16; i++) { const t = 0.15 + i / 16 * 1.5, r = 0.1 + 0.002 - 0.01 * Math.sin(Math.PI * i / 16); s.push(r * Math.sin(t) * Math.cos(a), 0.6 + r * Math.cos(t), r * Math.sin(t) * Math.sin(a)); } strands.push({p: Float32Array.from(s), r: k / 20}); }
const points = l => l.flatMap(({p}) => Array.from({length: p.length / 3}, (_, i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]])), deep = l => Math.min(...points(l).map(dist)), was = deep(strands), keep = strands.map(s => s.p.slice(0, 3));
F.settleHair(strands, head);
console.log(JSON.stringify({was, now: deep(strands), roots: Math.max(...strands.map((s, i) => Math.hypot(...keep[i].map((x, k) => x - s.p[k])))), far: Math.max(...points(strands).map(dist))}));''', cwd=d)
        self.assertLess(out['was'], -0.005)
        self.assertGreater(out['now'], -0.0015, 'no strand runs under the skin (only its root sits in it)')
        self.assertLess(out['roots'], 0.004, 'they still start where they grew')
        self.assertLess(out['far'], 0.02, 'and lie on the head')

    def test_a_broken_strand_does_not_take_the_others_with_it(self):
        with Sandbox() as d:
            out = node(self.HEAD + '''
// thirty strands down the back of the head in one line object; two of them get broken numbers on the way
const P = [], I = []; for (let k = 0; k < 30; k++) for (let i = 0; i <= 8; i++) { const t = 0.3 + i / 8, a = Math.PI + (k - 15) * 0.05; if (i) I.push(P.length / 3 - 1, P.length / 3); P.push(0.101 * Math.sin(t) * Math.sin(a), 0.6 + 0.101 * Math.cos(t), 0.101 * Math.sin(t) * Math.cos(a)); }
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial()), file = new THREE.Group(); file.add(o);
let seen = 0; await F.settleLines(THREE, file, [o], head, x => x.geometry.index.array, undefined, {wear: groups => { seen = groups[0].length; groups[0][4].p.fill(NaN, 3); groups[0][9].p[7] = Infinity; return {}; }});
const p = o.geometry.getAttribute('position').array, idx = o.geometry.index.array; let n = 0; for (let s = 0; s < idx.length; s += 2) if (!s || idx[s] !== idx[s - 1]) n++;
console.log(JSON.stringify({seen, n, whole: p.every(Number.isFinite), ends: Math.max(...idx) < p.length / 3}));''', cwd=d)
        self.assertEqual(out, {'seen': 30, 'n': 28, 'whole': True, 'ends': True})

    def test_a_few_wavy_strands_over_straight_hair_are_combed(self):
        with Sandbox() as d:
            out = node('''
const F = await import(%s);
// 600 straight strands and 40 wavy ones that grow between them; and the same 40 beside hair as wavy as they are
const strand = (k, wave) => { const x = (k %% 25) * 0.004, z = Math.floor(k / 25) * 0.004, p = []; for (let i = 0; i < 16; i++) p.push(x + wave * Math.sin(i * 1.3 + k), -i * 0.022, z + wave * Math.cos(i * 1.3 + k)); return {p: Float32Array.from(p)}; };
const make = wave => [Array.from({length: 600}, (_, k) => strand(k, wave)), Array.from({length: 40}, (_, k) => strand(k * 13 + 0.5, 0.008))];
const off = l => Math.max(...l.map(({p}) => { let m = 0; for (let i = 9; i < 48; i += 3) m = Math.max(m, Math.hypot(p[i] - p[0], p[i + 2] - p[2])); return m; }));
const straight = make(0.0005), wavy = make(0.006), was = off(straight[1]), roots = straight[1].map(({p}) => p.slice(0, 3));
const a = await F.comb(straight), b = await F.comb(wavy);
console.log(JSON.stringify({a, b, was, now: off(straight[1]), moved: Math.max(...straight[1].map(({p}, i) => Math.hypot(p[0] - roots[i][0], p[1] - roots[i][1], p[2] - roots[i][2])))}));''' % url('viewer-fit.js'), cwd=d)
        self.assertEqual([out['a'], out['b']], [40, 0])
        self.assertLess(out['now'], out['was'] * 0.45)
        self.assertEqual(out['moved'], 0)

    def test_brows_and_which_fabric(self):
        with Sandbox() as d:
            out = node('''
const THREE = await import('three');
const B = await import(%s), C = await import(%s);
// a flat face in front, its picture 1 mm to 4 dots, with a dark band painted where each brow is
const S = 512, W = 0.16, H = 0.16, x0 = -0.08, y0 = 0.54, g = new THREE.PlaneGeometry(W, H, 40, 40); g.translate(0, y0 + H / 2, 0.1);
const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
const map = new THREE.Texture({width: S, height: S}), o = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({map, name: 'skin'})), b = new THREE.Bone(); o.add(b); o.updateMatrixWorld(true); o.bind(new THREE.Skeleton([b]));
const root = new THREE.Group(); root.add(o);
const dots = paint => (m, x, y, w, h) => { const out = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = Math.abs(x0 + (x + i) / S * W), Y = y0 + H - (y + j) / S * H, on = paint && X > 0.016 && X < 0.054 && Math.abs(Y - 0.622) < 0.0035; out.set(on ? [70, 55, 50, 255] : [190, 150, 130, 255], (j * w + i) * 4); } return out; };
const hairs = await B.growBrows(THREE, root, m => m.name === 'skin', {dots: dots(true)}), none = await B.growBrows(THREE, root, m => m.name === 'skin', {dots: dots(false)});
const p = hairs.children[0].geometry.getAttribute('position'), box = new THREE.Box3().setFromBufferAttribute(p);
let left = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) < 0) left++;
console.log(JSON.stringify({none: none === null, left: left / p.count, x: [box.min.x, box.max.x], y: [box.min.y, box.max.y], z: [box.min.z, box.max.z], slot: hairs.children[0].userData.slot,
  fabric: [{part: 'legs', name: 'Denim Cutoffs', colour: 'Black Acid Wash'}, {part: 'legs', name: 'Denim Cutoffs', colour: 'Blue'}, {part: 'feet', name: 'Denim Boots', colour: 'Acid'}, {part: 'neck', name: 'Leather Cord'}, null].map(C.fabricOf),
  metal: [C.isMetal({part: 'neck'}, {r: 0.8, g: 0.6, b: 0.2}), C.isMetal({part: 'top'}, {r: 0.8, g: 0.6, b: 0.2}), C.isMetal({part: 'neck'}, {r: 0.05, g: 0.05, b: 0.05})], tiles: Object.entries(C.FABRICS).map(([k, f]) => f.of || k)}));''' % (url('viewer-brow.js'), url('viewer-cloth.js')), cwd=d)
        self.assertTrue(out['none'], 'no painted brows, none grown')
        self.assertAlmostEqual(out['left'], 0.5, delta=0.1, msg='one on each side')
        self.assertEqual(out['slot'], 'brows')
        self.assertGreater(out['x'][0], -0.066)
        self.assertLess(out['x'][1], 0.066)
        self.assertGreater(out['y'][0], 0.61)
        self.assertLess(out['y'][1], 0.636)
        self.assertGreater(out['z'][0], 0.0995, 'on the skin, their roots just in it')
        self.assertLess(out['z'][1], 0.1015)
        self.assertEqual(out['fabric'][:2], ['acid', 'denim'])
        self.assertNotIn(out['fabric'][2], ('acid', 'denim'), 'boots are not made of the fabric in their name')
        self.assertEqual(out['fabric'][3:], ['', ''])
        self.assertEqual(out['metal'], [True, False, False])
        for f in out['tiles']:
            self.assertTrue((UI / 'cloth' / f'{f}.webp').is_file(), f)


# a skin with two eyes open in it (from 5 mm under the middle of the ball to 3 mm over it), the balls behind it and a mouth
FACE = '''
const THREE = await import('three');
const L = await import(%s), C = await import(%s), isSkin = m => /_210fbc6a$/.test(m?.name || '');
const skinned = (g, name, more = {}) => { const o = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({name, ...more})), b = new THREE.Bone(); o.add(b); o.updateMatrixWorld(true); o.bind(new THREE.Skeleton([b])); return o; };
const shape = (p, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (i) g.setIndex(i); return g; };
function face(eye) {
  const p = [], ix = [], b = [], k = (i, j) => i * 57 + j, ball = new THREE.SphereGeometry(0.014, 24, 16).getAttribute('position').array, root = new THREE.Group();
  for (const side of [1, -1]) {
    const from = p.length / 3;
    for (let i = 0; i < 65; i++) for (let j = 0; j < 57; j++) { const x = (i - 32) / 2000, y = (j - 28) / 2000, z = Math.sqrt(Math.max(1e-6, 0.0143 ** 2 - x * x - y * y)); p.push(side * (eye[0] + x), eye[1] + y, eye[2] + (Math.hypot(x, y) < 0.0135 ? z : 0.0048)); }
    for (let i = 0; i < 64; i++) for (let j = 0; j < 56; j++) { const x = (i - 31.5) / 2, y = (j - 27.5) / 2, s = Math.max(0, 1 - (x / 11) ** 2); if (y > -5 * s && y < 3 * s) continue; ix.push(from + k(i, j), from + k(i + 1, j), from + k(i, j + 1), from + k(i + 1, j), from + k(i + 1, j + 1), from + k(i, j + 1)); }
    for (let i = 0; i < ball.length; i += 3) b.push(ball[i] + side * eye[0], ball[i + 1] + eye[1], ball[i + 2] + eye[2]);
  }
  const skin = skinned(shape(p, ix), 'x/shader00_210fbc6a'), eyes = skinned(shape(b), 'x/shader00_89a1cf72'), mouth = skinned(shape([0, 0.55, 0.1, 0.01, 0.55, 0.1, 0, 0.56, 0.1]), 'x/shader00_210fbc6a', {aoMap: new THREE.Texture()});
  root.add(skin, eyes, mouth); root.updateMatrixWorld(true);
  return {root, skin, eyes, mouth};
}
''' % (url('viewer-look.js'), url('viewer-coat.js'))


@unittest.skipUnless(NODE, 'node is not installed')
class Eyes(unittest.TestCase):
    def test_the_upper_lid_goes_down_round_the_ball_and_takes_its_lashes_along(self):
        with Sandbox() as d:
            out = node('''
const THREE = await import('three');
const B = await import(%s), L = await import(%s), H = await import(%s);
const eye = [0.03, 0.6, 0.086], R = 0.014, at = [];
// skin round both eyes: points on a shell just off the ball, but where the eye is open
for (const side of [1, -1]) for (let y = -9; y <= 12; y++) for (let x = -10; x <= 14; x += 2) { const Y = y / 1000, X = x / 1000, r = 0.0144; if (X * X + Y * Y > 0.0138 ** 2 || (y > -5 && y < 3)) continue; at.push(side * (eye[0] + X), eye[1] + Y, eye[2] + Math.sqrt(r * r - X * X - Y * Y)); }
const skinned = (g, name) => { const o = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial({name})), b = new THREE.Bone(); o.add(b); o.updateMatrixWorld(true); o.bind(new THREE.Skeleton([b])); return o; };
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((v, i) => [0, 0, 1][i %% 3]), 3));
const ball = new THREE.SphereGeometry(R, 24, 16), both = [...ball.getAttribute('position').array], e = []; for (const side of [1, -1]) for (let i = 0; i < both.length; i += 3) e.push(both[i] + side * eye[0], both[i + 1] + eye[1], both[i + 2] + eye[2]);
const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(e, 3));
const root = new THREE.Group(), skin = skinned(g, 'skin'), eyes = skinned(eg, 'eye'); root.add(skin, eyes);
const was = [...g.getAttribute('position').array], drop = 0.07, n = B.lowerLids(THREE, root, m => m.name === 'skin', eye, drop), now = g.getAttribute('position').array;
const far = (a, i) => Math.hypot(Math.abs(a[i]) - eye[0], a[i + 1] - eye[1], a[i + 2] - eye[2]), dy = f => { let l = 0; for (let i = 0; i < was.length; i += 3) if (f((Math.abs(was[i]) - eye[0]) * 1000, (was[i + 1] - eye[1]) * 1000)) l = Math.max(l, was[i + 1] - now[i + 1]); return l * 1000; };
let off = 0; for (let i = 0; i < was.length; i += 3) off = Math.max(off, Math.abs(far(was, i) - far(now, i)));
const balls = L.eyeballs(THREE, eyes);
// lashes: 6 mm long, on both edges of the opening
const lash = (wide, up) => { const p = [], q = []; for (const side of [1, -1]) for (let i = 0; i < 40; i++) { const X = (-10 + 24 * i / 39) / 1000 * wide, k = p.length / 3, y = up ? 0.0042 - Math.abs(X - 0.002) * 0.3 : -0.005; for (let s = 0; s < 4; s++) { p.push(side * (eye[0] + X), eye[1] + y + (up ? 1 : -1) * 0.001 * s, eye[2] + 0.0157 - Math.abs(X - 0.002) * 0.4 + 0.0017 * s); if (s) q.push(k + s - 1, k + s); } } return [p, q]; };
const line = l => { const g = new THREE.BufferGeometry(), p = [], q = []; for (const [a, b] of l) { const k = p.length / 3; p.push(...a); q.push(...b.map(i => i + k)); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(q); const o = new THREE.LineSegments(g); o.name = 'lashes_1'; return o; };
const o = line([lash(1, true), lash(1, false)]), kept = B.shapeLashes(THREE, o, H.lineIndex(o), {drop}), p = o.geometry.getAttribute('position'), c = o.geometry.getAttribute('color'), P = B.LID.points, long = [[], []], roots = [];
for (let i = 0; i < p.count; i += P) { const up = p.getY(i) > eye[1] - 0.001 ? 0 : 1; long[up].push(Math.hypot(p.getX(i + P - 1) - p.getX(i), p.getY(i + P - 1) - p.getY(i), p.getZ(i + P - 1) - p.getZ(i)) * 1000); if (!up) roots.push((p.getY(i) - eye[1]) * 1000); }
const mean = l => l.reduce((a, b) => a + b, 0) / l.length, band = line([lash(1.9, true)]);
console.log(JSON.stringify({n, off, edge: dy((x, y) => y === 3 || (x > -4 && x < 8 && y < 5 && y > 2.5)), corner: dy(x => x < -11 || x > 15), above: dy((x, y) => y > 11), under: dy((x, y) => y < 0),
  ball: [balls[0].x, balls[0].y, balls[0].w, balls[1].x], kept, long: long.map(mean), top: Math.max(...roots), thick: [c.getW(1), c.getW(P - 1)], slot: H.slotOf(o),
  brows: [B.shapeLashes(THREE, band, H.lineIndex(band)), H.slotOf(band)]}));''' % (url('viewer-brow.js'), url('viewer-look.js'), url('viewer-hair.js')), d)
        self.assertGreater(out['n'], 10)
        self.assertLess(out['off'], 1e-6, 'the lid stays on the ball')
        self.assertAlmostEqual(out['edge'], 0.07 * 14, delta=0.12)
        self.assertEqual([out['corner'], out['under']], [0, 0], 'the corners and the lower lid stay where they are')
        self.assertLess(out['above'], 0.1, 'and so does the crease')
        for got, want in zip(out['ball'], (0.03, 0.6, 0.014, -0.03)):
            self.assertAlmostEqual(got, want, delta=2e-4)
        self.assertGreater(out['long'][0], out['long'][1] * 1.7, 'the lower lashes are short')
        self.assertAlmostEqual(out['top'], 4.2 - 0.07 * 15.7, delta=0.25, msg='the upper ones went down with the lid')
        self.assertGreater(out['thick'][0], out['thick'][1] * 2.5, 'they end in a point')
        self.assertEqual([out['slot'], out['brows']], ['lashes', [0, 'brows']])

    def test_eyes_and_mouth_go_where_the_face_has_them(self):
        with Sandbox() as d:
            out = node(FACE + '''
// the file has the eyes and the mouth where another face has them; the lids of this one are open from 5 mm under to 3 mm over ITS balls
const {root, eyes, mouth} = face([0.03, 0.6, 0.086]), far = [0.004, -0.006, -0.003], there = [0.034, 0.594, 0.083], to = [...there, -0.033, 0.595, 0.083, 0.001, 0.002, -0.004];
const {root: right} = face(there), old = [...mouth.geometry.getAttribute('position').array], n = L.seat(THREE, root, Float32Array.from(to)), b = L.eyeballs(THREE, eyes), now = mouth.geometry.getAttribute('position').array;
const lids = C.lidLines(THREE, right.children[1], L.eyeballs(THREE, right.children[1]), isSkin).map(v => [v.x, v.y]);
console.log(JSON.stringify({n, balls: b.map(v => [v.x, v.y, v.z, v.w]), mouth: [0, 1, 2].map(k => now[k] - old[k]), lids, none: [L.seat(THREE, root, null), L.seat(THREE, root, [1, 2])]}));''', d)
        self.assertEqual(out['n'], 2)
        for got, want in zip(out['balls'], ((0.034, 0.594, 0.083, 0.014), (-0.033, 0.595, 0.083, 0.014))):
            for a, b in zip(got, want):
                self.assertAlmostEqual(a, b, delta=1e-5)
        for got, want in zip(out['mouth'], (0.001, 0.002, -0.004)):
            self.assertAlmostEqual(got, want, delta=1e-6)
        self.assertEqual(len(out['lids']), 18)
        for low, high in (out['lids'][4], out['lids'][13]):
            self.assertAlmostEqual(low, -5, delta=0.35)
            self.assertAlmostEqual(high, 3, delta=0.35)
        for low, high in (out['lids'][0], out['lids'][9]):
            self.assertEqual(low, high, 'shut beside the eye')
        self.assertEqual(out['none'], [0, 0])

    def test_an_eye_turns_about_its_own_middle(self):
        with Sandbox() as d:
            out = node(FACE + '''
// the bones are where another face has its eyes: 7 mm off. The head is turned, and the whole figure as well
const bone = (name, x, y, z, up) => { const b = new THREE.Bone(); b.name = name; up.add(b); up.updateWorldMatrix(true, false); b.position.copy(up.worldToLocal(new THREE.Vector3(x, y, z))); b.updateWorldMatrix(true, true); return b; };
const {root, eyes} = face([0.03, 0.6, 0.086]), hip = bone('hip', 0, 0, 0, root), head = bone('SKEL_Head', 0, 0.55, 0.015, hip), el = bone('FB_L_Eyeball', 0.034, 0.595, 0.083, head), er = bone('FB_R_Eyeball', -0.034, 0.595, 0.083, head);
root.updateMatrixWorld(true); eyes.bind(new THREE.Skeleton([head, el, er]));
const inv = eyes.skeleton.boneInverses, at = (b, i, p) => p.applyMatrix4(new THREE.Matrix4().multiplyMatrices(b.matrixWorld, inv[i])), ball = () => new THREE.Vector3(0.03, 0.6, 0.086);
const base = {root, meshes: [eyes], bones: new Map([['FB_L_Eyeball', el], ['FB_R_Eyeball', er]])}, cam = new THREE.PerspectiveCamera(), turned = {value: [new THREE.Vector2(), new THREE.Vector2()]};
const src = (await import('node:fs')).readFileSync(%s, 'utf8'), gaze = new Function('THREE', 'v', 'L', 'Co', 'turnedBy', 'p', src.slice(src.indexOf('  const LOOK = {side'), src.indexOf('  // ---- a frame of the view')) + '; return gaze;')(THREE, {base}, L, C, turned, new THREE.Vector3());
hip.rotation.set(0.1, 0.5, 0); root.rotation.y = 0.4; root.updateMatrixWorld(true);
const want = at(head, 0, ball()), rest = el.quaternion.clone(), was = el.position.clone(), off = [];
for (const c of [[1, 0.5, 1.5], [0.8, 0.5, 1.2], [1.4, 0.6, 1]]) for (let i = 0; i < 2; i++) { cam.position.set(...c); gaze(cam, i * 50, false); const b = at(el, 1, ball()), f = at(el, 1, ball().add(new THREE.Vector3(0, 0, 0.014))).sub(b).normalize(); off.push([b.distanceTo(want), f.angleTo(cam.position.clone().sub(b).normalize()), ...turned.value[0].toArray()]); }
// a new pose puts the bone back: that is its rest again
el.quaternion.copy(rest); el.position.copy(was); root.updateMatrixWorld(true); gaze(cam, 0, false);
console.log(JSON.stringify({off, again: at(el, 1, ball()).distanceTo(want)}));''' % json.dumps(str(WD / 'viewer-live.js')), d)
        for step, past, side, up in out['off'] + [[out['again'], 0, 0, 0]]:
            self.assertLess(step, 1e-6, 'the ball stays behind its lids')
            self.assertLess(past, 0.03, 'and looks at whoever looks')
        self.assertGreater(max(abs(x[2]) for x in out['off']), 0.1)


    def test_the_line_where_the_lips_meet_is_found(self):
        with Sandbox() as d:
            out = node('''
const THREE = await import('three');
const C = await import(%s);
// a face: a wall that bulges towards the front, with a fold across it 65 mm under the eyes from corner to corner, and a shallow one below
const face = fold => { const g = new THREE.PlaneGeometry(0.16, 0.2, 320, 400), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 0.55, at = 0.535 - 2 * x * x; p.setXYZ(i, x, y, 0.12 - 2 * x * x - (fold && Math.abs(x) < 0.025 ? 0.004 * Math.exp(-(((y - at) / 0.0012) ** 2)) : 0) - (fold ? 0.0012 * Math.exp(-(((y - 0.52) / 0.004) ** 2)) : 0)); } return {geometry: g, bindMatrix: new THREE.Matrix4()}; };
const eye = new THREE.Vector4(0.03, 0.6, 0.086, 0.014), r = C.lipLine(THREE, face(true), eye);
console.log(JSON.stringify({n: r.line.length, end: r.end, off: Math.max(...[...r.line].map((y, i) => (Math.abs(-0.03 + i * 0.002) > 0.022 ? 0 : Math.abs(y - (0.535 - 2 * (-0.03 + i * 0.002) ** 2))))), none: C.lipLine(THREE, face(false), eye)}));''' % (url('viewer-coat.js'),), d)
        self.assertEqual(out['n'], 31)
        self.assertAlmostEqual(out['end'], 0.025, delta=0.002)
        self.assertLess(out['off'], 0.0004)
        self.assertIsNone(out['none'], 'a face without a mouth has no line')


WORN = '''
const Hs = await import(%s);
// a head and a neck: a ball on a post; at() tells how far a point is from it and which way is out
const eye = [0.03, 0.6, 0.083], n = new Float32Array(3), head = {n, at(x, y, z) { const h = Math.min(0, y - 0.6), r = h < 0 ? 0.09 - 0.035 * Math.min(1, -h / 0.08) : 0.09, d = Math.hypot(x, h < 0 ? 0 : y - 0.6, z) || 1e-6; n[0] = x / d; n[1] = h < 0 ? 0 : (y - 0.6) / d; n[2] = z / d; return d - r; }};
// a hair that grows at this place (radians from the front, and how far up) and hangs straight down from there
const hair = (a, up, long, k = 24) => { const r = 0.092, x = Math.sin(a) * Math.cos(up) * r, y = 0.6 + Math.sin(up) * r, z = Math.cos(a) * Math.cos(up) * r, p = []; for (let i = 0; i < k; i++) { const d = long * i / (k - 1), out = Math.min(1, d / 0.03) * 0.012; p.push(x + Math.sin(a) * out, y - d, z + Math.cos(a) * out); } return {p: Float32Array.from(p)}; };
const rows = (s, f) => { const out = []; for (let k = 0; k < s.p.length; k += 3) out.push(f(s.p[k], s.p[k + 1], s.p[k + 2])); return out; };
const pieces = s => { const out = []; for (let k = 3; k < s.p.length; k += 3) out.push(Math.hypot(s.p[k] - s.p[k - 3], s.p[k + 1] - s.p[k - 2], s.p[k + 2] - s.p[k - 1])); return out; };
''' % url('viewer-style.js')


@unittest.skipUnless(NODE, 'node is not installed')
class Worn(unittest.TestCase):
    def test_hair_falls_beside_the_face_not_over_it(self):
        out = node(WORN + '''
const still = {...Hs.STYLE, full: 0, wave: [0, 1], lock: 0, down: 0}, l = []; for (let i = 0; i < 60; i++) l.push(hair(-0.7 + 1.4 * i / 59, 0.9, 0.3));
const long = s => pieces(s).reduce((x, y) => x + y, 0), was = l.map(long), a = await Hs.styled([l], head, {eye, look: still}), now = l.map(long);
const face = Math.min(...l.flatMap(s => rows(s, (x, y, z) => (y < 0.6 && y > 0.54 ? Math.abs(Math.atan2(x, z)) : 9)))), sides = l.filter((s, i) => (i < 27 ? s.p[s.p.length - 3] < 0 : i > 32 ? s.p[s.p.length - 3] > 0 : true)).length;
console.log(JSON.stringify({a, face, sides, off: [Math.max(...now.map((x, i) => x / was[i])), Math.min(...now.map((x, i) => x / was[i]))], left: Object.keys(l[0])}));''')
        self.assertEqual(out['a']['parted'], 60)
        self.assertGreater(out['face'], 0.7, 'from the eyes to the mouth the face is free')
        self.assertEqual(out['sides'], 60, 'each to its own side')
        self.assertLess(out['off'][0], 1.03, 'none is longer than it was')
        self.assertGreater(out['off'][1], 0.93, 'nor much shorter')
        self.assertEqual(out['left'], ['p'], 'nothing left behind on the strands')

    def test_a_fringe_ends_above_the_eyes_and_braids_are_left_alone(self):
        out = node(WORN + '''
const bangs = [], braid = []; for (let i = 0; i < 80; i++) bangs.push(hair(-0.6 + 1.2 * i / 79, 0.9, 0.1));
for (let i = 0; i < 20; i++) { const s = hair(-0.5 + i / 20, 0.9, 0.3, 60); for (let k = 0; k < 60; k++) s.p[k * 3] += 0.006 * Math.sin(k * 0.9); braid.push(s); }
const was = JSON.stringify(braid.map(s => [...s.p])), a = await Hs.styled([bangs, braid], head, {eye}), ends = bangs.map(s => s.p[s.p.length - 2] - eye[1]), mid = ends.slice(25, 55);
const dirs = bangs.map(s => Math.atan2(s.p[s.p.length - 3], s.p[s.p.length - 1])).sort((x, y) => x - y), gaps = dirs.slice(1).map((x, i) => x - dirs[i]);
console.log(JSON.stringify({a, low: Math.min(...mid), high: Math.max(...mid), gap: Math.max(...gaps), same: JSON.stringify(braid.map(s => [...s.p])) === was}));''')
        self.assertEqual(out['a']['cut'], 80)
        self.assertGreater(out['low'], 0.0, 'the eyes are free')
        self.assertLess(out['high'], 0.055)
        self.assertGreater(out['gap'], 0.03, 'it ends in points, with the forehead between them')
        self.assertTrue(out['same'], 'what is braided stays as the file has it')

    def test_a_hair_that_grows_under_the_end_of_a_fringe_stays_whole(self):
        out = node(WORN + '''
// a fringe, and three short hairs under it: they start lower than where the fringe ends
const bangs = []; for (let i = 0; i < 80; i++) bangs.push(hair(-0.6 + 1.2 * i / 79, 0.9, 0.1));
const low = [-0.3, 0.1, 0.25].map(a => hair(a, 0.06, 0.03)), was = low.map(s => [...s.p]), a = await Hs.styled([[...bangs, ...low]], head, {eye, look: {...Hs.STYLE, down: 0, full: 0, wave: [0, 1], lock: 0}});
console.log(JSON.stringify({cut: a.cut, broken: [...bangs, ...low].filter(s => ![...s.p].every(Number.isFinite)).length, high: low.map(s => s.p[1] - eye[1]), moved: Math.max(...low.flatMap((s, i) => [...s.p].map((x, k) => Math.abs(x - was[i][k]))))}));''')
        self.assertEqual(out['cut'], 83, 'they hang in front of the face as the fringe does')
        self.assertLess(max(out['high']), 0.012)
        self.assertEqual([out['broken'], out['moved']], [0, 0], 'nothing would be left of them')

    def test_single_hairs_over_the_forehead_are_left_out_a_fringe_is_not(self):
        out = node(WORN + '''
// from the crown over the front of the head and down in front of the forehead, this far to the side
const fly = x => { const p = []; for (let i = 0; i < 24; i++) { const b = 0.2 + 1.05 * i / 23, r = 0.097; p.push(x * i / 23, 0.6 + Math.cos(b) * r, Math.sin(b) * r); } return {p: new Float32Array(p)}; };
const run = async (n, few) => { const back = [], loose = []; for (let i = 0; i < 200; i++) back.push(hair(1.6 + 3 * i / 199, 0.6, 0.2)); for (let i = 0; i < n; i++) loose.push(fly(-0.04 + 0.08 * i / Math.max(1, n - 1)));
  const o = await Hs.styled([back, loose], head, {eye, few, look: {...Hs.STYLE, full: 0, wave: [0, 1], lock: 0, down: 0, short: 1}}); return [o.few || 0, back.length, loose.length]; };
console.log(JSON.stringify({some: await run(8, 26), off: await run(8, 0), fringe: await run(90, 26)}));''')
        self.assertEqual(out['some'], [8, 200, 0], 'eight single hairs go, the others stay')
        self.assertEqual(out['off'], [0, 200, 8], 'only when asked for: the own cuts are drawn as they are')
        self.assertEqual(out['fringe'], [0, 200, 90], 'more than that is a fringe')

    def test_long_hair_gathers_in_locks_and_swings_as_much_as_the_style_does(self):
        out = node(WORN + '''
const make = () => { const l = []; for (let i = 0; i < 1500; i++) l.push(hair(1.2 + 3.8 * ((i * 0.61803398875) % 1), 0.5 + 0.5 * ((i * 0.7548776662) % 1), 0.3, 40)); return l; };
// how far the hairs near one another end apart, and how much one leaves the straight way
const near = l => { const e = l.map(s => [...s.p.slice(-3)]); let sum = 0; for (let i = 0; i < 300; i++) { let d = 9; for (let k = 0; k < e.length; k++) if (k !== i) d = Math.min(d, Math.hypot(e[i][0] - e[k][0], e[i][1] - e[k][1], e[i][2] - e[k][2])); sum += d; } return sum / 300; };
const sway = l => { let sum = 0; for (const s of l.slice(0, 300)) { let most = 0; const n = s.p.length / 3; for (let k = 20; k < n - 3; k++) { const x = s.p[k * 3] - (s.p[k * 3 - 9] + s.p[k * 3 + 9]) / 2, z = s.p[k * 3 + 2] - (s.p[k * 3 - 7] + s.p[k * 3 + 11]) / 2; most = Math.max(most, Math.hypot(x, z)); } sum += most; } return sum / 300; };
const a = make(), b = make(), c = make(), wavy = Object.keys(Hs.WORN).find(k => Hs.WORN[k].wave?.[0] > 0.008 && !Hs.WORN[k].from), was = near(a);
const A = await Hs.styled([a], head, {eye}), C = await Hs.styled([c], head, {eye, key: wavy}), wide = l => l.reduce((x, s) => x + Math.hypot(s.p.at(-3), s.p.at(-1)), 0) / l.length;
console.log(JSON.stringify({locks: A.locks, was, now: near(a), straight: sway(a), wavy: sway(c), wide: wide(a) - wide(b), piece: [Hs.pieceOf(wavy), Hs.pieceOf('none')]}));''')
        self.assertGreater(out['locks'], 20)
        self.assertLess(out['now'], out['was'], 'hairs of a lock end together')
        self.assertGreater(out['wide'], 0.004, 'it stands off the neck')
        self.assertGreater(out['wavy'], out['straight'] * 2, 'a wavy style waves')
        self.assertLess(out['piece'][0], 0.03, 'and its pieces are short enough to show it')
        self.assertEqual(len(out['piece']), 2)

    def test_tied_back_and_plaited(self):
        out = node(WORN + '''
// hair that lies on the head from the front to a bun behind, and a fringe the game ties back too
const lie = (a, up) => { const p = [], from = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)], to = [0, 0.35, -0.94]; for (let k = 0; k < 20; k++) { const t = k / 19, v = from.map((x, e) => x + (to[e] - x) * t), m = Math.hypot(...v); p.push(...v.map((x, e) => x / m * 0.093 + (e === 1 ? 0.6 : 0))); } return {p: Float32Array.from(p)}; };
const lies = [], over = [], threads = []; for (let i = 0; i < 400; i++) lies.push(lie(-1.4 + 2.8 * ((i * 0.618) % 1), 0.35 + 0.7 * ((i * 0.377) % 1))); for (let i = 0; i < 40; i++) over.push(hair(-0.5 + i / 40, 0.9, 0.14));
for (let i = 0; i < 20; i++) threads.push({...hair(i % 2 ? 0.55 : -0.55, 0.8, 0.28), at: new Uint32Array(24).fill(i)});
const back = Object.keys(Hs.WORN).find(k => Hs.WORN[k].back?.length === 1 && !Hs.WORN[k].side), a = await Hs.styled([over, lies], head, {eye, key: back}), front = Math.max(...over.flatMap(s => rows(s, (x, y, z) => (y < 0.62 ? z : -9))));
const plaited = Object.keys(Hs.WORN).find(k => Hs.WORN[k].braid?.[0] === 0), b = await Hs.styled([threads, lies.map(s => ({p: s.p.slice()}))], head, {eye, key: plaited});
const one = threads.filter(s => s.p[s.p.length - 3] > 0), wide = Math.max(...one.map(s => s.p[90])) - Math.min(...one.map(s => s.p[90]));
console.log(JSON.stringify({a, front, n: threads.length, right: one.length, wide, at: threads.every(s => s.at.length >= s.p.length / 3 && s.at[0] === s.at.at(-1)), whole: threads.every(s => s.p.every(Number.isFinite))}));''')
        self.assertEqual(out['a']['back'], 40)
        self.assertLess(out['front'], 0.02, 'nothing hangs over the forehead')
        self.assertGreater(out['n'], 300, 'two braids of many hairs from twenty loose threads')
        self.assertEqual(out['right'] * 2, out['n'])
        self.assertTrue(0.004 < out['wide'] < 0.02, out['wide'])
        self.assertTrue(out['at'] and out['whole'], 'each has the colour of the thread it came from')


class Muscles(unittest.TestCase):
    def test_the_shoulder_goes_down_with_the_arm(self):
        with Sandbox() as d:
            out = node('''
const THREE = await import('three'), Mu = await import(%s);
// a trunk with a left arm held out to the side; where each bone is, and what it hangs on
const at = {SKEL_Spine5: [0, 0.3, 0], SKEL_Neck0: [0, 0.5, 0], SKEL_L_Clavicle: [0.03, 0.4, 0], BM_L_Clavicle: [0.03, 0.4, 0], SKEL_L_UpperArm: [0.16, 0.38, 0], RB_L_Shoulder01: [0.16, 0.38, 0], RB_L_Shoulder02: [0.25, 0.38, 0], BM_L_DeltoidMid: [0.12, 0.43, 0], BM_L_Armpit: [0.16, 0.31, 0]};
const up = {SKEL_Neck0: 'SKEL_Spine5', SKEL_L_Clavicle: 'SKEL_Spine5', BM_L_Clavicle: 'SKEL_L_Clavicle', SKEL_L_UpperArm: 'SKEL_L_Clavicle', RB_L_Shoulder01: 'SKEL_L_UpperArm', RB_L_Shoulder02: 'SKEL_L_UpperArm', BM_L_DeltoidMid: 'BM_L_Clavicle', BM_L_Armpit: 'BM_L_Clavicle'};
const root = new THREE.Group(), bones = new Map(), own = new Map(); root.position.set(1, 2, 3); root.rotation.y = 0.8;
for (const n of Object.keys(at)) { const b = new THREE.Bone(), p = new THREE.Vector3(...at[n]); b.name = n; if (up[n]) p.sub(new THREE.Vector3(...at[up[n]])); b.position.copy(p); own.set(n, p); (bones.get(up[n]) || root).add(b); bones.set(n, b); }
const set = st => { for (const [n, b] of bones) { const x = st.bones[n]; b.quaternion.fromArray(x?.r || [0, 0, 0, 1]); b.position.copy(own.get(n)); if (x?.t) b.position.add(new THREE.Vector3(...x.t)); } root.updateMatrixWorld(true); };
const inv = () => root.matrixWorld.clone().invert(), place = (n, p = [0, 0, 0]) => new THREE.Vector3(...p).applyMatrix4(bones.get(n).matrixWorld).applyMatrix4(inv());
set({bones: {}}); const rest = new Map([...bones].map(([n, b]) => [n, inv().multiply(b.matrixWorld)]));
const same = Mu.muscled(THREE, {root, bones}, rest, {bones: {}}), still = Object.values(same.bones).every(x => Math.abs(x.r[3]) > 0.9999999 && (!x.t || Math.hypot(...x.t) < 1e-9));
// the arm let down by 60 degrees, and twisted by 30 round its own length
const down = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 3).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 6));
const st = {feet: 'kept', bones: {SKEL_L_UpperArm: {r: down.toArray()}}}; set(st);
const off = () => { const p = place('BM_L_DeltoidMid'), q = place('RB_L_Shoulder02'), tip = place('BM_L_DeltoidMid', [0.13, -0.05, 0]); return tip.sub(p).angleTo(q.sub(p)) * 180 / Math.PI; };
const was = off(), out = Mu.muscled(THREE, {root, bones}, rest, st); set(out);
const twist = n => { const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(inv().multiply(bones.get(n).matrixWorld))); q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 3)); return 2 * Math.atan2(q.x, q.w) * 180 / Math.PI; };
const pit = place('BM_L_Armpit'), joint = place('SKEL_L_UpperArm');
console.log(JSON.stringify({still, was, now: off(), share: Mu.PULL[0][3], arm: twist('SKEL_L_UpperArm'), top: twist('RB_L_Shoulder01'), next: twist('RB_L_Shoulder02'), kept: out.feet, same: out.bones.SKEL_L_UpperArm === st.bones.SKEL_L_UpperArm,
  pit: [pit.x - joint.x, pit.distanceTo(joint)], old: Object.keys(st.bones).length}));''' % url('viewer-muscle.js'), d)
        self.assertTrue(out['still'], 'arms held out as in the files: nothing turns')
        self.assertGreater(out['was'], 15)
        self.assertAlmostEqual(out['now'], out['was'] * (1 - out['share']), delta=0.5, msg='the muscle follows the place it ends on, by its share')
        self.assertAlmostEqual(out['arm'], 30, delta=0.1)
        self.assertAlmostEqual(out['top'], 0, delta=0.1, msg='the arm does not twist at the shoulder')
        self.assertAlmostEqual(out['next'], 10, delta=0.5, msg='but along its length')
        self.assertLess(out['pit'][0], -0.02, 'the fold under the arm goes in with it')
        self.assertAlmostEqual(out['pit'][1], 0.07, delta=1e-4, msg='round the joint')
        self.assertEqual([out['kept'], out['same'], out['old']], ['kept', True, 1], 'the pose given is left as it was')


class Files(unittest.TestCase):
    def test_our_files_keep_the_rules(self):
        for name in OURS:
            src = (WD / name).read_text('utf-8')
            with self.subTest(name):
                self.assertTrue(src.startswith(('// Save Garage - Copyright (C) 2026 NotHGM', '// Vice Versa - GNU GPL v3')))
                self.assertNotRegex(src, r'(?m)^\s*import\s', 'only import() inside functions')
                self.assertNotRegex(src, r'serviceWorker|WebAssembly|\beval\s*\(|new\s+Function\b')
                if name != 'off-page.js': self.assertNotRegex(src, r'\bnew\s+(Shared)?Worker\b')      # (the one place that starts them: our own file, off-page-worker.js)
                self.assertNotIn('\u2014', src)


if __name__ == '__main__':
    unittest.main()

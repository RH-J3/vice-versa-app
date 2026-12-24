# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The hair of the game's people on the 3D stage: put on another's head (viewer-fit.js bend, moveOnto), more of it where a file has
too few hairs or none (thicken, between, fill), where a head's hair ends (viewer-look.js hairline) and what is painted on the skin
under it, and how the lists tell all that (viewer-npc.js withMore). Made-up heads and hair, in Node with the page's own three.js."""
import json
import unittest

from test_wardrobe3d_viewer import NODE, Sandbox, node, url

HEAD = 'const FILES = [%s];' % ', '.join(url(f'viewer-{x}.js') for x in ('fit', 'look', 'hair', 'npc')) + '''
globalThis.window = globalThis; globalThis.location = {href: 'http://127.0.0.1/', origin: 'http://127.0.0.1'};
const THREE = await import('three'), [F, L, H, N] = await Promise.all(FILES.map(f => import(f)));
const UP = 0.7, isSkin = m => m?.name === 'skin';
// a ball for a head, with its picture laid on it as the game's are: the face in the middle, the crown at the upper edge
function ball(r) {
  const n = 120, m = 80, P = [], Q = [], T = [], I = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2 * Math.PI, b = Math.max(0.004, j / m * 0.75) * Math.PI, d = [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)];
    P.push(d[0] * r, UP + d[1] * r, d[2] * r); Q.push(...d); T.push(i / n, b / Math.PI);
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, c = a + n + 1; I.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  const o = new THREE.Mesh(g, {name: 'skin', map: {matrix: new THREE.Matrix3(), matrixAutoUpdate: false}}); o.isSkinnedMesh = true; o.bindMatrix = new THREE.Matrix4();
  const root = new THREE.Group(); root.add(o); return root;
}
const line = L.hairline('lucia'), skinOf = root => F.skinOf(THREE, root, isSkin, {inside: o => L.insideOf(THREE, o, line)});
// points spread evenly over a ball, as directions, and how far inside the hairline each is
const spread = n => Array.from({length: n}, (_, i) => { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.399963, s = Math.sqrt(1 - y * y); return [s * Math.sin(a), y, s * Math.cos(a)]; });
const inside = d => line(0.5 + Math.atan2(d[0], d[2]) / 2 / Math.PI, Math.acos(d[1]) / Math.PI);
// strands from their points
function strands(list, name = 'hair_0') {
  const P = [], I = [];
  for (const s of list) for (let k = 0; k < s.length; k += 3) { if (k) I.push(P.length / 3 - 1, P.length / 3); P.push(s[k], s[k + 1], s[k + 2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const o = new THREE.LineSegments(g, {name: 'x'}); o.name = name; return o;
}
function read(o) {
  const p = o.geometry.getAttribute('position').array, I = H.lineIndex(o), out = [];
  for (let s = 0, now = null; s < I.length; s += 2) { if (!s || I[s] !== I[s - 1]) out.push(now = [p[I[s] * 3], p[I[s] * 3 + 1], p[I[s] * 3 + 2]]); const b = I[s + 1] * 3; now.push(p[b], p[b + 1], p[b + 2]); }
  return out;
}
const long = s => { let l = 0; for (let k = 3; k < s.length; k += 3) l += Math.hypot(s[k] - s[k - 3], s[k + 1] - s[k - 2], s[k + 2] - s[k - 1]); return l; };
const off = s => Math.hypot(s[0], s[1] - UP, s[2]);
// a short hair that stands off the skin; a long one that goes down along it, then hangs
const stub = (d, r, l = 0.012) => { const s = []; for (let k = 0; k < 5; k++) s.push(d[0] * (r + l * k / 4), UP + d[1] * (r + l * k / 4) , d[2] * (r + l * k / 4)); return s; };
function lock(d, r, to = 0.5) {
  const a = Math.atan2(d[0], d[2]), b = Math.acos(d[1]), s = [];
  for (let k = 0; k < 14; k++) { const c = b + (Math.PI * 0.55 - b) * Math.min(1, k / 9), R = r + 0.004 * Math.min(1, k / 3); s.push(Math.sin(a) * Math.sin(c) * R, UP + Math.cos(c) * R - Math.max(0, k - 9) / 4 * (UP - r - to), Math.cos(a) * Math.sin(c) * R); }
  return s;
}
'''


@unittest.skipUnless(NODE, 'Node.js is not installed')
class PeoplesHair(unittest.TestCase):
    def run_js(self, script):
        with Sandbox() as d:
            return node(HEAD + script, d)

    def test_the_hairline_is_where_the_picture_has_it(self):
        out = self.run_js('''
const both = ['lucia', 'jason'].map(L.hairline), root = ball(0.1), i = L.insideOf(THREE, root.children[0], both[0]), p = root.children[0].geometry.getAttribute('position');
let top = -1, chin = -1; for (let k = 0; k < p.count; k++) { if (top < 0 || p.getY(k) > p.getY(top)) top = k; if (chin < 0 || p.getZ(k) > p.getZ(chin)) chin = k; }
// a picture that is laid on turned and shrunk says the same once its transform is undone
const o = ball(0.1).children[0]; o.material.map.matrix.set(0.5, 0, 0.25, 0, 0.5, 0.1, 0, 0, 1); const uv = o.geometry.getAttribute('uv'); for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) - 0.25) / 0.5, (uv.getY(k) - 0.1) / 0.5);
const j = L.insideOf(THREE, o, both[0]); let far = 0; for (let k = 0; k < p.count; k++) far = Math.max(far, Math.abs(i(k) - j(k)));
console.log(JSON.stringify({crown: both.map(f => f(0.5, 0.02)), brow: both.map(f => f(0.5, 0.25)), nape: both.map(f => f(0.02, 0.5)), neck: both.map(f => f(0.02, 0.6)), twins: [[0.3, 0.2], [0.1, 0.4]].map(([u, v]) => both[0](u, v) - both[0](1 - u, v)), top: i(top), chin: i(chin), far, none: L.insideOf(THREE, new THREE.Mesh(o.geometry, {}), both[0])}));''')
        for name in ('crown', 'nape'):
            self.assertTrue(all(x > 0.01 for x in out[name]), (name, out[name]))
        for name in ('brow', 'neck'):
            self.assertTrue(all(x < -0.01 for x in out[name]), (name, out[name]))
        self.assertTrue(all(abs(x) < 1e-9 for x in out['twins']), 'the right half is the left one the other way round')
        self.assertGreater(out['top'], 0.05)
        self.assertLess(out['chin'], -0.05)
        self.assertLess(out['far'], 1e-4)
        self.assertIsNone(out['none'], 'a skin without a picture says nothing')

    def test_hair_from_another_head_stands_on_this_one(self):
        out = self.run_js('''
const from = spread(160).filter(d => d[1] > -0.6), A = Float32Array.from(from.flatMap(d => [d[0] * 0.1, UP + d[1] * 0.1, d[2] * 0.1]));
// a wider and longer head, with a brow that stands out
const grown = d => { const r = 0.1 + 0.006 * Math.abs(d[0]) + 0.008 * Math.max(0, d[1]) + (d[2] > 0.8 ? 0.003 : 0); return [d[0] * r, UP + d[1] * r, d[2] * r]; }, B = Float32Array.from(from.flatMap(grown));
const root = ball(0.1), p = root.children[0].geometry.getAttribute('position'); for (let k = 0; k < p.count; k++) { const d = [p.getX(k) / 0.1, (p.getY(k) - UP) / 0.1, p.getZ(k) / 0.1]; p.setXYZ(k, ...grown(d)); } root.children[0].geometry.computeVertexNormals();
const head = skinOf(root), ds = spread(6000).filter(d => inside(d) > 0.002), beards = spread(3000).filter(d => d[1] < -0.2 && d[2] > 0.4);
const file = new THREE.Group(); file.add(strands(ds.map(d => stub(d, 0.0996))), strands(beards.map(d => stub(d, 0.0996)), 'beard_0'));
const r = await F.moveOnto(THREE, file, {from: A, to: B}, head, H.lineIndex, H.slotOf), hair = read(file.children[0]), beard = read(file.children[1]);
const deep = l => l.map(s => head.at(s[0], s[1], s[2])).filter(Number.isFinite), under = deep([...hair, ...beard]).sort((a, b) => a - b);
const field = F.bend(A, B), D = [0, 0, 0]; let worst = 0; for (let i = 0; i < A.length; i += 3) { field(A[i], A[i + 1], A[i + 2], D); worst = Math.max(worst, Math.hypot(A[i] + D[0] - B[i], A[i + 1] + D[1] - B[i + 1], A[i + 2] + D[2] - B[i + 2])); }
field(0.05, UP - 0.4, 0, D);
console.log(JSON.stringify({worst, below: D, was: ds.length, hair: hair.length, beard: [beards.length, beard.length], low: under[Math.floor(under.length * 0.01)], high: under[Math.floor(under.length * 0.99)], long: [Math.min(...hair.map(long)), Math.max(...hair.map(long))], loose: r.loose, own: F.bend(A, A)(0.05, UP, 0.05, [9, 9, 9]).map(Math.abs)}));''')
        self.assertLess(out['worst'], 1.5e-3, 'each place goes to the same place of the other head')
        self.assertEqual(out['below'], [0, 0, 0], 'the body is the same for everyone: what hangs down on it stays')
        self.assertLess(max(out['own']), 1e-6)
        self.assertGreaterEqual(out['hair'], out['was'])
        self.assertEqual(*out['beard'])
        self.assertGreater(out['low'], -0.0015, 'no root deep under the skin')
        self.assertLess(out['high'], 0.0007, 'and none in the air')
        self.assertGreater(out['long'][0], 0.008)
        self.assertLess(out['long'][1], 0.018)
        self.assertFalse(out['loose'], 'a crop is laid down at once')

    def test_a_crop_with_a_hole_is_filled_and_ends_where_it_did(self):
        out = self.run_js('''
const head = skinOf(ball(0.1)), hole = d => d[1] > 0.93 && d[0] > -0.1, ds = spread(9000).filter(d => inside(d) > 0.003 && !hole(d));
const groups = [ds.map(d => ({at: [0], p: Float32Array.from(stub(d, 0.0996)), r: 0}))], was = groups[0].length, more = await F.thicken(groups, head), fresh = groups[0].slice(was).map(s => s.p);
const dir = p => { const r = off(p); return [p[0] / r, (p[1] - UP) / r, p[2] / r]; };
const bald = [spread(4000).filter(d => d[1] > 0.5 && Math.abs(d[0]) > 0.75).map(d => ({at: [0], p: Float32Array.from(stub(d, 0.0996)), r: 0}))], b0 = bald[0].length; await F.thicken(bald, head);
const locks = [ds.map(d => ({at: [0], p: Float32Array.from(lock(d, 0.0996)), r: 0}))];
console.log(JSON.stringify({was, more, all: groups[0].length, hole: fresh.filter(p => hole(dir(p))).length, brow: fresh.filter(p => inside(dir(p)) < -0.004).length, skin: Math.max(...fresh.map(p => Math.abs(off(p) - 0.0996))), long: [Math.min(...fresh.map(long)), Math.max(...fresh.map(long))], few: [b0, bald[0].length], top: bald[0].slice(b0).filter(s => Math.abs(dir(s.p)[0]) < 0.5).length, locks: await F.thicken(locks, head), none: await F.thicken([ds.slice(0, 200).map(d => ({at: [0], p: Float32Array.from(stub(d, 0.0996)), r: 0}))], head)}));''')
        self.assertEqual(out['all'], out['was'] + out['more'])
        self.assertGreater(out['hole'], 100, 'the hole on top has hair now')
        self.assertEqual(out['brow'], 0, 'none in front of the hairline')
        self.assertLess(out['skin'], 0.0012)
        self.assertGreater(out['long'][0], 0.008)
        self.assertLess(out['long'][1], 0.016)
        self.assertEqual(out['top'], 0, 'who has none on top because the cut is like that stays so')
        self.assertEqual(out['locks'], 0, 'long hair covers the skin')
        self.assertEqual(out['none'], 0, 'a few loose strands are left alone')

    def test_a_bald_crown_under_long_hair_gets_some_of_its_neighbours(self):
        out = self.run_js('''
const head = skinOf(ball(0.1)), hole = d => d[1] > 0.88, ds = spread(6000).filter(d => inside(d) > 0.004 && !hole(d));
const make = () => [ds.map(d => ({at: [0], p: Float32Array.from(lock(d, 0.0996)), r: 0}))], groups = make(), was = groups[0].length;
const before = await F.fill(groups, head, undefined, {test: true}), more = await F.fill(groups, head), after = await F.fill(groups, head, undefined, {test: true}), fresh = groups[0].slice(was).map(s => s.p);
const dir = p => { const r = off(p); return [p[0] / r, (p[1] - UP) / r, p[2] / r]; }, ends = groups[0].slice(0, was).map(s => [...s.p.slice(-3)].map(x => x.toFixed(5)).join());
const whole = [spread(6000).filter(d => inside(d) > 0.004).map(d => ({at: [0], p: Float32Array.from(lock(d, 0.0996)), r: 0}))];
console.log(JSON.stringify({was, more, before: before.gap, after: after.gap, inside: fresh.filter(p => inside(dir(p)) < 0).length, high: fresh.filter(p => dir(p)[1] > 0.8).length / fresh.length, skin: Math.max(...fresh.map(p => Math.abs(off(p) - 0.0996))), ends: fresh.filter(p => ends.includes([...p.slice(-3)].map(x => x.toFixed(5)).join())).length / fresh.length, whole: await F.fill(whole, head), blind: await F.fill(make(), {...head, H: null}),
  bare: ['https://x/hd/wardrobe/lucia/hair/59a05b59_ea1885aab2f4e2a3.glb', '_ea1885aab2f4e2a3', 'https://x/wardrobe/lucia/hair/e5b081a3_d672b6f3e095fb17.glb', '_', '_undefined'].map(F.isBare)}));''')
        self.assertGreater(out['before'], 20, 'square centimetres without hair')
        self.assertGreater(out['more'], 300)
        self.assertLess(out['after'], out['before'] * 0.12)
        self.assertEqual(out['inside'], 0, 'none in front of the hairline')
        self.assertGreater(out['high'], 0.95, 'all on the crown')
        self.assertLess(out['skin'], 0.0012)
        self.assertGreater(out['ends'], 0.99, 'each runs over into the way of one beside it')
        self.assertEqual(out['whole'], 0, 'a full head stays as it is')
        self.assertEqual(out['blind'], 0, 'without the hairline nobody knows where')
        self.assertEqual(out['bare'], [True, True, False, False, False])

    def test_few_long_strands_get_others_between_them(self):
        out = self.run_js('''
const ds = spread(2600).filter(d => inside(d) > 0.004), groups = [ds.map(d => ({at: [0], p: Float32Array.from(lock(d, 0.0996)), r: 0}))], was = groups[0].length, more = await F.between(groups), fresh = groups[0].slice(was).map(s => s.p);
const near = fresh.filter((_, i) => i % 20 === 0).map(p => Math.min(...groups[0].slice(0, was).map(({p: q}) => { let d = 0; for (let k = 0; k < p.length; k += 3) d = Math.max(d, Math.hypot(p[k] - q[k], p[k + 1] - q[k + 1], p[k + 2] - q[k + 2])); return d; })));
console.log(JSON.stringify({was, more, all: groups[0].length, far: Math.max(...near), many: await F.between([Array.from({length: 9000}, (_, i) => ({at: [0], p: Float32Array.from(lock(ds[i % ds.length], 0.0996)), r: 0}))]), short: await F.between([ds.map(d => ({at: [0], p: Float32Array.from(stub(d, 0.0996)), r: 0}))])}));''')
        self.assertGreater(out['more'], out['was'] * 2)
        self.assertEqual(out['all'], out['was'] + out['more'])
        self.assertLess(out['far'], 0.02, 'each goes along with one that was there')
        self.assertEqual([out['many'], out['short']], [0, 0], 'a cut that has enough, and a short one, stay')

    def test_long_hair_is_left_for_the_styling_when_asked(self):
        out = self.run_js('''
const from = spread(160), A = Float32Array.from(from.flatMap(d => [d[0] * 0.1, UP + d[1] * 0.1, d[2] * 0.1])), B = Float32Array.from(from.flatMap(d => [d[0] * 0.106, UP + d[1] * 0.106, d[2] * 0.106])), head = skinOf(ball(0.106));
const ds = spread(4000).filter(d => inside(d) > 0.004), ask = async (make, loose) => { const f = new THREE.Group(); f.add(strands(ds.map(d => make(d, 0.0996)))); const r = await F.moveOnto(THREE, f, {from: A, to: B}, head, H.lineIndex, H.slotOf, undefined, {loose}); return [r.loose, r.in, read(f.children[0]).length > 1000]; };
console.log(JSON.stringify([await ask(lock, true), await ask(lock, false), await ask(stub, true)]));''')
        self.assertEqual([x[0] for x in out], [True, False, False])
        self.assertEqual(out[0][1], 0, 'nothing is laid down yet')
        self.assertTrue(all(x[2] for x in out))

    def test_the_skin_between_somebody_elses_hair(self):
        out = self.run_js('''
const root = ball(0.1), o = root.children[0], n = o.geometry.getAttribute('position').count, p = o.geometry.getAttribute('position');
const shade = opt => { o.geometry.setAttribute('sgscalp', new THREE.BufferAttribute(new Uint8Array(n), 1, true)); L.scalpShade(THREE, root, [{points: ROOTS, scale: 3}], opt); return [...o.geometry.getAttribute('sgscalp').array].map(x => x / 255); };
// hair on both sides of a parting a centimetre and a half wide
const ROOTS = Float32Array.from(spread(30000).filter(d => inside(d) > 0.004 && Math.abs(d[0]) > 0.075).flatMap(d => [d[0] * 0.1, UP + d[1] * 0.1, d[2] * 0.1]));
const fore = new THREE.Vector2(9, 9), own = shade({fore}), other = shade({fore, line}), plain = shade({}), inn = L.insideOf(THREE, o, line);
const pick = (a, f) => { const l = []; for (let i = 0; i < n; i++) { const d = [p.getX(i) / 0.1, (p.getY(i) - UP) / 0.1, p.getZ(i) / 0.1]; if (f(d, inn(i))) l.push(a[i]); } return l.sort((x, y) => x - y); }, mid = l => l[l.length >> 1];
const parting = (d, h) => Math.abs(d[0]) < 0.03 && h > 0.03 && d[1] > 0.5, face = (d, h) => h < -0.03 && d[2] > 0.5, sides = (d, h) => Math.abs(d[0]) > 0.3 && h > 0.02;
// hair that starts three centimetres behind the hairline: a man's stays so, a woman's goes on as down
const BACK = Float32Array.from(spread(30000).filter(d => inside(d) > 0.05).flatMap(d => [d[0] * 0.1, UP + d[1] * 0.1, d[2] * 0.1])), band = (d, h) => h > 0.012 && h < 0.02 && d[2] > 0.3;
const from = opt => { o.geometry.setAttribute('sgscalp', new THREE.BufferAttribute(new Uint8Array(n), 1, true)); L.scalpShade(THREE, root, [{points: BACK, scale: 3}], opt); return [...o.geometry.getAttribute('sgscalp').array].map(x => x / 255); };
// a bald crown, eight centimetres across, with hair all round it
const ROUND = Float32Array.from(spread(30000).filter(d => inside(d) > 0.004 && d[1] < 0.92).flatMap(d => [d[0] * 0.1, UP + d[1] * 0.1, d[2] * 0.1])), crown = () => { o.geometry.setAttribute('sgscalp', new THREE.BufferAttribute(new Uint8Array(n), 1, true)); L.scalpShade(THREE, root, [{points: ROUND, scale: 3}], {fore}); return [...o.geometry.getAttribute('sgscalp').array].map(x => x / 255); };
console.log(JSON.stringify({crown: mid(pick(crown(), d => d[1] > 0.985)), parting: [own, other, plain].map(a => mid(pick(a, parting))), face: [own, other, plain].map(a => Math.max(...pick(a, face))), sides: [own, other, plain].map(a => mid(pick(a, sides))), fore: fore.toArray(), band: [from({fore, line}), from({fore, line, whole: true})].map(a => mid(pick(a, band)))}));''')
        own, other, plain = out['parting']
        self.assertGreater(own, 0.6, 'their own cut: a bare spot no wider than a thumb in the middle of longer hair is a gap in the file')
        self.assertLess(out['crown'], 0.35, 'a bald crown stays bald')
        self.assertGreater(other, 0.6, 'another cut: the picture is wiped, and short hairs make up for it')
        self.assertLess(plain, 0.35)
        self.assertLessEqual(out['face'][0], 0.09, 'near the hair is told in the lowest twelfth, which shades nothing')
        self.assertEqual(out['face'][1:], [0, 0], 'nothing on the face')
        self.assertLess(out['band'][0], 0.1)
        self.assertGreater(out['band'][1], 0.6, 'a woman\'s hair goes all the way to the hairline')
        self.assertTrue(all(x > 0.9 for x in out['sides']), out['sides'])
        u, v = out['fore']
        self.assertTrue(abs(u - 0.5) < 0.12 and 0.12 < v < 0.5, ('the clear skin is taken from the forehead', u, v))

    def test_nothing_from_inside_a_head_comes_through_its_skin(self):
        out = self.run_js('''
// a mouth: teeth, and a gum above them that ends in a rim eight millimetres high
const y = [0, 0.01, 0.03, 0.034, 0.038, 0.042], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(y.flatMap((h, i) => [i % 2 ? 0.02 : -0.02, 0.6 + h, 0.1]), 3)); g.setIndex([0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]);
const skinned = (geo, m) => { const o = new THREE.Mesh(geo, m); o.isSkinnedMesh = true; o.bindMatrix = new THREE.Matrix4().makeTranslation(0, 1, 0); return o; }, M = (name, o = {}) => Object.assign(new THREE.MeshStandardMaterial({side: THREE.DoubleSide}), {name}, o);
const mouth = skinned(g, M('d4/shader00_210fbc6a', {aoMap: {}})), head = skinned(ball(0.1).children[0].geometry, M('ca/shader00_379efcef')), body = skinned(new THREE.BoxGeometry(), M('5e/shader00_210fbc6a')), root = new THREE.Group(); root.add(mouth, head, body);
const was = [...g.getAttribute('position').array], n = L.closeFace(THREE, root), now = [...g.getAttribute('position').array], again = L.closeFace(THREE, root);
console.log(JSON.stringify({n, again, still: [...g.getAttribute('position').array].every((x, i) => x === now[i]), same: was.slice(0, 9).every((x, i) => x === now[i]), top: [Math.max(...was.filter((_, i) => i % 3 === 1)), Math.max(...now.filter((_, i) => i % 3 === 1))], z: now[17] - was[17], sides: [mouth, head, body].map(o => o.material.side), shadow: head.material.shadowSide}));''')
        self.assertEqual((out['n'], out['again'], out['still'], out['same']), (2, 0, True, True), 'only the rim moves, and once')
        self.assertAlmostEqual(out['top'][0] - out['top'][1], 0.0064, 4)
        self.assertLess(out['z'], -0.003)
        self.assertEqual(out['sides'], [2, 0, 2], 'a head is drawn from outside only')
        self.assertEqual(out['shadow'], 2)

    def test_what_the_list_tells_goes_on_to_the_stage(self):
        marks = self.run_js('''
const base = 'https://x.test/assets3d/', index = N.readIndex({format: N.FORMAT, looks: {lucia: Object.fromEntries(['a', 'b'].map(i => [i, {base: {file: `npc/lucia/${i}.glb`, bytes: 9}, hair: {file: `npc/lucia/${i}_hair.glb`, bytes: 9}}])), jason: {}}}, base);
const cut = 'wardrobe/lucia/hair/59a05b59_ea1885aab2f4e2a3.glb', people = {n0: ['a', 'b', 'b'], n1: ['a', 'b', 'a', 1], n4: ['a', 'b', 'b', 4], n5: ['a', cut, 'a', 5], n8: ['a', 'b', 'b', 8], n12: ['a', 'b', 'a', 12], a: ['a', 'a', 'a', 8]};
const out = N.withMore(index, {format: 'vice-versa-npc/1', people: {lucia: people}}, base).lucia;
console.log(JSON.stringify(Object.fromEntries(Object.keys(people).map(k => { const c = N.charFor({who: 'lucia'}, out[k]); return [k, [!!c.paint, c.hairs.map(h => !!h.full), c.hairs.map(h => h.slot)]]; }))));''')
        self.assertEqual({k: v[0] for k, v in marks.items()}, {'n0': False, 'n1': False, 'n4': True, 'n5': True, 'n8': False, 'n12': True, 'a': False})
        self.assertEqual({k: v[1][0] for k, v in marks.items()}, {'n0': False, 'n1': False, 'n4': False, 'n5': False, 'n8': True, 'n12': True, 'a': True})
        self.assertEqual(marks['n5'][2], ['base-cut', 'base-face'])
        self.assertEqual(marks['a'][2], ['base-hair'])


if __name__ == '__main__':
    unittest.main()

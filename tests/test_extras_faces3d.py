# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""People whom no 3D file has stand in the 3D view as themselves: their own skin and head shape on the body of someone alike
(ui/wardrobe/viewer-face.js, the 6th part of a row in npc-more.json, the source 'skin' of engine/extras_more.py). Made-up shapes and
answers only: no network, no page, no graphics card."""
import json
import re
import struct
import sys
import tempfile
import unittest
import urllib.error
import zlib
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import charlooks as L  # noqa: E402
import extras_more as M  # noqa: E402
import extras_skins as X  # noqa: E402
from test_wardrobe3d_viewer import NODE, Sandbox, node, url  # noqa: E402

ROOT = HERE.parent
MORE = json.loads((ROOT / 'ui' / 'wardrobe' / 'npc-more.json').read_text(encoding='utf-8'))['people']
FACES = json.loads((ROOT / 'extras-tools' / 'people_faces.json').read_text(encoding='utf-8'))

HEADS = '''
globalThis.window = globalThis; globalThis.location = {href: 'http://127.0.0.1/', origin: 'http://127.0.0.1'};
const THREE = await import('three'), F = await import(VIEWER_FACE);
const drawn = [];
globalThis.document = {createElement: () => ({width: 0, height: 0, getContext: () => ({drawImage: (im, x, y, w) => drawn.push([im.name, w])})})};
// a head: an egg open at the bottom, its picture laid round it. shape(p, u, v) says where a point goes; n: how fine; mix: its points in another order
function head(shape = p => p, {n = 40, mix = false, name = 'x_379efcef', pic = 'file', bones = false} = {}) {
  const P = [], UV = [], I = [], w = n + 1, at = Array.from({length: w * w}, (_, i) => i);
  if (mix) for (let i = at.length - 1; i > 0; i--) { const j = (i * 7919) % (i + 1); [at[i], at[j]] = [at[j], at[i]]; }
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
    const u = x / n, v = y / n, a = 2 * Math.PI * u, r = Math.sin(0.12 + 2.5 * v) * 0.08, p = shape([r * Math.sin(a), 1.65 + 0.12 * Math.cos(0.12 + 2.5 * v), r * Math.cos(a)], u, v), i = at[y * w + x];
    P.splice(i * 3, 0); [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]] = p; [UV[i * 2], UV[i * 2 + 1]] = [u, v];
    if (x < n && y < n) { const c = (a, b) => at[(y + b) * w + x + a]; I.push(c(0, 0), c(0, 1), c(1, 0), c(1, 0), c(0, 1), c(1, 1)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  return skinned(g, name, pic, bones);
}
function skinned(g, name, pic, bones = false) {
  const k = g.getAttribute('position').count, tex = new THREE.Texture({name: pic, width: 256, height: 256});
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(k * 4).fill(0), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({length: k}, () => [1, 0, 0, 0]).flat(), 4));
  const o = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({name, map: pic ? tex : null})), b = new THREE.Bone(), root = new THREE.Group();
  b.position.y = 1.6; root.add(b, o); root.updateMatrixWorld(true);
  if (bones) { const s = new THREE.Skeleton([b], [new THREE.Matrix4()]); g.translate(0, -1.6, 0); o.bind(s, new THREE.Matrix4()); } else o.bind(new THREE.Skeleton([b]), new THREE.Matrix4());      // (the library's models hang on their bones)
  return Object.assign(root, {mesh: o});
}
const at = (root, i) => new THREE.Vector3().fromBufferAttribute(root.mesh.geometry.getAttribute('position'), i).toArray();
const far = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), count = r => r.mesh.geometry.getAttribute('position').count;
// a nose 2 cm longer, and a chin that goes 1.5 cm down; both smooth
const own = ([x, y, z], u, v) => { const g = (a, b, s) => Math.exp(-((Math.min(u, 1 - u) - a) ** 2 + (v - b) ** 2) / s); return [x, y - 0.015 * g(0, 0.72, 0.01), z + 0.02 * g(0, 0.5, 0.006)]; };
const other = ([x, y, z], u, v) => [x * (1 + 0.1 * Math.sin(3 * v)), y, z];
const bend = (from, to) => (x, y, z, p) => { p[0] = to[0] - from[0]; p[1] = 0; p[2] = 0; };
const run = async (root, face, files = {}, pics = {}) => { const freed = []; let err = ''; const open = async s => { const f = files[s.url]; if (!f) throw new Error('no ' + s.url); if (f.name === 'AbortError') throw f; return f; };
  try { await F.giveFace(THREE, root, face, {open, picture: async s => { if (!pics[s.url]) throw new Error('no ' + s.url); return pics[s.url]; }, bend, free: r => freed.push(r)}); } catch (e) { err = e.name + ':' + e.message; } return {err, freed: freed.length}; };
const S = {url: 'skin'}, SKIN = {skin: {name: 'theirs', width: 256, height: 256}};
'''.replace('VIEWER_FACE', url('viewer-face.js'))


@unittest.skipUnless(NODE, 'Node.js is not installed')
class OnTheHead(unittest.TestCase):
    def test_the_head_gets_their_shape_and_their_skin(self):
        """From the library's two models (coarser, standing on their bones), and the neck stays on the body."""
        with Sandbox() as d:
            out = node(HEADS + '''
const a = head(), was = Array.from({length: count(a)}, (_, i) => at(a, i)), want = head(own), r = await run(a, {key: 'k', skin: S, to: {url: 'to'}, from: {url: 'from'}},
  {to: head(own, {n: 60, pic: 'plain', bones: true}), from: head(p => p, {n: 60, pic: 'plain', bones: true})}, SKIN);
const off = was.map((_, i) => far(at(a, i), at(want, i))), moved = was.map((p, i) => far(at(a, i), p)), low = was.map((p, i) => (p[1] < 1.56 ? moved[i] : 0));
console.log(JSON.stringify({r, moved: Math.max(...moved), off: Math.max(...off), low: Math.max(...low), drawn, map: a.mesh.material.map.colorSpace, box: a.mesh.geometry.boundingBox}));
''', d)
        self.assertEqual(out['r'], {'err': '', 'freed': 2})
        self.assertGreater(out['moved'], 0.018)                             # the nose
        self.assertLess(out['off'], 0.0035)                                 # everywhere as theirs (the made-up models are coarse)
        self.assertLess(out['low'], 0.003)                                  # and the edge of the neck where the body has it
        self.assertEqual((out['drawn'], out['map'], out['box']), ([['theirs', 1024]], 'srgb', None))

    def test_the_very_head_out_of_another_file(self):
        """The same mesh with its points in another order: matched by their place on the picture."""
        with Sandbox() as d:
            out = node(HEADS + '''
const a = head(other), want = head(own), r = await run(a, {key: 'k', skin: S, head: {url: 'who'}}, {who: head(own, {mix: true})}, SKIN);
const off = Array.from({length: count(a)}, (_, i) => far(at(a, i), at(want, i))), n = 41;
console.log(JSON.stringify({r, top: Math.max(...off.slice(0, 30 * n)), all: Math.max(...off)}));
''', d)
        self.assertEqual(out['r'], {'err': '', 'freed': 1})
        self.assertLess(out['top'], 0.0015)
        self.assertLess(out['all'], 0.012)                                  # (the neck is the body's own)

    def test_what_is_behind_the_lips_goes_with_them(self):
        """The pocket of skin, whatever the plain model says about it, and the teeth; the body, drawn like the teeth, stays."""
        with Sandbox() as d:
            out = node(HEADS + '''
const {tuckIn, read, follow} = F, a = head(), o = a.mesh, A = read(THREE, o), k = A.P.length / 3, D = new Float64Array(k * 3), mine = [];
for (let i = 0; i < k; i++) { const u = A.UV[i * 2], v = A.UV[i * 2 + 1], inside = v > 0.95 && u > 0.12 && u < 0.24; if (inside) mine.push(i); D[i * 3 + 2] = inside ? 0.05 : -0.01; }
const before = mine.map(i => D[i * 3 + 2]); tuckIn(A, D);
const g = (w, y) => new THREE.BoxGeometry(w, w / 2, w / 2, 3, 3, 3).translate(0, y, 0.05), teeth = skinned(g(0.04, 1.62), 'x_210fbc6a', ''), body = skinned(g(0.5, 1.4), 'x_210fbc6a', '');
a.add(teeth, body); const z = r => { let s = 0; for (let i = 0; i < count(r); i++) s += at(r, i)[2]; return s / count(r); }, was = [z(teeth), z(body)];
follow(THREE, a, o, A, D);
console.log(JSON.stringify({n: mine.length, before: Math.min(...before), after: mine.map(i => D[i * 3 + 2]).reduce((x, y) => Math.max(x, Math.abs(y + 0.01)), 0), teeth: z(teeth) - was[0], body: z(body) - was[1]}));
''', d)
        self.assertTrue(out['n'] > 5 and out['before'] > 0.04)
        self.assertLess(out['after'], 0.0005)
        self.assertAlmostEqual(out['teeth'], -0.01, 4)
        self.assertEqual(out['body'], 0)

    def test_what_can_not_be_had(self):
        """A model that doesn't come: the places of the two faces. The picture of the skin: the plain one of their model. Neither: it fails like
        a file that didn't come, and nothing of the head was changed; so does one that was called off."""
        with Sandbox() as d:
            out = node(HEADS + '''
const places = {from: [0], to: [0.01]}, base = () => { const a = head(); return [a, at(a, 5)]; }, D = {}, face = {key: 'k', skin: S, to: {url: 'to'}, from: {url: 'from'}};
{ const [a, p] = base(), r = await run(a, {...face, places}, {}, SKIN); D.places = [r.err, far(at(a, 5), p) < 1e-6 ? 'as it was' : 'moved']; }
{ const [a] = base(); drawn.length = 0; const r = await run(a, face, {to: head(own, {bones: true, pic: 'plain'}), from: head(p => p, {bones: true})}, {}); D.plain = [r.err, drawn[0][0]]; }
{ const [a, p] = base(), r = await run(a, face, {}, SKIN); D.none = [r.err, far(at(a, 5), p), a.mesh.material.map.image.name]; }
{ const [a, p] = base(), e = Object.assign(new Error('off'), {name: 'AbortError'}), r = await run(a, face, {to: e, from: e}, SKIN); D.off = [r.err, far(at(a, 5), p)]; }
{ const [a, p] = base(); drawn.length = 0; const r = await run(a, {key: 'k', skin: S}, {}, SKIN); D.same = [r.err, far(at(a, 5), p), drawn[0][0]]; }
{ const a = head(p => p, {name: 'x_other'}); D.nohead = await F.giveFace(THREE, a, face, {}); }
console.log(JSON.stringify(D));
''', d)
        self.assertEqual(out['places'], ['', 'as it was'])                  # (all of the head takes one step here, and the neck holds it)
        self.assertEqual(out['plain'], ['', 'plain'])
        self.assertEqual(out['none'], ['Error:no to', 0, 'file'])
        self.assertEqual(out['off'], ['AbortError:off', 0])
        self.assertEqual(out['same'], ['', 0, 'theirs'])                    # somebody whose head the file has already
        self.assertIs(out['nohead'], False)

    def test_whose_face_it_is(self):
        """viewer-npc.js faceOf: what a row says, as the files to ask for; nothing for a row it doesn't know."""
        with Sandbox() as d:
            out = node('const {faceOf} = await import(' + url('viewer-npc.js') + ''');
const s = {skin: '0123456789abcdef'}, had = {fay: {base: {web: {url: 'https://a.invalid/fay.glb'}}}}, places = {from: [1], to: [2]};
const f = (x, p) => faceOf(x, 'gus', had, p);
console.log(JSON.stringify([f({...s, to: 'head_mr1_mea_000_m_full', from: 'head_mr1_sas_005_m_full'}, places), f({...s, head: 'fay'}), f(s), f({...s, like: 1}, places),
  [f(null), f(1), f({skin: '../x'}), f({...s, head: 'nobody'}), f({...s, like: 1}), f({...s, to: '../../x', from: 'y'})]]));
''', d)
        lib, skin = '/api/extras/more/file?src=lp&p=', {'url': '/api/extras/more/file?src=skin&p=0123456789abcdef.png', 'size': 0}
        shape = lambda n: {'url': f'{lib}models%2Fped_head%2F{n}.glb', 'size': 0, 'meshopt': True}           # noqa: E731
        self.assertEqual(out[0], {'key': 'gus', 'skin': skin, 'to': shape('head_mr1_mea_000_m_full'), 'from': shape('head_mr1_sas_005_m_full'), 'places': {'from': [1], 'to': [2]}})
        self.assertEqual(out[1], {'key': 'gus', 'skin': skin, 'head': {'url': 'https://a.invalid/fay.glb'}})
        self.assertEqual(out[2], {'key': 'gus', 'skin': skin})
        self.assertEqual(out[3], {'key': 'gus', 'skin': skin, 'places': {'from': [1], 'to': [2]}})
        self.assertEqual(out[4], [None] * 5 + [{'key': 'gus', 'skin': skin}])


class Lists(unittest.TestCase):
    def test_everybody_has_a_skin_that_can_be_had(self):
        rows = {(w, i): r[5] for w, d in MORE.items() for i, r in d.items() if r and len(r) > 5}
        made = {(w, i): v for w, d in FACES['made'].items() for i, v in d.items()}
        self.assertEqual(set(rows), set(made))
        self.assertGreater(len(rows), 175)
        for k, x in rows.items():
            self.assertIn(k, set(L.PRESETS) | set(L.library()))
            self.assertIn(x['skin'], X.AT, k)
            self.assertTrue(('to' in x) == ('from' in x) and set(x) <= {'skin', 'to', 'from', 'head', 'like'}, (k, x))
            for n in ('to', 'from'):
                self.assertRegex(x.get(n, 'x'), r'^[a-z0-9_]{1,80}$')
            v = made[k]
            if 'as' not in v:
                self.assertEqual((MORE[k[0]][k[1]][0], x), (v['lend'], {a: b for a, b in v.items() if a != 'lend'}), k)
        self.assertEqual({x['skin'] for x in rows.values()}, set(X.AT))       # and none is listed that nobody wears
        self.assertFalse(set(FACES['story']) & {i for _, i in rows})          # nobody whose face would give away the story

    def test_where_the_skins_are(self):
        self.assertRegex(X.PACK, r'^https://leonidapedia\.wiki/[\w./-]+\.zip$')
        for name, (first, size, crc) in X.AT.items():
            self.assertRegex(name, r'^[0-9a-f]{16}$')
            self.assertTrue(first > 0 and 500 < size < 8_000_000 and 0 < crc < 1 << 32, name)


class Answer:
    def __init__(self, data, status=206, length=None):
        self.data, self.status, self.headers = data, status, {'Content-Length': str(len(data) if length is None else length)}

    def read(self, n=-1):
        return self.data[:n]

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class OneSkin(unittest.TestCase):
    """extras_more.py: the bytes of one picture out of the collection, and never the whole of it."""
    PNG = b'\x89PNG\r\n\x1a\n' + struct.pack('>I', 7) * 9
    NAME = 'feedfacefeedface'

    def setUp(self):
        self.asked = []
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for p in (mock.patch.object(M, 'folder', lambda: Path(tmp.name)), mock.patch.dict(X.AT, {self.NAME: (4096, len(self.PNG), zlib.crc32(self.PNG))}),
                  mock.patch.dict(M.PATHS, {'skin': re.compile(self.NAME + r'\.png')})):
            p.start()
            self.addCleanup(p.stop)
        self.dir = Path(tmp.name)

    def get(self, answer):
        outer = self

        class Opener:
            def open(self, req, timeout=0):
                outer.asked.append((req.full_url, req.get_header('Range')))
                if isinstance(answer, Exception):
                    raise answer
                return answer
        return M.get('skin', self.NAME + '.png', opener=Opener())

    def test_it_asks_for_those_bytes_and_keeps_them(self):
        self.assertEqual(self.get(Answer(self.PNG)), (self.PNG, 'image/png'))
        self.assertEqual(self.asked, [(X.PACK, 'bytes=4096-%d' % (4095 + len(self.PNG)))])
        self.assertEqual(self.get(Answer(b'')), (self.PNG, 'image/png'))             # kept: nobody is asked again
        self.assertEqual(len(self.asked), 1)

    def test_an_answer_that_is_something_else(self):
        for answer, code in ((Answer(self.PNG, 200), 'too_large'), (Answer(self.PNG, 200, 1_900_000_000), 'too_large'), (Answer(self.PNG[:-1]), 'not_that_picture'),
                             (Answer(self.PNG[:-1] + b'!'), 'not_that_picture'), (Answer(self.PNG + b'!', length=0), 'too_large'), (urllib.error.URLError('down'), 'offline'),
                             (urllib.error.HTTPError(X.PACK, 404, 'gone', {}, None), 'not_found')):
            with self.assertRaises(M.MoreError) as e:
                self.get(answer)
            self.assertEqual(str(e.exception), code)
        self.assertEqual([p for p in self.dir.rglob('*') if p.is_file()], [])       # nothing of it stays

    def test_only_the_listed_ones(self):
        for p in ('ffffffffffffffff.png', '../%s.png' % self.NAME, self.NAME + '.webp', ''):
            with self.assertRaises(M.MoreError):
                M.get('skin', p)


if __name__ == '__main__':
    unittest.main()

# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Clothing and gear in finer kinds (engine/extras_gear.py, ui/wardrobe/kinds.json + kinds.js, ui/art/gear, and the lists of
the Outfit editor in ui/wardrobe/browse-other.js and browse.js): the table is whole and in step, every piece keeps its item
code and gets a kind and a plain name, what must stay out stays out, and every picture is where the table says."""
import json
import pathlib
import re
import struct
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import synth  # noqa: F401  (puts engine on sys.path)

import extras_gear as G
import playerpieces

TABLE = json.loads((ROOT / 'ui/wardrobe/kinds.json').read_text('utf-8'))
ART = ROOT / 'ui/art/gear'
CRUDE = re.compile(r'\b(nude|naked|nipples?|pasties|penis|genital\w*|sex\w*|bondage|thong|whore|slut|bitch|fuck\w*|shit\w*|ass|tits?|boobs?|kid|kids|child\w*|teen\w*|baby)\b', re.I)


def rows(text):
    return [line.split('|') for line in text.strip().split('\n')]


def webp_size(p):
    b = p.read_bytes()
    assert b[:4] == b'RIFF' and b[8:12] == b'WEBP', p
    if b[12:16] == b'VP8X':
        return 1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little')
    if b[12:16] == b'VP8L':
        n = struct.unpack_from('<I', b, 21)[0]
        return (n & 0x3fff) + 1, (n >> 14 & 0x3fff) + 1
    return struct.unpack_from('<HH', b, 26)


def node(js):
    r = subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, text=True, timeout=120)
    if r.returncode:
        raise AssertionError(r.stderr[-1500:])
    return json.loads(r.stdout)


class Table(unittest.TestCase):
    def test_whole_and_in_step(self):
        self.assertEqual(TABLE['format'], 'vice-versa-kinds/1')
        self.assertEqual(TABLE['groups'], [list(g) for g in G.GROUPS], 'python3 extras-tools/gen_gear.py makes kinds.json')
        self.assertEqual([k[:4] for k in TABLE['kinds']], [list(k[:4]) for k in G.KINDS])
        ids = [k[0] for k in G.KINDS]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual({k[1] for k in G.KINDS}, {g[0] for g in G.GROUPS}, 'no empty group, no kind without one')
        self.assertEqual({g[3] for g in G.GROUPS} - set(ids), {''}, 'a group wears a kind it has, hair and others an icon')
        self.assertTrue(set(G.SKIP) >= set(TABLE['skip']))
        for b, i in TABLE['types'].items():
            self.assertEqual(G.kind_of(b), ids[i], b)

    def test_what_no_save_can_wear_yet_is_known(self):
        import wearoutfit
        still, listed = TABLE['still'].split(), {i for ns in TABLE['pieces'].values() for v in ns.values() for i in v.split()}
        self.assertTrue(50 < len(still) < 1000 and set(still) <= listed)
        self.assertEqual([i for i in still if wearoutfit.entry(i) is not None], [], 'python3 extras-tools/gen_gear.py MANIFEST makes it again')

    def test_the_words_a_player_would_type(self):
        for words, kind in (('shoulder holster', 'shoulder-holsters'), ('badge', 'badges'), ('tool belt', 'tool-belts'), ('harness', 'harnesses'),
                            ('bulletproof', 'body-armor'), ('name tag', 'name-tags'), ('suspenders', 'suspenders'), ('cowboy boots', 'cowboy-boots')):
            hit = [k[0] for k in G.KINDS if all(w in (k[2] + ' ' + k[3]).lower() for w in words.split())]
            self.assertIn(kind, hit, words)

    def test_pictures_are_where_the_table_says(self):
        cell, across, size, seen = TABLE['cell'], TABLE['across'], 0, set()
        self.assertEqual(sorted(p.name for p in ART.iterdir()), sorted(f'{i}.webp' for i in range(len(TABLE['sheets']))))
        for i, models in enumerate(TABLE['sheets']):
            f = ART / f'{i}.webp'
            size += f.stat().st_size
            self.assertEqual(webp_size(f), (cell * across, cell * -(-len(models) // across)), f.name)
            self.assertFalse(seen & set(models))
            seen |= set(models)
        self.assertLess(size, 5_000_000)
        self.assertEqual([m for m in seen if G.skipped(m)], [], 'nothing that is kept out has a picture')
        self.assertEqual([k[4][0] for k in TABLE['kinds'] if k[4] and k[4][0] not in seen and TABLE['same'].get(k[4][0]) not in seen], [], 'every kind picture exists')


class Pieces(unittest.TestCase):
    def test_every_item_code_stays(self):
        old, new = rows(playerpieces.ROWS), rows(G.rows())
        self.assertEqual(len(old), len(new))
        for a, b in zip(old, new):
            self.assertEqual((a[:4], a[6], a[8]), (b[:4], b[6], b[8]))
            self.assertEqual(b[7], '' if b[6] in G.NO_3D else a[7])
        self.assertEqual({b[6] for b in new if b[6] in G.NO_3D}, set(G.NO_3D), 'the shapes without a place are known by name')

    def test_every_piece_has_a_kind_and_a_plain_name(self):
        for r in rows(G.rows()):
            s = G.split(r[6])
            if not s or G.skipped(r[6]):
                continue
            self.assertTrue(r[4] and r[4][0] == r[4][0].upper() and '_' not in r[4], r[4])
            self.assertIsNone(CRUDE.search(r[4]), r[4])
            if r[1] != 'body':
                self.assertNotEqual(G.kind_of(s[0]), 'others', r[6])
        names = {}
        for r in rows(G.rows()):
            k = (r[0], r[4], r[5])
            self.assertNotIn(k, names, 'two garments of one character with one name')
            names[k] = r[6]

    def test_the_page_gets_these_names(self):
        app = (ROOT / 'engine/app.py').read_text('utf-8')
        self.assertIn("{'rows': extras_gear.rows()}", app)


class Lists(unittest.TestCase):
    """The NPC clothes list made from the real table, in Node."""

    def test_garments(self):
        js = """
import fs from 'node:fs';
const B = await import(%s), H = await import(%s);
const K = H.tableFrom(JSON.parse(fs.readFileSync(%s, 'utf8')), 'art/'), P = new Map();
for (const l of fs.readFileSync(0, 'utf8').trim().split('\\n')) {
  const [w, group, slot, , noun, num, model, file, ps] = l.split('|');
  for (const p of ps.split(' ')) { const [id, colour, c1] = p.split(':'); P.set(id.slice(0, 8), {who: w === 'L' ? 'lucia' : 'jason', group, slot, noun, num, model, file, colour, c1}); }
}
const out = {};
for (const who of ['lucia', 'jason']) {
  const all = B.extrasFrom(P, who, {}), list = all.map(e => B.placed(e, K, H)), gs = B.garmentsOf(list.filter(Boolean), K, H);
  out[who] = {all: all.length, left: all.filter((e, i) => !list[i]).map(e => e.model), garments: gs.length, pieces: gs.reduce((n, g) => n + g.ps.length, 0),
    noKind: gs.filter(g => !g.kind).length, groups: [...new Set(gs.map(g => g.group))], gear: gs.filter(g => g.group === 'gear').length,
    kinds: [...new Set(gs.map(g => g.kind.id))].length, drawn: gs.filter(g => K.drawing(g.first.model)).length, twice: gs.length - new Set(gs.map(g => g.key)).size,
    order: gs.every((g, i) => !i || gs[i - 1].kind.i <= g.kind.i), names: gs.map(g => g.base)};
}
out.bad = [H.tableFrom(null), H.tableFrom({format: 'x'})];
out.ink = [H.inkOf('000000'), H.inkOf('ffffff'), H.inkOf('nothing')];
out.words = [H.hexOfWords('Combat boots, faded black'), H.hexOfWords('Navy blue'), H.hexOfWords('Wool')];
out.split = [H.split('holstersleg_mr1_002_regular_ws00_full'), H.split('no model')];
const d = K.drawing(K.byId.get('leg-holsters').cover.model); out.drawing = d && /^art\\/\\d+\\.webp$/.test(d.url) && d.x < d.across && d.y < d.down;
process.stdout.write(JSON.stringify(out));
""" % tuple(json.dumps(x) for x in ((ROOT / 'ui/wardrobe/browse-other.js').as_uri(), (ROOT / 'ui/wardrobe/kinds.js').as_uri(), str(ROOT / 'ui/wardrobe/kinds.json')))
        r = subprocess.run(['node', '--input-type=module', '-e', js], input=G.rows(), capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        got = json.loads(r.stdout)
        for who in ('lucia', 'jason'):
            g = got[who]
            self.assertGreater(g['all'], 8000)
            self.assertEqual(g['pieces'] + len(g['left']), g['all'], 'every piece is in one garment, or kept out')
            self.assertEqual((g['noKind'], g['twice'], g['order']), (0, 0, True))
            self.assertGreater(g['gear'], 40)
            self.assertGreater(g['kinds'], 110)
            self.assertGreater(g['drawn'], g['garments'] * .95)
            self.assertEqual([m for m in g['left'] if not G.skipped(m) and G.split(m) and not re.match(r'(head|hand|feet|foot|teeth|eyes?|torso|body)', G.split(m)[0])], [])
            self.assertEqual([n for n in g['names'] if CRUDE.search(n) or re.fullmatch(r'[0-9a-f]{8}', n)], [])
        self.assertEqual(got['bad'], [None, None])
        self.assertNotEqual(got['ink'][0], '#000000', 'a black piece keeps its folds')
        self.assertEqual(got['ink'][1], '#ffffff')
        self.assertTrue(got['words'][0] and got['words'][1] and not got['words'][2])
        self.assertEqual(got['split'], [{'type': 'holstersleg', 'body': 'mr1', 'num': '002', 'stem': 'holstersleg_002'}, None])
        self.assertTrue(got['drawing'])

    def test_a_shape_on_wrong_bones_takes_the_grip_of_the_skin(self):
        """A made-up strap over a made-up body: its points hang on a foot, after that on the chest under them."""
        js = """
import * as T from %s;
import {regrip} from %s;
const bone = (n, x, y) => { const b = new T.Bone(); b.name = n; b.position.set(x, y, 0); return b; };
const mesh = (pts, on, shift) => {
  const root = new T.Group(), bones = [bone('SKEL_Spine3', 0, 1.3 - shift), bone('SKEL_L_Foot', 0, 0.1 - shift)]; bones.forEach(b => root.add(b)); root.updateMatrixWorld(true);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pts.flatMap(p => [p[0], p[1] - shift, p[2]])), 3));
  g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(pts.flatMap(p => [on(p), 0, 0, 0])), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(new Float32Array(pts.flatMap(() => [1, 0, 0, 0])), 4));
  const m = new T.SkinnedMesh(g, new T.MeshBasicMaterial()); root.add(m); m.bind(new T.Skeleton(bones), new T.Matrix4()); return [root, m];
};
const skin = []; for (let i = 0; i < 2000; i++) skin.push([Math.sin(i) * .2, (i %% 200) / 100, Math.cos(i) * .1]);
const [body] = mesh(skin, p => (p[1] > .6 ? 0 : 1), 0), strap = [[0, 1.35, .12], [.05, 1.3, .12], [.1, 1.25, .12], [.12, 1.2, .1]];
const lib = n => '/api/extras/more/file?src=lp&p=' + encodeURIComponent('models/clothing/' + n + '.glb');
const [a, m] = mesh(strap, () => 1, 1.3), did = regrip(T, a, body, lib('holstersshoulderpolice_fr1_000_regular_ws01_full'));
const [b, k] = mesh(strap, () => 1, 1.3), left = regrip(T, b, body, lib('badgepolicegeneric_fr1_000_regular_ws00_full'));
m.skeleton.update(); const v = new T.Vector3().fromBufferAttribute(m.geometry.attributes.position, 0); m.applyBoneTransform(0, v);
process.stdout.write(JSON.stringify({did, left, on: m.skeleton.bones.map(x => x.name), was: k.skeleton.bones.length, at: v.toArray().map(x => +x.toFixed(3))}));
""" % (json.dumps((ROOT / 'ui/vendor/three/build/three.module.min.js').as_uri()), json.dumps((ROOT / 'ui/wardrobe/regrip.js').as_uri()))
        got = node(js)
        self.assertEqual((got['did'], got['left'], got['on'], got['was']), (True, False, ['SKEL_Spine3'], 2))
        self.assertEqual(got['at'], [0, 1.35, 0.12], 'it stands where the body has that place')

    def test_wardrobe_row(self):
        js, css = ((ROOT / 'ui/wardrobe' / f).read_text('utf-8') for f in ('browse.js', 'browse.css'))
        self.assertIn('data-wdx-fines', js)
        self.assertIn("import('./kinds.js'", js)
        self.assertIn('.wdx .wdx-br-ink', css)
        self.assertNotRegex(css, r'\.wdx-br-subs \.wdx-br-chip \{[^}]*background: transparent', 'a picked kind keeps its light face')

    def test_the_panel_dresses_who_the_page_dresses(self):
        js, css = ((ROOT / 'ui/wardrobe' / f).read_text('utf-8') for f in ('browse-other.js', 'browse-other.css'))
        self.assertRegex(js, r'const curWho = \(\) => ctx\.store\?\.get\?\.\(\)\?\.who \|\|', "the editor's own Lucia and Jason buttons first")
        self.assertNotRegex(js, r'data-wdx-who="|dataset\.wdxWho\b', "a tile is not the shell's character button")
        self.assertRegex(js, r"const tr = [^\n]*ctx\.t\(s, \.\.\.a\) : s\)\.replace\(", 'numbers and names filled in where the page leaves them open')
        self.assertIn('.w3e-npc-root > .wdx-oc', css)

    def test_nothing_is_put_together_from_other_sites(self):
        for f in ('browse-other.js', 'browse.js', 'kinds.js', 'kinds.json'):
            self.assertNotRegex((ROOT / 'ui/wardrobe' / f).read_text('utf-8'), r'https?://(?!savegarage\.dev)', f)


if __name__ == '__main__':
    unittest.main()

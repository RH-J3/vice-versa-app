# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The Tattoos page's wall (ui/extras-tattoos.js, ui/wardrobe/tattoos.json, ui/art/tattoo): every design the parlours sell
is in the list with a part of the body, a price and its parlour, every picture it names is there and is a small picture
with a clear background, nothing shows bare skin, and the page picks, filters and sorts as it says."""
import json
import re
import shutil
import subprocess
import sys
import unittest
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import garmentfamilies as GF  # noqa: E402
import npctattoos as NT  # noqa: E402
import tattoodata as TD  # noqa: E402

LIST = ROOT / 'ui' / 'wardrobe' / 'tattoos.json'
ART = ROOT / 'ui' / 'art' / 'tattoo'
JS = ROOT / 'ui' / 'extras-tattoos.js'
BLACK, NAME_ONLY, IN_COLOUR = 1, 2, 4


def size(data):
    """(width, height, alpha) of a webp."""
    if data[:4] != b'RIFF' or data[8:12] != b'WEBP':
        raise ValueError('not a webp')
    if data[12:16] == b'VP8X':
        return 1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little'), bool(data[20] & 16)
    if data[12:16] == b'VP8L':
        n = int.from_bytes(data[21:25], 'little')
        return 1 + (n & 0x3fff), 1 + (n >> 14 & 0x3fff), bool(n >> 28 & 1)
    raise ValueError('no clear background')


class List(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads(LIST.read_text(encoding='utf-8'))

    def test_every_design(self):
        d = self.doc
        self.assertEqual(d['format'], 'vice-versa-tattoos/1')
        self.assertEqual(set(d['items']), set(TD.TATTOOS))                          # the parlours' designs, no more and no less
        self.assertEqual((len(d['areas']), len(d['parlours'])), (11, 11))
        for i, (area, price, shop, art, flags) in d['items'].items():
            self.assertIn(area, range(11), i)
            self.assertTrue(25 <= price <= 20000, i)
            self.assertIn(shop, range(-1, 11), i)
            self.assertTrue(art == 0 or re.fullmatch('[0-9a-f]{16}', art), i)
            self.assertIn(flags, range(8), i)
            if flags & NAME_ONLY:
                self.assertEqual(art, 0, i)
            if flags & (BLACK | IN_COLOUR):
                self.assertTrue(art, i)

    def test_parlours(self):
        """Each parlour sells its own designs to both of them: fifteen or so, and the largest one more."""
        for who in ('lucia', 'jason'):
            n = Counter(r[2] for i, r in self.doc['items'].items() if TD.TATTOOS[i][0] == who)
            self.assertEqual(set(n), set(range(-1, 11)))
            self.assertTrue(all(14 <= n[s] <= 28 for s in range(11)), n)

    def test_names(self):
        """Designs the game's English text leaves without a name have one here, the other languages where they differ."""
        self.assertEqual(set(self.doc['names']), {i for i, v in TD.TATTOOS.items() if not v[1]})
        for i, n in self.doc['names'].items():
            self.assertTrue(n['en'].strip(), i)
            self.assertNotIn("'", ''.join(n.values()), i)

    def test_colour_kinds(self):
        """The colored kind shows its design in black, and says so; no other kind does."""
        for i, r in self.doc['items'].items():
            style = TD.TATTOOS[i][2]
            if r[4] & BLACK:
                self.assertEqual(TD.STYLES[style], 'Colored', i)
            elif r[3] and style is not None:
                self.assertNotEqual(TD.STYLES[style], 'Colored', i)

    def test_pictures(self):
        named = {r[3] for r in self.doc['items'].values() if r[3]}
        files = {p.stem: p for p in ART.glob('*.webp')}
        self.assertEqual(set(files), named)                                         # none missing, none left over
        self.assertEqual({p.suffix for p in ART.iterdir()}, {'.webp'})
        total = 0
        for k, p in files.items():
            b = p.read_bytes()
            total += len(b)
            w, h, clear = size(b)
            self.assertTrue(clear, k)
            self.assertLessEqual(max(w, h), 640, k)
            self.assertGreaterEqual(max(w, h), 200, k)
        self.assertLess(total, 14_000_000)
        with_art = sum(1 for r in self.doc['items'].values() if r[3])
        self.assertGreaterEqual(with_art, 720)

    def test_tool(self):
        """The tool's list of parts is the file's."""
        src = (ROOT / 'extras-tools' / 'gen_tattoos.py').read_text(encoding='utf-8')
        areas = re.search(r"AREAS = \((.*?)\)\n", src, re.S)[1]
        self.assertEqual(re.findall(r"'([^']+)'", areas), self.doc['areas'])


RUN = r'''
const [, items, js, npc] = process.argv, fs = require('fs'), doc = JSON.parse(fs.readFileSync(items, 'utf8')), on = {}, S = {wd: {}}, toasts = [];
let drawn = 0;
const all = k => e => { for (const f of heard[k] || []) f(e); }, heard = {};
Object.assign(on, {click: all('click'), change: all('change')});
globalThis.document = {addEventListener: (k, f) => { (heard[k] ||= []).push(f); }, querySelector: () => null};
globalThis.fetch = async () => ({ok: true, json: async () => doc});
globalThis.SGExtrasHost = {S, T: x => x, esc: x => String(x).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), ic: n => `<svg data-i="${n}"></svg>`, nf: new Intl.NumberFormat('en-US'), toast: t => toasts.push(t), ttDraw: () => { drawn++; }};
require(js);
const X = globalThis.SGExtrasTattoos, rows = Object.entries(doc.items);
const at = (part, n = 1) => rows.filter(([, r]) => doc.areas[r[0]] === part).slice(0, n).map(([id]) => id);
const [back] = at('Back'), arms = at('Right Arm', 3), [front] = at('Front Legs');
const offer = [{id: back, name: 'Eagle <b>', style: 'Shaded', way: 'game'}, {id: arms[0], name: 'Rose', style: null, way: 'other'}, {id: arms[1], name: 'Anchor', style: 'Outline', way: 'other'},
  {id: arms[2], name: 'Half', style: null, way: 'other'}, {id: front, name: 'Both', style: null, way: 'other'}];
const st = {[arms[0]]: {h: {owned: true, worn: true}, p: null, show: {owned: true, worn: true}}, [arms[1]]: {h: {owned: false, worn: false}, p: {op: 'add'}, show: {owned: true, worn: true}},
  [arms[2]]: {h: {owned: true, worn: false}, p: null, show: {owned: true, worn: false}}};
const none = {h: {owned: false, worn: false}, p: null, show: {owned: false, worn: false}};
const wall = (o = {}) => X.wall({who: 'lucia', W: S.wd, list: offer, all: offer, state: id => st[id] || none, name: o => o.name, exp: true, page: 120, lang: 'en', ...o});
const cards = h => [...h.matchAll(/<li class="ttw-card ([^"]*)" data-key="tt-([0-9a-f]{8})"/g)].map(m => [m[2], m[1].trim()]);
(async () => {
  const first = wall(); await new Promise(r => setTimeout(r, 5));
  const all = wall(), out = {first: cards(first).length, drawn, ids: {back, arms, front}, all: cards(all), html: all};
  out.locked = cards(wall({exp: false}));
  const tap = k => on.click({target: {closest: q => (q === '[data-ttw-part]' ? {dataset: {ttwPart: k}, closest: () => null} : null)}});
  tap('armR'); out.arm = cards(wall()); out.armHtml = wall(); tap('legL'); out.legL = cards(wall()); tap('legR'); out.legR = cards(wall()); tap('');
  const pick = (k, v) => on.change({target: {closest: () => ({dataset: {ttwF: k}, value: v})}});
  pick('ttSort', 'low'); out.low = cards(wall()).map(([id]) => doc.items[id][1]); pick('ttSort', 'high'); out.high = cards(wall()).map(([id]) => doc.items[id][1]); pick('ttSort', '');
  pick('ttInk', 'colour'); out.colour = cards(wall()).map(([id]) => doc.items[id][4]); pick('ttInk', 'black'); out.black = cards(wall()).map(([id]) => doc.items[id][4]); pick('ttInk', '');
  pick('ttShop', '-'); out.std = cards(wall()).map(([id]) => doc.items[id][2]); pick('ttShop', ''); out.left = Object.keys(S.wd);
  on.click({target: {closest: q => (q === '.ttw-card.is-locked' ? {} : null)}}); out.toasts = toasts;
  out.words = X.words(back, 'en'); out.jason = wall({who: 'jason'}).includes('Tattoos on Jason');
  st[front] = {h: {owned: false, worn: true}, p: null, show: {owned: false, worn: true}};
  const does = (h, id) => [...h.matchAll(new RegExp(`data-tt="lucia:${id}" data-tt-mark="(\\w+)"[^>]*><span>([^<]*)</span>`, 'g'))].map(m => [m[1], m[2]]), last = wall();
  out.does = [arms[2], front, arms[0], arms[1], back].map(id => does(last, id));
  const lit = p => X.placeFigure('jason', p), side = p => +(/class="d" cx="(\d+)"/.exec(lit(p)) || [0, 100])[1] - 100;
  out.unlit = JSON.parse(npc).filter(p => !/class="z (on|lit)"/.test(lit(p)));
  out.sides = [side('Left Hand') > 40, side('Right Hand') < -40, side('Chest (left)') > 5, side('Upper Back (left)') < -5, side('Back of Right Calf') > 5, side('Front of Neck') === 0, lit('Upper Back (left)').includes('is-back'), lit('Left Hand').includes('is-front')]; out.unknown = X.placeFigure('jason', null).includes('is-none');
  console.log(JSON.stringify(out));
})();'''


@unittest.skipUnless(shutil.which('node'), 'needs Node')
class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        places = sorted({t['place'] for cs in NT.read().values() for c in cs for t in c['tattoos'] if t['place']})
        r = subprocess.run(['node', '-e', RUN, str(LIST), str(JS), json.dumps(places)], capture_output=True, text=True, encoding='utf-8', timeout=60)
        if r.returncode:
            raise AssertionError(r.stderr[-3000:])
        cls.m = json.loads(r.stdout)

    def test_cards(self):
        m, ids = self.m, self.m['ids']
        state = dict(m['all'])
        self.assertEqual((m['first'], m['drawn']), (0, 1))                          # drawn once more when the list has come
        self.assertEqual(len(state), 5)
        self.assertEqual([state[i] for i in ids['arms']], ['is-has', 'is-add', 'is-half'])
        self.assertNotIn('<b>', re.search(r'data-no-i18n>(Eagle.*?)</b>', m['html'])[1])      # a name is text
        for i in state:
            self.assertIn(f'data-tt="lucia:{i}" data-tt-mark="worn"', m['html'])    # the page's own switch
        self.assertEqual(m['html'].count('data-tt-mark="owned"'), 1)                # both switches only where they differ
        self.assertEqual(m['does'], [[['owned', 'Remove'], ['worn', 'Show on body']], [['owned', 'Mark as owned'], ['worn', 'Remove']],
                                     [['worn', 'Remove']], [['worn', 'Undo']], [['worn', 'Add']]])             # what a tap on each of them does

    def test_locked(self):
        """Without Experimental options only a design seen in a game save can be added, and a pick taken back."""
        state = dict(self.m['locked'])
        ids = self.m['ids']
        self.assertNotIn('is-locked', state[ids['back']])
        self.assertNotIn('is-locked', state[ids['arms'][1]])
        for i in (ids['arms'][0], ids['arms'][2], ids['front']):
            self.assertIn('is-locked', state[i])
        self.assertEqual(len(self.m['toasts']), 1)

    def test_places_and_filters(self):
        m, ids = self.m, self.m['ids']
        self.assertEqual({i for i, _ in m['arm']}, set(ids['arms']))
        self.assertEqual([i for i, _ in m['legL']], [ids['front']])                 # both legs: under either leg
        self.assertEqual([i for i, _ in m['legR']], [ids['front']])
        self.assertIn('class="z on"', m['armHtml'])
        self.assertEqual(m['low'], sorted(m['low']))
        self.assertEqual(m['high'], sorted(m['high'], reverse=True))
        self.assertTrue(all(f & (BLACK | IN_COLOUR) for f in m['colour']))
        self.assertFalse(any(f & (BLACK | IN_COLOUR) for f in m['black']))
        self.assertEqual(len(m['colour']) + len(m['black']), 5)
        self.assertTrue(all(s == -1 for s in m['std']))
        self.assertEqual(m['left'], [])                                             # a filter set back leaves nothing behind
        self.assertIn('The back', m['words'])
        self.assertTrue(m['jason'])

    def test_small_bodies(self):
        self.assertEqual(self.m['unlit'], [])                                       # every place name lights a part of the body
        self.assertTrue(self.m['unknown'])
        self.assertEqual(self.m['sides'], [True] * 8)                               # the body's own left and right, front and back

    def test_body_in_3d(self):
        """The 3D body only comes where the page's 3D and the drawing on the skin are there; the wall is whole without it.
        On it both are dressed, in two pieces of their own from the game."""
        self.assertNotIn('ttw-live', self.m['html'])
        self.assertNotIn('has-live', self.m['html'])
        self.assertNotIn('data-ttw-3d', self.m['html'])
        js = JS.read_text(encoding='utf-8')
        wear = dict(re.findall(r"(lucia|jason): \['([0-9a-f]{8}', '[0-9a-f]{8})'\]", js.split('const WEAR =')[1].split('\n')[0]))
        for who, sign in (('lucia', 'L:'), ('jason', 'J:')):
            top, legs = (GF.VARIANTS[i] for i in wear[who].split("', '"))
            self.assertTrue(top[0].startswith(sign + 'tanktop'), top)
            self.assertRegex(legs[0], sign + '(shorts|basebottomssports)')
            self.assertEqual((top[5], legs[5]), ('white', 'white'))                 # ink shows on white: what is under them is drawn on them

    def test_hooked_in(self):
        app, page = ((ROOT / 'ui' / f).read_text(encoding='utf-8') for f in ('app.js', 'index.html'))
        self.assertIn('SGExtrasTattoos?.wall({', app)
        self.assertIn('SGExtrasTattoos?.keep(main, morph)', app)
        self.assertNotIn('so the list is by name', app)
        self.assertIn('src="extras-tattoos.js"', page)
        self.assertIn('href="extras-tattoos.css"', page)
        self.assertIn('html:has(.ttw) { overflow-anchor: none; }', (ROOT / 'ui' / 'extras-tattoos.css').read_text(encoding='utf-8'))      # a pick leaves the page where it is
        self.assertLess(page.index('extras-tattoos.js'), page.index('extras-npctattoos.js'))


if __name__ == '__main__':
    unittest.main()

# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Tattoos from other characters (engine/npctattoos.py, ui/extras-npctattoos.js): the list is the game's own tattoos of
each body, every one can be written with its drawing data, and a whole character's set goes into a synthetic save and
comes out again with nothing else of the save changed."""
import json
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import charlooks as L  # noqa: E402
import charlookshash as AH  # noqa: E402
import npctattoolist as NL  # noqa: E402
import npctattooplaces as NP  # noqa: E402
import npctattoos as NT  # noqa: E402
import test_anyhash_162 as TA  # noqa: E402
import test_mandysave_157 as MS  # noqa: E402

# a sample of the community's list of tattoos by character, read from the game's files (character -> its tattoos)
KNOWN = {
    'EJ Billysgang': {'56ce7d69', 'd160f00b', '7f5866cf'}, 'Beau Carson': {'e45f5bef', 'e3595e18', 'd4811d52', 'c7bee4c9', '49d00bd2', 'a0ea92c7', '6992a24d'},
    'Raymond': {'c2036540', 'ddf62a95', '049183a7', '89e235c7', '225c0cbf', 'b9218346', '5e802294', '598b2a1e'},
    'Terro': {'5c07435b', 'bb40078f', '17ff97ed', 'e2ce4b7d', 'a137f2b7', 'f5470151'}, 'Boobie': {'574b2fce'},
    'Wax': {'017c0858', 'a1313d0b'}, 'Mario the Dancer': {'795e985b', '40d88de0', 'b30c59e8', '12d66fe7', 'b49fea8a', '969de4d0', '55afd512'}}


class List(unittest.TestCase):
    def setUp(self):
        self.by = {w: {c['name']: c for c in cs} for w, cs in NT.read().items()}

    def test_the_known_sets(self):
        for name, kits in KNOWN.items():
            self.assertEqual({t['hash'] for t in self.by['jason'][name]['tattoos']}, kits, name)
        for name in ('Mandy', 'Vicki', 'Zaria Luckett', 'Rosebud', 'Viper'):
            self.assertIn(name, self.by['lucia'])
            self.assertNotIn(name, self.by['jason'])

    def test_each_can_be_written_on_that_body_with_its_drawing_data(self):
        seen = set()
        for who, cs in self.by.items():
            self.assertGreaterEqual(len(cs), 15, who)
            for c in cs.values():
                hs = [t['hash'] for t in c['tattoos']]
                self.assertEqual(len(hs), len(set(hs)), c['name'])
                self.assertLessEqual(len(hs), AH.MAX)
                for h in hs:
                    r = AH.check(who, 'overlay', h)
                    self.assertEqual((r['verdict'], r['cache']), ('ok', True), h)
                    seen.add(h)
        self.assertEqual(seen, {k for k, r in L.ROLES.items() if r == 'decal'})     # none left out

    def test_places(self):
        self.assertEqual(NT.place('574b2fce'), ('766ef65a', 'Back & Backs of Arms'))
        self.assertEqual(NT.place('e3595e18')[1], 'Lower Belly')
        self.assertEqual(NT.place('d160f00b'), ('089b9d09', 'Right Arm Sleeve'))    # empty in its drawing data
        self.assertEqual(NT.place('6c0ef778')[1], 'Right Shoulder')                  # from the second list of place names
        self.assertIsNone(NT.place('deb5f3ed')[1])                                  # nobody has read this one: not guessed
        self.assertLessEqual(sum(not t['place'] for k in {t['hash']: t for w in NT.read().values() for c in w for t in c['tattoos']}.values() for t in [k]), 22)
        for k in NT.CATEGORY:
            self.assertIn((AH.where_of(k) or {}).get('category'), (None, '00000000'), k)


class Full(unittest.TestCase):
    """Every tattoo of the drawing data that no parlour sells, by place (engine/npctattoolist.py)."""
    def setUp(self):
        self.all = NL.read()

    def test_each_is_a_tattoo_that_can_be_written_on_that_body(self):
        for who, least in (('jason', 1450), ('lucia', 1400)):
            hs = [h for d in self.all[who] for h in (d['hash'], *(m[1] for m in d['more']))]
            self.assertGreaterEqual(len(self.all[who]), least)
            self.assertEqual(len(hs), len(set(hs)))
            for h in hs:
                self.assertIn(h, NL.tagged())
                self.assertEqual(AH.verdict(who, 'overlay', h)[0], 'ok', h)

    def test_the_ones_with_a_known_wearer_are_in_it(self):
        for who, cs in NT.read().items():
            design = {h: d for d in self.all[who] for h in (d['hash'], *(m[1] for m in d['more']))}
            for c in cs:
                for t in c['tattoos']:
                    d = design.get(t['hash'])
                    if d and t['place']:
                        self.assertEqual(self.all['places'][d['at']], t['place'], t['hash'])
                    if d:
                        self.assertIn(c['name'], d['who'])

    def test_places_and_numbers(self):
        seen = {}
        for who in ('lucia', 'jason'):
            for d in self.all[who]:
                self.assertLess(d['at'], len(self.all['places']))
                self.assertTrue(d['cat'])
                name = (d['at'], d['n'])
                a = NL.tagged()[d['hash']][0]
                self.assertEqual(seen.setdefault(name, a), a, name)                 # one name, one design, on both bodies
            self.assertEqual(len({(d['at'], d['n']) for d in self.all[who]}), len(self.all[who]))
            self.assertLess(sum(d['at'] < 0 for d in self.all[who]), 50)
        for cat, s in NP.BY_CATEGORY.items():
            self.assertRegex(cat + s, r'^([0-9a-f]{8})+$')
            for i in range(0, len(s), 8):
                self.assertIn((AH.where_of(s[i:i + 8]) or {}).get('category'), (None, '00000000'))

    def test_versions_are_one_design(self):
        for d in self.all['jason']:
            a = NL.tagged()[d['hash']]
            for n, h in d['more']:
                b = NL.tagged()[h]
                self.assertEqual((a[0], ' / '.join(map(str, b[1]))), (b[0], n))
                self.assertNotEqual(max(b[1]), 0)

    def test_new_ones_in_and_out_of_a_save(self):
        b = MS.save()
        for who in ('jason', 'lucia'):
            hs, cats = [], set()
            for d in self.all[who]:                                                 # one in each place, none with a known wearer
                if not d['who'] and d['cat'] not in cats and len(hs) < AH.MAX:
                    cats.add(d['cat'])
                    hs.append(d['more'][-1][1] if d['more'] else d['hash'])
            out, log = TA.custom(b, who, None, *[{'part': 'overlay', 'hash': h} for h in hs])
            self.assertEqual(len(log[0]['custom']), AH.MAX)
            self.assertTrue(all(x['cache'] and not x['anyway'] for x in log[0]['custom']))
            self.assertEqual(TA.strip(out, who), TA.strip(b, who))
            drawn = TA.cache(out, who)
            for h in hs:
                self.assertEqual(drawn[h], L.CUSTOM_CACHE[h], h)


class Write(unittest.TestCase):
    def test_a_whole_set_in_and_out(self):
        b = MS.save()
        for who, name in (('jason', 'Beau Carson'), ('lucia', 'Zaria Luckett'), ('lucia', 'Mandy')):
            with self.subTest(name):
                hs = [t['hash'] for c in NT.read()[who] if c['name'] == name for t in c['tattoos']]
                out, log = TA.custom(b, who, None, *[{'part': 'overlay', 'hash': h} for h in hs])
                self.assertEqual({x['hash'] for x in log[0]['custom']}, set(hs))
                self.assertTrue(all(x['cache'] and not x['anyway'] for x in log[0]['custom']))
                self.assertNotIn('noDrawing', log[0])
                self.assertEqual(TA.strip(out, who), TA.strip(b, who))              # nothing else of the section
                drawn = TA.cache(out, who)
                for h in hs:
                    self.assertEqual(drawn[h], L.CUSTOM_CACHE[h], h)                 # the game's drawing data, as it is
                heads = [int(x, 16) for x in log[0]['records']]
                self.assertTrue(heads)
                for slot in heads:                                                  # added: what was there stays, in order
                    was, now = TA.kits(b, slot, who), TA.kits(out, slot, who)
                    self.assertEqual([k for k in now if k not in hs], [k for k in was if k not in hs])
                    self.assertLessEqual(set(hs), set(now))

    def test_the_most_in_one_edit(self):
        hs = list(dict.fromkeys(t['hash'] for c in NT.read()['jason'] for t in c['tattoos']))[:AH.MAX]
        out, log = TA.custom(MS.save(), 'jason', None, *[{'part': 'overlay', 'hash': h} for h in hs])
        self.assertLessEqual(set(hs), set(TA.cache(out, 'jason')))
        self.assertEqual(len(log[0]['custom']), AH.MAX)


class Page(unittest.TestCase):
    def test_hooked_in(self):
        js, app = ((ROOT / 'ui' / f).read_text(encoding='utf-8') for f in ('extras-npctattoos.js', 'app.js'))
        self.assertIn('extras-npctattoos.js', (ROOT / 'ui' / 'index.html').read_text(encoding='utf-8'))
        self.assertIn('SGExtrasNpcTattoos?.html(', app)
        self.assertIn("a.startsWith('ns-nt-')", app)
        self.assertEqual(int(re.search(r'const MAX = (\d+)', js)[1]), AH.MAX)
        self.assertIn('Not tested on a console', js)

    @unittest.skipUnless(shutil.which('node'), 'needs Node')
    def test_presses(self):
        """One press adds, the next takes out; Add all adds what is missing; other custom hashes are left alone; two in
        one place are pointed out."""
        run = r'''
const [list, all] = JSON.parse(require('fs').readFileSync(0, 'utf8')), on = {};
globalThis.document = {addEventListener(k, f) { on[k] = f; }, querySelector: () => null, body: {classList: {contains: () => false}}};
globalThis.CSS = {escape: x => x};
globalThis.SGExtrasHost = {S: {tab: 'npcswap', keep: {}}, T: x => x, esc: x => String(x), ic: () => '', sign: () => '', redraw() {}, api: async u => (u.endsWith('-all') ? all : list)};
require(process.argv[1]);
const hit = d => on.click({target: {closest: () => ({dataset: d})}});
const N = globalThis.SGExtrasNpcTattoos;
(async () => {
  const c = [{part: 'head', hash: 'da41b1ae'}], out = [];
  const ctx = {who: 'jason', picked: () => c, add: async e => { c.push(e); }, drop: async i => { c.splice(i, 1); }};
  const draw = () => N.html({who: 'jason', on: true, custom: c});
  const btn = d => ({dataset: d}), snap = () => out.push(c.map(e => e.part + ':' + e.hash));
  draw(); await new Promise(r => setTimeout(r, 5));
  const full = draw(), tiles = s => s.split('class="nt-d').length - 1;
  hit({ntDo: 'page'}); const pages = [tiles(full), tiles(draw())];
  hit({ntDo: 'area', k: 'head'}); const head = draw();
  const d = all.jason.find(x => x.more.length > 1 && !x.who.length);
  await N.press('ns-nt-pick', btn({hash: d.hash, main: ''}), ctx); snap();
  await N.press('ns-nt-pick', btn({hash: d.more[1][1]}), ctx); snap();
  await N.press('ns-nt-none', btn({}), ctx); snap();
  const versions = out.splice(0);
  hit({ntDo: 'view', k: 'who'});
  const first = draw();
  await N.press('ns-nt-pick', btn({hash: '574b2fce'}), ctx); snap();
  await N.press('ns-nt-pick', btn({hash: '574b2fce'}), ctx); snap();
  await N.press('ns-nt-pick', btn({hash: 'ffffffff'}), ctx); snap();
  await N.press('ns-nt-pick', btn({hash: '017c0858'}), ctx);
  await N.press('ns-nt-all', btn({name: 'Wax'}), ctx); snap();
  const one = draw();
  await N.press('ns-nt-pick', btn({hash: '7410b425'}), ctx);
  const two = draw();
  await N.press('ns-nt-none', btn({}), ctx); snap();
  const off = N.html({who: 'jason', on: false, custom: c});
  console.log(JSON.stringify({out, versions, d, pages, head: [...new Set([...head.matchAll(/<b>([^<]+) \d+<\/b>/g)].map(m => m[1]))], cards: first.split('class="nt-card"').length - 1, one: one.includes('same place'), two: two.includes('same place'), n: two.includes('3 picked'),
    off: /data-act="ns-nt-pick"(?![^>]*disabled)/.test(off)}));
})();'''
        r = subprocess.run(['node', '-e', run, str(ROOT / 'ui' / 'extras-npctattoos.js')], input=json.dumps([NT.read(), NL.read()]), capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        m = json.loads(r.stdout)
        head = 'head:da41b1ae'
        self.assertEqual(m['pages'], [48, 96])
        self.assertTrue(m['head'] and all(re.search('Neck|Head', x) for x in m['head']), m['head'])
        self.assertEqual(m['versions'], [[head, 'overlay:' + m['d']['hash']], [head, 'overlay:' + m['d']['more'][1][1]], [head]])   # one version at a time
        self.assertEqual(m['out'][0], [head, 'overlay:574b2fce'])
        self.assertEqual(m['out'][1:3], [[head], [head]])
        self.assertEqual(set(m['out'][3]), {head, 'overlay:017c0858', 'overlay:a1313d0b'})
        self.assertEqual(m['out'][4], [head])
        self.assertEqual(m['cards'], len(NT.read()['jason']))
        self.assertEqual((m['one'], m['two'], m['n'], m['off']), (False, True, True, False))


if __name__ == '__main__':
    unittest.main()

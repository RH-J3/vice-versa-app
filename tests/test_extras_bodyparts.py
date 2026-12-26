# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Face and body, one part at a time (engine/bodyparts.py, bodypartsdata.py, ui/extras-bodyparts.js): what is offered fits the
body and has its drawing data and its picture; one part goes into a made-up save and comes out again with nothing else of it
changed; the page puts each pick into the right draft."""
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
import barber  # noqa: E402
import bodyparts as B  # noqa: E402
import bodypartsdata as D  # noqa: E402
import charlooks as L  # noqa: E402
import extras_layer  # noqa: E402
import eyecolour  # noqa: E402
import featurelib as fl  # noqa: E402
import test_mandysave_157 as MS  # noqa: E402

ART = ROOT / 'ui' / 'art' / 'parts'
PAGE = ROOT / 'ui' / 'extras-bodyparts.js'
HEX = re.compile(r'#[0-9a-f]{6} #[0-9a-f]{6}')


def go(b, **edit):
    return B.apply(b, {'experimental': True, **edit})


def looks(b):
    return fl.Save(b).text(L.LOOKS)


def kits(b, who):
    return {s: [k for k, _ in ks] for s, _, ks in L.records(looks(b), who)}


def first(who, kind, not_=()):
    return next(r[0] for r in D.PIECES[who][kind] if r[0] not in not_)


class Data(unittest.TestCase):
    def test_every_piece(self):
        for who, kinds in D.PIECES.items():
            seen = set()
            for kind, rows in kinds.items():
                self.assertIn(kind, B.KIND)
                for kit, name, n, more, pic, group in rows:
                    with self.subTest(who=who, kind=kind, kit=kit):
                        self.assertRegex(kit, r'^[0-9a-f]{8}$')
                        self.assertNotIn((kind, kit), seen)
                        seen.add((kind, kit))
                        self.assertTrue(name and (n >= 0) and isinstance(more, str) and isinstance(group, str))
                        self.assertEqual(B.place(who, kit), D.PLACE[kind])
                        if kit != D.OWN[who].get(kind):                    # what the game draws it from
                            self.assertIn(kit, L.CUSTOM_CACHE)
                        if kind.endswith('Colour'):
                            self.assertRegex(pic, HEX)
                        else:
                            self.assertTrue((ART / (pic.lstrip('~') + '.webp')).is_file(), pic)

    def test_never_offered(self):
        """Nothing bare, no child's or animal's piece, no name of a person of the story, no place outside the list."""
        bad = re.compile(r'genital|nud|naked|nipple|penis|vagin|pubic|child|kid\b|teen|baby|dog|\bcs_|\bmi1|\bfi1|\bmk1|prologue', re.I)
        for kinds in D.PIECES.values():
            for rows in kinds.values():
                for r in rows:
                    self.assertIsNone(bad.search(' '.join(map(str, r[1:]))), r)
        self.assertFalse({'560bfb65', 'c8bc4e01'} & set(D.PLACE.values()))
        self.assertNotIn('bodyHair', D.PIECES['lucia'])
        self.assertNotIn('1058a252', {r[0] for k in D.PIECES['lucia'].values() for r in k})
        for w in ('jason', 'lucia', 'cal', 'raul', 'boobie', 'dre', 'bae-luxe', 'roxy', 'brian'):
            for kinds in D.PIECES.values():
                self.assertFalse([r for rows in kinds.values() for r in rows if re.search(r'\b%s\b' % w, ' '.join(map(str, r[1:3])), re.I)], w)

    def test_pictures(self):
        """Each picture is one of the page's, and small."""
        want = {r[4].lstrip('~') for ks in D.PIECES.values() for k, rows in ks.items() if not k.endswith('Colour') for r in rows}
        want |= {x.get('model') for x in barber.OFFER['jason']['beard'] if x['source'] == 'story'}
        want |= {'eyes_' + o['kit'] for rows in eyecolour.EYE_COLOURS.values() for o in rows}
        want |= set(re.findall(r"'([a-z0-9_]+)'", re.search(r'const BARE = \{(.+?)\};', PAGE.read_text(encoding='utf-8')).group(1)))
        have = {f.stem for f in ART.glob('*.webp')}
        self.assertFalse(want - have)
        doors = set(re.findall(r"'(door_[a-z]+)'", PAGE.read_text(encoding='utf-8')))
        self.assertTrue(doors)
        self.assertFalse(doors - have)
        spare = have - want - doors
        self.assertFalse([x for x in spare if not re.match(r'(chest|body|armpit|leg)_', x)], spare)
        self.assertLess(sum(f.stat().st_size for f in ART.glob('*.webp')), 1500000)


class Write(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = MS.save()
        cls.r = B.read(cls.b)

    def test_read(self):
        self.assertEqual([k for k, _, _ in self.r['kinds']], list(B.KIND))
        for who in B.WHO:
            self.assertEqual(self.r[who]['why'], '', who)
            for kind, rows in self.r[who]['rows'].items():
                self.assertGreaterEqual({r['id'] for r in rows}, {r[0] for r in D.PIECES[who][kind]})
            sold = {x['id'] for k in ('brows', 'lashes', 'beard', 'beardColour') for x in barber.OFFER[who].get(k) or []}
            self.assertEqual({r['barber'] for rows in self.r[who]['rows'].values() for r in rows if r.get('barber')}, sold)
        self.assertEqual(B.read(b'not a save')['lucia']['why'], 'looks_layout')

    def test_one_part_in_and_out(self):
        for who in B.WHO:
            for kind, rows in D.PIECES[who].items():
                was = self.r[who]['now'][kind]
                for kit in [r[0] for r in rows if r[0] != was][:: max(1, len(rows) // 4)]:
                    with self.subTest(who=who, kind=kind, kit=kit):
                        out, log = go(self.b, **{who: {kind: kit}})
                        self.assertEqual(len(log), 1)
                        self.assertIn('not tested on a console', log[0]['label'])
                        self.assertEqual(B.read(out)[who]['now'][kind], kit)
                        self.assertEqual(go(out, **{who: {kind: kit}}), (out, []))             # the same edit twice
                        for slot, now in kits(out, who).items():                               # nothing else of a look
                            here = {k for k in now if B.place(who, k) == D.PLACE[kind]}
                            self.assertEqual(here, {kit})
                            self.assertEqual([k for k in now if k not in here], [k for k in kits(self.b, who)[slot] if B.place(who, k) != D.PLACE[kind]])
                        other = 'jason' if who == 'lucia' else 'lucia'
                        self.assertEqual(kits(out, other), kits(self.b, other))
                        if B._need(who, kind, kit):                                            # its drawing data, once
                            self.assertEqual(L.worn_state(looks(out), who)['cache'][1].count(L.CUSTOM_CACHE[kit]), 1)
                        back = was or ('none' if kind in B.OPTIONAL else None)
                        if back and (back == 'none' or back in B.PIECE[who][kind]) and log[0]['exact']:
                            self.assertEqual(looks(go(out, **{who: {kind: back}})[0]), looks(self.b))

    def test_all_at_once_and_none(self):
        pick = {w: {k: first(w, k, (self.r[w]['now'][k],)) for k in ks} for w, ks in D.PIECES.items()}
        out, log = go(self.b, **pick)
        self.assertEqual({(x['character'], x['step']) for x in log}, {(w, k) for w, ks in pick.items() for k in ks})
        now = B.read(out)
        for w, ks in pick.items():
            self.assertEqual({k: now[w]['now'][k] for k in ks}, ks)
        bare, _ = go(out, jason={k: 'none' for k in D.PIECES['jason'] if k in B.OPTIONAL})
        self.assertFalse([k for k in D.PIECES['jason'] if k in B.OPTIONAL and B.read(bare)['jason']['now'][k]])
        self.assertFalse([e for e in L.saved_kits(looks(out), 'lucia') ^ L.saved_kits(looks(self.b), 'lucia')])     # saved outfits never

    def test_refused(self):
        brow = first('lucia', 'brows')
        for edit, code in (([], 'bad_request'), ({'experimental': True}, 'bad_request'), ({}, 'experimental_off'), ({'lucia': {'brows': brow}}, 'experimental_off'), ({'experimental': False, 'lucia': {'brows': brow}}, 'experimental_off'), ({'experimental': True, 'lucia': {'brows': 'none'}}, 'not_offered'),
                           ({'experimental': True, 'lucia': {'brows': first('jason', 'brows')}}, 'not_offered'), ({'experimental': True, 'lucia': {'beard': first('jason', 'beard')}}, 'not_offered'),
                           ({'experimental': True, 'lucia': {'brows': 'ffffffff'}}, 'not_offered'), ({'experimental': True, 'lucia': {'brows': 1}}, 'bad_request'), ({'experimental': True, 'cal': {}}, 'bad_request')):
            with self.subTest(edit), self.assertRaises(fl.FeatureError) as e:
                B.apply(self.b, edit)
            self.assertTrue(str(e.exception).startswith(code), e.exception)

    def test_in_the_extras_layer(self):
        self.assertIs(extras_layer.WRITERS['bodyparts'], B.apply)
        self.assertIs(extras_layer.READERS['bodyparts'], B.read)
        out, log = extras_layer.apply(self.b, {'bodyparts': {'experimental': True, 'lucia': {'lashes': first('lucia', 'lashes', (self.r['lucia']['now']['lashes'],))}}})
        self.assertNotEqual(out, self.b)
        self.assertEqual(log[0]['what'], 'bodyparts')


class Page(unittest.TestCase):
    def test_hooked_in(self):
        ui = {f: (ROOT / 'ui' / f).read_text(encoding='utf-8') for f in ('app.js', 'index.html', 'extras-nav.js', 'extras-main.js', 'extras-review.js')}
        for f in ('extras-bodyparts.js', 'extras-bodyparts.css'):
            self.assertIn(f, ui['index.html'])
        self.assertIn('SGBodyParts.panel(s)', ui['app.js'])
        self.assertIn("['bodyparts', 'Face and body'", ui['app.js'])
        self.assertIn("['bodyparts', '*eyes', '*brows',", ui['extras-nav.js'])
        self.assertIn('SGBodyParts?.own(d)', ui['extras-main.js'])
        self.assertIn('SGBodyParts.items(d)', ui['extras-review.js'])
        self.assertIn('Not tested on a console', PAGE.read_text(encoding='utf-8'))

    @unittest.skipUnless(shutil.which('node'), 'needs Node')
    def test_picks(self):
        """A tap picks and the same tap takes it back; what the Barber and Eye colour have goes into their drafts; a later pick in
        the Barber counts; nothing is left behind."""
        run = r'''
const data = JSON.parse(process.argv[1]), draft = {}, page = {};
globalThis.document = {addEventListener: (t, f) => { page[t] = f; }, querySelector: () => null};
globalThis.CSS = {escape: x => x};
globalThis.localStorage = {getItem: () => '1'};
globalThis.MutationObserver = class { constructor(f) { page.lang = f; } observe() {} };
const S = {tab: 'bodyparts', slot: 'A', wd: {who: 'lucia'}, items: {A: {barber: {swatches: {}, characters: [{key: 'lucia'}, {key: 'jason'}]},
  eyeColour: {lucia: {on: true, current: 'aaaaaaaa', offer: [{hash: 'aaaaaaaa', label: 'Own'}, {hash: 'bbbbbbbb', label: 'Blue'}]}, jason: {on: false}}}}};
globalThis.SGExtrasHost = {S, T: x => x, esc: x => String(x), ic: n => '<' + n + '>', sign: () => '', redraw() {}, toast() {}, findGo: g => { S.went = g; }, draftOf: () => draft, api: async () => data};
require(process.argv[2]);
const B = globalThis.SGBodyParts, tap = (act, part, id) => page.click({target: {closest: () => ({dataset: {act, part, id}})}}), snap = () => JSON.parse(JSON.stringify(draft));
(async () => {
  const out = {};
  B.panel({file: 'A'}); await new Promise(r => setTimeout(r, 5));
  out.html = B.panel({file: 'A'});
  const rows = data.lucia.rows, sold = rows.brows.find(r => r.barber && r.id !== data.lucia.now.brows), free = rows.brows.find(r => !r.barber);
  tap('bp-pick', 'brows', sold.id); out.sold = snap(); out.n1 = [B.count(draft), B.own(draft)];
  tap('bp-pick', 'brows', free.id); out.free = snap(); out.n2 = [B.count(draft), B.own(draft)]; out.items = B.items(draft);
  draft.barber = {lucia: {brows: sold.barber}}; B.settle(draft); out.later = snap();
  tap('bp-pick', 'brows', sold.id); out.back = snap();
  tap('bp-pick', 'eyes', 'bbbbbbbb'); out.eyes = snap(); tap('bp-pick', 'eyes', 'aaaaaaaa'); out.eyesNow = snap();
  tap('bp-who', '', 'jason'); tap('bp-pick', 'beard', 'none'); out.shaved = snap(); tap('bp-pick', 'chestHair', data.jason.rows.chestHair[0].id);
  out.two = B.count(draft); tap('bp-none', '', ''); out.none = snap(); tap('bp-door', '', '1'); out.went = S.went;
  out.jason = B.panel({file: 'A'}); B.R.q = 'curly 2'; out.found = B.panel({file: 'A'}).split('class="bp-tile').length - 1;
  console.log(JSON.stringify({...out, soldId: sold.barber, freeId: free.id}));
})();'''
        r = subprocess.run(['node', '-e', run, json.dumps(B.read(MS.save())), str(PAGE)], capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        m = json.loads(r.stdout)
        self.assertEqual(m['sold'], {'barber': {'lucia': {'brows': m['soldId']}}})
        self.assertEqual(m['n1'], [1, 0])
        self.assertEqual(m['free'], {'extras': {'bodyparts': {'experimental': True, 'lucia': {'brows': m['freeId']}}}})
        self.assertEqual(m['n2'], [1, 1])
        self.assertEqual([(x['path'], x['c']['label']) for x in m['items']], [(['extras', 'bodyparts', 'lucia', 'brows'], 'Eyebrows (Lucia)')])
        self.assertEqual(m['later'], {'barber': {'lucia': {'brows': m['soldId']}}, 'extras': {}})
        self.assertEqual(m['back'], {'extras': {}})
        self.assertEqual(m['eyes']['eyeColour'], {'lucia': {'kit': 'bbbbbbbb'}})
        self.assertNotIn('eyeColour', m['eyesNow'])
        self.assertEqual(m['shaved']['extras']['bodyparts'], {'experimental': True, 'jason': {'beard': 'none'}})
        self.assertEqual((m['two'], m['none']), (2, {'extras': {}}))
        self.assertEqual(m['went'], {'tab': 'npcswap'})
        self.assertEqual(m['html'].count('data-act="bp-kind"'), 1 + len(D.PIECES['lucia']))
        self.assertIn('<em>Now</em>', m['html'])
        self.assertNotIn('style=', m['html'] + m['jason'])                      # (the page's rules allow none)
        self.assertGreater(m['found'], 3)


if __name__ == '__main__':
    unittest.main()

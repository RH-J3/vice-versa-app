# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Outfits people wear (Closet): the list, what an outfit does to the clothes that are on, the page's own rules, and the saves
it is written to. Made-up saves only."""
import collections
import json
import re
import subprocess
import sys
import unittest
from unittest import mock
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'engine'), str(ROOT / 'tests')]
import equip  # noqa: E402
import featurelib as fl  # noqa: E402
import moreoutfits as M  # noqa: E402
import wearoutfit  # noqa: E402

DOC = json.loads((ROOT / 'ui' / 'art' / 'outfits' / 'outfits.json').read_text(encoding='utf-8'))
ROWS = DOC['outfits']
L = M.L                      # charlooks, as the engine reads it
WHO = {'L': 'lucia', 'J': 'jason'}
BASE = '44e21c90'
KITS = [(x + ':' + BASE).split(':')[:2] for x in DOC['pieces']]


class TheList(unittest.TestCase):
    def test_every_outfit_is_whole(self):
        for r in ROWS:
            have = set(r[7])
            with self.subTest(outfit=r[0]):
                self.assertTrue('f' in have or ('b' in have and have & set('to')), r[7])
                self.assertIn('s', have)
                self.assertEqual(len(r[7]), len(r[8]))
                self.assertLessEqual(len(r[8]), M.MAX_KITS)
                self.assertEqual(len(set(r[8])), len(r[8]))

    def test_every_piece_can_be_worn_by_that_character(self):
        bad = collections.Counter()
        for r in ROWS:
            who = WHO[r[1]]
            for i in r[8]:
                item, state = KITS[i]
                self.assertRegex(item, r'^[0-9a-f]{8}$')
                if not wearoutfit.is_clothes(who, item) or int(item, 16) in equip.HIDES.get(who, {}) or item in L.C.OWN[who]:
                    bad[(who, item)] += 1
        self.assertFalse(bad)

    def test_a_piece_that_needs_room_has_a_shop_one_like_it(self):
        for r in ROWS:
            who = WHO[r[1]]
            for a, i in zip(r[7], r[8]):
                item = KITS[i][0]
                if (a in 'ftbs' or a == 'o' and not set(r[7]) & set('ft')) and not L.slot_wearable(who, item):
                    like = DOC['like'].get(item)
                    self.assertTrue(like and L.slot_wearable(who, like), (r[0], item))

    def test_the_engine_puts_every_piece_where_the_list_does(self):
        self.assertFalse({(a, M.letter(KITS[i][0]), KITS[i][0]) for r in ROWS for a, i in zip(r[7], r[8]) if M.letter(KITS[i][0]) != a})

    def test_nothing_open_over_bare_skin(self):
        for r in ROWS:
            tops = [M.model_of(KITS[i][0]) or '' for a, i in zip(r[7], r[8]) if a in 'to']
            if 'f' not in r[7] and all(re.search(r'(hoodiezip|jacket|cardigan)\w*_[oh]_', m) for m in tops):
                self.fail('%s: only %s' % (r[0], tops))

    def test_no_outfit_twice_and_the_counts_are_right(self):
        self.assertEqual(len({r[0] for r in ROWS}), len(ROWS))
        per = collections.defaultdict(list)
        for r in ROWS:
            per[(r[1], r[2])].append(r)
        for rows in per.values():
            self.assertEqual({r[4] for r in rows}, {len(rows)})
            self.assertEqual(sorted(r[3] for r in rows), list(range(1, len(rows) + 1)))

    def test_no_story_people_and_no_crude_names(self):
        people = json.loads((ROOT / 'ui' / 'art' / 'people' / 'people.json').read_text(encoding='utf-8'))['people']
        for look, name in DOC['who']:
            with self.subTest(name=name):
                self.assertTrue(name and name == name.strip())
                self.assertNotRegex(name, r'[_{}<>]|\d')
                self.assertNotRegex(name.lower(), r'\b(whore|slut|bitch|fuck|shit|nude|naked|corpse|dead|child|kid|baby|teen|hostage|victim|prison|inmate)')
                if look and re.fullmatch(r'[0-9a-f]{8}', look) and look in people:
                    self.assertNotIn('s', people[look][5:], name)

    def test_every_outfit_has_its_picture(self):
        pics = {p.stem for p in (ROOT / 'ui' / 'art' / 'outfits').glob('*.webp')}
        self.assertEqual(pics, {r[0] for r in ROWS})

    def test_every_theme_and_colour_is_used(self):
        self.assertEqual({t for r in ROWS for t in r[5]}, set(range(len(DOC['themes']))))
        self.assertLessEqual({c for r in ROWS for c in r[6]}, set(range(len(DOC['colours']))))


def by(letters, who='jason', n=1):
    """n rows of the list that have all these parts."""
    return [r for r in ROWS if WHO[r[1]] == who and set(letters) <= set(r[7])][:n]


class Mixing(unittest.TestCase):
    def kits(self, r):
        return [KITS[i] for i in r[8]]

    def test_whole_takes_everything_off_that_was_on(self):
        a, b = by('tbs', n=2)
        got, more = M.mix([tuple(x) for x in self.kits(a)], [tuple(x) for x in self.kits(b)], 'all')
        self.assertEqual({x[0] for x in got}, {x[0] for x in self.kits(b)})

    def test_one_part_keeps_the_rest(self):
        a, b = by('tbs', n=2)
        for take, letters in (('s', 's'), ('b', 'fbk')):
            got, _more = M.mix([tuple(x) for x in self.kits(a)], [tuple(x) for x in self.kits(b)], take)
            ids = {x[0] for x in got}
            for r, inside in ((a, False), (b, True)):
                for letter, i in zip(r[7], r[8]):
                    if letter in 'tbs' and (letter in letters) == inside:
                        self.assertIn(KITS[i][0], ids)

    def test_a_dress_goes_when_only_the_trousers_change(self):
        other = by('tbs', 'lucia')[0]
        dress = next(r for r in by('fs', 'lucia', 999) if not set('tbo') & set(r[7]))
        got, more = M.mix([tuple(x) for x in self.kits(dress)], [tuple(x) for x in self.kits(other)], 'b')
        letters = {M.letter(x[0]) for x in got}
        self.assertNotIn('f', letters)
        self.assertTrue({'t', 'b', 's'} <= letters or 'o' in letters, letters)
        self.assertIn('t', more)


class APart(unittest.TestCase):
    """What a player gets who takes only a part of an outfit on a save that has no room for the clothes that stay on."""
    def plan(self, part, whole, base=None):
        a = by('tbs')[0]
        def fake(b, who, kits, take, base, like, xbox):
            r = whole if take == 'all' else part
            if isinstance(r, str):
                raise M.fl.FeatureError(r)
            return {'kits': r, 'was': [list(x) for x in self.on], 'left': []}
        self.on = [KITS[i] for i in a[8]]
        with mock.patch.object(M, 'ready', lambda b, who: b), mock.patch.object(M, '_plan', fake):
            return M.plan(b'', 'jason', [list(x) for x in self.on], 't', base)

    def setUp(self):
        a = by('tbs')[0]
        self.all = [list(KITS[i]) for i in a[8]]
        self.unshod = [list(KITS[i]) for l, i in zip(a[7], a[8]) if l != 's']

    def test_the_part_when_it_fits(self):
        r = self.plan(self.all, 'never asked')
        self.assertNotIn('more', r)

    def test_the_whole_outfit_when_the_part_would_leave_nothing_or_no_shoes(self):
        for part in ('half_dressed', self.unshod):
            r = self.plan(part, self.all)
            self.assertEqual(r['kits'], self.all)
            self.assertTrue(r['more'])

    def test_barefoot_only_when_nothing_else_goes(self):
        self.assertEqual(self.plan(self.unshod, 'no_room')['kits'], self.unshod)
        with self.assertRaises(M.fl.FeatureError):
            self.plan('half_dressed', 'no_room')


class ThePage(unittest.TestCase):
    def node(self, js):
        src = "const O=require(%s);const d=O.read(require(%s));%s" % (json.dumps(str(ROOT / 'ui' / 'extras-outfits.js')), json.dumps(str(ROOT / 'ui' / 'art' / 'outfits' / 'outfits.json')), js)
        r = subprocess.run(['node', '-e', src], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-800:])
        return json.loads(r.stdout)

    def test_finding(self):
        got = self.node("""const f=(q,o={})=>O.find(d,{who:'jason',theme:'',colour:'',q,...o});const t=d.themes.findIndex(x=>x[0]==='police');
          console.log(JSON.stringify({all:f('').length,police:f('',{theme:String(t)}).every(o=>o.themes.includes(t))&&f('',{theme:String(t)}).length,word:f('police').length,none:f('zzzz').length,
          two:f('police black').every(o=>o.themes.includes(t))||f('police black').length, odd:O.read({format:'x'}), lucia:O.find(d,{who:'lucia'}).length}))""")
        self.assertEqual(got['all'], sum(r[1] == 'J' for r in ROWS))
        self.assertEqual(got['lucia'], sum(r[1] == 'L' for r in ROWS))
        self.assertTrue(got['police'] and got['word'])
        self.assertEqual(got['none'], 0)
        self.assertIsNone(got['odd'])

    def test_the_arrows_go_round_one_person(self):
        got = self.node("""const o=d.list.find(o=>o.of>2);let x=o;const s=[];for(let i=0;i<o.of;i++){x=O.step(d,x,1);s.push(x.w===o.w&&x.who===o.who)}
          console.log(JSON.stringify({back:x===o,all:s.every(Boolean),before:O.step(d,O.step(d,o,1),-1)===o}))""")
        self.assertEqual(got, {'back': True, 'all': True, 'before': True})

    def test_what_a_tap_asks_for(self):
        got = self.node("""const o=d.list.find(o=>O.partsOf(o).length>3&&o.kits.some(k=>d.like[k[0]]));const a=O.request(d,o,'S',O.partsOf(o),null),b=O.request(d,o,'S',['s'],[['x','y']]);
          console.log(JSON.stringify({a:[a.take,a.who===o.who,a.kits.length===o.kits.length,'base' in a,Object.keys(a.like).length>0],b:[b.take,b.base]}))""")
        self.assertEqual(got, {'a': ['all', True, True, False, True], 'b': ['s', [['x', 'y']]]})

    def test_the_panel_says_what_is_on_and_what_had_no_room(self):
        got = self.node("""const o=d.list.find(o=>o.of>1&&O.partsOf(o).includes('h'));const st={who:o.who,cur:{[o.who]:{id:o.id,parts:O.partsOf(o),r:{kits:o.kits,swap:[[o.kits[0][0],'11111111']],left:[[o.kits[1][0],'no_room']],more:''}}}};
          const h=O.now(d,st,{'11111111':'Plain tee'}), e=O.now(d,{who:o.who,cur:{[o.who]:{id:o.id,parts:['t'],err:'half_dressed'}}});
          console.log(JSON.stringify({h,e,none:O.now(d,{who:'lucia',cur:{}})}))""")
        self.assertIn('Plain tee', got['h'])
        self.assertIn('no room left in this save', got['h'])
        self.assertIn('Not tested on a console yet', got['h'])
        self.assertIn('wears it when you save', got['h'])
        self.assertNotIn('wears it when you save', got['e'])
        self.assertIn('nothing was changed', got['e'])
        self.assertEqual(got['none'], '')

    def test_the_page_is_linked_and_has_no_inline_styles(self):
        page = (ROOT / 'ui' / 'index.html').read_text(encoding='utf-8')
        self.assertIn('extras-outfits.js', page)
        self.assertIn('extras-outfits.css', page)
        js = (ROOT / 'ui' / 'extras-outfits.js').read_text(encoding='utf-8')
        self.assertNotIn(' style="', js)


if __name__ == '__main__':
    unittest.main()

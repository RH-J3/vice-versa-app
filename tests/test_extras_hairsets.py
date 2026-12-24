# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The barber's sets (engine/hairsets.py): a cut with a clip, a pin, a band or a scarf goes into the looks as the pieces
the game wears, and is read back as the set. And the Barber on a save without a face, on people no look here has, and on
a look without any hair (engine/lookmend.py)."""
import json
import re
import subprocess
import sys
import unittest
from unittest import mock
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import barber as B  # noqa: E402
import barberdata as BD  # noqa: E402
import charlooks as L  # noqa: E402
import featurelib as fl  # noqa: E402
import hairsets as H  # noqa: E402
import items  # noqa: E402
import lookmend as M  # noqa: E402
import missions  # noqa: E402
import savedit  # noqa: E402
import storyhair as SH  # noqa: E402
import test_extras_lookmend as T  # noqa: E402
import test_extras_unlisted as U  # noqa: E402

STYLE, COLOUR = 'e5b081a3', '18661102'                         # Straight Classic, Light Blonde
BUN = '4c3b26b0'                                               # Clasped Bun & Wavy Bangs
SCARF = '88eb8e49'                                             # a top knot with a scarf round it
PAST = mock.patch.object(missions, '_records', return_value={M.PROLOGUE[0]: 3})     # a save past the prologue
# {the set: (its cut, its band)}, by their names in the game
NAMES = {
    'GROOMSET_S01_HAIRBUN_FR1_008_WAVY_L07_000_001': ('GROOM_S01_HAIRBUN_FR1_008_WAVY_L07_050', None),
    'GROOMSET_S01_HAIRBUN_FR1_008_WAVY_L07_000_002': ('GROOM_S01_HAIRBUN_FR1_008_WAVY_L07_051', None),
    'GROOMSET_S01_HAIRBUN_FR1_019_WAVY_L07_000_001': ('GROOM_S01_HAIRBUN_FR1_019_WAVY_L07_050', None),
    'GROOMSET_S01_HAIRLOB_FR1_021_WAVY_L07_000_001': ('GROOM_S01_HAIRLOB_FR1_021_WAVY_L07_050', None),
    'GROOMSET_S01_HAIRLOB_FR1_021_WAVY_L07_000_002': ('GROOM_S01_HAIRLOB_FR1_021_WAVY_L07_051', None),
    'GROOMSET_S01_HAIRPONYTAIL_FR1_015_STRAIGHT_L08_000_001': ('GROOM_S01_HAIRPONYTAIL_FR1_015_STRAIGHT_L08_050', None),
    'GROOMSET_S01_HAIRPONYTAIL_FR1_015_STRAIGHT_L08_000_002': ('GROOM_S01_HAIRPONYTAIL_FR1_015_STRAIGHT_L08_051', None),
    'GROOMSET_S01_HAIRTOPKNOT_FR1_001_STRAIGHT_L07_000_004': ('GROOM_S01_HAIRTOPKNOT_FR1_001_STRAIGHT_L07_050', None),
    'GROOMSET_S01_HAIRTOPKNOT_FR1_001_STRAIGHT_L07_000_001': ('GROOM_S01_HAIRTOPKNOT_FR1_001_STRAIGHT_L07_000', 'GARMENT_S01_BANDANAHEADBAND_FR1_010_001'),
    'GROOMSET_S01_HAIRTOPKNOT_FR1_001_STRAIGHT_L07_000_002': ('GROOM_S01_HAIRTOPKNOT_FR1_001_STRAIGHT_L07_000', 'GARMENT_S01_BANDANAHEADBAND_FR1_010_002'),
    'GROOMSET_S01_HAIRTOPKNOT_FR1_001_STRAIGHT_L07_000_003': ('GROOM_S01_HAIRTOPKNOT_FR1_001_STRAIGHT_L07_000', 'GARMENT_S01_BANDANAHEADBAND_FR1_010_003'),
    'GROOMSET_S01_HAIRLOB_FR1_042_STRAIGHT_L07_000_001': ('GROOM_S01_HAIRLOB_FR1_042_STRAIGHT_L07_000', 'GARMENT_S01_HAIRACCSBAND_FR1_001_001'),
    'GROOMSET_S01_HAIRLOB_FR1_042_STRAIGHT_L07_000_002': ('GROOM_S01_HAIRLOB_FR1_042_STRAIGHT_L07_000', 'GARMENT_S01_HAIRACCSBAND_FR1_001_002'),
    'GROOMSET_S01_HAIRLOB_FR1_042_STRAIGHT_L07_000_003': ('GROOM_S01_HAIRLOB_FR1_042_STRAIGHT_L07_000', 'GARMENT_S01_HAIRACCSBAND_FR1_001_003'),
    'GROOMSET_S01_HAIRBUN_FR1_009_WAVY_L08_000_002': ('GROOM_S01_HAIRBUN_FR1_009_WAVY_L08_000', 'GARMENT_S01_BANDANAHEADBAND_FR1_008_001'),
    'GROOMSET_S01_HAIRBUN_FR1_009_WAVY_L08_000_011': ('GROOM_S01_HAIRBUN_FR1_009_WAVY_L08_000', 'GARMENT_S01_BANDANAHEADBAND_FR1_008_002'),
    'GROOMSET_S01_HAIRBUN_FR1_009_WAVY_L08_000_012': ('GROOM_S01_HAIRBUN_FR1_009_WAVY_L08_000', 'GARMENT_S01_BANDANAHEADBAND_FR1_008_003')}


def joaat(name):
    h = 0
    for c in name.lower().encode():
        h = (h + c) * 1025 & 0xffffffff
        h ^= h >> 6
    h = h * 9 & 0xffffffff
    h = (h ^ h >> 11) * 32769 & 0xffffffff
    return '%08x' % h


def person(b, who='lucia'):
    return next(c for c in B.read(b)['characters'] if c['key'] == who)


def go(b, who='lucia', **pick):
    """A Barber pick, and the same pick again, which changes nothing."""
    out, log = B.apply(b, {who: pick})
    assert B.apply(out, {who: pick}) == (out, [])
    return out, log


def refused(f):
    try:
        f()
    except fl.FeatureError as e:
        return str(e)


class Table(unittest.TestCase):
    def test_the_numbers_are_the_names(self):
        self.assertEqual({joaat(i): (joaat(cut), band and joaat(band)) for i, (cut, band) in NAMES.items()}, H.SETS)
        self.assertEqual([joaat('GARMENT_S01_BANDANAHEADBAND_FR1_007_%03d' % n) for n in range(1, 8)], H.BOW_SCARVES)

    def test_no_look_is_given_a_set(self):
        """Every style on offer is written as something the game wears; the six whose scarf isn't known aren't offered."""
        sold, offer = dict(BD.STYLES['lucia']), {x['id']: x for x in B.OFFER['lucia']['style']}
        self.assertLessEqual(set(H.CUT), set(sold))
        self.assertEqual(set(sold) - set(offer), set(H.BOWS))
        for i, x in offer.items():
            self.assertNotIn(x['wears'], H.CUT, i)
            self.assertEqual((x['wears'], x.get('with')), H.SETS.get(i, (i, None)))
        names = [offer[i]['name'] for i in H.SETS]
        self.assertEqual(len(set(names)), len(names))                          # (two sets are both sold as 'Cream Paisley')
        self.assertEqual((offer[SCARF]['name'], offer[BUN]['name']), ('Top Knot & Scarf: Adorn Print', 'Clasped Bun & Wavy Bangs'))
        self.assertFalse(any('with' in x for x in B.OFFER['jason']['style']))

    def test_what_a_look_wears(self):
        cut, band = H.SETS[SCARF]
        self.assertEqual(H.worn(cut, {band}), SCARF)
        self.assertIsNone(H.worn(cut, set()))                                  # the plain cut
        self.assertEqual(H.worn(H.SETS[BUN][0], set()), BUN)
        bow = next(iter(H.BOWS))
        self.assertEqual(H.worn(H.BOWS[bow], {H.BOW_SCARVES[0]}, bow), bow)    # by the inventory
        self.assertTrue(H.same(BUN, {H.SETS[BUN][0]}) and H.same(STYLE, {STYLE}) and not H.same(BUN, {STYLE}))


class Sets(unittest.TestCase):
    def test_every_set(self):
        """The pieces go into both looks and the set into the inventory, and it is read back as the set."""
        b = T.save()
        for i, (cut, band) in H.SETS.items():
            with self.subTest(B.name(i)):
                out, log = go(b, style=i, colour=COLOUR)
                c = person(out)
                self.assertEqual((c['problem'], c['current']['style']['id'], c['rows']['style']), (None, i, [i]))
                self.assertEqual({x['kind']: x['item'] for x in log}, {'style': i, 'colour': COLOUR})
                for slot in T.BOTH:
                    kits = T.look(out, 'lucia', slot)
                    self.assertEqual([k for k in kits if B._kind('lucia', int(k, 16)) in ('style', 'band')], [cut] + ([band] if band else []))
                    self.assertNotIn(i, kits)
                recolour, _ = go(out, colour='9ceefe09')                       # the colour alone, then another set and a plain cut
                self.assertEqual((person(recolour)['current']['style']['id'], person(recolour)['current']['colour']['id']), (i, '9ceefe09'))

    def test_the_band_comes_and_goes_with_its_set(self):
        out, _ = go(T.save(), style=SCARF, colour=COLOUR)
        for new in ('08fe0e70', 'a67523e5', BUN, STYLE, 'a187dec1'):           # another scarf, a band, a clip, a plain cut, a story style
            with self.subTest(new):
                got, _ = go(out, style=new)
                want = next(x.get('with') for x in B.OFFER['lucia']['style'] if x['id'] == new)
                self.assertEqual([k for k in T.look(got, 'lucia') if k in H.BANDS], [want] if want else [])
                self.assertEqual(person(got)['current']['style']['id'], new)

    def test_a_save_with_a_scarf_nobody_can_name(self):
        """The set with a bow can't be picked, but a save that has one is read, recoloured and restyled."""
        bow = '947d308e'
        self.assertEqual(refused(lambda: B.apply(T.save(), {'lucia': {'style': bow}})), 'not_offered')
        b, _ = go(T.save(), style='866e9471')
        s = fl.Save(b)
        row = b'%d' % (int('866e9471', 16) - 2 ** 32)
        for sec, a, z in ((L.LOOKS, H.SETS['866e9471'][1].encode(), H.BOW_SCARVES[0].encode()), (B.money.SEC_INV, None, None)):
            t = s.text(sec)
            if a:
                t = t.replace(a, z)
            else:
                t = re.sub(rb'(?<![0-9])(?:%s|%d)(?![0-9])' % (row, int('866e9471', 16)), lambda m: b'%d' % (int(bow, 16) - (2 ** 32 if m[0][:1] == b'-' else 0)), t)
            s.set_text(sec, t)
        b = s.build()
        c = person(b)
        self.assertEqual((c['problem'], c['current']['style'], c['rows']['style']), (None, {'id': bow, 'name': 'High Twin Buns & Headband: Cream Paisley'}, [bow]))
        self.assertEqual(person(go(b, colour=COLOUR)[0])['current']['style']['id'], bow)
        self.assertEqual([k for k in T.look(go(b, style=STYLE)[0], 'lucia') if k in H.BANDS], [])

    def test_somebody_else_over_a_set(self):
        """Picking a person takes the set out whole, the kept own look brings it back."""
        b, _ = go(T.save(), style=SCARF, colour=COLOUR)
        own = T.read(b, 'lucia')
        self.assertEqual(own['own']['barber']['item'], SCARF)
        for pid in ('ali', 'vicki'):
            with self.subTest(pid):
                out, _ = T.go(b, 'lucia', preset=pid, parts=T.ALL)
                self.assertFalse({*H.BANDS, *(cut for cut, _ in H.SETS.values())} & set(T.look(out, 'lucia')))
                self.assertEqual(person(out)['rows']['style'], [])
                self.assertEqual(T.go(out, 'lucia', restore=own['own'])[0], b)

    def test_the_row_of_a_set_is_the_worn_one(self):
        """"Remove" and "one hairstyle" (items.py) keep the row of the set she wears."""
        b, _ = go(T.save(), style=BUN)
        worn = items.look_styles(b)
        self.assertIn(BUN, worn['lucia'] if isinstance(worn, dict) else worn)

    def test_story_hair_over_a_set(self):
        b, _ = go(T.save(), style=BUN, colour=COLOUR)
        self.assertEqual([c['problem'] for c in SH.read(b)['characters']][:1], [None])
        self.assertEqual({SH.name(int(cut, 16)) for cut, _ in H.SETS.values()} & {None, ''}, set())               # (no codes on that page)
        out, _ = SH.apply(b, {'lucia': {'style': 'a187dec1', 'colour': 'keep'}})
        self.assertEqual((person(out)['current']['style']['id'], person(out)['rows']['style']), ('a187dec1', []))


class NoFace(unittest.TestCase):
    """The Barber, the tattoos and the eyes on a save the game took a face out of."""
    def test_the_haircut_she_bought_comes_back(self):
        """With nothing left of the look, the face goes back with the hair and the beard in the inventory."""
        for who, pick in (('lucia', {'style': SCARF, 'colour': COLOUR}),
                          ('jason', {k: next(x['id'] for x in B.OFFER['jason'][k] if x['row']) for k in ('style', 'colour', 'beard', 'beardColour')})):
            with self.subTest(who):
                b, _ = go(T.save(), who, **pick)
                bad = T.rewrite(b, who, T.BOTH, lambda kits: [])
                out, _ = T.go(bad, who, repair='face')
                self.assertEqual({k: person(out, who)['current'][k]['id'] for k in pick if k != 'beard'}, {k: person(b, who)['current'][k]['id'] for k in pick if k != 'beard'})
                hair = lambda x: sorted(k for k in T.look(x, who) if B._kind(who, int(k, 16)))  # noqa: E731
                self.assertEqual(hair(out), hair(b))
                places = [M.place(who, k) for k in T.look(out, who) if M.place(who, k)]
                self.assertEqual(len(places), len(set(places)))                # one piece a place
        self.assertEqual(M.bought(b'nothing', 'lucia'), {})

    def test_an_edit_there_brings_the_face(self):
        """The pages read the save with the face back, and writing puts it back first."""
        for left, bad in T.lost('lucia', 0).items():
            with self.subTest(left), PAST:
                seen = M.whole(bad)
                self.assertNotEqual(seen, bad)
                self.assertEqual((person(seen)['problem'], T.read(seen, 'lucia').get('mend')), (None, None))
                for edit in ({'barber': {'lucia': {'style': BUN}}}, {'storyHair': {'lucia': {'style': 'a187dec1', 'colour': 'keep'}}}):
                    out, log = savedit.apply(bad, edit)
                    self.assertEqual([x.get('repair') for x in log if x['what'] == 'charlooks'], ['face'])
                    self.assertEqual(T.read(out, 'lucia').get('mend'), None)
                    self.assertIn(person(out)['current']['style']['id'], (BUN, 'a187dec1'))
                self.assertEqual(M.first(bad, {'barber': {'jason': {}}, 'tattoos': {'add': [{'owner': 'jason', 'item': 'c34a93fd'}]}}), (bad, []))
                self.assertEqual(len(M.first(bad, {'tattoos': {'remove': [{'owner': 'lucia', 'item': '2d1479a3'}]}})[1]), 1)

    def test_an_edit_there_brings_what_the_game_draws_them_with(self):
        _, whole, bare = T.Drawing().put_on('lucia')
        self.assertEqual(M.whole(bare), bare)                                  # (nothing is lost yet)
        out, log = savedit.apply(bare, {'barber': {'lucia': {'style': BUN}}})
        self.assertEqual([x.get('repair') for x in log if x['what'] == 'charlooks'], ['drawing'])
        self.assertIsNone(T.read(out, 'lucia').get('mend'))
        self.assertEqual(M.first(whole, {'barber': {'lucia': {'style': BUN}}}), (whole, []))

    def test_only_a_save_surely_past_the_prologue(self):
        for done in ({0x03da4607: 1}, None):
            with self.subTest(done), mock.patch.object(missions, '_records', return_value=done):
                for bad in T.lost('lucia', 0).values():
                    self.assertEqual((M.whole(bad), M.first(bad, {'barber': {'lucia': {'style': BUN}}})), (bad, (bad, [])))

    def test_a_whole_save_is_left_alone(self):
        with PAST:
            b = T.save()
            self.assertIs(M.whole(b), b)
            self.assertEqual(M.first(b, {'barber': {'lucia': {'style': BUN}}}), (b, []))


class SomebodyElse(unittest.TestCase):
    def test_people_no_look_here_has(self):
        """Their hair and hair colour make room for the Barber's: a look wears one of each."""
        p, kits = T.someone('lucia')
        b, _ = T.go(T.save(), 'lucia', p, preset=p['id'], parts=T.ALL)
        c = person(b)
        self.assertEqual((c['problem'], c['current']['style'], c['lookHair']), (None, {'id': kits[2], 'name': None, 'look': True}, {'recolour': False}))
        out, _ = go(b, style=SCARF, colour=COLOUR)
        at = lambda x, place: [k for k in T.look(x, 'lucia') if M.place('lucia', k) == M.AT[place] or B._kind('lucia', int(k, 16)) == place]  # noqa: E731
        self.assertEqual((at(out, 'style'), at(out, 'colour')), ([H.SETS[SCARF][0]], [COLOUR]))
        self.assertEqual(at(go(b, style=SCARF)[0], 'colour'), at(b, 'colour'))
        self.assertEqual(T.read(out, 'lucia')['now'], 'unlisted')

    def test_a_story_hairstyle_too(self):
        """The Story hairstyles list tells what they wear and puts a story style in its place, with the story's colour or theirs:
        over hair no list has, over hair only Character looks has, and in a look that came without a hair colour."""
        p, kits = T.someone('lucia')
        for pid, own, hair in ((p['id'], (p,), kits[2]), ('vicki', (), None), ('rita', (), None)):
            b, _ = T.go(T.save(), 'lucia', *own, preset=pid, parts=T.ALL)
            c = SH.read(b)['characters'][0]
            self.assertEqual((c['problem'], c['style']), (None, person(b)['current']['style']['id']))
            if hair:
                self.assertEqual((c['style'], c['styleName'], c['names'].get(hair)), (hair, *['Hair from another character’s look'] * 2))
            for colour in ('story', 'keep'):
                with self.subTest(pid, colour=colour):
                    pick = {'lucia': {'style': 'a187dec1', 'colour': colour}}
                    out, log = SH.apply(b, pick)
                    self.assertTrue(log)
                    for slot in (*T.BOTH, L.WORN):
                        self.assertEqual({k for k in T.look(out, 'lucia', slot) if B._kind('lucia', int(k, 16)) == 'style'} - {'a187dec1'}, set())
                    now = person(out)['current']
                    self.assertEqual((now['style']['id'], now.get('colour')), ('a187dec1', {'id': 'b9691420', 'name': 'Story dark'} if colour == 'story' else person(b)['current'].get('colour')))
                    self.assertEqual(SH.apply(out, pick)[0], out)
        self.assertEqual(refused(lambda: SH.apply(T.rewrite(T.save(), 'lucia', (*M.FACE_SLOTS, L.WORN), lambda ks: []), {'lucia': {'style': 'a187dec1', 'colour': 'keep'}})), 'no_hair')

    def test_a_look_without_hair(self):
        p, kits = T.someone('lucia')
        b, _ = T.go(T.save(), 'lucia', p, preset=p['id'], parts=T.ALL)
        # the outfit worn still draws their hair: the two look records get the new one all the same
        two = T.rewrite(b, 'lucia', T.BOTH, lambda ks: [x for x in ks if x[0] != kits[2]])
        self.assertIsNone(person(two)['problem'])
        self.assertEqual({k for x in (*T.BOTH, L.WORN) for k in T.look(go(two, style=STYLE)[0], 'lucia', x) if B._kind('lucia', int(k, 16)) == 'style'}, {STYLE})
        b = T.rewrite(two, 'lucia', (L.WORN,), lambda ks: [x for x in ks if x[0] != kits[2]])
        theirs = [k for k in T.look(b, 'lucia') if M.place('lucia', k) == M.AT['colour']]
        none = T.rewrite(b, 'lucia', T.BOTH, lambda ks: [x for x in ks if x[0] not in theirs])
        c = person(b)
        self.assertEqual((c['problem'], c['bald']), ('barber_look_face', True))
        for save, pick, colour in ((b, {'style': SCARF}, theirs or [M.LOOK['lucia'][M.AT['colour']]]), (none, {'style': STYLE}, [M.LOOK['lucia'][M.AT['colour']]]),
                                   (none, {'colour': COLOUR, 'style': SCARF}, [COLOUR]), (b, {'colour': COLOUR, 'style': STYLE}, [COLOUR])):
            with self.subTest(pick):
                out, _ = go(save, **pick)
                got, looks = person(out), T.look(out, 'lucia')
                self.assertEqual((got['problem'], got.get('bald'), got['current']['style']['id']), (None, None, pick['style']))
                self.assertEqual([k for k in looks if M.place('lucia', k) == M.AT['colour']], colour)
                self.assertEqual([k for k in looks if k in H.BANDS], [H.SETS[SCARF][1]] if pick['style'] == SCARF else [])
                self.assertEqual(T.look(out, 'lucia', T.BOTH[1])[-2:], looks[-2:])
        self.assertEqual(refused(lambda: B.apply(b, {'lucia': {'colour': COLOUR}})), 'barber_look_face')
        # a piece nobody can place might be the hair: then it stays as it was
        odd = T.rewrite(b, 'lucia', T.BOTH, lambda ks: ks + [('0badc0de', L.BASE)])
        self.assertNotIn('bald', person(odd))
        self.assertTrue(person(T.rewrite(b, 'lucia', T.BOTH, lambda ks: ks + [(min(M.NOT_HAIR), L.BASE)]))['bald'])
        self.assertEqual(refused(lambda: B.apply(odd, {'lucia': {'style': STYLE}})), 'barber_look_face')


class Page(unittest.TestCase):
    JS = r"""
const src = require('fs').readFileSync(process.argv[2], 'utf8');
const cut = (a, z) => { const i = src.indexOf(a); if (i < 0) throw Error(a); return src.slice(i, src.indexOf(z, i)); };
const drafts = {}, S = {items: {f: JSON.parse(process.argv[3])}}, ERR = {save_barber_look_hair: 'THEIRS'}, draftOf = f => drafts[f] ||= {}, bbCount = x => Object.keys(x || {}).length;
eval(cut('  const bbHeld = ', '  function bbSection(').replace(/const (\w+) = /g, 'globalThis.$1 = ').replace('function bbDrop', 'globalThis.bbDrop = function'));
"""

    def node(self, js, items):
        r = subprocess.run(['node', '-e', self.JS + js, 'x', str(ROOT / 'ui' / 'app.js'), json.dumps(items)], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        return json.loads(r.stdout)

    def test_one_card_has_it_now(self):
        """The sets of one cut are worn as the same piece: only the one she wears is marked, and none without its band."""
        offer = B.OFFER['lucia']['style']
        got = self.node("const o = S.items.f; console.log(JSON.stringify(['e5b081a3', '140a2f46', 'a67523e5', '4c3b26b0', '302a68d6'].map(id => bbHeld(o, {id})?.id).concat(bbHeld(o, null))));", offer)
        self.assertEqual(got, [STYLE, None, 'a67523e5', BUN, BUN, None])

    def test_a_look_without_hair_takes_a_style_first(self):
        read = {'barber': {'characters': [{'key': 'lucia', 'bald': True}, {'key': 'jason'}]}}
        got = self.node("""const [c, j] = S.items.f.barber.characters, L = {recolour: false}, out = [bbBlock(c, 'style', {}), bbBlock(c, 'colour', {}), bbBlock(c, 'brows', {}), bbBlock(c, 'colour', {style: 'x'}),
  bbBlock(j, 'colour', {}), bbBlock({lookHair: L}, 'colour', {}), bbBlock({lookHair: L}, 'beard', {}), bbBlock({lookHair: L}, 'colour', {style: 'x'})];
draftOf('f').barber = {lucia: {style: 'a', colour: 'b'}, jason: {style: 'a', colour: 'b'}};
bbDrop('f', 'lucia', 'style'); bbDrop('f', 'jason', 'style'); out.push(structuredClone(drafts.f.barber)); bbDrop('f', 'jason', 'colour'); out.push(drafts.f); console.log(JSON.stringify(out));""", read)
        first = got[1]
        self.assertIn('hairstyle first', first)
        self.assertEqual(got, ['', first, first, '', '', 'THEIRS', '', '', {'jason': {'colour': 'b'}}, {}])

    def test_the_pages_say_it_calmly(self):
        """No problem card for a lost face or a look without hair: one line, on the pages of the hair, the tattoos and the
        eyes, and a line of its own on the Review list."""
        page = (ROOT / 'ui' / 'app.js').read_text(encoding='utf-8')
        part = lambda a, z: page[page.index(a):page.index(z, page.index(a))]  # noqa: E731
        barber = part('  function wdBarberStage(', '  function bbStaged(')
        self.assertIn('if (c.problem && !c.bald) return', barber)
        for stage in (barber, part('  function wdEyesStage(', '  function onEyes('), part('  function ttMain(', '\n  }\n')):
            self.assertIn('clMendAlong(s, who, ', stage)
        self.assertIn('.concat(clAlongReview(d, s.file))', page)


if __name__ == '__main__':
    unittest.main()

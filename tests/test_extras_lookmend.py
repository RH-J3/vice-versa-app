# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""A face the game took out of a save, and a person it has nothing to draw with (engine/lookmend.py): someone pasted who
isn't on the list goes in with their drawing data; the lost face goes back into every kind of save the game leaves behind,
as the player's own or as the person it was (whose it was: test_extras_lookwas.py); any look goes over such a save, and the
own look kept from before goes back byte for byte."""
import functools
import json
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import charlooks as L  # noqa: E402
import charlooksadd as A  # noqa: E402
import charlooksdata as C  # noqa: E402
import featurelib as fl  # noqa: E402
import items  # noqa: E402
import lookkits as K  # noqa: E402
import lookmend as M  # noqa: E402
import missions  # noqa: E402
import test_extras_unlisted as U  # noqa: E402
import test_mandysave_157 as MS  # noqa: E402

ALL = ['face', 'hair', 'body']
OWN_MAKEUP = '9f50f269'                                        # a make-up piece of Lucia's own
BOTH = M.FACE_SLOTS[:2]


def line(kits):
    return 'npc.1=0x4280000000000001|look:3,' + ','.join('=%s:7C50AD43' % k.upper() for k in kits)


def someone(who):
    """A person whose face, hair, skin and make-up no look here has, pasted as Kerosene saves one."""
    pool = U.by_role()
    kits = [pool[r][n] for r, n in (('head', 40), ('eyes', 41), ('hair', 42), ('haircolour', 3), ('complexion', 5), ('overlay', 60), ('decal', 7))]
    return A.build(who, line(kits))[0], kits


def go(b, who, person=None, **pick):
    with L.session_scope({(who, person['id']): person} if person else {}):
        return L.apply(b, {'experimental': True, who: pick})


def rewrite(b, who, slots, f):
    s = fl.Save(b)
    t = s.text(L.LOOKS)
    cuts = [(span, L._text(f(kits))) for slot, (span, kits) in L._slots(t, who).items() if slot in slots and kits is not None]
    for (a, z), new in sorted(cuts, reverse=True):
        t = t[:a] + new + t[z:]
    s.set_text(L.LOOKS, t)
    return s.build()


@functools.lru_cache(None)
def save():
    """A made-up save with both look records as the game fills them: a piece at every place, the same in both."""
    b = MS.save()
    for who in L.WHO:
        b = rewrite(b, who, BOTH, lambda kits, who=who: [(k, L.BASE) for k in M.LOOK[who].values()] + [x for x in kits if not L.group_of(who, x[0])])
    return b


@functools.lru_cache(None)
def lost(who, n):
    """{what is left: the save as the game writes it after a person it can't draw, PEOPLE[n]}: only the player's own
    pieces stay."""
    person = PEOPLE[n][1]
    on, _ = go(save(), who, person if person.get('imported') else None, preset=person['id'], parts=ALL)
    own = set(C.OWN[who]) | set(M.LOOK[who].values())
    keep = lambda kits: [x for x in kits if x[0] in own or not (L.ROLES.get(x[0]) or K.mark(x[0]) or x[0] in L._PRESET_KITS)]  # noqa: E731
    bare = lambda kits: [x for x in kits if not L.group_of(who, x[0])]  # noqa: E731
    return {'both': rewrite(on, who, BOTH + (L.WORN,), keep), 'worn kept': rewrite(on, who, BOTH, keep),
            'one': rewrite(on, who, BOTH[:1], keep), 'the other': rewrite(on, who, BOTH[1:], keep),
            'no look left': rewrite(on, who, BOTH + (L.WORN,), bare), 'nothing left': rewrite(on, who, BOTH, lambda kits: [])}


def read(b, who):
    return L.read(b, lazy=True)['characters'][who]


def look(b, who, slot=L.BASE_LOOK):
    return [k for k, _ in L._slots(fl.Save(b).text(L.LOOKS), who)[slot][1]]


def cached(b, who):
    return {L._kitid(e) for e in L.worn_state(fl.Save(b).text(L.LOOKS), who)['cache'][1]}


PEOPLE = (('lucia', someone('lucia')[0]), ('lucia', L.PRESETS[('lucia', 'vicki')]), ('jason', L.PRESETS[('jason', 'cal')]))


class Paste(unittest.TestCase):
    def test_someone_unlisted_brings_their_drawing_data(self):
        b = save()
        for who in L.WHO:
            with self.subTest(who):
                p, kits = someone(who)
                out, log = go(b, who, p, preset=p['id'], parts=ALL)
                self.assertEqual(log[0]['look'], p['id'])
                self.assertLessEqual(set(kits), set(look(out, who)))
                drawn = {k for k, _ in p['worn']}
                self.assertLessEqual(set(kits[:3]), drawn)                     # head, eyes, hair
                self.assertLessEqual(drawn, set(look(out, who, L.WORN)) & cached(out, who))
                c = read(out, who)
                self.assertEqual((c['now'], c.get('mend'), c['cacheMissing']), ('unlisted', None, False))
                self.assertEqual(go(out, who, p, preset=p['id'], parts=ALL), (out, []))
                self.assertEqual(go(out, who, restore=read(b, who)['own'])[0], b)

    def test_own_makeup_is_kept_and_theirs_written(self):
        kits = someone('lucia')[1]
        p, dropped = A.build('lucia', line(kits + [OWN_MAKEUP]))
        self.assertEqual(dropped, [{'kit': OWN_MAKEUP, 'reason': 'skin'}])
        self.assertIn(kits[5], [k for k, _ in p['face']])                      # their overlay

    def test_someone_listed_goes_in_as_if_picked(self):
        b = save()
        for who, pid in (('lucia', 'ali'), ('jason', 'abe_gonzales')):
            with self.subTest(pid):
                q = L.PRESETS[(who, pid)]
                p, dropped = A.build(who, line([k for g in L.GROUPS for k, _ in q[g]]))
                out, _ = go(b, who, p, preset=p['id'], parts=ALL)
                want, _ = go(b, who, preset=pid, parts=ALL)
                own = {d['kit'] for d in dropped}
                self.assertEqual(sorted(set(look(out, who)) - own), sorted(set(look(want, who)) - own))
                self.assertEqual(cached(out, who), cached(want, who))


class FaceBack(unittest.TestCase):
    def test_into_every_kind_of_save(self):
        b = save()
        for n, (who, person) in enumerate(PEOPLE):
            for left, bad in lost(who, n).items():
                with self.subTest(who=who, person=person['id'], left=left):
                    c, part = read(bad, who), left in ('one', 'the other')
                    self.assertEqual((c['problem'], c['mend']), ('no_look' if left.startswith('no') else None, 'part' if part else 'face'))
                    self.assertEqual(c['now'] == 'stripped', left in ('both', 'worn kept'))
                    self.assertIsNone(c['own'])                                # never kept as the own look
                    out, log = go(bad, who, repair='own')
                    self.assertEqual([(x['look'], x['repair'], x['experimental']) for x in log], [('repair', 'face', True)])
                    self.assertEqual(go(out, who, repair='own'), (out, []))
                    after = read(out, who)
                    self.assertNotIn('mend', after)
                    self.assertEqual(after['now'] in ('own', None), not part)
                    for slot in BOTH:
                        kits = look(out, who, slot)
                        self.assertTrue(any(L.is_head(who, k) for k in kits), '%08x' % slot)
                        places = {M.place(who, k) for k in kits}
                        self.assertFalse({M.place(who, k) for s in BOTH for k in look(bad, who, s)} - places - {None})
                        if not part:                                           # what the game left there stays
                            self.assertFalse(set(M.LOOK[who]) - places)
                            self.assertLessEqual(set(look(bad, who, slot)), set(kits))
                    if not part:
                        theirs = {k for g in L.GROUPS for k, _ in person[g]} - set(C.OWN[who]) - set(M.LOOK[who].values())
                        self.assertFalse(theirs & set(look(out, who, L.WORN)) if left != 'nothing left' else ())
                        self.assertFalse(theirs & cached(out, who))

    def test_as_the_person_it_was(self):
        """What the character wears and is drawn with still has the person: they go back whole, whether a look here has them
        or not, and not the player's own face."""
        for n, (who, person) in enumerate(PEOPLE):
            pid = '' if person.get('imported') else person['id']
            fresh, _ = go(save(), who, person if person.get('imported') else None, preset=person['id'], parts=ALL)
            for left, bad in lost(who, n).items():
                with self.subTest(who=who, person=person['id'], left=left):
                    if left in ('one', 'the other'):                           # a record still has the face: it is that one
                        self.assertNotIn('was', read(bad, who))
                        self.assertEqual(go(bad, who, repair='face')[0], go(bad, who, repair='own')[0])
                        continue
                    self.assertEqual(read(bad, who)['was'], {'id': pid, 'name': person['name'] if pid else '', 'sure': True})
                    out, log = go(bad, who, repair='face')
                    self.assertEqual([x['repair'] for x in log], ['face'])
                    self.assertEqual(log[0]['label'].startswith('Face put back ('), not pid)
                    self.assertEqual(go(out, who, repair='face'), (out, []))
                    after = read(out, who)
                    self.assertEqual((after['now'], after['cacheMissing'], 'mend' in after), (pid or 'unlisted', False, False))
                    self.assertEqual(cached(out, who), cached(fresh, who))
                    for slot in (*BOTH, L.WORN):                               # as somebody picked on a whole save
                        got, want = ({k for k in look(x, who, slot) if L.group_of(who, k)} for x in (out, fresh))
                        if pid or slot == L.WORN:
                            self.assertEqual(got, want, '%08x' % slot)
                            continue                                           # of someone no look has, what is drawn is known
                        self.assertLessEqual(want - got, {k for g in L.GROUPS for k, _ in person[g]} - {k for k, _ in person['worn']})
                        self.assertLessEqual(got - want, set(M.LOOK[who].values()))
                        self.assertFalse({p for p, k in M.LOOK[who].items() if L.group_of(who, k)} - {M.place(who, k) for k in got})

    def test_any_look_goes_over_it(self):
        b = save()
        for n, (who, person) in enumerate(PEOPLE):
            other = 'mandy' if who == 'lucia' else 'abe_gonzales'
            fresh, _ = go(b, who, preset=other, parts=ALL)
            for left, bad in lost(who, n).items():
                with self.subTest(who=who, person=person['id'], left=left):
                    out, log = go(bad, who, preset=other, parts=ALL, repair='face')
                    self.assertEqual((read(out, who)['now'], len(log), log[0]['look']), (other, 1, other))
                    mine = {k for g in ALL for k, _ in L.PRESETS[(who, other)][g]}
                    for slot in BOTH:
                        self.assertEqual(set(look(out, who, slot)) & mine, set(look(fresh, who, slot)) & mine)
                    self.assertEqual(go(out, who, preset=other, parts=ALL, repair='face'), (out, []))
                    if left.startswith('no'):                                  # as a new save from before the prologue
                        with self.assertRaisesRegex(fl.FeatureError, 'no_look'):
                            go(bad, who, preset=other, parts=ALL)
                    else:
                        self.assertEqual(read(go(bad, who, preset=other, parts=ALL)[0], who)['now'], other)

    def test_a_look_without_a_face_leaves_the_person(self):
        """Only the hair or the body of somebody else is picked: the lost face goes back as whose it was, and that look goes
        over it. The list of changes says both. With the player's own asked for, and nobody known, it is the player's own."""
        for n, (who, person) in enumerate(PEOPLE):
            other, bad = 'mandy' if who == 'lucia' else 'abe_gonzales', lost(who, n)['both']
            pid = '' if person.get('imported') else person['id']
            for part in ('hair', 'body'):
                if not L.PRESETS[(who, other)].get(part):
                    continue
                with self.subTest(who=who, person=person['id'], part=part):
                    out, log = go(bad, who, preset=other, parts=[part], repair='face')
                    self.assertEqual([x.get('repair') for x in log], ['face', None])
                    self.assertEqual(log[1]['look'], other)
                    then, _ = go(go(bad, who, repair='face')[0], who, preset=other, parts=[part])      # the same in two steps
                    self.assertEqual(out, then)
                    heads = {k for k, _ in person['face'] if L.is_head(who, k)}
                    self.assertTrue(heads)
                    for slot in BOTH:
                        self.assertLessEqual(heads, set(look(out, who, slot)))
                    self.assertEqual(go(out, who, preset=other, parts=[part], repair='face'), (out, []))
                    out, _ = go(bad, who, preset=other, parts=[part], repair='own')
                    self.assertFalse(heads & set(look(out, who)))
            if who == 'lucia':                                                 # the face of a third one covers whose it was
                pick = {'preset': other, 'parts': ['body'], 'faceFrom': 'missy', 'repair': 'face'}
                self.assertEqual(go(bad, who, **pick)[0], go(bad, who, **{**pick, 'repair': 'own'})[0])
            self.assertEqual(read(bad, who)['was']['id'], pid)

    def test_only_the_repair_is_written_when_the_look_was_there(self):
        """The person's look is still in one record: picking them again mends the other, and the list of changes says so."""
        bad = lost('jason', 2)['one']
        out, log = go(bad, 'jason', preset='cal', parts=ALL, repair='face')
        self.assertNotEqual(out, bad)
        self.assertEqual(len(log), 1)

    def test_the_kept_own_look_goes_back(self):
        b = save()
        for n, (who, person) in enumerate(PEOPLE):
            own = read(b, who)['own']
            for left, bad in lost(who, n).items():
                with self.subTest(who=who, person=person['id'], left=left):
                    said = L.restore_check(bad, who, own)
                    if left == 'nothing left':
                        self.assertTrue(said['match'] or said['anyway'])
                        continue
                    self.assertTrue(said['match'])
                    self.assertEqual(go(bad, who, restore=own)[0], b)

    def test_with_body_sliders(self):
        x = L.SLIDERS[0]
        for n in (1, 2):
            who, bad = PEOPLE[n][0], lost(PEOPLE[n][0], n)['both']
            out, _ = go(bad, who, repair='face', shape={x['id']: x['opts'][-1][1]})
            self.assertEqual(read(out, who)['shape'].get(x['id']), x['opts'][-1][1])

    def test_a_whole_save_is_left_alone(self):
        b = save()
        for who in L.WHO:
            self.assertFalse({'mend', 'was'} & set(read(b, who)))
            for what in ('face', 'own'):
                self.assertEqual(go(b, who, repair=what), (b, []))

    def test_refused(self):
        b = save()
        for bad in ({'repair': 'both'}, {'repair': 'face', 'parts': ALL}, {'repair': 'own', 'parts': ALL}, {'repair': 'drawing', 'preset': 'mandy', 'parts': ALL},
                    {'repair': 'face', 'restore': {'records': {}}}, {'repair': 'face', 'resetShape': True}):
            with self.subTest(bad), self.assertRaisesRegex(fl.FeatureError, 'bad_request'):
                go(b, 'lucia', **bad)


class Drawing(unittest.TestCase):
    def put_on(self, who):
        """Someone put on by another tool: in the look records, with nothing in the outfit worn and the render cache."""
        b = save()
        p, _ = someone(who)
        on, _ = go(b, who, p, preset=p['id'], parts=ALL)
        t0, t1 = fl.Save(b).text(L.LOOKS), fl.Save(on).text(L.LOOKS)
        want = {s: k for s, (_, k) in L._slots(t1, who).items()}
        self.assertNotEqual(t0, t1)
        return p, on, rewrite(b, who, BOTH, lambda kits: want[L.BASE_LOOK])

    def test_added(self):
        for who in L.WHO:
            with self.subTest(who):
                p, on, bare = self.put_on(who)
                self.assertEqual((read(bare, who)['now'], read(bare, who)['mend']), ('unlisted', 'drawing'))
                out, log = go(bare, who, repair='drawing')
                self.assertEqual((log[0]['label'], log[0]['repair']), ('Drawing data added (%s)' % who.capitalize(), 'drawing'))
                for slot in BOTH:
                    self.assertEqual(look(out, who, slot), look(bare, who, slot))
                self.assertEqual({k for k, _ in p['worn']} - cached(out, who), set())
                self.assertEqual(sorted(look(out, who, L.WORN)), sorted(look(on, who, L.WORN)))
                self.assertNotIn('mend', read(out, who))
                self.assertEqual(go(out, who, repair='drawing'), (out, []))

    def test_with_body_sliders(self):
        x = L.SLIDERS[0]
        _, _, bare = self.put_on('lucia')
        out, _ = go(bare, 'lucia', repair='drawing', shape={x['id']: x['opts'][0][1]})
        self.assertEqual(read(out, 'lucia')['shape'].get(x['id']), x['opts'][0][1])
        self.assertNotIn('mend', read(out, 'lucia'))

    def test_not_for_the_own_face(self):
        with self.assertRaisesRegex(fl.FeatureError, 'no_look'):
            go(save(), 'lucia', repair='drawing')


class Places(unittest.TestCase):
    def test_one_piece_a_place(self):
        for who in L.WHO:
            self.assertEqual(set(M.LOOK[who]), set(M.PLACES[who]))
            self.assertEqual(len(set(M.LOOK[who].values())), len(M.LOOK[who]))
            for place, kit in M.LOOK[who].items():
                self.assertIn(kit, M.PLACES[who][place].split())
                self.assertEqual(M.place(who, kit), place)
            self.assertEqual({L.ROLES.get(k) or C.OWN[who].get(k) for k in M.LOOK[who].values() if L.is_head(who, k)}, {'head', 'eyes'})
            self.assertFalse([k for k in M.LOOK[who].values() if int(k, 16) in items.ITEMS and not L.group_of(who, k)])


PAGE_JS = r"""
const fs = require('node:fs'), vm = require('node:vm');
const js = fs.readFileSync(process.argv[2], 'utf8'), R = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const src = js.slice(js.indexOf('  // ---- Character looks'), js.indexOf('  // ---- Experimental options'));
const ctx = {
  S: {items: {f: {charLooks: R}}, wd: {}, slot: 'f', tab: 'body'}, esc: v => String(v ?? ''), ic: n => '', T: s => s, nf: new Intl.NumberFormat('en-US'),
  riskTag: () => '', isAuto: () => false, testedBadge: () => '', sign: () => '', ON: true, WD_EXP_GO: '', wd3Fold: (k, s, b) => b, available: () => false,
  wd3Problem: x => `<problem ${x.title}|${x.fix}|${x.acts}>`, ERR: {}, D: {}, draftOf: () => ctx.D, mdFreeSlot: () => '', ofLeft: () => 0, slotOf: () => ({file: 'f'}), toast() {},
  whoName: w => (w === 'jason' ? 'Jason' : 'Lucia'), paName: () => '', wdRender() {}, $: () => null, CSS: {escape: s => s}, localStorage: {getItem: () => null, setItem() {}},
  api: async () => null, setTimeout() {}, confirm: () => true, JSON, Object, Array, Number, Promise, console,
};
ctx.wdExp = () => ctx.ON;
vm.runInNewContext(src + '\nthis.X = {onCharLooks, onCharLooksSlider, clEdit, clMend, clProblemCard, clFaceless, clReview};', ctx);
const A = ctx.X, s = {file: 'f'}, c = R.characters.lucia, slider = R.sliders[0], out = {};
const pick = () => A.clEdit(ctx.D.charLooks).lucia || null, act = (a, d = {}) => A.onCharLooks(a, {dataset: {who: 'lucia', ...d}});
const slide = () => A.onCharLooksSlider({dataset: {who: 'lucia', clSlider: slider.id}, value: 1}, true);
const card = () => (c.problem ? A.clProblemCard('lucia', c, s, ctx.ON, 'cl') : A.clMend(s, 'lucia', c, pick(), ctx.ON, 'cl'));
(async () => {
  out.card = card();
  ctx.ON = false; out.off = card(); await act('cl-repair', {what: 'face'}); out.offPick = pick(); ctx.ON = true;
  await act('cl-repair', {what: c.mend === 'drawing' ? 'drawing' : 'face'}); out.repair = pick(); out.picked = A.clMend(s, 'lucia', c, pick(), true, 'cl');
  slide(); out.withSlider = pick(); out.pickedWithSlider = A.clMend(s, 'lucia', c, pick(), true, 'cl');
  await act('cl-unpick'); out.unpicked = pick();
  ctx.D = {}; slide(); out.sliderAlone = pick();
  ctx.D = {}; await act('cl-use', {id: 'mandy'}); out.look = pick(); out.lookCard = A.clMend(s, 'lucia', c, pick(), true, 'cl');
  ctx.D = {charLooks: {lucia: {preset: 'mandy', parts: ['hair'], ...(out.look?.repair ? {repair: out.look.repair} : {})}}};
  out.hairCard = A.clMend(s, 'lucia', c, pick(), true, 'cl'); out.hairReview = A.clReview(ctx.D.charLooks, 'f').map(x => x.label);
  ctx.D = {}; await act('cl-sl-reset'); out.reset = pick();
  ctx.D = {}; await act('cl-repair', {what: 'own'}); out.own = pick(); out.ownPicked = A.clMend(s, 'lucia', c, pick(), true, 'cl');
  await act('cl-sl-reset'); out.ownReset = pick(); ctx.D = {}; await act('cl-was', {id: 'mandy'}); out.asked = pick();
  console.log(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
"""


class Page(unittest.TestCase):
    def page(self, b, was=None):
        """What the page shows of a save and sends from it. was: in place of what the engine says of whose face it was."""
        got = L.read(b)
        if was is not None:
            got['characters']['lucia']['was'] = was
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'page.js').write_text(PAGE_JS, encoding='utf-8')
            (Path(d) / 'read.json').write_text(json.dumps(got), encoding='utf-8')
            r = subprocess.run(['node', str(Path(d) / 'page.js'), str(ROOT / 'ui' / 'app.js'), str(Path(d) / 'read.json')], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        return json.loads(r.stdout)

    def test_the_button(self):
        saves = lost('lucia', 0)
        for left, bad in saves.items():
            with self.subTest(left):
                o, part = self.page(bad), left in ('one', 'the other')
                self.assertIn('cl-repair', o['card'])
                self.assertEqual('<problem' in o['card'], left.startswith('no'))   # (a new save, or a lost face: this one can't tell)
                self.assertNotIn('disabled', o['off'])                         # it works without the Experimental switch
                self.assertEqual(o['offPick'], {'repair': 'face'})
                self.assertEqual(o['repair'], {'repair': 'face'})
                self.assertIn('when you save', o['picked'])
                self.assertEqual((o['withSlider']['repair'], len(o['withSlider']['shape'])), ('face', 1))
                self.assertEqual(o['lookCard'], '')
                if part:                                                       # the save has a face: a look as ever, a slider mends
                    self.assertEqual((o['sliderAlone'].get('repair'), o['look'].get('repair'), o['reset']), ('face', None, {'resetShape': True}))
                    self.assertNotIn('mend', read(L.apply(bad, {'experimental': True, 'lucia': o['sliderAlone']})[0], 'lucia'))
                    continue
                self.assertIsNone(o['unpicked'])                               # and what came along with the face
                for k in ('sliderAlone', 'look', 'reset'):                     # nothing goes into a save without a face
                    self.assertEqual(o[k]['repair'], 'face', k)
                for k in ('repair', 'withSlider', 'sliderAlone', 'look'):      # and the engine takes what the page sends
                    self.assertTrue(L.apply(bad, {'experimental': True, 'lucia': o[k]})[1], k)

    def test_a_phone_opens_at_the_button(self):
        """On a phone a page starts with its list, and the page itself comes after a tap. Not here: the frame finds the
        card by its class and opens the page at once."""
        bad = next(iter(lost('lucia', 0).values()))
        self.assertIn('<div class="cl-mend">', self.page(bad)['card'])
        nav = (ROOT / 'ui' / 'extras-nav.js').read_text(encoding='utf-8')
        self.assertRegex(nav, r"if \(fresh && .*\$\$\('\.cl-mend', p\).*classList\.add\('vm-detail'\)")

    def test_the_drawing_data(self):
        _, _, bare = Drawing().put_on('lucia')
        o = self.page(bare)
        self.assertIn('data-what="drawing"', o['card'])
        self.assertEqual(o['repair'], {'repair': 'drawing'})
        self.assertEqual(o['unpicked'], o['withSlider'])                       # it comes along with a slider, and not with a look
        self.assertEqual((o['sliderAlone']['repair'], o['look'].get('repair')), ('drawing', None))
        self.assertNotIn('mend', read(L.apply(bare, {'experimental': True, 'lucia': o['sliderAlone']})[0], 'lucia'))

    def test_one_line_and_no_box(self):
        """Past the prologue a save without a face is no error: the page says in one line that the face comes back, and by
        itself, with any edit. Before its end there is no face yet, and nothing to put back."""
        for left in ('both', 'no look left', 'nothing left'):
            with self.subTest(left), mock.patch.object(missions, '_records', return_value={M.PROLOGUE[0]: 3}):
                bad = lost('lucia', 0)[left]
                o, c = self.page(bad), read(bad, 'lucia')
                self.assertEqual((c['problem'], c['now'], c['mend'], 'fresh' in c), (None, 'stripped', 'face', False))
                self.assertRegex(o['card'], r'^<div class="cl-mend"><div class="cl-mend-t"><p>[^<]+</p></div><div class="cl-mend-go"><button [^>]*data-act="cl-repair"')
                self.assertEqual(o['pickedWithSlider'], '')                    # it goes with the slider, not by itself
                self.assertIn('cl-unpick', o['picked'])
                for k in ('sliderAlone', 'look', 'reset'):
                    self.assertEqual(o[k]['repair'], 'face', k)
                self.assertNotIn('mend', read(L.apply(bad, {'experimental': True, 'lucia': o['sliderAlone']})[0], 'lucia'))
        for left in ('no look left', 'nothing left'):
            with self.subTest(left, new=True), mock.patch.object(missions, '_records', return_value={0x03da4607: 1}):
                bad = lost('lucia', 0)[left]
                c = read(bad, 'lucia')
                self.assertEqual((c['problem'], c['now'], c['fresh'], 'mend' in c), ('no_look', None, True, False))
                self.assertRegex(self.page(bad)['card'], r'^<problem [^|]*after the prologue\|Play past[^|]*\|>$')
        self.assertIsNone(M.begun(b'nothing'))
        page = (ROOT / 'ui' / 'app.js').read_text(encoding='utf-8')
        page = page[page.index('function panelBodySliders('):page.index('function bsOpen(')]
        self.assertIn('clSliders(s, who, R, c, pick, on || !!pick, true)', page)     # the sliders move at once

    def test_whose_face_it_was(self):
        """The card names the person whose face the game took out, with a button for that face and one for the player's own.
        Someone no list knows has no name; where a few people fit it is the player's own, and the page shows them to pick."""
        with mock.patch.object(missions, '_records', return_value={M.PROLOGUE[0]: 3}):
            bad = lost('lucia', 1)['both']
            o = self.page(bad)
        self.assertIn('<b data-no-i18n>Vicki</b>', o['card'])
        self.assertRegex(o['card'], r'data-act="cl-repair" data-what="face".*data-act="cl-repair" data-what="own"')
        self.assertIn('<b data-no-i18n>Vicki</b>', o['picked'])
        self.assertEqual((o['repair'], o['own'], o['ownReset']['repair']), ({'repair': 'face'}, {'repair': 'own'}, 'own'))
        self.assertNotIn('Vicki', o['ownPicked'])
        self.assertIn('<b data-no-i18n>Vicki</b>', o['hairCard'])              # only the hair of a look: hers is the face that stays
        self.assertNotIn('cl-unpick', o['hairCard'])
        self.assertEqual(o['hairReview'], ['Lucia gets this face back: Vicki', 'Lucia will look like Mandy'])
        self.assertIsNone(o['asked'])                                          # nobody was asked here
        o = self.page(bad, {'id': '', 'name': '', 'sure': True})
        self.assertNotIn('<b ', o['card'])
        self.assertIn('data-what="own"', o['card'])
        self.assertIn('when you save', o['picked'])
        o = self.page(bad, {'maybe': [{'id': 'mandy', 'name': 'Mandy'}, {'id': 'vicki', 'name': 'Vicki'}]})
        self.assertEqual(o['card'].count('data-act="cl-was"'), 2)
        self.assertNotIn('data-what="own"', o['card'])                         # the one button is the own face
        self.assertEqual((o['repair'], o['asked']), ({'repair': 'face'}, {'preset': 'mandy', 'parts': ALL, 'repair': 'face'}))


if __name__ == '__main__':
    unittest.main()

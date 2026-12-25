# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The skin of the body that goes with another character's face (engine/bodymatch.py): what the table says, what goes into a
save and where, the player who has somebody else's face on already, the way back byte for byte, and the box on the page."""
import collections
import functools
import json
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import test_npcswap_159 as NS  # noqa: E402  (puts engine/ on the path)
import bodymatch as M  # noqa: E402
import bodymatchdata as D  # noqa: E402
import charlooks as L  # noqa: E402
import charlooksdata as C  # noqa: E402
import featurelib as fl  # noqa: E402
import lookmend as LM  # noqa: E402
import test_extras_lookmend as T  # noqa: E402

UI = HERE.parent / 'ui'
FACE = ['face', 'hair']
OTHER_PIECES = ('c4a50ff5', '5ba5864b')                        # Lucia's second piece of skin for either half of the body


def plain(who, tone):
    """The first person here whose face has this skin and who brings no body. (No deep one for Lucia: those bring theirs.)"""
    t = {'tone': M.TONES.index(tone)}
    return next(i for body in ({}, {'bodyTone': t['tone']}) for (w, i), p in L.PRESETS.items() if w == who and M.entry(p) == {**t, **body})


def go(b, who, **pick):
    return L.apply(b, {'experimental': True, who: pick})


def kits(b, who, slot=L.BASE_LOOK):
    return L._slots(fl.Save(b).text(L.LOOKS), who)[slot][1] or []


def rest(who, ks):
    return sorted(x for x in ks if M._at(who, x[0]) is None)


def skin(b, who):
    return L.read(b, lazy=True)['characters'][who]['skin']


@functools.lru_cache(None)
def on(who, tone):
    """The made-up save with that person's face and hair on, the way every version before this one put them on."""
    return go(T.save(), who, preset=plain(who, tone), parts=FACE)[0]


class Table(unittest.TestCase):
    def test_every_skin_has_its_bodies(self):
        self.assertEqual(len(M.TONES), 6)
        for who in L.WHO:
            seen = collections.defaultdict(set)
            for tone, older, _build, up, low in D.BODIES[who]:
                self.assertIn(tone, M.TONES)
                self.assertEqual((LM.place(who, up), LM.place(who, low)), (M.UPPER, M.LOWER), (up, low))
                self.assertEqual((L.ROLES.get(up) or C.OWN[who][up], L.ROLES.get(low) or C.OWN[who][low]), ('hands', 'feet'))
                seen[up].add(tone), seen[low].add(tone)
            self.assertEqual([k for k, tones in seen.items() if len(tones) > 1], [])
            self.assertEqual({t for t, older, *_ in D.BODIES[who] if not older}, set(M.TONES))
            self.assertFalse(set(OTHER_PIECES) & set(seen))
            self.assertEqual([M._at(who, k) for k in OTHER_PIECES], [None, None])
            tone, up, low = M.OWN[who]
            self.assertEqual((C.OWN[who][up], C.OWN[who][low], M.pair_tone(who, (up, low))), ('hands', 'feet', tone))
            heads = [k for ks in D.HEADS[who].values() for k in ks.split()]
            self.assertEqual(len(heads), len(set(heads)))
        for t, k in M.SHADE.items():
            self.assertEqual(L.ROLES.get(k), 'complexion', t)                  # (so it goes out again with the look)

    def test_the_looks_with_a_body(self):
        """The rule the table is made from, on every look that brings a body: it has the skin of the face's neck."""
        known, odd = 0, []
        for (who, i), p in L.PRESETS.items():
            e = M.entry(p)
            if i != 'own' and 'bodyTone' in e:
                known += 1
                if e['bodyTone'] != e.get('tone'):
                    odd.append(i)
        self.assertGreater(known, 200)
        self.assertEqual(sorted(odd), ['arnica', 'donnie', 'kyle_monster'])     # another skin, one made for him alone, a costume

    def test_what_the_page_is_told(self):
        said = L.read(T.save())['presets']
        by = {(w, p['id']): p for w in L.WHO for p in said[w]}
        self.assertEqual((by['lucia', 'mandy']['tone'], by['lucia', 'mandy']['bodyTone']), (1, 1))
        self.assertEqual((by['lucia', 'missy']['tone'], 'bodyTone' in by['lucia', 'missy']), (1, False))
        self.assertNotIn('tone', by['jason', 'kyle_monster'])
        self.assertEqual(by['lucia', 'missy']['lookNote'], L.FACE_SKIN_NOTE)      # the page says how the two go together
        self.assertEqual(by['jason', 'alien_npc15']['lookNote'] if ('jason', 'alien_npc15') in by else L.FACE_LOOK_NOTE, L.FACE_LOOK_NOTE)
        for who in L.WHO:
            self.assertEqual(skin(T.save(), who), {'face': None, 'body': M.TONES.index(M.OWN[who][0])})      # nobody else's face
            self.assertEqual(skin(on(who, 'brown'), who), {'face': 4, 'body': M.TONES.index(M.OWN[who][0])})


class Write(unittest.TestCase):
    def test_each_skin(self):
        """A face of each skin: the two pieces that go with it at their places in the look records, in the outfit worn and in
        the drawing data; everything else as the look alone writes it; and all of it out again."""
        b = T.save()
        for who in L.WHO:
            own = L.read(b, lazy=True)['characters'][who]['own']
            for tone in M.TONES:
                with self.subTest(who=who, tone=tone):
                    pick = {'preset': plain(who, tone), 'parts': FACE, 'bodySkin': 'face'}
                    out, log = go(b, who, **pick)
                    alone = on(who, tone)
                    if tone == M.OWN[who][0]:
                        self.assertEqual((out, 'bodySkin' in log[0]), (alone, False))      # the player's own body has it
                        continue
                    two = tuple(log[0]['bodySkin']['pair'])
                    self.assertEqual(two, M.pair(who, L.PRESETS[who, pick['preset']]['body'])
                                     or next((up, low) for t, old, _b, up, low in D.BODIES[who] if t == tone and not old))
                    for slot in LM.FACE_SLOTS[:2]:
                        now = kits(out, who, slot)
                        self.assertEqual(M.pair(who, now), two)
                        self.assertEqual(sorted(M._at(who, k) for k, _ in now if M._at(who, k)), sorted((M.UPPER, M.LOWER, M.SETTING)))
                        self.assertEqual(rest(who, now), rest(who, kits(alone, who, slot)))
                    worn, drawn = [k for k, _ in kits(out, who, L.WORN)], T.cached(out, who)
                    self.assertTrue(set(two) <= set(worn) and set(two) <= drawn)
                    self.assertFalse(set(M.OWN[who][1:]) & set(worn))
                    self.assertEqual(skin(out, who), {'face': M.TONES.index(tone), 'body': M.TONES.index(tone)})
                    self.assertEqual(L.read(out, lazy=True)['characters'][who]['now'], pick['preset'])
                    self.assertEqual(go(out, who, **pick), (out, []))
                    self.assertEqual(go(out, who, restore=own)[0], b)

    def test_a_look_with_its_own_body_is_written_as_ever(self):
        b = T.save()
        for who, i in (('lucia', 'mandy'), ('lucia', 'vicki'), ('lucia', 'andrea'), ('jason', 'cal'), ('jason', 'dook'), ('jason', 'kyle_monster')):
            with self.subTest(i):
                parts = [g for g in L.GROUPS if L.PRESETS[who, i].get(g)]
                self.assertEqual(go(b, who, preset=i, parts=parts, bodySkin='face'), go(b, who, preset=i, parts=parts))

    def test_its_own_skin_first(self):
        """Without its body a look gives the skin of that body to the player's."""
        out, log = go(T.save(), 'lucia', preset='mandy', parts=['face'], bodySkin='face')
        self.assertEqual(tuple(log[0]['bodySkin']['pair']), M.pair('lucia', L.PRESETS['lucia', 'mandy']['body']))
        self.assertEqual(skin(out, 'lucia'), {'face': 1, 'body': 1})

    def test_the_body_keeps_its_shape(self):
        b, i, x = T.save(), plain('lucia', 'brown'), L.SLIDERS[0]
        shape = {x['id']: x['opts'][-1][1]}
        out, log = go(b, 'lucia', preset=i, parts=FACE, bodySkin='face', shape=shape)
        self.assertEqual(log[0]['sliders'], 1)
        self.assertEqual(L.read(out, lazy=True)['characters']['lucia']['shape'], shape)
        self.assertEqual(skin(out, 'lucia'), {'face': 4, 'body': 4})
        self.assertEqual(rest('lucia', kits(out, 'lucia')), rest('lucia', kits(go(b, 'lucia', preset=i, parts=FACE, shape=shape)[0], 'lucia')))

    def test_the_face_of_a_second_look(self):
        """Mandy's body and hair with somebody else's face: her body gets the skin of that face, and nothing else changes."""
        b, i = T.save(), plain('lucia', 'brown')
        pick = {'preset': 'mandy', 'parts': ['hair', 'body'], 'faceFrom': i}
        out, alone = go(b, 'lucia', **pick, bodySkin='face')[0], go(b, 'lucia', **pick)[0]
        self.assertEqual((skin(alone, 'lucia'), skin(out, 'lucia')), ({'face': 4, 'body': 1}, {'face': 4, 'body': 4}))
        self.assertEqual(rest('lucia', kits(out, 'lucia')), rest('lucia', kits(alone, 'lucia')))

    def test_somebody_who_is_on_already(self):
        for who in L.WHO:
            with self.subTest(who):
                old = on(who, 'brown')
                out, log = go(old, who, bodySkin='face')
                self.assertEqual((log[0]['look'], log[0]['parts'], log[0]['bodySkin']['tone']), ('repair', [], 'brown'))
                self.assertEqual(skin(out, who), {'face': 4, 'body': 4})
                at_once = go(T.save(), who, preset=plain(who, 'brown'), parts=FACE, bodySkin='face')[0]
                self.assertEqual(sorted(kits(out, who)), sorted(kits(at_once, who)))
                self.assertLessEqual(set(log[0]['bodySkin']['pair']), T.cached(out, who) & {k for k, _ in kits(out, who, L.WORN)})
                self.assertEqual(go(out, who, bodySkin='face'), (out, []))
                self.assertEqual(L.read(out, lazy=True)['characters'][who]['now'], plain(who, 'brown'))
        x = L.SLIDERS[0]
        out, log = go(on('lucia', 'brown'), 'lucia', bodySkin='face', shape={x['id']: x['opts'][-1][1]})
        self.assertEqual((log[0]['sliders'], skin(out, 'lucia')['body']), (1, 4))

    def test_lucias_second_pair(self):
        """The game has two pairs of her own skin: either is hers, and neither is changed for a face of her colour."""
        up, low = '6675a3a8', '06bed6f8'
        self.assertEqual({C.OWN['lucia'].get(up), C.OWN['lucia'].get(low)}, {'hands', 'feet'})
        swap = {M.OWN['lucia'][1]: up, M.OWN['lucia'][2]: low}
        b = T.rewrite(T.save(), 'lucia', T.BOTH, lambda ks: [(swap.get(k, k), st) for k, st in ks])
        self.assertEqual(skin(b, 'lucia')['body'], 3)
        i = plain('lucia', 'olive')
        self.assertEqual(go(b, 'lucia', preset=i, parts=FACE, bodySkin='face')[0], go(b, 'lucia', preset=i, parts=FACE)[0])
        out = go(b, 'lucia', preset=plain('lucia', 'rose'), parts=FACE, bodySkin='face')[0]
        self.assertEqual(skin(out, 'lucia'), {'face': 1, 'body': 1})
        self.assertFalse({up, low} & {k for k, _ in kits(out, 'lucia')})

    def test_a_lost_face_goes_back_with_its_skin(self):
        """The game took the person out: they go back first, and the body gets the skin of whoever that is."""
        for who in L.WHO:
            with self.subTest(who):
                b, i = on(who, 'brown'), plain(who, 'brown')
                theirs = {k for g in L.GROUPS for k, _ in L.PRESETS[who, i][g]} - set(C.OWN[who])
                bad = T.rewrite(b, who, T.BOTH, lambda ks: [x for x in ks if x[0] not in theirs])      # the outfit worn still has them
                self.assertEqual(L.read(bad, lazy=True)['characters'][who]['now'], 'stripped')
                out, log = go(bad, who, repair='face', bodySkin='face')
                c = L.read(out, lazy=True)['characters'][who]
                self.assertEqual((c['now'], c['skin'], [x.get('look') for x in log]), (i, {'face': 4, 'body': 4}, [i, 'repair']))
                out, log = go(bad, who, repair='own', bodySkin='face')               # the player's own: nothing to match
                self.assertEqual((L.read(out, lazy=True)['characters'][who]['now'], len(log)), ('own', 1))

    def test_what_is_refused(self):
        b, i = T.save(), plain('lucia', 'brown')
        for pick, why in (({'bodySkin': 'x', 'preset': i}, 'bad_request'), ({'bodySkin': True, 'preset': i}, 'bad_request'), ({'bodySkin': 'face', 'preset': i, 'ownSkin': True}, 'bad_request'),
                          ({'bodySkin': 'face', 'size': 5}, 'bad_request'), ({'bodySkin': 'face', 'restore': {}}, 'bad_request'), ({'bodySkin': 'x', 'repair': 'face'}, 'bad_request'),
                          ({'bodySkin': 'face'}, 'no_look')):                        # nobody else's face is on
            with self.subTest(pick), self.assertRaises(fl.FeatureError) as e:
                go(b, 'lucia', **pick)
            self.assertEqual(str(e.exception), why)


STEPS = r"""
  const who = 'lucia', c = R.characters.lucia, at = id => ({dataset: {who, id}}), pick = () => ctx.D.charLooks?.lucia || null, page = () => A.panelNpcSwap({file: 'f', applied: null});
  const box = h => (h.match(/<label class="check cl-bodyskin">[\s\S]*?<\/label>/g) || []), tones = h => (h.match(/<svg class="cl-bust"[\s\S]*?<\/svg>/) || [''])[0].match(/class="t\w"/g);
  ctx.S.wd.exp = true; ctx.S.wd.nsLimit = 5000;
  const {brown, sand, olive} = R.ids;
  out.none = box(page()).length;
  const drawn = () => { const x = A.ndSkin('f', who); return x && [x.face, x.body, x.own]; };           // what the 3D view is told
  out.drawn = [drawn()];
  await A.onNpcSwap('ns-use', at(brown)); out.drawn.push(drawn()); out.on = pick(); out.box = box(page()); out.tones = tones(out.box[0]); out.html = page();
  out.review = A.clReview(ctx.D.charLooks, 'f').map(x => x.label);
  A.onCharLooksBodySkin({checked: false, dataset: {who}}); out.drawn.push(drawn()); out.off = pick(); out.offTones = tones(box(page())[0]); out.offHtml = page();
  A.onCharLooksPart({checked: false, dataset: {who, clPart: 'hair'}}); out.stays = pick();             // the same face: it stays as it was
  A.onCharLooksPart({checked: true, dataset: {who, clPart: 'hair'}});
  await A.onNpcSwap('ns-use', at(sand)); out.next = pick();                                              // and off for the next one too
  A.onCharLooksBodySkin({checked: true, dataset: {who}});
  await A.onNpcSwap('ns-use', at(brown)); out.again = pick();
  await A.onNpcSwap('ns-use', at(olive)); out.fits = pick(); out.fitsBox = box(page()).length; out.fitsHtml = page();
  ctx.S.wd.clParts = {};                                                                                // (the boxes as they start)
  await A.onNpcSwap('ns-use', at('mandy')); out.drawn.push(drawn()); out.body = pick(); out.bodyBox = box(page()).length;
  A.onCharLooksPart({checked: false, dataset: {who, clPart: 'body'}}); out.noBody = pick();             // her body stays out: its skin comes
  await A.onNpcSwap('ns-unpick', at('mandy')); out.gone = pick();
  // somebody is on already
  c.skin = {face: 4, body: 3}; c.now = brown; out.drawn.push(drawn());
  out.line = page(); await A.onCharLooks('cl-skin', at()); out.drawn.push(drawn()); out.lone = pick(); out.lineOn = page(); out.loneReview = A.clReview(ctx.D.charLooks, 'f').map(x => x.label);
  out.count = A.nsCount(ctx.D);
  await A.onCharLooks('cl-skin-x', at()); out.loneOff = pick();
  await A.onNpcSwap('ns-own', at()); out.drawn.push(drawn()); ctx.D = {};
  ctx.S.wd.exp = false; await A.onCharLooks('cl-skin', at()); out.locked = pick();
  out.sent = [A.clSent({feature: 'charlooks', character: 'lucia', look: 'repair', label: 'Body skin matched to the face (Lucia)', parts: [], bodySkin: {tone: 'brown'}}), A.clSentSkin({feature: 'charlooks', character: 'jason', look: 'missy', parts: ['face'], bodySkin: {tone: 'rose'}}), A.clSentSkin({feature: 'charlooks', character: 'jason', look: 'missy', parts: ['face']})];
  console.log(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
"""


@unittest.skipUnless(NS.shutil.which('node'), 'Node.js is not installed')
class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        js = NS.PAGE_JS[:NS.PAGE_JS.index('  // Experimental options off: the switch')] + STEPS
        js = js.replace('clEdit, MC, NS_FILTERS}', 'clEdit, clSentSkin, onCharLooksBodySkin, onCharLooksPart, ndSkin, MC, NS_FILTERS}')
        cls.ids = {t: plain('lucia', t) for t in ('brown', 'sand', 'olive')}
        got = json.dumps({**L.read(T.save()), 'ids': cls.ids})
        proc = subprocess.run(['node', '-e', js, str(UI / 'app.js'), '/dev/stdin'], input=got, capture_output=True, text=True, encoding='utf-8', timeout=120)
        assert proc.returncode == 0, proc.stderr[-3000:]
        cls.r = json.loads(proc.stdout)

    def test_a_new_face_brings_it_along(self):
        r = self.r
        self.assertEqual(r['none'], 0)
        self.assertEqual(r['on'], {'preset': self.ids['brown'], 'parts': FACE, 'bodySkin': 'face'})
        self.assertEqual((len(r['box']), 'checked' in r['box'][0], r['tones']), (1, True, ['class="t4"', 'class="t4"']))
        self.assertIn('The body takes the skin colour of this face.', r['html'])
        self.assertIn('Lucia’s own body stays, with the skin colour of this face.', r['html'])
        self.assertIn('Lucia’s body gets the skin colour of the face', r['review'])

    def test_the_box(self):
        r = self.r
        self.assertEqual((r['off'], r['offTones']), ({'preset': self.ids['brown'], 'parts': FACE}, ['class="t3"', 'class="t4"']))
        self.assertIn('so a line can show at the neck', r['offHtml'])
        self.assertIn('so the head can be another skin tone than the body', r['offHtml'])
        self.assertEqual(r['stays'], {'preset': self.ids['brown'], 'parts': ['face']})
        self.assertNotIn('bodySkin', r['next'])
        self.assertEqual(r['again'].get('bodySkin'), 'face')

    def test_nothing_to_match(self):
        r = self.r
        self.assertEqual((r['fits'], r['fitsBox']), ({'preset': self.ids['olive'], 'parts': FACE}, 0))
        self.assertIn('Lucia’s body and skin stay, and they go with this face.', r['fitsHtml'])
        self.assertEqual((r['body'], r['bodyBox']), ({'preset': 'mandy', 'parts': ['face', 'hair', 'body', 'outfit']}, 0))
        self.assertEqual((r['noBody'], r['gone']), ({'preset': 'mandy', 'parts': FACE + ['outfit'], 'bodySkin': 'face'}, None))

    def test_somebody_who_is_on_already(self):
        r = self.r
        self.assertRegex(r['line'], r'<div class="cl-mend cl-skin-line">[\s\S]*?The face and the body have different skin colours\.[\s\S]*?data-act="ns-skin"')
        self.assertEqual((r['lone'], r['count'], r['loneReview'], r['loneOff'], r['locked']), ({'bodySkin': 'face'}, 1, ['Lucia’s body gets the skin colour of the face'], None, None))
        self.assertRegex(r['lineOn'], r'Lucia’s body gets the skin colour of the face when you save\.[\s\S]*?data-act="ns-skin-x"')
        self.assertNotIn('cl-skin-line', r['lineOn'])

    def test_what_the_3d_view_is_told(self):
        """The skin of the face and of the body, with the pick that isn't saved yet; nothing for the player's own look."""
        mandy = M.entry({**L.PRESETS['lucia', 'mandy'], 'who': 'lucia'})
        self.assertEqual(self.r['drawn'], [[None, 3, 3], [4, 4, 3], [4, 3, 3], [mandy['tone'], mandy['bodyTone'], 3], [4, 3, 3], [4, 4, 3], None])

    def test_the_list_of_what_is_sent(self):
        a, b, none = self.r['sent']
        self.assertEqual((a['label'], b['label'], none), ('Lucia’s body gets the skin colour of the face', 'Jason’s body gets the skin colour of the face', None))

    def test_every_language_has_the_words(self):
        said = ['Match the body’s skin', 'The face and the body have different skin colours.', L.FACE_SKIN_NOTE.split('. ')[0] + '.', L.FACE_SKIN_NOTE.split('. ')[1]]
        said += [x.format(w) for w in ('Lucia', 'Jason') for x in ('{}’s body gets the skin colour of the face', '{}’s body gets the skin colour of the face when you save.', '{}’s body has the skin colour of the face in the save.')]
        for f in sorted((UI / 'i18n').glob('*.json')):
            words = json.loads(f.read_text(encoding='utf-8'))
            self.assertEqual([x for x in said if not words.get(x)], [], f.name)


@unittest.skipUnless(NS.shutil.which('node'), 'Node.js is not installed')
class View(unittest.TestCase):
    """The body on the stage has the skin it has in the save (ui/wardrobe/viewer-npc.js): the public 3D files give most people any other."""
    @classmethod
    def setUpClass(cls):
        js = """const fs = require('node:fs'), src = f => fs.readFileSync(process.argv[1] + '/' + f, 'utf8');
import('data:text/javascript;base64,' + Buffer.from(src('wardrobe/viewer-npc.js')).toString('base64')).then(N => {
  const word = (face, body, own, npc) => N.skinWord({face, body, own}, npc), of = (C, w) => { const x = N.skinOf(C, w, {head: 'neck'}); return x === 'neck' ? x : x && N.TONES.indexOf(x); };
  const npc = {npc: 'a', skin: []}, whole = {npc: 'b', skin: ['lower', 'upper']}, me = {};
  const cl = src('closet.js'), i = cl.indexOf('const buildOf = '), pic = (id, s) => new Function('host', cl.slice(i, cl.indexOf('\\n', cl.indexOf('const bodyOf = '))) + ' return bodyOf("lucia");')({base: {npcLook: () => ({id}), skinNow: () => s}});
  console.log(JSON.stringify({
    light: N.TONES.map(c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722),
    words: [word(4, 4, 3, true), word(4, 3, 3, true), word(null, 3, 3, true), word(null, 3, 3, false), word(4, 4, 3, false), word(4, 3, 3, false), word(null, 4, 3, false), word(4, null, 3, true), word(4, -1, 3, true), N.skinWord(null, true)],
    npc: ['', '4', '3x'].map(w => of(npc, w)), whole: ['', '4', '3x'].map(w => of(whole, w)), me: ['', '4x'].map(w => of(me, w)),
    legs: [[whole, 0.5], [whole, 0.7], [whole, 1.4], [whole, 1.6], [me, 0.5]].map(([C, x]) => N.skinOf(C, C === me ? '' : '4', {head: [1, 1, 1], lower: [1, x, 1]}, 'lower')?.join() || ''),
    head: ['maleek_rivers', 'a', ''].map(id => N.TONES.indexOf(N.skinOf({npc: id, skin: []}, '4', {head: [1, 1, 1]}, 'head'))),
    pics: [pic('', {face: null, body: 3, own: 3}), pic('a', {face: 4, body: 4, own: 3}), pic('a', {face: 4, body: 3, own: 3}), pic('', {face: 4, body: 3, own: 3}), pic('a', null)],
  }));
});"""
        proc = subprocess.run(['node', '-e', js, str(UI)], capture_output=True, text=True, encoding='utf-8', timeout=60)
        assert proc.returncode == 0, proc.stderr[-3000:]
        cls.r = json.loads(proc.stdout)

    def test_the_six_colours(self):
        light = self.r['light']
        self.assertEqual((len(light), light), (len(M.TONES), sorted(light, reverse=True)))

    def test_which_skin_is_meant(self):
        self.assertEqual(self.r['words'], ['4', '3x', '3', '', '', '3x', '4x', '', '', ''])

    def test_what_it_is_drawn_in(self):
        self.assertEqual(self.r['npc'], ['neck', 4, 3])                # the save's skin, or the one of the neck
        self.assertEqual(self.r['whole'], [None, None, 3])             # a file with their own skin, unless the save has another one
        self.assertEqual(self.r['me'], [None, 4])                      # the player

    def test_a_part_of_their_own_skin_far_from_the_neck(self):
        self.assertEqual(self.r['legs'], ['1,1,1', '', '', '1,1,1', ''])

    def test_the_one_file_with_another_mans_face(self):
        self.assertEqual(self.r['head'], [4, -1, -1])

    def test_a_kept_picture_belongs_to_a_skin(self):
        self.assertEqual(self.r['pics'], ['', 'a:4', 'a:3', ':3', 'a'])


if __name__ == '__main__':
    unittest.main()

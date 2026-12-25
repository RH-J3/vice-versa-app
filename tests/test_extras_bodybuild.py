# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The build of a body in the 3D view: what a look's kits say in numbers (engine/bodybuild.py), the body the page asks for with a
pick and moved sliders counted in (ui/app.js ndBody), the bones it comes to (ui/wardrobe/viewer-body.js), and what the stage does
with it (ui/wardrobe/viewer.js, ui/viewer3d.js). The clothes on such a body: test_extras_worn.py."""
import collections
import json
import subprocess
import unittest

import test_extras_bodymatch as BMT  # (puts engine/ on the path)
import bodybuild as B
import charlooks as L
import test_extras_lookmend as T
import test_npcswap_159 as NS

UI, go = BMT.UI, BMT.go
FACE = ['face', 'hair']


def build(b, who):
    return L.read(b, lazy=True)['characters'][who]['build']


def node(js, *args, given=None):
    proc = subprocess.run(['node', '-e', js, *map(str, args)], input=given, capture_output=True, text=True, encoding='utf-8', timeout=120)
    assert proc.returncode == 0, proc.stderr[-3000:]
    return json.loads(proc.stdout)


class Engine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.said = {(w, p['id']): p for w, ps in L.read(T.save())['presets'].items() for p in ps}

    def test_the_kits_of_the_whole_body(self):
        self.assertEqual(collections.Counter(L.SHAPE_LAYER.get(k) for k in B.WHOLE), {'2f4a4518': 21, '0fb7213c': 11})
        self.assertEqual(sorted(x for of, x in B.WHOLE.values() if of == 'Weight'), [i / 10 for i in range(-10, 11)])
        self.assertEqual(sorted(x for of, x in B.WHOLE.values() if of == 'Muscle'), [i / 10 for i in range(11)])
        self.assertEqual(L.SHAPE_LAYER.get(B.OTHERS[0]), B.BUILD)

    def test_the_kits_of_the_parts_are_the_sliders(self):
        self.assertEqual(sum(len(s['opts']) for s in L.SLIDERS), len(B.PART))
        for s in L.SLIDERS:
            for a, k in s['opts']:
                self.assertEqual(B.PART[k], (s['name'], a))

    def test_everybody_in_play_as(self):
        kinds, names = collections.Counter(), {s['name'] for s in L.SLIDERS}
        for (who, i), p in self.said.items():
            b = p.get('build')
            kinds['none' if b is None else 'own' if b.get('own') else 'numbers' if b else 'plain'] += 1
            if not b or b.get('own'):
                continue
            of, x = b.get('whole', ['Weight', 0])
            self.assertTrue(of in ('Weight', 'Muscle') and -1 <= x <= 1, (who, i))
            self.assertEqual({k for k, v in b.get('parts', {}).items() if k not in names or not -1 <= v <= 1}, set(), (who, i))
        self.assertGreater(kinds['numbers'], 380)
        self.assertGreater(kinds['none'], 2000)               # (people of the street and of missions bring no body)
        self.assertEqual((kinds['plain'], kinds['own']), (22, 3 - ('lucia', 'alien_npc15' not in self.said).count(True)))

    def test_some_of_them(self):
        s = lambda w, i: self.said[w, i].get('build')         # noqa: E731
        self.assertEqual(s('jason', 'big_mike'), {'whole': ['Muscle', 1.0]})
        self.assertEqual(s('lucia', 'yolanda'), {'whole': ['Weight', 1.0]})
        self.assertEqual(s('jason', 'abe_gonzales'), {})                                              # the game's plain body
        self.assertIsNone(s('lucia', 'missy'))                                                        # a face and hair: no body
        self.assertEqual(s('lucia', 'kat'), {'own': True})                                            # a build nobody has read yet
        self.assertEqual((s('lucia', 'mandy')['whole'], s('lucia', 'mandy')['parts']['Chest: height']), (['Muscle', 0.2], -0.6))
        self.assertNotIn('whole', s('jason', 'dook'))

    def test_the_body_in_the_save(self):
        b = T.save()
        for who in L.WHO:
            self.assertEqual(build(b, who), {'own': True})
        for who, i in (('lucia', 'yolanda'), ('lucia', 'mandy'), ('jason', 'big_mike'), ('jason', 'dook'), ('jason', 'abe_gonzales')):
            with self.subTest(i):
                own = L.read(b, lazy=True)['characters'][who]['own']
                out = go(b, who, preset=i)[0]
                self.assertEqual(build(out, who), self.said[who, i]['build'])
                self.assertEqual(build(go(b, who, preset=i, parts=FACE)[0], who), {'own': True})      # their face on the player's body
                self.assertEqual(build(go(out, who, preset='own')[0], who), {'own': True})
                self.assertEqual(go(out, who, restore=own)[0], b)

    def test_the_sliders_on_top(self):
        b, x = T.save(), next(s for s in L.SLIDERS if s['name'] == 'Weight: belly')
        shape, top = {x['id']: x['opts'][-1][1]}, {x['name']: x['opts'][-1][0]}
        self.assertEqual(build(go(b, 'jason', shape=shape)[0], 'jason'), {'own': True, 'parts': top})
        for who, i in (('jason', 'big_mike'), ('jason', 'beefslap'), ('jason', 'dook'), ('lucia', 'yolanda')):
            with self.subTest(i):
                out, its = go(b, who, preset=i, shape=shape)[0], self.said[who, i]['build']           # (it was refused for a man whose body stood after the hair)
                self.assertEqual(build(out, who), {**its, 'parts': {**its.get('parts', {}), **top}})
                self.assertEqual(go(out, who, preset=i, shape=shape), (out, []))
                self.assertEqual(go(out, who, restore=L.read(b, lazy=True)['characters'][who]['own'])[0], b)
                ks = [k for k, _ in BMT.kits(out, who)]
                self.assertLess(ks.index(x['opts'][-1][1]), min([n for n, k in enumerate(ks) if L._bkind(who, k) in L.GROOM_FIRST], default=99))     # never after the hair and the beard

    def test_the_page_gets_it_with_the_save_as_written(self):
        src = (BMT.HERE.parent / 'engine' / 'app.py').read_text(encoding='utf-8')
        self.assertIn("**({'build': c['build']} if c.get('build') is not None else {})", src)


STEPS = r"""
  const who = 'jason', at = id => ({dataset: {who, id}}), mine = () => (ctx.D.charLooks ||= {})[who] ||= {}, say = m => A.ndBody('f', who, m), wide = R.sliders.find(x => x.name === 'Weight: belly'), neck = R.sliders.find(x => x.name === 'Muscle: neck');
  ctx.S.wd.exp = true; ctx.S.wd.nsLimit = 5000;
  const s = {file: 'f', applied: null}, theirs = () => A.clTheirs(s, R, who, A.clEdit(ctx.D.charLooks)[who]);
  out.own = say(); out.ownTheirs = theirs();
  await A.onNpcSwap('ns-use', at('big_mike')); out.mike = say();
  mine().shape = {[wide.id]: wide.opts.at(-1)[1]}; out.moved = say(); out.still = say(false);
  delete mine().shape;
  await A.onNpcSwap('ns-use', at('dook')); out.dook = say(); out.dookTheirs = theirs();
  mine().shape = {[neck.id]: ''}; out.out = say(); delete mine().shape;                                  // one of his own taken out
  A.onCharLooksPart({checked: false, dataset: {who, clPart: 'body'}}); out.noBody = say(); out.noBodyTheirs = theirs();
  A.onCharLooksPart({checked: true, dataset: {who, clPart: 'body'}});
  await A.onNpcSwap('ns-own', at()); out.back = say();
  ctx.D = {};
  R.characters.jason.build = {whole: ['Weight', 1], parts: {'Weight: neck': .4}}; out.saved = say();     // a heavy man in the save
  mine().resetShape = true; out.reset = say(); out.resetStill = say(false); ctx.D = {};
  await A.onNpcSwap('ns-use', at('brian_bradley')); out.plain = say();
  delete R.characters.jason.build; out.unread = say();
  console.log(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
"""


@unittest.skipUnless(NS.shutil.which('node'), 'Node.js is not installed')
class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        js = NS.PAGE_JS[:NS.PAGE_JS.index('  // Experimental options off: the switch')] + STEPS
        js = js.replace('clEdit, MC, NS_FILTERS}', 'clEdit, clTheirs, onCharLooksPart, ndBody, MC, NS_FILTERS}')
        cls.read = L.read(T.save())
        cls.r = node(js, UI / 'app.js', '/dev/stdin', given=json.dumps(cls.read))
        cls.of = {p['id']: p.get('build') for p in cls.read['presets']['jason']}

    def test_a_picked_body_stands_there(self):
        r = self.r
        self.assertEqual(r['own'], {'own': True, 'parts': {}})
        self.assertEqual(r['mike'], {'whole': ['Muscle', 1], 'parts': {}})
        self.assertEqual(r['dook'], self.of['dook'])
        self.assertEqual(r['noBody'], r['own'])                                                       # only the face: on the player's own body
        self.assertEqual(r['back'], r['own'])
        self.assertEqual(r['saved'], {'whole': ['Weight', 1], 'parts': {'Weight: neck': 0.4}})
        self.assertEqual(r['plain'], {'parts': {}})                                                   # the game's plain body in its place
        self.assertIsNone(r['unread'])

    def test_with_the_sliders_that_were_moved(self):
        r = self.r
        self.assertEqual(r['moved'], {'whole': ['Muscle', 1], 'parts': {'Weight: belly': 1}})
        self.assertEqual(r['still'], r['mike'])                                                       # and without them, to compare
        rest = {k: v for k, v in self.of['dook']['parts'].items() if k != 'Muscle: neck'}
        self.assertEqual(r['out'], {'parts': rest})
        self.assertEqual((r['reset'], r['resetStill']), ({'whole': ['Weight', 1], 'parts': {}}, r['saved']))

    def test_the_sliders_start_at_a_picked_bodys_own(self):
        kits = {k: a for s in L.SLIDERS for a, k in s['opts']}
        names = {s['id']: s['name'] for s in L.SLIDERS}
        self.assertEqual({names[i]: kits[k] for i, k in self.r['dookTheirs'].items()}, self.of['dook']['parts'])
        self.assertEqual((self.r['ownTheirs'], self.r['noBodyTheirs']), (None, None))


@unittest.skipUnless(NS.shutil.which('node'), 'Node.js is not installed')
class Bones(unittest.TestCase):
    """viewer-body.js on two bones: the belly has a file for each end, the chest one, and the library has none for the neck."""
    @classmethod
    def setUpClass(cls):
        cls.r = node(r"""const fs = require('node:fs');
import('data:text/javascript;base64,' + fs.readFileSync(process.argv[1] + '/wardrobe/viewer-body.js').toString('base64')).then(B => {
  const turn = a => [0, 0, Math.sin(a / 2), Math.cos(a / 2)], angle = q => 2 * Math.atan2(q[2], q[3]);
  const home = {belly: [[0, 1, .02], [0, 0, 0, 1], [1.1, 1, 1]], BM_Breast: [[0, 1.3, .1], [0, 0, 0, 1], [1, 1, 1]]}, at = n => home[n];
  const files = {neutral: {belly: {t: [0, 1, 0], s: [1, 1, 1]}},
    'gcweightbelly+1': {belly: {t: [0, 1, .1], r: turn(.4), s: [1.5, 1, 1.4]}}, 'gcweightbelly-1': {belly: {t: [0, 1, -.04], s: [.8, 1, .8]}},
    'gcmusclechest+1': {belly: {t: [0, 1, 0], s: [1, 1, 1]}, BM_Breast: {t: [0, 1.3, .14], s: [.2, 1, 1]}}}, urls = Object.fromEntries(Object.keys(files).map(k => [k, 'u/' + k]));
  const pose = (b, from) => { const p = B.poseOf(b, files, at, from); return p && Object.fromEntries(Object.entries(p.bones).map(([n, x]) => [n, [...x.t, angle(x.r), ...x.s].map(v => +v.toFixed(4))])); };
  console.log(JSON.stringify({
    amounts: [{whole: ['Weight', 1], parts: {'Weight: belly': .3, 'Chest: volume': .2, nonsense: 1, 'Weight: neck': 0}}, {own: true, whole: ['Weight', 1], parts: {'Weight: back': 4}}, {}, null].map(b => B.amounts(b)),
    words: [null, {}, {own: true}, {own: true, parts: {'Weight: back': 0}}, {own: true, parts: {'Weight: back': .5}}, {parts: {'Weight: back': .5}}].map(B.wordOf),
    same: B.wordOf({parts: {'Weight: back': .5, 'Weight: hip': .1}}) === B.wordOf({parts: {'Weight: hip': .1, 'Weight: back': .5}}),
    files: [{}, {own: true}, {parts: {'Weight: belly': -.5}}, {whole: ['Weight', 1]}, {parts: {'Muscle: chest': 1, 'Weight: neck': 1}}].map(b => B.filesOf(b, urls)),
    none: B.filesOf({}, {}),
    plain: pose({}), own: pose({own: true}), half: pose({parts: {'Weight: belly': .5}}), less: pose({parts: {'Weight: belly': -.5}}), two: pose({parts: {'Weight: belly': 1, 'Muscle: chest': 1}}),
    onOwn: pose({own: true, parts: {'Weight: belly': .5}}), elsewhere: pose({parts: {'Muscle: chest': .5}}, n => n === 'belly' ? null : [[0, 1.2, .1], [0, 0, 0, 1], [1, 1, 1]]),
    lost: B.poseOf({}, {}, at),
  }));
});""", UI)

    def test_the_whole_body_and_its_parts(self):
        """What the whole body has counts for twelve parts, and a part's own amount instead of it."""
        first, own, none, nothing = self.r['amounts']
        twelve = {'Weight: ' + p for p in 'back|belly|butt|calf|chest|forearm|hip|neck|obliques|shoulder|thigh|upper arm'.split('|')}
        self.assertEqual(set(first), twelve - {'Weight: neck'} | {'Chest: volume'})
        self.assertEqual((first['Weight: belly'], first['Weight: back'], first['Chest: volume']), (0.3, 1, 0.2))
        self.assertEqual((own, none, nothing), ({'Weight: back': 1}, {}, {}))                          # (the player's own build has no such number)

    def test_every_slider_has_its_control(self):
        """The files are called as the game calls its controls, and each body slider is one of them."""
        names = [s['name'] for s in L.SLIDERS]
        got = dict(zip(names, node("""import('data:text/javascript;base64,' + require('node:fs').readFileSync(process.argv[1] + '/wardrobe/viewer-body.js').toString('base64'))
  .then(B => console.log(JSON.stringify(JSON.parse(process.argv[2]).map(n => B.controlName(n) || ''))));""", UI, json.dumps(names))))
        self.assertGreaterEqual(len(got), 35)
        self.assertEqual([n for n, c in got.items() if not c.startswith('gc')], [])
        self.assertEqual(len(set(got.values())), len(got))
        for n, c in (('Weight: obliques', 'gcweightmuffin'), ('Muscle: upper arm', 'gcmuscleupperarm'), ('Breasts: plastic', 'gcplasticbreasts'),
                     ('Breasts: spacing', 'gcbreastspacing'), ('Belly: roundness', 'gcbellyround')):
            self.assertEqual(got[n], c)

    def test_a_word_for_each_body(self):
        self.assertEqual(self.r['words'], ['', 'plain', '', '', 'own|Weight: back 0.5', 'plain|Weight: back 0.5'])
        self.assertTrue(self.r['same'])

    def test_the_files_it_takes(self):
        self.assertEqual(self.r['files'], [['neutral'], [], ['neutral', 'gcweightbelly-1'], ['neutral', 'gcweightbelly+1'], ['neutral', 'gcmusclechest+1']])
        self.assertEqual(self.r['none'], [])

    def test_the_bones(self):
        r = self.r
        self.assertEqual((r['own'], r['lost']), (None, None))                                         # the file's own body, and nothing to shape it with
        self.assertEqual(r['plain'], {'belly': [0, 1, 0, 0, 1, 1, 1]})
        self.assertEqual(r['half'], {'belly': [0, 1, 0.05, 0.2, 1.25, 1, 1.2]})
        self.assertEqual(r['less'], {'belly': [0, 1, -0.02, 0, 0.9, 1, 0.9]})
        self.assertEqual(r['two']['belly'], [0, 1, 0.1, 0.4, 1.5, 1, 1.4])
        self.assertEqual(r['two']['BM_Breast'], [0, 1.3, 0.14, 0, 0.3, 1, 1])                         # never thinner than this
        self.assertEqual(r['onOwn'], {'belly': [0, 1, 0.07, 0.2, 1.35, 1, 1.2]})                      # the same way from the player's own
        self.assertEqual(r['elsewhere'], {'BM_Breast': [0, 1.2, 0.12, 0, 0.6, 1, 1]})                 # a body file that stands a little differently


@unittest.skipUnless(NS.shutil.which('node'), 'Node.js is not installed')
class Stage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.src = {f: (UI / f).read_text(encoding='utf-8') for f in ('viewer3d.js', 'closet.js', 'fursuit.js', 'wardrobe/viewer.js', 'wardrobe/viewer-npc.js', 'wardrobe/looks.js')}

    def cut(self, f, start, end):
        s = self.src[f]
        i = s.index(start)
        return s[i:s.index(end, i)]

    def test_a_body_waits_until_its_hair_is_there(self):
        """The kept files let go of what nobody uses; a body that waits for its hair isn't let go meanwhile, and nothing is held for ever."""
        r = node('const seen = [], cache = {pin: k => (seen.push("+" + k), k !== "gone")}, unpin = k => seen.push("-" + k);\n' + self.cut('wardrobe/viewer.js', 'const hold = ', '// EXTRAS: a body of another build') + """
const kept = [], a = {key: 'a'}; hold(a, kept); hold({key: 'gone'}, kept); hold(null, kept); letGo(kept); const late = hold({key: 'b'}, kept); letGo(kept);
console.log(JSON.stringify([seen, late.key, kept.length]));""")
        self.assertEqual(r, [['+a', '+gone', '-a'], 'b', 0])

    def test_skin_as_light_as_the_palest(self):
        r = node("""import('data:text/javascript;base64,' + require('node:fs').readFileSync(process.argv[1] + '/wardrobe/viewer-npc.js').toString('base64')).then(N => {
  const pale = N.TONES[0], hers = [.2, .11, .07];
  console.log(JSON.stringify([N.skinGain(pale, pale), N.skinGain([1, 1, 1], [.1, .1, .1]), N.skinGain(pale.map(x => x), hers).map((g, i) => +(g * hers[i] / pale[i]).toFixed(2)), N.FACES?.brittney_billysgang ?? null, N.TONES.indexOf(N.skinOf({npc: 'brittney_billysgang', skin: []}, '4', {head: [1, 1, 1]}, 'head'))]));
});""", UI)
        self.assertEqual(r[0], [1, 1, 1])
        self.assertEqual(r[1], [2.6, 2.6, 2.6])
        self.assertEqual(r[4], 4)

    def test_a_kept_picture_belongs_to_a_build(self):
        """The wall's pictures of the player's own build keep their names, so none of them is made again."""
        js = self.cut('closet.js', 'const buildOf = ', '\n') + '\n' + self.cut('closet.js', 'const bodyOf = ', '\n')
        r = node("""const key = b => new Function('host', process.argv[1] + ' return bodyOf("lucia");')({base: {npcLook: () => ({id: 'a'}), skinNow: () => null, bodyNow: () => b}});
console.log(JSON.stringify([null, {own: true, parts: {}}, {parts: {}}, {whole: ['Weight', 1], parts: {}}, {parts: {x: 1, y: 2}}, {parts: {y: 2, x: 1}}, {own: true, parts: {x: 1}}].map(key)));""", js)
        self.assertEqual(r[:2], ['a', 'a'])
        self.assertEqual(r[4], r[5])
        self.assertEqual(len(set(r)), 5)
        self.assertTrue(all(x.startswith('a,') for x in r[2:]))
        self.assertIn('bodyNow: () => null', self.src['fursuit.js'])                                  # (a costume stands on the plain figure)
        self.assertIn('host.bodyNow?.(w)', self.src['wardrobe/looks.js'])

    def test_skin_that_comes_out_is_not_drawn(self):
        """viewer3d.js cull() with worn-wrap.js's marks (sgOut: 1 under a piece, 2 out of it, 4 free of its rim, 8 under that):
        a triangle under a piece with a corner out of it goes; one that stands free is drawn though the masks and the pieces
        over it say otherwise; nothing else changes, and with the marks gone everything is as it was."""
        rule = self.cut('viewer3d.js', '        const cov = ', '        let k = 0, byMask = 0;')
        drop = self.cut('viewer3d.js', '          const any = out ?', '          keep[k++] = a;')
        r = node("""const N = 9, o = {userData: {}}, g = {index: {}, setDrawRange() {}, getAttribute: () => ({count: N})}, show = null, reg = {getX: () => 1 / 255}, parts = [], keep = {set() {}}, maskBits = () => Uint8Array.of(0, 1);
const all = [0, 1, 2,  1, 2, 3,  1, 3, 4,  2, 2, 2,  5, 5, 0,  5, 5, 6,  5, 1, 1,  6, 1, 2];
let whole = 0, looked = false, byMask = 0;
const go = (out, masks = [], cov = null) => { const U = {sgCount: 3}, kept = []; o.userData.sgOut = out; o.userData.sgCover = cov; for (const once of [1]) {
RULE
  for (let t = 0; t < all.length; t += 3) { const a = all[t], b = all[t + 1], c = all[t + 2];
DROP
    kept.push(t / 3); }
  return kept; } return 'all'; };
const marks = Uint8Array.of(0, 1, 2, 1, 1, 4, 8, 0, 0);
console.log(JSON.stringify([go(marks), go(marks, [[]]), go(marks, [], new Uint8Array(N).fill(1)), go(null, [[]]), go(Uint8Array.of(1, 1, 1, 1)), go(null)]));""".replace('RULE', rule).replace('DROP', drop))
        self.assertEqual(r[0], [0, 2, 4, 5, 6, 7])
        self.assertEqual(r[1:4], [[4, 5], [4, 5], []])                                                # behind a mask or under a piece: only what stands free, up to the rim beside it
        self.assertEqual(r[4:], ['all', 'all'])                                                       # (marks of another file's points count for nothing)


if __name__ == '__main__':
    unittest.main()

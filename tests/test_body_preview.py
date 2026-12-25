"""The body in 3D on the Body shape page (ui/body-view.js; ui/app.js b3dChoices to b3dInput). It stands on the small stage that the
outfit wall has, so it is the person the Outfit editor shows, with the build and the clothes that belong to them; somebody else on
it never shows in the clothes of the one before; one stage at a time; and what is picked there to compare never changes the save."""
import json
import re
import shutil
import unittest
from pathlib import Path

import nodescript

ROOT = Path(__file__).resolve().parents[1]
APP = (ROOT / 'ui' / 'app.js').read_text('utf-8')
VIEW = (ROOT / 'ui' / 'body-view.js').read_text('utf-8')


def cut(start, end):
    i = APP.index(start)
    return APP[i:APP.index(end, i)]


def node(js):
    r = nodescript.run(['node', '--input-type=module', '-e', js], cwd=ROOT, capture_output=True, text=True, timeout=60)
    if r.returncode:
        raise AssertionError(r.stderr[-2500:])
    return json.loads(r.stdout.strip().splitlines()[-1])


@unittest.skipUnless(shutil.which('node'), 'Node.js is not installed')
class View(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stage = "import('./closet-stage.js' + new URL(import.meta.url).search)"
        assert VIEW.count(stage) == 1, 'the small stage, and nothing of its own'
        cls.r = node("""
const source = %s, log = [], box = {classList: {add: c => log.push('+' + c), remove: c => log.push('-' + c)}};
let there = 'lucia', dressed = true;
const viewer = {asNow: w => w === there, tryBody: b => log.push(['try', b]), readyBody: async () => { log.push('ready'); }, turn: 1, zoom: 2, three: 3};
globalThis.STAGE = {open: async (b, h, o) => { log.push(['open', b === box, h, {...o, spare: o.spare('x'), drawn: o.drawn()}]); return {viewer, lighting: {backdrop: k => log.push(k)}, spin: 4, dispose: 5,
  frame: (o, how) => log.push(['frame', o.az, how.instant]), wear: async (w, ids) => log.push(['wear', w, ids]), dressed: async (ms, s) => { log.push('dressed'); return dressed; }}; }};
const M = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const v = await M.open(box, 'host', {who: 'lucia', spare: w => 'spare ' + w, drawn: () => 'drawn'}), said = {open: log.splice(0)}, calm = {aborted: false};
said.first = await v.show('lucia', ['a'], calm); said.same = log.splice(0);
await v.show('jason', ['b'], calm); said.other = log.splice(0);
v.look('back'); v.look('nonsense'); said.looks = log.splice(0);
dressed = false; said.late = [await v.show('jason', [], calm), log.splice(0).includes('-is-out')];
dressed = true; said.over = [await v.show('jason', [], {aborted: true}), log.splice(0).includes('-is-out')];
v.body({parts: {}}); said.body = log.splice(0);
said.rest = [v.turn, v.zoom, v.three, v.spin, v.dispose]; said.views = Object.keys(M.VIEWS);
console.log(JSON.stringify(said));""" % json.dumps(VIEW.replace(stage, 'Promise.resolve(globalThis.STAGE)')))

    def test_it_is_the_small_stage(self):
        """With the page's own colours behind, breathing, and seen from the front."""
        self.assertEqual(self.r['open'], [['open', True, 'host', {'who': 'lucia', 'spare': 'spare x', 'drawn': 'drawn', 'idle': True}], 'gradient', ['frame', 12, False]])
        self.assertEqual(self.r['rest'], [1, 2, 3, 4, 5])

    def test_the_person_comes_in_dressed(self):
        wear = [['try', None], ['wear', 'lucia', ['a']], 'dressed', ['frame', 12, True], '-is-out', 'ready']
        self.assertIs(self.r['first'], True)
        self.assertEqual(self.r['same'], wear)
        self.assertEqual(self.r['other'], ['+is-out', ['try', None], ['wear', 'jason', ['b']], *wear[2:]])     # nobody is seen on the way to somebody else
        self.assertEqual(self.r['late'], [False, False])                                                    # not there in time, or another was picked meanwhile
        self.assertEqual(self.r['over'], [False, False])
        self.assertEqual(self.r['body'], [['try', {'parts': {}}]])

    def test_every_view_the_page_has_a_button_for(self):
        self.assertEqual(self.r['looks'], [['frame', 188, False], ['frame', 12, False]])
        row = cut("['front','Front']", '].map(')
        self.assertEqual({{'leftSide': 'left'}.get(k, k) for k in re.findall(r"\['(\w+)',", row)}, set(self.r['views']))


@unittest.skipUnless(shutil.which('node'), 'Node.js is not installed')
class Page(unittest.TestCase):
    def test_another_view_starts_a_fresh_picture(self):
        """The live picture is many frames laid over each other: after a jump none of the old place is taken along."""
        live, viewer = ((ROOT / 'ui' / 'wardrobe' / f).read_text('utf-8') for f in ('viewer-live.js', 'viewer.js'))
        self.assertIn('if (jump) film.restart(); }\n    jump = false;', live)
        self.assertIn('const cut = () => { jump = true; };', live)
        self.assertIn('draw, cut,', live)
        self.assertIn('cam.tween = null; live?.cut(); view.render();', viewer)

    def test_comparisons_change_nothing(self):
        """A model or an outfit picked to compare never stages a swap or equips an outfit."""
        r = node(r"""
const choices = %s, draft = {charLooks: {lucia: {preset: 'vicki'}}}, menus = {}, ph = {querySelector: key => menus[key] ||= {replaceChildren() {}}}, B3 = {}, out = [];
const R = {characters: {lucia: {now: 'own', shape: {vol: 'saved'}}}, presets: {lucia: [{id: 'vicki', name: 'Vicki', build: {parts: {a: 1}}}]}, sliders: [{id: 'vol', name: 'Chest: volume', opts: [[.2, 'saved']]}]};
Function('B3', 'draft', 'R', 'ph', 'out', `
  const S = {items: {copy: {charLooks: R}}}, slotOf = () => ({file: 'copy'}), draftOf = () => draft, ndBody = () => null;
  const T = x => x, whoName = T, clEdit = T, clNowOf = () => null;
  const OE = {data: {copy: true}}, oeChar = () => ({current: {kits: [{id: 'tank'}]}, slots: [{slot: 1}]});
  const oeSlotLabel = () => ({t: {kits: [['dress']]}}), b3dSync = () => {}, b3dFilter = () => {};
  function Option() {}
  ${choices}
  const update = () => { b3dChoices('lucia', ph); out.push([B3.selection.model, B3.selection.ids, B3.selection.build, B3.choice.fit]); };
  const select = (key, value) => { const el = ph.querySelector('[data-b3d-' + key + ']'); el.value = value; el.onchange(); update(); };
  update(); out.push(B3.saved);
  select('model', 'own'); select('fit', 'current'); select('fit', 'slot-1'); select('model', 'vicki');
  out.push(JSON.parse(JSON.stringify(draft)));
  draft.charLooks.lucia = {restore: true};
  update();
`)(B3, draft, R, ph, out);
console.log(JSON.stringify(out));""" % json.dumps(cut('const B3_REGIONS', 'function b3dFilter(')))
        fit = ['62d2e13b', '7d8094c9', '0383bb78']
        self.assertEqual(r[0], ['vicki', fit, None, ''])
        self.assertEqual(r[1], {'Chest: volume': .2})
        self.assertEqual(r[2:6], [['own', fit, None, ''], ['own', ['tank'], None, 'current'], ['own', ['dress'], None, 'slot-1'], ['vicki', ['dress'], {'parts': {'a': 1}}, 'slot-1']])
        self.assertEqual(r[6], {'charLooks': {'lucia': {'preset': 'vicki'}}})
        self.assertEqual(r[7], ['own', fit, None, ''])

    def test_the_one_picked_stands_there(self):
        """Their own look, skin and build with the sliders on top; with nobody picked, whoever the save has (a model swap is a number)."""
        r = node(r"""
const code = %s, out = [];
const run = (choice, selection) => Function('choice', 'selection', `
  const B3 = {choice, selection, saved: {saved: 1}}, S = {slot: 1, items: {f: {charLooks: {presets: {lucia: [{id: 'ann', model: 'A_Ann'}, {id: 'bo'}]}}}}}, slotOf = () => ({file: 'f'}), joaat = s => s === 'A_Ann' ? '0a1b2c3d' : 'ffffffff';
  const nw3Host = () => ({npcLook: () => 'the save', skinNow: () => 'its skin', T: 1}), b3dRegions = () => ({moved: 2, both: 3});
  ${code}
  const h = b3dHost(); return [h.npcLook('lucia'), h.skinNow('lucia'), h.bodyNow('lucia'), h.T];
`)(choice, selection);
const build = {whole: ['Weight', 1], parts: {both: 1, own: 5}};
console.log(JSON.stringify([run({}, {model: 'vicki', build}), run({}, {model: '#0x0A1B2C3D', build: null}), run({}, {model: '#11111111'}), run({model: 'bo'}, {model: 'bo', build}), run({model: 'own'}, {model: 'own', build: null}), run({before: true}, {model: 'own', build: null})]));""" % json.dumps(cut('function b3dHost() {', 'const b3dBox')))
        moved = {'moved': 2, 'both': 3}
        self.assertEqual(r[0], ['the save', 'its skin', {'whole': ['Weight', 1], 'parts': moved}, 1])
        self.assertEqual(r[1], [{'id': 'ann'}, 'its skin', {'own': True, 'parts': moved}, 1])
        self.assertEqual(r[2][0], 'the save')
        self.assertEqual(r[3], [{'id': 'bo'}, None, {'whole': ['Weight', 1], 'parts': {'own': 5, **moved}}, 1])
        self.assertEqual(r[4], [None, None, {'own': True, 'parts': moved}, 1])
        self.assertEqual(r[5][2], {'own': True, 'parts': {'saved': 1}})                                      # Saved shape: the sliders as the save has them

    def test_one_stage_at_a_time(self):
        """Asked for twice it opens once; closed while it opens, the late one goes too; a box is never used again."""
        r = node(r"""
const code = %s;
const {B3, b3dOpen, b3dDrop, log, land} = Function(`
  const log = [], wait = [], land = () => { wait.shift()({spin: x => log.push('spin ' + x), dispose: () => log.push('gone')}); return new Promise(q => setTimeout(q, 5)); };
  let boxes = 0;
  const b3dBox = () => 'box ' + ++boxes, T = s => s, CLO_PLAIN = {}, b3dHost = () => 'host', b3dMarkers = () => {}, m3dVer = () => '';
  const canvas = {setAttribute() {}, replaceWith: b => log.push('new ' + b)};
  const B3 = {host: {querySelector: () => canvas}, view: null, opening: null, ctl: null, spin: true};
  const b3dModule = async () => ({open: () => { log.push('open'); return new Promise(q => wait.push(q)); }});
  ${code}
  return {B3, b3dOpen, b3dDrop, log, land};
`)(), nap = () => new Promise(q => setTimeout(q, 5)), out = [];
const a = b3dOpen('lucia'), b = b3dOpen('lucia'); await nap(); await land(); out.push([a === b, !!B3.view, log.splice(0)]);
b3dDrop(); out.push([B3.view, B3.opening, log.splice(0)]);
const late = b3dOpen('lucia').then(() => 'there', e => e.message); await nap(); b3dDrop(); await land(); out.push([await late, B3.view, log.splice(0)]);
console.log(JSON.stringify(out));""" % json.dumps(cut('function b3dDrop() {', 'function b3dClose() {') + cut('function b3dOpen(who) {', '// the person picked, in the clothes picked')))
        self.assertEqual(r[0], [True, True, ['open', 'spin true']])
        self.assertEqual(r[1], [None, None, ['gone', 'new box 1']])
        self.assertEqual(r[2], ['closed meanwhile', None, ['open', 'new box 2', 'gone']])

    def test_another_quality_opens_it_again(self):
        self.assertIn('if (B3.host) b3dDrop();', cut('function m3dPick(', '\n  }'))


class Guards(unittest.TestCase):
    def test_b3dfilter_guards_a_collapsed_slider_list(self):
        # the slider list (.cl-sl-list) is only rendered when the sliders section is open; the 3D preview button shows
        # regardless, so b3dFilter must not dereference a null .cl-sl-list (would throw inside the render).
        body = APP[APP.index('function b3dFilter('):APP.index('function b3dFilter(') + 900]
        self.assertNotIn(".querySelector('.cl-sl-list').children", body)
        self.assertIn("grid.querySelector('.cl-sl-list')", body)   # still looked up, but guarded
        self.assertIn('if (list)', body)


if __name__ == '__main__':
    unittest.main()

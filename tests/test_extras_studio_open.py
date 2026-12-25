# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Vice Studio opened from a 3D view (ui/extras-studio.js, ui/studio-next.js): it comes up in front of the pop-up the
button was pressed in, on a computer and on a phone; pressed before the car is in, it waits for the car; the way out leads
back to the pop-up; Edit car opens the Car Editor Studio on that very car; what is shown stands in the part of the window
the panel leaves free; and a character's hair keeps its own colour."""
import functools
import http.server
import json
import shutil
import subprocess
import sys
import threading
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
UI = ROOT / 'ui'
sys.path.insert(0, str(HERE))
import test_appearance as AP  # noqa: E402


def source(name):
    return (UI / name).read_text(encoding='utf-8')


def cut(text, start, end):
    """From start up to and with end, each found once from there on."""
    at = text.index(start)
    return text[at:text.index(end, at) + len(end)]


@unittest.skipUnless(shutil.which('node'), 'needs Node')
class TheShowroomsOwnRules(unittest.TestCase):
    """Parts of ui/studio-next.js and ui/studio-direct.js, taken out of the files as they are and run with stand-ins."""

    def node(self, script):
        r = subprocess.run(['node', '--input-type=module', '-e', script], capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        return json.loads(r.stdout)

    def test_what_is_shown_stands_in_the_free_part_of_the_window(self):
        got = self.node('''
const NONE = {left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0};
function run({studio = false, phone = false, w, h, dock = NONE, S}) {
  const camera = {updateProjectionMatrix() {}}, msg = {style: {}}, STUDIO = studio, UPRIGHT = {matches: phone}, innerWidth = w, innerHeight = h, asked = [], poke = () => {};
  const $ = id => { asked.push(id); return id === 'sn-msg' ? msg : {getBoundingClientRect: () => dock}; };
  ''' + cut(source('studio-next.js'), 'function frameDock() {', '\n}\n') + '''
  frameDock();
  return [camera.zoom, camera.dockX, camera.dockY, msg.style.left, asked[0]];
}
const car = {show: 'car'}, person = {show: 'person'};
const right = {left: 940, right: 1264, top: 10, bottom: 850, width: 324, height: 840}, left = {left: 0, right: 340, top: 0, bottom: 860, width: 340, height: 860};
const sheet = {left: 6, right: 384, top: 366, bottom: 838, width: 378, height: 472};
console.log(JSON.stringify({
  alone: run({w: 1280, h: 860, dock: right, S: car}), hidden: run({w: 1280, h: 860, S: car}), editor: run({studio: true, w: 1280, h: 860, dock: left, S: car}),
  shut: run({phone: true, w: 390, h: 844, S: car}), open: run({phone: true, w: 390, h: 844, dock: sheet, S: car}),
  stands: run({phone: true, w: 390, h: 844, S: person}), saved: run({w: 1280, h: 860, dock: right, S: {show: 'car', exporting: true}}), photo: run({phone: true, w: 390, h: 844, dock: sheet, S: {show: 'car', photo: true}}),
}));''')
        # beside the panel on the right, and smaller by what the panel takes
        self.assertAlmostEqual(got['alone'][1], -340 / 1280)
        self.assertAlmostEqual(got['alone'][0], 940 / 1280 * 1.12)
        self.assertEqual(got['alone'][2:], [0, '470px', 'sn-panel'])
        self.assertEqual(got['hidden'], [1, 0, 0, '640px', 'sn-panel'])               # no panel: the whole window
        self.assertAlmostEqual(got['editor'][1], 340 / 1280)                         # the car editor's panel is on the left
        self.assertEqual(got['editor'][4], 'sn-edit')
        # a phone held upright: under the buttons, and above the sheet while that is open
        self.assertEqual(got['shut'][:2], [1, 0])
        self.assertAlmostEqual(got['shut'][2], -106 / 844)
        self.assertAlmostEqual(got['open'][2], (844 - 366 - 106) / 844)
        self.assertAlmostEqual(got['stands'][0], (844 - 106) / 844)                  # a character is as tall as the room left
        # a saved picture and Photo mode have all of it
        self.assertEqual(got['saved'][:3], [1, 0, 0])
        self.assertEqual(got['photo'][:3], [1, 0, 0])

    def test_it_waits_for_a_model_that_is_on_its_way(self):
        take = cut(source('studio-next.js'), 'async function takeLive(kind, o = {}) {', 'if (!v || coming(v)) return false;')
        got = self.node('''
async function run(kind, steps, says = () => null, o = {}) {
  let n = 0, now = 0; const S = {}, told = [], line = {textContent: ''};
  const performance = {now: () => (now += 40)}, document = {hidden: false}, setTimeout = go => go(), $ = () => line, msg = t => { line.textContent = t; told.push(t); };
  const bridgeOf = () => ({view: () => steps[Math.min(n++, steps.length - 1)], says: () => says(n)});
  ''' + take + ''' return v; }
  const v = await takeLive(kind, o);
  return {got: v ? v.name : v, polls: n, told, why: S.why};
}
const empty = {vehicle: null, name: 'car'}, there = {vehicle: {}, name: 'car'}, building = {vehicle: {}, vvBusy: 1, name: 'car'};
let dressed = 0;
const person = {name: 'person', vvReady: () => ++dressed > 5, root: {children: [1]}}, bare = {name: 'person', root: {children: []}}, model = {name: 'person', root: {children: [1]}};
console.log(JSON.stringify({
  early: await run('car', [null, empty, empty, building, there]),
  megabytes: await run('car', [empty, empty, empty, there], n => ({text: `Loading the 3D model… ${n} of 9 MB`})),
  refused: await run('car', [empty, empty], n => n > 1 ? {text: 'The model could not be loaded.', bad: true} : null),
  never: await run('car', [null]),
  character: await run('person', [person]), piece: await run('person', [bare, bare, model]),
  quiet: await run('car', [empty], () => null, {quiet: true}),
}));''')
        self.assertEqual(got['early']['got'], 'car')
        self.assertEqual(got['early']['told'], ['The editor is still building the model…'])      # said once, not at every look
        self.assertEqual(got['megabytes']['got'], 'car')
        self.assertIn('Loading the 3D model… 2 of 9 MB…', got['megabytes']['told'])              # what the pop-up says about it
        self.assertEqual((got['refused']['got'], got['refused']['why']), (False, 'The model could not be loaded.'))
        self.assertIs(got['never']['got'], False)                                               # no view at all: a minute, then the way back
        self.assertLess(got['never']['polls'], 60000 / 40 + 5)
        self.assertEqual(got['character']['got'], 'person')                                     # only once dressed
        self.assertGreaterEqual(got['character']['polls'], 5)
        self.assertEqual(got['piece']['got'], 'person')
        self.assertEqual((got['quiet']['got'], got['quiet']['polls']), ('car', 1))              # the editor's own changes don't wait for it
        self.assertIn('view.vvReady = () =>', source('wardrobe/viewer.js'))

    def test_hair_keeps_its_colour(self):
        got = self.node(cut(source('studio-direct.js'), 'const WARM = ', '\n}\n') + '''
const paint = (c, ...a) => { const v = [...c]; strandColour(v, ...a); return v; }, brown = [0.12, 0.1, 0.085];
console.log(JSON.stringify({brown, tip: paint(brown, 1, 1, 1, null), root: paint(brown, 0, 1, 1, null), under: paint(brown, 1, 0.5, 1, null), pink: paint(brown, 1, 1, 1, [0.8, 0.1, 0.4, 0.1])}));''')
        luma = lambda c: c[0] * .2126 + c[1] * .7152 + c[2] * .0722  # noqa: E731
        # warmer at the same brightness, and darker as a whole than a flat surface of that colour
        self.assertAlmostEqual(luma(got['tip']) / luma(got['brown']), .55, places=3)
        self.assertGreater(got['tip'][0] / got['tip'][2], got['brown'][0] / got['brown'][2] * 1.3)
        self.assertAlmostEqual(luma(got['root']) / luma(got['tip']), .68, places=3)              # darker at the root
        self.assertAlmostEqual(luma(got['under']) / luma(got['tip']), .5, places=3)              # and under other hair
        self.assertGreater(got['pink'][0], got['pink'][2])
        self.assertGreater(got['pink'][2], got['pink'][1] * 3)                                   # another colour picked for it

    def test_the_games_people_keep_their_own_hair_colours(self):
        direct = source('studio-direct.js')
        got = self.node(cut(direct, 'const WARM = ', '\n}\n') + cut(direct, 'function ownColour(', '\n}\n') + cut(direct, 'const rampOf = o =>', '\n') + '''
// white strands in the file; the person's own: dark at the root, red further out
const ramp = [[0.02, 0.01, 0.01], [0.3, 0.03, 0.01], [0.6, 0.06, 0.02], [0.8, 0.08, 0.03]], white = [1, 1, 1];
const paint = (t, lock, r = ramp) => { const v = [...white]; strandColour(v, t, 1, 1, null, r, lock); return v; };
const mesh = on => ({material: {uniforms: {sgRamped: {value: {x: on}}, sgRamp: {value: ramp.map(([x, y, z]) => ({x, y, z}))}}}});
console.log(JSON.stringify({root: paint(0, 1), near: paint(0.05, 1), tip: paint(1, 1), dark: paint(0.05, 0), plain: paint(1, 1, null), of: [rampOf(mesh(1)), rampOf(mesh(0)), rampOf({material: {}})], ramp}));''')
        self.assertLess(max(got['root']), .02)                                                  # not the white of the file
        self.assertGreater(got['tip'][0], got['tip'][1] * 6)
        self.assertGreater(got['near'][0], got['tip'][0] * .3)                                  # most of the way within the first inch or two
        self.assertLess(got['dark'][0], got['near'][0])                                         # some locks stay dark for longer
        self.assertGreater(min(got['plain']), .3)                                               # nobody's: the file's own
        self.assertEqual(got['of'], [got['ramp'], None, None])
        # the same numbers as in the character view, and somebody else with the same haircut is another model
        self.assertIn('pow(clamp(vT, 0.0, 1.0), 0.2)', source('wardrobe/viewer-hair.js'))
        self.assertIn('3.0 * smoothstep(0.0, 0.12, q) * mix(0.65, 1.0, smoothstep(0.24, 0.4, vLock * 0.7 + vOwn * 0.3))', source('wardrobe/viewer-hair.js'))
        self.assertEqual(direct.count('dyeOf(o) + rampOf(o)'), 2)
        self.assertIn("key = 'h' + g.uuid + ':' + dye + ':' + ramp;", direct)

    def test_the_places_name_stays_out_of_a_phones_row_of_buttons(self):
        # studio-menus.css shows it on a computer by the button's own name, so a phone has to take it away by that name too
        self.assertIn('#sn-sc-place span { display: block;', source('studio-menus.css'))
        css = source('studio-next.css')
        phone = css[css.index('  html:not([data-car-editor]) {'):]
        self.assertIn('& .sn-sc span, & #sn-sc-place span { display: none; }', phone)

    def test_no_model_leads_back_in_one_press(self):
        js = source('studio-next.js')
        miss = cut(js, 'function missing() {', '\n}\n')
        self.assertIn('S.why ||', miss)
        self.assertIn("$('sn-leave').click()", miss)
        self.assertEqual(js.count('missing(); return true;'), 2)
        self.assertRegex(source('app.js'), r'if \(info\.car\) d\.dataset\.car = info\.car;')     # the pop-up knows its car


@unittest.skipUnless(AP._playwright_node(), 'needs Node and Playwright')
class InTheBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        web = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(AP._Quiet, directory=str(ROOT)))
        threading.Thread(target=web.serve_forever, daemon=True).start()
        try:
            r = subprocess.run(['node', str(HERE / 'extras_studio_browser.mjs'), 'http://127.0.0.1:%d/ui/' % web.server_address[1]],
                               capture_output=True, text=True, encoding='utf-8', timeout=180, cwd=str(HERE))
        finally:
            web.shutdown()
            web.server_close()
        if r.returncode:
            raise AssertionError('extras_studio_browser.mjs failed:\n' + r.stderr[-3000:])
        cls.M = json.loads(r.stdout)

    def each(self):
        for name, m in self.M.items():
            with self.subTest(screen=name):
                yield m

    def test_it_opens_in_front_of_the_pop_up(self):
        for m in self.each():
            self.assertEqual((m['over']['top'], m['over']['inWindow'], m['over']['pop']), ('vv-sn-frame', True, True))
            self.assertEqual(m['over']['kind'], 'car')                 # though its car wasn't in yet
            self.assertEqual(m['errors'], [])

    def test_the_way_out_leads_back_to_the_pop_up(self):
        for m in self.each():
            for how in ('back', 'esc'):
                self.assertEqual((m[how]['frames'], m[how]['windows'], m[how]['pop']), (0, 0, True), how)

    def test_what_the_pop_up_says_reaches_the_showroom(self):
        for m in self.each():
            self.assertEqual(m['says'], [None, {'text': 'Loading the 3D model… 3 of 9 MB', 'bad': False}, {'text': 'The model could not be loaded.', 'bad': True}])

    def test_edit_car_opens_the_studio_on_that_car(self):
        for m in self.each():
            self.assertEqual(m['edit'], {'car': 'v:12', 'done': True, 'pressed': [['ge-open', 'v:12', True]], 'chosen': True, 'left': 0})
            self.assertEqual((m['edited']['frames'], m['edited']['windows'], m['edited']['pop']), (0, 0, False))
            self.assertIs(m['unnamed'], False)
            self.assertEqual(m['noCar'], ['', False])

    def test_from_a_view_in_the_page_it_needs_no_window_of_its_own(self):
        for m in self.each():
            self.assertEqual((m['inPage']['onBody'], m['inPage']['windows'], m['inPage']['top'], m['inPage']['kind']), (True, 0, 'vv-sn-frame', 'person'))
            self.assertEqual(m['gone']['frames'], 0)

    def test_the_buttons_stand_next_to_each_other(self):
        for m in self.each():
            boxes = m['row']['boxes']
            self.assertGreaterEqual(len(boxes), 4)
            for name, left, top, right, bottom in boxes:
                self.assertGreaterEqual(min(left, top), 0, name)
                self.assertLessEqual(right, m['row']['width'], name)
                self.assertLessEqual(bottom, m['row']['height'], name)
            for i, a in enumerate(boxes):
                for b in boxes[i + 1:]:
                    apart = a[3] <= b[1] or b[3] <= a[1] or a[4] <= b[2] or b[4] <= a[2]
                    self.assertTrue(apart, (a, b))

    def test_on_a_phone_the_panel_is_a_sheet(self):
        phone, pc = self.M['phone'], self.M['computer']
        self.assertEqual((phone['row']['panel'], pc['row']['panel']), (0, 1))          # shut at first, so the picture has the screen
        left, top, right, bottom = phone['sheet']
        self.assertTrue(left >= 0 and right <= 390 and bottom <= 844 and top > 844 * .4, phone['sheet'])


if __name__ == '__main__':
    unittest.main()

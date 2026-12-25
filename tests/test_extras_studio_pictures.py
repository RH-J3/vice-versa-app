# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""A model handed to Vice Studio keeps its pictures (ui/studio-pictures.js): those the 3D view emptied once the graphics
card had them (ui/wardrobe/viewer-look.js uploadTextures) are read back from the card, both when the showroom takes the
model straight from the editor (ui/studio-direct.js) and when it is written to a file (ui/extras-studio.js)."""
import base64
import json
import shutil
import subprocess
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parents[1] / 'ui'

# a graphics card of the smallest kind: textures are lists of bytes, a framebuffer holds one of them
CARD = '''
globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, {data, width, height}); } };
const made = [];
globalThis.createImageBitmap = async (from, how) => { const b = {from, how, width: from.width, height: from.height, shut: 0, close() { this.shut++; }}; made.push(b); return b; };
function card({lost = false, whole = true, pack = null} = {}) {
  const c = {READ_FRAMEBUFFER: 1, READ_FRAMEBUFFER_BINDING: 2, PIXEL_PACK_BUFFER: 3, PIXEL_PACK_BUFFER_BINDING: 4, COLOR_ATTACHMENT0: 5, TEXTURE_2D: 6, FRAMEBUFFER_COMPLETE: 7, RGBA: 8, UNSIGNED_BYTE: 9,
    bound: 'the view\\'s own', pack, alive: 0, reads: 0,
    isContextLost: () => lost, getParameter: p => (p === 2 ? c.bound : c.pack), createFramebuffer: () => { c.alive++; return {}; }, deleteFramebuffer: () => { c.alive--; },
    bindFramebuffer: (_, f) => { c.bound = f; }, bindBuffer: (_, b) => { c.pack = b; }, framebufferTexture2D: (_, __, ___, t) => { c.bound.tex = t; }, checkFramebufferStatus: () => (whole ? 7 : 0),
    readPixels: (x, y, w, h, f, k, out) => { if (c.pack) throw new Error('into the buffer'); c.reads++; out.set(c.bound.tex); }};
  return c;
}
const viewOf = (gl, held) => ({getContext: () => gl, properties: {get: t => ({__webglTexture: held.get(t)})}});
const emptied = (w, h, more) => ({isTexture: true, image: {width: 0, height: 0, tagName: 'CANVAS'}, userData: {sgSize: [w, h]}, flipY: false, ...more});
const twoRows = Uint8ClampedArray.from([1, 2, 3, 4, 5, 6, 7, 8]);      // 1 wide, 2 high
const P = await import(FILE);
'''


@unittest.skipUnless(shutil.which('node'), 'needs Node')
class ThePicturesTheViewLetGoOf(unittest.TestCase):
    def node(self, script):
        # (Node takes a .js that no package.json speaks for as the old kind of script, so it is given the text as a module)
        url = 'data:text/javascript;base64,' + base64.b64encode((UI / 'studio-pictures.js').read_bytes()).decode('ascii')
        r = subprocess.run(['node', '--input-type=module', '-e', 'const FILE = %s;\n%s%s' % (json.dumps(url), CARD, script)],
                           capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        return json.loads(r.stdout)

    def test_the_pixels_come_back_the_way_up_they_were(self):
        got = self.node('''
const a = emptied(1, 2), b = emptied(1, 2, {flipY: true}), held = new Map([[a, twoRows], [b, twoRows]]), gl = card({pack: 'a transfer of the view'});
const of = t => { const d = P.pixelsOf(viewOf(gl, held), t); return [[...d.data], d.width, d.height]; };
console.log(JSON.stringify({a: of(a), b: of(b), after: [gl.bound, gl.pack, gl.alive],
  gone: [P.gone(a), P.gone({image: {width: 4}, userData: {sgSize: [4, 4]}}), P.gone({image: {width: 0}, userData: {}}), P.gone({userData: {sgSize: [4, 4]}}), P.gone(null)]}));''')
        self.assertEqual(got['a'], [[1, 2, 3, 4, 5, 6, 7, 8], 1, 2])
        self.assertEqual(got['b'], [[5, 6, 7, 8, 1, 2, 3, 4], 1, 2])                  # it was sent upside down
        self.assertEqual(got['after'], ["the view's own", 'a transfer of the view', 0])     # the view draws on as if nothing had been
        self.assertEqual(got['gone'], [True, False, False, False, False])

    def test_a_card_that_does_not_give_it_back_says_so(self):
        got = self.node('''
const said = [];
for (const [gl, has] of [[card({lost: true}), true], [card({whole: false}), true], [card(), false]]) {
  const t = emptied(1, 2), held = new Map(has ? [[t, twoRows]] : []);
  try { P.pixelsOf(viewOf(gl, held), t); said.push('read'); } catch (e) { said.push([e.message, gl.bound, gl.alive]); }
}
console.log(JSON.stringify(said));''')
        self.assertEqual([x[1:] for x in got], [["the view's own", 0]] * 3)
        self.assertTrue(all('graphics card' in x[0] for x in got), got)

    def test_lent_for_a_file_and_let_go_again(self):
        got = self.node('''
const one = emptied(1, 2), two = emptied(1, 2), whole = {isTexture: true, image: {width: 9}, userData: {}}, held = new Map([[one, twoRows], [two, twoRows]]), gl = card();
// two textures of one picture: setting it on one sets it on the other
const shared = {isTexture: true, userData: one.userData, get image() { return one.image; }, set image(v) { one.image = v; }};
const root = {traverse: f => [{material: {map: one, name: 'x'}}, {material: [{map: shared, normalMap: two}, null]}, {}, {material: {map: whole}}].forEach(f)};
const was = [one.image, two.image], back = await P.lend(viewOf(gl, held), root), during = [one.image.width, two.image.width, whole.image.width, gl.reads];
back(); back();
const after = [one.image === was[0], two.image === was[1], made.map(b => b.shut)];
held.delete(two);                         // and when one can't be had, none stays behind
let failed = false;
try { await P.lend(viewOf(card(), held), root); } catch { failed = true; }
console.log(JSON.stringify({during, after, failed, left: [one.image === was[0], made.map(b => b.shut)], how: made[0].how}));''')
        self.assertEqual(got['during'], [1, 1, 9, 2])
        self.assertEqual(got['after'], [True, True, [1, 1]])
        self.assertEqual((got['failed'], got['left']), (True, [True, [1, 1, 1]]))
        self.assertEqual(got['how'], {'premultiplyAlpha': 'none', 'colorSpaceConversion': 'none'})

    def test_both_ways_into_the_showroom_use_it(self):
        direct = (UI / 'studio-direct.js').read_text(encoding='utf-8')
        at = direct.index('function textureOf(t, used, hue')
        got = self.node('const {gone, pixelsOf} = P;\nconst TEX = [], cache = new Map(), mine = a => a, THREE = {Texture: class { constructor() { for (const k of ["offset", "repeat", "center"]) this[k] = {set() {}}; } }};\n'
                        + direct[direct.index('let waiting = []'):].split('\n', 1)[0] + '\n' + direct[at:direct.index('\n}\n', at) + 3] + '''
const t = emptied(1, 2, {uuid: 'a', version: 1}), there = {uuid: 'b', version: 1, image: {width: 4, height: 4, tagName: 'IMG'}, flipY: true};
from = viewOf(card(), new Map([[t, twoRows]]));
const out = [textureOf(t, new Set()), textureOf(there, new Set())];
await Promise.all(waiting);
console.log(JSON.stringify(out.map(o => [o.image.from.data ? [...o.image.from.data] : o.image.from.tagName, o.needsUpdate, o.image.how.imageOrientation])));''')
        self.assertEqual(got, [[[1, 2, 3, 4, 5, 6, 7, 8], True, 'from-image'], ['IMG', True, 'flipY']])
        self.assertIn('  from = viewer.renderer;\n', direct[direct.index('export async function take(viewer) {'):])
        written = (UI / 'extras-studio.js').read_text(encoding='utf-8')
        part = written[written.index('async function exportView(viewer) {'):]
        part = part[:part.index('\n  }\n')]
        self.assertLess(part.index("(await import('./studio-pictures.js')).lend(viewer.renderer, viewer.root)"), part.index('.parseAsync('))
        self.assertIn('finally { back?.();', part)


if __name__ == '__main__':
    unittest.main()

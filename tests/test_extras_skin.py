# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The skin of the 3D character (ui/wardrobe/viewer-look.js mendSkin, viewer.js layering): the painted over spot in the
picture of Jason's skin is evened out once, and nothing else in it or in any other picture is touched; the neck lies
behind a top as far as the trunk does, so no skin comes through beside a collar."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parents[1] / 'ui' / 'wardrobe'
LOOK = (UI / 'viewer-look.js').read_text('utf-8')
VIEW = (UI / 'viewer.js').read_text('utf-8')

JS = r"""
const N = 256, made = [];
globalThis.document = {createElement: () => { const c = {width: 0, height: 0, getContext: () => ({
  drawImage: im => { c.px = im.px.slice(); },
  getImageData: (x, y, w, h) => { const data = new Uint8ClampedArray(w * h * 4); for (let b = 0; b < h; b++) for (let a = 0; a < w * 4; a++) data[b * w * 4 + a] = c.px[(y + b) * c.width * 4 + x * 4 + a]; return {data, w, h}; },
  putImageData: (d, x, y) => { for (let b = 0; b < d.h; b++) for (let a = 0; a < d.w * 4; a++) c.px[(y + b) * c.width * 4 + x * 4 + a] = d.data[b * d.w * 4 + a]; }})}; made.push(c); return c; }};
const [i, j] = [SRC.indexOf('const SPOTS'), SRC.indexOf('\n}\n', SRC.indexOf('function mend(')) + 3];
const mendSkin = new Function(SRC.slice(i, j).replace('export ', '') + 'return mendSkin;')();
// skin that gets lighter from the left to the right, with a dark spot in the box
const pic = () => { const px = new Uint8ClampedArray(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4, spot = x > 134 && x < 142 && y > 122 && y < 138; px.set(spot ? [20, 200, 90, 255] : [100 + (x >> 2), 80, 60, 255], k); } return {width: N, height: N, px}; };
const map = im => ({image: im, source: {data: im}});
const mat = (name, m) => ({name, map: m}), root = l => ({traverse: f => l.forEach(m => f({isMesh: true, material: m}))});
const im = pic(), a = map(im), other = map(pic()), was = im.px.slice(), wasOther = other.image.px.slice();
const n = mendSkin(root([mat('84f9e7fa4e1f616d/shader00_210fbc6a', a), mat('5e93d79dd2eb4a62/shader00_210fbc6a', other), {name: 'x'}]));
const px = a.image.px, at = (x, y) => [...px.slice((y * N + x) * 4, (y * N + x) * 4 + 3)];
let out = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (x < 128 || x > 147 || y < 115 || y > 144) for (let k = 0; k < 4; k++) if (px[(y * N + x) * 4 + k] !== was[(y * N + x) * 4 + k]) out++;
a.source.data = a.image;
console.log(JSON.stringify({n, mid: at(138, 130), out, other: other.image.px.every((v, i) => v === wasOther[i]), update: a.needsUpdate, again: mendSkin(root([mat('84f9e7fa4e1f616d/shader00_210fbc6a', a)])), made: made.length}));
"""


@unittest.skipUnless(shutil.which('node'), 'needs node')
class Spot(unittest.TestCase):
    def test_only_the_spot_is_evened_out_and_only_once(self):
        r = subprocess.run(['node', '-e', 'const SRC = ' + json.dumps(LOOK) + ';' + JS], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[:600])
        d = json.loads(r.stdout)
        self.assertEqual((d['n'], d['again'], d['made'], d['out'], d['other'], d['update']), (1, 0, 1, 0, True, True))
        for got, want in zip(d['mid'], (134, 80, 60)):
            self.assertLessEqual(abs(got - want), 3)

    def test_the_viewer_uses_it_on_a_body(self):
        self.assertRegex(VIEW, r"if \(kind === 'base'\) \{[^\n]*L\.mendSkin\(obj\)")


class Neck(unittest.TestCase):
    def test_the_neck_goes_back_with_the_trunk(self):
        body = VIEW[VIEW.index('function layering()'):]
        body = body[:body.index('\n  }\n')]
        self.assertRegex(body, r'neck = list\.some\(x => covers\(x, trunk\) \|\| x\.on\.includes\(trunk\)\) \? Math\.max\(INSET \* 2, deepest && deepest \+ INSET\) : 0')
        self.assertIn('up < 0 ? (layer === trunk || layer === legs ? 0 : neck)', body)
        # (the face stays where it is: only what isn't moved by the head's own bones goes back)
        no = re.search(r'const NO_INSET = /(.+?)/i;', LOOK).group(1)
        for name in ('SKEL_Head', 'FACIAL_facialRoot', 'SKEL_L_Hand'):
            self.assertTrue(re.search(no, name, re.I), name)
        for name in ('SKEL_Neck_1', 'SKEL_Spine3', 'SKEL_L_Clavicle'):
            self.assertFalse(re.search(no, name, re.I), name)


if __name__ == '__main__':
    unittest.main()

# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""A garment's picture that is a key and not a colour (ui/wardrobe/viewer-look.js unkey): only its light and dark are kept."""
import shutil
import subprocess
from pathlib import Path

import pytest

UI = Path(__file__).resolve().parent.parent / 'ui'

SCRIPT = r"""
const assert = require('node:assert/strict');
(async () => {
// a canvas good enough for the job: the picture is a function of the place, drawn at any size
globalThis.document = {createElement: () => { const c = {width: 0, height: 0}; let px = null; c.getContext = () => ({
  drawImage: (im, x, y, w, h) => { px = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) px.set([...im.at((i % w) / w, (i / w | 0) / h), 255], i * 4); c.px = px; },
  getImageData: () => ({data: px}), putImageData: d => { c.px = d.data; }}); return c; }};
const {unkey} = await import(process.argv[1] + '/wardrobe/viewer-look.js');
const piece = at => { const im = {width: 128, height: 128, at}, map = {image: im, source: {data: im}}; return {map, im, root: {traverse: f => f({isMesh: true, material: {map}})}}; };
const key = piece((x, y) => (y < .2 ? [255, 0, 255] : x < .5 ? [225, 190, 240] : [255, 255, 255]));
assert.equal(unkey(key.root), 1);
assert.notEqual(key.map.image, key.im); assert.equal(key.map.needsUpdate, true);
const seen = new Set(); for (let i = 0; i < key.map.image.px.length; i += 4) { const p = key.map.image.px; assert.ok(p[i] === p[i + 1] && p[i] === p[i + 2]); seen.add(p[i]); }
assert.deepEqual([...seen].sort(), [240, 255], 'the light and dark stay');
key.map.source.data = key.map.image; assert.equal(unkey(key.root), 0, 'once');
for (const [what, at] of [['a pink dress', () => [230, 40, 140]], ['a white one', () => [250, 250, 250]], ['a print with some magenta and black', (x, y) => (y < .2 ? [255, 0, 255] : [20, 20, 24])], ['a speck of magenta', (x, y) => (x < .1 && y < .1 ? [255, 0, 255] : [255, 255, 255])]]) {
  const p = piece(at); assert.equal(unkey(p.root), 0, what); assert.equal(p.map.image, p.im, what); }
})().catch(e => { console.error(e); process.exit(1); });
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_only_a_key_loses_its_colours():
    r = subprocess.run(['node', '-e', SCRIPT, str(UI)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr + r.stdout


def test_the_editor_asks_for_it_on_files_many_colours_share():
    v = (UI / 'wardrobe' / 'viewer.js').read_text('utf-8')
    assert "if (kind === 'garment' && /\\/m\\/[0-9a-f]+\\./.test(src.url)) L.unkey(obj);" in v


def test_the_outfit_wall_stays_off_the_barbers_page():
    """The pictures go on being made while the player walks on: only the wall's own page is drawn again."""
    c = (UI / 'closet.js').read_text('utf-8')
    calls = [ln.strip() for ln in c.splitlines() if ' wall();' in ln and not ln.startswith('function')]
    assert len(calls) == 3 and all("kind === 'outfits'" in ln for ln in calls), calls

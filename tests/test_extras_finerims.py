# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The rims' own colour on the normal car files (garage3d.js fineRims, viewer3d.js loadAssembly, app.js geLoad)."""
import shutil
import subprocess
from pathlib import Path

import pytest

UI = Path(__file__).resolve().parent.parent / 'ui'

SCRIPT = r"""
const assert = require('node:assert/strict');
(async () => {
const {assemble, fineRims} = await import(process.argv[1] + '/garage3d.js');
const src = (url, size) => ({url, size});
const piece = (role, name, hd = true) => ({src: src(name, 10), hd: hd ? src(name + '.hd', 100) : undefined, role, part: null});
const car = {tiers: {web: {body: [src('body', 1000)], pieces: {'r0@lf': piece('wheel', 'rim'), 't0@lf': piece('wheel', 'tyre', false), 'b0@lf': piece('brake', 'brake'), 'p0@bonnet': piece('part', 'bonnet')}}},
  configs: {0: {slots: {}, parts: [], pieces: ['r0@lf', 't0@lf', 'b0@lf', 'p0@bonnet'], hidden: []}}, mods: {}, decals: {}, slotNames: {}};
const web = assemble(car, '0', 'web'), fine = fineRims(web, [car]);
const at = (a, u) => a.files.find(f => f.src.url === u);
assert.ok(at(web, 'rim') && !at(web, 'rim.hd'), 'the normal files stay as they were');
assert.equal(at(fine, 'rim.hd').plain.url, 'rim', 'the rim from its high-detail file, its normal one to fall back on');
assert.ok(at(fine, 'tyre') && !at(fine, 'tyre').plain, 'a wheel file without a high-detail one stays');
assert.ok(at(fine, 'brake') && at(fine, 'bonnet') && at(fine, 'body'), 'only the wheels');
assert.equal(fine.bytes, web.bytes + 90);
assert.equal(web.files.length, fine.files.length);
// the hidden wheels another car's rims are placed by stay the small ones; the high-detail assembly is left alone
const ref = fineRims({...web, files: web.files.map(f => f.src.url === 'rim' ? {...f, ref: true} : f)}, [car]);
assert.ok(at(ref, 'rim'));
const hd = assemble(car, '0', 'hd');
assert.equal(fineRims(hd, [car]), hd);
assert.equal(fineRims(null, [car]), null);
// a rim borrowed from another car, whose files come from that car's list
const donor = {tiers: {web: {pieces: {'x@lf': piece('wheel', 'other')}}}};
assert.ok(at(fineRims({...web, files: [...web.files, {src: src('other', 10), role: 'wheel', fit: {}}]}, [car, donor]), 'other.hd'));
})().catch(e => { console.error(e); process.exit(1); });
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_the_wheels_of_a_normal_car_come_from_the_fine_files():
    r = subprocess.run(['node', '-e', SCRIPT, str(UI)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr + r.stdout


def test_the_car_editor_uses_it_and_falls_back():
    app = (UI / 'app.js').read_text('utf-8')
    load = app[app.index('  async function geLoad('):app.index('  const geDrop = ')]
    assert "Q3?.picked() === 'simple' ? asm0 : G3D_MOD_SYNC.fineRims(" in load     # a phone starts on Simple by itself: it has them too
    v = (UI / 'viewer3d.js').read_text('utf-8')
    assert 'return open(plain);' in v

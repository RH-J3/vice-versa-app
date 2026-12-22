"""EXTRAS: shop rims in 3D. A Mod shop rim the car has no model of is borrowed from another car's model (app.js
geRimDonor / geBorrow, garage3d.js mergeAssembly size, viewer3d.js fitForeign)."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'

SCRIPT = r"""
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
const G3D_MOD_SYNC = await import(process.argv[1] + '/garage3d.js');
const js = fs.readFileSync(process.argv[1] + '/app.js', 'utf8');
const take = (a, b) => { const i = js.indexOf(a), j = js.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return js.slice(i, j); };
const piece = (role, part = null) => ({src: {url: 'u/' + Math.random()}, role, part});
// this car: its own rim r0 (pieces on four corners) and tyre t0; another car (dd) has the shop rim aa000001 on
// four corners, a bike (bb) the same rim on two
const RIMS = '5fbd8e4d', TYRES = '85be39be';
const names = {[RIMS]: 'rims', [TYRES]: 'tyres'};
const car = {tiers: {web: {body: [{url: 'body'}], pieces: {'0000r0@lf_lr_rf_rr': piece('wheel'), '0000t0@lf_lr_rf_rr': piece('wheel')}}},
  configs: {0: {slots: {[RIMS]: '000000r0', [TYRES]: '000000t0'}, parts: ['000000r0', '000000t0'], pieces: ['0000r0@lf_lr_rf_rr', '0000t0@lf_lr_rf_rr'], hidden: []}},
  mods: {'000000r0': {slot: RIMS, pieces: ['0000r0@lf_lr_rf_rr']}, '000000t0': {slot: TYRES, pieces: ['0000t0@lf_lr_rf_rr']}}, decals: {}, slotNames: names};
const donor = {tiers: {web: {body: [{url: 'dbody'}], pieces: {'00aa01@lf_lr_rf_rr': piece('wheel')}}}, configs: {}, mods: {aa000001: {slot: RIMS, pieces: ['00aa01@lf_lr_rf_rr']}}, decals: {}, slotNames: names};
const bike = {tiers: {web: {body: [], pieces: {'00aa01@lf_lr': piece('wheel')}}}, configs: {}, mods: {aa000001: {slot: RIMS, pieces: ['00aa01@lf_lr']}}, decals: {}, slotNames: names};
const GARAGE = {cccccccc: car, aaaaaaaa: bike, dddddddd: donor};
const pmGarage = () => GARAGE;
eval(take('  // VICE VERSA: SHOP RIMS IN 3D.', '  // VICE VERSA END: SHOP RIMS IN 3D') + `
assert.equal(geRimDonor(car, RIMS, 'aa000001'), 'dddddddd', 'the donor on the same four corners, not the bike');
assert.equal(geRimDonor(car, RIMS, '000000r0'), '', 'its own rim is its own');
assert.equal(geRimDonor(car, RIMS, 'ffffffff'), '', 'a rim no car has a model of');
assert.equal(geRimDonor(car, TYRES, 'aa000001'), '', 'only in the slot it belongs to');
const b = geBorrow(car, {[RIMS]: 'aa000001', [TYRES]: '000000t0'});
assert.deepEqual(b.view, {[TYRES]: '000000t0'});
assert.deepEqual(b.merges, [{from: 'dddddddd', slot: RIMS, part: 'aa000001', size: true}]);
const asm = G3D_MOD_SYNC.mergeAssembly(G3D_MOD_SYNC.assemble(car, '0', 'web', {mods: b.view}), car, '0', b.view, b.merges, GARAGE, 'web');
const own = f => f.src === car.tiers.web.pieces['0000r0@lf_lr_rf_rr'].src, tyre = f => f.src === car.tiers.web.pieces['0000t0@lf_lr_rf_rr'].src;
assert.ok(asm.files.find(own).ref, 'its own rim stays hidden, as the spot the borrowed one goes on');
assert.ok(!asm.files.find(tyre).ref, 'its own tyres stay');
const got = asm.files.find(f => f.fit);
assert.equal(got.src, donor.tiers.web.pieces['00aa01@lf_lr_rf_rr'].src);
assert.equal(got.fit.kind, 'wheel'); assert.equal(got.fit.size, true);
`);
})().catch(e => { console.error(e); process.exit(1); });
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_a_shop_rim_is_borrowed_from_another_car():
    r = subprocess.run(['node', '-e', SCRIPT, str(UI)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr + r.stdout


def test_the_lists_and_the_viewer_use_it():
    app = (UI / 'app.js').read_text('utf-8')
    assert app.count('geRimDonor(src.gv, joaat(sl.slot)') == 2          # the Mod shop's and the studio's "no 3D" tags
    assert 'const b = geBorrow(src.gv, view)' in app                     # every 3D build goes through pmAsm
    assert 'pmAsm(slotOf(S.slot)?.file, car, src, tier, view, foreign, false)' in app
    v = (UI / 'viewer3d.js').read_text('utf-8')
    assert 'f.fit.size' in v

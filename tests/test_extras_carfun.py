"""EXTRAS: a vehicle's gun on another car (ui/extras-carfun.js), and that the save takes and gives back such a part."""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'
sys.path.insert(0, str(ROOT / 'engine'))

import garage

SAVE = (ROOT / 'tests' / 'fixtures' / 'drive-save.bin').read_bytes()
JS = (UI / 'extras-carfun.js').read_text('utf-8')
PARTS = re.findall(r"\['([0-9a-f]{8})', (?:TURRET|'[0-9a-f]{8}'), '[0-9a-f]{8}', '[^']+', '[^']+'\]", JS)

SCRIPT = r"""
const fs = require('node:fs'), assert = require('node:assert/strict');
globalThis.document = {addEventListener() {}};
const g = {mm: {}}, d = {}, car = {key: 'k', guid: 'a', model: '04ce68ac', modEdit: true, mods: {words: []}};
const garage = {f: {catalogue: [{model: '04ce68ac', class: 'Muscle'}, {model: 'b0a7', class: 'Watercraft'}], vehicles: [car]}};
globalThis.SGExtrasHost = {S: {garage, slot: 'f'}, gaDraft: () => g, gaTidy() {}, draftOf: () => d, redraw() {}};
new Function(fs.readFileSync(process.argv[2], 'utf8'))();
const C = SGCarFun, [roof, roof2] = C.GUNS, nose = C.GUNS.find(x => x.slot !== roof.slot);
assert.equal(C.takesGuns('f', car), true);
assert.equal(C.takesGuns('f', {...car, model: 'b0a7'}), false);       // not on a boat
assert.equal(C.takesGuns('f', {...car, model: '2f03547b'}), false);   // nor on a helicopter
assert.equal(C.takesGuns('f', {...car, modEdit: false}), false);
C.pickGun('f', car, roof.part); C.pickGun('f', car, nose.part);
assert.deepEqual([...C.gunsNow('f', car)].sort(), [roof.part, nose.part].sort());
C.pickGun('f', car, roof2.part);                                      // one gun for each place
assert.deepEqual([...C.gunsNow('f', car)].sort(), [roof2.part, nose.part].sort());
C.pickGun('f', car, roof2.part); C.pickGun('f', car, nose.part);
assert.deepEqual(g.mm, {});
const armed = {...car, mods: {words: [roof.part]}};                   // a car that was saved with one
C.pickGun('f', armed, roof.part);
assert.deepEqual([g.mm.k[roof.slot].put, g.mm.k[roof.slot].drop], [[], [roof.part]]);
assert.equal(C.gunsNow('f', armed).size, 0);
C.pickGun('f', armed, roof.part);                                     // put back: nothing to write
assert.deepEqual(g.mm, {});
C.setRadio('f', {a: '1', b: '2'}, {a: '3', b: '2'});
assert.deepEqual(d.extras.radio, {experimental: true, cars: {a: '3'}});
C.setRadio('f', {a: '1', b: '2'}, {a: '1'});
assert.equal(d.extras, undefined);
console.log('ok');
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node.js')
def test_picks(tmp_path):
    f = tmp_path / 'cf.js'
    f.write_text(SCRIPT, 'utf-8')
    r = subprocess.run(['node', str(f), str(UI / 'extras-carfun.js')], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == 'ok', r.stderr + r.stdout


def words(b):
    return {v['key']: [str(w).lower() for w in v['mods']['words']] for v in garage.read(b)['vehicles'] if v['key']}


def test_the_save_takes_each_gun_and_gives_the_car_back():
    assert len(PARTS) == 10
    was = words(SAVE)
    key = next(iter(was))
    for part in PARTS:
        on, _log = garage.apply(SAVE, {'experimental': True, 'mmSwaps': [{'key': key, 'put': [part], 'drop': []}]})
        now = words(on)
        assert sorted(now[key]) == sorted(was[key] + [part]) and {k: v for k, v in now.items() if k != key} == {k: v for k, v in was.items() if k != key}
        off, _log = garage.apply(on, {'experimental': True, 'mmSwaps': [{'key': key, 'put': [], 'drop': [part]}]})
        assert words(off) == was


def test_words_are_translated():
    said = set(re.findall(r"T\('((?:[^'\\]|\\.)+)'\)", JS)) - {'Reset'}
    for f in (UI / 'i18n').glob('*.json'):
        have = json.loads(f.read_text('utf-8'))
        assert not said - set(have), f.name


def test_wired():
    page = (UI / 'index.html').read_text('utf-8')
    assert 'extras-carfun.js' in page and 'SGCarFun?.sections(file, v, sid)' in (UI / 'app.js').read_text('utf-8')

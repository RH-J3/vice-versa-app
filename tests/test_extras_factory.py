"""Extras > Factory parts (ui/extras-factory.js, data ui/extras-factory.json from extras-tools/gen_factory.py): the data
is well formed, the page offers only slots the car's record holds a word of, a pick is one word in for the slot's old
word, a factory build changes only slots it fills, and the Garage's part swap (garage._swap_changes) takes the old
words out and puts the new ones in without stacking two parts in a slot."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth  # noqa: F401,E402  (adds engine/ to sys.path)
import garage  # noqa: E402

UI = Path(__file__).resolve().parent.parent / 'ui'
DATA = json.loads((UI / 'extras-factory.json').read_text(encoding='utf-8'))
IMPALER = 'f55d2f7a'


def test_data_is_well_formed():
    assert DATA['v'] == 1 and len(DATA['cars']) > 200
    for m, car in DATA['cars'].items():
        assert len(m) == 8 and car['n'] > 0 and car['s']
        for sl, opts in car['s'].items():
            assert sl in DATA['slots'] and len(opts) >= 2
            assert len({o[0] for o in opts}) == len(opts)
            for w, builds, shop in opts:
                assert len(w) == 8 and int(w, 16) >= 0 and shop in (0, 1) and w in DATA['names']
                assert builds and all(0 <= b < car['n'] for b in builds)
    for x in DATA['wear'].values():                                      # restore first, then five wear styles
        assert len(x['w']) == 6 and len(set(x['w'])) == 6
    assert DATA['wear']['2a69584d']['w'][:2] == ['f9c270bb', '73070847']          # Restore Engine, Style 4
    assert 'a239ac32' not in DATA['slots'] and 'e6190438' not in DATA['slots']     # plates stay on the Plate page
    tyres = {o[0]: o for o in DATA['cars'][IMPALER]['s']['85be39be']}
    assert DATA['names']['33ab00cf'] == 'Off-road tyres' and tyres['33ab00cf'][1] == [9]


SCRIPT = r"""
const fs = require('node:fs'), assert = require('node:assert/strict');
const [src, data] = process.argv.slice(2).map(p => fs.readFileSync(p, 'utf8'));
globalThis.document = {addEventListener() {}};
const G = {vehicles: [
  {key: 'k1', model: 'F55D2F7A', where: 'garage', record: true, modEdit: true, label: "'80 Impaler",
   mods: {words: ['fef4aae7', '56544852', '05ddec30', 'abafccff', '4ea635db', '1af0c0ec'], slots: {rims: {part: '1af0c0ec', locked: false}}}},
  {key: 'k2', model: 'f55d2f7a', where: 'garage', record: true, modEdit: true, mods: {words: ['56544852', '1af0c0ec'], slots: {rims: {part: '1af0c0ec', locked: true}}}},
]};
const draft = {mm: {}}; let redraws = 0;
globalThis.SGExtrasHost = {S: {garage: {f: G}}, esc: x => String(x), sign: () => '', api: () => new Promise(() => {}), toast() {},
  redraw: () => { redraws++; }, gaDraft: () => draft};
globalThis.fetch = () => Promise.resolve({ok: true, json: () => Promise.resolve(JSON.parse(data))});
new Function(src)();
const F = globalThis.SGExtrasFactory;
F.html({file: 'f'});
setTimeout(() => {
  const out = F.html({file: 'f'});
  assert.match(out, /Factory parts/); assert.match(out, /Tyres/); assert.match(out, /One-tap factory builds/);
  const v = G.vehicles[0], list = F.slotsOf(v), sl = list.map(x => x.sl);
  assert.ok(sl.includes('85be39be') && sl.includes('07be9004') && sl.includes('5fbd8e4d'));   // tyres, centre caps, rims (shop slot, not locked)
  assert.ok(!F.slotsOf(G.vehicles[1]).some(x => x.sl === '5fbd8e4d'));                     // a locked shop slot is left alone
  assert.equal(list.find(x => x.sl === '85be39be').now, '56544852');
  // a pick: one word for the slot's old word (gated on the backup switch)
  const click = d => { const b = {dataset: d, disabled: false, closest: () => b}; for (const f of listeners.click) f({target: b}); };
  F._R.ok = true; F._R.car = 'k1';
  click({vfa: 'pick', sl: '85be39be', w: '33ab00cf'});
  assert.deepEqual(draft.mm.k1.extrasFactory, {put: ['33ab00cf'], drop: ['56544852']});
  // picking what the car holds takes the pick back off
  click({vfa: 'pick', sl: '85be39be', w: '56544852'});
  assert.equal(draft.mm.k1, undefined);
  // a factory build: build 9 has off-road tyres; every change is in a slot the car holds, one for one
  const b = F.builds(JSON.parse(data).cars.f55d2f7a, list, {}).find(x => x.diff.some(([s, w]) => w === '33ab00cf'));
  assert.ok(b);
  click({vfa: 'build', i: String(b.i)});
  const m = draft.mm.k1.extrasFactory;
  assert.equal(m.put.length, m.drop.length); assert.ok(m.put.includes('33ab00cf') && m.drop.includes('56544852'));
  for (const w of m.drop) assert.ok(v.mods.words.includes(w));
  click({vfa: 'undo'}); assert.equal(draft.mm.k1, undefined);
  // wear: the record holds engine wear style 4 ('73070847'); "Like new everywhere" puts the restore word in its place
  v.mods.words.push('73070847');
  const wl = F.wearOf(v); assert.equal(wl.length, 1); assert.equal(wl[0].now, '73070847');
  click({vfa: 'wearall', l: '0'});
  assert.deepEqual(draft.mm.k1.extrasFactory, {put: ['f9c270bb'], drop: ['73070847']});
  click({vfa: 'undo'});
  // Vice Studio's Factory tab: the car the Car Editor Studio has open, gated on the Garage's Experimental switch
  globalThis.localStorage = {getItem: () => null};
  Object.assign(SGExtrasHost.S, {slot: 'f', ga: {ge: {sel: 'v:k1'}, exp: false}});
  let st = F.studio(); assert.match(st, /Turn on Experimental/); assert.doesNotMatch(st, /vv-fac-cars/);
  SGExtrasHost.S.ga.exp = true; st = F.studio(); assert.doesNotMatch(st, /Turn on Experimental/); assert.match(st, /Tyres/);
  F.press({vfa: 'pick', sl: '85be39be', w: '2ef6707a'});
  assert.deepEqual(draft.mm.k1.extrasFactory, {put: ['2ef6707a'], drop: ['56544852']});
  F.wear('2a69584d', '5'); assert.deepEqual(draft.mm.k1.extrasFactory.put.sort(), ['2ef6707a', '860437f9']);
  SGExtrasHost.S.ga.ge.sel = 'v:nope'; assert.match(F.studio(), /cars from your garage/);
  console.log('ok');
}, 50);
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node.js')
def test_page_picks_and_builds(tmp_path):
    f = tmp_path / 'fa.js'
    f.write_text(SCRIPT.replace("globalThis.document = {addEventListener() {}};",
                                "const listeners = {click: [], change: [], input: []}; globalThis.document = {addEventListener: (t, fn) => listeners[t].push(fn)};"), 'utf-8')
    r = subprocess.run(['node', str(f), str(UI / 'extras-factory.js'), str(UI / 'extras-factory.json')], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == 'ok', r.stderr + r.stdout


def test_part_swap_replaces_one_for_one():
    st = {'model': int(IMPALER, 16), 'words': [int(w, 16) for w in ('fef4aae7', '56544852', '05ddec30', 'abafccff')], 'slots': {}}
    sw = garage._swap_spec({'put': ['33ab00cf', '8fcf34b3'], 'drop': ['56544852', '05ddec30']})
    words, remove = garage._swap_changes(st, sw)[:2]
    hexw = ['%08x' % w for w in words]
    assert sorted(hexw) == sorted(['fef4aae7', '33ab00cf', '8fcf34b3', 'abafccff']) and remove == []


def test_studio_tab_wired():
    dock = (UI / 'studio-dock.js').read_text(encoding='utf-8')
    assert "{k: 'factory', label: 'Factory', icon: 'facTab', cats: []}" in dock and 'F()?.studio()' in dock
    assert 'id="vd-fac"' in (UI / 'studio-next.html').read_text(encoding='utf-8')


def test_card_wired():
    js = (UI / 'extras-main.js').read_text(encoding='utf-8')
    assert "['factory', 'Factory parts', 'car']" in js and 'SGExtrasFactory.html(s)' in js
    assert 'extras-factory.js' in (UI / 'index.html').read_text(encoding='utf-8')

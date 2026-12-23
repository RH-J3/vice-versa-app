"""EXTRAS: My garage (ui/extras-garage.js): every vehicle with its parts value at shop prices and the game's numbers.
Read only. Run in Node with the real ui/extras-carfacts.js and its data."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'

SCRIPT = r"""
const fs = require('node:fs'), assert = require('node:assert/strict');
const [facts, garage, data] = process.argv.slice(2).map(p => fs.readFileSync(p, 'utf8'));
globalThis.fetch = () => Promise.resolve({ok: true, json: () => Promise.resolve(JSON.parse(data))});
globalThis.requestAnimationFrame = f => setTimeout(f, 0);
globalThis.document = {addEventListener() {}, querySelector: () => null, body: null};
const G = {vehicles: [{key: 'a', model: '04ce68ac', where: 'garage', mods: {slots: {spoiler: {part: '06e294b6'}}, words: []}},
  {key: 'b', model: '04ce68ac', where: 'storage', mods: {slots: {}, words: []}}, {key: 'c', model: 'c1e908d2', where: 'garage'}]};
let redraws = 0;
globalThis.SGExtrasHost = {S: {garage: {f: G}}, esc: x => String(x), sign: () => '', api: () => new Promise(() => {}), redraw: () => { redraws++; }};
new Function(facts)(); new Function(garage)();
assert.match(SGExtrasGarage.html({file: 'f'}), /Loading/);
setTimeout(() => {
  assert.ok(redraws >= 1);
  const out = SGExtrasGarage.html({file: 'f'});
  assert.match(out, /Vapid Dominator ×2/);           // the same model twice
  assert.match(out, /\$410/);                          // the Dominator's spoiler at its shop price
  assert.match(out, /Bravado Banshee/);
  const r = SGExtrasGarage.rows(G);
  assert.equal(r.find(x => x.v.key === 'a').value, 410);
  console.log('ok');
}, 100);
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node.js')
def test_garage_rows(tmp_path):
    f = tmp_path / 'gg.js'
    f.write_text(SCRIPT, 'utf-8')
    r = subprocess.run(['node', str(f), str(UI / 'extras-carfacts.js'), str(UI / 'extras-garage.js'), str(UI / 'extras-carfacts.json')],
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == 'ok', r.stderr + r.stdout


def test_wired():
    assert 'extras-garage.js' in (UI / 'index.html').read_text('utf-8')
    m = (UI / 'extras-main.js').read_text('utf-8')
    assert "['garage', 'My garage', 'car']" in m and 'SGExtrasGarage.html(s)' in m


FLEET = r"""
const fs = require('node:fs'), assert = require('node:assert/strict');
const [facts, garage, data] = process.argv.slice(2).map(p => fs.readFileSync(p, 'utf8'));
globalThis.fetch = () => Promise.resolve({ok: true, json: () => Promise.resolve(JSON.parse(data))});
let click;
globalThis.document = {addEventListener(t, f) { if (t === 'click') click = f; }, querySelector: () => null, body: null};
const car = (n, more) => ({key: 'k' + n, guid: 'g' + n, spotId: 's' + n, model: '04ce68ac', where: 'garage', protectionEdit: true, protection: [],
  upgradeEdit: true, upgrades: {canAdd: ['turbo', 'nitrous']}, trunk: {size: 6, slots: []}, ...more});
const G = {vehicles: [car(1), car(2, {protection: ['glass', 'tyres', 'body'], upgrades: {canAdd: []}, trunk: {size: 10}}),   // nothing to do
  car(3, {protection: ['glass'], trunk: {size: 0}}),                                                  // no trunk: none is made
  car(4), car(5, {protectionEdit: false, upgradeEdit: false, trunk: {size: 4, slots: []}}),
  car(6, {where: 'local', conditionEdit: true, condition: {damaged: true, fuel: .4, dirt: 0}})]};
const draft = () => ({remove: {s4: {ident: 'k4'}}, replace: {}, bulletproof: {}, upgrades: {}, trunks: {}, condition: {}});
let g = draft(), exp = true;
globalThis.localStorage = {getItem: () => (exp ? '1' : null)};
globalThis.SGExtrasHost = {S: {garage: {f: G}}, esc: String, sign: () => '', api: () => new Promise(() => {}), redraw() {}, gaDraft: () => g, gaTidy() {}};
const press = k => click({target: {closest: q => (q === '[data-vfl]' ? {dataset: {vfl: k}} : null)}});
new Function(facts)(); new Function(garage)();
SGExtrasGarage.html({file: 'f'});
setTimeout(() => {
  assert.match(SGExtrasGarage.html({file: 'f'}), /Every car at once/);
  press('all');
  assert.deepEqual(g.bulletproof, {k1: true, k3: true, k6: true});            // not the full one, the locked one or the one going out
  assert.deepEqual(Object.keys(g.upgrades), ['k1', 'k3', 'k6']);
  assert.deepEqual(g.trunks, {g1: {guid: 'g1', size: 10}, g5: {guid: 'g5', size: 10}, g6: {guid: 'g6', size: 10}});   // size only: no "slots"
  assert.deepEqual(g.condition, {k6: {repair: true, refuel: true}});
  assert.doesNotMatch(SGExtrasGarage.html({file: 'f'}), /Do it all/);
  press('none');
  assert.deepEqual(g, draft());
  press('bullet'); press('bullet');                                           // a second press takes it back
  assert.deepEqual(g, draft());
  // picks made by hand are kept
  g.bulletproof.k1 = 'stack'; g.trunks.g1 = {guid: 'g1', size: 16, slots: []}; g.trunks.g5 = {guid: 'g5', size: 4, slots: [{slotIndex: 1, item: 'aa'}]};
  press('all'); press('none');
  assert.deepEqual(g.bulletproof, {k1: 'stack'});
  assert.deepEqual(g.trunks, {g1: {guid: 'g1', size: 16, slots: []}, g5: {guid: 'g5', size: 4, slots: [{slotIndex: 1, item: 'aa'}]}});
  g = draft(); exp = false; press('all');                                     // Experimental off: only the jobs that don't need it
  assert.deepEqual([g.bulletproof, g.condition], [{}, {}]);
  assert.equal(Object.keys(g.upgrades).length, 3);
  console.log('ok');
}, 100);
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node.js')
def test_every_car_at_once(tmp_path):
    f = tmp_path / 'fleet.js'
    f.write_text(FLEET, 'utf-8')
    r = subprocess.run(['node', str(f), str(UI / 'extras-carfacts.js'), str(UI / 'extras-garage.js'), str(UI / 'extras-carfacts.json')],
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == 'ok', r.stderr + r.stdout


def test_every_car_at_once_is_written():
    """The picks above through the engine, on a made-up save: written, read back, and a trunk's contents untouched."""
    import sys
    sys.path.insert(0, str(ROOT / 'engine'))
    sys.path.insert(0, str(ROOT / 'tests'))
    import garage as g
    from test_garage_trunks_add_157 import base_save
    src = base_save([dict(model='furia', key=0x1001, spot=0, words=(0x11111111, 0xc34221e6, 0x859bdb84, 0x22222222)),
                     dict(model='furia', key=0x1002, spot=1, words=(0x11111111, 0xc34221e6, 0x859bdb84, 0x22222222))])
    cars = g.read(src)['vehicles']
    assert len(cars) == 2
    bags = [{'slotIndex': 1, 'item': '0f8b3aa4', 'qty': 1, 'contents': [{'item': 'faef2a6a', 'qty': 7}]}]
    src, _ = g.apply(src, {'trunks': [{'guid': c['guid'], 'size': 4, 'slots': bags} for c in cars]})
    was = {c['key']: c['trunk'] for c in g.read(src)['vehicles']}
    cars = g.read(src)['vehicles']
    out, _ = g.apply(src, {'experimental': True, 'bulletproof': [{'key': c['key'], 'on': True} for c in cars],
                           'trunks': [{'guid': c['guid'], 'size': 10} for c in cars],
                           'upgrades': [{'key': c['key'], 'add': c['upgrades']['canAdd']} for c in cars if c['upgrades']['canAdd']]})
    for c in g.read(out)['vehicles']:
        assert sorted(c['protection']) == ['body', 'glass', 'tyres']
        assert c['trunk']['size'] == 10 and c['trunk']['slots'] == was[c['key']]['slots'] and was[c['key']]['slots']
        assert not c['upgrades']['canAdd']


def test_the_buttons_inside_a_part_are_not_hidden():
    """The redesign shows the Extras list in its own menu and hides the old chip row. It also hid every other chip row in
    Extras (My garage's sort and Every car at once, Factory parts' cars and wear)."""
    css = (UI / 'extras-pages.css').read_text('utf-8')
    rule = next(x for x in css.splitlines() if '.ms-road' in x and 'display: none' in x)
    assert '.rx > .rx-subs' in rule and ', .rx-subs' not in rule

"""EXTRAS: Car restore (engine/extras_restore.py, ui/extras-restore.js). An earlier save's cars against the save open
now: same, changed (replace in its spot), gone (a free spot), and the round trip through Save Garage's own shared-car
import reading back as the same car. Synthetic saves only (test_vehicle_share's fixture)."""
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))

import synth  # noqa: F401  (adds engine/ to sys.path)
import extras_restore as R
import garage as g
import test_vehicle_share as T

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'


def _by(res):
    return {c['label']: c for c in res['cars']}


def test_same_save_is_all_same():
    b = T.car_save()
    res = R.compare(b, b)
    assert res['counts']['same'] == 2 and res['counts']['changed'] == res['counts']['gone'] == 0


def test_changed_and_gone_then_restored():
    old = T.car_save()
    cur = T.car_save(second=None, plate=b'NEW  PLT')        # the Comet sold, the Chavos's plate changed
    res = R.compare(old, cur)
    c = _by(res)
    assert c['Chavos XS']['status'] == 'changed' and c['Chavos XS']['diff']['plate'] == {'then': 'GT3  RSS', 'now': 'NEW  PLT'}
    assert c['Chavos XS']['target'] == {'replace': '72254fb4:0'}
    assert c['Comet S2']['status'] == 'gone'
    assert res['freeSpots'] and res['room'] > 0
    shared = [{'car': c['Chavos XS']['car'], 'replace': '72254fb4:0'}, {'car': c['Comet S2']['car'], 'spot': res['freeSpots'][0]}]
    b2, _log = g.apply(cur, {'shared': shared, 'experimental': True})
    after = R.compare(old, b2)
    assert after['counts']['same'] == 2, [(x['label'], x['status'], x.get('diff')) for x in after['cars']]


def test_parts_back_listed():
    old = T.car_save()
    words = list(T.DONOR[:60])                                # the Chavos without its turbo and two odd words
    cur = T.car_save(words=tuple(words) + tuple(T.DONOR[70:120]))
    d = _by(R.compare(old, cur))['Chavos XS']
    assert d['status'] == 'changed' and len(d['diff']['partsBack']) == 3 and not d['diff']['partsOff']


SCRIPT = r"""
const fs = require('node:fs'), assert = require('node:assert/strict');
const src = fs.readFileSync(process.argv[2], 'utf8');
const L = {};
globalThis.document = {addEventListener(k, f) { L[k] = f; }};
const car = {model: '16186345', preset: '00000000', name: ['00000000', '00000000'], plate: 'GT3  RSS', words: ['aa'], rows: []};
const res = {cars: [{key: 'k1', label: 'Chavos XS', status: 'changed', car, keyNow: 'k1', target: {replace: 'p:0'}, diff: {partsBack: ['aa'], partsOff: [], rows: 0}},
  {key: 'k2', label: 'Comet S2', status: 'gone', car}, {key: 'k3', label: 'Banshee', status: 'same', car}],
  counts: {changed: 1, gone: 1, same: 1, elsewhere: 0, cant: 0}, freeSpots: ['p:2'], room: 5};
const calls = [], draft = {add: {}, remove: {}, replace: {}, plates: {k1: {}}, shared: {}, moves: [], seq: 0};
globalThis.SGExtrasHost = {esc: x => String(x), sign: () => '', ic: () => '', toast() {}, redraw() {},
  gaDraft: () => draft, slotOf: () => null, draftList: () => ({}), draftOf: () => ({}),
  api: (p, body) => { calls.push([p, body]); if (p === '/api/extras/vault') return Promise.resolve({backups: [{id: 'B1', kind: 'download', createdAt: '2026-12-15T10:00:00Z', saves: [{container: 'C1', slot: 'Manual save 1', title: 'Heavy Lifting', savedAt: '2026-12-15T10:00:00Z'}]}]});
    if (p.startsWith('/api/extras/restore')) return Promise.resolve(res);
    if (p === '/api/garage/import') return Promise.resolve({cars: [{trial: {ok: true}}]}); return Promise.reject(new Error('x')); }};
new Function(src)();
const R = SGExtrasRestore;
assert.match(R.html({file: 'f'}), /Reading the saves/);
setTimeout(async () => {
  assert.match(R.html({file: 'f'}), /Find my cars/);
  await L.click({target: {closest: () => ({dataset: {vr: 'load'}})}});
  const out = R.html({file: 'f'});
  assert.match(out, /Put back all 2/); assert.match(out, /Missing now/); assert.match(out, /Same as then/);
  assert.ok(calls.some(c => c[0].includes('backup=B1&container=C1&file=f')));
  await L.click({target: {closest: () => ({dataset: {vr: 'all'}})}});
  const sh = Object.values(draft.shared);
  assert.equal(sh.length, 2);
  assert.deepEqual(sh.find(x => x.label === 'Chavos XS').replace, 'p:0');
  assert.deepEqual(sh.find(x => x.label === 'Comet S2').spot, 'p:2');
  assert.ok(!draft.plates.k1);                                 // a pending edit of the replaced car is dropped
  assert.match(R.html({file: 'f'}), /In your changes/);
  await L.click({target: {closest: () => ({dataset: {vr: 'undo', k: 'k2'}})}});
  assert.equal(Object.values(draft.shared).length, 1);
  console.log('ok');
}, 20);
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node.js')
def test_page_one_tap(tmp_path):
    f = tmp_path / 'rs.js'
    f.write_text(SCRIPT, 'utf-8')
    r = subprocess.run(['node', str(f), str(UI / 'extras-restore.js')], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == 'ok', r.stderr + r.stdout


def test_wired():
    assert 'extras-restore.js' in (UI / 'index.html').read_text('utf-8')
    m = (UI / 'extras-main.js').read_text('utf-8')
    assert "['restore', 'Car restore', 'restore']" in m and 'SGExtrasRestore.html(s)' in m
    assert "'/api/extras/restore'" in (ROOT / 'engine' / 'app.py').read_text('utf-8')

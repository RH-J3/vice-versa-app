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

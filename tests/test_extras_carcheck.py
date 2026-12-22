"""EXTRAS: Car check (ui/extras-carcheck.js), read only: every part the draft puts on a car, judged against the car's
own lists (ui/studio/studio-cars.json), the fit lists and the parts proven on an Xbox. Run in Node on the file itself."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'

SCRIPT = r"""
const fs = require('node:fs'), assert = require('node:assert/strict');
const [js, data] = [fs.readFileSync(process.argv[2], 'utf8'), fs.readFileSync(process.argv[3], 'utf8')];
const draft = {mods: {k1: {spoiler: '06e294b6', bumper_f: ''}}, swaps: {k1: {spoiler: {part: '0ec11c84'}}},
  mm: {k1: {'mg:bp': {put: ['b8f23806', 'f9951ee2']}}, k2: {odd: {put: ['deadbeef', '7cbe8f76']}}}, add: {}, extras: {spec: {cars: {k3: {}}}}};
let redraws = 0;
globalThis.SGExtrasHost = {S: {garage: {f: {vehicles: [{key: 'k1', model: '04ce68ac', label: 'Vapid Dominator'}, {key: 'k2', model: '04ce68ac', label: 'Dom 2'}, {key: 'k3', model: '04ce68ac'}]}}},
  gaDraft: () => draft, esc: x => String(x), sign: () => '', api: () => new Promise(() => {}), redraw: () => { redraws++; }};
globalThis.fetch = () => Promise.resolve({ok: true, json: () => Promise.resolve(JSON.parse(data))});
new Function(js)();
const C = globalThis.SGExtrasCarCheck;
C.html({file: 'f'});
setTimeout(() => {
  const L = Object.fromEntries(C.review({file: 'f'}).flatMap(c => c.rows.map(r => [c.key + ':' + r.slot + ':' + r.p, r.level])));
  assert.equal(L['k1:spoiler:06e294b6'], 'own');
  assert.equal(L['k1:bumper_f:'], 'own');
  assert.equal(L['k1:spoiler:0ec11c84'], 'other');
  assert.equal(L['k1:bp:b8f23806'], 'proven');
  assert.equal(L['k1:bp:f9951ee2'], 'proven');
  assert.equal(L['k2:odd:deadbeef'], 'unknown');
  assert.ok(['own', 'test'].includes(L['k2:odd:7cbe8f76']), 'a headlight tint word is a tint, not an unknown part');
  assert.equal(L['k3:spec:'], 'danger');
  assert.equal(C.review({file: 'f'})[0].worst, 'danger');   // worst car first
  assert.match(C.html({file: 'f'}), /2 parts could break a car/);
  console.log('ok');
}, 50);
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node.js')
def test_levels(tmp_path):
    f = tmp_path / 'cc.js'
    f.write_text(SCRIPT, 'utf-8')
    r = subprocess.run(['node', str(f), str(UI / 'extras-carcheck.js'), str(UI / 'studio/studio-cars.json')], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == 'ok', r.stderr


def test_wired():
    assert 'extras-carcheck.js' in (UI / 'index.html').read_text('utf-8')
    m = (UI / 'extras-main.js').read_text('utf-8')
    assert "['carcheck', 'Car check', 'check-circle']" in m and 'SGExtrasCarCheck.html(s)' in m


def test_read_only():
    js = (UI / 'extras-carcheck.js').read_text('utf-8')
    assert 'gaDraft(s.file) || {}' in js
    # it reads the draft and never writes it: no assignment into the draft's tables
    import re
    assert not re.search(r'\.(mods|mm|swaps|add|extras)(\?\.)?\[[^\]]*\]\s*(\|\||\?\?)?=(?!=)', js)
    assert 'delete ' not in js


def test_headlight_tints_match_tint_tool():
    """Car check's headlight tint words are the Extras tint tool's FRONT_W, in the same colour order as the tail ones."""
    import re
    cc = (UI / 'extras-carcheck.js').read_text('utf-8')
    main = (UI / 'extras-main.js').read_text('utf-8')
    front = re.findall(r"'?([0-9a-f]{8})'?:", re.search(r'const TINT_F = \{(.*?)\};', cc, re.S).group(1))
    rear = re.findall(r"'?([0-9a-f]{8})'?:", re.search(r'const TINT = \{(.*?)\};', cc, re.S).group(1))
    assert front == re.findall(r"'([0-9a-f]{8})'", re.search(r'const FRONT_W = \[(.*?)\];', main).group(1))
    names = lambda t: re.findall(r":\s*'([^']+)'", re.search(t, cc, re.S).group(1))
    assert len(front) == len(rear) == 14 and names(r'const TINT_F = \{(.*?)\};') == names(r'const TINT = \{(.*?)\};')

"""Vice Versa: Share card in the Car Editor Studio (ui/extras-share.js). Makes a picture only: nothing is written."""
import shutil
import subprocess
from pathlib import Path

import pytest

UI = Path(__file__).resolve().parent.parent / 'ui'

SCRIPT = r"""
const assert = require('node:assert/strict');
const path = require('node:path');
require(path.join(process.argv[1], 'extras-share.js'));
const S = globalThis.SGExtrasShare;
assert.deepEqual(S.SIZES, {wide: [1200, 630], tall: [1080, 1350]});
assert.equal(S.fileName("'90 Elegy", 'wide'), 'vice-versa-90-elegy-1200x630.png');
assert.equal(S.fileName('', 'tall'), 'vice-versa-car-1080x1350.png');
// prices are optional: none known gives no total, some known gives their sum
const rows = [['Spoiler', 'Annis Wing', '8b373b73'], ['Rims', 'SOB Gigamesh Rims', '0cd54998'], ['Horn', 'Horn 3', 'aaaaaaaa'], [null, 'x']];
const none = S.cardData("'90 Elegy", 'Garage', rows, () => undefined);
assert.equal(none.rows.length, 3); assert.equal(none.total, null); assert.ok(none.rows.every(r => r.price === null));
const priced = S.cardData("'90 Elegy", 'Garage', rows, w => ({'8b373b73': 290, '0cd54998': 1375})[w]);
assert.equal(priced.total, 1665); assert.equal(priced.priced, 2); assert.equal(priced.rows[2].price, null);
// rows that don't fit end in "+ n more"
assert.deepEqual(S.shownRows([1, 2, 3], 5), {rows: [1, 2, 3], more: 0});
assert.deepEqual(S.shownRows([1, 2, 3, 4, 5, 6], 4), {rows: [1, 2, 3], more: 3});
for (const k of ['wide', 'tall']) { const L = S.layout(k); assert.equal(L.W, S.SIZES[k][0]); assert.equal(L.H, S.SIZES[k][1]); assert.ok(L.maxRows >= 8, k); }
// draw on a recording context: the car, the parts, the prices when known, the footer, the 3D picture
const ctx = () => { const t = []; return {t, img: [], fillText(s) { t.push(String(s)); }, measureText: s => ({width: String(s).length * 9}), fillRect() {},
  createLinearGradient: () => ({addColorStop() {}}), drawImage(...a) { this.img.push(a); }, set font(v) {}, set fillStyle(v) {}, set textAlign(v) {}, set textBaseline(v) {}}; };
let c = ctx();
S.draw(c, 'wide', priced, {width: 1800, height: 1050});
for (const s of ["'90 Elegy", 'Spoiler', 'Annis Wing', 'SOB Gigamesh Rims', '$1,375', 'Made with Vice Versa']) assert.ok(c.t.some(x => x.includes(s)), s);
assert.ok(c.t.some(x => x.includes('shop price $1,665')));
assert.equal(c.img.length, 1);
const [, sx, sy, sw, sh, dx, dy, dw, dh] = c.img[0];
assert.ok(Math.abs(sw / sh - dw / dh) < 1e-6 && sx >= 0 && sy >= 0, 'the 3D picture is cropped, not stretched');
c = ctx();
S.draw(c, 'tall', none, null);
assert.ok(!c.t.some(x => x.includes('$')), 'no prices without the price file');
assert.equal(c.img.length, 0);
const many = S.cardData('Car', '', Array.from({length: 40}, (_, i) => ['Slot ' + i, 'Part ' + i, '']), () => undefined);
c = ctx(); const r = S.draw(c, 'wide', many, null);
assert.ok(r.more > 0 && c.t.includes(`+ ${r.more} more`));
assert.match(S.cams(null, true), /data-vv-share/); assert.match(S.cams(null, false), /disabled/);
console.log('ok');
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_card_logic():
    r = subprocess.run(['node', '-e', SCRIPT, str(UI)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip().endswith('ok'), r.stdout + r.stderr


def test_hooks():
    app = (UI / 'app.js').read_text()
    assert ("globalThis.SGExtrasShare?.seen(s, car, info, () => [...info.slots, ...stExtraSlots(s, car)].filter(sl => info.changed(sl))"
            ".map(sl => [stSlotText(sl), info.name(sl, info.cur(sl)), info.cur(sl)]));   // EXTRAS: Share card") in app
    i = app.index('globalThis.SGExtrasShare?.seen(')
    assert 'info = stInfo(s, car)' in app[app.rindex('\n', 0, app.rindex('\n', 0, i)):i], 'right after stEditor reads the car'
    assert app.count('globalThis.SGExtrasShare?.cams(vw, loaded && !GE.busy)') == 1
    assert '<script defer src="extras-share.js"></script>' in (UI / 'index.html').read_text()
    assert '.vv-share-pop' in (UI / 'extras-main.css').read_text()


def test_picture_only():
    js = (UI / 'extras-share.js').read_text()
    assert "fetch('extras-carfacts.json')" in js and 'SGExtrasCar?.price' in js   # prices: optional
    for bad in ('api(', 'draft', 'localStorage', 'method:'):
        assert bad not in js, bad
    assert 'Made with Vice Versa' in js and "'image/png'" in js

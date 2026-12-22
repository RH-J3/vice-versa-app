"""EXTRAS: Check before saving (ui/extras-review.js): the Save bar's Review list with a grade on every change, the
Extras edits listed too, Remove for one change (and Put it back), and Save held until Looks right is pressed.
Run in Node against the real module with a stand-in for the page."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'

SCRIPT = r"""
const fs = require('node:fs'), assert = require('node:assert/strict');
const src = fs.readFileSync(process.argv[2], 'utf8');
const on = {}, store = {};
let saveClicks = 0, redraws = 0, kept = 0, toasts = [];
const saveBtn = {disabled: false, click() { saveClicks++; }};
globalThis.document = {addEventListener: (t, f) => { on[t] = f; }, querySelector: q => q === '#pending [data-act="save"]' ? saveBtn : null};
globalThis.localStorage = {getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }};
globalThis.SGKeepDrafts = () => { kept++; };
globalThis.setTimeout = () => 1; globalThis.clearTimeout = () => {};
const money = {label: 'Cash (Lucia)', value: 100, newValue: 5000};
const raw = {label: 'Raw 0x1234', value: 1, newValue: 2};
const d = {money: {m1: money}, ammo: {}, stats: {}, raw: {r1: raw}, world: {time: {hour: 8, minute: 0}, radio: {vault: true}},
  completion: {hoops: true, storyFixes: {a: true}},
  extras: {cooldowns: {experimental: true, families: ['dumpster']}, clock: {experimental: true}},
  extrasGameSlots: {lucia: [{slot: '0a', add: [[1, 2]]}]}};
globalThis.SGExtrasHost = {esc: x => String(x).replace(/</g, '&lt;'), sign: k => `[${k}]`, ic: () => '', draftOf: () => d,
  draftList: x => ({money: Object.values(x.money), raw: Object.values(x.raw), world: x.world, completion: x.completion, extras: x.extras, gs: x.extrasGameSlots}),
  redraw: () => { redraws++; }, toast: m => { toasts.push(m); }};
new Function(src)();
const R = globalThis.SGExtrasReview;
const list = [money, raw, {label: 'Time of day', value: '07:00', newValue: '08:00'}, {label: 'Radio station: The Vault Radio', value: 'locked', newValue: 'unlocked'},
  {label: 'Basketball hoops: all', value: '', newValue: 'scored'}, {label: 'Story fix: Monty', value: '', newValue: 'applied'},
  {label: 'Street encounter reset: Dumpster Lawyer (experimental)', value: 3, newValue: 0}];
const fmt = c => c.plain != null ? c.plain : `${c.value} to ${c.newValue}`;
const s = {file: 'SARC0001'};

// grades and where each change lives
let out = R.html(list, s, d, fmt, true);
assert.match(out, /10 changes: 5 spare save first · 2 check in game · 3 safe/);
assert.match(out, /Encounters and waits \(Extras\)/);              // Extras edits are listed
assert.match(out, /Forced look: outfit slot 0a \(Lucia, Extras\)/);
assert.match(out, /Clock test \(Extras\)/);
assert.match(out, /Looks right, save/);                            // held: Save waits for a look
assert.match(out, /checked> Always check before saving/);          // on by default
assert.equal(R.where(money, d).kind, 'money');
assert.deepEqual(R.where(list[3], d).path, ['world', 'radio', 'vault']);
assert.deepEqual(R.where(list[4], d).path, ['completion', 'hoops']);
assert.equal(R.where(list[5], d).path, null);                      // a story fix has no Remove here
assert.equal((out.match(/data-rv="drop"/g) || []).length, 8);
// the spare-save rows come first
assert.ok(out.indexOf('Raw 0x1234') < out.indexOf('Cash (Lucia)'));

// Remove one change, then Put it back
const click = (rv, i) => on.click({target: {closest: () => ({dataset: {rv, i: String(i)}})}, preventDefault() {}});
const idx = i => i;                                                // items keep the list's own order: money is 0
click('drop', idx(0));
assert.equal(Object.keys(d.money).length, 0);
assert.equal(kept, 1); assert.ok(redraws >= 1);
out = R.html(list.slice(1), s, d, fmt, true);
assert.match(out, /Removed: Cash \(Lucia\)/);
click('back');
assert.equal(d.money.m1, money);
// a nested change: its empty box goes, the draft's own box stays
out = R.html(list, s, d, fmt, true);
click('drop', 3);
assert.equal(d.world.radio, undefined); assert.ok(d.world.time);
click('back');
assert.equal(d.world.radio.vault, true);
// an Extras forced look
out = R.html(list, s, d, fmt, true);
const gi = R.extrasItems(d).findIndex(x => x.path[0] === 'extrasGameSlots') + list.length;
click('drop', gi);
assert.equal(d.extrasGameSlots.lucia, undefined);
click('back');
assert.equal(d.extrasGameSlots.lucia[0].slot, '0a');

// Save is held until Looks right; a new edit holds it again
assert.equal(R.hold('SARC0001'), true);
out = R.html(list, s, d, fmt, true);
click('ok');
assert.equal(saveClicks, 1);
assert.equal(R.hold('SARC0001'), false);
d.money.m2 = {label: 'Cash (Jason)', value: 1, newValue: 2};
assert.equal(R.hold('SARC0001'), true);
// saved already: no Looks right, a hint instead
out = R.html(list, s, d, fmt, false);
assert.doesNotMatch(out, /Looks right/); assert.match(out, /Already saved/);
// turned off: never held
on.change({target: {closest: () => ({checked: false})}});
assert.equal(store['vv-review-first'], '0');
assert.equal(R.hold('SARC0001'), false);
console.log('ok');
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node.js')
def test_review(tmp_path):
    f = tmp_path / 'rv.js'
    f.write_text(SCRIPT, 'utf-8')
    r = subprocess.run(['node', str(f), str(UI / 'extras-review.js')], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == 'ok', r.stderr + r.stdout


def test_wired():
    html = (UI / 'index.html').read_text('utf-8')
    assert 'extras-review.js' in html and html.index('extras-review.js') < html.index('src="app.js"')
    app = (UI / 'app.js').read_text('utf-8')
    assert app.count('EXTRAS: Check before saving') == 3
    assert 'globalThis.SGExtrasReview.html(list, s, d,' in app
    assert "globalThis.SGExtrasReview?.hold(S.slot)) { S.reviewOpen = true;" in app
    assert '.vv-rv ' in (UI / 'extras-main.css').read_text('utf-8')

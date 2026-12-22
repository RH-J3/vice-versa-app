"""Vice Versa: more car parts in 3D (ui/extras-parts3d.js, ui/extras-parts3d.json, extras-tools/gen_parts3d.py):
a part whose model is its switch's default pieces (gear knobs, searchlights, truck-bed lights ...) and the roof lights
built from LeonidaPedia's per-car mount and shared light, at the mount's own nodes."""
import importlib.util
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'
NAME = re.compile(r'[a-z0-9_]{3,80}')


def data():
    return json.loads((UI / 'extras-parts3d.json').read_text())


def test_map_shape():
    d = data()
    assert d['format'] == 'vice-versa-parts3d/1'
    assert 'leonidapedia.wiki' in d['source'] and 'Kerosene' in d['source']
    assert all(NAME.fullmatch(f) and f.startswith('cmn_') for f in d['files'])
    assert all(NAME.fullmatch(s) and s.startswith('lights_roof_offr_') and '_mnt_' in s for s in d['suffixes'])
    assert len(d['roof']) >= 25 and len(d['cars']) >= 100
    for part, r in d['roof'].items():
        assert re.fullmatch(r'[0-9a-f]{8}', part)
        suf, light, n = d['suffixes'][r[0]], d['files'][r[1]], r[2]
        assert light.startswith('cmn_lights_roof_')
        # a bar mount says how many bars it carries in its own name; a spotlight row has 2 to 6
        bar = re.search(r'_mnt_x(\d)$', suf)
        assert (n == int(bar.group(1))) if bar else (2 <= n <= 6), (part, suf, n)
        assert ('lightbar' in light) == bool(bar), (part, suf, light)
        assert len(r) == 3 or r[3:] == [1]
    for model, idx in d['cars'].items():
        assert NAME.fullmatch(model) and idx and all(0 <= i < len(d['suffixes']) for i in idx)
    # no model file and no address of one is shipped: names only
    assert '.glb' not in (UI / 'extras-parts3d.json').read_text()


def test_gear_knobs_all_fourteen():
    d = data()
    files = [d['files'][i] for i in d['knobs'].values()]
    assert sorted(files) == ['cmn_shifter_head_lr_%02d' % i for i in range(1, 15)]
    # the shop's own list of shifter heads (engine/garagemods.py) is the same 14 words
    sys.path.insert(0, str(ROOT / 'engine'))
    import garagemods
    words = garagemods.LISTS['interior_shifter_head']
    words = {words[i:i + 8] for i in range(0, len(words), 8)} if isinstance(words, str) else {w if isinstance(w, str) else w[0] for w in words}
    assert set(d['knobs']) == words
    # checked by shape: the ball (296 triangles), the diamond (1,038), the bullet (884) and the knife hilt (1,665)
    # have the same triangle counts in Save Garage's export and in LeonidaPedia's files 02, 03, 05 and 07
    assert d['files'][d['knobs']['912e74c7']].endswith('_02') and d['files'][d['knobs']['7ee7d03a']].endswith('_03')
    assert d['files'][d['knobs']['a5171ca4']].endswith('_05') and d['files'][d['knobs']['36d8c01d']].endswith('_07')
    assert d['files'][d['knobs']['0415eb38']].endswith('_12')        # the microphone: the one head no car's files have


def test_engine_route_takes_the_paths():
    sys.path.insert(0, str(ROOT / 'engine'))
    import extras_more
    d = data()
    for f in d['files']:
        assert extras_more.check('lp', 'models/vehicle_part/%s.glb' % f)
    model = sorted(d['cars'])[0]
    assert extras_more.check('lp', 'models/vehicle_part/%s_%s.glb' % (model, d['suffixes'][d['cars'][model][0]]))


def test_generator_reads_an_option_off_the_export(tmp_path):
    spec = importlib.util.spec_from_file_location('gen_parts3d', ROOT / 'extras-tools' / 'gen_parts3d.py')
    gen = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gen)
    rows = [('rebel_lights_roof_offr_bar_med_mnt_x1', 1476), ('granger_lights_roof_offr_bar_med_mnt_x1', 1500),
            ('rebel_lights_roof_offr_spot_mnt_02', 1992), ('cmn_lights_roof_lightbar_med_02', 2968),
            ('cmn_lights_roof_lightbar_med_02a', 2968), ('cmn_lights_roof_spotlight_01', 1330), ('cmn_shifter_head_lr_01', 1400)]
    models = tmp_path / 'models.jsonl'
    models.write_text(''.join(json.dumps({'model_kind': 'vehicle_part', 'page_key': k, 'tris': t}) + '\n' for k, t in rows))
    piece = lambda t: {'hd': {'triangles': t}}
    man = {'mod_slots': {'253270ab': 'lights_roof'}, 'vehicles': {'b802dd46': {'model': 'rebel',
           'pieces': {'m1': piece(1476), 'l1': piece(2968), 'm2': piece(1992), 's1': piece(1330), 's2': piece(1330), 'x': piece(7)},
           'mods': {'ef9af9b6': {'slot': '253270ab', 'pieces': ['m1', 'l1']}, '749a54ad': {'slot': '253270ab', 'pieces': ['s1', 'm2', 's2']},
                    'deadbeef': {'slot': '253270ab', 'pieces': ['x']}}}}}
    manifest = tmp_path / 'manifest.json'
    manifest.write_text(json.dumps(man))
    out = gen.read(str(models), str(manifest))
    roof = {p: (out['suffixes'][r[0]], out['files'][r[1]], r[2]) for p, r in out['roof'].items()}
    assert roof == {'ef9af9b6': ('lights_roof_offr_bar_med_mnt_x1', 'cmn_lights_roof_lightbar_med_02', 1),
                    '749a54ad': ('lights_roof_offr_spot_mnt_02', 'cmn_lights_roof_spotlight_01', 2)}
    bar = out['suffixes'].index('lights_roof_offr_bar_med_mnt_x1')
    assert bar in out['cars']['rebel'] and out['cars']['granger'] == [bar]      # a car Save Garage never exported it on
    assert out['files'][out['knobs']['0a5ce72e']] == 'cmn_shifter_head_lr_01'


def test_hooks():
    app, g3d, js = (UI / 'app.js').read_text(), (UI / 'garage3d.js').read_text(), (UI / 'extras-parts3d.js').read_text()
    assert '<script defer src="extras-parts3d.js"></script>' in (UI / 'index.html').read_text()
    assert app.count('globalThis.SGExtrasParts3D?.dress(GE.viewer') == 1 and app.count('globalThis.SGExtrasParts3D?.draws(') == 3
    assert "globalThis.SGExtrasMounts?.donor(gv, gv.slotNames?.[sl] || sl, part" in app
    assert g3d.count('globalThis.SGExtrasParts3D?.switchPieces(') == 1 and g3d.count('EXTRAS') == 1
    assert "fetch('extras-parts3d.json')" in js and "'/api/extras/more/file?src=lp&p='" in js
    assert 'leonidapedia' not in js.replace('LeonidaPedia', '').replace('leonidapedia.wiki', '')   # no address of its own: the engine's route only
    mounts = (UI / 'extras-mounts.js').read_text()
    assert "'3997fad5': ['mod_shifter_head_attach']" in mounts and 'model: modelOf' in mounts


SCRIPT = r"""
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
const ui = process.argv[1];
globalThis.fetch = async f => ({ok: true, json: async () => JSON.parse(fs.readFileSync(ui + '/' + f, 'utf8'))});
(0, eval)(fs.readFileSync(ui + '/extras-mounts.js', 'utf8'));
(0, eval)(fs.readFileSync(ui + '/extras-parts3d.js', 'utf8'));
await new Promise(r => setTimeout(r, 50));
const X = globalThis.SGExtrasParts3D, G = await import(ui + '/garage3d.js');
assert.ok(X.ready && globalThis.SGExtrasMounts.ready);
// the manifest's shape for a gear knob: no pieces, one switch whose default is the knob's model
const man = {format: 'save-garage-web3d/1', mod_slots: {a3f3538a: 'searchlight', '5fbd8e4d': 'rims'}, vehicles: {
  '0bba2261': {display_name: 'Elegy', body: [{file: 'garage/0bba2261/body.glb', bytes: 1}],
    pieces: {b23f17a5: {file: 'garage/0bba2261/b23f17a5.glb', bytes: 1, role: 'switch', part: 'a509a822'},
             br000001: {file: 'garage/0bba2261/br.glb', bytes: 1, role: 'switch'}, s0000001: {file: 'garage/0bba2261/s.glb', bytes: 1, role: 'switch'}},
    mods: {'515a05c7': {slot: '3997fad5', pieces: [], hides: [], switches: [{default: ['b23f17a5'], options: {'42216124': ['b23f17a5']}}]},
           '4b4b5159': {slot: 'a3f3538a', pieces: [], hides: [], switches: [{default: ['s0000001'], options: {}}]},
           'aaaaaaaa': {slot: '5fbd8e4d', pieces: [], hides: [], switches: [{default: ['br000001'], options: {}}]}},
    configurations: {0: {parts: [], pieces: [], slots: {}, colour_rgb: '#101010'}}}}};
const g = G.readGarage(man, 'https://x.test/a/'), v = g['0bba2261'];
assert.deepEqual(v.mods['515a05c7'].pieces, ['b23f17a5']);        // the knob is the part's model now
assert.deepEqual(v.mods['4b4b5159'].pieces, ['s0000001']);
assert.deepEqual(v.mods['aaaaaaaa'].pieces, []);                  // a slot not on the list is left as it was
assert.ok(G.hasModel(v, '515a05c7'));
const asm = G.assemble(v, '0', 'web', {mods: {'3997fad5': '515a05c7'}});
assert.deepEqual(asm.missing, []);
assert.ok(asm.files.some(f => f.src.url.endsWith('/b23f17a5.glb')));
assert.ok(X.draws(v, g, 'interior_shifter_head', '515a05c7'));
// roof lights: the mount of the car and the shared light, on the mount's own nodes
const bar = X.plan('baller2', 'lights_roof', 'ef9af9b6');
assert.deepEqual(bar, {mount: 'baller2_lights_roof_offr_bar_med_mnt_x1', light: 'cmn_lights_roof_lightbar_med_02', at: ['mod_attach_lightbar1_m'], inferred: false});
assert.deepEqual(X.plan('baller2', 'lights_roof', '34d0ca11').at, ['mod_attach_lightbar1_m', 'mod_attach_lightbar2_m']);
const spots = X.plan('rebel', 'lights_roof', '6fe8f804');
assert.equal(spots.mount, 'rebel_lights_roof_offr_spot_mnt_02');
assert.deepEqual(spots.at, ['mod_attach_spot_x4a_m', 'mod_attach_spot_x4b_m', 'mod_attach_spot_x4c_m', 'mod_attach_spot_x4d_m']);
assert.equal(X.plan('elegy', 'lights_roof', '6fe8f804'), null);   // the Elegy has no spotlight mount
assert.equal(X.plan('nosuchcar', 'lights_roof', 'ef9af9b6'), null);
assert.equal(X.plan('rebel', 'spoiler', 'ef9af9b6'), null);
assert.deepEqual(X.plan('elegy', '3997fad5', '0415eb38'), {knob: 'cmn_shifter_head_lr_12'});
// dress(): the two files are asked of the engine's route, the mount goes under the chassis in its own space, each
// light on its node
class Node { constructor(name) { this.name = name || ''; this.children = []; this.userData = {}; this.parent = null; this.isBone = false;
    this.matrix = {copy: m => { this.took = m; return this.matrix; }, invert: () => this.matrix, decompose: () => {}}; this.matrixWorld = {of: this}; this.position = {}; this.quaternion = {}; this.scale = {}; }
  add(o) { o.parent = this; this.children.push(o); return this; }
  traverse(f) { f(this); for (const c of this.children) c.traverse(f); }
  getObjectByName(n) { let hit = null; this.traverse(o => { if (!hit && o.name === n) hit = o; }); return hit; }
  updateMatrixWorld() {} }
const car = new Node('vehicle'), body = new Node('body'), chassis = new Node('chassis'); chassis.isBone = true; body.add(chassis); car.add(body);
const asked = [];
const viewer = {vehicle: {root: car}, openKept: async src => { asked.push(src);
  const key = decodeURIComponent(src.url.split('p=')[1]).replace('models/vehicle_part/', '').replace('.glb', '');
  const scene = new Node(''), root = new Node(key); scene.add(root);
  if (/_mnt_/.test(key)) { root.add(new Node('mod_attach_lightbar1_m')); root.add(new Node('mod_attach_lightbar2_m')); }
  return scene; }};
const gvB = {slotNames: {'253270ab': 'lights_roof'}, mods: {}};
const garage = {'08852855': gvB};
assert.equal(globalThis.SGExtrasMounts.model(gvB, garage), 'baller2');
const n = await X.dress(viewer, {gv: gvB, garage, view: {'253270ab': '34d0ca11', '5fbd8e4d': 'aaaaaaaa'}, has: () => false});
assert.equal(n, 1);
assert.deepEqual(asked.map(s => decodeURIComponent(s.url)), ['/api/extras/more/file?src=lp&p=models/vehicle_part/baller2_lights_roof_offr_bar_xsml_mnt_x2.glb',
  '/api/extras/more/file?src=lp&p=models/vehicle_part/cmn_lights_roof_lightbar_xsml_02.glb', '/api/extras/more/file?src=lp&p=models/vehicle_part/cmn_lights_roof_lightbar_xsml_02.glb']);
assert.ok(asked.every(s => s.meshopt === true));
const holder = chassis.children[0];
assert.equal(holder.userData.vvPart, '34d0ca11'); assert.equal(holder.userData.sgRole, 'part');
const mount = holder.children[0];
assert.equal(mount.took.of.name, 'baller2_lights_roof_offr_bar_xsml_mnt_x2');      // moved back to the model's own origin
for (const a of ['mod_attach_lightbar1_m', 'mod_attach_lightbar2_m']) {
  const light = mount.getObjectByName(a).children[0];
  assert.equal(light.took.of.name, 'cmn_lights_roof_lightbar_xsml_02');
}
// a part the car's own files have is left to them, and a failed fetch leaves the car as it was
assert.equal(await X.dress(viewer, {gv: gvB, garage, view: {'253270ab': '34d0ca11'}, has: () => true}), 0);
assert.equal(await X.dress({...viewer, openKept: async () => { throw new Error('offline'); }}, {gv: gvB, garage, view: {'253270ab': 'ef9af9b6'}, has: () => false}), 0);
// the car's own knob (the body's shifter_head bone) is drawn to a point once a picked head is a model of its own
const bone = n => { const b = new Node(n); b.isBone = true; b.scale = {v: 1, setScalar(x) { this.v = x; }}; return b; };
const mk = withPiece => { const c = new Node('vehicle'), b = new Node('b'); b.userData.sgRole = 'body'; b.add(bone('chassis')); b.children[0].add(bone('shifter_head')); c.add(b);
  if (withPiece) { const p = new Node('p'); p.userData.sgRole = 'part'; p.add(bone('shifter_head')); c.add(p); } return c; };
const gvK = {slotNames: {}, mods: {}}, gK = {'0bba2261': gvK}, vK = c => ({vehicle: {root: c}, openKept: viewer.openKept});
const c1 = mk(true); await X.dress(vK(c1), {gv: gvK, garage: gK, view: {'3997fad5': '0a5ce72e'}, has: () => true});
assert.ok(c1.children[0].getObjectByName('shifter_head').scale.v < 0.001);
assert.equal(c1.children[1].getObjectByName('shifter_head').scale.v, 1);            // the head's own bone stays
const c2 = mk(false); await X.dress(vK(c2), {gv: gvK, garage: gK, view: {'3997fad5': '0a5ce72e'}, has: () => true});
assert.equal(c2.children[0].getObjectByName('shifter_head').scale.v, 1);            // a whole-car file with the head built in
const c3 = mk(true); await X.dress(vK(c3), {gv: gvK, garage: gK, view: {'253270ab': 'ef9af9b6'}, has: () => true});
assert.equal(c3.children[0].getObjectByName('shifter_head').scale.v, 1);            // no head picked
console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_switch_pieces_plan_and_dress():
    r = subprocess.run(['node', '-e', SCRIPT, str(UI)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip() == 'ok', r.stderr[-3000:]

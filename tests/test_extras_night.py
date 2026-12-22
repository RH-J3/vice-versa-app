"""Vice Versa: Night in the Car Editor Studio 3D view (ui/extras-night.js). View only: nothing is written."""
import shutil
import subprocess
from pathlib import Path

import pytest

UI = Path(__file__).resolve().parent.parent / 'ui'

SCRIPT = r"""
const assert = require('node:assert/strict');
const path = require('node:path');
const ui = process.argv[1];
require(path.join(ui, 'extras-night.js'));
const N = globalThis.SGExtrasNight;
(async () => {
  // tint words: the 14 rear and the 14 front words name the same colours
  assert.equal(N.tintName('6d956233'), 'Red');
  assert.equal(N.tintName('33003d0A'), 'Blue');
  assert.equal(N.tintName('aced1616'), 'Cyan');
  assert.equal(N.tintName('7cbe8f76'), 'Blue');          // light_tint_front_blue
  assert.equal(N.tintName('ef849027'), 'None');
  assert.equal(N.tintName('deadbeef'), null);
  assert.equal(N.REAR_W.length, 14); assert.equal(N.FRONT_W.length, 14);
  // the glow: warm white and red; a colour tint gives its colour, a black one dims, None leaves it
  const plain = N.glowColours([]);
  assert.ok(plain.head[0] > 0.9 && plain.head[2] > 0.5 && plain.tail[0] > 0.9 && plain.tail[1] < 0.1);
  const c = N.glowColours([['light_tint_front', '7cbe8f76'], ['light_tint_rear', '50bee929']]);
  assert.ok(c.head[2] > c.head[0], 'blue headlights');
  assert.ok(c.tail[2] > c.tail[1] && c.tail[0] > 0.4, 'purple tail lights');
  const dark = N.glowColours([['light_tint_rear', 'ee04746f']]);   // Black 90%
  assert.ok(Math.abs(dark.tail[0] - plain.tail[0] * 0.1) < 1e-9);
  assert.deepEqual(N.glowColours([['light_tint_rear', 'ef849027']]).tail, plain.tail);
  // the high-quality files' look: a bulb colour and a film
  const hq = N.glowColours([], {bulb: '0000ff', lr: '00ff00'});
  assert.deepEqual(hq.head, [0, 0, 1]); assert.equal(hq.tail[0], 0);
  // which meshes are lamps
  assert.equal(N.lampKind('bodygeom12_815db0', 'elegy_hi', ['body/shader19_389206d1']), 'end');
  assert.equal(N.lampKind('bodygeom02', '', ['body/shader03_29648098#lamp']), 'end');
  assert.equal(N.lampKind('x', '', ['10a15b42/shader01_389206d1#siren']), null);
  assert.equal(N.lampKind('x', '', ['body/shader00_4aa38282#paint']), null);
  assert.equal(N.lampKind('car@headlight_lf', '', ['light_head']), 'head');
  assert.equal(N.lampKind('geom0', 'car@taillight_rr', ['lamp_lens']), 'tail');
  assert.equal(N.lampKind('geom0', 'car@brakelight_m', []), 'tail');
  assert.equal(N.lampKind('geom0', 'car@headlightcase_lf', []), null);
  assert.equal(N.lampKind('geom0', 'car@indicator_lf', []), null);
  assert.deepEqual(N.glowingMats('end', ['a/shader01_389206d1', 'a/shader02_4aa38282#paint', 'a/shader03_29648098#lamp']), [true, false, true]);
  assert.deepEqual(N.glowingMats('head', ['light_head', 'chrome', 'lamp_lens']), [true, false, true]);
  // the button
  const html = N.cams(null, true, []);
  assert.match(html, /data-vv-night/); assert.match(html, /aria-pressed="false"/); assert.doesNotMatch(html, /disabled/);
  assert.match(N.cams(null, false, []), /disabled/);

  // on a real three.js scene: glow copies come and go, and not one material of the car changes
  const T = await import(path.join(ui, 'vendor/three/build/three.module.min.js'));
  const car = new T.Group();
  const mk = (name, mat, z) => { const m = new T.Mesh(new T.BoxGeometry(0.4, 0.2, 0.1), mat); m.name = name; m.position.z = z; car.add(m); return m; };
  const lens = new T.MeshStandardMaterial({name: 'body/shader17_389206d1', transparent: true, opacity: 0.35});
  const paint = new T.MeshStandardMaterial({name: 'body/shader00_4aa38282#paint'});
  const dash = new T.MeshStandardMaterial({name: 'body/shader11_5a693bbe#lamp', emissive: 0x191919});
  mk('bodygeom10', lens, -2.0); mk('bodygeom11', lens, 2.0); mk('mesh_0', paint, 0); mk('bodygeom28', dash, -0.4);
  for (const [n, z] of [['p@wheel_lf', -1.3], ['p@wheel_rf', -1.3], ['p@wheel_lr', 1.3], ['p@wheel_rr', 1.3]]) { const o = new T.Object3D(); o.name = n; o.position.z = z; car.add(o); }
  const scene = new T.Scene(); scene.add(car);
  const snap = () => { const a = []; car.traverse(o => { if (o.isMesh && !o.userData.vvNight) a.push(o.name + [].concat(o.material).map(m => m.uuid + m.version + m.emissive.getHexString() + m.opacity).join()); }); return a.join('|'); };
  const before = snap(), kids = car.children.length;
  let drawn = 0;
  const vw = {vehicle: {root: car}, scene, renderer: {toneMappingExposure: 1, domElement: {style: {background: ''}}}, render() { drawn++; },
    shownBox: r => { const b = new T.Box3(); r.traverse(o => { if (o.isMesh && !o.userData.sgRef) b.expandByObject(o, true); }); return b; }};
  const a = N.apply(vw, T);
  assert.equal(a.lamps, 2, 'the two lens meshes glow; the dash lamp in the middle and the paint do not');
  const glows = []; car.traverse(o => { if (o.userData.vvNight) glows.push(o); });
  assert.equal(glows.length, 2);
  assert.ok(glows.every(g => g.userData.sgRef && g.material.blending === T.AdditiveBlending && g.material.toneMapped === false));
  assert.ok(vw.renderer.toneMappingExposure < 0.5);
  assert.equal(snap(), before, 'the car materials are untouched');
  N.restore(a);
  assert.equal(snap(), before); assert.equal(car.children.length, kids);
  assert.equal(vw.renderer.toneMappingExposure, 1);
  assert.equal(vw.renderer.domElement.style.background, '');
  assert.ok(drawn >= 2);
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_night_logic_and_restore():
    r = subprocess.run(['node', '-e', SCRIPT, str(UI)], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0 and r.stdout.strip().endswith('ok'), r.stdout + r.stderr


def test_hooks():
    app = (UI / 'app.js').read_text()
    assert app.count('/* EXTRAS: Night (ui/extras-night.js) */ globalThis.SGExtrasNight?.cams(vw, loaded && !GE.busy, ') == 2
    assert "every.filter(sl => /^light_tint_/.test(sl.slot)).map(sl => [sl.slot, info.cur(sl)])" in app
    assert '<script defer src="extras-night.js"></script>' in (UI / 'index.html').read_text()


def test_view_only_and_rules():
    js = (UI / 'extras-night.js').read_text()
    # nothing is written: no save calls, no draft
    for bad in ('api(', 'fetch(', 'draft', 'localStorage'):
        assert bad not in js, bad
    # helper meshes are marked so shownBox and Vice Studio skip them; no material of the car is renamed or changed
    assert 'userData.sgRef = true' in js
    assert '.material =' not in js and 'm.name =' not in js.replace("m.name = 'vv-night-glow'", '').replace("m.name = 'vv-night-pool'", '').replace("m.name = 'vv-night-halo'", '')
    vj = (UI / 'viewer3d.js').read_text()
    for keep in ('mmPr', 'shownBox(from)', 'mmCombo', 'mirrorFloor('):
        assert keep in vj


def test_lamp_shape_halos_and_studio_colours():
    js = (UI / 'extras-night.js').read_text()
    # a lamp with its own picture keeps its shape (bright parts burn, the rest a dim glow); halos and beams on the floor
    assert 'LAMP_FLOOR' in js and 'LAMP_BURN' in js and 'if (nh < 0.0) discard;' in js
    assert 'function clusters(' in js and 'function halo(' in js and 'function beams(' in js
    # Vice Studio reads the car's lamp colours from here
    assert 'function colours()' in js and 'colours, clusters' in js
    sn = (UI / 'studio-next.js').read_text()
    assert 'w.SGExtrasNight?.colours?.()' in sn and 'lampHead' in sn and 'lampTail' in sn
    assert 'GLOW_HEAD = 7, GLOW_TAIL = 4' in sn and "g1.scale.setScalar(head ? 0.22 : 0.16)" in sn


def test_embedded_studio_import_map_covers_studio_more():
    import json, re
    html = (UI / 'index.html').read_text()
    m = re.search(r'<script type="importmap">(.*?)</script>', html, re.S)
    scopes = json.loads(m.group(1))['scopes']
    # studio-next.js imports studio-more.js, which imports three/webgpu: inside the editor (the embedded Vice Studio
    # takes this page's import map) it needs the same scope as studio-next.js
    assert scopes['./studio-more.js'] == scopes['./studio-next.js']


def test_lamps_switch_without_rebuilding_materials():
    """The lamps switch by brightness: showing or hiding a light would make every lit material be built again."""
    js = (UI / 'studio-next.js').read_text(encoding='utf-8')
    assert 'function beamsOn(on)' in js and 'stage.beams.visible = true;' in js
    assert 'stage.beams.visible = S.lamps' not in js and 'stage.beams.visible = false' not in js
    assert "e.target.checked; lampGlass(); poke(); }" in js          # no relight on the switch
    assert 'beamM.needsUpdate' not in js and 'vec3(lampHead)' in js and '.mul(lampOn)' in js

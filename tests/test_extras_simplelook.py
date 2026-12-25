# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The dressing room without its soft lamps: Simple quality, and a computer whose graphics can't draw them. People look there as
they do with them: a light of the same colours (ui/wardrobe/lighting.js), short hair and shaved heads painted by the same code
(viewer-look.js), and the smooth still picture (viewer.js)."""
import json
import re
import shutil
import unittest
from pathlib import Path

from test_wardrobe3d_lighting import SETUP, node as light
from test_wardrobe3d_viewer import Sandbox, node, url

WD = Path(__file__).resolve().parents[1] / 'ui' / 'wardrobe'
VIEWER = (WD / 'viewer.js').read_text('utf-8')


def cut(start, end):
    at = VIEWER.index(start)
    return VIEWER[at:VIEWER.index(end, at)]


@unittest.skipUnless(shutil.which('node'), 'Node.js is not installed')
class WithoutTheLamps(unittest.TestCase):
    def test_the_light_has_the_same_colours(self):
        out = light(SETUP + '''
const look = lamps => { viewer.vvLamps = lamps; const lt = L.create(ctx); lt.mount(null); lt.apply('den'); scene.onBeforeRender(renderer, scene);
  const on = scene.getObjectByName('wdx-lighting').children.filter(c => c.isLight && c.intensity > 0), all = on.reduce((s, l) => s.map((x, k) => x + l.color.toArray()[k] * l.intensity), [0, 0, 0]);
  const r = {n: on.length, all, tone: renderer.toneMapping === THREE.NeutralToneMapping, lobes: lamps?.lobes || 0}; lt.dispose(); return r; };
const lamps = () => ({set(l) { this.lobes = l.length; }});
console.log(JSON.stringify([look(null), look(lamps()), look(null)]));''')
        plain, soft, again = out
        self.assertEqual(plain, again)
        self.assertGreater(plain['n'], 3)
        self.assertEqual((soft['n'], soft['lobes']), (0, 6), 'with the lamps it is the light it was')
        self.assertTrue(plain['tone'], 'no tone that turns brown skin orange')
        r, _, b = plain['all']
        self.assertLess(r / b, 1.3, 'all of it together is close to white')

    def test_a_scalp_is_painted_by_the_same_code(self):
        with Sandbox() as d:
            out = node('''
const THREE = await import('three'), L = await import(%s);
const own = {sgScalpCol: {value: new THREE.Color()}, sgBrow: {value: 0}, sgEven: {value: 0}, sgCrop: {value: 0}, sgFore: {value: new THREE.Vector2()}};
const U = {...L.pieceUniforms(THREE), ...own}, m = new THREE.MeshStandardMaterial(); m.name = 'shader0_210fbc6a';
L.patchMaterial(THREE, m, U, {skin: true, base: true});
const s = {uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader}; m.onBeforeCompile(s);
const times = (t, x) => t.split(x).length - 1;
console.log(JSON.stringify({paint: times(s.fragmentShader, L.SCALP_COLOUR), noise: times(s.fragmentShader, 'float sgNoise('), at: [times(s.fragmentShader, 'varying vec3 vSgAt;'), times(s.vertexShader, 'varying vec3 vSgAt;'), times(s.vertexShader, 'vSgAt = ')],
  same: Object.keys(own).filter(k => s.uniforms[k] === own[k]), declared: Object.keys(own).filter(k => new RegExp('uniform \\\\w+ ' + k + ';').test(s.fragmentShader)), n: Object.keys(own).length}));''' % url('viewer-look.js'), cwd=d)
        self.assertEqual((out['paint'], out['noise'], out['at']), (1, 1, [1, 1, 2]))
        self.assertEqual(len(out['same']), out['n'])
        self.assertEqual(len(out['declared']), out['n'])
        coat = (WD / 'viewer-coat.js').read_text('utf-8')
        self.assertIn('look.SCALP_COLOUR', coat)
        self.assertNotIn('float sgNoise(', coat, 'one text for both lights')

    def test_the_smooth_picture_comes_and_nothing_moves_meanwhile(self):
        """Simple on a real graphics card stands still and gets the smooth picture; a software driver only when asked for."""
        with Sandbox() as d:
            out = node('''
const still = (view, pref = null) => new Function('view', 'base', 'ctx', `${%s} return stillWanted();`)({renderer: {}, ...view}, {}, {prefs: {get: () => pref}});
const idle = (view, live) => new Function('view', 'live', `const idle = {on: true, holds: 0}, calm = () => false, armsOut = false, paused = false, lk = null, base = {}, store = null; ${%s} return idleWanted();`)({base: {}, ...view}, live);
const simple = {quality: 'simple'}, web = {quality: 'web'};
console.log(JSON.stringify({still: [still(simple), still(web), still({...simple, software: true}), still({...simple, software: true}, true), still(simple, false)], idle: [idle(simple, null), idle(simple, {}), idle(web, null)]}));'''
                       % (json.dumps(cut('  function stillWanted() {', '  function stillPasses(')), json.dumps(cut('  function idleWanted() {', '  function idleFps('))), cwd=d)
        self.assertEqual(out['still'], [True, True, False, True, False])
        self.assertEqual(out['idle'], [False, True, True])


if __name__ == '__main__':
    unittest.main()

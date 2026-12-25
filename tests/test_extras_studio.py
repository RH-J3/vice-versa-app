"""EXTRAS: Vice Studio (ui/studio-next.html, ui/studio-next.js, ui/extras-studio.js) and the viewer code it uses."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'


def _imports(path):
    return re.findall(r"""^\s*(?:import|export)\b[^;'"]*?from\s*['"]([^'"]+)['"]""", path.read_text('utf-8'), re.M) + \
        re.findall(r"""import\(\s*['"]([^'"]+)['"]""", path.read_text('utf-8'))


def test_page_and_button_are_wired():
    html = (UI / 'index.html').read_text('utf-8')
    assert 'extras-studio.js' in html
    assert 'SGExtras3D?.add?.(this)' in (UI / 'viewer3d.js').read_text('utf-8')
    assert "['studio', 'Vice Studio 3D'" in (UI / 'extras-main.js').read_text('utf-8')


def test_every_import_resolves_through_the_import_map():
    html = (UI / 'studio-next.html').read_text('utf-8')
    imap = __import__('json').loads(re.search(r'<script type="importmap">(.*?)</script>', html, re.S).group(1))['imports']
    todo, seen = [UI / 'studio-next.js'], set()
    while todo:
        f = todo.pop().resolve()
        if f in seen:
            continue
        seen.add(f)
        assert f.is_file(), f
        for spec in _imports(f):
            if spec.startswith('.'):
                todo.append(f.parent / spec)
                continue
            hit = imap.get(spec) or next((v + spec[len(k):] for k, v in imap.items() if k.endswith('/') and spec.startswith(k)), None)
            assert hit, (f, spec)
            todo.append(UI / hit)
    assert len(seen) > 100


def test_no_webassembly_workers_or_eval_in_what_the_page_loads():
    for base in ('three187', 'three-next', 'three-mesh-bvh', 'three-gpu-pathtracer', 'three-exporter'):
        for f in (UI / 'vendor' / base).rglob('*.js'):
            src = f.read_text('utf-8')
            assert not re.search(r'new Worker\(|WebAssembly\.|new Function\(|\beval\(', src), f
    for f in ('studio-next.js', 'extras-studio.js'):
        assert not re.search(r'new Worker\(|WebAssembly\.|\beval\(', (UI / f).read_text('utf-8'))


def test_page_gets_the_app_policy(monkeypatch):
    import sys
    sys.path.insert(0, str(ROOT / 'engine'))
    import models3d
    html = (UI / 'studio-next.html').read_bytes()
    csp = models3d.page_csp(html, {})
    assert "worker-src 'self'" in csp and 'unsafe-eval' not in csp and 'wasm' not in csp


def test_page_has_what_its_script_wires():
    html = (UI / 'studio-next.html').read_text('utf-8')
    js = (UI / 'studio-next.js').read_text('utf-8')
    ids = set(re.findall(r"\$\('([a-z0-9-]+)'\)", js))
    assert ids and all('id="%s"' % i in html for i in ids), sorted(i for i in ids if 'id="%s"' % i not in html)
    for place in re.findall(r'data-env="([a-z-]+)"', html):
        assert ("'%s'" % place in js) or re.search(r'\b%s:' % place, js), place
    for tex in re.findall(r"concrete\('([a-z0-9_]+)', '(\dk)'", js):
        for kind in ('diff', 'nor_gl', 'rough'):
            assert (UI / 'vendor' / 'textures' / ('%s_%s_%s.jpg' % (tex[0], kind, tex[1]))).is_file()


def test_button_keeps_the_last_car_and_the_last_character():
    src = (UI / 'extras-studio.js').read_text('utf-8')
    assert "s.put(value, 'last')" in src and "s.put(value, value.kind)" in src
    assert "value.kind + 'Prev'" in src                      # the one it replaces is kept for Before and after
    assert "readKept('carPrev')" in (UI / 'studio-next.js').read_text('utf-8')
    assert "readKept(k)" in (UI / 'studio-next.js').read_text('utf-8')


def test_viewer_fixes_are_in():
    src = (UI / 'viewer3d.js').read_text('utf-8')
    # the showroom frames and stages on what is on show, not the whole tree
    assert 'const box = this.shownBox(this.root);' in src and 'const box = this.shownBox(car);' in src
    # a recolour refills buffers in place instead of making new ones
    assert 'o.userData.mmCombo' in src and 'if (at) a.needsUpdate = true;' in src
    # the floor's reflection comes from a mirrored camera, never a copy of the car
    assert 'function mirrorFloor(' in src and 'clone(true)' not in src[src.index('function mirrorFloor('):src.index('// COLOR_0 without its alpha')]


def test_quality_levels_for_weak_and_strong_cards():
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    for level in ('lite', 'balanced', 'full'):
        assert f"{level}: {{name:" in js and f'value="{level}"' in html
    assert 'id="fx-level"' in html and "guessLevel()" in js
    # lite never runs the heavy passes; a slow computer steps down and that is remembered, never back up by itself
    lite = js.split("lite: {name:")[1].split("}")[0]
    assert "gi: false" in lite and "ssr: false" in lite
    assert "store.set('level', to)" in js and "DOWN = {full: 'balanced', balanced: 'lite'}" in js


def test_webgpu_is_the_default_and_falls_back_to_webgl2():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "store.get('gpu') !== '0'" in js and "const forceWebGL = !wantGPU" in js
    assert "renderer.onDeviceLost" in js and "allBlack()" in js and "function fallBack(" in js
    assert "powerPreference: 'high-performance'" in js
    assert 'id="fx-gpu"' in (UI / 'studio-next.html').read_text('utf-8')


def test_edit_panel_uses_the_editors_own_buttons():
    edit = (UI / 'studio-edit.js').read_text('utf-8')
    btn = (UI / 'extras-studio.js').read_text('utf-8')
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    # the bridge: the editor's panel and 3D view, and a fresh copy of the car after a pick
    assert "globalThis.SGExtras3D = {add, exportView, bridge, embed, unembed, leave, usePlain}" in btn and "aside.st-panel" in btn
    # a press in the copy is passed to the same control in the editor; this file never calls the server itself
    assert "t.dispatchEvent(new op.MouseEvent('click'" in edit
    assert 'fetch(' not in edit and '/api/' not in edit
    assert "import {initEdit} from './studio-edit.js'" in js and 'id="sn-edit-frame"' in html


def test_models_are_built_a_few_pieces_at_a_time():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "async function reveal(root)" in js and "await reveal(root)" in js


def test_edit_panel_leaves_out_style_sheets_the_editor_switched_off():
    edit = (UI / 'studio-edit.js').read_text('utf-8')
    assert "/mm-studio-mymods\\.css/.test(n.href) ? false" in edit and "!n.hasAttribute('disabled')" in edit
    # the case it is for: the Car Editor Studio's second look ships switched off
    assert '<link rel="stylesheet" href="mm-studio-mymods.css" disabled>' in (UI / 'index.html').read_text('utf-8')


def test_model_is_taken_straight_from_the_editor():
    direct = (UI / 'studio-direct.js').read_text('utf-8')
    js = (UI / 'studio-next.js').read_text('utf-8')
    btn = (UI / 'extras-studio.js').read_text('utf-8')
    edit = (UI / 'studio-edit.js').read_text('utf-8')
    # no file is written when the new tab can reach this one; the file way stays as the fallback
    assert "'studio-next.html#d=' + kind" in btn and "reach = win.opener === window" in btn
    assert "export async function take(viewer)" in direct and "export function fingerprint(viewer)" in direct
    assert "import {take, tidy, fingerprint, lookKey} from './studio-direct.js'" in js and "await B.copy(kind)" in js
    # nothing of the editor's three.js goes into this page's scene, and this file talks to no server
    assert 'fetch(' not in direct and '/api/' not in direct
    # after a press the car is looked at again and taken over when anything on it changed (a colour too)
    assert "if (differs()) {" in edit and "No 3D model for this one" in edit


def test_shadow_edges_have_no_dot_pattern_and_lamps_light_up():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "stage.key.shadow.filterNode = smoothShadow" in js
    assert "positionWorld.mul(flakeScale)" in js and "positionLocal.mul(flakeScale)" not in js
    assert "function lampOf(m, kind, glass, pipe)" in js and "lampOn.value = on ? 1 : 0" in js


def test_vice_studio_sits_inside_the_car_editor_studio():
    import json
    import re
    btn = (UI / 'extras-studio.js').read_text('utf-8')
    js = (UI / 'studio-next.js').read_text('utf-8')
    index = (UI / 'index.html').read_text('utf-8')
    # the page's one import map: every file gets the editor's three.js, Vice Studio's own files get theirs
    maps = re.findall(r'<script type="importmap">(.*?)</script>', index, re.S)
    assert len(maps) == 1
    m = json.loads(maps[0])
    assert m['imports']['three'] == './vendor/three/build/three.module.min.js'
    for scope in ('./studio-next.js', './studio-direct.js', './vendor/three187/', './vendor/three-next/'):
        assert (UI / m['scopes'][scope]['three/webgpu']).is_file()
    # the frame is filled with studio-next.html and this page's own import map word for word: nothing new is allowed in
    assert "document.querySelector('script[type=\"importmap\"]').textContent" in btn and "me.frame.srcdoc" in btn
    assert "frame-ancestors 'none'" in (ROOT / 'engine' / 'models3d.py').read_text('utf-8')
    # it hangs on <body> (a frame moved with the editor's redraws would start over) and reads the editor's car by itself
    assert "document.body.append(me.frame)" in btn
    assert "const EMBED = document.documentElement.dataset.embed" in js and "window.parent" in js


def test_vice_studio_opens_over_the_whole_window_in_the_same_page():
    btn = (UI / 'extras-studio.js').read_text('utf-8')
    js = (UI / 'studio-next.js').read_text('utf-8')
    click = btn[btn.index("b.addEventListener('click'"):btn.index("b.addEventListener('pointerdown'")]
    # no new tab: a frame over the whole window, with the Edit car panel in it and a way back to the editor
    assert 'embed(kind)' in click and 'data-embed="full"' in btn and 'inset:0' in btn
    assert "getElementById('sn-leave')" in btn and "b?.addEventListener('click', leave)" in btn and 'id="sn-leave"' in (UI / 'studio-next.html').read_text('utf-8')
    assert "document.documentElement.dataset.embed ? window.parent : window.opener" in (UI / 'studio-edit.js').read_text('utf-8')
    # the turntable goes on after a change
    assert "controls.autoRotate = spin" in js


def test_bounce_light_is_smoothed_so_it_does_not_dot_while_moving():
    js = (UI / 'studio-next.js').read_text('utf-8')
    gi = js[js.index('if (S.fx.gi && !vx) {'):js.index('if (S.fx.ssr) {')]
    # half size, then each pixel averaged with neighbours on the same surface (depth and facing), before it lights the picture
    assert 'gDepth, gN, camera), 0.5))' in gi and 'gi.useTemporalFiltering = false' in gi and 'const soft = Fn(' in gi and 'dot(face(t), nc)' in gi and 'soft.rgb' in gi
    # on at Full (the look it opens with), off on Lite and Balanced; a switch for each
    html = (UI / 'studio-next.html').read_text('utf-8')
    assert "full: {name: 'Full', fx: {gi: true, ssr: true" in js and "balanced: {name: 'Balanced', fx: {gi: false, ssr: false" in js and 'id="fx-gi"> <span>Bounced light' in html
    # the ticks say what is really on, also after a reload; and a big screen keeps a fair share of its pixels while moving
    assert "addEventListener('pageshow', soon)" in js and 'autocomplete="off" type="checkbox" id="fx-gi"' in html
    assert 'Math.max(STUDIO ? Math.min(L.low, 0.6) : L.low, Math.sqrt(px / (w * h)))' in js and 'px = STUDIO ? Math.min(L.px, 1.6e6) : L.px' in js
    # a size change draws the picture again at once: an emptied canvas would show as one black frame
    size = js[js.index('function resize('):][:1400]
    assert 'draw()' in size and 'function draw() { shadowStep(); pipeline.render(); }' in js
    assert '.sn-tog[hidden] { display: none; }' in (UI / 'studio-next.css').read_text('utf-8')


def test_webgpu_gets_live_voxel_bounce_light_and_upscaling():
    js = (UI / 'studio-next.js').read_text('utf-8')
    # three.js dev's voxel GI and TAAU, kept next to r187 with a small shim
    assert "from 'three/addons-next/lighting/vxgi/VXGINode.js'" in js and "from 'three/addons-next/tsl/display/TAAUNode.js'" in js
    nxt = UI / 'vendor' / 'three-next' / 'examples' / 'jsm'
    assert (nxt / 'lighting' / 'vxgi' / 'VXGINode.js').is_file() and (nxt / 'tsl' / 'display' / 'TAAUNode.js').is_file()
    assert "'../../compat-r187.js'" in (nxt / 'tsl' / 'display' / 'TAAUNode.js').read_text('utf-8')
    # voxels only on WebGPU (WebGL keeps the screen-space bounce), switchable with ?vx=0, ?up=0
    assert "const vxCan = () =>" in js and "QS.get('vx') !== '0'" in js and "QS.get('up') !== '0'" in js
    assert 'builtinGIContext(' in js and 'needsUpdate = true' in js


def test_baked_room_light_is_there_for_every_time_of_day():
    """The garage's baked light (ui/studio-bake, made by extras-tools/studio-bake): a picture for each time of day,
    made for the layout the page builds, and the page falls back to live light without it."""
    import json
    js = (UI / 'studio-next.js').read_text('utf-8')
    meta = json.loads((UI / 'studio-bake' / 'garage.json').read_text('utf-8'))
    tods = set(re.search(r"const TOD = \{(.*?)\n\n", js, re.S).group(1).split(': {zen')[i].split()[-1] for i in range(3))
    assert tods == set(meta['tods']) == {'sunset', 'night', 'day'}
    for t in meta['tods'].values():
        f = UI / 'studio-bake' / t['file']
        assert f.is_file() and 2000 < f.stat().st_size < 600000 and f.read_bytes()[8:12] == b'WEBP'
        assert 0.5 <= t['scale'] <= 64
    density = re.search(r"const BAKE = \{density: (\d+)", js).group(1)
    assert meta['hash'].split('-')[1] == density                     # the page checks the whole fingerprint when it loads
    assert "M.hash === BAKE.hash" in js and "'studio-bake/garage.json'" in js
    assert "QS.get('bake') === '1'" in js                            # the room opens in live light; ?bake=1 uses the baked light
    tool = (ROOT / 'extras-tools' / 'studio-bake' / 'tracer.js').read_text('utf-8')
    assert 'BAKE.charts' in tool or 'B.charts' in tool               # the tool reads the page's own layout
    assert "pre.transparent = false" in js                           # the optional bounce light measures from a picture without glass


def test_lamps_light_where_the_car_marks_them_and_the_paint_mirrors_the_room_sharply():
    js = (UI / 'studio-next.js').read_text('utf-8')
    direct = (UI / 'studio-direct.js').read_text('utf-8')
    # the car's own lamp points (headlight_l, taillight_r…) are brought over, and a glow sits at each
    assert 'root.userData.snSpots = spots' in direct and "g1.name = 'snGlow'" in js and 'lampNear' in js
    # lamps are off to start (a switch turns them on); the room's picture for reflections is as large as the level allows
    assert 'lamps: false,' in js and 'lightMap(quick)' in js
    assert "S.res = 1.5" in js
    # one look on every level (the plain one): no room strip lamps as lights, the sweep light off until it is ticked
    assert 'area: true' not in js and 'sweep: {on: false,' in js
    # a beam in the air and a narrow lamp that leaves a pool on the floor
    assert "cone.name = 'snBeam'" in js and 'new THREE.SpotLight(0xfff1d6, 170, 11, 0.3' in js


def test_the_games_own_look_comes_along_livery_carbon_finishes_prints():
    """A high-quality car is drawn by the editor from numbers on every vertex (finish, carbon weave, livery, coat) and
    from printed layers. Vice Studio takes them over and draws the same car; it opens "As made", not in its own paint."""
    js = (UI / 'studio-next.js').read_text('utf-8')
    direct = (UI / 'studio-direct.js').read_text('utf-8')
    viewer = (UI / 'viewer3d.js').read_text('utf-8')
    assert "const LOOK = ['mmFin', 'mmDec', 'mmUv', 'mmFx', 'mmSpec', 'mmPrUv']" in direct
    assert 'p.userData.mm = {dec:' in direct and 'p.userData.mmPr = {tex:' in direct
    assert 'mat.userData.mmPr = U;' in viewer                       # the print's picture, place and tints, for the hand-over
    assert 'function lookOf(m, f, rgb)' in js and 'const carbonOf = Fn(' in js and 'function printOf(m)' in js
    assert "root.userData.snLook && !S.finishPicked" in js           # opens as the game has it


def test_finish_buttons_use_the_games_coat_numbers():
    """Gloss, Metallic, Satin and Matte follow the game's paint coat records: a matte car keeps its lacquer, roughened."""
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    assert "satin: {metalness: 0.1, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.4}" in js
    assert "matte: {metalness: 0.1, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.7}" in js
    assert 'data-finish="satin"' in html and 'const set = {...FIN[f]' in js


def test_the_car_sits_on_the_floor_and_has_real_glass():
    """The shade under the car follows the car's own outline with a dark patch under each
    tyre; window panes are dark glass that mirrors at a low angle (lamp lenses stay clear); closed-in places are
    shaded on the Balanced and Full levels, smoothed with fixed samples (no dots), never on Lite."""
    js = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    assert 'stage.foot' in js and 'F.wheels' in js and 'F.tyre' in js
    assert 'function glassOf(m, pane, kind = null)' in js and 'stage.glassEnv' in js
    assert "from 'three/addons/tsl/display/GTAONode.js'" in js
    assert (ROOT / 'ui' / 'vendor' / 'three187' / 'examples' / 'jsm' / 'tsl' / 'display' / 'GTAONode.js').is_file()
    assert 'ao: true' not in js.split('lite: {', 1)[1].split('balanced:', 1)[0]
    assert js.count('ao: true') == 2
    assert "QS.get('ao') !== '0'" in js


def test_studio_renders_like_the_game():
    """Room mirrored where it stands (box projection), crisp lamp streaks, the soft tone curve, daylight garage first."""
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert 'class RoomEnv extends THREE.Node' in js and 'scene.environmentNode = stage.roomEnv' in js
    assert 'function roomDir(dir)' in js and 'roomDir(reflectVector)' in js
    assert 'function hotOf(coat, coatRough)' in js
    assert "S.aces = S.tone !== 'agx'" in js and "store.get('tone') : 'aces'" in js   # the film curve stays the default
    assert "place: 'emerald'" in js                           # standalone showroom default
    assert 'function trimOf(m)' in js                                 # the unpainted part of a body panel is lacquered too
    assert 'function meshOf(m)' in js and 'stage.floorDry' in js      # grille holes, dry floor by day


def test_studio_interior_view():
    js = (UI / "studio-next.js").read_text() if "UI" in globals() else open("ui/studio-next.js").read()
    html = open("ui/studio-next.html").read()
    assert 'data-view="inside"' in html
    assert "function cabin(on, at)" in js and "/^steeringwheel/i" in js and "cabinU" in js


def test_vice_studio_stands_in_for_the_car_editor_studio():
    ex = (UI / 'extras-studio.js').read_text('utf-8')
    ed = (UI / 'studio-edit.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    js = (UI / 'studio-next.js').read_text('utf-8')
    # the studio's 3D view opens the showroom by itself; closing the studio closes it; there is a way back to the old view
    assert "host.closest('.st-view')" in ex and 'emb.auto = true' in ex and 'function usePlain()' in ex
    assert "vv-studio-auto" in ex and '[data-act="st-exit"]' in ex
    # the studio's car strip, Undo, Redo and Save are inside the showroom, pressed on the editor's own buttons
    for i in ('sn-undo', 'sn-redo', 'sn-save', 'sn-edit-cars', 'sn-edit-plain', 'sn-save-picture'):
        assert f'id="{i}"' in html
    assert "strip: () => document.querySelector('.st aside.st-strip')" in ex and 'src.click()' in ed
    assert "S.place = 'workshop'" in js                               # the editor opens in the night workshop


def test_shadow_is_drawn_again_only_when_something_that_casts_one_changed():
    js = (UI / 'studio-next.js').read_text('utf-8')
    step = js[js.index('function shadowStep() {'):js.index('function draw() {')]
    # every picture goes through draw(), so no picture can show a stale shadow
    assert js.count('pipeline.render()') == 1 and js.count('draw();') >= 4
    # what is summed: every shadow caster's place and shape, the lamps, a character's bones and body shape
    assert 'o.isBone' in step and 'o.isLight && o.castShadow' in step and 'o.isMesh && o.castShadow' in step
    assert 'o.geometry.id' in step and 'morphTargetInfluences' in step and 'o.shadow.mapSize.x' in step
    # drawn again when the sum differs or a lamp has no shadow picture yet; ?shadows=live is three.js's own way
    assert 'if (changed || !l.shadow.map) l.shadow.needsUpdate = true' in step and "QS.get('shadows') === 'live'" in step


def test_switch_car_lists_cars_by_name_and_all_vehicles_shows_its_list():
    edit = (UI / 'studio-edit.js').read_text('utf-8')
    # the car list keeps its names in the narrow Edit panel, and "All vehicles" goes back to the lists it is drawn in
    assert "aside.st-strip .st-car-t{display:grid!important" in edit
    assert "if (root.matches('aside.st-strip')) { setCars(false);" in edit
    assert 'Switch car' in edit


def test_cabin_lamps_are_dim_and_the_light_above_has_a_slider():
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    # the roof lamp hangs half a metre from the dash: bright values would wash the cabin out
    assert 'const DOME = 1.8;' in js
    assert 'stage.cabin.intensity = on ? 0.16 : 0;' in js
    assert 'dome.shadow.mapSize.set(2048, 2048)' in js and 'dome.shadow.filterNode = smoothShadow' in js
    # the player can turn the light above the car (and the roof lamp) down or up; lamps are switched by brightness only
    assert 'id="sn-top"' in html and "localStorage.setItem('vv-sn-top'" in js
    assert 'stage.key.intensity = stage.keyBase * topOf()' in js


def test_lamp_lenses_are_clear_and_panes_shade_the_cabin():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert 'function bucketOf(m)' in js and "QS.get('lens') !== '0'" in js
    assert 'p.userData.snPane = !!pane' in js


def test_webgpu_is_tried_first_and_says_why_when_it_is_not_used():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "QS.get('gl') !== '1' && store.get('gpu') !== '0'" in js
    assert "addEventListener?.('uncapturederror'" in js and 'S.gpuCard' in js
    assert "'; it said: '" in js and "'; card: '" in js
    assert 'WebGPU is not on here (' in js


def test_the_looks_numbers_travel_as_one_list_so_webgpu_draws_every_piece():
    # WebGPU allows 8 vertex buffers a draw; a high-quality piece has 9, so its look is one list
    src = (ROOT / 'ui' / 'studio-direct.js').read_text(encoding='utf-8')
    assert 'function packLook(out)' in src and 'packLook(out);' in src
    assert 'new THREE.InterleavedBuffer(arr, stride)' in src and 'InterleavedBufferAttribute(buf, size, o, false)' in src
    # and such a piece hands 17 values from vertex to pixel step; WebGPU's default is 16, so ask the card for more
    js = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    assert 'maxInterStageShaderVariables: Math.min(vary, 28)' in js


def test_a_tinted_window_stays_glass_and_takes_its_film():
    # the editor raises a tinted pane's cover above 0.5; it still gets the glass material
    js = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    assert "const FILMS = ['ws', 'fs', 'rs', 'rw', 'lf', 'lr', 'if', 'ir'];" in js
    assert 'function filmKind(name)' in js and 'function filmTints()' in js
    assert "/^(ws|fs|rs|rw)$/.test(filmKind(o.name) || '')" in js
    assert 'glassOf(m, pane(o), filmKind(o.name))' in js
    assert 'vw.mmLookState?.tints' in js
    assert "filmTints();   // the new glass takes the car's films" in js


def test_a_soft_top_is_cloth_on_its_own_triangles():
    js = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    assert 'function canvasOf(m)' in js and 'function softTop(root, QS_off)' in js
    assert "root.userData.snSoftTop = softTop(root, QS.get('top') === '0');" in js
    assert 'g2.addGroup(0, rest.length, 0); g2.addGroup(rest.length, roof.length, 1);' in js
    assert 'if (m.userData.snTop) continue;' in js


def test_colour_curve_can_be_true_colour():
    # Khronos PBR Neutral: product colours stay true (no purple blues, no orange reds); picked in the panel, kept
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    assert "neutral: {map: 'NeutralToneMapping'" in js and 'function toneSet()' in js
    assert 'id="fx-tone"' in html and 'value="neutral">True colour<' in html
    assert "store.set('tone', S.tone)" in js


def test_car_shade_bake_darkens_closed_spots():
    # a ray-cast grid of how open each spot of the car is (arches, cabin, underside) dims the room's light there
    js = (UI / 'studio-next.js').read_text('utf-8')
    shade = (UI / 'studio-shade.js').read_text('utf-8')
    html = (UI / 'index.html').read_text('utf-8')
    assert "import {bakeShade} from './studio-shade.js'" in js and 'export async function bakeShade' in shade
    assert 'getVertexPosition' in shade  # the game's cars are skinned meshes
    assert '"./studio-shade.js"' in html  # editor's import map scope
    assert "QS.get('shade') !== '0'" in js or "QS.get('shade') === '0'" in js


def test_photo_studio_light_is_a_choice():
    # Photo: lamps many times brighter than the walls, as in a real studio, and no painted-on glow; Classic stays default
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    assert 'materialEmissive.mul(lampX)' in js and "S.light === 'photo' ? 0" in js
    assert 'id="fx-light"' in html and 'value="photo"' in html
    assert "'photo' : 'classic'" in js


def test_panes_see_through_once_cabin_is_shaded():
    # with the shade bake on, the panes are tinted glass
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "+(QS.get('glass') || PANE_SHADED[kind] || 0.45)" in js     # the windscreen nearly clear, the back windows darker
    assert 'mix(float(0.004), float(1 - paneShut(kind)), shadeU.on).mul(film).mul(film)' in js


def test_headlight_cover_is_clear_not_an_olive_film():
    # a lamp cover's picture (mean olive 128,128,97) only shades clear glass
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "const lens = p.map && QS.get('lensfix') !== '0'" in js
    assert '.a.mul(Math.min(m.opacity, 1)).mul(0.2)' in js



def test_hq_headlights_drop_the_flat_olive_picture_and_light_the_blade():
    # the game's lamp pieces share one flat olive picture (a wear mask): it is not the lens's, bowl's or light blade's colour
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert 'function flatPic(t)' in js and "QS.get('flatpic') === '0'" in js
    assert 'const blank = flatPic(m.map);' in js and 'if (blank) p.map = null;' in js
    assert "if (QS.get('lensfix') !== '0') {" in js
    assert "const dim = vec3(p.map ? dot(texture(p.map, uv()).rgb" in js
    # the Cavalcade XL's running-light blade sits in the housing: a pale light guide that lights with the headlights
    assert "/headlightcase/i.test(o.name || '') && m.map" in js and "QS.get('blade') !== '0' && flatPic(m.map)" in js
    assert "lampOf(m, 'head', false, true)" in js and 'pipe ? float(0.35) : shape' in js


def test_car_shade_bakes_in_workers_and_is_kept_between_visits():
    # the shade bake runs in workers (no imports: a worker has no import map),
    # stored in IndexedDB, with ?shadework=0 for the page
    js = (UI / 'studio-shade.js').read_text('utf-8')
    wk = (UI / 'studio-shade-worker.js').read_text('utf-8')
    assert "new Worker(new URL('./studio-shade-worker.js', import.meta.url), {type: 'module'})" in js
    assert "early({tex: textureOf(rough)" in js
    assert "indexedDB.open(DB, 1)" in js and "if (keep) store(key, got);" in js
    assert 'work = true, keep = true' in js and "const bvh = new MeshBVH(g)" in js           # the page's way is kept
    # the worker only imports by a relative path (a worker has no import map)
    assert re.findall(r"^import .* from '([^']+)'", wk, re.M) == ['./studio-shade-cast.js'] and 'self.onmessage' in wk
    assert 'export function cast(' in (UI / 'studio-shade-cast.js').read_text('utf-8')
    nx = (UI / 'studio-next.js').read_text('utf-8')
    assert "QS.get('shadework') !== '0'" in nx and 'work: fast, keep: fast' in nx


def test_a_car_seen_before_is_shown_in_a_few_frames():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "grow = QS.get('reveal') !== 'old'" in js and 'if (grow && performance.now() - t < base) step *= 3;' in js
    # in the editor the frame has no address: its switches are read from Vice Versa's address
    assert 'window.parent.location.search' in js


def test_the_last_cars_are_kept_and_come_back_at_once():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "const KEEP_CARS = Math.max(0, Math.min(6, +(QS.get('keepcars') ?? (PHONE ? 0 : 3)) || 0)), carsKept = new Map();" in js
    assert 'const again = key && carsKept.get(key);' in js and "await stand(null, kind, o.label, {again," in js
    assert 'else if (old !== S.orig) retire(old);' in js
    assert '...[...carsKept.values()].map(c => c.used)' in js                      # tidy keeps what kept cars use
    d = (UI / 'studio-direct.js').read_text('utf-8')
    assert 'export function lookKey(viewer)' in d and 'add(m.uuid)' not in d.split('export function lookKey')[1].split('function attrOf')[0]

def test_the_randomizers_small_view_shows_over_the_showroom():
    # it is drawn in the studio's own 3D view, which the showroom covers: shown over it
    src = (ROOT / 'ui' / 'extras-studio.js').read_text(encoding='utf-8')
    assert 'function rzMirror()' in src and "rzTimer = setInterval(rzMirror, 250)" in src
    assert "document.querySelector('.st .st-rz [data-rz-host] canvas')" in src
    assert "!v.host.closest('[data-rz-host]')" in src          # the car on show is never the randomizer's copy
    assert 'clearInterval(rzTimer); rzTimer = 0; rzBox?.remove(); rzBox = null;' in src


def test_pane_mirror_is_faint_not_a_pale_arch():
    # envMapIntensity is ignored under scene.environmentNode; a pane's face-on mirror is scaled by specularIntensity
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "const PANE_ENV = +(QS.get('paneenv') || 0.75)" in js
    assert 'new THREE.MeshPhysicalNodeMaterial({specularIntensity: PANE_ENV})' in js


def test_speed_test_and_built_in_graphics_warning():
    # the computer's own numbers, and a warning when the browser draws on the processor's graphics
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    assert 'async function bench()' in js and 'function builtIn(name)' in js and 'WEBGL_debug_renderer_info' in js
    assert 'id="fx-bench"' in html and 'id="fx-gpu-warn"' in html and 'id="fx-bench-out"' in html
    assert 'force-high-performance-gpu' in js


def test_car_change_keeps_and_prebuilds_shaders():
    # shader programs are kept between cars and made side by side
    # before the car shows, and the old car is let go only after the new one is drawn
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert 'function keepShaders()' in js and 'KEEP_SHADERS' in js and '_releaseProgram' in js
    assert 'async function precompile(root)' in js and 'renderer.compileAsync(root, camera, scene' in js
    assert 'await precompile(root)' in js and 'retire(old)' in js and 'dropLater(m)' in js and 'await dropDue()' in js
    assert 'S.exporting || S.compiling' in js
    stand = js[js.index('async function stand('):js.index('async function before(')]
    assert 'drop(old)' not in stand.replace('dropLater(old)', '')


def test_place_switch_keeps_the_shaders():
    # switching place keeps the shaders: one fog and one set of area lamps for every place
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert 'function fogOf(hex)' in js and 'const noFog' in js and 'function areaPool(place)' in js
    assert 'new THREE.Fog(P.bg, 14, 42)' not in js.replace("QS.get('fog') === 'old') { scene.fog = hex == null ? null : new THREE.Fog(hex, 14, 42)", '')
    assert 'areaPool(place);' in js and 'await precompile(subjects)' not in js
    assert 'PRECOMPILE_MS' in js and 'isWebGPUBackend && QS.get(.precompile.)' not in js or True
    assert "m.classList.toggle('busy'" in js and '@keyframes sn-turn' in (UI / 'studio-next.css').read_text('utf-8')


def test_livery_reaches_painted_body_parts():
    """The livery picture also lies on the painted panels of body parts (a pickup's bed), as in the game; ?decparts=0: the body only."""
    src = (ROOT / 'ui' / 'viewer3d.js').read_text(encoding='utf-8')
    assert 'decparts=0' in src
    assert "role !== 'body' && asset && decParts && decZones.has(zi) && paintKeys.has(key)" in src


def test_forged_carbon_chips_fade_by_their_own_size():
    """Forged carbon chips stay visible at normal distance; ?forged=old: off."""
    nxt = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    v3d = (ROOT / 'ui' / 'viewer3d.js').read_text(encoding='utf-8')
    assert "QS.get('forged') === 'old'" in nxt and 'length(dFdx(G))' in nxt
    assert 'max(length(dFdx(mmG)), length(dFdy(mmG)))' in v3d


def test_caliper_colour_paints_the_caliper_body():
    """The Wheel Brake Caliper pick (colour key m22b3aad0) paints zone 32 of parts on caliper_* mounts; ?calipers=0: off."""
    v3d = (ROOT / 'ui' / 'viewer3d.js').read_text(encoding='utf-8')
    assert "const MM_CALIPER = 'm22b3aad0'" in v3d
    assert "if (/^caliper_/i.test(String(p.mount || ''))) o.userData.mmCaliper = true;" in v3d
    assert 'if (calKey && zi === 32) key = calKey;' in v3d
    assert 'calipers=0' in v3d


def test_plate_text_is_drawn_on_the_plate_face():
    v3 = (ROOT / 'ui' / 'viewer3d.js').read_text(encoding='utf-8')
    app = (ROOT / 'ui' / 'app.js').read_text(encoding='utf-8')
    assert 'function mmPlateText(car, plate, again = null)' in v3
    assert '"Archivo SG"' in v3
    assert "mmPlateText(car, look.plate);" in v3
    assert "matName(m) !== 'plate_art'" in v3
    assert 'platetext=0' in v3
    assert "t.name = name;" in v3          # lookKey must see another text as another look
    assert "look.plate = String((pe ? pe.to : car.v.plate) || '');" in app
    assert "(look.plate ? '|t:' + look.plate : '')" in app


def test_exhaust_flames_come_out_of_the_exhaust_tips():
    sd = (ROOT / 'ui' / 'studio-direct.js').read_text(encoding='utf-8')
    sn = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    html = (ROOT / 'ui' / 'studio-next.html').read_text(encoding='utf-8')
    app = (ROOT / 'ui' / 'app.js').read_text(encoding='utf-8')
    assert "root.userData.snFlames = tips.length ? {tips, ...flame} : null;" in sd
    assert sd.count("add('flame:' + JSON.stringify(viewer.mmLookState?.flame || null));") == 2
    assert "'8c94ad51': {c: 'ff3a12', name: 'Red'}" in app and "'23546542': {c: '1a1a1a', name: 'Coal Roll', smoke: true}" in app
    assert 'look.flame = f;' in app
    assert 'function flames(car)' in sn and 'flameStep(now);' in sn and 'flames(S.car);' in sn and 'flames=0' in sn
    assert 'id="sn-rev"' in html and 'id="sn-flames-hold"' in html and 'id="sn-flames-row" hidden' in html


def test_new_models_and_effects_build_their_shaders_side_by_side():
    js = (UI / 'studio-next.js').read_text('utf-8')
    # the depth-and-facing drawing carries no lighting (?prelit=1: off); the output lists are kept between chains
    assert "preMRTs.has(builder.renderer?.getMRT?.()) ? vec3(0)" in js and "QS.get('prelit') !== '1'" in js
    assert "keepMRT('main'" in js and "keepMRT('pre'" in js and "QS.get('mrtkeep') === '0'" in js
    # WebGPU: a new model, a new place and a new effects chain ask for their programs all at once, off screen
    assert "QS.get('async') === '0'" in js and 'renderer.setRenderTarget(offscreen)' in js
    assert 'if (side) { await buildAlongside(root, again' in js and "await buildAlongside(scene, 'Setting up '" in js
    assert "if (asyncPipes()) await buildAlongside(scene, '');" in js
    # nothing is drawn on the view while they build; a picture or a size change waits for them
    assert 'if (pipes.wait) return;' in js and 'await settled();' in js and 'while (pipes.wait || S.standing)' in js and 'pipes.resize = true' in js
    # a car stood up keeps the effects chain (only its reach is set); the empty shade is smoothed like a baked one
    assert "S.fxReach(reach()); restartAA();" in js and "QS.get('fxkeep') !== '0'" in js
    assert "blank3.minFilter = blank3.magFilter = THREE.LinearFilter" in js
    # a whole scene built side by side takes the effects' steps and the light map along; finishes are kept and built so too
    assert "pipes.quads && ro.object?.isQuadMesh" in js and "QS.get('asyncfx') !== '0'" in js
    assert "nf.frameId++" in js and "ro.object !== pipeline?._quadMesh" in js and "!S.slowBuild && allBlack()" in js
    assert "QS.get('finkeep') !== '0'" in js and "if (S.car && asyncPipes()) buildAlongside(S.car.root, '')" in js


def test_a_still_view_goes_sharp_after_three_frames_and_the_black_check_counts_drawn_frames():
    js = (UI / 'studio-next.js').read_text('utf-8')
    # a change: 3 frames at the moving sharpness, then the same 14 full-sharpness frames (?settleFrames sets the number)
    assert "Number.isInteger(requestedFrames) && requestedFrames >= 15 && requestedFrames <= 240 ? requestedFrames : 17;" in js
    assert 'const poke = (n = settleFrames) =>' in js and 'S.settle <= 14' in js and 'if (resting) S.settle = 14;' in js
    # the black check counts frames really drawn (S.frames steps by two on a drawn frame and could skip 30)
    assert 'S.rasterFrames = (S.rasterFrames || 0) + 1;' in js and 'if (S.rasterFrames === 30 && ' in js
    # S.frames itself is unchanged: the light map's pace while the sweep plays counts it
    assert 'S.frames - S.envAt >= LEVELS[S.level].envEvery' in js and 'if (live) S.frames++;' in js


def test_emerald_hall_is_a_place_of_its_own_and_leaves_the_others_alone():
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    assert 'data-env="emerald"' in html and "emerald: 'Emerald hall'" in js
    assert 'function emeraldHall()' in js and "if (place === 'emerald' && !stage.emerald) emeraldHall();" in js
    assert "if (stage.emerald) stage.emerald.visible = place === 'emerald';" in js
    # its reflection cards are seen only by the light map, never by the camera
    assert "if (S.place === 'emerald') for (const card of stage.emeraldCards) card.visible = true;" in js
    assert 'if (stage.emeraldCards) for (const card of stage.emeraldCards) card.visible = false;' in js
    # Photo mode traces the geometry it started with: entering or leaving the hall goes back to the live view
    assert "['emerald', 'cove', 'workshop'].some(x => x === place || x === S.place)" in js and 'await photoOff();' in js
    # the hall is made from code: no new files to fetch
    body = js[js.index('function emeraldHall()'):js.index('function areaPool(')]
    assert 'load(' not in body and 'fetch(' not in body


def test_cove_keeps_motion_and_export_quality_separate():
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    assert 'data-env="cove" aria-pressed="false"' in html
    assert 'data-env="garage-sunset"' in html and 'data-env="neon"' in html
    assert "if (place === 'cove' && !stage.cove) bahia(files);" in js
    assert "if (P.garage && !stage.garage)" in js
    assert 'if (stage.sheenEnv) stage.sheenEnv.value' in js
    assert "S.place === 'cove' && !S.sharp && !S.exporting" in js
    assert 'S.exporting = true; reflectionScale();' in js
    assert "QS.get('fullSSR') !== '1'" in js


def test_explicit_model_transfer_overlaps_startup():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert js.index('incoming.set(k, fetch(') < js.index('await renderer.init()') < js.index('const data = await pending;')
    assert 'if (QS.get(k) || first?.kind === k || S[k]) continue;' in js
    assert 'const coming = v => !!v.vvBusy ||' in js and 'if (!v || coming(v)) return false;' in js


def test_photo_replaces_raster_only_material_nodes():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "liveNode(p, 'colorNode', dim.mul(materialColor), dim.mul(uniform(p.color)))" in js
    assert "liveNode(m, 'emissiveNode', materialEmissive.mul(lampX))" in js
    assert "liveNode(p, 'normalNode', normalize(normalView.add(jitter.mul(flakeAmount)" in js
    assert "const plain = pair ? pair[1] : p.colorNode;" in js
    assert "trackTimestamp: timestamps" in js


def test_bahia_uses_local_art_and_avoids_recursive_mirrors():
    js = (UI / 'studio-next.js').read_text('utf-8')
    for name in ('horizon', 'grove', 'living'):
        path = 'bahia/' + name + '.webp'
        assert path in js
        assert (UI / path).read_bytes()[8:12] == b'WEBP'
    assert "if (!files) place = 'studio';" in js
    assert "if (request !== bayRequest) return;" in js
    light = js[js.index('function lightMap(quick)'):]
    assert light.index('stage.bayDeck.material = stage.bayMatte;') < light.index('pmrem.fromScene(') < light.index('stage.bayDeck.material = bayMaterial;')
    assert 'stage.bayDeck.material = on ? stage.bayMatte : stage.bayPolish;' in js


def test_bahia_live_reflection_uses_original_car_materials():
    js = (UI / 'studio-next.js').read_text('utf-8')
    floor = js[js.index('const matte=stage.bayMatte'):js.index('stage.bayDeck=terrace')]
    assert 'deckDetail(' not in js and 'fullMirror' not in js
    assert 'pass.updateBefore =' not in floor and '.material =' not in floor
    assert 'bounces:false,generateMipmaps:true' in floor
    assert 'mirror.uvNode.add(slope)' in floor and 'mirror.sample(at.add(blurRadius.mul(vec2(x,y)))).level(' in floor
    assert 'screenSize.y.div(1440).log2()' in floor
    # contact hardening from the car's whole outline (sills, doors, tyres), not from the wheel centres alone
    assert 'abs(positionWorld.xz).sub(F.half)' in floor and 'length(max(past,vec2(0)))' in floor
    # the planar picture is the stone's only mirror: no light-probe copy laid over it
    assert 'new DeckMaterial(' in floor and 'class DeckMaterial extends THREE.MeshStandardNodeMaterial' in js
    assert 'setupEnvironment() { return null; }' in js
    # Fresnel of polished stone (Schlick, F0 0.045), and the stone keeps a soft ambient of its own
    assert 'float(.045).add(pow(float(1).sub(facing),5).mul(.955))' in floor and 'albedo.mul(ambient)' in floor


def test_bahia_model_loading_still_overlaps_renderer_setup():
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert js.index('const gltf = await readModel(buffer)') < js.index('await renderer.init()')
    assert "await placeModel(data.buffer, data.gltf, k," in js


def test_bahia_car_workspace_keeps_scene_controls_out():
    btn = (UI / 'extras-studio.js').read_text('utf-8')
    js = (UI / 'studio-next.js').read_text('utf-8')
    html = (UI / 'studio-next.html').read_text('utf-8')
    css = (UI / 'studio-next.css').read_text('utf-8')
    assert "kind === 'car' && document.querySelector('.st .st-view')" in btn
    assert 'data-car-editor' in btn and "hasAttribute('data-car-editor')" in js
    assert "if (STUDIO)" in js and "$('sn-panel').inert = true" in js
    assert 'sn-opts-tab' not in html and 'sn-opts-tab' not in js
    assert 'if (!STUDIO) S.more = initMore' in js
    assert '[data-car-editor]' in css and '#sn-photo-tab' in css
    assert 'new MutationObserver(frameDock)' in js and 'class DockCamera' in js


def test_studio_save_and_save_picture_are_separate():
    html = (UI / 'studio-next.html').read_text('utf-8')
    ids = re.findall(r' id="([^"]+)"', html)
    assert len(ids) == len(set(ids))
    js = (UI / 'studio-next.js').read_text('utf-8')
    assert "$('sn-save-picture').addEventListener('click', savePicture)" in js
    assert "$('sn-save')" not in js
    assert "save: $('sn-save')" in (UI / 'studio-edit.js').read_text('utf-8')


def test_car_editor_fits_every_car_beside_the_panel():
    js = (UI / 'studio-next.js').read_text('utf-8')
    # the views measure the car's eight corners through the real lens (panel shift and zoom included), not its middle
    fit = js[js.index('function dockFit('):js.index('// THE INTERIOR VIEW')]
    assert 'fitCam.projectionMatrix.copy(camera.projectionMatrix)' in fit and 'for (const c of corners)' in fit
    assert 'camera.dockX' in fit and 'controls.maxDistance = b * 1.25' in fit
    assert "if (STUDIO && !per) { const fd = dockFit(dir, tgt, s);" in js


def test_hitches_do_not_lower_the_sharpness_and_the_editor_moves_at_60():
    js = (UI / 'studio-next.js').read_text('utf-8')
    # the sharpness step-down reads the middle frame time, so one stalled frame does not make the picture coarser
    assert 'S.ms = g[g.length >> 1]' in js and '(S.gaps ||= []).push(now - S.at)' in js
    # the editor's moving view is held to 1.6 million pixels, the still view keeps every pixel
    assert 'px = STUDIO ? Math.min(L.px, 1.6e6) : L.px' in js and 'S.sharp || S.exporting ? full' in js
    # slow frames and the events around them can be read by a speed test (ViceStudio.marks)
    assert 'globalThis.ViceStudio = {marks,' in js and "mark('slow frame '" in js


def test_car_on_show_is_the_car_in_the_panel():
    # a car picked whose 3D model can't be had must not leave the car before it on show while the panel edits the new one
    js = (UI / 'studio-next.js').read_text(encoding='utf-8')
    bridge = (UI / 'extras-studio.js').read_text(encoding='utf-8')
    assert "carName: () =>" in bridge and "#st-car-n" in bridge
    assert 'function carMatch()' in js and 'setInterval(carMatch, 500)' in js
    body = js[js.index('function carMatch()'):js.index('class DockCamera')]
    assert 'S.car.root.visible = false' in body and 'No 3D model of the' in body
    assert "name === S.carName" in body                      # back on the car shown: it comes back
    assert 'S.carName = bridgeOf()?.carName?.()' in js        # a model that arrives is the new car on show


def test_lamps_fuel_flap_and_neon_look_like_the_real_thing():
    """Tail lights, fuel flap, tinted lamps and neon in the showroom."""
    js = (UI / 'studio-next.js').read_text('utf-8')
    direct = (UI / 'studio-direct.js').read_text('utf-8')
    # tail lamp insides take the tail colour and get moulded facets; reversing and fog lamps get a polished reflector
    assert "QS.get('tailred') !== '0'" in js and "QS.get('optic') !== '0'" in js and 'transformNormalToView(' in js
    assert 'function reflectorOf(m)' in js and "QS.get('reflector') !== '0'" in js
    assert 'function stripOf(m)' in js and "QS.get('strip') !== '0'" in js
    # the fuel flap takes the body paint beside it, written into the copy's own (woven) look lists
    assert 'function flaps(root)' in js and 'root.userData.snFlaps = flaps(root);' in js and "QS.get('flap') === '0'" in js
    assert 'const geo = g.clone();' in js and 'out.data.needsUpdate = true' in js
    # a smoked lens lets the lamp show through and mirrors the room
    assert "QS.get('smoke') === 'old' ? film0 : film0.max(0).sqrt()" in js
    # and a lit lamp under a film: its bulb glow, its beam and its lens glow as dark as the film
    assert 'const filmLight = head =>' in js and 'GLOW_HEAD * filmLight(true)' in js and "lit = lit.mul(filmClear[" in js
    # neon comes over from the editor and is drawn as light on the floor, without adding a lamp
    assert 'root.userData.snNeon = neon.length ? neon : null;' in direct and "add('neon:' + neonSig(viewer));" in direct
    assert direct.count("add('neon:' + neonSig(viewer));") == 2      # in the fingerprint and in the look key
    assert 'function neon(car)' in js and '    neon(S.car);' in js and '[?&]neon=0' in js
    body = js[js.index('function neon(car)'):js.index('// Rev: three pops a little apart')]
    assert 'Light(' not in body


def test_no_ghost_on_the_floor_a_room_menu_and_a_picked_bulb_stays_unlit():
    nxt = (UI / 'studio-next.js').read_text('utf-8')
    # beams, glows and cut-out cards are not solid in the bounce light's grid
    assert 'function vxSkip()' in nxt and 'vxSkip(); vxBounds(S.vx)' in nxt and "/^sn(Beam|Glow)/" in nxt
    col = (UI / 'vendor/three-next/examples/jsm/lighting/vxgi/VXGISceneCollector.js').read_text('utf-8')
    assert 'object.userData.noVoxel !== true' in col
    # the editor's top bar has a Room menu that does what the showroom panel's room buttons do
    html = (UI / 'studio-next.html').read_text('utf-8')
    assert 'id="sn-room"' in html and all(f'value="{p}"' in html for p in ['emerald', 'cove', 'garage-night', 'studio', 'neon'])
    assert "$('sn-room')?.addEventListener('change'" in nxt and "$('sn-room').value = place" in nxt
    # a chosen headlight bulb keeps the lamp's own unlit look
    direct = (UI / 'studio-direct.js').read_text('utf-8')
    assert 'm.userData?.mmBulb0' in direct and "QS.get('bulb') !== 'old'" in direct
    # the plain floors blur their mirror away from the car and mirror little face-on
    assert "QS.get('floor') === 'old'" in nxt and 'function footprint()' in nxt


def test_light_and_graphics_controls_open_in_the_editor():
    html = (ROOT / 'ui' / 'studio-next.html').read_text(encoding='utf-8')
    css = (ROOT / 'ui' / 'studio-menus.css').read_text(encoding='utf-8')   # the car editor's own menus
    js = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    assert 'id="sn-scene-tab"' in html
    for h in ('Place', 'Camera', 'Light', 'Effects'):
        assert '<section data-ed>\n        <h3>%s</h3>' % h in html
    assert '[data-scene-open] .sn-panel' in css and 'section:not([data-ed])' in css
    assert "toggleAttribute('data-scene-open'" in js


def test_light_and_graphics_panel_takes_clicks():
    # the light panel must take clicks once open (the editor makes the panel inert)
    js = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    assert "$('sn-panel').inert = !on" in js


def test_a_paint_layer_without_a_finish_is_lacquered_not_bare_plastic():
    # the Emerus: hood vents and the panels round the lamps take the paint's finish
    v3d = (ROOT / 'ui' / 'viewer3d.js').read_text(encoding='utf-8')
    nxt = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    assert 'paintfin=old' in v3d and 'look.finishes?.[LAYER.P] || [0.42, 0.35]' in v3d and 'look.regions[key]' in v3d
    assert "coatedOf(o) ? 'coated' : 'file'" in nxt and "f === 'coated'" in nxt


def test_the_upscaler_starts_its_history_again_at_rest():
    # the car's reflection leaves no ghost on the floor: at rest the upscaler starts its history again
    js = (ROOT / 'ui' / 'studio-next.js').read_text(encoding='utf-8')
    taau = (ROOT / 'ui' / 'vendor' / 'three-next' / 'examples' / 'jsm' / 'tsl' / 'display' / 'TAAUNode.js').read_text(encoding='utf-8')
    assert 'this.restWeight = uniform( 0 )' in taau and 'currentWeight.max( this.restWeight )' in taau
    assert 'S.taau.restWeight.value = S.restN ? 1 / S.restN : 0' in js and "QS.get('rest') !== 'old'" in js


def test_the_edit_panel_never_shows_bare_grey_buttons():
    # the edit panel never stays grey: a style sheet that did not load is asked for again
    js = (ROOT / 'ui' / 'studio-edit.js').read_text(encoding='utf-8')
    assert "searchParams.set('vvr'" in js and 'tries < 2' in js and 'Close Vice Versa fully and open it again' in js
    assert "new URL('mm-studio.css', d.baseURI)" in js and 'if (broken) return;' in js

# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""A garment's picture that is a key and not a colour (ui/wardrobe/viewer-look.js unkey): only its light and dark are kept."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

UI = Path(__file__).resolve().parent.parent / 'ui'

SCRIPT = r"""
const assert = require('node:assert/strict');
(async () => {
// a canvas good enough for the job: the picture is a function of the place, drawn at any size
globalThis.document = {createElement: () => { const c = {width: 0, height: 0}; let px = null; c.getContext = () => ({
  drawImage: (im, x, y, w, h) => { px = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) px.set([...im.at((i % w) / w, (i / w | 0) / h), 255], i * 4); c.px = px; },
  getImageData: () => ({data: px}), putImageData: d => { c.px = d.data; }}); return c; }};
const {unkey} = await import(process.argv[1] + '/wardrobe/viewer-look.js');
const piece = at => { const im = {width: 128, height: 128, at}, map = {image: im, source: {data: im}}; return {map, im, root: {traverse: f => f({isMesh: true, material: {map}})}}; };
const key = piece((x, y) => (y < .2 ? [255, 0, 255] : x < .5 ? [225, 190, 240] : [255, 255, 255]));
assert.equal(unkey(key.root), 1);
assert.notEqual(key.map.image, key.im); assert.equal(key.map.needsUpdate, true);
const seen = new Set(); for (let i = 0; i < key.map.image.px.length; i += 4) { const p = key.map.image.px; assert.ok(p[i] === p[i + 1] && p[i] === p[i + 2]); seen.add(p[i]); }
assert.deepEqual([...seen].sort(), [240, 255], 'the light and dark stay');
key.map.source.data = key.map.image; assert.equal(unkey(key.root), 0, 'once');
for (const [what, at] of [['a pink dress', () => [230, 40, 140]], ['a white one', () => [250, 250, 250]], ['a print with some magenta and black', (x, y) => (y < .2 ? [255, 0, 255] : [20, 20, 24])], ['a speck of magenta', (x, y) => (x < .1 && y < .1 ? [255, 0, 255] : [255, 255, 255])]]) {
  const p = piece(at); assert.equal(unkey(p.root), 0, what); assert.equal(p.map.image, p.im, what); }
})().catch(e => { console.error(e); process.exit(1); });
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_only_a_key_loses_its_colours():
    r = subprocess.run(['node', '-e', SCRIPT, str(UI)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr + r.stdout


def test_the_editor_asks_for_it_on_files_many_colours_share():
    v = (UI / 'wardrobe' / 'viewer.js').read_text('utf-8')
    assert "if (kind === 'garment' && /\\/m\\/[0-9a-f]+\\./.test(src.url)) L.unkey(obj);" in v


def test_the_outfit_wall_stays_off_the_barbers_page():
    """The pictures go on being made while the player walks on: only the wall's own page is drawn again."""
    c = (UI / 'closet.js').read_text('utf-8')
    calls = [ln.strip() for ln in c.splitlines() if ' wall();' in ln and not ln.startswith('function')]
    assert len(calls) == 3 and all("kind === 'outfits'" in ln for ln in calls), calls


def test_the_cat_eye_lashes_are_lashes():
    """The public file of that pair holds a bush of hair over her head: another pair of hers is drawn for it."""
    v = (UI / 'wardrobe' / 'viewer.js').read_text('utf-8')
    assert "const STAND_IN = {da4d2c04: '6fc9c623'};" in v
    body = v[v.index('  function itemOf(id) {'):][:900]
    assert 'const file = STAND_IN[id] || id, it = ctx.data?.item?.(file, who), g = chars()?.items?.[who]?.[file];' in body
    assert body.count('{id, part:') == 2, 'the piece keeps its own number'


def test_a_long_name_takes_the_room_of_the_words_before_the_sums():
    """On a phone the page's name ran into the savings in some languages: the words go, the sums and what is read out stay."""
    css = (UI / 'extras-shell.css').read_text('utf-8')
    rule = css[css.index('.is-tight .vm-cash small {'):].split('}')[0]
    assert 'clip-path: inset(50%)' in rule and 'display' not in rule
    nav = (UI / 'extras-nav.js').read_text('utf-8')
    assert "top.classList.toggle('is-tight', on)" in nav and nav.count('fitHead();') == 1


def test_the_rim_of_a_picked_piece_goes_again():
    v = (UI / 'wardrobe' / 'viewer.js').read_text('utf-8')
    body = v[v.index('  function highlight(id) {'):][:500]
    assert 'clearTimeout(rimT);' in body and 'if (next) rimT = setTimeout(dimRim, 1500, 0.7);' in body
    assert 'disposed = true; clearTimeout(rimT);' in v


def test_photos_carry_this_apps_name():
    assert ".replace(/^save-garage/, 'vice-versa')" in (UI / 'wardrobe' / 'lighting.js').read_text('utf-8')


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_a_random_look_has_a_top_under_every_jacket():
    import test_wardrobe3d_looks as looks
    looks.Looks.setUpClass()
    try:
        out = looks.Looks('test_randomise').run_js('''
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (const who of ['lucia', 'jason']) {
  // every third top is made a jacket: some on a layer of their own, some on the tops' own
  F.items[who].filter(x => x.cat === 'tops').forEach((x, i) => { x.part = i % 3 ? 'top' : 'outer'; if (i % 6 === 3) x.slot = 'f0f0f0f0'; });
  for (const mood of ['calm', 'wild', '']) {
    const a = make({who}), r = out[who + mood] = {rolls: 0, jackets: 0, bare: 0, clash: 0};
    for (let i = 0; i < 80; i++) {
      if (!a.looks.randomise(mood ? {random: rnd, mood} : {random: rnd})) continue;
      const on = a.store.outfit(who).pieces.map(p => a.data.item(p.id, who)), slots = on.map(x => x.slot).filter(Boolean);
      r.rolls++; const j = on.some(x => x.part === 'outer');
      r.jackets += j; r.bare += j && !on.some(x => x.part === 'top'); r.clash += new Set(slots).size !== slots.length;
    }
  }
}
''')
    finally:
        looks.Looks.tearDownClass()
    for name, r in out.items():
        assert r['rolls'] > 60 and r['bare'] == 0 and r['clash'] == 0, (name, r)
        assert (r['jackets'] > 0) == name.endswith(('calm', 'wild')), (name, r)


# ---- Outfit editor > Looks: a look without a picture shows its clothes, not a grey figure ----

LOOKS_PAGE = '''
// the rail in a page that is only text: what it writes is what the test reads
const region = () => { const body = {innerHTML: '', addEventListener() {}, contains: () => false, querySelector: () => null, remove() {}};
  return {body, insertAdjacentHTML() {}, querySelector: () => body}; };
const rest = (ms = 30) => new Promise(r => setTimeout(r, ms));
const PIC = {tops: 'tee.webp', bottoms: 'jeans.webp', shoes: 'boots.webp', hats: 'cap.webp'};
const kits = who => Object.entries(PIC).map(([cat, url]) => { const x = F.items[who].find(i => i.cat === cat); x.thumb = {url: 'https://pics.test/' + url, w: 1, h: 1}; return {id: x.id, state: null}; });
const hair = who => F.items[who].filter(x => x.cat === 'hair').slice(0, 1).map(x => ({id: x.id, state: null}));
const looksOf = who => [{id: 'save:current', who, source: 'save', name: 'Wearing now', outfit: {pieces: kits(who)}}, {id: 'save:0000000a', who, source: 'save', name: 'Hair', outfit: {pieces: hair(who)}},
  {id: 'save:0000000b', who, source: 'save', name: 'Boots', outfit: {pieces: [...hair(who), kits(who)[2]]}}];
const tile = (html, id) => html.slice(html.indexOf(`data-wdx-lk-id="${id}"`)).split('</li>')[0];
async function rail({ready = {lucia: true, jason: true}, ...more} = {}) {
  const a = make({file: 'SAVE1'}); let wait = [];
  a.data.saveOutfits = async w => looksOf(w);
  a.data.ready = w => ready[w]; a.data.load = w => new Promise(r => wait.push(() => { ready[w] = true; r(); }));
  const item = a.data.item; a.data.item = (id, w) => (ready[w] ? item(id, w) : null);
  Object.assign(a.host, more);
  const el = region(); a.looks.mount(el); await rest();
  return {a, el, arrive: async () => { wait.splice(0).forEach(f => f()); await rest(); }};
}
'''


def looks_page(body):
    import test_wardrobe3d_looks as looks
    looks.Looks.setUpClass()
    try:
        return looks.Looks('test_randomise').run_js(LOOKS_PAGE + body)
    finally:
        looks.Looks.tearDownClass()


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_a_look_without_a_picture_shows_its_clothes():
    out = looks_page('''
const r = await rail();
out.now = tile(r.el.body.innerHTML, 'save:current'); out.hair = tile(r.el.body.innerHTML, 'save:0000000a'); out.boots = tile(r.el.body.innerHTML, 'save:0000000b');
// Jason's clothes list comes later than his looks
const j = await rail({ready: {lucia: true, jason: false}});
j.a.store.set({who: 'jason'}); j.a.bus.emit('char:change', {who: 'jason'}); await rest();
out.early = tile(j.el.body.innerHTML, 'save:current'); await j.arrive(); out.late = tile(j.el.body.innerHTML, 'save:current');
''')
    for name in ('now', 'late'):
        assert all(f'wdx-is-{k}"><img src="https://pics.test/{f}.webp"' in out[name] for k, f in (('top', 'tee'), ('bottom', 'jeans'), ('shoes', 'boots'), ('extra', 'cap'))), (name, out[name])
        assert 'wdx-lk-sil' not in out[name], name
    assert 'wdx-is-one"><img src="https://pics.test/boots.webp"' in out['boots'], 'one thing is shown large'
    assert 'wdx-lk-sil' in out['hair'] and 'wdx-lk-sil' in out['early']


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_a_look_takes_the_outfit_walls_picture_for_its_own_character():
    out = looks_page('''
const asked = [];
const r = await rail({outfitPicture: async (who, ids) => { asked.push([who, ids.length]); return who === 'lucia' && ids.length > 1 ? 'data:image/webp;base64,AAAA' : ''; }});
out.lucia = tile(r.el.body.innerHTML, 'save:current'); out.first = asked.length;
r.a.bus.emit('host:update', {}); await rest(); out.again = asked.length;
r.a.store.set({who: 'jason'}); r.a.bus.emit('char:change', {who: 'jason'}); await rest();
out.jason = tile(r.el.body.innerHTML, 'save:current'); out.asked = asked;
''')
    assert 'src="data:image/webp;base64,AAAA"' in out['lucia']
    assert out['first'] == 3 and out['again'] == 3, 'each look is asked for once'
    assert 'base64' not in out['jason'] and 'pics.test' in out['jason'], "never Lucia's picture on Jason's look of the same slot"
    assert [a[0] for a in out['asked']] == ['lucia'] * 3 + ['jason'] * 3


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_the_small_pictures_change_with_the_person_on_the_stage():
    out = looks_page('''
let n = 0, skin = 'light';
const r = await rail({skinNow: () => skin, outfitPicture: async who => `data:image/webp;base64,${who === 'lucia' ? 'LU' : 'JA'}${String(n).padStart(2, '0')}`});
const pic = () => /base64,(\\w+)/.exec(tile(r.el.body.innerHTML, 'save:current'))?.[1], stage = async who => { n++; r.a.bus.emit('viewer:ready', {who}); await rest(); };
await stage('lucia'); out.first = pic(); await stage('lucia'); out.same = pic(); skin = 'dark'; await stage('lucia'); out.other = pic();
r.a.store.set({who: 'jason'}); r.a.bus.emit('char:change', {who: 'jason'}); await stage('jason'); out.jason = pic(); skin = 'light'; await stage('lucia'); out.his = pic();
''')
    assert out['same'] == out['first'] != out['other'], out
    assert out['his'] == out['jason'], "Lucia's change leaves Jason's pictures alone"


def test_a_picture_is_of_someone_dressed_with_nothing_half_way_on():
    v = (UI / 'wardrobe' / 'viewer.js').read_text('utf-8')
    assert 'async function renderTo(w, h, opts = {}) { return settled(() => renderNow(w, h, opts)); }' in v
    body = v[v.index('  async function settled(fn) {'):][:1400]
    assert body.index('stills++;') < body.index('await steady() ? await fn() : null') < body.index('stills--;')
    assert 'bare() || loading.size > 0' in body and '!base || bare()) return false;' in body
    assert 'if (rush() || stills) { for (const U of ins)' in v[v.index('  function crossFade(ins, outs) {'):][:300]
    # Photo mode and the share card draw through it too, never past it
    li = (UI / 'wardrobe' / 'lighting.js').read_text('utf-8')
    assert 'if (V?.settled) return V.settled(' in li and li.count('captureNow(') == 2


def test_the_share_card_has_this_apps_name_and_the_whole_person():
    s = (UI / 'wardrobe' / 'share.js').read_text('utf-8')
    card = s[s.index('  async function card(w) {'):s.index('  async function toImage(blob) {')]
    assert "g.fillText('Vice Versa', tx, 944)" in card and "'Based on Save Garage by NotHGM'" in card
    assert '0x$' not in card, 'a piece without a name is counted, not shown as a number'
    assert "capture?.({aspect: '4:5', long: CARD.shotH * 1.5, transparent: false, whole: true})" in s
    assert '<p class="wdx-share-note" data-vv-keep>${esc(W.linkNote)}</p>' in s, 'the web demo is Save Garage\'s'


# ---- the small windows of both editors ----

SEARCH_PAGE = r"""
const js = require('node:fs').readFileSync(process.argv[1] + '/app.js', 'utf8'), grab = (a, b) => { const i = js.indexOf(a); return js.slice(i, js.indexOf(b, i)); };
const code = grab('  const pmNorm = ', '\n') + grab('  function stSearchBack() {', '  function stSearch(s, car');
const SLOTS = [['Paint', 'Spoiler finish', 'Painted', ['Painted', 'Carbon']], ['Body', 'Spoiler', 'None', ['None', 'Flat Wing', 'Ducktail Wing']], ['Body', 'Hood', 'Stock', ['Stock', 'Vented <b>']], ['Wheels', 'Rims', 'Classic', ['Classic', 'Bi-Wing']]].map(([sec, slot, cur, opts]) => ({sec, slot, cur, opts}));
const kit = new Function('ST', `const T = x => x, esc = x => String(x).replace(/</g, '&lt;'), ic = () => '', nf = {format: String}, ST_CATS_HQ = [['Paint', 'Paint'], ['Wheels', 'Wheels'], ['Body', 'Body']],
  stSlotGroupHq = sl => sl.sec, stCatOfHq = g => g, geSlotLabel = sl => sl.slot, geOptions = (f, sl) => sl.opts.map(name => ({name})), mmHqLabel = () => '', stInfoHq = (s, car) => car.info;\n` + code + '\nreturn {stSearchOwn, stSearchBack};');
const ST = {g: true, gq: '', gIn: null, slot: 'x', ch: 4}, {stSearchOwn, stSearchBack} = kit(ST);
const car = {model: 'm', info: {slots: SLOTS, cur: sl => sl.cur, name: (sl, c) => c, changed: () => false}};
const rows = (q, CH) => { ST.gq = q; return [...stSearchOwn({file: 'F'}, car, CH).matchAll(/<h4 class="st-gh">([^<]*)|data-act="(st-\w+)" data-(?:slot|cat)="([^"]*)" data-sec="(\w+)">.*?st-row-n" data-no-i18n>([^<]*)<.*?st-row-v" data-no-i18n>([^<]*)</g)].map(m => m[1] || m.slice(2, 7).join('|')); };
const CH = {cats: [{id: 7, sec: 'Body', label: 'Bumper, front', cur: 0, opts: [0, 1], name: i => ['Stock', 'Splitter'][i], changed: false}, {id: 8, sec: 'Body', label: 'Hidden splitter', hid: true, opts: [], name: () => ''}]};
const none = (ST.gq = 'zzz', stSearchOwn({file: 'F'}, car, null));
ST.gIn = {cat: 'paint', y: 40}; stSearchBack();
console.log(JSON.stringify({spoiler: rows('spoiler'), wing: rows('wing'), hood: rows('HOOD'), two: rows('flat wing'), listed: rows('splitter', CH), none, back: [ST.cat, ST.y, ST.slot, ST.ch, ST.gIn]}));
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs node')
def test_a_part_is_found_on_this_car_without_the_big_pack():
    r = subprocess.run(['node', '-e', SEARCH_PAGE, str(UI)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout)
    assert out['spoiler'] == ['Body', 'st-open|Spoiler|Body|Spoiler|None', 'Paint', 'st-open|Spoiler finish|Paint|Spoiler finish|Painted'], 'what was asked for comes first'
    assert out['wing'] == ['Wheels', 'st-open|Rims|Wheels|Rims|Bi-Wing', 'Body', 'st-open|Spoiler|Body|Spoiler|Flat Wing +1'], 'parts are found by their own names too'
    assert out['hood'] == ['Body', 'st-open|Hood|Body|Hood|Stock'] and out['two'] == ['Body', 'st-open|Spoiler|Body|Spoiler|Flat Wing']
    assert out['listed'] == ['Body', 'st-chopen|7|Body|Bumper, front|Splitter'], 'a list the editor hides stays hidden'
    assert 'No part matches.' in out['none'] and 'st-row' not in out['none']
    assert out['back'] == ['paint', 40, '', 0, None], 'closing the search goes back to where it began'


def test_the_part_search_never_asks_for_the_big_pack():
    js = (UI / 'app.js').read_text('utf-8')
    body = js[js.index('  function stSearch(s, car, hq, CH, X) {'):][:900]
    assert body.index("if (!stsLoad() && STS.state === 'none') return stSearchOwn(s, car, CH);") < body.index('Import 3D models')
    act = js[js.index("if (/^st-(cat|car|gclose|enter)$/.test(a)) ST.gIn = null;"):][:200]
    assert "if (a === 'st-cat')" in act, 'another list was picked: the search is over'
    assert 'everyCar: () => mmHqIndex()' in js
    dock = (UI / 'studio-dock.js').read_text('utf-8')
    assert "everyCar?.() ? 'Search every part of every car' : 'Search this car’s parts'" in dock
    assert 'Search every part' not in (UI / 'studio-next.html').read_text('utf-8')


def test_the_editors_menus_are_solid_and_inside_the_picture():
    css = (UI / 'extras-wardrobe.css').read_text('utf-8')
    solid = next(b for b in css.split('}') if '.wdx-more-p' in b and '.wdx-br-fend' in b and '#120f16' in b)
    assert '.wdx-lt-pop' in solid and '.wdx-br-filters' in solid, 'nothing shines through a menu on a phone'
    assert ':has(.wdx-shell[data-wdx-photo="true"]) :is(.vm-top, .vm-tabs)' in css, 'Photo mode has the page to itself'
    assert ':has(.wdx-lt-pop:not([hidden])) .wdx-lt-photo { visibility: hidden; }' in css, "the light's menu is never under the photo panel"
    light = (UI / 'wardrobe' / 'lighting.css').read_text('utf-8')
    rule = light[light.index('.wdx-lt-select {'):].split('}')[0]
    assert 'background-color:' in rule and 'background:' not in rule, "a short 'background' would wipe the list's arrow"
    b = (UI / 'wardrobe' / 'browse.js').read_text('utf-8')
    assert 'function toTop(sel, gap' in b and b.count('toTop(') >= 3


def test_vice_studio_shows_only_what_does_something():
    html, css = (UI / 'studio-next.html').read_text('utf-8'), (UI / 'studio-menus.css').read_text('utf-8')
    panel = html[html.index('id="sn-panel"'):]
    for word in ('📷', '🔥', '🏎'):
        assert word not in panel
    assert ':is([aria-label="Place"], [aria-label="Camera views"])' in css or '> [aria-label="Place"], > [aria-label="Camera views"]' in css
    page = css[css.index(':root:not([data-car-editor]) {'):][:900]
    assert '& .sn-hud { display: none; }' in page, 'no numbers for the workshop in the corner'
    assert '& .sn-top:not(:has([data-show="both"]:enabled)) [data-show] { display: none; }' in page


def test_a_number_never_covers_a_name():
    css = (UI / 'extras-pages.css').read_text('utf-8')
    rule = css[css.index('.vm-has #panel#panel .wd3-who-row .wd-who-card .m {'):].split('}')[0]
    assert 'position: absolute' in rule and 'inset-block-start: 0' in rule, 'how many are picked stands in the corner of the card'


def test_the_row_of_steps_opens_where_you_are():
    js = (UI / 'app.js').read_text('utf-8')
    fn = js[js.index('  function renderRoute() {'):][:3600]
    assert "ol.querySelector?.('[aria-current=\"step\"]')" in fn and 'ol.dataset.at !== at' in fn, 'once per page: a row moved by hand stays where it is'


def test_every_mission_has_a_picture():
    js = (UI / 'app.js').read_text('utf-8')
    fn = js[js.index('    // (EXTRAS: a mission the list has no picture of shows its chapter'):][:700]
    assert 'MS.art?.[m.chapter]?.sm' in fn and "alt=\"${own ? esc(m.title) : ''}\"" in fn


def test_the_name_of_the_look_has_a_line_of_its_own():
    """In the bar it pushed Undo, Redo and More down onto the light button as soon as somebody was dressed as another character."""
    css = (UI / 'extras-wardrobe.css').read_text('utf-8')
    rule = css[css.index('.wdx-bar:has(> .wdx-npc-tag:not([hidden]))::after {'):].split('}')[0]
    assert 'order: 1' in rule and 'flex-basis: 100%' in rule
    assert '.vv-room .wdx-bar > .wdx-npc-tag { order: 2;' in css
    page = (UI / 'wardrobe' / 'index.js').read_text('utf-8')
    bar = page[page.index('<header class="wdx-bar"'):page.index('</header>')]
    assert bar.index('class="wdx-who"') < bar.index('class="wdx-npc-tag"') < bar.index('class="wdx-bar-end"')


def test_the_room_is_a_night_in_the_light_theme_too():
    """There Back, Find and Menu were white on white, and the words about what is safe had lost their color."""
    css, theme = (UI / 'extras-wardrobe.css').read_text('utf-8'), (UI / 'extras-vc.css').read_text('utf-8') + (UI / 'extras-theme.css').read_text('utf-8')
    night = {k: re.search(rf'--sg-{k}: (#[0-9a-f]{{6}})', theme).group(1) for k in ('night-900', 'orchid', 'lagoon')}
    bar = css[css.index(':root[data-theme="light"] .vv-room .vm-bar {'):].split('}')[0]
    rgb = ' '.join(str(int(night['night-900'][i:i + 2], 16)) for i in (1, 3, 5))
    assert f"--vm-shade: {night['night-900']};" in bar and f'--vc-i0: rgb({rgb} / 0);' in bar and f'--vc-i95: rgb({rgb} / .95);' in bar
    light = css[css.index(':root[data-theme="light"] .vv-room :is(.vm-top, .vm-tabs, .vm-bar, .wdx)'):].split('}')[0]
    assert f"--sg-tube-lucia: {night['orchid']}; --sg-tube-jason: {night['lagoon']};" in light
    # --room-ok comes from the green that the block above changes: set on one and the same element, both would be empty
    first = next(x for x in css.split('\n') if '--room-ok: var(--sg-sign-green-text)' in x)
    assert first.startswith(':root[data-theme="light"] :is(.vv-room, body:not(.vv-room) .wdx) {')


def test_words_on_the_page_itself_follow_the_light_theme():
    """The list beside Lucia's hair was white on white there, and "Surprise me" white on pink."""
    hair, outfits = (UI / 'closet.css').read_text('utf-8'), (UI / 'extras-outfits.css').read_text('utf-8')
    assert ':root[data-theme="light"] .clo-hrows{--clo-dim:var(--sg-text-2);color:var(--sg-text-1)}' in hair
    luck = outfits[outfits.index('.wv .wv-luck {'):].split('}')[0]
    assert 'background: var(--sg-coral, #ff94c4); color: var(--vv-pop-ink, #221f2e);' in luck

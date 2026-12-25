# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""A garment's picture that is a key and not a colour (ui/wardrobe/viewer-look.js unkey): only its light and dark are kept."""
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


def test_a_picture_never_catches_clothes_half_way_on():
    v = (UI / 'wardrobe' / 'viewer.js').read_text('utf-8')
    body = v[v.index('  async function renderTo(w, h, opts = {}) {'):][:900]
    assert body.index('stills++;') < body.index('await endFades();') < body.index('renderNow(w, h, opts)') < body.index('stills--;')
    assert 'if (rush() || stills) { for (const U of ins)' in v[v.index('  function crossFade(ins, outs) {'):][:300]

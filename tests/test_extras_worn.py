# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The cards of what is worn in the Outfit editor (ui/wardrobe/worn.js, with builder.js and looks.js), run in Node on the
builder's own made-up wardrobe: another colour or style takes a piece's place in one undo step and keeps its lock, its eye
and a way of wearing it knows; "Back to the save" is exactly the saved outfit; a look that is tried on leaves the locked
pieces on; only pieces the save takes are offered; "Surprise me" keeps the locked ones in every mood; the edit that goes to
the save is the one Browse makes; Body shape uses the page's own card and the page's own amounts."""
import json
import re
import unittest
from test_wardrobe3d_builder import FAKE, NODE, ROOT, WD
import nodescript

WORN = (WD / 'worn.js').read_text('utf-8')
CSS = (WD / 'worn.css').read_text('utf-8')
APP = (ROOT / 'ui' / 'app.js').read_text('utf-8')
EM = '—'

# five garments of one kind and cut (a tank in three colours, a shirt in two, one the save would refuse), and trousers
MORE = r'''
const W = await import(%s);
const A1 = id('d1'), A2 = id('d2'), A3 = id('d3'), B1 = id('d4'), B2 = id('d5'), R1 = id('d6'), P1 = id('d7');
const rgb = (r, g, b2) => `rgb(${r}, ${g}, ${b2})`;
const CAT = {[A1]: ['tops', 'tank', 'tank', 'Tank', 'Red', rgb(200, 20, 20)], [A2]: ['tops', 'tank', 'tank', 'Tank', 'Navy', rgb(10, 20, 90)],
  [A3]: ['tops', 'tank', 'tank', 'Tank', 'White', rgb(250, 250, 250)], [B1]: ['tops', 'tank', 'vest', 'Vest', 'Lime', rgb(90, 250, 40)],
  [B2]: ['tops', 'tank', 'vest', 'Vest', 'Blue', rgb(20, 40, 120)], [R1]: ['tops', 'tank', 'zed', 'Zed', 'Black', rgb(0, 0, 0)],
  [P1]: ['bottoms', 'trousers', 'pants', 'Pants', 'Black', rgb(0, 0, 0)]};
const byModel = m => Object.keys(CAT).filter(k => CAT[k][2] === m);
const old = data.item;
data.item = (x, w) => (w === 'lucia' && CAT[x] ? {id: x, who: w, name: CAT[x][3], cat: CAT[x][0], sub: CAT[x][1], model: CAT[x][2], part: CAT[x][0] === 'tops' ? 'top' : 'bottom',
  slot: CAT[x][0] === 'tops' ? UP2 : LOWER, colours: byModel(CAT[x][2]), colour: {name: CAT[x][4], rgb: CAT[x][5], family: ''}, fits: 'own', states: [], m3d: null} : old(x, w));
data.query = f => ({ids: Object.keys(CAT).filter(k => CAT[k][0] === f.cat && (!f.sub || CAT[k][1] === f.sub))});
OE.characters[0].owned.push(A1, A2, A3, B1, B2, P1, R1); OE.characters[0].untested.push(R1);
Object.assign(OE.characters[0].shown, {[A1]: [BASE, TUCK], [A2]: [BASE, TUCK], [A3]: [BASE], [B1]: [BASE], [B2]: [BASE], [P1]: [BASE]});
const LI = [], fake = {classList: {add() {}, remove() {}, contains: () => false}, closest: () => null, contains: () => false, querySelector: () => null, insertAdjacentHTML() {}};
let rolled = [];
ctx.looks = {randomise: o => { rolled.push(o.mood); return true; }};
ctx.data = data;
'''

PIECE = "const P = x => store.outfit('lucia').pieces.find(p => p.id === x) || null;\n"


def node(body):
    urls = [(WD / f).as_uri() for f in ('bus.js', 'store.js', 'builder.js')]
    script = FAKE % tuple(json.dumps(u) for u in urls) + MORE % json.dumps((WD / 'worn.js').as_uri()) + PIECE + body
    r = nodescript.run([NODE, '--input-type=module', '-e', script], capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        raise AssertionError(r.stderr)
    return json.loads(r.stdout.strip().splitlines()[-1])


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Actions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = node(r'''
b.mount(el); await settle();
const undo = () => store.history('lucia').undo.length;
b.apply({type: 'wear', id: A1}); b.apply({type: 'state', id: A1, state: TUCK}); b.apply({type: 'pin', id: A1, pinned: true}); b.apply({type: 'hide', id: A1, hidden: true});
store.set({selected: A1});
let n = undo();
out.swap = b.apply({type: 'swap', id: A1, to: A2}); out.steps = undo() - n; out.is = P(A2); out.was = P(A1); out.sel = store.get().selected;
b.apply({type: 'swap', id: A2, to: A3}); out.third = P(A3);                       // a way of wearing it has never had: the game's own
out.bad = [b.apply({type: 'swap', id: A3, to: A3}), b.apply({type: 'swap', id: A1, to: B1}), b.apply({type: 'swap', id: A3, to: 'nope'})];
b.undo(); b.undo(); out.undone = [P(A1), P(A2), P(A3)];
// the edit for the save: a colour changed on the card, and the same colour put on from Browse
const kits = () => JSON.stringify([...b.target().kits].sort());
b.apply({type: 'restore'}); b.apply({type: 'wear', id: A1}); b.apply({type: 'swap', id: A1, to: A2}); const card = kits();
b.apply({type: 'restore'}); b.apply({type: 'wear', id: A1}); b.apply({type: 'wear', id: A2}); out.sameEdit = card === kits(); out.kits = JSON.parse(card);
// a dress for a top: what can't be worn with it comes off, as when it is put on
b.apply({type: 'restore'}); const seed = JSON.stringify(b.target()); n = undo();
b.apply({type: 'swap', id: T, to: D}); out.dress = ids(); out.toast = ev.toast.at(-1)?.text || ev.toast.at(-1);
b.apply({type: 'clear'}); out.back = b.apply({type: 'restore'}); out.seed = seed === JSON.stringify(b.target()); out.backAgain = b.apply({type: 'restore'});
out.backUndo = undo() > n;
// a look tried on: the locked piece stays, what of the look can't be worn with it stays off
b.apply({type: 'restore'}); b.apply({type: 'wear', id: P1}); b.apply({type: 'pin', id: P1, pinned: true});
const look = {pieces: [{id: SK}, {id: V}, {id: H1}]};
b.apply({type: 'load', outfit: look, keepPinned: true}); out.kept = ids(); out.lock = P(P1);
b.apply({type: 'load', outfit: look}); out.plain = ids();
b.apply({type: 'restore'}); b.apply({type: 'wear', id: P1}); b.apply({type: 'pin', id: P1, pinned: true});
bus.emit('look:wear', {look: {who: 'lucia', outfit: look}}); out.heard = ids();
console.log(JSON.stringify(out));
''')

    def test_a_colour_takes_the_pieces_place_in_one_step(self):
        o = self.out
        self.assertTrue(o['swap'])
        self.assertEqual(o['steps'], 1)
        self.assertIsNone(o['was'])
        self.assertEqual([o['is']['state'], o['is']['pinned'], o['is']['hidden']], ['cf0f312f', True, True])
        self.assertEqual(o['sel'], '000000d2', 'the card stays the one picked')
        self.assertIn(o['third']['state'], (None, '44e21c90'), 'a way this one was never worn is not carried over')
        self.assertEqual(o['bad'], [False, False, False])
        self.assertEqual([o['undone'][0]['id'], o['undone'][1], o['undone'][2]], ['000000d1', None, None])

    def test_the_edit_is_the_one_browse_makes(self):
        self.assertTrue(self.out['sameEdit'], self.out['kits'])
        self.assertIn(['000000d2', '44e21c90'], self.out['kits'])

    def test_what_cannot_be_worn_with_it_comes_off(self):
        self.assertIn('000000a5', self.out['dress'])
        self.assertNotIn('000000a1', self.out['dress'], 'a one-piece takes the trousers off')

    def test_back_to_the_save_is_the_saved_outfit(self):
        self.assertTrue(self.out['back'])
        self.assertTrue(self.out['seed'])
        self.assertTrue(self.out['backUndo'], 'and can be undone')

    def test_a_look_leaves_the_locked_piece_on(self):
        o = self.out
        self.assertIn('000000d7', o['kept'])
        self.assertTrue(o['lock']['pinned'])
        self.assertNotIn('000000a4', o['kept'], 'the skirt of the look is not worn with the locked trousers')
        self.assertIn('000000a7', o['kept'])
        self.assertNotIn('000000d7', o['plain'], 'a look opened to be edited is the look')
        self.assertEqual(o['heard'], o['kept'], 'Wear it in Looks keeps the locked ones')


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Cards(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = node(r'''
b.mount(el); await settle();
globalThis.cancelAnimationFrame ??= () => {}; globalThis.document ??= {body: {classList: {contains: () => true}}, addEventListener() {}, removeEventListener() {}, activeElement: null, getElementById: () => null};
let lay = 'desktop';
ctx.layout = () => lay; ctx.exports = {data: {CATEGORIES: [['tops', 'Tops'], ['bottoms', 'Bottoms']], SUBS: [['tops', 'tank', 'Tank tops'], ['bottoms', 'trousers', 'Trousers']]}};
const part = (x, w) => data.item(x, w)?.part || '', wslot = (x, w) => data.item(x, w)?.slot || null;
const w0 = {el: null, ic: (i, c = 'icon') => `<i class="${c}" data-i="${i}"></i>`, esc: s => String(s), tt: (k, ...a) => k, item: data.item, part, wslot, clash: (a, z) => (part(a) === part(z) ? 'slot' : null),
  stateOf: p => p.state || BASE, gameState: () => BASE, detailOf: x => ({s: b.status(x, 'lucia')}), status: b.status, badge: s => `[${s}]`, diff: b.diff, apply: b.apply, undo: b.undo, render() {}, isFav: () => false, canFav: () => true,
  who: () => 'lucia', now: w => store.outfit(w || 'lucia'), model: x => x};
const X = W.create(ctx, w0);
b.apply({type: 'wear', id: P1}); b.apply({type: 'wear', id: A2});
out.colours = X.colours(A2, 'lucia'); out.one = X.colours(P1, 'lucia');
out.styles = X.styles(A2, 'lucia').map(x => x[0]);                    // not the one the save would refuse
out.refused = b.status(R1, 'lucia');
X.step(A2, 1); out.next = ids().filter(x => CAT[x]?.[0] === 'tops'); X.step(B2, 1); out.round = ids().filter(x => CAT[x]?.[0] === 'tops');
X.step(out.round[0], -1); out.prev = ids().filter(x => CAT[x]?.[0] === 'tops');
b.apply({type: 'restore'}); b.apply({type: 'wear', id: A1}); await settle();
const was = store.get().saved.lucia.pieces.map(p => p.id), top = P(A1);
out.mark = X.savedFor(top, 'lucia'); out.was = was;
const kept = store.outfit('lucia').pieces.find(p => was.includes(p.id)); out.own = X.savedFor(kept, 'lucia');
out.order = X.sorted([{id: P1}, {id: '000000ee'}, {id: A1}], 'lucia').map(p => p.id);
const p = P(A1), d = {s: 'safe'};
out.sub = X.sub(p, 'lucia', d, true); out.dots = X.dots(p, 'lucia', false); out.open = X.dots(p, 'lucia', true); out.tools = X.tools(p, 'lucia'); out.acts = X.acts(p, 'lucia', d);
const parts = {chips: '<li>c</li>', det: '<section>det</section>', diff: '', open: false, more: '<b>more</b>', panel: '<div>panel</div>', clear: '<b>clear</b>'};
out.dock = X.page('lucia', parts); out.owns = X.owns(); out.docked = X.docked();
lay = 'phone'; out.phone = X.page('lucia', parts); out.shown = [X.shown(null, [{id: A1}]), X.shown(P1, [{id: A1}, {id: P1}])];
b.apply({type: 'pin', id: A1, pinned: true}); out.corner = X.dots(P(A1), 'lucia', false);
lay = 'tablet'; out.tablet = [X.owns(), X.docked(), X.shown(null, [{id: A1}]), X.shown(A1, [{id: A1}])];
lay = 'desktop'; document.body.classList.contains = () => false; out.bare = [X.owns(), X.docked()];
lay = 'desktop'; ctx.host.bodyShape = w => ({html: '<section class="cl-sliders">' + w + '</section>', on: false}); out.tabs = (X.page('lucia', parts).match(/role="tab"/g) || []).length;
out.near = [W.nearest([{id: 1, colour: {rgb: 'rgb(0, 0, 0)'}}, {id: 2, colour: {rgb: '#ff0000'}}], {rgb: 'rgb(200, 30, 30)'})?.id,
  W.nearest([{id: 1, colour: {family: 'blue'}}, {id: 2, colour: {family: 'red'}}], {family: 'red'})?.id, W.nearest([{id: 9}], null)?.id, W.nearest([], null)];
out.moods = W.MOODS.map(m => m[0]);
X.dispose();
console.log(JSON.stringify(out));
''')

    def test_only_what_the_save_takes_is_offered(self):
        o = self.out
        self.assertEqual(o['colours'], ['000000d1', '000000d2', '000000d3'])
        self.assertEqual(o['one'], [], 'a garment in one colour has no swatches')
        self.assertEqual(o['refused'], 'refused')
        self.assertEqual(sorted(o['styles']), ['tank', 'vest'])

    def test_the_next_style_comes_in_the_nearest_colour(self):
        self.assertEqual(self.out['next'], ['000000d5'], 'navy to blue, not to lime')
        self.assertEqual(self.out['round'], ['000000d2'], 'and round again to the first')
        self.assertEqual(self.out['prev'], ['000000d5'])

    def test_marks_say_what_the_save_has(self):
        o = self.out
        self.assertEqual(o['own']['same'], True)
        self.assertEqual(o['mark']['same'], False)
        self.assertIn(o['mark']['id'], o['was'], 'the piece it took the place of can come back')
        self.assertIn('Changed', o['sub'])
        self.assertIn('data-wdx-wn="put-back"', o['tools'])

    def test_a_card_has_its_colours_styles_and_buttons(self):
        o = self.out
        self.assertEqual(o['order'], ['000000d1', '000000d7', '000000ee'], 'tops, bottoms, then what has no kind')
        self.assertEqual(o['dots'].count('data-wdx-wn="colour"'), 3)
        self.assertIn('data-wdx-b="pin"', o['dots'])
        self.assertEqual(o['open'], '', 'the open card has them in its panel')
        self.assertEqual(o['tools'].count('tabindex="0"'), 1, 'the swatches are one stop of the Tab key')
        self.assertIn('Style 1 of 2', o['tools'])
        for b in ('pin', 'fav-sel', 'hide', 'off'):
            self.assertIn(f'data-wdx-b="{b}"', o['acts'])
        self.assertIn('rgb(200 20 20)', o['dots'])

    def test_the_dock_and_the_phone_have_their_own_order(self):
        o = self.out
        self.assertTrue(o['docked'] and o['owns'])
        for name, order in {'dock': ('wdx-wn-tabs', 'wdx-wn-state', 'wdx-wn-roll', 'data-wdx-chips', '<div>panel', '<b>more'),
                            'phone': ('wdx-wn-tabs', 'data-wdx-chips', 'wdx-wn-tile', '<li>c</li>', '<section>det', 'wdx-wn-state', '<b>more', '<div>panel')}.items():
            at = [o[name].find(x) for x in order]
            self.assertNotIn(-1, at, (name, order))
            self.assertEqual(at, sorted(at), name)
        self.assertEqual(o['shown'], ['000000d1', '000000d7'], 'on a phone a piece is always open')
        self.assertIn('data-i="lock"', o['corner'])
        self.assertEqual(o['tablet'], [True, False, None, '000000d1'], 'a tablet has the phone\'s strip, and its sheet once a piece is picked')
        self.assertEqual(o['bare'], [False, False], 'without the dressing room the order is the builder\'s own')
        self.assertEqual(o['tabs'], 2, 'Body shape is there where the page has its sliders')

    def test_nearest_and_moods(self):
        self.assertEqual(self.out['near'], [2, 2, 9, None])
        self.assertEqual(self.out['moods'], ['calm', 'wild', 'colours'])


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Surprise(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = node(r'''
const L = await import(%s);
b.mount(el); await settle();
globalThis.cancelAnimationFrame ??= () => {}; globalThis.document ??= {body: {classList: {contains: () => true}}, addEventListener() {}, removeEventListener() {}, activeElement: null, getElementById: () => null};
// shoes, socks, underwear and a hat beside the tops and trousers of before
const S1 = id('e1'), SO = id('e2'), UN = id('e3'), HA = id('e4');
Object.assign(CAT, {[S1]: ['shoes', 'shoes', 'shoe', 'Shoe', 'Black', rgb(0, 0, 0)], [SO]: ['shoes', 'socks', 'sock', 'Socks', 'White', rgb(255, 255, 255)],
  [UN]: ['under', 'undies', 'brief', 'Briefs', 'White', rgb(255, 255, 255)], [HA]: ['hats', 'hat', 'cap', 'Cap', 'Red', rgb(200, 0, 0)]});
const FAM = {Red: 'red', Navy: 'blue', White: 'white', Lime: 'green', Blue: 'blue', Black: 'black'}, was = data.item;
data.item = (x, w) => { const i = was(x, w); return i && CAT[x] ? {...i, part: {shoes: 'feet', under: 'bottom', hats: 'hat'}[CAT[x][0]] || i.part, slot: {shoes: 'f0f0f0f0', under: 'f1f1f1f1', hats: HEAD}[CAT[x][0]] || i.slot,
  colour: {...i.colour, family: FAM[CAT[x][4]]}} : i; };
data.query = f => { const ids = Object.keys(CAT).filter(k => (!f.cat || CAT[k][0] === f.cat) && (!f.sub || CAT[k][1] === f.sub)); return {ids, total: ids.length}; };
OE.characters[0].owned.push(S1, SO, UN, HA); for (const x of [S1, SO, UN, HA]) OE.characters[0].shown[x] = [BASE];
ctx.builder = b; exp = false;
const looks = L.create(ctx), rnd = s => () => ((s = (s * 16807) %% 2147483647) / 2147483647), kinds = () => ids().map(x => CAT[x]?.[1] || '?');
b.apply({type: 'clear'}); b.apply({type: 'wear', id: P1}); b.apply({type: 'pin', id: P1, pinned: true}); b.apply({type: 'wear', id: A2});
out.rolls = {};
for (const mood of ['calm', 'wild', 'colours']) { out.rolls[mood] = []; for (let i = 1; i < 30; i++) { looks.randomise({mood, random: rnd(i * 7919)}); out.rolls[mood].push([kinds(), ids().includes(P1), P(P1)?.pinned, ids().map(x => CAT[x]?.[4])]); } }
// only the colours: the same models, another colour of each that has one
b.apply({type: 'clear'}); b.apply({type: 'wear', id: P1}); b.apply({type: 'wear', id: A2}); b.apply({type: 'wear', id: S1});
let n = store.history('lucia').undo.length; out.recolour = looks.randomise({mood: 'colours', random: rnd(5)}); out.recoloured = ids(); out.one = store.history('lucia').undo.length - n;
// a hat the engine refuses whatever it is worn with: it goes again in the roll's own step, and is known from then on
const w1 = {el: null, ic: () => '', esc: s => String(s), tt: k => k, item: data.item, part: () => '', wslot: () => null, clash: () => null, stateOf: p => p.state || BASE, gameState: () => BASE, status: b.status, badge: () => '',
  diff: b.diff, apply: b.apply, undo: b.undo, render() {}, isFav: () => false, canFav: () => true, who: () => 'lucia', now: w => store.outfit(w || 'lucia')};
let click = null;
const root = {addEventListener: (k, f) => { if (k === 'click') click = f; }, removeEventListener() {}, contains: () => true, closest: () => null, querySelector: () => null, classList: {add() {}, remove() {}}};
ctx.layout = () => 'desktop'; const X = W.create(ctx, {...w1, el: root});
ctx.looks = {randomise: () => b.apply({type: 'load', outfit: {pieces: [{id: P1}, {id: B1}, {id: S1}, {id: HA}]}})};
const real = host.api; host.api = async (p2, body) => { const r = await real(p2, body); for (const s of Object.values(r?.pieces?.lucia || {})) if (s[HA]) s[HA] = ['unverified_garment']; return r; };
n = store.history('lucia').undo.length; out.before = b.status(HA, 'lucia');
click({target: {closest: () => ({dataset: {wdxWn: 'roll', wdxMood: 'wild'}, disabled: false})}});
out.on = ids().includes(HA); await b.check('lucia'); await settle(); out.mended = ids(); out.mendSteps = store.history('lucia').undo.length - n; out.known = b.status(HA, 'lucia');
b.undo(); out.undoRoll = ids().includes(B1);
b.redo(); out.noAmend = [store.amend({who: 'lucia', pieces: []}, {who: 'lucia'})]; b.undo(); out.noAmend.push(store.amend({who: 'lucia', pieces: []}, {who: 'lucia'}));
X.dispose(); looks.dispose?.();
console.log(JSON.stringify(out)); process.exit(0);
''' % json.dumps((WD / 'looks.js').as_uri()))

    def test_every_mood_keeps_the_locked_piece_and_dresses_whole(self):
        for mood, rolls in self.out['rolls'].items():
            self.assertEqual(len(rolls), 29)
            for kinds, there, pinned, _ in rolls:
                self.assertTrue(there and pinned, (mood, kinds))
                self.assertNotIn('undies', kinds)
                self.assertNotIn('socks', kinds)
                self.assertIn('tank', kinds, 'a top')
        self.assertTrue(any('hat' in k for k, *_ in self.out['rolls']['wild']))

    def test_calm_is_quiet_and_wild_is_not(self):
        tops = {m: {next(c for c, k in zip(r[3], r[0]) if k == 'tank') for r in rolls} for m, rolls in self.out['rolls'].items()}
        self.assertGreaterEqual(len(tops['wild']), 4, tops)
        self.assertGreater(len(set(tops['colours'])), 1, tops)

    def test_only_colours_keeps_the_clothes(self):
        o = self.out
        self.assertTrue(o['recolour'])
        self.assertEqual(o['one'], 1)
        self.assertEqual(o['recoloured'][0], '000000d7')
        self.assertIn(o['recoloured'][1], ('000000d1', '000000d3'), 'another colour of the same tank')
        self.assertEqual(o['recoloured'][2], '000000e1')

    def test_a_roll_puts_itself_right(self):
        o = self.out
        self.assertNotEqual(o['before'], 'refused')
        self.assertTrue(o['on'])
        self.assertEqual(sorted(o['mended']), ['000000d4', '000000d7', '000000e1'], 'the hat went, the clothes stayed')
        self.assertEqual(o['mendSteps'], 1, 'one undo step')
        self.assertEqual(o['known'], 'refused')
        self.assertFalse(o['undoRoll'])
        self.assertEqual(o['noAmend'], [True, False], 'with something to redo nothing is put right')


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Wrap(unittest.TestCase):
    """Clothes over a body of another shape (ui/wardrobe/worn-wrap.js), on a made-up body: a pipe whose middle hangs on a
    bone of its own, in a sleeve that hangs on the root alone and, further out, a wide one."""
    @classmethod
    def setUpClass(cls):
        cls.out = Wrap.run_it(r"""
const pipe = (r, by) => { const q = [], n = [], si = [], sw = []; for (let y = 0; y <= 40; y++) for (let a = 0; a < 48; a++) { const t = a / 48 * 2 * Math.PI, h = y / 100, m = by ? Math.max(0, 1 - Math.abs(h - 0.2) / 0.1) : 0;
  q.push(r * Math.cos(t), h, r * Math.sin(t)); n.push(Math.cos(t), 0, Math.sin(t)); si.push(0, 1, 0, 0); sw.push(1 - m, m, 0, 0); }
  return {p: Float32Array.from(q), q: Float32Array.from(q), n: Float32Array.from(n), si: Uint16Array.from(si), sw: Float32Array.from(sw)}; };
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], turned = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0.3, 0.1, 0, 1];
const times = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const grow = k => { const m = I.slice(); m[0] = m[10] = k; return m; }, bones = (root, k) => Float32Array.from([...root, ...times(root, grow(k))]);
const skin = pipe(0.10, true), body = {...W.cells(skin.q), n: skin.n};
const put = (g, B) => W.moves(g, new Float32Array(32), B);                         // where the points are, with bones as in B
const wide = (at, root, lo, hi) => { let least = Infinity, most = 0; for (let i = 0; i < at.length; i += 3) { let [x, y, z] = [at[i], at[i + 1], at[i + 2]]; if (root === turned) { x -= 0.3; y -= 0.1; [x, y] = [y, -x]; } if (y < lo || y > hi) continue; const r = Math.hypot(x, z); least = Math.min(least, r); most = Math.max(most, r); } return [least, most]; };
const look = (r, k, root = I) => { const g = pipe(r, false), near = W.nearSkin(body, g.q), A = bones(root, 1), B = bones(root, k), out = new Float32Array(g.p.length), any = W.laid(g, near, {way: W.moves(skin, A, B)}, A, B, null, out);
  const at = put({...g, q: out}, B); return {any, mid: wide(at, root, 0.195, 0.205), end: wide(at, root, 0, 0.05), skin: wide(put(skin, B), root, 0.195, 0.205), same: out.every((v, i) => v === g.p[i])}; };
const rest = new Map([['BM_L_Breast', [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]].map(v => ({toArray: () => v}))], ['SKEL_Spine0', [[0, 1, 0], [0, 0, 0, 1], [1, 1, 1]].map(v => ({toArray: () => v}))]]);
const s = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const small = {bones: {BM_L_Breast: {t: [0.03, 0, 0], r: s(0.4), s: [1.5, 1, 0.8]}}}, big = {bones: {BM_L_Breast: {t: [0.12, 0, 0], r: s(1.4).map(v => -v), s: [3.7, 1, 0.1]}, SKEL_Spine0: {t: [0, 1.05, 0]}, Nobody: {s: [9, 9, 9]}}};
// a sheet of skin, 30 by 20 cm, a point a centimetre, and a cloth 5 mm over the left 20 cm of it, with a small hole in the middle (a fold)
const sheet = (wide, z, hole, from = 0, face = 1) => { const q = [], n = [], ix = []; for (let y = 0; y < 21; y++) for (let x = 0; x < wide; x++) { q.push((x + from) / 100, y / 100, z); n.push(0, 0, face); const a = y * wide + x; if (x < wide - 1 && y < 20 && !hole?.(x, y)) ix.push(a, a + 1, a + wide + 1, a, a + wide + 1, a + wide); }
  return {q: Float32Array.from(q), n: Float32Array.from(n), l: null, index: Uint32Array.from(ix)}; };
const run = g => { let x; do x = g.next(); while (!x.done); return x.value; }, under = sheet(31, 0), over = sheet(21, 0.005, (x, y) => x >= 8 && x < 10 && y >= 8 && y < 10), flat = {...W.cells(under.q), n: under.n, l: null};
const loose = run(W.covers(flat, over)), well = run(W.covers({...flat, index: under.index}, over)), at = (x, y) => y * 31 + x, marks = (move, face = [0, 0, 1]) => { const q = under.q.slice(), out = new Uint8Array(under.q.length / 3); move(q); const many = W.comesOut(well, over.q, q, over.index, out, (i, f) => { f[0] = face[0]; f[1] = face[1]; f[2] = face[2]; }); return {many, one: out[at(5, 10)], other: out[at(12, 10)], edge: out[at(19, 10)]}; };
const lift = (z, x = 0) => q => { const i = at(5, 10) * 3; q[i] += x; q[i + 2] += z; };
const sheets = {all: loose.s.length, rim: [...loose.s].some(i => i % 31 === 19), well: well.s.length, last: Math.max(...[...well.s].map(i => i % 31)), fold: [...well.s].includes(at(8, 9)) || [...well.s].includes(at(7, 9)), deep: +Math.max(...well.d).toFixed(4), side: [...new Set(well.side)],
  still: marks(() => {}), out: marks(lift(0.009)), just: marks(lift(0.0055)), slid: marks(lift(0.002, 0.05)), lost: marks(lift(0.03, 0.05)), beside: marks(lift(0, 0.3)),
  gap: [5, 13].map(x0 => { const out = new Uint8Array(31 * 21); for (const i of well.s) out[i] = 1; for (let y = 9; y < 12; y++) for (let x = x0; x < x0 + 4; x++) out[at(x, y)] = 3; W.islands(out, well.edge, under.index, Uint32Array.from(out.keys())); return [out[at(x0, 10)], out[at(x0 + 3, 11)], out[at(10, 15)]]; })};
// two sheets as one piece; a window of nine by nine centimetres in the cloth, bare or with more cloth ten centimetres before it; the same skin
// cut in two across a narrower window (the picture's seam); and skin that stands far out of its cloth, with cloth before it that faces as it does or not
const join = (a, b) => { const more = a.q.length / 3, put = k => Float32Array.from([...a[k], ...b[k]]); return {q: put('q'), n: put('n'), l: null, index: Uint32Array.from([...a.index, ...[...b.index].map(i => i + more)])}; };
const window9 = sheet(21, 0.005, (x, y) => x >= 6 && x < 15 && y >= 6 && y < 15), wells = (skin, piece) => { const w = run(W.covers(skin, piece)); return [...w.s].includes(at(4, 10)); }, whole = {...flat, index: under.index};
const cut = join(sheet(11, 0), sheet(21, 0, null, 10)), slit = sheet(21, 0.005, (x, y) => x >= 6 && x < 15 && y >= 4 && y < 14), halves = one => { const w = run(W.covers({...W.cells(cut.q), n: cut.n, l: null, index: cut.index, one}, slit)); return [...w.s].includes(10 * 11 + 4); };
const far = face => { const piece = join(over, sheet(21, 0.1, null, 0, face)), w = run(W.covers(whole, piece)), q = under.q.slice(), out = new Uint8Array(q.length / 3), i = at(5, 10); q[i * 3 + 2] = 0.045; q[i * 3] += 0.02; W.comesOut(w, piece.q, q, piece.index, out, (i, f) => { f[0] = f[1] = 0; f[2] = 1; }); return out[i]; };
// the cloth stands four centimetres further to the left, or as it did: the skin under its rim that has nothing before it now, and the rest of it
const rims = (by, up = 0) => { const q = over.q.slice(), out = new Uint8Array(under.q.length / 3); for (let i = 0; i < q.length; i += 3) { q[i] -= by; q[i + 2] += up; } W.comesOut(well.rim, q, under.q, over.index, out, (i, f) => { f[0] = f[1] = 0; f[2] = 1; }, true); return [out[at(20, 10)], out[at(18, 10)], out[at(17, 10)], out[at(5, 10)], out[at(25, 10)]]; };
Object.assign(sheets, {rims: [rims(0), rims(0.025), rims(0, 0.01), rims(0.025, 0.01)], window: [wells(whole, window9), wells(whole, join(window9, sheet(21, 0.1)))], seam: [halves(null), halves(W.twins(cut).at)], hangs: [far(1), far(-1)]});
console.log(JSON.stringify({sheets, grown: look(0.105, 1.4), turned: look(0.105, 1.4, turned), shrunk: look(0.105, 0.5), wide: look(0.17, 1.4), far: look(0.26, 1.4), plain: look(0.105, 1), small: W.sane(small, rest), big: W.sane(big, rest), was: big}));
""")

    @staticmethod
    def run_it(body):
        r = nodescript.run([NODE, '--input-type=module', '-e', 'const W = await import(%s);\n' % json.dumps((WD / 'worn-wrap.js').as_uri()) + body], capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise AssertionError(r.stderr)
        return json.loads(r.stdout.strip().splitlines()[-1])

    def test_the_skin_never_comes_through(self):
        for k in ('grown', 'turned'):
            x = self.out[k]
            self.assertTrue(x['any'])
            self.assertAlmostEqual(x['skin'][1], 0.14, 3)
            self.assertGreater(x['mid'][0], x['skin'][1])                      # the sleeve hangs on the root alone and lies over it all the same
            self.assertLess(x['mid'][1], x['skin'][1] + 0.012)                 # and close to it
            self.assertAlmostEqual(x['end'][0], 0.105, 3)                      # where the body is as it was, so is the cloth

    def test_cloth_does_not_shrink_with_the_body(self):
        x = self.out['shrunk']
        self.assertAlmostEqual(x['skin'][0], 0.05, 3)
        self.assertGreater(x['mid'][0], 0.084)                                 # two centimetres at the most
        self.assertLess(x['mid'][0], 0.1)

    def test_wide_cloth_keeps_its_fall(self):
        self.assertGreater(self.out['wide']['mid'][0], 0.17)
        self.assertLess(self.out['wide']['mid'][0], 0.2)
        self.assertTrue(self.out['far']['same'])

    def test_a_plain_body_leaves_every_point_alone(self):
        self.assertFalse(self.out['plain']['any'])
        self.assertTrue(self.out['plain']['same'])

    def test_on_the_stage(self):
        """createWrap() on a figure of three.js: the piece gets points of its own for a shape and its own ones back, a shape
        it had comes from what was worked out, and skin that comes out of it as the body stands is marked (viewer3d.js cull())."""
        r = Wrap.run_it(r"""
const THREE = await import(%s), P = (x, y, z) => new THREE.Vector3(x, y, z);
const bone = (name, y) => { const b = new THREE.Bone(); b.name = name; b.position.y = y; return b; }, root = new THREE.Object3D(), hip = bone('SKEL_Spine0', 0), belly = bone('BM_Belly', 0.3), names = [hip, belly];
root.add(hip); hip.add(belly); root.updateMatrixWorld(true);
const pipe = (r, by, high) => { const q = [], n = [], si = [], sw = [], ix = [], R = 48; for (let y = 0; y <= high; y++) for (let a = 0; a < R; a++) { const t = a / R * 2 * Math.PI, m = by ? Math.max(0, 1 - Math.abs(y / 100 - 0.3) / 0.12) : 0;
    q.push(r * Math.cos(t), y / 100, r * Math.sin(t)); n.push(Math.cos(t), 0, Math.sin(t)); si.push(0, 1, 0, 0); sw.push(1 - m, m, 0, 0); if (y < high) { const i = y * R + a, j = y * R + (a + 1) %% R; ix.push(i, i + R, j, j, i + R, j + R); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(ix);
  const o = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()); o.bind(new THREE.Skeleton(names), new THREE.Matrix4()); return o; };
const skin = pipe(0.10, true, 60), shirt = pipe(0.106, false, 45), top = new THREE.Object3D(); top.add(shirt); root.add(skin, top);
const rest = new Map(names.map(b => [b.name, [b.position.clone(), b.quaternion.clone(), b.scale.clone()]]));
const view = {culls: 0, cull() { this.culls++; }, slots: new Map([['top', {root: top, bound: true}]]), base: {root, rest, bones: new Map(names.map(b => [b.name, b])), pose: null, stance: null, heel: 0},
  setPose(p) { this.base.pose = p; for (const [n, [t, q, s]] of rest) { const b = this.base.bones.get(n); b.position.copy(t); b.quaternion.copy(q); b.scale.copy(s); for (const x of [p, this.base.stance]) { const y = x?.bones?.[n]; if (y?.t) b.position.fromArray(y.t); if (y?.s) b.scale.fromArray(y.s); } } root.updateMatrixWorld(true); }};
const own = shirt.geometry.getAttribute('position'), light = skin.geometry.getAttribute('normal'), at = (o, a, y) => { const v = P().fromBufferAttribute(o.geometry.getAttribute('position'), y * 48 + a); o.applyBoneTransform(y * 48 + a, v); return +Math.hypot(v.x, v.z).toFixed(4); };
const w = W.createWrap(THREE, view), big = {bones: {BM_Belly: {s: [1.4, 1, 1.4]}}}, said = {};
said.laid = w.lay(big, 'big'); said.mid = [at(skin, 0, 30), at(shirt, 0, 30), at(shirt, 0, 5)]; said.own = [shirt.geometry.getAttribute('position') === own, shirt.geometry.userData.sgFlat === own, skin.geometry.getAttribute('normal') === light, !!skin.userData.sgOut, view.culls];
const mine = shirt.geometry.getAttribute('position');
said.again = w.lay({bones: {BM_Belly: {s: [1.4, 1, 1.4]}}}, 'big');
w.lay({bones: {BM_Belly: {s: [1.2, 1, 1.2]}}}, 'less'); said.less = at(shirt, 0, 30);
// it leans to one side: the shirt hangs on the root alone and stays
view.base.stance = {bones: {BM_Belly: {t: [0.025, 0.3, 0]}}}; w.lay(big, 'big', true); said.moving = !!skin.userData.sgOut;
w.lay(big, 'big'); const m = skin.userData.sgOut; said.marks = [m?.[30 * 48], m?.[30 * 48 + 24], m?.[2 * 48], m?.[43 * 48], m?.[50 * 48], view.culls];
shirt.material.transparent = true; w.lay(big, 'big'); said.sheer = !!skin.userData.sgOut; shirt.material.transparent = false; w.lay(big, 'big'); said.back = !!skin.userData.sgOut;
const q = w.way(Float32Array.of(0.1, 0.3, 0, 0.1, 0.02, 0)); said.way = [...q.way].map(x => +x.toFixed(3));
w.lay(null); said.plain = [shirt.geometry.getAttribute('position') === own, skin.geometry.getAttribute('normal') === light, 'sgFlat' in shirt.geometry.userData, !!skin.userData.sgOut, view.base.pose];
console.log(JSON.stringify(said));
""" % json.dumps((WD.parent / 'vendor' / 'three' / 'build' / 'three.module.min.js').as_uri()))
        self.assertEqual(r['laid'], 2)                                                                # the shirt, and the light on the body
        self.assertAlmostEqual(r['mid'][0], 0.14, 3)
        self.assertGreater(r['mid'][1], 0.141)
        self.assertAlmostEqual(r['mid'][2], 0.106, 3)
        self.assertEqual(r['own'], [False, True, False, False, 0])                                    # its own points are kept beside; nothing comes out
        self.assertEqual(r['again'], 0)
        self.assertTrue(0.12 < r['less'] < r['mid'][1])
        self.assertFalse(r['moving'])                                                                 # (while a slider moves nothing is marked)
        self.assertEqual(r['marks'], [2, 1, 1, 8, 0, 1])                                              # out of it on the one side, under it on the other and below; left alone under its rim and where it is bare
        self.assertEqual((r['sheer'], r['back']), (False, True))                                      # one sees through it: the skin stays
        self.assertAlmostEqual(r['way'][0], 0.04, 2)
        self.assertEqual(r['way'][3:], [0, 0, 0])
        self.assertEqual(r['plain'], [True, True, False, False, None])

    def test_which_skin_lies_well_under_a_piece(self):
        """What the files have under a piece, less what lies within four centimetres of where the piece ends (a collar, a hem):
        there the edge stands somewhere else on another body. A hole as small as a fold is no end."""
        x = self.out['sheets']
        self.assertTrue(x['rim'] and x['all'] > 400)
        self.assertEqual((x['last'], x['fold'], x['deep'], x['side']), (16, True, 0.005, [1]))

    def test_an_opening_is_where_one_looks_out(self):
        """A window in a piece is an end of it; with more cloth before it, it is a fold. A window counts as one, however the
        skin's picture cuts it up."""
        x = self.out['sheets']
        self.assertEqual(x['window'], [False, True])
        self.assertEqual(x['seam'], [True, False])

    def test_skin_that_comes_out_of_a_piece(self):
        x = self.out['sheets']
        self.assertEqual(x['still'], {'many': 0, 'one': 1, 'other': 1, 'edge': 0})                    # it lies under the piece
        self.assertEqual((x['out']['one'], x['out']['other'], x['out']['many']), (2, 1, 1))           # four millimetres above it
        self.assertEqual(x['just']['one'], 2)
        self.assertEqual(x['slid']['one'], 1)                                                         # slid along under it: another bit of the piece lies before it
        self.assertEqual((x['lost']['one'], x['beside']['one']), (2, 3))                              # slid along and out of it; no cloth near any more
        self.assertEqual(x['hangs'], [1, 3])                                                          # a loose front before it; the near side of a sleeve

    def test_a_jacket_that_stands_wider_open(self):
        """Skin without cloth near it is a fold where the piece goes all round it, and bare skin where that goes on to the piece's end."""
        self.assertEqual(self.out['sheets']['gap'], [[2, 2, 1], [4, 4, 1]])

    def test_skin_that_stands_free_of_a_rim(self):
        """The game's masks take the skin under a piece's rim for covered. Where the rim stands somewhere else on this body and
        nothing lies before that skin, or only further than a centimetre off, it is marked as free (4), the rest of what lies
        under the rim is not (8)."""
        self.assertEqual(self.out['sheets']['rims'], [[8, 8, 8, 0, 0], [4, 4, 8, 0, 0], [4, 4, 4, 0, 0], [4, 4, 4, 0, 0]])

    def test_a_shape_stays_a_body(self):
        self.assertEqual(self.out['small'], {'bones': {'BM_L_Breast': {'t': [0.03, 0, 0], 'r': [0.19866933079506122, 0, 0, 0.9800665778412416], 's': [1.5, 1, 0.8]}}})
        b = self.out['big']['bones']['BM_L_Breast']
        self.assertAlmostEqual(b['t'][0], 0.05)
        self.assertEqual(b['s'], [1.8, 1, 0.6])
        self.assertAlmostEqual(b['r'][0], 0.29552, 4)                          # sin(0.3): 0.6 radians, the same way round
        self.assertAlmostEqual(b['r'][3], 0.95534, 4)
        self.assertEqual(self.out['big']['bones']['SKEL_Spine0'], {'t': [0, 1.05, 0]})
        self.assertEqual(self.out['big']['bones']['Nobody'], self.out['was']['bones']['Nobody'])


class Files(unittest.TestCase):
    def test_module_rules(self):
        self.assertTrue(WORN.startswith('// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3'))
        self.assertNotIn(EM, WORN + CSS)
        self.assertNotRegex(WORN, r'^\s*import\s', 'no static import')
        self.assertNotRegex(WORN, r'\son\w+="', 'no inline handler')
        self.assertNotRegex(CSS, r'(?<!-)\b(?:left|right)\s*:', 'logical properties only')
        self.assertNotIn('indexedDB', WORN)
        self.assertNotIn('localStorage', WORN)

    def test_body_shape_is_the_pages_own(self):
        self.assertIn('bodyShape: who => nw3Body(who)', APP)
        body = APP[APP.index('  function nw3Body(who)'):APP.index('  function nw3Host()')]
        self.assertIn('clSliders(s, who, R, c, pick, on || !!pick, true)', body, 'the same card')
        self.assertIn('bodyLive: who => { const x = ndBody(file(), who); return x && {...x, parts: b3dRegions(who)}; }', APP, 'and the same amounts')
        self.assertNotIn('draftOf(s.file).charLooks =', body, 'nothing is written here')
        self.assertNotRegex(WORN, r'charLooks|draftOf|/api/', 'no second writer')

    def test_every_word_has_all_languages(self):
        langs = {f.stem: json.loads(f.read_text('utf-8')) for f in sorted((ROOT / 'ui' / 'i18n').glob('*.json'))}
        code = re.compile(r'[=;\\]|\?\?|\.replace|\n')
        words = {s for s in re.findall(r"'([A-Z][^'<>${}\n]*)'", WORN)} | {s.strip() for s in re.findall(r'>([^<>${}`]*[A-Za-z]{2}[^<>${}`]*)<', WORN)} \
            | set(re.findall(r'(?:title|aria-label)="([^"$]+)"', WORN)) | {'Style {0} of {1}', '{0} changed'}
        words = {w for w in words if w and not code.search(w) and w not in ('ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape')}
        self.assertGreater(len(words), 25)
        self.assertEqual(len(langs), 15)
        for w in sorted(words):
            for c, d in langs.items():
                with self.subTest(code=c, text=w[:40]):
                    self.assertTrue(d.get(w), 'missing')


if __name__ == '__main__':
    unittest.main()

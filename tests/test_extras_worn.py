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
const look = (r, k, root = I) => { const g = pipe(r, false), near = W.nearSkin(body, g.q), A = bones(root, 1), B = bones(root, k), out = new Float32Array(g.p.length), any = W.laid(g, near, W.moves(skin, A, B), A, B, null, out);
  const at = put({...g, q: out}, B); return {any, mid: wide(at, root, 0.195, 0.205), end: wide(at, root, 0, 0.05), skin: wide(put(skin, B), root, 0.195, 0.205), same: out.every((v, i) => v === g.p[i])}; };
const rest = new Map([['BM_L_Breast', [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]].map(v => ({toArray: () => v}))], ['SKEL_Spine0', [[0, 1, 0], [0, 0, 0, 1], [1, 1, 1]].map(v => ({toArray: () => v}))]]);
const s = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const small = {bones: {BM_L_Breast: {t: [0.03, 0, 0], r: s(0.4), s: [1.5, 1, 0.8]}}}, big = {bones: {BM_L_Breast: {t: [0.12, 0, 0], r: s(1.4).map(v => -v), s: [3.7, 1, 0.1]}, SKEL_Spine0: {t: [0, 1.05, 0]}, Nobody: {s: [9, 9, 9]}}};
console.log(JSON.stringify({grown: look(0.105, 1.4), turned: look(0.105, 1.4, turned), shrunk: look(0.105, 0.5), wide: look(0.17, 1.4), far: look(0.26, 1.4), plain: look(0.105, 1), small: W.sane(small, rest), big: W.sane(big, rest), was: big}));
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
        self.assertIn('b3dRegions(who)', body, 'and the same amounts')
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

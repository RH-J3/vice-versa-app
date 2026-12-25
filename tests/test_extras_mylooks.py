# Vice Versa - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""My looks as a wall of picture cards (ui/wardrobe/looks.js), in Node with the real bus, store and builder: two looks saved
together are one card, hearts come first, a look goes on whole or only its outfit or only its hair and face (what is locked
stays on, one undo step), a card is deleted with its heart and comes back with it, looks saved before keep working, and the
file My looks are shared in holds what a look holds and nothing else and is read strictly."""
import json
import re
import shutil
import tempfile
import unittest
from pathlib import Path
import nodescript  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
WD = ROOT / 'ui' / 'wardrobe'
NODE = shutil.which('node')

HARNESS = r'''
const W = %s;
const B = await import(W + 'bus.js'), S = await import(W + 'store.js'), Bu = await import(W + 'builder.js'), L = await import(W + 'looks.js');
const mem = new Map(), local = {getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k)};
const id = n => n.toString(16).padStart(8, '0');
const KIND = {1: ['tops', ''], 2: ['bottoms', ''], 3: ['shoes', ''], 4: ['hair', 'hair'], 5: ['hair', 'beard'], 6: ['other', 'nails'], 7: ['tops', ''], 8: ['bottoms', ''], 9: ['hair', 'hair'], 10: ['jewellery', 'watch']};
const item = n => (KIND[n] ? {id: id(n), name: 'Piece ' + n, cat: KIND[n][0], sub: KIND[n][1], slot: null, part: '', colours: [id(n)], colour: {name: '', family: null}, fits: 'own', owned: true, states: [], m3d: null, thumb: null} : null);
function make(more = {}) {
  const toasts = [], bus = B.create(), store = S.create({bus, session: null, initial: {who: 'lucia', file: ''}});
  bus.on('toast', d => toasts.push(d.text));
  const data = {query: () => ({ids: [], total: 0, counts: {}}), item: x => item(parseInt(x, 16)), thumb: () => null, names: async () => ({}), storyLooks: async () => [], saveOutfits: async () => []};
  const ctx = {...more, bus, store, data, host: {file: () => '', experimental: () => true, who: () => store.get().who, api: async () => { throw new Error('no'); }, outfitEditor: async () => null}, local,
    t: (s, ...a) => String(s).replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m), esc: s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), prefs: {get: (k, d) => d, set() {}}, setWho: async w => { store.set({who: w}); bus.emit('char:change', {who: w}); }};
  ctx.builder = Bu.create(ctx); ctx.builder.mount(null);
  ctx.looks = L.create(ctx); ctx.looks.mount(null);
  return {...ctx, toasts, on: w => store.outfit(w || 'lucia').pieces.map(p => parseInt(p.id, 16))};
}
const wear = (c, who, ns, pin = []) => c.builder.apply({type: 'load', who, outfit: {who, pieces: ns.map(n => ({id: id(n), state: null, pinned: pin.includes(n)}))}});
const out = {};
'''


@unittest.skipUnless(NODE, 'Node.js is not installed')
class MyLooks(unittest.TestCase):
    def run_js(self, body):
        with tempfile.TemporaryDirectory():
            r = nodescript.run([NODE, '--input-type=module', '-e', HARNESS % json.dumps(WD.as_uri() + '/') + body + '\nconsole.log(JSON.stringify(out));'], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        return json.loads(r.stdout.strip().splitlines()[-1])

    def test_cards(self):
        out = self.run_js(r'''
const c = make();
wear(c, 'lucia', [1, 2, 3, 4]);
await c.looks.saveCard('One');
await c.looks.saveCard('Alone', {both: true});                       // Jason has nothing on: Lucia's alone, and it says so
out.said = c.toasts.at(-1);
wear(c, 'jason', [7, 8]);
await c.looks.saveCard('Partners', {both: true, tags: ['night', 'nope']});
let cards = c.looks.cards();
out.cards = cards.map(x => [x.looks[0].name, x.looks.map(l => l.who), x.fav]);
out.pair = cards[0].looks[0].pair === cards[0].looks[1].pair && !!cards[0].looks[0].pair;
out.tags = cards[0].looks.map(l => l.tags);
const one = cards.find(x => x.looks[0].name === 'One');
c.looks.favourite('look', one.looks[0], true);
out.first = c.looks.cards()[0].looks[0].name;
// deleted with its heart, and back again with it
c.looks.removeCard([one.id]);
out.gone = [c.looks.cards().length, c.looks.isFavourite('look', one.id)];
c.looks.restoreRemoved();
out.back = [c.looks.cards().length, c.looks.isFavourite('look', one.id), c.looks.cards()[0].looks[0].name];
// both looks of a pair go and come back
const p = c.looks.cards().find(x => x.looks.length === 2);
c.looks.removeCard(p.looks.map(l => l.id));
out.left = c.looks.cards().map(x => x.looks[0].name);
c.looks.restoreRemoved();
out.again = c.looks.cards().filter(x => x.looks.length === 2).length;
// both people are dressed by one press
wear(c, 'lucia', [1]); wear(c, 'jason', [8]);
await c.looks.wearCard(p.looks);
out.both = [c.on('lucia'), c.on('jason')]; out.bothSaid = c.toasts.at(-1);
''')
        self.assertEqual(out['said'], 'Jason has nothing on yet, so only Lucia’s look was saved.')
        self.assertEqual(out['cards'], [['Partners', ['lucia', 'jason'], False], ['Alone', ['lucia'], False], ['One', ['lucia'], False]])
        self.assertTrue(out['pair'])
        self.assertEqual(out['tags'], [['night'], ['night']])
        self.assertEqual(out['first'], 'One')
        self.assertEqual(out['gone'], [2, False])
        self.assertEqual(out['back'], [3, True, 'One'])
        self.assertEqual(out['left'], ['One', 'Alone'])
        self.assertEqual(out['again'], 1)
        self.assertEqual(out['both'], [[1, 2, 3, 4], [7, 8]])
        self.assertEqual(out['bothSaid'], 'Lucia and Jason are both dressed.')

    def test_parts(self):
        out = self.run_js(r'''
const c = make();
wear(c, 'lucia', [1, 2, 3, 4, 6]);
await c.looks.saveCard('Whole');
const l = c.looks.cards()[0].looks;
wear(c, 'lucia', [7, 8, 9, 5]);
await c.looks.wearCard(l, 'outfit');
out.outfit = c.on().sort((a, b) => a - b); out.saidOutfit = c.toasts.at(-1);
c.store.undo('lucia');
out.undo = c.on();
await c.looks.wearCard(l, 'face');
out.face = c.on().sort((a, b) => a - b); out.saidFace = c.toasts.at(-1);
// what is locked stays on
wear(c, 'lucia', [7, 8, 9, 10], [10]);
await c.looks.wearCard(l, 'outfit');
out.locked = c.on().sort((a, b) => a - b);
await c.looks.wearCard(l);
out.whole = c.on().sort((a, b) => a - b);
// the same again changes nothing, and says so
await c.looks.wearCard(l, 'outfit');
out.same = c.toasts.at(-1);
// Jason's look while Lucia is on the stage: he is dressed and shown
wear(c, 'jason', [7, 8]);
await c.setWho('jason'); await c.looks.saveCard('His'); await c.setWho('lucia'); wear(c, 'jason', [1]);
await c.looks.wearCard(c.looks.cards().find(x => x.looks[0].who === 'jason').looks);
out.his = [c.store.get().who, c.on('jason')];
''')
        self.assertEqual(out['outfit'], [1, 2, 3, 5, 9])
        self.assertEqual(out['saidOutfit'], 'Only the outfit is on. Hair and face stayed as they were.')
        self.assertEqual(out['undo'], [7, 8, 9, 5])
        self.assertEqual(out['face'], [4, 6, 7, 8])
        self.assertEqual(out['saidFace'], 'Only the hair and face are on. The clothes stayed as they were.')
        self.assertEqual(out['locked'], [1, 2, 3, 9, 10])
        self.assertEqual(out['whole'], [1, 2, 3, 4, 6, 10])
        self.assertEqual(out['same'], 'That’s what is on already.')
        self.assertEqual(out['his'], ['jason', [7, 8]])

    def test_file(self):
        out = self.run_js(r'''
const c = make();
wear(c, 'lucia', [1, 2, 3, 4]); wear(c, 'jason', [7, 8]);
await c.looks.saveCard('Partners', {both: true}); wear(c, 'lucia', [1, 2]); await c.looks.saveCard('<b>Name</b>');
const mine = JSON.parse(mem.get('sg-wdx-looks')).looks, text = L.looksText(mine.map(l => L.toLook(l, 'mine', l.who)));
out.keys = [...new Set(JSON.parse(text).looks.flatMap(l => Object.keys(l)))].sort();
out.head = [JSON.parse(text).type, JSON.parse(text).v];
out.here = await c.looks.addLooks(text);                              // all of them are here already
out.count = c.looks.cards().length;
mem.clear();
out.added = await c.looks.addLooks(text);
out.names = c.looks.cards().map(x => [x.looks[0].name, x.looks.length]);
out.html = (await c.looks.wallHtml()).html.includes('<b>Name</b>');
// what makes no sense isn't taken, and says so once
const bad = ['', 'no', '[]', '{}', '{"type":"vice-versa-looks","v":2,"looks":[]}', '{"type":"other","v":1,"looks":[]}', JSON.stringify({type: 'vice-versa-looks', v: 1, looks: 'x'}), 'x'.repeat(L.LOOKS_FILE.max + 1)];
out.bad = []; for (const b of bad) out.bad.push(await c.looks.addLooks(b));
out.badSaid = c.toasts.at(-1);
const look = o => ({who: 'lucia', name: 'x', pieces: [[id(1)], [id(2)]], ...o});
const file = looks => JSON.stringify({type: 'vice-versa-looks', v: 1, looks});
out.strict = L.readLooks(file([look({who: 'someone'}), look({pieces: []}), look({pieces: [['zz']]}), look({pieces: [[id(1), 'nope']]}), look({pieces: Array.from({length: 61}, () => [id(1)])}), null, 5,
  look({name: 'a\u0000b\n  c' + 'x'.repeat(90), tags: ['night', 'evil'], thumb: {url: 'https://example.com/x.png'}, pair: '../x', id: 'mine:mine'})]));
mem.clear();
out.unknown = await c.looks.addLooks(file([look({pieces: [[id(1)], [id(200)], [id(201)]]}), look({pieces: [[id(300)], [id(301)]]})]));
out.unknownSaid = c.toasts.at(-1);
out.left = c.looks.cards()[0].looks[0].outfit.pieces.map(p => p.id);
mem.clear();
out.full = await c.looks.addLooks(file(Array.from({length: 200}, (_, i) => look({name: 'n' + i, pieces: [[id(1), id(i + 1)]]}))));
out.over = await c.looks.addLooks(file([look({name: 'one more', pieces: [[id(3)]]})]));
''')
        self.assertEqual(out['keys'], ['name', 'pair', 'pieces', 'who'])                  # no picture, no date, nothing of the save
        self.assertEqual(out['head'], ['vice-versa-looks', 1])
        self.assertEqual(out['here'], {'added': 0, 'already': 3, 'unknown': 0, 'full': False})
        self.assertEqual(out['count'], 2)
        self.assertEqual(out['added'], {'added': 3, 'already': 0, 'unknown': 0, 'full': False})
        self.assertEqual(out['names'], [['<b>Name</b>', 1], ['Partners', 2]])
        self.assertFalse(out['html'], 'a name is text, never HTML')
        self.assertEqual(out['bad'], [None] * 8)
        self.assertEqual(out['badSaid'], 'That isn’t a looks file from Vice Versa.')
        self.assertEqual(len(out['strict']), 1)
        got = out['strict'][0]
        self.assertEqual((got['name'][:5], len(got['name']), got['tags'], got['thumb'], got.get('pair')), ('a b c', 60, ['night'], None, None))
        self.assertEqual(out['unknown'], {'added': 1, 'already': 0, 'unknown': 2, 'full': False}, 'a look of which nothing is known stays out')
        self.assertIn('2 pieces aren’t known here and were left out.', out['unknownSaid'])
        self.assertEqual(out['left'], ['00000001', '000000c8', '000000c9'], 'a piece without a name here stays in its look')
        self.assertEqual(out['full']['added'], 200)
        self.assertEqual((out['over']['added'], out['over']['full']), (0, True))

    def test_old_looks_and_the_wall(self):
        out = self.run_js(r'''
// as kept before: a small picture with it, no pair
mem.set('sg-wdx-looks', JSON.stringify({v: 1, looks: [
  {id: 'mine:old1', who: 'lucia', source: 'mine', name: 'Old one', tags: ['beach'], at: 5, thumb: {url: 'data:image/webp;base64,AAAA'}, outfit: {who: 'lucia', slot: null, label: null, flag: 0, allowUnwritten: false, pieces: [{id: id(1), state: null}, {id: id(4), state: null}]}},
  {id: 'mine:old2', who: 'jason', source: 'mine', name: 'Old two', tags: [], at: 4, thumb: null, outfit: {who: 'jason', slot: null, label: null, flag: 0, allowUnwritten: false, pieces: [{id: id(7), state: null}]}}]}));
const c = make();
wear(c, 'lucia', [2]);
const {html, count} = await c.looks.wallHtml();
out.count = count;
out.html = html;
out.list = [(await c.looks.list('mine', 'lucia')).length, (await c.looks.list('mine', 'jason')).length];
await c.looks.wearCard(c.looks.cards()[0].looks);
out.on = c.on();
''')
        html = out['html']
        self.assertEqual(out['count'], 2)
        self.assertEqual(out['list'], [1, 1])
        self.assertEqual(out['on'], [1, 4])
        self.assertIn('data:image/webp;base64,AAAA', html)
        self.assertEqual(html.count('class="wdx-lk-wc'), 2)
        for w in ('Name this look', 'Both characters', 'Save my looks to a file', 'Open a looks file', 'Tattoos and the body shape stay as they are.'):
            self.assertIn(w, html)
        self.assertRegex(html, r'data-wdx-lk-whose="lucia"')                              # looks of both: whose to show
        for b in re.findall(r'<button\b[^>]*>', html):
            self.assertIn('type="button"' if 'wdx-is-save' not in b else 'type="submit"', b)

    def test_picture_shows_the_look(self):
        """a stage takes a moment to change: the picture is taken when the look is on it, and never of other clothes"""
        out = self.run_js(r'''
let on = [1, 2], shots = 0, slip = false;
globalThis.createImageBitmap = async x => x;
globalThis.document = {createElement: () => {
  let got = '';
  return {width: 0, height: 0, toDataURL: () => 'data:image/webp;base64,' + Buffer.from(got).toString('base64'), getContext: () => ({drawImage: b => { got = b.on || got; },
    getImageData: (x, y, w, h) => { const data = new Uint8ClampedArray(w * h * 4); for (let r = 10; r < h - 10; r++) for (let q = Math.floor(w * .4); q < w * .6; q++) data[(r * w + q) * 4 + 3] = 255; return {data}; }})};
}};
const viewer = {stats: () => ({char: 'lucia', pieces: on.map(n => ({id: id(n), hidden: false}))}), dress: async () => {},
  renderTo: async (width, height) => { shots++; const x = {width, height, on: on.join()}; if (slip) on = [1, 2]; return x; }};
const c = make({viewer, pictures: null}), rest = ms => new Promise(r => setTimeout(r, ms));
const pics = async () => [...(await c.looks.wallHtml()).html.matchAll(/data:image\/webp;base64,([^"]*)/g)].map(m => Buffer.from(m[1], 'base64').toString());
wear(c, 'lucia', [7, 8]);
await c.looks.saveCard('Slow');
await rest(500);
out.before = [shots, await pics()];
on = [7, 8];
await rest(500);
out.after = [shots, await pics()];
wear(c, 'lucia', [7, 8, 3]); on = [7, 8, 3]; slip = true;            // changed while the picture was being drawn: not kept
await c.looks.saveCard('Slip');
await rest(400);
out.slip = [shots, await pics()];
''')
        self.assertEqual(out['before'], [0, []])
        self.assertEqual(out['after'], [1, ['7,8']])
        self.assertEqual(out['slip'], [2, ['7,8']])

    def test_words_in_every_language(self):
        src = (WD / 'looks.js').read_text('utf-8')
        langs = {f.stem: json.loads(f.read_text('utf-8')) for f in (ROOT / 'ui' / 'i18n').glob('*.json')}
        self.assertEqual(len(langs), 15)
        words = ('Name this look', 'Open this look', 'Only the outfit', 'Only the hair and face', 'Delete this look?', 'Put it on', 'Both characters', 'Save my looks to a file', 'Open a looks file',
                 'A look keeps the clothes, shoes, jewellery, hair and beard. Tattoos and the body shape stay as they are.', 'My looks stay in this browser. A file keeps them safe, or brings them to another device or a friend.',
                 'That isn’t a looks file from Vice Versa.', 'Nothing new in this file.', 'Lucia and Jason are both dressed.', 'The whole look is on.', 'That’s what is on already.')
        for s in words:
            self.assertIn(s, src)
            for code, d in langs.items():
                self.assertTrue(d.get(s), f'{code}: {s}')
        for s in ('{0} looks added.', '1 was here already.', '{0} were here already.', '{0} pieces aren’t known here and were left out.', '{0} looks saved to your downloads.'):
            for code, d in langs.items():
                self.assertEqual(d.get(s, '-').count('{0}'), s.count('{0}'), f'{code}: {s}')
                self.assertNotEqual(d.get(s), None, f'{code}: {s}')


if __name__ == '__main__':
    unittest.main()

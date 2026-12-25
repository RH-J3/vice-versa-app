# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""More of the game's people for Play as (engine/morepeople.py): the list itself, those people put on a save and taken off again,
and the wall of faces they are picked from: its pictures (ui/art/people) and its code (ui/extras-people.js), in Node."""
import collections
import json
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import barber  # noqa: E402
import charlooks as L  # noqa: E402
import charlooksdata as C  # noqa: E402
import featurelib as fl  # noqa: E402
import morepeople as MP  # noqa: E402
import test_charlooks_157 as CL  # noqa: E402
import test_mandysave_157 as MS  # noqa: E402
import test_npcswap_159 as NS  # noqa: E402

ALL = ['face', 'hair', 'body']
UI, NODE = ROOT / 'ui', shutil.which('node')
MORE = {(x[2], x[0]): x for x in MP.LOOKS}
NEW = {k: p for k, p in L.PRESETS.items() if p.get('more')}


class List(unittest.TestCase):
    def test_the_looks(self):
        self.assertEqual(set(NEW), set(MORE))
        self.assertEqual(len(MORE), len(MP.LOOKS))
        self.assertEqual(collections.Counter('cast' if x[3] == 'cast' else x[4] for x in MP.LOOKS), {'mission': 753, 'street': 233, 'face': 107, 'cast': 24})
        kits, pairs = re.compile(r'[0-9a-f]{8}( [0-9a-f]{8})*'), collections.Counter()
        for i, model, who, kind, group, name, picked, face, hair in MP.LOOKS:
            with self.subTest(i):
                self.assertRegex(i, r'^[a-z0-9_]{3,60}$')
                self.assertRegex(model, r'^[a-z0-9_]*$')
                self.assertIn(who, L.WHO)
                self.assertIn(kind, ('cast', 'people'))
                self.assertIn(group, ('street', 'mission', 'face'))
                self.assertIn(picked, ('', 'h', 'c', 'hc'))
                self.assertRegex(name, r'^[A-Z0-9“]')                                                # a name, never a file's
                self.assertNotIn('_', name)
                self.assertTrue(kits.fullmatch(face) and kits.fullmatch(hair))
                roles = collections.Counter(L.ROLES.get(k) or C.OWN[who].get(k) for k in face.split())    # (many a woman has Lucia's lashes)
                self.assertEqual((roles['head'], roles['eyes']), (1, 1))
                self.assertLessEqual(set(roles), {'head', 'eyes', 'eyecaps', 'teeth', 'brows', 'lashes', 'overlay', 'complexion'})     # nothing off the body
                self.assertLessEqual({L.ROLES.get(k) for k in hair.split()}, {'hair', 'haircolour'})
                self.assertTrue(all(L.ALL_CACHE.get(k) or L.CUSTOM_CACHE.get(k) for k in face.split()[1:2] + hair.split()[:1]), 'no drawing')
                pairs[who, face, hair] += 1
        self.assertEqual(max(pairs.values()), 1)
        old = {(w, ' '.join(k for k, _ in p['face']), ' '.join(k for k, _ in p['hair'])) for (w, _), p in L.PRESETS.items() if not p.get('more')}
        self.assertFalse(set(pairs) & old)                                                          # nobody who was there already

    def test_the_pieces(self):
        seen = [k for ks in MP.ROLES.values() for k in ks.split()]
        self.assertEqual(len(seen), len(set(seen)))
        used = {k for x in MP.LOOKS for k in (x[7] + ' ' + x[8]).split()}
        self.assertLessEqual(set(seen), used)
        for role, ks in MP.ROLES.items():
            self.assertTrue(all(L.ROLES[k] == role for k in ks.split()), role)

    def test_the_barber_knows_their_hair_and_faces(self):
        for (who, i), p in NEW.items():
            for k, _ in p['hair']:
                if L.ROLES.get(k) == 'hair':
                    self.assertEqual(barber._kind(who, int(k, 16)), 'style', (who, i, k))
            self.assertTrue(any(int(k, 16) in barber.LOOK_HEADS[who] for k, _ in p['face']) or p['face'][0][0] in C.OWN[who], (who, i))

    def test_plain_names(self):
        said = {i: p['name'] for (_, i), p in L.PRESETS.items()}
        self.assertEqual((said['dick_pic'], said['naked_john'], said['ped_972a6409'], said['ped_5a39a8a2']), ('Phone Pic', 'John', 'Nudist (F)', 'Nudist Hippie (F, old)'))
        self.assertFalse([n for n in said.values() if re.search(r'\b(Nude|Naked|Dick|Porn)\b', n)])
        self.assertEqual([k for k, n in collections.Counter((w, p['name']) for (w, _), p in L.PRESETS.items()).items() if n > 1], [], 'one name each')

    def test_what_the_page_is_told(self):
        for (who, i), p in NEW.items():
            said, x = L._short(p), MORE[who, i]
            self.assertEqual((said['more'], said['kind'], said['name']), (x[4], x[3], x[5]))
            self.assertTrue(said['faceOnly'] or said['kind'] == 'people')
            self.assertFalse(p['body'])
            note = L.look_note(p)['lookNote']
            first = L.FACE_SKIN_NOTE if 'tone' in said else L.FACE_LOOK_NOTE     # (bodymatch.py: whose skin is known)
            self.assertTrue(note.startswith(first))
            self.assertEqual(note[len(first):], L.MORE_NOTES.get('f' if x[4] == 'face' else x[6], ''), i)


class Write(unittest.TestCase):
    def test_on_and_off_again(self):
        """Everyone of the story and each fiftieth of the rest: all of theirs is in the save, and nothing after the own look is back."""
        b = MS.save()
        cast = [k for k, x in MORE.items() if x[3] == 'cast']
        for who, i in cast + [k for k in MORE if k not in cast][7::50]:
            with self.subTest(i):
                pick = {'experimental': True, who: {'preset': i, 'parts': ALL}}
                out, _ = L.apply(b, pick)
                self.assertEqual(L.read(out)['characters'][who]['now'], i)
                self.assertEqual(L.apply(out, pick)[0], out)
                theirs = {k for g in ('face', 'hair') for k, _ in L.PRESETS[who, i][g]}
                t = fl.Save(out).text(L.LOOKS)
                self.assertLessEqual(theirs, next({k for k, _ in kits} for slot, _, kits in L.records(t, who) if slot == L.BASE_LOOK))
                self.assertLessEqual({k for k, _ in L.PRESETS[who, i]['worn']}, {k for k, _ in L._slots(t, who)[L.WORN][1]})
                back, _ = L.apply(out, {'experimental': True, who: {'preset': 'own', 'parts': ALL}})
                self.assertEqual(L.read(back)['characters'][who]['now'], 'own')
                left = {k for _, kits in L._slots(fl.Save(back).text(L.LOOKS), who).values() for k, _ in kits or ()} & theirs
                self.assertFalse(left - set(C.OWN[who]))


class Pictures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = UI / 'art' / 'people'
        cls.doc = json.loads((cls.dir / 'people.json').read_text(encoding='utf-8'))

    def test_the_list(self):
        self.assertEqual(self.doc['format'], 'vice-versa-people/1')
        self.assertEqual(set(self.doc['people']), {i for _, i in [*L.PRESETS, *L.library()]} - {'own'})
        letters = [''.join(re.escape(x) for x, _ in self.doc[k]) for k in ('tones', 'groups', 'styles')]
        code = re.compile('(?:[%s][%s][.%s]b?[1-7]?o?x?|-[%s][%s][.%s]b?s?)' % tuple(letters * 2))
        self.assertEqual([(i, c) for i, c in self.doc['people'].items() if not code.fullmatch(c)], [])

    def test_who_has_no_picture_and_what_it_says_instead(self):
        faces = json.loads((ROOT / 'extras-tools' / 'people_faces.json').read_text(encoding='utf-8'))
        people = self.doc['people']
        none = {i: c for i, c in people.items() if c[0] == '-'}
        self.assertEqual(len(none), 3)                                                          # (nobody has a picture of the third)
        self.assertEqual({i for i, c in none.items() if c.endswith('s')}, set(faces['story']))
        for i in faces['own']:
            self.assertIn('o', people[i][3:], i)
        for who in json.loads((ROOT / 'ui' / 'wardrobe' / 'npc-more.json').read_text(encoding='utf-8'))['people'].values():   # what is only like theirs
            for i, r in who.items():
                n = (r[3] & 3 if len(r) > 3 else 0) + 4 * bool(r[5:] and r[5].get('like')) if r and i in people and people[i][0] != '-' else 0
                self.assertEqual(re.sub('[^1-7]', '', people[i][3:]), str(n or ''), i)

    def test_the_pictures(self):
        """One for each person the list says has one, none for anybody else, all of one size, and none without a 3D model."""
        there = {p.stem: p for p in self.dir.glob('*.webp')}
        self.assertEqual(set(there), {i for i, c in self.doc['people'].items() if c[0] != '-'})
        for i, p in there.items():
            b = p.read_bytes()
            self.assertEqual((b[:4], b[8:16]), (b'RIFF', b'WEBPVP8 '), i)
            self.assertEqual(struct.unpack('<HH', b[26:30]), (320, 400), i)
            self.assertLess(len(b), 24_000, i)
        self.assertFalse([i for i, c in self.doc['people'].items() if c[0] == '-' and c[-1] == 'x'])            # (not in the 3D view: said once)


@unittest.skipUnless(NODE, 'Node.js is not installed')
class Wall(unittest.TestCase):
    DOC = {'format': 'vice-versa-people/1', 'tones': [['k', 'Black'], ['y', 'Blonde']], 'groups': [['s', 'Short'], ['l', 'Long'], ['w', 'Mullet or mohawk']],
           'styles': [['A', 'Afro'], ['Y', 'Mohawk'], ['Q', 'Quiff']], 'people': {'ann': 'yl.', 'bob': 'ksQb', 'cal': '-ywY', 'dan': 'kwY1', 'eve': 'yl.b3x', 'fay': 'ksA5x', 'gus': 'yl.ox', 'hal': '-ksQs'}}

    def run_js(self, script):
        src = 'const P = require(%s), DOC = %s, out = {};\n' % (json.dumps(str(UI / 'extras-people.js')), json.dumps(self.DOC)) + script + '\nconsole.log(JSON.stringify(out));'
        r = subprocess.run([NODE, '-'], input=src, capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        return json.loads(r.stdout)

    def test_reading_the_list(self):
        out = self.run_js('''
out.bad = [null, {}, {format: 'x', people: {}}, {format: DOC.format}, {format: DOC.format, people: 'ann'}].map(P.read);
out.none = [P.tags('ann'), P.url('ann'), P.says('ann'), P.tools({}, 'lucia', [], 'all'), P.order([{id: 'cal'}, {id: 'ann'}]).map(p => p.id).join()];
out.odd = P.read({...DOC, tones: [['k', 'Black'], ['yy', 'No'], 7, [1, 2]]}).tones;
P.use(DOC);
out.tags = ['ann', 'bob', 'cal', 'dan', 'eve', 'zoe', 'constructor'].map(P.tags);
out.url = ['ann', 'cal', 'zoe', '../ann', 'Ann'].map(P.url);
out.more = ['fay', 'gus', 'hal'].map(id => { const t = P.tags(id); return [t.pic, t.view, t.like, t.how, t.beard]; });
out.shows = ['ann', 'dan', 'cal', 'eve', 'zoe'].map(P.shows);
out.order = P.order(['cal', 'zoe', 'ann', 'bob'].map(id => ({id}))).map(p => p.id);
out.says = ['bob', 'cal', 'zoe'].map(P.says);''')
        self.assertEqual(out['bad'], [None] * 5)
        self.assertEqual(out['none'], [None, '', '', '', 'cal,ann'])
        self.assertEqual(out['odd'], [['k', 'Black']])
        self.assertEqual([x and x.pop('view') for x in out['tags']], [True, True, False, True, False, None, None])
        self.assertEqual([x and x.pop('how') for x in out['tags']], ['', '', '', '', '', None, None])
        self.assertEqual(out['more'], [[True, False, 5, '', False], [True, False, 0, 'o', False], [False, False, 0, 's', False]])
        self.assertEqual(out['shows'], [True, True, False, False, False])                          # ("See in 3D")
        self.assertEqual(out['tags'], [{'pic': True, 'tone': 'y', 'group': 'l', 'cut': '', 'beard': False, 'like': 0}, {'pic': True, 'tone': 'k', 'group': 's', 'cut': 'Quiff', 'beard': True, 'like': 0},
                                       {'pic': False, 'tone': 'y', 'group': 'w', 'cut': 'Mohawk', 'beard': False, 'like': 0}, {'pic': True, 'tone': 'k', 'group': 'w', 'cut': 'Mohawk', 'beard': False, 'like': 1},
                                       {'pic': True, 'tone': 'y', 'group': 'l', 'cut': '', 'beard': True, 'like': 3}, None, None])
        self.assertEqual(out['url'], ['art/people/ann.webp', '', '', '', ''])
        self.assertEqual(out['order'], ['ann', 'bob', 'cal', 'zoe'])                                 # with a picture first, else as they came
        self.assertEqual([' '.join(x.split()) for x in out['says']], ['Black Quiff Short beard', 'Blonde Mohawk Mullet or mohawk', ''])

    def test_finding_people(self):
        out = self.run_js('''
P.use(DOC);
const all = [{id: 'ann', kind: 'people', model: 'a_f_y_beach_00'}, {id: 'bob', kind: 'people', model: 'cmp_x_m_00'}, {id: 'cal', kind: 'people', more: 'face'}, {id: 'dan', kind: 'cast', model: 'cs_dan'}, {id: 'zoe', kind: 'people', more: 'mission'}];
const who = (W, f = 'all') => all.filter(p => P.match(p, W, f)).map(p => p.id).join();
out.kinds = all.map(P.kindOf);
out.by = [who({}), who({nsTone: 'k'}), who({nsHair: 'w'}), who({nsHair: 'w', nsTone: 'k'}), who({nsBeard: true}), who({nsG: 'mission'}), who({nsG: 'mission'}, 'people'), who({nsG: 'street'}, 'people')];
const W = {}, go = x => [P.press(x, W), W.nsG || '', W.nsTone || '', W.nsHair || '', !!W.nsBeard].join();
out.press = ['g:mission', 'g:nowhere', 't:k', 't:y', 't:y', 'h:w', 'b:', 'x:', 'q:1'].map(go);
out.key = [P.key({}, 'lucia', 'all'), P.key({nsQ: 'x', nsTone: 'k', nsBeard: true}, 'jason', 'story')];
const html = P.tools({nsG: 'mission', nsHair: 'w'}, 'jason', all, 'people');
out.pills = [...html.matchAll(/data-ns-go="([^"]*)" aria-pressed="(true|false)"(?:[^>]*)>(?:<span>([^<]*)<\\/span>)?(?:<span class="n"[^>]*>([^<]*))?/g)].map(m => m.slice(1, 5).map(x => x ?? ''));
out.kindsOfHair = [...html.matchAll(/<option value="([^"]*)"( selected)?>/g)].map(m => m[1] + (m[2] ? '*' : ''));
out.lucia = P.tools({}, 'lucia', all, 'all');''')
        self.assertEqual(out['kinds'], ['street', 'mission', 'face', 'street', 'mission'])
        self.assertEqual(out['by'], ['ann,bob,cal,dan,zoe', 'bob,dan', 'cal,dan', 'dan', 'bob', 'ann,bob,cal,dan,zoe', 'bob,zoe', 'ann,dan'])
        self.assertEqual(out['press'], ['true,mission,,,false', 'true,,,,false', 'true,,k,,false', 'true,,y,,false', 'true,,,,false', 'true,,,w,false', 'true,,,w,true', 'true,,,,false', 'false,,,,false'])
        self.assertEqual(out['key'], ['lucia|all||||0'.replace('|all||||', '|all|||||'), 'jason|story|x||k||1'])
        self.assertEqual(out['pills'], [['g:', 'false', 'All', '4'], ['g:street', 'false', 'Streets', '1'], ['g:mission', 'true', 'Missions and encounters', '2'], ['g:face', 'false', 'More faces', '1'],
                                        ['t:k', 'false', '', ''], ['t:y', 'false', '', ''], ['b:', 'false', 'With a beard', '']])
        self.assertEqual(out['kindsOfHair'], ['', 's', 'l', 'w*'])                                    # only what somebody here has
        self.assertNotIn('With a beard', out['lucia'])
        self.assertNotIn('Where they are met', out['lucia'])                                         # among the other people only

    def test_the_tiles(self):
        out = self.run_js('''
P.use(DOC);
out.names = ['Beach (F)', 'Golfer Sport (M, old)', 'Beach (F) #2', 'Kent Paul'].map(name => P.short({name}));
out.notes = ['ann', 'dan', 'eve', 'cal'].map(id => P.note({id})).concat(P.note({id: 'zoe', custom: true}));
out.more = ['fay', 'gus', 'hal'].map(id => P.note({id}));
out.hid = [P.pic({id: 'hal'}), P.pic({id: 'cal'}), P.pic({id: 'gus'})].map(h => [h.includes('Story spoiler'), h.includes('is-none')]);
const x = {st: 'untested', picked: false, now: false, from: 'F', tag: 'T', notes: '<p>N</p>', cov: 'C', act: '<button>A</button>'};
out.tile = P.card({id: 'ann', name: '<i>Ann</i> (F)'}, x);
out.proven = P.card({id: 'cal', name: 'Cal'}, {...x, st: 'proven', now: true});
out.picked = P.card({id: 'dan', name: 'Dan (M)'}, {...x, picked: true});
out.folds = [P.folds('O', 'A', ['face', 'hair', 'body']), P.folds('O', 'A', [])];''')
        self.assertEqual(out['names'], ['Beach', 'Golfer Sport (old)', 'Beach #2', 'Kent Paul'])
        self.assertEqual([bool(x) for x in out['notes']], [False, True, True, True, False])
        self.assertIn('a haircut like', out['notes'][1])
        self.assertIn('a haircut and a beard like', out['notes'][2])
        self.assertIn('no 3D model', out['notes'][3])
        self.assertIn('a face and a haircut like', out['more'][0])
        self.assertIn('no face of its own', out['more'][1])
        self.assertIn('give away some of the story', out['more'][2])
        self.assertEqual(out['hid'], [[True, True], [False, True], [False, False]])
        t = out['tile']
        self.assertTrue(t.startswith('<li class="ns-card is-untested" data-nsid="ann" data-key="ns-ann">'))
        self.assertIn('src="art/people/ann.webp"', t)
        self.assertIn('&lt;i&gt;Ann&lt;/i&gt;</b>', t)
        self.assertNotIn('<p>N</p>', t)
        self.assertNotIn('ns-card-tag', t)
        self.assertTrue(all(x in out['proven'] for x in ('Look now', 'ns-card-tag', 'ns-nobody', 'is-none')))
        self.assertTrue(all(x in out['picked'] for x in ('is-picked', 'Dan (M)', '<p>N</p>', 'a haircut like', '>A<')))
        self.assertIn('<span>Face, hair and body</span>', out['folds'][0])
        self.assertEqual(out['folds'][1].count('<details'), 2)

    def test_the_face_or_the_hair_of_the_next_one(self):
        out = self.run_js('''
P.use(DOC);
const all = [{id: 'ann', kind: 'people'}], W = {}, row = mix => { const h = P.tools(W, 'lucia', all, 'all', mix); return [h.includes('class="ns-one"'), [...h.matchAll(/data-ns-go="(o:[^"]*)" aria-pressed="(true|false)"/g)].map(m => m[1] + ' ' + m[2])]; };
out.nobody = row(false);
out.first = row(true);
out.hair = [P.press('o:hair', W), P.one(W), row(true)];
out.key = P.key(W, 'lucia', 'all') === P.key({}, 'lucia', 'all');
out.over = [row(false)[0], P.one(W), P.one({nsOne: 'body'})];
const x = {st: 'untested', picked: false, now: false, from: 'F', tag: 'T', notes: '<p>N</p>', cov: 'C', act: '<button>A</button>'};
out.gives = P.card({id: 'ann', name: 'Ann (F)'}, {...x, gives: ['hair']});
out.both = P.card({id: 'ann', name: 'Ann (F)'}, {...x, gives: ['hair'], picked: true});''')
        self.assertEqual(out['nobody'], [False, []])                                                 # nobody is picked: nobody to give it to
        self.assertEqual(out['first'], [True, ['o: true', 'o:face false', 'o:hair false']])
        self.assertEqual(out['hair'], [True, 'hair', [True, ['o: false', 'o:face false', 'o:hair true']]])
        self.assertTrue(out['key'])                                                                  # the same people stay on the wall
        self.assertEqual(out['over'], [False, '', ''])                                               # the pick is gone, and so is that
        self.assertIn('class="ns-card is-untested is-giving"', out['gives'])
        self.assertNotIn('<p>N</p>', out['gives'])
        self.assertIn('class="ns-card is-untested is-picked"', out['both'])


@unittest.skipUnless(NODE, 'Node.js is not installed')
class WallPage(unittest.TestCase):
    """Play as with the wall on, its own functions run in Node: who is on it, the face or the hair of the next one, their clothes."""
    STEPS = r"""
  const P = require(process.argv[3]);
  P.use(JSON.parse(fs.readFileSync(process.argv[4], 'utf8')));
  ctx.SGPeople = {...P, on: () => true, want() {}};
  ctx.api = async () => { throw new Error('no request in this test'); };
  const W = Object.assign(ctx.S.wd, {exp: true, who: 'lucia', nsLimit: 5000}), page = () => A.panelNpcSwap({file: 'f', applied: null});
  const act = (a, id, x = {}) => A.onNpcSwap(a, {dataset: {who: 'lucia', id, ...x}}), pick = () => A.clEdit(ctx.D.charLooks).lucia;
  const tiles = h => [...h.matchAll(/<li class="ns-card ([^"]*)" data-nsid="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g)].map(m => ({cls: m[1], id: m[2], html: m[3]})), tile = id => tiles(page()).find(t => t.id === id);
  let h = page();
  out.groups = [...h.matchAll(/class="ns-grid" role="list" data-g="([a-z]+)"/g)].map(m => m[1]);
  out.on = tiles(h).map(t => t.id); out.list = R.presets.lucia.map(p => p.id); out.row = h.includes('ns-one');
  const [one, other] = R.presets.lucia.filter(p => p.kind === 'people' && p.kits.face && p.kits.hair).map(p => p.id);
  await act('ns-use', one);
  h = page(); out.row2 = h.includes('ns-one'); out.plain = /data-act="ns-use" data-who/.test(tile(other).html);
  P.press('o:hair', W);
  out.asks = tile(other).html.includes('data-act="ns-use" data-one="hair"');
  await act('ns-use', other, {one: 'hair'});
  out.pick = [pick().preset === one, pick().hairFrom === other, pick().parts];
  out.gives = [tile(other).cls, tile(other).html.includes('Hair picked')];
  out.says = [tile(one).cls, tile(one).html.includes('Hair from:'), tile(one).html.includes(R.presets.lucia.find(p => p.id === other).name.replace(/&/g, '&amp;'))];
  await act('ns-from-x', other, {one: 'hair'});
  out.gone = [pick().hairFrom ?? null, tile(other).cls];
  P.press('o:', W);
  await act('ns-use', 'cm_k1');
  const wear = () => [...tile('cm_k1').html.matchAll(/ns-card-wear" data-act="([^"]+)" data-who="lucia" data-key="([^"]+)"[\s\S]*?<b>([^<]*)<\/b>/g)].map(m => m.slice(1));
  out.wear = wear();
  await A.onNpcSwap('ns-wear', {dataset: {who: 'lucia', key: out.wear[0][1]}});
  out.worn = wear();
  console.log(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
"""

    @classmethod
    def setUpClass(cls):
        js = NS.PAGE_JS[:NS.PAGE_JS.index('  // Experimental options off: the switch')] + cls.STEPS
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'read.json'
            f.write_text(json.dumps(L.read(CL.save())), encoding='utf-8')
            r = subprocess.run([NODE, '-e', js, str(UI / 'app.js'), str(f), str(UI / 'extras-people.js'), str(UI / 'art' / 'people' / 'people.json')],
                               capture_output=True, text=True, encoding='utf-8', timeout=180)
        assert r.returncode == 0, r.stderr[-3000:]
        cls.out = json.loads(r.stdout)

    def test_everybody_is_on_it(self):
        self.assertEqual(sorted(self.out['on']), sorted({*self.out['list']} - {'own'}))
        self.assertLessEqual({i for who, i in L.library() if who == 'lucia'}, set(self.out['on']))
        self.assertEqual(self.out['groups'], ['proven', 'players', 'story', 'whole', 'people'])

    def test_the_face_or_the_hair_of_the_next_one(self):
        o = self.out
        self.assertEqual((o['row'], o['row2'], o['plain'], o['asks']), (False, True, True, True))    # once somebody is picked
        self.assertEqual(o['pick'], [True, True, ['face']])
        self.assertEqual(o['gives'], ['is-untested is-giving', True])
        self.assertEqual(o['says'], ['is-untested is-picked', True, True])
        self.assertEqual(o['gone'], [None, 'is-untested'])

    def test_their_clothes(self):
        self.assertEqual([x[::2] for x in self.out['wear']][:1], [['ns-wear', 'Put it on']])
        self.assertEqual([x[::2] for x in self.out['worn']][:1], [['ns-wear-x', 'Take off']])


class Page(unittest.TestCase):
    def test_the_page_has_it(self):
        html, app = ((UI / f).read_text(encoding='utf-8') for f in ('index.html', 'app.js'))
        self.assertLess(html.index('src="npcfaces.js'), html.index('src="extras-people.js'))
        self.assertLess(html.index('src="extras-people.js'), html.index('src="app.js'))
        self.assertIn('href="extras-people.css', html)
        self.assertEqual(app.count('morph, nsGrow}'), 1)
        for hook in ('SGPeople?.want()', 'SGPeople?.keep(main, morph)', 'P.card(p, {', 'P.tools(W, who, list, f, ', 'P.one(S.wd)', 'Object.keys(NS_RANK).sort(', 'P.match(p, W, f)', 'P.says(p.id)', 'P.key(W, who, f)', 'P.folds(opts, after', 'P?.shows(p.id)'):
            self.assertIn(hook, app)


if __name__ == '__main__':
    unittest.main()

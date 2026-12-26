"""No hunger, tiredness or fitness loss (extras_needs.py). Small made-up saves with the timer lists shaped as a
game-written save holds them (compact, 9 and 8 first); no player's save is in here."""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import synth
import featurelib as fl
import extras_needs as N
import copyedits
import levels as L
import nodescript
import savedit
import test_levels_look as TL
import world

ROOT = pathlib.Path(__file__).resolve().parents[1]
NOW = 5669118
USUAL = {'lucia': [(9, NOW - 102908), (8, NOW - 20346), (1, NOW + 127145), (0, NOW + 213545), (2, NOW + 42626)],
         'jason': [(9, NOW - 71951), (8, NOW - 60978), (3, NOW + 5000), (0, NOW + 9000), (2, NOW + 39422)]}   # Jason just trained
OTHER = 0x1f85d07f


def save(rows=None, now=NOW, entry=lambda k, v: {N.K_TIME: v, N.K_TYPE: k}):
    """A levels save (record, stats, attributes) with the timers, the lists beside them and the game's clock."""
    secs = synth.sections(TL.save(strength=(2, 1), weight=(3, 2)))
    phys = json.loads(secs[N.SEC])
    at = phys
    for k in N.BASE:
        at = at[k]
    for who, t in {**USUAL, **(rows or {})}.items():
        at[N.TIMERS[who]] = t if t is None or isinstance(t, str) else [entry(k, v) for k, v in t]
    at['$0xbb2bc1be'] = [{N.K_TIME: 5, '$0x11111111': 2}]                          # a workout list, never touched
    spawn = json.dumps({world.SCRIPT: {'$0x%08x' % world.SPAWN: {'$0x45a134ec': {world.SPAWN_DATA: {world.LAST_TIME: now}}}}}, separators=(',', ':')).encode()
    return synth.container([(N.SEC, json.dumps(phys, separators=(',', ':')).encode()), (fl.STATS, secs[fl.STATS]),
                            (TL.growth.SEC, secs[TL.growth.SEC]), (world.SPAWN, spawn), (OTHER, b'{"$0x7a47cb05":{"a":[1,2.500000]}}')]
                           + [(h, b'{"$0x7a47cb05":{}}') for h in (world.SIMPLE, world.PERSIST)])     # the World step looks for them


def lists(b):
    at = json.loads(synth.sections(b)[N.SEC])
    for k in N.BASE:
        at = at[k]
    return {who: [(x[N.K_TYPE], x[N.K_TIME]) for x in at[k]] for who, k in N.TIMERS.items()}


def code(fn):
    try:
        fn()
    except fl.FeatureError as e:
        return str(e)


def char(b, who='lucia'):
    return next(c for c in N.read(b)['characters'] if c['key'] == who)


class Switch(unittest.TestCase):
    def test_off_in_a_usual_save(self):
        for c in N.read(save())['characters']:
            self.assertEqual((c['problem'], c['on'], c['any'], c['hunger'], c['tired'], c['fitness']), (None, False, False, False, False, False))

    def test_on_holds_all_four_and_nothing_else_moves(self):
        b = save()
        out, log = N.apply(b, {'lucia': True})
        far = NOW + N.AHEAD
        self.assertEqual(lists(out)['lucia'], [(9, far), (8, far), (1, far), (0, far), (2, NOW + 42626)])
        self.assertEqual(lists(out)['jason'], USUAL['jason'])
        self.assertEqual([(x['label'], x['from'], x['to'], x['experimental']) for x in log],
                         [('No hunger, tiredness or fitness loss (Lucia)', 'off', 'on', True)])
        c = char(out)
        self.assertEqual((c['on'], c['hunger'], c['tired'], c['fitness']), (True,) * 4)
        # every other section as it was, and in this one everything but her list
        s0, s1 = synth.sections(b), synth.sections(out)
        self.assertEqual({k for k in s0 if s0[k] != s1[k]}, {N.SEC})
        p0, p1 = json.loads(s0[N.SEC]), json.loads(s1[N.SEC])
        for p in (p0, p1):
            at = p
            for k in N.BASE:
                at = at[k]
            at[N.TIMERS['lucia']] = None
        self.assertEqual(p0, p1)
        self.assertEqual(L.read(out)['characters'], L.read(b)['characters'])       # levels, weight and body unchanged
        self.assertEqual(N.apply(out, {'lucia': True}), (out, []))                 # again: nothing

    def test_a_wait_after_a_workout_goes_and_the_missing_time_comes(self):
        out, _ = N.apply(save(), {'jason': True})
        far = NOW + N.AHEAD
        self.assertEqual(lists(out)['jason'], [(9, far), (8, far), (0, far), (2, NOW + 39422), (1, far)])

    def test_what_ends_a_part(self):
        """A meal, a night's sleep and a finished workout each end their own part; the switch says so and goes on again."""
        far = NOW + N.AHEAD
        held = [(9, far), (8, far), (1, far), (0, far), (2, NOW)]
        for change, part in (({9: NOW + 50}, 'hunger'), ({8: NOW + 50}, 'tired'), ({1: NOW + 9000}, 'fitness')):
            b = save({'lucia': [(k, change.get(k, v)) for k, v in held]}, now=NOW + 100)
            c = char(b)
            self.assertEqual((c['on'], c['any'], [p for p in N.HELD if not c[p]]), (False, True, [part]))
            out, log = N.apply(b, {'lucia': True})
            self.assertTrue(char(out)['on'])
            self.assertEqual([(x['from'], x['to']) for x in log], [('partly on', 'on')])
            self.assertEqual(sum(a != z for a, z in zip(lists(b)['lucia'], lists(out)['lucia'])), 1)   # the held ones stay
        trained = save({'lucia': [(9, far), (8, far), (3, NOW + 5000), (0, far), (2, NOW)]})
        self.assertEqual((char(trained)['fitness'], char(trained)['hunger']), (False, True))

    def test_off_again(self):
        on, _ = N.apply(save(), {'lucia': True, 'jason': True})
        out, log = N.apply(on, {'lucia': False, 'jason': False})
        self.assertEqual(lists(out)['lucia'], [(9, NOW), (8, NOW), (1, NOW + N.WINDOW), (0, NOW + N.WINDOW), (2, NOW + 42626)])
        self.assertEqual([x['to'] for x in log], ['off', 'off'])
        self.assertFalse(any(c['any'] for c in N.read(out)['characters']))
        self.assertEqual(N.apply(out, {'lucia': False}), (out, []))
        b = save()
        self.assertEqual(N.apply(b, {'lucia': False, 'jason': False}), (b, []))    # never on: nothing to do

    def test_refused_and_nothing_written(self):
        for bad in ({}, {'lucia': 1}, {'lucia': None}, {'vicki': True}, [], {'lucia': True, 'x': True}):
            self.assertEqual(code(lambda: N.apply(save(), bad)), 'bad_request', bad)
        odd = (None, 'x', [], [(9, 1)], USUAL['lucia'] + [(8, 4)], USUAL['lucia'] + [(0, 4)])
        for rows in odd:
            b = save({'lucia': rows})
            self.assertEqual(code(lambda: N.apply(b, {'lucia': True})), 'needs_layout', rows)
            self.assertEqual((char(b)['problem'], char(b, 'jason')['problem']), ('needs_layout', None), rows)
        extra = save(entry=lambda k, v: {N.K_TIME: v, N.K_TYPE: k, '$0x12345678': 1})
        self.assertEqual(code(lambda: N.apply(extra, {'jason': True})), 'needs_layout')
        for now in (0, -5, 2 ** 31 - 10):                                          # no room, or no clock
            self.assertEqual(code(lambda: N.apply(save(now=now), {'lucia': True})), 'needs_layout', now)
        self.assertEqual(char(TL.save())['problem'], 'needs_layout')               # a save without the lists

    def test_key_order_is_the_saves_own(self):
        b = save(entry=lambda k, v: {N.K_TYPE: k, N.K_TIME: v})
        out, _ = N.apply(b, {'jason': True})
        t = synth.sections(out)[N.SEC]
        self.assertEqual(t.count(b'{"%s":' % N.K_TYPE.encode()), 10)
        self.assertTrue(char(out, 'jason')['on'])


class Wired(unittest.TestCase):
    def test_through_the_editor_beside_other_edits(self):
        b = save()
        out, log = savedit.apply(b, {'world': {'needs': {'lucia': True}, 'levels': {'lucia': {'cardio': 2}}}})
        self.assertTrue(char(out)['on'])
        self.assertEqual({x['label'] for x in log}, {'Cardio level (Lucia)', 'No hunger, tiredness or fitness loss (Lucia)'})
        self.assertEqual(savedit.apply(b, {'world': {'needs': {}}}), (b, []))
        self.assertEqual(copyedits.count({'world': {'needs': {'lucia': True, 'jason': False}}}), 2)

    def test_the_page_says_what_ends_it_and_what_is_untried(self):
        import app
        self.assertIn('needs', app.WORLD_KEYS)
        js = (ROOT / 'ui' / 'app.js').read_text('utf-8')
        said = ['No hunger, tiredness or fitness loss', 'Eating a meal, sleeping or finishing a gym session ends that part.',
                'Eating a meal, sleeping or finishing a gym session ends that part, so turn it on again afterwards.',
                'A night at a safehouse can end it for both characters.', 'Nobody has tried it on an Xbox yet.',
                'This also cleans sweat and dirt off the character.', 'Not proven on a console yet.',
                'Turn it on again', 'Will be turned on.', 'Will be turned off.']
        for f in sorted((ROOT / 'ui' / 'i18n').glob('*.json')):
            d = json.loads(f.read_text('utf-8'))
            for t in said + ['No hunger, tiredness or fitness loss (Lucia)', 'No hunger, tiredness or fitness loss (Jason)']:
                self.assertTrue(d.get(t), (f.stem, t))
        for t in said:
            self.assertIn(t, js)


    def test_the_page_draws_each_state(self):
        """The switch, the weight at the top strength and the line under a picked face, run from the page's own code."""
        js = (ROOT / 'ui' / 'app.js').read_text('utf-8')

        def cut(start, end):
            i = js.index(start)
            return js[i:js.index(end, i)]
        src = (cut('  const pp3Waiting =', '  // a slider beside') + cut('  const NEEDS_NAME', '  function characterGroup(P')
               + cut('  function weightField(', '  // Repair body after') + cut('  const CL_CLEAN', '  function clRow('))
        script = """const ERR = {save_needs_layout: 'ODD'}, clWhole = p => p?.whole === true, worldField = (n, r, h, c, l = '') => [n, r, h, c, l];
        %s
        const N = c => ({characters: [{key: 'jason', problem: null, on: false, any: false, ...c}]});
        const L = h => ({weightOffered: true, weightMax: 3, characters: [{key: 'jason', weight: {value: 3, max: 3, raw: 3}, levels: {muscle: {value: 3, max: 3, heavyAtTop: h}}}]});
        const p = {id: 'x'};
        console.log(JSON.stringify({needs: [[{}], [{on: true, any: true}], [{any: true}], [{}, true], [{any: true}, false], [{problem: 'needs_layout'}]].map(([c, d]) => needsField(N(c), 'jason', d)),
          weight: [true, false].map(h => weightField(L(h), 'jason', {})[3].split('disabled').length - 1),
          clean: [[p, {preset: 'x'}], [p, {preset: 'x', parts: ['hair']}], [p, {preset: 'y', faceFrom: 'x'}], [p, null], [{id: 'own'}, {preset: 'own'}], [{...p, whole: true}, {preset: 'x'}]].map(x => clCleans(...x))}));""" % src
        r = nodescript.run(['node', '-e', script], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        got = json.loads(r.stdout)
        texts = [(x[4].split('.')[0], [w for w in ('>Turn it on<', '>Turn it on again<', '>Turn it off<', 'Will be turned on.', 'Will be turned off.') if w in x[3]]) for x in got['needs']]
        self.assertEqual(texts, [('Off in this save', ['>Turn it on<']), ('On in this save', ['>Turn it off<']),
                                 ('Partly on: the game has started the rest again', ['>Turn it on again<', '>Turn it off<']),
                                 ('Off in this save', ['Will be turned on.']),
                                 ('Partly on: the game has started the rest again', ['Will be turned off.']), ('', [])])
        self.assertEqual(got['needs'][5][2:], ['ODD', '', ''])
        self.assertEqual(got['weight'], [0, 3])                                     # Jason's are all offered
        self.assertEqual(got['clean'], [True, False, True, False, False, False])

if __name__ == '__main__':
    unittest.main()

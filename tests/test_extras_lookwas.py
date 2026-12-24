# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Whose face the game took out of a save (engine/lookwas.py): told from the pieces it leaves behind, from the player's
other saves on this computer, or not at all, and then the page asks or the player's own face goes back. A name that is
given for sure is right: over every look on the list, and with pieces gone that the game may leave out too. Made-up saves
only; what stays in them is what players' public reads of such saves show."""
import collections
import functools
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import app  # noqa: E402
import charlooks as L  # noqa: E402
import featurelib as fl  # noqa: E402
import lookkits as K  # noqa: E402
import lookmend as M  # noqa: E402
import lookwas as W  # noqa: E402
import missions  # noqa: E402
import savedit  # noqa: E402
from test_extras_lookmend import ALL, BOTH, cached, go, look, read, rewrite, save, someone  # noqa: E402

SLOT = 'sdimg_SAVEDATASARC0001'
PAST = {M.PROLOGUE[0]: 3}                                      # a mission that says the prologue is over


def rest(who, p):
    """The pieces of a look that stay in the records when the game can't draw it."""
    return {k for k, role in W.pieces(who, p).items() if role not in W.GOES}


def dropped(who, p, more=(), clothes=True):
    """A save after the game took p's face out: the rest of p in both look records, nothing of p anywhere else. more:
    pieces put on since (a haircut)."""
    kits = [(k, s) for g in L.GROUPS for k, s in p[g] if k in rest(who, p)] + [(k, L.BASE) for k in more]
    return rewrite(save(), who, BOTH, lambda old: kits + [x for x in old if clothes and not L.group_of(who, x[0])])


@functools.lru_cache(None)
def answers(who, step):
    """{'sure' | 'few' | 'many' | 'none': [look]} for every step-th look on the list, from what the game leaves of it."""
    out = collections.defaultdict(list)
    for pid in [i for (w, i) in L.PRESETS if w == who and i != 'own'][::step]:
        p = L.PRESETS[(who, pid)]
        was, near = W.told(who, rest(who, p))
        out['wrong' if was and was is not p else 'sure' if was else 'none' if p not in near else 'few' if len(near) <= W.MAYBE else 'many'].append(p)
    return out


class Told(unittest.TestCase):
    def test_a_name_given_for_sure_is_right(self):
        for who, step, sure in (('lucia', 3, .12), ('jason', 11, .25)):
            with self.subTest(who):
                got = answers(who, step)
                n = sum(map(len, got.values()))
                self.assertEqual([p['id'] for p in got['wrong']], [])
                self.assertGreater(len(got['sure']) / n, sure)                 # and it is of use
                self.assertGreater((len(got['sure']) + len(got['few'])) / n, .4)

    def test_with_more_of_them_gone(self):
        """Every fourth piece gone as well: fewer names, and no wrong one."""
        for who, step in (('lucia', 3), ('jason', 11)):
            with self.subTest(who):
                sure = 0
                for p in answers(who, step)['sure']:
                    left = sorted(rest(who, p))
                    was, _ = W.told(who, set(left) - set(left[::4]))
                    self.assertIn(was, (p, None), p['id'])
                    sure += was is p
                self.assertGreater(sure, 5)

    def test_the_players_own_pieces_say_nothing(self):
        for who in L.WHO:
            with self.subTest(who):
                own = {k for kits in M.PLACES[who].values() for k in kits.split()}
                self.assertEqual(W.told(who, own - W._own(who)), (None, []))
                t = fl.Save(rewrite(save(), who, BOTH, lambda kits, who=who: [x for x in kits if not L.is_head(who, x[0])])).text(L.LOOKS)
                self.assertFalse(L.records(t, who))
                self.assertIsNone(W.guess(t, who))

    def test_one_piece_is_no_name(self):
        """A tattoo or make-up of somebody's, put on by itself, doesn't make the character that person."""
        for who in L.WHO:
            _, weight, sold = W._people(who)
            for k in sorted(weight, key=weight.get, reverse=True)[:40]:
                self.assertIsNone(W.told(who, {k})[0], k)

    def test_a_haircut_since_changes_nothing(self):
        for who in L.WHO:
            p = answers(who, 3 if who == 'lucia' else 11)['sure'][0]
            for k in [k for k in sorted(W._people(who)[2]) if L._bkind(who, k) == 'style'][:12]:
                self.assertIs(W.told(who, rest(who, p) | {k})[0], p, k)

    def test_a_whole_look_is_not_guessed(self):
        on, _ = go(save(), 'lucia', preset='vicki', parts=ALL)
        self.assertIsNone(W.guess(fl.Save(on).text(L.LOOKS), 'lucia'))
        self.assertIsNone(W.guess(fl.Save(save()).text(L.LOOKS), 'lucia'))


class Back(unittest.TestCase):
    def test_the_person_goes_back(self):
        """As the page says it: the name first, then that person, just as picked from the list."""
        for who in L.WHO:
            for p in answers(who, 3 if who == 'lucia' else 11)['sure'][:4]:
                with self.subTest(who=who, look=p['id']):
                    bad = dropped(who, p)
                    c = read(bad, who)
                    self.assertEqual((c['now'], c['mend'], c['was']), ('stripped', 'face', {'id': p['id'], 'name': p['name'], 'sure': True}))
                    out, log = go(bad, who, repair='face')
                    self.assertEqual(([x['look'] for x in log], read(out, who)['now'], 'mend' in read(out, who)), ([p['id']], p['id'], False))
                    fresh, _ = go(save(), who, preset=p['id'], parts=ALL)
                    self.assertEqual(cached(out, who), cached(fresh, who))
                    for slot in (*BOTH, L.WORN):
                        got, want = ({k for k in look(x, who, slot) if L.group_of(who, k)} for x in (out, fresh))
                        self.assertEqual(got, want, '%08x' % slot)
                    self.assertEqual(go(out, who, repair='face'), (out, []))
                    mine, _ = go(bad, who, repair='own')                       # and the player's own look, when asked
                    self.assertEqual(read(mine, who)['now'], 'own')
                    for slot in BOTH:
                        self.assertEqual(sorted(look(mine, who, slot)), sorted(look(save(), who, slot)))

    def test_nothing_of_them_is_left_under_the_own_face(self):
        """Nor in the third record, which often holds a few pieces and no face."""
        third = M.FACE_SLOTS[2]
        for who in L.WHO:
            p = answers(who, 3 if who == 'lucia' else 11)['sure'][0]
            hers = sorted(rest(who, p))[:3]
            b = rewrite(save(), who, (third,), lambda kits, k=hers: kits + [(x, L.BASE) for x in k])
            if third not in L._slots(fl.Save(b).text(L.LOOKS), who):
                self.skipTest('the made-up save has no such record')
            bad = rewrite(b, who, BOTH, lambda old, k=rest(who, p): [(x, L.BASE) for x in k] + [x for x in old if not L.group_of(who, x[0])])
            out, _ = go(bad, who, repair='own')
            for slot in M.FACE_SLOTS:
                self.assertFalse(set(look(out, who, slot)) & rest(who, p), '%08x' % slot)

    def test_a_few_people_are_asked(self):
        """The page shows them; put back unasked, it is the player's own face, never one of theirs."""
        for who in L.WHO:
            p = next(p for p in answers(who, 3 if who == 'lucia' else 11)['few'] if not p.get('whole') and not p.get('rawworn'))
            bad = dropped(who, p)
            c = read(bad, who)
            self.assertIn({'id': p['id'], 'name': p['name']}, c['was']['maybe'])
            self.assertLessEqual(len(c['was']['maybe']), W.MAYBE)
            out, _ = go(bad, who, repair='face')
            self.assertEqual(read(out, who)['now'], 'own')
            out, _ = go(bad, who, preset=p['id'], parts=ALL, repair='face')    # the pick, as the page sends it
            self.assertEqual(read(out, who)['now'], p['id'])

    def test_hair_from_the_barber_stays(self):
        who = 'lucia'
        p = next(p for p in answers(who, 3)['sure'] if any(M.place(who, k) == M.AT['style'] for k, _ in p['hair']))
        cut = next(k for k in sorted(W._people(who)[2]) if M.place(who, k) == M.AT['style'] and k not in dict(p['hair']))
        out, _ = go(dropped(who, p, [cut]), who, repair='face')
        self.assertIn(cut, look(out, who))
        self.assertFalse({k for k, _ in p['hair'] if M.place(who, k) == M.AT['style']} & set(look(out, who)))
        self.assertLessEqual({k for k, _ in p['face']}, set(look(out, who)))


class OtherSaves(unittest.TestCase):
    """The same character in another save on this computer still has the face."""
    def setUp(self):
        self.d = Path(tempfile.mkdtemp(prefix='lookwas_'))
        self.addCleanup(shutil.rmtree, self.d, True)
        self.who, (self.p, _) = 'lucia', someone('lucia')                      # somebody no list knows
        self.on, _ = go(save(), self.who, self.p, preset=self.p['id'], parts=ALL)
        self.gone = dropped(self.who, self.p)

    def file(self, name, data):
        p = self.d / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        return p

    def with_saves(self, *saves):
        return W.scope(lambda who: W.others([(self.file('%d/SARC0001' % n, b), near) for n, (b, near) in enumerate(saves)], who))

    def test_someone_no_list_knows(self):
        self.assertNotIn('sure', read(self.gone, self.who).get('was') or {})   # what is left alone doesn't tell
        for near in (True, False):
            with self.with_saves((b'broken', near), (save(), near), (self.on, near)):
                self.assertEqual(read(self.gone, self.who)['was'], {'id': '', 'name': '', 'sure': True})
                out, log = go(self.gone, self.who, repair='face')
                self.assertEqual(go(out, self.who, repair='face'), (out, []))
            self.assertEqual((read(out, self.who)['now'], log[0]['label']), ('unlisted', 'Face put back (Lucia)'))
            self.assertLessEqual({k for g in L.GROUPS for k, _ in self.p[g]}, set(look(out, self.who)))
            self.assertLessEqual({k for k, _ in self.p['worn']}, cached(out, self.who))

    def test_one_that_does_not_fit_is_left(self):
        """Another save has another person: what is left here speaks against that one."""
        other, _ = go(save(), self.who, preset='vicki', parts=ALL)
        with self.with_saves((other, True)):
            self.assertNotEqual((read(self.gone, self.who).get('was') or {}).get('id'), 'vicki')
        p = answers(self.who, 3)['sure'][0]
        with self.with_saves((other, True), (self.on, True)):
            self.assertEqual(read(dropped(self.who, p), self.who)['was']['id'], p['id'])

    def test_nothing_left_at_all(self):
        """The records are empty: only a save from the same place says who it was."""
        empty = rewrite(save(), self.who, BOTH, lambda kits: [x for x in kits if not L.group_of(self.who, x[0])])
        vicki, _ = go(save(), self.who, preset='vicki', parts=ALL)
        with self.with_saves((vicki, False)):
            self.assertNotIn('was', read(empty, self.who))
        with self.with_saves((vicki, True)):
            self.assertEqual(read(empty, self.who)['was'], {'id': 'vicki', 'name': 'Vicki', 'sure': True})
        with self.with_saves((save(), True)):                                  # the player's own face there too
            self.assertNotIn('was', read(empty, self.who))

    def test_read_only_when_a_face_is_missing(self):
        seen = mock.Mock(return_value=[])
        with W.scope(seen):
            read(save(), self.who)
            read(self.on, self.who)
            seen.assert_not_called()
            read(self.gone, self.who)
        seen.assert_called_with(self.who)


class Edits(unittest.TestCase):
    """Any edit of the look brings the face along: the person's, or the player's own when that is picked."""
    def test_first(self):
        for who in L.WHO:
            p = answers(who, 3 if who == 'lucia' else 11)['sure'][0]
            bad = dropped(who, p)
            for edits in ({'barber': {who: {}}}, {'eyeColour': {who: {}}}, {'npcDress': {who: {}}}, {'npcWear': {who: {}}}, {'wearOutfit': {who: {}}},
                          {'tattoos': {'add': [{'owner': who}]}}):
                with self.subTest(who=who, edits=edits), mock.patch.object(missions, '_records', return_value=PAST):
                    out, log = M.first(bad, edits)
                    self.assertEqual((read(out, who)['now'], [x['look'] for x in log]), (p['id'], [p['id']]))
                    for pick, now, said in (({'repair': 'own'}, 'own', 1), ({'preset': 'own', 'parts': ALL}, 'own', 1), ({'repair': 'face'}, p['id'], 1),
                                            ({'preset': 'x', 'parts': ALL, 'repair': 'face'}, p['id'], 0)):       # a look picked goes over it
                        out, log = M.first(bad, {**edits, 'charLooks': {who: pick}})
                        self.assertEqual((read(out, who)['now'], len(log)), (now, said), pick)
            with mock.patch.object(missions, '_records', return_value=PAST):
                self.assertEqual(M.first(bad, {'money': []}), (bad, []))

    def test_saved_with_an_eye_colour(self):
        """Through the app's own save: an eye colour alone gives the face back, and says whose."""
        p = answers('lucia', 3)['sure'][0]
        kit = next(iter(L.C.OWN['lucia']))
        with mock.patch.object(missions, '_records', return_value=PAST):
            out, log = savedit.apply(dropped('lucia', p), {'charLooks': {'experimental': True, 'lucia': {'repair': 'face'}}})
        self.assertEqual((read(out, 'lucia')['now'], [x['look'] for x in log if x.get('look')]), (p['id'], [p['id']]), kit)


class OnThisComputer(unittest.TestCase):
    """Which saves the app asks (app.looks_before)."""
    def setUp(self):
        self.data = Path(tempfile.mkdtemp(prefix='lookwas_app_'))
        self.addCleanup(shutil.rmtree, self.data, True)
        self.sess = self.data / 'consoles' / 'ps5' / 'sessions' / '20261224-120000'
        self.slot = {'file': SLOT, 'inner': 'SARC0001', 'dir': str(self.sess / 'dec' / SLOT), 'modified': False, 'applied': None}
        self.put(self.sess, 'dec', SLOT, 'SARC0001')
        for p in (mock.patch.dict(app.CACHE, clear=True), mock.patch.object(app, 'DATA', self.data), mock.patch.object(app, 'WEBEDIT', False),
                  mock.patch.dict(app.STATE, {'session': str(self.sess), 'localEdit': False, 'slots': [self.slot]})):
            p.start()
            self.addCleanup(p.stop)

    def put(self, root, *path, data=b'JSAV', when=None):
        p = Path(root).joinpath(*path)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        if when:
            os.utime(p, (1798000000 + when,) * 2)
        return p

    def asked(self):
        with mock.patch.object(W, 'others', side_effect=lambda saves, who: list(saves)) as f:
            app.CACHE.clear()
            got = app.looks_before(self.slot)('lucia')
            app.looks_before(self.slot)('lucia')                               # once a session
            self.assertEqual(f.call_count, 1)
        return [('/'.join(p.relative_to(self.data).parts), near) for p, near in got]

    def test_which_and_in_what_order(self):
        old, S2 = self.sess.parent / '20261201-090000', 'sdimg_SAVEDATASARC0002'
        want = [(self.put(self.sess, 'mod', SLOT, 'SARC0001', when=900), True), (self.put(self.sess, 'dec', S2, 'SARC0002', when=800), True),
                (self.put(old, 'dec', SLOT, 'SARC0001', when=700), True), (self.put(old, 'dec', S2, 'SARC0002', when=600), False),
                (self.put(old, 'recoveries', 'ab' * 12, 'dec', SLOT, 'SARC0001', when=500), True),
                (self.put(self.data, 'decrypted-edits', 'cd' * 12, 'edited', 'SARC0001', when=400), True),
                (self.put(self.data, 'decrypted-edits', 'cd' * 12, 'dec', 'x', 'memory.dat', when=300), False)]
        self.put(old, 'dec', SLOT, 'param.sfo')                                # nothing but saves
        self.put(old, 'mod', SLOT + '.edits.json', 'SARC0001.tmp')
        self.assertEqual(self.asked(), [('/'.join(p.relative_to(self.data).parts), near) for p, near in want])
        with mock.patch.object(app, 'WAS_FILES', 2):
            self.assertEqual(len(self.asked()), 2)

    def test_not_other_peoples_in_web_edit_mode(self):
        self.put(self.sess.parent / '20261201-090000', 'dec', SLOT, 'SARC0001')
        self.put(self.data, 'decrypted-edits', 'cd' * 12, 'edited', 'SARC0001')
        self.put(self.sess, 'mod', SLOT, 'SARC0001')
        with mock.patch.object(app, 'WEBEDIT', True):
            self.assertEqual(self.asked(), [('/'.join((self.sess / 'mod' / SLOT / 'SARC0001').relative_to(self.data).parts), True)])

    def test_the_page_and_the_save_ask_them(self):
        """The section's read, the read after saving and the save itself: somebody only an older download has."""
        who, (p, _) = 'lucia', someone('lucia')
        on, _ = go(save(), who, p, preset=p['id'], parts=ALL)
        self.put(self.sess, 'dec', SLOT, 'SARC0001', data=dropped(who, p))
        self.put(self.sess.parent / '20261201-090000', 'dec', SLOT, 'SARC0001', data=on)
        sure = {'id': '', 'name': '', 'sure': True}
        with mock.patch.object(missions, '_records', return_value=PAST):
            app.CACHE.clear()
            self.assertEqual(app.slot_looks_now(self.slot)['characters'][who]['was'], sure)
            self.assertEqual(app.slot_items(self.slot)['charLooks']['characters'][who]['was'], sure)
            seen = app.looks_before(self.slot)
        with W.scope(seen):
            self.assertEqual(read(L.apply(dropped(who, p), {'experimental': True, who: {'repair': 'face'}})[0], who)['now'], 'unlisted')


if __name__ == '__main__':
    unittest.main()

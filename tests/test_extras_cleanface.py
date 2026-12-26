"""A new face goes in with the sweat and dirt off (charlooks.py CLEAN FACE), on the made-up saves of
test_mandysave_157, with RPGData as a game-written save holds it (floats with six decimals, whole numbers beside)."""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import synth  # noqa: F401  (puts engine/ on the path)
import charlooks as L
import charlooksdata as C
import featurelib as fl
import money
import player as P
import test_mandysave_157 as MS

DIRTY = '{"$0xf81f6a06":5,"$0x0a320cad":0.277580,"$0x1fb56dd2":0.125000,"$0x7f35453e":2364,"$0x00621e80":370}'
CLEAN = '{"$0xf81f6a06":5,"$0x0a320cad":0.000000,"$0x1fb56dd2":0.125000,"$0x7f35453e":0,"$0x00621e80":0}'
MANDY_HEAD = 'da41b1ae'


def save(**rpg):
    """MS.save() with RPGData ({who: its text}) first in the character's entry; both dirty unless said."""
    s = fl.Save(MS.save())
    t = s.text(L.LOOKS)
    for who in ('lucia', 'jason'):
        x = rpg.get(who, DIRTY)
        if x is not None:
            m = L._entry(t, who)
            if L.K_RPG in m:
                t = fl.splice(t, *m[L.K_RPG], x.encode())
            else:
                at = m['$key'][1]
                t = t[:at] + (',"%s":%s' % (L.K_RPG, x)).encode() + t[at:]
    s.set_text(L.LOOKS, t)
    return money.repad(s.build())


def rpg(b, who='lucia'):
    t = fl.Save(b).text(L.LOOKS)
    return bytes(t[slice(*L._entry(t, who)[L.K_RPG])]).decode()


def go(b, who='lucia', **c):
    return L.apply(b, {'experimental': True, who: c})


def others(b, who):
    """Every section but PlayerAppearance and the inventory, and the other character's entry."""
    s = fl.Save(b)
    t = s.text(L.LOOKS)
    m = L._entry(t, 'jason' if who == 'lucia' else 'lucia')
    skip = {s.index(L.LOOKS)} | ({s.index(money.SEC_INV)} if any(e[0] == money.SEC_INV for e in s.ents) else set())
    return [x for i, x in enumerate(s.secs) if i not in skip], {k: bytes(t[a:z]) for k, (a, z) in m.items()}


def a_look(who):
    return next(p['id'] for (w, _), p in sorted(L.PRESETS.items()) if w == who and p.get('gen') and p.get('face') and not L.recipe_of(p))


class CleanFace(unittest.TestCase):
    def test_a_new_face_takes_the_dirt_off_in_the_same_edit(self):
        b = save()
        for who in ('lucia', 'jason'):
            out, log = go(b, who, preset=a_look(who), parts=['face', 'hair'])
            self.assertEqual(rpg(out, who), CLEAN, who)
            self.assertTrue(log[0]['cleaned'])
            self.assertEqual(others(out, who), others(b, who), who)                # nobody else, nothing else
            self.assertEqual(go(out, who, preset=a_look(who), parts=['face', 'hair']), (out, []))

    def test_only_with_a_face(self):
        b, pid = save(), a_look('lucia')
        for c in ({'preset': pid, 'parts': ['hair']}, {'preset': 'own'}):
            out, log = go(b, **c)
            self.assertEqual(rpg(out), DIRTY, c)
            self.assertFalse(any(x.get('cleaned') for x in log), c)

    def test_a_custom_head_and_a_second_looks_face(self):
        b = save()
        out, log = go(b, custom=[{'part': 'head', 'hash': MANDY_HEAD}])
        self.assertEqual((rpg(out), log[0].get('cleaned')), (CLEAN, True))
        ids = [p['id'] for (w, _), p in sorted(L.PRESETS.items()) if w == 'lucia' and p.get('gen') and p.get('face') and p.get('body')][:2]
        out, _ = go(b, preset=ids[0], parts=['body'], faceFrom=ids[1])
        self.assertEqual(rpg(out), CLEAN)

    def test_put_back_gives_the_save_back_byte_for_byte(self):
        """Dirty or clean, either character: the kept copy, sent through JSON as the page keeps it, undoes the look."""
        for x in (DIRTY, CLEAN):
            b = save(lucia=x, jason=x)
            for who in ('lucia', 'jason'):
                own = json.loads(json.dumps(L.read(b)['characters'][who]['own']))
                self.assertEqual('whole' in own and bool(own['whole'].get('fields')), x == DIRTY or who == 'jason', (who, x == DIRTY))
                out, _ = go(b, who, preset=a_look(who))
                self.assertNotEqual(out, b)
                back, _ = go(out, who, restore=own)
                self.assertEqual(back, b, (who, x == DIRTY))

    def test_a_copy_that_isnt_right_is_refused(self):
        own = L.read(save())['characters']['lucia']['own']
        for whole in ({'fields': {'$0x65be54f8': 'true'}}, {'fields': {'$0x0a320cad': 'x'}}, {'cache': []}, {'fields': {}, 'records': {}}):
            with self.assertRaises(fl.FeatureError):
                go(save(), restore={**own, 'whole': whole})

    def test_a_save_that_holds_it_differently_still_gets_the_look(self):
        pid = a_look('lucia')
        for x in ('{}', '{"$0x0a320cad":"wet","$0x7f35453e":4}', '[]', '{"$0x7f35453e":true}', None):
            out, log = go(save(lucia=x), preset=pid, parts=['face'])
            self.assertTrue(log and not log[0].get('cleaned'), x)
            if x is not None:
                self.assertEqual(rpg(out), x)


if __name__ == '__main__':
    unittest.main()

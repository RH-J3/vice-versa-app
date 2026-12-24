# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Someone who isn't among the looks (engine/lookkits.py): a save whose look records hold a face no look here has is read
as that ('unlisted'), not as one whose face the game took away; any look goes over it, the own look goes back, and
nothing of the stranger is left. A save without any face still says so."""
import re
import sys
import unittest
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import synth  # noqa: E402,F401  (puts engine/ on the path)
import charlooks as L  # noqa: E402
import charlooksdata as C  # noqa: E402
import featurelib as fl  # noqa: E402
import items  # noqa: E402
import lookkits as K  # noqa: E402
import test_mandysave_157 as MS  # noqa: E402

ALL = ['face', 'hair', 'body']
MARK = K._MARKS[800:808]                                       # a tattoo of theirs
SWAPPED = ('head', 'eyes', 'eyecaps', 'teeth', 'hair', 'haircolour', 'brows', 'lashes', 'overlay', 'complexion', 'hands', 'feet')


def by_role():
    K.role('')
    out = defaultdict(list)
    for k, r in K._ROLE.items():
        out[r].append(k)
    return out


def stranger(b, who, worn=False, face=True):
    """The save with who's own face, hair and skin swapped for a stranger's in every look record (face False: the head and
    eyes taken out instead, as the game leaves a look it could not draw), worn: their drawn pieces in the worn record too."""
    s, new, edits = fl.Save(b), {}, []
    t, pool = s.text(L.LOOKS), by_role()
    pick = lambda role, k: new.setdefault(k, pool[role][len(new) * 7 % len(pool[role])])    # noqa: E731
    for slot, (span, kits) in L._slots(t, who).items():
        if slot in L.OUTFIT_SLOTS or kits is None or (slot != L.WORN and not any(L.is_head(who, k) for k, _ in kits)):
            continue
        if slot == L.WORN:
            if worn:
                edits.append((span, L._text(kits + [(pick('head', 'worn head'), L.BASE), (pick('hair', 'worn hair'), L.BASE)])))
            continue
        role = {k: C.OWN[who].get(k) for k, _ in kits}
        if face:
            kits = [(pick(role[k], k) if role[k] in SWAPPED else k, st) for k, st in kits] + [(pick('decal', 'decal'), L.BASE), (MARK, L.BASE)]
        else:
            kits = [(k, st) for k, st in kits if role[k] not in L.HEAD_ROLES]
        edits.append((span, L._text(kits)))
    for (a, z), x in sorted(edits, reverse=True):
        t = t[:a] + x + t[z:]
    s.set_text(L.LOOKS, t)
    return s.build()


def looks(b, who):
    return L._slots(fl.Save(b).text(L.LOOKS), who)


class List(unittest.TestCase):
    def test_none_of_it_is_known_elsewhere(self):
        kits = by_role()
        self.assertGreater(len(kits['head']), 1000)
        every = [k for ks in kits.values() for k in ks]
        self.assertEqual(len(every), len(set(every)))
        self.assertTrue(all(re.fullmatch('[0-9a-f]{8}', k) for k in every))
        self.assertLessEqual(set(kits), set(L.GROUP))
        K.mark('')
        self.assertGreater(len(K._MARK), 5000)
        self.assertEqual(len(K._MARK) * 8, len(K._MARKS))
        every += sorted(K._MARK)
        self.assertEqual(len(every), len(set(every)))
        own = {k for w in L.WHO for k in C.OWN[w]}
        looks = {x[0] for p in L.PRESETS.values() for g in list(L.GROUPS) + ['outfit', 'worn', 'pieces'] for x in p.get(g) or ()}
        self.assertFalse([k for k in every if k in L.ROLES or k in own or k in looks or int(k, 16) in items.ITEMS])


class Read(unittest.TestCase):
    def test_someone_else_or_no_one(self):
        b = MS.save()
        self.assertNotEqual(L.read(b)['characters']['lucia']['now'], 'unlisted')
        for who in L.WHO:
            with self.subTest(who):
                c = L.read(stranger(b, who))['characters'][who]
                self.assertEqual((c['problem'], c['now'], c['own']), (None, 'unlisted', None))       # never kept as the own look
                self.assertTrue(c['records'])
                self.assertEqual(c['lookTattoos'], [MARK])
                c = L.read(stranger(b, who, face=False))['characters'][who]
                self.assertEqual((c['problem'], c['now'], c['mend'], c['own']), (None, 'stripped', 'face', None))   # lookmend.py


class Write(unittest.TestCase):
    def test_any_look_over_it_and_the_own_look_back(self):
        b = MS.save()
        for who, other in (('lucia', 'mandy'), ('jason', 'cal')):
            for worn in (False, True):
                for pick in ('own', other):
                    with self.subTest(who=who, worn=worn, pick=pick):
                        odd = stranger(b, who, worn)
                        self.assertTrue(any(K.role(k) for k, _ in looks(odd, who)[L.WORN][1]) == worn)
                        out, _ = L.apply(odd, {'experimental': True, who: {'preset': pick, 'parts': ALL}})
                        self.assertEqual(L.read(out)['characters'][who]['now'], pick)
                        self.assertFalse([k for _, kits in looks(out, who).values() for k, _ in kits or () if K.role(k) or k == MARK])
                        # every piece of the look is there, as it is when the look goes over the own one
                        plain, _ = L.apply(b, {'experimental': True, who: {'preset': pick, 'parts': ALL}})
                        mine, there = {k for g in ALL for k, _ in L.PRESETS[(who, pick)][g]}, looks(out, who)
                        for slot, _, kits in L.records(fl.Save(plain).text(L.LOOKS), who):
                            self.assertTrue(mine & {k for k, _ in kits})
                            self.assertLessEqual(mine & {k for k, _ in kits}, {k for k, _ in there[slot][1]}, '%08x' % slot)


class Page(unittest.TestCase):
    def test_says_so(self):
        app = (ROOT / 'ui' / 'app.js').read_text(encoding='utf-8')
        self.assertEqual(app.count("unlisted: '"), 2)                                                # CL_NOW, both of them
        self.assertIn('${clUnlisted(cw || c, who)}${clMend(', app)                                    # NPC swap: over the ways back


if __name__ == '__main__':
    unittest.main()

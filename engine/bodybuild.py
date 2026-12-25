# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The build of a body in numbers, for the 3D view (read only: nothing here goes into a save).

THE GAME'S RULE
  The game has one body for every woman and one for every man. What makes somebody slim, heavy or strong is in their look: a kit
  for the weight of the whole body (WHOLE, from -1 to 1) or for its muscle (from 0 to 1), and a kit for single parts, the ones
  the body sliders write (charlooks.SLIDERS). The whole body's amount counts for twelve of the parts, and a part with a kit of
  its own has that amount instead. A look with skin for the body and none of these kits is the game's plain body.
  The player's own build is one kit of another kind (BUILD). What it does isn't in any table here; the 3D library's own body
  is drawn with it in. So whoever has it stands there on the player's own body, with the sliders on top.

entry(p)        what a look brings that brings a body: {'build': {}} is the plain one, else with
                'whole': ['Weight' or 'Muscle', amount] and 'parts': {a slider's name: its amount}, each only when there is one.
                {'build': {'own': True}} is a build nobody has read yet: it is drawn as the player's own
now(who, recs)  the same for the body a character's look records hold: {'own': True, 'parts': ...} is the player's own build"""
import bodymatch as BM
import charlooks as L

BUILD = '1e047664'                                            # the layer of the builds
OTHERS = ('4f23a9d1', 'c91ce06d', '3d95302f')                 # the three on it that belong to looks of other characters
WHOLE = {'00cc9f4b': ('Weight', 0.0)}                         # {kit: (what of the whole body, how much)}
for _sign, _kits in ((1, '029a864c c8679107 6624cb13 c0177e17 656a50c6 db2f3af2 4f4ea24f 31c1e632 14e8a1e0 5fa94a74'),
                     (-1, '2dbd62d3 edec524e 975690c4 36fad0fe 4f4dfe20 87c37056 16828a7a 271caca6 1bd112a7 810ae21c')):
    WHOLE.update({k: ('Weight', _sign * i / 10) for i, k in enumerate(_kits.split(), 1)})
WHOLE.update({k: ('Muscle', i / 10) for i, k in enumerate(
    '53f4f9b8 900f9e51 75d96b01 d1812c67 f63c6e35 b452eb93 a1264612 b94a92df b49b8869 c9e0b64b dbae3055'.split())})
PART = {k: (s['name'], a) for s in L.SLIDERS for a, k in s['opts']}


def numbers(kits):
    """{'whole', 'parts'} of the kits that say something about the build, each only when there is one."""
    whole = next((WHOLE[k] for k, _ in kits or () if k in WHOLE), None)
    parts = dict(PART[k] for k, _ in kits or () if k in PART)
    return {**({'whole': list(whole)} if whole else {}), **({'parts': parts} if parts else {})}


def _built(kits):
    return [k for k, _ in kits or () if L.SHAPE_LAYER.get(k) == BUILD]


def entry(p):
    """charlooks.read()'s 'build' of a look for the page (module docstring); {} for one that brings no body."""
    kits = p.get('body') or []
    out = numbers(kits)
    if not out and not _built(kits) and not BM.pair(p['who'], kits):
        return {}
    return {'build': out or ({'own': True} if _built(kits) else {})}


def now(who, recs):
    """charlooks.read()'s 'build' of a character: whose body the look records hold (module docstring)."""
    kits = next((k for s, _, k in recs if s == L.BASE_LOOK), recs[0][2] if recs else None) or []
    out, built = numbers(kits), _built(kits)
    skins = [k for k, _ in kits if BM._at(who, k) in (BM.UPPER, BM.LOWER)]
    theirs = 'whole' in out or any(k in OTHERS for k in built) or any(k not in L.C.OWN[who] for k in skins)
    if any(k not in OTHERS for k in built) or not theirs or built and not out:
        out.pop('whole', None)
        return {'own': True, **out}
    return out

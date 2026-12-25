# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The skin of the body that goes with another character's face (experimental, not tested on a console by us).

THE GAME'S RULE
  A face is a head with a skin picture of its own, and the neck in that picture is painted in one of six colours (TONES). The
  body's skin is two more pieces, the upper and the lower body, and the game gives everybody the two that have the colour of
  their neck: 1,996 of its 2,004 street people wear them so, and all but one of the looks here that bring a body of their own.
  A face put on the player without a body leaves the player's own two on. That is right for a face of their colour, and a line
  at the neck with every other one. bodymatchdata.py says which colour each face has and which two pieces go with it.

{'bodySkin': 'face'}, beside a look's 'preset'
  The look is written as always, and the two pieces of skin that its face needs go in as well: into every look record, one for
  each place, into the outfit worn and into the drawing data, the way they are there for a look that brings a body. The body
  keeps its shape: build, sliders, tattoos and clothes stay as they are.
  * A body that has the colour already stays, the player's own or the one another look brought.
  * Else it is the look's own pair where it has one (its body wasn't taken), else the player's own pair for a face of the
    player's colour, else the pair of that skin whose build is nearest to the player's (the older people's for an old face).
  * A look that brings its own body's skin, and a face that isn't in the table (a costume), are left as they are.
  With the face of a second look ('faceFrom') it goes with that face.
  The skin tone setting (SETTING) is a third thing the game keeps for each person, a number with no picture. A look that has
  one brings it. For the others SHADE is the one a look of that skin has that players use on a console.

{'bodySkin': 'face'} alone
  The same for the person who is on already: the look records keep everything else, and the person is written into the outfit
  worn and the drawing data again, as lookmend's {'repair': 'drawing'} does. With a 'repair' beside it, the face goes back first,
  and then the skin for whoever has it.

  "Put back" takes all of it out again, because the pieces are pieces of looks like any other."""
import bodymatchdata as D
import charlooks as L
import featurelib as fl
import lookmend as LM

TONES = D.TONES
UPPER, LOWER, SETTING = '3817131d', '44925bfd', '2b7f9bc8'                  # the places: upper body, lower body, skin tone setting
OWN = {'lucia': ('olive', '492eee75', '07d27af3'), 'jason': ('rose', 'b9bab173', '25789079')}       # the player's own body
# the setting of a look that players have on their console: Mandy's and Nicole's (both skins), Andrea's, Tal Sr's, Vicki's. No
# look of a deep skin is among them: it is the most common one there
SHADE = {'porcelain': '3f39c350', 'rose': '14e0819e', 'sand': '14e0819e', 'olive': 'da9a45cf', 'brown': '14e0819e', 'deep': '5ae6bca3'}
_T = {}


def _table(who):
    """({head: (tone, older)}, {a body's piece: its tone}, {(tone, older): (upper, lower)}), made once."""
    if who not in _T:
        heads = {k: t for t, kits in D.HEADS[who].items() for k in kits.split()}
        tone, up, low = OWN[who]
        heads.update({k: (tone, 0) for k, r in L.C.OWN[who].items() if r == 'head'})
        skin, pairs = {up: tone, low: tone}, {(tone, 0): (up, low)}
        for tone, older, _build, up, low in D.BODIES[who]:
            skin[up] = skin[low] = tone
            pairs.setdefault((tone, older), (up, low))
        _T[who] = heads, skin, pairs
    return _T[who]


def _at(who, kit):
    """UPPER or LOWER for a piece that goes there, SETTING for a skin tone setting, else None. (Lucia has one more piece of skin
    for either half of the body, at places of their own: those are never touched.)"""
    role = L._role(who, kit)
    if role == 'complexion':
        return SETTING
    return LM.place(who, kit) if role in ('hands', 'feet') and LM.place(who, kit) in (UPPER, LOWER) else None


def face_tone(who, kits):
    """(tone, whether it is an older person's) of the head among these kits, or None: no head, or one the table hasn't."""
    heads = _table(who)[0]
    return next((heads[k] for k, _ in kits or () if k in heads), None)


def pair(who, kits):
    """(upper, lower): the two pieces of a body's skin among these kits, or None when one is missing."""
    got = {}
    for k, _ in kits or ():
        got.setdefault(_at(who, k), k)
    return (got[UPPER], got[LOWER]) if UPPER in got and LOWER in got else None


def pair_tone(who, two):
    """The tone both pieces of a pair have, or None."""
    skin = _table(who)[1]
    a, z = (skin.get(k) for k in two or (None, None))
    return a if a == z else None


def entry(p):
    """charlooks.read()'s numbers of a look, for the page: 'tone' of its face and 'bodyTone' of the skin it brings for the body
    (places in TONES; -1 for one that is none of them), each only when there is one."""
    who = p['who']
    face, two = face_tone(who, p.get('face')), pair(who, p.get('body'))
    out = {'tone': TONES.index(face[0])} if face else {}
    if two:
        t = pair_tone(who, two)
        out['bodyTone'] = TONES.index(t) if t else -1
    return out


def now(who, recs):
    """charlooks.read()'s 'skin' of a character: the same two numbers for what the look records hold, None for what isn't known
    and for the player's own face. A body without a skin of its own there is the player's own."""
    kits = _base(recs)
    face, bare = face_tone(who, kits), not any(_at(who, k) in (UPPER, LOWER) for k, _ in kits)
    t = OWN[who][0] if bare else pair_tone(who, pair(who, kits))
    return {'face': TONES.index(face[0]) if face and not _mine(who, kits) else None, 'body': TONES.index(t) if t else None}


def off(t, who):
    """Whether somebody else's face is on over a body of another colour."""
    n = now(who, L.records(t, who))
    return n['face'] is not None and n['face'] != n['body']


def _mine(who, kits):
    """Whether the head among these kits is the player's own."""
    return any(L.C.OWN[who].get(k) == 'head' for k, _ in kits)


def _base(recs):
    """The kits of the look record the game takes the look from."""
    return next((k for s, _, k in recs if s == L.BASE_LOOK), recs[0][2] if recs else None) or []


def settle(t, who, choice):
    """A pick with 'bodySkin' as charlooks.plan() and extras() take it: with 'skins' in its look (module docstring), or as it is
    when that look or its face has nothing to do with this. 'new': the save has another skin on that body until now."""
    p, parts = choice[1]
    if p.get('whole') or p.get('rawworn') or L.recipe_of(p):  # (written whole, the way a working save holds them)
        return choice
    alone, base = p.get('repair') == 'drawing', _base(L.records(t, who))
    kits = p['face'] if 'face' in parts and not alone else base
    face, brings = face_tone(who, kits), pair(who, p.get('body')) if not alone else None
    if alone and (not face or _mine(who, kits)):
        raise fl.FeatureError('no_look')                      # nobody else's face is on, or one that no table has
    if brings and 'body' in parts or not face and not brings:
        return choice
    here = pair(who, base)
    if face and pair_tone(who, here) == face[0]:
        two = here
    elif brings and (not face or pair_tone(who, brings) == face[0]):
        two = brings
    else:
        pairs = _table(who)[2]
        two = pairs.get(face) or pairs[face[0], 0]
    # the setting: the look's own, or the one a person who is on brought, stays
    own = all(L.C.OWN[who].get(k) for k in two)               # (the game has two pairs of Lucia's own)
    has = [k for k, _ in kits if _at(who, k) == SETTING]
    if alone:
        has = [k for k in has if L.C.OWN[who].get(k) is None]
    setting = None if has or not face else LM.LOOK[who].get(SETTING) if own else SHADE[face[0]]
    p = {**p, 'skins': {'pair': two, 'own': own, 'setting': setting, 'tone': face[0] if face else None, 'new': two != here}}
    if p.get('community'):                                    # (a saved look lists the order of its drawing data itself)
        p['zone'] = list(p['zone']) + [k for k in two if k not in p['zone'] + p['after'] + p['looked']]
    return (choice[0], (p, parts)) + tuple(choice[2:])


def put(who, kits, p, parts):
    """A look record's kits with p's 'skins' in: each piece where the record had one for that place, or by the look's own pieces.
    kits as they are without 'skins'."""
    s = p.get('skins')
    if not s:
        return kits
    want, out = dict(zip((UPPER, LOWER), s['pair'])), []
    for k, st in kits:
        at = _at(who, k)
        if at in (UPPER, LOWER):
            if at in want:                                    # (a second piece for the same place goes)
                new = want.pop(at)
                out.append((k, st) if k == new else (new, L.BASE))
        else:
            out.append((k, st))
    if want:                                                  # a record without: before the look's own body, else after its face
        body = {k for k, _ in p.get('body') or []} if 'body' in parts else ()
        i = next((i for i, (k, _) in enumerate(out) if k in body), None)
        i = _behind_face(who, out, p, parts) if i is None else i
        out[i:i] = [(want[at], L.BASE) for at in (UPPER, LOWER) if at in want]
    have = [k for k, _ in out if _at(who, k) == SETTING]
    if s['setting'] and have != [s['setting']] and not (s['own'] and have):
        out = [x for x in out if x[0] not in have]
        i = _behind_face(who, out, p, parts)
        out[i:i] = [(s['setting'], L.BASE)]
    return out


def _behind_face(who, kits, p, parts):
    """The place in a record behind the pieces of the look's face, or behind the head when the look brings none."""
    face = {k for k, _ in p.get('face') or []} if 'face' in parts and p.get('repair') is None else ()
    at = [i for i, (k, _) in enumerate(kits) if k in face] or [i for i, (k, _) in enumerate(kits) if L.is_head(who, k)]
    return at[-1] + 1 if at else len(kits)


def worn(who, kits, p):
    """The outfit worn, with p's 'skins' among the drawn pieces of the look, in the order charlooks.worn_roles() has them. The
    player's own two aren't in it: the game draws those by itself."""
    s = p['skins']
    out = [(k, st) for k, st in kits if _at(who, k) not in (UPPER, LOWER) or s['own'] and L.C.OWN[who].get(k)]
    if s['own']:
        return out
    order = L.worn_roles(who)
    rank = lambda k: order.index(L.ROLES[k]) if k not in L.C.OWN[who] and L.ROLES.get(k) in order else None      # noqa: E731
    for kit in sorted(s['pair'], key=rank):
        before = [i for i, (k, _) in enumerate(out) if rank(k) is not None and rank(k) < rank(kit)]
        after = [i for i, (k, _) in enumerate(out) if rank(k) is not None and rank(k) > rank(kit)]
        out.insert(before[-1] + 1 if before else after[0] if after else len(out), (kit, L.BASE))
    return out

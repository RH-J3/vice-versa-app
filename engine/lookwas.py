# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Whose face the game took out of a save (experimental, not tested on a console).

lookmend.py puts a lost face back. The game takes one out when it can't draw the person a look put on, so the face that
belongs there is that person's, and the player's own only where nobody can tell who it was. guess() finds out from:

WHAT IS LEFT IN THE SAVE (traces)
  The head, the eyes, the hands, the feet and mostly the hair go. The rest of that person stays: the shape of the body,
  layers of skin and make-up, brows, lashes, their colours (players' public reads of such saves, December 2026: 20 of a
  look's 28 pieces were still there). A piece one look has says who it was, one half the town has says little, so each
  weighs log2(looks / looks that have it). told() weighs every look on the list: for it what is left and is in the look;
  against it, twice, what is left and isn't (not what the Barber or the body sliders may have put there), and half of
  what of it should still be there and is gone.

THE OTHER SAVES ON THIS COMPUTER (app.py, looks_before)
  Another save of the same download, an older one or an edited copy still has the whole person, someone no look here
  holds too. scope() hands them over newest first; they are read when a face is missing and only then. One that what is
  left in this save speaks against isn't taken, nor one that somebody on the list fits clearly better than, and where
  nothing is left only one from the same place is.

guess() answers {'look': the look to put back, 'sure': True}, or {'maybe': [looks]} when a few fit alike and the page has
to ask, or None. {'repair': 'face'} (lookmend.py) then puts back the one that is sure, whole, with what the game needs to
draw it (put); {'repair': 'own'} always gives the player's own look, without what is left of that person (theirs)."""
import contextlib
import contextvars
import functools
import hashlib
import math

import charlooks as L
import featurelib as fl
import lookkits as LK
import lookmend as M
import money

GOES = ('head', 'eyes', 'hands', 'feet', 'hair', 'brows', 'lashes')       # says nothing when it is gone
MAYBE = 6                                                   # as many looks as the page shows to choose from
CLEAR = 3.0                                                 # how far ahead of the next look the one that is sure is,
ENOUGH = 10.0                                               # and what its face and hair have to weigh, in two pieces or more
NOTHING = 8.0                                               # what may be gone of a look when no trace of it is left
KEPT = 8                                                    # looks of other saves, the newest, that are asked

_SEEN = contextvars.ContextVar('lookwas_seen', default=None)


@contextlib.contextmanager
def scope(seen):
    """For this block, on this thread: seen(who) gives [(look, near)] of the other saves here, newest first: the look of
    somebody else that character has there (of()), and whether that save is from the same place as the one open."""
    token = _SEEN.set(seen)
    try:
        yield
    finally:
        _SEEN.reset(token)


@functools.lru_cache(None)
def _own(who):
    return frozenset(L.C.OWN[who]) | {k for kits in M.PLACES[who].values() for k in kits.split()}


def pieces(who, p):
    """{piece: its role} of what tells a look from the player's own."""
    return {k: L.ROLES.get(k) or LK.role(k) for g in L.GROUPS for k, _ in p[g] if k not in _own(who)}


@functools.lru_cache(None)
def _people(who):
    """({look id: pieces()} of everyone on the list, {piece: what it weighs}, {pieces the Barber or the sliders have too})."""
    looks = {pid: pieces(who, p) for (w, pid), p in L.PRESETS.items() if w == who and pid != 'own'}
    count = {}
    for kits in looks.values():
        for k in kits:
            count[k] = count.get(k, 0) + 1
    return (looks, {k: math.log2(len(looks) / n) for k, n in count.items()},
            {k for k in count if L._bkind(who, k) or k in L.SLIDER_KITS})


def traces(t, who):
    """The pieces of other people still in the records the game keeps with the face, in what is worn and in what it is
    drawn with."""
    held = {k for slot, (_, kits) in L._slots(t, who).items() if slot in (*M.FACE_SLOTS, L.WORN) for k, _ in kits or ()}
    try:
        cache = L.worn_state(t, who)['cache']
        held |= {L._kitid(e) for e in (cache[1] if cache else ())}
    except fl.FeatureError:
        pass
    known = _people(who)[1]
    return {k for k in held if k not in _own(who) and (k in known or LK.role(k))}


def _weigh(who, left, p, kits=None):
    """(score, for it, against it, the weights of the face and the hair among what is for it) of a look."""
    looks, weight, sold = _people(who)
    kits = pieces(who, p) if kits is None else kits
    w = lambda k: weight.get(k, math.log2(len(looks)))      # noqa: E731  (a piece no look here has: as rare as they get)
    hits = [k for k in left if k in kits]
    against = sum(w(k) for k in left if k not in kits and k not in sold)
    gone = sum(w(k) for k, role in kits.items() if k not in left and role not in GOES and M.place(who, k) != M.AT['colour'])
    face = {k for g in ('face', 'hair') for k, _ in p[g]}
    yes = sum(w(k) for k in hits)
    return yes - gone / 2 - 2 * against, yes, against, [w(k) for k in hits if k in face and k not in sold], gone


def told(who, left):
    """(the look that what is left tells, or None, [every look that fits as well or nearly, best first])."""
    rows = [(_weigh(who, left, L.PRESETS[(who, pid)], kits), L.PRESETS[(who, pid)])
            for pid, kits in _people(who)[0].items() if not left.isdisjoint(kits)]
    rows.sort(key=lambda r: -r[0][0])
    near = [p for r, p in rows if r[0] > 0 and r[0] > rows[0][0][0] - CLEAR]
    if not near:
        return None, []
    _, yes, against, face, _ = rows[0][0]
    return near[0] if len(near) == 1 and len(face) > 1 and sum(face) >= ENOUGH and against <= yes / 2 else None, near


def theirs(t, who):
    """What is left of the lost person in the records, to take out when the player's own face goes back there: everything of
    other people's, and what the Barber and the body sliders have too only where somebody the rest fits has it."""
    left = traces(t, who)
    looks, _, sold = _people(who)
    near = set().union(*(looks[p['id']] for p in told(who, left)[1]))
    return {k for k in left if k not in sold or k in near}


def shown(who, left):
    """The look whose head is still in what is worn or drawn (left: traces()), or None: the one on the list that has every
    piece left, else those pieces, with the rest of the listed look that has the most of them ('like'). Without one the
    brows, the lashes and the colour of the hair are the player's own where nothing left has them: a save has no drawing
    data for those, so nothing says that this person had none."""
    heads = {k for k in left if (L.ROLES.get(k) or LK.role(k)) == 'head'}
    if not heads:
        return None
    rows = [(_weigh(who, left, L.PRESETS[(who, pid)], kits), L.PRESETS[(who, pid)])
            for pid, kits in _people(who)[0].items() if not heads.isdisjoint(kits)]
    best, like = max(rows, key=lambda r: r[0][0], default=(None, None))
    if like and not best[2]:
        return like
    p = {g: [[k, L.BASE] for k in sorted(left) if L.group_of(who, k) == g] for g in L.GROUPS}
    taken = {M.place(who, k) for g in L.GROUPS for k, _ in p[g]} - {None}
    for g in L.GROUPS if like else ():
        p[g] += [list(x) for x in like[g] if x[0] not in left and M.place(who, x[0]) not in taken]
    for at in () if like else ('brows', 'lashes', 'colour'):
        kit = M.LOOK[who].get(M.AT[at])
        if M.AT[at] not in taken and kit and L.group_of(who, kit):
            p[L.group_of(who, kit)].append([kit, L.BASE])
    return _made(who, p, like)


def fits(who, left, p, near):
    """Whether what is left in this save goes with a look another save has (near: a save from the same place)."""
    _, yes, against, _, gone = _weigh(who, left, p)
    if not left:
        return near and gone <= NOTHING
    return yes > 0 and against <= yes / 2 and gone <= 3 * yes


def of(t, who):
    """The look of somebody else this save has the character in, or None: the one on the list where it is that one, else as
    it is there."""
    try:
        p = M.person(t, who)
    except fl.FeatureError:
        return None
    recs = L.records(t, who)
    held = {k for _, _, kits in recs for k, _ in kits or ()}
    q = L._preset(who, L.now(who, recs) or '')
    if q and q['id'] != 'own' and {k for k, _ in q['face'] if k not in _own(who)} <= held:
        return q
    return _made(who, p, q if q and q['id'] != 'own' else None)


def others(saves, who):
    """[(look, near)] of the saves ([(path, near)], the newest first) that have the character as somebody else: each look
    once, KEPT at most."""
    out = {}
    for path, near in saves:
        try:
            b = path.read_bytes()
            p = of(fl.Save(b).text(L.LOOKS), who) if b[:4] == b'JSAV' else None
        except (OSError, fl.FeatureError, money.SaveError, ValueError, KeyError, IndexError, TypeError):
            continue
        if p:
            old = out.get(p['id'])
            out[p['id']] = (p, near or bool(old and old[1]))
            if len(out) == KEPT:
                break
    return list(out.values())


def _made(who, p, like=None):
    """A look out of pieces found in a save ({group: [[kit, state]]}), as charlooks.py takes one of somebody else: the
    player's own teeth and layers of skin stay where it has none. like: whose the pieces are."""
    p = {**{g: p[g] for g in L.GROUPS}, 'name': like['name'] if like else '', 'model': '', 'who': who, 'src': 'game', 'outfit': [], 'like': like}
    p['id'] = 'was_' + hashlib.sha1(','.join(k for g in L.GROUPS for k, _ in p[g]).encode()).hexdigest()[:10]
    p['worn'] = L.worn_of(p)
    return p


def emptied(t, who):
    """Whether no record the game keeps the face in holds a piece of any look: then nothing in the save tells."""
    return not any(L.group_of(who, k) for slot, (_, kits) in L._slots(t, who).items() if slot in M.FACE_SLOTS
                   for k, _ in kits or ())


def _one(p):
    """The answer for one look: the few that are written with their clothes or without a face of their own are asked."""
    return {'maybe': [p]} if p.get('whole') or p.get('rawworn') else {'look': p, 'sure': True}


def guess(t, who):
    """Whose face a save lost (module docstring), or None: also while a record still has one."""
    if L.records(t, who):
        return None
    left = traces(t, who)
    p = shown(who, left)
    if p:
        return _one(p)
    was, near = told(who, left)
    score = lambda p: _weigh(who, left, p)[0]      # noqa: E731
    seen = _SEEN.get()
    for p, close in seen(who) if seen else ():
        if (fits(who, left, p, close) or not left and close and emptied(t, who)) and not (near and score(p) <= score(near[0]) - CLEAR):
            return _one(p)
    if was:
        return _one(was)
    return {'maybe': near} if 0 < len(near) <= MAYBE else None


def put(b, t, who):
    """(look, parts) that {'repair': 'face'} puts back, or None when nobody is sure. Hair that isn't that person's stays: it
    is from the Barber, in the record or, where the game took that out too, in the inventory."""
    got = guess(t, who)
    if not got or not got.get('sure'):
        return None
    p = got['look']
    hair = {k for slot, (_, kits) in L._slots(t, who).items() if slot in M.FACE_SLOTS for k, _ in kits or ()
            if M.place(who, k) == M.AT['style']}
    keeps = hair.isdisjoint(k for k, _ in p['hair']) if hair else 'like' not in p and 'style' in M.bought(b, who)
    return p, [g for g in L.GROUPS if p[g] and not (g == 'hair' and keeps)]


def said(t, who):
    """guess() for the page: {'id': the look's, or '' for one that isn't on the list, 'name', 'sure': True} or {'maybe':
    [{'id', 'name'}]}; None for nothing."""
    got = guess(t, who)
    if not got:
        return None
    one = lambda p: {k: (p if 'like' not in p else p['like'] or {'id': ''}).get(k, '') for k in ('id', 'name')}      # noqa: E731
    return {**one(got['look']), 'sure': True} if got.get('sure') else {'maybe': [one(p) for p in got['maybe']]}

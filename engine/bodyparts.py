# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Face and body: one part of Lucia or Jason at a time, eyebrows, lashes, teeth, beard, body hair (EXPERIMENTAL, NOT
TESTED ON A CONSOLE).

WHAT IT DOES
  A look in the save is a list of pieces, one for each place on the body (lookmend.place). This puts another of the game's
  own pieces on one place: the piece people in the game wear there, for the same body (bodypartsdata.PIECES, made by name;
  nothing for a child or an animal, and the two bare-body places are never touched).
    * In every look record with a face (charlooks.records; saved outfits never), the piece on that place gets the new id
      where it stands. A record without one there gets it behind the pieces next to it (NEXT); 'none' takes it out.
    * The same in the outfit the character wears, when that holds a piece for the place (somebody else's look does).
    * The data the game draws the piece from goes into the entry's render cache, the way eyecolour.py does it (players
      saw that work on a PS5 for the eyes): where the old piece's was, else into the first empty place of the second zone.
      In a full one it goes in front of the first tattoo or make-up, and the rest moves up behind entry 22, as charlooks lays
      a look out. The pieces the two start the game with need none.
  Pieces the Barber sells or the story has are written by the Barber (barber.py), and the page sends them there.

THE WAY BACK: the old piece on that place again gives the look as it was, byte for byte (a piece that stood in the save without
  its drawing data gets that too). Every write is read back and tried backwards before it counts: only the pieces asked for are
  different, every other section is the same bytes.

EDIT {'experimental': True, who: {kind: id or 'none'}}
REFUSED (FeatureError, nothing written): bad_request, experimental_off, not_offered (a piece or a kind this version doesn't
  have for them), no_look (no face in their look: Play as puts it back), looks_layout, verify_failed."""
import json
import re

import bodypartsdata as D
import charlooks as L
import featurelib as fl
import lookmend

FEATURE = 'bodyparts'
WHO = L.WHO
NAMES = {'lucia': 'Lucia', 'jason': 'Jason'}
KIND = {'brows': 'Eyebrows', 'browColour': 'Eyebrow colour', 'lashes': 'Eyelashes', 'lowerLashes': 'Lower lashes', 'beard': 'Beard',
        'beardColour': 'Beard colour', 'teeth': 'Teeth', 'grillz': 'Grillz', 'chestHair': 'Chest hair', 'bodyHair': 'Body hair',
        'armpitHair': 'Armpit hair', 'legHair': 'Leg hair'}
OPTIONAL = frozenset(('lowerLashes', 'beard', 'grillz', 'chestHair', 'bodyHair', 'armpitHair', 'legHair'))    # may be none at all
# kind -> the places whose piece a new one goes behind, in a record that has none on its own place
NEXT = {'lowerLashes': ('83a664e7',), 'beard': ('7c50ad43', '83bc550a', '864b03ae'), 'beardColour': ('44d2709f', '83bc550a', '864b03ae'),
        'browColour': ('7c50ad43',), 'grillz': ('96edae5c',), 'brows': ('83a664e7',), 'lashes': ('7c50ad43',), 'teeth': ('ea24b45e',),
        'chestHair': ('904bb7ce', '44925bfd'), 'bodyHair': ('904bb7ce', '44925bfd'), 'armpitHair': ('904bb7ce', '44925bfd'),
        'legHair': ('44925bfd',)}
SOFT = frozenset(('decal', 'overlay', 'tattoo', 'bodydecal'))         # what makes room in a full cache: a look shows without
PIECE = {w: {k: {r[0]: r for r in rows} for k, rows in kinds.items()} for w, kinds in D.PIECES.items()}


def text(row):
    """'Flat 2 (short)': a piece in words."""
    more = [x if not x.isdigit() else 'length ' + x for x in row[3].split('|') if x]
    return row[1] + (' %d' % row[2] if row[2] else '') + (' (%s)' % ', '.join(more).lower() if more else '')


_AT = {w: {k: D.PLACE[kind] for kind, rows in kinds.items() for k in rows} for w, kinds in PIECE.items()}


def place(who, kit):
    """The place of a piece: one on offer here by its kind, any other by the drawing data, the player's own and the Barber's
    as lookmend.place has them (which takes a colour of the eyebrows for one of the hair)."""
    if kit not in _AT[who]:
        own = any(kit in kits.split() for kits in lookmend.PLACES[who].values())
        m = None if own else re.search(rb'"\$0xb53667be":\{"\$data":"0x([0-9a-f]{8})"\}', L.CUSTOM_CACHE.get(kit) or b'')
        _AT[who][kit] = m.group(1).decode() if m and m.group(1) != b'00000000' else lookmend.place(who, kit)
    return _AT[who][kit]


def _need(who, kind, kit):
    """The drawing data a piece takes, or None: the ones they start the game with take none."""
    return None if D.OWN[who].get(kind) == kit else L.CUSTOM_CACHE.get(kit)


def _on(who, kits, kind):
    """Which of a record's pieces are on this kind's place."""
    return [i for i, (k, _) in enumerate(kits) if place(who, k) == D.PLACE[kind]]


def _put(who, kits, kind, kit, add):
    """A record's pieces with `kit` (None: nothing) on the kind's place. add: put it in where there was none."""
    at = _on(who, kits, kind)
    if at:
        first, new = at[0], list(kits)
        if kit is not None:
            new[first] = (kit, kits[first][1] if kits[first][0] == kit else L.BASE)
        return [x for i, x in enumerate(new) if i not in at or (i == first and kit is not None)]
    if kit is None or not add:
        return list(kits)
    i = max((i for i, (k, _) in enumerate(kits) if place(who, k) in NEXT[kind]), default=len(kits) - 1)
    return kits[:i + 1] + [(kit, L.BASE)] + kits[i + 1:]


def _flow(entries, seq):
    """The cache with this sequence of filled entries behind the first zone: ten, the one the game keeps there, the rest."""
    a, b = L.CACHE_A, L.CACHE_B
    return entries[:a] + seq[:b] + [L.EMPTY_ENTRY] * max(0, b - len(seq)) + [entries[a + b]] + seq[b:]


def _add(who, es, data, colour):
    """The cache with one more entry: in the first empty place of the second zone, or in front of the first tattoo or make-up of a
    full one, the rest moving up."""
    a, b = L.CACHE_A, L.CACHE_B
    zone, rest = es[a:a + b], es[a + b + 1:]
    if L.EMPTY_ENTRY in zone:
        i = a + zone.index(L.EMPTY_ENTRY)
        return es[:i] + [data] + es[i + 1:]
    soft = next((i for i, e in enumerate(zone) if L._role(who, L._kitid(e)) in SOFT), None)
    seq = zone + rest
    i = len(seq) if soft is None or colour else soft
    return _flow(es, seq[:i] + [data] + seq[i:])


def _take(who, es, i, colour):
    """The cache without entry i, in the way that _add gives it back where it was: the rest moved up, or its place left empty."""
    a, b = L.CACHE_A, L.CACHE_B
    hole = es[:i] + [L.EMPTY_ENTRY] + es[i + 1:] if i < a + b else es[:i] + es[i + 1:]
    ways = [hole]
    if es[a + b + 1:]:
        ways.insert(0, _flow(es, [e for x, e in enumerate(es) if x >= a and x not in (i, a + b) and e != L.EMPTY_ENTRY]))
    return next((w for w in ways if _add(who, w, es[i], colour) == es), ways[-1])


def _cache(who, entries, swaps):
    """The cache with [(the data of the pieces that go, the new piece's data or None, is it a colour)] done, one kind at a time: a new
    piece takes the place of the old one, wherever that is."""
    a, b = L.CACHE_A, L.CACHE_B
    es = list(entries)
    for out, put, colour in swaps:
        at = [i for i, e in enumerate(es) if i >= a and i != a + b and e in out]
        if put is not None and at and put not in es:
            es[at.pop(0)], put = put, None
        for i in reversed(at):
            es = _take(who, es, i, colour)
        if put is not None and put not in es:
            es = _add(who, es, put, colour)
    return es


def _edits(t, who, want):
    """[(start, end, new bytes)] of one character's picks {kind: piece or None}, and {kind: what was there}."""
    recs = L.records(t, who)
    if not recs:
        raise fl.FeatureError('no_look', who)
    if any(kits is None for _, _, kits in recs):
        raise fl.FeatureError('looks_layout', who)
    st = L.worn_state(t, who)
    worn = st['kits'] if st['kits'] and st['kits'][1] is not None else None
    lists = [(span, kits, True) for _, span, kits in recs] + ([(worn[0], worn[1], False)] if worn else [])
    was, new = {}, []
    for span, kits, add in lists:
        if L._text(kits) != bytes(t[span[0]:span[1]]):
            raise fl.FeatureError('looks_layout', who)
        got = kits
        for kind, kit in want.items():
            for i in _on(who, got, kind):
                was.setdefault(kind, got[i][0])
            got = _put(who, got, kind, kit, add)
        new.append((span, kits, got))
    cuts = [(span[0], span[1], L._text(got)) for span, kits, got in new if got != kits]
    if st['cache']:
        span, entries = st['cache']
        if len(entries) < L.CACHE_N:
            raise fl.FeatureError('looks_layout', 'cache')
        held = {k for _, _, got in new for k, _ in got} | L.saved_kits(t, who)
        swaps = []
        for kind, kit in want.items():
            old = {kits[i][0] for _, kits, _ in new for i in _on(who, kits, kind)} - held
            swaps.append(([x for x in (_need(who, kind, k) for k in old) if x], _need(who, kind, kit) if kit else None, kind.endswith('Colour')))
        es = _cache(who, entries, sorted(swaps, key=lambda x: x[2]))
        if es != entries:
            cuts.append((span[0], span[1], b'[' + b','.join(es) + b']'))
    return cuts, was


def _cut(t, cuts):
    for x, y, nb in sorted(cuts, key=lambda c: -c[0]):
        t = t[:x] + nb + t[y:]
    return t


def _norm(edit):
    if not isinstance(edit, dict) or set(edit) - {'experimental', *WHO}:
        raise fl.FeatureError('bad_request')
    if edit.get('experimental') is not True:
        raise fl.FeatureError('experimental_off')
    want = {}
    for who in WHO:
        c = edit.get(who)
        if c is None:
            continue
        if not isinstance(c, dict) or not all(isinstance(v, str) for v in c.values()):
            raise fl.FeatureError('bad_request', who)
        for kind in D.PIECES[who]:                                      # (a fixed order, whatever the page's is)
            if kind not in c:
                continue
            kit = c[kind].lower()
            if kit == 'none' and kind in OPTIONAL:
                kit = None
            elif kit not in PIECE[who][kind]:
                raise fl.FeatureError('not_offered', c[kind][:16])
            want.setdefault(who, {})[kind] = kit
        if set(c) - set(D.PIECES[who]):
            raise fl.FeatureError('not_offered', who)
    if not want:
        raise fl.FeatureError('bad_request')
    return want


def _section(s):
    try:
        return s.text(L.LOOKS)
    except Exception as e:
        raise fl.FeatureError('looks_layout', 'section') from e


def apply(b, edit):
    """-> (bytes, log). The same edit twice changes nothing."""
    want = _norm(edit)
    s = fl.Save(b)
    t0 = t = _section(s)
    log = []
    for who, picks in want.items():
        before = t
        cuts, was = _edits(t, who, picks)
        t = _cut(t, cuts)
        if t == before:
            continue
        # read back: what was asked for is on, and the old pieces again give what was there
        left, _ = _edits(t, who, picks)
        back, _ = _edits(t, who, {k: was.get(k) for k in picks})
        now = dict(L.records(t, who)[0][2])
        if _cut(t, left) != t or any(k is not None and k not in now for k in picks.values()):
            raise fl.FeatureError('verify_failed', who)
        exact = _cut(t, back) == before
        for kind, kit in picks.items():
            if was.get(kind) == kit and not _edits(before, who, {kind: kit})[0]:
                continue
            name = 'none' if kit is None else 'own' if kit == D.OWN[who].get(kind) else text(PIECE[who][kind][kit])
            log.append({'what': FEATURE, 'feature': FEATURE, 'step': kind, 'character': who, 'experimental': True, 'kit': kit, 'from': was.get(kind),
                        'exact': exact, 'label': '%s (%s): %s. Experimental, not tested on a console.' % (KIND[kind], NAMES[who], name)})
    if t == t0:
        return b, []
    try:
        json.loads(t)
    except ValueError as e:
        raise fl.FeatureError('verify_failed') from e
    s.set_text(L.LOOKS, t)
    out = s.build()
    s0, s2 = fl.Save(b), fl.Save(out)
    ei = s0.index(L.LOOKS)
    if len(s0.secs) != len(s2.secs) or any(x != y for i, (x, y) in enumerate(zip(s0.secs, s2.secs)) if i != ei):
        raise fl.FeatureError('verify_failed')
    return out, log


# ---------------------------------------------------------------- what the page shows
def _barber(who):
    """{kind: {piece: the Barber's own id of it}} of what the Barber writes."""
    import barber
    out = {}
    for kind in ('brows', 'lashes', 'beard', 'beardColour'):
        out[kind] = {x['wears']: x for x in barber.OFFER[who].get(kind) or []}
    return out


def _rows(who):
    """{kind: [{id, name, n, more, pic, group, barber (the Barber's id), own}]}: every piece of a kind, the ones they start with first."""
    sells, out = _barber(who), {}
    for kind, rows in D.PIECES[who].items():
        sold, got = dict(sells.get(kind) or {}), []
        for kit, name, n, more, pic, group in rows:
            b = sold.pop(kit, None)
            x = {'id': kit, 'name': name, 'pic': pic}
            x.update({k: v for k, v in (('n', n), ('more', more), ('group', group)) if v})
            if b:
                x['barber'] = b['id']
                if name != 'Own':
                    x['called'] = b['name']                             # (the Barber's own name for it, already in every language)
            if kit == D.OWN[who].get(kind):
                x['own'] = True
            got.append(x)
        # the story's own beards are on nobody's street list: only the Barber has them
        got[:0] = [{'id': k, 'name': b['name'], 'called': b['name'], 'barber': b['id'], 'pic': b.get('model') or '', 'group': 'Story'} for k, b in sold.items()]
        out[kind] = got
    return out


_ROWS = {}


def read(b):
    """{'kinds': [[kind, name, may it be none]], who: {'now': {kind: piece or None}, 'why': '' or why nothing can be picked, 'rows': {...}}}"""
    out = {'kinds': [[k, KIND[k], k in OPTIONAL] for k in KIND]}
    try:
        t = fl.Save(b).text(L.LOOKS)
    except Exception:
        t = None
    for who in WHO:
        if who not in _ROWS:
            _ROWS[who] = _rows(who)
        now, why = {}, 'looks_layout'
        if t is not None:
            try:
                recs = L.records(t, who)
                why = '' if recs and all(k is not None for _, _, k in recs) else 'no_look' if not recs else 'looks_layout'
                base = next((k for s, _, k in recs if s == L.BASE_LOOK), recs[0][2] if recs else None) if not why else None
                for kind in D.PIECES[who]:
                    on = _on(who, base or [], kind)
                    now[kind] = base[on[0]][0] if on else None
            except fl.FeatureError as e:
                why = re.sub(r'\W.*', '', str(e)) or 'looks_layout'
        out[who] = {'now': now, 'why': why, 'rows': _ROWS[who]}
    return out

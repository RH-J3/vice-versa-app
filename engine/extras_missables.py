# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Missable clothes: reopen the Key Lento and Port Gellhorn yard sales once the game has closed them, and give the two
clothing prizes a player can miss for good (the Rusty Anchor prize, the Delights Cap). EXPERIMENTAL, not tested on an
Xbox. Tried by a player on a PS5, with Save Garage's own engine modules. The two
sales are named in gamelabels.

YARD SALES (ScriptSaveBlock 24d043f2 / ScriptShops 7459c1a4 / 45a134ec / DisabledShopEntrySaveData 87ffdb7d)
  The list is one row per shop the game turned off: {"$0xe30a73b2":{"$data":"0x%08x"}}. A real Xbox save
  (Chapter 3) holds Key Lento Yard Sale 903454c4, Island Dreams Boat Charters b6854c5f and Port Gellhorn Yard Sale
  d7118077. An empty list is the game's one empty row (the id 0x00000000, as in the sibling list 30b2b9d2).
  WRITES ({'yardSales': True}): those two rows taken out, every other row kept byte for byte and in order; the empty
  row in their place when nothing is left. The PS5 player: Key Lento's sale came back. Port Gellhorn's didn't show at
  once: the sale's script also wants a map state and a 5-minute shared cooldown after any sale ends, so it may need a
  wait or another chapter. Nothing else about the sales is written.

PRIZES (the shape rangerewards.py writes for the shooting range rewards)
  rustyAnchor: award 0c8c65da in Jason's AwardIds; Rusty Anchor T-Shirt White c459682e and Rusty Anchor Cap Honey
    5d1a200e at 15 in the unlock lists. The side mission with Cal (Chapter 1) gives it. PS5: both showed on the merch
    rack, so a new unlock-list entry is read by the game.
  delightsCap: award 0067d469 in Lucia's AwardIds; Delights Cap Black & Pink ff5e50aa (Jason) and 771890c7 (Lucia)
    raised to 15. The Port Gellhorn yard sale's script grants 0067d469 at its end. PS5: bought on both characters.
  WRITES ({'prizes': ['rustyAnchor', 'delightsCap']}): the award appended once (count 1) where neither character has
  it, and each id raised (state | 15) where listed without the three flags, or added at 15 in its block where it isn't
  listed. Nothing removed or moved; a second run changes nothing.

Read back: every changed section parses to exactly the planned rows, lists and AwardIds; every other section is byte for
byte the same.
"""
import json

import challenges
import featurelib as fl
import guns
import heistprep
import money
import rangerewards as RR

FEATURE = 'extrasMissables'
SEC = 0x7459c1a4                                   # ScriptShops
SCRIPT, INNER = '$0x24d043f2', '$0x45a134ec'
K_DISABLED, K_SHOP = '$0x87ffdb7d', '$0xe30a73b2'
ROW = b'{"$0xe30a73b2":{"$data":"0x%08x"}}'
EMPTY_ROW = ROW % 0
SALES = {0x903454c4: ('Key Lento Yard Sale', 'Ms. Sharleen, near Jason’s house', (-2253, -5574)),
         0xd7118077: ('Port Gellhorn Yard Sale', 'Orchard Avenue, south of Moses’ garage', (-6505, 2951))}
SHOP_NAMES = {0xb6854c5f: 'Island Dreams Boat Charters'}
PRIZES = {
    'rustyAnchor': {'award': 0x0c8c65da, 'who': 'jason', 'name': 'Rusty Anchor prize',
                    'items': ((0xc459682e, 'Rusty Anchor T-Shirt (White)', 'jason'),
                              (0x5d1a200e, 'Rusty Anchor Cap (Honey)', 'jason'))},
    'delightsCap': {'award': 0x0067d469, 'who': 'lucia', 'name': 'Delights Cap',
                    'items': ((0xff5e50aa, 'Delights Cap (Black & Pink)', 'jason'),
                              (0x771890c7, 'Delights Cap (Black & Pink)', 'lucia'))},
}
ORDER = ('rustyAnchor', 'delightsCap')


def shop_name(h):
    if h in SALES:
        return SALES[h][0]
    try:
        import gamelabels
        return gamelabels.QUALIFIER_LABELS.get(h) or SHOP_NAMES.get(h) or fl.hexid(h)
    except Exception:                                 # names are display only
        return SHOP_NAMES.get(h) or fl.hexid(h)


# ---------------------------------------------------------------- yard sales
def _disabled(t):
    """((list start, list end), [(row start, row end)], [shop id], empty) of DisabledShopEntrySaveData; FeatureError
    layout_changed for any shape the game doesn't write."""
    inner_s, _ = fl.walk(t, SCRIPT, fl.key(SEC), INNER)
    ls, le = fl.member(t, inner_s, K_DISABLED)
    els = fl.elements(t, ls)
    if not els or t[ls:le] != b'[' + b','.join(t[x:y] for x, y in els) + b']':
        raise fl.FeatureError('layout_changed')
    if len(els) == 1 and t[els[0][0]:els[0][1]] == EMPTY_ROW:
        return (ls, le), els, [], True
    ids = []
    for x, y in els:
        m = fl.members(t, x)
        if [k for k, _, _ in m] != [K_SHOP]:
            raise fl.FeatureError('layout_changed')
        h = heistprep._id(t, m[0][1])
        if not h or t[x:y] != ROW % h:
            raise fl.FeatureError('layout_changed')
        ids.append(h)
    if len(set(ids)) != len(ids):
        raise fl.FeatureError('layout_changed')
    return (ls, le), els, ids, False


def _reopen(s):
    """Takes the two sales out of the list in Save s. -> [names reopened]."""
    before = s.text(SEC)
    (ls, le), els, ids, empty = _disabled(before)
    gone = [h for h in ids if h in SALES]
    if not gone:
        return []
    keep = [before[x:y] for (x, y), h in zip(els, ids) if h not in SALES]
    t = before[:ls] + b'[' + b','.join(keep or [EMPTY_ROW]) + b']' + before[le:]
    _, _, ids2, empty2 = _disabled(t)
    left = [h for h in ids if h not in SALES]
    if ids2 != left or empty2 != (not left) or t[:ls] != before[:ls] or t[len(t) - (len(before) - le):] != before[le:]:
        raise fl.FeatureError('verify_failed')
    d0, d1 = json.loads(before), json.loads(t)
    d0[SCRIPT][fl.key(SEC)][INNER][K_DISABLED] = [{K_SHOP: {'$data': '0x%08x' % h}} for h in left] or \
        [{K_SHOP: {'$data': '0x00000000'}}]
    if d0 != d1:
        raise fl.FeatureError('verify_failed')
    s.set_text(SEC, t)
    return [SALES[h][0] for h in gone]


# ---------------------------------------------------------------- prizes
def _given(invs):
    """{award id: who} for our prize awards in either character's AwardIds."""
    want = {p['award'] for p in PRIZES.values()}
    out = {}
    for who, _, nth in guns.CHARACTERS:
        aw = guns._award_ids(invs[nth], missing_ok=True)
        if aw is None:
            raise fl.FeatureError('prize_layout')
        for a in aw[0]:
            if a in want:
                out.setdefault(a, who)
    return out


def _plan(s, keys):
    """(given, {who: [awards]}, {block: (section, ids, states)} changed, raised, added, {id: state now})."""
    _, invs = guns._inventories(s.text(money.SEC_INV))
    given = _given(invs)
    try:
        blocks = RR._blocks(s)
    except fl.FeatureError:
        raise fl.FeatureError('prize_layout')
    where = {u: (blk, i) for blk, (_, ids, _) in blocks.items() for i, u in enumerate(ids)}
    state = {u: blocks[b][2][i] for u, (b, i) in where.items()}
    new = {blk: (n, list(ids), list(st)) for blk, (n, ids, st) in blocks.items()}
    awards, raised, added = {}, [], []
    for k in keys:
        p = PRIZES[k]
        if p['award'] not in given:
            awards.setdefault(p['who'], []).append(p['award'])
        for u, _, _ in p['items']:
            if u in where:
                blk, i = where[u]
                old = new[blk][2][i]
                if old & RR.FLAGS != RR.FLAGS:
                    new[blk][2][i] = old | RR.OWNED
                    raised.append((u, old, old | RR.OWNED))
            elif u not in (x for x, _, _ in added):
                blk = RR.block_of(u)
                if blk is None:
                    raise fl.FeatureError('prize_layout')
                added.append((u, blk, RR.OWNED))
    for u, blk, st in added:
        _, ids, sts = new[blk]
        pos = next((i for i, x in enumerate(ids) if x & 0xffff > u & 0xffff), len(ids))
        ids.insert(pos, u)
        sts.insert(pos, st)
    changed = {blk: v for blk, v in new.items() if v[1] != blocks[blk][1] or v[2] != blocks[blk][2]}
    return given, awards, changed, raised, added, state


# ---------------------------------------------------------------- read / apply
def read(b):
    """GET /api/extras/read?what=missables: the yard sales (closed or open), the other shops the game turned off (left
    alone), and each prize: given or not, and each item's unlock state (15 = in the store)."""
    out = {'feature': FEATURE, 'risk': 'experimental', 'sales': [], 'otherClosed': [], 'prizes': [], 'problem': None}
    try:
        s = fl.Save(b)
    except (money.SaveError, ValueError, KeyError):
        return dict(out, problem='layout_changed')
    try:
        _, _, ids, _ = _disabled(s.text(SEC))
        out['sales'] = [{'id': fl.hexid(h), 'name': n, 'where': w, 'x': xy[0], 'y': xy[1], 'closed': h in ids}
                        for h, (n, w, xy) in SALES.items()]
        out['otherClosed'] = [shop_name(h) for h in ids if h not in SALES]
    except (fl.FeatureError, money.SaveError, ValueError, KeyError, IndexError):
        out['salesProblem'] = 'layout_changed'
    try:
        given, _, _, _, _, state = _plan(s, ())
        for k in ORDER:
            p = PRIZES[k]
            items = [{'id': fl.hexid(u), 'name': n, 'owner': w, 'state': state.get(u),
                      'inStore': (state.get(u) or 0) & RR.FLAGS == RR.FLAGS} for u, n, w in p['items']]
            out['prizes'].append({'key': k, 'name': p['name'], 'award': fl.hexid(p['award']), 'who': p['who'],
                                  'given': p['award'] in given, 'items': items,
                                  'done': p['award'] in given and all(i['inStore'] for i in items)})
    except (fl.FeatureError, money.SaveError, ValueError, KeyError, TypeError, IndexError) as e:
        out['prizesProblem'] = str(e) if isinstance(e, fl.FeatureError) else 'prize_layout'
    return out


def apply(b, choice):
    """choice: {'experimental': True, 'yardSales': bool, 'prizes': [key]}. -> (new bytes, log)."""
    if not isinstance(choice, dict) or set(choice) - {'experimental', 'yardSales', 'prizes'}:
        raise fl.FeatureError('bad_request')
    keys = choice.get('prizes') or []
    if not isinstance(keys, list) or any(k not in PRIZES for k in keys) or not isinstance(choice.get('yardSales', False), bool):
        raise fl.FeatureError('bad_request')
    keys = [k for k in ORDER if k in keys]
    if not choice.get('yardSales') and not keys:
        return b, []
    if choice.get('experimental') is not True:
        raise fl.FeatureError('experimental_off', 'missable clothes are experimental')
    log = []
    if choice.get('yardSales'):
        s = fl.Save(b)
        names = _reopen(s)
        if names:
            t = s.text(SEC)
            out = s.build()
            heistprep._others_unchanged(b, out, SEC, t)
            b = out
            log.append({'what': 'extras_yard_sales', 'label': 'Yard sales reopened (experimental)', 'sales': names,
                        'experimental': True})
    if keys:
        s = fl.Save(b)
        given, awards, changed, raised, added, _ = _plan(s, keys)
        if awards or changed:
            expect = {}
            if awards:
                t = s.text(money.SEC_INV)
                _, invs = guns._inventories(t)
                views = {w: guns._view(invs[guns.NTH[w]], w) for w in awards}
                plans = {w: {'rows': [], 'off': [], 'awards': list(a)} for w, a in awards.items()}
                t2, _ = guns._write_kits(t, invs, views, plans)
                s.set_text(money.SEC_INV, t2)
                expect[s.index(money.SEC_INV)] = json.loads(t2)
            expect.update(RR._write_lists(s, changed))
            out = s.build()
            challenges._verify(b, out, expect)
            g2, a2, c2, _, _, _ = _plan(fl.Save(out), keys)
            if a2 or c2:
                raise fl.FeatureError('verify_failed')
            b = out
            log.append({'what': 'extras_prizes', 'label': 'Missable clothing prizes given (experimental)',
                        'prizes': [PRIZES[k]['name'] for k in keys],
                        'awards': {w: [fl.hexid(x) for x in a] for w, a in awards.items()},
                        'raised': {fl.hexid(u): [o, n] for u, o, n in raised},
                        'added': [fl.hexid(u) for u, _, _ in added], 'experimental': True})
    return b, log

# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Put a whole outfit on now, other characters' pieces included (Vice Versa, EXPERIMENTAL, not tested on a console).

An outfit code (SG2-L-..., SG1-L-...) already holds any piece by its item id. What it can't hold is drawing data: a piece
the player's own wardrobe doesn't have is drawn on a console only while the save's render cache ($0xcabbe057) has its
entry, and only in the outfit the character has on (the worn record 9d26590d), not in a saved outfit. So this writes the
outfit there in one go:

  * the clothes in the worn record become the outfit's pieces; the face, hair, skin, tattoos and everything else in it
    stay as they are (npcdress.py's rules for what is clothes, and playerpieces.py's for the pieces it doesn't know);
  * a shop piece is added to the wardrobe if it isn't there, and gets its worn mark, as npcdress.py does;
  * every other piece gets its render-cache entry (charlooks.CUSTOM_CACHE), copied into an empty place of the second
    zone, as npcwear.py does. The save's own entries never move. Entries of other characters' clothes that are no longer
    worn give their place back first;
  * a character wearing a saved outfit is switched to the worn record: both outfit pointers, as a character look does.

A piece that can't go on is left out and the rest still goes on: check() and apply()'s log name each with the reason:
  no_data (no drawing data known), no_room (the render cache's places are full), not_compatible (made for the other
  character's body), hides_outfit, garment_dropped, not_shown, look_piece (part of a face or body, not clothes),
  bad_state, same_place (two pieces where one can be worn).

EDIT SHAPE (savedit 'wearOutfit'): {'experimental': True, 'lucia': {'kits': [[item, state], ...]}, 'jason': {...}}, and
'xbox', set by app.py. A character may have 'like': {item: shop garment} beside the kits (moreoutfits.py): a piece that can't
go on is then worn as that one, so that nobody is left without trousers because the save has no room for them.
Refused with nothing written (FeatureError): experimental_off, bad_request, looks_layout, equip_layout, nothing_to_wear,
half_dressed (with 'like' only), slot_clash, verify_failed, and items.apply's refusals for a shop piece it adds.
"""
import json

import charlooks as L
import charlooksdata as C
import charlookshash as H
import equip
import featurelib as fl
import garmentdrops
import items
import money
import npcdress as N
import npcwear as W
import player as P
import playerpieces
import tryonpieces

FEATURE = 'wearoutfit'
WHO, WORN = L.WHO, L.WORN
MAX_KITS = 60
# places where a second piece can't be worn too, by playerpieces' place: one area each
AREA = {**{x: 'legs' for x in ('pants', 'shorts', 'skirts')}, **{x: 'feet' for x in ('shoes', 'boots')},
        **{x: 'head' for x in ('hats', 'helmets')}, **{x: 'eyes' for x in ('shades', 'specs', 'goggles')},
        'masks': 'masks', 'jackets': 'jackets', 'gloves': 'gloves', 'watches': 'watches', 'neckwear': 'neckwear',
        'bras': 'bras', 'fullbody': 'fullbody'}
SLOT_AREA = {'7b3af719': 'legs', '85fc2386': 'feet', 'a037e99f': 'head', '671df70d': 'eyes', '31ef8d0c': 'masks',
             '01add2ee': 'watches', '3edc3c10': 'bras'}


def entry(kit):
    """The render-cache entry of a piece, or None."""
    return W._entry(kit) or L.CUSTOM_CACHE.get(kit)


def is_clothes(who, kit):
    if N.is_piece(who, kit) or kit in C.OWN[who] or L.grooming(who, kit):
        return False
    return N.is_clothes(who, kit) or kit in playerpieces.pieces() or (kit in W.PIECES and L.group_of(who, kit) is None)


def _area(kit):
    p = playerpieces.pieces().get(kit)
    if p:
        return AREA.get(p['place'])
    e = items.ITEMS.get(int(kit, 16))
    return SLOT_AREA.get(e.get('s')) if e else None


def _norm(edit):
    if not isinstance(edit, dict) or set(edit) - {'experimental', 'lucia', 'jason', 'xbox'}:
        raise fl.FeatureError('bad_request')
    if edit.get('experimental') is not True:
        raise fl.FeatureError('experimental_off')
    xbox = edit.get('xbox', False)
    if not isinstance(xbox, bool):
        raise fl.FeatureError('bad_request')
    out = {}
    for who in WHO:
        c = edit.get(who)
        if c is None:
            continue
        if not isinstance(c, dict) or set(c) - {'like'} != {'kits'} or not isinstance(c['kits'], list) or not 0 < len(c['kits']) <= MAX_KITS:
            raise fl.FeatureError('bad_request', who)
        like = c.get('like', {})
        if not isinstance(like, dict) or len(like) > MAX_KITS or not all(isinstance(y, str) and L.HEX.match(y) for x in like.items() for y in x):
            raise fl.FeatureError('bad_request', who)
        kits = []
        for x in c['kits']:
            if not (isinstance(x, list) and len(x) == 2 and all(isinstance(y, str) and L.HEX.match(y) for y in x)):
                raise fl.FeatureError('bad_request', who)
            if x[0] in {k for k, _ in kits}:
                raise fl.FeatureError('bad_request', who)
            kits.append((x[0], x[1]))
        out[who] = kits
    if not out:
        raise fl.FeatureError('bad_request')
    return out, xbox


def plan(t, inv, who, want, xbox=False):
    """What putting `want` on writes for one character: a dict, see the end. Raises a FeatureError (module docstring)."""
    st, kits = N._state(t, who)
    if kits is None or not st['cache'] or len(st['cache'][1]) < L.CACHE_N or len(st['ptr']) != 2:
        raise fl.FeatureError('looks_layout', '%08x' % WORN)
    cache = st['cache'][1]
    wds = equip._wardrobes(inv)
    if who not in wds:
        raise fl.FeatureError('equip_layout')
    rows = wds[who][1]
    rowmap, owned = equip._row_slots(rows), {i for i, _, _ in rows}
    now, recs = dict(kits), equip._records(t, who)
    known = playerpieces.pieces()
    put, left, areas = [], [], {}
    for k, s in want:
        h, shop, p = int(k, 16), L.slot_wearable(who, k), known.get(k)
        if k in now and not is_clothes(who, k):
            continue                                          # part of the character: it stays anyway
        if h in equip.HIDES.get(who, {}):
            why = 'hides_outfit'
        elif k in now and now[k] == s:
            why = None                                        # worn already, just so
        elif N.is_piece(who, k):
            why = 'look_piece'
        elif not shop and (p['who'] != who if p else k in W.PIECES and W.PIECES[k]['who'] != who):
            why = 'not_compatible'
        elif h in garmentdrops.DROPPED:
            why = 'garment_dropped'
        elif k in tryonpieces.NO_SHOW_IDS.get(who, ()) and (xbox or h not in tryonpieces.NO_SHOW_XBOX_INT):
            why = 'not_shown'
        elif not shop and entry(k) is None:
            why = 'no_data'
        elif not (int(s, 16) in equip.STATES or s in H.states_of(k) or any(g == h and x == int(s, 16) for g, x in recs)):
            why = 'bad_state'
        else:
            why = None
        area = None if why else _area(k)
        if area and area in areas:
            why = 'same_place'
        if why:
            left.append((k, why))
            continue
        if area:
            areas[area] = k
        put.append((k, s))
    # the render cache: other characters' clothes that come off give their place back, then the new ones go into empty places
    zone = range(L.CACHE_A, L.CACHE_A + L.CACHE_B)
    new_cache, on = list(cache), {k for k, _ in put}
    for i in zone:
        if new_cache[i] == L.EMPTY_ENTRY:
            continue
        k = W._kid(new_cache[i])
        if k and k not in on and k in known and is_clothes(who, k) and not L.slot_wearable(who, k):
            new_cache[i] = L.EMPTY_ENTRY
    room = sum(1 for i in zone if new_cache[i] == L.EMPTY_ENTRY)
    drawn, need = [], [k for k, _ in put if not L.slot_wearable(who, k) and entry(k) is not None]
    have = {W._kid(e) for e in new_cache}
    for k in need:
        if k not in have:
            try:
                new_cache = W._place_cache(new_cache, [entry(k)])
            except fl.FeatureError as e:
                if str(e) != 'no_cache_room':
                    raise
                left.append((k, 'no_room'))
                put = [x for x in put if x[0] != k]
                continue
        drawn.append(k)
    if not put:
        raise fl.FeatureError('nothing_to_wear', ' '.join('%s:%s' % x for x in left))
    shops = [(k, s) for k, s in put if L.slot_wearable(who, k)]
    if N.equip_slot_clash(shops, rowmap):
        raise fl.FeatureError('slot_clash')
    first = next((i for i, (k, _) in enumerate(kits) if is_clothes(who, k)), 0)
    stay = N.kept_pieces(who, kits, put) if N.pieces(who, kits) else set()
    keep = [(i, x) for i, x in enumerate(kits) if not is_clothes(who, x[0]) or x[0] in stay]
    new = [x for i, x in keep if i < first] + put + [x for i, x in keep if i >= first]
    flags = {int(k, 16): True for k, _ in shops}
    for k, _ in kits:
        if is_clothes(who, k) and k not in on and L.slot_wearable(who, k):
            flags.setdefault(int(k, 16), False)
    return {'kits': st['kits'][0], 'old': kits, 'new': new, 'cache': st['cache'][0], 'oldCache': cache, 'newCache': new_cache,
            'ptr': [sp for sp, v in st['ptr'].values() if v != '%08x' % WORN], 'put': put, 'left': left, 'drawn': drawn,
            'room': room, 'flags': flags, 'add': [k for k, _ in shops if int(k, 16) not in owned]}


def fitted(t, inv, who, want, like, xbox=False):
    """plan(), with the shop garment like it for a piece that can't go on ('like', see EDIT SHAPE); the plan's 'swap' is
    [(item, the one worn for it)]. When not one place is free for a piece from outside the shops, all of those are changed."""
    swap, first = [], want
    for go in range(5):
        try:
            p = plan(t, inv, who, want, xbox)
            why = dict(p['left'])
        except fl.FeatureError as e:
            if go or not like or str(e).split(' ')[0] != 'nothing_to_wear':
                raise
            why = {k: 'no_room' for k, _ in want}
        have = {k for k, _ in want}
        new = [(k, s) if why.get(k) not in ('no_room', 'not_shown', 'garment_dropped', 'bad_state', 'no_data') or like.get(k) in {None, k} | have
               else (like[k], L.BASE) for k, s in want]
        if new == want:
            break
        swap += [(a[0], c[0]) for a, c in zip(want, new) if a != c]
        want = new
    if like:
        from moreoutfits import covers, letter
        if all(covers(letter(k) for k, _ in first)) and not all(covers(letter(k) for k, _ in p['put'])):
            raise fl.FeatureError('half_dressed', ' '.join('%s:%s' % x for x in p['left']))
    return {**p, 'swap': swap}


def check(b, edit):
    """{who: {'on': [item], 'drawn': [item: another character's, with its drawing data], 'left': [[item, why]], 'room':
    places for such pieces, 'saved': a saved outfit is worn now}} or {who: {'error': code}}. Nothing is written."""
    want, xbox = _norm(edit)
    s = fl.Save(b)
    try:
        t, inv = s.text(L.LOOKS), s.text(money.SEC_INV)
    except Exception as e:
        raise fl.FeatureError('looks_layout', 'section') from e
    out = {}
    for who, kits in want.items():
        try:
            p = fitted(t, inv, who, kits, edit[who].get('like') or {}, xbox)
        except fl.FeatureError as e:
            out[who] = {'error': str(e).split(' ')[0], 'detail': getattr(e, 'detail', None)}
            continue
        out[who] = {'on': [k for k, _ in p['put']], 'drawn': p['drawn'], 'left': [list(x) for x in p['left']],
                    'room': p['room'], 'saved': bool(p['ptr']), **({'swap': [list(x) for x in p['swap']]} if p['swap'] else {})}
    return out


def apply(b, edit):
    """-> (bytes, log). Nothing changes when the outfit is on already with its drawing data."""
    want, xbox = _norm(edit)

    def plans_of(data):
        s = fl.Save(data)
        try:
            t, inv = s.text(L.LOOKS), s.text(money.SEC_INV)
        except Exception as e:
            raise fl.FeatureError('looks_layout', 'section') from e
        return s, t, inv, {who: fitted(t, inv, who, kits, edit[who].get('like') or {}, xbox) for who, kits in want.items()}
    log = []
    s, t, inv, plans = plans_of(b)
    add = [{'owner': who, 'item': k} for who, p in plans.items() for k in p['add']]
    if add:                                                   # a shop piece not owned yet goes into the wardrobe first
        b, ilog = items.apply(b, {'add': add})
        log += ilog
        s, t, inv, plans = plans_of(b)
    t0, cuts, done = t, [], {}
    for who, p in plans.items():
        mine = []
        if p['new'] != p['old']:
            mine.append((*p['kits'], L._text(p['new'])))
        if p['newCache'] != p['oldCache']:
            mine.append((*p['cache'], b'[' + b','.join(p['newCache']) + b']'))
        mine += [(*sp, b'{"$data":"0x%08x"}' % WORN) for sp in p['ptr']]
        inv, rows = N._flag_rows(inv, who, p['flags'])
        if mine or rows:
            done[who] = len(rows)
            cuts += mine
    if not done:
        return b, log
    for x, y, nb in sorted(cuts, key=lambda c: -c[0]):
        t = t[:x] + nb + t[y:]
    # the read-back: only the worn records, the caches and the pointers changed, each to exactly what was planned
    try:
        json.loads(t)
        json.loads(inv)
    except ValueError as e:
        raise fl.FeatureError('verify_failed') from e
    back, spots = t, []
    for who, p in plans.items():
        st = L.worn_state(t, who)
        if (st['kits'] is None or st['kits'][1] != p['new'] or st['cache'] is None or st['cache'][1] != p['newCache'] or not W._active(st)
                or [x for x in p['old'] if not is_clothes(who, x[0])] != [x for x in p['new'] if not is_clothes(who, x[0])]
                or any(a != c and not (L.CACHE_A <= i < L.CACHE_A + L.CACHE_B) for i, (a, c) in enumerate(zip(p['oldCache'], p['newCache'])))):
            raise fl.FeatureError('verify_failed')
        o = L.worn_state(t0, who)
        spots += [(st['kits'][0], o['kits'][0]), (st['cache'][0], o['cache'][0])] + [(st['ptr'][k][0], o['ptr'][k][0]) for k in o['ptr']]
    for a, o in sorted(spots, key=lambda x: -x[0][0]):
        back = back[:a[0]] + t0[o[0]:o[1]] + back[a[1]:]
    if back != t0:
        raise fl.FeatureError('verify_failed')
    s.set_text(L.LOOKS, t)
    s.set_text(money.SEC_INV, inv)
    out = s.build()
    s0, s2 = fl.Save(b), fl.Save(out)
    edited = {s0.index(L.LOOKS), s0.index(money.SEC_INV)}
    if len(s0.secs) != len(s2.secs) or any(x != y for i, (x, y) in enumerate(zip(s0.secs, s2.secs)) if i not in edited):
        raise fl.FeatureError('verify_failed')
    _, _, inv2, again = plans_of(out)                         # the same edit again changes nothing
    for who, p in again.items():
        if p['new'] != p['old'] or p['newCache'] != p['oldCache'] or p['ptr'] or p['add'] or N._flag_rows(inv2, who, p['flags'])[1]:
            raise fl.FeatureError('verify_failed')
    for who, p in plans.items():
        if who not in done:
            continue
        log.append({'what': FEATURE, 'feature': FEATURE, 'step': 'wear', 'character': who, 'experimental': True,
                    'label': 'Outfit worn now (%s): %d pieces, %d of them with drawing data%s. Experimental, not tested on a console yet.' % (
                        P.NAME[who], len(p['put']), len(p['drawn']), ', %d left out' % len(p['left']) if p['left'] else ''),
                    'on': [k for k, _ in p['put']], 'drawn': p['drawn'], 'left': [list(x) for x in p['left']],
                    'from': len(p['old']), 'to': len(p['new']), 'flags': done[who], 'saved': bool(p['ptr'])})
    return out, log

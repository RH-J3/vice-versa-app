# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The outfits people wear (ui/extras-outfits.js, ui/art/outfits/outfits.json): what putting one of them on, or only a part
of one, comes to for the save that is open. Nothing is written here: the answer is a list of clothes for wearoutfit.py,
the one place that writes them ('wearOutfit': the clothes the character has on become exactly these, so nothing old shows
through, and the face, the hair, the skin and the tattoos stay).

  plan(b, who, kits, take, base, like, xbox) -> {'kits': [[item, state]], 'swap': [[item, shop garment worn for it]],
       'left': [[item, why]], 'more': [part that had to come along], 'was': [[item, state]] worn now, 'room', 'drawn', 'saved'}

take   'all', or the parts to take from the outfit, letters of PARTS: t the top, b the bottoms, s the shoes, h the hat,
       glasses and mask, x the rest. What is taken goes on in place of the same part of what the character wears (base: the
       outfit put on in this page already, else the save's own clothes).
like   {item: shop garment}: what to wear for a piece the save has no room left for.

Nobody ends up half dressed: a dress or an overall counts as a top and as bottoms; when taking a part leaves the top half or
the legs without anything, that part of the same outfit comes along ('more').
"""
import json
import re

import charlooks as L
import equip
import featurelib as fl
import garmentfamilies as F
import money
import npcdress as N
import playerpieces
import lookmend
import wearoutfit

HEX = re.compile(r'[0-9a-f]{8}')
STATE = '44e21c90'                       # a garment as it is worn by default
MAX_KITS = wearoutfit.MAX_KITS
# where a piece of clothing goes, by the first letters of its model's name (extras-tools/gen_moreoutfits.py uses it too):
# f the whole body, t top, o over it, b bottoms, s shoes, h hat, g glasses, m mask, n neck, a hands and arms, c carried, k socks,
# u underwear, '' not clothes (or not for this list)
AREA = (
    ('', ('hair', 'beard', 'brows', 'lashes', 'teeth', 'head_', 'hand_', 'feet', 'body', 'chesthair', 'leghair', 'armpit', 'genital', 'stubble', 'fingernail',
          'toenail', 'goreh', 'medicaldressing', 'tapepasties', 'wig', 'scextra', 'scupper', 'costume', 'schorns', 'schelmet', 'piercing', 'lingerie', 'towel',
          'fittedshowercap', 'slings', 'moustache', 'eye', 'tattoo', 'bodypiercing', 'bodychain')),
    ('u', ('undiesgstring', 'undiesthong', 'undiestanga', 'undiesbriefs', 'undiesboxers', 'undieshipshorts', 'undiesjammers', 'brafullcup', 'brabalcony', 'brastrapless',
           'bratriangle', 'brabondage', 'basetopstights', 'bra', 'undies')),
    ('f', ('fullbody', 'dress', 'swimsuit')),
    ('o', ('jacket', 'coat', 'gilet', 'vest', 'apron')),
    ('t', ('tshirt', 'tanktop', 'shirt', 'hoodie', 'sweatshirt', 'basetops', 'brasports', 'brabikini', 'bodice')),
    ('b', ('pants', 'shorts', 'skirt', 'undiesswimming')),
    ('k', ('socks', 'basebottoms')),
    ('s', ('shoes', 'boots')),
    ('h', ('hat', 'helmet', 'bandana', 'wraphood', 'camerahelmet')),
    ('g', ('shades', 'specs', 'goggles')),
    ('m', ('masks', 'wrap')),
    ('n', ('necklace', 'neckwear', 'tag', 'badge', 'pins', 'patches')),
    ('a', ('gloves', 'watch', 'bracelet', 'rings', 'anklets', 'armorarm', 'armorleg')),
    ('c', ('armor', 'backpack', 'beltattachment', 'beltbuckles', 'holsters', 'headphones', 'suspenders', 'lights', 'bagstrap')),
)
FIRST = {'brasports': 't', 'brabikini': 't', 'undiesswimming': 'b', 'headphonesinner': 'c', 'headphonesover': 'c', 'watchsports': 'a', 'basetopstights': 'u',
         'towelneck': 'c', 'helmetmotor': 'h', 'suspendersclip': 'c'}
SLOTS = {'legs': 'b', 'feet': 's', 'head': 'h', 'eyes': 'g', 'masks': 'm', 'jackets': 'o', 'gloves': 'a', 'watches': 'a', 'neckwear': 'n', 'bras': 'u', 'fullbody': 'f'}
PARTS = {'t': 'fotu', 'b': 'fbk', 's': 's', 'h': 'hgm', 'x': 'nac'}


def area(model):
    """The letter of a garment model's name without 'garment_s01_', or None for a kind nobody has listed."""
    k = re.sub(r'_(fr|mr)1_.*$', '', (model or '').replace('garment_s01_', '')).split('_')[-1]      # (cs_roxy_hoodiezip_fr1_...)
    if k in FIRST:
        return FIRST[k]
    for letter, starts in AREA:
        if (k + '_').startswith(starts):
            return letter
    return None


def model_of(item):
    p = playerpieces.pieces().get(item)
    if p:
        return p['model']
    v = F.VARIANTS.get(item)
    fam = F.FAMILIES.get(v[0]) if v else None
    return fam[1] if fam else ''


def letter(item):
    """Where a piece goes: by its model, else by the place wearoutfit.py knows for it, else 'x'."""
    return area(model_of(item)) or SLOTS.get(wearoutfit._area(item) or '') or 'x'


def worn(t, who):
    """([(item, state)] of the clothes `who` has on, whether that is a saved outfit). [] when it can't be read."""
    st, kits = N._state(t, who)
    if kits is None:
        return [], False
    active = (st['ptr'].get(L.K_ACTIVE) or (None, '%08x' % L.WORN))[1]
    if active != '%08x' % L.WORN:
        m = L._entry(t, who)
        for a, _ in fl.elements(t, m[L.K_SAVED][0]):
            if t[a] != ord('{'):
                continue
            r = {k: (x, y) for k, x, y in fl.members(t, a)}
            if t[slice(*r.get('$key', (0, 0)))] == b'"0x%s"' % active.encode() and L.K_KITS in r:
                kits = [(k.group(1).decode(), k.group(2).decode()) for k in (L.KIT.fullmatch(t[x:y]) for x, y in fl.elements(t, r[L.K_KITS][0])) if k]
                break
    return [(k, s) for k, s in kits if wearoutfit.is_clothes(who, k)], active != '%08x' % L.WORN


def _kits(v):
    if not isinstance(v, list) or len(v) > MAX_KITS:
        raise fl.FeatureError('bad_request')
    out, seen = [], set()
    for x in v:
        if not (isinstance(x, list) and len(x) == 2 and all(isinstance(y, str) and HEX.fullmatch(y) for y in x)):
            raise fl.FeatureError('bad_request')
        if x[0] not in seen:
            seen.add(x[0])
            out.append((x[0], x[1]))
    return out


def covers(letters):
    """(something on the top half, something on the legs)"""
    have = set(letters)
    return bool(have & set('fto')), bool(have & set('fb'))


def mix(base, kits, take):
    """(the clothes when only the parts `take` of `kits` go on over `base`, the parts that had to come along)."""
    if take == 'all':
        return list(kits), []
    want, more = list(take), []
    while True:
        out_of = set(''.join(PARTS[p] for p in want))
        new = [x for x in kits if letter(x[0]) in out_of]
        # a dress or an overall that comes with a part takes the place of both; one that is worn goes when either is taken
        gone = out_of | (set('fbk') | set('fotu') if any(letter(k) == 'f' for k, _ in new) else set())
        have = {k for k, _ in new}
        out = [x for x in base if letter(x[0]) not in gone and x[0] not in have] + new
        top, legs = covers(letter(k) for k, _ in out)
        need = [p for p, ok in (('t', top), ('b', legs)) if not ok and p not in want and covers(letter(k) for k, _ in kits)['tb'.index(p)]]
        if not need or not new:
            return (out if new else list(base)), more
        want += need
        more += need


def ready(b, who):
    """The save as it is when the outfit is written: a face the game took out goes back first, and what it needs to draw the
    person who is on (lookmend.first, in savedit) takes places in the render cache. Remembered for the last two saves."""
    key = (hash(b), len(b), who)
    if key not in _READY:
        while len(_READY) > 3:
            _READY.pop(next(iter(_READY)))
        _READY[key] = lookmend.back(b, who, True)[0]
    return _READY[key]


_READY = {}


def plan(b, who, kits, take='all', base=None, like=None, xbox=False):
    """What putting an outfit on gives, whole or in part. take: 'all', or the letters of PARTS for only those of it.
    base: what is staged already, else what the save has on. like: {item: shop garment}, worn for a piece the save has no
    room for. -> {'kits': what goes on, 'like': the stand-ins for those that need a place of their own, 'swap': [[item, the
    one worn for it]], 'left': [[item, why]], 'more': parts that came along, 'was', 'room', 'drawn', 'saved'}."""
    if who not in L.WHO or not (take == 'all' or isinstance(take, str) and take and not set(take) - set(PARTS)):
        raise fl.FeatureError('bad_request')
    kits, like = _kits(kits), {k: v for k, v in (like or {}).items() if HEX.fullmatch(str(k)) and HEX.fullmatch(str(v))}
    if not kits:
        raise fl.FeatureError('bad_request')
    b, p = ready(b, who), None
    try:
        p = _plan(b, who, kits, take, base, like, xbox)
        if take == 'all' or shod(p['kits']) or not shod(kits) or not shod(_kits(base) if base else p['was']):
            return p
    except fl.FeatureError as e:
        if take == 'all' or str(e).split(' ')[0] != 'half_dressed':
            raise
    # a part over clothes this save can't draw (another character's, and no place free): the whole outfit then
    try:
        p = _plan(b, who, kits, 'all', base, like, xbox)
    except fl.FeatureError:
        if p is None:
            raise
        return p
    return {**p, 'more': [x for x in PARTS if x not in take and any(letter(k) in PARTS[x] for k, _ in kits)]}


def shod(kits):
    """Whether there are shoes among them."""
    return any(letter(k) == 's' for k, _ in kits)


def _plan(b, who, kits, take, base, like, xbox):
    was, saved = worn(fl.Save(b).text(L.LOOKS), who)
    want, more = mix(_kits(base) if base else was, kits, take)
    like = {k: like[k] for k, _ in want if k in like}
    r = wearoutfit.check(b, {'experimental': True, 'xbox': bool(xbox), who: {'kits': [list(x) for x in want], 'like': like}})[who]
    if r.get('error'):
        raise fl.FeatureError(r['error'], r.get('detail'))
    swap, why = dict(map(tuple, r.get('swap') or [])), dict(map(tuple, r['left']))
    out = [((swap[k], STATE) if k in swap else (k, s)) for k, s in want]
    out = [x for x in out if x[0] not in why]
    top, legs = covers(letter(k) for k, _ in out)
    if not top or not legs:
        raise fl.FeatureError('half_dressed', ' '.join('%s:%s' % tuple(x) for x in r['left']))
    return {'kits': [list(x) for x in out], 'like': {k: like[k] for k, _ in out if k in like}, 'swap': [list(x) for x in swap.items()],
            'left': [list(x) for x in why.items()], 'more': more, 'was': [list(x) for x in was], 'room': r['room'], 'drawn': r['drawn'], 'saved': saved}


def answer(b, body, xbox=False):
    """POST /api/extras/outfits/plan {file, who, kits, take, base, like}: plan() for the page."""
    if not isinstance(body.get('like') or {}, dict):
        raise fl.FeatureError('bad_request')
    return plan(b, body.get('who'), body.get('kits'), body.get('take') or 'all', body.get('base') or None, body.get('like') or {}, xbox)

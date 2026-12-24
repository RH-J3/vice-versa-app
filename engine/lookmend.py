# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""A face the game took out of a save, and a person it has nothing to draw with (experimental, not tested on a console).

WHAT HAPPENS
  When the game can't draw the person a look put on, it leaves their head, eyes, hands and feet out the next time it
  saves and keeps what is the player's own: hair, brows, teeth, make-up, clothes. The character is invisible from then
  on (players' public reports, PS5 and PC, December 2026). Two kinds of save come out of it:
  * no look record holds a face any more. Every page about looks stopped there (no_look);
  * one of the records the game keeps with the face (FACE_SLOTS) lost it and another still has one. A new look went into
    the one that has it, and the one without was left as it was: such a player saw the clothes change and nothing else.
  A person without drawing data in the save (the render cache, charlooks.py) is how it starts.

{'repair': 'face'}
  The face goes back as the person the character was, where lookwas.py can tell who that is: written like that look
  picked from the list, over the mended records. Where it can't, and with {'repair': 'own'} always, it is the player's own.
  A record that lost its face gets a whole look again (mend). When another record still has the look, it is that one.
  Else it is the player's own: LOOK, one piece for each place the game's look record fills (head, eyes, every layer of
  skin and make-up, hands, feet, hair), and a place the record still fills stays as it is, so the hair and the brows from
  the Barber and the body from the sliders are kept. What is left of the lost person goes, because their skin and body don't
  belong under this face (lookwas.theirs). Hair or a beard that is gone comes back as the one in the inventory (bought), and
  only without one there as the game's. With no face left anywhere the lost person's pieces leave the outfit worn and the
  render cache too, as when the own look goes back. charlooks.plan() mends such a record the same way before any look with a face
  is written, so picking somebody works on these saves as well. With 'preset' beside it, the face goes back first and the
  look over it: also for a save that holds nothing of the old look, where a look alone is refused (no_look), because a new
  save from before the end of the prologue holds none either. The barber, the tattoos, the eyes and the clothes worn now
  need no pick for it: whole() is the save as those pages read it, first() puts the face back before they write.

{'repair': 'drawing'}
  The person the look records hold now (person) is written into the outfit worn and the render cache, as a look picked
  from the list is. The look records stay as they are. For someone put on by another tool, or pasted before the app had
  their data.

Both can go with body sliders ('shape'). The places: gta6-runtime-hashes, data/item_links/ped_kits.tsv (CREDITS.md)."""
import hashlib
import re

import charlooks as L
import featurelib as fl
import guns
import hairsets as HS
import items
import lookkits as LK
import money

FACE_SLOTS = (0x3db5f65a, 0x2750d0b2, 0x13cbed55)          # the records the game keeps with the character's face
REPAIRS = ('face', 'own', 'drawing')

# {place: the kit there} of the look the game gives each character, in the order of its look record:
# charlooks.OWN_LOOK's, and the few pieces of the body every look record of a game-written save holds besides.
LOOK = {
    'lucia': {
        'f87ba513': 'adb206b7',
        'ea24b45e': '9b098d4e',
        '378ad10c': '144e6ee3',
        '96edae5c': '9a20772d',
        '9d283797': '343c3d48',
        '44925bfd': '07d27af3',
        '3817131d': '492eee75',
        '0458b227': '9df06b83',
        '560bfb65': 'c4a50ff5',
        'a228cc57': '1058a252',
        'c8bc4e01': '5ba5864b',
        'dc6b933b': '49400ca6',
        '88f6a116': '446b58a5',
        'c9469a2b': '70dae552',
        'd5bf26c2': '311dcee0',
        'c23fb388': '57a44e85',
        '0efe3892': '6b138f66',
        '953e5dcb': '568c336a',
        'ea89141b': '20b0fcc8',
        '089f5a97': '117d2b10',
        '56b9e6b8': '09ee558b',
        'dafc38d7': '3556a951',
        '7def79ea': 'c59b1098',
        '83bc550a': 'b9691420',
        '7c50ad43': '2e50b2e8',
        'bc5d1108': '776b20b8',
        '83a664e7': '5305781b',
        'bb5a1e47': '72c83830',
        '864b03ae': 'c3705dc9',
    },
    'jason': {
        '7c50ad43': '025f155a',
        'dafc38d7': '0a10293e',
        'bb5a1e47': '1aa4451f',
        '378ad10c': '1ffa54dc',
        '44925bfd': '25789079',
        '533a38d4': '32fe9e34',
        '926f8865': '38c92bd2',
        '7b51b7c8': '404369b4',
        '4db1720b': '4763f298',
        '2b7f9bc8': '55a08b23',
        '83a664e7': '5d08bce5',
        '9d283797': '6f26d753',
        '8c8f5410': '76978833',
        '2a7a13a4': '7d49e472',
        'ea89141b': '879757f2',
        'ea24b45e': '90355d25',
        '7def79ea': '97cea2b6',
        '56b9e6b8': '9b355f82',
        '96edae5c': '9bb292b4',
        '0efe3892': 'af03009b',
        'c23fb388': 'af85056d',
        '5a52cdb7': 'b543c553',
        '3817131d': 'b9bab173',
        'c551e613': 'bb795106',
        'bc5d1108': 'bdbfef4d',
        'f87ba513': 'bf43d9dd',
        '904bb7ce': 'c8c73da0',
        '864b03ae': 'cce8414e',
        '83bc550a': 'ca00e972',
        '44d2709f': '1f9f4954',
    }}
# {place: every kit of the player's own that goes there}
PLACES = {
    'lucia': {
        'f87ba513': 'adb206b7',
        'ea24b45e': '9b098d4e cd0b9b15',
        '378ad10c': '144e6ee3 a4ee28a8 abc637da',
        '96edae5c': '998d7603 9a20772d',
        '9d283797': '343c3d48',
        '44925bfd': '06bed6f8 07d27af3',
        '3817131d': '492eee75 6675a3a8',
        '0458b227': '7998a2d4 9df06b83',
        '560bfb65': 'c4a50ff5',
        'a228cc57': '1058a252',
        'c8bc4e01': '5ba5864b',
        'dc6b933b': '49400ca6',
        '88f6a116': '446b58a5',
        'c9469a2b': '70dae552',
        'd5bf26c2': '0167c514 311dcee0 535268e8 a3a6fa40 a6140af2 b7daae7f bbbe4fd0 c973eb3b',
        'c23fb388': '101b07ad 29017140 3130ae5e 39ed1317 57a44e85 67809b01 7dcc630e 83d353a6 945bf4b7 c37562aa',
        '0efe3892': '2232feb6 35368f49 48bccbd9 6b138f66 79662c0b b69ed5a4 c437c1ad ebf19234 fa9b99fc feae37ad',
        '953e5dcb': '059344fc 0a08195f 103925c1 1f564567 2127f005 2c7b5e45 3ad4faf8 568c336a 68cdd7ed d2ecdfb0',
        'ea89141b': '005b8e02 20b0fcc8 7a9e12e3 8805f7a3 8c84b6b0 c28b23e4',
        '089f5a97': '05266cc2 117d2b10 80391e5f 91cf418b 957fd93e 97684d1d',
        '56b9e6b8': (
            '00500c4f 09ee558b 320cefc8 3cab7c2a 48d11c1c 535efec6 63653ae2 791aca45 7afd0191 8fb42aff bde6b204 '
            'd96368fd e598233a e59999f7 f7dac7bf fff9d78e'),
        'dafc38d7': (
            '0b5e2d33 0d8c6a66 14adfc57 3556a951 42db1c28 5dda8fc8 63d41ef4 6922a664 8411db1d 876c2549 a4beaa62 '
            'b023ca05 b12d78cb d2feb820 dd542b8a f15231f2'),
        '7def79ea': (
            '04690060 0d88a02b 30bd0de5 3e2fab91 4a71c415 522a3595 59726216 5c47ac5c 772c65e5 77bf9eb0 8755bb21 '
            'ae5fbb26 c18176ce c59b1098 e6919a7b'),
        '83bc550a': '2a47de63 34978b80 4ad582bc 4b38b7d1 687b2021 8a72e57a a8f64e35 afa8b4c2 b9691420 ca00e972',
        '7c50ad43': '20eaffa6 2e50b2e8 ed030e9a',
        'bc5d1108': '776b20b8',
        '83a664e7': '5305781b 6fc9c623 da4d2c04 dc8c5595',
        'bb5a1e47': '72c83830',
        '864b03ae': (
            '02b84ee7 050c999f 07bac6e5 15a16cb0 1b4a8b04 1fb2996c 291da2db 334ba74a 45cbd48b 4d8422af 50c92797 '
            '6680f06e 6e3c12fe 79c71a69 8833040c 935c3e48 979f39ea 9bd7726a 9ee358b2 a187dec1 a1d959d6 a5b42fb1 '
            'afbc682d b28999cf b82fe78d b8ac9d96 c1795585 c1b05a8b c3705dc9 c7b76657 c9a9a5c6 cfaef1ba d3f83be7 '
            'df8014a3 f7d5f3de ffcbd49f'),
    },
    'jason': {
        '7c50ad43': '025f155a',
        'dafc38d7': '0a10293e 1a9a1702 2760b08f 3eb02f78 cca6fb21 db589884 f7e6519f',
        'bb5a1e47': '1aa4451f 72c83830',
        '378ad10c': '1ffa54dc 32711341 ab8c5674',
        '44925bfd': '25789079',
        '533a38d4': '32fe9e34',
        '926f8865': '38c92bd2 7f54f0a2',
        '7b51b7c8': '404369b4 82f79886 8ce12c59 9f83519d b4e57c61 d13e350e',
        '4db1720b': '4763f298 6d8f9658 7ad930eb 9d95764f a051fbdc d9b0ee89',
        '2b7f9bc8': '14e0819e 1e7699ab 55a08b23 b0041d41',
        '83a664e7': '5d08bce5',
        '9d283797': '6f26d753',
        '8c8f5410': '76978833',
        '2a7a13a4': '7d49e472',
        'ea89141b': '06cd8acb 187a2e24 879757f2 bf30fb93 e3c38f6e e7784c21',
        'ea24b45e': '7e8e71e1 90355d25',
        '7def79ea': '34d4d3bd 6d184443 77052cca 7b65e0de 97cea2b6 b83cda87',
        '56b9e6b8': '3d2c6bfe 473a801a 53b418c5 58762291 6aafc704 9b355f82 e723c1c3',
        '96edae5c': '36b6a071 9bb292b4',
        '0efe3892': '0fb403c5 25792f4f 6521b538 7882d549 91bc87bc af03009b b69ed5a4 bb7cdb3c',
        'c23fb388': '11794bb9 1e0e64e3 58575970 acf502b2 af85056d c37562aa caa33e0e',
        '5a52cdb7': 'b543c553',
        '3817131d': 'b9bab173',
        'c551e613': '6baf21f7 bb795106',
        'bc5d1108': 'bdbfef4d',
        'f87ba513': 'bf43d9dd',
        '904bb7ce': 'c8c73da0',
        '864b03ae': (
            '4c4ecae2 6324c736 84bd05a4 8e45b3e6 a0fb660a c81a2fcb cce8414e d03f4354 e2e1e38b ee6f675b f9b3548c'),
        '83bc550a': '24c6eae6 8975fffc ca00e972 dd9aa7cd e3234c19 f9bfc9be',
        '44d2709f': '1f9f4954 61eede34 6bfbdc1a 8580b9d6 a5d7a767 aa650a4e dd236196 f96ef537',
    }}

# the Barber's
AT = {'style': '864b03ae', 'colour': '83bc550a', 'beard': '44d2709f', 'brows': '7c50ad43', 'lashes': '83a664e7'}
_AT = {}


def place(who, kit):
    """Where a kit goes (the game draws one kit a place), or None: the player's own by PLACES, the Barber's by kind (AT),
    anyone else's by its drawing data."""
    if who not in _AT:
        _AT[who] = {k: p for p, kits in PLACES[who].items() for k in kits.split()}
    known = _AT[who].get(kit) or AT.get(L._bkind(who, kit))
    if known:
        return known
    m = re.search(rb'"\$0xb53667be":\{"\$data":"0x([0-9a-f]{8})"\}', L.CUSTOM_CACHE.get(kit) or b'')
    return m.group(1).decode() if m and m.group(1) != b'00000000' else None


NOT_HAIR = {'ddad5194'}                                     # in Jason's own look beside his hair; no table names it


def bald(who, kits):
    """Whether a look with a face holds no hair at all, so a hairstyle can go in beside the rest: every piece is one whose
    place or kind is known, and none goes where hair does."""
    import tattoos
    known = all(k in NOT_HAIR or place(who, k) or L.C.OWN[who].get(k) or L.ROLES.get(k) or LK.mark(k)
                or int(k, 16) in items.ITEMS or int(k, 16) in tattoos.OFFER for k in kits)
    return known and any(L.is_head(who, k) for k in kits) and not any(
        place(who, k) == AT['style'] or L._bkind(who, k) == 'style' for k in kits)


PROLOGUE = (0x62131f35, 0x98c85f2a)                        # missions.py: a save holds both from the end of the prologue on


def begun(b):
    """Whether a save is past the prologue: before its end the game has stored no look yet, and nothing is lost. None when
    the save's list of what is done can't be read."""
    import missions
    try:
        done = missions._records(fl.Save(b))
    except Exception:
        return None
    return None if done is None else any(h in done for h in PROLOGUE)


def bare(t, who, every=False):
    """[(slot, (start, end) of its kits list, [(kit, state)])] of the records that lost their face: no head and no eyes,
    but other pieces of a look (hair, brows, make-up, skin). every: the two that always hold the look in a game-written
    save, whatever is left in them."""
    out = []
    for slot, (span, kits) in L._slots(t, who).items():
        if slot not in FACE_SLOTS or kits is None or any(L.is_head(who, k) for k, _ in kits):
            continue
        left = {L.group_of(who, k) for k, _ in kits} - {None}
        if 'face' in left or slot != FACE_SLOTS[2] and (left or every):
            out.append((slot, span, kits))
    return out


def bought(b, who):
    """{kind: pieces}: the hairstyle, hair colour, beard and beard colour in the character's inventory, as a look wears
    them. Nothing for a kind with no row, with several, or with one whose piece isn't known."""
    import barber as B
    try:
        st = B._state(guns._inventories(fl.Save(b).text(money.SEC_INV))[1], who)
    except (fl.FeatureError, money.SaveError, KeyError, ValueError, IndexError, TypeError):
        return {}
    out = {}
    for kind in ('style', 'colour', 'beard', 'beardColour'):
        rows = B._rows(st, B.SLOT[kind]) if kind in B.KINDS[who] else []
        if len(rows) != 1:
            continue
        item = '%08x' % rows[0]['item']
        o = next((x for x in B.OFFER[who][kind] if x['row'] and (x.get('rowItem') or x['id']) == item), None)
        if o:
            out[kind] = [x for x in (o['wears'], o.get('with'), *o.get('shades', ())) if x]
        elif kind == 'style' and item in HS.BOWS:
            out[kind] = [HS.BOWS[item]]
    return out


def mend(who, kits, holds=None, mine=None, gone=()):
    """The kits of a record that lost its face, whole again (module docstring): with the look of the record that still has
    one (holds: its kits), else the player's own at every place nothing fills, the hair and beard in the inventory first
    (mine: bought()). What the game left there stays, but not where the other record's look has something else, nor what is
    left of the person whose face it was (gone: lookwas.theirs())."""
    if holds:
        look = [x for x in holds if L.group_of(who, x[0])]
        filled = {place(who, k) for k, _ in look} - {None}
        return look + [x for x in kits if x not in look and place(who, x[0]) not in filled]
    kits = [x for x in kits if x[0] not in gone]
    filled = {place(who, k) for k, _ in kits}
    left = {L._bkind(who, k) for k, _ in kits}
    left |= {'beardColour'} if 'shade' in left else set()
    mine = {AT.get(kind, kind): ks for kind, ks in (mine or {}).items() if kind not in left and AT.get(kind) not in filled}
    own = [k for p, k in LOOK[who].items() if p not in filled and p not in mine]
    return [(k, L.BASE) for k in own + [k for ks in mine.values() for k in ks]] + list(kits)


def back(b, who, draw=False, what='face'):
    """(b, log) with the character's face back where the game took it out: (b, []) when nothing is missing, when the save
    isn't surely past the prologue (begun), or when the looks can't be read. draw: and with what the game needs to draw
    somebody else's face, where the save has none of it (undrawn). what: 'face' or 'own' (module docstring)."""
    log = []
    try:
        t = fl.Save(b).text(L.LOOKS)
        if begun(b) and (bare(t, who) or not L.records(t, who) and bare(t, who, True)):
            b, log = L.apply(b, {'experimental': True, who: {'repair': what}})
            t = fl.Save(b).text(L.LOOKS)
        if draw and undrawn(t, who):
            b, more = L.apply(b, {'experimental': True, who: {'repair': 'drawing'}})
            log = log + more
    except (fl.FeatureError, money.SaveError, KeyError, ValueError, IndexError, TypeError):
        pass
    return b, log


def whole(b):
    """The save with every lost face back (b itself when none is lost): what the pages of the hair, the tattoos and the
    eyes read, because it is what an edit there writes onto (first)."""
    for who in L.WHO:
        b = back(b, who)[0]
    return b


FIRST = ('storyHair', 'barber', 'tattoos', 'eyeColour', 'npcDress', 'npcWear', 'wearOutfit')      # the edits first() is for


def first(b, edits):
    """(b, log) with the face back for everyone the edits in FIRST name, and what the game needs to draw it, before those
    are written: the hair, the tattoos and the eyes go into the look records, and clothes put on now go with a look. Someone
    with a pick of their own look in the same edit gets that face."""
    named = {who for k in FIRST if k != 'tattoos' and isinstance(edits.get(k), dict) for who in edits[k]}
    tats = edits.get('tattoos')
    named |= {x.get('owner') for v in (tats.values() if isinstance(tats, dict) else ()) if isinstance(v, list)
              for x in v if isinstance(x, dict)}
    picks, log = edits.get('charLooks'), []
    for who in L.WHO:
        if who in named:
            pick = picks.get(who) if isinstance(picks, dict) else None
            pick = pick if isinstance(pick, dict) else {}
            b, more = back(b, who, True, 'own' if pick.get('repair') == 'own' or pick.get('preset') == 'own' or 'restore' in pick else 'face')
            log += [] if 'restore' in pick or pick.get('preset') not in (None, 'own') else more      # (that look goes over it)
    return b, log


def look(who, what):
    """The pick {'repair': what}, as charlooks.plan() and extras() take a look: the player's own, marked."""
    return {**L.PRESETS[(who, 'own')], 'repair': 'face' if what == 'own' else what}


def person(t, who):
    """Whoever the look records hold now, as a look (their own pieces only: what is the player's or the Barber's stays
    out), for the worn record and the render cache. Refused (no_look) when the face is the player's own."""
    recs = L.records(t, who)
    kits = next((k for s, _, k in recs if s == L.BASE_LOOK), recs[0][2] if recs else [])
    if kits is None:
        raise fl.FeatureError('looks_layout', '%08x' % recs[0][0])
    theirs = {g: [] for g in L.GROUPS}
    for k, s in kits:
        role = L.ROLES.get(k)
        if role and k not in L.C.OWN[who]:
            theirs[L.GROUP[role]].append([k, s])
    if not any(L.ROLES.get(k) in L.HEAD_ROLES for k, _ in theirs['face']):
        raise fl.FeatureError('no_look')
    worn = (L.worn_state(t, who)['kits'] or (None, None))[1] or []       # what the outfit worn holds of their shape stays
    theirs['body'] += [[k, s] for k, s in worn if L.ROLES.get(k) in ('shape', 'build') and [k, s] not in theirs['body']]
    seen = hashlib.sha1(','.join(k for g in L.GROUPS for k, _ in theirs[g]).encode()).hexdigest()[:10]
    # ('story': what was bought for the face, piercings, stays as it is)
    p = {'id': 'now_' + seen, 'who': who, 'name': '', 'model': '', 'src': 'story', 'repair': 'drawing', **theirs,
         'outfit': []}
    p['worn'] = L.worn_of({**p, 'src': 'game'})
    return p


def undrawn(t, who):
    """Whether the save has nothing to draw somebody else's face in the look records with (their head or eyes have drawing
    data here and the render cache holds neither): {'repair': 'drawing'} adds it."""
    try:
        heads = {k for k, _ in person(t, who)['face'] if L.ROLES.get(k) in L.HEAD_ROLES and k in L.ALL_CACHE}
        cache = L.worn_state(t, who)['cache']
        return bool(heads) and cache is not None and not heads & {L._kitid(e) for e in cache[1]}
    except fl.FeatureError:
        return False

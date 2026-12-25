# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""More of the game's people for Play as (engine/morepeople.py): the ones whose body is Lucia's or Jason's and that the
generated list (tools/gen_charlooksnpc.py) doesn't have. Made from public tables of the game's data:

    python3 -I extras-tools/gen_morepeople.py --street street_parts.json --chars characters.json --cast DIR
        --peds peds.txt --labels ped_names.rs --kits vi_peds.json --models ped_models.jsonl --titles entities.jsonl
        --heads headnames.tsv [--index index.json --shophair hair.txt --shapes shapes.json --cuts cutnames.txt]

--street, --chars  six.mics.dev (GTA VI Explorer): the pieces of look 1 of every street person and what kind of person it is
--cast             the same site's outfits/data/<model>.json of the story characters in CAST
--peds, --labels   model names: Kerosene's data/peds.txt and the Appearance Menu's src/ped_names.rs
--kits             ragetools/vi-data, the ped entries as one list: every hair and colour a model can have
--models           LeonidaPedia's ped_models.jsonl: a model's 64-bit key beside its name's hash
--titles           LeonidaPedia's entities.jsonl: what the game calls the mission or encounter behind a short code
--heads            one 'joaat<tab>name' line for every head shape the game names (gta6-hash-database)
--index            the 3D files' own list of people (savegarage.dev/assets3d/npc/index.json): with it, also writes
                   ui/wardrobe/npc-more.json (People.shown)
--shophair         one path a line: the same host's hair files (wardrobe/<who>/hair/<piece>_<drawing>.glb)
--shapes           extras-tools/headshapes.mjs's list: where 160 places of the head, the eyes and the mouth are on every face of those files
--faces            people_faces.json beside this file, its part 'made': whose head no 3D file has, the file their body and eyes come from,
                   and where their head's shape and skin are (People.shown)
--cuts             one a line: the game's names of the haircuts and beards (vi-data; the ones of story characters are 'cs_', their name
                   and a name like the others', found by trying which one has the hash)

WHO IS IN
  A person whose head is the one Lucia's or Jason's own body takes (every other body is another skeleton), with the
  face, eyes, brows, lashes and hair of the first look their data lists. A person who is already on the list, by model,
  isn't added, nor one whose face and hair together are exactly someone's who is. Never a child's body, and only
  hair, brows and beards are ever taken from the pieces they wear, never another part of the body.
HAIR COLOUR
  The street tables don't give it. A model the kit lists know takes one of its own colours; any other takes the
  colours of a person on the list who is most like them (the same hair, the same kind of head). The page says so.
HAIR UNDER A HAT
  A person whose look hides or lacks hair takes a hair their model can wear, or that of a person with the same face, or of
  the same age and origin. A man the kit lists know without hair or headwear is bald: he takes the shortest cut there is.
THE HAIRCUT IN 3D
  Every haircut names a plainer one that can stand in for it (tag SHOWN), and that one is what the 3D files have on everybody's
  head: right for the people whose own cut it is, a buzz cut for a big afro for others. The barber's own files have the
  very cut of their name. So each cut is taken from a file that has it, and a cut that no file has is the one most like
  it by its name (Cuts.unlike), which the page says.
"""
import argparse
import base64
import collections
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))
import charlooks as L  # noqa: E402
import charlooksdata as C  # noqa: E402
import haircolours as H  # noqa: E402
import items  # noqa: E402
sys.path.insert(0, str(ROOT / 'tools'))
from gen_charlooksnpc import murmur64  # noqa: E402

BASE = '44e21c90'
DRAWN = {'cabdb7bff241a3ec': 'lucia', '512d17003df0721d': 'jason'}          # the head either body takes
BLANK = {'8edb5664da38c47e', 'ec654e02137d195e'}                            # the skin picture of a head that has none
TEETH = {'lucia': ['9a20772d', 'adb206b7'], 'jason': ['9bb292b4', 'bf43d9dd']}     # teeth, eye caps: everyone's
BROWS = {'lucia': 'ed030e9a', 'jason': '95ca904f'}
LASHES = {'lucia': '5305781b', 'jason': '73c1edb8'}
HAIR, BROW, BEARD = '83bc550a', 'bc5d1108', '1a6f9d53'                      # places of the colours
CUT = '864b03ae'                                                            # and the haircut's
SHOWN, STYLE, LENGTH = '023e5a2f', 'a9473ab4', 'd35f809f'                   # what a haircut says of itself: which one stands in for it, ...
INDUCTION = 'cce8414e'                                                      # Jason's own shaved cut: the barber's file of it leaves the front of the head bare, the one with his hair doesn't
BALD = 'hairbuzzcut_mr1_011_straight_l01_non_non_n_full'
WORDS = (('dyed', 'neon|blue|green|pink|purple|violet|magenta|lilac|teal|pastel|orange|intense|platinum'), ('gray', 'gr[ae]y|white'), ('red', '^red|copper'),
         ('blonde', 'blonde'), ('brown', 'brown|chestnut|dark'), ('black', 'black'))
GROWS = {'black': ('black', 'brown'), 'brown': ('brown', 'black', 'blonde'), 'blonde': ('blonde',), 'red': ('red',), 'gray': ('gray',)}      # brows -> the hair that goes with them
HEADWEAR = {'hair', 'hats', 'helmets', 'masks', 'wraps', 'costume'}
SHOP = {'%08x' % h for h in items.ITEMS} - set(C.ROLES) - {k for w in C.OWN for k in C.OWN[w]}
MINE = {w: set(C.OWN[w]) for w in C.OWN}


def joaat(s):
    h = 0
    for c in s.lower().encode():
        h = (h + c) & 0xffffffff
        h = (h + (h << 10)) & 0xffffffff
        h ^= h >> 6
    h = (h + (h << 3)) & 0xffffffff
    h ^= h >> 11
    return '%08x' % ((h + (h << 15)) & 0xffffffff)


# ---------------------------------------------------------------- names
# what a short code stands for when the game has no title for it: the family it belongs to, then the code itself
FAMILY = (('ie_', 'Street Encounter'), ('cmp_', 'Gang Compound'), ('sws_', 'Street Scene'), ('cti_deal_', 'Dealer Tip'),
          ('cti_pil_', 'Pilot Tip'), ('cti_', 'Contact Tip'), ('con_', 'Contact'), ('com_', 'Contact Job'),
          ('ci_up_', 'Street Scene'), ('ex_disco', 'Discovery'), ('ex_puzz', 'Puzzle'), ('ex_secre', 'Secret'), ('ag_', 'Arcade Game'),
          ('ho_par_', 'Hangout'), ('fro_', 'Gang Front'), ('csc_', 'Side Mission'), ('css_', 'Side Mission'), ('m_', 'Mission'))
# names the rules below would get wrong: written out, each from the model's own name
NAMED = {
    'act_streetracer': 'Street Racer', 'com_deal_intr': 'Tyrone Scene', 'ie_sexrb': 'Robot', 'cs_dirtycop_01': 'Dirty Cop', 'cs_the_hitman': 'The Hitman',
    'cs_manuels_passenger': 'Manuel’s Passenger', 'cs_valentinabodyguard': 'Valentina’s Bodyguard', 'cs_puzzbw': 'Puzzle BW',
    'cs_ricky_billysgang': 'Ricky, Billy’s Gang', 'cs_papa_assistant_00': 'Papa’s Assistant', 'cs_papa_assistant_01': 'Papa’s Assistant #2',
    'cs_club_vip_guest': 'Club VIP Guest', 'cs_mister_mangrove': 'Mister Mangrove', 'cs_papa_audacity': 'Papa Audacity',
    's_x_x_x_abetteryousalon': 'A Better You Salon', 's_x_x_x_hairbyclair': 'Hair by Clair', 's_x_x_x_loriscotthairbeauty': 'Lori Scott Hair Beauty',
    's_x_x_x_peeweesstaff': 'PeeWees Staff', 's_x_x_x_scooterbros': 'ScooterBros', 's_x_x_x_fastfoodmarbles': 'Fast Food Marbles',
    's_x_x_x_ltf': 'LTF', 's_x_x_x_firefighteruniform': 'Firefighter Uniform', 's_x_x_x_armoredswat': 'Armored SWAT',
    's_x_x_x_coastguardtacticalheavy': 'Coast Guard Tactical Heavy', 's_x_x_x_elitecoastguard': 'Elite Coast Guard',
    's_x_x_x_elitecoastguardlight': 'Elite Coast Guard Light', 's_x_x_x_policehelicopter': 'Police Helicopter',
    's_x_x_x_policedispatch': 'Police Dispatch', 's_x_x_x_tacticalheavy': 'Tactical Heavy', 's_x_x_x_tattooparlour_casual': 'Tattoo Parlour Casual',
    's_x_x_x_psychic': 'Psychic', 'ie_nkdjn': 'John Scene', 'g_x_x_italian_mafia': 'Italian Mafia', 'a_x_x_x_touristhigh': 'Tourist High', 'a_x_x_x_genpop': 'Genpop',
    'a_x_x_x_wealthyoldmoney': 'Wealthy Old Money', 'a_x_x_x_motocrossrace_sport': 'Motocross Race Sport', 'a_x_x_x_golfer_sport': 'Golfer Sport',
    'a_x_x_x_yoga_sport': 'Yoga Sport',
}
SAID = re.compile(r'^(Street encounter|Ambient scene|Gang compound|Character interaction|Contact tip|Contact mission|Hangout): (.*)$')
SMALL = {'aa', 'mixed', 'mid', 'low', 'high'}
SUB = {'drivers': 'Drivers', 'robbers': 'Robbers', 'bosses': 'Bosses', 'dealer': 'Dealer', 'chainsawman': 'Chainsaw Man',
       'tower_influencer': 'Tower Influencer', 'bmx_rider': 'BMX Rider', 'player01': 'Player 1', 'player02': 'Player 2', 'player03': 'Player 3'}


def titles(path):
    """{'csc_drt_mall': 'Mall Rats'}: the missions and encounters by their script code."""
    out = {}
    with open(path, encoding='utf-8') as f:
        for line in f:
            e = json.loads(line)
            if e['type'] == 'mission' and re.fullmatch(r'mission:[A-Z][A-Z0-9_]+', e['id']):
                out[e['id'][8:].lower()] = e['name'].strip()
    return out


def title(code, known):
    """The name of what a code belongs to, or None."""
    t = known.get(code) or (known.get(code[2:]) if code.startswith('m_') else None)
    if not t or t.lower() == code or '(' in t:
        return None
    m = SAID.match(t)
    if m:                                                # 'Street encounter: Drunk' names who is in it, a quote does not
        who = m.group(2)
        return None if who[:1] in '“"[' or len(who) > 40 else who + ' Scene'
    return ('Tip: ' if code.startswith('cti_') else '') + t


def base_name(model, known):
    """The name of a model without who it is: ('csc_drt_mall_f_00' -> 'Mall Rats')."""
    if model in NAMED:
        return NAMED[model]
    m = re.match(r'^(?P<c>.*?)(?:_(?P<g>[mfx]))?(?:_(?P<n>\d+))?$', model)
    code = m.group('c')
    if code in NAMED:
        return NAMED[code]
    if code.startswith('cs_'):
        return ' '.join(w.capitalize() for w in code[3:].split('_'))
    s = re.match(r'^([sag])_[mfx]_[xymo]_(?:([a-z]{2})_)?(.*)$', code)
    if s and not code.startswith('ag_'):                 # 's_f_x_kc_firefighteruniform': a kind of person and where
        kind, place, what = s.groups()
        words = [w for w in what.split('_') if w not in SMALL]
        key = '%s_x_x_%s' % (kind, 'x_' if place else '')
        n = NAMED.get(key + '_'.join(words)) or ' '.join(w.capitalize() for w in words)
        return n + (' ' + place.upper() if place and place != 'aa' else '')
    sub = next((k for k in SUB if code.endswith('_' + k)), None)
    head = code[:-len(sub) - 1] if sub else code
    n = NAMED.get(head) or title(head, known)
    if not n:                                            # 'm_bil_pent_outro': the end of a mission is that mission
        head = re.sub(r'_(intro|outro|b)$', '', head)
        n = title(head, known)
    if not n:
        fam, word = next(((p, w) for p, w in FAMILY if head.startswith(p)), ('', ''))
        n = ('%s %s' % (word, head[len(fam):].replace('_', ' ').upper())).strip()
    return n + (', ' + SUB[sub] if sub else '')


# ---------------------------------------------------------------- the pieces
CODE = re.compile(r'head_([a-z]{2}\d)_([a-z]{3})_(\d{3})_([a-z])')


class Data:
    """The engine's own drawing data, by piece: which head, which skin picture, which face."""

    def __init__(self, names):
        self.names, self._e = names, {}

    def e(self, kit):
        if kit not in self._e:
            raw, out = L.ALL_CACHE.get(kit) or L.CUSTOM_CACHE.get(kit), None
            if raw:
                d = dict(json.loads(raw, object_pairs_hook=lambda x: x))
                draw = dict(dict(d['$0xebacf18c'][0])['$0xe7cb9e1b'])
                v = lambda k: dict(draw[k])['$data'][2:]                         # noqa: E731
                out = {'draw': v('$0x41acf8eb'), 'skin': v('$0xead733fc'), 'bump': v('$0xd689b17f'),
                       'tags': {t[0][1][2:]: [dict(x[1])['$data'][2:] for x in t[1:]] for t in d['$0x12f85293']},
                       'place': dict(d['$0xb53667be'])['$data'][2:]}
            self._e[kit] = out
        return self._e[kit]

    def shape(self, kit):
        """The name of a head's shape ('head_fr1_lat_003_m'), or ''."""
        for t in (self.e(kit) or {}).get('tags', {}).get('4bfd27dd', []):
            if t in self.names:
                return re.sub(r'(_full)?(_lod)?$', '', self.names[t])
        return ''

    def face(self, kit):
        """What makes a head that face and no other: its shape and its pictures."""
        e = self.e(kit)
        return (e['draw'], (e['tags'].get('4bfd27dd') or [''])[0], e['skin'], e['bump'])


def kind_of(code):
    """(where from, age) of a head's name: ('lat', 'm'), or ('', '')."""
    m = CODE.search(code or '')
    return (m.group(2), m.group(4)) if m else ('', '')


def piece(name):
    """'head', 'eyes', 'hair', 'brows', 'beard' or 'lashes' of a piece by its name, else None: clothes, body hair and
    every other part of a body are none of these."""
    n = re.sub(r'(_full)?(_lod)?$', '', name)
    if n.endswith('_eyes'):
        return 'eyes'
    m = re.search(r'(?:^|_)(?:(head)|(?!hairacc)(hair|brows|beard|lashes)[a-z]*)_[a-z]{2}\d_', n)     # not 'headphones'
    return m and (m.group(1) or m.group(2))


# the pictures of an iris, by the name in the drawing data of the eyes, and its colour at five places from the pupil out (read
# from the 3D files of the women). All the men's files have one and the same picture, IRIS[''], whoever it is
IRIS = {
    '': '746f5c686e66616b65575d59565a57',
    '307eedd0f1687fbc': '5e4d36664f34624c335d4b375c574e',
    '047a0ccd9ec53d59': '4d3d2c57412c59432e56453456524b',
    '794f6d1c8c269f94': '442d164d2e10482a0f4127133d2b1d',
    'bee188857a5fbf11': '7660488064457c6044725c476f6963',
    '39e23c8d94a8e2a1': '5d675d5b6a685a6b6b535c5a575852',
    '429453b7a2eb9980': '5e4d36664f34624c335d4b375c574f',
    'f4840ef42714d070': '485a6663767f6575805a666f545b5f',
    '8bd44f831a9c0af5': '352a1e4635233a2b1c30251b2f2b27',
    '1955d5c1bb8a433b': '5d69655b66635a615d585a555d605d',
    'acfb3becebe4ffa9': '5e6e575b71625b7166535f58575951',
    '306fbb5e62012af7': '3e2c1b4e351e5137204f382557493c',
    '8328e89d3833a52b': '59574a575c55565c595b605d666866',
}
ROLE = {'head': 'head', 'eyes': 'eyes', 'hair': 'hair', 'brows': 'brows', 'beard': 'brows', 'lashes': 'lashes'}


def fits(kit, what):
    """The engine knows the piece as what its name says, can draw it, and no shop sells it."""
    return L.ROLES.get(kit) == ROLE[what] and kit not in SHOP and bool(L.ALL_CACHE.get(kit) or L.CUSTOM_CACHE.get(kit))


class Cuts:
    """Haircuts and beards by their drawing: what their names say, and how unlike two of them are."""
    HAIR = re.compile(r'hair([a-z]+)_([a-z]{2}\d)_\d+_([a-z]+)_l(\d\d)_(?:non|f(\d\d))_(non|s[fbrlm])_([a-z])_full$')
    FUR = re.compile(r'(beard[a-z]+)_([a-z]{2}\d)_\d+_([a-z]+)_l(\d\d)_([a-z])_full$')
    STYLES = ('afro afropuff bob bouffant boxbraid bun buzzcut caesar combover cornrows crew curtains dreadlocks dutchbraid eartuck fingerwave '
              'flattop flow fohawk frenchbraid halfbun hightop knot lob mohawk mullet pigtails pixie pompadour ponytail quiff receding spiky topknot').split()
    # how far one kind of cut is from another; from any that isn't here, 3
    NEAR = {tuple(sorted(k.split('-'))): float(v) for k, v in (x.split(':') for x in (
        'lob-bob:.8 lob-flow:1 bob-flow:1 curtains-bob:.8 curtains-flow:.9 curtains-lob:1.2 eartuck-bob:.9 eartuck-flow:1 eartuck-pixie:1.2 mullet-flow:1.1 '
        'mullet-bob:1.6 mullet-lob:1.5 bouffant-bob:1.1 bouffant-lob:1.4 bouffant-pompadour:1.5 bun-topknot:.8 bun-halfbun:1 bun-knot:.6 topknot-knot:.5 '
        'topknot-halfbun:1 ponytail-topknot:1.3 ponytail-bun:1.3 ponytail-halfbun:1.3 pigtails-ponytail:1.8 pigtails-dutchbraid:1 pigtails-boxbraid:2 pigtails-lob:2 '
        'pixie-crew:1.5 pixie-caesar:1.2 pixie-quiff:1.3 pixie-spiky:1.4 pixie-bob:1.6 caesar-crew:.8 caesar-buzzcut:1.3 caesar-spiky:1.3 caesar-quiff:1.3 '
        'crew-buzzcut:1 crew-quiff:1 crew-spiky:1 crew-flattop:1.1 quiff-pompadour:.8 quiff-spiky:1 quiff-fohawk:1.2 spiky-fohawk:1 fohawk-mohawk:.9 '
        'hightop-flattop:.8 hightop-afro:1.1 flattop-buzzcut:1.3 fingerwave-caesar:1.4 fingerwave-buzzcut:1.3 dreadlocks-boxbraid:.9 dreadlocks-cornrows:1.8 '
        'boxbraid-cornrows:1.2 dutchbraid-frenchbraid:.8 dutchbraid-cornrows:1.2 frenchbraid-cornrows:1.4 frenchbraid-ponytail:1.5 afro-afropuff:1.4 afro-bob:1.8 '
        'receding-combover:1.1 receding-buzzcut:1.8 receding-caesar:1.7 receding-flow:1.7 combover-caesar:1.5 combover-quiff:1.4 '
        'beardgoatee-beardstache:1.2 beardgoatee-beardbox:1 beardfull-beardbox:.6').split())}
    STRANDS = {('straight', 'wavy'): .6, ('curly', 'wavy'): .8, ('curly', 'straight'): 1.7, ('braided', 'twisted'): .5}
    LOCKS = {'dreadlocks', 'boxbraid', 'cornrows', 'dutchbraid', 'frenchbraid'}           # braids whatever the strands in them are
    # an afro whose curls the game makes itself: without them its tufts are spikes, so it is only for who has that very one
    POOR = {'hairafro_fr1_015_curly_l05_non_non_n_full': 1.5}
    # cuts whose 3D files hold a part of the hair only (two dreadlocks on a bald head, a fringe without a top): one like it is better
    PART = {'hairdreadlocks_mr1_027_twisted_l04_non_sf_n_full': 2.0, 'hairflow_mr1_005_straight_l04_non_sb_p_full': 2.0, 'hairbun_fr1_014_straight_l05_non_sf_p_full': 2.0,
            'cs_mattia_hairflow_mr1_000_straight_l04_non_sl_p_full': 2.0, 'hairreceding_mr1_000_straight_l05_non_sb_m_full': 1.0, 'hairflow_mr1_007_wavy_l05_non_sm_m_full': 1.0, 'hairbun_mr1_011_curly_l03_non_non_n_full': 6.0,
            'hairafro_mr1_009_curly_l03_f03_sf_n_full': 2.0, 'hairafro_fr1_007_braided_l08_non_sl_n_full': 2.0}
    # the barber's own file of a cut that has no hair on top, or strands that stand off it: a person's file of the same cut instead
    TORN = {'hairmullet_mr1_002_straight_l06_f01_sb_m_full', 'hairtopknot_fr1_005_straight_l07_non_sb_m_full', 'hairbun_fr1_004_wavy_l06_non_non_m_full'}
    # cuts with a bare place in the people's own files that the wardrobe fills (viewer-fit.js fill; it knows the barber's files itself)
    # (and a crop painted on the skin under a combover, as a few of those files have, never is theirs: Cuts.bald)
    # a cut whose files have a few dozen long hairs that fly across the forehead of whoever wears it
    WILD = {'hairlob_fr1_000_wavy_l08_non_sb_m_full'}
    BARE = {'hairlob_fr1_044_straight_l08_non_sm_n_full', 'hairflow_mr1_000_wavy_l03_non_sf_m_full', 'hairbob_fr1_000_straight_l05_non_sm_n_full',
            'hairhalfbun_fr1_003_wavy_l09_non_sm_n_full'}

    def __init__(self, data, names):
        self.d, self.names = data, {'%016x' % murmur64(n): n for n in names}
        self.poor, self.part = ({'%016x' % murmur64(n): v for n, v in x.items()} for x in (self.POOR, self.PART))
        self.plain, self._of, held = {joaat(n[:-5]): d for d, n in self.names.items()}, {}, collections.defaultdict(set)
        for k, r in L.ROLES.items():
            e = data.e(k) if r == 'hair' else None
            for t in (e or {}).get('tags', {}).get(SHOWN, ()):
                held[t].add(e['draw'])
        for t, ds in held.items():                                               # a name we don't know, that one cut has: its own
            if len(ds) == 1:
                self.plain.setdefault(t, *ds)

    def shown(self, kit):
        """The drawing of the cut the 3D files have in place of this one: maybe its own; None when it has no name."""
        t = (self.d.e(kit) or {}).get('tags', {}).get(SHOWN)
        return self.plain.get(t[0]) if t else (self.d.e(kit) or {}).get('draw')

    def of(self, draw, kit=None):
        """(style, whose body, strands, length 1 to 9, fade 0 to 3, which way it is combed, the last letter), or None. A cut whose name isn't
        known has the first and the fourth from its tags, and the rest from the one that stands in for it."""
        if draw not in self._of:
            n, x = self.names.get(draw, ''), None
            m, f = self.HAIR.search(n), self.FUR.search(n)
            if m:
                x = (m[1], m[2], m[3], int(m[4]), int(m[5] or 0), m[6], m[7])
            elif f:
                x = (f[1], f[2], f[3], int(f[4]), 0, '', f[5])
            elif kit:
                tags, like = self.d.e(kit)['tags'], self.of(self.shown(kit)) if self.shown(kit) != draw else None
                style = next((w for w in self.STYLES if joaat(w) in tags.get(STYLE, ())), None)
                long = next((k for k in range(1, 12) if joaat('l%02d' % k) in tags.get(LENGTH, ())), None)
                if style and long:
                    x = (style, *(like[1:3] if like else (None, None)), long, *(like[4:] if like else (None,) * 3))
            if not x and not kit:
                return None
            self._of[draw] = x
        return self._of[draw]

    def bald(self, a):
        return 'haircombover_' in self.names.get(a, '')

    def unlike(self, a, b):
        """0 for the same cut, up to about 1 for one hard to tell from it, 3 and more for another kind."""
        if a == b:
            return self.part.get(b, 0.0)
        n = 0.1 + self.poor.get(b, 0) + self.part.get(b, 0)
        a, b = self.of(a), self.of(b)
        if not a or not b:
            return 9.0
        n += sum(v for x, y, v in zip(a[2:], b[2:], (0.5, 0, 0.1, 0.3, 0)) if x is None or y is None)
        a, b = (tuple(y if x is None else x for x, y in zip(p, q)) for p, q in ((a, b), (b, a)))        # what isn't known of one is as the other has it
        two = lambda i: tuple(sorted((a[i], b[i])))                              # noqa: E731
        n += 0 if a[0] == b[0] else self.NEAR.get(two(0), 3.0)
        n += 0 if a[2] == b[2] else self.STRANDS.get(two(2), 2.2) * (0.4 if {a[0], b[0]} <= self.LOCKS else 1)
        n += abs(a[3] - b[3]) * (0.45 if min(a[3], b[3]) >= 5 else 0.7) + abs((a[4] or 0) - (b[4] or 0)) * 0.45
        if a[5] != b[5]:
            s = set(two(5))
            n += 0.35 if s == {'sl', 'sr'} else 1.2 if s == {'sb', 'sf'} else 0.5 if s <= {'sl', 'sm', 'sr'} else 0.8 if 'sb' in s else 0.55
        return round(n + 0.12 * (a[6] != b[6]) + 0.3 * (a[1] != b[1]), 2)


class People:
    """Everything the tables say, joined: the looks being made and the ones the list has."""

    def __init__(self, a):
        with open(a.heads, encoding='utf-8') as f:
            self.d = Data(dict(line.rstrip('\n').split('\t') for line in f))
        j = json.loads(Path(a.street).read_text(encoding='utf-8'))
        self.street = {e.split('_')[0]: [(j['n'][r[0]], r[1], r[2] or BASE) for r in rows] for e, rows in j['p'].items()}
        self.about = {c['name'].split('_')[0]: c for c in json.loads(Path(a.chars).read_text(encoding='utf-8'))['models']
                      if c.get('sub') == 'Street people'}
        self.kits = {joaat(k['name']): k for k in json.loads(Path(a.kits).read_text(encoding='utf-8'))['kits']}
        self.known = titles(a.titles)
        self.cast = {f.stem: json.loads(f.read_text(encoding='utf-8')) for f in sorted(Path(a.cast).glob('*.json'))}
        self.names = {m: n for m, n in self._models(a)}
        self.listed = {k: p for k, p in L.PRESETS.items() if not p.get('more')}  # not what an earlier run of this added
        self.heads, self.eyes, self.by_draw = collections.defaultdict(list), collections.defaultdict(list), collections.defaultdict(list)
        seen = collections.Counter(k for p in self.listed.values() for g in ('face', 'hair') for k, _ in p[g])
        seen.update(k for rows in self.street.values() for _, k, _ in rows)
        order = lambda k: (-seen[k], k)                                          # noqa: E731
        every = sorted(set(L.CUSTOM_CACHE) | set(L.ALL_CACHE), key=order)
        eye = {}                                                                 # an eye drawing -> the face it is of
        for n in self.d.names.values():
            base = re.sub(r'(_lod|_eyes_full|_eyes|_full_lod)$', '', n)
            for x in ('_eyes_full', '_eyes'):
                eye['%016x' % murmur64(re.sub(r'_full$', '', base) + x)] = re.sub(r'_full$', '', base)
        for k in every:
            r = L.ROLES.get(k)
            if r in ('head', 'eyes', 'hair', 'brows', 'lashes') and self.d.e(k):
                self.by_draw[(r, self.d.e(k)['draw'])].append(k)
                if r == 'head' and self.d.e(k)['draw'] in DRAWN and self.d.e(k)['skin'] not in BLANK:
                    self.heads[self.d.face(k)].append(k)
                elif r == 'eyes' and self.d.e(k)['draw'] in eye:
                    self.eyes[eye[self.d.e(k)['draw']]].append(k)
        self.by_name = {self.d.shape(v[0]): v for v in self.heads.values() if self.d.shape(v[0])}
        short = {}                                                               # a model's 64-bit key -> its 32-bit one
        with open(a.models, encoding='utf-8') as f:
            for line in f:
                it = json.loads(line)['item']
                n, q = it['Name'], str(it.get('0xE91FA78E') or '').lower()
                short[q] = n[2:].lower() if n.startswith('0x') else joaat(n)
        self.looks, self.by_head, self.models = [], collections.defaultdict(list), set()    # by_head: head -> [(who, its pieces, name, new)]
        for (who, pid), p in self.listed.items():
            m = str(p.get('model') or '').lower()
            if m:
                self.models.add(short.get(m) or (m[2:].zfill(8) if m.startswith('0x') else joaat(m)))
            if pid != 'own':
                self.know(who, [k for g in L.GROUPS for k, _ in p[g]], p['name'])
        self.fams, self.donors = {}, {'lucia': [], 'jason': []}
        for (who, pid), p in sorted(self.listed.items()):
            if p.get('gen') and not p.get('rawworn'):
                heads = [k for k, _ in p['face'] if L.ROLES.get(k) == 'head']
                cols = [k for k, _ in p['hair'] if L.ROLES.get(k) == 'haircolour' and self.d.e(k)]
                hair = [k for k, _ in p['hair'] if L.ROLES.get(k) == 'hair' and k not in SHOP]
                if heads and self.d.e(heads[0]):
                    self.donors[who].append({'id': pid, 'face': self.d.face(heads[0]), 'hair': hair, 'kind': kind_of(self.d.shape(heads[0])),
                                             'cols': {self.d.e(k)['place']: k for k in cols}, 'own': set(hair) <= MINE[who],
                                             'cut': {self.d.e(k)['draw'] for k in hair if self.d.e(k)}})

    @staticmethod
    def _models(a):
        for line in Path(a.peds).read_text(encoding='utf-8').splitlines():
            if '|' in line and not line.startswith('#'):
                n = line.split('|')[1].strip().lower()
                yield joaat(n), n
        for n in re.findall(r'\(\s*0x[0-9A-Fa-f]{16},\s*"([^"]+)",', Path(a.labels).read_text(encoding='utf-8')):
            yield joaat(n), n.lower()
        for k in json.loads(Path(a.kits).read_text(encoding='utf-8'))['kits']:
            yield joaat(k['name']), k['name'].lower()

    def know(self, who, kits, name, new=False):
        for k in kits:
            if L.ROLES.get(k) == 'head':
                self.by_head[k].append((*self.key(who, kits), name, new))

    def key(self, who, kits):
        """What tells two people apart: face and hair, not the colours the barber can change."""
        return who, frozenset(k for k in kits if k not in MINE[who] and L.ROLES.get(k) != 'haircolour')

    def has(self, who, kits):
        """The name of someone a save with these pieces on would read as too: one who was here before and holds them all
        (now() keeps those first), or one of the new ones with just these."""
        mine = self.key(who, kits)[1]
        heads = [k for k in mine if L.ROLES.get(k) == 'head']
        return next((n for k in heads for w, ks, n, new in self.by_head[k] if w == who and (mine == ks if new else mine <= ks)), None)

    # ------------------------------------------------------------ one person
    def same(self, kit, what):
        """The piece itself, or the one with the same drawing that no shop sells: the barber's own beards are the
        player's to pick, so a look holds the other copy of them. None when the game's data has no other."""
        if fits(kit, what) or kit in MINE['lucia'] | MINE['jason']:
            return kit
        e = self.d.e(kit)
        return next((k for k in self.by_draw[(ROLE[what], e['draw'])] if fits(k, what)), None) if e else None

    def street_look(self, m):
        """The face and hair of a street person's first look: {what: kit}, or None when nothing of it is known."""
        got = {}
        for name, k, state in self.street.get(m, []):
            w = piece(name)
            if w and w not in got:
                got[w] = self.same(k, w)
        return got if got.get('head') and got.get('eyes') else None

    def kit_look(self, m, taken=()):
        """The same for a model only the kit lists know: its first face the engine can draw (one nobody has, when there
        is one), then the first of each hair."""
        faces = [re.sub(r'(_eyes)?(_full)?(_eyes)?(_lod)?$', '', x) for x in (self.kits[m]['slots'].get('eyes') or {}).get('parts', [])]
        faces = [(self.by_name[n][0], self.eyes[n][0]) for n in faces if self.by_name.get(n) and self.eyes.get(n)]
        if not faces:
            return None
        head, eyes = next((f for f in faces if self.d.face(f[0]) not in taken), faces[0])
        got = {'head': head, 'eyes': eyes}
        for w in ('hair', 'brows', 'beard', 'lashes'):
            got[w] = next(iter(self.known_kits(m, w, w)), None)
        return got

    def known_kits(self, m, slot, what=None):
        """What the kit lists say a model can have in a slot: item ids (a colour is one; a hair goes by its drawing)."""
        out = []
        for x in (self.kits.get(m) or {'slots': {}})['slots'].get(slot, {}).get('parts', []):
            if x.startswith('hash_'):
                out.append(x[5:].lower())
            elif what:
                out += [k for k in self.by_draw.get((ROLE[what], '%016x' % murmur64(x)), []) if fits(k, what)][:1]
        return out

    def colours(self, who, m, hair, kind, beard, seed):
        """(the hair colour's kits for a person, in the order the list's own looks hold them, whether they are the
        model's own): HAIR COLOUR above."""
        have = {p: [k for k in self.known_kits(m, 'hash_' + p.upper()) if L.ROLES.get(k) == 'haircolour' and k not in SHOP and self.d.e(k)]
                for p in (HAIR, BROW, BEARD)}
        best, top = [], None
        fam = lambda k: self.family(k)                                           # noqa: E731
        for d in self.donors[who]:
            c = d['cols']
            if HAIR not in c or d['own']:
                continue
            s = 8 * (self.d.e(hair)['draw'] in d['cut']) + 4 * (bool(kind[0]) and kind[0] == d['kind'][0]) + 2 * (kind[1] == d['kind'][1])
            if have[HAIR]:
                s += 20 if c[HAIR] in have[HAIR] else -40
            else:                                                                # a guess is a colour hair grows in, with brows that go with it
                on = {fam(k) for k in have[BROW]} or ({fam(c[BROW])} if BROW in c else set())
                s += 12 * (fam(c[HAIR]) in GROWS) + 8 * (not on or any(fam(c[HAIR]) in GROWS.get(b, ()) for b in on)) + 3 * (fam(c[HAIR]) in on)
                s -= 14 * (fam(c[HAIR]) == 'gray' and kind[1] != 'o')
            s += (6 if c.get(BROW) in have[BROW] else -6) if have[BROW] and BROW in c else 0
            s += 3 * ((BEARD in c) == bool(beard)) + (BROW in c)
            if top is None or s > top:
                best, top = [], s
            if s == top:
                best.append(c)
        c = dict(best[seed % len(best)])
        if have[HAIR] and c[HAIR] not in have[HAIR]:                             # nobody on the list has one of its colours
            c[HAIR] = have[HAIR][seed % len(have[HAIR])]
        if have[BROW] and c.get(BROW) not in have[BROW]:
            c[BROW] = have[BROW][seed % len(have[BROW])]
        keep = {HAIR, BROW, 'bb5a1e47'}
        return [k for p, k in c.items() if beard or p in keep], bool(have[HAIR])

    def family(self, k):
        """The kind of colour a piece is: 'black', 'brown', 'blonde', 'red', 'gray', or its name's first word."""
        if k not in self.fams:
            n = H.of(k, L.CUSTOM_CACHE.get(k) or L.ALL_CACHE.get(k))[0].lower()
            self.fams[k] = next((f for f, w in WORDS if re.search(w, n)), n.split('_')[0])
        return self.fams[k]

    def hairs(self, who, m, face, kind, seed):
        """Hairs a person without one could wear, the likeliest first (HAIR UNDER A HAT above)."""
        out = self.known_kits(m, 'hair', 'hair')
        if m in self.kits and who == 'jason' and not HEADWEAR & set(self.kits[m]['slots']):
            out = [k for k in self.by_draw[('hair', '%016x' % murmur64(BALD))] if fits(k, 'hair')]
        mine = [d for d in self.donors[who] if d['hair'] and not d['own']]
        off = lambda d: (d['face'] != face, d['kind'][1] != kind[1], d['kind'][0] != kind[0])         # noqa: E731
        for how in sorted({off(d) for d in mine}):                               # the same face, else the same age and origin
            group = [d['hair'][0] for d in mine if off(d) == how]
            out += group[seed % len(group):] + group[:seed % len(group)]
        return list(dict.fromkeys(k for k in out if fits(k, 'hair')))

    # ------------------------------------------------------------ the looks
    def who_is(self, m, who, shape):
        """'(F, young)': as the list writes it, the age only when it isn't the usual one."""
        about = (self.about.get(m) or {}).get('prettyName') or ''
        age = next((a for a in ('young', 'old') if re.search(r'\b%s\b' % a, about)), None)
        if not about:
            age = {'y': 'young', 'o': 'old'}.get(kind_of(shape)[1])
        return '(%s%s)' % ('F' if who == 'lucia' else 'M', ', ' + age if age else '')

    def numbered(self, name):
        n, i = name, 1
        while n.lower() in self.used:
            i += 1
            n = '%s #%d' % (name, i)
        self.used.add(n.lower())
        return n

    def person(self, m, pid, model, kind, group, name, got):
        """One look: (id, model, who, kind, group, name, guessed, face, hair), or why there is none."""
        e = self.d.e(got['head'])
        who = DRAWN.get(e and e['draw'])
        if not who:
            return 'another body'
        if e['skin'] in BLANK:
            return 'a head without a face'
        shape, beard = self.d.shape(got['head']), got.get('beard')
        like, seed = kind_of(shape), int(m, 16)
        face = [got.get('brows') or BROWS[who], beard, got['eyes'], got['head'],
                got.get('lashes') or (LASHES[who] if who == 'lucia' else None)] + TEETH[who]
        face = [k for k in dict.fromkeys(face) if k]
        tries = [got['hair']] if got.get('hair') else self.hairs(who, m, self.d.face(got['head']), like, seed)
        hair = next((h for h in tries if not self.has(who, face + [h])), None)
        if not hair:
            return 'the same person as ' + self.has(who, face + tries[:1])
        cols, sure = self.colours(who, m, hair, like, beard, seed)
        name = self.numbered(name if kind == 'cast' else '%s %s' % (name, self.who_is(m, who, shape)))
        self.know(who, face + [hair], name, True)
        self.faces.add(self.d.face(got['head']))
        self.looks.append((pid, model, who, kind, group, name, ('' if got.get('hair') else 'h') + ('' if sure else 'c'), face, [hair] + cols))
        return None

    def make(self):
        """Every look, the story characters first, then the street people by model, then the faces nobody wears."""
        self.used = {p['name'].lower() for p in self.listed.values()}
        self.faces, why = {self.d.face(k) for p in self.listed.values() for k, _ in p['face']
                           if L.ROLES.get(k) == 'head' and self.d.e(k)}, collections.Counter()
        todo = {}
        for m in self.street:
            todo[m] = (self.names.get(m), self.street_look(m))
        for m, k in self.kits.items():
            if not (todo.get(m) or (0, 0))[1]:
                todo[m] = (k['name'].lower(), None)
        for n in CAST:
            if not (todo.get(joaat(n)) or (0, 0))[1]:
                todo[joaat(n)] = (n, None)
        for m in [m for m in todo if m in self.models]:
            del todo[m]
        order = lambda m: (not (todo[m][0] or '').startswith('cs_'), todo[m][0] is None, todo[m][0] or m)     # noqa: E731
        for m in sorted(todo, key=order):
            n, got = todo[m]
            got = got or (self.kit_look(m, self.faces) if m in self.kits else None)
            if n in CAST:
                got = {**(got or {}), **self.cast_look(n)}
            if not got or not got.get('head') or CHILD.search(self.d.shape(got['head'])):
                why['no face or another body'] += 1
                continue
            who = DRAWN.get((self.d.e(got['head']) or {}).get('draw'))
            pid = re.sub(r'^cs_', '', n) if n else 'ped_' + m
            r = self.person(m, n if (who, pid) in self.listed else pid, n or '0x' + m, 'cast' if n and n.startswith('cs_') else 'people',
                            group_of(n), base_name(n, self.known) if n else 'Street Person', got)
            why[re.sub(r' as .*', '', r or 'made')] += 1
        # a face the game has and no model above wears
        holds = collections.defaultdict(list)
        for m, k in self.kits.items():
            for x in (k['slots'].get('eyes') or {}).get('parts', []):
                holds[re.sub(r'(_eyes)?(_full)?(_eyes)?(_lod)?$', '', x)].append(m)
        for face, kits in sorted(self.heads.items(), key=lambda x: (self.d.shape(x[1][0]), x[1][0])):
            n = self.d.shape(kits[0])
            if face in self.faces or not self.eyes.get(n) or n.startswith('player_') or CHILD.search(n):
                continue
            m = next(iter(sorted(holds.get(n, []))), None)
            name = next((w for p, w in FACES if n.startswith(p)), 'Extra Face')
            r = self.person(m or kits[0], 'face_' + kits[0], '', 'people', 'face', name, {'head': kits[0], 'eyes': self.eyes[n][0]})
            why[re.sub(r' as .*', '', 'face: ' + (r or 'made'))] += 1
        return why

    def cast_look(self, model):
        """The pieces of a story character from their own table (--cast), where the kit lists lack them."""
        got = {}
        for r in self.cast.get(model, {'k': []})['k']:
            w = piece(r[0])
            if w and w != 'head' and w not in got and self.same(r[5], w):
                got[w] = self.same(r[5], w)
        n = CAST[model]
        if n and self.by_name.get(n) and self.eyes.get(n):
            got['head'], got['eyes'] = self.by_name[n][0], self.eyes[n][0]
        return got

    # ------------------------------------------------------------ the 3D view
    def shown(self, index, shop, shapes, names, made=None, barber=None):
        """What the wardrobe needs to show people in 3D (ui/wardrobe/npc-more.json), and how many it can.
        people: {who: {id: [face, hair, brows, marks]}}, the looks of the 3D files' own list whose head, whose hair, and whose
          brows and beard are this person's ('wardrobe/...glb' for a haircut of the barber's files, 'characters/...glb' for the
          player's own, which a few of them wear too). The marks, added up: 1 the
          haircut is only one like theirs, 2 the beard is, 4 the hair painted on that face is of another haircut, 8 the
          haircut has a bare place to fill, 16 it has hairs that fly across the forehead. Someone whose face no file has isn't in it; someone on the list whose file has
          another haircut than theirs, or none, is. 0: the file the list has for them can't be drawn.
          Two more for someone whose head no file has (made, people_faces.json): '' (what gen_haircuts.py does to a haircut) and
          how the page puts their face on the head of the file named first (ui/wardrobe/viewer-face.js). skin: the picture of it.
          to, from: the shape of their head and of the one in that file, in the 3D library. head: another file of the list that has
          their head. like: nobody has that shape, so it goes by the places of theirs in shapes.
        hair: {who: {id: [hair, beard, brows]}}, for them and for everyone the files have: the row of ramps with the colour
          of each, as the strands in the files have the colour the haircut comes with, or none at all; ~row when it is
          that very colour, so that a file which has it keeps it. Jason's own shaved cut in his own colour is his.
          A fourth number is the row of irises the person's eyes have, a fifth the one the file shows, when that isn't the
          first.
        ramps: four 'rrggbb' in one, root to tip (engine/haircolours.py). shop: {who: {drawing: file}}. barber: {who: {piece: file}}, where the
          drawing has another name in the data than in the file.
        shapes: {who: {'mean': [...], id: ...}}, the shape of each face of those files ('own' the player's, which the shop's hair
          is made on): the same 160 places on each, x, y, z; the mean in tenths of a millimetre, then one signed byte each in
          quarters of one, from there. Hair made on another face is moved onto the person's with them, and of several
          files the one from the face most like it is taken.
        sits: the same way, in eighths of a millimetre, the middle of the left and of the right eyeball and how far the mouth is from
          where the files have it."""
        packed = lambda xs, mean, parts: base64.b64encode(bytes(max(-127, min(127, round((a - m / 10) * parts))) & 255 for a, m in zip(xs, mean))).decode()      # noqa: E731
        sits, shapes = shapes['sits'], shapes['places']
        made = {who: {i: {**x, **all_[x['as']]} if 'as' in x else x for i, x in all_.items()} for who, all_ in (made or {}).items()}
        place = lambda k: (self.d.e(k) or {}).get('place')                       # noqa: E731
        draw = lambda k: (self.d.e(k) or {}).get('draw')                         # noqa: E731
        face, theirs, hair, brows = (collections.defaultdict(list) for _ in range(4))
        cuts, mine = Cuts(self.d, names), []
        torn, bare, wild = ({'%016x' % murmur64(n) for n in x} for x in (cuts.TORN, cuts.BARE, cuts.WILD))
        shop = {who: {d: f for d, f in fs.items() if d not in torn} for who, fs in shop.items()}
        ramps, tint, out = {}, {'lucia': {}, 'jason': {}}, {'lucia': {}, 'jason': {}}

        def far(who, a, b):                                                      # how unlike two faces are, millimetres
            p, q = (shapes[who].get('own' if x.endswith('.glb') else x) for x in (a, b))
            return sum(math.dist(p[i:i + 3], q[i:i + 3]) for i in range(0, len(p), 3)) * 3 / len(p) if p and q else 9.0

        def parts(p):
            ks = [k for g in ('face', 'hair') for k, _ in p[g]]
            of = lambda r: [k for k in ks if L.ROLES.get(k) == r]                # noqa: E731
            b = of('brows')
            return {'head': of('head'), 'hair': of('hair') or [k for k in ks if place(k) == CUT], 'beard': sorted(draw(k) for k in b if place(k) in FUR), 'brow':
                    sorted(draw(k) for k in b if place(k) not in FUR), 'fur': b, 'cols': {place(k): k for k in of('haircolour')},
                    'eyes': of('eyes')}

        raw = lambda k: (L.CUSTOM_CACHE.get(k) or L.ALL_CACHE.get(k)) if k else None         # noqa: E731

        def iris(q):
            m = re.search(rb'"\$0xead733fc":\{"\$data":"0x([0-9a-f]{16})"\}', raw((q['eyes'] or [None])[0]) or b'')
            return list(IRIS).index(m[1].decode()) if m and m[1].decode() in IRIS else None

        def coloured(who, pid, q, file):
            c, out = q['cols'], []
            top = c.get(HAIR)
            fur = [next((k for k in q['fur'] if (place(k) in FUR) == b), None) for b in (True, False)]
            for k, on in ((top, (q['hair'] or [None])[0]), (c.get(BEARD) or c.get('435c1aa9') or top, fur[0]), (c.get(BROW) or top, fur[1])):
                name, stops = H.of(k, raw(k), raw(on))
                n = ramps.setdefault(''.join(x[1:] for x in H.ramp(stops)), len(ramps))
                own = on == INDUCTION and k in C.OWN[who]
                out.append(~n if own or name and name == H.of(None, None, raw(on))[0] else n)
            to, has = iris(q), 0 if who == 'jason' else iris(file)
            tint[who][pid] = out + ([] if None in (to, has) or to == has else [to] if not has else [to, has])
        for who, looks in index['looks'].items():
            for i, x in sorted(looks.items()):
                p = self.listed.get((who, i))
                if not p or not x.get('hair'):
                    continue
                if x['base'].get('joints', 0) > 3000:                            # a file with a skeleton for each of its parts: it comes to pieces
                    out[who][i] = 0
                    continue
                q = parts(p)
                coloured(who, i, q, q)
                if q['head'] and draw(q['head'][0]) in DRAWN and x['kind'] == 'people':       # with the player's own body
                    face[(who, self.d.face(q['head'][0]))].append(i)
                elif q['head'] and x['kind'] != 'people':                        # a story character's own head, for another look of theirs
                    theirs[(who, q['head'][0])].append(i)
                q['hairs'] = sum(z['strands'] for z in x['hair']['pieces'] if z['slot'] == 'hair')
                if q['hair']:
                    cuts.of(draw(q['hair'][0]), q['hair'][0])
                    has = cuts.shown(q['hair'][0]) if q['hairs'] else None
                    mine.append((who, i, q, has))
                    if has:
                        hair[(who, has)].append((i, q))
                brows[(who, tuple(q['beard']))].append((i, q))
        n, faces = collections.Counter(), {}
        for who in shop:
            for d in shop[who]:
                hair.setdefault((who, d), [])

        def cut(who, at, q):
            """(how unlike it is, the file) of the haircut most like a person's: the barber's, else the one with the most hair on
            the face most like theirs."""
            d, file = draw(q['hair'][0]), (barber or {}).get(who, {}).get(q['hair'][0])
            cuts.of(d, q['hair'][0])
            if q['hair'][0] == INDUCTION:
                return 0, 'characters/jason/base_hair.glb'
            if file and not file.endswith(f'_{d}.glb'):
                return 0, file
            _, d, off = min((cuts.unlike(d, k), k, cuts.unlike(d, k)) for w, k in hair if w == who)
            if d in shop.get(who, {}):
                return off, shop[who][d]
            most = max(x[1]['hairs'] for x in hair[(who, d)])
            return off, min(hair[(who, d)], key=lambda x: (x[1]['hairs'] < 0.9 * most, far(who, at, x[0]), x[0]))[0]
        for who, i, q, has in mine:                                              # on the list already
            off, own = cut(who, i, q)
            now, same = cuts.unlike(draw(q['hair'][0]), has) if has else 9.0, draw(q['hair'][0]) == has
            if off < now - 0.2 or not q['hairs']:
                out[who][i] = [i, own, i] + [1] * (off > 0)
                n['on the list, another haircut'] += 1
                n['on the list, one like it'] += off > 0
            elif now and not same:
                out[who][i] = [i, i, i, 1]
                n['on the list, as it was, one like it'] += 1
        new = [(x[0], x[2], {'face': [(k, '') for k in x[7]], 'hair': [(k, '') for k in x[8]]}) for x in self.looks]
        old = [(i, w, p) for (w, i), p in self.listed.items() if p.get('kind') and (i not in index['looks'].get(w, {}) or i in made.get(w, {}))]       # (listed, and not in the files)
        whole = [(i, w, p) for (w, i), p in L.library().items()]                 # (with a body of their own: engine/npclibrary.py)
        for pid, who, p in new + old + whole:
            q = parts(p)
            if not q['head'] or not q['hair']:
                n['no head or no hair of their own'] += 1
                continue
            at, new_ = face.get((who, self.d.face(q['head'][0]))) or theirs.get((who, q['head'][0])), None
            if not at and pid in made.get(who, ()):
                new_ = made[who][pid]
                at = [new_['lend']]
            if not at:
                n['no face'] += 1
                continue
            mine_ = pid if new_ else at[0]                                       # whose places are on that face
            off, own = cut(who, mine_, q)
            want, fur = tuple(q['beard']), brows.get((who, tuple(q['beard'])))
            if not fur:                                                          # a beard no file has: one like it
                for k in q['fur']:
                    cuts.of(draw(k))
                want = min((b for w, b in brows if w == who and len(b) == len(want)), key=lambda b: (sum(map(cuts.unlike, want, b)), b))
                fur = brows[(who, want)]
            two = min(fur, key=lambda x: (x[1]['brow'] != q['brow'], far(who, mine_, x[0]) + 3 * (x[0] != own), x[0]))      # noqa: B023
            like = (off > 0) + 2 * (want != tuple(q['beard']))
            out[who][pid] = [at[0], own, two[0]] + [like] * (like > 0)
            coloured(who, pid, q, parts(self.listed[(who, at[0])]))
            if new_:
                faces[(who, pid)] = ({k: v for k, v in new_.items() if k not in ('lend', 'as')}, draw(q['hair'][0]))
                n['with a face put together'] += 1
            n['shown'] += 1
            n['of them with a haircut like theirs'] += off > 0
            n['of them with a beard like theirs'] += like > 1
        # what else the page has to know: 4 when the hair painted on that face is of another cut (the face is somebody else's, or the hair
        # in the file is only like theirs), 8 when there is a bare place to fill, 16 when hairs of it fly across the forehead
        worn = {(who, i): (draw(q['hair'][0]), has) for who, i, q, has in mine}
        for who, i in worn:
            if worn[(who, i)][1] in bare | wild or cuts.bald(worn[(who, i)][1]):
                out[who].setdefault(i, [i, i, i])
        for who, people in out.items():
            for i, x in people.items():
                if not x:
                    continue
                mark, cut_, own_ = x[3] if len(x) > 3 else 0, re.search(r'_([0-9a-f]{16})\.glb$', x[1]), faces.get((who, i))
                has, painted = cut_[1] if cut_ else worn.get((who, x[1]), (0, 0))[1], own_[1] if own_ else worn.get((who, x[0]), (0,))[0]
                mark += 4 * bool(has and (cuts.bald(has) or painted and cuts.unlike(painted, has) > 0.6)) + 8 * bool(not cut_ and has in bare) + 16 * bool(not cut_ and has in wild)
                x[3:] = [mark, '', own_[0]] if own_ else [mark] if mark else []
                n['with hair painted for another cut'] += bool(mark & 4)
                n['with a bare place to fill'] += bool(mark & 8)
                n['with hairs across the forehead'] += bool(mark & 16)
        forms = {}
        for who, people in out.items():
            used = lambda new_: {'own' if i.endswith('.glb') else i for k, x in people.items() if x and ((who, k) in faces) == new_ for i in x[:3]} & set(shapes[who])      # noqa: B023, E731
            ids = sorted(used(False))
            mean = [round(sum(c) / len(ids) * 10) for c in zip(*(shapes[who][i] for i in ids))]
            forms[who] = {'mean': mean, **{i: packed(shapes[who][i], mean, 4) for i in sorted({*ids, *used(True), *(i for w, i in faces if w == who)})}}
        places = {}
        for who, all_ in sits.items():
            some = [x for i, x in all_.items() if (who, i) not in faces]
            mean = [round(sum(c) / len(some) * 10) for c in zip(*some)]
            places[who] = {'mean': mean, **{i: packed(x, mean, 8) for i, x in sorted(all_.items())}}
        return {'format': 'vice-versa-npc/1', 'ramps': list(ramps), 'irises': list(IRIS.values()), 'hair': tint, 'people': out, 'shapes': forms, 'sits': places}, n


def group_of(model):
    """The part of the list a model is in: 'mission' for the people of a mission or an encounter, else 'street'."""
    return 'mission' if re.match(r'(m|csc|css|cti|con|com|ie|cmp|ex|ag|ho|fro|ci|sws|act)_', model or '') else 'street'


FUR = {'44d2709f', 'f693cf81'}                                               # places of beards, the brows have another
CHILD = re.compile(r'_[mf]k\d_|_[mf]c\d_|_k$')
# story characters whose own table has pieces the kit lists lack: the face by its name when those don't say it either
CAST = {'cs_buck_wilder': 'hc_cs_buck_wilder_head_mr1_cau_000_m', 'cs_mister_mangrove': None, 'cs_mangrove_hunter': None, 'cs_merman': None,
        'cs_kent_paul': None, 'cs_kai': None, 'cs_chuck': None, 'cs_papa_audacity': None}
# what a face belongs to, by its name
FACES = (('hc_stripper_joh_', 'Dancer Jack of Hearts'), ('hc_stripper_delights_', 'Strip Club Dancers PG'), ('hc_kingfishers_', 'Kingfishers'),
         ('hc_sexrobot_', 'Robot'), ('hc_cs_little_sal_', 'Little Sal'), ('cs_donnie_', 'Donnie'), ('cs_raul_', 'Raul'), ('hc_cs_kyle_', 'Kyle'))


# ---------------------------------------------------------------- the file
HEAD = """# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
\"\"\"More of the game's people for Play as: %(n)s looks, %(people)s of them people of its streets, missions and encounters,
%(cast)s of the story and %(faces)s faces it has that no one we know of wears. Generated by extras-tools/gen_morepeople.py, which
has the rules and the sources (CREDITS.md); do not edit.

LOOKS: (id, model, who, kind, group, name, picked, face, hair), like charlooksnpc.LOOKS; every one is a face and hair, so
  the player's own body and clothes stay. group: 'street', 'mission' or 'face'. picked: 'h' when the hair isn't in the
  data (most of them wear a hat) and 'c' when the hair's colour isn't, so that one like it was picked; the page says so.
ROLES: role -> the pieces of these looks that charlooks.py has from nowhere else.
Never tested on a console: the page says so.
\"\"\"
"""


def write(p, out):
    looks = p.looks
    n = collections.Counter('faces' if x[4] == 'face' else 'cast' if x[3] == 'cast' else 'people' for x in looks)
    new, mine = {}, {k for ks in getattr(sys.modules.get('morepeople'), 'ROLES', {}).values() for k in ks.split()}
    for x in looks:
        for k in x[7] + x[8]:
            if k in mine or dict.get(L.ROLES, k) is None and k not in C.OWN[x[2]]:
                new[k] = L.ROLES[k]
    q = lambda s: '"%s"' % s                                                     # noqa: E731
    text = HEAD % {'n': format(len(looks), ','), **{k: format(n[k], ',') for k in ('people', 'cast', 'faces')}} + 'LOOKS = (\n'
    text += ''.join('    (%s),\n' % ', '.join(q(v if isinstance(v, str) else ' '.join(v)) for v in x) for x in looks) + ')\nROLES = {\n'
    for r in sorted(set(new.values())):
        text += "    '%s': (\n" % r
        ks = sorted(k for k in new if new[k] == r)
        text += ''.join("        '%s '\n" % ' '.join(ks[i:i + 12]) for i in range(0, len(ks), 12)) + '    ),\n'
    text += '}\n'
    out.write_text(text, encoding='utf-8')
    return set(new)


def take_out(path, kits):
    """engine/lookkits.py (the pieces of people who aren't on the list) without the ones that are on it now."""
    s, left = path.read_text(encoding='utf-8'), 0
    a, z = s.index('_KITS = {'), s.index('\n}\n')
    body = '_KITS = {\n'
    for role, block in re.findall(r"    '(\w+)': \((.*?)\),", s[a:z], re.S):
        ks = [k for q in re.findall(r"'([0-9a-f]+)'", block) for k in re.findall('.{8}', q) if k not in kits]
        left += len(ks)
        body += "    '%s': (\n%s),\n" % (role, '\n'.join("        '%s'" % ''.join(ks[i:i + 14]) for i in range(0, len(ks), 14)))
    s = s[:a] + body.rstrip('\n') + s[z:]
    s = re.sub(r"(other people that no look here holds: )[\d,]+", lambda m: m.group(1) + format(left, ','), s, count=1)
    path.write_text(s, encoding='utf-8')
    return left


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for x in ('street', 'chars', 'cast', 'peds', 'labels', 'kits', 'models', 'titles', 'heads'):
        a.add_argument('--' + x, required=True)
    a.add_argument('--index', type=Path)
    a.add_argument('--shophair', type=Path)
    a.add_argument('--shapes', type=Path)
    a.add_argument('--cuts', type=Path)
    a.add_argument('--faces', type=Path, default=Path(__file__).with_name('people_faces.json'))
    a.add_argument('--out', type=Path, default=ROOT / 'engine' / 'morepeople.py')
    a.add_argument('--shown', type=Path, default=ROOT / 'ui' / 'wardrobe' / 'npc-more.json')
    a = a.parse_args()
    p = People(a)
    for w, n in sorted(p.make().items(), key=lambda x: -x[1]):
        print('%5d %s' % (n, w))
    if a.index:
        shop, barber = {'lucia': {}, 'jason': {}}, {'lucia': {}, 'jason': {}}
        for f in a.shophair.read_text(encoding='utf-8').split() if a.shophair else ():
            piece_, drawing = Path(f).stem.split('_')
            shop[f.split('/')[1]][drawing] = barber[f.split('/')[1]][piece_] = f
        shown, n = p.shown(json.loads(a.index.read_text(encoding='utf-8')), shop, json.loads(a.shapes.read_text(encoding='utf-8')), a.cuts.read_text(encoding='utf-8').split(),
                            json.loads(a.faces.read_text(encoding='utf-8')).get('made'), barber)
        a.shown.write_text(json.dumps(shown, separators=(',', ':')) + '\n', encoding='utf-8')
        print('in 3D: %s; %d colours' % (dict(n), len(shown['ramps'])))
    kits = write(p, a.out)
    print('%d looks, %d pieces of their own; %d left in lookkits.py' % (len(p.looks), len(kits), take_out(a.out.parent / 'lookkits.py', kits)))


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Outfits people wear (ui/extras-outfits.js, engine/moreoutfits.py): which outfits there are.

    python3 extras-tools/gen_moreoutfits.py --cast DIR [--street FILE] [--out ui/art/outfits/outfits.json] [--keep DIR] [--report]
    python3 extras-tools/gen_moreoutfits.py --masters DIR --out ui/art/outfits/outfits.json

--cast   the outfits of everybody with a name, one file a person: six.mics.dev's character pages
         (/clothes/outfits/data/<model>.json), read as data, untrusted
The one outfit each of the app's own looks brings (charlooks.PRESETS) is added to them.
--masters  our own renders of the outfits, <id>.webp with a transparent ground, drawn with the app's 3D view: put in front of
         the wall everybody in the app stands at, and made small. Only outfits with a picture are kept (--keep)

WHAT GOES IN
  Only outfits made for Lucia's or Jason's own body (fr1, mr1), only clothes and what is carried with them, told by the name of
  the piece: no body, face, hair, nails, tattoos, dressings, and nothing that is underwear only. An outfit has to be whole:
  something on top and something below, or one piece for both, and shoes. Every piece must be one the game can draw on a
  player: a shop garment, or one with its drawing data (playerpieces.py). For a piece that has none (most people's T-shirts
  and shirts: the game makes theirs up as it runs) the shop garment nearest to it takes its place, of the same kind and near its
  colour, and the outfit says so; where no shop has one near enough the outfit stays out. No outfit twice.

outfits.json
  {format, themes: [[key, words]], colours: [[key, words, hex]], who: [[look id or '', name]], pieces: ['item', 'item:state', ...],
   like: {item: the shop garment that does for it when a save has no room for its drawing data},
   outfits: [[id, L|J, who, number, of, themes, colours, areas, [piece, ...], shop ones that stand in]]}
  areas: a letter for each piece, the order the pieces are in: f one piece for all, t top, o over it, b bottoms, s shoes, h hat,
  g glasses, m mask, n neck, a hands and arms, c carried, k socks and tights
"""
import argparse
import collections
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))
import charlooks as L  # noqa: E402
import charlookshash as H  # noqa: E402
import garmentdrops  # noqa: E402
import garmentfamilies as F  # noqa: E402
import items  # noqa: E402
import money  # noqa: E402
import moreoutfits  # noqa: E402
import equip  # noqa: E402
import playerpieces  # noqa: E402
import tryonpieces  # noqa: E402
import wearoutfit  # noqa: E402

BASE = '44e21c90'
MAX_RARE = 9                      # places a save usually has for pieces that aren't from the shops
BODY = {'fr1': 'lucia', 'mr1': 'jason'}
MODEL = re.compile(r'^(?:(?:cs|css|player|u|dirtycop|s01)_(?:[a-z0-9]+_)*?)?([a-z]+)_(fr1|mr1|[a-z]{2}\d)_(\d{3})')
ORDER = 'ftbsohgmcnkau'            # the pieces that matter most first: what a save has no room for is the end of the list
SWIM = ('brabikini', 'swimsuit', 'undiesswimming')
# what may stand in for what: the same kind first, then these
NEAR = {
    'tshirtpolo': ('tshirtcrewneck',), 'tshirthenley': ('tshirtcrewneck',), 'tshirtvneck': ('tshirtcrewneck',), 'tshirtraglan': ('tshirtcrewneck',),
    'tshirtscoop': ('tshirtcrewneck', 'tanktopcasual'), 'tshirtsports': ('tshirtcrewneck',), 'tshirtcrop': ('tshirtcrewneck',), 'tshirtoffshoulder': ('tshirtcrop',),
    'tanktopsports': ('tanktopcasual',), 'tanktopcropped': ('tanktopcasual',), 'shirtdress': ('shirtcasual',), 'shirtblouse': ('shirtcasual',),
    'shirtcuban': ('shirtcasual',), 'shirtduty': ('shirttactical',), 'shirttactical': ('shirtduty',), 'shirtcrop': ('shirtcasual',),
    'hoodiezip': ('hoodiepullover',), 'hoodiepullover': ('sweatshirtcrewneck',), 'sweatshirtvneck': ('sweatshirtcrewneck',), 'sweatshirtturtleneck': ('sweatshirtcrewneck',),
    'shortswork': ('shortscargo', 'shortschinos'), 'shortscargo': ('shortschinos', 'shortscasual'), 'shortschinos': ('shortscasual', 'shortscargo'),
    'shortsboard': ('shortsswim',), 'shortstrack': ('shortssports',), 'shortssports': ('shortstrack',), 'shortsswim': ('shortsboard', 'shortssports'),
    'shortscasual': ('shortschinos',), 'shortsjeans': ('shortscasual', 'shortschinos'), 'pantscropped': ('pantschinos', 'pantsdress'),
    'pantschinos': ('pantsdress',), 'pantswork': ('pantscargo',), 'pantsduty': ('pantstactical', 'pantsdress'), 'pantstactical': ('pantscargo',), 'pantsleggings': ('pantstrack',),
    'pantsdress': ('pantschinos',), 'pantsjeans': (), 'pantscargo': ('pantswork',), 'pantstrack': (), 'skirtpencil': ('skirttube',), 'skirttube': ('skirtpencil',),
    'jacketblouson': ('jacketbomber',), 'jacketbomber': ('jacketblouson', 'jacketharrington'), 'jacketharrington': ('jacketbomber',), 'jacketbaseball': ('jacketbomber',),
    'jacketchore': ('jacketshacket', 'jacketdenim'), 'jacketshacket': ('jacketchore',), 'jacketfield': ('jacketchore',), 'jacketblazer': ('jacketsuit',), 'jacketsuit': ('jacketblazer',),
    'jacketracer': ('jacketbiker',), 'jackettrack': ('hoodiezip',), 'dressmini': ('dresscocktail',), 'dresscocktail': ('dressmini',), 'dresssun': ('dresstunic', 'dressmini'),
    'dresswrap': ('dresssun', 'dressmini'), 'dresstunic': ('dresssun',), 'dressplaysuit': ('fullbodyromper', 'dressjumpsuit'), 'dressjumpsuit': ('fullbodyromper',),
    'dressblouson': ('dressmini',), 'bootsbiker': ('bootsankle', 'bootscombat'), 'bootskneehigh': ('bootslong',), 'bootsriding': ('bootskneehigh',),
}
# themes: key, the words shown, words in the model's name of who wears it, kinds of pieces that make it one on their own
FRONT = (
    '797c7fef', '7cc39acc', '3e532180', 'e9767770', '22575006', '0e1ae8cf', '0ec5fdec', 'a5703887', '52f9f4d6', '8db724cd', '1a47d52a', 'cf6e84a8',
    'fcc4cb25', '65a5c506', '34292c6e', 'd3ab18dc', 'cef014fa', '836bb3c4', '7832ed5d', 'a5d60616', '37033e69', '672c01cd', '24d3cb62', '07325345',
    '4abcb74e', '0e228eb7', 'b46ae70f', '31a6ddf0', '05d35513', '07e19410', '6e1130d2', '126c4a00', '0b6dd7eb', '46e9eaca', '0738f3f2', 'bbe45ca4',
    '3aed22fa', '88728979', '6be92a0d', '123a5a3f', '8c69663a', '0cb18cc6', '6556bcce', '592c4939', 'd4241a37', '521bfdfc', 'd9ce1fd8', '731329e8',
)
THEMES = (
    ('police', 'Police and security', ('police', 'vcpd', 'sheriff', 'swat', 'patrol', 'trooper', 'security', 'guard', 'bouncer', 'correction', 'detective', 'parole', 'dirtycop', 'coastguard'),
     ('armortorsoswat', 'armortorsolaw', 'badgepolicegeneric', 'badgepoliceofficer', 'badgehighwaypatrolsheriff', 'beltattachmentpolice', 'holstersshoulderpolice', 'patchswatgeneric')),
    ('rescue', 'Medics and firefighters', ('firefighter', 'paramedic', 'doctor', 'nurse', 'medic', 'hospital', 'surgeon', 'dentist', 'pharmac', 'clinic', 'ambulance', 'vet_'),
     ('coatturnout', 'pantsturnout', 'helmetfirefighter', 'pantsscrubs', 'tshirtscrubs', 'coatmedical', 'neckwearstethoscope')),
    ('food', 'Chefs and waiters', ('chef', 'cook', 'kitchen', 'waiter', 'waitress', 'bartender', 'barista', 'waffle', 'restaurant', 'diner', 'cater', 'cellerica', 'barback', 'burger', 'foodtruck', 'grocer', 'donut', 'coffee'),
     ('apronbib', 'apronwaist')),
    ('work', 'Work and overalls', ('construction', 'mechanic', 'worker', 'warehouse', 'dock', 'janitor', 'cleaner', 'gardener', 'landscap', 'delivery', 'postal', 'garbage', 'electric', 'plumb', 'utility', 'trucker', 'factory',
                                   'pest', 'maid', 'farmer', 'gasstation', 'tow', 'airport', 'roadside', 'sanitation', 'repair', 'mover', 'shipyard', 'demolition'),
     ('gilethivis', 'helmetsafety', 'fullbodyoveralls', 'fullbodyboilersuit', 'beltattachmentconstruction', 'gloveswork')),
    ('office', 'Office and suits', ('business', 'office', 'lawyer', 'attorney', 'bank', 'realt', 'agent', 'corporate', 'secretary', 'politic', 'news', 'reporter', 'receptionist', 'president', 'salesman', 'carsales'),
     ('jacketsuit', 'neckweartie', 'vestnolapel')),
    ('party', 'Party and evening', ('party', 'cocktail', 'wedding', 'formal', 'prom', 'glam', 'evening', 'gala', 'quince', 'casino'), ('dresscocktail', 'neckwearbowtie')),
    ('club', 'Club', ('club', 'dj', 'dancer', 'nightlife', 'rave', 'festival', 'vip', 'delights', 'rapper'), ('hatnovelty', 'masksmasquerade')),
    ('beach', 'Beach', ('beach', 'swim', 'surf', 'lifeguard', 'pool', 'sunbath', 'jetski', 'scuba', 'diver', 'snorkel', 'boat', 'speargun', 'merman'),
     ('brabikini', 'swimsuithalter', 'swimsuitplunge', 'swimsuitsport', 'swimsuitlongsleeve', 'swimsuittankini', 'undiesswimming', 'shortsswim', 'shortsboard', 'fullbodyscuba', 'shoesflippers', 'masksdiving')),
    ('sport', 'Sport', ('sport', 'gym', 'activewear', 'fitness', 'golf', 'tennis', 'basketball', 'boxing', 'mma', 'skater', 'jogger', 'runner', 'yoga', 'cyclist', 'athlet', 'trainer', 'hoops'),
     ('basetopssports', 'basebottomssports', 'shortssports', 'fullbodysport', 'tanktopsports', 'tshirtsports', 'brasports', 'helmetcycle')),
    ('biker', 'Bikers', ('biker', '_mc_', 'motoclub', 'motocross'), ('giletbiker', 'jacketbiker', 'pantsbiker', 'jacketracer', 'helmetmotor', 'bootsmotorcross', 'armortorsomotorcross')),
    ('country', 'Country and outdoors', ('cowboy', 'ranch', 'rural', 'redneck', 'hunter', 'fishing', 'swamp', 'wilderness', 'ranger', 'camper', 'mangrove', 'farm', 'keys', 'rodeo', 'hunting'),
     ('hatcowboy', 'bootscowboy', 'hatcampaign', 'beltattachmentoutdoors')),
    ('army', 'Army and tactical', ('military', 'army', 'soldier', 'marine', 'mercenar', 'cartel', 'commando', 'hitman'),
     ('hatcaparmy', 'armortorsomilitary', 'beltattachmentmilitary', 'helmettactical', 'masktactical', 'gilettactical', 'holsterslegtactical')),
    ('jacket', 'Hoodies and jackets', (), ('hoodiepullover', 'hoodiezip', 'jacketbomber', 'jacketdenim', 'jacketbaseball', 'jackettrack', 'jacketharrington', 'jacketblouson', 'jacketchore', 'jacketshacket')),
    ('dress', 'Dresses and skirts', (), ('dressmini', 'dresscocktail', 'dresssun', 'dresswrap', 'dresstunic', 'dressblouson', 'dressplaysuit', 'skirtpencil', 'skirttube', 'skirtboho')),
    ('street', 'Everyday', (), ()),
)
COLOURS = (('black', 'Black', '#1b1b1d'), ('grey', 'Grey', '#8b8d91'), ('white', 'White', '#f2f1ec'), ('red', 'Red', '#c8252b'), ('pink', 'Pink', '#ef7fb0'), ('orange', 'Orange', '#f08a35'),
           ('yellow', 'Yellow', '#f2cb3a'), ('green', 'Green', '#3f8f55'), ('blue', 'Blue', '#2f64b8'), ('purple', 'Purple', '#7a4fb5'), ('brown', 'Brown', '#7a5638'), ('beige', 'Beige', '#cdb892'))
WORDS = {'olive': 'green', 'dark_green': 'green', 'navy': 'blue', 'teal': 'green', 'cream': 'beige', 'tan': 'beige', 'khaki': 'beige', 'charcoal': 'grey', 'silver': 'grey', 'gold': 'yellow', 'gray': 'grey', 'light_blue': 'blue',
         'dark_blue': 'blue', 'burgundy': 'red', 'maroon': 'red', 'lilac': 'purple', 'violet': 'purple', 'magenta': 'pink', 'turquoise': 'blue', 'cyan': 'blue', 'mint': 'green', 'lime': 'green', 'coral': 'orange', 'peach': 'orange',
         **{k: k for k, _, _ in COLOURS}}
# what somebody without a name is called, by words in the name the app has for the look or in the model's name; the first counts
TITLES = (
    ('Firefighter', 'firefighter|fire ?house'), ('Coast guard', 'coast ?guard'), ('Tactical officer', 'tactical ?light|swat'), ('Police dispatcher', 'police ?dispatch'),
    ('Police officer', 'police|cop scatter|dirty ?cop|sheriff|trooper|protective custody|vcpd'), ('Bouncer', 'bouncer'),
    ('Armored truck driver', 'armou?red (?:truck|car)|armored'), ('Security guard', 'security|guard\\b|bulletproof'), ('Airline pilot', 'airplane ?pilot|pilot'), ('Airfield worker', 'airfield'),
    ('Zoo keeper', 'zoo ?keeper'), ('Oceanarium staff', 'oceanarium'), ('Bank teller', 'bank ?teller|national bank'), ('Bartender', 'bartender|bar ?(?:hipster )?staff|barstaff'),
    ('Car rental staff', 'carr? ?ental'), ('Car dealer', 'shopkeeper ?car ?sales|car ?sales'), ('Snack stand staff', 'concession'), ('Construction worker', 'construction'), ('Office worker', 'corporate|office ?worker|assistant'),
    ('Country club guest', 'country ?club'), ('DJ', '\\bdj\\b|dj ?(?:beach|hip)|clubdj'), ('Deli staff', '\\bdeli\\b'), ('Delivery driver', 'delivery'), ('Bus driver', 'driver ?bus|bus ?driver'), ('Chauffeur', 'driver ?private'),
    ('Stable staff', 'equestrian'), ('Funeral director', 'funeral'), ('Gym staff', 'gym ?staff'), ('Valet', 'valet'), ('Hotel staff', 'hotel ?staff|concierge|frontdesk'), ('Kitchen staff', 'kitchen'),
    ('Landscaper', 'landscap'), ('Mobster', 'mafia'), ('Mechanic', 'mechanic'), ('Motocross rider', 'motocross'), ('Motorcyclist', 'motorcycle'), ('Sailor', 'navy'), ('Ferry operator', 'ferry'),
    ('Parking attendant', 'parking'), ('Photographer', 'photo'), ('Racer', 'racer|raceway|race ?organi'), ('Raver', 'raver'), ('Restaurant staff', 'restaurant|waiting ?staff|waiter|waitress|waffle|diner'),
    ('Sanitation worker', 'sanitation|garbage'), ('Diver', 'scuba|diving'), ('Hairdresser', 'salon|barber'), ('Tattoo artist', 'tattoo ?par ?lour|tattoopar'), ('Tattoo customer', 'tattoo'),
    ('Jeweler', 'jewelry'), ('Shoe store staff', 'shoe ?staff'), ('Shop staff', 'shopkeeper|\\bshop\\b|cashier|clerk|store|cellerica|junkyard goods'), ('Tow truck driver', 'towing|junkyard'), ('Winery staff', 'winery'),
    ('Yacht crew', 'yacht'), ('Ranger', 'ranger'), ('Farmer', 'farm'), ('Tourist', 'tourist'), ('Clubber', 'nightlife|\\bclub\\b'), ('Beachgoer', 'beach'), ('Gym-goer', 'activewear|\\bgym\\b|sport'),
    ('Country folk', 'swamp|redneck|rural|thrillbill|ranch|\\brv\\b'), ('Artist', 's4s artist|san4san'), ('Crook', 'criminal|robbery|gang ?compound|gang ?execution|cartel|terro|dealer ?tip|smash and grab'),
    ('Passer-by', ''),
)
CLOSED = ('jackettrack', 'jacketbomber', 'jacketracer', 'jacketbiker', 'coatturnout')     # jackets that are worn shut: enough on top without a shirt
# open at the front (_o_, half open _h_): nobody wears one of them over bare skin here; and two pieces that are next to nothing
OPEN = re.compile(r'(?:hoodiezip|jacket|cardigan)\w*_[oh]_|^hoodiezip_fr1_002|^shirtcasual_fr1_037')
SKIMPY = re.compile(r'^swimsuithalter_fr1_008|^tanktopcropped_fr1_015')
SWIM, THIGH = ('undiesswimming', 'swimsuit'), re.compile(r'^bootslong_')      # swimwear with thigh boots is no beach outfit
UNDRAWN = re.compile(r'^fullbodyoveralls_mr1_005|^skirttube_fr1_001')          # our 3D view draws them with holes or dark blots: no good picture
NO_MODEL = re.compile(r'naked|nude|stripper|hooker|prostitut|kid|child|teen|baby|toddler|corpse|dead|zombie|player_story|css_ufoara|dick|fap|douche|genital|torture|kidnap|hostage|victim', re.I)
NO_NAME = re.compile(r'naked|strip|hooker|dick|fap|douche|kidnap|hostage|corpse|victim|torture|killer|dead|^niko|hitman|^lucia dad$|president', re.I)
# names that are a note of the game's makers more than a name: what is shown instead
SAY = {'Amb Race Organizer': 'Race organizer', 'Y Valet Svr': 'Valet', 'Tal Bu': 'Backup dancer', 'Tal DJ Bd': 'DJ', 'Tal DJ Sj': 'DJ', 'Tal Sk': 'Performer', 'Puzzle BW': 'Passer-by',
       'Nastydimez Baelux': 'Baelux', 'Rob Car Salesman': 'Car salesman', 'Bar Aviator 1': 'Aviator', 'EJ Billysgang': 'EJ', 'Joe Lannuzzi': 'Joe Iannuzzi', 'Jimmy Speargunguy': 'Jimmy',
       'Dealergoon Joe': 'Joe', 'Dealergoon Milton': 'Milton', 'DJ Sj Manager': 'DJ’s manager', 'Donatello Assistant': 'Donatello’s assistant', 'Senators Assistant': 'Senator’s assistant',
       'Boobie Driver': 'Boobie’s driver', 'Cal Sister': 'Cal’s sister', 'Cal Brother in Law': 'Cal’s brother-in-law', 'Hector Bookie': 'Hector', 'Farmer Wendy': 'Wendy', 'Farmer Ronny': 'Ronny',
       'Cellerica Tourguard': 'Tour guard'}


def kind(name):
    """(kind, body, model number) of a piece by its model's name: 'tshirtcrewneck', 'mr1', 'tshirtcrewneck_mr1_012'."""
    m = MODEL.match(name or '')
    return (m.group(1), m.group(2), '%s_%s_%s' % m.groups()) if m else ('', '', '')


area = moreoutfits.area                  # where a piece goes, one letter (engine/moreoutfits.py)


def rgb(h):
    h = (h or '').lstrip('#').lower()
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) if re.fullmatch(r'[0-9a-f]{6}', h) else None


def lab(c):
    lin = [(x / 255 / 12.92) if x <= 10 else ((x / 255 + .055) / 1.055) ** 2.4 for x in c]
    x, y, z = (sum(a * b for a, b in zip(r, lin)) for r in ((.4124, .3576, .1805), (.2126, .7152, .0722), (.0193, .1192, .9505)))
    f = [t ** (1 / 3) if t > .008856 else 7.787 * t + 16 / 116 for t in (x / .9505, y, z / 1.089)]
    return 116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])


def far(a, b):
    """How far two colours are from each other as people see them: the lightness counts a little less than the colour."""
    p, q = lab(a), lab(b)
    return math.sqrt((.8 * (p[0] - q[0])) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2)


LABS = {k: rgb(h) for k, _, h in COLOURS}


def colour_word(c):
    if c is None:
        return ''
    l, a, b = lab(c)
    chroma = math.hypot(a, b)
    if l < 17 and chroma < 14:
        return 'black'
    if chroma < 8:
        return 'black' if l < 24 else 'white' if l > 84 else 'grey'
    hue = math.degrees(math.atan2(b, a)) % 360
    if l > 88 and chroma < 14:
        return 'white'
    if 25 <= hue < 100 and chroma < 30:
        return 'beige' if l > 58 else 'brown' if chroma > 11 else 'grey' if l > 30 else 'black'
    if hue < 18 or hue >= 345:
        return 'pink' if l > 58 or (hue >= 345 and l > 45) else 'red'
    if hue < 45:
        return 'red' if l < 52 and chroma > 32 else 'orange' if l >= 52 else 'brown'
    if hue < 75:
        return 'brown' if l < 48 else 'orange'
    if hue < 105:
        return 'yellow' if l > 55 else 'green' if hue > 95 else 'brown'
    if hue < 190:
        return 'green'
    if hue < 300:
        return 'blue'
    return 'purple' if l < 60 else 'pink'


class Shop:
    """The shop garments of one character, by kind, and the nearest one to a piece."""
    def __init__(self, who):
        self.who, self.by, self.all = who, collections.defaultdict(list), {}
        for key, (w, model, typ, _style, _name, _words, ids) in F.FAMILIES.items():
            if w != who:
                continue
            k, _b, num = kind((model or '') + '_x')
            for i in ids:
                v = F.VARIANTS.get(i)
                c = rgb(v[3]) if v else None
                if not k or c is None or not wearable(who, i):
                    continue
                self.by[k].append((i, num, c))
                self.all[i] = (k, num, c)

    def like(self, k, num, colours, limit):
        """(item, how far) of the shop garment that does best for a piece, or (None, None)."""
        if not colours:
            return None, None
        for n, typ in enumerate((k, *NEAR.get(k, ()))):
            best = None
            for i, m, c in self.by.get(typ, ()):
                d = far(c, colours[0]) + (0 if m == num else 5) + 7 * n
                if best is None or (d, i) < best:
                    best = (d, i)
            if best and best[0] <= limit + 7 * n:
                return best[1], best[0]
        return None, None


def wearable(who, i):
    h = int(i, 16)
    return (L.slot_wearable(who, i) and h not in garmentdrops.DROPPED and i not in tryonpieces.NO_SHOW_IDS.get(who, ()) and h not in equip.HIDES.get(who, {}))


def people():
    """{model: [look id, name shown]} of everybody the app has a look for, and the looks whose picture says too much."""
    faces = json.loads((ROOT / 'extras-tools' / 'people_faces.json').read_text(encoding='utf-8'))
    return {p['model']: p for p in L.PRESETS.values() if p.get('model')}, set(faces.get('story') or ())


def from_cast(folder):
    """(model, number, body code, [(item, state, name, colours, word)]) of every outfit in six.mics.dev's files."""
    for path in sorted(Path(folder).glob('*.json')):
        if NO_MODEL.search(path.stem):
            continue
        j = json.loads(path.read_text(encoding='utf-8'))
        for o in j['o']:
            out = []
            for p in o['p']:
                n, state = (p[0], p[1][2:].lower()) if isinstance(p, list) else (p, BASE)
                name, _slot, _kind, colours, word, item = j['k'][n][:6]
                if re.fullmatch(r'[0-9a-f]{8}', item) and re.fullmatch(r'[0-9a-f]{8}', state):
                    out.append((item, state, str(name), [rgb(c) for c in colours if rgb(c)], str(word)))
            yield path.stem, int(o['i']), out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cast')
    ap.add_argument('--masters', help='make the pictures from these renders, and nothing else')
    ap.add_argument('--street')
    ap.add_argument('--out', default=str(ROOT / 'ui' / 'art' / 'outfits' / 'outfits.json'))
    ap.add_argument('--keep', help='only the outfits with a picture in this folder')
    ap.add_argument('--near', type=float, default=30, help='how far in colour a shop garment may be from the piece it stands in for')
    ap.add_argument('--report', action='store_true')
    a = ap.parse_args()
    if a.masters:
        return pictures(Path(a.masters), Path(a.out).parent)
    P = playerpieces.pieces()
    looks, story = people()
    names, colours, seen = {}, {}, collections.Counter()
    for k, p in P.items():
        names[k] = p['model']
    rows = playerpieces.ROWS.strip().split('\n')
    for line in rows:
        for x in line.split('|')[8].split(' '):
            item, _word, c1, c2 = x.split(':')
            if rgb(c1):
                colours[item[:8]] = [c for c in (rgb(c1), rgb(c2)) if c]
    shop = {w: Shop(w) for w in ('lucia', 'jason')}
    cast = list(from_cast(a.cast))
    for _m, _n, ps in cast:
        for item, _s, name, cs, _w in ps:
            names.setdefault(item, name)
            if cs:
                colours[item] = cs
    if a.street:                                        # more names of pieces
        st = json.loads(Path(a.street).read_text(encoding='utf-8'))
        for ps in st['p'].values():
            for p in ps:
                names.setdefault(p[1], st['n'][p[0]])
    out, no, odd = [], collections.Counter(), collections.Counter()

    def dress(who, ps):
        """The pieces of an outfit as they can be worn: ([(area, item, state, stands in for)], None) or (None, why not)."""
        got, code = [], 'fr1' if who == 'lucia' else 'mr1'
        for item, state in ps:
            name = names.get(item) or ''
            i = F.VARIANTS.get(item)
            k, body, num = kind(name) if name else kind((F.FAMILIES[i[0]][1] or '') + '_x' if i and i[0] in F.FAMILIES else '')
            if not k:
                if L.grooming(who, item) or item in L.C.OWN[who]:
                    continue
                return None, 'unknown piece'
            ar = area(k)
            if ar is None:
                odd[k] += 1
                continue
            if not ar or ar == 'u':
                continue
            if body not in (code,):
                return None, 'other body'
            # (what isn't clothes to the writer would stay on when the outfit comes off: body armor)
            if wearoutfit.is_clothes(who, item) and (wearable(who, item) or item in P and P[item]['who'] == who and int(item, 16) not in garmentdrops.DROPPED
                                       and item not in tryonpieces.NO_SHOW_IDS.get(who, ()) and int(item, 16) not in equip.HIDES.get(who, {})):
                good = int(state, 16) in equip.STATES if L.slot_wearable(who, item) else state in H.states_of(item)
                got.append((ar, item, state if good else BASE, '', k))
                continue
            if ar not in 'ftbso':
                continue                                # a small thing the game can't draw on a player: without it
            i, d = shop[who].like(k, num, colours.get(item), a.near)
            if i is None:
                if ar == 'o':
                    continue
                return None, 'no %s like it' % k
            got.append((ar, i, BASE, item, k))
        # one piece a place; the first one counts
        done, res = set(), []
        for x in sorted(got, key=lambda x: ORDER.index(x[0])):
            place = place_of(who, x[1], x[4], x[0])
            if place in done or x[1] in {y[1] for y in res}:
                continue
            done.add(place)
            res.append(x)
        have = {x[0] for x in res}
        ks = {x[4] for x in res}
        if 'f' in have:
            full = next(x[4] for x in res if x[0] == 'f')
            if full.startswith('dress') or full.startswith('fullbodyromper'):
                res = [x for x in res if x[0] not in 'tb']            # a dress is worn without a second top or trousers
            elif full == 'fullbodyoveralls' and 't' not in have:
                return None, 'overalls without a shirt'
        elif not ('b' in have and ('t' in have or (who == 'jason' and any(k in ks for k in CLOSED)))):
            return None, 'no top' if 'b' in have else 'no trousers'
        if any(k.startswith('bodice') for k in ks) and not any(k.startswith(('pants', 'skirt')) for k in ks):
            return None, 'underwear'
        tops = [moreoutfits.model_of(x[1]) or '' for x in res if x[0] in 'to']
        if 'f' not in have and tops and all(OPEN.search(m) for m in tops):
            return None, 'open over bare skin'
        models = [moreoutfits.model_of(x[1]) or '' for x in res]
        if any(SKIMPY.search(m) for m in models) or any(m.startswith(SWIM) for m in models) and any(THIGH.search(m) for m in models):
            return None, 'next to nothing'
        if any(UNDRAWN.search(m) for m in models):
            return None, 'no good picture of it'
        if 's' not in have:
            return None, 'no shoes'
        swim = any(k.startswith('brabikini') for k in ks), 'undiesswimming' in ks
        if swim[1] and not (swim[0] or any(k.startswith(('swimsuit', 'tshirt', 'tanktop', 'shirt', 'shorts')) for k in ks)):
            return None, 'underwear'
        # the places a save has for what is not from the shops: the smallest things go first
        while sum(1 for x in res if not L.slot_wearable(who, x[1])) > MAX_RARE:
            res.remove([x for x in res if not L.slot_wearable(who, x[1])][-1])
        return res, None

    def place_of(who, item, k, ar):
        p = P.get(item)
        if ar in 'ftbsk':
            return ar
        if ar == 'o':
            return 'gilet' if k.startswith(('gilet', 'vest')) else 'apron' if k.startswith('apron') else 'o'
        if ar in 'hgm':
            return ar
        return p['place'] if p else k

    def add(model, look, name, number, of, who, ps, src):
        res, why = dress(who, ps)
        if res is None:
            no[why] += 1
            return
        out.append({'model': model, 'look': look, 'name': name, 'n': number, 'of': of, 'who': who, 'ps': res, 'src': src})

    per = collections.Counter(m for m, _n, _p in cast)
    for model, n, ps in cast:
        look = looks.get(model)
        if not look or look['id'] in story:
            no['nobody in the list'] += 1
            continue
        if NO_NAME.search(look['name'] or ''):
            no['name'] += 1
            continue
        bodies = collections.Counter(kind(x[2])[1] for x in ps if area(kind(x[2])[0]) in tuple('ftbo'))
        if not bodies:
            no['no clothes'] += 1
            continue
        who = BODY.get(bodies.most_common(1)[0][0])
        if not who:
            no['other body'] += 1
            continue
        add(model, look['id'], look['name'], n, per[model], who, [(i, s) for i, s, *_ in ps], 'cast')
    street = collections.defaultdict(list)
    if a.street:
        for key, ps in st['p'].items():
            street[key.split('_')[0]].append([(p[1], p[2] or BASE) for p in ps if p[3] == 0])
    for p in L.PRESETS.values():
        model = p.get('model') or ''
        if p['id'] in story or NO_MODEL.search(model) or NO_NAME.search(p.get('name') or '') or model in per:
            continue
        h = model[2:].lower() if model.startswith('0x') else '%08x' % money.joaat(model) if model else ''
        full = street.get(h) or ([[tuple(x) for x in p['outfit']]] if p.get('outfit') else [])
        for n, ps in enumerate(full):
            add(model, p['id'], p.get('name') or '', n + 1, len(full), p['who'], ps, 'look')
    if a.report:
        c = collections.Counter((o['src'], o['who']) for o in out)
        print('whole outfits', len(out), dict(c))
        print('left out', no.most_common(60))
        print('kinds not known', odd.most_common(60))
        print('with a stand-in', sum(1 for o in out if any(x[3] for x in o['ps'])), 'rare pieces', collections.Counter(sum(1 for x in o['ps'] if not L.slot_wearable(o['who'], x[1])) for o in out).most_common(14))
    keys, uniq = set(), []
    for o in out:
        k = (o['who'], tuple(sorted(x[1] + x[2] for x in o['ps'] if x[0] in 'ftbsohgm')))
        if k in keys:
            continue
        keys.add(k)
        uniq.append(o)
    print('after the same ones', len(uniq), dict(collections.Counter((o['src'], o['who']) for o in uniq)))
    if a.keep:
        have = {x.stem for x in Path(a.keep).glob('*.webp')}
        uniq = [o for o in uniq if ident(o) in have]
        print('with a picture', len(uniq))
    write(a, uniq, shop, colours, names)
    return uniq, shop, colours, names


def pictures(masters, out, size=(240, 408), quality=70):
    """The renders in front of the wall the people of the app stand at (gen_people_pics.py), small."""
    from PIL import Image, ImageFilter
    from gen_people_pics import lighter, plate
    wall, total, n = plate(*size), 0, 0
    light = [lighter(x) for x in range(256)] * 3 + list(range(256))
    out.mkdir(parents=True, exist_ok=True)
    for f in sorted(masters.glob('*.webp')):
        im = Image.open(f).convert('RGBA').resize(size, Image.LANCZOS).point(light)
        c = wall.copy()
        c.paste(im, (0, 0), im)
        c.filter(ImageFilter.UnsharpMask(0.7, 45, 2)).save(out / f.name, 'WEBP', quality=quality, method=6)
        n, total = n + 1, total + (out / f.name).stat().st_size
    print(n, 'pictures', total // 1024, 'KB')


def ident(o):
    """The outfit's own name in the app: the same after every run."""
    return '%08x' % money.joaat('%s:%d:%s' % (o['model'], o['n'], o['who'][0]))


def title(o):
    p = L.PRESETS.get((o['who'], o['look'])) or {}
    if o['src'] == 'cast' or p.get('kind') != 'people':
        return SAY.get(o['name'], o['name']), True
    text = '%s %s' % (o['name'].lower(), re.sub('_', ' ', o['model']).lower())
    return next(t for t, r in TITLES if re.search(r, text)), False


def anylike(shop, ar, k, num, colours):
    """The shop garment for a piece the save has no room for: like() with no limit, else the nearest colour in the same place."""
    i, _d = shop.like(k, num, colours, 1e6)
    if i or not colours:
        return i
    same = [(far(c, colours[0]), i) for i, (typ, _n, c) in shop.all.items() if area(typ) == ar]
    return min(same)[1] if same else None


def themes(o, name):
    text = ('%s_ %s' % (o['model'], name)).lower()
    ks = {x[4] for x in o['ps']}
    out = [k for k, _w, words, kinds in THEMES if any(w in text for w in words) or any(x.startswith(kinds) for x in ks if kinds)]
    if 'office' in out and not ks & {'jacketsuit', 'neckweartie', 'vestnolapel', 'jacketblazer', 'shirtdress', 'pantsdress', 'skirtpencil', 'shirtblouse'}:
        out.remove('office')
    if 'club' in out and 'office' in out and len(out) > 2:
        out.remove('club')
    return (out or ['street'])[:4]


def in_turn(rows, turns):
    """The rows with their themes taken in turn; plain street clothes twice a round, there are most of them."""
    heaps = collections.defaultdict(list)
    for r in sorted(rows, key=lambda r: r[0]):
        heaps[min((t for t in r[5]), key=lambda t: turns[t] in ('street', 'jacket'))].append(r)
    out = []
    while any(heaps.values()):
        for t in range(len(turns)):
            for _ in range(2 if turns[t] == 'street' else 1):
                if heaps[t]:
                    out.append(heaps[t].pop(0))
    return out


def write(a, uniq, shop, colours, names):
    """outfits.json, see the top of the file."""
    pieces, index, who, wi, rows, like = [], {}, [], {}, [], {}
    per = collections.defaultdict(list)
    for o in uniq:
        o['title'], o['own'] = title(o)
        per[(o['who'], o['title'])].append(o)
    vcol = {i: rgb(v[3]) for i, v in F.VARIANTS.items()}
    P = playerpieces.pieces()
    for (w, t), os_ in sorted(per.items(), key=lambda x: (x[0][0] != 'lucia', not x[1][0]['own'], x[0][1].lower())):
        for n, o in enumerate(sorted(os_, key=lambda o: o['n']) if os_[0]['own'] else os_):
            key = (w, t)
            if key not in wi:
                wi[key] = len(who)
                who.append([o['look'] if o['own'] else '', t])
            ps = []
            for _ar, item, state, _frm, _k in o['ps']:
                x = item if state == BASE else item + ':' + state
                if x not in index:
                    index[x] = len(pieces)
                    pieces.append(x)
                ps.append(index[x])
            cs = []
            for want in ('f', 't', 'o', 'b'):
                for x in o['ps']:
                    if x[0] == want:
                        c = vcol.get(x[1]) or (colours.get(x[1]) or [None])[0]
                        k = colour_word(c)
                        if k and k not in cs:
                            cs.append(k)
            for ar, item, _st, _f, k in o['ps']:
                if ar in 'ftbsohg' and item not in like and not L.slot_wearable(w, item):
                    num = P[item]['model'] if item in P else ''
                    num = kind(num)[2]
                    if ar in 'ftbs' or ar == 'o' and not {x[0] for x in o['ps']} & {'f', 't'}:       # these always: nobody goes without
                        i = anylike(shop[w], ar, k, num, colours.get(item) or [(60, 60, 64)])
                    else:
                        i, _d = shop[w].like(k, num, colours.get(item), 45)
                    like[item] = i or ''
            rows.append([ident(o), 'L' if w == 'lucia' else 'J', wi[key], n + 1, len(os_), [[t[0] for t in THEMES].index(x) for x in themes(o, t)],
                         [[c[0] for c in COLOURS].index(c) for c in cs[:3]], ''.join(x[0] for x in o['ps']), ps, ''.join('1' if x[3] else '0' for x in o['ps']).rstrip('0')])
    # the order on the wall: everybody once before anybody twice, and the kinds of clothes in turn, so that one looks at a
    # policeman, a dancer and a cook and not at thirty shirts
    turns = [t[0] for t in THEMES]
    rows = [r for w in 'LJ' for n in sorted({r[3] for r in rows}) for r in in_turn([r for r in rows if r[1] == w and r[3] == n], turns)]
    # what the wall opens with, picked by eye: uniforms, suits, costumes and party clothes before the everyday ones
    front = [i for i in FRONT if i in {r[0] for r in rows}]
    out = {'format': 'vice-versa-outfits/1', 'themes': [[k, w] for k, w, _a, _b in THEMES], 'colours': [list(c) for c in COLOURS], 'who': who, 'pieces': pieces,
           'like': {k: v for k, v in sorted(like.items()) if v}, 'front': front, 'outfits': rows}
    assert len({r[0] for r in rows}) == len(rows), 'two outfits with one name'
    text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(text + '\n', encoding='utf-8')
    c = collections.Counter(THEMES[t][0] for r in rows for t in r[5])
    print(len(rows), 'outfits', len(who), 'people', len(pieces), 'pieces', len(text) // 1024, 'KB', len(out['like']), 'with a shop one like them')
    print('themes', dict(c.most_common()))
    print('colours', dict(collections.Counter(COLOURS[r[6][0]][0] for r in rows if r[6]).most_common()), 'none', sum(1 for r in rows if not r[6]))
    print('titles', collections.Counter(who[r[2]][1] for r in rows if not who[r[2]][0]).most_common(70))


if __name__ == '__main__':
    main()

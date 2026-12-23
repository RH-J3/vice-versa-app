# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Makes engine/playerpieces.py: every wearable piece made for Jason's or Lucia's own body that has drawing data.

    python3 tools/gen_playerpieces.py clothes_items.json models.jsonl

clothes_items.json is six.mics.dev's data/clothes_items.json (garment model -> the item ids of its colours; CREDITS.md).
models.jsonl is LeonidaPedia's model manifest: which garment models have a 3D file there (its folder and size).
A piece is kept when its model is on a player's body (mr1 Jason, fr1 Lucia), charlooks.CUSTOM_CACHE holds its
render-cache entry and it is something put on: skin, hands, feet, nails, hair, faces and tattoos are left out.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
sys.path.insert(0, str(ROOT / 'tools'))
import charlooks as L  # noqa: E402
import charlookshash as H  # noqa: E402
import gen_npcwear as G  # noqa: E402

WHO = {'mr1': 'J', 'fr1': 'L'}
MODEL = re.compile(r'^(?P<stem>.+?)_(?P<body>mr1|fr1)(?P<rest>_.*|)$')
NOT_WORN = re.compile(r'^(hand|feet|heads?(?!phones)|hair(?!accs)|fingernails|toenails|gore|eyes?|teeth|brows|beard|lashes|skin|body(?!suit|piercing|chains)|medicaldressing|makeup|tattoo)')
# the kind of piece, by how the model's name begins (the longest wins): (group in the list, its slot on the 3D body, noun)
KIND = {
    'hatcap': ('hats', 'hat', 'Cap'), 'hat': ('hats', 'hat', 'Hat'), 'helmet': ('hats', 'hat', 'Helmet'),
    'bandana': ('hats', 'hat', 'Bandana'), 'fitted': ('hats', 'hat', 'Cap'), 'headphones': ('hats', 'hat', 'Headphones'),
    'hairaccs': ('hats', 'hat', 'Hair piece'), 'wrap': ('masks', 'mask', 'Wrap'), 'masks': ('masks', 'mask', 'Mask'),
    'shades': ('accessories', 'accessory', 'Sunglasses'), 'specs': ('accessories', 'accessory', 'Glasses'),
    'goggles': ('accessories', 'accessory', 'Goggles'), 'necklace': ('neck', 'neck', 'Necklace'),
    'neckwear': ('neck', 'neck', 'Neckwear'), 'towelneck': ('neck', 'neck', 'Neck towel'),
    'watch': ('watches', 'watch', 'Watch'), 'bracelet': ('bracelets', 'bracelet', 'Bracelet'),
    'anklets': ('bracelets', 'bracelet', 'Anklet'), 'rings': ('accessories', 'accessory', 'Ring'),
    'bodychains': ('accessories', 'accessory', 'Body chain'), 'piercing': ('accessories', 'accessory', 'Piercing'), 'bodypiercing': ('accessories', 'accessory', 'Body piercing'),
    'gloves': ('gloves', 'gloves', 'Gloves'), 'shoes': ('shoes', 'feet', 'Shoes'), 'boots': ('shoes', 'feet', 'Boots'),
    'socks': ('shoes', 'feet', 'Socks'), 'pants': ('bottoms', 'bottom', 'Pants'), 'shorts': ('bottoms', 'bottom', 'Shorts'),
    'skirt': ('bottoms', 'bottom', 'Skirt'), 'undies': ('bottoms', 'bottom', 'Underwear'),
    'basebottoms': ('bottoms', 'bottom', 'Tights'), 'lingerie': ('bottoms', 'bottom', 'Lingerie'),
    'towelshower': ('bottoms', 'bottom', 'Towel'), 'bra': ('tops', 'top', 'Bra'), 'tape': ('tops', 'top', 'Pasties'),
    'tanktop': ('tops', 'top', 'Tank top'), 'tshirt': ('tops', 'top', 'T-shirt'), 'shirt': ('tops', 'top', 'Shirt'),
    'basetops': ('tops', 'top', 'Base layer'), 'bodice': ('tops', 'top', 'Bustier'),
    'sweatshirt': ('tops', 'top', 'Sweatshirt'), 'hoodie': ('tops', 'top', 'Hoodie'),
    'jacket': ('outerwear', 'outer', 'Jacket'), 'coat': ('outerwear', 'outer', 'Coat'), 'gilet': ('outerwear', 'outer', 'Gilet'),
    'vest': ('outerwear', 'outer', 'Vest'), 'apron': ('outerwear', 'outer', 'Apron'),
    'fullbody': ('full', 'full', 'One-piece'), 'bodysuit': ('full', 'full', 'Bodysuit'), 'dress': ('full', 'full', 'Dress'),
    'swimsuit': ('full', 'full', 'Swimsuit'), 'costume': ('full', 'full', 'Costume'),
}
NOUN = {  # where splitting the model's name reads badly
    'bodicebustier': 'Bustier', 'hatvisor': 'Visor', 'hatbeanie': 'Beanie', 'hatfedora': 'Fedora', 'hatflatcap': 'Flat cap',
    'hattophat': 'Top hat', 'hatsun': 'Sun hat', 'hatcaparmy': 'Army cap', 'shoesheels': 'Heels', 'shoescovers': 'Shoe covers',
    'shoesboat': 'Boat shoes', 'shoesoxford': 'Oxford shoes', 'shoesmoccasin': 'Moccasins', 'shoesbrogues': 'Brogues',
    'shoesslippers': 'Slippers', 'shoesderby': 'Derby shoes', 'shoesmonk': 'Monk shoes', 'undiesthong': 'Thong',
    'undiestanga': 'Tanga briefs', 'undiesbriefs': 'Briefs', 'undiesboxers': 'Boxers', 'undieshipshorts': 'Hipster shorts',
    'brabikini': 'Bikini top', 'bratriangle': 'Triangle bra', 'brasports': 'Sports bra', 'basebottomstights': 'Tights',
    'basetopstights': 'Mesh top', 'wrapneckgaiter': 'Neck gaiter', 'wrapbandana': 'Face bandana', 'wrapbalaclava': 'Balaclava',
    'wraphood': 'Hood', 'neckweartie': 'Tie', 'neckwearcravat': 'Cravat', 'neckwearstethoscope': 'Stethoscope',
    'neckwearsailortie': 'Sailor tie', 'neckwearpussybow': 'Bow blouse tie', 'towelneck': 'Neck towel', 'tapepasties': 'Pasties',
    'tshirtpolo': 'Polo shirt', 'shirtblouse': 'Blouse', 'giletlifevest': 'Life vest', 'fullbodyoveralls': 'Overalls',
    'fullbodyscuba': 'Wetsuit', 'fullbodybodysuit': 'Bodysuit', 'dressjumpsuit': 'Jumpsuit', 'costumetail': 'Tail',
    'jacketblazer': 'Blazer', 'jacketcardigan': 'Cardigan', 'shoescourts': 'Court heels', 'hatcowboy': 'Cowboy hat',
    'fittedshowercap': 'Shower cap', 'lingerieteddy': 'Teddy', 'swimsuittankini': 'Tankini', 'necklacechoker': 'Choker',
    'pantswingsuit': 'Wingsuit pants', 'pantspyjama': 'Pyjama pants', 'watchblancgiroux': 'Blanc Giroux watch',
    'badgepolicegeneric': 'Police badge', 'badgehighwaypatrolsheriff': 'Sheriff badge', 'bagstrapbackpack': 'Bag strap',
    'beltbucklesframe': 'Frame buckle belt', 'beltbucklesplate': 'Plate buckle belt', 'camerahelmet': 'Helmet camera',
    'holsterslegtactical': 'Tactical leg holster', 'holsterslegutility': 'Utility leg holster',
    'holstersshoulderpolice': 'Police shoulder holster', 'holstersshouldertactical': 'Tactical shoulder holster',
    'holsterswaistpolice': 'Police belt holster', 'armortorsobase': 'Body armor', 'armortorsolaw': 'Police body armor',
    'armorlegfootball': 'Football leg pads', 'armorlegmotorcross': 'Motocross leg armor', 'armorlegswat': 'SWAT leg armor',
    'armorloadoutswat': 'SWAT load-out', 'patchpolicegeneric': 'Police patch', 'patchswatgeneric': 'SWAT patch',
    'pinsbadge': 'Pin badge', 'pinsmilitary': 'Military pin', 'sceyes': 'Mascot eyes', 'schelmetdemon': 'Demon helmet',
    'schelmetgeneric': 'Costume helmet', 'schornsdemon': 'Demon horns', 'scloweraccsdemon': 'Demon costume, lower',
    'scmouth': 'Mascot mouth', 'scupperaccsdemon': 'Demon costume, upper', 'scupperaccsgeneric': 'Costume, upper',
    'scuppergarmentdemon': 'Demon costume top', 'slingsmedical': 'Medical sling', 'specialcasegeneric': 'Special case',
    'lightssports': 'Sports light', 'suspendersclip': 'Suspenders', 'tagname': 'Name tag', 'vestnolapel': 'Waistcoat',
    'watchcrowex': 'Crowex watch', 'watchnovak': 'Novak watch', 'watchmedici': 'Medici watch',
}
# the game's categories without a known word, by what is in them
PLACE = {'aa762282': 'specs', '4e347dc1': 'tights', '34596ce1': 'basetops', 'cb9390d3': 'beltattachments', '192e2c0b': 'bracelets2',
         'c612ee21': 'anklets', '96b79275': 'bodices', 'bootswork': 'boots', 'cc2298f7': 'bodypiercings', 'f964bfb7': 'tags',
         'b4489362': 'pasties', '93d8d754': 'towels'}
COLOURS = {'black': (24, 24, 26), 'charcoal': (58, 58, 62), 'grey': (128, 128, 130), 'silver': (188, 190, 194), 'white': (240, 240, 238),
           'cream': (232, 222, 196), 'beige': (200, 178, 146), 'tan': (170, 134, 94), 'brown': (98, 64, 40), 'red': (178, 30, 36),
           'burgundy': (98, 22, 38), 'orange': (224, 112, 34), 'gold': (206, 164, 66), 'yellow': (236, 212, 68), 'olive': (104, 104, 58),
           'green': (52, 132, 68), 'dark green': (28, 66, 44), 'mint': (160, 218, 188), 'teal': (28, 130, 132), 'light blue': (140, 188, 224),
           'blue': (40, 92, 178), 'navy': (28, 38, 74), 'purple': (108, 58, 148), 'lilac': (190, 164, 214), 'pink': (232, 146, 178),
           'hot pink': (222, 40, 126)}


def colour(tag, c1):
    if tag:
        return {'gray': 'grey'}.get(tag.strip().lower(), tag.strip().lower())
    if not re.fullmatch(r'[0-9a-f]{6}', c1 or ''):
        return ''
    r, g, b = (int(c1[i:i + 2], 16) for i in (0, 2, 4))
    among = COLOURS if max(r, g, b) - min(r, g, b) > 14 else ('black', 'charcoal', 'grey', 'silver', 'white')
    return min(among, key=lambda n: sum(w * (a - x) ** 2 for w, a, x in zip((2, 4, 3), (r, g, b), COLOURS[n])))


def shown(tag, c1):
    """The first colour, or the tag's own where the preset's is a neutral base under a coloured cloth, or missing."""
    t = COLOURS.get(colour(tag, '')) if tag else None
    if not re.fullmatch(r'[0-9a-f]{6}', c1 or ''):
        return '%02x%02x%02x' % t if t else ''
    p = [int(c1[i:i + 2], 16) for i in (0, 2, 4)]
    return '%02x%02x%02x' % t if t and max(t) - min(t) > 40 and max(p) - min(p) < 24 else c1


def kind(stem):
    k = max((k for k in KIND if stem.startswith(k)), key=len, default=None)
    return KIND[k] if k else ('other', 'accessory', None)


def noun(stem, base):
    n = NOUN.get(stem) or G.STEM_NOUN.get(stem) or G._from_component(stem)
    if n:
        return n
    k = max((k for k in KIND if stem.startswith(k)), key=len, default='')
    if base and k:
        rest = stem[len(k):]
        return '%s %s' % (rest.capitalize(), base.lower()) if rest else base
    return re.sub(r'(accs|attachment)', ' ', stem).strip().capitalize()


def main():
    M = json.loads(Path(sys.argv[1]).read_text())['m']
    files = {}
    with open(sys.argv[2], encoding='utf-8') as f:
        for r in map(json.loads, f):
            if r['model_kind'] in ('clothing', 'ped_part'):
                files.setdefault(r['page_key'], '%s%d' % (r['model_kind'][0], r['bytes']))
    rows, seen, left = [], set(), {}
    for model in sorted(M):
        m = MODEL.match(model)
        if not m:
            continue
        stem = m['stem'].split('_')[-1] if not m['stem'].startswith('gore') else 'gore'
        if NOT_WORN.match(stem):
            left[stem] = left.get(stem, 0) + len(M[model])
            continue
        group, slot, base = kind(stem)
        ps = []
        for r in M[model]:
            k = r[0]
            if k in seen or k not in L.CUSTOM_CACHE:
                continue
            w = H.where_of(k)
            if not w or w['part'] not in ('piece', None):
                continue
            seen.add(k)
            cs = [shown(r[2], r[3]), r[4] if re.fullmatch(r'[0-9a-f]{6}', r[4] or '') else '']
            ps.append((w, '%s%s:%s:%s:%s' % (k, 'x' if r[1] == 't' else '', colour(r[2], r[3]), cs[0], cs[1])))
        if not ps:
            continue
        # the place it takes: the game's own category of it, one word for a category and its alt and proxy twins
        raw = H.WHERE_NAMES.get(ps[0][0]['category'])
        place = re.sub(r'^(proxy|alt)', '', raw) if raw else (stem if ps[0][0]['category'] == '00000000' else ps[0][0]['category'])
        place = PLACE.get(place) or place
        num = re.match(r'_(\d+)', m['rest'])
        rows.append('|'.join((WHO[m['body']], group, slot, place, noun(stem, base), str(int(num[1])) if num and int(num[1]) else '', model,
                              files.get(model, ''), ' '.join(p.replace(' ', '_') for _, p in ps))))
    out = ROOT / 'engine/playerpieces.py'
    n = {w: sum(r.count(':') // 3 for r in rows if r[0] == w) for w in 'JL'}
    out.write_text(HEADER % (len(seen), n['J'], n['L']) + '\n'.join(rows) + '\n"""\n' + TAIL, encoding='utf-8')
    print(len(seen), n, len(rows), 'models;', out.stat().st_size, 'bytes; left out', sorted(left.items(), key=lambda x: -x[1])[:12])


HEADER = '''# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Generated by tools/gen_playerpieces.py. Do not edit by hand.

Every wearable piece made for Jason's or Lucia's own body that has drawing data (charlooks.CUSTOM_CACHE): %d pieces
(Jason %d, Lucia %d). One line a garment model:
  who|group in the list|slot on the 3D body|place|noun|number|model|3D file|pieces
and each piece item[x]:colour name:first colour:second colour (x: the model's plain template, not one of its colours).
The 3D file is LeonidaPedia's of the same name: its folder (c clothing, p ped_part) and size in bytes, or nothing.
"""
import functools
import json

ROWS = """
'''
TAIL = '''

@functools.lru_cache(1)
def pieces():
    """{item: {'who', 'group', 'slot', 'place', 'name', 'model'}}, read once."""
    out = {}
    for line in ROWS.strip().split('\\n'):
        who, group, slot, place, noun, num, model, _file, ps = line.split('|')
        for p in ps.split(' '):
            k, colour, _c1, _c2 = p.split(':')
            what = noun + (' ' + num if num else '')
            out[k[:8]] = {'who': 'jason' if who == 'J' else 'lucia', 'group': group, 'slot': slot, 'place': place,
                          'name': '%s (%s)' % (what, colour.replace('_', ' ')) if colour else what, 'model': model}
    return out


def look(items):
    """{item: [layer, [[layer it covers, mask], ...]]} from the pieces' own drawing data, as the 3D view's list has them
    (a mask is 256 bits in hex, the highest word first). An item with no drawing data is left out."""
    import charlooks
    out = {}
    for k in items:
        e = charlooks.CUSTOM_CACHE.get(k)
        parts = json.loads(e)['$0xebacf18c'] if e else []
        if parts:
            out[k] = [parts[0]['$0x1d52bc91']['$data'][2:],
                      [[m['$key'][2:], ''.join(w[2:].lower() for w in reversed(m['$data']))] for m in parts[0]['$0x35ff19d7']]]
    return out
'''
if __name__ == '__main__':
    main()

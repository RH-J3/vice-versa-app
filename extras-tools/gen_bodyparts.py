# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The pieces on the Face and body page (engine/bodypartsdata.py): which there are for Lucia's and Jason's bodies, by
where on the body they go, with plain names. Made from public tables of the game's data:

    python3 -I extras-tools/gen_bodyparts.py --kits ped_kits.tsv --street street_parts.json > engine/bodypartsdata.py

--kits    one piece a line with the place it takes on a body (the 32-bit list players share: hash, kit, category_hash)
--street  six.mics.dev (GTA VI Explorer): the pieces every street person wears, with the name of each one's 3D file

WHAT IS IN
  Hair, teeth and grillz only, chosen by name, one piece for each 3D file, the one most people in the game wear. It has to be
  made for one of the two bodies (fr1, mr1) and to come with the data the game draws it from (charlooks.CUSTOM_CACHE).
  Left out: whatever is made for a child or an animal, a story character's own ones, versions nobody in the game wears, and every piece
  whose place isn't in PLACE below. The two bare-body places are not in it and never will be.
  The names are the game's own words for the piece (browsflat_fr1_003_short), numbered where several are alike."""
import argparse
import collections
import csv
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'engine'))
import charlooks as L                                       # noqa: E402
import haircolours as HC                                    # noqa: E402

PLACE = {'brows': '7c50ad43', 'browColour': 'bc5d1108', 'lashes': '83a664e7', 'lowerLashes': '637bc818', 'beard': '44d2709f',
         'beardColour': '435c1aa9', 'teeth': '96edae5c', 'grillz': 'b1b19590', 'chestHair': '775184b7', 'bodyHair': 'a228cc57',
         'legHair': '904bb7ce', 'armpitHair': '13cf4b00'}
CODE = {'lucia': 'fr1', 'jason': 'mr1'}
# what the two have on when the game starts: the first of each list, and the one the game needs no drawing data for
OWN = {'lucia': {'brows': '2e50b2e8', 'browColour': '776b20b8', 'lashes': '5305781b', 'teeth': '9a20772d'},
       'jason': {'brows': '025f155a', 'browColour': 'bdbfef4d', 'lashes': '5d08bce5', 'teeth': '9bb292b4', 'legHair': 'c8c73da0'}}
KINDS = {'lucia': ('brows', 'browColour', 'lashes', 'lowerLashes', 'teeth', 'armpitHair'),
         'jason': ('brows', 'browColour', 'lashes', 'beard', 'beardColour', 'teeth', 'grillz', 'chestHair', 'bodyHair', 'armpitHair', 'legHair')}
NAME = {
    'brows': re.compile(r'^brows(angle|flat|round)_(fr1|mr1)_(\d+)_(short|medium|long)_[nmf]$'),
    'lashes': re.compile(r'^lashes(natural|open|doll|cat)_(fr1|mr1)_(\d+)$'),
    'lowerLashes': re.compile(r'^lashes(natural|open|doll|cat)_(fr1|mr1)_(\d+)$'),
    'beard': re.compile(r'^beard([a-z]+)_(mr1)_(\d+)_(straight|wavy|curly)_l(\d+)_[nmf]$'),
    'chestHair': re.compile(r'^chesthair(full)_(mr1)_(\d+)_(straight|curly)_(light|regular|thick)$'),
    'bodyHair': re.compile(r'^bodyhair(full)_(mr1)_(\d+)_(straight|curly)_(light|regular|thick)$'),
    'legHair': re.compile(r'^leghair(full)_(mr1)_(\d+)_(straight|curly)_(light|regular|thick)$'),
    'armpitHair': re.compile(r'^armpithair(full)_(fr1|mr1)_(\d+)_(straight|curly)_(light|regular|thick)$'),
}
WORD = {'angle': 'Angled', 'flat': 'Flat', 'round': 'Rounded', 'natural': 'Natural', 'open': 'Open', 'doll': 'Doll', 'cat': 'Cat-eye',
        'bandholz': 'Bandholz', 'box': 'Boxed beard', 'braided': 'Braided beard', 'chops': 'Mutton chops', 'ducktail': 'Ducktail',
        'dutch': 'Dutch beard', 'full': 'Full beard', 'goatee': 'Goatee', 'imperial': 'Imperial', 'pencil': 'Pencil beard',
        'soulpatch': 'Soul patch', 'stache': 'Moustache', 'strip': 'Chin strip', 'stubble': 'Stubble', 'vandyke': 'Van Dyke'}
ORDER = {'beard': ('stubble', 'stache', 'soulpatch', 'pencil', 'goatee', 'vandyke', 'strip', 'chops', 'box', 'full', 'ducktail', 'dutch',
                   'bandholz', 'imperial', 'braided'), 'brows': ('angle', 'round', 'flat'), 'lashes': ('natural', 'open', 'doll', 'cat')}
GROUP = {'stubble': 'Stubble', 'stache': 'Moustaches', 'soulpatch': 'Goatees', 'pencil': 'Moustaches', 'goatee': 'Goatees', 'vandyke': 'Goatees',
         'strip': 'Goatees', 'chops': 'Sideburns'}
# the grillz' three designs, by their 3D file, and their finish: the rows of the game's metal palette (2071bb12) their drawing data
# names. Row 59 is on everything the game tags as gold, 60 to 63 on what it tags as silver
GRILLZ = {'001': 1, '002': 2, '004': 3}
METAL = {59: 'Gold', 60: 'Silver', 61: 'Silver', 62: 'Silver', 63: 'Silver'}
# chest hair nobody in the street has, by the name whose hash its 3D file goes by
CHEST = {'e87f43b3': 'chesthairfull_mr1_000_straight_regular', '87e1ac47': 'chesthairfull_mr1_002_straight_thick',
         'ac601b67': 'chesthairfull_mr1_004_curly_light'}


def entry(kit):
    e = L.CUSTOM_CACHE.get(kit)
    return e.decode() if e else ''


def drawing(kit):
    m = re.search(r'"\$0x41acf8eb":\{"\$data":"0x([0-9a-f]{16})"\}', entry(kit))
    return m.group(1) if m else ''


def number(kit):
    return [int(x) for x in re.findall(r'"\$0x(?:c4d75d79|f4fb3dec|ab5d2a85|a41d353b)":(\d+)', entry(kit))]


def special(kit):
    """A version made for one look only (tagged with a tint of its own), or one the game keeps for another use."""
    n = number(kit)
    return '81e331b5' in HC.tags(entry(kit)) or (len(n) == 4 and n[3] == 3)


def metal(kit):
    if '"$0x5ecf9331":{"$data":"0x2071bb12"}' not in entry(kit):
        return 'Another finish'
    has = {METAL.get(x, 'other') for x in number(kit)[:3]}
    return 'Mixed' if 'other' in has else 'Gold and silver' if len(has) == 2 else has.pop()


def colour_name(name):
    name = name.replace('grey', 'gray')
    if not re.fullmatch(r'[a-z]+(_[a-z]+)*_\d{3}', name):
        return name[:1] + name[1:].lower()
    w = name.split('_')[:-1]
    base, tone = w[0], [x for x in w[1:] if x not in ('balayage', 'ombre', 'highlights')]
    tail = [x for x in w[1:] if x in ('balayage', 'ombre', 'highlights')]
    s = ' '.join(tone[::-1] + [base] + tail)
    return s[0].upper() + s[1:]


# the pieces with a public 3D file of their own, which their picture is drawn from (extras-tools/gen_bodyparts_pics.js)
REAL = set("""
beardfull_mr1_008_l05 beardgoatee_mr1_003_l05 beardstubble_mr1_003_l01 beardstubble_mr1_005_l03 beardstubble_mr1_006_l04
brows_fr1_own brows_mr1_own browsangle_fr1_000 browsround_fr1_002 lashes_fr1_own lashes_mr1_own lashesopen_fr1_002
teeth_fr1_000 teeth_mr1_000 teeth_mr1_001
""".split())
# the ones whose public file is a near one's (the list of files says so) and shows what the name says
NEAR = set("""
beardbox_mr1_000_l02 beardbox_mr1_000_l04 beardchops_mr1_001_l02 beardfull_mr1_000_l04 beardfull_mr1_000_l06
beardfull_mr1_001_l05 beardfull_mr1_003_l05 beardfull_mr1_009_l08 beardfull_mr1_013_l07 beardfull_mr1_015_l07
beardgoatee_mr1_000_l04 beardgoatee_mr1_001_l02 beardgoatee_mr1_002_l03 beardgoatee_mr1_004_l04 beardgoatee_mr1_005_l04
beardgoatee_mr1_011_l04 beardstache_mr1_004_l02 beardstubble_mr1_000_l02 beardstubble_mr1_002_l02 beardstubble_mr1_004_l02
lashesnatural_fr1_000
""".split())
# the other beards: the picture that has the shape, the curl and the length the name says
LIKE = {
    'stubble straight 4': 'beardstubble_mr1_006_l04', 'stache straight 2': 'beardstache_mr1_004_l02', 'stache straight 4': 'aa650a4e',
    'soulpatch straight 2': 'beardstubble_mr1_000_l02', 'pencil straight 1': 'beardstubble_mr1_005_l03', 'pencil straight 2': 'beard_strip_straight_2',
    'goatee straight 2': 'beardgoatee_mr1_001_l02', 'goatee straight 3': 'beardgoatee_mr1_002_l03', 'goatee straight 4': 'beardgoatee_mr1_004_l04',
    'box curly 4': 'beardbox_mr1_000_l04', 'full straight 4': 'beardfull_mr1_000_l04', 'full straight 5': 'beardfull_mr1_008_l05',
    'full wavy 5': 'beardfull_mr1_001_l05', 'full curly 5': 'beardfull_mr1_003_l05', 'ducktail straight 4': 'beardfull_mr1_000_l06'}


def picture(slug, kind, g):
    """The picture of a piece: its own, or '~' and the nearest one's or the one made for its kind, where it has no public 3D file."""
    if slug in REAL and kind != 'lowerLashes':
        return slug
    if slug in NEAR:
        return '~' + slug
    if kind == 'beard':
        like = '%s %s %d' % (g[0], g[3], int(g[4]))
        return '~' + (LIKE.get(like) or 'beard_' + like.replace(' ', '_'))
    if kind == 'brows':
        return '~brows_%s_%s_%s' % (g[1], g[0], g[3])
    if kind in ('lashes', 'lowerLashes'):
        return '~' + {'natural fr1': 'lashesnatural_fr1_000', 'open fr1': 'lashesopen_fr1_002'}.get('%s %s' % (g[0], g[1]), 'lashes_%s_%s' % (g[1], g[0]))
    return '%s_%s_%s' % (re.match(r'chest|body|armpit|leg', slug).group(0), g[3], g[4])          # (drawn: gen_bodyparts_hair.py)


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--kits', required=True)
    a.add_argument('--street', required=True)
    o = a.parse_args()
    at = collections.defaultdict(list)
    with open(o.kits, encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter='\t'):
            at[r['category_hash'].lower()].append(r['hash'].lower())
    street = json.load(open(o.street, encoding='utf-8'))
    worn, called = collections.Counter(), {}
    for parts in street['p'].values():
        for i, k, *_ in parts:
            worn[k] += 1
            called.setdefault(k, street['n'][i])
    # a piece nobody wears goes by the name of the worn one with the same 3D file
    file = {drawing(k): n for k, n in called.items() if drawing(k)}
    name = lambda k: re.sub(r'_full$', '', called.get(k) or file.get(drawing(k)) or '')
    out = {w: {} for w in KINDS}
    for who, kinds in KINDS.items():
        for kind in kinds:
            own, rows = OWN[who].get(kind), []
            if kind.endswith('Colour'):
                for k in at[PLACE[kind]]:
                    hit = [HC.NAMED.get(h) or HC._BY_RAMP.get(h) for h in HC.tags(entry(k)).get('b28c2b3f', ())]
                    hit = [x for x in hit if x and not re.search(r'cs_|_cs|player', x[0])]      # (a story character's own)
                    if hit and k != own:
                        rows.append((hit[0][0], k, hit[0][1]))
                shades = ('black', 'brown', 'gray', 'blonde', 'red', 'auburn', 'orange')
                key = lambda r: (next((i for i, s in enumerate(shades) if s in r[0].lower()), 99), r[0].lower())
                got, seen = [], collections.Counter()
                last = set()
                for n, k, stops in sorted(rows, key=key):
                    if n in last:
                        continue
                    last.add(n)
                    c = colour_name(n)
                    seen[c] += 1
                    got.append([k, c, seen[c], '', ' '.join(HC.worn(x) for x in HC.ramp(stops)[1:3]), ''])
                if own:
                    s = HC.of(own, entry(own))[1]
                    got.insert(0, [own, 'Own', 0, '', ' '.join(HC.worn(x) for x in HC.ramp(s)[1:3]), ''])
                out[who][kind] = [[k, c, (n if seen[c] > 1 else 0), s, p, g] for k, c, n, s, p, g in got]
                continue
            if kind == 'teeth':
                mine = {'lucia': [('9a20772d', 'Own', ''), ('998d7603', 'Same teeth, another shade', '')],
                        'jason': [('9bb292b4', 'Own', ''), ('d161fe12', 'Same teeth, another shade', ''), ('36b6a071', 'Rotten teeth', '')]}[who]
                out[who][kind] = [[k, n, 0, s, 'teeth_%s_%s' % (CODE[who], '001' if 'Rotten' in n else '000'), ''] for k, n, s in mine if entry(k)]
                continue
            if kind == 'grillz':
                for k in at[PLACE[kind]]:
                    m = re.match(r'teethaccsgrills_mr1_(\d+)_', called.get(k) or '')
                    if m and worn[k] and not special(k):
                        rows.append((m.group(1), ('Gold', 'Silver', 'Gold and silver', 'Mixed', 'Another finish').index(metal(k)), -worn[k], k))
                out[who][kind] = [[k, 'Grillz', GRILLZ[d], metal(k), '~grillz_%s' % {'Gold and silver': 'both', 'Another finish': 'another'}.get(metal(k), metal(k).lower()), ''] for d, _, _, k in sorted(rows)]
                continue
            best = {}
            for k in at[PLACE[kind]]:
                m = NAME[kind].match(name(k) or CHEST.get(k, ''))
                if not m or m.group(2) != CODE[who] or not entry(k) or special(k):
                    continue
                d = drawing(k) or k
                if d not in best or (-worn[k], k) < (-worn[best[d][0]], best[d][0]):
                    best[d] = (k, m)
            rank = ORDER.get({'lowerLashes': 'lashes'}.get(kind, kind), ())
            slug = lambda m: '%s_%s_%s' % (re.match(r'[a-z]+', m.group(0)).group(0), m.group(2), m.group(3)) + ('_l%02d' % int(m.group(5)) if kind == 'beard' else '')      # noqa: E731, B023
            seen = collections.Counter()
            for k, m in sorted(best.values(), key=lambda x: (rank.index(x[1].group(1)) if x[1].group(1) in rank else 99, int(x[1].group(3)), x[0])):
                g = m.groups()
                if k == own:
                    continue
                if kind == 'beard':
                    n, sub, grp = WORD[g[0]], '%s|%d' % (g[3].capitalize(), int(g[4])), GROUP.get(g[0], 'Beards')
                elif kind == 'brows':
                    n, sub, grp = WORD[g[0]], g[3].capitalize(), ''
                elif kind in ('lashes', 'lowerLashes'):
                    n, sub, grp = WORD[g[0]], '', ''
                else:
                    n, sub, grp = '%s, %s' % (g[3].capitalize(), g[4]), '', ''
                seen[n] += 1
                pic = picture(slug(m), kind, g)
                rows.append([k, n, seen[n], sub, pic, grp])
            rows = [[k, n, (i if seen[n] > 1 else 0), s, p, x] for k, n, i, s, p, x in rows]
            if own and entry(own) or own:
                pic = {'brows': 'brows_%s_own', 'lashes': 'lashes_%s_own', 'legHair': 'leg_straight_regular%.0s'}[kind] % CODE[who]
                rows.insert(0, [own, 'Own', 0, '', pic, ''])
            out[who][kind] = rows
    print('# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.')
    print('"""The pieces on the Face and body page, made by extras-tools/gen_bodyparts.py (not by hand).\n')
    print('PLACE   kind -> where on the body the game puts it (one piece a place)')
    print('OWN     what the two have on when the game starts')
    print('PIECES  who -> kind -> [id, name, number among the same name or 0, more about it, picture (or two colours), group]"""\n')
    print('PLACE = %r\n' % PLACE)
    print('OWN = {')
    for w, d in OWN.items():
        print('    %r: %r,' % (w, d))
    print('}\n\nPIECES = {')
    for w, d in out.items():
        print('    %r: {' % w)
        for k, rows in d.items():
            print('        %r: [' % k)
            for r in rows:
                print('            %r,' % (tuple(r),))
            print('        ],')
        print('    },')
    print('}')


if __name__ == '__main__':
    main()

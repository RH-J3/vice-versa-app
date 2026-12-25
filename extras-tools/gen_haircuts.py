# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Which of the haircuts in the public 3D files each of the game's people wears whose own isn't in them (ui/wardrobe/npc-more.json,
gen_morepeople.py): the one that looks most like theirs, and what is done to it (ui/wardrobe/viewer-recut.js). gen_morepeople.py goes
by the names alone, and two cuts of nearly the same name can look nothing like each other. Run it after that one; it changes
npc-more.json in place.

    python3 extras-tools/gen_haircuts.py --heads headnames.tsv --cuts cutnames.txt --index index.json --shophair hair.txt
        --shapes shapes.json --wanted wanted.json --measured measured.json --alike alike.json --tall tall.json

--wanted    {"names": [the game's names of haircuts], "people": {who: {id: which of them they wear}}}
--measured  {file: {"q80": how long four of five strands are at most (metres), "turn": how much they turn (radians a metre)}}
--alike     {name: {name of a cut the files have: how unlike the two look}}: pictures of all of them on one and the same head
            (six.mics.dev draws every haircut of the game so), brought to one size, outlines and light compared
--tall      {name: how tall the hair is, from its highest to its lowest point (centimetres; six.mics.dev lists it)}
The others as for gen_morepeople.py."""
import argparse
import base64
import collections
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
for d in ('engine', 'tools', 'extras-tools'):
    sys.path.insert(0, str(ROOT / d))
import gen_morepeople as G  # noqa: E402

L = G.L
SHOP = re.compile(r'_([0-9a-f]{16})\.glb$')
PLAIN = {'straight', 'wavy', 'curly'}
# hair that hangs loose: what may be cut shorter or grow. What is tied, plaited or stands up is taken as it is
LOOSE = {'lob', 'bob', 'flow', 'mullet', 'curtains', 'eartuck'}
# what is left of the difference between two kinds of strands: (wanted, there)
STRANDS = {('wavy', 'straight'): .2, ('curly', 'straight'): .9, ('curly', 'wavy'): .4, ('straight', 'wavy'): .4, ('wavy', 'curly'): .6, ('straight', 'curly'): 1.6}
NAMED, MOST = 0.5, 2.6                                                       # how much a name counts beside the picture; how much a picture can count against a cut
# pictures that don't show the cut (a second piece of it far off the head), so that only its name counts
WRONG = {'hairafro_mr1_000_curly_l05_non_sf_m'}
# a height that counts a few stray strands, so that it says nothing of how long the cut is
STRAY = {'hairflow_mr1_013_wavy_l05_non_sf_m'}
# chosen by eye, the 3D view beside the pictures: what stands in for a cut, '' for the one gen_morepeople.py took
PICKED = {
    **dict.fromkeys((
        'hairafro_fr1_000_curly_l06_non_sl_n', 'hairafro_fr1_000_curly_l07_non_sm_m', 'hairafro_fr1_005_curly_l06_non_non_m', 'hairafro_fr1_014_curly_l06_non_sb_m',
        'hairafro_mr1_002_curly_l03_f03_non_n', 'hairafro_mr1_016_curly_l05_non_sf_m', 'hairbun_fr1_019_wavy_l07_non_sm_m', 'haircombover_mr1_002_curly_l06_non_sr_m',
        'hairdreadlocks_fr1_007_straight_l05_non_sm_n', 'hairdreadlocks_fr1_034_curly_l05_non_sl_n', 'hairdreadlocks_mr1_012_curly_l05_non_sm_m',
        'hairdreadlocks_mr1_015_curly_l06_non_non_m', 'hairdreadlocks_mr1_017_curly_l07_non_non_m', 'hairdreadlocks_mr1_037_curly_l06_f02_sf_m',
        'hairdreadlocks_mr1_039_curly_l06_f01_sf_n', 'hairflow_fr1_001_straight_l09_non_sb_w', 'hairflow_mr1_013_wavy_l05_non_sf_m', 'hairlob_fr1_000_curly_l08_non_sr_n',
        'hairlob_fr1_010_wavy_l08_non_sr_m', 'hairlob_fr1_019_wavy_l06_non_sr_m', 'hairlob_fr1_028_curly_l08_non_sr_n', 'hairmullet_fr1_004_straight_l05_non_sb_p',
        'hairpigtails_fr1_004_wavy_l05_non_sm_n', 'hairpixie_mr1_000_straight_l04_non_sr_n', 'hairreceding_mr1_003_straight_l05_non_sb_m'), ''),
    'hairafro_fr1_009_curly_l04_non_non_n': 'hairafropuff_fr1_002_curly_l06_non_sb_n',
    'hairafro_mr1_000_curly_l05_non_sf_m': 'hairafro_mr1_017_curly_l03_f02_non_n',
    'hairdreadlocks_mr1_002_straight_l05_non_sb_m': 'hairdreadlocks_mr1_036_curly_l06_f01_sm_n',
    'hairdreadlocks_mr1_014_straight_l03_non_non_n': 'hairdreadlocks_mr1_004_straight_l04_f03_sf_m',
    'hairknot_fr1_000_braided_l06_non_non_n': 'haircornrows_fr1_004_braided_l07_non_non_n',
    'hairlob_fr1_004_straight_l06_non_sf_n': 'hairlob_fr1_002_straight_l08_non_sf_n',
}


def packed(xs, mean, parts=4):
    """How far off the mean each place is, a signed byte each (as gen_morepeople.py writes them)."""
    return base64.b64encode(bytes(max(-127, min(127, round((a - m / 10) * parts))) & 255 for a, m in zip(xs, mean))).decode()


def named(cuts, a, b):
    """How unlike two haircuts are by their names, as Cuts.unlike has it, but lengths count little: the pictures show them."""
    A, B = cuts.of(a), cuts.of(b)
    if not A or not B:
        return 4.0
    n = 0.1 + cuts.poor.get(b, 0) + cuts.part.get(b, 0) + (0 if A[0] == B[0] else cuts.NEAR.get(tuple(sorted((A[0], B[0]))), 3.0))
    s, t, long = A[2], B[2], A[3] >= 6
    n += 1.5 * (cuts.names.get(b) in cuts.TORN)
    n += 0 if s == t else 1.2 if (s, t) == ('curly', 'wavy') and long else STRANDS[(s, t)] if s in PLAIN and t in PLAIN else cuts.STRANDS.get(tuple(sorted((s or '', t or ''))), 2.2) * (.8 if {A[0], B[0]} <= cuts.LOCKS else 1)
    n += .15 * abs(A[3] - B[3]) + .15 * abs((A[4] or 0) - (B[4] or 0))
    if A[5] != B[5]:
        q = {A[5], B[5]}
        n += .3 if q <= {'sl', 'sm', 'sr'} else .7 if q == {'sb', 'sf'} else .45 if 'sb' not in q or not long else .8
    return round(n + .06 * (A[6] != B[6]) + .3 * (A[1] != B[1]), 2)


def recipe(A, B, m, tall):
    """The word for viewer-recut.js: what makes the cut B more like the wanted one A. m: what was measured of B's file; tall: how
    tall the hair of both is. Long hair that hangs loose only: short and tied hair is taken as it is."""
    out = ''
    if not A or not B or m.get('q80', 0) < .09:
        return out
    if all(tall) and {A[0], B[0]} <= LOOSE:
        f = max(.72, min(1.32, tall[0] / tall[1]))
        if abs(f - 1) > .12:
            out = 'l%d' % round(f * 100)
    # (the files hang wavy hair straight: a strand has eight points in them)
    if A[2] in ('wavy', 'curly') and B[2] in ('wavy', 'straight') and m.get('turn', 99) < 18:
        out += 'c' if A[2] == 'curly' else 'w'
    return out


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for x in ('heads', 'cuts', 'index', 'shophair', 'shapes', 'wanted', 'measured', 'alike', 'tall'):
        a.add_argument('--' + x, required=True, type=Path)
    a.add_argument('--more', type=Path, default=ROOT / 'ui' / 'wardrobe' / 'npc-more.json')
    a.add_argument('--report', type=Path)
    a = a.parse_args()
    read = lambda f: json.loads(f.read_text(encoding='utf-8'))                    # noqa: E731
    data = G.Data(dict(x.split('\t') for x in a.heads.read_text(encoding='utf-8').splitlines()))
    want, measured, index, shapes, alike, tall = read(a.wanted), read(a.measured), read(a.index), read(a.shapes), read(a.alike), read(a.tall)
    short = lambda n: n[:-5] if n.endswith('_full') else n                         # noqa: E731
    names = [x.strip() for x in a.cuts.read_text(encoding='utf-8').split() if x.strip().endswith('_full')]
    cuts, doc = G.Cuts(data, names + [n for n in want['names'] if n not in names]), read(a.more)
    looks = {**L.PRESETS, **L.library()}
    code = {n: h for h, n in cuts.names.items()}
    shapes = shapes.get('places', shapes)

    def hair_of(p):
        ks = [k for g in ('face', 'hair') for k, _ in p[g]]
        return next((k for k in ks if L.ROLES.get(k) == 'hair'), None) or next((k for k in ks if (data.e(k) or {}).get('place') == G.CUT), None)
    shop, there, painted = {'lucia': {}, 'jason': {}}, {'lucia': collections.defaultdict(list), 'jason': collections.defaultdict(list)}, {}
    for f in a.shophair.read_text(encoding='utf-8').split():
        shop[f.split('/')[1]][Path(f).stem.split('_')[-1]] = f
    for who, all_ in index['looks'].items():
        for i, x in sorted(all_.items()):
            k = hair_of(looks[(who, i)]) if (who, i) in looks else None
            if not k:
                continue
            painted[(who, i)] = data.e(k)['draw']
            many = sum(z['strands'] for z in (x.get('hair') or {}).get('pieces', ()) if z['slot'] == 'hair')
            if many and doc['people'][who].get(i) != 0 and i in shapes[who]:
                cuts.of(painted[(who, i)], k)
                if cuts.shown(k):
                    there[who][cuts.shown(k)].append((many, i))

    def of_file(who, src):
        return measured.get(src.replace('/', '__') if src.startswith('wardrobe/') else 'npc__%s__%s_hair.glb' % (who, src), {})
    curls = {(who, d): of_file(who, shop[who][d] if d in shop[who] else there[who][d][0][1]).get('turn', 0) for who in shop for d in set(shop[who]) | set(there[who])}

    def far(who, x, y):
        p, q = shapes[who].get(x), shapes[who].get(y)
        return sum(abs(u - v) for u, v in zip(p, q)) if p and q else 1e9
    n, used, rows = collections.Counter(), collections.Counter(), []
    for who, people in want['people'].items():
        for i, k in sorted(people.items()):
            row = doc['people'][who].get(i)
            if row is None and i in index['looks'][who]:
                row = [i, i, i]
            if not row:
                continue
            made = row[5:]                                                       # (a face put together: it is their own, not that file's)
            name, own = want['names'][k], i if made else row[0]
            h, best, looks_ = code[name], [], {} if short(name) in WRONG else alike.get(short(name), {})
            least = min((v for k_, v in looks_.items()), default=0)
            was = SHOP.search(row[1])
            was = was[1] if was else next((d for d, l in there[who].items() if any(x[1] == row[1] for x in l)), None)
            for d in set(shop[who]) | set(there[who]):
                look = looks_.get(short(cuts.names.get(d, '')))
                # (as many times as unlike as the best there is; a cut that has no picture goes by its name)
                off = (min(MOST, look / max(least, .8)) if look is not None else MOST if looks_ else 0) + NAMED * named(cuts, h, d)
                # (a file whose strands curl far more than the cut's name says)
                off += .6 * (cuts.of(h) and cuts.of(h)[2] in ('straight', 'wavy') and cuts.of(h)[3] >= 4 and curls.get((who, d), 0) > 38)
                best.append((off, d))
            off, d = min(best)
            # today's stays unless another one is clearly nearer
            now = next((x for x, k_ in best if k_ == was), 99)
            pick = PICKED.get(short(name))
            if pick:
                off, d = next((x, k_) for x, k_ in best if short(cuts.names.get(k_, '')) == pick)
            elif was and (pick == '' or now <= off * 1.12):
                off, d = now, was
            if d in shop[who]:
                src = shop[who][d]
            elif d == was and row[1] in {x[1] for x in there[who][d]}:
                src = row[1]
            else:
                most = max(x[0] for x in there[who][d])
                src = min((x for x in there[who][d] if x[0] >= .9 * most), key=lambda x: (far(who, own, x[1]), x[1]))[1]
            word = recipe(cuts.of(h), cuts.of(d), of_file(who, src), (None if short(name) in STRAY else tall.get(short(name)), tall.get(short(cuts.names.get(d, '')))))
            mark = 1 | (2 if len(row) > 3 and row[3] & 2 else 0)
            paint = h if made else painted.get((who, own))
            mark |= 4 if paint and (cuts.bald(d) or cuts.unlike(paint, h) > .6) else 0
            shopped = SHOP.search(src)
            mark |= 8 if not shopped and cuts.names.get(d) in cuts.BARE else 0
            mark |= 16 if not shopped and cuts.names.get(d) in cuts.WILD else 0
            doc['people'][who][i] = [row[0], src, row[2], mark] + ([word, *made] if made else [word] if word else [])
            # (their own colour, not the one the haircut comes with: that is the lender's)
            tint = doc['hair'][who].get(i)
            if tint and tint[0] is not None and tint[0] < 0:
                tint[0] = ~tint[0]
                n['their own colour'] += 1
            n['people'] += 1
            n['another cut than before'] += d != was
            n['changed'] += bool(word)
            used[name] += 1
            rows.append((who, i, name, cuts.names.get(d, d), word, round(off, 2), cuts.names.get(was, was), looks_.get(short(cuts.names.get(was, ''))), looks_.get(short(cuts.names.get(d, '')))))
            for f in ('own' if '/' in src else src, row[0], row[2]):
                form = doc['shapes'][who]
                if f not in form and f in shapes[who]:
                    form[f] = packed(shapes[who][f], form['mean'])
    a.more.write_text(json.dumps(doc, separators=(',', ':')) + '\n', encoding='utf-8')
    if a.report:
        a.report.write_text(json.dumps(rows), encoding='utf-8')
    print(dict(n), len(used), 'haircuts')


if __name__ == '__main__':
    main()

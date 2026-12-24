#!/usr/bin/env python3
# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The wall of faces of Play as (ui/extras-people.js): its pictures, and what hair everybody has.

    python3 extras-tools/gen_people_pics.py --cuts cutnames.txt [--masters DIR] [--shown npc-more.json] [--view index.json ...]
        [--faces people_faces.json] [--out ui/art/people]

--cuts      the game's names of the haircuts, one a line (as gen_morepeople.py)
--masters   everybody as the app's own 3D view draws them, 512 x 512 with nothing behind them: <who>_<id>.webp. Without it the
            list is made for the pictures that are there.
--shown     gen_morepeople.py's other list: whose picture has a haircut or a beard like theirs (ui/wardrobe/npc-more.json)
--view      the list or lists of people the 3D view can show: that of the 3D files (savegarage.dev/assets3d/npc/index.json), and
            npc-more.json where the 3D view uses it (0 there: it can't show them after all)
--faces     who else has a picture (extras-tools/people_faces.json): 198 people the 3D files don't have, put together for the
            picture from the game's own head shapes, eyes and skins, as LeonidaPedia lists them. {like: {id: what is only like
            theirs, as below}, own: [looks without a face], story: [whose picture would give away some of the story]}

people.json {format, tones: [[letter, name]], groups: [[letter, name]], styles: [[letter, name]], people: {id: code}}
            code: '-' when there is no picture; then the hair's colour, the kind of haircut and the cut ('.' for one nobody
            has a name for); 'b' with a beard; 1 to 7 when something in the picture is like theirs and not their own (1 the
            haircut, 2 the beard, 4 the face, added up); 'o' when the look has no face of its own; 'x' when the 3D view can't
            show them (--view); 's' instead of a picture that gives away some of the story
<id>.webp   320 x 400, against the same dark wall with a pink light on it from the left and a blue one from the right
"""
import argparse
import collections
import importlib.util
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))
import charlooks as L  # noqa: E402
import haircolours as H  # noqa: E402

TONES = (('k', 'Black'), ('b', 'Brown'), ('y', 'Blonde'), ('r', 'Red'), ('g', 'Grey or white'), ('c', 'Bright colours'))
GROUPS = (('z', 'Buzz cut or bald'), ('s', 'Short'), ('m', 'Medium'), ('l', 'Long'), ('a', 'Curls and afro'), ('t', 'Braids and locks'),
          ('u', 'Bun or ponytail'), ('w', 'Mullet or mohawk'))
STYLES = (('afro', 'Afro'), ('afropuff', 'Afro puff'), ('bob', 'Bob'), ('bouffant', 'Bouffant'), ('boxbraid', 'Box braids'), ('bun', 'Bun'),
          ('buzzcut', 'Buzz cut'), ('caesar', 'Caesar cut'), ('combover', 'Comb over'), ('cornrows', 'Cornrows'), ('crew', 'Crew cut'), ('curtains', 'Curtains'),
          ('dreadlocks', 'Dreadlocks'), ('dutchbraid', 'Dutch braids'), ('eartuck', 'Ear tuck'), ('fingerwave', 'Finger waves'), ('flattop', 'Flat top'),
          ('flow', 'Flow'), ('fohawk', 'Fohawk'), ('frenchbraid', 'French braids'), ('halfbun', 'Half bun'), ('hightop', 'High top'), ('knot', 'Knot'),
          ('lob', 'Lob'), ('mohawk', 'Mohawk'), ('mullet', 'Mullet'), ('pigtails', 'Pigtails'), ('pixie', 'Pixie cut'), ('pompadour', 'Pompadour'),
          ('ponytail', 'Ponytail'), ('quiff', 'Quiff'), ('receding', 'Receding'), ('spiky', 'Spiky'), ('topknot', 'Topknot'), ('', 'Bald'))
LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZdefhijnopq'
KIND = {**dict.fromkeys(('buzzcut', ''), 'z'), **dict.fromkeys(('mullet', 'mohawk', 'fohawk'), 'w'), **dict.fromkeys(('afro', 'afropuff'), 'a'),
        **dict.fromkeys(('dreadlocks', 'cornrows', 'boxbraid', 'frenchbraid', 'dutchbraid'), 't'),
        **dict.fromkeys(('ponytail', 'bun', 'topknot', 'halfbun', 'knot', 'pigtails'), 'u'),
        **dict.fromkeys(('crew', 'caesar', 'receding', 'quiff', 'spiky', 'combover', 'pompadour', 'flattop', 'hightop', 'fingerwave', 'pixie'), 's')}
# what a colour's name says it is; the rest goes by the colour itself
WORDS = {'black': 'k', 'jet': 'k', 'brown': 'b', 'chestnut': 'b', 'blonde': 'y', 'platinum': 'y', 'bleached': 'y', 'gray': 'g', 'grey': 'g', 'white': 'g', 'silver': 'g', 'red': 'r',
         **dict.fromkeys(('neon', 'blue', 'green', 'lilac', 'magenta', 'pink', 'purple', 'violet', 'yellow', 'dyed'), 'c'), 'orange': 'r'}
FUR = {'44d2709f', 'f693cf81'}


def lab(h):
    r, g, b = (H._lin(h[i:i + 2]) for i in (0, 2, 4))
    l, m, s = (x ** (1 / 3) for x in (.4122 * r + .5363 * g + .0815 * b, .2119 * r + .6807 * g + .1074 * b, .0883 * r + .2817 * g + .63 * b))
    return .2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s


def tone(name, stops):
    """The kind of colour a ramp is: by its name, else by its middle."""
    w = name.lower().replace('_', ' ').replace('-', ' ').split()
    if w and w[0] in WORDS:
        return WORDS[w[0]]
    q = [lab(x.lstrip('#')) for x in H.ramp(stops)]
    li, a, b = (sum(p[i] * k for p, k in zip(q, (.15, .25, .3, .3))) for i in range(3))
    c, hue = math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360
    if c > .035 and not 15 < hue < 105:
        return 'c'
    if hue < 50 and c > .03:
        return 'r'
    return 'k' if li < .3 else 'g' if c < .018 and li > .38 else 'b' if li < .47 else 'y' if c > .02 else 'g'


def codes(names):
    """{id: (colour, kind, cut, beard)} of everyone there is to play as."""
    spec = importlib.util.spec_from_file_location('gen_morepeople', Path(__file__).with_name('gen_morepeople.py'))
    G = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(G)
    d = G.Data({})
    cuts = G.Cuts(d, names)
    raw = lambda k: (L.CUSTOM_CACHE.get(k) or L.ALL_CACHE.get(k)) if k else None      # noqa: E731
    out, odd = {}, collections.Counter()
    letter = {s: x for (s, _), x in zip(STYLES, LETTERS)}
    for (who, pid), p in {**L.PRESETS, **L.library()}.items():
        if pid == 'own':
            continue
        ks = [k for g in ('face', 'hair') for k, _ in p[g]]
        of = lambda r: [k for k in ks if L.ROLES.get(k) == r]                    # noqa: B023, E731
        hair = of('hair') or [k for k in ks if (d.e(k) or {}).get('place') == G.CUT]    # noqa: B023
        e = d.e(hair[0]) if hair else None
        x = cuts.of(e['draw'], hair[0]) if e else None
        cut = x[0].split('hair')[-1] if x else None if hair else ''
        kind = '.' if cut is None else KIND.get(cut)
        if x and cut != 'buzzcut' and x[2] in ('braided', 'twisted'):
            kind = 't' if KIND.get(cut) != 'u' else 'u'
        elif x and x[2] == 'curly' and kind in (None, 's'):
            kind = 'a'
        kind = kind or ('s' if x[3] <= 3 else 'm' if x[3] <= 6 else 'l')
        cols = {(d.e(k) or {}).get('place'): k for k in of('haircolour')}
        k = cols.get(G.HAIR)
        name, stops = H.of(k, raw(k), raw(hair[0] if hair else None))
        fur = any((d.e(b) or {}).get('place') in FUR for b in of('brows'))
        if cut is None:
            odd[hair[0]] += 1
        out[pid] = (tone(name, stops), kind, letter.get(cut, '.'), 'b' if fur else '')
        assert cut is None or cut in letter, cut
    return out, odd


def plate(w, h):
    """The wall behind everybody."""
    from PIL import Image
    im = Image.new('RGB', (w, h))
    px = im.load()
    for y in range(h):
        for x in range(w):
            u, v = (x / w - .5) * .8 + .5, y / h
            a = math.exp(-(((u + .05) / .42) ** 2 + ((v - .38) / .5) ** 2))
            b = math.exp(-(((u - 1.05) / .45) ** 2 + ((v - .3) / .55) ** 2))
            f = 1 - .55 * v
            px[x, y] = (int(20 * f + 74 * a + 10 * b), int(21 * f + 14 * a + 44 * b), int(33 * f + 52 * a + 66 * b))
    return im


def lighter(x):
    """A little lighter than the 3D view draws them: the faces are looked at small, and often on a phone."""
    y = 255 * 1.08 * (x / 255) ** 0.92
    return round(y if y < 191 else 191 + 64 * (1 - math.exp(-(y - 191) / 64)))


def pictures(masters, out, size=(320, 400), box=(70, 14, 442, 479), quality=72):
    from PIL import Image, ImageFilter
    wall, n = plate(*size), 0
    light = [lighter(x) for x in range(256)] * 3 + list(range(256))
    for f in sorted(masters.glob('*_*.webp')):
        im = Image.open(f).convert('RGBA')
        im = im.crop(tuple(int(v * im.size[0] / 512) for v in box)).resize(size, Image.LANCZOS)
        im = im.point(light)
        c = wall.copy()
        c.paste(im, (0, 0), im)
        c.filter(ImageFilter.UnsharpMask(0.7, 45, 2)).save(out / (f.stem.split('_', 1)[1] + '.webp'), 'WEBP', quality=quality, method=6)
        n += 1
    return n


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--cuts', type=Path, required=True)
    a.add_argument('--masters', type=Path)
    a.add_argument('--shown', type=Path, default=ROOT / 'ui' / 'wardrobe' / 'npc-more.json')
    a.add_argument('--view', type=Path, nargs='+', required=True)
    a.add_argument('--faces', type=Path, default=Path(__file__).with_name('people_faces.json'))
    a.add_argument('--out', type=Path, default=ROOT / 'ui' / 'art' / 'people')
    a = a.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    if a.masters:
        print(pictures(a.masters, a.out), 'pictures')
    all_, odd = codes(a.cuts.read_text(encoding='utf-8').split())
    shown = json.loads(a.shown.read_text(encoding='utf-8'))['people']
    view = set()
    for f in a.view:
        rows = json.loads(f.read_text(encoding='utf-8'))
        rows = {i: x for who in (rows.get('looks') or rows['people']).values() for i, x in who.items()}
        view = (view | set(rows)) - {i for i, x in rows.items() if not x}
    faces = json.loads(a.faces.read_text(encoding='utf-8'))
    like = {**{i: x[3] & 3 for who in shown.values() for i, x in who.items() if x and len(x) > 3 and x[3] & 3}, **faces['like']}
    people, n = {}, collections.Counter()
    for i, (t, k, s, b) in sorted(all_.items()):
        pic = (a.out / (i + '.webp')).is_file()
        assert not (pic and i in faces['story']), i
        end = (str(like.get(i, '')) + 'o' * (i in faces['own']) + 'x' * (i not in view)) if pic else 's' * (i in faces['story'])
        people[i] = ('' if pic else '-') + t + k + s + b + end
        n['pictures'] += pic
        n[t] += 1
        n[k] += 1
    doc = {'format': 'vice-versa-people/1', 'tones': TONES, 'groups': GROUPS, 'styles': [[x, n] for (_, n), x in zip(STYLES, LETTERS)], 'people': people}
    (a.out / 'people.json').write_text(json.dumps(doc, separators=(',', ':')) + '\n', encoding='utf-8')
    print(len(people), 'people', dict(n), 'no name for', dict(odd))


if __name__ == '__main__':
    main()

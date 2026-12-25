#!/usr/bin/env python3
# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The pictures of body hair on the Face and body page: drawn here, from the words of a piece's name (straight or curly; light,
regular or thick), on a plain patch of skin. No game file is used.

  python3 extras-tools/gen_bodyparts_hair.py [OUT]        writes <place>_<straight|curly>_<light|regular|thick>.webp (default ui/art/parts)
"""
import math
import os
import random
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

SIZE, X = 240, 4
PLACES = ('chest', 'body', 'armpit', 'leg')
DENSE = {'light': 0.32, 'regular': 0.62, 'thick': 1.0}


def soft(w, f, blur=0):
    """A grey picture from f(u, v) in 0..1, made small and drawn large, so it is smooth."""
    n = 60
    im = Image.new('L', (n, n))
    im.putdata([max(0, min(255, int(255 * f((x + .5) / n, (y + .5) / n)))) for y in range(n) for x in range(n)])
    im = im.resize((w, w), Image.BICUBIC)
    return im.filter(ImageFilter.GaussianBlur(blur)) if blur else im


def bump(x, c, w):
    return math.exp(-((x - c) / w) ** 2)


# how light the patch is, where the hair stands (0..1), which way it lies (radians, 0 = to the right, down is +)
def place(name):
    if name == 'chest':
        return (lambda u, v: .74 + .2 * bump(v, .28, .34) * (1 - .5 * bump(u, .5, .09)) - .2 * bump(v, 1.02, .22) - .1 * abs(u - .42),
                lambda u, v: min(1, bump(u, .5, .3) * (1.1 - .5 * v) + .55 * bump(u, .5, .1)) * (.35 + .65 * bump(v, .42, .42)),
                lambda u, v: math.pi / 2 + (.5 - u) * 1.9 * (1 - v * .5))
    if name == 'body':
        return (lambda u, v: .8 + .14 * bump(u, .34, .3) - .12 * bump(u, .5, .05) - .26 * bump(u, 1.04, .3),
                lambda u, v: min(1, .95 * bump(u, .5, .12 + .16 * v) + .16),
                lambda u, v: math.pi / 2 + (.5 - u) * 1.3)
    if name == 'armpit':
        return (lambda u, v: .84 - .34 * bump(u - .55 * v, .3, .16) + .1 * bump(u, .85, .3) - .1 * v,
                lambda u, v: min(1, 1.25 * bump(u, .5, .19) * bump(v, .5, .27)),
                lambda u, v: math.pi / 2 - .35 + (u - .5) * 1.2)
    return (lambda u, v: .2 + .74 * max(0, math.sin(math.pi * min(1, max(0, (u - .06) / .88)))) ** .55 - .05 * v,
            lambda u, v: .74 if .1 < u < .9 else .0,
            lambda u, v: math.pi / 2 + (u - .5) * .55)


def patch(name, texture, dense, seed=7):
    w, rnd = SIZE * X, random.Random('%s %s %s %d' % (name, texture, dense, seed))
    light, where, way = place(name)
    tone = soft(w, light, 6)
    # skin: dark to light through a warm middle, and the fine grain of pores
    lut = [(int(58 + 178 * t), int(30 + 140 * t ** 1.12), int(24 + 112 * t ** 1.25)) for t in (i / 255 for i in range(256))]
    skin = Image.merge('RGB', [tone.point([c[k] for c in lut]) for k in range(3)])
    grain = Image.effect_noise((w // 3, w // 3), 34).resize((w, w), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.6))
    skin = Image.blend(skin, ImageChops.multiply(skin, Image.merge('RGB', [grain.point(lambda v: 205 + (v - 128) // 2)] * 3)), .55)
    hair, shade = Image.new('RGBA', (w, w), (0, 0, 0, 0)), Image.new('L', (w, w), 0)
    dh, ds = ImageDraw.Draw(hair), ImageDraw.Draw(shade)
    n = int({'chest': 900, 'body': 820, 'armpit': 620, 'leg': 760}[name] * DENSE[dense])
    long = w * {'chest': .115, 'body': .1, 'armpit': .17, 'leg': .12}[name] * (.82 + .3 * DENSE[dense])
    for _ in range(n * 3):
        u, v = rnd.uniform(-.05, 1.05), rnd.uniform(-.1, 1.02)
        if rnd.random() > where(min(.999, max(0, u)), min(.999, max(0, v))) / 1.6:
            continue
        a, size = way(u, v) + rnd.gauss(0, .22 if texture == 'straight' else .95), long * rnd.uniform(.55, 1.2)
        turn = rnd.choice((-1, 1)) * (rnd.uniform(.2, .7) if texture == 'straight' else rnd.uniform(1.8, 5.4))
        late, wave = (1, 0) if texture == 'straight' else (rnd.uniform(1.1, 2.2), rnd.uniform(-.8, .8))
        steps, x, y, pts = 20, u * w, v * w, []
        for i in range(steps + 1):
            pts.append((x, y))
            t = i / steps
            b = a + turn * t ** late + wave * math.sin(math.pi * 2 * t)
            x, y = x + math.cos(b) * size / steps, y + math.sin(b) * size / steps
        c = rnd.uniform(.72, 1.35)
        col = (int(46 * c), int(31 * c), int(23 * c))
        for i in range(steps):
            t = i / steps
            wide = max(1, round((3.6 - 2.5 * t) * X / 4 * (1.12 if dense == 'thick' else 1)))
            ds.line([(pts[i][0] + 5, pts[i][1] + 7), (pts[i + 1][0] + 5, pts[i + 1][1] + 7)], fill=86, width=wide + 3)
            dh.line([pts[i], pts[i + 1]], fill=col + (int(235 - 90 * t),), width=wide)
    skin = Image.composite(ImageChops.multiply(skin, Image.new('RGB', (w, w), (120, 84, 74))), skin, shade.filter(ImageFilter.GaussianBlur(4)))
    skin.paste(hair, (0, 0), hair)
    return skin.resize((SIZE, SIZE), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2))


def main(out):
    os.makedirs(out, exist_ok=True)
    total = 0
    for name in PLACES:
        for texture in ('straight', 'curly'):
            for dense in DENSE:
                f = os.path.join(out, '%s_%s_%s.webp' % (name, texture, dense))
                patch(name, texture, dense).save(f, 'WEBP', quality=62, method=6)
                total += os.path.getsize(f)
    print('%d pictures, %d KB' % (len(PLACES) * 6, total // 1024))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'ui', 'art', 'parts'))

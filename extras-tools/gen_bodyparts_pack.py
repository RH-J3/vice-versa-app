#!/usr/bin/env python3
# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The pictures of the Face and body page, made ready for the page: ui/art/parts/*.webp, 240 px, as light as they look good.

  gen_bodyparts_pack.py SHOTS [--out ui/art/parts]

SHOTS is a folder of the 480 px pictures extras-tools/gen_bodyparts_pics.js takes of the app's own 3D view (<name>.jpg). They are
made a little lighter, and out of them come the eyes in the colour of each kit and the grillz (the teeth in metal). The small
pictures on the links to other pages are cut from the app's own scene pictures (ui/art/scenes, credited in ui/art/CREDITS.md).
Body hair is drawn by gen_bodyparts_hair.py."""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SIZE = 240

# picture -> the shot it is made from, where the name says another shape than its own shot shows
SHOT = {'beard_stache_straight_3': 'beardsoulpatch_mr1_000_l02', 'beard_vandyke_straight_4': 'beardstache_mr1_002_l03'}
EYES = {'eyes_9b098d4e': 'eyes_lucia', 'eyes_cd0b9b15': 'eyes_lucia', 'eyes_56fa904d': 'eyes_lucia', 'eyes_7e8e71e1': 'eyes_jason', 'eyes_90355d25': 'eyes_jason'}
# link -> scene, the square cut from it
DOORS = {'door_hair': ('hair', (650, 20, 1230, 600)), 'door_face': ('cast', (880, 20, 1180, 320)), 'door_tattoos': ('tattoo', (700, 60, 1240, 600)),
         'door_nails': ('makeup', (420, 40, 1180, 800)), 'door_piercings': ('hair', (620, 380, 860, 620)), 'door_shape': ('lucia-gym', (440, 40, 960, 560))}


def lighter(im, gamma=.74, contrast=1.06, colour=1.08):
    im = im.convert('RGB').point([int(255 * ((i / 255) ** gamma) + .5) for i in range(256)] * 3)
    return ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(contrast)).enhance(colour)


def small(im):
    return im.resize((SIZE, SIZE), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.1, 45, 2))


# her eye in its shot: the opening between the lids, the middle of the iris and how big it is
EYE = ((104, 244), (128, 206), (156, 190), (192, 180), (240, 176), (300, 181), (360, 199), (388, 222), (348, 260), (300, 284), (240, 296), (180, 290), (130, 266)), (238, 213), 78


def blue(im):
    """The iris in blue: its own light and dark, another colour."""
    a = np.asarray(im.convert('RGB')).astype(float) / 255
    corners, at, r = EYE
    lid = Image.new('L', im.size, 0)
    ImageDraw.Draw(lid).polygon(corners, fill=255)
    y, x = np.mgrid[:a.shape[0], :a.shape[1]]
    d, lum = np.hypot(x - at[0], y - at[1]), a @ (.3, .59, .11)
    warm = np.asarray(Image.fromarray((np.clip((a[..., 0] - a[..., 2] - .02) / .05, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(2))).astype(float) / 255
    mask = np.clip((r - d) / 5, 0, 1) * warm * np.asarray(lid.filter(ImageFilter.GaussianBlur(1.5))).astype(float) / 255
    new = np.clip(np.clip(lum * 1.45 + .015, 0, 1)[..., None] * np.array((.66, .92, 1.18)), 0, 1)
    return Image.fromarray((np.clip(a * (1 - mask[..., None]) + new * mask[..., None], 0, 1) * 255).astype('uint8'))


# the metals, from their dark side to the light on them
METAL = {'gold': ('2e1a05', '7a4c0c', 'c98d22', 'f0c04a', 'fff3b8'), 'silver': ('14161a', '555b63', '9aa1aa', 'd6dbe1', 'ffffff'),
         'rose': ('30130c', '7d3f2e', 'c4775c', 'efb299', 'fff0e6'), 'dark': ('050608', '1c1f25', '3c424c', '7a838f', 'dfe6ee')}
GRILLZ = {'grillz_gold': ('gold',), 'grillz_silver': ('silver',), 'grillz_both': ('gold', 'silver'), 'grillz_mixed': ('gold', 'rose', 'silver'), 'grillz_another': ('dark',)}
TEETH = (78, 162, 334, 418)                     # the part of the shot with the teeth in it


def grillz(im, metals):
    """The teeth of the shot in metal, tooth by tooth in turn where there is more than one."""
    a = np.asarray(im.convert('RGB')).astype(float) / 255
    lum, red = a @ (.3, .59, .11), a[..., 0] - a[..., 1]
    y, x = np.mgrid[:a.shape[0], :a.shape[1]]
    tooth = (lum > .2) & (red < .1) & (y > 212) & (y < 340) & (x > 84) & (x < 374)
    tooth = np.asarray(Image.fromarray((tooth * 255).astype('uint8')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.2))).astype(float)[..., None] / 255
    soft = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(2))).astype(float) / 255
    # (metal mirrors the room: the light of the shot, stretched, with bands of dark and bright across each tooth)
    t = np.clip((soft - .2) / .38, 0, 1)
    t = np.clip(.1 + .62 * t + .3 * np.sin(t * 9 + (y - 212) / 11) * (.4 + .6 * t), 0, 1)
    out = np.zeros_like(a)
    for i, name in enumerate(metals):
        ramp = np.array([[int(c[j:j + 2], 16) / 255 for j in (0, 2, 4)] for c in METAL[name]])
        k = t * (len(ramp) - 1)
        lo = np.floor(k).astype(int).clip(0, len(ramp) - 2)
        col = ramp[lo] + (ramp[lo + 1] - ramp[lo]) * (k - lo)[..., None]
        # (two: the upper row and the lower one)
        turn = (y > 300 - .33 * np.maximum(0, x - 250) - .4 * np.maximum(0, 130 - x)).astype(int) if len(metals) == 2 else np.digitize(x, (139, 184, 231, 278, 319)) % len(metals)
        out = np.where((turn == i)[..., None], col, out)
    return Image.fromarray((np.clip(a * (1 - tooth) + out * tooth, 0, 1) * 255).astype('uint8'))


def main():
    a = argparse.ArgumentParser()
    a.add_argument('shots')
    a.add_argument('--out', default=os.path.join(ROOT, 'ui', 'art', 'parts'))
    a.add_argument('--want', default='', help='only these names (a file with one a line)')
    o = a.parse_args()
    shot = lambda n: Image.open(os.path.join(o.shots, n + '.jpg')).convert('RGB')      # noqa: E731
    have = {f[:-4] for f in os.listdir(o.shots) if f.endswith('.jpg')}
    want = set(open(o.want).read().split()) if o.want else set(have) | set(SHOT) | set(EYES) | set(DOORS) | set(GRILLZ)
    total = 0
    for n in sorted(want):
        if n in DOORS:
            im = Image.open(os.path.join(ROOT, 'ui', 'art', 'scenes', DOORS[n][0] + '.webp')).convert('RGB').crop(DOORS[n][1])
        elif n in GRILLZ:
            im = lighter(grillz(shot('teeth_mr1_000'), GRILLZ[n]).crop(TEETH), .8)
        elif n.startswith('teeth_'):
            im = lighter(shot(n).crop(TEETH), .66)
        elif n in EYES:
            im = lighter(blue(shot(EYES[n])) if n == 'eyes_56fa904d' else shot(EYES[n]))
        elif SHOT.get(n, n) in have:
            im = lighter(shot(SHOT.get(n, n)))
        else:
            print('no shot:', n)
            continue
        f = os.path.join(o.out, n + '.webp')
        small(im).save(f, 'WEBP', quality=78, method=6)
        total += os.path.getsize(f)
    print(total // 1024, 'KB')


if __name__ == '__main__':
    main()

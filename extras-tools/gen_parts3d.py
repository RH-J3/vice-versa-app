"""Vice Versa: car parts the 3D view draws from LeonidaPedia's files, at the game's own mounts (ui/extras-parts3d.json).

Roof lights. The game builds a roof light option from two models: a mount made for the car
(<model>_lights_roof_offr_bar_med_mnt_x1, ..._spot_mnt_02 ...; it sits in the car's own space) and a light every car
shares (cmn_lights_roof_lightbar_med_02, cmn_lights_roof_spotlight_04 ...) hung on the mount's own nodes:
mod_attach_lightbar<n>_m for a bar, mod_attach_spot_x<count><a..>_m for a row of <count> spotlights. Save Garage's
3D assets have an option's models only on the cars it was exported on (50 cars); LeonidaPedia's downloads
(leonidapedia.wiki, the game's files of build 1.0.2.1) have the mount of every car and the shared lights.

Which models an option is made of is read off Save Garage's own export, never guessed from a picture: on a car that
has the option, each piece's full-detail triangle count is looked up among LeonidaPedia's models of that car
(<model>_lights_roof*) and the shared roof lights (cmn_lights_roof*), which gives the mount's name and the light with
its count. An option no car was exported with gets the light of a named sibling ("Small Swivel Spotlights X2" takes
the light of "Small Swivel Spotlights X3") and is marked inferred (4th value 1). Lights that differ only by a letter
(..._04a, _04b: the same shape, another lens or body colour) can't be told apart by shape, so the plain one is used.

Gear knobs: the 14 shared shifter heads (cmn_shifter_head_lr_01 .. 14) in the order the game lists its 14 "Shifter
heads/tips" parts, checked against LeonidaPedia's pictures of each (dice, ball, diamond, beer tap, bullet, piston,
knife hilt, knuckle duster, revolver, gun grip, grenade, microphone, big bubble, small bubble).

No model file is copied into this repository: the map names files, and the app fetches a file on the player's own
computer when an option is picked (engine/extras_more.py keeps it in the Downloads folder).

    python3 extras-tools/gen_parts3d.py <LeonidaPedia models.jsonl> <Save Garage assets3d manifest.json> ui/extras-parts3d.json [part names: Kerosene vehicle_parts.txt]

Sources: LeonidaPedia's models manifest (leonidapedia.wiki/downloads), Save Garage's assets3d manifest
(savegarage.dev/assets3d/manifest.json), part names from Kerosene (github.com/ACDevkit/Kerosene, MIT).
"""
import collections
import json
import pathlib
import re
import sys

KNOBS = ('0a5ce72e', '912e74c7', '7ee7d03a', 'b659bf29', 'a5171ca4', '49926590', '36d8c01d', '6d0a2c7f', '5b4388f2',
         '17ba9289', 'f6644fd5', '0415eb38', 'd2e108cf', '515a05c7')       # cmn_shifter_head_lr_01 .. 14, in this order
MOUNT = re.compile(r'lights_roof_offr_(?:\d\d_)?(?:bar_[a-z]+_mnt_x\d|spot_mnt_\d\d)')


def read(models, manifest, names_file=None):
    lp = {}
    for line in open(models, encoding='utf-8'):
        d = json.loads(line)
        if d.get('model_kind') == 'vehicle_part':
            lp[d['page_key']] = d['tris']
    by_tris = collections.defaultdict(list)
    for k, t in sorted(lp.items()):
        by_tris[t].append(k)
    man = json.load(open(manifest, encoding='utf-8'))
    slot = next(h for h, n in man['mod_slots'].items() if n == 'lights_roof')
    names = {}
    if names_file:
        for line in open(names_file, encoding='utf-8'):
            t = line.rstrip('\n').split('|')
            if t[0] == 'P' and len(t) > 2:
                names[t[1].lower().zfill(8)] = t[2]

    # each exported option's make-up: (mount suffix, light, count), as most cars agree
    seen = collections.defaultdict(collections.Counter)
    for v in man['vehicles'].values():
        model = v.get('model')
        for part, m in (v.get('mods') or {}).items():
            if m.get('slot') != slot:
                continue
            if not model or not m.get('pieces'):
                continue
            mounts, lights, odd = [], [], 0
            for k in m['pieces']:
                t = ((v['pieces'].get(k) or {}).get('hd') or {}).get('triangles')
                own = [n for n in by_tris.get(t, []) if n.startswith(model + '_lights_roof')]
                cmn = [n for n in by_tris.get(t, []) if n.startswith('cmn_lights_roof')]
                if own:
                    mounts.append(own[0][len(model) + 1:])
                elif cmn:
                    lights.append(cmn[0])
                else:
                    odd += 1
            if not odd and len(mounts) == 1 and MOUNT.fullmatch(mounts[0]) and lights and len(set(lights)) == 1:
                seen[part][(mounts[0], lights[0], len(lights))] += 1
    rules = {p: c.most_common(1)[0][0] for p, c in seen.items()}

    # an option never exported: the light of a named sibling that was, on the spotlight mount, by its own count
    stem = lambda n: re.sub(r'\s+X\d+$', '', n or '')
    by_stem = {}
    for p, (mnt, light, n) in sorted(rules.items()):
        if 'spot_mnt' in mnt and re.search(r' X\d+$', names.get(p, '')):
            by_stem.setdefault(stem(names[p]), (mnt, light))
    inferred = {}
    studio = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'ui' / 'studio' / 'studio-cars.json').read_text(encoding='utf-8'))
    listed = {p for c in studio['cars'].values() for p in c['o'].get('lights_roof', [])}     # the Car Editor Studio's roof light options
    for p, n in sorted(names.items()):
        m = re.search(r' X(\d+)$', n)
        if p in listed and p not in rules and m and stem(n) in by_stem and 2 <= int(m.group(1)) <= 6:
            inferred[p] = (*by_stem[stem(n)], int(m.group(1)))

    files, suffixes = [], []
    idx = lambda xs, x: xs.index(x) if x in xs else (xs.append(x) or len(xs) - 1)
    roof = {}
    for p, (mnt, light, n) in sorted({**inferred, **rules}.items()):
        roof[p] = [idx(suffixes, mnt), idx(files, light), n] + ([1] if p in inferred and p not in rules else [])
    cars = {}
    for k in sorted(lp):
        for i, s in enumerate(suffixes):
            if k.endswith('_' + s) and not k.startswith('cmn_'):
                cars.setdefault(k[:-len(s) - 1], []).append(i)
    knobs = {}
    for i, p in enumerate(KNOBS):
        f = 'cmn_shifter_head_lr_%02d' % (i + 1)
        if f in lp:
            knobs[p] = idx(files, f)
    return {
        'format': 'vice-versa-parts3d/1',
        'about': "Car parts drawn from LeonidaPedia's model files at the game's own mounts: which shared light and which "
                 "per-car mount a roof light option is made of (read off Save Garage's export by triangle count), the "
                 "cars LeonidaPedia has each mount for, and the 14 shared gear knobs. Made by extras-tools/gen_parts3d.py. "
                 "No model is in this file: the app fetches one from leonidapedia.wiki on the player's own computer when "
                 "it is picked.",
        'source': 'leonidapedia.wiki/downloads (game build 1.0.2.1), savegarage.dev/assets3d/manifest.json, part names: Kerosene (MIT)',
        'files': files, 'suffixes': suffixes, 'roof': roof, 'cars': cars, 'knobs': knobs,
    }


def main(models, manifest, dst, names_file=None):
    out = read(models, manifest, names_file)
    with open(dst, 'w', encoding='utf-8') as f:
        json.dump(out, f, separators=(',', ':'), sort_keys=True)
        f.write('\n')
    print('roof light options', len(out['roof']), 'of them inferred', sum(1 for v in out['roof'].values() if len(v) > 3),
          '| cars with a mount', len(out['cars']), '| knobs', len(out['knobs']), '| files', len(out['files']))


if __name__ == '__main__':
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    main(*sys.argv[1:5])

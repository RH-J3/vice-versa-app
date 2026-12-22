"""EXTRAS (Vice Versa): build ui/extras-factory.json, the Factory parts card's data.

For every car model: each part slot that one of the game's factory builds fills, with every part a factory build puts
there and which builds put it (the shop's own lists stay on the editor's pages). Read only by the
page; a pick goes through the existing part swap (garage.py _swap_spec), one word for one word.

Sources (open data, see CREDITS.md):
  Florinida Vehicle-options.csv / Global-part-slots.csv (GPL-3.0-or-later): model, slot, part, factory builds
  Kerosene vehicle_parts.txt (MIT): English part and slot names
Run: python3 extras-tools/gen_factory.py <florinida dir> <kerosene vehicle_parts.txt>
"""
import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
import garagemods as gm  # noqa: E402

SKIP = {'a239ac32', 'e6190438'}          # plate design and plate base: the editor's own Plate page writes those
NICE = {                                  # slot labels the data leaves blank or in capitals
    '85be39be': 'Tyres', 'cdad26d9': 'Rear tyres', 'd418625e': 'Chassis', 'fb34bc59': 'Front calipers',
    '98b9b49a': 'Front calipers', 'c98dbea6': 'Rear calipers', 'abafccff': 'Brake discs', 'ee557cc2': 'Rear brake discs',
    '07be9004': 'Centre caps', 'ddb76582': 'Caliper colour', 'cd3c05e8': 'Rear rims', '5fbd8e4d': 'Rims',
    '5bf3aa11': 'Driver seat', 'b05e2751': 'Passenger seat', '32418394': 'Right fender', '15c4ca9b': 'Left fender',
    'e07d65e0': 'Rear mud flaps', '2d2f5cab': 'Front tow decoration', '050257b2': 'Rear bumper extras',
    'e8ea14fc': 'Bed side guard', '428c78d4': 'Bed footboard', '47f5fa25': 'Side steps', '5a4394ab': 'Skirts',
    'ff4fb4a6': 'Roof rack', 'e646752c': 'Diffuser', '731d1927': 'Skid plate', '086fab61': 'Body wear',
    '1ace9851': 'Seat trim', 'b93c5532': 'Seat trim (passenger)', '278dd8a3': 'Fuel tank cap', '0b6be600': 'Forks',
    'a44b452a': 'Roof scoop', 'f28477ce': 'Handlebars', 'f8b27977': 'Front mudguard', '39cb466b': 'Mud flaps',
    'b32aea33': 'Canards', 'efb569f5': 'Plate position', '5b2d3e8a': 'Handguards', 'be7e6e4d': 'Boat engine',
    'd628c6ad': 'Cargo fit-out', '11480fe5': 'Sump guard', '5dcf79c3': 'Tank wear'}


WEAR = {}                                  # filled below: joaat(wear slot name) -> label


def joaat(s):
    h = 0
    for c in s.lower().encode():
        h = (h + c) & 0xffffffff
        h = (h + (h << 10)) & 0xffffffff
        h ^= h >> 6
    h = (h + (h << 3)) & 0xffffffff
    h ^= h >> 11
    return (h + (h << 15)) & 0xffffffff


for _n, _l in (('wear_engine', 'Engine'), ('wear_interior', 'Interior'), ('wear_tires', 'Tyres'), ('wear_wheels', 'Wheels'),
               ('wear_truckbed', 'Truck bed')):
    WEAR['%08x' % joaat(_n)] = _l


def clean(n):
    n = re.sub(r'~case_lower~(.*?)~case_end~', lambda m: m.group(1).lower(), n or '')
    return re.sub(r'\s+', ' ', n).strip()


TYRE = {'Car': 'Road', 'Offroad2d': 'Off-road', 'Offroad': 'Off-road', 'Muscle': 'Muscle', 'Lowrider': 'Lowrider'}


def nice(n):
    """The data's working names made readable: 'Tyre Offroad2d 1' -> 'Off-road tyres', 'Caliper 4pot 1' -> '4-piston
    calipers', 'Center Caps 54' -> 'Centre caps, style 54'. Anything else stays as the game names it."""
    m = re.fullmatch(r'Tyre (\w+?)(?: (\d+))?', n)
    if m:
        t = TYRE.get(m.group(1), m.group(1).capitalize())
        return f"{t} tyres" + (f" {m.group(2)}" if m.group(2) and m.group(2) != '1' else '')
    m = re.fullmatch(r'Brakedisc (\w+?)(?: (\d+))?', n)
    if m:
        return f"{m.group(1).capitalize()} brake discs" + (f" {m.group(2)}" if m.group(2) and m.group(2) != '1' else '')
    m = re.fullmatch(r'Caliper (\d)pot(?: (\d+))?', n)
    if m:
        return f"{m.group(1)}-piston calipers" + (f" {m.group(2)}" if m.group(2) and m.group(2) != '1' else '')
    m = re.fullmatch(r'Caliper (\d+)', n)
    if m:
        return f"Caliper style {m.group(1)}"
    m = re.fullmatch(r'Center Caps (\d+)', n)
    if m:
        return f"Centre caps, style {m.group(1)}"
    m = re.fullmatch(r'Brake Preset (\d+)', n)
    if m:
        return f"Brake set {m.group(1)}"
    return n


def sentence(x):
    return x[:1].upper() + x[1:].lower() if x and x == x.title() and len(x.split()) > 1 else x


def main(fdir, kfile):
    fdir = Path(fdir)
    names, slotnames = {}, {}
    for line in open(kfile, encoding='utf-8'):
        if line.startswith('P|'):
            _, h, n = line.rstrip('\n').split('|', 2)
            names[h.lower().zfill(8)] = clean(n)
        elif line.startswith('S|'):
            _, h, _g, n = line.rstrip('\n').split('|', 3)
            slotnames[h.lower().zfill(8)] = clean(n)
    for r in csv.DictReader(open(fdir / 'Global-part-slots.csv', encoding='utf-8')):
        if r['label'] and r['slot'] not in slotnames:
            slotnames[r['slot']] = r['label'].capitalize() if r['label'].isupper() else r['label']
    sg = {'%08x' % joaat(s): s for s, _ in gm.SLOTS}
    cars = {}
    for r in csv.DictReader(open(fdir / 'Vehicle-options.csv', encoding='utf-8')):
        m, sl, p = r['model'], r['slot'], r['part']
        if sl in SKIP or not re.fullmatch(r'[0-9a-f]{8}', p):
            continue
        b = [int(x) for x in r['factory_configurations'].split()] if 'Factory' in r['sources'] else []
        car = cars.setdefault(m, {'n': 0, 's': {}, 'make': r['make'], 'name': r['vehicle']})
        if b:
            car['n'] = max(car['n'], max(b) + 1)
        car['s'].setdefault(sl, {})[p] = b
    out, used = {}, set()
    for m, car in cars.items():
        slots = {}
        for sl, parts in car['s'].items():
            if not any(parts.values()):
                continue                          # no factory build fills this slot
            row = {p: b for p, b in parts.items() if b}
            if len(row) < 2 or (sl not in NICE and sl not in slotnames and not any(names.get(x) for x in row)):
                continue                          # one choice only, or nothing to tell the parts apart by
            slots[sl] = [[p, b, int(int(p, 16) in gm.ITEM)] for p, b in sorted(row.items(), key=lambda x: (-len(x[1]), x[0]))]
            used |= set(row)
        if slots and car['n'] > 0:
            out[m] = {'name': f"{car['make']} {car['name']}".strip(), 'n': car['n'], 's': slots}
    # Wear: the game's own wear lists, one per part of the car (a restore word, then five wear styles in the order the
    # game lists them). Any car whose record holds one of a list's words may take another from that list.
    wear = {}
    for r in csv.DictReader(open(fdir / 'Global-vehicle-parts.csv', encoding='utf-8')):
        n = WEAR.get(r['slot'])
        if n:
            wear.setdefault(r['slot'], {'label': n, 'w': []})['w'].append((int(r['ordinal']), r['part']))
    for x in wear.values():
        x['w'] = [p for _, p in sorted(x['w'])]
    allslots = {sl for c in out.values() for sl in c['s']}
    data = {
        'v': 1,
        'note': 'Generated by extras-tools/gen_factory.py from Florinida (GPL-3.0-or-later) and Kerosene (MIT) game-data exports. Do not edit by hand.',
        'slots': {sl: {'label': sentence(NICE.get(sl) or slotnames.get(sl) or ('Part ' + sl)), **({'sg': sg[sl]} if sl in sg else {})} for sl in sorted(allslots)},
        'names': {p: nice(names.get(p) or gm.NAME.get(int(p, 16)) or '') for p in sorted(used)},
        'cars': out,
        'wear': wear,
    }
    dst = ROOT / 'ui' / 'extras-factory.json'
    dst.write_text(json.dumps(data, separators=(',', ':'), sort_keys=True), encoding='utf-8')
    print(dst, len(out), 'cars', len(allslots), 'slots', sum(len(s) for c in out.values() for s in c['s'].values()), 'options', dst.stat().st_size, 'bytes')


if __name__ == '__main__':
    main(*sys.argv[1:3])

"""EXTRAS: build ui/extras-carfacts.json (shop prices of car parts, car facts) from LeonidaPedia's game data.

Source: LeonidaPedia "Vehicles" game data download (https://leonidapedia.wiki/downloads/game-data, build 1.0.2.1),
files vehicle_mods.jsonl, handling.jsonl and menu_vehicles.jsonl. Only numbers and facts are kept (prices, handling
figures, menu ratings), keyed by Save Garage's own part and model keys. Credit in CREDITS.md.

    python extras-tools/gen_carfacts.py <folder with the unzipped LeonidaPedia vehicles files>

Join rules:
- a part: LeonidaPedia vehicle_mods `model` = joaat(part name) = Save Garage's part key (studio-cars.json options).
- a car: joaat(handling name) or joaat(menu model / catalogue id) = Save Garage's model key (studio-cars.json cars).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def joaat(s):
    h = 0
    for c in s.lower().encode():
        h = (h + c) & 0xffffffff
        h = (h + (h << 10)) & 0xffffffff
        h ^= h >> 6
    h = (h + (h << 3)) & 0xffffffff
    h ^= h >> 11
    h = (h + (h << 15)) & 0xffffffff
    return '%08x' % h


def rows(p):
    return [json.loads(x) for x in p.read_text('utf-8').splitlines() if x.strip()]


def drive(s):
    f = s.get('drive_bias_front')
    if f is None:
        return None
    return 'AWD' if 0.05 < f < 0.95 else 'FWD' if f >= 0.95 else 'RWD'


def build(src):
    studio = json.loads((ROOT / 'ui/studio/studio-cars.json').read_text('utf-8'))
    keys = {p for car in studio['cars'].values() for opts in car['o'].values() for p in opts}
    prices, sell = {}, {}
    for m in rows(src / 'vehicle_mods.jsonl'):
        k = (m.get('model') or '')[2:].lower()
        if k in keys and m.get('price') is not None:
            prices[k] = m['price']
            if m.get('sell_price') is not None:
                sell[k] = m['sell_price']
    menu = {}
    for m in rows(src / 'menu_vehicles.jsonl'):
        for n in (m.get('model'), m.get('id')):
            if n:
                menu.setdefault(joaat(n), m)
    cars = {}
    for h in rows(src / 'handling.jsonl'):
        hk = [joaat(h['handling'])] if h.get('handling') else []
        hk += [joaat(c) for c in h.get('catalog_ids') or []]
        car = next((k for k in hk if k in studio['cars']), None)
        if not car or car in cars:
            continue
        s, mm = h.get('summary') or {}, next((menu[k] for k in hk if k in menu), None)
        dm = s.get('damage_mults') or {}
        f = {'kmh': s.get('gearbox_max_speed_kmh'), 'mph': s.get('gearbox_max_speed_mph'),
             'hp': (s.get('derived_peak_power') or {}).get('hp'), 'kg': s.get('mass_kg'), 'drive': drive(s),
             'gears': s.get('gears_forward'), 'ev': bool(s.get('electric')), 'tank': s.get('fuel_tank_l'),
             'brake': s.get('brake_force'), 'grip': s.get('traction_bias'),
             'gun': dm.get('fWeaponDamageMult'), 'crash': dm.get('fCollisionDamageMult'), 'engDmg': dm.get('fEngineDamageMult')}
        r = (mm or {}).get('ratings') or h.get('menu_ratings')
        if r:
            f['rate'] = {k: round(v, 1) for k, v in r.items() if isinstance(v, (int, float))}
        if mm:
            f.update({'name': mm.get('name'), 'cls': mm.get('class'), 'standout': bool(mm.get('standout')),
                      'how': mm.get('how'), 'where': mm.get('where'), 'unlock': mm.get('unlock_by')})
        cars[car] = {k: v for k, v in f.items() if v not in (None, '', [])}
    for k, m in menu.items():   # menu-only cars (no handling row joined): ratings and class still help
        if k in studio['cars'] and k not in cars:
            cars[k] = {k2: v for k2, v in {'name': m.get('name'), 'cls': m.get('class'), 'standout': bool(m.get('standout')),
                       'how': m.get('how'), 'where': m.get('where'), 'unlock': m.get('unlock_by'),
                       'rate': {a: round(b, 1) for a, b in (m.get('ratings') or {}).items() if isinstance(b, (int, float))}}.items()
                       if v not in (None, '', [], {})}
    return {'format': 'vice-versa-carfacts/1',
            'about': 'Shop prices of car parts and car facts from the game files (build 1.0.2.1), decoded by LeonidaPedia '
                     '(leonidapedia.wiki/downloads/game-data). hp is LeonidaPedia\'s reading (peak torque x curve), '
                     'kmh/mph is the gearbox top speed. Built by extras-tools/gen_carfacts.py.',
            'stats': {'parts': len(keys), 'priced': len(prices), 'cars': len(studio['cars']), 'carFacts': len(cars)},
            'prices': dict(sorted(prices.items())), 'sell': dict(sorted(sell.items())), 'cars': dict(sorted(cars.items()))}


if __name__ == '__main__':
    out = build(Path(sys.argv[1]))
    (ROOT / 'ui/extras-carfacts.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False), 'utf-8')
    print(out['stats'])

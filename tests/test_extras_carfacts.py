"""EXTRAS: shop prices and car facts in Car Editor Studio (ui/extras-carfacts.js, ui/extras-carfacts.json,
extras-tools/gen_carfacts.py). Shown only: nothing here writes the save."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'


def _data():
    return json.loads((UI / 'extras-carfacts.json').read_text('utf-8'))


def test_wired_into_the_page_and_the_studio():
    assert 'extras-carfacts.js' in (UI / 'index.html').read_text('utf-8')
    app = (UI / 'app.js').read_text('utf-8')
    assert 'globalThis.SGExtrasCar?.seen(s, car, info);' in app
    # the hook sits in stEditor, after the car and its info are known
    i = app.index('function stEditor(s, plan)')
    assert i < app.index('globalThis.SGExtrasCar?.seen(s, car, info);') < app.index('function stNoWrite(')


def test_data_is_keyed_by_save_garage_keys():
    d, studio = _data(), json.loads((UI / 'studio/studio-cars.json').read_text('utf-8'))
    assert d['format'] == 'vice-versa-carfacts/1'
    keys = {p for c in studio['cars'].values() for o in c['o'].values() for p in o}
    assert len(d['prices']) > 8000 and set(d['prices']) <= keys
    assert set(d['cars']) <= set(studio['cars']) and len(d['cars']) > 300
    assert all(isinstance(v, int) and v >= 0 for v in d['prices'].values())


def test_known_values():
    d = _data()
    # the Dominator's Aggressive Drag Wing spoiler: $410 in the game's shop list
    assert d['prices']['06e294b6'] == 410
    dom = d['cars']['04ce68ac']   # Vapid Dominator
    assert dom['name'] == 'Vapid Dominator' and dom['drive'] == 'RWD' and dom['kg'] == 1580
    assert set(dom['rate']) >= {'Speed', 'Acceleration', 'Strength'}


def test_no_save_writes():
    js = (UI / 'extras-carfacts.js').read_text('utf-8')
    assert 'api(' not in js and '/api/' not in js and 'gaDraft' not in js

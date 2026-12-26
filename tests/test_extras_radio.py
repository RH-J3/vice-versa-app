"""EXTRAS: the radio station of each car (engine/extras_radio.py), on DriveBay's own made-up save."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))

import extras_layer
import extras_radio as R
import featurelib as fl
import garage as g
import radio

SAVE = (ROOT / 'tests' / 'fixtures' / 'drive-save.bin').read_bytes()
FLASH, V_ROCK = (fl.hexid(fl.joaat(k) & fl.M32) for k in ('radio_flash_fm', 'radio_v_rock'))


def want(cars):
    return {'experimental': True, 'cars': cars}


def test_read():
    r = R.read(SAVE)
    assert len(r['cars']) == 3 and r['problem'] is None
    assert len(r['stations']) == len(R.KEYS) == len({s['id'] for s in r['stations']})
    assert extras_layer.READERS['radio'] is R.read


def test_set_and_take_off():
    a, b, c = R.read(SAVE)['cars']
    out, log = R.apply(SAVE, want({a: FLASH, b: V_ROCK}))
    now = R.read(out)['cars']
    assert (now[a], now[b], now[c]) == (FLASH, V_ROCK, R.read(SAVE)['cars'][c])
    assert [x['to'] for x in log] == ['Flash FM', 'V-Rock']
    again, log = R.apply(out, want({a: FLASH, b: V_ROCK}))
    assert again == out and log == []
    assert R.read(R.apply(out, want({a: '00000000'}))[0])['cars'][a] == '00000000'


def test_only_the_inventory_changes():
    a = next(iter(R.read(SAVE)['cars']))
    s0, s1 = fl.Save(SAVE), fl.Save(R.apply(SAVE, want({a: FLASH}))[0])
    assert [i for i, (x, y) in enumerate(zip(s0.secs, s1.secs)) if x != y] == [s0.index(g.SEC_INV)]


def test_a_car_that_is_gone_is_left_out():
    out, log = R.apply(SAVE, want({'00000000000000ff': FLASH}))
    assert out == SAVE and log[0]['skipped'] == 'removed'


@pytest.mark.parametrize('bad', [None, {}, want({}), {'cars': {'0' * 16: FLASH}}, want({'zz': FLASH}), want({'0' * 16: 'deadbeef'}),
                                 want({'0' * 16: 5}), dict(want({'0' * 16: FLASH}), more=1)])
def test_refused(bad):
    with pytest.raises(fl.FeatureError):
        R.apply(SAVE, bad)

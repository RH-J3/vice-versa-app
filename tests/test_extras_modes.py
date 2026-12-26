"""EXTRAS: the game modes (engine/extras_modes.py): each step writes, says it is already so, or is named as left out."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'engine'), str(ROOT / 'tests')]

import extras_layer
import extras_modes as M
import featurelib as fl
import money
import test_extras_tough

SAVES = {'tough lab': test_extras_tough.save(), 'drive': (ROOT / 'tests' / 'fixtures' / 'drive-save.bin').read_bytes()}


@pytest.mark.parametrize('mode', list(M.MODES))
@pytest.mark.parametrize('name', list(SAVES))
def test_mode(name, mode):
    save = SAVES[name]
    steps = M.read(save, mode)['steps']
    assert [s['id'] for s in steps] == [s[0] for s in M.MODES[mode]]
    if all(s['state'] == 'cannot' for s in steps):
        with pytest.raises(fl.FeatureError):
            M.apply(save, {'experimental': True, 'mode': mode})
        return
    out, log = M.apply(save, {'experimental': True, 'mode': mode})
    assert (out != save) == any(s['state'] == 'done' for s in steps)
    assert {x['step'] for x in log if x.get('skipped')} == {s['id'] for s in steps if s['state'] == 'cannot'}
    assert all(s['state'] != 'done' for s in M.read(out, mode)['steps'])      # the same mode again finds nothing left to do
    assert M.apply(out, {'experimental': True, 'mode': mode})[0] == out


def test_some_step_of_each_mode_really_writes():
    for mode in M.MODES:
        assert any(s['state'] == 'done' for b in SAVES.values() for s in M.read(b, mode)['steps']), mode


def test_money_of_the_modes():
    b = SAVES['drive']
    kinds = {x['kind'] for x in money.scan(b)['items']}
    assert kinds & {'cash', 'bank'}
    poor = {(x['kind'], x['value']) for x in money.scan(M.apply(b, {'experimental': True, 'mode': 'broke'})[0])['items'] if x['kind'] in ('cash', 'bank')}
    assert {v for _k, v in poor} == {100}
    rich = money.scan(M.apply(b, {'experimental': True, 'mode': 'rich'})[0])['items']
    assert all(x['value'] == x['max'] for x in rich if x['kind'] in ('cash', 'bank'))


@pytest.mark.parametrize('bad', [None, {}, {'mode': 'tough'}, {'experimental': True, 'mode': 'x'}, {'experimental': True, 'mode': 'rich', 'more': 1}])
def test_refused(bad):
    with pytest.raises(fl.FeatureError):
        M.apply(SAVES['drive'], bad)


def test_wired():
    assert extras_layer.WRITERS['modes'] is M.apply and all('mode-' + m in extras_layer.READERS for m in M.MODES)
    main, nav = ((ROOT / 'ui' / f).read_text('utf-8') for f in ('extras-main.js', 'extras-nav.js'))
    for m in M.MODES:
        assert "['mode-%s', '%s'" % (m, M.NAMES[m]) in main and "'#mode-%s'" % m in nav

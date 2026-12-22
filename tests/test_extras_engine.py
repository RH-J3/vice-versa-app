"""Extras > Engine swap test: the engine words and items match Save Garage's mod data, the page's swap takes the car's
engine words out and puts the test's in (with the engine shop row when the model has one), and the Garage's part swap
(Merge Cars, garage._swap_changes) puts the new word where the old one stood only when the old one is dropped: the 1.54
slot data it uses has no engine slot, so a put alone would leave two engines in the record."""
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth  # noqa: F401,E402  (adds engine/ to sys.path)
import garage  # noqa: E402
import garagemods as gm  # noqa: E402
import mm_gmods154 as g154  # noqa: E402

UI = Path(__file__).resolve().parent.parent / 'ui'
JS = (UI / 'extras-main.js').read_text(encoding='utf-8')


def joaat(s):
    h = 0
    for ch in s.lower().encode():
        h = (h + ch) & 0xffffffff
        h = (h + (h << 10)) & 0xffffffff
        h ^= h >> 6
    h = (h + (h << 3)) & 0xffffffff
    h ^= h >> 11
    h = (h + (h << 15)) & 0xffffffff
    return '%08x' % h


def table(name):
    return JS.split('const ' + name + ' =')[1].split(';\n')[0]


def test_tables_match_save_garage_data():
    fam = dict(re.findall(r"'([0-9a-f]{8})': '([a-z]+)'", table('EN_FAM')))
    assert fam == {'%08x' % k: d['engine'][0].split(':')[1] for k, d in gm.MODS.items() if 'engine' in d}
    loose = gm.LOOSE['engine']
    assert set(re.findall(r'[0-9a-f]{8}', table('EN_ALL'))) == {loose[i:i + 8] for i in range(0, len(loose), 8)}
    for w, item in re.findall(r"'?([0-9a-f]{8})'?: '([0-9a-f]{8})'", table('EN_ITEM')):
        assert gm.ITEM[int(w, 16)] == int(item, 16), w
    # the hidden tunes are the game's cmn_statmod_engine words
    names = dict(re.findall(r"'([0-9a-f]{8})': '([^']+)'", table('EN_NAME')))
    for n in range(1, 5):
        assert names[joaat('cmn_statmod_engine%d' % n)] == 'Hidden Tune %d' % n
    # every test word is an engine word Save Garage knows, with a shop item
    for w in set(re.findall(r"'([0-9a-f]{8})'", table('EN_TESTS'))):
        assert w in loose and int(w, 16) in gm.ITEM


def _en_spec(car):
    src = JS.split('const EN_FAM =')[1].split('function engineHtml')[0]
    code = 'const EN_FAM =' + src + '\nprocess.stdout.write(JSON.stringify(EN_TESTS.map(([n, w]) => enSpec(%s, w))));' % json.dumps(car)
    return json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)


def test_page_swap_takes_the_old_engine_out():
    # a '55 Bobcat 500 (muscle engines in its shop) with Muscle Stage 4 and another part
    specs = _en_spec({'model': '0443B4F4', 'mods': {'words': ['11111111', 'AF0083DC']}})
    stock, s1, m4, h4, t4, stack, ev = specs
    assert stock == {'put': [], 'drop': ['af0083dc']}                  # no row: no item to put back
    assert s1 == {'put': ['1d07c02c'], 'drop': ['af0083dc'], 'rows': [{'item': '78cbc50b', 'slot': 'engine'}]}
    assert m4 is None                                                  # it has this one: no test
    assert h4['drop'] == ['af0083dc'] and h4['put'] == ['05f7b77f']
    assert stack == {'put': ['390a5705'], 'drop': [], 'rows': [{'item': 'f73945bd', 'slot': 'engine'}]}
    # an Akane: no engine slot, so no shop row is written; a stock car has nothing to take out
    specs = _en_spec({'model': '8777ee43', 'mods': {'words': []}})
    assert specs[0] is None and specs[2] == {'put': ['af0083dc'], 'drop': []}


def _state(words):
    return {'model': 0x0443b4f4, 'words': [int(w, 16) for w in words], 'slots': {'engine': {'words': [0xaf0083dc], 'rows': [{'list': 1}]}}}


def _hex(words):
    return ['%08x' % w for w in words]


def test_merge_part_swap_replaces_only_with_drop():
    assert 'engine' not in g154.slots(0x0443b4f4)
    sw = garage._swap_spec({'put': ['1d07c02c'], 'drop': ['af0083dc'], 'rows': [{'item': '78cbc50b', 'slot': 'engine'}]})
    words, remove = garage._swap_changes(_state(['11111111', 'af0083dc', '22222222']), sw)
    assert _hex(words) == ['11111111', '1d07c02c', '22222222'] and remove == []   # the row is swapped by the plan's rows step
    words, _ = garage._swap_changes(_state(['11111111', 'af0083dc']), garage._swap_spec({'put': ['1d07c02c']}))
    assert _hex(words) == ['11111111', 'af0083dc', '1d07c02c']                    # a put alone stacks two engines


def test_card_wired():
    assert "['engine', 'Engine swap test', 'car']" in JS and 'engine: () => engineHtml(s)' in JS
    assert "const EN_KEY = 'extrasEngine'" in JS and "a === 'en-on'" in JS and 'Not tested on Xbox yet' in JS

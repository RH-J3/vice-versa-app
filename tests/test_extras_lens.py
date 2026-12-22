"""Extras > Inner lens tint: the rear indicator tint words, and Car check knowing them."""
import re
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / 'ui'
COLOURS = ['black_10', 'black_30', 'black_50', 'black_70', 'black_90', 'red_01', 'blue_01', 'green_01', 'yellow_01', 'orange_01',
           'pink_01', 'purple_01', 'cyan_01', 'none']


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


def words(src, name):
    return re.findall(r"'([0-9a-f]{8})'", src.split('const ' + name + ' =')[1].split(';')[0])


def test_the_four_lamp_tint_families_follow_one_naming():
    """The tail and headlight words are seen in real saves and the shop list; the indicator words are the same names
    with the indicator slots, whose own hashes are the game's slot keys."""
    js = (UI / 'extras-main.js').read_text(encoding='utf-8')
    tints = re.findall(r"\['([0-9a-f]{8})', '", js.split('const TINTS =')[1].split(';')[0])
    assert tints == [joaat('light_tint_rear_' + c) for c in COLOURS]
    assert words(js, 'FRONT_W') == [joaat('light_tint_front_' + c) for c in COLOURS]
    assert words(js, 'IND_W') == [joaat('indicator_tint_rear_' + c) for c in COLOURS]
    assert words(js, 'IND_F') == [joaat('indicator_tint_front_' + c) for c in COLOURS]
    assert joaat('indicator_tint_rear') == 'd3e631b2' and joaat('indicator_tint_front') == 'd0fabda3'
    assert joaat('light_tint_rear') == '95786aeb' and joaat('light_tint_front') == '1ead7c99'


def test_inner_lens_card():
    js = (UI / 'extras-main.js').read_text(encoding='utf-8')
    assert "['lens', 'Inner lens tint', 'car']" in js and 'lens: () => lensHtml(s)' in js
    assert "const LENS_KEY = 'extrasLens'" in js and "a === 'ln-on'" in js
    assert 'put = [IND_W[ti]' in js                         # the rear indicator word for the colour
    assert 'Test: not tried on Xbox yet' in js


def test_car_check_knows_indicator_words():
    cc = (UI / 'extras-carcheck.js').read_text(encoding='utf-8')
    js = (UI / 'extras-main.js').read_text(encoding='utf-8')
    ind = re.findall(r"'([0-9a-f]{8})'", cc.split('const IND =')[1].split('.reduce')[0])
    assert ind == words(js, 'IND_W') + words(js, 'IND_F')
    assert 'Indicator tint' in cc

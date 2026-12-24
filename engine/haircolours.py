# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""What colour hair is, root to tip. DISPLAY ONLY: swatches and the 3D view; nothing here is ever written to a save.

The game colours a strand along its length by a ramp of four stops, and a colour piece names the ramp it wants: its drawing
data carries the name's hash. The names are plain ones ('blonde_balayage_000', 'gray_warm_001'), so they could be found.

SHOP   the barber's and salon's colours: piece -> (stops, name, the hash of the ramp's name). The stops are the game's own, read from the swatches of
       GTA 6 Guides (gta6guides.cc).
NAMED  the colours other people wear, by name. Those of the haircuts whose 3D files carry them are measured there
       (black_jet, brown_dark, brown_medium_001, gray_warm_000 and _001, gray_dark_000, blonde_dark_000); the rest is set
       between those and the barber's by what the name says, a story character's own by the character's picture in the game.
FAMILY the kind of colour a piece is tagged with, for the few names nobody has worked out.

A stop is sRGB, as dark as the strand itself; worn() makes it as light as hair looks with light on it."""
import re

# one stop: the same from root to tip; two: root and tip; four: all of them
SHOP = {
    '1f0805bf': ('806b5e', 'Ash Blonde', '48252e0f'),
    '58af07f4': ('111111 231f19 453826 6c5633', 'Black-Blonde Ombré', 'b1a61d59'),
    'f9eb6d74': ('2d2926 3b332c 524638 6d5f48', 'Bleach Blonde', 'cb3bd4af'),
    'de67b66d': ('1c1812 2b261e 4a4134 6f6250', 'Bleach Blonde Balayage', '926162cb'),
    '41dbfd38': ('190e0d 2c211e 52463c 7c705c', 'Bleach Blonde Highlights', 'e8858f42'),
    'ff32a24a': ('947c6b', 'Blonde Ash', ''),
    '30940296': ('201d15 2a251b 3c3326 514632', 'Blonde Balayage', 'acc3c106'),
    '088f6611': ('2d2926 3c342e 54483d 70614e', 'Blonde-Brown Ombré', 'e2113c48'),
    '22d3d80e': ('64432c', 'Bright Copper Brown', '789d310f'),
    '88f3b695': ('1e0b0f 2f131a 53212d 793341', 'Bright Pink', '69f1c2c6'),
    '1184d696': ('49403c', 'Brown Ash', '88ace044'),
    '480737a0': ('1c1812 29211b 433327 604835', 'Brown Balayage', 'ab9615ab'),
    'c070c50c': ('190e0d 231815 382c21 504235', 'Brown Highlights', '1319ae29'),
    'fb564b9f': ('51473f', 'Brown with Blonde Highlights', '2c63d0ec'),
    '4df17c18': ('2d2926 3a322b 514434 6b5841', 'Brown-Blonde Ombré', 'd65af1cc'),
    '02f45b60': ('201d15 282219 382e24 493b2d', 'Chestnut Brown', '4326a858'),
    'de12559e': ('201d15 2f281e 4b3e2e 6b5541', 'Copper Blonde', 'e622b82f'),
    '02851771': ('1c1812 271f17 3f2d1e 5a3e25', 'Copper Brown', '9c1ff814'),
    '9ceefe09': ('241a12 2b1f15 3a2b19 4d3723', 'Copper Brown Highlights', '70f769e3'),
    'a215192a': ('746246', 'Dark Blonde', ''),
    'd456fdad': ('2d2926 3d352f 554a3c 75644c', 'Dark Blonde-Brown Ombré', 'f7006626'),
    'ca00e972': ('634f3c', 'Dark Brown', '172bd05b'),
    '36b094f3': ('1c1812 27211a 3b3225 544531', 'Dark Brown Balayage', 'f32424c6'),
    'd682827d': ('211b14 29211b 3a2e24 4c3f31', 'Dark Brown Variegated', '2041e28f'),
    '0f893530': ('675441', 'Dark Chestnut Brown', ''),
    'afc035f6': ('8f5e3c', 'Dark Strawberry Blonde', '1303e678'),
    '338d8b6a': ('2c494d', 'Denim Blue', ''),
    '6478eda0': ('190e0d 2b1918 4d2e2b 774641', 'Dusty Pink & Brown', '8fc78e6d'),
    '3cbfd9b5': ('8b765d', 'Extra Light Blonde', '74232d5e'),
    '800aef08': ('9c7f70', 'Faint Platinum Rose', ''),
    'cbb610ee': ('201d15 2d271b 473b2a 645138', 'Golden Bleach Blonde', 'f6542adf'),
    '69e79daa': ('190e0d 2d2019 50422b 7c6c44', 'Golden Blonde', 'ed21697a'),
    '6b322b61': ('584935', 'Golden Dark Blonde', 'd09a995b'),
    'e6b433d3': ('1a2403 293603 445b05 648506', 'Green', ''),
    '302259c5': ('13120b 1f1c14 362f23 504333', 'Intense Bleach Blonde', 'd8ed7012'),
    '42a9a6b5': ('201d15 2f2920 4a3e30 685847', 'Intense Blonde Balayage', 'f4b0d0bf'),
    '9eb901a1': ('190e0d 201612 32261f 47382d', 'Intense Brown Highlights', '5ecf4593'),
    'afa8b4c2': ('413327', 'Intense Dark Brown', '0e79beff'),
    '4c110104': ('2d2926', 'Intense Jet Black', ''),
    'd085bcc8': ('2d2926', 'Intense Jet Black', ''),
    '30808f68': ('856d58', 'Intense Light Blonde', ''),
    'd04280bc': ('856d58', 'Intense Light Blonde', 'df9b844d'),
    '0106d882': ('190e0d 2a1911 512f19 7b4724', 'Intense Orange', '44ca4a14'),
    '46d958d3': ('a2917e', 'Intense Platinum', 'f017ee1d'),
    '6fce18c7': ('7a0c04', 'Intense Red', '52951de0'),
    '09002d44': ('111111', 'Jet Black', '20b86e09'),
    '18661102': ('2c271d 383224 524533 6f5c45', 'Light Blonde', 'a8c2169b'),
    '4ef34235': ('475862', 'Light Blue', '2e098d2f'),
    '0a583c2e': ('725642', 'Light Brown', ''),
    'fc48b3fd': ('725642', 'Light Brown', '7cc52128'),
    '6eb6a199': ('1c1812 2a251b 473c2d 6a5842', 'Light Brown Highlights', '2533d25d'),
    'ec21f1bd': ('201d15 2f271f 4a3d2d 68553f', 'Light Copper Blonde', 'efe04baa'),
    '5a3e1ae1': ('16180c 1f2211 32371b 474d27', 'Light Green', ''),
    '0e566bda': ('373541 49485b 6b7089 96a0c1', 'Lilac', 'e0976285'),
    '5e3fe0ce': ('2d2926 2f2d2d 31343c 343c4c', 'Lilac Blue', ''),
    '5a9576b6': ('10060b 1f0d18 3e192c 612847', 'Magenta & Black', ''),
    'e82dc9f9': ('190e0d 2c201b 4f4230 7b694b', 'Medium Bleach Blonde', 'bf38bca9'),
    'de15f555': ('1d0703 2d0a04 4e0f06 731308', 'Medium Red', 'c0517957'),
    'ec17ada7': ('43322d', 'Mousy Dark Brown', '110b4422'),
    '8f2d6608': ('66584d', 'Muted Ash Blonde', '16da4b7a'),
    '00186f21': ('94786b', 'Muted Platinum Rose', '799a6c85'),
    '474b29d9': ('4a3d38', 'Off Black', 'f0b88e0a'),
    'f1739e53': ('58493a', 'Pale Brown', '929e4cda'),
    '2944b2bf': ('a08f6e', 'Pale Light Blonde', 'bb003b17'),
    'fc93c855': ('dabbd3', 'Pastel Lilac', ''),
    '263707e6': ('cca07a', 'Pastel Peach Blonde', '13806077'),
    '2e1280d4': ('cdc3b9 c9b4ab c59591 bd7270', 'Pastel Pink', '9f7a2dd2'),
    'e49d6de7': ('1d1113 332122 5c3c3e 8d5c5f', 'Pink', '7c3d675d'),
    '321a31ce': ('8b765d 916d5b 9c5d56 a74952', 'Pink-Blonde Ombré', '86d5ebc1'),
    '6b5d21de': ('8e7f6b', 'Platinum Blonde', '655ed8a9'),
    '6e624bb7': ('221a14 372920 604739 8e6853', 'Platinum Rose', '9ebc36c8'),
    'c8a2dc68': ('2d2926 423a33 66584e 927b6b', 'Platinum-Brown Ombré', 'be4d0a88'),
    '48a1c06f': ('d5b3b1', 'Rose Gold Blonde', '246a51f9'),
    '74bfad8b': ('7f7f7d', 'Silver & Faint Blue', '1319d006'),
    '12647b3d': ('1e160f 2f2117 4d3725 705039', 'Strawberry Blonde', '3699adb3'),
    '1121b4aa': ('1c1812 201a13 2a1b12 331c10', 'Vivid Copper Brown', '8a59d488'),
    'ccf95e21': ('1c1812 1e1a15 241f17 2c2419', 'Warm Brown Highlights', 'a9e2dbb9'),
    'b8e9c6d3': ('665743', 'Warm Dark Blonde', '889c8960'),
    '8f63638e': ('8a7869', 'Warm Platinum', '8e072109'),
}

_NAMED = """
black_jet 111111
black_natural 1a1716,241f1c 1d1918,2b2522
black_light 28231f,352e2a
black_ombre 111111,231f19,453826,6c5633 111111,1f1a16,3a2d20,57422c
brown_dark 111111,2a241d,373126,40372b 191616,2a251d,302b20,352f22
brown_medium 3a2d23,54402f 3b312c,564b45,655952,70645b 46372a,604a37 4d3c2d,6a523d
brown_ash 3f3733,524843 4a413b,60554d 544a43,6d6158
brown_chestnut 201d15,282219,382e24,493b2d 3a2318,5e3b28
brown_copper 1c1812,271f17,3f2d1e,5a3e25
brown_copper_dark 241a12,2b1f15,3a2b19,4d3723
brown_copper_light 64432c 6d4a31,855c3f
brown_golden 4a3b29,61503a 584935 5a4a35,75624a 665743,806d52
brown_highlights 190e0d,231815,382c21,504235 1c1812,2a251b,473c2d,6a5842 190e0d,201612,32261f,47382d 1c1812,1e1a15,241f17,2c2419
brown_highlights_burgundy 190e0d,27120f,411c1a,5c2a27
blonde_dark 211a11,33291d,4d402e,574735 584935 665743
blonde_golden 190e0d,2d2019,50422b,7c6c44 5e4e33,86734b 6a5739,957f54 746246,a08a5c
blonde_golden_light 84704a,a08a5e 8b765d,a5906a 9a8560,b59e74
blonde_golden_copper 7a5335,96683f 8f5e3c 855c3a,a87a4e
blonde_light 6d5c44,9a866a 8b765d 856d58 947c6b a08f6e 9a8a70,b8a688
blonde_light_ash 806b5e 8a7869
blonde_beige 7d6c58,9d8b74
blonde_bleach 8f7f62,b3a27f 2d2926,3b332c,524638,6d5f48 201d15,2d271b,473b2a,645138 190e0d,2c201b,4f4230,7b694b a08f6e a39477,c4b594
blonde_balayage 201d15,2a251b,3c3326,514632 201d15,2f2920,4a3e30,685847 1c1812,2b261e,4a4134,6f6250 2d2926,3d352f,554a3c,75644c 2c271d,3f3626,5f5139,846f4e
blonde_blue 8b765d,7c7768,647a80,4c7490 8e7f6b,828080,6d8291,5a80a4
blonde_pink 8b765d,916d5b,9c5d56,a74952 cdc3b9,c9b4ab,c59591,bd7270
blue 1c3557,2c5287
blue_indigo 1f1d43,33306a
blue_ombre 13161c,1b2a3f,27466b,335f92
gray_black 211f1d,35322f
gray_blonde 6f6555,8f836f
gray_brown 463d35,62574c
gray_brown_dark 352e28,4b4239
gray_brown_golden 57492f,746344
gray_copper 5b4434,785c47
gray_dark 2b2420,27211e,241f1c,141110 3a3633 454140,54504e 504c4a,63605d
gray_medium 5a5652,6d6965 66625d,7a7570 706c66,858079 7c7771,928d86
gray_light 8a8680,9d9992 96928b,aaa59e a29e97,b7b2ab
gray_white aeaaa3,c2beb7 bab6af,cecac3
gray_warm 53493d,4e443b,473e35,312b22 4d4038,483b33,40352f,111111 5e5246,53483d,463c33,322b24 6b5f52,7c6f61 786b5d,8b7d6d 857869,9a8c7c
gray_red 5d4138,7b594d
white_natural c3bfb8,d8d4cd
platinum_white 8e7f6b,a89883 a2917e,b9a994 b0a08c,c8b9a4 bdae9b,d5c8b5 cabda9,e0d5c4
platinum_violet a399a6,bdb1c4
red_auburn 3b1a12,5d2c1d 47200f,6e3519
red_auburn_dark 2a120d,451f16
red_brown 40221a,5f3527
red_burgundy 2e0b10,501620
red_copper_blonde 7f4a2c,a86a42
red_dark 1d0703,2d0a04,4e0f06,731308 2c0a05,5e1a0e
red_light 7a3a20,a0552f
neon_blue 1540a0,2467e8 1a5cb8,2f8cf0
neon_magenta 8c1660,d8259a
neon_orange b0420c,f06a1c
neon_red 7a0c04 9c100a,d81c12 1d0703,4e0f06,8c1410,d81c12
neon_teal 0d7a72,18bfb0
neon_yellow a8a312,e0dc2a
green_lime 1a2403,293603,445b05,648506
green_neon 1f8a18,46d83a
lilac 373541,49485b,6b7089,96a0c1 b9a3b8,dabbd3
magenta 10060b,1f0d18,3e192c,612847
orange 190e0d,2a1911,512f19,7b4724
pink 1d1113,332122,5c3c3e,8d5c5f
pink_ombre cdc3b9,c9b4ab,c59591,bd7270 8b765d,916d5b,9c5d56,a74952
pink_rose c49c9a,d5b3b1
pink_rose_gold d5b3b1 9c7f70 94786b
purple_light 4e3d66,77609a
violet_dark 17101f,2f1f42
violet_light 6d5c90,9484bc
yellow a8872a,ceaa3c
grey_warm - - 5e5246,53483d,463c33,322b24
player_story000_01_hair 2a2019,46362a
cs_andrea 2a1e16,5e4230
cs_billy_hair 220b10,4c1a23
cs_boobie_hair 111111
cs_brian_heder_hair 4f4c48,817c75
cs_brian_heder_beard 3d3a36,6a665f
cs_cal_hair 3a281b,5d4128
cs_cal_beard 432c1c,6b472b
cs_kenton - 332c26,5c534b
cs_mattia_hair 40301d,7a5e38
cs_mendez_hair 171411,342c25
cs_pete_galecki_hair 40372f,645a50
cs_raina 3d0c24,741a42
cs_raul_hair 1d1713,43352a 1d1713,43352a
cs_stefanie 7a6340,a38a5c
"""
FAMILY = {'2a13d29a': ('black', '1a1716 241f1c'), '0aed97b9': ('brown', '3a2d23 54402f'), 'd761ec29': ('blonde', '6d5c44 9a866a'),
          '5b315808': ('bleached', '8f7f62 b3a27f'), '6c7b4060': ('white', 'a2917e b9a994'), '8372a35f': ('grey', '66625d 7a7570'),
          '04d55487': ('red', '3b1a12 5d2c1d'), 'aecd46eb': ('dyed', None)}
PLAIN = '2a241d 40372b'                          # nothing known: the dark brown most people have


def _joaat(s):
    h = 0
    for c in s.lower().encode():
        h = (h + c) & 0xffffffff
        h = (h + (h << 10)) & 0xffffffff
        h ^= h >> 6
    h = (h + (h << 3)) & 0xffffffff
    h ^= h >> 11
    return '%08x' % ((h + (h << 15)) & 0xffffffff)


def _named():
    out = {}
    for line in _NAMED.split('\n'):
        name, *rows = line.split()[:1] + line.split()[1:] if line.strip() else ('',)
        for i, row in enumerate(rows):
            if row != '-':
                out[_joaat('%s_%03d' % (name, i))] = ('%s_%03d' % (name, i), row.replace(',', ' '))
    return out


NAMED = _named()
_BY_RAMP = {h: (n, s) for s, n, h in SHOP.values() if h}


def ramp(stops):
    """Four '#rrggbb', root to tip, of one, two or four."""
    s = stops.split()
    if len(s) == 1:
        s = s * 4
    elif len(s) == 2:
        a, b = ([_lin(x[i:i + 2]) for i in (0, 2, 4)] for x in s)
        s = [''.join(_hex(p + (q - p) * t / 3) for p, q in zip(a, b)) for t in range(4)]
    return ['#' + x for x in s]


def _lin(h):
    x = int(h, 16) / 255
    return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4


def _hex(x):
    x = min(1.0, max(0.0, x))
    return '%02x' % round(255 * (12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055))


def worn(h):
    """A stop as light as hair of that colour looks in a room (the swatch on the page)."""
    return '#' + ''.join(_hex(_lin(h.lstrip('#')[i:i + 2]) / 0.42) for i in (0, 2, 4))


_TAGS = re.compile(r'"\$key":"0x([0-9a-f]{8})"((?:,"\$0x063fa3f2":\{"\$data":"0x[0-9a-f]{8}"\})+)')


def tags(entry):
    """{list: [its values]} of a piece's drawing data (bytes or text), the lists it is sorted by."""
    t = entry.decode('utf-8', 'replace') if isinstance(entry, (bytes, bytearray)) else entry or ''
    return {k: re.findall(r'"\$data":"0x([0-9a-f]{8})"', v) for k, v in _TAGS.findall(t)}


def of(kit, entry=None, hair=None):
    """(name, stops) of a colour piece: the barber's by its id, else by the name in its drawing data (entry), else by its
    family; hair: the drawing data of the hair it is on, whose own colour it is without one. Never None."""
    if kit in SHOP:
        return SHOP[kit][1], SHOP[kit][0]
    t = tags(entry)
    for h in t.get('b28c2b3f', ()):              # (its other value is where on the head it goes)
        if h in NAMED or h in _BY_RAMP:
            return NAMED.get(h) or _BY_RAMP[h]
    for h in t.get('7b0e292d', ()):
        if FAMILY.get(h, ('', None))[1]:
            return FAMILY[h]
    for h in tags(hair).get('f7b14eb8', ()):
        if h in NAMED:
            return NAMED[h]
    return '', PLAIN

#!/usr/bin/env python3
# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Makes ui/wardrobe/kinds.json and the small pictures ui/art/gear/*.webp (Outfit editor, NPC clothes).

    python3 extras-tools/gen_gear.py MANIFEST.json                 the table only (the pictures' places stay)
    python3 extras-tools/gen_gear.py MANIFEST.json PICTURES        and the pictures (Pillow and numpy)

MANIFEST.json is the 3D list the page reads (assets3d manifest.json): which garment each of its pieces is. PICTURES is a
folder of our own drawings, one grey picture with a clear background a garment (<model>.png, any square size): drawn from
the 3D shapes of the public model library (CREDITS.md), lit the same way and turned grey. The page tints them with a piece's
colour, so one drawing does for every colour of a garment. The names, the kinds and what stays out are engine/extras_gear.py's.

kinds.json: {format, groups: [[id, label, icon, kind of its picture]], kinds: [[id, group, label, words, cover]], types: {beginning: kind index},
nouns: {type or type_body or type_number: plain name}, skip: [...], pieces: {type: {number: "item item ..."}} (the 3D
list's pieces), still: 'item item ...' (those no save can wear yet: 3D only), sheets: [[model, ...]] (a picture's place: sheet n is ui/art/gear/n.webp, CELLS a row, in order),
same: {model: model} (the other body's garment looks the same, one picture for both)}.
"""
import collections
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
sys.path.insert(0, str(ROOT / 'tools'))
import extras_gear as G  # noqa: E402
import gen_playerpieces as PP  # noqa: E402

NAMES = ROOT / 'ui/wardrobe/npc-names.json'
OUT, ART = ROOT / 'ui/wardrobe/kinds.json', ROOT / 'ui/art/gear'
CELL, CELLS, A_SHEET = 176, 6, 36
# a piece of the 3D list whose own type isn't known, by its name (the first that fits) or else by its place on the body
BY_NAME = (
    (r'boot', 'bootscasual'), (r'sneaker|runner|trainer', 'shoessneakers'), (r'flip.?flop', 'shoesflipflops'), (r'slip-on|canvas', 'shoescanvas'), (r'courts|heel', 'shoescourts'),
    (r'bike shorts|tights|bottoms sports', 'basebottomssports'), (r'cargo.*short|shorts cargo', 'shortscargo'), (r'(denim|cutoff).*(short|cutoff)|cutoff', 'shortsjeans'),
    (r'track short|shorts sports|training short|narcos shorts', 'shortssports'), (r'swim|trunks|beach shorts|shorts board', 'shortsswim'), (r'chino short', 'shortschinos'), (r'pajama short', 'shortspajama'), (r'shorts', 'shortscasual'),
    (r'pasties', 'tapepasties'), (r'g-string', 'undiesgstring'), (r'boxers', 'undiesboxers'), (r'skirt', 'skirtpencil'), (r'jeans', 'pantsjeans'), (r'cargo', 'pantscargo'), (r'jogger|pants track|drawstring', 'pantstrack'),
    (r'pants dress', 'pantsdress'), (r'scrubs', 'pantsscrubs'), (r'pants tactical', 'pantstactical'), (r'turnout', 'coatturnout'), (r'bustier|corset', 'bodicebustier'),
    (r'robe', 'coatrobe'), (r'coat', 'coatmedical'), (r'nightgown|dress', 'dressmini'), (r'boiler|flight suit', 'fullbodyboilersuit'), (r'romper|jumpsuit', 'fullbodyromper'), (r'bodysuit', 'fullbodybodysuit'),
    (r'windbreaker|zipped jacket|jacket track|manatees|pounders', 'jackettrack'), (r'biker jacket|jacket biker', 'jacketbiker'), (r'blazer', 'jacketblazer'), (r'jacket suit', 'jacketsuit'), (r'trucker jacket|denim jacket', 'jacketdenim'),
    (r'baseball', 'jacketbaseball'), (r'bomber', 'jacketbomber'), (r'chore', 'jacketchore'), (r'shacket', 'jacketshacket'),
    (r'bikini', 'brabikini'), (r'bra\b|bandeau', 'brabalcony'), (r'hoodie', 'hoodiepullover'), (r'sweatshirt', 'sweatshirtcrewneck'), (r'polo', 'tshirtpolo'), (r'crop', 'tshirtcrop'), (r'jersey|sports?$', 'tshirtsports'),
    (r'tank|cami', 'tanktopcasual'), (r't-?shirt|henley', 'tshirtcrewneck'), (r'shirt tactical', 'shirttactical'), (r'shirt dress', 'shirtdress'), (r'shirt|blouse', 'shirtcasual'), (r'long sleeve top|mesh', 'basetopstights'),
    (r'body armor|armor', 'armortorsomilitary'), (r'hi-?vis', 'gilethivis'), (r'apron', 'apronbib'), (r'aviator', 'shadesaviators'), (r'cat.?eye', 'shadescateye'), (r'shades rect|octagonal', 'shadesrectangle'),
    (r'shades round', 'shadesround'), (r'shades square', 'shadessquare'), (r'shades', 'shadeswrap'), (r'gaiter', 'wrapneckgaiter'), (r'ski mask|balaclava', 'wrapbalaclava'), (r'hoop', 'piercingshoop'), (r'piercings drop', 'piercingsdrop'),
    (r'choker', 'necklacechoker'), (r'bow tie|\btie\b', 'neckweartie'), (r'necklace', 'necklacependant'), (r'bracelet beaded', 'braceletbeaded'), (r'bracelet', 'braceletchain'), (r'watch dress', 'watchdress'), (r'watch', 'watchcasual'),
    (r'sock', 'sockssports'), (r'fingernail', 'fingernails'), (r'toenail', 'toenails'), (r'medical dressing', 'slingsmedical'), (r'helmet motor', 'helmetmotor'), (r'helmet', 'helmetsafety'), (r'football', 'armorlegfootball'), (r'cap\b', 'hatcapcasual'))
OUT_OF_LISTS = '-'                       # a piece of the 3D list that is no clothing (a whole head or body)
BY_SLOT = {'top': 'tshirt', 'bottom': 'pants', 'feet': 'shoes', 'outer': 'jacket', 'hat': 'hat', 'full': 'dress', 'neck': 'necklace', 'gloves': 'gloves', 'mask': 'masks',
           'watch': 'watch', 'bracelet': 'bracelet', 'hair': 'hair', 'beard': 'beard', 'brows': 'brows', 'lashes': 'lashes', 'body hair': 'bodyhair'}
HAIR = {'hair', 'beard', 'brows', 'lashes', 'body hair'}


def table():
    """[(who, model, noun, number, pieces)] of engine/playerpieces.py, the ones that stay out left away."""
    out = []
    for line in G.rows().strip().split('\n'):
        w, _group, _slot, _place, noun, num, model, _file, ps = line.split('|')
        if not G.skipped(model):
            out.append(('jason' if w == 'J' else 'lucia', model, noun, num, [p.split(':') for p in ps.split(' ')]))
    return out


def pieces(man, names):
    """{type: {number: [items]}} of the 3D list (number '' when only the type is known); items that stay out are in SKIP's types."""
    mine = {p[0][:8]: G.split(m) for _w, m, _n, _k, ps in table() for p in ps}
    plain = {n.lower(): t for t, n in reversed(G.NOUN.items()) if not re.search('_', t)}         # a plain noun names its type
    out, seen = collections.defaultdict(lambda: collections.defaultdict(list)), set()
    for g in man['garments']:
        item, slot = g['item_id'], g.get('slot') or ''
        if item in seen or g.get('kind') == 'body':
            continue
        db = g.get('hash_db')
        code = f"{db.get('name') if isinstance(db, dict) else ''} {g.get('source') or ''}"
        m = re.search(r'(?:garment|groom)_(?:s\d\d_)?([a-z]+)_(?:[a-z]*_)?(?:fr1|mr1)_(\d{3})', code) or re.search(r'(?:garment|groom)_(?:s\d\d_)?([a-z]+)_[a-z0-9]+_(\d{3})', code)
        called = str((names.get(item) or {}).get('name') or '')
        if re.search(r'legacy ?(head|ped)', called, re.I):
            t, num = OUT_OF_LISTS, ''
        elif slot in HAIR or re.fullmatch(r'(body|leg) hair.*', called, re.I):
            t, num = BY_SLOT.get(slot, 'bodyhair'), ''
        elif m:
            t, num = m.group(1), m.group(2)
        elif item in mine and mine[item]:
            t, num = mine[item][0], mine[item][2]
        else:
            noun = re.sub(r'\s*\([^()]*\)$', '', called).lower()
            t, num = plain.get(noun) or next((t for rx, t in BY_NAME if re.search(rx, called.lower())), '') or BY_SLOT.get(slot, ''), ''
        seen.add(item)
        out[t][num].append(item)
    return out


def plain_names(man, names, got):
    """The names that are only the garment's internal one ('Garment S01 Shoesclogs Fr1 001 007', 'Hat Cap Casual') in plain words."""
    of = {i: (t, n) for t, ns in got.items() for n, v in ns.items() for i in v.split()}
    look = {g['item_id']: g for g in man['garments']}
    done = 0
    for item, x in names.items():
        name = str(x.get('name') or '')
        t, num = of.get(item, ('', ''))
        flat = re.sub('[^a-z]', '', re.sub('^underwear', 'undies', name.lower()).replace('graphic', ''))
        code = re.search(r'(?:^|\s)([A-Z][a-z]+) (?:Fr1|Mr1) (\d{3})(?: |$)', name)
        if code and not t:
            t, num = code.group(1).lower(), code.group(2)
        raw = t and (code or flat == t or (flat in ALIAS and G.kind_of(t) != 'others'))
        if not raw or t == OUT_OF_LISTS:
            continue
        g = look.get(item) or {}
        rgb = g.get('preset_rgb')
        c = PP.colour(g.get('colour_tag') or '', '%02x%02x%02x' % tuple(rgb) if isinstance(rgb, list) and len(rgb) == 3 else '')
        body = 'mr1' if g.get('character') == 'jason' else 'fr1'
        noun = G.NAMES.get(f'{t}_{num}') or G.NOUN.get(f'{t}_{body}') or G.NOUN.get(t) or PP.noun(t, PP.kind(t)[2])
        x['name'] = f'{noun} ({c.title()})' if c else noun
        done += 1
    return done


def covers(rows):
    """a kind's own picture: the garment of it in the most colours, a full one before a tiny one."""
    best = {}
    for _w, model, _n, _k, ps in rows:
        kind = G.kind_of(G.split(model)[0])
        if len(ps) > best.get(kind, (0, ''))[0]:
            best[kind] = (len(ps), model)
    out = {k: m for k, (_n, m) in best.items()}
    out.update(COVER)
    return out


COVER = {  # each kind's own picture and the colour it is shown in, picked by eye
    'body-armor': ('armortorsoswat_fr1_001', '5b6149'), 'arm-armor': ('armorarmswat_mr1_000', '6a6f58'), 'leg-armor': ('armorlegswat_mr1_000', '6b6a52'),
    'load-outs': ('armorloadoutswat_mr1_001', '7b7f62'), 'shoulder-holsters': ('holstersshoulderpolice_mr1_000', '8a5a33'), 'leg-holsters': ('holsterslegtactical_mr1_000', '6f6b58'),
    'belt-holsters': ('holsterswaistpolice_mr1_000', '7b4f2e'), 'duty-belts': ('beltattachmentmilitary_mr1_000', '6d7053'), 'tool-belts': ('beltattachmentconstruction_mr1_000', 'b07a43'),
    'fanny-packs': ('beltattachmentfannypack_fr1_004', '3f7f93'), 'harnesses': ('beltattachmentharness_mr1_000', 'c2562e'), 'buckles': ('beltbucklesplate_mr1_000', 'd8b56a'),
    'badges': ('badgepoliceofficer_fr1_003', 'e0b955'), 'name-tags': ('tagname_fr1_003', '6f9fd0'), 'patches': ('pinsbadge_mr1_000', 'e2c06a'),
    'suspenders': ('suspendersclip_mr1_001', 'b5413a'), 'straps': ('slingsmedical_mr1_000', '5f7fa6'), 'tanks': ('backpacktank_mr1_000', 'd9b43c'),
    'rope': ('specialcasegeneric_mr1_000', 'd98a3f'), 'lights': ('camerahelmet_fr1_000', '8b8f98'), 'headphones': ('headphonesover_mr1_000', 'd8d8dc'),
    'earbuds': ('headphonesinner_mr1_001', 'e8e8ec'), 'towels': ('towelneck_mr1_000', 'e6dfd2'), 'hi-vis': ('gilethivis_mr1_000', 'd7e24a'),
    'life-vests': ('giletlifevest_mr1_000', 'e4742c'), 'stethoscopes': ('neckwearstethoscope_mr1_000', '6a86a8'), 'weights': ('ankletsweights_mr1_000', '6b6f7c'),
    't-shirts': ('tshirtcrewneck_mr1_005', 'e9e6df'), 'crop-tops': ('tshirtcrop_fr1_003', 'e39aae'), 'tank-tops': ('tanktopcasual_mr1_009', 'dfe1e6'),
    'polos': ('tshirtpolo_fr1_006', '4c6e9a'), 'casual-shirts': ('shirtcuban_mr1_002', '4f9a94'), 'dress-shirts': ('shirtdress_fr1_006', 'b9cfe8'),
    'uniform-shirts': ('shirtduty_fr1_000', 'c2ab80'), 'sweatshirts': ('sweatshirtcrewneck_mr1_003', '9c3f4b'), 'hoodies': ('hoodiezip_mr1_002', '7a8096'),
    'sports-tops': ('tanktopsports_mr1_002', 'cf4a40'), 'mesh-tops': ('basetopstights_fr1_001', '9698a6'), 'corsets': ('bodicebustier_fr1_006', '9a3f5e'),
    'denim-jackets': ('jacketdenim_mr1_000', '5c7fae'), 'bomber-jackets': ('jacketbomber_mr1_004', '737a54'), 'biker-jackets': ('jacketbiker_mr1_002', '6b5145'),
    'track-jackets': ('jackettrack_mr1_004', '3f73b0'), 'suit-jackets': ('jacketsuit_mr1_000', '56607c'), 'waistcoats': ('vestnolapel_mr1_002', '8a7762'),
    'cardigans': ('jacketcardigan_fr1_000', 'c98f6a'), 'work-jackets': ('jacketchore_mr1_000', 'b58a55'), 'fur-jackets': ('jacketfur_fr1_000', 'e5d9c8'),
    'coats': ('coatturnout_mr1_000', 'a09068'), 'vests': ('giletcasual_mr1_001', 'b39a6b'), 'aprons': ('apronbib_mr1_000', '99574a'), 'jeans': ('pantsjeans_mr1_006', '5577a8'),
    'cargo-pants': ('pantscargo_fr1_013', '85855f'), 'chinos': ('pantschinos_mr1_004', 'cbb083'), 'dress-pants': ('pantsdress_mr1_004', '666d82'),
    'track-pants': ('pantstrack_mr1_010', '3f73b0'), 'cropped-pants': ('pantscropped_fr1_000', 'd8c7ad'), 'work-pants': ('pantstactical_mr1_001', '66735a'),
    'leggings': ('pantsleggings_fr1_005', '8a639b'), 'pajamas': ('pantspyjama_mr1_000', '9fb3d1'), 'denim-shorts': ('shortsjeans_fr1_014', '6f93c2'),
    'cargo-shorts': ('shortscargo_mr1_001', '948b67'), 'sports-shorts': ('shortssports_mr1_000', 'c2483f'), 'casual-shorts': ('shortschinos_mr1_003', 'd2b78c'),
    'swim-shorts': ('shortsswim_mr1_000', '3f9aa3'), 'skirts': ('skirttube_fr1_001', 'a84a5c'), 'dresses': ('dresscocktail_fr1_001', 'b5384a'),
    'jumpsuits': ('fullbodyromper_fr1_000', 'e0a08a'), 'bodysuits': ('fullbodybodysuit_fr1_000', '797e96'), 'overalls': ('fullbodyoveralls_fr1_000', '5f7fae'),
    'sports-outfits': ('fullbodysport_mr1_000', 'd8573c'), 'wetsuits': ('fullbodyscuba_mr1_000', '577a94'), 'sneakers': ('shoessneakers_mr1_050', 'e7e3da'),
    'canvas-shoes': ('shoescanvas_mr1_000', 'b9483f'), 'heels': ('shoescourts_fr1_003', 'b5304a'), 'sandals': ('shoessandals_fr1_012', '8b735c'),
    'flip-flops': ('shoesflipflops_fr1_001', '49a0b5'), 'slippers': ('shoesclogs_fr1_001', 'a3c08a'), 'loafers': ('shoesloafers_mr1_001', '8f5d38'),
    'dress-shoes': ('shoesbrogues_mr1_000', '7a5038'), 'work-boots': ('bootslogger_fr1_000', 'b5823f'), 'combat-boots': ('shoestactical_mr1_000', '6c6f67'),
    'hiking-boots': ('bootshiking_fr1_000', '937955'), 'cowboy-boots': ('bootscowboy_mr1_001', 'a9713c'), 'biker-boots': ('bootsmotorcross_mr1_000', '787b85'),
    'ankle-boots': ('bootscasual_fr1_000', '9c6b45'), 'long-boots': ('bootslong_fr1_001', '9a3350'), 'socks': ('sockssports_mr1_000', 'e4e4e8'),
    'flippers': ('shoesflippers_mr1_000', 'e0b03a'), 'shoe-covers': ('shoescovers_fr1_000', '86b4d8'), 'novelty-shoes': ('shoesnovelty_mr1_000', 'c98c58'),
    'caps': ('hatcapcasual_mr1_001', '44699f'), 'army-caps': ('hatcaparmy_mr1_000', '757b55'), 'beanies': ('hatbeanie_mr1_005', 'c25b3c'), 'bucket-hats': ('hatbucket_mr1_005', 'd8c49a'),
    'visors': ('hatvisor_fr1_002', 'e6e2dc'), 'cowboy-hats': ('hatcowboy_mr1_003', 'b08955'), 'fedoras': ('hatfedora_mr1_005', '86715e'), 'flat-caps': ('hatflatcap_mr1_000', '8b7f70'),
    'sun-hats': ('hatsun_fr1_000', 'e0c68f'), 'uniform-hats': ('hatuniform_mr1_000', '5a6c91'), 'bandanas': ('bandanaheadband_fr1_000', 'bd3d3d'),
    'motorcycle-helmets': ('helmetmotor_mr1_000', 'c94134'), 'bike-helmets': ('helmetcycle_mr1_001', '4fa06f'), 'tactical-helmets': ('helmettactical_mr1_000', '777b5e'),
    'hard-hats': ('helmetsafety_mr1_000', 'e5b62f'), 'hair-bands': ('hairaccsband_fr1_001', 'c9476a'), 'novelty-hats': ('hatnovelty_mr1_008', 'b08d64'),
    'balaclavas': ('wrapbalaclava_mr1_000', '6b6f80'), 'neck-gaiters': ('wrapneckgaiter_mr1_000', '6f8f6a'), 'face-bandanas': ('wrapbandana_mr1_000', 'b33a3a'),
    'face-masks': ('maskssurgical_mr1_000', '9fcbe2'), 'respirators': ('masksrespirator_mr1_000', '7d8579'), 'tactical-masks': ('maskstactical_mr1_004', '7a7b5e'),
    'diving-masks': ('masksdiving_mr1_000', '3e9bc0'), 'party-masks': ('masksnovelty_mr1_060', 'd9803f'), 'hoods': ('wraphood_mr1_000', '8a76a0'),
    'aviators': ('shadesaviators_mr1_005', 'd2aa55'), 'square-sunglasses': ('shadessquare_mr1_004', '686c7c'), 'rectangle-sunglasses': ('shadesrectangle_fr1_001', '96634f'),
    'round-sunglasses': ('shadesround_mr1_000', 'bd9058'), 'cat-eye-sunglasses': ('shadescateye_fr1_003', 'b5475a'), 'wrap-sunglasses': ('shadeswrap_mr1_001', '678caa'),
    'sports-sunglasses': ('shadessports_fr1_000', 'd9653a'), 'novelty-sunglasses': ('shadesnovelty_mr1_000', 'd86aa8'), 'eyeglasses': ('specsrectangle_mr1_002', 'b7bcc8'),
    'safety-glasses': ('specssafety_mr1_002', 'e0c34a'), 'goggles': ('gogglessports_mr1_000', 'd05a35'), 'casual-gloves': ('glovescasual_mr1_002', '936044'),
    'sports-gloves': ('glovessports_fr1_001', 'cf4a40'), 'tactical-gloves': ('glovestactical_mr1_001', '757a5e'), 'work-gloves': ('gloveswork_mr1_001', 'c89a50'),
    'medical-gloves': ('glovesdisposable_mr1_000', '8fc3e0'), 'hand-wraps': ('gloveswrap_mr1_000', 'e4ded0'), 'novelty-gloves': ('glovesnovelty_mr1_000', 'c98c58'),
    'chains': ('necklacechain_fr1_004', 'dcb45c'), 'pendants': ('necklacependant_mr1_069', 'dcb45c'), 'chokers': ('necklacechoker_fr1_001', '9b9fb0'),
    'beaded-necklaces': ('necklacebead_fr1_005', 'c0694f'), 'layered-necklaces': ('necklacemulti_mr1_000', 'dcb45c'), 'statement-necklaces': ('necklaceriviere_fr1_000', 'dcb45c'),
    'body-chains': ('bodychainsjeweled_fr1_000', 'dcb45c'), 'ties': ('neckweartie_fr1_000', 'b03645'), 'smartwatches': ('watchsmart_fr1_000', 'a9adb8'),
    'sports-watches': ('watchsports_fr1_001', '8d95a5'), 'casual-watches': ('watchcasual_fr1_001', 'c7a27a'), 'dress-watches': ('watchdress_mr1_001', 'dcb45c'),
    'blanc-giroux': ('watchblancgiroux_mr1_001', 'd9dbe0'), 'crowex': ('watchcrowex_fr1_002', 'dcb45c'), 'medici': ('watchmedici_fr1_000', 'a5835c'),
    'novak': ('watchnovak_fr1_000', 'cfd2d8'), 'bangles': ('braceletbangle_fr1_000', 'dcb45c'), 'chain-bracelets': ('braceletchain_fr1_005', 'dcb45c'),
    'beaded-bracelets': ('braceletbeaded_fr1_000', '8f6c50'), 'diamond-bracelets': ('braceletdiamond_fr1_001', 'dfe3ea'), 'wristbands': ('braceletdisposable_fr1_000', '4fa7c4'),
    'anklets': ('ankletschain_fr1_000', 'dcb45c'), 'rings': ('ringsassort_fr1_001', 'dcb45c'), 'signet-rings': ('ringssignet_fr1_009', 'dcb45c'),
    'iced-rings': ('ringsice_fr1_002', 'dfe3ea'), 'stud-earrings': ('piercingsstud_fr1_011', 'dfe3ea'), 'hoop-earrings': ('piercingshoop_fr1_009', 'dcb45c'),
    'drop-earrings': ('piercingsdangle_mr1_002', 'dcb45c'), 'earring-sets': ('piercingsmulti_fr1_020', 'dcb45c'), 'face-piercings': ('piercingshoop_fr1_014', 'dfe3ea'),
    'ear-piercings': ('piercinginvupearrtbar_mr1_000', 'dfe3ea'), 'bras': ('brasports_fr1_000', '8393bb'), 'bikini-tops': ('brabikini_fr1_002', 'e0687a'),
    'underwear': ('undiesboxers_fr1_000', '7f90b8'), 'swim-bottoms': ('undiesswimming_fr1_004', '3f9aa3'), 'swimsuits': ('swimsuitsport_fr1_005', '3a78ad'),
    'animal-costumes': ('costumeanimal_mr1_000', 'b98d5c'), 'costume-parts': ('schornsdemon_mr1_000', 'a78a6b'),
}
# drawn only for their kind's picture: garments the 3D list has and the table of other characters' clothes hasn't
EXTRA = ('tshirtcrewneck_mr1_005_regular_cc_un_short_full', 'jacketcardigan_fr1_000_regular_o_hl_long_full', 'shirtcuban_mr1_002_regular_c_oc_un_short_full', 'dresscocktail_fr1_001_slim_mid_full',
         'shortscargo_mr1_001_regular_mw_long_full', 'shortssports_mr1_000_loose_lw_long_full', 'shortschinos_mr1_003_regular_mw_mid_full', 'shortsswim_mr1_000_regular_mw_mid_full',
         'jacketbiker_mr1_002_regular_c_hl_long_full', 'piercingshoop_fr1_014_nose_c_ws00_full')
ALIAS = {'tshirtoffshoulder', 'tshirtvneck', 'tshirtscrubs', 'basetopscrew', 'basetopssports', 'basebottomssports', 'fullbodyflightsuit', 'fullbodybodysuit', 'fullbodyboilersuit', 'shirtcuban',
         'coatmedical', 'coatturnout', 'dresshospital', 'dressnightgown', 'dresssun', 'dressmini', 'shortsboard', 'shortscargo', 'shortssports', 'shortsswim', 'hoodiezip', 'ringsassorted', 'jacketbaseball'}
# the same garment for both bodies, where one of the two shapes is plain and the other has the relief
SAME = {'badgepolicegeneric_mr1_002': 'badgepolicegeneric_fr1_002', 'badgepolicegeneric_mr1_003': 'badgepolicegeneric_fr1_003',
        'badgepoliceofficer_mr1_003': 'badgepoliceofficer_fr1_003', 'badgehighwaypatrolsheriff_fr1_000': 'badgehighwaypatrolsheriff_mr1_000'}


def stem(model):
    s = G.split(model)
    return f'{s[0]}_{s[1]}_{s[2]}'


def pictures(folder, rows):
    """The sheets: every garment's drawing once, in the order of the kinds. Returns (sheets, same)."""
    import numpy as np
    from PIL import Image
    order = {k[0]: i for i, k in enumerate(G.KINDS)}
    models = sorted({m for _w, m, *_ in rows if (Path(folder) / f'{m}.png').is_file()}, key=lambda m: (order[G.kind_of(G.split(m)[0])], G.split(m)[0], G.split(m)[2], G.split(m)[1], m))

    def small(m):
        a = np.asarray(Image.open(Path(folder) / f'{m}.png').convert('RGBA').resize((64, 64), Image.LANCZOS), dtype=np.float32) / 255
        return a[..., 0], a[..., 3]

    def detail(m):
        a = np.asarray(Image.open(Path(folder) / f'{m}.png').convert('RGBA'), dtype=np.float32) / 255
        y, k = a[..., 0], a[..., 3] > .9
        d = np.abs(4 * y[1:-1, 1:-1] - y[:-2, 1:-1] - y[2:, 1:-1] - y[1:-1, :-2] - y[1:-1, 2:])
        k = k[1:-1, 1:-1] & k[:-2, 1:-1] & k[2:, 1:-1] & k[1:-1, :-2] & k[1:-1, 2:]
        return float(d[k].mean()) if k.any() else 0.0

    by = collections.defaultdict(list)
    for m in models:
        s = G.split(m)
        by[('cs_' if m.startswith('cs_') else '') + s[0] + s[2]].append(m)
    same, eye = {}, {stem(m): m for m in models}
    for ms in by.values():
        a = [m for m in ms if G.split(m)[1] == 'fr1'][:1] + [m for m in ms if G.split(m)[1] == 'mr1'][:1]
        if len(a) < 2:
            continue
        hand = next((m for m in a if stem(m) in SAME and SAME[stem(m)] in eye), None)
        if hand:
            same[hand] = eye[SAME[stem(hand)]]
            continue
        (y1, a1), (y2, a2) = small(a[0]), small(a[1])
        k = (a1 > .5) & (a2 > .5)
        iou = k.sum() / max(1, ((a1 > .5) | (a2 > .5)).sum())
        if iou > .93 and float(np.abs(y1[k] - y2[k]).mean()) < .09:
            keep, drop = (a[0], a[1]) if detail(a[0]) >= detail(a[1]) else (a[1], a[0])
            same[drop] = keep
    kept = [m for m in models if m not in same] + [m for m in EXTRA if m not in models]
    sheets = [kept[i:i + A_SHEET] for i in range(0, len(kept), A_SHEET)]
    ART.mkdir(parents=True, exist_ok=True)
    for f in ART.glob('*.webp'):
        f.unlink()
    for n, ms in enumerate(sheets):
        w = Image.new('RGBA', (CELLS * CELL, -(-len(ms) // CELLS) * CELL), (150, 150, 150, 0))
        for i, m in enumerate(ms):
            im = Image.open(Path(folder) / f'{m}.png').convert('RGBA')
            box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox() or (0, 0, *im.size)
            side = max(box[2] - box[0], box[3] - box[1]) * 1.06                # every garment as big as its place allows
            cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
            im = im.transform((CELL, CELL), Image.AFFINE, (side / CELL, 0, cx - side / 2, 0, side / CELL, cy - side / 2), Image.BICUBIC) if side < CELL else \
                im.crop(tuple(round(v) for v in (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2))).resize((CELL, CELL), Image.LANCZOS)
            arr = np.asarray(im).copy()
            arr[arr[..., 3] < 3] = (150, 150, 150, 0)
            w.paste(Image.fromarray(arr), (i % CELLS * CELL, i // CELLS * CELL))
        w.save(ART / f'{n}.webp', quality=74, alpha_quality=70, method=6)
    return sheets, same


def no_data(man, got):
    """The list's pieces that nobody can put on in a save yet: not from a shop, and their drawing data isn't known."""
    import charlooks
    import wearoutfit
    kind = {i: t for t, ns in got.items() if t != '-' and G.group_of(G.kind_of(t)) != 'hair' for v in ns.values() for i in v.split()}   # (hair: Barber & salon)
    who = [k.split(':') for k in man['garments_by_item']]
    return ' '.join(sorted({i for w, i in who if w in ('lucia', 'jason') and i in kind and not charlooks.slot_wearable(w, i) and wearoutfit.entry(i) is None}))


def main(args):
    names = json.loads(NAMES.read_text('utf-8'))
    was = json.loads(OUT.read_text('utf-8')) if OUT.is_file() else {}
    rows = table()
    still = was.get('still', '')
    if args[0] == '-':
        got = was.get('pieces', {})
    else:
        man = json.loads(Path(args[0]).read_text('utf-8'))
        got = {t: {n: ' '.join(sorted(v)) for n, v in sorted(ns.items())} for t, ns in sorted(pieces(man, names).items())}
        still = no_data(man, got)
        done = plain_names(man, names, got)
        if done:
            NAMES.write_text(json.dumps(names, ensure_ascii=False, separators=(',', ':'), sort_keys=True), 'utf-8')
            print(done, 'plain names in', NAMES.name)
    sheets, same = pictures(args[1], rows) if len(args) > 1 else (was.get('sheets', []), was.get('same', {}))
    at = {k[0]: i for i, k in enumerate(G.KINDS)}
    cover, eye = covers(rows), {}
    for m in [m for _w, m, *_ in rows] + list(EXTRA):
        eye.setdefault(stem(m), m)
    tint = {}
    for _w, m, _n, _k, ps in rows:
        tint.setdefault(m, [p[2] for p in ps if len(p) > 2 and re.fullmatch('[0-9a-f]{6}', p[2])])

    def shown(kind):
        c = cover.get(kind)
        if isinstance(c, tuple):
            return [eye[c[0]], c[1]]
        if not c:
            return None
        lum = lambda h: sum(int(h[i:i + 2], 16) * k for i, k in ((0, .3), (2, .59), (4, .11))) / 255  # noqa: E731
        sat = lambda h: (max(int(h[i:i + 2], 16) for i in (0, 2, 4)) - min(int(h[i:i + 2], 16) for i in (0, 2, 4))) / 255  # noqa: E731
        ok = [h for h in tint.get(c, []) if .3 < lum(h) < .8]
        return [c, max(ok, key=lambda h: min(sat(h), .5) - abs(lum(h) - .55)) if ok else 'b9b4ad']

    doc = {'format': 'vice-versa-kinds/1', 'cell': CELL, 'across': CELLS,
           'groups': [list(g) for g in G.GROUPS],
           'kinds': [[k[0], k[1], k[2], k[3], shown(k[0])] for k in G.KINDS],
           'types': {b: at[k[0]] for k in G.KINDS for b in k[4].split()},
           'nouns': {**G.NOUN, **G.NAMES}, 'skip': list(G.SKIP), 'same': same, 'sheets': sheets, 'pieces': got, 'still': still}
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf-8')
    print(f'{sum(len(v.split()) for ns in got.values() for v in ns.values())} pieces of the 3D list, {len(rows)} garments, {sum(map(len, sheets))} pictures on {len(sheets)} sheets, {len(same)} shared')


if __name__ == '__main__':
    main(sys.argv[1:])

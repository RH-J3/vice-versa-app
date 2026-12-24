# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The barber's hairstyles that are a set: a cut with its clip, its pin, its band or its scarf.

  Of the 96 styles the barber sells Lucia, 23 are sets (GROOMSET_... in the game's item names, every other style is a
  GROOM_...). A set can be bought and not be worn: of the game's 19,828 wearable pieces every GROOM_ hairstyle is one,
  and no set is. Written into a look as it is, a set leaves her without hair. The game writes the pieces of the set: a
  save it wrote holds 'Clasped Bun & Wavy Bangs' 4c3b26b0 in the inventory and 302a68d6 in her looks. Until now the
  Barber wrote the set, and refused a save that holds one (barber_no_hair: 302a68d6 was no hairstyle it knew).

WHICH PIECES
  The number of an item is the joaat hash of its name (all 1,452 cosmetics of the public item table), so a piece that no
  table names can be found by the name it must have:
    4c3b26b0  GROOMSET_S01_HAIRBUN_FR1_019_WAVY_L07_000_001
    302a68d6  GROOM_S01_HAIRBUN_FR1_019_WAVY_L07_050
  * a clip or a pin is part of the cut: the family's first set is cut _050, its second _051;
  * a band or a scarf is a piece of its own beside the plain cut _000: GARMENT_S01_HAIRACCSBAND_FR1_001 (a wide band),
    GARMENT_S01_BANDANAHEADBAND_FR1_008 (a narrow one) and _010 (a scarf round a top knot). Each comes in as many prints
    (_001 to _003) as there are sets that wear it, taken in the same order;
  * GARMENT_S01_BANDANAHEADBAND_FR1_007, a scarf with a bow, has seven prints for six sets, so which is whose isn't known
    (BOWS). Those six can't be picked, and a save that holds one is read all the same.
  Every one of these numbers is in the game's list of wearable pieces. 302a68d6 is the only one seen in a save the game
  wrote; nothing here is tested on a console.

Item names: gta6-runtime-hashes; wearable pieces: VicePeds (CREDITS.md)."""

# {the set: (its cut, its band or scarf)}
SETS = {
    '27cb6724': ('cb7bab03', None),                        # Floral Bun & Wavy Framing
    'dd5b5249': ('b6d181af', None),                        # High Pinned Bun & Wavy Framing
    '4c3b26b0': ('302a68d6', None),                        # Clasped Bun & Wavy Bangs
    'd5dc5561': ('61ee1141', None),                        # Wavy Side Part & Gold Pin
    'df486839': ('77b53ccf', None),                        # Wavy Side Part & Black Pin
    'f83d3604': ('91ba6dbb', None),                        # Straight Side Ponytail & Pin
    'e69792b9': ('5ae90019', None),                        # Straight Side Ponytail & Clip
    '254bc70b': ('0060fe0e', None),                        # High Bun & MyMy Clip
    '88eb8e49': ('7605d5ae', 'd6377845'),                  # Adorn Print
    '08fe0e70': ('7605d5ae', 'c7f0dbb8'),                  # Leopard Print
    '33c163f6': ('7605d5ae', '42a6d0f6'),                  # Black Paisley
    '3bfaceda': ('140a2f46', '79a1407d'),                  # Cedar
    '29bd2a5f': ('140a2f46', 'b807bd4d'),                  # Taupe
    'a67523e5': ('140a2f46', '391c3f74'),                  # Black
    '866e9471': ('0ed3b80b', '65e02187'),                  # Sage Paisley
    '96d13416': ('0ed3b80b', 'd272faa7'),                  # Blue Dotty
    '8513909b': ('0ed3b80b', 'a0b09723')}                  # Cream Paisley
# {a set whose scarf isn't known: its cut}
BOWS = {
    '947d308e': '0ed3b80b',                                # Cream Paisley
    'cd6ea270': '0ed3b80b',                                # Cherry Hearts
    'c03607ff': '0ed3b80b',                                # Leopard Print
    '41dd638c': 'bd0ee48c',                                # Adorn Print
    '304fc071': 'bd0ee48c',                                # Leopard Print
    '1e259c1d': 'bd0ee48c'}                                # Black Paisley
BOW_SCARVES = 'eb211a15 fe12bff8 07cdd36e 1a77f8c2 a1e107a2 b4172c0e be5c4098'.split()

CUT = {**{i: cut for i, (cut, _) in SETS.items()}, **BOWS}                      # {every set: the cut in it}
CUTS = {cut: i for i, (cut, band) in SETS.items() if not band}                  # {a cut only a set has: the set}
BANDS = frozenset([band for _, band in SETS.values() if band] + BOW_SCARVES)    # every band and scarf of a set
# What is sold under the name of its print alone: the cut it belongs to
FAMILY = {'7605d5ae': 'Top Knot & Scarf', '140a2f46': 'Straight Lob & Wide Headband', '0ed3b80b': 'High Twin Buns & Headband',
          'bd0ee48c': 'Dutch Braids & Scarf'}
# {a set without a 3D file or picture of its own: the plain cut that has them}
MODEL = {'dd5b5249': '75e3010b', 'd5dc5561': 'b213371a', 'df486839': 'b213371a'}


def label(item, name):
    """The name a set is shown under: with its cut where the barber's name is only the print ('Taupe')."""
    family = FAMILY.get(CUT.get(item))
    return '%s: %s' % (family, name) if family else name


def worn(cut, others, row=None):
    """The set a look wears, or None: by its cut and the other pieces of the look, and by the hairstyle the inventory
    holds (row) before anything else."""
    if CUT.get(row) == cut:
        return row
    if cut in CUTS:
        return CUTS[cut]
    return next((i for i, (c, band) in SETS.items() if c == cut and band in others), None)


def same(item, kits):
    """Whether a hairstyle of the inventory is what these look pieces show: the style itself, or the cut of the set."""
    return item in kits or CUT.get(item) in kits

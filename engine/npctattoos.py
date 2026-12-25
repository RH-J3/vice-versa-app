# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Every tattoo the game's other people wear, by character, for NPC swap's "Tattoos from other characters" list.

Nothing new is written here: the page puts a picked tattoo into Custom hash (part 'overlay', charlookshash.py), which
writes it with the game's own drawing data. Before this list a player had to know and paste each hash.

The tattoos are the kits of role 'decal' (charlooks.ROLES); who wears them comes from the looks (charlooksnpc.LOOKS),
and for a character with no generated look (Mandy, Vicki, Castro ...) from the kit's own name. Only a tattoo made for
the body it is offered on, with drawing data here, is listed. None has a name in the game's files, so a tattoo is told
by where it goes on the body, and "place not known" is said where nobody has read the category yet (22 of 194).
"""
import re

import charlooks as L
import charlooksnpc as N
import charlookshash as H

# The place of a tattoo whose drawing data has an empty category: the category the game's kit list has for it
# (gta6-runtime-hashes, data/item_links/ped_kits.tsv; CREDITS.md). Kit -> category.
CATEGORY = {
    '12d66fe7': '9ab1c4de', '40d88de0': 'f3a56b84', '426608a1': '089b9d09', '55afd512': '1f1e163b',
    '56ce7d69': '2e3ff261', '91dce3aa': '68a2bd50', 'aefc5967': 'eb4099ee', 'b49fea8a': '7fea21f5',
    'd160f00b': '089b9d09', 'e7d0df89': '2e3ff261', 'e8abe534': '7fea21f5', 'e94705ce': '766ef65a',
    'fa97b284': '312fa0f1',
}
# The place names of categories charlookshash.WHERE_LABELS doesn't have, from the list in nosee-ink by NoseeMods
# (source/plugin/dovme_kategorileri.h, GPL-3.0; CREDITS.md). Category -> where it goes.
PLACES = {
    '0c401bc2': 'Lower Back', '1509eaff': 'Left Hand', '1f1e163b': 'Belly (left)', '2efc9cdc': 'Upper Back (left)',
    '399fb475': 'Neck (right)', '413da039': 'Left Calf', '44eb5200': 'Neck (left)', '7054a1bb': 'Upper Back (right)',
    '822a4d8c': 'Left Shoulder', '97d58b97': 'Left Wrist', 'b249c93b': 'Right Shoulder', 'b28d1f1a': 'Right Hand',
    'b3024c9f': 'Right Wrist', 'cdd20c03': 'Torso', 'd24982fd': 'Back of Neck', 'e85f0996': 'Back (right)',
    'eb4099ee': 'Head', 'f1ba7686': 'Neck', 'fde1c3b3': 'Belly (right)',
}
_CACHE = {}


def place(kit):
    """(category, where it goes on the body or None) of a tattoo."""
    cat = CATEGORY.get(kit) or (H.where_of(kit) or {}).get('category') or ''
    if cat == '00000000':
        cat = ''
    label = H.WHERE_LABELS.get(cat, '')
    return cat, re.sub(r'\s*#\d+$', '', label[len('Tattoo, '):]) if label.startswith('Tattoo, ') else PLACES.get(cat)


def _wearers():
    """{kit: [(name, model)]}: who wears each tattoo."""
    out = {}
    for look in N.LOOKS:
        for kit in ' '.join(str(x) for x in look[6:]).split():
            kit = kit.partition('.')[0]
            who = (look[4], look[1])
            if L.ROLES.get(kit) == 'decal' and who not in out.setdefault(kit, []):
                out[kit].append(who)
    for kit, role in L.ROLES.items():
        if role == 'decal' and not out.get(kit):
            name = next((n for n in (H.name_of(w, kit) for w in ('jason', 'lucia')) if n), '')
            if name.endswith(': decal'):
                out[kit] = [(name[:-len(': decal')], '')]
    return {k: v for k, v in out.items() if v}


def read():
    """{'lucia': [character], 'jason': [character]}, a character {'name', 'model', 'tattoos': [{'hash', 'cat', 'place'}]},
    by name; its tattoos with a known place first."""
    if _CACHE:
        return _CACHE
    got = {}
    for who in ('lucia', 'jason'):
        by = {}
        for kit, wearers in _wearers().items():
            if H.verdict(who, 'overlay', kit)[0] != 'ok' or kit not in L.CUSTOM_CACHE:
                continue
            cat, where = place(kit)
            for name, model in wearers:
                c = by.setdefault(name, {'name': name, 'model': model, 'tattoos': []})
                c['model'] = c['model'] or model
                c['tattoos'].append({'hash': kit, 'cat': cat, 'place': where})
        for c in by.values():
            c['tattoos'].sort(key=lambda t: (t['place'] is None, t['place'] or '', t['hash']))
        got[who] = sorted(by.values(), key=lambda c: c['name'].lower())
    _CACHE.update(got)
    return _CACHE

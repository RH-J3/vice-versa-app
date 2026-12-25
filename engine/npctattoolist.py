# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Every tattoo in this app's drawing data that no parlour sells, by its place on the body, for NPC swap's "Tattoos from
other characters". npctattoos.py has the few whose wearer is known; this is the whole list.

Nothing new is written here either: a picked tattoo goes through Custom hash (part 'overlay', charlookshash.py).

WHAT COUNTS: a kit that carries the game's own tag for a tattoo (43d760cb under bc242c1e; make-up has another tag) and
that Custom hash takes for that body (verdict 'ok').

ONE DESIGN, SEVERAL KITS: kits with the same decoration (d9f1087b) at the same place are one design. The others of a
design differ from its first kit by one number from 0 to 254 (under 0a3d7e4e, one for each decoration). What the number
does is not proven. The names of the kits say nothing and nobody has tried them on a console, so the page shows the
number as it is. Kits with a 0 are left out: if the number is how strong the ink is, nothing would be seen.

The game has no names for these tattoos, so one is called by its place and a number ("Left Arm 12"). The number is the
same for both characters. It follows the hashes, so it stays the same as long as the drawing data does.
"""
import json

import charlooks as L
import charlookshash as H
import npctattoos as T

_TAG, _TATTOO, _DESIGN = '0xbc242c1e', '0x43d760cb', '0xd9f1087b'
_CACHE = {}


def _pairs(pairs):
    """An object as a dict, but every value of a name the game repeats is kept (under '*')."""
    d = dict(pairs)
    if len(d) != len(pairs):
        d['*'] = pairs
    return d


def _tags(j):
    """{tag: [value, ...]} of a kit's drawing data."""
    out = {}
    for t in j.get('$0x12f85293') or []:
        out[t.get('$key')] = [v.get('$data') for k, v in t.get('*', t.items()) if k == '$0x063fa3f2']
    return out


def _read(kit):
    """(decorations, numbers) of a tattoo, or None when the kit is no tattoo."""
    e = L.CUSTOM_CACHE[kit]
    j = json.loads(e.decode() if isinstance(e, (bytes, bytearray)) else e, object_pairs_hook=_pairs)
    tags = _tags(j)
    if _TATTOO not in tags.get(_TAG, ()) or not tags.get(_DESIGN):
        return None
    return tuple(tags[_DESIGN]), tuple(n for x in j.get('$0x9a289423') or [] for n in x.get('$data') or [])


def tagged():
    """{kit: (decorations, numbers)}: every tattoo of the drawing data."""
    if 'all' not in _CACHE:
        got = {}
        for kit, e in L.CUSTOM_CACHE.items():
            if (_TATTOO.encode() if isinstance(e, (bytes, bytearray)) else _TATTOO) in e:
                r = _read(kit)
                if r:
                    got[kit] = r
        _CACHE['all'] = got
    return _CACHE['all']


def _places():
    from npctattooplaces import BY_CATEGORY
    return {s[i:i + 8]: cat for cat, s in BY_CATEGORY.items() for i in range(0, len(s), 8)}


def read():
    """{'places': [name, ...], 'lucia': [design, ...], 'jason': [...]}. A design is {'hash', 'at': the number of its place
    or -1 (nobody has named that place), 'cat', 'n': its number there, 'more': [[number, hash], ...], 'who': [name, ...]}."""
    if 'read' in _CACHE:
        return _CACHE['read']
    placed, worn, groups = _places(), T._wearers(), {}
    for kit, (design, numbers) in tagged().items():
        ok = [w for w in L.WHO if H.verdict(w, 'overlay', kit)[0] == 'ok']
        if not ok:
            continue
        cat, name = T.place(kit)
        if not cat:
            cat = placed.get(kit, '')
            label = H.WHERE_LABELS.get(cat, '')
            name = label[len('Tattoo, '):].partition(' #')[0] if label.startswith('Tattoo, ') else T.PLACES.get(cat)
        groups.setdefault((name or '', '' if name else cat, design), []).append((kit, numbers, ok, cat))
    names = sorted({g[0] for g in groups if g[0]})
    out, count = {'places': names, 'lucia': [], 'jason': []}, {}
    for (name, _, _), kits in sorted(groups.items(), key=lambda x: (x[0][0] == '', x[0][0], min((bool(k[1]), k[0]) for k in x[1]))):
        n = count[name] = count.get(name, 0) + 1
        who = sorted({w[0] for k in kits for w in worn.get(k[0], ())})
        for body in L.WHO:
            mine = sorted((k for k in kits if body in k[2] and not (k[1] and max(k[1]) == 0)), key=lambda k: (bool(k[1]), [-x for x in k[1]], k[0]))
            if not mine:
                continue
            more = {}
            for k in mine[1:]:
                if k[1] and k[1] != mine[0][1]:
                    more.setdefault(' / '.join(map(str, k[1])), k[0])
            out[body].append({'hash': mine[0][0], 'at': names.index(name) if name else -1, 'cat': mine[0][3], 'n': n,
                              'more': [[a, b] for a, b in more.items()], 'who': who})
    _CACHE['read'] = out
    return out

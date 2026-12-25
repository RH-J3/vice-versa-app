# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Scout: a read-only look at the save sections that aren't editable yet, with readable key names, so a real save can show
what they hold before anything is built on them. Nothing here writes. The page can copy the report.

Sections (names from the community GTA 6 hash database): SimpleVariables (clock, date, season and weather plan),
ScriptTemperament (time spent in each mood; the relationship itself is the World tab's), ScriptLaw (police),
ScriptFence, ScriptShops, ScriptCachedTimer (story steps that wait), ScriptInitialSpawn (last spot), ScriptOutfits and
ScriptAppearanceDirector (likely home of forced looks).
"""
import jsonedit as je
import money
import savebrowse

SECTIONS = [(0x765fb4e3, 'world', 'Clock, date and season (SimpleVariables)'),
            (0x930cf081, 'temper', 'Time in each mood (ScriptTemperament)'),
            (0x138c815f, 'law', 'Police (ScriptLaw)'),
            (0xdd2f5bec, 'fence', 'Fences (ScriptFence)'),
            (0x7459c1a4, 'shops', 'Shops (ScriptShops)'),
            (0x82d20a80, 'timers', 'Story waits (ScriptCachedTimer)'),
            (0xec2a7ce9, 'spawn', 'Last spot (ScriptInitialSpawn)'),
            (0xe20d2759, 'outfits', 'Story outfits (ScriptOutfits)'),
            (0x20c37cf5, 'appearance', 'Appearance director (ScriptAppearanceDirector)')]
MAX_LEAVES = 600
MAX_ARRAY = 24          # long arrays: the first ones and a count


def _walk(members, path, out, budget):
    """members: [(key, raw)] of the container at path. Each child is walked from its own bytes, so nothing is parsed
    again from the top of the section."""
    for k, raw in members:
        if len(out) >= budget:
            return
        p = list(path) + [k]
        kind = savebrowse._kind(raw)
        if kind in ('object', 'array'):
            kids = je.members(raw)
            if kind == 'array' and len(kids) > MAX_ARRAY:
                out.append({'path': p, 'label': _lab(p), 'kind': 'array', 'count': len(kids),
                            'first': [r.decode('utf-8', 'replace')[:40] for _, r in kids[:MAX_ARRAY]
                                      if savebrowse._kind(r) not in ('object', 'array')]})
                continue
            _walk(kids, p, out, budget)
        else:
            item = {'path': p, 'label': _lab(p), 'kind': kind, 'raw': raw.decode('utf-8', 'replace')[:120]}
            m = savebrowse._means(kind, raw)
            if m:
                item['means'] = m
            out.append(item)


def _lab(path):
    return ' / '.join(str(savebrowse.label(x)) if isinstance(x, str) else '[%d]' % x for x in path[2:]
                      if x not in ('$data', '$content')) or str(savebrowse.label(path[-1]))


def read(b):
    ents, secs, _, _, _ = money._load(b)
    out = []
    for h, sid, name in SECTIONS:
        try:
            txt = secs[money._sec(ents, h)]
        except Exception:
            out.append({'id': sid, 'section': '%08x' % h, 'name': name, 'missing': True})
            continue
        leaves = []
        try:
            _walk(je.members(txt), (), leaves, MAX_LEAVES)
        except Exception as e:                     # a layout this reader doesn't follow: say so, show nothing
            out.append({'id': sid, 'section': '%08x' % h, 'name': name, 'problem': type(e).__name__})
            continue
        out.append({'id': sid, 'section': '%08x' % h, 'name': name, 'size': len(txt), 'leaves': leaves,
                    'cut': len(leaves) >= MAX_LEAVES})
    return {'feature': 'extrasScout', 'sections': out}

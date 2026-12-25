# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Writes engine/npctattooplaces.py: the place on the body of the tattoos whose drawing data leaves it empty.

    python3 extras-tools/gen_npctattoos.py <gta6-runtime-hashes folder>

The game's kit list (gta6-runtime-hashes by shyncf-source, data/item_links/ped_kits.tsv; CREDITS.md) has a category for
most of them. Only tattoos of this app's own drawing data are looked up, and only what that list says is written down.
"""
import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
import charlookshash as H  # noqa: E402
import npctattoolist as N  # noqa: E402

HEAD = '''# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Where %d tattoos go whose drawing data leaves the place empty: the game's category -> the tattoos, 8 digits each.
Made by extras-tools/gen_npctattoos.py from the game's kit list (gta6-runtime-hashes, data/item_links/ped_kits.tsv; CREDITS.md)."""

BY_CATEGORY = {
'''


def main(folder):
    with open(Path(folder) / 'data' / 'item_links' / 'ped_kits.tsv', encoding='utf-8', newline='') as f:
        said = {r['hash'].lower(): (r['category_hash'] or '').lower() for r in csv.DictReader(f, delimiter='\t')}
    by = {}
    for kit in N.tagged():
        if (H.where_of(kit) or {}).get('category') in (None, '00000000') and said.get(kit, '') not in ('', '00000000'):
            by.setdefault(said[kit], []).append(kit)
    out = [HEAD % sum(map(len, by.values()))]
    for cat, kits in sorted(by.items()):
        s = ''.join(sorted(kits))
        out.append("    '%s': (\n%s\n    ),\n" % (cat, '\n'.join("        '%s'" % s[i:i + 104] for i in range(0, len(s), 104))))
    (ROOT / 'engine' / 'npctattooplaces.py').write_text(''.join(out) + '}\n', encoding='utf-8')
    print(sum(map(len, by.values())), 'tattoos in', len(by), 'categories')


if __name__ == '__main__':
    main(sys.argv[1])

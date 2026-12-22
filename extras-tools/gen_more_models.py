#!/usr/bin/env python3
# EXTRAS (Vice Versa only): build ui/extras-more/*.json, the lists of Vice Studio's "More models" shelf.
"""More models for Vice Studio: what the shelf lists, built from two public fan catalogues of GTA VI's 3D files.

  LeonidaPedia (leonidapedia.wiki/downloads/3d-models): its manifest zip (models.jsonl + animations.jsonl, built
    2026-12-04 from game build 1.0.2.1). It lists 139,508 GLB files and 38,244 exported animation clips.
  GTA VI Explorer (six.mics.dev, Mic Scripts): explorer/data/vehicles.json, for the few vehicles Save Garage has no
    model of.

Nothing is copied into Vice Versa: the lists hold names and paths. The engine (engine/extras_more.py) fetches a file
the first time someone picks it and keeps it on their computer. Neither site states a licence for these files; the
models themselves are Rockstar's, as are Save Garage's own.

  python3 extras-tools/gen_more_models.py <manifest dir with models.jsonl, animations.jsonl> <six vehicles.json> \
      <savegarage assets3d manifest.json>

Rows are short lists, so the files stay small: [label, path, bytes] (path on the source's media root; the picture is
the same path with renders/ and model.thumb.webp, see ui/studio-more.js)."""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'ui' / 'extras-more'

# the animation families listed as poses for people: no cutscene clips (cin: story spoilers) and no one-off mission acting
POSE_FAMILIES = {
    'ambient@scenarios': 'Scenarios (sit, lean, phone, drink...)',
    'gameplay@gestures': 'Gestures',
    'mega_male_generic@normal': 'Moves (man)',
    'mega_female_generic@normal': 'Moves (woman)',
    'mega_male_character@jason': 'Jason’s own moves',
    'mega_female_character@lucia': 'Lucia’s own moves',
    'scripted@businesses': 'Jobs and businesses',
    'gameplay@combat': 'Combat',
    'mega_gameplay@combat': 'Combat (more)',
    'gameplay@locomotion': 'Walk, run, crouch',
    'scripted@cameras': 'Phone camera and selfies',
    'scripted@mini_game': 'Mini games',
    'gameplay@interaction_prop': 'Using things',
    'gameplay@shared': 'Shared',
}
WHO = {'player_story000_00': 'lucia', 'player_story000_01': 'jason'}
GENDER = {'f': 'woman', 'm': 'man'}
AGE = {'y': 'young', 'm': '', 'o': 'older', 'x': ''}
ANIMAL_KIND = {'crm': 'mammal', 'crb': 'bird', 'crf': 'fish', 'crr': 'reptile', 'cra': 'amphibian', 'cri': 'insect', 'crs': 'sea life'}


def words(s):
    return re.sub(r'\s+', ' ', s.replace('_', ' ')).strip()


def cap(s):
    return s[:1].upper() + s[1:]


def animal_name(asset):
    m = re.match(r'(cr[a-z])_(.+?)_(m|f)_(\d+)$', asset)
    if not m:
        return cap(words(asset))
    return cap(words(m.group(2))) + (' ' + str(int(m.group(4)) + 1) if int(m.group(4)) else '')


def ped_name(asset):
    m = re.match(r'([as])_([fm])_([ymox])_(.+?)_(\d+)$', asset)
    if not m:
        return cap(words(re.sub(r'^(cs|csb|ig|hc|player)_', '', asset)))
    bits = [cap(words(m.group(4)))] + [x for x in (GENDER.get(m.group(2)), AGE.get(m.group(3))) if x]
    return bits[0] + ' (' + ', '.join(bits[1:]) + ')' if len(bits) > 1 else bits[0]


def pose_name(anim):
    d, _, clip = anim.partition('/')
    parts = [p for p in d.split('@')[2:] if p not in ('base', 'average', 'normal', 'generic')]
    name = ' '.join(words(p) for p in parts) or words(d)
    if clip and clip not in ('base', 'idle') and clip not in parts:
        name += ' · ' + words(clip)
    return cap(name)


def main(man, six_vehicles, sg_manifest):
    rows = [json.loads(line) for line in open(Path(man) / 'models.jsonl', encoding='utf-8')]
    groups = {}

    def add(key, title, note, kind, items, src='lp'):
        items = sorted({tuple(x) for x in items}, key=lambda x: (x[0].lower(), x[1]))
        groups[key] = {'title': title, 'note': note, 'kind': kind, 'src': src, 'n': len(items)}
        (OUT / (key + '.json')).write_text(json.dumps([list(x) for x in items], ensure_ascii=False, separators=(',', ':')), 'utf-8')

    def strip(p):
        return p[len('models/'):] if p.startswith('models/') else p

    OUT.mkdir(parents=True, exist_ok=True)
    creatures = [(cap(words(r['asset'][3:])), strip(r['r2_glb']), r['bytes']) for r in rows
                 if r['model_kind'] == 'character' and r['page_kind'] == 'model_character' and r['asset'].startswith('sc_')]
    add('creatures', 'Creatures', 'The alien and the demons, as the game files have them.', 'person', creatures)
    story = [(ped_name(r['asset']) + (' · look ' + r['page_key'].rsplit('/', 1)[1] if '/' in r['page_key'] else ''), strip(r['r2_glb']), r['bytes'])
             for r in rows if r['model_kind'] in ('character', 'ped') and r['page_kind'] in ('model_character',)
             and not r['asset'].startswith('sc_')]
    story += [(ped_name(r['asset']) + ' · look ' + r['page_key'].rsplit('/', 1)[1], strip(r['r2_glb']), r['bytes'])
              for r in rows if r['model_kind'] == 'ped' and r['page_kind'] == 'model_ped' and re.match(r'(cs|csb|ig|hc|player)_', r['asset'])]
    add('story', 'Story characters', 'The cast, Jason and Lucia included, in the looks the files hold. Some come without hair.', 'person', story)
    people = [(ped_name(r['asset']) + ' · look ' + r['page_key'].rsplit('/', 1)[1], strip(r['r2_glb']), r['bytes'])
              for r in rows if r['model_kind'] == 'ped' and r['page_kind'] == 'model_ped' and not re.match(r'(cs|csb|ig|hc|player)_', r['asset'])]
    add('people', 'People of Leonida', 'Street people in each outfit. Hair is missing on most of them.', 'person', people)
    animals = [(animal_name(r['asset']) + ' · look ' + r['page_key'].rsplit('/', 1)[1], strip(r['r2_glb']), r['bytes'])
               for r in rows if r['model_kind'] == 'animal_look' and r['page_kind'] == 'model_animal_look']
    add('animals', 'Animals', 'Every species in each of its looks: gators, dogs, birds, fish...', 'person', animals)

    # weapons are left out: both sites hold them as separate parts (frame, barrel, sight...), and GTA VI Explorer's
    # whole-gun files are untextured frames its page dresses at run time

    # vehicles Save Garage has no 3D model of (by model name and display name)
    sg = json.load(open(sg_manifest, encoding='utf-8'))['vehicles']
    have = set()
    for x in sg.values():
        for k in ('model', 'display_name'):
            if x.get(k):
                have.add(str(x[k]).lower())
    v = json.load(open(six_vehicles, encoding='utf-8'))['models']
    cars = [(x.get('displayName') or words(x['name']), x['glb'].split('?')[0], x['glbSize']) for x in v
            if x['name'].lower() not in have and (x.get('displayName') or '').lower() not in have]
    add('vehicles', 'Vehicles not in Save Garage', 'The few the editor has no 3D model of (tractor, airport carts...).', 'car', cars, 'six')

    # poses: clips made for Lucia's and Jason's skeleton, which every human model of the game shares; animals' own clips
    pose = defaultdict(list)
    creat = defaultdict(list)
    for line in open(Path(man) / 'animations.jsonl', encoding='utf-8'):
        a = json.loads(line)
        if not a.get('glb_r2'):
            continue
        p = strip(a['glb_r2'])
        if a['family'] in POSE_FAMILIES and a.get('plays_on') in WHO:
            pose[a['family']].append((pose_name(a['animation']) + ' (' + WHO[a['plays_on']].capitalize() + ')', p, round(a.get('duration_s') or 0, 2)))
        elif a['family'] == 'gameplay@creatures' and a.get('plays_on'):
            creat[a['plays_on']].append((pose_name(a['animation']), p, round(a.get('duration_s') or 0, 2)))
    for fam, items in pose.items():
        key = 'pose-' + re.sub(r'[^a-z0-9]+', '-', fam.lower()).strip('-')
        add(key, POSE_FAMILIES[fam], 'Plays on Jason, Lucia and every person of the game (one skeleton).', 'pose', items)
    (OUT / 'animal-poses.json').write_text(json.dumps({k: sorted(set(map(tuple, v))) for k, v in sorted(creat.items())},
                                                      ensure_ascii=False, separators=(',', ':')), 'utf-8')
    groups['animal-poses'] = {'title': 'Animal moves', 'note': 'Each species’ own clips.', 'kind': 'animal-pose', 'src': 'lp',
                              'n': sum(len(v) for v in creat.values())}
    index = {'format': 'vv-more-models/1', 'built': '2026-12-16',
             'sources': {'lp': {'name': 'LeonidaPedia', 'site': 'https://leonidapedia.wiki/downloads/3d-models', 'base': 'https://leonidapedia.wiki/media/',
                                'build': 'game 1.0.2.1, files built 2026-12-04'},
                         'six': {'name': 'GTA VI Explorer (Mic Scripts)', 'site': 'https://six.mics.dev/', 'base': 'https://six.mics.dev/explorer/',
                                 'build': 'game 1.0.2.1'}},
             'groups': groups}
    (OUT / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=1), 'utf-8')
    for k, g in groups.items():
        print(f"{k:32} {g['n']:6}  {g['title']}")


if __name__ == '__main__':
    main(*sys.argv[1:4])

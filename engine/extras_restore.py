# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Car restore: put a car back the way it was in an earlier download (Extras > Car restore; EXPERIMENTAL, untested on an
Xbox). Read only here: this module only compares and says what can go back.

Save Garage already keeps every Xbox download on this PC (xbox-cloud/downloads, extras_vault.kept_save reads one) and
can move one parked car from save to save as a shared car (vehicleshare.export, then the Garage's "shared" edit, which
gives the car fresh GUIDs, serial and SaveKey and reads it back after writing). Car restore joins the two:

  compare(old_b, cur_b) -> {'cars': [...], 'counts': {...}, 'freeSpots': n, 'room': n}
    every car of the earlier save, each with a status against the save open now:
      'same'     it is still here exactly as it was (words, rows, plate, preset, name): nothing to do
      'changed'  it is still here (same SaveKey, or the same model and plate) but different: 'restore' replaces the car
                 of today in its spot with the earlier build ('target': {'replace': spot id})
      'gone'     not in this save any more: 'restore' adds the earlier build to a free garage spot (the page picks one)
      'elsewhere' it is here but out in the game, impounded or in storage: it can't be compared or replaced; a copy can
                 still go to a free spot
      'cant'     the earlier save holds it in a way a share can't carry (a story car in a safehouse parking, an edition
                 car, a car out in the game then...): 'why' is vehicleshare's refusal code
    'car' is the shared car dict (vehicleshare's format) the page sends back in the Garage edit's "shared" list.
    'diff' says what differs for 'changed': the plate, parts added/removed since, rows.
    'drive': true when the car was on another drive then (garagedrive.py): a restore can't bring that back.

Nothing is written: the page puts the car in the Garage draft as a shared car, and Save and Send to Xbox write it with
all of Save Garage's own checks (experimental, as every shared car).
"""
import featurelib as fl
import garage as g
import vehicleshare as vs


def _export(b, key):
    try:
        return vs.export(b, key), None
    except fl.FeatureError as e:
        return None, str(e)


def _rows(car):
    # an import gives a car with a trunk and no trunk row the empty trunk row an add gets (vehicleshare.prepare,
    # POLICE TRUNKS), and a share never carries the trunk's cargo: the trunk row isn't a difference
    return [r for r in car['rows'] if int(r[1], 16) != g.S_TRUNK & 0xffffffff]


def _same(a, b):
    keys = ('model', 'preset', 'name', 'plate', 'words', 'spec')
    return all(a.get(k) == b.get(k) for k in keys) and _rows(a) == _rows(b)


def _diff(old, now):
    ow, nw = old['words'], now['words']
    so, sn = set(ow), set(nw)
    d = {'partsBack': [w for w in ow if w not in sn], 'partsOff': [w for w in nw if w not in so],
         'rows': sum(1 for r in _rows(old) if r not in _rows(now)) + sum(1 for r in _rows(now) if r not in _rows(old))}
    if old['plate'] != now['plate']:
        d['plate'] = {'then': old['plate'].rstrip('\x00'), 'now': now['plate'].rstrip('\x00')}
    if old['preset'] != now['preset']:
        d['preset'] = True
    if old['name'] != now['name']:
        d['name'] = True
    if old.get('spec') != now.get('spec'):
        d['spec'] = True
    if not d['partsBack'] and not d['partsOff'] and ow != nw:
        d['order'] = True                     # the same parts in another order
    return d


def compare(old_b, cur_b):
    old, cur = g.read(old_b), g.read(cur_b)
    if old.get('problem') or cur.get('problem'):
        raise fl.FeatureError('garage_layout')
    now = [v for v in cur.get('vehicles') or [] if v.get('key')]
    by_key = {v['key']: v for v in now}
    by_plate = {}
    for v in now:
        if v.get('plate'):
            by_plate.setdefault((v['model'], v['plate']), []).append(v)
    out, used = [], set()
    for v in old.get('vehicles') or []:
        row = {'key': v.get('key'), 'model': v['model'], 'label': v.get('standoutName') or v.get('label') or v['model'],
               'plate': v.get('plate'), 'appName': v.get('appName'), 'where': v.get('where'), 'spotThen': v.get('spotId')}
        if not v.get('key'):
            out.append(dict(row, status='cant', why='no_record'))
            continue
        e, why = _export(old_b, v['key'])
        if e is None:
            out.append(dict(row, status='cant', why=why))
            continue
        row['car'] = e['car']
        match = by_key.get(v['key'])
        if match is None and v.get('plate'):
            twins = [x for x in by_plate.get((v['model'], v['plate']), ()) if x['key'] not in used]
            match = twins[0] if len(twins) == 1 else None
        if match is None or match['key'] in used:
            out.append(dict(row, status='gone'))
            continue
        used.add(match['key'])
        row['keyNow'], row['spotNow'], row['whereNow'] = match['key'], match.get('spotId'), match.get('where')
        e2, why2 = _export(cur_b, match['key']) if match.get('where') == 'garage' else (None, 'share_not_parked')
        if e2 is None:
            out.append(dict(row, status='elsewhere', why=why2))
            continue
        if v.get('driveSet') != match.get('driveSet'):
            row['drive'] = True                     # a shared car never carries its drive (garagedrive.py): the page says so
        if _same(e['car'], e2['car']):
            out.append(dict(row, status='same'))
            continue
        out.append(dict(row, status='changed', diff=_diff(e['car'], e2['car']), target={'replace': match['spotId']}))
    order = {'changed': 0, 'gone': 1, 'elsewhere': 2, 'same': 3, 'cant': 4}
    out.sort(key=lambda r: (order[r['status']], r['label']))
    counts = {k: sum(1 for r in out if r['status'] == k) for k in order}
    free = [s['id'] for s in cur.get('spots') or [] if s.get('free') and not s.get('ambient') and not s.get('experimental')
            and not s.get('notInGame')]
    room = max(0, (cur.get('maxVehicles') or 40) - len(cur.get('vehicles') or []))
    return {'cars': out, 'counts': counts, 'freeSpots': free, 'room': room, 'experimental': True, 'tested': False}

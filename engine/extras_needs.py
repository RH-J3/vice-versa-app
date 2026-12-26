# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""No hunger, tiredness or fitness loss: one switch for Lucia and one for Jason (EXPERIMENTAL, the World tab).

WHERE IT IS
  ScriptCharacterPhysique 46f14889 keeps, beside each character's record (levels.py), a list of timers: $0x539625d9 is
  Lucia's, $0x2c2a78ac Jason's. An entry is {$0x84e05b57: a time on the game's clock in seconds, $0xdc34ebfa: which}:
    0 cardio is lost after this time        1 strength is lost after this time
    2 the next weight check                 3, 4 no training again before this time (strength, cardio)
    8 the last sleep: Tired 48 hours later  9 the last meal: Hungry 28 hours later
  A finished workout takes 1 or 0 out and puts 3 or 4 in; the game sets a normal one again once that has passed.

WHAT IT WRITES ({'lucia': True | False, 'jason': True | False}, either may be left out)
  True: 0, 1, 8 and 9 go AHEAD (ten years) past the clock, 3 and 4 come out, and a missing 0 or 1 is added at the end.
  False (switching it off): 8 and 9 go to the clock (just eaten and slept) and 0 and 1 to WINDOW hours after it, each
  only where it stands far ahead, so a part the game has started again by itself stays as it is.
  The weight check (2), the record, the other lists, the stats and every other section stay byte for byte.

WHAT ENDS IT, part by part: a meal sets 9 to the clock, a night's sleep sets 8 to it (a night at a safehouse can do it for
both characters), and a finished workout takes out 0 or 1. The rest stays. An energy drink or bar leaves it alone.

EVIDENCE
  The field map and the edit are theofficialrhett's (Save Garage's issue list, 25 Dec 2026), read out of the game's
  scripts, checked by them against 31 game-written saves and tried on one PS5 story save: the game kept every value at
  its next save, with no fitness loss, hunger or tiredness. Save Garage's owner found the map to fit all 182 decrypted
  saves they compared. Not tried on an Xbox, and not with this version's own write.

REFUSED (FeatureError, nothing written): needs_layout (a list isn't where or what this module expects: 8 and 9 once
  each, whole numbers, no unknown shape), bad_request, verify_failed.
"""
import json
import re

import featurelib as fl
import world

FEATURE = 'needs'
SEC = 0x46f14889                                     # ScriptCharacterPhysique
BASE = ('$0x24d043f2', fl.key(SEC), '$0x45a134ec')
TIMERS = {'lucia': '$0x539625d9', 'jason': '$0x2c2a78ac'}
NAME = {'lucia': 'Lucia', 'jason': 'Jason'}
K_TIME, K_TYPE = '$0x84e05b57', '$0xdc34ebfa'
CARDIO, STRENGTH, REST = 0, 1, (3, 4)                # fitness loss, and the wait after a workout
SLEEP, MEAL = 8, 9
HELD = {'hunger': (MEAL,), 'tired': (SLEEP,), 'fitness': (CARDIO, STRENGTH)}
HOUR = 3600
AHEAD = 315360000                                    # ten years of 365 days on the game's clock, as tried on the PS5
FAR = AHEAD // 10                                    # a time this far past the clock is one this switch wrote (a year)
WINDOW = 72 * HOUR                                   # the fitness window the game's own data holds most often
TIME_MAX = 2 ** 31 - 1 - FAR                         # room left for the hours the game adds itself
_INT = re.compile(rb'-?(?:0|[1-9][0-9]*)')


def clock(s):
    """The game's clock in seconds (ScriptInitialSpawn's LastTimeOfDay, world.py), or needs_layout."""
    try:
        s_, e_ = fl.walk(s.text(world.SPAWN), *world._spawn(), world.LAST_TIME)
        raw = s.text(world.SPAWN)[s_:e_]
    except (fl.FeatureError, fl.money.SaveError, KeyError, IndexError, ValueError) as e:
        raise fl.FeatureError('needs_layout', 'clock') from e
    if not _INT.fullmatch(raw) or not 0 < int(raw) <= TIME_MAX - AHEAD:
        raise fl.FeatureError('needs_layout', 'clock')
    return int(raw)


def timers(t, who):
    """((start, end) of the character's list, [{'type', 'time', 'raw': the entry's text, 'at': the time's span in it}]);
    needs_layout unless every entry is the two whole numbers and 8 and 9 are there once."""
    bad = fl.FeatureError('needs_layout', who)
    try:
        a, z = fl.walk(t, *BASE, TIMERS[who])
        if t[a:a + 1] != b'[':
            raise bad
        out = []
        for es, ee in fl.elements(t, a):
            raw = bytes(t[es:ee])
            m = {k: (vs, ve) for k, vs, ve in fl.members(raw, 0)} if raw[:1] == b'{' else {}
            if set(m) != {K_TIME, K_TYPE} or not all(_INT.fullmatch(raw[x:y]) for x, y in m.values()):
                raise bad
            out.append({'type': int(raw[slice(*m[K_TYPE])]), 'time': int(raw[slice(*m[K_TIME])]), 'raw': raw,
                        'at': m[K_TIME], 'kind': m[K_TYPE]})
    except fl.FeatureError as e:
        raise bad from e
    except (KeyError, IndexError, ValueError) as e:
        raise bad from e
    kinds = [x['type'] for x in out]
    if any(kinds.count(k) != 1 for k in (SLEEP, MEAL)) or any(kinds.count(k) > 1 for k in (CARDIO, STRENGTH)):
        raise bad
    if bytes(t[a:z]) != b'[' + b','.join(x['raw'] for x in out) + b']':      # compact, as the game writes it
        raise bad
    return (a, z), out


def held(now, rows):
    """{'hunger', 'tired', 'fitness'}: whether each part stands still. Fitness needs both its times far ahead."""
    at = {x['type']: x['time'] for x in rows}
    return {part: all(at.get(k, 0) > now + FAR for k in kinds) for part, kinds in HELD.items()}


def read(b):
    """{'characters': [{'key', 'name', 'problem', 'hunger', 'tired', 'fitness', 'on': all three, 'any': one or more}],
    'risk'}."""
    s, out = fl.Save(b), []
    try:
        t, now, problem = s.text(SEC), clock(s), None
    except (fl.FeatureError, fl.money.SaveError):
        problem = 'needs_layout'
    for who in TIMERS:
        c = {'key': who, 'name': NAME[who], 'problem': problem, 'on': False, 'any': False}
        if not problem:
            try:
                h = held(now, timers(t, who)[1])
                c.update(h, on=all(h.values()), any=any(h.values()))
            except fl.FeatureError as e:
                c['problem'] = str(e)
        out.append(c)
    return {'feature': FEATURE, 'characters': out, 'risk': 'experimental'}


def _entry(rows, kind, time):
    """An entry with that time and type, written the way the list's own entries are."""
    x = next(r for r in rows if r['type'] == SLEEP)
    raw = x['raw']
    for (a, z), v in sorted(((x['at'], time), (x['kind'], kind)), reverse=True):
        raw = raw[:a] + b'%d' % v + raw[z:]
    return raw


def plan(now, rows, on):
    """The list's entries (their text) after the switch goes on or off."""
    out = []
    for x in rows:
        k, to = x['type'], x['time']
        if on:
            if k in REST:
                continue
            if k in (CARDIO, STRENGTH, SLEEP, MEAL):
                to = to if to > now + FAR else now + AHEAD          # already held: left, so the same pick changes nothing
        elif x['time'] > now + FAR and k in (CARDIO, STRENGTH, SLEEP, MEAL):
            to = now + WINDOW if k in (CARDIO, STRENGTH) else now
        a, z = x['at']
        out.append(x['raw'] if to == x['time'] else x['raw'][:a] + b'%d' % to + x['raw'][z:])
    if on:
        have = {x['type'] for x in rows}
        out += [_entry(rows, k, now + AHEAD) for k in (CARDIO, STRENGTH) if k not in have]
    return out


def apply(b, choice):
    """choice: {'lucia': bool, 'jason': bool} -> (new bytes, log). Read back: the parsed section is the old one with
    exactly the planned lists, every other section is byte for byte the same, and the same choice again changes nothing."""
    if not isinstance(choice, dict) or not choice or set(choice) - set(TIMERS) or any(type(v) is not bool for v in choice.values()):
        raise fl.FeatureError('bad_request')
    s = fl.Save(b)
    try:
        t0 = s.text(SEC)
    except fl.money.SaveError as e:
        raise fl.FeatureError('needs_layout') from e
    now, t, log, want = clock(s), t0, [], {}
    for who, on in choice.items():
        (a, z), rows = timers(t, who)
        new = plan(now, rows, on)
        if new == [x['raw'] for x in rows]:
            continue
        was = held(now, rows)
        t = t[:a] + b'[' + b','.join(new) + b']' + t[z:]
        want[who] = [json.loads(x) for x in new]
        log.append({'what': 'world', 'feature': FEATURE, 'character': who, 'experimental': True,
                    'label': 'No hunger, tiredness or fitness loss (%s)' % NAME[who],
                    'from': 'on' if all(was.values()) else 'partly on' if any(was.values()) else 'off', 'to': 'on' if on else 'off'})
    if not log:
        return b, []
    exp = json.loads(t0)
    at = exp
    for k in BASE:
        at = at[k]
    for who, rows in want.items():
        at[TIMERS[who]] = rows
    if json.loads(t) != exp:
        raise fl.FeatureError('verify_failed')
    s.set_text(SEC, t)
    out = s.build()
    s0, s2 = fl.Save(b), fl.Save(out)
    mine = s0.index(SEC)
    if len(s0.secs) != len(s2.secs) or any(x != y for i, (x, y) in enumerate(zip(s0.secs, s2.secs)) if i != mine) or s2.text(SEC) != t:
        raise fl.FeatureError('verify_failed')
    for who, on in choice.items():
        rows = timers(t, who)[1]
        if plan(now, rows, on) != [x['raw'] for x in rows] or (all if on else any)(held(now, rows).values()) != on:
            raise fl.FeatureError('verify_failed')
    return out, log

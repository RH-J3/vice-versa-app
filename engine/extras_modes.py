# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Game modes: one tap sets a whole way to play (EXPERIMENTAL). Each step is an edit this app already has, one after
another on the same save; nothing here writes a place of its own, and no mode touches the story.

WHAT IT WRITES ({'experimental': True, 'mode': one of MODES})
  tough   Unstoppable: health 250 and full armour, the vest kept ready, health, stamina, melee and Focus bars at the
          top, strength, cardio and Focus levels at the top, a full Focus meter and skills 99
  broke   From nothing: $100 in each pocket and in the bank, no savings, the bars and levels of a new game, no body
          armour, health 50, half past nine at night
  rich    Living large: the bank and both pockets full, the best relationship the story allows now, the Professional
          profile for both, noon

A step a save can't take is left out and named in the log; a step that changes nothing says so in read(). The levels of
Jason stop at strength 3 (levels.py CHAR_MAX: 4 leaves his body stuck). The idea of modes made of an editor's own steps is
Astra XO's (JazzBuzz); the steps, numbers and code here are this app's own.

REFUSED (FeatureError, nothing written): bad_request, mode_nothing (not one step could be done).
"""
import featurelib as fl
import growth
import jsonedit
import levels
import money
import player
import world

FEATURE = 'modes'
WHO = ('lucia', 'jason')
CAN_FAIL = (money.SaveError, fl.FeatureError, world.WorldError, jsonedit.PathError, KeyError, IndexError, TypeError, ValueError)
BARS = ('healthmax', 'staminamax', 'meleestaminamax', 'specialabilitymax')
NEW_GAME = {'lucia': (65, 65, 75, 50), 'jason': (85, 60, 75, 55)}      # the bars game-written new games start with


def _money(to):
    """The step that sets the money kinds in `to`: a number, or 'max' for the most that place holds."""
    def step(b):
        ch = []
        for x in money.scan(b)['items']:
            v = to.get(x['kind'])
            v = x['max'] if v == 'max' else v
            if v is None or v == x['value'] or to[x['kind']] == 'max' and v < x['value']:      # 'max' never lowers
                continue
            ch.append({'inv': x['inv'], 'idx': x['idx'], 'value': x['value'], 'newValue': v})
        return money.patch(b, ch) if ch else (b, [])
    return step


def _bars(values):
    return lambda b: growth.apply(b, {w: dict(zip(BARS, values[w])) for w in WHO})


def _levels(top):
    return lambda b: levels.apply(b, {w: {a: levels.CHAR_MAX[w][a] if top else 0 for a in ('muscle', 'cardio', 'focus')} for w in WHO})


def _vest_ready(b):
    can = [c['key'] for c in player.read(b)['characters'] if c['vest']['state'] == 'can_add']
    return player.apply(b, {w: {'vest': True} for w in can}) if can else (b, [])


def _vest_off(b):
    can = [c['key'] for c in player.read(b)['characters'] if c['vest'].get('canRemove')]
    return player.apply(b, {w: {'removeVest': True} for w in can}) if can else (b, [])


def _relationship(b):
    r = player.read(b)['relationship']
    if r.get('problem') and not r.get('maxed'):
        raise fl.FeatureError(r['problem'])
    return (b, []) if r['maxed'] or r['value'] >= r['cap'] else player.apply(b, {'relationship': r['cap']})


def _professional(b):
    ch = {}
    for c in player.read(b)['characters']:
        if c['profile'] is None:
            raise fl.FeatureError(c['attributesProblem'] or 'layout_changed')
        if c['profileTier'] != 'professional':
            ch[c['key']] = {'profileForce': True} if c['profileHeld'] else {'profile': player.PROFILES[0][2]}
    return player.apply(b, ch) if ch else (b, [])


# mode: [(step id, what the page and the log call it, writer)]
MODES = {
    'tough': [('health', 'Health 250 and full armour', lambda b: world.apply(b, {'health': 250, 'armour': 'full'})),
              ('vest', 'Body armour kept ready', _vest_ready),
              ('bars', 'Health, stamina, melee and Focus bars at 100', _bars({w: (growth.MAX,) * 4 for w in WHO})),
              ('levels', 'Strength, cardio and Focus at the top level', _levels(True)),
              ('focus', 'Full Focus meter and skills at 99', lambda b: player.apply(b, {w: {'meter': 'full', 'skills': 99} for w in WHO}))],
    'broke': [('money', '$100 in each pocket and in the bank, no savings', _money({'bank': 100, 'cash': 100, 'savings': 0})),
              ('bars', 'The bars a new game starts with', _bars(NEW_GAME)),
              ('levels', 'Strength, cardio and Focus at the lowest level', _levels(False)),
              ('vest', 'No body armour', _vest_off),
              ('night', 'Health 50, half past nine at night', lambda b: world.apply(b, {'health': 50, 'time': {'hour': 21, 'minute': 30}}))],
    'rich': [('money', 'Bank and pockets full', _money({'bank': 'max', 'cash': 'max'})),
             ('love', 'The best relationship the story allows now', _relationship),
             ('profile', 'Professional profile for both', _professional),
             ('noon', 'Noon', lambda b: world.apply(b, {'time': {'hour': 12, 'minute': 0}}))],
}
PLACE = {'bank': 'BuckMe balance', 'cash': 'Pocket cash', 'savings': 'Family Savings'}      # money.py's log names the kind only
NAMES = {'tough': 'Unstoppable', 'broke': 'From nothing', 'rich': 'Living large'}


def _run(b, mode):
    """(bytes, [(id, what, 'done' | 'already' | 'cannot', that step's own log)])."""
    out = []
    for sid, what, fn in MODES[mode]:
        try:
            new, log = fn(b)
        except CAN_FAIL:
            out.append((sid, what, 'cannot', []))
            continue
        out.append((sid, what, 'done' if new != b else 'already', log))
        b = new
    return b, out


def read(b, mode):
    """What the mode would do to this save, tried on a copy: {'mode', 'steps': [{'id', 'what', 'state', 'changes'}], 'risk'}."""
    steps = _run(b, mode)[1]
    return {'feature': FEATURE, 'mode': mode, 'risk': 'experimental',
            'steps': [{'id': i, 'what': w, 'state': st, 'changes': [{'label': x.get('label') or PLACE[x['kind']], 'from': x['from'], 'to': x['to']}
                       for x in log if ('label' in x or x.get('kind') in PLACE) and 'from' in x and x['from'] != x.get('to')]}
                      for i, w, st, log in steps]}


def apply(b, choice):
    """-> (new bytes, log). The same choice again changes nothing."""
    if not isinstance(choice, dict) or set(choice) - {'experimental', 'mode'} or choice.get('experimental') is not True \
            or choice.get('mode') not in MODES:
        raise fl.FeatureError('bad_request')
    mode = choice['mode']
    out, steps = _run(b, mode)
    if all(st == 'cannot' for _i, _w, st, _l in steps):
        raise fl.FeatureError('mode_nothing')
    log = []
    for sid, what, st, slog in steps:
        log += [dict(x, mode=mode) for x in slog]
        if st == 'cannot':
            log.append({'what': 'extras', 'step': sid, 'mode': mode, 'skipped': True, 'from': '', 'to': 'skipped',
                        'label': '%s: this save can’t take "%s", so it was left out' % (NAMES[mode], what)})
    return out, log

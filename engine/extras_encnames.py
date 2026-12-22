# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Names for street encounter families (extras_cooldowns.py). A family in the save is the joaat hash of its script's
name: dumpsterped = 0x3a4319f1, vrsexsession = 0x8cb946ac, nervousclerk, mistakenvalet, armoredcarrobbery,
vehicleinfluencer, ... The game keeps no plain name, so this guesses: it hashes every one, two and three word name made
from the words below (the words of the known script names and of the players' encounter lists) and keeps the ones that
hit a family in this save. A hit is the script's real name almost for sure (a chance match of one family is about one
in two thousand over the whole list), but it is a script name, not the game's own title: the title comes from KNOWN
when someone has matched them up.

KNOWN: script name -> (plain name, what it gives, who tested a reset on which console). Only these carry a reward or a
tested tag; a guessed name carries neither.
"""
import money

KNOWN = {
    'vrsexsession': ('The VR guy (Key Lento house)', 'A watch in his safe', 'Save Garage: PS5 player test'),
    'dumpsterped': ('The Dumpster Lawyer', 'Dumpster K17 MCD pistol', 'Save Garage: Xbox player test'),
    'nervousclerk': ('Nervous store clerk', None, None),
    'mistakenvalet': ('The mistaken valet', None, None),
    'armoredcarrobbery': ('Armored car robbery', None, None),
    'vehicleinfluencer': ('The car influencer', None, None),
}

# words used in two and three word names (also alone)
CORE = '''vr sex session dumpster ped nervous clerk mistaken valet armored armoured car robbery vehicle influencer man woman
guy girl lady couple drunk naked nude fox suit chase stranger passenger hungry stuck broken down crash witness tourist
tourists lost missing wife husband cop cops police rookie partner gator bear tiger snake shark whale ufo alien demon
ritual witch bigfoot drug drugs deal dealer meth cocaine van truck bike scooter boat robber robbers mugging thief theft
carjack hostage kidnap rescue escape runaway fleeing getaway ride lift delivery sahara package fraud insurance scam
prank prankster dare stunt jump bridge overpass party pool house home safe watch cash money bag protest polar bike
cashier store shop gas station bank atm hitchhiker taxi'''.split()
MORE = '''abduction advice ai alan ambush apple asthmatic balcony banana bathtub beached beefslap believer bikini birds boar
bro bros bud bulletproof caden caleb camp ceo challenge cheese choke clause cocaine collateral contest cool costume cow
crocodile croc dancing deer disaster dog drag drink drive driving drunken earther exploding favours finbuster former
fraudster gamer gary gasoline gene gentrifier grass head hippie hollow hunter iguana invitation jackson jimmy jumbo kitty
kolts leviathan litter lookalikes loose lucia jason mandy manure meltdown mobility mutant needs neighbour nudist paid
paleo parrot paws pee pet photoshoot pimple pitch practice queen raid real retirement revenge ritual robot rottweiler
sailor sausage scared scarlet screaming secrets self sewer sharleen shirley shooting shoots shot shrine snipers
sobriety summoning sun sunbathers swallowed swamp talking tall target test thru tootsie trunk underwear vandals voice
warehouse wizzyjz wonder zeke old young kid boy angry crazy homeless beggar preacher wedding proposal breakup cheating
affair girlfriend boyfriend mom dad granny elderly wheelchair gang gangster biker hit hitman bounty sniper shooter
shootout fight brawl road rage race racer street beach park motel hotel bar club stripper rich mansion yacht fishing
fisherman hunting poacher ranger deputy sheriff agent informant snitch lawyer doctor nurse ambulance fire burning
explosion bomb weed pills overdose junkie addict tweaker pirate treasure hidden vault key keys lento gellhorn vice city
motorbike quad jetski helicopter plane pilot mascot clown psychic surfer skater gym vegan model photographer filming
video selfie camera paparazzi celebrity fan stalker creep hooker pimp escort massage hotdog food vendor seller buyer
offer pickup dropoff kidnapped body corpse dead trash garbage tunnel event encounter random help need'''.split()
WORDS = list(dict.fromkeys(CORE + MORE))
_CACHE = {}


def _step(h, s):
    for c in s.encode():
        h = (h + c) & 0xffffffff; h = (h + (h << 10)) & 0xffffffff; h ^= h >> 6
    return h


def _fin(h):
    h = (h + (h << 3)) & 0xffffffff; h ^= h >> 11
    return (h + (h << 15)) & 0xffffffff


def names(hashes):
    """{family hash: (script name, plain name, reward or None, tested or None)} for the families of `hashes` that a
    known or guessed name hits. Cached per set of hashes (the guess hashes about a million names, about a second)."""
    want = frozenset(h & 0xffffffff for h in hashes)
    if want in _CACHE:
        return _CACHE[want]
    out = {}

    def hit(parts, h):
        if h in want and h not in out:
            s = ''.join(parts)
            k = KNOWN.get(s)
            out[h] = (s, k[0], k[1], k[2]) if k else (s, ' '.join(parts).capitalize(), None, None)

    for s in KNOWN:
        hit([s], money.joaat(s))
    core = set(CORE)
    import extras_native
    fast = extras_native.guess(WORDS, len(core), want)      # the same names in the same order, in Rust when it is there
    for h, parts in (fast or {}).items():
        hit(parts, h)
    for a in WORDS if fast is None else ():
        ha = _step(0, a)
        hit([a], _fin(ha))
        for b in WORDS:
            hb = _step(ha, b)
            hit([a, b], _fin(hb))
            if a in core and b in core:
                for c in CORE:
                    hit([a, b, c], _fin(_step(hb, c)))
    for s, h in [(s, money.joaat(s)) for s in KNOWN]:   # a known name wins over a guess with the same hash
        if h in want:
            k = KNOWN[s]
            out[h] = (s, k[0], k[1], k[2])
    _CACHE[want] = out
    return out

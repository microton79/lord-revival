#!/usr/bin/env python3
"""Extract the creature table from a Legend of the Green Dragon checkout.

Usage: python3 build_bestiary.py path/to/lib/installer/installer_sqlstatements.php

Writes  ../bestiary.js                      creatures for forest levels 1-12 (used by the game)
        ../data/lotgd-creatures-all.json    every creature with all LotGD fields

LotGD is (c) Eric Stevens & JT Traub, DragonPrime Development Team, licensed CC BY-NC-SA 2.0.
See NOTICE-LotGD.md.
"""
import json, os, re, sys, collections

SRC = sys.argv[1] if len(sys.argv) > 1 else '../lotgd-src/lib/installer/installer_sqlstatements.php'
HERE = os.path.dirname(os.path.abspath(__file__))

# Creatures that are jokes about other franchises, brands or real people. They stay in the
# full JSON dump but are left out of the game by default. Edit this set to taste.
EXCLUDE = {
    'Thieving Kender', 'Romulan', 'Gary Larson', 'Macintosh Computer', 'Everquest Junkie',
    'Purple Dinosaur', 'Whopper With Cheese', 'SCO Lawyer', 'Iron Chef',
    'Wizarding School Senior Student', 'Giant Goldfish Cracker', 'Cliche Bond Movie Villain',
    'Fabianist Youth Member', 'Lambert the Sheepish Lion', 'Carrot Top',
}
MAX_LEVEL = 12  # our game has 12 levels

# Silly, modern or purely mundane creatures. They stay in bestiary.js with "c": 1 and are
# skipped by default (the game only hunts them with LORD_TONE=all).
COMIC = {
    'Rude Student', 'Baby Unicorn', 'Small Purple Mouse', 'Grunting Piggy', 'Cherubically Charming Child', 'Bar Fly', 'Hiker',
    'Crazy Chihuahua', 'Looney Rabbit', 'Dumb Old Eyesore', 'Pygmy Marmoset', 'Ursa Minor', 'Windan The Barbarian',
    'Studious Young Sorceror', 'Mr. Bear', 'Camper', 'Insane Bard', 'Angry Titmouse', 'Four and Twenty Blackbirds',
    'Overbearing Mother', 'Huge Bald Programmer', "Someone's Grandfather", 'Juvenile Delinquent', 'Society Belle',
    'Swarming Ladybugs', 'The Gar Man', 'Animate Junkheap', 'Angry Mob', 'Willie the Wonder Hampster', 'Monstrous Dustbunny',
    'Small Rabbit', 'Little Cocobean', 'Tree-Hugger', 'Undead Kitten', 'Mature Unicorn', 'Enchanted Toilet', 'Violins',
    'Whirled Peas', 'Haberdasher', 'Shining Happy People', 'Humongous Hairball', 'Pirate Tree', 'Lupe the Hypnotic Chihuahua',
    'Magic Mushroom', 'Invisible Man', 'Clown of Death', 'Bettie the Amazing Kung-Fu Butterfly', 'Golden Goose',
    'Football Fan', 'Member of Dragon Lovers Anonymous', 'Marsha of the Jungle', 'Moe', 'Coffin',
    'Lindsey, Daughter of Erin the Ninja Squirrel', 'Enchanted Laundry Basket', 'Sorority Girl in Nightie', 'The Government',
    'Methane Man', 'Initiate Dragon Watcher', 'Corporate Lackey', 'Interior Designer', 'Gordon the Cheese Eater', 'Narcoleptic',
    'Elsabutt', 'Dragon Watcher, Junior Class', 'The Man In Black', 'Citizen of Eythgim Village', 'Pawn', 'Fuzzy Ferret',
    'Starving Artist', 'Crazy Audrey', 'Dragon-watcher Senior Class', 'Garden Gnome', 'Chicken', 'Enchanted Tissue Box',
    'Fortula the Plains Cat', 'Erin the Ninja Squirrel', 'Nasty Nevin', 'Master Dragon Watcher', 'Bluebird of Happiness',
    'Potato Newscaster', 'Zealous Photographer', "80's Glam Rocker", 'Rush Hour Driver', 'Initiate Dragon Tamer', 'Magic Mirror',
    'Broadway Extra', 'Butter the Sprite', 'Three Toed Sloth', 'Junior Dragon Tamer',
}

src = open(SRC, encoding='utf-8', errors='replace').read()
lines = [l for l in src.split('\n') if 'db_prefix("creatures") . " $creaturefields VALUES' in l]

def clean(s):
    return s.replace('\\\\"', '"').replace('\\"', '"')

def parse(l):
    m = re.search(r'VALUES \((.*)\)",?\s*(//.*)?$', l)
    if not m:
        return None
    body, out, i = m.group(1), [], 0
    while i < len(body):
        c = body[i]
        if c in ' ,':
            i += 1
            continue
        if c == "'":
            j, s = i + 1, ''
            while j < len(body):
                if body.startswith("\\\\'", j): s += "'"; j += 3; continue
                if body.startswith("\\'", j): s += "'"; j += 2; continue
                if body.startswith("''", j): s += "'"; j += 2; continue
                if body[j] == "'": break
                s += body[j]; j += 1
            out.append(clean(s)); i = j + 1
        else:
            j = i
            while j < len(body) and body[j] != ',': j += 1
            t = body[i:j].strip()
            out.append(None if t == 'NULL' else int(t)); i = j
    return out

keys = 'id name level weapon lose win gold exp hp atk def ai by forest grave oldexp'.split()
rows = []
for l in lines:
    r = parse(l)
    if not r or len(r) != 16:
        print('skipped a malformed row:', l[:100]); continue
    d = dict(zip(keys, r))
    for k in ('name', 'weapon', 'lose', 'win'):
        if d[k]:
            d[k] = re.sub(r'`.', '', d[k]).strip()   # drop LotGD colour codes
    rows.append(d)

os.makedirs(os.path.join(HERE, '..', 'data'), exist_ok=True)
json.dump(rows, open(os.path.join(HERE, '..', 'data', 'lotgd-creatures-all.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)

best = collections.defaultdict(list)
seen = set()
for r in rows:
    if r['level'] > MAX_LEVEL or r['name'] in EXCLUDE or (r['level'], r['name']) in seen:
        continue
    seen.add((r['level'], r['name']))
    e = {'n': r['name'], 'w': r['weapon'] or '', 'l': r['lose'] or ''}
    if r['name'] in COMIC:
        e['c'] = 1
    best[r['level']].append(e)

js = ['// Creatures from Legend of the Green Dragon (c) Eric Stevens & JT Traub, DragonPrime',
      '// Development Team, CC BY-NC-SA 2.0. Generated by tools/build_bestiary.py - see NOTICE-LotGD.md.',
      "'use strict';", 'module.exports = {']
for L in range(1, MAX_LEVEL + 1):
    js.append(f'  {L}: [')
    for c in best[L]:
        js.append('    ' + json.dumps(c, ensure_ascii=False) + ',')
    js.append('  ],')
js.append('};')
open(os.path.join(HERE, '..', 'bestiary.js'), 'w', encoding='utf-8').write('\n'.join(js) + '\n')
print('comic (skipped by default):', sum(1 for L in best for e in best[L] if e.get('c')))
print('all creatures:', len(rows), '| in game:', sum(len(v) for v in best.values()),
      '| per level:', [len(best[L]) for L in range(1, MAX_LEVEL + 1)])
odd = [r['name'] for r in rows if any(t in (r['lose'] or '') + (r['weapon'] or '') for t in ('{', '%', '<'))]
print('rows with placeholder-like text:', odd)

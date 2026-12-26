# Weapons: how they grow today, and the rework for 4.0

Owner, 2026-12-26: "Weapons fork and evolutions, visualise for me how it currently works so that we can rework this together". The visual part is a private
page for the owner (claude.ai artifact "Nova Survivor weapon workshop"): every state recorded from the running game, the figures below, and the questions of
section 4 with a field for each answer. Sections 1 to 3 describe release 3.5. **The owner answered on 2026-12-26; what 4.0 makes of it stands in `docs/arsenal.md`.**

## 1. The rules today

- A weapon has seven levels. One level is one card. The card's text is the same at every level.
- **Fork:** Nova Pulse, Aegis Orbs and Rail Beam split at level 4 into one of two forms (`PHASE2_FORKS`). The choice is for the rest of the flight and stacks with the
  evolution. The other four weapons never split.
- **Evolution:** level 7, some stacks of one passive, for two weapons also a second weapon, and then the next cache (`EVO_RECIPES`, `rollCache`): sector caches after
  waves 10, 20 and 30, supply pods at waves 15, 25 and 35. A ready evolution comes first in the cache. It is the same whichever form was taken.
- **The recipe** stands in the pause menu behind ??? and a riddle until the weapon was at level 7 once (`save.codex.maxed`).

| Weapon | comes with | what the levels add | forms at level 4 | evolution | asks for |
|---|---|---|---|---|---|
| Plasma Blaster | Vanguard | a bolt and +16 % damage each; pierces one foe from level 4, two at level 7 | — | Astral Railstorm: damage ×1.5, 30 % faster, pierces all | Multishot ×3 + Rail Beam |
| Scatter Cannon | Reaper | a pellet and +16 % each | — | Supernova Burst: ×1.6, every pellet bursts over 70 px | Amplify ×4 |
| Homing Swarm | Specter | +16 % each, a missile at levels 2, 4 and 6 | — | Dragonfire Swarm: ×1.7, two more missiles, blasts of 90 px | Rapid Fire ×4 |
| Aegis Orbs | Bastion | +30 % each, an orb at every level but the sixth | Bulwark Ring (stops shots, ×1.5, slower) / Twin Orbit (+1 orb, second ring at ×1.8, ×0.9) | Halo of Ruin: ×2, three more orbs, ring swings between 156 and 468 px | Thrusters ×3 + Aegis Shield |
| Nova Pulse | Vanguard | +35 % each | Overpressure (radius ×1.35, ×1.6, every 3.1 s) / Sunder Pulse (every 1.8 s, foes take +20 % and slow down) | Solar Flare: ×1.7, burns for 3 s, every 7th ring reaches three times as far | Reinforce ×4 |
| Rail Beam | Sovereign | +35 % each, a slightly wider beam | Piercing Lance (width ×1.6, ×1.15, slower) / Chain Arc (×1.6 on one foe, then six jumps at 60 %, a fifth faster) | Prism Array: ×1.6, three beams at three foes | Targeting Array ×3 |
| Aegis Shield | Vanguard | a charge at levels 2, 4 and 6; levels 3, 5 and 7 add nothing | — | Riposte Field: two more charges, a blocked hit strikes back with 60 | Nanobots ×3 |

## 2. What the flights say

276 flights of the test pilot with 3.5 (`g35*`, 205 won, median 13.6 minutes). The pilot prefers damage, so people may choose differently.

| Weapon | had it | reached level 7 | evolved it | at minute | share of all damage | missing at level 7: passive / partner / both / no cache |
|---|---|---|---|---|---|---|
| Blaster | 242 | 85 % | 19 % | 7.7 | 22 % | 16 / 106 / 34 / 5 |
| Scatter | 228 | 74 % | 38 % | 7.8 | 6 % | 66 / 0 / 0 / 15 |
| Swarm | 122 | 75 % | 30 % | 9.8 | 26 % | 42 / 0 / 0 / 14 |
| Orbs | 203 | 29 % | 0 | — | 22 % | 38 / 0 / 20 / 0 |
| Nova | 230 | 33 % | 5 % | 9.0 | 22 % | 53 / 0 / 0 / 11 |
| Rail | 98 | 36 % | 0 | — | 27 % | 35 / 0 / 0 / 0 |
| Shield | 118 | 4 % | 0 | — | 0 | 4 / 0 / 0 / 1 |

- An evolution in 56 % of the flights, a weapon at level 7 in 96 %, a fork in 93 %.
- Clock of the won flights: first level 4 after 2.5 minutes, first fork 3.7, first level 7 after 5.0, first evolution 7.9, end 13.6.
- **Planned flights** (`--aim`, 80 flights): 69 evolve the weapon they aim at, median minute 7.2. The recipes can be
  reached, but three of the seven never come about by the way.
- The forms are fair: Overpressure 76 % and Sunder 75 % won, Bulwark 82 % and Twin 81 %, Lance 98 % and Chain 96 %.
- With one evolution on board the shares are far apart: Halo of Ruin 72 % of all damage, Prism Array 61 %, Solar Flare 53 to 68 %, Dragonfire 43 %, Railstorm 31 %,
  Supernova 6 to 17 %, Riposte 0.
- Halo of Ruin on a phone (412 px wide, Normal view): 43 % of the ring lies outside the screen, of Twin Orbit's outer ring 83 %.

## 3. Findings

**Keep:** the three pairs are fair · every form has a look of its own (3.4) · evolving out of a cache is a moment.

**Change:**

1. Four weapons never ask anything, among them the one every pilot starts with.
2. The Blaster's recipe needs the Rail Beam, and that comes with the Sovereign (80,000 coins, about ten hours). Without it the Blaster evolved in 0 of 52 flights.
3. The passives do not fit: Thrusters do nothing for the Orbs, Nanobots nothing for the Shield, and the Rail Beam has more than enough range already.
4. The form is forgotten at the end: both lead to the same evolution.
5. The game does not tell: neither what the next level adds nor the recipe.
6. Three of the Shield's seven levels are empty. With an even number of bolts none flies down the middle, so the Blaster hits a single foe less hard at levels 4 and 6
   than at the level before.
7. The first evolution comes after 58 % of the flight.

## 4. Questions for the owner

| Question | proposal | other ways |
|---|---|---|
| Which weapons fork? | all seven | three as today; all seven with three forms each |
| Where does a fork lead? | each form has its own evolution: 14 endings, all seven of today stay | one per weapon; a second fork instead of an evolution |
| What does an evolution ask for? | one passive the weapon likes, three stacks, for every weapon; nothing that belongs to another ship | a passive and a partner weapon; two level 7 weapons melt into one |
| When should the first one come? | after five to six minutes | after eight, but in nearly every flight; after ten, and stronger |
| How much does the game tell? | everything: what the next level adds, and the recipe from the start | levels yes, recipes no; as today |
| In which order? | all seven at once | Blaster, Scatter and Swarm first; Orbs, Rail and Shield first |

## 5. Ideas to start from

**Bold** is new. Everything else exists.

| Weapon | one form | leads to | the other form | leads to |
|---|---|---|---|---|
| Blaster | **Lancer:** all bolts melt into one heavy bolt, for bosses | Astral Railstorm | **Storm Fan:** two more bolts, twice as wide, for crowds | **Corona:** a full circle of bolts around the ship |
| Scatter | **Breacher:** a narrow cone with double force up close | Supernova Burst | **Ricochet:** pellets bounce from foe to foe | **Shrapnel Storm:** each bounce splits a pellet in two |
| Swarm | **Hunter-Killer:** fewer, heavier missiles that go for the strongest foe | **Wyvern Pair:** two great missiles that never burn out, they turn and strike again | **Cluster Warheads:** each missile breaks into three small ones | Dragonfire Swarm |
| Orbs | Bulwark Ring | **Citadel:** a closed ring that stays on the screen, swallows shots and gives them back as a shock | Twin Orbit | Halo of Ruin, kept on the screen |
| Nova | Overpressure | Solar Flare | Sunder Pulse | **Faultline:** cracked foes burst when they fall and pass the crack on |
| Rail | Piercing Lance | Prism Array | Chain Arc | **Live Grid:** the arcs stay for a second as a net, and whatever touches it burns |
| Shield | **Mirror Plate:** every blocked shot flies back | Riposte Field | **Ram Plate:** each charge is a ram, touch a foe and it bursts | **Comet Hull:** full charges let you break through a whole line |

## 6. What the build has to respect

- **The weekly challenge.** Generation 1 is frozen (`weekly-gen1.json`), and its weeks deal today's weapons. New forms and recipes come with generation 2, or
  generation 1 keeps the old rules in the way `runGrow()` keeps the old numbers of 2.5. The build has to choose one of the two before any weapon changes.
- **The result code.** Version 1 has two bits for the form: room for three forms per weapon and no more.
- **Saves lose nothing.** `save.codex.forks`, `save.codex.maxed` and `save.mastery.evolved` keep every entry. The mastery goals pay one evolution per weapon, so
  a second ending must not take a reward back, and Master of Arms stays done.
- **Looks.** Every new form and evolution needs a shot, a mark, a blow and an icon of its own in all three looks (`docs/arms.md`): 8 forms and 7 evolutions.
  `tools/bot/arms.js` knows 42 kinds today and fails on two that look alike.
- **No power for sale, no new currency, nothing taken away.** The rework may not make a flight easier or harder as a whole: the clear rates of 3.5 are the band.

## 7. Measuring again

```sh
node tools/bot/weapons.js report                    # the table of section 2 from the run files (default: tags g35…)
node tools/bot/weapons.js bench                     # damage of every level, form and evolution
node tools/bot/batch.js aim-nova late35 1,2,3,4,5,6,7,8 40 --ships vanguard --aim nova     # flights that plan one evolution
node tools/bot/weapons.js plan
node tools/clips.js <folder> nova-1,nova-sunder     # films the states anew, for the page and for a before and after
```

`--aim` was added for this. An ordinary flight is the same as before to the last digit. Proposed targets for 4.0: an evolution in 8 of 10 ordinary flights with a median at
minute 7 or earlier, no weapon below 10 % or above 50 % of all damage once it has evolved (the Shield is judged by blocked hits), and the two forms of each weapon
within 5 points of each other in flights won.

# Arsenal: the weapons of releases 4.0 and 4.0.1

To try all of it at once: the firing range, `range.html` (web version), one button for each form and evolution.

Decided by the owner on 2026-12-26 and 27 (the analysis before it: `docs/weapons-rework.md`). Release 4.0.1 follows the owner's notes after flying all of them (section 10);
sections 1 to 9 describe the weapons as they are since then. The code is the region ARSENAL in `game.js`; the looks are in `arms.js`
(`docs/arms.md`). Numbers in this file are the ones in the game. The last section says how they were measured.

## 1. The owner's decisions

| Question | Answer |
|---|---|
| Which weapons fork? | all seven, at level 4 |
| Where does a fork lead? | each form has its own evolution: 14 endings |
| What does an evolution ask for? | one passive, three stacks, for every weapon |
| When does the first one come? | after five to six minutes |
| How much does the game tell? | levels yes, recipes no: a card says what the next level adds, a recipe stays a riddle until it was solved once |
| In which order? | all seven at once |
| Aegis Orbs | Bulwark Ring leads to the Citadel, Twin Orbit to the Halo of Ruin, both kept on the screen. **Bulwark Ring can only be taken with the Aegis Shield on board** |
| Partner weapons (2026-12-27) | "same as the Bulwark suggestion: some forks depend on a partner weapon". Since 4.0.1 the three pairs the owner chose (section 4) |
| Texts | far too much explanation: one short introduction per screen, everything to be read again in Settings (section 8) |
| The other six weapons | left open at first: built from the ideas of the workshop page, flown by the owner and then reworked weapon by weapon (section 10) |

## 2. One rule for everything

1. A weapon has seven levels. Every level adds something, and the card says what: `Damage 14 → 16`, `Bolts 2 → 3`. A card promises only what this weapon in this form
   really gets: a ring that already fills the phone does not grow any more. `forks.js --only truth` measures every number and promise in the flight.
2. At level 4 it takes one of two **forms**, for the rest of the flight. Three of the fourteen need a **partner weapon** on board (section 4).
3. At level 7 with three stacks of its passive it is ready. An **evolution pod** drops beside the ship at once, no cache and no wave has to be waited for.
4. Fly to the pod: the weapon becomes the evolution of its form.

Caches and supply pods hold modules only. An evolution no longer costs a module.

| Weapon | its passive ×3 | why it fits |
|---|---|---|
| Plasma Blaster | Multishot | one more bolt each |
| Scatter Cannon | Amplify | many small hits grow with every percent |
| Homing Swarm | Rapid Fire | more missiles in the air |
| Aegis Orbs | Orb Lattice | the orbs' own passive |
| Nova Pulse | Pulse Capacitor | the ring's own passive |
| Rail Beam | Rail Coil | the beam's own passive |
| Aegis Shield | Nanobots | since 4.0 each stack also recharges the shield 10 % faster |

Both forms of a weapon ask for the same passive, so the second ending of a weapon is no riddle any more once the first was found.

## 3. The fourteen forms and their endings

**Bold** is new or reworked in 4.0.1.

| Weapon | form | what it does | evolution | what it does |
|---|---|---|---|---|
| Blaster | Lancer | all bolts melt into one heavy lance | **Kingslayer** | every third shot a great bolt of plasma joins the lance: it hunts the strongest foe, in whatever direction, and every hit on it burns deeper |
| | Storm Fan | two more bolts in a wide fan, each volley fills the gaps of the last | Corona | a full circle of piercing bolts that turns |
| Scatter | **Breacher** (needs nobody now) | a narrow cone, twice as hard up close, pierces one | Supernova Burst | every pellet explodes |
| | **Ricochet** | twice as hard up close, then every pellet leaps on to two more foes | **Shrapnel Storm** | a pellet explodes on every foe it leaps to: whole, then half, a third, a quarter, in size and in damage |
| Swarm | **Hunter-Killer** (needs the Scatter Cannon) | half as many missiles, heavier and faster, at the strongest foe first and then on to the next | Wyvern Pair | two wyverns that never burn out; they turn and strike again |
| | **Cluster Warheads** (needs the Rail Beam) | every missile breaks into three | **Rail Dragons** | two dragons beside the ship launch the warheads and fire the pilot's own Rail Beam, in its form and evolution, each at half its damage |
| Orbs | **Bulwark Ring** (needs the Shield) | the orbs hit harder but turn slower, and a wall from orb to orb stops three shots of four | **Citadel** | the wall strikes too, and an outer ring turns the other way and swings through it, as in the Halo of Ruin |
| | Twin Orbit | one more orb, a second ring the other way round | Halo of Ruin | three more blades on two golden rings that swing through each other, kept on the screen |
| Nova | Overpressure | bigger, stronger, slower rings | **Solar Flare** | the same rings, and each leaves the ground burning until the next one comes |
| | Sunder Pulse | faster rings that crack foes: slower, and 20 % more damage from everything | **Faultline** | every ring cracks deeper; at the third crack the foe shatters and cracks its neighbours |
| Rail | Piercing Lance | a wide beam through everything in line | **Pulsar** | the beam stays for seconds and sweeps round the ship, against the clock |
| | **Prism Array** | three beams at three foes; a lone foe takes all three | **Live Grid** | every beam leaps on from its foe, and the arcs stay as a net that burns |
| Shield | Mirror Plate | a blocked shot flies back | **Riposte Field** | every blocked hit, shot or touch, sends half a circle of a wave to where it came from; it hurls foes away and turns the shots in its way |
| | **Ram Plate** | fly into foes: the bow throws them aside and into the others. A charge lasts for five; a boss takes all five blows at once | **Comet Hull** | a ram with full charges starts the comet: for a moment the ship breaks through everything |

## 4. Partner weapons

| Form | its partner | why these two |
|---|---|---|
| Bulwark Ring (Orbs, Bastion) | Aegis Shield | two walls make a fortress |
| Hunter-Killer (Swarm, Specter) | Scatter Cannon | the owner's choice of 4.0.1: the warheads' old partner moves here |
| Cluster Warheads (Swarm, Specter) | Rail Beam | the Rail Dragons it ends in fire the pilot's Rail Beam |

The rules, checked by `node tools/bot/forks.js`:

- **No weapon is ever stuck without a form.** Both forms of the Swarm ask for a partner. When neither of them can come any more (no slot free, ship not owned, banished, not lent
  in a weekly run), the Hunter-Killer opens without one.
- **The three weapons of the first ship ask for nobody.** The first forks of a new pilot are real choices.
- **The Rail Dragons are a late prize.** Their partner comes with the dearest ship, the Sovereign; the Specter alone, or with the Reaper, flies the Hunter-Killer.
- **A form with a partner may be a little stronger** than the free one: it costs a weapon slot.

On the fork screen such a form is always there. Without its partner it is locked and says whom it needs, and a third choice appears: **Not yet**, as long as the partner can still
come (a free slot, a ship that is owned, not banished, lent in a weekly run). The weapon then goes on as it is, the partner turns up more often (`MATE_CALL`), and its card
says "Opens Hunter-Killer". The question comes back with the partner, with every further level of the weapon and when its recipe is complete. In the Combos and in the codex the
partner is a small badge on the picture of the form, even while the form itself is still "???".

## 5. What the build respects

- **Saves lose nothing.** `save.codex.forks`, `save.codex.maxed` and `save.mastery.evolved` keep every entry. An evolution found before 4.0 counts as found for the form it
  belongs to now. The seven goals for one evolution per weapon stay done, whichever of the two endings it was.
- **The weekly challenge** gets a new generation with every new set of rules: 2 with release 4.0 (2026-W52), 3 with release 4.0.1 (2026-W53). Weeks of an older generation were
  flown with the old weapons: their results and medals stay, but they can no longer be flown, so nobody is compared with a flight under other rules.
- **A form that made room for another** keeps its place. Chain Arc is the Prism Array now, in saves as well as in old result codes, and whoever had found the Prism Array as an ending
  knows it as a form.
- **The result code** stays version 1: a form is its place (1 or 2) in the list, in the two bits it always had.
- **Looks.** Every form and evolution has a shot, a mark, a blow and an icon of its own in all three looks.
- **As hard as before.** The clear rates of 3.5 are the band (section 7).

## 6. How soon

A passive a player needs must turn up. As soon as a weapon has its form, its passive weighs two more on every hand until its third stack (`EVO_CALL`). That lasts until the
first evolution pod of the flight has dropped: the first ending is helped along, the second and third are earned. Nothing is said about it on the card: the Guide mentions
it, the card stays what it is. The goal is an evolution in eight of ten ordinary flights and the first one after five to six minutes.

## 7. As hard as before

An evolution for everyone at minute five is a lot of power, so the foes grew with it (`TUNE` in `game.js`):

| Wave | 5 | 10 | 15 | 20 | 25 | 30 | 35 | 40 |
|---|---|---|---|---|---|---|---|---|
| Health of foes against 3.5 | ×1.11 | ×1.27 | ×1.43 | ×1.57 | ×1.67 | ×1.71 | ×1.70 | ×1.68 |
| Health of bosses against 3.5 | | ×1.11 | | ×1.48 | | ×1.64 | | ×1.76 |

Damage, speed and numbers of the foes stay. Two other curves were flown. One that rose late (×1.16 at wave 10, ×2.3 at wave 40) took flights from returning pilots that
they used to win. One that rose early (×1.7 at wave 15, ×1.5 at wave 40) built a wall: nearly a third of the small accounts' flights ended between waves 16 and
20, and after that it became easier. This one asks a little more in every sector.

## 8. Few words

The owner: "There is also too much explanation on all the screens and prompts - one onboarding per screen or a tutorial is enough. Info to revisit in settings if a
player forgets."

1. **A screen shows what is there, what it costs and what it does.** How something works is not written there.
2. **One introduction per screen.** On the first visit a card with one or two short sentences stands under the head of the screen. "Got it" or leaving the screen
   removes it for good. Tabs that are screens of their own (Weekly, Board, Combos) have their own.
3. **In a flight** there is the steering hint of the first start, and one line each at the first level-up, the first fork and the first cache. A new hostile and a boss
   are called out once: from then on the call-out holds only the name.
4. **Settings → Guide** has everything to read again: the introductions, the numbers behind them, the hostiles met so far with what they do, and the marks of elites.
   It also opens from the pause, and it can bring the introductions back.
5. **Nothing is given away.** The Guide tells that a weapon needs three of the right passive, not which. Hostiles are silhouettes until their wave was reached.

| Screen | its introduction |
|---|---|
| Hangar | Every ship brings a weapon and one rule of its own. The weapons of all your ships can turn up in any run. |
| Upgrades | Coins buy power that stays. Respec gives them back. |
| Loadout | An ultimate fires on its own. One flies with you, and a Hardpoint makes room for a second. |
| Missions | Goals pay coins. Every lifetime track ends with an ultimate. |
| Board | Feats unlock modules, cards, mutators and paints. Three feats open the next tier. |
| Weekly | One ship and one set of rules for everyone, new every Monday. Your best score counts. |
| Store | A key opens a crate with one relic, a small bonus that stays. Keys are earned, never sold. |
| Run Setup | Each Threat level is harder and pays more coins. Clear one to open the next. |
| Maps | Every map has its own hostiles and bosses. A boss on one map opens the next. |
| Flight Log | Every flight adds points, and every mark brings a new look. Nothing expires. |
| Combos | A weapon evolves at level 7 with three of the right passive. Its riddle tells you which one. |
| First level-up | Pick one card. At level 4 a weapon takes a form. |
| First fork | Choose its form. It stays for the whole run. |
| First cache | Pick one module, or salvage the cache for coins. |

In the code: the region GUIDE in `game.js` (`INTRO`, `introAt`, `introLine`, `guideBook`). `save.guide.seen` holds the introductions shown, `save.guide.n40` the note "New in
4.0". Whoever flew before 4.0 gets only what is new: the fork and the combos. `node tools/bot/guide.js` checks all of it in the three looks and on eight screens.

## 9. Measured

472 flights of the test pilot with the final numbers, no two alike, none with a page error. The same pilot flew the same accounts with 3.5. "Finale" is how long the last
boss lasts, "evolves" how many flights evolve a weapon and when the first one does.

| Account and place | won 3.5 | finale | evolves | won 4.0 | finale | evolves |
|---|---|---|---|---|---|---|
| new, Frontier | 1 of 12 | 351 s | 8 %, 9.8 min | 1 of 18 | 87 s | 39 %, 3.9 min |
| small, Frontier | 6 of 36 | 107 s | 36 %, 7.1 min | 22 of 36 | 104 s | 89 %, 4.5 min |
| small, Frontier, no recipe known | 1 of 12 | 57 s | 8 %, 8.6 min | 4 of 12 | 146 s | 50 %, 6.0 min |
| middle, Frontier | 26 of 30 | 81 s | 67 %, 8.1 min | 26 of 30 | 95 s | 97 %, 5.1 min |
| middle, Frontier, Threat 1 | 8 of 10 | 99 s | 80 %, 8.5 min | 9 of 10 | 76 s | 100 %, 6.1 min |
| middle, Frontier, Threat 2 | 4 of 10 | 83 s | 60 %, 8.3 min | 5 of 10 | 67 s | 70 %, 5.7 min |
| middle, Frontier, Threat 3 | 5 of 10 | 106 s | 60 %, 7.7 min | 6 of 10 | 75 s | 100 %, 5.7 min |
| middle, Frontier, Threat 4 | 11 of 30 | 110 s | 43 %, 7.4 min | 12 of 30 | 156 s | 93 %, 4.9 min |
| middle, The Veil | 10 of 10 | 56 s | 60 %, 7.1 min | 10 of 10 | 35 s | 100 %, 5.4 min |
| middle, Last Line | 8 of 10 | 83 s | 70 %, 9.7 min | 10 of 10 | 74 s | 100 %, 5.0 min |
| large, Frontier | 10 of 10 | 34 s | 80 %, 9.5 min | 10 of 10 | 42 s | 100 %, 5.4 min |
| large, Frontier, Threat 1 to 4 | — | — | — | 16 of 16 | 53 to 107 s | 100 %, 5.6 to 7.3 min |
| large, The Veil | 10 of 10 | 33 s | 50 %, 7.6 min | 10 of 10 | 27 s | 100 %, 5.5 min |
| large, Last Line | 10 of 10 | 58 s | 50 %, 7.5 min | 10 of 10 | 66 s | 100 %, 5.5 min |

- **The goal of section 6 is met.** Nine of ten flights of a small account evolve a weapon, nearly all of a middle one, and the first one comes after four and a half to five
  and a half minutes. In 3.5 it was one flight in three and two in three, after seven to eight minutes.
- **As hard as before for whoever flies often, kinder to beginners.** A middle account wins 26 of 30 flights in both releases. A small one wins 22 of 36 instead of 6, and a
  brand-new one still hardly ever does.
- **The Threat levels** ask as much as they did: 32 of 60 flights won, 28 of 60 in 3.5.
- **The ships.** Over Threat 0 to 4, 18 flights each: Bastion 16, Vanguard 14, Reaper 13, Sovereign 10, Specter 5. In 3.5 it was 16, 8, 14, 8 and 8. The Sovereign and the
  Specter stay the two harder ones, as their base stats are meant to make them (D28 in `ROADMAP.md`).

And the weapons, each form in planned flights: a small account on the ship that brings the weapon, and a pilot who looks for this one form, its partner and its passive.
The bench gives damage per second against a crowd that stands around the ship, one single foe, and a horde walking in.

| Form and evolution | won | evolved after | share of the damage | level 7: crowd / one foe / horde | evolved: crowd / one foe / horde |
|---|---|---|---|---|---|
| Lancer → Astral Railstorm | 5 of 8 | 4.3 min | 48 % | 829 / 276 / 881 | 2492 / 446 / 4537 |
| Storm Fan → Corona | 4 of 8 | 5.2 min | 37 % | 846 / 46 / 1187 | 3675 / 78 / 4659 |
| Breacher → Supernova Burst | 8 of 8 | 5 min | 33 % | 738 / 192 / 777 | 1866 / 360 / 4226 |
| Ricochet → Shrapnel Storm | 7 of 8 | 4 min | 26 % | 604 / 42 / 587 | 2416 / 69 / 2402 |
| Hunter-Killer → Wyvern Pair | 11 of 24 | 4.6 min | 60 % | 683 / 170 / 473 | 3911 / 417 / 5140 |
| Cluster Warheads → Dragonfire Swarm | 5 of 8 | 4.9 min | 56 % | 374 / 95 / 354 | 1315 / 187 / 3765 |
| Bulwark Ring → Citadel | 7 of 8 | 4.6 min | 48 % | 2927 / 173 / 345 | 5986 / 369 / 5518 |
| Twin Orbit → Halo of Ruin | 3 of 8 | 5.5 min | 39 % | 2578 / 89 / 275 | 9664 / 133 / 5244 |
| Overpressure → Solar Flare | 7 of 8 | 4.7 min | 52 % | 2837 / 55 / 3591 | 5792 / 97 / 4480 |
| Sunder Pulse → Faultline | 6 of 8 | 5.1 min | 42 % | 1869 / 69 / 3591 | 2523 / 93 / 8172 |
| Piercing Lance → Prism Array | 3 of 8 | 4.1 min | 57 % | 1365 / 97 / 3292 | 5148 / 123 / 4370 |
| Chain Arc → Live Grid | 2 of 8 | 4.4 min | 50 % | 872 / 190 / 695 | 2955 / 227 / 3391 |
| Mirror Plate → Riposte Field | 6 of 8 | 6.8 min | 2 % | 43 / 43 / 23 | 243 / 61 / 2887 |
| Ram Plate → Comet Hull | 4 of 8 | 6.8 min | 1 % | 159 / 40 / 1988 | 223 / 56 / 2823 |

- **How to read it.** Eight flights say whether a form works, not which of two is better. The fights are won by ships as much as by weapons: the two forms of the Rail fly on the
  Sovereign, and other weapons lose there just as often.
- **The Shield does no damage worth naming,** at any level. It is there to be hit less. Its forms win 10 of 16 flights.
- **By itself** the pilot evolves the Blaster, the Orbs, the Nova and the Rail in about two of three flights that have them on board, the Scatter in 58 %, the Swarm in 38 % and
  the Shield in 3 %: it takes three stacks of Nanobots only if it is looking for them.

## 10. Round two: the owner's notes after flying them

The owner flew all fourteen forms in the firing range and wrote a note for each weapon (2026-12-27). The notes, word for word, and what became of them.

**Plasma Blaster.** "Lancer should evolve into sometjing that makes sense seeing as the fork decreases the shots to one powerful one - boss killer plasma type weapon evolution,
targets the steongest foe."

**Scatter Cannon.** "Strange having aegis shield as a requirement for that fork - makes little sense. Ricochet should keep breacher passive, higher damage for closer shots.
Shrapnel storm should have the forks explosion, half size and damage for secondary targets and 1/3 for third and so forth."

**Homing Swarm.** "Dragonfire swaem should be replaced with something that plays on the wyverns pair, that they fire rail beam if the player has that equipped at half of players
damage with that weapon each. Also gets the players forks and evolutions for rail beam. Rail beam has to be equipped dor this fork so that it can evolcve into this. Also cluster
warhead requirement for scatter should be moved to hunter killer requrement so that the fork requests for this."

**Aegis Orbs.** "Citadel acts more like a shield than bulwark - maybe a logic disconnect here seeing as citadel is the one blocking shots. Also citadel evolution should be citadels
ring but function as halo of ruin - block shots one inner which blocks shots and one outer. In general the block chance should be 75% instead of 100."

**Nova Pulse.** "Both evolutions should be more based on the fork they originate from. Foe solar flare, tou lose the damage over time by evolving - please rething the evolutions
for this weapon."

**Rail Beam.** "Chain arc and grid combined should be the evolution of prism array. Reduce damage to balance. The evolution of lance should be a beam that lasts for a few seconds
that rotates coubter clockwise from initial atack position. Duration of beam affected by (%increase fire rate + %increase fire range)/2 how far it travels while active based on
range, on average should travel 30% of the diameter."

**Aegis Shield.** "Riposte field evolution should be more a larger wave 50% of the diamater sent in the direction of the attack - shot or contact with enemy. Wave has strong
knockback. Rework ram plate so it is not too similar to ripose evolution."

| Weapon | what it is now |
|---|---|
| Blaster | Lancer ends in the **Kingslayer**: every third shot a great plasma bolt flies at the strongest foe within reach, in whatever direction. It stays on that foe until it falls, and every hit burns a quarter deeper than the last, five times over. The lance goes on beside it and keeps the way clear. Bosses fall in a third of the time they took. The Astral Railstorm is gone |
| Scatter | Breacher needs nobody. Ricochet has its passive too: the first strike up close is twice as hard. In the Shrapnel Storm every pellet explodes on each foe it leaps to: whole, then half, a third, a quarter, in size and in damage |
| Swarm | Hunter-Killer needs the Scatter Cannon, Cluster Warheads the Rail Beam. Cluster Warheads end in the **Rail Dragons**: a pair that flies beside the ship, launches the warheads and fires the pilot's own Rail Beam in its form and evolution, each at half its damage. The Dragonfire Swarm is gone |
| Orbs | The wall belongs to the form: the Bulwark Ring closes the gaps between its orbs and stops three shots of four, one throw per shot. The Citadel keeps that wall as its inner ring and adds an outer one that turns the other way and swings through it, like the Halo of Ruin. No more counting and paying back. Twin Orbit would have had nothing of its own beside that wall: its orbs hit 13 % harder than in 4.0 and the Halo of Ruin 30 %. So the forms are equally strong, and of the evolutions the Halo does more damage while the Citadel stops shots |
| Nova | Solar Flare is Overpressure and its fire: every ring leaves the ground burning until the next one comes. Faultline is the Sunder Pulse going deeper: every ring adds a crack, at the third the foe shatters and cracks its neighbours |
| Rail | The Prism Array is a form (three beams at three foes, all three at a lone one) and ends in the Live Grid, which now leaps from every beam: Chain Arc and Live Grid in one. The Lance ends in the **Pulsar**: the beam stays and sweeps round the ship |
| Shield | Riposte Field: a blocked hit, shot or touch, sends a half circle of a wave to where it came from; it throws foes back and turns the shots in its way. Ram Plate: the bow is a ram. Fly into foes and they are thrown aside like skittles, into the others, without harm to the ship. One charge lasts for five foes, and a boss takes all five blows in one. After each ram the ship is safe for a third of a second, as after any blocked hit. No burst, no wave. With full charges a ram starts the comet |

How the notes were read:

- **"30 % of the diameter", "50 % of the diameter"** as a share of the circle round the ship. The Pulsar sweeps 27 % of it (97°) without a Targeting Array and a fifth more with each,
  about 30 % on average. The wave of the Riposte Field covers half of it (180°).
- **The time of the Pulsar:** its base × (1 + (increase in fire rate + increase in range) / 2).
- **On the Last Line** every foe is above the ship. There the Pulsar turns whichever way leads across the field, and to the horizon at most; everywhere else against the clock.
- **Both forms of the Swarm ask for a partner now.** If neither the Scatter Cannon nor the Rail Beam can still come (no slot free, ship not owned, banished), the Hunter-Killer opens
  by itself, so that no weapon is stuck without a form.

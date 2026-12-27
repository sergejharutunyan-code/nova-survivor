# Arsenal: the weapons of release 4.0

To try all of it at once: the firing range, `range.html` (web version), one button for each form and evolution.

Decided by the owner on 2026-12-26 and 27 (the analysis before it: `docs/weapons-rework.md`). The code is the region ARSENAL in `game.js`; the looks are in `arms.js`
(`docs/arms.md`). Numbers in this file are the ones in the game. The last section says how they were measured.

## 1. The owner's decisions

| Question | Answer |
|---|---|
| Which weapons fork? | all seven, at level 4 |
| Where does a fork lead? | each form has its own evolution: 14 endings, the seven of 3.5 stay |
| What does an evolution ask for? | one passive, three stacks, for every weapon |
| When does the first one come? | after five to six minutes |
| How much does the game tell? | levels yes, recipes no: a card says what the next level adds, a recipe stays a riddle until it was solved once |
| In which order? | all seven at once |
| Aegis Orbs | Bulwark Ring leads to the Citadel, Twin Orbit to the Halo of Ruin, both kept on the screen. **Bulwark Ring can only be taken with the Aegis Shield on board** |
| Partner weapons (2026-12-27) | "same as the Bulwark suggestion: some forks depend on a partner weapon". Built for one form of every weapon that comes with a later ship (section 4) |
| Texts | far too much explanation: one short introduction per screen, everything to be read again in Settings (section 8) |
| The other six weapons | left open: built from the ideas of the workshop page, to be judged by playing |

## 2. One rule for everything

1. A weapon has seven levels. Every level adds something, and the card says what: `Damage 18 → 21 · Bolts 3 → 4`.
2. At level 4 it takes one of two **forms**, for the rest of the flight. Four of the fourteen need a **partner weapon** on board (section 4).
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

**Bold** is new in 4.0.

| Weapon | form | what it does | evolution | what it does |
|---|---|---|---|---|
| Blaster | **Lancer** | all bolts melt into one heavy lance | Astral Railstorm | the lance pierces all and flies on; every fourth shot is a storm of five |
| | **Storm Fan** | two more bolts in a wide fan, each volley fills the gaps of the last | **Corona** | a full circle of piercing bolts that turns |
| Scatter | **Breacher** (needs the Shield) | a narrow cone, twice as hard up close, pierces one | Supernova Burst | every pellet explodes |
| | **Ricochet** | pellets leap from foe to foe | **Shrapnel Storm** | every leap splits a pellet in two |
| Swarm | **Hunter-Killer** | half as many missiles, heavier and faster, at the strongest foe first and then on to the next | **Wyvern Pair** | two wyverns that never burn out; they turn and strike again |
| | **Cluster Warheads** (needs the Scatter Cannon) | every missile breaks into three | Dragonfire Swarm | two more missiles, each bursts into fire and embers |
| Orbs | Bulwark Ring (needs the Shield) | orbs stop shots and hit harder | **Citadel** | a closed ring that swallows every shot and pays them back as a shockwave |
| | Twin Orbit | one more orb, a second ring the other way round | Halo of Ruin | three more blades on two golden rings that swing through each other, kept on the screen |
| Nova | Overpressure | bigger, stronger, slower rings | Solar Flare | rings of fire, every seventh fills the screen |
| | Sunder Pulse | faster rings that crack foes | **Faultline** | cracked foes burst when they fall and crack their neighbours |
| Rail | Piercing Lance | a wide beam through everything in line | Prism Array | three beams at three foes |
| | Chain Arc (needs the Nova Pulse) | one foe hard, then six more | **Live Grid** | the arcs stay as a net that burns |
| Shield | **Mirror Plate** | a blocked shot flies back | Riposte Field | every blocked hit strikes back, and all shots around the ship turn |
| | **Ram Plate** | touch a foe and a plate bursts in its face | **Comet Hull** | with full charges the ship breaks through them like a comet |

## 4. Partner weapons

| Form | its partner | why these two |
|---|---|---|
| Bulwark Ring (Orbs, Bastion) | Aegis Shield | two walls make a fortress |
| Breacher (Scatter, Reaper) | Aegis Shield | who goes in that close needs cover |
| Cluster Warheads (Swarm, Specter) | Scatter Cannon | the warheads carry its pellets |
| Chain Arc (Rail, Sovereign) | Nova Pulse | the pulse charges the foes, the arc leaps along |

The rules behind the choice of the four, checked by `node tools/bot/forks.js`:

- **Every weapon keeps one free form.** Nobody gets stuck without a partner.
- **The three weapons of the first ship ask for nobody.** The first forks of a new pilot are real choices.
- **A partner is never far away:** it belongs to the first ship or to a cheaper one than the weapon itself.
- **A form with a partner may be a little stronger** than the free one: it costs a weapon slot.

On the fork screen such a form is always there. Without its partner it is locked and says whom it needs, and a third choice appears: **Not yet**, as long as the partner can still
come (a free slot, a ship that is owned, not banished, lent in a weekly run). The weapon then goes on as it is, the partner turns up more often (`MATE_CALL`), and its card
says "Opens Breacher". The question comes back with the partner, with every further level of the weapon and when its recipe is complete. In the Combos and in the codex the
partner is a small badge on the picture of the form, even while the form itself is still "???".

## 5. What the build respects

- **Saves lose nothing.** `save.codex.forks`, `save.codex.maxed` and `save.mastery.evolved` keep every entry. An evolution found before 4.0 counts as found for the form it
  belongs to now. The seven goals for one evolution per weapon stay done, whichever of the two endings it was.
- **The weekly challenge** gets generation 2 with the new rules. Weeks of generation 1 were flown with the old weapons: their results and medals stay, but they can no
  longer be flown, so nobody is compared with a flight under other rules.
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

# Arsenal: the weapons of release 4.0

Decided by the owner on 2026-12-26 (the analysis before it: `docs/weapons-rework.md`). The code is the region ARSENAL in `game.js`; the looks are in `arms.js`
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
| Texts | far too much explanation: one short introduction per screen, everything to be read again in Settings (section 7) |
| The other six weapons | left open: built from the ideas of the workshop page, to be judged by playing |

## 2. One rule for everything

1. A weapon has seven levels. Every level adds something, and the card says what: `Damage 18 → 21 · Bolts 3 → 4`.
2. At level 4 it takes one of two **forms**, for the rest of the flight.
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
| Scatter | **Breacher** | a narrow cone, twice as hard up close, pierces one | Supernova Burst | every pellet explodes |
| | **Ricochet** | pellets leap from foe to foe | **Shrapnel Storm** | every leap splits a pellet in two |
| Swarm | **Hunter-Killer** | half as many missiles, heavier and faster, at the strongest foe | **Wyvern Pair** | two wyverns that never burn out; they turn and strike again |
| | **Cluster Warheads** | every missile breaks into three | Dragonfire Swarm | two more missiles, each bursts into fire and embers |
| Orbs | Bulwark Ring (needs the Shield) | orbs stop shots and hit harder | **Citadel** | a closed ring that swallows every shot and pays them back as a shockwave |
| | Twin Orbit | one more orb, a second ring the other way round | Halo of Ruin | three more blades on two burning rings, kept on the screen |
| Nova | Overpressure | bigger, stronger, slower rings | Solar Flare | rings of fire, every seventh fills the screen |
| | Sunder Pulse | faster rings that crack foes | **Faultline** | cracked foes burst when they fall and crack their neighbours |
| Rail | Piercing Lance | a wide beam through everything in line | Prism Array | three beams at three foes |
| | Chain Arc | one foe hard, then six more | **Live Grid** | the arcs stay as a net that burns |
| Shield | **Mirror Plate** | a blocked shot flies back | Riposte Field | every blocked hit strikes back, and all shots around the ship turn |
| | **Ram Plate** | touch a foe and a plate bursts in its face | **Comet Hull** | with full charges the ship breaks through them like a comet |

## 4. The fork without the Shield

Bulwark Ring stands on the fork screen in any case. Without the Aegis Shield it is locked and says so, and a third choice appears: **Not yet**. The orbs then go on as they
are, and the question comes back when the Shield comes aboard, with every further level of the orbs, and when their recipe is complete.

## 5. What the build respects

- **Saves lose nothing.** `save.codex.forks`, `save.codex.maxed` and `save.mastery.evolved` keep every entry. An evolution found before 4.0 counts as found for the form it
  belongs to now. The seven goals for one evolution per weapon stay done, whichever of the two endings it was.
- **The weekly challenge** gets generation 2 with the new rules. Weeks of generation 1 were flown with the old weapons: their results and medals stay, but they can no
  longer be flown, so nobody is compared with a flight under other rules.
- **The result code** stays version 1: a form is its place (1 or 2) in the list, in the two bits it always had.
- **Looks.** Every form and evolution has a shot, a mark, a blow and an icon of its own in all three looks.
- **As hard as before.** The clear rates of 3.5 are the band.

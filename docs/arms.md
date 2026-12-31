# Weapons and ultimates: each one looks like itself (releases 3.4, 4.0 and 4.0.1)

Owner request of 2026-12-25: "Please go on with the effects for weapons - make sure that ultimates and weapons all alike have unique effects and sprites."

- **51 kinds, 51 looks:** 7 weapons, their 14 forms and the 14 evolutions of those forms (release 4.0, reworked in 4.0.1, `docs/arsenal.md`), 7 ultimates and their 7 variants, and
  the two modules that draw something of their own. Each has a shot, a mark where it strikes and a blow of its own, told by the **outline**, not only by the colour.
- **Fourteen solid sprites**, lit like the ships: hunter missile, cluster warhead, dragon, rail dragon, wyvern, crescent blade, glaive, shield plate, golden plate, ringed moon,
  prism, rock, iron spike, crown coin.
- **An icon for everything:** forms, evolutions and variants do not borrow the icon of their weapon.
- It works in the three looks (Original, Comic, Tarot), in both views and on all maps.
- **Hostile shots lie over everything the pilot fires**, and nothing of the pilot is red. **The ship is never covered** by her own blows and calls.
- **Nothing here changes a rule.** The same seeded flight gives the same numbers in every look, at every level of detail, and even with `arms.js`
  drawing nothing at all (`tools/bot/arms.js --only flight`).

Until 3.3 there was one bolt, one missile, one sphere, one ring, one beam, one muzzle flash and one hit spark for everything; only colours and
sizes differed.

## What each one looks like

### Weapons

The first line of a weapon is how it starts. Under it stand its two forms, each with the evolution it leads to.

| Weapon | What flies, circles or bursts | Where it strikes |
|---|---|---|
| **Plasma Blaster** | a dart with a swallow's tail; it is squeezed out of a forked muzzle flame and stretches | a cross of light, sparks back to the gun |
| Lancer | one heavy lance with a guard behind its head | the wound it opens |
| → Kingslayer | the lance goes on; every third shot, out of two rings of light, a great bolt of plasma that wears its crown behind it | the plasma splashes back from the wound; for every hit a blade closes in on the foe, five at most |
| Storm Fan | bolts of lightning, bent twice | two strokes that cross |
| → Corona | the ship flares up; stars drawn out into rays leave in a full circle | a ring with rays behind it |
| **Scatter Cannon** | round pellets that cool from white over yellow to amber, out of a fan of fire | a flat fan of splinters |
| Breacher | blunt hammers of metal, wider than they are long, red-hot up close | a breach |
| → Supernova Burst | small suns that turn | each bursts: its corona runs out to the edge of the blast |
| Ricochet | throwing stars | in, and out again |
| → Shrapnel Storm | jagged splinters of steel, one edge in the light | a burst on every foe, smaller from leap to leap |
| **Homing Swarm** | missiles with a flame and a ribbon of smoke that keeps their curve | a puff and a splinter |
| Hunter-Killer | long hunters on a forked flame; four corners close on the foe they picked | one heavy blow |
| → Wyvern Pair | two wyverns that beat their wings; their fire keeps the way they came | a bite |
| Cluster Warheads | thick warheads on a dotted trail; where they burst, three slim darts fly on | it breaks into three |
| → Rail Dragons | two dragons of iron and copper beside the ship; their jaws are the rails of a gun, which glow in the ink of the beam they fire; small dragons on a ribbon of fire are their warheads | three claws of fire, and the marks of the beam |
| **Aegis Orbs** | violet spheres with a wake | a bracket of light on the side that was struck |
| Bulwark Ring | hexagonal plates and a curtain of cells between them, all the way round | a hexagon, also for every shot they stop |
| → Citadel | the wall in gold, with battlements; outside of it a toothed ring without an end that turns the other way and swings through the wall | a hexagon and a cut |
| Twin Orbit | the outer ring: small moons with a ring, on a dotted path | two brackets |
| → Halo of Ruin | golden crescents and burning glaives on two rings of light that swing through each other | a long cut |
| **Nova Pulse** | the ship draws light in, then a cog of light runs out | a tooth |
| Overpressure | two heavy broken fronts with wedges flying ahead | a double wedge |
| → Solar Flare | fronts and flames; the ground behind the ring burns on, with a hem of fire at its edge | a fan of three flames; the foe burns |
| Sunder Pulse | a ring of broken glass that falls back in; the space it crossed stays cracked | cracks; a ring of shards stays on the foe |
| → Faultline | the ground opens in long cracks that glow on, a ring of slabs rides over them | a disc that has slipped along its crack; a second ring of shards for the second crack, at the third the foe shatters |
| **Rail Beam** | a straight beam; the coils it was driven through stay in the air and widen | a coil |
| Piercing Lance | a spearhead runs along a thin shaft; the air it split closes behind it | two triangles, split by a line |
| → Pulsar | a broad beam that stays and turns; its edges are exactly as far apart as it strikes, fronts of light run outwards along it, and the way it came glows on for a moment | a slit burnt by the beam |
| Prism Array | a prism beside the ship turns to its target and sends out splinters of glass in three colours | a fan of three colours |
| → Live Grid | three prisms; from the foe of every beam two wires with a zigzag between them run on, with a post at every foe; the net stands and burns | a mesh |
| **Aegis Shield** | one plate for every charge, an empty frame for every spent one; it breaks where the blow came from, a new one flies home | |
| Mirror Plate | long crystals, cut and polished; the shot flies back as a glint | a broken pane |
| → Riposte Field | golden dishes with a crystal at their focus; half a circle of light runs to where the blow came from, its front is where it strikes | a small crescent |
| Ram Plate | ploughshares; a wave parts at the bow, splinters fly to the side the foe is thrown to | a dull blow; whoever it throws at others strikes them too |
| → Comet Hull | heavy prow plates; with three charges up a sickle of fire glows at the bow (the next ram starts the comet); then a blue bow wave ahead of the ship and five tails behind her, shorter as the time runs out | thrown aside |

An **evolution pod** is a seed of light in the two inks of what is in it, with rays turning behind it.

### Ultimates

| Ultimate | The call and the field | Where it strikes |
|---|---|---|
| Tempest | a storm cloud gathers over the ship and flashes; ragged lightning with side branches | a bolt |
| → Forked Tempest | the first blow falls from the sky and cracks the ground; two bolts side by side | a trident |
| Meteor Strike | a shadow grows, a sight of four marks closes; a glowing rock with a tail of fire falls; flames, debris, a crater that cools | chips of rock |
| → Meteor Shower | a sight of three arrows; iron spikes with lines of speed; a star of light and a small crater | nails |
| Singularity | a black core, a glowing disc round it, the light of its far side bent over the top; at the end it closes and two jets leave | sparks |
| → White Hole | a white star; rings, rays and arrows all fly outwards | an arrow away from it |
| Cryo Nova | a snow crystal opens on the ground, spikes of ice stand on its edge; crystals grow on what it froze | splinters of ice |
| → Permafrost | a hexagon of ice with six pillars; what it froze stands in a square block | a hexagon |
| Chrono Field | a clock under the ship, its hand runs backwards, its rim is the time left | |
| → Haste Field | arrows race round the ship, fewer as the time runs out; lines of speed behind it | |
| Annihilation | a star of eight rays opens over the whole field, hollow, so that shots stay visible | a cross of the sun |
| → Focused Annihilation | a sight closes on every target, then a needle of light | the sight |
| Midas Protocol | a great coin turns over the ship; ten coins circle it, one less with every tenth of the time | |
| → Insight Rush | an eye opens over the ship; eight runes circle it | |
| Gravity Well (module) | rings sink into a small dark lens | a spark |
| Chain Reactor (module) | an atom: three orbits and what flies on them | |

## How it works

| Piece | Where | What |
|---|---|---|
| Kind | `Arms.kindOf(w)` | the name of a look: the weapon's key (`nova`), with its form (`nova.sunder`), with the evolution of that form (`novaE.sunder`), or the ultimate's key (`meteor`, its variant `meteorV`). The game writes it on what it fires: `k` on bolts, beams and hazards |
| Inks | `PAL` in `arms.js` | two or three colours a kind for each look: `[original, comic, tarot]` |
| Pictures | `PD` | small shapes that point along +x, baked once a look and colour at double size: shots, muzzles, marks, plates |
| Outlines | `teeth`, `tongues`, `fronts`, `shards`, `rays`, `cracks` ... | large shapes of radius 1 that are drawn at any size without blur: rings, stars, blows |
| Pieces | `add`, `pp`, `ringP`, `raysP`, `web`, `circ` | everything that lives for a moment: position, age, an outline or a picture |
| Events | `muzzle`, `hit`, `burst`, `pulse`, `cast`, `land`, `block`, `charge`, `thaw`, `evolve` | the game says what happened; tables (`MZ`, `HIT`, `PULSE`, `CAST`) say what it looks like |
| What lasts | `shots`, `missiles`, `beams`, `orbs`, `gear`, `shield`, `hazard`, `frost`, `burn`, `sunder`, `fields` | drawn from the game's own state in every picture |
| Solid sprites | `a_…` in `sprites.js` | painted, lit and baked like all others, in slices, before they are needed (`Arms.want`): at the menu for the chosen ship and abilities, in a run when a weapon is picked |
| Icons | `icons.js`; `wIcon(k, w)` in `game.js` | the icon of a weapon as it stands: evolution, form, variant, else its own |

- **The order in `render()`:** `Arms.begin` → `under` (craters, ice, the clock) → pickups → `hazard` → hostiles, with `frost`, `burn` and `sunder` on
  them → `shots`, which first draws the blows and calls, then the bolts → `missiles`, `beams`, `orbs` → the ship with `gear` and `shield` → `FX`
  (explosions, smoke) → `over` (marks, falling rocks, the storm cloud) → **hostile shots** → bars and numbers.
- **Three layers for pieces** (`p.u`): 1 on the ground, under the hostiles; 2 over the hostiles and under all that flies and the ship (rings, rays, cracks,
  claws, small suns, the great star, sights, the coin); 0 over everything of the pilot (marks where something strikes, sparks, debris).
- **`fx.js` keeps what belongs to nobody:** explosions, smoke, hostile shots, glow, numbers, the trail of the ship.
- **Light and ink.** The Original look adds up light and lets it fade. A printed look lays flat colour with a dark line round it, and where light would
  fade the shape gets **thinner** (`step`: eight thicknesses). All of it is wrapped in `Theme.raw`, so the pen of `themeart.js` stays off.
- **A printed picture is cut to its painted part** (`boxOf` in `sprites.js`, the end of `bake` in `arms.js`). Half of a square picture of a thin thing is
  empty, and a picture costs what it covers: ten crescent blades cost more than all rings together before. The Original look keeps the whole square,
  because its light reaches into the corners.
- **No chance from the flight.** `dice()` is a stream of this file's own; `fx.js` has one too since 3.4. Before that the effects asked `Math.random()`, and the
  level of detail changed how a seeded flight went on.

## Readability

- Hostile shots are drawn last of all that moves, in the Original look on a small dark bed. Measured in the thick of a fight at wave 24 with six evolved
  weapons and three ultimates (960 shots a look and release, contrast between a shot's ring and what lies round it):

  | Shots that can hardly be told (contrast under 20 / under 30) | Original | Comic | Tarot |
  |---|---|---|---|
  | 3.3 | 0.1% / 0.6% | 1.4% / 2.6% | 0.5% / 0.8% |
  | 3.4 | 0.1% / 1.3% | 0 / 0 | 0 / 0 |

- **The ship is always seen.** Everything that starts at the ship and is larger than she is lies under her: rings, the great star, sights, the bite of a
  dragon that strikes right at her. The test compares every solid pixel of the hull under 22 blows and calls.
- **No ink of the pilot is near the red of hostile fire.** The nearest are 22 (Original), 40 (Comic) and 31 (Tarot) apart (CIE Lab); the test wants 20, 35 and 28.
- The great calls are hollow (Annihilation, Chrono Field) or lie on the ground (Cryo Nova, craters).

## How much is drawn

| | Level 0, High | Level 1, Medium | Level 2, Low | Level 3 |
|---|---|---|---|---|
| Marks at once | 260 | 160 | 90 | 46 |
| Rings, blows and calls | up to 700 pieces together with the marks, at every level: they tell what happened |
| Soft edges, wakes, ribbons, extra sparks | all | all | some | none |

- **Reduced effects** (Settings): no star over the whole field, only its ring; no wakes, no ribbons, no blast of the Chain Reactor; fewer sparks. Marks,
  rings and fields stay, because they tell what happens.
- Pictures: at most 151 are kept (5.0 MB in the Original look, 2.4 to 2.6 in print, if a flight could hold everything); a real flight needs up to 32 (1.7 MB). The fourteen
  solid sprites take 2.0 to 2.2 MB.
- **Time.** A picture in the thick of wave 34 with six weapons and three ultimates, each called every three seconds, against 3.5, drawn by the processor alone. The range is
  what several rounds gave:

  | | the endings of 3.5 | with other forms | the new endings |
  |---|---|---|---|
  | Original | ×1.28 to ×1.31 | ×1.22 to ×1.39 | ×1.08 to ×1.11 |
  | Comic | ×1.20 to ×1.27 | ×1.23 to ×1.43 | ×1.09 to ×1.10 |
  | Tarot | ×1.36 | ×1.35 | ×1.14 |
  | Original, lowest level | ×1.12 to ×1.21 | ×1.12 to ×1.17 | ×1.09 to ×1.15 |

  The limit is ×1.35, and three of these scenes touch it. Left as it is: such a flight (every slot bought, everything evolved, a third ultimate that no player can have) is
  the worst case, about half of the difference is not the weapons but foes that live longer (more damage numbers, more of the big ones), and a slow phone goes down a level
  by itself. The dearest new thing is the Live Grid, 1.4 ms of 20. The numbers of 3.4 against 3.3 were ×0.78 to ×1.27.

  Release 4.0.1 against 4.0, two rounds, the same limit:

  | | Kingslayer, Supernova, Rail Dragons, Halo, Solar Flare, Pulsar | Halo, Faultline, Live Grid, Rail Dragons, Supernova, Riposte | Corona, Shrapnel, Wyvern Pair, Citadel, Faultline, Comet Hull |
  |---|---|---|---|
  | Original | ×1.24 | ×1.03 to ×1.06 | ×1.17 to ×1.20 |
  | Comic | ×1.18 to ×1.19 | ×1.10 to ×1.20 | ×1.19 to ×1.23 |
  | Tarot | ×1.18 to ×1.30 | ×1.20 to ×1.22 | ×1.09 to ×1.21 |
  | Original, lowest level | ×1.25 to ×1.26 | ×1.09 to ×1.15 | ×1.15 to ×1.20 |

  Each ending alone, among 70 foes that cannot die, on a picture of 5.8 ms: the Rail Dragons with a Pulsar cost 7.4 ms more (Dragonfire 5.5), the Citadel 6.5 (5.5), Solar Flare 6.3 (2.3),
  the Halo of Ruin 5.1 (5.0), the Live Grid 4.9 (4.3), Faultline 4.8 (3.5), all others 0.3 to 3.7. Solar Flare is the one that grew: its ground burns until the next ring, a large area,
  which is dear for a processor and cheap for the graphics chip of a phone.

## Rules for changes

1. **A new weapon, form, evolution or ultimate** needs a line in `PAL`, a mark in `HIT`, and what belongs to it: a muzzle in `MZ` and a picture in `shotPic`, a
   beam in `beams`, a ring in `PULSE`, a call in `CAST`, a field in `hazard` and `land`; and an icon in `icons.js` with its colour in `style.css` and its fill
   in `themes.css` (`--icf`). Nothing falls back silently: `arms.js --only kinds,shapes` fails without them.
2. **The outline tells it.** Two kinds of a sort may share at most 72% of their outline, whatever their colours. Things that flicker are compared at two fixed moments
   (`arms.js` measures at a step of ten and 0.07 seconds later): before 4.0.1 the flicker made shapes look more different than they are, and five pairs that were too
   much alike went unseen.
3. **No red**, and nothing round and glowing with a white heart: that is a hostile shot.
4. **What starts at the ship and is larger than she is goes to layer 2** (`p.u = 2`; `ringP`, `circ`, `raysP` and `web` do it by themselves).
5. Nothing here reads or writes the game's state except its own fields on bolts and beams (`h`, `hx`, `q`, `qs`, `ml`, `sd`, `far`).
6. A function that draws hands the canvas back as it was, whatever numbers it gets.

## Tests

`node tools/bot/arms.js` (about four minutes; its parts run in the regression):

| Part | What it proves |
|---|---|
| `kinds` | the game's tables and `arms.js` know the same 51 kinds; every icon there and no two alike; the Build view shows what a weapon has become |
| `play` | the real game, one kind at a time in all looks: muzzle, shot, mark and blow carry its own name and no other; it can be seen and fills at most 35% of the screen (ultimates 50%) |
| `shapes` | 72% rule for shots, muzzles, beams, arcs, what circles, pulses, marks, calls, fields, blows, plates and what lies on a foe, at the highest and the lowest level, in all looks |
| `odd` | 73,440 drawings with odd ages, sizes and angles: no error, the canvas handed back, `Math.random()` never asked |
| `levels`, `memory` | the limits above |
| `ready` | the solid sprites are baked before they are needed, also without idle callbacks (Safari) |
| `cut` | in print no sprite and no small picture loses a pixel to its cut |
| `seen` | hostile shots stand out in every look, no ink of the pilot is near their red, no blow or call covers the ship |
| `flight` | 48 comparisons of seeded flights with everything there is: looks, levels, Reduced effects, and nothing drawn at all |
| `speed` | only with `--old DIR`, alone on a quiet machine, `--look comic` for one look (a minute each): the cost of a picture against another build |

Fourteen faults put in on purpose (a borrowed icon, a recoloured beam, a missing muzzle, hostile shots under the effects, a blow over the ship, a picture
cut too close ...) were all caught.

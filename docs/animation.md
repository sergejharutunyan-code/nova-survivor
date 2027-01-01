# Animations: every hostile moves (release 3.3)

Owner request of 2026-12-24: "Work on the vfx, start by adding animations to enemies. Also, why are some bosses looking exactly alike?"

- All 19 hostiles (and the Nautilus's hatchlings), all 12 sector bosses and all 7 finales move in parts: legs walk by the way covered, wings
  beat, tentacles wave, jaws open, barrels kick back, eyes follow the pilot.
- **A pose is a warning.** Before a shot, a dash, a heal or a boss attack the creature visibly winds up; then it strikes; then it recovers.
- They flinch when hit, show their damage, pop up when they are born in view, and break into their own parts when they fall.
- The **Maps** sheet shows the hostiles the pilot has met alive.
- It works in the three looks (Original, Comic, Tarot) and on the three maps.
- **Nothing here changes a rule.** The same seeded flight gives the same numbers with and without the animations (`anim.js --only flight`),
  and the same numbers as release 3.2.

## Why six bosses looked exactly alike

The six sector bosses of the Frontier had different names, colours of attack and attack patterns, but no drawing of their own. All six were
drawn with one picture, `boss`, a leftover of the first version, and the bonus map reused them. The Veil's bosses and all finales always had
their own. Now every row of `SECTOR_BOSSES` names a body:

| Boss | Body | What it does before and in its attack |
|---|---|---|
| Rim Marauder | a carrier with two pincers | bay doors slide open, pincers spread: the escorts come |
| Ion Warden | three rings around a core | the rings tumble faster and faster, arcs flash: a volley |
| Crimson Ram | an armoured ram's head with engines | digs in, head down, then the charge with after-images |
| Void Maw | six petals and two crowns of teeth | the petals shut, then fold back and the teeth grind while it pulls |
| Forge Tyrant | a tracked fortress with four mortars | the turntable swings, the furnace glows, the barrels kick one by one |
| Horizon Eye | a lidded eye | follows the pilot, narrows, then opens wide and looks along its beam |

`anim.js --only bodies,waves` fails if two sector bosses or two finales of a map ever share a body again, or if two pictures are nearly the same.

## How it works

| Piece | Where | What |
|---|---|---|
| Groups | `sprites.js`, the `draw…` painters | `P.on('wL')` says to which part the following strokes belong. The whole picture takes every group, so a still sprite is what it was, pixel for pixel |
| Rigs | `anim.js` `RIG`, `sprites.js` `rig…` | the layers of a creature, back to front: group, light steps, pivot, how often it is placed around the centre. Each layer is baked alone, cropped, and keeps the light from the upper left while it turns |
| Poses | `anim.js` `POSE` | one function per creature: puts its layers where they belong at this moment |
| The state | `e.an` | what a pose needs to remember: its clock, the way covered, wind-up `up` 0…1, `kick` 1→0 after a shot, the boss phase, the hit, the damage, where the pilot is |
| The game | `game.js` `render()` | `Anim.begin` → `Anim.wrecks` → for each hostile `Anim.pose`, shadow, `Anim.draw`, `Anim.mask` (a hit, frost); `Anim.down(e)` when it falls |
| A boss comes in, a boss falls | `stage.js` | since 4.0.2 `Stage.pose` has the last word on a boss that is on its way, and `Stage.plan(e)` tells `Anim.down` which part leaves when (`docs/boss-moments.md`) |

- **Reading the game, not telling it.** A pose looks at the fields the game keeps anyway: cooldowns (`CD`), the dash and boss phases, health,
  speed. Nothing is written back, and nothing takes from `Math.random()`.
- **Bending parts** (tentacles, arms, lids) are painted in 4-14 shapes. Between two shapes `rigPick` turns and stretches the picture, so five
  shapes move like fifty.
- **Baking.** The parts of the chosen map's hostiles bake while the menu is open, those of a boss during the wave before it, in slices of 0.5 to
  0.7 ms on average (95 of 100 under 2.5 ms, the longest 16 to 19 ms), at most 12 ms of idle time at once and a steady 5 ms where the browser has
  none. Until a creature's parts are ready, its still picture moves as a whole. The parts of a boss that is gone are freed.
- **Budget.** `BUDGET` limits the layers in one picture: 620 at level 0, 160 at level 1, none at level 2; 40% less with Reduced effects. Elites may
  go beyond it by half (`ELITE`), bosses always move. Whoever finds no room is drawn as its still picture that turns and sways as a whole. A
  creature that has its layers keeps them a little longer, so nobody flickers between the two.
- **A slow device gives up the moving parts first** (`QA.anim` in `game.js`). Only when that is not enough do the quality levels take effects,
  resolution and hostiles away, as before 3.3. At level 2 everyone but the boss is painted exactly as in 3.2, pixel for pixel, a picture costs
  what it cost then, and no parts are baked for hostiles that stay still. A device that is far too slow (more than 36 ms a picture) goes there
  in one step. On the way up the parts come back last. The settings High, Medium and Low fix the levels 0, 1 and 2.
- **Why elites have a limit too.** With their affixes they can be a third of a full field at a high Threat Level: 58 to 67 of 200 hostiles, up to
  223 layers. While they always moved, that field cost 1.4 times as much as in 3.2 even at level 2.
- **Reduced effects:** no wrecks, no after-images, no trembling, nothing moves in the Maps sheet. The poses stay, because they warn.

## Rules for changes

1. A new hostile needs: groups in its painter, a line in `RIG`, a function in `POSE`. Its layers at rest must give its still picture
   (`--only bodies` compares them).
2. A new boss needs its own `sprite`, and a wind-up that can be seen (`--only poses` compares a creature that winds up with one that does not).
3. A pose sets only the slots of its layers and `b` (the body): turn `r`, shift `x y`, scale `sx sy`, shape `f`, alpha `a`. All of them start at
   rest in every picture. What must be remembered goes to `a.k1`, `a.k2`, `a.k3`.
4. Use the creature's own clock `a.t`, never the real time: it stands still in the pause and slows down with the slow motion.
5. No `Math.random()`: `hash(n)` gives a fixed value for a number.
6. Mind the memory: light steps × size × layers. `--only memory` prints what each map and the largest boss keep.
7. In the printed looks every layer is inked by itself, in the tones of the whole sprite (`print(M, img, key, part)` in `theme.js`), so the parts of
   one creature keep one paper and one ink.

## Numbers

| | Original | Comic, Tarot |
|---|---|---|
| Memory for a map's hostiles (Frontier / Veil / Last Line) | 6.8 / 14.1 / 20.7 MB | 1.2 / 3.8 / 4.9 MB |
| Largest boss | 7.3 MB (Forge Tyrant) | 5.3 MB (Horizon Eye) |

Time for one picture with 80 and with 160 hostiles on the field, painted in software on the development machine; the same crowd in 3.2 and in
the three levels of 3.3, in turn, median of 144 pictures each. A phone paints with its graphics chip; that was **not** measured.

| Look, map | 3.2 | Level 0 | Level 1 | Level 2 |
|---|---|---|---|---|
| Original, Frontier | 8 / 14 ms | 16 / 29 ms | 15 / 24 ms | 8 / 14 ms |
| Original, Veil | 22 / 42 ms | 32 / 57 ms | 29 / 45 ms | 18 / 35 ms |
| Comic, Frontier | 8 / 13 ms | 14 / 23 ms | 16 / 20 ms | 9 / 12 ms |
| Comic, Veil | 13 / 25 ms | 17 / 34 ms | 16 / 30 ms | 14 / 26 ms |
| Tarot, Frontier | 7 / 11 ms | 12 / 22 ms | 11 / 19 ms | 7 / 12 ms |
| Tarot, Veil | 13 / 25 ms | 16 / 35 ms | 15 / 28 ms | 13 / 25 ms |
| Original, Frontier: 200 hostiles, a third of them elites | 22 ms | 45 ms | 38 ms | as in 3.2 |

- One value moves by up to a third from run to run, in both builds. All parts moving cost 1.2 to 2.2 times as much as 3.2, level 2 between 0.8 and
  1.2 times and 1.0 in the middle. The last row's level 2 was measured on its own page against 3.2, seven runs: 0.90 to 1.12, 1.00 in the middle.
- The script's share grows from 0.3-1.1 ms to 0.7-2.4 ms a picture. The rest is painting: a turned picture costs software painting about twice
  as much as an upright one, and one in parts about as much as a turned one. Until 3.2 grunts, swarms, brutes and tanks were always upright, so
  the Frontier pays more than the Veil, whose creatures always turned.

## Checks

`node tools/bot/anim.js`, eleven parts: bodies, waves, poses, flight, slices, run, crowd, levels, falls, memory, maps. They are part of
`tools/regress.js`. `node tools/previews.js` draws the pictures of the README anew: the sprite atlas, the hostiles, the bosses, and
`docs/hostiles.jpg`.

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

- **Reading the game, not telling it.** A pose looks at the fields the game keeps anyway: cooldowns (`CD`), the dash and boss phases, health,
  speed. Nothing is written back, and nothing takes from `Math.random()`.
- **Bending parts** (tentacles, arms, lids) are painted in 4-14 shapes. Between two shapes `rigPick` turns and stretches the picture, so five
  shapes move like fifty.
- **Baking.** The parts of the chosen map's hostiles bake while the menu is open, those of a boss during the wave before it, in slices of about
  half a millisecond (at most 12 ms of idle time at once, and a steady 5 ms where the browser has none). Until a creature's parts are ready,
  its still picture moves as a whole. The parts of a boss that is gone are freed.
- **Budget.** `BUDGET` limits the layers in one picture per quality level (620 / 300 / 140 / 50; 40% less with Reduced effects). Whoever finds no
  room is drawn as a still picture that sways as a whole; bosses and elites always move. A creature that has its layers keeps them a little
  longer, so nobody flickers between the two.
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

## Numbers

| | Original | Comic, Tarot |
|---|---|---|
| Memory for a map's hostiles (Frontier / Veil / Last Line) | 6.8 / 14.1 / 20.7 MB | 1.2 / 3.8 / 4.9 MB |
| Largest boss | 7.3 MB | 5.3 MB |

@@PERF@@

## Checks

`node tools/bot/anim.js`, ten parts: bodies, waves, poses, flight, slices, run, crowd, falls, memory, maps. They are part of `tools/regress.js`.

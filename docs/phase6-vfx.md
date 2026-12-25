# Phase 6: visual effects

The order of work the owner asked for on 2026-12-24: hostiles first, then the rest. Status and exit tests are in `ROADMAP.md`.

| Step | What | State |
|---|---|---|
| 6.1, 6.2 | Every hostile, sector boss and finale moves in parts; six new bodies for the Frontier's sector bosses | released as 3.3, `docs/animation.md` |
| 6.3 | Weapons, ultimates and hits: 42 kinds, each with a shot, a mark, a blow and an icon of its own | released as 3.4, `docs/arms.md` |
| 6.4 | Boss moments: an entrance per boss, a fall in stages, a sky that answers | next |
| 6.5 | The pilot's ship: moving parts, thrust that follows the stick, damage you can see | open |

## 6.3 Weapons, ultimates and hits (3.4)

What was planned on 2026-12-25, and what became of it:

| Planned | Built |
|---|---|
| a source of chance of their own for all effects, first of all | `fx.js` and `arms.js` each have one. A seeded flight is the same at every level of detail and in every look |
| a shot, a trail and a hit for each of the seven weapons and their evolutions | yes, and for the evolved forks as well |
| forks with a shape of their own | yes: six forks, six evolved forks |
| (not planned) ultimates | added after the owner's request: seven calls, seven variants, two modules |
| (not planned) icons | twenty new ones; evolutions, forks and variants had borrowed the icon of their weapon |
| the Nova bends the star field, foes flinch in the ring's direction | not built. Foes flinch since 3.3 (`anim.js`); bending the backdrop costs a second pass over the whole screen |
| a recoil of the ship, an aiming line before the Rail Beam | not built: the line would promise a shot the player cannot time. The ship belongs to 6.5 |
| contrast of hostile shots measured, not judged | yes, and it changed the order of drawing: hostile shots now lie over everything the pilot fires |

Everything else is in `docs/arms.md`.

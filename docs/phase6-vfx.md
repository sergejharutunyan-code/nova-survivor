# Phase 6: visual effects

The order of work the owner asked for on 2026-12-24: hostiles first, then the rest. Status and exit tests are in `ROADMAP.md`.

| Step | What | State |
|---|---|---|
| 6.1, 6.2 | Every hostile, sector boss and finale moves in parts; six new bodies for the Frontier's sector bosses | released as 3.3, `docs/animation.md` |
| 6.3 | Weapons and hits | next, planned below |
| 6.4 | Boss moments: an entrance per boss, a fall in stages, a sky that answers | open |
| 6.5 | The pilot's ship: moving parts, thrust that follows the stick, damage you can see | open |

## 6.3 Weapons and hits

### What is there today (3.3)

- One muzzle flash (`FX.muzzle`) and one hit spark (`FX.hit`) for every weapon; only the colour differs.
- Blaster and Scatter share one bolt (`FX.drawBolt`). The evolved Blaster, "astral lances that pierce through everything", is that bolt with a radius of
  8 instead of 6. The evolved Scatter's pellets look like the plain ones until they burst.
- Homing missiles have a sprite and a flame but no smoke; the evolved ones fly the same.
- Nova and its two forks are rings in different colours, the Rail Beam and its forks one beam in different colours. The evolved Nova's great seventh
  pulse is the same ring, only larger.
- All of it asks the game's own `Math.random()`. So the detail level of a device, and the look, change how a seeded flight goes on. The tests get
  round it by giving the effects their own source (`themes.js`, part `flight`).

### What it shall be

| Weapon | Shot and trail | Hit | Evolved |
|---|---|---|---|
| Plasma Blaster | a bolt that stretches as it leaves the barrel | sparks back along the line of fire, a short burn mark on the hull | lances: long, with a white spine and a wake that stays for a moment; they leave through the far side of what they pierce |
| Scatter Cannon | round pellets that cool from white to amber on their way; a broad fan of muzzle fire, the ship recoils | dents: a flat fan of splinters away from the pilot | pellets with a burning core, a small ring of fire at each impact |
| Homing Swarm | a thin line of smoke that bends with the twirl | a round burst with two or three splinters of the casing | dragon heads instead of missiles, a trail of embers |
| Aegis Orbs | a wake on the orbit | a flash on the side of the hostile that was struck | blades that turn, a closed ring of light at full speed |
| Nova Pulse | the ship draws light in, then lets go; the ring bends the star field a little | everything it passes flinches in the ring's direction | a corona with flares; the seventh pulse announces itself |
| Rail Beam | a thin aiming line for the last tenth of a second, then the beam; it frays as it fades | a hole of light on both sides of the target | three beams out of one prism in front of the ship |
| Forks | Overpressure and Sunder, Lance and Chain, the orb forks: a shape of their own, not only a colour | | |

### Rules

1. Drawing only: no number, hit box or timing changes. The aiming line and the recoil are pictures.
2. The effects get a random source of their own first, before anything else changes. From then on a seeded flight is the same at every level of detail.
3. Readability before beauty: hostile shots and marked areas stay the brightest things on the field. A full late field is the test picture, not an empty one.
4. Budget per picture and by level, as in 3.3. A slow device keeps today's drawing.
5. Three looks: Comic gets drawn bursts and speed lines, Tarot rays and stars. New drawing goes through `FX`, so that the looks can answer it.
6. Reduced effects: no recoil, no bending star field, no wake that stays.

### Checks

- The same flights in all looks and at all levels of detail: equal to the last digit.
- A picture of every weapon, fork and evolution on one sheet, in the three looks; two of them may not look alike without their colours.
- Late crowds with all six weapons evolved: at most 1.35 times today's time per picture, at the lowest level 1.0 times.
- Hostile shots against the brightest weapon: contrast measured, not judged.

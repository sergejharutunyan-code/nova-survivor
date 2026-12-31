# Boss moments: an entrance and a fall for every boss (draft)

Roadmap 6.4. Notes from reading the code of release 3.5 on 2026-12-25. **Nothing is built or decided.** Owner, 2026-12-26: "I want to revisit your suggestions about
boss entrances after reviewing the weapon evolutions and forks." In the draft of the two-year plan they come with release 4.1.
Since 2026-12-31 there is a sketch of three of them, with a plan for all nineteen, outside the game: `tools/sketches/bosses`.

## What happens today
- Arrival. Sector boss: `spawnBossEvent()` → `spawnBoss()` (game.js ~830, ~760): the boss is put beyond the edge of the view like any hostile and flies in;
  shake 14, `SFX.boss()`, one line of text with its name and hint. Finale: `spawnUltra()`, shake 18, the same sound, one line of text.
  Hostiles far away are cleared (`clearForBoss`). All 19 (12 sector bosses, 7 finales) arrive in the same way.
- Fall. `killEnemy()` (game.js ~2080): `FX.explosion` x2.6 (finale x4), the pilot's own kill effect, `Anim.down(e)` lets it fall apart in one go,
  shake 12, `SFX.bossDown()`, one line of text, the cache drops at the place of death.
- The sky (`Space.drawPlay`) knows only the sector. It does not react to a boss.

## Rules that must hold
- Rules unchanged: a boss is dead for the rules at the same moment as today (coins, keys, cache, wave clock). Everything after that is a picture.
- The same seeded flight in all looks and with effects on or off: own dice (`FX.dice`), no `Math.random()`, no change of `dt` inside `step()`.
  A held or slowed picture may only live in the frame loop (`frame()`), never in `update()`.
- Reduced effects: no hold, no flash, no moving sky; name card only.
- One thumb: a hold may not swallow the stick; the ship must stand where the thumb expects it afterwards.
- Budget: no picture larger than today's rigs, no more than 1.35 x the frame time of the original on the same map.

## Idea, in three parts
1. Entrance: 1.2 to 1.8 s while it flies in, one motif per boss (the Ram ploughs through debris, the Eye opens in the sky, the Serpent circles the
   edge of the screen, the Forge drops out of a gate ...), name card with its hint. The first volley already waits 2 s today, so nothing has to be delayed.
2. Fall in stages: shudder and small blasts at the joints (0.5 s) → parts leave in an order of its own (0.6 s) → core bursts, a ring in its colour,
   the sky lights up (0.4 s). Finales longer, with a short slow motion of the picture.
3. Sky: light and dust take the boss's colour while it lives, get darker with its last phase, and clear when it is down. Comic: panel burst and sound word;
   Tarot: its card is turned over.

## To check first
- how long the way in from the edge takes on each map and view (Wide!), for each of the 19;
- whether two finales at once (Threat 10) can share the stage;
- Last Line: bosses come from above in the bonus map, entrance has to follow the lanes.

## Hook points (read on 2026-12-25, build e985004)
- `spawnBossEvent()` is the one place where every boss starts (sector and finale, all maps, Threat 10 twins): `clearForBoss()` ->
  `Anim.boss(keys)` (already baked in the wave before) → `spawnBoss()` or `spawnUltra()` per key → shake, `SFX.boss()`, toast.
  An entrance can start here with one call per boss (`Stage.enter(e, def)`), after the toast; it reads `e.x, e.y, e.color, e.pk/e.sk/type`.
- `killEnemy(e)` with `e.boss` is the one place where every boss ends. `Anim.down(e)` already copies what it needs for the falling parts, so a
  staged fall is a longer version of the same copy; `FX.explosion` x2.6 / x4 and the shake would move into its last stage.
- The cache drops at `G.p2BossX/Y` when the wave ends: the core burst must be over before the cache panel opens (measure the shortest gap).
- `e.inb` is only the rush of newcomers in the Wide view (0 in Normal), so an entrance needs its own clock (`C.wt` of the frame loop), not `inb`.
- What a fall is today (anim.js `down`, `wrecks`): the body shudders for 0.6 s and flickers, its own parts leave after 0 to 0.55 s in a random order,
  all gone after 1.55 s. So the parts are there; what is missing are stages, an order that fits the boss, and a sky that answers.
- Texts: the name card can take over the toast (name + hint). The toast stays for reduced effects.

## Measured on 2026-12-31 (release 4.0.1, phone 390 × 844, normal view, ship standing still)
Twelve boss waves of both maps, each from four sides, nine rounds, 432 arrivals (`tools/sketches/bosses/arrivals.js` flies one round; one round alone gives 29 to 33 of 48 early attacks):
- **0.7 to 10.2 seconds** from the announcement until the boss is in view, 4.1 s in the middle. From the right 7.1 s in the middle, from above 5.2 s, from below 2.3 s. The line of text with its
  name and hint is gone after 2.4 s: four of five bosses come into view later than that.
- **In 284 of 432 arrivals, two of three, its first attack began before it was in view**: every sector boss of the Frontier from every side (after 2.2 s, the Ram after 2.4 s), those of the Veil
  from the right and from above (the Volt Serpent never), the finales in 32 of 72. `updateBossPattern` asks for a distance under 720 px, "only when it can be seen", but a phone shows 195 px to each side and 422 px up and down.
- Nothing points at a boss that is out of sight.
- The white flash of a fallen boss flickers 9.5 times a second for half a second (`cos(t * 60)` in `wrecks`, anim.js). Large areas should not flash more than three times a second: one swelling glow instead.

So an entrance needs two acts, a sign at the edge and then the entrance itself, and four small changes of the rules, which have to be measured in flights:
1. every boss is at the edge about two seconds after it is announced, from whatever side; 2. it covers the last bit in a way of its own, and that is its real way (what you see is what you hit);
3. no attack before it is in view, the first one about a second later; 4. the victory picture of a finale waits for its fall.
The sign keeps clear of the buttons (top right) and the bars. The bar over a boss comes when its name card has settled.

## One motif per boss (paper only)
| boss | way in | fall |
|---|---|---|
| Rim Marauder | two escorts' lights first, then he pushes through between them | armour plates blow off front to back, the bridge last |
| Ion Warden | arcs jump along the edge of the screen and gather where it comes in | the ring breaks, sparks run round it once, then it goes dark |
| Crimson Ram | a red lane lights up, debris is thrown aside, he brakes hard | the horn snaps, the engines run away with him, blast |
| Void Maw | stars bend towards one point, the maw opens out of it | it swallows itself: parts are pulled in, then thrown out |
| Forge Tyrant | a glowing gate, hammer sparks, he steps out | the furnace overheats, plates turn white, blast in three |
| Horizon Eye | a slit of light at the edge, the lid opens | the iris cracks, the lid closes for good |
| Tide Matron | rings of water roll in ahead of her | rings collapse inwards one after another |
| Coral Tyrant | spines grow in from the edge | he crumbles from the spines to the core |
| Volt Serpent | its glow runs once round the edge of the screen | segment after segment from the tail, the head last |
| Dread Manta | a shadow passes over everything, then it comes from the other side | it folds its wings and sinks |
| Brood Mother | eggs drift in, then she does | the brood pouch opens, small lights swim away (no enemies) |
| Deep Lantern | the view dims, one lamp comes on | the lamp flickers, goes out, comes on once more |
| The Overlord | three gates at once, he is in the middle one | throne parts drop off, the crown last |
| The Warden | a cage of light closes round the view and opens | its bars burst one by one |
| The Colossus | steps: the picture jolts three times before he is there | he kneels, breaks at the joints, falls towards the pilot's side |
| The Leech | veins grow in along the edge | it dries out: colour leaves it, dust |
| The Leviathan | its back passes through the view twice before the head comes | from the tail to the head, twice as slow as the Volt Serpent |
| The Kraken | arms reach in from two sides, then the body | the arms let go one after another, the eye goes out |
| The Abyss Queen | a train of small lights opens like a curtain | the mantle tears, her lights scatter |
In the Last Line all come from above, along their lane; the motif is squeezed into the upper third.

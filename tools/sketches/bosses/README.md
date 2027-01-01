# Sketch: how a boss comes, and how it falls

**Built for all nineteen bosses since release 4.0.2:** `stage.js` in the main folder, the rules in `game.js` (`ARR`, `BOSS_WAY`), everything about it in `docs/boss-moments.md`. What follows is the
sketch of 2026-12-31 as it was shown.

A sketch, not a part of the game. Nothing here is loaded by `index.html`, and no rule of a release depends on it. It shows three bosses (Crimson Ram, Horizon Eye,
The Colossus) with a sign at the edge, an entrance and a fall, for the owner to judge (shown on 2026-12-31). Measurements and reasons: `docs/boss-moments.md`.

| File | What it does |
|---|---|
| `stage.js` | the show: sign, entrance, fall. Its own source of chance. `Stage.enter/fall` start it, `begin/sky/over` draw it, `push/hush/hold/bar/pace` are the four changes of the rules |
| `card.js` | the name card, on the clock of the run |
| `wire.py <folder>` | makes a copy of the game outside the repository with the sketch built in. Every place it changes is asserted, so it stops when the game has moved on |
| `film.js <folder> <out> <ram\|eye\|colossus>` | records one boss: `--at "-1,0,0.4"` for stills, `--from start --to 6` for a film, `--look comic\|tarot`, `--calm`, `--nohud`. Times count from the moment the boss is in view |
| `films.sh <folder> <name> <out> <boss...>` | records films and packs them as mp4 |
| `arrivals.js` | measures today's arrivals: 12 boss waves from 4 sides, how long until in view, and when the first attack begins |

`node` needs Playwright: `NODE_PATH=$(npm root -g)`.

## Where it hooks into the game

- **Sky** right after `Space.drawPlay`, **above everything** beside `p2DrawCacheArrows`, **the boss itself** in the loop over the foes (shift, shade), **the name** as DOM like the toast, so that it follows the look.
- **Start** in `spawnBossEvent` and where a finale spawns, instead of the toast. **Fall** in `killEnemy` instead of the big explosion; `wrecks` in `anim.js` waits for it (`hold`).
- **Slow motion** of a finale's fall is a factor in `frame()`. The steps stay the same, so rules and seeds do too.
- The sign keeps clear of the buttons (top right, 60 px wide down to y = 170) and of the bars. No boss should come in through that corner.

## All nineteen, on paper

Not decided. The parts named here are moving parts the bodies already have (`RIG` in `anim.js`), so no body has to be drawn again. Every sign must be told apart in half a second, also in grey.

### Frontier

| Boss | Sign at the edge (2.2 s) | Way in | Its pose | Its name | Fall |
|---|---|---|---|---|---|
| Rim Marauder (the first boss anyone meets: plain) | two running lights left and right of the spot, in turn | 90 px/s, steady | plates (`pL`, `pR`) fold out, discs (`dA`, `dB`) start to turn | pushed in by two bars from both sides | plates off left and right, then the bridge (`br`); one blast |
| Ion Warden | small arcs jump along the edge and meet at the spot | drifts, 70 px/s | rings (`rF`, `rN`) stand still, snap apart, spin up | letters light up one after another | a ring breaks, a spark runs round it once, the core (`co`) goes dark |
| Crimson Ram | red lane, rubble (**sketched**) | dash, 520 px/s for 0.34 s | head down, engines (`eL`, `eR`) full | slams in from its side | engines tear loose, blast |
| Void Maw | the stars near the spot bend towards it | is simply there: grows from 0.2 to 1 in 0.7 s | jaws (`ja`) closed like an iris, then open | drawn in to a point, then back out | teeth (`t1`, `t2`) are pulled in, a dark dot, a ring outwards |
| Forge Tyrant | an upright gate of heat, sparks in the beat of a hammer | one step per beat, three steps | bars (`ba`) lift, furnace (`fu`) opens | stamped in two beats | bars burst off, plates turn white, blast in three |
| Horizon Eye | a slit of light that searches (**sketched**) | glides, 105 px/s | lids (`lU`, `lD`) go up, one long look | opens like a lid | light through the cracks, the lid closes |

### Veil

| Boss | Sign | Way in | Its pose | Its name | Fall |
|---|---|---|---|---|---|
| Tide Matron | three rings of water roll in | rides in on the third | skirt (`f1`, `f2`) runs up like a wave | rises like a waterline | rings collapse inwards |
| Coral Tyrant | spines grow in from the edge | pushes through, spines break off | thorns (`th`) out all at once | letters grow from below | crumbles from the thorns to the hull (`hu`) |
| Volt Serpent | a glow runs once round the whole edge | follows the glow, on its curve | jaws (`jL`, `jR`) wide | the glow writes it | tail first, link by link, the head last |
| Dread Manta | a shadow passes over the whole view | from the opposite side | one full beat of its wings (`wL`, `wR`) | sweeps by from side to side | folds its wings and sinks |
| Brood Mother | five eggs drift in | behind them, slow | arms (`ar`) unfold | swells once like a breath | pouches (`sa`) open, small lights swim off (no foes) |
| Deep Lantern | the view dims to two thirds, one lamp comes on | the lamp first, the body fades in behind it | lamps `l1`, `l2`, `l3` one after another | lit where the lamp hangs, then whole | the lamps go out, the last comes on once more |

### Finales (sign 2.6 s, entrance 1.6 s, slow motion at the fall)

| Boss | Sign | Way in | Its pose | Its name | Fall |
|---|---|---|---|---|---|
| The Overlord | three gates at the edge, two close again | out of the middle one | blades (`bl`) fold open like a crown | a crown of lines over the name | blades drop one by one, the eye (`ir`) last |
| The Warden | bars of light close round the view, then spring open | through the gap they leave | turrets (`tu`) turn towards the ship together | locked in by two bolts | bars (`ba`) burst one after another, clockwise |
| The Colossus | steps, cracks (**sketched**) | three heavy steps | dark, then its heart lights up | drops | light from every seam, then all at once |
| The Leech | dark veins grow in along the edge | slides, stops, slides | tentacles (`te`) spread | runs down like a drop | loses its colour, dust |
| The Leviathan | its back passes through the view twice, far below | from where the back went out | jaws (`mL`, `mR`) | as long as its body, letter by letter | tail to head, half as fast as the Volt Serpent |
| The Kraken | arms (`a1`) reach in from two sides | the body follows the arms | arms draw back, the beak (`bk`) opens | gripped from both sides | arms let go one after another |
| The Abyss Queen | small lights line up like a curtain | the curtain opens | petals (`p1`, `p2`) open in two rows | the lights set it | petals tear, the lights scatter |

## Still open

- Two finales at once (Threat 10): signs on two edges, one card with both names, slow motion only when the second falls.
- The Last Line: everything comes from above, so the sign sits inside the upper third and no boss dashes across the lanes.
- Wide view: signs are drawn on the screen, not in the world, so they keep their size.
- The worst moment to test: sign, wave line and an ultimate at once. Hostile shots stay above everything.
- Sound: two or three notes for each boss at the sign, resolved at the entrance, the same notes downwards at the fall.
- The four changes of the rules have to be measured in flights (24 a state, see `tools/bot/README.md`).
- Cost: at most 1.35 times a picture of the original on the same map.

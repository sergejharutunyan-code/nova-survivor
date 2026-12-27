# NOVA SURVIVOR — Phase 5: Maps

**Source:** the owner's request of 2026-12-23, five changes. Items 1-3 shipped as release 2.5, item 4 is release 3.0, item 5 is
release 3.1. "Salvage Rights" (Phase 4, 4.4) follows after 3.1.

| Release | Content | State |
|---|---|---|
| 2.5 | Ship stats are base stats · Normal and Wide view · no wave skip | done |
| 3.0 | The map system, and the second map "The Veil" with its own enemies, bosses, finale and backdrops | next |
| 3.1 | The bonus map "Last Line": a fixed-screen shooter with every enemy of both maps | after 3.0 |

---

## 5.1-5.3 Release 2.5 (as built)

### Ship stats are base stats

A ship's bonuses and penalties (the mods in the Hangar) multiply every upgrade picked in a run, not only the start value.

| Ship | Damage cards | Hull and regen cards | Crit cards |
|---|---|---|---|
| Vanguard | ×1 | ×1 | ×1 |
| Reaper | ×1.05 | ×0.8 | ×1 |
| Bastion | ×0.85 | ×1.4 | ×1 |
| Specter | ×1 | ×0.9 | ×1.1 |
| Sovereign | ×1.1 | ×1.1 | ×1 |

- Covered: the stat cards, the modules and trade-off cards with those stats, and Overflow. Move speed and pickup range already multiplied.
- The card shows the number the run gets, and a tag with the reason (▲ SHIP +10%, ▼ SHIP −15%).
- Weekly flights of generation 1 kept factor 1, so old and new weekly results stayed comparable. Since release 4.0 (generation 2) the factors of the week's ship apply there too.
- Code: `shipGrow(ship)`, `player.k`, `gk()`, `STAT_UPS[].k / .txt`. Check: `tools/bot/shipstats.js`.

### Normal and Wide view

- A magnifier button under the speed button, and the Z key. `save.view` keeps the choice. One tip on the second wave of the first run.
- Wide zoom = the smaller of "the attack ring fits the shorter screen side" and 0.75 × Normal, never below 0.3 (`zoomWide()`).
- The view changes what is seen, not the fight. Hostiles spawn beyond the visible edge in both views; in Wide a newcomer crosses the
  extra distance in 0.8 s (`VIEW_RUSH_T`), then swims at its own speed. Those the pilot leaves behind move and are moved ahead exactly as
  in Normal (the first version hurried them back too, and the bot cleared 33 of 48 runs instead of 41). Shooters keep their 520 px
  reach. Only Annihilation ("every enemy on screen") gains.
- Ships, pickups and shots shrink less than the space between them, numbers and bars less still. Hits use the true sizes.
- Checks: `tools/bot/view.js`, `tools/bot/perf.js`, `tools/shot.js` (part p5v).

### No wave skip

Every run starts at Wave 1. `expSkipRefund()` pays each owned start back once, at the highest price it ever cost: 255 / 736 / 2,129
coins for one, two or three sector starts, and every 5-wave tier of older saves. Check: `saves.js --only skip`.

---

## 5.4 Release 3.0: the map system and The Veil (as built)

### 5.4.1 Goals and rules

1. **The game as it is becomes the first map, unchanged.** Its row in the table points at the old tables, so no number moves. A bot
   batch on the first map must land within noise of 2.5, and weekly generation 1 stays on it.
2. **New behaviours, not new skins.** On the first map hostiles come straight at the pilot. In the Veil they *swim*: in pulses, schools,
   circles and waves. Every new hostile asks for a different move.
3. **Same difficulty curve.** Every number stays a function of the wave. The Veil may be a little harder (up to 8 pp fewer clears for
   the same profile) and pays a little more.
4. **Nothing a player owns changes.** Records, ladder, Board, quests, mastery and old runs stay. All of them count on every map.
5. **Readable first.** Each hostile debuts alone and named. Every attack is announced by at least 0.5 s (hostiles) or 1.0 s (bosses).

### 5.4.2 The maps

| | Map 1 | Map 2 |
|---|---|---|
| Id | `frontier` | `veil` |
| Name | The Frontier | The Veil |
| One line | "Hostile space. They come straight at you." | "A living nebula. They swim in pulses, schools and circles." |
| Opens | from the start | when the wave-20 boss of the Frontier is down (older saves: best wave above 20 or any clear) |
| Coins | ×1 | +15% |
| Sectors | Outer Rim, Ion Belt, Crimson Expanse, Void Reach, Solar Forge, Event Horizon | Glow Shallows, Coral Drift, Kelp Dark, Storm Trench, Brood Deep, Leviathan Maw |

- **Selector:** one row above PLAY (the place the wave skip had), `◀ MAP 2 · THE VEIL ▶`, with the map's best wave under it. A locked map
  can be looked at; the row then says what opens it, and PLAY flies the last open map. The row appears once the Frontier's first
  boss is down, so a new player's first menu stays simple.
- **Tap on the name:** the Maps sheet: a card per map with its backdrop, its hostiles (unknown ones as silhouettes until met), its bosses
  and the records there.
- **Records per map:** best wave, clears, best clear time, best Endless wave (`save.maps[id]`). The Frontier keeps reading the old fields.
- **First clear of the Veil:** 3 Crate Keys and coins as for the first clear.
- **Run log and analytics:** `rec.map` and `run_start.map`; a missing field means `frontier`.
- **Weekly:** always the Frontier.

### 5.4.3 The hostiles of the Veil

| Hostile | From wave | Role | What it does | What the pilot does |
|---|---|---|---|---|
| Drifter | 1 | basic | a jellyfish: surges, glides, surges | step aside between two pulses |
| Needle | 2 | school | 4-6 fish in formation; they turn slowly, overshoot and wheel round | cut across their path |
| Urchin | 4 | tank | slow and tough; bursts into 6 spines when destroyed; they fly 170 px | finish it at a distance, weave through |
| Manta | 6 | circler | circles at a distance, its wings light up, then it sweeps through in a curve | leave the curve |
| Spitter | 8 | mortar | drops anchor 340 px away and lobs acid on marked spots, never more than two globs at a time from all of them together | keep moving, or go and kill it |
| Eel | 12 | trail | swims in a wave and leaves a charged wake for a moment | do not cross the wake |
| Shellback | 15 | shield | its shell stops 45% of the damage from the front and it turns slowly | get behind it |
| Nautilus | 18 | brood | releases hatchlings as long as it lives | kill it first |
| Grasper | 22 | elite | latches on with a tendril and reels the pilot in | break away or burn it down |
| Angler | 26 | lurker | almost invisible; only its lure glows, then it lunges | watch the lights |

### 5.4.4 Bosses

| Wave | Boss | Pattern |
|---|---|---|
| 10 | Tide Matron (jellyfish) | rings that run outward, each with one gap |
| 20 | Coral Tyrant (urchin) | a star of spines: thin lines first, then the spines shoot out |
| 30 | Volt Serpent (eel), a body of 9 parts | swims round the pilot, closes to a C and tightens; the way out is between its head and its tail |
| 50 | Dread Manta | three crossing sweeps along marked curves |
| 60 | Brood Mother (nautilus) | arms of shots that turn slowly: drift along between two of them; then hatchlings |
| 70 | Deep Lantern (angler) | darkness; its lights show where it strikes |

**The finale (wave 40, and later every 40 waves)** rotates between three (the Frontier has four): the **Leviathan**, a serpent of 14 parts that
coils round the pilot and rams; the **Kraken**, whose arms slam along marked lanes and which pulls; and the **Abyss Queen**, rings,
spines and her brood. The twin finale of Threat 10 uses two of them.

A hit on a serpent's body counts 45%, a touch of its body costs 20% of a touch of its head. While a boss of the Veil lives, 55% fewer
escorts come than on the Frontier: here they do more harm. All damage the ship takes on this map counts 90% (`dmgK` of its row), the
one number that moves the whole map a little up or down.

### 5.4.5 Balance gates (bot, profile mid35, 5 ships, at least 24 seeds)

- Clear rate of the Veil between −8 pp and +3 pp of the Frontier on the same build; no ship below 60%.
- Boss times: wave 10 within 10-25 s, wave 20 within 15-35 s, wave 30 within 20-45 s, finale 60-150 s (medians).
- No single hostile causes more than 30% of all damage taken. (A second half of this gate, "none less than 1% after wave 26", was dropped:
  Drifters, Needles and hatchlings fill the field and pay XP, as Grunts and Swarms do on the Frontier.)
- Coins per minute on the Veil ×1.10 to ×1.20 of the Frontier.
- Fresh players (profile fresh35) reach wave 10 as often as on the Frontier, ±10 pp.
- Hostiles alive and shots on screen at wave 36 at most as on the Frontier.

### 5.4.6 Results

| Gate | The Frontier | The Veil | |
|---|---|---|---|
| Cleared (`mid35`) | 91% (240 runs, seeds 149-196) | 86% (120 runs, seeds 205-228; 95% interval 78-91%) | −5 pp |
| Vanguard / Reaper / Bastion / Specter / Sovereign | 96 / 92 / 100 / 96 / 71% | 92 / 92 / 100 / 79 / 67% | none below 60% |
| Boss medians, waves 10 / 20 / 30 / 40 | 15 / 25 / 33 / 87 s | 16 / 26 / 25 / 64 s (360 runs) | inside |
| Coins a minute | 628 | 710 | ×1.13 |
| Largest cause of damage | | Spitter 23%, Urchin 23% | below 30% |
| Fresh player (`fresh35`) reaches wave 10 | 90% | 87% (30 runs each) | −3 pp |
| Hostiles alive in wave 36, average | 110 | 89 | |
| One frame in wave 36 (`perf.js`, no GPU) | 19.5 ms | 20.6 ms | ×1.06 for one crowd; ×0.74 to ×1.18 over 24 crowds (measured with 3.1) |

The Frontier did not move: five full runs, one per ship, are equal to 2.5 in every recorded value (3,100 to 3,150 per run).

The first tuning was luck. On the eight seeds it was made on, 88% of the runs were cleared; on 24 fresh seeds only 78%. Normal waves
cost no more hull than on the Frontier, the boss waves did, so the bosses' attacks and their escorts were eased (84%, then 79% on
other seeds), and at last the whole map by 10% (`dmgK`). The 86% above come from seeds that no number was tuned on.

---

## 5.5 Release 3.1: the bonus map "Last Line" (as built)

### 5.5.1 The idea

An old arcade game with everything in it. The screen is a fixed field with the edge of the home world at the bottom. The ship stays in a
strip above it, faces up, and moves left and right and a little up and down. Every hostile and every boss of both maps comes from above:
squads fly in, take their places in a formation that marches from side to side and steps down, and dive. The player's task is the one of the
old arcade games: let nothing through. Whatever gets past the ship reaches the home world and costs hull.

**The same on every map:** ships, weapons, passives, abilities, level-ups, caches, coins, threat levels, mutators, 40 waves with a boss every
tenth, the finale, Endless, records, missions, mastery and the Board.

**Different here:**

| | The Frontier and The Veil | Last Line |
|---|---|---|
| Camera | follows the ship | fixed; no Wide view (the field always fits the screen) |
| Movement | everywhere | a strip as wide as the field, 120-190 px high |
| Aim | at the nearest hostile | the ship faces up; its shots lean up to 0.32 rad toward a target, reach ×2.2 |
| Hostiles | swarm in from all sides | come in squads from above, hold a formation, dive |
| A wave | grows from calm to a surge | begins with its formation: 55% of its hostiles fly in at once, the rest follow |
| Past the ship | it turns and comes back | it is home: gone without loot, and it costs hull |
| Loot | stays where it falls | falls into the strip and drifts to the ship; nothing is lost |
| Boss waves | the boss among its escorts | the formation leaves, the boss has the stage; only divers come |

- **Opens** when a boss of the Veil at wave 10 or later is down (or with any clear of the Veil). It pays +15% coins like the Veil, and the
  same first-clear reward.
- **Backdrops and music** are the Frontier's, darkened by the planet's edge.

### 5.5.2 The field

- World units are measured from the screen: the zoom is chosen so that at least 480 × 620 units fit. A wide screen gets edges: the field is at
  most 1.25 times as wide as it is high.
- On a phone the strip ends 80-170 units above the lower edge, so the thumb does not cover the ship.
- The formation has 7-14 places per rank and 3-6 ranks, 49 units apart. It marches at 22 units/s in wave 1 and 50 in wave 40 (up to 1.7 times
  that when few are left), turns 52 units from the middle, steps down 12 at each turn, and climbs again after 72.
- Turning the phone in a wave lays the field out again; everyone in the formation gets a new place.

### 5.5.3 The hostiles

| Hostile | From wave | Squad | Place | How it attacks |
|---|---|---|---|---|
| Grunt | 1 | 5-8 | front | loops out of the formation and homes in |
| Swarm | 2 | 7-10 | none | streams through in a snake line |
| Drifter | 3 | 5-7 | none | sinks in pulses |
| Tank | 4 | 2-4 | front | sinks like a wall |
| Needle | 5 | 5-7 | none | a school shoots straight through |
| Dasher | 6 | 3-4 | middle | lights up, then dives |
| Shooter | 7 | 3-4 | back | aims at the ship from its place |
| Urchin | 8 | 2-3 | front | sinks; bursts into spines |
| Manta | 9 | 2-3 | middle | swoops down beside the ship, lights up, sweeps across |
| Splitter | 12 | 2-3 | middle | loops and homes in; its parts hunt |
| Spitter | 13 | 2-3 | back | lobs acid on the strip |
| Bomber | 14 | 2-4 | middle | dives to the ship's height; a fuse of 0.7 s, then a blast |
| Eel | 15 | 2-3 | none | snakes down and leaves its wake |
| Shellback | 16 | 2-4 | front | its shell swings from side to side; sinks |
| Healer | 17 | 1-2 | middle | mends its neighbours |
| Nautilus | 18 | 1-2 | back | releases its young |
| Brute | 22 | 1 | back | an elite that sinks slowly and hits hard |
| Angler | 24 | 2-3 | middle | dark but for its lure; lunges |
| Grasper | 26 | 1 | back | its tendril drags the ship under it |

**Bolts.** The front rank drops bolts, straight down at first; from wave 6 on, 40% of them are aimed at the ship. The fuller the formation,
the more it shoots and dives: 20 hostiles at the rates in `LNQ`, fewer or more at 0.8 to 1.4 times that.

**A dive** hits once a pass, for at most 20% of the hull. The loop out of the formation is 190 units wide at any speed, so that no dive ends
beyond the side of a phone.

**Getting through.** A hostile that leaves the field at the bottom is home. It is gone, pays nothing, and costs hull: 4 points in wave 10, 7 in
wave 20, 10 in wave 30, 14 in wave 40 (twice the wave's damage factor). One that only flies through costs half of that, an elite twice; the
limit is 8% of the hull (an elite 16%). So a stronger hull helps here as on the other maps. A shield does not stop it, and neither does the
short grace after a hit, because nothing touched the ship. The home world glows red, the number shows where it happened, and it can be
heard. The first one of a run is explained as long as the map's best wave is below 10, and the report after the run says how many got
through. One that leaves at a side comes again from the top. Bosses never leave the field.

**More of them, and tougher in the middle.** Everything comes from one side and the guns reach 2.2 times as far, so a ship kills about twice as
much a second as on the other maps. The director therefore spends 1.7 times the threat in wave 1 and 1.4 times in wave 40. The XP and coins of
each hostile are divided by that factor (and multiplied by 1.12), so a wave pays what it should. Their hull:

| Wave | 1-10 | 12 | 16 | 20 | 25 | 29 | 32 and later | a boss wave |
|---|---|---|---|---|---|---|---|---|
| Hull against the other maps | ×1 | ×1.8 | ×2 | ×1.6 | ×1.45 | ×1.3 | ×1.2 | ×1 |

The bump is there for weak ships: without it a new player lost 1% of the hull a wave in waves 11-19, against 10% on the Frontier, and an early
account passed waves 25-29, the hurdle of the other maps, almost untouched. In a boss wave the guns are busy with the boss, so its divers keep
their normal hull.

### 5.5.4 Bosses and finales

Four trios of sector bosses; each run draws one of them:

| Wave 10 | Wave 20 | Wave 30 |
|---|---|---|
| Ion Warden: walls of shots with a gap | Tide Matron: rings with a gap | Crimson Ram: charges down a red lane |
| Coral Tyrant: a fan of spines, then one between them | Horizon Eye: a beam sweeps a wedge | Brood Mother: arms of shots, then her young |
| Forge Tyrant: rows of mines | Deep Lantern: strikes where its lights fall | Void Maw: drags the ship under it, then strikes down |
| Dread Manta: three sweeps down and up | Rim Marauder: calls divers | Volt Serpent: winds down the field and fires from its body |

The finale is one of all seven: Overlord, Warden, Colossus, Leech, Leviathan, Kraken, Abyss Queen, each with one to three of these attacks in
turn. The gap of a wall is announced by arrows and is never far from the one before. A serpent's shots lean toward the ship, and thin lines show
their way. The strip leaves less room than open space, so the attacks do 0.75 times the damage. Every shot of the ship finds a boss, so it has
1.45 times the hull (a serpent 2.2 times).

### 5.5.5 Balance gates (bot, profile mid35, 5 ships, at least 24 seeds)

The same as 5.4.5, measured against the Frontier: clear rate −8 to +3 pp, no ship below 60%, the boss times, no hostile above 30% of the damage,
coins per minute ×1.10 to ×1.20.

### 5.5.6 Results

| Gate | The Frontier | Last Line | |
|---|---|---|---|
| Cleared (`mid35`) | 91% (240 runs, seeds 149-196) | 85% (120 runs, seeds 229-252; 95% interval 78-90%) | −6 pp |
| Vanguard / Reaper / Bastion / Specter / Sovereign | 96 / 92 / 100 / 96 / 71% | 83 / 96 / 88 / 75 / 83% | none below 60% |
| Boss medians, waves 10 / 20 / 30 / 40 | 15 / 25 / 33 / 87 s | 17 / 27 / 31 / 85 s | inside |
| Coins a minute | 628 | 709 | ×1.13 |
| Largest cause of damage | | Shooter 15%, Dasher 12% | below 30% |
| An early account (`early35`, Vanguard and Reaper, 40 runs) clears | 35% (the Veil: 38%) | 50% | +15 pp |
| Its coins a minute over all runs | 266 (the Veil: 312) | 394 | |
| Fresh player (`fresh35`, 30 runs) reaches wave 10 | 90% | 93% | +3 pp |
| Hostiles alive in wave 36, average | 110 | 52 | |
| One frame in wave 36 (`perf.js`, no GPU) | 17.9 ms | 14.7 ms | ×0.73 to ×0.95 (three runs) |

No number was tuned on the seeds in this table.

**What the tuning showed**

- *Hull in the twenties is a check of firepower.* In a wave that brings a ship down, 20 hostiles get home instead of 4. With ×1.35 hull at wave 25
  upgraded ships cleared 88% and an early account 55%; with ×1.7 it was 75% and 38%. The released ×1.45 keeps upgraded ships inside the gate.
- *A breakthrough costs points of hull, not a share of it.* As a share (at most 3.5%) no hull upgrade helped against it, and a ship with 100
  hull that survived wave 20 usually cleared the map.
- *A narrow strip needs wide gaps.* The Abyss Queen's star lanes, 0.17 rad apart as on the Veil, left 24 to 56 px on a phone, and she caused every
  loss in the finale. At 0.24 rad they leave 52 to 98 px; now every finale costs 2 to 24% of the hull on average.
- *Fast hostiles need a loop of a fixed size.* In wave 36, one dive in ten of the Grunts ended beyond the side of a phone's screen.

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
- Weekly flights of generation 1 keep factor 1 (`runGrow()`), so old and new weekly results stay comparable.
- Code: `shipGrow(ship)`, `runGrow()`, `player.k`, `gk()`, `STAT_UPS[].k / .txt`. Check: `tools/bot/shipstats.js`.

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
| One frame in wave 36 (`perf.js`, no GPU) | 19.5 ms | 20.6 ms | ×1.06 |

The Frontier did not move: five full runs, one per ship, are equal to 2.5 in every recorded value (3,100 to 3,150 per run).

The first tuning was luck. On the eight seeds it was made on, 88% of the runs were cleared; on 24 fresh seeds only 78%. Normal waves
cost no more hull than on the Frontier, the boss waves did, so the bosses' attacks and their escorts were eased (84%, then 79% on
other seeds), and at last the whole map by 10% (`dmgK`). The 86% above come from seeds that no number was tuned on.

---

## 5.5 Release 3.1: the bonus map "Last Line"

A fixed screen seen from the side of the old arcade: the ship at the bottom, facing up, moving left and right and a little up and down.
Every hostile of both maps comes in formations that sway, step down and dive, each keeping its trait. Weapons, XP, level-ups and coins
work as on the other maps. Its details are designed after 3.0; the map table already has a `mode` for it.

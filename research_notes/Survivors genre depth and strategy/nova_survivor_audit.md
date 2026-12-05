# NOVA SURVIVOR: Design Audit of v2.0 (systems inventory, reward structure, gaps vs survivors-like norms)

Scope and method: this is a read-only audit of the repository at HEAD `ce4ceda` (2026-12-05, "README for v2.0"). I read all of `game.js` apart from the pure rendering helpers (about lines 1578-1740), plus `index.html`, `README.md` and the config files. The citation `game.js:N` means a line of `/home/user/nova-survivor/game.js`. Numbers marked **(computed)** come from re-implementing the cited JS formula in Python, using JS rounding. **(theoretical)** means a yield that assumes every spawned enemy is killed. It is an upper bound, not a measurement. The source label "owner brief" means the owner's decisions as relayed verbatim in the coordinator's assignment. It has no URL. Genre-norm statements are assessments from general domain knowledge. They were **not web-verified in this pass**, because the web-search budget shared across agents was used up. Treat them as hypotheses to check against the genre researcher's notes.

---

## 1. Run structure and pacing: waves, sectors, bosses, enemy roster, affixes, alive cap, game speed

### Takeaway
A run is **endless** and always ends in death. Waves last 20 sim-seconds, a sector is 10 waves, and every 10th wave is a boss that holds the run until it dies. A 14 s breather follows each boss, and **ultimate bosses** appear at waves 40/80/120/160. Every stat is a pure function of the wave number (the "Sector Director"). New content comes early: 8 enemy debuts by wave 22 and 5 elite affixes by wave 62. **After wave 62 nothing new appears except an ultimate boss every 40 waves.** At the default speed the simulation runs at 1/3 real time, so a normal wave takes **60 real seconds** and the first boss arrives about **9 real minutes** into a run.

### Cited Findings
**Wave/sector clock**
- Normal wave `WAVE_TIME = 20` s; post-boss breather `BREATHER_TIME = 14` s; `BOSS_EVERY = 10`. A breather is any wave >10 that is first in its sector — [game.js:365-372](/home/user/nova-survivor/game.js#L365)
- A sector is 10 waves: k0 = arrival (a short, calm breather after a boss, with no elites), k1-k8 = the ramp, k9 = the boss (every 4th boss is an ULTIMATE) — [game.js:341-354](/home/user/nova-survivor/game.js#L341)
- There are 6 sector names (Outer Rim, Ion Belt, Crimson Expanse, Void Reach, Solar Forge, Event Horizon), with one backdrop each. After 6 sectors the names repeat with Roman numerals ("Outer Rim II" from wave 61) — [game.js:373-378](/home/user/nova-survivor/game.js#L373); [space.js:454-464](/home/user/nova-survivor/space.js#L454)
- A boss wave holds the run until `bossesAlive === 0` — [game.js:379-386](/home/user/nova-survivor/game.js#L379). When a boss spawns, far-away non-elite enemies are deleted — [game.js:708-716](/home/user/nova-survivor/game.js#L708). During boss waves, adds spawn only while the field is below 35% of the alive cap, at half rate — [game.js:517-523](/home/user/nova-survivor/game.js#L517), [game.js:360](/home/user/nova-survivor/game.js#L360)
- The HUD clock, wave timer and every "survive N seconds" goal run on **sim time** (`G.time += dt`, where dt is already scaled by game speed) — [game.js:1194](/home/user/nova-survivor/game.js#L1194), [game.js:1456](/home/user/nova-survivor/game.js#L1456), [game.js:1769](/home/user/nova-survivor/game.js#L1769)

**Spawn director and density**
- Threat costs: grunt 1, swarm 0.6, tank 3.2, shooter 2.2, dasher 1.8, splitter 3, bomber 2.2, healer 3, brute 9 — [game.js:458](/home/user/nova-survivor/game.js#L458)
- Budget rate = `0.75 + 49·x^1.9/(x^1.9+28^1.9)` points/s with x = w−1 — [game.js:461-464](/home/user/nova-survivor/game.js#L461). **(computed)** 0.75 (w1), 1.94 (w5), 5.8 (w10), 11.1 (w15), 16.6 (w20), 26.1 (w30), 32.7 (w40), 40.2 (w60), 45.7 (w100)
- Sector ramp multipliers by wave-in-sector: [0.55, 0.80, 0.86, 0.92, 0.98, 1.04, 1.10, 1.16, 1.22, 0.50]. Sector 1 is clamped to 1.0-1.1 — [game.js:460-468](/home/user/nova-survivor/game.js#L460). In-wave intensity rises from calm to surge, 0.7→1.3 (mean about 0.96). Breathers run 0.8→1.2, and the k8 wave tapers before the boss — [game.js:469-475](/home/user/nova-survivor/game.js#L469)
- Alive cap = `min(200, 60 + 8·w)`, the same on touch devices: 68 at w1, 140 at w10, and 200 from w18 on — [game.js:516](/home/user/nova-survivor/game.js#L516), [game.js:359](/home/user/nova-survivor/game.js#L359)
- Every 0.5 s, up to 8 far stragglers are moved back in front of the player and re-statted to the current wave. This prevents "safe kiting" — [game.js:477-514](/home/user/nova-survivor/game.js#L477)
- **(theoretical)** Spawns per wave: about 14 (w1), 33 (w5), 70 (w9), 108 (w15), 170 (w19), 160-220 (w25-29), 200-350 (w35-79). Derived from the director, the type-mix weights and the threat costs above.

**Enemy roster (E_DEF) and introduction order** — [game.js:560-571](/home/user/nova-survivor/game.js#L560), [game.js:538-559](/home/user/nova-survivor/game.js#L538)

| Type | Debut wave | HP | Speed | Dmg | XP | Coin chance | Mass | Behaviour |
|---|---|---|---|---|---|---|---|---|
| grunt | 1 | 22 | 62 | 8 | 1 | 18% | 1 | chaser |
| swarm | 2 | 11 | 104 | 6 | 1 | 12% | 0.6 | fast chaser |
| tank | 4 | 90 | 40 | 16 | 3 | 50% | 4 | slow sponge |
| dasher | 6 | 30 | 50 | 16 | 2 | 30% | 1.2 | 0.5 s telegraph, then a 0.45 s dash at 540 px/s within 380 px; ×2.4 contact damage while dashing ([game.js:1265-1279](/home/user/nova-survivor/game.js#L1265), [game.js:1312](/home/user/nova-survivor/game.js#L1312)) |
| shooter | 8 | 38 | 50 | 10 | 3 | 50% | 1.5 | shot = 0.6×dmg at 220 px/s, fires within 520 px every 1.8-3 s ([game.js:1302-1309](/home/user/nova-survivor/game.js#L1302)) |
| splitter | 12 | 75 | 52 | 12 | 3 | 50% | 2.5 | splits into 3 swarmlings (40% HP, ×1.25 speed) ([game.js:803-809](/home/user/nova-survivor/game.js#L803)) |
| bomber | 15 | 42 | 74 | 9 | 3 | 50% | 1.4 | death blast, radius 115, min(2.5×dmg, 45% max HP) ([game.js:811-815](/home/user/nova-survivor/game.js#L811)) |
| healer | 18 | 64 | 44 | 6 | 4 | 70% | 1.8 | every 3 s heals non-boss enemies within 170 px: +12% (elites +5%) ([game.js:1290-1301](/home/user/nova-survivor/game.js#L1290)) |
| brute | 22 | 300 | 33 | 30 | 8 | always 3 coins (elite) | 8 | heavy elite |
| boss | every 10th wave | 1400 | 46 | 28 | 40 per orb ×14 orbs | 12 coins at ×2 value | 30 | **chaser only, no attack pattern** (see below) |

- Spawn weights: grunt 12, falling to a floor of 2.5; swarm 8, falling to a floor of 1.5. Each special enters at its debut wave with a ×1.6 "showcase" weight, then grows to a cap (e.g. tank 2→14, brute 1.2→6) — [game.js:535-559](/home/user/nova-survivor/game.js#L535). **(computed)** Mix: w1 is 100% grunt; w5 is 51% grunt, 37% swarm, 12% tank; w15 is 33% grunt+swarm; w25 is 11%; w35 onward about 5% basics.
- Each debut, enemy or affix, gets a one-time "NEW THREAT" / "ELITE AFFIX" toast, never shown on breather or boss waves — [game.js:405-414](/home/user/nova-survivor/game.js#L405), [game.js:444-453](/home/user/nova-survivor/game.js#L444)

**Scaling (pure functions of the wave)**
- Enemy HP `hpMult`: about 13%/wave early, a softplus knee near wave 23, then about 5.8%/wave late, with a −30% grace at w1 — [game.js:572-579](/home/user/nova-survivor/game.js#L572). **(computed)** grunt HP: 15 (w1), 68 (w10), 223 (w20), 535 (w30), 1,022 (w40), 3,298 (w60), 10.5k (w80), 33.6k (w100)
- Damage `dmgMult = 1+0.12x+0.0008x²`: **(computed)** 2.14 (w10), 3.57 (w20), 6.90 (w40), 10.9 (w60), 20.7 (w100) — [game.js:581](/home/user/nova-survivor/game.js#L581). Speed rises toward +40% max — [game.js:582](/home/user/nova-survivor/game.js#L582)
- Contact damage is a continuous stream of `dmg × 1.4 /s` (×2.4 while dashing, ×1.8 during an ultimate's charge). Death blasts are capped at 45% of max HP — [game.js:1310-1314](/home/user/nova-survivor/game.js#L1310), [game.js:362](/home/user/nova-survivor/game.js#L362)

**Elite affixes (from sector 3, one new affix per sector)** — [game.js:599-624](/home/user/nova-survivor/game.js#L599)
- Armored **w25** (takes 40% less damage), Swift **w32** (+50% speed), Regenerating **w42** (heals 5% HP/s after 1.5 s without being hit), Shielded **w52** (a barrier worth 50% HP, recharging 35%/s after 2.5 s), Volatile **w62** (0.6 s fuse, then a 95 px blast) — [game.js:769-773](/home/user/nova-survivor/game.js#L769), [game.js:1257-1261](/home/user/nova-survivor/game.js#L1257), [game.js:816-820](/home/user/nova-survivor/game.js#L816)
- Elite chance = `min(20%, 3% + 2%·(s−2) + 0.2%·k)`, where s = 0-based sector and k = wave in sector. It is 0 on breathers and boss waves — [game.js:606-610](/home/user/nova-survivor/game.js#L606). **(computed)** 3.8% (w25), 5.2-6.6% (sector 4), 7.8% (w45), 9.8% (w55), 11.8% (w65), reaching the 20% cap around w106. Half of the elite rolls in a debut sector go to the newest affix — [game.js:611-618](/home/user/nova-survivor/game.js#L611)
- An elite has ×2.2 HP, ×1.2 damage, ×1.12 radius and ×1.5 mass, and drops 5 XP orbs plus 3 coins — [game.js:619-624](/home/user/nova-survivor/game.js#L619), [game.js:792-801](/home/user/nova-survivor/game.js#L792)

**Bosses**
- Normal boss HP = 1400 × hpMult × bossHpK, with bossHpK = 2.2·(1−0.6·e^(−(w−10)/15)) — [game.js:650-662](/home/user/nova-survivor/game.js#L650). **(computed)** 3.8k (w10), 21.6k (w20), 63k (w30), 131k (w40), 247k (w50), 452k (w60), 1.47M (w80). The code comment on this line ("×0.65 at wave 10…") is stale: the actual factor is 0.40 at w10.
- **The sector boss has no attack pattern.** Its E_DEF row has none of the shoots/dash/splits/bomb/heals flags, and the enemy update loop has no boss behaviour except for ultimates. Only one normal-boss type exists and it is reused at every boss wave — [game.js:570](/home/user/nova-survivor/game.js#L570), [game.js:1246-1315](/home/user/nova-survivor/game.js#L1246)
- Ultimate (mega) bosses come on every 4th boss wave: 40, 80, 120… (`NORMAL_PER_ULTIMATE = 3`) — [game.js:665](/home/user/nova-survivor/game.js#L665), [game.js:705-707](/home/user/nova-survivor/game.js#L705). There are four, each with its own attack:
  - **Overlord** — summons 4 grunts/dashers every 5 s
  - **Warden** — fires a 20-bullet radial every 2.4 s
  - **Colossus** — 0.85 s charge at 4.5× speed
  - **Leech** — heals 6% and fires a 3-shot spread every 4 s

  All four have ×1.3 HP and ×1.25 damage relative to the boss formula, and mass 60 — [game.js:666-704](/home/user/nova-survivor/game.js#L666), [game.js:733-762](/home/user/nova-survivor/game.js#L733)
- The first four ultimates are single bosses, in an order offset by a random per-run seed. From w200 they come in pairs, from w440 in triples, and at w600 all four together (15 combos). After that the cycle loops with +60% HP per "ascension" — [game.js:673-688](/home/user/nova-survivor/game.js#L673), [game.js:714-732](/home/user/nova-survivor/game.js#L714), [game.js:1799](/home/user/nova-survivor/game.js#L1799). **(computed)** w40 HP: Overlord about 391k, Colossus about 537k, versus 131k for a normal w40 boss.

**Game speed and real-time pacing**
- `update(dt × gameSpeedMult)` with `gameSpeedMult = (1+tier)/3`. Tier 0 is 0.33× real time (button "×1"), tier 2 is 1.0× ("×3"), tier 4 is 1.67× ("×5"). The button cycles through owned tiers live, and frame dt is capped at 0.05 s — [game.js:1751-1773](/home/user/nova-survivor/game.js#L1751)
- **(computed, excluding boss-fight time):**

  | Speed (button) | One wave | Reach W10 | Reach W20 | Reach W40 | Reach W80 |
  |---|---|---|---|---|---|
  | ×1 (base) | 60 s | 9.0 min | 17.7 min | 35.1 min | 69.9 min |
  | ×3 | 20 s | 3.0 min | 5.9 min | 11.7 min | 23.3 min |
  | ×5 | 12 s | 1.8 min | 3.5 min | 7.0 min | 14.0 min |
- Owner-side bot measurements: fresh pilots clear the first boss 8/8 times. Median end waves are **16.5 / 51 / 70** for fresh / mid / strong saves, and coins per minute over w1-30 are within ±25% of the old economy — [README.md:89-93](/home/user/nova-survivor/README.md#L89)

### Inferences
- **No win state.** `gameOver()` fires only on death or surrender ([game.js:1826-1844](/home/user/nova-survivor/game.js#L1826), [game.js:2809](/home/user/nova-survivor/game.js#L2809)), and the results screen always reads "YOU FELL". Progress is measured only by best wave.
- **Session length is long at base speed.** The median runs above are roughly 15 min (fresh, w16.5), 45 min (mid, w51) and 61+ min (strong, w70) of real time, before boss fights are counted. Paying for speed therefore works as paying for shorter, denser sessions.
- **The opening is sparse at base speed.** About 14-17 grunts appear in the first real minute, and the first level-up takes roughly 30-35 real seconds (11 XP at 1.4 XP per grunt).
- **Novelty is front-loaded.** A new enemy, affix or backdrop arrives every 2-4 waves up to w22, then about every 10 waves up to w62. After that it is the same content with bigger numbers, apart from ultimates every 40 waves (35-70 real minutes apart at base speed). Since the median mid-save run ends around w51, most players see at most one or two ultimate bosses ever.
- **The sector boss is a pure HP and DPS check** that walks at the player. Boss waves are the main rhythm marker, yet they add no mechanical novelty.

### Gaps
- Boss-fight durations, real kill rates and absolute coins per minute were not measured. That needs the headless bot via `window.NOVA.step` ([game.js:2867](/home/user/nova-survivor/game.js#L2867)); the README gives only relative bot results.
- The visual affix markers and the boss-bar code (about lines 1639-1738) were not read in detail.

---

## 2. In-run build systems: weapons, evolutions, ultimates, stat cards, level-up flow, XP curve, slots, synergies

### Takeaway
The build space is:
- 7 normal weapons, each with one evolution
- 7 "ultimate" weapons unlocked through missions
- 12 generic stat cards (100 stacks in total)
- one "Overcharge" card, available only after maxing the Plasma Blaster

A player holds at most 6 weapons. Each level-up offers 3 cards with no banish, skip or lock; rerolls cost gems and escalate. Synergy comes almost entirely from global multipliers. Each evolution needs just **one** stack of a fixed catalyst stat. Projectile guns scale far better than area/beam weapons because of Multishot and Overcharge.

### Cited Findings
**Normal weapons** — [game.js:132-160](/home/user/nova-survivor/game.js#L132), [game.js:858-1047](/home/user/nova-survivor/game.js#L858)

Base range = `firingRange = 520 × 0.5 × rangeMult = 260 px` ([game.js:1746](/home/user/nova-survivor/game.js#L1746)). Max level 7. Cooldown = cd ÷ fire-rate multiplier ([game.js:867](/home/user/nova-survivor/game.js#L867)).

| Weapon (starts on) | cd | Base dmg (+per level) | Count/level | Reach | kb | Evolution (catalyst → effect, dmg ×) |
|---|---|---|---|---|---|---|
| Plasma Blaster (Vanguard) | 0.55 | 12 (+16%) | bolts 1→7, then +Multishot, then ×Overcharge; pierce 0/0/0/1/1/1/2; aim-assist cone ±0.6 rad | 260 | 1 | **Astral Railstorm** (Multishot): infinite pierce, ×1.3 bolt speed, ×1.5 |
| Scatter Cannon (Reaper) | 0.95 | 7 (+16%) | pellets = count+2 (5→11), 1.2 rad arc, **fires along heading (no aim assist)** | 260 | 1.3 | **Supernova Burst** (Amplify): pellets explode (70 px, 60% splash), ×1.6 |
| Homing Swarm (Specter) | 1.15 | 18×1.1 (+16%) | missiles 1+floor(lvl/2) (1→4) +Multishot; max out at once 12+4·lvl (+12 evolved, +4 per Multishot); launched rearward over 270°, twirl 0.5-0.9 s, then home | search 3×, life 3.8 s × range | 0 | **Dragonfire Swarm** (Rapid Fire): +2 missiles, 90 px blasts, ×1.7 |
| Aegis Orbs (Bastion) | continuous | 18 (+30%) | orbs 2+floor(0.8·lvl) (2→7); each enemy hit at most once per 0.28 s; spin 2.4 rad/s × fire rate | 0.5× (130 px) | 0.2 | **Halo of Ruin** (Thrusters): +3 orbs, radius breathes 1×→3×, spin 3.4, ×2 |
| Nova Pulse (none) | 2.2 | 30 (+35%) | one ring | 0.75× (195 px) | 2 | **Solar Flare** (Reinforce): every 7th pulse at 3× radius, burn 25% dmg/s for 3 s, ×1.7 |
| Rail Beam (Sovereign) | 1.3 | 34×1.2 (+35%) | instant line to the nearest target, width 16+3·lvl, pierces the whole line | 3× (780 px) | 0.1 | **Prism Array** (Targeting Array): 3 nearest targets, ×1.6 |
| Aegis Shield (none) | passive | 0 | charges 1+floor(lvl/2) (1→4); each charge fully blocks one hit (projectile or contact) plus 0.35 s i-frames; recharge every max(2.5 s, 6/fireRate) | — | 0 | **Riposte Field** (Nanobots): a block fires an arc (1.5× range, 60×dmg mult), 25% chance per enemy bullet in its path to delete it ([game.js:1022-1047](/home/user/nova-survivor/game.js#L1022), [game.js:1412-1419](/home/user/nova-survivor/game.js#L1412)) |

- Damage per level is gentler for the three projectile guns (+16%) than for single-instance weapons (Nova and Rail +35%, Orbs +30%) — [game.js:886-889](/home/user/nova-survivor/game.js#L886), [game.js:1002](/home/user/nova-survivor/game.js#L1002)
- Multishot and Overcharge are applied only by Blaster, Scatter and Swarm, through `projCount` — [game.js:873-882](/home/user/nova-survivor/game.js#L873), [game.js:891-930](/home/user/nova-survivor/game.js#L891)

**Ultimate ("unique"/special) weapons** — [game.js:162-177](/home/user/nova-survivor/game.js#L162), [game.js:1078-1126](/home/user/nova-survivor/game.js#L1078)

Max level 5. Cooldown = cd × max(0.5, 1−0.08·(lvl−1)), so fire rate does **not** apply ([game.js:867](/home/user/nova-survivor/game.js#L867)). They do scale with the damage multiplier and crit, and apply no knockback.

| Weapon | cd L1→L5 **(computed)** | Effect / scaling | Unlocked by finishing |
|---|---|---|---|
| Tempest | 4.5→3.06 s | chain lightning, 4+2·lvl jumps (≤520 px), (40+18·lvl)×dmg | Slayer track |
| Meteor Strike | 6→4.08 | delayed (0.85 s) AoE on the densest cluster, radius 150+22·lvl, (120+45·lvl)×dmg | Tycoon |
| Singularity | 9→6.12 | 2.2 s black hole, pull 240, damage over time, implosion ×3, radius 150+22·lvl | Ascendant |
| Cryo Nova | 7→4.76 | freezes within 180+26·lvl px for 1.6+0.35·lvl s, (16+7·lvl)×dmg; frozen enemies take +50% from **all** sources ([game.js:766](/home/user/nova-survivor/game.js#L766)) | Veteran |
| Chrono Field | 11→7.48 | slows all enemies to 40% speed for 2.5+0.5·lvl s | Survivor |
| Annihilation | 14→9.52 | screen-wide (90+45·lvl)×dmg | Boss Hunter |
| Midas Protocol | 18→12.24 | GOLD RUSH for 6+1.5·lvl s: every kill gives +max(1, round(coinMult × coinValue(w))) coins ([game.js:791](/home/user/nova-survivor/game.js#L791)); **(computed)** uptime 42% at L1, 54%, 69%, 88%, **100% at L5** | Purist |

- An ultimate enters level-up offers only after it is unlocked. Its "new weapon" weight is 4, versus 2 for normal weapons — [game.js:1906-1914](/home/user/nova-survivor/game.js#L1906)

**Knockback, mass, range**
- Push = `KB_BASE 80 × weapon kb × player knockback ÷ enemy mass`. Player knockback starts at **0.1**; the Knockback card adds +0.3 per stack (max 8, giving 2.5) — [game.js:180](/home/user/nova-survivor/game.js#L180), [game.js:285](/home/user/nova-survivor/game.js#L285), [game.js:191](/home/user/nova-survivor/game.js#L191), [game.js:777-780](/home/user/nova-survivor/game.js#L777)
- Targeting Array adds +20% range per stack, up to 6 (×2.2). The camera zooms out by up to 20% as range grows — [game.js:190](/home/user/nova-survivor/game.js#L190), [game.js:1230-1232](/home/user/nova-survivor/game.js#L1230)

**Stat cards (STAT_UPS), 12 cards and 100 stacks in total** — [game.js:182-196](/home/user/nova-survivor/game.js#L182)

| Card | Effect per stack | Max stacks | Evolution catalyst for |
|---|---|---|---|
| Amplify | +18% damage (additive) | 12 | Scatter |
| Rapid Fire | +14% fire rate | 10 | Swarm |
| Thrusters | move ×1.12 | 8 | Orbs |
| Reinforce | +30 max HP and heal 30 | 12 | Nova |
| Nanobots | +0.8 HP/s | 8 | Shield |
| Multishot | +1 projectile (the 3 guns only) | 5 | Blaster |
| Targeting Array | +20% range | 6 | Rail |
| Knockback | +0.3 knockback | 8 | — |
| Magnet | pickup ×1.45 | 5 | — |
| Brilliance | +20% XP | 8 | — |
| Precision | +6% crit (cap 100%) | 10 | — |
| Adrenaline | +8% fire rate and move ×1.08 | 8 | — |

- The crit multiplier is fixed at 2.1, and no card, meta upgrade or relic raises it — [game.js:271](/home/user/nova-survivor/game.js#L271)

**Level-up flow** — [game.js:1875-2000](/home/user/nova-survivor/game.js#L1875)
- Each level-up offers **3 distinct cards**, drawn by weight from a pool:
  - weapon level-up: 3
  - **evolution: 8**
  - new weapon: 2 (an unlocked ultimate: 4)
  - stat: 2 (until the stat's cap)
  - Overcharge: 4

  — [game.js:1896-1928](/home/user/nova-survivor/game.js#L1896)
- An evolution appears once the weapon is at max level and the player holds ≥1 stack of its catalyst — [game.js:1902-1904](/home/user/nova-survivor/game.js#L1902). When a weapon maxes without its catalyst, a toast names the catalyst to pick up — [game.js:1991-1993](/home/user/nova-survivor/game.js#L1991)
- **Overcharge** needs the Plasma Blaster at L7. Each pick adds +0.3 to the projectile multiplier, up to ×2.5 (5 picks), and it applies to all three guns — [game.js:1917-1920](/home/user/nova-survivor/game.js#L1917), [game.js:1976](/home/user/nova-survivor/game.js#L1976)
- Early-weapon guarantee: a player still on one weapon at levels 3-4 has the lightest-weight card swapped for a random normal new weapon — [game.js:1929-1936](/home/user/nova-survivor/game.js#L1929)
- Filler cards fill the hand when fewer than 3 options remain: Repair Kit (+35% HP) and Windfall (8 × coinMult × (1+0.5·sector) coins) — [game.js:1937-1940](/home/user/nova-survivor/game.js#L1937), [game.js:1977-1978](/home/user/nova-survivor/game.js#L1977)
- Card "rarity" is **cosmetic only**: the `data-rar` styling for new/evolve/legend labels has no power roll behind it — [game.js:1946-1956](/home/user/nova-survivor/game.js#L1946), [style.css:400-404](/home/user/nova-survivor/style.css#L400)
- Reroll costs **gems only**: 1, 2, 4, 8… up to 256 for consecutive rerolls within one level-up. The cost resets at every new level, and the button is hidden when the player cannot afford it. There is no banish, skip or lock — [game.js:1876-1881](/home/user/nova-survivor/game.js#L1876), [game.js:1888](/home/user/nova-survivor/game.js#L1888), [game.js:2810-2816](/home/user/nova-survivor/game.js#L2810)
- The "Auto-pick filler cards" toggle appears only when all 3 cards are fillers — [game.js:1882-1895](/home/user/nova-survivor/game.js#L1882), [game.js:1960-1965](/home/user/nova-survivor/game.js#L1960)
- One XP gain that crosses several levels queues one pick per level — [game.js:1440-1449](/home/user/nova-survivor/game.js#L1440), [game.js:1996-1999](/home/user/nova-survivor/game.js#L1996)
- A player can hold **at most 6 weapons**, ultimates included — [game.js:1907](/home/user/nova-survivor/game.js#L1907)

**XP curve and levelling**
- `xpForLevel = floor(6 + 4(lv−1) + 5·1.16^(lv−1))` — [game.js:300](/home/user/nova-survivor/game.js#L300). **(computed)** XP needed for one level: L1 11, L5 31, L10 61, L20 165, L31 555, L40 1,794, L50 7,403, L60 32,010. Cumulative XP to reach L10 is 282, L20 1,283, L31 4,559, L42 17,206, L50 49,954, L60 205,692.
- XP per orb = the enemy's XP × `xpValue(w)`. That value is 1.4 at w1, 1.0 at w10, 1.8 at w20, and capped at **2.6 from w30** — [game.js:593](/home/user/nova-survivor/game.js#L593). Orbs dropped: 1 per kill, 5 per elite, 14 per boss, 6 per ultimate — [game.js:792](/home/user/nova-survivor/game.js#L792). Orbs are pulled in from 1.55× the pickup radius (base 75) — [game.js:1370-1380](/home/user/nova-survivor/game.js#L1370), [game.js:267](/home/user/nova-survivor/game.js#L267)
- Measured median levels are **L13 at w10, L31 at w20, L42 at w30** — [game.js:2004-2005](/home/user/nova-survivor/game.js#L2004). The designer's comment says in-run levelling plateaus around **L45-50** by design, so that meta power decides depth — [game.js:583-586](/home/user/nova-survivor/game.js#L583)

**Synergies that exist**
- Global multipliers:
  - damage: applies to everything, ultimates included
  - fire rate: normal-weapon cooldowns, orb spin and shield recharge, but not ultimates
  - range: every weapon's reach, missile life and the camera
  - Multishot and Overcharge: guns only
  - crit: every direct hit; not burn ticks or blast splash

  — [game.js:862-868](/home/user/nova-survivor/game.js#L862), [game.js:1004](/home/user/nova-survivor/game.js#L1004), [game.js:1022](/home/user/nova-survivor/game.js#L1022), [game.js:1255](/home/user/nova-survivor/game.js#L1255), [game.js:1351](/home/user/nova-survivor/game.js#L1351)
- Specific interactions: Cryo's +50% vulnerability helps every weapon; Singularity's pull clusters enemies for area weapons; Chrono slows the field. Beyond these and the seven catalyst pairs, there are no weapon-weapon combos, set bonuses or passive items.

### Inferences
- **The guns dominate the scaling. (theoretical** single-target DPS at base stats, assuming every projectile hits.)
  - At L7: Blaster about 299, Scatter 159, Swarm 135, Rail 97 (per enemy on the line), Nova 42 (per enemy in the area).
  - With 5 Multishot and ×2.5 Overcharge the guns jump to about 1,280 (Blaster, 30 bolts per volley), 530 (Scatter, 37 pellets) and 780 (Swarm, 23 missiles). Nova and Rail do not move.
  - Overcharge exists only behind a maxed Blaster, which pushes every ship toward "always take the Blaster" and gives Vanguard a structural edge.
- **Evolutions are near-automatic.** Any one stack of a common stat qualifies, the card has weight 8, and a toast points to the catalyst. The genre's signature "aha" moment has no recipe-hunting or trade-off.
- **The auto-filler feature is effectively unreachable.** The pool holds about 150 picks (100 stat stacks, 36 weapon levels, 5 new weapons, up to 6 evolutions, 5 Overcharge) against a levelling plateau around L45-50, so fillers almost never appear in a realistic run.
- Unlocked ultimates take normal-weapon slots and have double offer weight. Unlocking more ultimates therefore dilutes the evolution path, a hidden trade-off that is never shown to the player.

### Gaps
- No pick-rate, win-rate or measured DPS data exists. The DPS figures above are formula-based and ignore pierce, misses, splash and enemy armor.

---

## 3. Ships (5): stats, roles, starting weapons, costs, real differentiation

### Takeaway
A ship is just a **starting weapon plus 1-5 small stat modifiers**. None has a unique ability, passive or card. Two ships cost coins (800 / 2,500) and two cost gems (800 / 1,500). Sovereign is strictly better than the free Vanguard.

### Cited Findings
| Ship | Role | Starting weapon | Cost | Modifiers | Hangar mastery (gems) |
|---|---|---|---|---|---|
| Vanguard | All-Rounder | Plasma Blaster | free | none | 2,000 lifetime kills (15) |
| Reaper | Glass Cannon | Scatter Cannon | 800 coins | +15% dmg, −20% HP | reach L18 in a run (18) |
| Bastion | Fortress | Aegis Orbs | 2,500 coins | +40% HP, +1 HP/s regen, −12% speed | survive 240 sim-s (18) |
| Specter | Assassin | Homing Swarm | **800 gems** | +15% speed, +10% crit, −10% HP | 1,500 lifetime kills (18) |
| Sovereign | Flagship | Rail Beam | **1,500 gems** | +10% dmg / fire / HP / speed / XP | 10 runs (18) |

Sources: [game.js:225-236](/home/user/nova-survivor/game.js#L225), [game.js:2545-2550](/home/user/nova-survivor/game.js#L2545). "Full Hangar" (own all 5) pays 50 gems — [game.js:2545](/home/user/nova-survivor/game.js#L2545).
- The modifiers multiply the base stats derived from meta progression — [game.js:257-277](/home/user/nova-survivor/game.js#L257). The P2W Starting Arsenal adds a random bonus weapon from Scatter/Orbs/Nova, never duplicating the ship's own — [game.js:291-296](/home/user/nova-survivor/game.js#L291)
- **(computed)** Displayed "Power" at zero meta, using `powerRating = dmg × fire × HP/100 × (1+crit×1.1) × 100` ([game.js:2343-2346](/home/user/nova-survivor/game.js#L2343)): Vanguard 106, Reaper 97, **Bastion 148**, Specter 105, **Sovereign 140**.

### Inferences
- Ship identity lasts only for the opening. The game guarantees a second weapon at levels 3-4, and all ships draw from the same weapon and stat pool. By mid-run builds converge, and ship choice reduces to a modest stat package.
- Specter's "deadly on the crit" fantasy is weak, because crit damage is fixed at ×2.1 and nothing scales it.
- Sovereign is a pay-to-win flagship: +10% on five stats with no downside.
- The roster is the main character-collection layer and has 5 entries. Assessment (unverified): genre leaders ship dozens of characters with unique passives or abilities.

### Gaps
- There are no per-ship performance or usage measurements.

---

## 4. Meta progression: coin shop, special-weapon codex, wave skip, records/battle log, relic toggle, Purist, gold rush

### Takeaway
Coins buy 6 limitless, exponentially priced stat upgrades, wave-skip start tiers and 2 ships. Everything genuinely new arrives instead through **missions** (7 ultimate weapons) or **gems** (2 ships, P2W items). The "special weapons" area of the Upgrades screen is an information codex with no upgrades to buy.

### Cited Findings
**Coin meta shop (META_DEFS), with no level cap** — [game.js:2047-2057](/home/user/nova-survivor/game.js#L2047)

Cost of level n = floor(base × step^n). All cumulative costs are **(computed)**.

| Upgrade | Effect per level | Base cost | Price step | Cum. to L10 | Cum. to L20 | Cum. to L30 | Cum. to L50 |
|---|---|---|---|---|---|---|---|
| Might | +6% base damage | 30 | ×1.22 | 855 | 7,131 | 53.0k | 2.84M |
| Vitality | +10 max HP | 25 | ×1.20 | 645 | 4,657 | 29.5k | 1.14M |
| Swiftness | +7 move speed | 25 | ×1.20 | 645 | 4,657 | 29.5k | 1.14M |
| Haste | +4% base fire rate | 35 | ×1.24 | 1,102 | 10,614 | 92.4k | 6.84M |
| Magnetism | +8 pickup range | 20 | ×1.18 | 464 | 2,920 | 15.8k | 436k |
| Greed | +6% coin gain | 45 | ×1.26 | 1,568 | 17,422 | 177k | 18.1M |

- Bulk buying in ×1 / ×10 / ×100 / MAX — [game.js:2058-2099](/home/user/nova-survivor/game.js#L2058)
- Base-stat formulas — [game.js:257-277](/home/user/nova-survivor/game.js#L257):
  - HP = 100 + 10·Vitality + 8·relicHP + 20·VIP
  - move = 200 + 7·Swift + 4·relicSpeed
  - damage = 1 + 0.06·Might + 0.03·relicDmg + 0.5·MegaDmg + 0.2·VIP
  - fire rate = 1 + 0.04·Haste + 0.02·relicFire + 0.2·VIP
  - pickup = 75 + 8·Magnet + 5·relicMagnet
  - coins = (1 + 0.06·Greed) × 2 (Doubler) × 1.2 (VIP)
  - XP = 1 + 0.02·relicXP + 0.2·VIP
  - crit = 5% + 1%·relicCrit
- There is **no coin meta** for crit or crit damage, XP gain, projectile count, area, armor, revival, luck, or reroll/banish/skip charges. The META_DEFS list above is the whole shop.

**"Special Weapons" section**
- The Upgrades screen's "Special Weapons · unlocked via Missions" list (`renderWeaponCodex`) shows each ultimate's LOCKED/UNLOCKED state and the mission that unlocks it. It has **no purchasable upgrade or level** — [index.html](/home/user/nova-survivor/index.html) (metashop section), [game.js:2111-2125](/home/user/nova-survivor/game.js#L2111)

**Wave skip**
- Start-wave tiers are 1, 6, 11, 16… (`SKIP_STEP = 5`). A tier can be bought only after reaching that wave (`save.maxWave`). Cost = floor(150 × 1.7^(tier−1)) — [game.js:2101-2145](/home/user/nova-survivor/game.js#L2101). **(computed)** W6 150, W11 255, W16 433, W21 736, W26 1,252, W31 2,129, W41 6,155, W51 17,788, W61 51,407, W81 429k. Cumulative to W31 is 4,955, to W51 about 43.0k, to W61 about 124.6k.
- The menu has a start-wave stepper and a "Skip" checkbox; with skipping off, the run starts at wave 1 — [game.js:2147-2165](/home/user/nova-survivor/game.js#L2147), [game.js:1795](/home/user/nova-survivor/game.js#L1795), [game.js:2800](/home/user/nova-survivor/game.js#L2800)
- Head start = **70% × the sum, over skipped waves, of the average XP actually earned in that wave**. Waves never played use the natural curve. The XP is converted into levels through an auto-build that prefers new weapons, then weapon levels, then evolutions, then Overcharge, then stats — [game.js:2016-2040](/home/user/nova-survivor/game.js#L2016). Per-wave XP history is kept for waves 1-200 — [game.js:387-394](/home/user/nova-survivor/game.js#L387)
- A skip run is flagged SKIP and voids the Purist mission — [game.js:1810-1813](/home/user/nova-survivor/game.js#L1810), [game.js:2512](/home/user/nova-survivor/game.js#L2512)

**Records, battle log, relic toggle, Purist, gold rush**
- Records show best wave, best survival, best level, most weapons, total kills, bosses slain, lifetime coins and runs played — [game.js:2403-2420](/home/user/nova-survivor/game.js#L2403). The battle log keeps the last 20 runs (12 shown), each tagged PREMIUM (crate relics deployed) or CLEAN, plus SKIP — [game.js:2424-2435](/home/user/nova-survivor/game.js#L2424), [game.js:2615-2619](/home/user/nova-survivor/game.js#L2615)
- The "Deploy premium relics" toggle zeroes every relic bonus when it is off — [game.js:256-259](/home/user/nova-survivor/game.js#L256), [game.js:2797](/home/user/nova-survivor/game.js#L2797)
- A **clean run** means no crate relics deployed and no wave skip. **P2W boosts (Mega Damage, VIP, Doubler, Guardian, Arsenal, Game Speed) and gem-bought ships do not void it** — [game.js:256](/home/user/nova-survivor/game.js#L256), [game.js:1811-1813](/home/user/nova-survivor/game.js#L1811)
- The Purist track asks for clean runs reaching wave 8 / 12 / 16 / 20 / 25, paying 22 / 20 / 18 / 16 / 30 gems. The final step unlocks **Midas Protocol**, and the track opens once 3 quests have been claimed — [game.js:2501-2502](/home/user/nova-survivor/game.js#L2501)
- Coins are never lost on death. They are banked when the player claims at the end of a run — [game.js:1846-1857](/home/user/nova-survivor/game.js#L1846)

### Inferences
- **Coin progression is almost purely numeric.** Its only content unlocks are Reaper and Bastion, plus wave-skip tiers as a convenience. Exponential prices mean each run buys fewer levels as the account grows, so felt progress decays. Greed is the compounding lever.
- **Midas Protocol is an economy accelerator.** At L5 it gives a permanent gold rush worth +1 coinValue per kill. Typical expected drops are 0.12-0.7 coinValue per kill, so it multiplies coin income several-fold. **(theoretical)** About +240% at the w29 enemy mix and about +390% at w9. It deals no damage, so it costs a weapon slot.
- **Wave skip mostly sells time.** Starting at W31 saves about 26 real minutes at base speed (about 9 at ×3), so skip and game speed both shorten sessions.
- The UI calls skip tiers "post-boss", but with `BOSS_EVERY = 10` that is true only of 11, 21, 31… The tiers 6, 16, 26… land mid-sector; `SKIP_STEP = 5` looks like a leftover from a 5-wave boss cadence ([game.js:2103](/home/user/nova-survivor/game.js#L2103), stale comment at [game.js:1818](/home/user/nova-survivor/game.js#L1818)).

### Gaps
- Actual coin income per run (needed to judge meta pacing) requires a simulation and was not measured.

---

## 5. Premium and monetization: gems, P2W shop, gacha, IAP tiers, rewarded ads, revives, daily login

### Takeaway
There is one premium currency, gems:
- **finite** P2W items: 3,420 gems to max
- gem ships: 2,300 gems
- **unbounded** sinks: crate relics (pure stat sticks), paid revives and rerolls

IAP (4 packs) and rewarded ads (3 placements) are simulated, each behind a single hook. There is no recurring monetization: no pass, subscription, starter pack or limited offer. No premium gems drop during runs.

### Cited Findings
- New saves start with 25 gems — [game.js:25](/home/user/nova-survivor/game.js#L25)
- **Every gem source:** IAP, ad gems, daily login, daily challenges, lifetime quests, mastery — [game.js:2214](/home/user/nova-survivor/game.js#L2214), [game.js:2227](/home/user/nova-survivor/game.js#L2227), [game.js:2331](/home/user/nova-survivor/game.js#L2331), [game.js:2670](/home/user/nova-survivor/game.js#L2670), [game.js:2681](/home/user/nova-survivor/game.js#L2681), [game.js:2765](/home/user/nova-survivor/game.js#L2765). `killEnemy` awards no premium gems — [game.js:788-829](/home/user/nova-survivor/game.js#L788)
- **Every gem sink:** paid revive, P2W items, gacha, reroll, gem ships — [game.js:1863](/home/user/nova-survivor/game.js#L1863), [game.js:2189](/home/user/nova-survivor/game.js#L2189), [game.js:2449](/home/user/nova-survivor/game.js#L2449), [game.js:2813](/home/user/nova-survivor/game.js#L2813), [game.js:2285-2287](/home/user/nova-survivor/game.js#L2285)

**P2W shop (P2W_DEFS)** — [game.js:2167-2196](/home/user/nova-survivor/game.js#L2167). Tiered cost = cost × step^owned; Mega Damage has no step, so its price is flat.

| Item | Price (gems) | Effect |
|---|---|---|
| Game Speed | 60 / 180 / 540 / 1,620 (×3 per tier; **2,400** total) | unlocks live speeds ×2…×5, which are 0.67-1.67× real time |
| ×2 Coins Forever | 100, once | coin multiplier ×2 |
| Mega Damage +50% | 80 per tier ×5 (400) | +0.5 additive damage multiplier per tier |
| Guardian Angel | 120, once | free auto-revive once per run ([game.js:1427-1431](/home/user/nova-survivor/game.js#L1427)) |
| Starting Arsenal | 160, once | start at L5 with a bonus weapon |
| VIP Pass | 240, once | in code: +20 max HP, +0.2 damage, +0.2 fire rate, +0.2 XP, ×1.2 coins. The shop text says "+20% to ALL stats", but speed, crit and magnet get nothing ([game.js:260-270](/home/user/nova-survivor/game.js#L260)) |

- **(computed)** Maxing every P2W item costs 3,420 gems. Adding Specter (800) and Sovereign (1,500) brings the finite premium catalogue to **5,720 gems**.

**IAP (simulated)** — [game.js:2198-2232](/home/user/nova-survivor/game.js#L2198)
- Packs: 50 gems for $0.99; 300 for $4.99 ("+20%"); 800 for $9.99 ("+33%"); 2,000 for $19.99 ("+60%"). A purchase grants gems instantly at the `REAL BILLING HOOK` comment — [game.js:2226](/home/user/nova-survivor/game.js#L2226)
- **(computed)** Price per gem runs from $0.0198 down to $0.0100. Measured against the $0.99 rate, the real bonuses are +19% / +59% / +98%, so the labels are inconsistent. The finite catalogue costs about $57-60 at the best rate.

**Gacha ("Legendary Crate")** — [game.js:198-220](/home/user/nova-survivor/game.js#L198), [game.js:2438-2463](/home/user/nova-survivor/game.js#L2438)
- Weights: common 55, rare 28, epic 12, legendary 4, mythic 1. The pool holds 16 items covering 7 stats: dmg, hp, speed, firerate, magnet, xp, crit.
- Pity: the 10th consecutive pull without legendary or better becomes a **legendary**, never a mythic. The code comment says "forces epic+", which does not match the code — [game.js:2440](/home/user/nova-survivor/game.js#L2440), [game.js:2453-2455](/home/user/nova-survivor/game.js#L2453)
- Costs: ×1 for 10, ×10 for 90, ×100 for 850 gems, with a "Pull Again ×N" button — [game.js:2823-2826](/home/user/nova-survivor/game.js#L2823), [game.js:2474-2477](/home/user/nova-survivor/game.js#L2474)
- **(computed,** 1M-pull simulation including pity) Effective rates: common 50.7%, rare 25.8%, epic 11.0%, **legendary 11.4%**, mythic 1.0%.
- **(computed)** Expected relic gain per 100 pulls (850 gems): about **+237% damage, +464 max HP, +65% fire rate, +22% crit, +51 move speed, +65 pickup, +26% XP**. Per relic point: 3% damage, 8 HP, 4 move, 2% fire rate, 5 pickup, 2% XP, 1% crit ([game.js:263-270](/home/user/nova-survivor/game.js#L263)).
- The store text says "Pull for **weapons** & relics", but the pool contains only stat relics — [index.html](/home/user/nova-survivor/index.html) (`gacha-desc`), [game.js:199-219](/home/user/nova-survivor/game.js#L199)
- The UI shows no odds. The README itself flags loot-box odds disclosure and Play-policy obligations — [README.md:394-396](/home/user/nova-survivor/README.md#L394)

**Ads, revives, login**
- Rewarded ads are simulated as a 2.3 s overlay. Placements: Free Gems 3×/day at 5 gems each; Free Revive once per run; Double Coins once per run on the results screen — [game.js:2234-2251](/home/user/nova-survivor/game.js#L2234), [game.js:2782-2794](/home/user/nova-survivor/game.js#L2782), [game.js:1839-1841](/home/user/nova-survivor/game.js#L1839)
- A paid revive costs 5 + 5 × (paid revives so far) gems, with no limit per run. It restores full HP, gives 2.5 s invulnerability and kills non-boss enemies within 320 px — [game.js:1858-1872](/home/user/nova-survivor/game.js#L1858)
- Daily login runs a 7-day cycle: **50 coins, 5 gems, 120 coins, 8 gems, 250 coins, 12 gems, 30 gems**, so a week pays 420 coins and 55 gems. A missed day resets the streak, and the cycle repeats with no escalation. The popup shows 1.8 s after boot — [game.js:2305-2336](/home/user/nova-survivor/game.js#L2305), [game.js:2847](/home/user/nova-survivor/game.js#L2847)
- Stated design intent: no energy system and no hard paywall. The README also claims rewarded ads are about a third of top survivors-likes' revenue, with Survivor.io around 65/35 IAP/ads. That claim is unsourced in the README — [README.md:253-258](/home/user/nova-survivor/README.md#L253)

### Inferences
- **Gem value ladder.** Mega Damage gives about 2.6× more damage per gem than the crate: 80 gems buys +50% from Mega Damage versus about +19% damage worth of relics, though relics also add HP and fire rate. Once the 3,420-gem catalogue is maxed, the crate is the only open-ended sink. A whale's marginal spend then buys flat stat points, with no collection sets, new mechanics or duplicate conversion.
- **Game Speed is the priciest line** (2,400 gems, about $24 at best) and directly sets pacing and session length. With a deliberately slow default, it risks reading as "pay to make the game playable" rather than an optional boost.
- **F2P gem flow, early-life upper bound (computed):** login averages about 7.9/day, ads 15/day, and daily challenges up to about 34/day (falling over time; see §6). That totals about 57/day, plus one-offs of 922 (quests) + 269 (mastery) + 25 (start). Specter (800 gems) takes about two weeks of perfect play; the full catalogue takes months.
- Assessment (unverified): mobile survivors-likes usually earn recurring revenue from battle/season passes, monthly cards, starter packs and ad-removal. NOVA has none of these, so its revenue is one-time catalogue purchases plus an open-ended stat gacha.

### Gaps
- Billing and ads are simulated, so there is no conversion or ARPDAU data. Exact pre-v2.0 prices, needed to confirm "doubled" pricing, were not diffed.

---

## 6. Goals and retention: daily challenges, lifetime quests, mastery, red-dot notifications

### Takeaway
Missions have three tiers, all paying gems:
- **Daily:** 3 challenges per day
- **Lifetime:** 7 chained tracks, 69 steps in total, each ending in an ultimate weapon
- **Mastery:** 13 one-time achievements

The daily tier has structural bugs. Targets grow +35% per distinct day played, with no cap and fixed rewards. One template becomes impossible from the 3rd day. The reset timer is computed in a different time zone from the actual reset.

### Cited Findings
**Daily challenges (CHAL_POOL)** — [game.js:2517-2525](/home/user/nova-survivor/game.js#L2517)
- There are 7 templates. Base target (reward in gems): kill 80 (12), survive 90 sim-s (12), reach level 9 (10), reach wave 6 (12), collect 150 coins (10), kill 1 boss (14), get a weapon to Lv 5 (10). Each day 3 are picked by an RNG seeded on the date — [game.js:2558-2561](/home/user/nova-survivor/game.js#L2558)
- Target = round(base × (1 + 0.35 × tier)) with a fixed reward. `tier` goes up by 1 on **every new date the game is opened**, with no cap or decay — [game.js:2562-2578](/home/user/nova-survivor/game.js#L2562). **(computed)**
  - tier 10: 360 kills, 405 s, L41, wave 27, 675 coins, 5 bosses, weapon Lv 23
  - tier 30: 920 kills, 1,035 s, **L104**, wave 69, 1,725 coins, 12 bosses
- **The weapon-level template has a target of 9 at tier 2**, above the max weapon level of 7 (5 for ultimates). It is unclaimable from the player's 3rd day on — [game.js:2524](/home/user/nova-survivor/game.js#L2524), [game.js:2594](/home/user/nova-survivor/game.js#L2594), [game.js:133-177](/home/user/nova-survivor/game.js#L133)
- Progress = max(stored, live run value), and can be claimed mid-run from the pause menu — [game.js:2599](/home/user/nova-survivor/game.js#L2599), [game.js:2807](/home/user/nova-survivor/game.js#L2807). "Reach wave" uses the current wave, which **includes the skip start wave** — [game.js:2590](/home/user/nova-survivor/game.js#L2590), [game.js:1795](/home/user/nova-survivor/game.js#L1795)
- `todayStr()` uses the **UTC** date, but the "resets in" countdown counts to **local** midnight — [game.js:2555](/home/user/nova-survivor/game.js#L2555), [game.js:2579-2583](/home/user/nova-survivor/game.js#L2579)

**Lifetime quests (QUEST_FIELDS)** — [game.js:2485-2503](/home/user/nova-survivor/game.js#L2485). Step targets are **(computed)**.

| Track | Stat (aggregation) | Steps | Targets | Sum | Opens after N claims | Unlocks |
|---|---|---|---|---|---|---|
| Slayer | kills (sum) | 12 | 25 → 2,162 | 6,438 kills | 0 | Tempest |
| Survivor | best sim time (max) | 10 | 30 → 447 s | — | 0 | Chrono Field |
| Tycoon | coins (sum) | 12 | 150 → 12,975 | 38,625 coins | 3 | Meteor Strike |
| Purist | clean wave (max) | 5 | 8, 12, 16, 20, 25 | — | 3 | Midas Protocol |
| Ascendant | best level in one run (max) | 10 | 5 → **53** | — | 6 | Singularity |
| Boss Hunter | bosses (sum) | 10 | 1 → 52 | 144 bosses | 9 | Annihilation |
| Veteran | runs (sum) | 10 | 3 → 62 | **210 runs** | 12 | Cryo Nova |

- Rewards per step fall from 22 to a floor of 6 gems (Purist pays 22/20/18/16/30). The total across all tracks is **922 gems** **(computed)** — [game.js:2487](/home/user/nova-survivor/game.js#L2487)
- Progress counts only after a track opens, and resets to 0 on claim, so overshoot is lost and each step needs at least one run — [game.js:2490-2493](/home/user/nova-survivor/game.js#L2490), [game.js:2626-2633](/home/user/nova-survivor/game.js#L2626), [game.js:2679-2680](/home/user/nova-survivor/game.js#L2679)
- Veteran counts every finished run, including runs ended immediately with "End Run (counts as defeat)" — [game.js:2509](/home/user/nova-survivor/game.js#L2509), [game.js:2809](/home/user/nova-survivor/game.js#L2809)

**Mastery (MASTERY_DEFS)** — [game.js:2527-2553](/home/user/nova-survivor/game.js#L2527)
- Weapon mastery: evolve each of 6 weapons (12 gems each), plus Master of Arms for all 6 (60).
- Hangar mastery: Full Hangar (50), plus 5 ship challenges (15-18 each).
- Total **269 gems (computed)**. The Aegis Shield evolution is deliberately excluded from `evCount`, so Riposte Field has no mastery entry — [game.js:2530](/home/user/nova-survivor/game.js#L2530)

**Red dots**
- The Missions tile on the menu and the Missions button on the pause screen show the total claimable count. The Daily / Lifetime / Mastery tabs each show their own count. A toast after each run says "N rewards ready to claim!" — [game.js:2637-2666](/home/user/nova-survivor/game.js#L2637), [game.js:1855-1856](/home/user/nova-survivor/game.js#L1855), [index.html](/home/user/nova-survivor/index.html)
- Upgrades, Hangar and Store never get a badge (affordable upgrades, purchasable ships and free ad gems are not flagged).

### Inferences
- **The daily loop defeats itself.** Difficulty compounds with days played while rewards stay flat. Within about 2-4 weeks most templates exceed a typical player's single-run capability: "reach level 41+" sits near the designed L45-50 plateau, and boss counts require very deep runs. Together with the impossible weapon template, daily gem income drifts toward zero exactly when habit formation matters.
- **Wave skip trivialises** "reach wave" dailies, and partly "reach level" dailies and Ascendant progress, through auto-levels. The Purist track correctly excludes skips; the dailies do not.
- **Lifetime pacing is uneven.** Survivor and Purist can finish in about 10 and 5 runs. Veteran needs 210 runs unless farmed with instant surrenders. Ascendant's final step (L53) sits above the designed plateau, making it likely the hardest unlock. Each track's final reward is a new weapon, which is the main source of genuine novelty in the meta.
- **Mastery is thin.** There are no masteries for ultimate weapons, no "defeat each ultimate boss", no sector or affix achievements, and none for the shield evolution.

### Gaps
- There is no telemetry on completion or claim rates (offline build).

---

## 7. Reward cadence map: per second, minute, run, day and week; short/mid/long-term chase; how often something new unlocks

### Takeaway
Cadence is rich in the first 20-30 waves:
- a new threat every 2-4 waves
- a level-up every 30-50 real seconds at base speed
- a boss every 9-10 real minutes

After about wave 35 it collapses to a level-up every 2-5 minutes, and nothing new appears after wave 62 apart from ultimate bosses. Outside runs, rewards are almost all numeric (coins, gems, stat levels). There are only about 11 discrete new-content unlocks in the whole meta, and the only weekly beat is day 7 of the login cycle.

### Cited Findings
**Per second, in a run**
- Feedback: damage numbers (≤70 on screen), budgeted hit sparks, layered explosions, XP-orb and coin "pops" with coin SFX — [game.js:1164-1180](/home/user/nova-survivor/game.js#L1164), [game.js:821](/home/user/nova-survivor/game.js#L821), [game.js:1379](/home/user/nova-survivor/game.js#L1379), [game.js:1389](/home/user/nova-survivor/game.js#L1389)
- **(theoretical)** Kill rate at base speed: about 0.25/s (w1), 0.55/s (w5), 1.8/s (w15), 2.7-3.7/s (w25-29), 3.4-5.9/s (w35-79). Rates triple at ×3 speed.
- Coin drop chance per kill is 12-70% for normal types and guaranteed for elites and bosses — [game.js:561-570](/home/user/nova-survivor/game.js#L561), [game.js:797-801](/home/user/nova-survivor/game.js#L797)

**Per minute, at base speed**
- One normal wave per real minute — [game.js:365](/home/user/nova-survivor/game.js#L365), [game.js:1755](/home/user/nova-survivor/game.js#L1755)
- Level-ups, from the measured medians L13@w10, L31@w20, L42@w30 ([game.js:2005](/home/user/nova-survivor/game.js#L2005)):
  - about 12 picks in sector 1, roughly one per 45 s
  - about 18 in sector 2, roughly one per 30 s
  - about 11 in sector 3, roughly one per 50 s
  - **(theoretical)** after about w35, 0.3-0.5 levels per wave (XP per wave about 1,600-2,900 against 3,600-7,400 XP per level), so one pick every 2-5 real minutes
- Debut toasts: enemies at w2, 4, 6, 8, 12, 15, 18, 22; affixes at w25, 32, 42, 52, 62 — [game.js:538-546](/home/user/nova-survivor/game.js#L538), [game.js:599-605](/home/user/nova-survivor/game.js#L599)
- A new sector backdrop and banner every 10 waves up to w51; the names cycle from w61 — [game.js:373-378](/home/user/nova-survivor/game.js#L373)

**Per sector and per mega event**
- A sector boss every 10 waves. **(computed)** Boss coins at coin multiplier 1: 36 (w10), 75 (w20), 112 (w30), 147 (w40 normal), 211 (w80 normal) — [game.js:797-801](/home/user/nova-survivor/game.js#L797), [game.js:822-827](/home/user/nova-survivor/game.js#L822)
- An ultimate boss every 40 waves. **(computed)** 1,380 coins at w40 and 1,980 at w80, about 9-12× a normal boss. In XP, though, an ultimate gives 6 orbs × a flat 90 = 540, against **1,456** for a normal boss at w30-40 (14 orbs × 40 × 2.6) — [game.js:698](/home/user/nova-survivor/game.js#L698), [game.js:792](/home/user/nova-survivor/game.js#L792)

**Per run**
- Banked coins (never lost); mission progress committed (at most one quest step per track per run); daily progress; mastery progress; records; a battle-log entry; optional ad-doubled coins; revive offers — [game.js:1846-1857](/home/user/nova-survivor/game.js#L1846), [game.js:2602-2636](/home/user/nova-survivor/game.js#L2602)
- **(theoretical)** Coins per wave at coin multiplier 1: 3 (w1), 7 (w5), 18 (w9), 65 (w15), 147 (w19), 219 (w25), 370 (w29), 595 (w45), 961 (w59). A fresh run to about w16 yields roughly 300-400 coins, against first meta levels of 20-45, Reaper at 800, Bastion at 2,500 and the W6 skip at 150. These figures ignore elites, Windfall, gold rush and multipliers.

**Per day**
- Login reward (cycle 50c / 5g / 120c / 8g / 250c / 12g / 30g); 3 daily challenges at 10-14 gems each; 3 ad gem claims at 5 each — [game.js:2306-2308](/home/user/nova-survivor/game.js#L2306), [game.js:2517-2525](/home/user/nova-survivor/game.js#L2517), [game.js:2246](/home/user/nova-survivor/game.js#L2246)

**Per week**
- Only the end of the 7-day login cycle (day 7: 30 gems). There are no weekly missions, events, leaderboards or seasons; no code exists for any of them, and the app makes no network calls.

**Long term**
- 7 ultimate weapons at the ends of the quest tracks; 4 purchasable ships; wave-skip tiers; limitless coin meta; the P2W catalogue; the gacha; records.

### Inferences
**What players chase**
- *Short term (seconds to minutes):* the next card, the next evolution, the next wave or boss, the next debut toast.
- *Mid term (runs to days):* the next coin-meta level, Reaper or Bastion, the next skip tier, the next quest step, dailies.
- *Long term (weeks):* ultimate weapons, gem ships, maxing P2W, best wave, the w40/w80 ultimate bosses.

**How often something genuinely new unlocks**
- *In a run:* every 2-4 waves until w22 (about every 2-4 real minutes at base speed), every ~10 waves until w62, then only every 40 waves.
- *In the meta:* about 11 discrete content unlocks in total (4 ships and 7 ultimates; the 4 ultimate-boss encounters are run events rather than unlocks), spread over tens of hours. Wave-skip tiers, Game Speed, Guardian and Arsenal are conveniences or boosts, not content.
- Everything else (6 coin stats, 7 relic stats, gems) is a bigger number.

**Mismatches with the design intent**
- The README promises "level-up every few seconds" ([README.md:122](/home/user/nova-survivor/README.md#L122)). At base speed the measured medians imply one every 30-50 s early and minutes apart late; only at ×3 to ×5 does early cadence approach "every 10-15 s".
- The XP reward of ultimate bosses is below that of normal bosses, which is consistent with the owner's "minimal gems" rule if "gems" means XP orbs. Their coin payout is the real spike.

### Gaps
- Real per-minute coin, XP and kill rates by account strength need the bot. The theoretical yields above are upper bounds.

---

## 8. Decision depth: real choices per run, build identity, how much of the run is autopilot

### Takeaway
A typical mid-length run contains about **40-50 three-card picks** plus continuous movement, and that is all. There are no active skills, consumables, map pickups (other than XP and coins), shop or events. Stat cards are generic, upgrade paths are fixed and evolutions are near-automatic, so builds have weak identities and converge on projectile guns, Multishot and Overcharge.

### Cited Findings
- **Movement is the only input.** Weapons fire automatically — [README.md:12](/home/user/nova-survivor/README.md#L12), [game.js:302-339](/home/user/nova-survivor/game.js#L302). Targeting is automatic for everything except the Scatter Cannon:
  - Blaster: aim-assist cone
  - Rail Beam: nearest target
  - Swarm: homing missiles
  - Orbs and Nova: omnidirectional
  - Scatter Cannon: fires along the heading, which turns at 11 rad/s

  — [game.js:891-970](/home/user/nova-survivor/game.js#L891), [game.js:305](/home/user/nova-survivor/game.js#L305)
- The only pickups are XP orbs and coins (the update loop collects only `G.gems` and `G.coins`). There are no health drops, chests, magnets or bombs, and no map events — [game.js:1370-1390](/home/user/nova-survivor/game.js#L1370)
- Decisions outside the card picks:
  - before a run: ship, start wave, Skip on/off, relics on/off
  - during a run: the speed toggle and pause
  - on death: gem revive, ad revive, ad double coins

  — [index.html](/home/user/nova-survivor/index.html), [game.js:1794-1844](/home/user/nova-survivor/game.js#L1794)
- Each level-up offers 3 cards with an escalating gem reroll and no banish, skip or lock. The evolution card has weight 8 against 2-4 for others — [game.js:1896-1942](/home/user/nova-survivor/game.js#L1896)
- Picks per run (medians): 12 by w10, 30 by w20, 41 by w30, then a plateau around L45-50 — [game.js:2005](/home/user/nova-survivor/game.js#L2005), [game.js:583-586](/home/user/nova-survivor/game.js#L583)

### Inferences
- **Few real trade-offs.**
  - No card has a downside: no curses, no negative stats, no mutually exclusive picks.
  - Weapon upgrade paths are linear, with no branching or alternative evolutions.
  - Catalysts are trivially satisfied.
  - The 6-slot cap fills by mid-run, after which choices shrink to "level X or stat Y".
  - Late picks are rare (one every 2-5 minutes at base speed) and small in impact.
- **Build identity is shallow.** It comes from which 6 of the 7 normal weapons (plus any unlocked ultimates) a player holds, and from the 7 evolutions. The scaling asymmetry (see §2) makes the projectile build the dominant line, while Nova and Rail cannot use the projectile stats.
- **Meta power dilutes in-run choices.** With Mega Damage ×5 (+2.5 to the base damage multiplier), twelve Amplify stacks add +62% instead of +216%, so in-run picks matter less as spend grows.
- **Skill expression** lies in dodging shooters, dashers, bombers and ultimate patterns, and in positioning for Scatter and Orbs. Straggler relocation removes kite-forever exploits. Otherwise the run is largely autopilot, which fits the genre only if build decisions carry the depth, and here they are thin.
- Assessment (unverified, genre norms): Brotato's between-wave shop and item economy, Vampire Survivors' passive-item evolution recipes, Banish/Skip, arcanas and chest openings, and Halls of Torment's trait choices are the usual sources of decision depth. NOVA has no equivalent of any of them.

### Gaps
- There is no data on how often each card is offered or chosen, or how often reroll is used.

---

## 9. Content volume and technical constraints

### Takeaway
The content inventory is small but polished, built as a zero-build, fully offline static HTML5 canvas game of about 436 KB of source:
- 14 base weapons (21 forms including evolutions)
- 14 enemy types including bosses
- 5 affixes
- 6 cosmetic sectors
- 5 ships
- 6 coin upgrades
- 6 P2W items
- 16 relics
- 27 mission lines (7 daily templates, 7 lifetime tracks, 13 masteries)

Saves are in localStorage, purchases and ads are simulated behind single hooks, and the game ships as a Capacitor wrapper and through GitHub Pages. There is **no music, no settings screen and no mute control**.

### Cited Findings
**Content counts**
- 7 normal weapons, 7 evolutions and 7 ultimates — [game.js:132-178](/home/user/nova-survivor/game.js#L132)
- 12 stat cards (100 stacks), Overcharge and 2 fillers — [game.js:182-196](/home/user/nova-survivor/game.js#L182), [game.js:1917-1940](/home/user/nova-survivor/game.js#L1917)
- 9 enemy types, 1 boss and 4 ultimate bosses — [game.js:560-571](/home/user/nova-survivor/game.js#L560), [game.js:667-672](/home/user/nova-survivor/game.js#L667)
- 5 affixes — [game.js:599-605](/home/user/nova-survivor/game.js#L599)
- 6 sector themes — [space.js:454-464](/home/user/nova-survivor/space.js#L454)
- 5 ships — [game.js:225-236](/home/user/nova-survivor/game.js#L225)
- 6 coin upgrades — [game.js:2049-2056](/home/user/nova-survivor/game.js#L2049)
- 6 P2W items — [game.js:2167-2174](/home/user/nova-survivor/game.js#L2167)
- 16 relics over 7 stats and 5 rarities — [game.js:198-219](/home/user/nova-survivor/game.js#L198)
- 7 daily templates, 7 lifetime tracks (69 steps) and 13 masteries — [game.js:2494-2551](/home/user/nova-survivor/game.js#L2494)
- A 7-day login cycle — [game.js:2306-2308](/home/user/nova-survivor/game.js#L2306)
- Sprite keys in `sprites.js`: player, 4 ship variants, 9 enemies, boss, 4 ultimates, gem, coin and missile (from a grep of `/home/user/nova-survivor/sprites.js`)

**Screens**
- Boot splash, HUD, main menu (start-wave selector), level-up, game over, hangar, daily reward, ad overlay, Upgrades (meta, wave skip, special-weapon codex), Loadout (stats, components, relic toggle, records, battle log), Missions (3 tabs), Premium Store (P2W, crate, IAP), crate result, pause and toast — [index.html](/home/user/nova-survivor/index.html)

**Code size (wc)**

| File | Lines | Size |
|---|---|---|
| `game.js` (one IIFE) | 2,873 | 159.9 KB |
| `sprites.js` | 1,542 | 103.3 KB |
| `space.js` | 754 | 49.0 KB |
| `fx.js` | 784 | 44.5 KB |
| `icons.js` | 85 | 11.7 KB |
| `style.css` | 669 | 51.7 KB |
| `index.html` | 273 | 16.3 KB |
| **Total source** | | **≈436 KB** |
| Single-file `nova-survivor.html` (fonts inlined) | 6,990 | 779 KB |

**Build and deploy**
- No build step: `index.html` loads icons → sprites → space → fx → game as plain script tags. `npm start` runs `npx serve`, and `build-standalone.py` inlines everything into one file — [index.html](/home/user/nova-survivor/index.html), [package.json](/home/user/nova-survivor/package.json), [build-standalone.py](/home/user/nova-survivor/build-standalone.py)
- Sprites are procedural and pre-lit; the only binary assets are the app icons, splash and two woff2 fonts (Saira, Manrope; OFL) — [README.md:6-9](/home/user/nova-survivor/README.md#L6), [README.md:40-67](/home/user/nova-survivor/README.md#L40)
- Capacitor: appId `com.novastudio.survivor`, `webDir "."`. The PWA manifest sets portrait fullscreen. A GitHub Actions workflow deploys the repo root to Pages on every push to main — [capacitor.config.json](/home/user/nova-survivor/capacitor.config.json), [manifest.json](/home/user/nova-survivor/manifest.json), [deploy-pages.yml](/home/user/nova-survivor/.github/workflows/deploy-pages.yml)
- Version strings disagree: the UI says v2.0, `package.json` says 1.3.0 — [index.html](/home/user/nova-survivor/index.html), [package.json](/home/user/nova-survivor/package.json)

**Saves, network, audio, performance**
- Saves use localStorage key `nova_survivor_save_v1`, with a forward-compatible merge on load and no cloud save — [game.js:22-78](/home/user/nova-survivor/game.js#L22). The README warns that localStorage is trivially editable and that receipts need server validation — [README.md:319-320](/home/user/nova-survivor/README.md#L319)
- There are no network calls or analytics in any JS file (a grep for `fetch(`, XHR, gtag, firebase and sendBeacon found none). Billing and ads are simulated at single hook points — [game.js:2226](/home/user/nova-survivor/game.js#L2226), [game.js:2239](/home/user/nova-survivor/game.js#L2239)
- Audio is 8 oscillator "beep" SFX. A `save.muted` flag exists, but no UI control sets it, and there is no music — [game.js:80-106](/home/user/nova-survivor/game.js#L80), [game.js:49](/home/user/nova-survivor/game.js#L49). There is no settings screen (volume, language, graphics) — [index.html](/home/user/nova-survivor/index.html)
- Performance guards: alive cap 200 on every device, FX budgets, a 70-item damage-text cap, device pixel ratio capped at 2 — [game.js:359](/home/user/nova-survivor/game.js#L359), [game.js:1165](/home/user/nova-survivor/game.js#L1165), [game.js:1171-1180](/home/user/nova-survivor/game.js#L1171), [game.js:113](/home/user/nova-survivor/game.js#L113)
- Test and debug hooks: `window.NOVA` exposes most systems plus a deterministic `step()`, and `window.NOVA_TUNE` can override TUNE. The repo contains no test files — [game.js:355-364](/home/user/nova-survivor/game.js#L355), [game.js:2849-2869](/home/user/nova-survivor/game.js#L2849)
- **Physics depends on speed and frame rate.** Knockback decays ×0.86 per frame and pickup drag ×0.9 per frame, while movement uses the speed-scaled dt. As a result, knockback distance grows with the game-speed tier and varies with frame rate — [game.js:1285](/home/user/nova-survivor/game.js#L1285), [game.js:1373](/home/user/nova-survivor/game.js#L1373), [game.js:1383](/home/user/nova-survivor/game.js#L1383), [game.js:1769](/home/user/nova-survivor/game.js#L1769)

### Inferences
- The architecture is easy to extend, since data tables (WEAPONS, STAT_UPS, E_DEF, META_DEFS and so on) drive most systems. But the monolithic 160 KB IIFE, global run state and missing automated tests mean every new system (items, character abilities, events) should be validated with the existing headless-bot approach.
- Offline localStorage saves risk being lost when Android clears WebView data, and they allow trivial currency edits. That matters as soon as real IAP ships.
- Missing music and audio settings are a notable polish and accessibility gap for a premium-visual v2.0 (assessment).

### Gaps
- No low-end Android profiling data. The bot harness referenced in the README is not in the repo.

---

## 10. Owner's standing design decisions (verbatim) and how the code implements them

### Takeaway
The current code implements almost every standing decision. There are three partial matches: "special-weapon upgrades" is only an informational codex; "minimal gems" from mega bosses is actually zero premium gems (and fewer XP orbs than a normal boss); and the "Purist / no premium gear" rule excludes only crate relics. A strategy must treat these decisions as fixed constraints.

### Cited Findings
**Verbatim owner decisions** (source: [owner brief](assignment://owner-brief), from conversations with the owner):
1. "bosses every 10th wave"
2. "ultimate/mega bosses rarer, unique, with much larger loot"
3. "basics early and specials introduced gradually, fewer basics late"
4. "base game speed 1/3 with premium speed tiers switchable live"
5. "wave skip starts at 6, 11, 16... with 70%-of-average-XP head start, toggleable"
6. "coins are the primary loot and mega bosses give minimal gems"
7. "coin meta upgrades are limitless with exponential prices"
8. "gem ships are very expensive (Specter 800, Sovereign 1,500 gems) and diamond upgrades were doubled in price"
9. "bulk buy 1/10/100/max and gacha pulls x1/x10/x100"
10. "short initial firing range"
11. "knockback ~0 unless upgraded, per-weapon knockback, enemies have mass"
12. "exponential XP per level with auto-select when only health/coins remain"
13. "reroll cost escalates when used consecutively"
14. "crate equipment (relics) can be toggled off"
15. "a lifetime 'Purist' mission (no premium gear to wave X) unlocks a unique weapon"
16. "gold rush (1 gold per kill)"
17. "a separate upgrades menu for special weapons"
18. "red-dot notifications labelled by tier (daily/lifetime)"
19. "the pay-to-win economy (gems, crates, speed tiers, VIP) is intentional"
20. "v2.0 just shipped a premium visual overhaul (pre-lit 3D-style sprites, sector backgrounds, VFX, Saira/Manrope fonts) and the 'Sector Director' difficulty model"

**How the code implements each decision**

| # | Status | Implementation |
|---|---|---|
| 1 | ✔ | `BOSS_EVERY = 10` ([game.js:367](/home/user/nova-survivor/game.js#L367)) |
| 2 | ✔ | Every 4th boss wave (40/80/120…); 4 unique bosses with their own attacks; 48 coins at ×5 value plus a 60× bonus, about 9-12× a normal boss's coins ([game.js:665-762](/home/user/nova-survivor/game.js#L665), [game.js:797-826](/home/user/nova-survivor/game.js#L797)) |
| 3 | ✔ | Basic weights decay to floors and specials debut one at a time; basics are about 5% of the mix by w35 **(computed)** ([game.js:535-559](/home/user/nova-survivor/game.js#L535)) |
| 4 | ✔ | `gameSpeedMult = (1+tier)/3` with a live button ([game.js:1751-1773](/home/user/nova-survivor/game.js#L1751)) |
| 5 | ✔ | Tiers 1, 6, 11, 16…, 70% XP bank, Skip checkbox ([game.js:2016-2040](/home/user/nova-survivor/game.js#L2016), [game.js:2103-2165](/home/user/nova-survivor/game.js#L2103), [game.js:2800](/home/user/nova-survivor/game.js#L2800)) |
| 6 | ✔ / note | No premium gems drop in runs. An ultimate drops 6 XP-gem orbs versus 14 for a normal boss; the code comment reads "mega bosses pay out in coins, not XP-gem orbs" ([game.js:792](/home/user/nova-survivor/game.js#L792)) |
| 7 | ✔ | base × step^level with no cap ([game.js:2047-2057](/home/user/nova-survivor/game.js#L2047)) |
| 8 | ✔ (prices) | Ship costs match ([game.js:232-235](/home/user/nova-survivor/game.js#L232)). The doubling itself is consistent with the commit "Shorter start range, pricier gem ships/boosts…" (441e773) but was not diffed |
| 9 | ✔ | ×1/×10/×100/MAX ([game.js:2080-2081](/home/user/nova-survivor/game.js#L2080)); pulls for 10/90/850 ([game.js:2823-2825](/home/user/nova-survivor/game.js#L2823)) |
| 10 | ✔ | 260 px base range ([game.js:1746](/home/user/nova-survivor/game.js#L1746)) |
| 11 | ✔ | Base knockback 0.1; Knockback card; per-weapon `kb`; enemy mass ([game.js:285](/home/user/nova-survivor/game.js#L285), [game.js:191](/home/user/nova-survivor/game.js#L191), [game.js:134-160](/home/user/nova-survivor/game.js#L134), [game.js:777-780](/home/user/nova-survivor/game.js#L777)) |
| 12 | ✔ | `xpForLevel` is exponential ([game.js:300](/home/user/nova-survivor/game.js#L300)); auto-pick toggle ([game.js:1882-1891](/home/user/nova-survivor/game.js#L1882)) |
| 13 | ✔ | 1→2→4→8… gems, reset each level ([game.js:1876](/home/user/nova-survivor/game.js#L1876), [game.js:1888](/home/user/nova-survivor/game.js#L1888)) |
| 14 | ✔ | Relic toggle ([game.js:256-259](/home/user/nova-survivor/game.js#L256), [game.js:2797](/home/user/nova-survivor/game.js#L2797)) |
| 15 | ✔ / partial | Purist track unlocks Midas ([game.js:2501-2502](/home/user/nova-survivor/game.js#L2501)), but "premium gear" means only crate relics: P2W boosts and gem ships are allowed ([game.js:1811-1813](/home/user/nova-survivor/game.js#L1811)) |
| 16 | ✔ | +max(1, round(coinMult × coinValue)) per kill during a rush ([game.js:791](/home/user/nova-survivor/game.js#L791)) |
| 17 | partial | A "Special Weapons" codex sits inside the Upgrades screen, with status and how-to-unlock only; there are no upgrade purchases ([game.js:2111-2125](/home/user/nova-survivor/game.js#L2111)) |
| 18 | ✔ | Per-tab Daily/Lifetime/Mastery badges; the menu tile is labelled "Daily · Lifetime" ([index.html](/home/user/nova-survivor/index.html), [game.js:2657-2666](/home/user/nova-survivor/game.js#L2657)) |
| 19 | ✔ | P2W shop, crate, speed tiers, VIP ([game.js:2167-2196](/home/user/nova-survivor/game.js#L2167)); intent stated in [README.md:127-136](/home/user/nova-survivor/README.md#L127) |
| 20 | ✔ | [README.md:38-93](/home/user/nova-survivor/README.md#L38); commits `360a279`, `afedfd2` (git log) |

### Inferences
- **The decisions tighten some genre problems.** A 1/3-speed default, an endless structure, an exponential XP curve, and ultimates every 40 waves (when median mid-save runs end around w51) together mean long sessions. They also mean rare ultimate-boss payoffs and slow late-run cadence for non-payers. A strategy that keeps these decisions has to add depth and novelty inside them, for example more boss variety at every 10th wave, more cards or items, and events within a sector. It should not reverse them.
- Two items should go back to the owner because the code diverges from their wording. Does "Purist / no premium gear" intend to exclude P2W boosts? Was "special-weapon upgrades" meant to be purchasable?

### Gaps
- Which decisions are firm and which are negotiable is not stated. The exact pre-doubling prices were not diffed from git history.

---

## 11. Weaknesses, bugs and missing elements relative to survivors-like norms (Vampire Survivors, Halls of Torment, Brotato, Survivor.io)

### Takeaway
The game's core is solid: wave-pure difficulty, telegraphed debuts, evolutions, mass and knockback, premium visuals. Its weaknesses are **depth and novelty**:
- a pattern-less sector boss reused every 10 waves
- no content after wave 62
- generic stat cards with trivially satisfied evolutions and no item, shop or banish layer
- ships without abilities
- few genuine unlocks
- a daily-challenge loop that defeats itself
- no recurring live-ops or monetization beats

### Cited Findings
**Confirmed bugs, exploits and inconsistencies in the code**
1. **Daily "weapon to Lv N" becomes impossible from the 3rd day played**, because the target of 9+ exceeds max level 7 — [game.js:2524](/home/user/nova-survivor/game.js#L2524), [game.js:2562-2566](/home/user/nova-survivor/game.js#L2562), [game.js:2594](/home/user/nova-survivor/game.js#L2594)
2. **Daily targets grow 35% per day opened, without limit, while rewards stay fixed.** By tier 30 the dailies ask for L104 or 12 bosses in one run — [game.js:2562-2578](/home/user/nova-survivor/game.js#L2562)
3. **The reset countdown is in local time but the day key is UTC** — [game.js:2555](/home/user/nova-survivor/game.js#L2555), [game.js:2579-2583](/home/user/nova-survivor/game.js#L2579)
4. **Purist "no premium gear" ignores P2W boosts and gem ships**, and the battle log tags such runs CLEAN — [game.js:256](/home/user/nova-survivor/game.js#L256), [game.js:1811-1813](/home/user/nova-survivor/game.js#L1811), [game.js:2430](/home/user/nova-survivor/game.js#L2430)
5. **Veteran (210 runs) can be farmed** by starting a run and choosing "End Run" at once — [game.js:2509](/home/user/nova-survivor/game.js#L2509), [game.js:2809](/home/user/nova-survivor/game.js#L2809)
6. **Wave skip satisfies "reach wave" dailies** and inflates "reach level" dailies and Ascendant progress — [game.js:2590-2592](/home/user/nova-survivor/game.js#L2590), [game.js:2022-2040](/home/user/nova-survivor/game.js#L2022)
7. **Knockback and drag decay per frame**, so knockback distance changes with speed tier and frame rate — [game.js:1285](/home/user/nova-survivor/game.js#L1285), [game.js:1769](/home/user/nova-survivor/game.js#L1769)
8. **Shop text versus code:**
   - the crate says "weapons & relics" but the pool is relics only
   - VIP says "+20% to ALL stats" but is +20 HP flat plus +0.2 damage / fire rate / XP and ×1.2 coins
   - the pity comment says "epic+" but the code grants a legendary
   - the IAP bonus labels are inconsistent

   — [index.html](/home/user/nova-survivor/index.html), [game.js:2173](/home/user/nova-survivor/game.js#L2173), [game.js:2440](/home/user/nova-survivor/game.js#L2440), [game.js:2198-2203](/home/user/nova-survivor/game.js#L2198)
9. **No gacha odds are shown anywhere in the UI**, although the README itself notes disclosure obligations — [README.md:394-396](/home/user/nova-survivor/README.md#L394)
10. **Documentation drift:**
    - The README references a `GAME_SPEED_BASE` constant that does not exist in the code ([README.md:357](/home/user/nova-survivor/README.md#L357)).
    - The file header still says "emoji sprites" ([game.js:4](/home/user/nova-survivor/game.js#L4)).
    - The boss-HP comment numbers are stale ([game.js:650-651](/home/user/nova-survivor/game.js#L650)).
    - A startRun comment says "skip targets (5, 10, 15…) are boss waves" ([game.js:1818](/home/user/nova-survivor/game.js#L1818)).
    - The README calls 6/16/26 "post-boss" ([README.md:149-151](/home/user/nova-survivor/README.md#L149)).
    - The README says "Level-up every few seconds" ([README.md:122](/home/user/nova-survivor/README.md#L122)).
11. **The Aegis Shield evolution has no Mastery entry**, by design per commit `a57e630`, which leaves a gap in the collection — [game.js:2530](/home/user/nova-survivor/game.js#L2530)
12. **The sector boss is a single, pattern-less chaser type** — [game.js:570](/home/user/nova-survivor/game.js#L570), [game.js:1246-1315](/home/user/nova-survivor/game.js#L1246)
13. **There is no mute or settings UI and no music** — [game.js:49](/home/user/nova-survivor/game.js#L49), [game.js:80-106](/home/user/nova-survivor/game.js#L80), [index.html](/home/user/nova-survivor/index.html)

### Inferences
These are assessments. Genre-norm references are from general knowledge and **not web-verified** in this pass.

**Structure**
- No run ever ends in a win, and there are no stages, modes or modifiers to choose. Vampire Survivors has 30-minute stages with a Reaper ending; Brotato is won at wave 20 with danger levels; Halls of Torment has timed stages with final bosses; Survivor.io has chapter clears. NOVA has an endless arena with 6 cosmetic backdrops, so there is no completion catharsis and no "next stage" novelty.

**Boss and encounter variety**
- Only 1 normal-boss type exists, plus 4 ultimates that typical players meet once or twice. The genre usually gives stage-specific bosses with patterns, mid-run elites that drop chests, and map events such as swarms, walls and shrines.

**Build depth**
- There is no passive-item layer with unique effects, no recipe hunting (any 1 stack evolves a weapon), no weapon unions, and no curses, risk/reward or exclusive choices.
- There is no shop or economy inside a run (Brotato), no chest-opening ritual (Vampire Survivors), and no Banish/Skip/free rerolls as earnable meta. The only reroll costs premium gems.
- Overcharge gated behind the Blaster, and the asymmetry between guns and beam/area weapons, narrow the viable builds.

**Characters**
- There are 5 ships with stat modifiers only. Genre rosters are large, with unique passives, starting kits or active abilities, and are the main long-term unlock driver.

**Meta breadth and novelty**
- The 6 numeric coin stats offer no crit, area, duration, amount, armor, luck, revival or growth. That makes about 11 genuine content unlocks in total, against hundreds of unlockables (weapons, items, characters, stages, achievements) in the PC leaders.

**Late-run cadence**
- After w35, level-ups slow to one every 2-5 minutes at base speed. After w62 nothing new appears.

**Retention layer**
- The dailies defeat themselves. There are no weekly goals, events, seasons, leaderboards (fully offline) or cloud saves. The 7-day login cycle does not escalate.

**Monetization**
- There is no recurring revenue item (no battle pass, monthly card, starter pack, ad-removal or limited offer). Game Speed monetises time directly against a slow default, and the open-ended sink (relics) is pure stats. Standard on mobile, but it lacks the collection and merge systems of Survivor.io-style equipment.

**Feel and polish**
- The default 1/3 speed makes early waves sparse, with the first boss at about 9 minutes and the first level-up at about 30 s. There is no music and no audio control.

**Strengths to preserve** (from the code)
- History-free wave scaling with a transparent difficulty spine
- Telegraphed "NEW THREAT" debuts
- Straggler relocation (no kiting exploits)
- A fair contact-damage stream with capped blasts
- Per-weapon knockback and mass physics
- Seven distinct evolutions
- Mechanically distinct ultimate weapons
- Clean versus premium run tagging
- Wave skip with an earned head start
- Layered mission tiers
- Fully offline, single-file portability with premium v2.0 visuals

### Gaps
- **Genre comparisons were not web-verified.** The web-search budget shared across agents was used up before any search ran, and no workaround was attempted. Cross-check content counts and run lengths for Vampire Survivors, Halls of Torment, Brotato and Survivor.io, and their monetization features (battle pass, equipment gacha), against the genre researcher's notes before using these comparisons.
- No player telemetry, reviews or retention data exist for NOVA; the build is offline and IAP and ads are simulated. Severity rankings above are design judgement, not measured impact.

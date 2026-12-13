# Phase 3 spec: options over numbers

> **Tuned values and review changes (read this first).** The body below is the spec as written before tuning; it is
> kept as the design record. What shipped differs in these places. Current values: `game.js` (README "Phase 3 knobs");
> measurements: `tools/bot/README.md` ("Phase 3 tuning" and "Phase 3 review fixes").
>
> **Tuning (c9223bf).** One Gun Short: weapon amplifiers, Reinforce and Nanobots count once (`SHIP_RULES.reaper.statOnce`);
> Homing Swarm damage 14 → 13. Prices for the 9.4 pacing: variants 5,000 → 40,000, shop paints 3,000 → 50,000, Charge Rack
> 5,200 / 10,000 / 16,000 / 26,000. Mutators: Big Game `xpK` 1.6, Horde `coinPerKillK` 0.625, Elite Hunt `eliteCoinK`
> 3 → 1/3, Elite Hunt and Big Game `coin` 0.10. `LADDER.hpStep` stays 1.14 and `twinHpK` 0.6 (no retune was needed).
>
> **Review fixes (after two adversarial reviews).**
> - Midas Protocol's gold rush pays × the mutator's per-kill coin factor (`coinPerKillK`), like every per-kill coin.
> - Cryo Nova and Permafrost: bosses freeze for 30% of the duration, then stay immune for 2 s (`BOSS_FREEZE`,
>   `freezeEnemy()`). Permafrost no longer holds a boss frozen for good; both texts say "Bosses resist".
> - Horde was easier than no mutator while paid as a hard one. Each kill now pays 38% less XP as well as coins (`xpK` 0.625:
>   1.6× the kills had meant 1.6× the XP) and enemies keep more HP (`hpK` 0.72 → 0.8): "60% more enemies, each with 20% less
>   HP and 38% fewer coins and XP", still +10% coins. Horde vs none: mid r0 +10 → −7.5 pp clear, coins/min +9% (median);
>   strong Threat 10 +42.5 → +6 pp.
> - Mutators explain themselves: Run Setup shows the selected (or tapped locked) mutator's rules under the chips, a locked
>   chip names its Board feat, tier and condition, and Board reward chips carry a one-line description.
> - One ★ PURE rule (`p3PureState`: meta off, clean loadout, Wave 1, no mutator) drives the menu chip, Run Setup, the
>   Loadout and the run. A struck chip says what is missing.
> - Decree reads "No base Reroll or Skip (Charge Rack slots still add theirs)"; the Reaper trade line is "5 weapon slots."
> - The victory card shows the rung and the mutator coin bonus on separate rows and keeps EXTRACT / CONTINUE on screen. A clear
>   survives an app kill on the victory screen: `pendingRun` holds the whole run and the next launch commits it through
>   Collect's functions (run log, battle log, lifetime stats, Board feats), once.
> - Purchases (Rack slots, variants, shop paints, respec) arm on the first tap and confirm 0.35-2.5 s later. Respec reads
>   "10% fee". Level-up hands never repeat a card. Scrap Converter counts only Rerolls that arrive.
> - Loadout: the switches lock during a run ("Change between runs"), the ladder grid and PURE switch appear with the rung
>   row, and a tapped cell's detail sits in a caption under the grid. Escape and the Android back button close the
>   topmost sheet first (`@capacitor/app`).

Implementation spec for roadmap items 3.1 to 3.4 ([ROADMAP.md](../ROADMAP.md), Phase 3). It builds on the Phase 2
systems in [phase2-weighted-picks.md](phase2-weighted-picks.md): charges, caches, modules, forks and run log v2.

Two builders work **one after the other on the same branch**. B starts from A's finished commit, so B may call
A's functions directly. A still guards every call into B's code with `typeof`, so A's build runs and passes its
own tests before B lands.

- **Builder A (first)** builds:
  - ship rules (3.1) and the per-ship Threat ladder (3.2), with its director offsets and rewards;
  - the meta toggle ("pure" runs) and the 5×10 ladder grid;
  - the rung UI on the menu, HUD, results and battle log;
  - run log v3 and the bot's rung options.
- **Builder B (second)** builds:
  - the quest board (3.3), unlock gating (`isUnlocked` / `grantUnlock`), the starter pool and grandfathering;
  - the new modules, trade-off cards, mutators and paints;
  - the coin-shop options (3.4): Charge Rack, respec, special-weapon variants and the paint shop;
  - `tools/bot/pacing.js`.

Section 10 lists every code region, every function each side exposes, and the trim order if time runs short.
Line references are to `game.js` at 07e158e.

**Hard rules (owner decisions, binding).**
- Sell breadth, not power. Nothing that adds combat power is sold for gems or money. Coins and play unlock
  options. Every Phase 3 purchase costs **coins only**, never gems.
- Coin meta upgrades stay limitless with exponential prices, and coins also buy options (#7).
- The special-weapons menu gets something to buy (#17).
- Gem ships are sidegrades.
- A clean run means relics off and ×2 Coins off (#15).
- The 40-wave expedition ends with the ultimate finale at wave 40, with Endless after. Bosses come every 10th
  wave. Wave skip starts at sector starts with the 70% XP rule. Real time is the default speed.
- Unchanged: coins are the primary loot, XP is exponential, the opening range is short, and knockback stays ~0
  unless upgraded.
- Sector Director difficulty stays a pure function of the wave, plus rung and mutator offsets that are fixed at
  run start.
- No energy timers, no FOMO, no paid power, no new in-action inputs. Every new control is a tap on a menu or a
  choice screen.
- Existing saves never lose anything they earned. Old saves load, there are no console errors, DOM access is
  null-safe, and existing `window.NOVA` exports stay.

**Owner approvals this spec relies on (2026-12-11).**
1. Sovereign's **Decree** rule replaces its fire-rate and XP bonuses. Owners get no refund.
2. Clears from a wave-skip start (w11 / w21 / w31) **count** toward rung unlocks.

---

## 0. Baseline

### 0.1 What the code does today

| System | Current code (07e158e) | Phase 3 change |
|---|---|---|
| Ships | `SHIPS` L278: stat `mods` only. Reaper `{dmg .15, hp −.20}`, Bastion `{hp .40, regen 1, speed −.12}`, Specter `{speed .15, crit .10, hp −.10}`, Sovereign `{dmg .10, fire .10, xp .15, speed −.10, magnet −.30}`. Costs: Reaper 800 c, Bastion 2,500 c, Specter 800 gems, Sovereign 1,500 gems | One rule per ship (1.1). Reaper dmg .10, Bastion dmg −.15, Sovereign loses `fire` and `xp` |
| Stats | `baseStats()` L312: meta + relics + ship. `newPlayer()` L333: `slotCap 6`, `critMult 2.1` | Meta toggle (2.7). `p3ApplyPlayer` hook |
| Charges | `CHARGE_START` 1/1/1/1 and `CHARGE_CAP` 5 (L4041). `grantCharges` L4052. Supply pods `CACHE_SRC.P` +1 Reroll (L4275) | Per-ship start and cap, rung 4 offsets, Charge Rack |
| Level-up | `rollCards()` L2453 deals a hard-coded **3** cards | `p3HandSize()`: 2 to 4 |
| Coin meta | `META_DEFS` L2612: might, vitality, swift, haste, magnet, greed; `base·step^lvl`, limitless | Unchanged, plus a respec (4.2) |
| Lifetime quests | `QUEST_FIELDS` L3273: 7 chains (slayer, survivor, tycoon, ascend, boss, veteran, purist), gems per step, each ends in an ultimate | **Unchanged** |
| Mastery | `MASTERY_DEFS` L3314: 7 evolution + 6 hangar achievements | Unchanged |
| Modules | `MODULES` L4223: 16 (6 common, 6 rare, 4 epic), all in every cache pool | 20 modules; 11 in the starter pool (3.4) |
| Forks | `PHASE2_FORKS` L1348: 6 forks for nova, orbit and laser | All 6 stay in the starter pool |
| Evolutions | `EVO_RECIPES` L4192: 7 recipes, cache-only | Unchanged |
| Director | `TUNE` L405. `hpMult` L630, `dmgMult` L638, `threatRate` L516, `aliveCap` L572, `eliteChance` L667, `AFFIXES` L660 (debuts 25/32/42/52/62), `ENEMY_INTRO` L594 | Rung and mutator offsets through `G.lp` (2.2) |
| Bosses | `spawnBoss` L723. `initBossPattern` L861 (`cdK`). `spawnBossEvent` L783: one ultimate at w40, picked by `G.runSeed` | Escorts, boss HP/cooldown, twin finale |
| Records | `save.exp` (`expNorm` L4557): `clears`, `cleanClears`, `firstClear`, `bestTime`, `endlessBest`, `ship[k] = {clears, best}`. `expVictory` L4654 records clears "for the future Threat ladder" | Ladder records per ship and rung (2.5) |
| Special weapons | `renderWeaponCodex` L2678: a list of the 7 ultimates with nothing to buy | Sells 7 variants (4.3) |

### 0.2 Measured baseline (reused; not re-measured for this spec)

All numbers come from the bot at a 1/60 s step on the real game, at 1.0×, maxWave 40, with 5 ships per seed.

**Phase 2 build, rung 0:**
- **Mid clears:** 85% overall. Bastion is the strongest ship (100%) and Specter the weakest (75%), so the other
  three average about 83%.
- **Mid coins:** about 633 coins/min. The Phase 2 README records **626**/min and 9,224 per cleared run.
- **Mid expedition:** 14.2 min.
- **Boss fights:** 14 / 24 / 33 s at w10 / w20 / w30; the finale takes 82 s.
- **Strong:** clears 100% in 12.6 min, with a 37 s finale.
- **Fresh:** gets past w10 90% of the time.

**HP-only calibration** (a flat enemy-HP multiplier and nothing else; approximate):

| HP multiplier | ×1.15 | ×1.30 | ×1.60 | ×2.6 | ×3.0 | ×4.5 |
|---|---|---|---|---|---|---|
| mid clears | ~80% | ~50% | ~30% | – | – | – |
| strong clears | – | – | – | holds (~90%+) | 3/10 | 0/10 |

---

## 1. Ship rules (3.1, Builder A)

Each ship gets one rule-changing passive and a real trade-off. None of them adds an input.

### 1.1 The rules

| ship | rule | effect | trade-off | `SHIPS[k].mods` change |
|---|---|---|---|---|
| Vanguard | **Quartermaster** | +1 of every charge at launch (2 / 2 / 2 / 2). Charge cap **7** instead of 5 | no stat edge (mods stay `{}`) | – |
| Reaper | **One Gun Short** | stat cards count double: ×2 effect and **2 stacks** toward the cap | **5 weapon slots**; damage bonus drops from +15% to +10% | `dmg 0.15 → 0.10` |
| Bastion | **Bulwark Core** | orbs deal +10% damage per 100 max HP (live value) | **all damage −15%** | add `dmg: −0.15` |
| Specter | **Keen Edge** | each 1% crit chance adds +2% crit damage (`critMult + 2·crit`, live) | non-crit hits −10% | – |
| Sovereign | **Decree** | level-ups show **4** cards | starts with no Reroll or Skip charge; coin rerolls cost double; its fire-rate and XP bonuses are removed (owner approved, no refund) | remove `fire` and `xp`: `{dmg .10, speed −.10, magnet −.30}` |

```js
// PHASE 3 · A — data (tuning knobs: chargeCap, statStep, orbHpK, critPerCrit, nonCrit, rerollK, plus SHIPS[k].mods)
const SHIP_RULES = {
  vanguard:  { id:'quartermaster', name:'Quartermaster', icon:'chest',
               desc:'Launch with +1 of every charge. Charges cap at 7.', trade:'No stat edge.',
               chargeStart:{ banish:1, lock:1, skip:1, reroll:1 }, chargeCap:7 },
  reaper:    { id:'onegunshort', name:'One Gun Short', icon:'sword',
               desc:'Stat cards count double: twice the effect, two stacks toward the cap.', trade:'5 weapon slots. Damage bonus +10%.',
               statStep:2, slotCap:5 },
  bastion:   { id:'bulwarkcore', name:'Bulwark Core', icon:'shield',
               desc:'Orbs deal +10% damage per 100 max HP.', trade:'All damage −15%.', orbHpK:0.10 },
  specter:   { id:'keenedge', name:'Keen Edge', icon:'target',
               desc:'Each 1% crit chance adds +2% crit damage.', trade:'Non-crit hits −10%.', critPerCrit:2.0, nonCrit:0.90 },
  sovereign: { id:'decree', name:'Decree', icon:'crown',
               desc:'Level-ups show 4 cards.', trade:'No starting Reroll or Skip. Coin rerolls cost double. No fire-rate or XP bonus.',
               handDelta:1, chargeStart:{ skip:-1, reroll:-1 }, rerollK:2 },
};
function p3Rule(ship) { return SHIP_RULES[ship || save.ship] || SHIP_RULES.vanguard; }
```

### 1.2 Exact mechanics and hooks

Run-start snapshot. `p3RunStart()` (2.2) also sets:
- `G.rule = p3Rule()`;
- `G.keen = G.rule.critPerCrit ? { cm: G.rule.critPerCrit, non: G.rule.nonCrit } : null`;
- `G.orbHpK = G.rule.orbHpK || 0`;
- `G.rerollK = G.rule.rerollK || 1`.

Hot paths read these flags and never look anything up per hit.

| rule | where (function, line) | edit |
|---|---|---|
| Quartermaster | `p2RunStart` L4066 | `charges: p3ChargeStart()` replaces `{ ...CHARGE_START }` |
| Quartermaster | `grantCharges` L4052, `renderCache` (MAX label) | `CHARGE_CAP` → `p3ChargeCap()` |
| One Gun Short | `newPlayer` L333 (via `p3ApplyPlayer`) | `p.slotCap = G.rule.slotCap \|\| 6` |
| One Gun Short | `applyCardEffect` stat branch L2535 | `const n = p3StatStep(p, s); p.statLvl[k] += n; for (i < n) s.apply(p);` |
| One Gun Short | `renderCards` stat tag L2504 | `UPGRADE 3-4/12 · ×2` when `n = 2` |
| Bulwark Core | `updateOrbs` L1293 | `dmg *= (G.orbHpK ? 1 + G.orbHpK * p.maxHp / 100 : 1)` |
| Keen Edge | `rollDamage` L1102 | crit: `p.critMult + (G.keen ? G.keen.cm * Math.min(1, p.crit) : 0)`; non-crit: `× (G.keen ? G.keen.non : 1)` (multiplies the Lethal Focus factor) |
| Decree | `rollCards` L2453 | hand size from `p3HandSize()` (2.4) |
| Decree | `rerollCoinCost` L4059 | `× (G.rerollK \|\| 1)` |
| Decree | `p3ChargeStart` | `chargeStart` offsets |

```js
function p3ChargeCap() { return (G.rule || p3Rule()).chargeCap || CHARGE_CAP; }
function p3ChargeStart() {                       // base 1 + ship rule + Charge Rack (B) + rung offset, clamped to [0, cap]
  const r = G.rule || p3Rule(), L = LPk(), cap = p3ChargeCap(), out = {};
  const rack = typeof p3bRackStart === 'function' ? p3bRackStart() : {};
  for (const k of CHARGE_KEYS)
    out[k] = clamp((CHARGE_START[k] | 0) + ((r.chargeStart || {})[k] | 0) + (rack[k] | 0) + (L.chargeDelta | 0), 0, cap);
  return out;
}
function p3StatStep(p, s) {                      // Reaper: 2 stacks per pick, never past the card's cap
  const st = (G.rule || p3Rule()).statStep || 1;
  return st > 1 ? Math.max(1, Math.min(st, s.max - ((p.statLvl && p.statLvl[s.key]) | 0))) : 1;
}
```

**Notes:**
- `cardPool` still offers a stat card while `lvl < max`. At `max − 1` Reaper gets one stack.
- Doubling applies to every `STAT_UPS` card: amplifiers, Lethal Focus (its non-crit penalty doubles too, since it
  reads `statLvl.critdmg`) and B's trade-off cards.
- Evolution recipes count stacks, so Reaper meets catalysts in about half the picks. That is the One Armed fantasy.
- The wave-skip auto-build goes through `applyCardEffect`, so every rule also applies to skipped levels.
- The Loadout "Crit Damage" row and `powerRating` show Specter's effective value `critMult + 2·crit`.
- `shipModChips` already renders the new `mods`.

### 1.3 Expected effect on a mid save, and the tuning knobs

| ship | Phase 2 mid clears | what the rule does on a mid save | expectation | knob if out of band (9.1) |
|---|---|---|---|---|
| Vanguard | ~83% | 2 of each charge at launch, so more banishes and locks; cap 7 | +0-5 pp | `chargeCap` 7 → 6 |
| Reaper | ~83% | Amplify +36% per pick, Multishot 5 in 3 picks; one weapon fewer; damage ×1.10 / 1.15 | +0-10 pp | `mods.dmg` 0.10 → 0.05 |
| Bastion | 100% | 350 max HP gives orbs ×1.35 × 0.85 = **×1.15**; 530 HP gives ×1.30; every other weapon ×0.85 | −3-8 pp | `orbHpK` 0.10 → 0.08, or `mods.dmg` −0.15 → −0.20 |
| Specter | 75% | average hit vs no rule: **×0.97** at 15% crit, **×1.17** at 39%, **×1.60** at 75% | +5-10 pp (the bot weights crit, 8.1) | `critPerCrit` 2.0 ↔ 2.5, `nonCrit` 0.90 ↔ 0.95 |
| Sovereign | ~83% | 4 cards per level-up; fire ×0.91; XP ×0.87 | −0-5 pp | `mods.dmg` 0.10 → 0.15 |

Tune **only** these constants. Never touch `TUNE` for ship balance.

### 1.4 Text

The Hangar card shows a rule line under the description: `⚙ <b>Quartermaster</b> · Launch with +1 of every
charge. Charges cap at 7. <i>No stat edge.</i>` (`.ship-rule`). The Loadout shows the same line under
"Active Components".

New `SHIPS[k].desc` strings:

| ship | desc |
|---|---|
| vanguard | "Balanced strike craft with a deep supply locker: every run starts with spare charges." |
| reaper | "Hits hard, folds fast. Fewer hardpoints, but every upgrade counts twice." |
| bastion | "A walking wall whose orbs draw power from the hull. Slow to kill, slower to die." |
| specter | "Fast and fragile. The sharper its aim, the deadlier its crits." |
| sovereign | "Command flagship: four options at every level-up, but slow, short-ranged and short on rerolls." |

---

## 2. The Threat ladder (3.2, Builder A)

### 2.1 Rungs

There are 10 rungs per ship, on top of rung 0 (the standard expedition). Each rung keeps everything below it and
adds one composition change. Every rung also compounds enemy HP ×1.14 and adds +9% enemy damage, +3% spawn rate,
+15% coins and +3% XP.

| rung | composition change (`RUNG_TEXT`) | enemy HP × | dmg × | spawn × | coins × | XP × |
|---|---|---|---|---|---|---|
| 0 | Standard expedition | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 1 | Threat rises: tougher, harder-hitting, denser (scaling only) | 1.14 | 1.09 | 1.03 | 1.15 | 1.03 |
| 2 | Elite affixes arrive **8 waves early** | 1.30 | 1.18 | 1.06 | 1.30 | 1.06 |
| 3 | **Two elite Brutes escort** every sector boss | 1.48 | 1.27 | 1.09 | 1.45 | 1.09 |
| 4 | **One fewer starting charge** of each type; supply pods drop **no Reroll** | 1.69 | 1.36 | 1.12 | 1.60 | 1.12 |
| 5 | **Specials arrive early**; boss waves draw **more adds** | 1.93 | 1.45 | 1.15 | 1.75 | 1.15 |
| 6 | **Elite Surge** waves (w18, w28, w38, then every sector) | 2.19 | 1.54 | 1.18 | 1.90 | 1.18 |
| 7 | Level-ups show **one card fewer** | 2.50 | 1.63 | 1.21 | 2.05 | 1.21 |
| 8 | Sector bosses: **+25% HP, attack 25% more often** | 2.85 | 1.72 | 1.24 | 2.20 | 1.24 |
| 9 | Elite affixes arrive **16 waves early** (replaces rung 2's 8) | 3.25 | 1.81 | 1.27 | 2.35 | 1.27 |
| 10 | **Twin finale**: two ultimates at once at wave 40 | 3.71 | 1.90 | 1.30 | 2.50 | 1.30 |

- "Enemy HP" covers every enemy, sector boss, escort and ultimate.
- "Damage" covers contact, bullets, boss patterns and death blasts. Every existing per-hit cap of
  `TUNE.blastCap` (45% max HP) still applies.
- "Spawn" multiplies `threatRate`. The alive cap (≤ 200) is unchanged, for frame rate.
- Coins and XP multiply the player's `coinMult` and `xpMult` for the run.

### 2.2 `ladderParams(rung, mutator)`: one function, applied as offsets on the Sector Director

```js
const LADDER = {                                   // PHASE 3 · A — tuning knobs: hpStep (first), dmgStep, then the composition values
  MAX: 10, hpStep: 1.14, dmgStep: 0.09, rateStep: 0.03, coinStep: 0.15, xpStep: 0.03,
  affixFloor: [5, 7, 12, 13, 15],                  // earliest debut per AFFIXES index when shifted
  escortN: 2, escortType: 'brute', escortOff: 150,
  INTRO_R5: { tank:3, dasher:5, shooter:6, splitter:8, bomber:12, healer:14, brute:19 },
  addsFill: 0.55, addsRamp: 1.6,                   // boss waves: adds while the field < 55% of cap (was 35%), rate ×1.6 (k9 ramp 0.5 → 0.8)
  surgeK: 7, surgeChance: 0.25, surgeLook: 10,     // Elite Surge: k = 7 of sectors 2+; 25% elites; affixes debuting by w+10
  bossHpK: 1.25, bossCdK: 0.8, twinHpK: 0.6,
  keyFirstClear: 1, paintRungs: [3, 10],
};
const RUNG_TEXT = [ /* the 11 strings of 2.1 */ ];
function ladderParams(rung, mutId) {              // pure: (rung, mutator) → params. Never reads run history.
  const r = Math.max(0, Math.min(LADDER.MAX, rung | 0));
  const L = {
    rung: r, mut: mutId || null,
    hpK: Math.pow(LADDER.hpStep, r), dmgK: 1 + LADDER.dmgStep * r, rateK: 1 + LADDER.rateStep * r,
    coinK: 1 + LADDER.coinStep * r, xpK: 1 + LADDER.xpStep * r,
    affixShift: r >= 9 ? 16 : r >= 2 ? 8 : 0,
    escorts: r >= 3 ? LADDER.escortN : 0,
    chargeDelta: r >= 4 ? -1 : 0, podReroll: r < 4,
    introR5: r >= 5, addsFill: r >= 5 ? LADDER.addsFill : TUNE.bossAddsFill, addsRamp: r >= 5 ? LADDER.addsRamp : 1,
    surge: r >= 6, handDelta: r >= 7 ? -1 : 0,
    bossHpK: r >= 8 ? LADDER.bossHpK : 1, bossCdK: r >= 8 ? LADDER.bossCdK : 1,
    twinFinale: r >= 10,
    // mutator-only keys (B's P3_MUTATORS use them; rungs leave them neutral)
    eliteK: 1, eliteCoinK: 1, coinPerKillK: 1, playerHpK: 1, playerDmgK: 1, uniformDraft: false,
  };
  const M = mutId && typeof p3bMutatorParams === 'function' ? p3bMutatorParams(mutId) : null;
  if (M) for (const k in M) {                      // merge: *K keys multiply, shifts/deltas add, booleans OR, unknown keys ignored
    if (!(k in L) || k === 'rung' || k === 'mut') continue;
    if (typeof L[k] === 'boolean') L[k] = L[k] || !!M[k];
    else if (k === 'affixShift' || k === 'handDelta' || k === 'chargeDelta') L[k] += +M[k] || 0;
    else if (/K$/.test(k)) L[k] *= +M[k] || 1;
  }
  return L;
}
const LP0 = Object.freeze(ladderParams(0, null));
function LPk() { return G.lp || LP0; }            // the params of the run in progress (LP0 on the menu)
```

**Run start.** In `startRun()` L2316, right after the `Object.assign(G, {...})` and before `G.player = newPlayer()`,
call `p3RunStart(startWave)`. It sets:

| field | value |
|---|---|
| `G.rung` | `P3_FORCE.rung != null ? P3_FORCE.rung : p3SelRung(save.ship)` (`P3_FORCE` is the debug / bot override, 7.3) |
| `G.mut` | `P3_FORCE.mut` if set (bot / tests), else `save.mutSel` if `isUnlocked('mutator', id)`, else `null` |
| `G.lp` | `Object.freeze(ladderParams(G.rung, G.mut))` |
| `G.metaOn` | `save.useMeta !== false` |
| `G.pure` | `!G.metaOn && isCleanLoadout() && startWave === 1` |
| `G.rule`, `G.keen`, `G.orbHpK`, `G.rerollK` | 1.2 |
| `G.p3Unl` | `[]` (unlocks granted during this run) |
| (B) | last line: `if (typeof p3bRunStart === 'function') p3bRunStart();` |

`p3RunStart` runs before `newPlayer()` and before `p2RunStart()`, which reads `p3ChargeStart()`. `newPlayer()` calls `p3ApplyPlayer(player)` just before `player.hp = player.maxHp`:

```js
function p3ApplyPlayer(p) {
  const L = LPk(), r = G.rule || p3Rule();
  if (r.slotCap) p.slotCap = r.slotCap;
  p.coinMult *= L.coinK; p.xpMult *= L.xpK;
  p.maxHp *= L.playerHpK; p.damageMult *= L.playerDmgK;
}
```

**Purity.** `G.lp` is frozen for the run. Every director number is `f(wave) × G.lp`, so a wave-skip start at
wave N at rung r is exactly as hard as reaching wave N naturally at rung r. `NOVA.p3.hpScale(w, rung, mut)` and
`NOVA.p3.dmgScale(w, rung, mut)` expose the pure functions for tests. `hpMult` / `dmgMult` / `threatRate` stay
pure in the wave and unchanged, so the Phase 0-2 tools that probe them keep working.

### 2.3 Director edits (Builder A, exact)

| function (line) | today | Phase 3 |
|---|---|---|
| `difficultyScale(w)` L656 | `hpMult(w)` | `hpMult(w) * LPk().hpK` |
| `dmgScale(w)` L657 | `dmgMult(w)` | `dmgMult(w) * LPk().dmgK` |
| `restatEnemy` L561 | `hpMult(w)`, `dmgMult(w)`, `coinValue(w)` | `difficultyScale(w)`, `dmgScale(w)`, `coinValue(w) * LPk().coinPerKillK` |
| `spawnEnemy` L686 | `coinV: coinValue(w)` | `coinValue(w) * LPk().coinPerKillK` (HP / damage already go through the two scales) |
| `spawnWave` L577 | `aliveCap(w) * TUNE.bossAddsFill` | `aliveCap(w) * LPk().addsFill` |
| `spawnWave` L579 | `threatRate(w) * sectorRamp(w) * (boss ? 1 : intensity)` | `… * (boss ? LPk().addsRamp : intensity) * LPk().rateK` |
| `enemyTypeFor` L603 | `ENEMY_INTRO[type][0]` | `p3IntroWave(type)` (debut showcase weight unchanged) |
| `eliteChance` L667 | see below | see below |
| `rollAffix` L672 | `w >= a.debut` | `w >= p3AffixDebut(a)`; surge pool (2.4) |
| `announceWave` L501-507 | `a.debut === w`, `ENEMY_INTRO[t][0] === w` | `p3AffixDebut(a)`, `p3IntroWave(t)`; surge call-out |
| `spawnBoss` L725 | `… * bossHpK(w)` | `… * bossHpK(w) * LPk().bossHpK`; then `p3BossEscorts(b)`, `p3BossStart(b)` |
| `initBossPattern` L863 | `cdK: 1/(1+0.15·tier)` | `cdK: 1/(1+0.15·tier) * LPk().bossCdK` (telegraphs stay ≥ 1.0 s) |
| `bossAtkDmg` L859 | `dmgMult(w)` | `dmgScale(w)` (cap unchanged) |
| volatile fuse L1145 | `dmgMult(G.wave)` | `dmgScale(G.wave)` |
| `spawnBossEvent` L791 | `const hs = …`, one ultimate for u < 4 | `let hs`; twin finale (2.4) |
| `killEnemy` L1117 | `coinN` | `if (e.affix) coinN = Math.round(coinN * LPk().eliteCoinK)`; boss branch calls `p3NoteBoss(e)` |
| `pickCache` L4429, `p2SkipCaches` L4446, `renderCache` | `cfg.charges` / `CACHE_SRC.P.charges` | `src === 'P' ? p3PodCharges() : cfg.charges` |
| `expBannerSuffix` L4629 | | ` · ELITE SURGE` on surge waves, ` · TWIN FINALE` at w40 at rung 10 |

```js
function eliteChance(w) {
  const L = LPk(), k = waveInSector(w);
  if (k === 0 || k === BOSS_EVERY - 1) return 0;                       // breathers and boss adds stay clean
  if (p3IsSurge(w)) return LADDER.surgeChance;
  if (w < p3AffixDebut(AFFIXES[0])) return 0;
  const s = sectorOf(w + (L.affixShift || 0));                         // the chance of the wave it was shifted from
  return Math.min(0.2, Math.max(0.03, 0.03 + 0.02 * (s - 2)) + 0.002 * k) * (L.eliteK || 1);
}
```

At rung 0, `s = sectorOf(w) ≥ 2` for every wave ≥ 25, so the result equals today's
`min(0.2, 0.03 + 0.02(s−2) + 0.002k)`. The unshifted formula would go negative for sectors 1-2, which is why the
shifted sector is used.

### 2.4 Composition rules in detail

**Affixes early (rungs 2 and 9).**

```js
function p3AffixDebut(a, L) {
  L = L || LPk(); const sh = L.affixShift | 0; if (!sh) return a.debut;
  let w = Math.max(LADDER.affixFloor[AFFIXES.indexOf(a)] || 5, a.debut - sh);
  while (isBossWave(w) || isBreather(w)) w++;                          // never debut on a boss wave or a breather
  return w;
}
```

| shift | Armored | Swift | Regenerating | Shielded | Volatile |
|---|---|---|---|---|---|
| 0 (today) | 25 | 32 | 42 | 52 | 62 |
| 8 (rungs 2-8) | 17 | 24 | 34 | 44 | 54 |
| 16 (rungs 9-10) | 9 | 16 | 26 | 36 | 46 |

Elite Hunt (B's mutator, +14) adds to the rung's shift. The floor and the boss-wave bump keep one new affix at a
time.

**Escorts (rung 3).** `p3BossEscorts(b)` spawns `LADDER.escortN` Brutes after a **sector** boss (not ultimates):
`spawnEnemy(G.wave, 'brute')` placed 150 px either side of the boss.
- Brutes are `E_DEF.elite`. They are not bosses (`bossesAlive` unchanged) and stay as normal enemies after the
  boss dies.
- At w10 / w20 / w30 an escort has 880 / 2,524 / 4,465 base HP × `hpK`.
- The boss toast gains ` + 2 Brute escorts`.

**Charges (rung 4).** `chargeDelta −1` on every type (floored at 0, in `p3ChargeStart`). `p3PodCharges()` returns
`{}` when `!LPk().podReroll`, else `CACHE_SRC.P.charges`. Sector and finale caches are unchanged.

**Early specials and boss adds (rung 5).**

```js
function p3IntroWave(type) {
  return LPk().introR5 && LADDER.INTRO_R5[type] != null ? LADDER.INTRO_R5[type] : ENEMY_INTRO[type][0];
}
```

The R5 table (3, 5, 6, 8, 12, 14, 19) avoids boss waves, breathers, the shifted affix debuts and the surge waves,
so every call-out still gets its own wave. On boss waves, adds trickle in while the field is below 55% of the cap,
at 0.8× the sector rate (today 35% and 0.5×).

**Elite Surge (rung 6).**

```js
function p3IsSurge(w) { return !!LPk().surge && w > BOSS_EVERY && waveInSector(w) === LADDER.surgeK; }   // 18, 28, 38, 48 …
function p3SurgePool(w) { const o = AFFIXES.filter(a => p3AffixDebut(a) <= w + LADDER.surgeLook); return o.length ? o : [AFFIXES[0]]; }
```

- During a surge, every director spawn that is not already elite becomes an elite with 25% chance. Its affix
  comes from the surge pool, which can preview the next sector's affix.
- The banner reads `WAVE 18 · ELITE SURGE`.
- A toast at wave start names the affixes: `ELITE SURGE: Armored, Swift elites inbound`.
- Sector 1 never surges.

**One card fewer (rung 7).**

```js
function p3HandSize() { return clamp(3 + ((G.rule || p3Rule()).handDelta | 0) + (LPk().handDelta | 0), 2, 4); }
```

The hand is 2 cards (Sovereign: 3; with Wild Draft: +1, max 4). In `rollCards`, `N = p3HandSize()` replaces
every literal 3, including the filler top-up. `LPk().uniformDraft` sets every bag weight to 1 (B's Wild Draft).
Fork screens (2 cards) and caches (3) are unaffected.

**Bosses (rung 8).** Sector-boss HP ×1.25 and cooldowns ×0.8. The first attack (`BP_FIRST_CD`) and the
telegraph lengths stay as they are, so every attack is still announced ≥ 1.0 s ahead.

**Twin finale (rung 10).** In `spawnBossEvent`, when `w === EXPEDITION_WAVES && !G.endless &&
LPk().twinFinale && keys.length === 1`:

```js
keys = [keys[0], (keys[0] + 1 + ((G.runSeed >> 1) & 1)) % ULTRA_BOSSES.length];   // seeded pair, never the same boss twice
hs *= LADDER.twinHpK;                                                             // each ×0.6 → 1.2× one ultimate in total
```

- The pairs are Overlord+Warden, Warden+Colossus, Colossus+Overlord and Leech+Warden.
- They spawn on opposite sides (existing angle code). Each drops its own hoard and keys (`bossKeyDrop`).
- The wave clears when both are dead.
- The toast reads `ULTIMATE: The Overlord + The Warden`.
- Endless ultimates are unchanged.

### 2.5 Unlocks, records and rewards

- **The ladder opens** once the player has any expedition clear (`save.exp.clears > 0`). Each ship climbs alone:
  rung r ≥ 1 of a ship is unlocked when that ship has cleared rung r−1 **without a mutator**.
- **Wave-skip clears count** (owner approval 2).
- **Rung 0 history is grandfathered** from `save.exp.ship[k].clears` (6.1).
- **Records:** `save.ladder[ship] = { c:[11 ints], p:[11 ints] }`, where `c[r]` counts clears at rung r and
  `p[r]` counts pure clears.
- **Mutator runs** never advance the ladder. They earn no ladder rewards or stars, but still count as expedition
  clears in `save.exp`.
- **Rewards on the first clear of (ship, rung r ≥ 1):** +1 Crate Key (`LADDER.keyFirstClear`), so 50 keys across
  the grid. At rungs 3 and 10 the clear also unlocks a **ship paint** (`<ship>.r3` "Ember", `<ship>.r10` "Apex";
  B's table, 3.4).
- **Rewards on every rung clear:** the coin and XP multipliers of 2.1. Ladder coins are paid in-run through
  `coinMult`. Coin rerolls scale with `coinMult` (Phase 2), so the bonus does not make rerolls relatively cheaper.
- **A star** marks a cell cleared in a **pure** run (`G.pure`). It is a rare badge, not a discount.

```js
function p3OnClear() {                             // called in expVictory L4654 after save.exp is updated
  const ship = save.ship || 'vanguard', r = G.rung | 0, rec = G.p3Rec = { rung: r, mut: G.mut, first: false, key: 0, paint: null, unlocked: null, star: false };
  if (G.mut) return;
  const L = save.ladder[ship], first = !(L.c[r] > 0);
  L.c[r] = (L.c[r] | 0) + 1;
  if (G.pure) { rec.star = !(L.p[r] > 0); L.p[r] = (L.p[r] | 0) + 1; }
  if (first) {
    rec.first = true;
    if (r >= 1) rec.key = grantCrateKeys(LADDER.keyFirstClear);
    if (LADDER.paintRungs.includes(r) && typeof grantUnlock === 'function' && grantUnlock('paint', ship + '.r' + r, 'ladder:' + ship + ':' + r)) {
      rec.paint = ship + '.r' + r; G.p3Unl.push('paint:' + rec.paint);
    }
    if (r < LADDER.MAX) rec.unlocked = r + 1;
  }
  persist();
}
function p3UnlockedRung(ship) { const c = (save.ladder[ship] || {}).c || []; let r = 0; while (r < LADDER.MAX && c[r] > 0) r++; return r; }
function p3SelRung(ship) { return Math.min((save.rungSel || {})[ship] | 0, p3UnlockedRung(ship)); }
```

### 2.6 Calibration and the projected curve

Rung r multiplies enemy HP by 1.14^r **and** adds damage, density and composition. So a rung is at least as hard
as the HP-only point at the same multiplier.

| profile | r0 | r1 | r2 | r3 | r4 | r6 | r8 | r10 |
|---|---|---|---|---|---|---|---|---|
| HP × | 1.00 | 1.14 | 1.30 | 1.48 | 1.69 | 2.19 | 2.85 | 3.71 |
| mid, projected | 85% | ~80% | ~50% | ~35% | ~25% | – | – | – |
| strong, projected | 100% | – | ~100% | – | ~95% | ~90% | ~80% | ~15-35% |

- Mid falls off fast because mid saves sit near their power ceiling at rung 0. The ladder is the long-term goal
  for strong saves.
- Strong r8 sits on the HP-only cliff between ×2.6 (holds) and ×3.0 (3/10), so the r8 projection is the least
  certain number in this table.
- **Retune rule:** if the 9.2 sweep lands strong r8 below its band, lower `LADDER.hpStep` from 1.14 to 1.12
  (r8 ×2.48, r10 ×3.11). Re-run before touching any composition value. `dmgStep` is the second knob.
  `TUNE` is never touched for the ladder.

### 2.7 The meta toggle ("pure" runs)

- `save.useMeta` (default `true`). When `false`, `baseStats()` reads every meta track as 0 and every relic as 0.
- `relicsActive()` L311 becomes `save.useMeta !== false && save.useRelics !== false && …`, so `isCleanLoadout()`
  stays the single clean rule.
- Ships, the Charge Rack, variants and paints stay active. They are options, not stat levels (open question 1).
- A pure run plays at any unlocked rung. Its coins reflect Greed off. It earns a **star** when it clears from
  wave 1 with ×2 Coins off (`G.pure`).
- The toggle lives in Loadout next to the relic toggle and in the Run Setup sheet. The menu shows a `★ PURE` chip
  on the Threat row while it is off.

---

## 3. Quest board, gating and new content (3.3, Builder B)

### 3.1 Gating API

```js
// PHASE 3 · B
const P3_KINDS = ['module', 'card', 'mutator', 'paint', 'variant', 'rack'];       // stored in save.unlocks[kind]
const P2_MODULE_KEYS = ['salvage','plating','tractor','lens','dampers','capacitor','glass','feed','lattice','optics','adrenal','bounty',
                        'twincore','resonance','phoenix','chain'];                  // the 16 Phase 2 modules (grandfathered set)
const P3_STARTER = { module: ['salvage','plating','tractor','lens','dampers','capacitor','glass','feed','lattice','twincore','phoenix'] };
function isUnlocked(kind, id) {
  if (kind === 'fork') return true;                                                  // all 6 Phase 2 forks are starter
  if (kind === 'weapon') return save.unlockedWeapons.includes(id);                   // ultimates: the 7 quest chains, unchanged
  if (kind === 'ship') return save.ships.includes(id);
  if (kind === 'card') { const s = STAT_UPS.find(x => x.key === id); if (s && !s.gated) return true; }   // every non-gated stat card is starter
  if (kind === 'module' && P3_STARTER.module.includes(id)) return true;
  if (kind === 'paint' && /\.base$/.test(id)) return true;
  const L = save.unlocks && save.unlocks[kind]; return Array.isArray(L) && L.includes(id);
}
function grantUnlock(kind, id, src) {              // true = newly granted; false = already owned (a Board claim then pays +1 Crate Key)
  if (isUnlocked(kind, id) || !P3_KINDS.includes(kind)) return false;
  (save.unlocks[kind] = save.unlocks[kind] || []).push(id);
  p3bLog(kind, id, src); persist(); return true;
}
function p3bLog(kind, id, src) {                   // every unlock, including ships / ultimates / skip tiers bought or earned elsewhere
  save.unlockLog.push([Math.round(save.playSec || 0), kind, id, src || '']);
  if (save.unlockLog.length > 400) save.unlockLog.splice(0, save.unlockLog.length - 400);
}
```

**Gated pools:**
- `rollCache` L4284 `elig` adds `isUnlocked('module', m.key)`.
- `cardPool` L2438 stats add `(!s.gated || isUnlocked('card', s.key))`.
- The Run Setup sheet lists mutators with `isUnlocked('mutator', id)`.
- The Hangar uses `isUnlocked('paint', …)`. The special-weapons menu uses `'variant'`.

**Unlock logging:** one-line `p3bLog` hooks go into `renderHangar`'s purchase branch (`'ship'`), `claimQuest`'s
trail-end branch L3471 (`'weapon'`, src `quest:<id>`) and `buySkip` (`'skip'`). These kinds are logged, not stored.

### 3.2 Board structure

The Board is a new **Board** tab in Missions. It holds 22 feats in 4 tiers.

| tier | name | feats | opens when |
|---|---|---|---|
| 1 | Recruit | 6 | always |
| 2 | Pilot | 6 | 3 Recruit feats are done |
| 3 | Veteran | 5 | 3 Pilot feats are done |
| 4 | Ace | 5 | 3 Veteran feats are done |

- **Counting:** a feat counts only while its tier is open, like the lifetime quest chains. Grandfathering (3.5)
  is the one exception.
- **Detection:** feats are checked once per run, at `rlFinish`, against the run-log v3 record and a lifetime
  summary. Each feat is a pure test.
- **Done feats** wait for a **Claim** tap, which grants the reward with `grantUnlock(kind, id, 'feat:<fid>')`. If
  the reward is already owned (for example a grandfathered module), the claim pays **+1 Crate Key** instead.
- **Badges:** claimable feats add to `claimableCount()` (the Missions red dot) and to the Board tab badge
  `#tabBadgeBoard`. After a run, the results toast reads `Board: 2 feats complete`.
- **No timers:** feats never expire and there is no time-limited content.

```js
const BOARD_TIERS = [ { t:1, name:'Recruit', need:0 }, { t:2, name:'Pilot', need:3 }, { t:3, name:'Veteran', need:3 }, { t:4, name:'Ace', need:3 } ];
// FEATS[i] = { id, t, icon, name, cond (display text), test(rec, life) → bool, hist(save, log) → bool, reward:{ kind, id } }
function p3bLife() { /* { runs, clears, shipsCleared, bestWave, evolved, ladder: { ship: c[] } } from save */ }
function p3bLifeFold(life, rec) { /* pure: life after this record (pacing.js uses it) */ }
function p3bFeatsMet(rec, life, done) { /* ids of open-tier, not-done feats whose test passes */ }
function p3bOnRunLogged(rec) { /* rlFinish hook: marks save.board.done[fid] = save.playSec; returns the ids (rec.feats) */ }
function boardOpenTier(t) { /* t === 1 || done count in tier t-1 >= 3 */ }
function claimFeat(fid) { /* reward or +1 key; p3bLog; persist; renderBoard; updateBadges */ }
```

### 3.3 The 22 feats

`rec` is the run-log v3 record (7.1). "From W1" means `rec.sw === 1`, the Phase 0 rule that a wave-skip start
does not satisfy "reach wave N". Clears count from any start (owner approval 2).

| id | tier | name | condition (`test`) | history proof (`hist`) | reward |
|---|---|---|---|---|---|
| `t1_boss` | 1 | First Blood | Defeat a sector boss (`rec.bosses ≥ 1`) | `lifeStats.bosses ≥ 1` | module **Bounty Uplink** |
| `t1_arsenal` | 1 | Full Rack | Hold 4 weapons at once (`rec.wpn.length ≥ 4`) | `lifeStats.bestWeapons ≥ 4` | card **Overdrive** |
| `t1_fork` | 1 | Crossroads | Choose a weapon fork (`rec.fork.length ≥ 1`) | `codex.forks.length ≥ 1` | module **Hunter Optics** |
| `t1_banish` | 1 | Curator | Banish 3 cards in one run (`rec.ch.b ≥ 3`) | a run-log record with `ch.b ≥ 3` | module **Scrap Converter** |
| `t1_caches` | 1 | Treasure Hunter | Open 4 caches in one run, Salvage counts (`rec.cache.length ≥ 4`) | a run-log record with `cache.length ≥ 4` | mutator **Wild Draft** |
| `t1_steady` | 1 | Steady Hands | Clear sector 1 from W1 without dropping below 50% HP (`sw 1, bosses ≥ 1, minHpS[0] ≥ 0.5`) | – | paint **Vanguard · Arctic** |
| `t2_deep` | 2 | Deep Space | Reach wave 30 from W1 | `lifeStats.bestWave ≥ 30` | module **Adrenal Loop** |
| `t2_evolve` | 2 | Evolution | Evolve a weapon (`rec.evo ≥ 1`) | `mastery.evolved.length ≥ 1` | module **Resonance Core** |
| `t2_warden` | 2 | Eye of the Storm | Defeat the Ion Warden (w20) without taking a hit from its radial volley (`rec.boss['20']`: `k 'radial', kill 1, hit 0`) | – | module **Nanite Leech** |
| `t2_lean` | 2 | Lean Machine | Reach wave 21 from W1 and end the run with ≤ 3 weapons | – | card **Heavy Rounds** |
| `t2_clean` | 2 | By the Book | Reach wave 20 in a clean run (`rec.clean && rec.ew ≥ 20`) | `quests.purist ≥ 4` | mutator **Big Game** |
| `t2_reaper` | 2 | Glass Act | Reach wave 20 from W1 in the Reaper | `battleLog` has Reaper with wave ≥ 20, or `exp.ship.reaper.clears ≥ 1` | paint **Reaper · Arctic** |
| `t3_clear` | 3 | Expedition Complete | Clear the expedition (`rec.cleared`) | `exp.clears ≥ 1` | module **Chain Reactor** |
| `t3_ram` | 3 | Matador | Defeat the Crimson Ram (w30) without taking its charge (`rec.boss['30']`: `k 'charge', kill 1, hit 0`) | – | module **Spare Hardpoint** |
| `t3_twin` | 3 | Double Helix | Evolve 2 weapons in one run (`rec.evo ≥ 2`) | a run-log record with ≥ 2 `E` weapons | card **Salvager** |
| `t3_rung1` | 3 | Threat Rising | Clear Threat 1 or higher without a mutator | – | mutator **Horde** |
| `t3_bastion` | 3 | Immovable Object | Clear the expedition in the Bastion | `exp.ship.bastion.clears ≥ 1` | paint **Bastion · Arctic** |
| `t4_fleet` | 4 | Fleet Admiral | Clear the expedition with 3 different ships (lifetime: `life.shipsCleared ≥ 3`) | the same count from `save.exp.ship` | module **Gravity Well** |
| `t4_rung4` | 4 | Red Alert | Clear Threat 4 or higher without a mutator | – | mutator **Glass Hull** |
| `t4_exec` | 4 | Executioner | Defeat the wave-40 finale in under 60 s (`rec.ultT ≤ 60`) | – | mutator **Elite Hunt** |
| `t4_specter` | 4 | Ghost Protocol | Clear the expedition in the Specter with ≥ 40% crit chance at the end (`rec.crit ≥ 0.40`) | – | paint **Specter · Arctic** |
| `t4_sovereign` | 4 | Divine Right | Clear the expedition in the Sovereign without rerolling (`ch.rc + ch.rcoin === 0`) | – | paint **Sovereign · Arctic** |

The rewards come to 22: **9 modules, 3 trade-off cards, 5 mutators and 5 paints**. The boss feats name the
sector theme, which is fixed per wave (`sectorBossFor`): the Ion Warden is always w20 and the Crimson Ram is
always w30. The w40 ultimate is seeded, so no feat names one.

### 3.4 New content (Builder B)

**Modules (20 = 16 Phase 2 + 4 new).**
- **Starter pool (11):** salvage, plating, tractor, lens, dampers, capacitor (common); glass, feed, lattice
  (rare); twincore, phoenix (epic).
- **Locked behind the Board (9):** optics, adrenal, bounty (rare); resonance, chain (epic); plus the 4 new
  modules.
- The starter pool keeps 5 rare+ modules, so the sector cache floor (rare+) and the finale floor (epic) are met
  in most rolls. The existing `floorMet` badge rule covers the rest.

| key | name | rar | tags | effect | trade-off | req | hook |
|---|---|---|---|---|---|---|---|
| `scrapper` | Scrap Converter | common | CHARGE | +1 Reroll for every 120 kills (up to +4 per run) | – | – | `p3bOnKill(e)` at the end of `killEnemy` |
| `leech` | Nanite Leech | rare | GUARD | heal 1% of the damage you deal, at most 3 HP/s (a bank refilling at 3/s) | regen ×0.5 | – | `p3bOnDamage(dmg)` in `dealDamage` after `e.hp -= dmg`, only while `G.p3Leech` |
| `hardpoint` | Spare Hardpoint | epic | SYNERGY RISK | +1 weapon slot (max 7) | damage ×0.88 | weapons ≥ slotCap − 1 and slotCap < 7 | – |
| `gravwell` | Gravity Well | epic | AREA | every 7 s a small singularity opens on the densest swarm (radius 120, pull 180, 1.8 s, `(22+8·3)·damageMult·0.6` per tick, source `'module'`) | – | – | `p3bUpdate(dt)` next to `p2UpdateCaches` |

- **Twin Core:**
  - It now removes one slot from **whatever the ship has**:
    `apply: p => { p.damageMult *= 1.40; p.slotCap = (p.slotCap || 6) - 1; }`,
    `req: p => p.weapons.length <= (p.slotCap || 6) - 1 && (p.slotCap || 6) > 3`.
  - Its `trade` becomes a function:
    `p => { const cap = p.slotCap || 6; return 'Weapon slots ' + cap + ' → ' + (cap - 1); }`. `moduleCard()`
    resolves it with `typeof m.trade === 'function' ? m.trade(G.player) : (m.trade || '')`.
  - The bot's twincore rule reads `slotCap` (8.2).
- **Icons and registration:** the icons are `nut`, `heartplus`, `gun` and `blackhole`. B adds the four entries
  to `MODULES` with `.key` set and pushes their keys onto `MODULE_KEYS`.
- **Codex:** it shows `Modules found x/20`. Locked modules show a lock and the feat that unlocks them.

**Trade-off cards (3).** These are `STAT_UPS`-shaped with `gated: true`. B pushes them once, like
`phase2AmpCards`.

| key | title | per stack | max | weight | tags |
|---|---|---|---|---|---|
| `overdrive` | Overdrive | `fireRateMult += 0.20`; max HP and HP ×0.90 | 4 | 2 | TEMPO RISK |
| `heavy` | Heavy Rounds | `damageMult += 0.30`; move speed ×0.90 | 3 | 2 | POWER RISK |
| `salvager` | Salvager | `coinMult *= 1.15` (this run); `damageMult *= 0.94` | 4 | 2 | LOOT RISK |

**Mutators (5).** Mutators are opt-in run modifiers chosen on the Run Setup sheet. One mutator at a time, at any
unlocked rung. They never advance the ladder. The harder ones pay +10% coins.

```js
const P3_MUTATORS = {   // params use only ladderParams keys (2.2); coin → coinK = 1 + coin
  horde:     { name:'Horde',      icon:'skull',   coin:0.10, desc:'60% more enemies, each with 28% less HP.',                         params:{ rateK:1.6, hpK:0.72 } },
  glass:     { name:'Glass Hull', icon:'shard',   coin:0.10, desc:'Max HP −50%, damage +25%.',                                       params:{ playerHpK:0.5, playerDmgK:1.25 } },
  elitehunt: { name:'Elite Hunt', icon:'medal',   coin:0,    desc:'Elite affixes arrive 14 waves early and twice as often. Elites drop 3× coins.', params:{ affixShift:14, eliteK:2, eliteCoinK:3 } },
  biggame:   { name:'Big Game',   icon:'boss',    coin:0,    desc:'40% fewer enemies with +70% HP and +25% damage. Each kill pays 60% more coins.', params:{ rateK:0.6, hpK:1.7, dmgK:1.25, coinPerKillK:1.6 } },
  wilddraft: { name:'Wild Draft', icon:'refresh', coin:0,    desc:'Level-ups show one extra card (max 4), drawn without weights.', params:{ uniformDraft:true, handDelta:1 } },
};
function p3bMutatorParams(id) { const m = P3_MUTATORS[id]; return m ? Object.assign({}, m.params, { coinK: 1 + (m.coin || 0) }) : null; }
```

**Paints (20).** There are four colourways per ship. Each swaps the ship's accent colour (`ACC`, or `GOLD` on the
Sovereign) in its sprite; `.base` is the current look.

| paint id | name | source | vanguard | reaper | bastion | specter | sovereign |
|---|---|---|---|---|---|---|---|
| `<ship>.board` | Arctic | Board feat (3.3) | `#eafcff` | `#bff6ff` | `#bff6ff` | `#bff6ff` | `#bff6ff` |
| `<ship>.shop` | Gilded (Sovereign: Regal) | 3,000 coins (4.4) | `#ffd36a` | `#ffd36a` | `#fff1a8` | `#ffd36a` | `#b98bff` |
| `<ship>.r3` | Ember | first Threat 3 clear | `#ff7a3d` | `#ffa63d` | `#ff5a3d` | `#ff7a3d` | `#ff7a3d` |
| `<ship>.r10` | Apex | first Threat 10 clear | `#ff4dd2` | `#b98bff` | `#ff4dd2` | `#ff4dd2` | `#ff4dd2` |

**Sprites (B, region `// ===== PHASE 3 · B: paints =====` in sprites.js):**
- The ship draw functions read their accent through `accOr(defaultHex)`. During a bake, `accOr` returns the
  override set by `withAcc(hex, fn)`.
- `Sprites.paintKey(baseKey, paintId, hex)` lazily registers a `DEFS` / cache entry `'<baseKey>@<paintId>'`,
  cloned from the base def with the draw wrapped.
- Only the equipped paint of the equipped ship is baked or prewarmed. The others are released like unequipped
  ships today.
- `newPlayer` uses `p3bShipSprite(ship)`, which returns the base sprite when no paint is equipped. The Hangar
  canvas draws the equipped paint.
- **Fallback if the bake pipeline resists:** a paint only tints the engine plume and the hero-pad ring. Ship
  ids and save fields stay the same.

### 3.5 Grandfathering (Builder B, one migration, never removes anything)

`p3bGrandfather()` runs at boot after `p3bNorm()`, guarded by `save.p3bv === 1`. A save is **existing** when
`lifeStats.runs > 0 || codex.mods.length > 0 || exp.clears > 0`.

1. **Modules:** an existing save had all 16 Phase 2 modules in its cache pool, so B grants each with
   `grantUnlock('module', k, 'grandfather')`. New saves start from the 11-module starter pool.
2. **Feats:** for every feat (any tier) whose `hist(save, rlRead())` is true, B sets
   `save.board.done[fid] = save.playSec`. Feats are **done, not claimed**, so a returning player sees the Board
   light up and claims each one. A reward the save already owns pays +1 Crate Key. Tiers open from these counts
   as usual.
3. **Ladder paints:** for each ship with `ladder.c[3] > 0` or `c[10] > 0`, grant the `.r3` / `.r10` paint. This
   repairs any clear made between A's build and B's.
4. **Everything else** is untouched: coins, gems, keys, meta levels, relics, ships, ultimates, quests, mastery,
   codex and the skip tier. Sovereign owners get no refund (approval 1).
5. Set `save.p3bv = 1` and persist.

### 3.6 The unlock inventory and the pacing target

The target is **about 40 unlocks in a new player's first ~20 hours** of play, roughly one per 30 minutes. An
"unlock" is new content or a new option, never a bigger number:

| kind | count | source |
|---|---|---|
| ships | 4 | Reaper 800 c, Bastion 2,500 c, Specter 800 gems, Sovereign 1,500 gems (existing) |
| ultimate weapons | 7 | the 7 lifetime chains (existing, unchanged) |
| Board rewards | 22 | 9 modules, 3 cards, 5 mutators, 5 paints |
| ladder paints | 10 | Threat 3 and Threat 10 first clears per ship |
| Charge Rack slots | 4 | coins (4.1) |
| ultimate variants | 7 | coins (4.3) |
| shop paints | 5 | coins (4.4) |
| wave-skip tiers | 3 | coins (existing) |
| **total** | **62** | |

**Rough budget at 20 h:** ships 3-4, ultimates 5-6, Board 15-19, ladder paints 1-3, Rack 4, variants 3-5, shop
paints 2-4, skip tiers 3. That comes to about 36-48, and `pacing.js` (8.3) measures it.

Crate Keys, gems, coins, meta levels, relics, rung unlocks and codex discoveries are **not** counted.

---

## 4. Coin-shop options (3.4, Builder B; coins only, never gems)

### 4.1 Charge Rack

The Rack holds four slots. Each slot adds **+1 starting charge** of the type the player chooses: Banish, Lock,
Skip or Reroll, each racked at most once. The price depends on how many slots are already bought:

```js
const RACK_PRICES = [2600, 5000, 8000, 13000];     // slots 1-4 = 28,600 coins in total
// save.rack = { banish:0|1, lock:0|1, skip:0|1, reroll:0|1 }
function rackNextPrice() { const n = CHARGE_KEYS.filter(k => save.rack[k]).length; return n < 4 ? RACK_PRICES[n] : null; }
function buyRack(type) { /* coins ≥ price → save.rack[type] = 1; coins −= price; p3bLog('rack', type, 'shop'); persist */ }
function p3bRackStart() { const o = {}; for (const k of CHARGE_KEYS) o[k] = save.rack[k] ? 1 : 0; return o; }   // read by A's p3ChargeStart
```

- The Rack adds to the ship rule (Vanguard 3 of a racked type), and rung 4 still subtracts 1.
- Decree zeroes only Sovereign's *base* Reroll and Skip, so a racked Reroll still arrives.
- Starting charges never exceed the ship's cap.
- At mid income (~626 coins/min) the whole Rack costs about 46 minutes of play.

### 4.2 Respec of coin meta

```js
const RESPEC_FEE = 0.10;
function metaSpent(d) { let t = 0; for (let i = 0; i < save.meta[d.key]; i++) t += Math.floor(d.base * Math.pow(d.step, i)); return t; }
function respecQuote() { const refund = META_DEFS.reduce((a, d) => a + metaSpent(d), 0);
  const fee = (save.respecs | 0) > 0 ? Math.ceil(refund * RESPEC_FEE) : 0; return { refund, fee, net: refund - fee }; }
function respecMeta() { /* refund > 0 → every save.meta[k] = 0; coins += net; respecs++; persist; renderMeta */ }
```

- The first respec is free; every later one keeps 10%.
- The refund is the exact sum paid, because the price formula is deterministic and has no history.
- **Worked numbers:** a mid save (all tracks at 15) gets back 16,226 coins (fee 1,623 after the first respec).
  All at 20 gets back 47,401; all at 30 gets back 397,660.
- Refunds are not "earned" coins, so Tycoon and `lifeStats.coins` do not count them.
- The button arms on the first tap (2.5 s, like Skip) and fires on the second.

### 4.3 Special-weapons menu: 7 variants (decision #17)

- Each ultimate gets one alternative behaviour for **5,000 coins**.
- A variant can be bought once its ultimate is unlocked.
- Switching is free: a two-way toggle **Standard / Variant** per ultimate (`save.varSel[k]`).
- B's `p3bRunStart()` (called at the end of A's `p3RunStart`) snapshots the selection as `G.var`, so a switch
  applies from the next run. It also resets B's per-run state: `G.hasteT`, the Scrap Converter counter and the
  `G.p3Leech` flag.
- `uniqueFire` L1554 starts with
  `if (G.var && G.var[w.key] && typeof p3bVariantFire === 'function' && p3bVariantFire(w, def, p)) return;`.
- Every variant is a sidegrade. It trades area for focus, or offence for defence, at equal investment.

| ultimate | variant id | name | mechanics (L = weapon level) | trades |
|---|---|---|---|---|
| Tempest | `forked` | Forked Tempest | chains `2 + L` (was `4 + 2L`), damage ×1.9; the first jump goes to the highest-HP enemy within 520 px | crowd → elites and bosses |
| Meteor Strike | `shower` | Meteor Shower | 3 meteors on the 3 densest points, 0.15 s apart; radius ×0.6, damage ×0.45 each | one big blast → spread coverage |
| Singularity | `whitehole` | White Hole | the hazard **pushes** (pull −240), damage over time ×1.3, no implosion | kill zone → keep-away |
| Cryo Nova | `permafrost` | Permafrost | radius ×0.65, freeze ×1.75 longer, damage ×1.5 | reach → lockdown |
| Chrono Field | `haste` | Haste Field | for `2.5 + 0.5L` s, **you** get fire rate ×1.35 and move speed ×1.20 instead of slowing enemies (`G.hasteT`; read at the cooldown line L1198 and the movement lines L1690-1691) | defence → offence |
| Annihilation | `focus` | Focused Annihilation | hits only the 12 highest-HP enemies on screen, ×3 damage; cooldown ×0.85 | screen clear → boss killer |
| Midas Protocol | `insight` | Insight Rush | during the rush, each kill drops one extra XP gem worth the victim's XP instead of bonus gold | meta coins → run levels |

**Trim order** if time runs short: keep Tempest, Meteor and Chrono first, then add Singularity, Cryo,
Annihilation and Midas.

### 4.4 Paint shop

- Each ship has one shop paint, **Gilded** (Sovereign: Regal), at **3,000 coins**. It shows in that ship's paint
  row in the Hangar, and only once the ship is owned.
- Equipping any owned paint is free (`save.paintSel[ship]`).
- This is the first thing to trim. The Board and ladder paints stay either way.

---

## 5. UI

The rules are as before: a 16 px side gutter, no horizontal scroll, and tap targets of at least 32 px. Every new
screen works at **360×640** (a phone), **430×880** (the bot phone) and **1280×800** (desktop). Panels follow the
existing `.shop-item`, `.wave-select`, `.tabs` and `.relic-toggle` styles.

### 5.1 Menu (Builder A)

A new `#rungSelect` row sits under `#waveSelect` with the same `.wave-select` styling. It appears once the ladder
is open (`save.exp.clears > 0`).

```
360×640 (with a wave-skip tier and the ladder unlocked)
┌──────────────────────────────────┐
│ ● NOVA FLEET     🪙12.4k 💎85  ⚙ │  top bar
│            NOVA                  │
│          SURVIVOR                │  logo (tagline hidden ≤700 px)
│        [ ship on its pad ]       │  hero: flexes down to its 100-120 px minimum
│ ┌──────────────────────────────┐ │
│ │ ☑SKIP  ‹  START · W11  S2  › │ │  #waveSelect   (36 px buttons ≤700 px tall)
│ └──────────────────────────────┘ │
│ ┌──────────────────────────────┐ │
│ │ ‹  THREAT 3  HP×1.48 +45%🪙 › ⚙│ │  #rungSelect: ‹ › step the rung, ⚙ opens #runSetup
│ └──────────────────────────────┘ │
│ [ ▶  PLAY                      ] │
│ [🚀 Hangar   ] [📋 Missions  ●3] │
│ [📊 Loadout  ] [⬆ Upgrades     ] │
│ [🏪 Premium Store            › ] │
└──────────────────────────────────┘
```

- **Label:** `THREAT <b>3</b>`, with a small second line `HP ×1.48 · +45% 🪙`. Rung 0 reads `STANDARD`. An active
  mutator replaces the second line with its name (`HORDE · +10% 🪙`), and pure adds a `★ PURE` chip.
- **Locked for this ship** (no rung-0 clear yet): the arrows are disabled and the second line reads
  `Clear with Reaper to unlock Threat 1`.
- **Fit:** the extra 40 px comes out of the hero, which already flexes. The `max-height:700px` rules shrink the
  row like `#waveSelect`.
- **Desktop (≥ 900 px):** both rows sit inside the right-hand `.menu-panel` card in the same order, so no new
  grid area is needed.
- **Functions:** `renderRungSelect()` is called from `renderWaveSelect()` and on ship change. `cycleRung(dir)`
  persists `save.rungSel[ship]`.

### 5.2 Run Setup sheet `#runSetup` (Builder A; B fills the mutator chips)

```
360×640 (full-screen overlay, the rung list scrolls)        desktop: centred modal 560 px wide, max-height 80vh
┌──────────────────────────────────┐
│ RUN SETUP · VANGUARD          ✕  │
│ ⚙ Quartermaster: +1 every charge │
│── THREAT ────────────────────────│
│ ○ STANDARD                 ✓ 12  │  each row 52 px: radio · rung · RUNG_TEXT ·
│ ○ 1 Threat rises           ✓ ★   │  "HP ×1.14 · dmg +9% · 🪙 +15%" · status:
│ ● 2 Affixes 8 waves early  ⚿     │  ✓ cleared (count) · ★ pure · ⚿ key on first clear
│ ○ 3 Brute escorts   🔒 clear 2   │  · 🎨 paint (3, 10) · 🔒 locked with the reason
│   …                              │
│── MUTATOR · does not advance the ladder ─│
│ [None] [Horde +10%] [Glass Hull +10%]   │  chips wrap; locked chips show 🔒 + the feat name
│ [🔒 Big Game · Board: By the Book]      │
│── PURE RUN ──────────────────────│
│ ☑ Use coin upgrades & relics     │  off = ★ PURE (also needs ×2 Coins off and a W1 start)
│ [ DONE ]                         │
└──────────────────────────────────┘
```

**Functions:**
- `renderRunSetup()` draws the sheet. The mutator chips come from `typeof p3bMutators === 'function' ?
  p3bMutators() : []` (B returns `[{id, name, coin, unlocked, hint}]`).
- `p3SetRung(r)`, `p3SetMutator(id)` and `p3SetMeta(on)` set the choices.
- Before B lands, the mutator section reads "Mutators unlock on the Board."

### 5.3 HUD (Builder A)

- `#rungTag` sits inside the wave chip after `#waveOf`. It shows `12/40 R3` with `R3` in amber. A mutator adds
  its 12 px icon, and pure adds `★`. The tag is hidden at rung 0 with no mutator.
- At ≤ 400 px wide the chip labels are already hidden, so the tag costs about 22 px.
- Wave banners carry the surge and twin-finale suffixes, and `fitBanner` shrinks long lines.
- `p3HudTick()` runs from `expHudTick()`.

### 5.4 Level-up with 4 or 2 cards (Builder A)

- `renderCards()` sets `#cards[data-n]` to the hand size.
- **4 cards on a phone** (`max-width:640px`): `#cards[data-n="4"] .card` gets padding 9-10 px, a 44 px icon,
  12 px descriptions clamped to 2 lines (`-webkit-line-clamp:2`) and an 8 px gap.
- **Budget at 360×640:** header about 50 px, 4 cards × about 80 px plus gaps (344 px), action row 52 px, hint
  16 px. That is about 490 px, so it fits with no scroll. `#luActions` must sit fully inside 640 px (9.7).
- **Desktop:** `#cards[data-n="4"]{max-width:960px}` and `.card{width:min(212px,22vw)}`, so all 4 sit in one row.
- **2 cards:** the normal card sizes, centred.

### 5.5 Results (Builder A)

**Victory** (`expShowVictory` L4712):
- `#vTags` gains `THREAT 3`, the mutator name and `★ PURE`, next to the existing CLEAN / PREMIUM, SKIP and ship
  tags. The row wraps to 2 lines at 360 px.
- `#vRewards` gains rows from `p3VictoryRows(rw)`:
  - `Threat 3 bonus · coins +45% (included above)`
  - `FIRST THREAT 3 CLEAR · +1 Crate Key`
  - `Paint unlocked · Ember (Vanguard)`
  - `Threat 4 unlocked for Vanguard`
  - `★ Pure clear`
  - for a mutator run: `Mutator run: the ladder does not advance`
- The card scrolls if it overflows at 640 px.

**Game over:** `#goRung` (a small line under the `h2`) reads `THREAT 3 · HORDE · ★ PURE`, and is empty at rung 0.

**Battle log:** entries gain `r`, `m` and `pu`, and `renderStats` shows `R3` / mutator / `PURE` tags through
`expLogTag`.

**Records:** `expRecordCards` adds `Highest Threat · R4 Bastion`.

### 5.6 Loadout: meta toggle and the 5×10 ladder grid (Builder A)

```
360×640                                              desktop: 40 px cells, legend on one line
THREAT LADDER · 14/50 cleared · ★ 1
      1  2  3  4  5  6  7  8  9 10
[VG]  ■  ■  ■  □  ·  ·  ·  ·  ·  ·      ■ cleared  □ unlocked  · locked  ★ pure clear
[RP]  ■  □  ·  ·  ·  ·  ·  ·  ·  ·      🎨 under 3 and 10 until that paint is earned
[BS]  ■★ ■  ■  ■  □  ·  ·  ·  ·  ·      ⚿ dot on a cell = its first-clear key is still pending
[SP]  🔒 Specter not owned
[SV]  🔒 Sovereign not owned
☑ Use coin upgrades & relics — off = PURE run (★ on the grid)
```

- **Cell size:** a 30 px ship icon plus 10 cells of 26 px with 2 px gaps is 308 px, which fits the 328 px inner
  width at 360.
- **States:** the cells are `.lg-cell.locked|open|clear` plus `.star`. A tap toasts the rung's `RUNG_TEXT` and
  that cell's reward.
- **Placement:** `#metaToggle` goes right above `#relicToggle`. While meta is off, the relic toggle is disabled
  and the stat grid shows the pure stats.
- **Functions:** `renderLadderGrid()` is called from `renderStats('base')`.

### 5.7 Missions → Board tab (Builder B)

```
360×640                                             desktop: two feat columns per tier
[Daily] [Lifetime] [Mastery] [Board ●2]
TIER 2 · PILOT              3/6 done
┌────────────────────────────────┐
│ 🌀 Eye of the Storm    [CLAIM] │  name + condition (2 lines, 12 px)
│ Defeat the Ion Warden (w20)…   │
│ 🎁 Module · Nanite Leech       │  reward chip (kind · name), "✓ owned" when duplicate → "+1 ⚿"
└────────────────────────────────┘
TIER 3 · VETERAN   🔒 complete 3 Pilot feats (2/3)
```

- Locked tiers show their feats dimmed, with conditions and rewards visible.
- The Missions tile's sub-label becomes `Daily · Board`.
- **Functions:** `renderBoard()`; the tab switch L3559 gains `boardPane`; `updateTabBadges` gains
  `tabBadgeBoard`.

### 5.8 Upgrades screen (Builder B)

**Order:**
1. Coin meta, with `#respecBtn` at the right end of `#metaQty`.
2. **Charge Rack** (`#rackList`).
3. Wave Skip.
4. **Special Weapons · variants** (`#weaponCodex`, now rendered by `renderSpecialWeapons()`).
5. Evolution Codex.

**Charge Rack rows:** 4 rows of the form `🛡 +1 starting Lock · [🪙 5,000]`. A bought row shows `RACKED` and
the others show the next price.

**Variant rows:**

```
│ ⚡ Tempest  ★UNLOCKED                                   │
│ Variant · Forked Tempest: fewer chains, ×1.9, elites…  │
│ [🪙 5,000]   →  after purchase:  [STANDARD | FORKED]    │
```

A locked ultimate keeps today's text (which mission unlocks it) and shows the variant greyed.

**Respec:** `↺ Respec · free` (later `↺ Respec · −10%`). The first tap arms it:
`Tap again: refund 16,226 🪙 (fee 0)`.

### 5.9 Hangar (A: rule line; B: paints)

```
│ [ship canvas]  VANGUARD  All-Rounder        [EQUIPPED] │
│ 🚀 Plasma Blaster                                       │
│ Balanced strike craft with a deep supply locker…       │
│ ⚙ Quartermaster · +1 every charge; cap 7. No stat edge.│  A: .ship-rule
│ ◉ ○ ○ ○ ○   Base · Arctic🔒 · Gilded 🪙3,000 · Ember🔒 · Apex🔒 │  B: 28 px swatches
```

- A swatch tap equips an owned paint, buys the shop paint (with the coin check), or toasts the unlock source of a
  locked one.
- Paint rows show only for owned ships.

---

## 6. Save fields and migrations

As in Phase 1a (`expNorm`), new blocks are **not** added to `DEFAULT_SAVE`, because the `load()` merge would
hand an old save "fresh" defaults. Each builder normalizes its own fields at boot:
- `p3Norm()` (A) runs after `expNorm()` / `expSkipMigrate()`.
- `p3bNorm()` and then `p3bGrandfather()` (B) run after `p3Norm()`.
- Both live in the Phase 3 regions, which sit after the Phase 1a region and before `// wire up` (10.1), so
  `save.exp` is already normalized when they run.

| field | owner | type / default | normalization |
|---|---|---|---|
| `useMeta` | A | bool, `true` | `!== false` |
| `rungSel` | A | `{ship: 0..10}` | int, clamped to `p3UnlockedRung(ship)` |
| `mutSel` | A | `string` or `null` | must be a key of `P3_MUTATORS` once B lands, else `null` |
| `ladder` | A | `{ship: { c: int[11], p: int[11] }}` for every key of `SHIPS` | arrays of 11 non-negative ints |
| `playSec` | A | number, 0 | finite ≥ 0; `rlFinish` adds `RL.real` |
| `p3v` | A | 1 | one-time history derivation guard |
| `unlocks` | B | `{module:[], card:[], mutator:[], paint:[], variant:[], rack:[]}` | arrays of strings, de-duplicated |
| `unlockLog` | B | `[[playSec, kind, id, src]]` | array, capped at 400 |
| `board` | B | `{ done:{fid: playSec}, claimed:{fid: 1} }` | objects |
| `rack` | B | `{banish, lock, skip, reroll}` of 0 or 1 | 0 or 1 |
| `respecs` | B | int, 0 | ≥ 0 |
| `varSel` | B | `{ultKey: 0 or 1}` | 1 only if the variant is unlocked |
| `paintSel` | B | `{ship: paintId}` | must be unlocked, else `<ship>.base` |
| `p3bv` | B | 1 | grandfathering guard |

**`p3Norm()` (A), idempotent:**
1. Every boot: type-validate every A field (table above). Unknown ships are ignored, new ships get zero arrays.
2. Once, guarded by `save.p3v !== 1`: `ladder[k].c[0] = max(c[0], save.exp.ship[k].clears | 0)` for each ship.
   Rung-0 history unlocks Threat 1 for every ship that has a clear. Then set `p3v = 1`.
3. The derivation must not repeat on later boots. Otherwise a mutator clear (which bumps `exp.ship` but not `c[0]`)
   would leak into the ladder.

**`p3bNorm()` (B):** type-validate every B field on every boot.

**`p3bGrandfather()`:** section 3.5, guarded by `p3bv`.

**Version.** `GAME_VERSION` becomes `'2.1'` (L3568) and the menu `.version` reads v2.1. `saveVer` stays 2, since
no destructive migration is needed.

---

## 7. Run log v3 and the NOVA API

### 7.1 Run log v3 (A builds the record; B adds `feats` / `unl` through its hook)

`rlFinish` writes `v: 3`. All v2 fields stay. The new fields:

| field | owner | content |
|---|---|---|
| `rung` | A | ladder rung 0-10 |
| `mut` | A | mutator id or `null` |
| `meta` | A | 1 = coin meta and relics active, 0 = off |
| `pure` | A | 1 = `G.pure` (meta off, clean, W1) |
| `rule` | A | ship rule id (`quartermaster` …) |
| `hand` | A | level-up hand size used |
| `ch0` | A | starting charges `{b,l,s,r}` after rule, Rack and rung |
| `minHpS` | A | minimum HP fraction per sector, e.g. `[0.62, 0.41, 0.35, 0.5]` (2 decimals) |
| `boss` | A | per sector-boss wave: `{"20": {k:'radial', hit:0, kill:1, t:24}}`. `hit` counts damaging hits from that boss's pattern attacks (`bullet` / `charge` / `beam` / `blast` with `src.bp`) |
| `ultT` | A | finale fight seconds (`clearTime − RL.finT`) when cleared |
| `crit` | A | crit chance at the end (2 decimals) |
| `surge` | A | surge waves played |
| `play` | A | `save.playSec` after this run (play-time stamp for the 20-hour exit test) |
| `unl` | A + B | unlocks granted during this run (`'paint:vanguard.r3'`, …) |
| `feats` | B | Board feat ids completed by this run |

- **Hit tracking:** `p3NoteHit(amount)` sits in `hurtPlayer` L1897, right after `p.hp -= amount`, so shield
  blocks and i-frames are not hits. It reads `RL_HIT` and updates `RL.minHpS` and `RL.boss[w].hit`.
- **Boss tracking:** `p3BossStart(b)` (in `spawnBoss`) opens `RL.boss[w]`, and `p3NoteBoss(e)` (in `killEnemy`)
  closes it.
- **Write order in `rlFinish`:**
  1. `Object.assign(rec, p3RunLogFields())`
  2. `save.playSec += RL.real`; `rec.play = save.playSec`
  3. `rec.feats = typeof p3bOnRunLogged === 'function' ? p3bOnRunLogged(rec) : []`
  4. store the record.
- **Export:** `runLogJson()` updates the `fields` legend and also exports `{ unlocks: save.unlockLog, playSec }`
  (B), so playtester logs carry the unlock timeline.

### 7.2 Battle log

Each `save.battleLog` entry gains `r` (rung), `m` (mutator) and `pu` (pure, 0 or 1).

### 7.3 `NOVA.p3` (A) and `NOVA.p3b` (B)

These are separate assignments in `novaPhase3AExports()` and `novaPhase3BExports()`, called after
`novaPhase2AExports()` L4917.

```js
NOVA.p3 = {
  SHIP_RULES, LADDER, RUNG_TEXT, ladderParams, lp: () => LPk(),
  hpScale: (w, rung, mut) => hpMult(w) * ladderParams(rung, mut).hpK, dmgScale: (w, rung, mut) => dmgMult(w) * ladderParams(rung, mut).dmgK,
  affixDebut: (i, rung, mut) => p3AffixDebut(AFFIXES[i], ladderParams(rung, mut)), introWave: p3IntroWave, isSurge: p3IsSurge,
  unlockedRung: p3UnlockedRung, ladder: () => JSON.parse(JSON.stringify(save.ladder)),
  setRung: (r, force) => { if (force) P3_FORCE.rung = r; else p3SetRung(r); },   // force: bot / tests, bypasses the unlock check
  setMeta: p3SetMeta, handSize: p3HandSize, chargeStart: p3ChargeStart, chargeCap: p3ChargeCap,
  state: () => ({ rung: G.rung, mut: G.mut, pure: !!G.pure, rule: G.rule && G.rule.id, hand: p3HandSize(), surge: p3IsSurge(G.wave) }),
};
NOVA.p3b = {
  FEATS, BOARD_TIERS, P3_STARTER, P2_MODULE_KEYS, P3_MUTATORS, P3_PAINTS, P3_VARIANTS, RACK_PRICES,
  isUnlocked, grantUnlock, unlockAll: () => {/* debug: every kind */}, setPool: (pool) => {/* 'starter' | 'p2' | 'all' */},
  setMutator: (id, force) => {/* force: P3_FORCE.mut = id */}, boardState: () => ({ done: {...save.board.done}, claimed: {...save.board.claimed} }),
  claimFeat, lifeNow: p3bLife, lifeFold: p3bLifeFold, featsMet: p3bFeatsMet,
  buyRack, respecQuote, respecMeta, buyVariant, setVariant, buyPaint, setPaint,
  tables: () => ({ /* serialisable: META_DEFS, SHIPS costs, QUEST_FIELDS steps+weapons, FEATS (id, t, reward), BOARD_TIERS, prices, LOGIN_REWARDS, KEY_SOURCES */ }),
};
```

---

## 8. Bot and tools

### 8.1 Builder A: rung options

| file | change |
|---|---|
| `bot.js` | `--rung R` (calls `NOVA.p3.setRung(R, true)` before Play) and `--pure` (`NOVA.p3.setMeta(false)`). `--profile lvN` sets every meta track to N, so `fresh = lv0`, `mid = lv15`, `strong = lv40`. The run file gets `p3: {rung, mut, pure, lv, pool}`. Default `--maxWaveTime` becomes 480 when R ≥ 8, so twin finales are not cut short. A stall still counts as a non-clear and is reported separately |
| `batch.js` | `--rungs a,b,c` sweeps rungs like `--ships` does. Files are `<tag>-<profile>-s<seed>[-<ship>]-r<R>.json` |
| `bot-inpage.js` | Ship-rule awareness. `STAT_PRI.crit` +12 for Specter (Keen Edge) and `STAT_PRI.hp` +8 for Bastion (Bulwark Core). Hands of 2-4 cards need no change (it scores every card). Twin Core's rule reads `p.slotCap` |
| `analyze.js --p3` | Tables per ship × rung: n, reach w40, clears, median length, coins/min whole-run and cleared, finale length, stalls. Verdicts for 9.1 / 9.2 / 9.3 with the bands of section 9 |
| `soak.js` | `--rung R` plus `--purity`. At w15 / w25 / w35 the soak compares fresh spawns against `NOVA.p3.hpScale` / `dmgScale` × `E_DEF` (±1e-9 relative) |
| `tools/bot/saves.js` (new) | the save fixture harness of 9.6 (A writes it; B adds its assertions) |
| `tools/shot.js` | mode `phone360` (360×640) and the Phase 3 screens of 9.7 |

### 8.2 Builder B: content options and policy

| file | change |
|---|---|
| `bot.js` | `--pool starter\|p2\|all` (default **`p2`**: the 16 Phase 2 modules, starter cards, no mutators; this is the Phase 2 baseline). `--mutator ID` (`NOVA.p3b.setMutator(ID, true)`). `--rack N` (racks the first N of reroll, banish, lock, skip). `--variants on` (selects every variant) |
| `bot-inpage.js` | Module priorities: `gravwell 60`, `hardpoint 54` (only if weapons ≥ slotCap − 1), `leech 52`, `scrapper 36`. Card scores: `heavy 36`, `overdrive 30` (8 if HP < 50%), `salvager 12`. Twin Core keeps priority 70 only if weapons ≤ slotCap − 1 |
| `soak.js` | `--mutator ID`, and `--pool all` coverage |
| `pacing.js` (new) | 8.3 |

### 8.3 `tools/bot/pacing.js`: the unlock-pacing method (Builder B)

**Goal:** estimate when a **new** player unlocks each item over the first 20 hours. The method uses the real
game's unlock rules and real bot runs, not invented outcomes.

**Step 1: the run library** (real bot runs, run-log v3 records in `p2.rec`). This is about 190 runs, roughly 45
minutes at `CONC=4`:

```sh
node tools/bot/batch.js pace  lv0,lv3,lv6,lv10        1,2,3,4 40 --ships vanguard,reaper,bastion --pool starter
node tools/bot/batch.js pace  lv15,lv20,lv25,lv30     1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign --pool all
node tools/bot/batch.js pacer lv15,lv25               1,2     40 --ships vanguard,bastion --rungs 1,2,3,4 --pool all
```

The meta level `lvN` stands for the player's coin investment. Reaching all-15 costs 16,226 coins, all-20 47,401,
all-25 137,076 and all-30 397,660.

**Step 2: the simulated player** (Node, deterministic per `--seed`). It starts from a new save. The game data
comes from `NOVA.p3b.tables()`, loaded once in a Playwright page that stays open for feat evaluation. Each loop
plays one run:

1. **Ship and rung.**
   - Fly a newly bought ship for its next 3 runs, then rotate through owned ships.
   - Start at rung 0. Step up one rung after 2 consecutive clears at the current rung, if the next rung is
     unlocked. Step down one rung after 3 consecutive failures.
   - Use no mutator unless a mutator-only feat is open (none are).
2. **Sample a run.**
   - The library cell is (ship, the highest `lvN` ≤ the player's mean meta level, rung). The fallbacks are
     Vanguard, then the next lower rung.
   - Pick a seed at random.
   - Scale coins to the player: `rec.coins × (1 + 0.06·greed) / (1 + 0.06·N) × coinK(rung) / coinK(libRung)`.
   - Take kills, bosses, waves, level and evolutions from the record.
3. **Clock.** Add `rec.dur` (real seconds at 1.0×), plus 3 s per choice screen (level-ups, caches, forks), plus
   30 s of menu time per run. Every 90 minutes of play counts as one **day**: the login reward (by cycle) and
   22 gems of daily challenges (2 of 3). Ad gems are not counted.
4. **Commit, using the game's real functions.**
   - `life = page.evaluate(NOVA.p3b.lifeFold(life, rec))`.
   - `newFeats = page.evaluate(NOVA.p3b.featsMet(rec, life, done))`.
   - Quest chains: one step per track per run, using `QUEST_FIELDS` and the record's `kills`, `coins`,
     `bosses`, `q`, `sim`, `lvl`, and `clean ? ew : 0`. A trail end unlocks its ultimate.
   - Ladder: a clear without a mutator updates `c[r]`, keys and paints (3 and 10).
   - The first expedition clear pays 3 keys and 100 gems.
5. **Claim and shop at the menu.**
   - Claim every done feat. A duplicate pays 1 key and does not count as an unlock.
   - Buy ships when affordable: Reaper, then Bastion (coins); Specter, then Sovereign (gems).
   - **30%** of each run's coins go to an options wallet. It buys the cheapest available option among the next
     skip tier (if reached), the next Rack slot, a variant of an owned ultimate, and the shop paint of the
     most-flown ship.
   - The rest buys meta: always the cheapest next level among the 6 tracks.
6. **Log** every counted unlock (3.6) as `[hours, kind, id]`.

**Output:** `tools/bot/runs/pacing-<tag>.json`, plus a printed report:
- cumulative unlocks per hour;
- unlocks by kind;
- median and max gaps;
- Board feats done, ships, ultimates and meta level at 5 / 10 / 20 h;
- the PASS / FAIL of 9.4.

The report covers **10 simulated players** (seeds 1-10) and gives the median and the range.

**Limits** (also printed): the bot never skips and seldom rerolls, players do not shop optimally, and real play
time includes menus. Playtester unlock logs (`save.unlockLog` with `playSec`) replace the model once 5 or more
logs exist.

---

## 9. Exit tests (numeric pass bands)

Unless a test says otherwise, every sweep uses the real game, 1.0×, `--dt 0.0166667`, maxWave 40, `--pool p2`,
and records 0 console errors. Results go into `tools/bot/README.md` under "Phase 3 tuning".

### 9.1 Ship balance at rung 0 (A)

```sh
node tools/bot/batch.js p3s mid 1,2,…,16 40 --ships vanguard,reaper,bastion,specter,sovereign
node tools/bot/batch.js p3s strong,fresh 1,2,…,8 40 --ships vanguard,reaper,bastion,specter,sovereign
node tools/bot/analyze.js p3s --p3 --summary
```

| check | band |
|---|---|
| mid clear rate, each ship (n = 16) | **65-95%** |
| mid spread, best ship − worst ship | **≤ 25 pp** (Phase 2: 100 − 75 = 25) |
| gem ships (Specter, Sovereign), each | **≤ best coin ship (Vanguard / Reaper / Bastion) + 5 pp** (sidegrade rule) |
| mid overall (n = 80) | **75-90%** (Phase 2: 85%) |
| mid expedition length, median | 12-16 min |
| strong, each ship (n = 8) | ≥ 90% |
| fresh past w10, each ship (n = 8) | ≥ 60% (pooled ≥ 75%) |

**If a ship misses its band:** tune only its 1.3 knob and re-run that ship with 16 more seeds.

### 9.2 Monotonic rung curve (A)

```sh
node tools/bot/batch.js p3r mid    1,2,3,4,5,6 40 --ships vanguard,reaper,bastion,specter,sovereign --rungs 1,2,3,4
node tools/bot/batch.js p3r strong 1,2,3,4     40 --ships vanguard,reaper,bastion,specter,sovereign --rungs 2,4,6,8,10
```

Each mid rung has n = 30 and each strong rung n = 20. Rung 0 comes from 9.1.

| check | band |
|---|---|
| mid r1 / r2 / r3 / r4 | **60-90%** / **35-75%** / 15-60% / **10-40%** |
| strong r2 / r4 / r6 | ≥ 85% / ≥ 70% / 50-95% |
| strong r8 / r10 | **40-90%** / **5-40%** (at least 1 clear in 20: the top is beatable) |
| monotonic | each measured step `clear(r+1) ≤ clear(r) + 10 pp`, and every 2-rung step drops unless both are ≥ 95% |
| twin finale | median r10 finale ≤ 240 s; stalls ≤ 10% of r10 runs that reach w40 |
| rung pays | mid coins/min at r1 = **1.00-1.35 ×** r0 (rewards work, but no farm) |

**Retune order:** `LADDER.hpStep` first (2.6), then `dmgStep`, then single composition values (`twinHpK`,
`surgeChance`, `addsFill`, `bossCdK`).

### 9.3 Economy at rung 0 (A, from the 9.1 runs)

| check | band |
|---|---|
| mid coins/min over the whole expedition (median per run) | **563-689** (Phase 2: 626 ± 10%) |
| mid coins per cleared run (median) | 8,100-10,350 (Phase 2: 9,224 ± 12%) |
| fresh coins/min | within ± 15% of the Phase 2 fresh value on the same seeds (measure the Phase 2 build at 07e158e with `--pool p2` once) |

**Informational:** coins/min per ship, and pure runs at r0 (`--pure`, mid, n = 10).

### 9.4 Unlock pacing (B)

```sh
node tools/bot/pacing.js --lib pace,pacer --players 10 --hours 20
```

| check (median of 10 simulated players) | band |
|---|---|
| counted unlocks at 20 h | **34-46** (target 40) |
| first unlock | ≤ 30 min |
| unlocks in the first hour | ≥ 2 |
| median gap between unlocks | ≤ 40 min |
| longest gap within 20 h | ≤ 150 min |
| Board feats done at 20 h | 12-19 of 22 |
| kinds reached by 20 h | ≥ 1 each of module, card, mutator, paint, ship, ultimate and shop option |

**If the count is outside the band:** tune only Board data (feat thresholds, the tier-open count of 3) and option
prices (variant, paint, Rack). Never tune meta prices or `TUNE`.

**Human exit:** the same metrics from 5 or more playtester `unlockLog` exports. These are informational until
the logs exist, and the roadmap's 20-hour exit test closes on them.

### 9.5 No Phase 2 or earlier regressions (A at rung 0; B re-runs after B lands)

| check | band |
|---|---|
| Phase 2 8.1 (`analyze.js p3s mid --p2`) | max gap ≤ 90 s in ≥ 80% of w40 runs; median gap ≤ 45 s |
| Phase 2 8.2 | top pooled kill share ≤ 40%; nova / orbit / laser share when owned ≥ 0.6 × max(blaster, missile) |
| Phase 2 8.4 | Banish and Lock each used in ≥ 90% of runs |
| soak | `soak.js --waves 60`, `--waves 60 --rung 10`, and (after B) `--mutator horde`, `--mutator wilddraft`: 0 errors, no NaN, a run-log v3 record each; `--purity` passes |
| `dpsbench.js` | passes (frame-rate gap ≤ 8%) |
| `dailies.js` | 30 / 30 days for every profile |
| `knockback.js` | displacement identical to 07e158e (±1 px) |
| new content (B): `--pool all` mid r0, 5 ships × 8 seeds | clear rate within −5 / +10 pp of the 9.1 pooled rate; top pooled kill share ≤ 40% |
| mutators (B): each, mid r0, 5 ships × 4 seeds | 0 errors; clear rate within −40 / +10 pp of no mutator; Horde keeps the alive cap ≤ 200 |

### 9.6 Saves (A harness `tools/bot/saves.js`; B adds its assertions)

Each fixture is injected into `localStorage` before load, booted twice, and checked after each boot:

| fixture | expect |
|---|---|
| empty `localStorage` (new player) | loads; `useMeta` true; ladder zeros; only the 11 starter modules; no feat done |
| Phase 2 mid save (120 runs, clears with 3 ships, `codex.mods` 14 / 16, 4 evolved, 6 forks, half-way quests, relics, ×2 Coins owned) | all **16** Phase 2 modules unlocked (`src 'grandfather'`); `ladder[k].c[0]` = `exp.ship[k].clears`; Threat 1 open for those 3 ships; history feats (`t1_boss`, `t1_arsenal`, `t1_fork`, `t2_deep`, `t2_evolve`, `t3_clear`, …) **done, not claimed**; coins, gems, keys, meta, relics, ships, ultimates, quests and mastery **unchanged** |
| Phase 1a save (no `codex`, `exp` with clears) | as above: grandfathered, no errors |
| v1 save | the v2 migration runs as before (refunds exact), then Phase 3 normalization |
| Sovereign owner | gems unchanged, Sovereign still owned, mods as in 1.1 (no refund) |
| idempotency | `JSON.stringify(save)` after the 2nd boot equals the 1st (ignoring `daily` / `login` dates) |
| respec math | refund equals Σ prices paid for lv 0-30 on every track; the first respec is free, then fee = ceil(10%) |
| claim duplicate | claiming a feat whose module is owned pays +1 key and logs nothing |

### 9.7 UI (A screens, then B screens)

```sh
node tools/shot.js . shots phone360; node tools/shot.js . shots phone; node tools/shot.js . shots desktop
```

**Screens:** menu with both rows; Run Setup sheet; HUD at rung 3 with a mutator; level-up with 4 cards
(Sovereign) and with 2 cards (rung 7); victory with rung rewards; game over with `#goRung`; Loadout grid and meta
toggle; Missions → Board; Upgrades (respec, Rack, variants); Hangar (rule line and paints).

**Pass:**
- 0 console errors;
- `document.scrollingElement.scrollWidth ≤ innerWidth` on every screen;
- every button ≥ 32 px tall;
- no text below 9 px;
- at 360×640 the 4-card hand **and** `#luActions` fit inside the viewport with no scroll (bottom ≤ 640);
- the 5×10 grid fits in 328 px;
- the PLAY button stays above the fold on the menu.

---

## 10. Builder split and interfaces

### 10.1 Regions

| where | Builder A | Builder B |
|---|---|---|
| `game.js` regions | `// ===== PHASE 3 · A =====` placed **after the Phase 1a region** (after `novaPhase1aExports`, before `// === wire up`) | `// ===== PHASE 3 · B =====` right after A's region |
| why there | `save.exp` is normalized, every Phase 0-2 const exists (no TDZ), and nothing renders before `wire up` | same |
| `style.css` | `/* PHASE 3 · A */` block at the end | `/* PHASE 3 · B */` after A's |
| `index.html` | `#rungSelect`, `#runSetup`, `#rungTag`, Loadout `#ladderSection` / `#ladderGrid` / `#metaToggle`, `#goRung`, version v2.1 | Board tab + `#boardPane` / `#boardList`, `#respecBtn`, Rack section `#rackList`, Special Weapons heading text |
| `icons.js` | `threat` (stacked chevrons) | `brush` (paints) |
| `sprites.js` | – | `// ===== PHASE 3 · B: paints =====` (`accOr`, `withAcc`, `paintKey`) |
| tools | `bot.js` (`--rung`, `--pure`, `lvN`), `batch.js --rungs`, `analyze.js --p3`, `soak.js --rung/--purity`, `saves.js`, `shot.js phone360` + A screens | `bot.js` (`--pool`, `--mutator`, `--rack`, `--variants`), `bot-inpage.js` content scores, `pacing.js`, `saves.js` assertions, `shot.js` B screens |

Edits outside the regions are one-line hooks inside the functions listed in 1.2, 2.3, 3.1, 3.4, 4.3 and 7.1.
**No Phase 3 hook may run during load before its region has executed.** The boot smoke test (0 console errors)
verifies this.

**Syntax:** match the rest of `game.js`. Use plain browser JS with no modules and no `?.` or `??`, for the oldest
Android WebView and Safari the game supports.

### 10.2 What each side owns and exposes

**Builder A**
- Data: `SHIP_RULES`, `LADDER`, `RUNG_TEXT`, `LP0`, `P3_FORCE`.
- Functions:
  - core: `ladderParams`, `LPk`, `p3Rule`, `p3Norm`, `p3RunStart`, `p3ApplyPlayer`;
  - charges and cards: `p3ChargeStart`, `p3ChargeCap`, `p3PodCharges`, `p3HandSize`, `p3StatStep`;
  - director: `p3AffixDebut`, `p3IntroWave`, `p3IsSurge`, `p3SurgePool`, `p3BossEscorts`, `p3BossStart`,
    `p3NoteBoss`, `p3NoteHit`;
  - ladder: `p3OnClear`, `p3UnlockedRung`, `p3SelRung`, `p3SetRung`, `p3SetMeta`, `p3SetMutator`;
  - results and log: `p3VictoryRows`, `p3RunLogFields`;
  - UI: `renderRungSelect`, `cycleRung`, `renderRunSetup`, `renderLadderGrid`, `p3HudTick`;
  - exports: `novaPhase3AExports`.
- Hook edits:
  - `baseStats`, `relicsActive`, `newPlayer`, `startRun`;
  - `p2RunStart`, `grantCharges`, `rollCards`, `renderCards`, `applyCardEffect`, `rerollCoinCost`, `rollDamage`,
    `updateOrbs`;
  - `difficultyScale`, `dmgScale`, `restatEnemy`, `spawnEnemy`, `spawnWave`, `enemyTypeFor`, `eliteChance`,
    `rollAffix`, `announceWave`, `spawnBoss`, `initBossPattern`, `bossAtkDmg`, `spawnBossEvent`, `killEnemy`;
  - `pickCache`, `p2SkipCaches`, `renderCache`, `hurtPlayer`;
  - `expVictory`, `expShowVictory`, `expResultsText`, `expBannerSuffix`, `expHudTick`, `expRecordCards`,
    `expLogTag`, `commitRun` (battle log);
  - `rlFinish`, `runLogJson` legend, `renderWaveSelect`, `renderStats`, `renderHangar` (rule line), `powerRating`.

**Builder B**
- Data: `P3_KINDS`, `P2_MODULE_KEYS`, `P3_STARTER`, the 4 new `MODULES` entries and the Twin Core change,
  `P3_CARDS`, `P3_MUTATORS`, `P3_PAINTS`, `P3_VARIANTS`, `RACK_PRICES`, `RESPEC_FEE`, `FEATS`, `BOARD_TIERS`.
- Functions:
  - gating and migration: `isUnlocked`, `grantUnlock`, `p3bLog`, `p3bNorm`, `p3bGrandfather`;
  - mutators: `p3bMutatorParams`, `p3bMutators`;
  - Board: `p3bLife`, `p3bLifeFold`, `p3bFeatsMet`, `p3bOnRunLogged`, `boardOpenTier`, `claimFeat`,
    `renderBoard`;
  - Rack and respec: `rackNextPrice`, `buyRack`, `p3bRackStart`, `metaSpent`, `respecQuote`, `respecMeta`;
  - special weapons: `renderSpecialWeapons`, `buyVariant`, `setVariant`, `p3bVariantFire`;
  - paints: `buyPaint`, `setPaint`, `p3bShipSprite`;
  - in-run hooks: `p3bRunStart`, `p3bOnKill`, `p3bOnDamage`, `p3bUpdate`;
  - exports: `novaPhase3BExports`.
- Hook edits:
  - `rollCache` (gating), `cardPool` (gated cards), `moduleCard` (function `trade`);
  - `killEnemy` / `dealDamage` / `update` (module hooks), `uniqueFire` (variants), cooldown L1198 and movement
    L1690 (Haste Field);
  - `claimableCount`, `updateTabBadges`, the tab switch, `renderEvoCodex` (x/20 and locks), `renderMeta`
    (respec), `renderWeaponCodex` → `renderSpecialWeapons`, `renderHangar` (paints, ship log);
  - `claimQuest` (weapon log), `buySkip` (skip log), `runLogJson` (unlock export).

### 10.3 Calls between the builders

```js
// A → B (A writes these typeof guards, so A's build runs alone):
typeof p3bMutatorParams === 'function'   // ladderParams merge
typeof p3bRackStart === 'function'       // p3ChargeStart
typeof grantUnlock === 'function'        // ladder paints in p3OnClear (B's migration repairs clears made before B)
typeof isUnlocked === 'function'         // p3RunStart / Run Setup: mutator availability (without B: no mutators)
typeof p3bMutators === 'function'        // Run Setup chips
typeof p3bOnRunLogged === 'function'     // rlFinish → rec.feats
typeof p3bRunStart === 'function'        // end of p3RunStart: B's per-run state (variants, Haste Field, module counters)
// B → A (direct calls; A has landed): ladderParams, LPk, p3UnlockedRung, p3Rule, G.lp, G.rung, save.ladder, save.playSec,
//   P3_FORCE (setMutator force), RUNG_TEXT, LADDER.paintRungs.
```

### 10.4 Order of work and the trim list

**Builder A:**
1. Ship rules and their text.
2. `ladderParams` and the director hooks.
3. Ladder records and rewards, plus the victory and results screens.
4. Meta toggle.
5. UI: menu row, Run Setup, HUD, n4 / n2 cards, Loadout grid.
6. Run log v3, `NOVA.p3`, bot options, `analyze --p3`, soak, `saves.js`, `shot.js`.
7. Sweeps 9.1 / 9.2 / 9.3 / 9.5, tuning (1.3 and 2.6 knobs only), and the README.

**Builder B:**
1. Gating, starter pool and grandfathering, with the fixture assertions.
2. The 4 modules and Twin Core, the 3 cards, the 5 mutators.
3. The Board (data, detection, claim, tab, badges) and the unlock log.
4. Rack and respec, then special-weapon variants (Tempest, Meteor and Chrono first).
5. Paints: Board and ladder paints, then the shop.
6. Bot content options and policy, `pacing.js`, 9.4, B's part of 9.5 / 9.6 / 9.7, and the README.

**Trim first if time runs short:**
1. the **paint shop** (the 3,000-coin Gilded / Regal); Board and ladder paints stay;
2. **variants** down to Tempest, Meteor and Chrono;
3. paints as engine-plume tints only (3.4 fallback).

Each cut lowers the 62-item inventory (by 5, 4 and 0). Re-run 9.4, whose band still applies.

---

## 11. Open questions for the owner

1. **Pure runs and the Charge Rack.** Pure switches off the 6 coin stats and relics, as decided. The Rack,
   variants and paints stay on because they are options, not stat levels. Should a ★ pure clear also require the
   Rack off?
2. **The top of the ladder.** Strong r8 (HP ×2.85) sits on the HP-only cliff between ×2.6 (holds) and ×3.0
   (3/10). The ~80% r8 projection is the least certain number here. Is `hpStep` 1.12 acceptable if the sweep
   asks for it? That would make r10 ×3.11 instead of ×3.71.
3. **Rung keys.** 50 first-clear Crate Keys across the grid feed relics, which is earned power excluded from
   clean and pure runs. Keep them at 1 per cell?
4. **Feats in locked tiers** do not count until the tier opens, like the lifetime chains; only grandfathering
   counts history. Is that acceptable, or should completions be banked silently?
5. **Paints** use 4 shared colourways (Arctic, Gilded / Regal, Ember, Apex) instead of bespoke liveries per
   ship. Is that enough for Phase 3, with bespoke cosmetics left to Phase 4's catalogue?
6. **Starter pool.** The proposed locked Phase 2 modules are Hunter Optics, Adrenal Loop, Bounty Uplink,
   Resonance Core and Chain Reactor. They only affect new saves.
7. **Bot blind spots.** The bot never skips and seldom rerolls, so Decree's trade-offs (no Skip or Reroll at
   start, double-cost coin rerolls) and the Rack's Skip slot are untested by the bot. Human run logs must settle
   them.
8. **The 20-hour test** is a model (`pacing.js`) until 5 or more playtester unlock logs exist. Should the roadmap
   exit test stay open until those logs arrive, as with Phase 2's Banish / Lock test?

# Phase 2 spec: every pick costs something

Implementation spec for roadmap items 2.1 to 2.3 ([ROADMAP.md](../ROADMAP.md), Phase 2). Two builders work in
parallel, about a day each:

- **Builder A** builds the level-up flow, charges, caches, modules, evolution gating, the codex, save fields and
  the run log.
- **Builder B** builds weapon behaviour, forks, amplifiers, the crit card, the pierce fix, damage attribution and
  the bot.

Section 9 lists every interface between them.

Line references are to `game.js` at e6baaf1. Measurements come from a scratch copy of that build: the DPS bench
(section 8.3) and a bot sweep of 5 ships × 4 seeds, mid profile, wave 40. Builders re-measure after
implementation.

**Hard rules this spec respects.**
- No new in-action inputs. Every new control is a tap on a choice screen.
- Nothing that adds combat power is sold. Rerolls cost run coins or earned charges, never gems (#13).
- The auto-select filler is retired (#12).
- Difficulty stays a pure function of the wave.
- Old saves load. No console errors. DOM access is null-safe.
- Existing `window.NOVA` exports stay. New exports are separate assignments.

---

## 0. What the current code does, and what we measured

| System | Current code | Problem |
|---|---|---|
| Level-up | `rollCards()` L2231: 3 cards drawn by weight from wlvl 3, evolve 8, wnew 2 (ultimate 4), stat 2, overcharge 4. Fillers are `heal` / `coins` | No banish, skip or lock. |
| Reroll | `rerollCost()` L2211: `1 << min(n,8)` **gems**; the button is hidden when the player cannot pay | Premium currency (#13). |
| Evolution | L2238: weapon at max level + ≥1 stack of its catalyst gives a weight-8 card. A toast names the catalyst (L2328) | Near-automatic, no recipe hunt. |
| Rarity | `renderCards()` L2279: `data-rar` new / legend / evolve, purely visual | Cosmetic. |
| Multishot / Overcharge | `projCount()` L1182 is used only by blaster, spread and missile. Overcharge is gated by Blaster L7 (L2253) | Nova, Orbs and Rail have no scaling sink. |
| Crit | `critMult` fixed at 2.1 (L321). Precision gives +6% chance, max 10 | Specter's crit identity never scales. |
| Auto-filler | `save.autoFiller` + `#autoFillerRow` (index.html L98) | Practically unreachable. Retire it (#12). |

**Bug found while measuring (B fixes it, section 6.1).** A piercing bullet re-hits the same enemy on every frame
it overlaps the enemy. The collision loop at L1645-1663 has no per-bullet hit memory. Damage therefore depends on
the frame rate and is badly inflated:
- the evolved Blaster's `pierce: 999` lances do 41,232 crowd DPS at 120 Hz in the bench, against **6,329** with a
  hit set;
- the Blaster's base single-target DPS is 1,143 bugged against **381** fixed;
- the bot steps at 1/180 s, so its Phase 1a balance numbers overstate pierce weapons more than a 60 Hz phone does.

| Bot sweep, mid, 5 ships × 4 seeds | bugged, dt 1/180 | fixed, dt 1/180 | bugged, dt 1/60 (12 runs) | fixed, dt 1/60 (12 runs) |
|---|---|---|---|---|
| expedition cleared | 7/20 | **0/20** | 2/12 | 0/12 |
| pooled kill share | blaster 43, missile 25, laser 19, nova 6, orbit 4, spread 3 | missile 30, blaster 30, laser 19, nova 10, orbit 7, spread 4 | blaster 34, missile 28, laser 22, orbit 7, nova 5, spread 4 | missile 36, laser 25, blaster 22, orbit 8, nova 7, spread 3 |
| kill share when owned (mean per run) | missile 39, blaster 38, laser 24, nova 10, orbit 7, spread 4 | missile 36, laser 28, blaster 27, nova 14, orbit 10, spread 7 | missile 43, blaster 33, laser 29, nova 11, orbit 8, spread 5 | missile 45, laser 26, blaster 25, nova 12, orbit 8, spread 4 |

Nova Pulse and Aegis Orbs are the real laggards: 7-14% kill share when owned. Scatter is worse, but it is out of
scope (open issue). The pierce fix is a large nerf, so the build needs a retune after Phase 2 lands (section 10).

**Decision cadence today** (the same 40 runs, sector by sector): seconds per level-up are 17.0 / 12.7 / 21.7 /
**42.4**. In sector 4, **44% of waves have no level-up at all**. Late picks are also mostly leftover stat cards.
This is the gap that caches fill.

**Run coins, mid save** (bot run file, `runCoins`): about 55 at w10, 590 at w20, 2,500 at w30, 6,050 at w39.
Income per wave is about 5 in sector 1, 55 in sector 2, 190 in sector 3 and 400 in sector 4.

---

## 1. Charges and rerolls (2.1, Builder A)

### 1.1 State

```js
const CHARGE_KEYS  = ['banish', 'lock', 'skip', 'reroll'];
const CHARGE_START = { banish:1, lock:1, skip:1, reroll:1 };   // Phase 3 hook: coin-shop ranks may add to this (coins, never gems)
const CHARGE_CAP   = 5;                                          // per type; excess is lost and shown as "MAX"
G.charges  = { ...CHARGE_START };       // reset in startRun()
G.banished = new Set();                 // cardId() strings, see 1.3
G.locked   = null;                      // one card object carried into the next level-up
G.coinRerolls = 0;                      // coin rerolls in the current level-up (escalation); reset in openLevelUp()
G.rerolls  = 0;                         // existing: all rerolls this level-up (run log)
```

**Sources.** The totals are deliberately scarce. Dead Cells dropped locking because it funnels builds, so charges
stay limited.

| Source | Banish | Lock | Skip | Reroll |
|---|---|---|---|---|
| Run start | 1 | 1 | 1 | 1 |
| Sector cache (bosses at w10, w20, w30, and every later 10th-wave boss in Endless) | +1 | +1 | +1 | +1 |
| Supply pod (w15, w25, w35, ...) | – | – | – | +1 |
| Finale cache (w40 ultimate, opened on Continue) | +2 | +2 | +2 | +2 |
| *Supply Cache* filler card / *Salvage Rig* module | +1 / +1 | – / +1 | – | +1 / +1 |
| **Typical expedition total** | **4** | **4** | **4** | **7** + coins |

A wave-skip start (w11 / w21 / w31; removed in 2.5) grants the charges of every cache and pod it skipped.

### 1.2 Reroll pricing (coins or a charge, never gems)

- A Reroll charge is spent first, when one is held. The button then reads `⟳ Reroll · 1 charge`.
- With no charge, the reroll costs **run coins** (`G.runCoins`), shown on the button:

```js
const REROLL_K = 20;
function rerollCoinCost() {              // n = coin rerolls already made in THIS level-up; resets every level-up
  const n = Math.min(G.coinRerolls, 4);
  return Math.max(5, Math.round(REROLL_K * (1 << n) * lootMult(G.wave) * G.player.coinMult * COIN_YIELD));
}
```

- Scaling by `coinMult` makes ×2 Coins and Greed neutral: a doubler owner pays double, so paid economy buys no
  extra rerolls.
- Scaling by `lootMult` tracks the deeper-sector income.
- When the player cannot pay, the button stays visible but disabled, showing its cost.
- Delete the gem path, the gem icon in `#rerollBtn` and the `earlyRuns()` gate.

| first coin reroll (then ×2, ×4, ×8, ×16 cap) | w5 | w15 | w25 | w35 |
|---|---|---|---|---|
| mid save (`coinMult` 1.9) | 13 | 22 | 38 | 53 |
| fresh save (`coinMult` 1.0) | 7 | 12 | 20 | 28 |
| mid income per wave (measured) | ~5 | ~55 | ~190 | ~400 |

In sector 1 rerolls run on charges in practice. Later, a reroll costs 10-40% of a wave's income and doubles each
time, which is a real trade against banked meta coins.

### 1.3 Banish, Lock and Skip

**Card identity.** These use the existing `cardId(c)` (L3682): `wn.laser`, `wl.laser`, `st.knock`, `oc`, and the
new `fk.nova.sunder` and `md.glass` (CARD_ABBR additions in 7.2).

**Banish** (one charge). Tap **Banish**: the button lights and the hint reads "Tap a card to banish it for this
run". Tap a card:
- its id goes into `G.banished`;
- the slot refills with a fresh weighted draw from the pool, excluding the current offers;
- the refill is not counted as a reroll.

Tapping Banish again cancels the mode.

| Banishable | Effect for the rest of the run |
|---|---|
| `wnew` (normal or ultimate) | never offered again |
| `wlvl` | the weapon is frozen at its current level (VS-style). Below L4 this also forfeits its fork. Above all, it stops the line from crowding out other cards |
| `stat` (amplifiers and Lethal Focus included), `overcharge` | never offered again |
| not banishable | `fork` cards, fillers (`heal`, `coins`, `charge`), and anything on a cache screen |

`rollCards()` excludes every card whose `cardId` is in `G.banished`. For `wl.X`, it excludes all wlvl cards for X.

**Lock** (one charge, spent when the locked card is shown again). Tap **Lock**, then a card. The card gets a
lock badge, and it will fill slot 1 of the **next** level-up. The player still picks a card now.
- If the player picks the locked card itself, the lock is cancelled and the charge kept.
- Only one card can be locked at a time.
- A locked card survives rerolls in the level-up where it appears, and the lock ends with that level-up.
- If the locked card is invalid when shown (its weapon is maxed, its stat is capped, or a slot filled), the charge
  is refunded with the toast "Lock refunded".

**Skip** (one charge, two taps). The first tap arms the button, which reads `Tap again: +25% HP, +N coins`. A
second tap within 2.5 s confirms.
- The consolation is a heal of 25% of max HP and `round(20 × lootMult(w) × coinMult × COIN_YIELD)` coins, which
  equals one first reroll.
- It consumes the pending level like a pick: `G.pendingLevels - 1`, then the next level-up or back to play.
- It logs `taken = 'skip'`.

### 1.4 The filler is repurposed, the auto-select is retired

When fewer than 3 cards remain in the pool, the hand is topped up in this order:

| kind | title | effect |
|---|---|---|
| `heal` | Repair Kit | +35% max HP (as now) |
| `charge` | Supply Cache | +1 Reroll, +1 Banish |
| `coins` | Windfall | `round(20 × lootMult(w) × coinMult × COIN_YIELD)` coins (replaces the old `8 × (1+0.5·sector)`) |

- Delete `autoPickFiller()`, the `save.autoFiller` branch in `openLevelUp()`, `#autoFillerRow` and its handler
  (L4129). Old saves keep the dead `autoFiller` key, which is ignored.
- A filler-only hand still shows the screen, because it is a real choice: heal, coins or a charge.

---

## 2. Caches and modules (2.2, Builder A)

### 2.1 Sources and timing

| Cache | Drops | Picks | Charges included | Floor | Evolutions offered |
|---|---|---|---|---|---|
| **Sector cache** `S` | when a boss wave is cleared (w10, w20, w30, then w50, w60 ... in Endless), at the last boss's death point | 1 of 3 | +1 each | ≥1 **rare or better** | up to 2 |
| **Supply pod** `P` | at the start of wave k4 of every sector ≥2 (w15, w25, w35, w45 ...), 320 px from the player in a random direction | 1 of 3 | +1 Reroll | none (but never an ineligible module) | up to 1 |
| **Finale cache** `U` | the w40 ultimate (and every 40th wave in Endless). At w40 it opens only on **Continue into Endless**, after `expContinue()` and before wave 41. Extract skips it | 1 of 3 | +2 each | ≥1 **epic** | up to 2 |

**The pickup.** A world object in `G.caches = [{x, y, src, t}]`, drawn as a gold `chest` icon with a pulsing ring.
- When it is off screen, an edge chevron points to it.
- It drifts toward the player at 160 px/s after 2 s (`S`/`U`) or after 8 s (`P`), so it can never be lost.
- It opens on contact (`dist < 40 + p.r`) while `G.state === 'play'`. While a level-up is open, it waits.
- Opening sets `G.state = 'cache'`, which pauses the game like `levelup`. The music duck (L3512) and `inRun`
  (L3504) treat `'cache'` like `'levelup'`.
- Mid timing (bot, 1.0x): caches at about 3.5, 5, 8, 9.5, 12 and 14 min, which is one every 1.5-3 min from sector
  2 on.
- Elite mini-caches are **out of scope**: the roadmap lists them as "later". The `src` field reserves `'E'`.

**The roll** (`rollCache(src)`):

```
elig  = MODULES not held and (m.req ? m.req(p) : true)
evos  = EVO keys with recipeMet(p, k) && !getW(p,k).evolved          // 2.3
offer = shuffle(evos).slice(0, src==='P' ? 1 : 2) → {kind:'evolve', key}
while offer.length < 3:
   rar  = weighted(RAR_W[src]);  m = random elig of rar not offered
          (fallback: any elig not offered; if none: {kind:'charge'} Supply Cache)
floor: if src in {S,U} and no offer is an evolve or has rank ≥ FLOOR[src]:
          replace the LAST module offer with a random elig of rank ≥ FLOOR[src] (skip if none)
RAR_W = { S:{common:55, rare:33, epic:12}, P:{common:70, rare:25, epic:5}, U:{common:30, rare:45, epic:25} }
FLOOR = { S:'rare', U:'epic', P:null }      // an evolution counts as epic
```

Without the floor, a sector cache would show three commons 16.6% of the time (0.55³). "Never three duds" holds
because ineligible modules (the `req` column) are never rolled.

**Declining a cache.** Under the cards, a **Salvage** button pays `round(60 × lootMult(w) × coinMult × COIN_YIELD)`
coins, about 90 at w20 on a mid save. The charges are granted either way.

### 2.2 The module pool (16)

Modules are run-only items, distinct from level-up cards:
- they are unique, so a held module never rolls again;
- there is no slot cap, and an expedition yields about 7;
- `p.mods = []` holds the module keys;
- every effect is applied once, when the module is picked, unless the table says otherwise;
- tags show as chips on the card.

| key | name | rar | tags | effect | trade-off | req (eligibility) |
|---|---|---|---|---|---|---|
| `salvage` | Salvage Rig | common | CHARGE | +1 Banish, +1 Lock, +1 Reroll | – | – |
| `plating` | Hull Plating | common | GUARD | +40 max HP, heal 40 | move ×0.95 | – |
| `tractor` | Tractor Array | common | LOOT | pickup range ×1.5, coins ×1.10 (`coinMult`) | – | – |
| `lens` | Targeting Lens | common | CRIT | +8% crit chance | – | – |
| `dampers` | Inertial Dampers | common | TEMPO | move ×1.10, +0.6 HP/s | – | – |
| `capacitor` | Flux Capacitor | common | TEMPO | +10% fire rate (`fireRateMult += 0.10`) | – | – |
| `glass` | Glass Reactor | rare | POWER RISK | `damageMult ×1.30` | max HP and HP ×0.75 | – |
| `feed` | Twin Feed | rare | GUN | +1 projectile for the guns (`projBonus += 1`, beyond the Multishot cap) | `fireRateMult −= 0.08` | owns blaster, spread or missile |
| `lattice` | Shock Lattice | rare | AREA | `p.areaMult += 0.20`: Nova radius, Orbs ring radius and explosion radii (B reads it, 9.3) | – | owns nova or orbit |
| `optics` | Hunter Optics | rare | CRIT | `critMult += 0.40` | crit chance −3% | `p.crit ≥ 0.10` |
| `adrenal` | Adrenal Loop | rare | TEMPO RISK | `fireRateMult += 0.20` | max HP and HP ×0.85 | – |
| `bounty` | Bounty Uplink | rare | LOOT CHARGE | +1 Reroll. Elites and bosses drop ×1.5 coin pickups (`coinN`, in `killEnemy`) | – | – |
| `twincore` | Twin Core | epic | POWER RISK | `damageMult ×1.40` | weapon slots 6 → 5 (`p.slotCap = 5`) | holds ≤5 weapons |
| `resonance` | Resonance Core | epic | SYNERGY | `damageMult += 0.08` per weapon held, and +0.08 for each later new weapon (in `applyCardEffect` wnew) | – | holds ≥3 weapons |
| `phoenix` | Phoenix Matrix | epic | GUARD | once per run, a lethal hit leaves the ship at 30% HP with 2 s invulnerability (hook in `hurtPlayer` before `gameOver()`, `p.phoenixUsed`). The icon greys out after use | – | – |
| `chain` | Chain Reactor | epic | AREA | a kill by any source deals 15% of the victim's max HP to enemies within 70 px. Explosion kills do not chain, at most 12 explosions per second, damage source `'module'` | – | – |

```js
const MODULES = { salvage:{ key:'salvage', rar:'common', icon:'gear', title:'Salvage Rig', tags:['CHARGE'],
                   desc:'+1 Banish, +1 Lock, +1 Reroll', apply:p=>grantCharges({banish:1,lock:1,reroll:1}) }, /* … */ };
const RAR_RANK = { common:0, rare:1, epic:2 };
```

**Icons** (all exist in icons.js): salvage `gear`, plating `shield`, tractor `magnet`, lens `target`, dampers
`boot`, capacitor `clock`, glass `shard`, feed `plus`, lattice `nova`, optics `starburst`, adrenal `heartplus`,
bounty `coins`, twincore `power`, resonance `swirl`, phoenix `fire`, chain `comet`.

**New fields on the player** (A initialises them in `newPlayer()`): `mods:[]`, `areaMult:1`, `slotCap:6`,
`phoenixUsed:false`. `rollCards()` uses `p.weapons.length < (p.slotCap || 6)` instead of `< 6`.

### 2.3 Evolutions: cache-only, harder recipes, codex hints

- **Remove** the evolve entry from `rollCards()` (L2237-2239) and the catalyst toast (L2326-2329).
- Evolutions appear **only** as cache options when the recipe is met at the moment the cache rolls.
- `applyCardEffect({kind:'evolve'})` is unchanged, and so is mastery recording (`save.mastery.evolved`).
- `WEAPONS[k].evolve.stat` stays for compatibility. `EVO_RECIPES` is the source of truth.

| weapon → evolution | recipe (the weapon at L7, plus) | codex clue (shown while undiscovered) |
|---|---|---|
| Plasma Blaster → Astral Railstorm | Multishot ≥3 **and own Rail Beam** | "A storm of bolts wants many barrels, and a rail to ride." |
| Scatter Cannon → Supernova Burst | Amplify ≥4 | "Enough raw force turns pellets into suns." |
| Homing Swarm → Dragonfire Swarm | Rapid Fire ≥4 | "Feed the swarm faster and it learns to breathe fire." |
| Aegis Orbs → Halo of Ruin | Thrusters ≥3 **and own Aegis Shield** | "Two aegis systems, flown fast, become a halo." |
| Nova Pulse → Solar Flare | Reinforce ≥4 | "A sturdier hull lets the pulse burn hotter." |
| Rail Beam → Prism Array | Targeting Array ≥3 | "Look farther, and the beam splits into a prism." |
| Aegis Shield → Riposte Field | Nanobots ≥3 | "A barrier that heals itself learns to strike back." |

```js
const EVO_RECIPES = { blaster:{ stat:'proj', n:3, partner:'laser', clue:'…' }, spread:{ stat:'dmg', n:4, clue:'…' }, /* … */ };
function recipeMet(p, k) { const r = EVO_RECIPES[k], w = getW(p, k);
  return !!(r && w && !w.evolved && w.level >= WEAPONS[k].max && (p.statLvl[r.stat]||0) >= r.n && (!r.partner || getW(p, r.partner))); }
```

The two partner recipes (VS-union style) are on the Blaster, which dominates, and on Orbs, which pairs with its
namesake.

**In-run feedback.**
- When a recipe first becomes met, show the toast `★ <Weapon> can evolve. Open a cache.` It names the weapon, not
  the catalyst.
- A wlvl card that maxes a weapon shows the tag `MAX LEVEL · EVOLVES WITH <stat>` if the evolution is discovered,
  and `MAX LEVEL · EVOLUTION ???` otherwise.

**Codex** (Upgrades screen): add `<div id="evoCodex" class="shop-list">` after `#weaponCodex` (index.html L188),
rendered by `renderEvoCodex()` from the `metaBtn` handler (L4107). One row per weapon, with three tiers:

| tier | condition | shows |
|---|---|---|
| 0 | never maxed this weapon | weapon icon, the evolution as a **silhouette** (`.evo-sil` = icon with `filter:brightness(0)`, opacity .55), the name `???`, the clue |
| 1 | `save.codex.maxed` includes the weapon | as tier 0, plus the catalyst **stat icon** (no count, no partner) |
| 2 | `save.mastery.evolved` includes the weapon | evolution name, description and full recipe |

Below the rows, add two counters: `Modules found x/16` (icons, undiscovered as silhouettes) and `Forks tried x/6`.

### 2.4 Rarity is now meaningful on modules only

- Level-up cards **lose rarity**. `renderCards()` stops setting `data-rar` for max-level or last-stack cards and
  sets `data-kind` instead: `new` (wnew), `ult` (ultimate wnew), `fork`, `amp` (an amplifier or Lethal Focus),
  `locked`.
- Cache cards carry a real `data-rar="common|rare|epic"` with the existing `--r-common / --r-rare / --r-epic`
  colours, a rarity label in `.lvl`, and the tag chips. Evolutions use `data-kind="evolve"` (the existing mythic
  pink).
- Rarity is backed by the weights, the floor and power tiers.

---

## 3. Forks, amplifiers and the crit card (2.3, Builder B)

### 3.1 Forks (at weapon level 4)

`FORK_LEVEL = 4`.
- When Nova Pulse, Aegis Orbs or Rail Beam reaches L4 and `!w.fork`, the player chooses 1 of 2 behaviours.
- The choice is permanent for the run, composes with the evolution, and is stored on `w.fork` (the fork `id`).
- Unless a line says otherwise, every multiplier stacks multiplicatively with the level, `damageMult`, the
  amplifier and the evolution.

| weapon | fork `id` | name | tags | exact mechanics | expected effect |
|---|---|---|---|---|---|
| nova | `overpressure` | Overpressure | AREA | radius ×1.25, damage ×1.45, cooldown ×1.40, weapon `kb` ×1.5. Thicker ring, colour `#ff7a3d` | crowd ×1.62, single ×1.04 |
| nova | `sunder` | Sunder Pulse | SUPPORT BOSS | enemies hit get `e.sunderT = 2.0` s: **+20% damage taken from every source** (in `dealDamage`, multiplicative with frozen +50%) and move ×0.75 (non-boss only). Violet tint while sundered | self ×1.2. Every other weapon +20% inside the pulse and on the boss |
| orbit | `bulwark` | Bulwark Ring | GUARD | orbs delete enemy bullets they touch (each orb blocks 1 bullet per 0.5 s: `o.blockCD`), orb damage ×1.25, spin ×0.85 | crowd ×1.25, plus bullet defence |
| orbit | `twin` | Twin Orbit | AREA | +1 orb. Even-index orbs ride the normal ring. Odd-index orbs ride an outer ring at radius ×1.8, counter-rotating at 0.8× spin. Same damage, shared `e.orbCD` | crowd ×1.5 (twice the swept band, half the passes per ring) |
| laser | `lance` | Piercing Lance | AREA BEAM | beam width (`16+3·lvl`) ×1.6, damage ×1.30, cooldown ×1.25 | crowd ×1.51, single ×1.04 |
| laser | `chain` | Chain Arc | BOSS | the beam stops at the nearest target (no line pierce), dealing ×1.6 damage. It then arcs to up to **6** more enemies, each the nearest not-yet-hit enemy within 160 px of the last, at **70%** of that damage. Cooldown ×0.80. With Prism Array: 3 primaries × 3 arcs. Draw with the Tempest chain visuals | crowd ×0.7, single **×2.0** |

**Composition with evolutions.** Solar Flare's 7th pulse and burn apply on top of either Nova fork. Halo of Ruin's
breathing radius drives both Twin Orbit rings, with the outer ring at 1.8× the current radius. Prism Array's 3
targets each get the Lance width, or the Chain Arc rule above.

**Offering forks** (B data, A flow):
- `phase2ForkOffers(p)` returns the 2 fork cards for the **first** weapon with `level ≥ 4 && !fork`, or `[]`.
- A calls it after every `applyCard` (and after a Skip). When it is non-empty, A opens the level-up overlay in
  **fork mode** (9.2) before the next queued level-up.
- A fork pick does **not** consume a pending level.
- A fork cannot be banished, skipped, locked or rerolled.

### 3.2 Amplifiers and the crit card (new stat cards)

| key | title | icon | effect per stack | max | req | weight |
|---|---|---|---|---|---|---|
| `ampNova` | Pulse Capacitor | `nova` | +8% Nova Pulse damage | 5 | owns nova | 3 |
| `ampOrbit` | Orb Lattice | `orbit` | +8% orb damage. +1 orb at 2 and 4 stacks | 5 | owns orbit | 3 |
| `ampLaser` | Rail Coil | `beam` | +12% Rail Beam damage, +2 px beam width | 5 | owns laser | 3 |
| `critdmg` | Lethal Focus | `starburst` | `critMult += 0.35`. **Downside: non-crit hits −5% per stack** (in `rollDamage`) | 4 | `p.crit ≥ 0.15` (Specter starts there; others need 2 Precision) | 2 |

- The amplifier `apply` functions are no-ops. A's `applyCardEffect` already increments `p.statLvl[key]`, and B's
  weapon code reads `p.statLvl.ampNova` and so on.
- Lethal Focus pays off only with crit investment. At c = 0.15 and 4 stacks the average hit is ×1.03. At c = 0.5
  it is ×1.39.

**Gun changes (A, in the card pool):**
- The Multishot description becomes `+1 projectile (Blaster, Scatter, Swarm)`.
- Overcharge is gated by **any** gun at L7 instead of only the Blaster. Its numbers (+0.3, ×2.5 cap) are
  unchanged.

### 3.3 Expected DPS at equal investment

**Bench setup** (section 8.3, real game code): weapon L7, unevolved, `fireRateMult` 1.5, crit 0.
- Reference: the **Blaster with Multishot 5 and Overcharge 5** (10 picks), at `damageMult` 2.0.
- Each non-gun weapon gets its **amplifier ×5 and Amplify ×5** (10 picks), which raises `damageMult` to 2.9, plus
  its fork.
- "Crowd" is a uniform field of immortal frozen grunts, 1 per 5,000 px² within 450 px. "Single" is one grunt at
  150 px ahead.
- All numbers are with the pierce fix.

| build | crowd DPS | vs Blaster | single DPS | vs Blaster |
|---|---|---|---|---|
| **Blaster** L7 + MS5 + OC5 (measured) | **10,379** | 1.00 | **1,270** | 1.00 |
| Nova L7, base (measured) | 3,515 | 0.34 | 130 | 0.10 |
| Nova + Pulse Capacitor 5 + Amplify 5 (×1.40 × 1.45) | 7,135 | 0.69 | 264 | 0.21 |
| … + Overpressure (×1.62 / ×1.04) | 11,560 | **1.11** | 275 | 0.22 |
| … + Sunder Pulse (×1.2, plus 20% team amplification) | 8,560 | **0.82** (+team) | 317 | 0.25 (+20% on every weapon) |
| Orbs L7, base (measured) | 3,694 | 0.36 | 328 | 0.26 |
| Orbs + Orb Lattice 5 + Amplify 5 (×1.40 × 1.45) | 7,500 | 0.72 | 666 | 0.52 |
| … + Bulwark Ring (×1.25) | 9,375 | **0.90** (+defence) | 833 | 0.66 |
| … + Twin Orbit (×1.5 crowd) | 11,250 | **1.08** | 666 | 0.52 |
| Rail L7, base (measured) | 2,909 | 0.28 | 291 | 0.23 |
| Rail + Rail Coil 5 + Amplify 5 (×1.60 dmg × 1.2 width × 1.45) | 8,100 | 0.78 | 675 | 0.53 |
| … + Piercing Lance (×1.51 / ×1.04) | 12,230 | **1.18** | 702 | 0.55 |
| … + Chain Arc (×0.7 / ×2.0) | 5,670 | 0.55 | 1,350 | **1.06** |

Unamplified, for reference: the Blaster base at L7 does 2,693 crowd and 381 single. Scatter does 462 / 100 and
Swarm 792 / 373. Evolved and unamplified: Blaster 6,329 crowd, Nova 11,962, Orbs 16,481, Rail 12,567.

**Rule:** every fork is within ±25% of the Blaster in its own specialty (crowd, or single target for Chain Arc).
The secondary forks trade 10-18% of crowd DPS for defence or team-wide amplification. B confirms with
`dpsbench.js` (8.3). If a measured value leaves the band, tune **only** that fork's damage multiplier.

---

## 4. UI (Builder A)

### 4.1 The level-up screen at 360×640

```html
<div id="levelup" class="screen overlay hidden">
  <p class="eyebrow">Systems upgrade</p><h2 id="luTitle">LEVEL UP!</h2><p class="sub" id="luSub">Choose your power</p>
  <div id="cards" class="cards"></div>
  <div id="luActions" class="lu-actions">
    <button id="banishBtn" class="lu-act" data-act="banish"><span class="i" data-ico="ban" data-size="18"></span><b>Banish</b><em id="banishN">1</em></button>
    <button id="lockBtn"   class="lu-act" data-act="lock"><span class="i" data-ico="lock" data-size="18"></span><b>Lock</b><em id="lockN">1</em></button>
    <button id="skipBtn"   class="lu-act" data-act="skip"><span class="i" data-ico="fastforward" data-size="18"></span><b>Skip</b><em id="skipN">1</em></button>
    <button id="rerollBtn" class="lu-act" data-act="reroll"><span class="i" data-ico="refresh" data-size="18"></span><b>Reroll</b><em id="rerollCostVal">1 ⚡</em></button>
  </div>
  <p id="luHint" class="lu-hint"></p>
</div>
```

- `.lu-actions`: a 4-column grid, `gap:8px`, `width:min(440px,100%)`. Each `.lu-act` is at least 52 px tall and
  about 76 px wide at 360 px (16 px gutters): icon, label and a count chip stacked vertically, all one-thumb
  reachable at the bottom of the overlay.
- Empty charges: `disabled`, opacity .4, count `0`.
- The Reroll chip shows `1 ⚡` (charge) or `22 🪙` (coins, using `ico('coin')`).
- Modes: `.lu-act.on` gets a glowing outline, `#luHint` shows the instruction, and the cards get
  `.card.pick-banish` (red dashed outline with a ban glyph corner) or `.card.pick-lock` (cyan outline with a lock
  glyph). The locked card in the next level-up gets `data-kind="locked"` and the chip `LOCKED`.
- Vertical budget at 640 px: title block about 70, cards 3 × ~92 + gaps = 296, actions 52, hint 16, gaps about
  48, so roughly **480 px**. Under `@media (max-height:700px)`, hide `.eyebrow` and shrink `h2` to 26 px.
- **Fork mode** (`G.pickMode = 'fork'`): `#luTitle` reads `FORK`, `#luSub` reads `<Weapon> reached Lv 4. Choose
  how it fights.` Two `data-kind="fork"` cards, each with a fork glyph and the chip `FORK · 1 OF 2`. `#luActions`
  is hidden.
- Add a new `ban` icon to icons.js (a circle with a slash).

### 4.2 The cache screen

```html
<div id="cache" class="screen overlay hidden">
  <p class="eyebrow" id="cacheSrc">Sector cache</p>
  <h2 class="cache-h"><span class="i" data-ico="chest" data-size="30"></span> CACHE</h2>
  <p id="cacheFloor" class="cache-floor">★ RARE+ GUARANTEED</p>
  <div id="cacheCards" class="cards cache-cards"></div>
  <p id="cacheBonus" class="cache-bonus">+1 Banish · +1 Lock · +1 Skip · +1 Reroll</p>
  <button id="cacheSalvage" class="btn small ghost">Salvage for <b id="cacheSalvageVal">0</b> coins</button>
</div>
```

- It reuses the `.card` look.
- The CACHE treatment: a gold frame on the overlay panel, the chest icon in the title, and the floor badge as a
  pill (`★ RARE+ GUARANTEED` for S, `★ EPIC GUARANTEED` for U, hidden for P).
- `#cacheSrc` reads `Sector cache` / `Supply pod` / `Finale cache`.
- Cards flip in face-down to face-up with a 0.25 s stagger, show the rarity label in `.lvl`, and show tag chips
  (`.tag-chip`).
- Evolution cards show `⤴ EVOLVE`.
- The pause screen gets a **Modules** row (icons with names, Phoenix greyed out once used) and the four charge
  counts.

---

## 5. Save, run log and NOVA API (Builder A)

### 5.1 Save

```js
// DEFAULT_SAVE addition
codex: { mods:[], forks:[], maxed:[] },    // module keys taken, 'nova.sunder' fork ids taken, weapon keys ever maxed
// load(): codex: { mods: arr(s.codex&&s.codex.mods), forks: arr(...), maxed: arr(...) }  with Array.isArray guards
```

- Evolution discovery stays in `save.mastery.evolved`.
- `save.autoFiller` is retired and ignored.
- No `saveVer` bump is needed.
- Fixture test: a save without `codex` and with `autoFiller:1` loads without errors.

### 5.2 The run log (record `v: 2`)

| field | content |
|---|---|
| `lu` | `[level, offered, taken, rerolls, t, acts]`. `t` = `round(G.time)`. `taken` = index, id or `'skip'`. `acts` is a string of actions in this level-up: `B` banish, `L` lock, `S` skip, `R` charge reroll, `C` coin reroll (for example `'BC'`) |
| `ch` | `{ b, l, s, rc, rcoin, coinsSpent }`: run totals |
| `ban` | banished card ids |
| `cache` | `[[wave, src, offeredIds, taken (index or 'salvage'), t]]`, ids `md.glass` / `ev.blaster` / `ch` |
| `fork` | `[[wkey, forkId, wave, t]]` |
| `mods` | module keys held at the end |
| `kill`, `dmg` | `G.killBy` / `G.dmgBy` rounded to integers (B fills them in, 6.2) |
| `dec`, `gapMax`, `gapMed` | count of real decisions and the max / median gap in seconds, computed in `rlFinish` (section 8.1) |

- `CARD_ABBR` gains `fork:'fk'`, `module:'md'`, `charge:'ch'`.
- `cardId` for a fork returns `fk.<key>.<fork>`.
- Update the `fields` legend in `runLogJson()`.

### 5.3 The `NOVA.p2` API (A, a separate assignment in A's region; the bot depends on it)

```js
NOVA.p2 = {
  state:   () => ({ mode: G.pickMode || 'level', charges: { ...G.charges }, locked: G.locked && cardId(G.locked),
                    banished: [...G.banished], mods: [...(G.player ? G.player.mods : [])],
                    cache: G.state === 'cache' ? { src: G.cacheSrc, cards: G.cacheCards } : null,
                    rerollCost: G.charges.reroll > 0 ? 0 : rerollCoinCost() }),
  banish:  (i) => bool,  lock: (i) => bool,  skip: () => bool,  reroll: () => bool,   // act on G.pendingCards[i]
  pickCache: (i) => bool,                     // i = -1 → Salvage
  openCache: (src) => void,                   // debug / screenshots
  grantCharges: (obj) => void,
  recipeMet, MODULES, EVO_RECIPES, CHARGE_START,
};
```

---

## 6. Weapon-side work (Builder B)

### 6.1 Pierce fix

In the bullet loop (L1646):

```js
if (b.hitSet && b.hitSet.has(e)) continue; (b.hitSet || (b.hitSet = new Set())).add(e);
```

Put it before `dealDamage`. Each bullet then hits an enemy at most once, independent of the frame rate. Verify:
`dpsbench.js` gives the same Blaster numbers at dt 1/60 and 1/120 (±3%).

### 6.2 Damage attribution (feeds the kill-share exit test)

- `let DSRC = null; function setDmgSrc(k) { DSRC = k; }`
- `fireWeapon` sets `DSRC = w.key` (ultimates included).
- `fireBullet` stores `src: DSRC` on the bullet, and the collision sets `DSRC = b.src` around `dealDamage`
  (splash included).
- `updateOrbs` uses `'orbit'`, `updateShield` and `shieldArc` use `'shield'`, burn ticks use `'nova'`, and A's
  Chain Reactor uses `'module'`.
- Reset `DSRC = null` after each use.
- `dealDamage` adds `min(hpBefore, dmg)` to `G.dmgBy[DSRC || 'other']`, and on a kill adds 1 to
  `G.killBy[...]` (when `!e.dead`).
- `startRun` resets both to `{}`.
- Ultimate hazards (meteor, singularity, ...) count as `'other'` unless B threads `src` through `G.hazards`
  (optional).

A working prototype of 6.1 and 6.2 is described in section 8.3. It changed nothing else.

### 6.3 Fork and amplifier code

- Implement section 3.1 in `fireWeapon` (`nova`, `laser`) and `updateOrbs`.
- Implement Sunder in `dealDamage` and in enemy movement.
- Implement Lethal Focus in `rollDamage`.
- Read `p.statLvl.ampNova / ampOrbit / ampLaser`, and read `(p.areaMult || 1)` for:
  - the Nova radius;
  - the Orbs ring radius (both rings);
  - the Scatter evo `blast` 70 and the Swarm evo `blast` 90.

---

## 7. Card object shape (the contract)

**Current pool entries** (`rollCards` L2231): `{ kind, key?, weight }`, where `kind` is one of `wlvl`, `evolve`,
`wnew`, `stat`, `overcharge`, `heal`, `coins`.
- `renderCards()` derives icon, title, desc and tag from `kind` and `key`.
- `applyCard(c)` → `rlCard(c)` + `applyCardEffect(c)` + resolves the queue.
- `cardId(c)` → log id.

**STAT_UPS entries:** `{ key, icon, title, desc, apply(p), max }`.

**Phase 2 additions:**

```js
// generic display rule (A, renderCards): if c.title is set, use c.icon / c.title / c.desc / c.tag / c.tags verbatim.
{ kind:'fork',   key:'nova', fork:'sunder', icon:'nova', title:'Sunder Pulse', desc:'…', tag:'FORK · 1 OF 2',
  tags:['SUPPORT','BOSS'], weight:0 }                                   // built by B's phase2ForkOffers
{ kind:'module', key:'glass', rar:'rare', icon:'shard', title:'Glass Reactor', desc:'…', tags:['POWER','RISK'] }   // A
{ kind:'charge', icon:'chest', title:'Supply Cache', desc:'+1 Reroll, +1 Banish', tag:'SUPPLY' }                  // A
// STAT_UPS-shaped amplifier (B's phase2AmpCards), optional new fields honoured by A's rollCards:
{ key:'ampNova', icon:'nova', title:'Pulse Capacitor', desc:'+8% Nova Pulse damage', apply:p=>{}, max:5,
  req:p=>!!getW(p,'nova'), weight:3, tags:['AREA'], amp:'nova' }
```

`rollCards` stat loop: `if ((p.statLvl[s.key]||0) < s.max && (!s.req || s.req(p)) && !G.banished.has('st.'+s.key))
pool.push({ kind:'stat', key:s.key, weight: s.weight || 2 })`. `renderCards` sets `data-kind="amp"` when `s.amp`
or `s.key === 'critdmg'`.

---

## 8. Exit tests and how to measure them

### 8.1 "A cache or a real decision at least every ~90 s through wave 40"

A **real decision** is any of:
1. a cache screen;
2. a fork screen;
3. a level-up where the player used a charge (`acts` not empty);
4. a level-up offering ≥2 non-filler cards from ≥2 different categories. The categories are new weapon, weapon
   level, stat, amplifier (amp or Lethal Focus) and Overcharge.

Three stat cards, or three level-ups of the same weapon, do not count.

**Gap.** Game time between consecutive real decisions, counted from t = 0 to the moment the w40 ultimate spawns.
The finale fight is excluded, because its reward is the result screen or the finale cache.

**Pass:**
- **max gap ≤ 90 s in ≥80% of runs that reach w40**;
- median gap ≤ 45 s;
- the bot sweep is 5 ships × 8 seeds, mid profile, `--dt 0.0166667`;
- source: `rec.gapMax` / `rec.gapMed`, plus `analyze.js --p2`.

### 8.2 "No weapon family dominates kill share"

Same sweep, from `rec.kill`:
- **(a)** no single weapon has > **40%** of the pooled kills by weapons (`other` and `module` excluded);
- **(b)** *share when owned* (the mean, over runs where the weapon ended at L ≥ 4, of its share of that run's
  weapon kills) for **each** of nova, orbit and laser is ≥ **0.6 ×** the higher of blaster and missile.

Today (fixed build, dt 1/180): (a) passes at 35.8%; (b) fails with nova 0.40, orbit 0.28, laser 0.78. Scatter and
Aegis Shield are reported but not gated (open issue).

The bench check (B) is section 3.3 rule ±25%.

### 8.3 Tools (Builder B owns `tools/bot/*`)

**`tools/bot/dpsbench.js`** (new). It ports the designer's bench:
1. Load `index.html`, click `#playBtn`, then replace `G.player.weapons` with `[{key, level:7, evolved, fork}]`.
2. Set `damageMult`, `fireRateMult` 1.5, crit 0, `invuln`, and the statLvl amps.
3. Spawn frozen grunts with `spawnEnemy(25,'grunt')`, `spd=0`, `hp=1e12`, `mass=1e9`.
4. Delete director spawns each tick, hold `G.waveT = 0`, step 20 s at 1/120, and report `Σ(maxHp−hp)/20`.

Scenarios: `crowd` (uniform, 1/5,000 px², r 450, seeded) and `single` (one grunt at 150 px). The output is the
section 3.3 table with a ±25% verdict.

**`bot-inpage.js`** policy, coded against `NOVA.p2`:

| situation | heuristic |
|---|---|
| Banish | if `banish > 0` and the lowest-scored offer scores < 15 and is banishable: banish it, then re-score. Typical targets: knockback, magnet, shield as a new weapon, spread when holding ≥4 weapons |
| Lock | if `lock > 0`, nothing is locked, and the 2nd-best offer scores ≥ 50 and differs in kind or key from the best: lock it |
| Skip | if `skip > 0` and the best offer scores < 12: skip |
| Reroll | if the best offer scores < 20: use a charge, else coins when the cost is ≤ 8% of `runCoins`, at most 2 per level-up |
| Fork | `scoreCard('fork') = 90`. Choose index `seed % 2`, so a sweep exercises both forks equally |
| Amplifier | `ampNova` / `ampOrbit` / `ampLaser` score 46 (+6 if the weapon is at L ≥ 4). `critdmg` scores 38 if `p.crit ≥ 0.3`, else 8 |
| Cache (`G.state === 'cache'`) | evolution 100. Otherwise module priority `twincore 70` (only if weapons ≥ 5), `resonance 66`, `phoenix 64`, `chain 62`, `glass 60` (only if maxHp > 300), `lattice 58`, `feed 56`, `optics 50`, `adrenal 50`, `capacitor 48`, `bounty 40`, `salvage 38`, `lens 36`, `plating 34`, `dampers 32`, `tractor 20`, plus 10 when a tag matches an owned weapon's family (GUN / AREA / BEAM / CRIT). Salvage the cache if the best option is < 15 |

**Other bot files:**
- **`bot.js`**: add a `p2` block to the result: `NOVA.p2.state()`, the last run-log record (`NOVA.runLog().slice(-1)[0]`)
  and `G.killBy` / `G.dmgBy`. Add `--ships a,b,c` to `batch.js`.
- **`analyze.js --p2`**: gap stats (8.1), the kill-share tables (8.2), the share of runs with ≥1 Banish / Lock /
  Skip, fork pick counts, the cache count per run and the clear rate.
- **`soak.js`**: handle `'cache'` by taking `pickCache(0)`, and fork mode by taking card 0.

### 8.4 "Banish and lock get used"

- **Bot sanity:** ≥90% of sweep runs log `ch.b ≥ 1` and `ch.l ≥ 1`.
- **Human (the real exit):** in exported run logs from 5 or more playtesters, ≥50% of runs that reach w20 use
  Banish and ≥40% use Lock. The source is `rec.ch`.

### 8.5 Regression

- `soak.js --waves 60` passes with 0 errors.
- An old-save fixture loads.
- `shot.js` phone and desktop show the level-up, the fork mode and the cache with no console errors and no
  horizontal scroll at 360×640.
- `NOVA.step` runs work.

---

## 9. Builder split and interfaces

### 9.1 Ownership (so the two branches merge cleanly)

| Builder A: flow, items, data | Builder B: weapons, numbers, tools |
|---|---|
| `game.js`: `rollCards`, `renderCards`, `applyCard` / `applyCardEffect`, `openLevelUp`, reroll / banish / lock / skip, fillers, `isFiller` | `game.js`: `fireWeapon` (nova / laser cases), `updateOrbs`, the bullet collision loop, `fireBullet`, `dealDamage`, `rollDamage`, enemy movement (Sunder), burn tick |
| cache objects, drop / pod / drift / draw, `rollCache`, the cache screen, `MODULES` and module hooks in `killEnemy` (boss branch, Chain Reactor, Bounty), `hurtPlayer` (Phoenix), `newPlayer` fields | `PHASE2_FORKS` table, `phase2ForkOffers`, `applyForkCard`, `phase2AmpCards`, `setDmgSrc`, `G.dmgBy` / `G.killBy` |
| `EVO_RECIPES`, `recipeMet`, the codex (`renderEvoCodex`), `applyWaveSkip`, `updateWaves` / `expBossWaveCleared` / `expContinue` hooks | `tools/bot/*` (policy, `p2` block, `analyze --p2`, `soak`, new `dpsbench.js`) |
| save defaults and `load()`, run log (`rlStart` / `rlCard` / `rlFinish` / `CARD_ABBR` / `cardId`), `NOVA.p2` | `NOVA.p2b = { FORKS: PHASE2_FORKS, dmgBy: () => G.dmgBy, killBy: () => G.killBy }` |
| `index.html` (`#levelup`, `#cache`, `#evoCodex`), `style.css`, `icons.js` (`ban`) | – |

New code goes in marked regions: `// ===== PHASE 2 · A =====` just before the Phase 1a block (L3799), and
`// ===== PHASE 2 · B =====` right after `shieldArc` (L1335-1346). Edits elsewhere are kept to the functions listed
above.

### 9.2 Calls between the builders (A always guards with `typeof`)

```js
// B provides (function declarations inside the IIFE):
phase2ForkOffers(p)  -> Array<forkCard>   // [] when no weapon is at L>=4 without a fork
applyForkCard(card)  -> void              // sets getW(G.player, card.key).fork = card.fork (+ FX); no UI, no queue
phase2AmpCards()     -> Array<statDef>    // the 4 STAT_UPS-shaped defs of 3.2
setDmgSrc(k)         -> void
// A uses them:
if (typeof phase2AmpCards === 'function') for (const d of phase2AmpCards()) if (!STAT_UPS.some(s => s.key === d.key)) STAT_UPS.push(d);   // once, at init
function maybeFork() { const f = typeof phase2ForkOffers === 'function' ? phase2ForkOffers(G.player) : [];
  if (f.length) { G.pickMode = 'fork'; G.pendingCards = f; renderCards(); show('levelup'); hide('hud'); G.state = 'levelup'; return true; } return false; }
// applyCard(c): kind 'fork' → applyForkCard(c); rlFork; record save.codex.forks; NO pendingLevels decrement.
// after every non-fork pick or skip: if (!maybeFork()) { pendingLevels>0 ? openLevelUp() : back to play }.
```

**Wave-skip auto-build** (A, `applyWaveSkip`):
- After each auto-pick, apply `phase2ForkOffers(p)[seededRandom 0|1]` if any.
- Then, for each skipped sector cache, `rollCache('S')` and take an evolution if one is offered, else the
  highest-rank module.
- Grant the charges of skipped caches and pods.
- Open no screens.

**B's fork card text** (title / desc, ≤ 90 characters for the phone layout):
- Overpressure: "Bigger, slower blasts: +25% radius, +45% damage, 40% longer cooldown."
- Sunder Pulse: "Hit enemies take +20% damage from everything and slow 25% for 2 s."
- Bulwark Ring: "Orbs block enemy shots they touch. +25% orb damage, slower spin."
- Twin Orbit: "+1 orb. Half your orbs ride a counter-spinning outer ring."
- Piercing Lance: "A 60% wider beam with +30% damage, 25% longer cooldown."
- Chain Arc: "Hits the nearest foe for +60% damage, then arcs to 6 more (70% each). 20% faster."

---

## 10. Integration and retune (whoever merges A and B)

1. Merge A and B, then run `soak.js` and the `shot.js` screens.
2. Run the 8.1 / 8.2 sweep at `--dt 0.0166667`.
3. The pierce fix took the mid clear rate from 7/20 to 0/20 before any Phase 2 power was added. Phase 2 adds
   amplifiers, forks and about 7 modules, but takes away easy evolutions.
4. Retune **only** with wave-pure `TUNE` constants (`hpEarly`, `hpLate`, `bossHp`) to the Phase 1a targets:
   - mid: reach the finale in most runs, clear 55-75%;
   - fresh: past w10 ≥70%;
   - strong: clear ≥90%;
   - expedition length 12-16 min.
5. Record the before and after numbers in `tools/bot/README.md` under "Phase 2 tuning".

---

## 11. Open questions for the owner

1. **The pierce fix is a big hidden nerf.** The live game at 60 Hz is harder than the Phase 1a bot numbers (dt
   1/180) suggested: bugged builds cleared 7/20 at 1/180 against 2/12 at 1/60. Should exit tests move to dt 1/60
   permanently?
2. **Charge counts** (4 / 4 / 4 / 7 per expedition) are first-pass. They need human run logs. Lock is the
   funnelling risk Dead Cells warns about.
3. **Scatter Cannon** stays the weakest weapon (3-7% kill share, no aim assist while kiting). Should it get a quick
   fix now, or wait for "forks for all 7 weapons"?
4. **Homing Swarm** has the top kill share when owned (36-45%). Watch it after the retune.
5. **The finale cache** only matters for Endless. An alternative is to bank a "salvage" coin value on Extract.
6. **Weapon mastery** ("evolve each weapon") becomes slower to complete with harder recipes. Should its gem
   rewards stay as they are?
7. **The Phase 3 coin shop** may sell charge ranks (coins only). Prices are to be set then.

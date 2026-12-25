# Phase 3.5 — Build identity

Status: design, 2026-12-13. Ships as **v2.2** before any Phase 4 work starts (Phase 4 then ships as 2.3 and 2.4).
Scope: four owner decisions on build identity, plus removing gems. The decisions are ultimates becoming
abilities, weapons bound to ships, every ship priced in coins, and per-run caps with a pause build view.
Companion: `phase4-breadth-and-cadence.md` builds on this spec and assumes all of it.
Code references are to `game.js` at 09cd227 (6,308 lines), `index.html` (387) and `tools/` at the same commit.

**Changed by release 3.5 (2026-12-25, owner):** the ultimates have two kinds, weapon and utility, and a run carries at most one of each. The third
slot (A2, 40,000 coins) is gone and was paid back. The UI calls them *ultimates* again. Sections 4 and 7 below keep the text of 2.2; what holds
now is in `docs/unlocks.md` and the README.

Contents
1. Summary · 2. Goals and non-goals · 3. Baseline · 4. Abilities · 5. Ship-bound weapons · 6. Ship prices in coins ·
7. Per-run caps (Hardpoints) · 8. Pause: build view and combination guide · 9. No premium currency ·
10. Migration · 11. `NOVA.p35` / `NOVA.p35b` · 12. Re-tuning and exit tests · 13. Tooling · 14. Build split ·
15. Risks · 16. ROADMAP text · 17. Owner confirmations · 18. Tuned values (and the 2026-12-20 follow-ups, 18.4) ·
19. Owner decision 2026-12-18: no coins sold · 20. Release fixes (review)

---

## 1. Summary

The update moves build identity from cards that come by luck to choices the player owns:

- **Abilities.** The 7 ultimates leave the level-up cards and become abilities. You equip them in Loadout,
  they fire on their own from wave 1, and you level them with coins (Lv 1-10). You start with 1 ability slot,
  and coins buy slots 2 and 3. Lifetime quests still unlock them, and the Phase 3 variants become ability
  variants.
- **Ship-bound weapons.** Each ship brings weapons into the level-up pool, for every ship. Vanguard brings
  Blaster, Nova Pulse and Aegis Shield. Each other ship brings its signature gun. Saves that existed before
  this update keep all 7 weapons.
- **Coin-priced ships.** Every ship costs coins: Specter 24,000 and Sovereign 60,000. No ship is sold for
  money.
- **Hardpoints.** Each run starts with 4 weapon slots and 4 passive slots. Coins raise each to 6. Modules stay
  outside the caps. When the caps are full, late hands get Overflow and Ability Tune cards.
- **Build view.** Pause gets a build view (weapons, passives, modules, abilities, slot usage) and a combination
  guide (evolution recipes with this run's progress, in the Phase 2 hint style).
- **No premium currency.** Gems are removed. Every gem reward becomes coins, through one formula tied to the
  player's own income. Gem prices become coins, or a few real-money items (simulated). Balances convert at
  1 gem = 120 coins, and gems spent on Specter or Sovereign are credited too. Players keep everything they
  bought. A one-time notice explains the change, and the old save is backed up.

## 2. Goals and non-goals

**Goals**
- G1. Every ship purchase adds breadth: a new weapon for every ship, a new evolution path and new combinations.
- G2. Abilities turn the quest unlocks into a lasting identity: chosen before a run, levelled across runs,
  and in a support role (kill-share gate in 12.3).
- G3. Caps make each run a set of choices. The pool keeps offering meaningful picks up to wave 40 (the
  decision-gap gate holds).
- G4. Players can always see their build and how to combine it, in pause, at 360×640.
- G5. There is no premium currency. Coins are the only currency, and real money buys passes, speed and
  ×2 Coins only.
- G6. Existing saves lose nothing: unlocks, variants, weapons, slots, ships, purchases and gem value all carry
  over. The migration is idempotent and makes a backup.

**Non-goals**
- No new weapons, ships or enemies. Those come in Phase 4.4.
- No change to expedition length, bosses (every 10th wave), the 40-wave finale, the Threat ladder or
  mutators.
- No server and no real billing. Purchases stay simulated (decision of 2026-12-13, Phase 4.1).
- No new random paid items. Crate Keys stay earn-only, and no rewarded ad pays keys (9.1).
- No change to clean runs (relics off, ×2 Coins off) beyond the text.

## 3. Baseline (what exists at 09cd227)

| Area | Today | Where |
|---|---|---|
| Ultimates | 7 `unique:true` entries in `WEAPONS` (tempest 4.5 s, meteor 6, singularity 9, cryo 7, chrono 11, annihilate 14, goldrush 18; max 5). Dealt as `wnew` cards once unlocked and from pilot Lv 12 (`ULT_MIN_LEVEL`), weight 4. Each takes a weapon slot. | `WEAPONS` L184-233, `ULT_MIN_LEVEL` L235, `cardPool` L2471-2493 |
| Ultimate firing | `updateWeapons`: cooldown `def.cd·max(0.5, 1−(lvl−1)·0.08)`, ignoring fire rate. `uniqueFire(w, def, p)` holds the per-key formulas and scales damage by `p.damageMult`. | L1220-1232, L1586-1634 |
| Ultimate unlocks | Each of the 7 `QUEST_FIELDS` trails ends in one (`f.weapon`). `claimQuest` pushes it to `save.unlockedWeapons` and logs `p3bLog('weapon', …)`. `showWeaponUnlock` says "ULTIMATE UNLOCKED! … from Lv 12". | L3320-3355, L3538-3552, L3555-3563 |
| Variants | `P3_VARIANTS` (7), `VARIANT_PRICE` 40,000. `buyVariant`/`setVariant`, `save.varSel`, `G.var` at run start. `p3bVariantFire(w, def, p)` is called first inside `uniqueFire`. | L5601-5650, L5651+ |
| Specials menu | Upgrades → "Special Weapons · unlock via Missions, variants for coins" (`#weaponCodex`), `renderSpecialWeapons` (B) replaces `renderWeaponCodex` | index.html L217, game.js L2730, L6041 |
| Ships | `SHIPS` L281: vanguard blaster free, reaper spread 800 coins, bastion orbit 2,500 coins, specter missile 800 `cur:'gems'`, sovereign laser 1,500 gems. Purchase is in `renderHangar` L2953-2984. | |
| Weapon pool | Every normal weapon is always in the pool. The slot cap is `p.slotCap` (6 in `newPlayer` L348). Reaper's rule sets 5. Twin Core −1 (min 3). Spare Hardpoint +1 (max 7). | L2477, L4977, L5005, L5516, L5520-5524 |
| Passives | No cap. `STAT_UPS` (12) + `phase2AmpCards` (ampNova, ampOrbit, ampLaser, critdmg) + `P3_CARDS` (overdrive, heavy, salvager, gated). Stacks in `p.statLvl`. Overcharge is its own card kind. | L238-251, L1431-1445, L5527-5533, L2491 |
| Hand fill | `rollCards`: weighted draw, then the early-weapon guarantee, then `FILLERS()` (Repair Kit, Supply Cache, Windfall) | L2501-2518 |
| Pause | `#pause`: "Run suspended / Paused", `#pauseP2` (charges + modules from `p2RenderPause` L4549), then Resume, Stats, Missions, Settings, End Run. Measured card: 328×471 px at 360×640 (top 85), 420×491 at 1280×800 | index.html L328-339 |
| Gems earned | `DEFAULT_SAVE.gems` 25; login days 2/4/6/7 (5/8/12/30); dailies 10-14 each; quest steps `max(6, 22−2i)`; mastery 12-60; first clear 100; ad 3×5/day; Supporter +150; gem packs | L26, L2997, L3357-3365, L3320, MASTERY_DEFS, L4648, L2925, L2819, L2811 |
| Gems spent | Specter 800, Sovereign 1,500, Fast Forward 540 / 1,620 (`P2W_DEFS.speedPlus`), ×2 Coins 100, gem revive `5 + 5·revives` (1 per run) | L288-290, L2798-2858, L2436-2445, L3252 |

Measured (Playwright, read-only, 360×640): the Upgrades screen scrolls 4,606 px (the specials list is 1,959 px).
Loadout scrolls 1,476 px and the Store 2,490 px. The level-up screen has `#luSub` ("Choose your power") under
the title, which can carry the slot line without a new element.

---

## 4. Abilities (3.5.1)

### 4.1 Rules

- The 7 ultimates are now **abilities**. They are never dealt as cards. `cardPool` skips every `unique` weapon,
  and `ULT_MIN_LEVEL` is deleted along with its three texts (4.6).
- Abilities sit in **ability slots** in Loadout. Equipped abilities join every run at their level, fire on
  their own cooldown from the first second, and take no weapon or passive slot.
- **Slots:** 1 for everyone. Slot 2 costs 6,000 coins and slot 3 costs 40,000 (Upgrades → Hardpoints, 7.2).
  The maximum is 3, as the coordinator proposed. A 4th slot would let abilities carry the run (kill-share
  gate in 12.3), and 3 fits the HUD tray at 360 px.
- **Levels 1-10, bought with coins.** A newly unlocked ability starts at Lv 1. Lv L → L+1 costs
  `floor(300 · 1.45^(L−1))`: 300, 435, 630, 914, 1,326, 1,922, 2,788, 4,042, 5,862. That is 18,219 per
  ability and 127,533 for all 7. Purchases of 5,000 coins or more arm on the first tap and confirm on the
  second, the Phase 3 pattern (`p3bArmTap`).
- **Unlocks are unchanged:** the last step of each lifetime quest trail. An ability unlocked while a slot is
  empty equips itself into the first empty slot, with the toast "<Name> equipped in slot N".
- **Pure runs** (meta off, `save.useMeta === false`) switch abilities off, like every coin upgrade (7.5).
  **Clean runs** keep them. Clean means relics off and ×2 Coins off, and abilities are coin upgrades.
- **Only one copy:** an ability can sit in one slot only. The picker shows which slot holds it.

### 4.2 Firing and scaling (support role)

An ability is a weapon-shaped object `{ key, level: fl, _cd, abil: L }`. The p35 tick passes it to the existing
`uniqueFire(w, def, p)`, so every formula and every variant (`p3bVariantFire`) works unchanged. Three
values change the ability's power:

- **Formula level** `fl(L) = 1 + (L−1)·(flMax−1)/9` drives radius, chain count and duration. L10 equals
  today's Lv 5 for the damage abilities.
- **Damage factor** `dmgK(L) = ABIL_DMG_K · (0.6 + 0.4·(L−1)/9)`, with `ABIL_DMG_K = 0.6` as the main
  tuning knob. It is applied by multiplying `p.damageMult` for the duration of the call
  (`try/finally` restores it). Hazards (meteor, black hole) store their damage at cast, so the swap is exact.
- **Cooldown** `cd(L) = cd0 + (cd10 − cd0)·(L−1)/9`. For abilities marked `fr`, it is divided by
  `min(1.4, 1 + 0.25·(p.fireRateMult − 1))`. This gives late-run scaling and closes the Phase 3 open note
  "ultimates lack late scaling". It never goes below 0.5 s.

| Ability | cd0 → cd10 | flMax | fr | Lv 1 | Lv 5 | Lv 10 |
|---|---|---|---|---|---|---|
| Tempest | 4.5 → 3.2 s | 5 | yes | 6 chains × 20.9·dm | 10 × 42.0·dm | 14 × 78.0·dm |
| Meteor Strike | 6 → 4.2 s | 5 | yes | r 172, 59.4·dm | r 211, 114·dm | r 260, 207·dm |
| Singularity | 9 → 6.3 s | 5 | yes | r 172, DoT 10.8·dm | r 211, 20.6·dm | r 260, 37.2·dm |
| Cryo Nova | 7 → 5.0 s | 4 | yes | r 206, freeze 1.95 s, 8.3·dm | r 241, 2.42 s, 15.1·dm | r 284, 3.0 s, 26.4·dm |
| Chrono Field | 12 → 9 s | 3 | no | slow 3.0 s (25% uptime) | 3.44 s (32%) | 4.0 s (44%) |
| Annihilation | 14 → 10 s | 5 | yes | on-screen 48.6·dm | 100·dm | 189·dm |
| Midas Protocol | 30 → 22 s | 1 | no | rush 7.5 s (25% uptime) | 7.5 s (28%) | 7.5 s (34%) |

`dm` is the run's `p.damageMult`. Midas does no damage. Its rush uptime caps its coin effect: band ≤ +30%
coins/min at Lv 10 (12.3), against +100% for today's Lv 5 ultimate. Chrono's uptime is capped at 44% for the
same reason. All `cd0`, `cd10`, `flMax` and `ABIL_DMG_K` values are tuning knobs (12.5). Damage is
attributed with `DSRC = key`, as today, so `rec.kill` and the analysis tools count abilities under their
own keys.

**Ability Tune** (run-only, 7.4): +25% damage and −8% cooldown per stack. Chrono gets +0.4 s slow per stack
and Midas +1.5 s rush. Max 3 stacks per ability. Tune cards are offered only once the regular pool is
exhausted (late hands).

### 4.3 Variants

- The 7 `P3_VARIANTS` become **ability variants**. The same ids, prices (40,000) and `save.varSel` toggles
  apply, and owners keep theirs. Today the toggle lives in the specials list. It moves to the ability's row
  in Upgrades → Abilities (4.7), with the same `.var-tgl` markup (on a full-width row of its own under the
  ability row since the release fixes, section 20).
- `p3bVariantFire` reads `w.level`, which is now the formula level `fl(L)`, so variant formulas keep their
  meaning ("2.5 s + 0.5 s per level" for Haste Field means per formula level). Since the release fixes
  (section 20) the Upgrades row prints each variant's live numbers at the ability's level instead
  (`p35VarDesc`, at ×1 damage like the standard line): e.g. Haste Field "for 3.0 s" at Lv 1 and "4.0 s" at
  Lv 10, Forked Tempest "3 chains · 53 damage each (×1.9)" at Lv 1 and "6 chains · 157" at Lv 10. Insight
  Rush's text changes: "…drops an extra **XP shard** worth the victim's XP instead of bonus gold."
- Buying a variant still needs the ability unlocked (`setVariant` L5615 check unchanged).

### 4.4 Equip rules at run start

`startRun` (L2355) calls `p3RunStart` (and through it `p3bRunStart`, which sets `G.var`) **before**
`G.player = newPlayer()`. So abilities are built in `newPlayer`, right after `p3ApplyPlayer(player)` (L350).
The hook `p35ApplyPlayer(player)` builds `player.abil` from `save.p35.abil.eq` (length = ability slots).
It skips nulls, locked keys and duplicates. It also skips everything when the run is pure, when it is a
weekly (Phase 4 fixed loadout) or when `NOVA.p35.off` is set by a test. The same hook sets the caps (7.6). Each entry is
`{ key, abil: L, level: fl(L), _cd: 1.0 + 0.6·i }`, so the first casts stagger at 1.0, 1.6 and 2.2 s.
The tick runs inside `updateWeapons` after the weapon loop, and never in the menu or on the level-up screen.

### 4.5 Pure, clean, ladder

| Run type | Abilities | Why |
|---|---|---|
| Normal (meta on) | equipped, at their levels | coin upgrade, like meta |
| ★ PURE (meta off) | off | pure = no permanent coin power (`p3PureState` unchanged; its text gains "abilities") |
| Clean (relics off, ×2 Coins off) | on | clean only removes paid boosts and crate relics (#15) |
| Threat ladder rungs, mutators | on | as meta |
| Weekly (Phase 4.3) | the week's lent ability at Lv 5 in 1 slot, the player's own abilities off | like-for-like codes |

The PURE row text in Loadout (`p3StatsExtras` L5414) becomes "Coin upgrades, abilities &amp; relics off…".
`#metaToggle`'s label (index.html L239) becomes: "Use coin upgrades, abilities &amp; relics — switch off for a
★ PURE run…" (the rest unchanged).

### 4.6 Unlock flow and texts that mention ultimates as cards

| Where | Today | New |
|---|---|---|
| `showWeaponUnlock` L3557-3561 | "ULTIMATE UNLOCKED!", rarity "Ultimate", "Now appears in your level-up choices from Lv 12." | Title "ABILITY UNLOCKED!", rarity "Ability", last line "Equip it in Loadout → Abilities. It fires on its own from the first wave." (If it auto-equipped: "Equipped in slot N. It fires on its own from the first wave.") |
| `renderWeaponCodex` L2739 / `renderSpecialWeapons` L6048 | "Appears in your level-up card choices from Lv ${ULT_MIN_LEVEL}." | Replaced by the Abilities list (4.7). Locked rows keep "Finish the <b>X</b> lifetime mission — …". |
| index.html L217 | "Special Weapons · unlock via Missions, variants for coins" | "Abilities · unlock via Missions, level up with coins" |
| index.html L272 (Lifetime pane) | "…ending in an ultimate weapon." | "…ending in an ability." |
| `QUEST_FIELDS` comment L3328 | "unlocks that track's ULTIMATE weapon" | comment only: "…unlocks that track's ability" |
| `renderCards` L2549 | `tag = d.unique ? '★ ULTIMATE' : 'NEW WEAPON'` | Unreachable. Keep it as dead-safe code. B may simplify it to `'NEW WEAPON'`. |
| Board feats (`FEATS` L5770-5895) | No feat names or texts mention ultimates (checked: the 22 `cond` strings). | No change. `t1_arsenal` "Hold 4 weapons at once" now needs a 4th weapon in the pool, so its Board row adds the hint "(a 4th weapon comes with your first new ship)". |
| Mastery (`MASTERY_DEFS`) | No ultimate texts. `ship_all` "Unlock all 5 ships" | Unchanged (ships are now coins). |
| Codex | `renderEvoCodex` lists the normal weapons only | Unchanged. Each row gains "Brings: <ship>" when its weapon is not in the pool (5.5). |
| Run log `lu` | ultimates could appear as `wn.tempest` | They no longer can. `rec.abil` records the loadout (10.4). |

"Ultimate" stays the name of the wave-40 **boss** ("ULTIMATE BOSS", "Endless … an Ultimate every 40 waves").
That is a different thing, and those strings are unchanged.

### 4.7 UI

**Loadout (`#stats`)** gains a section `#abilSection` right after Combat Stats (before Active Components):

```
360×640 — Loadout, Abilities section (2 of 3 slots bought, 3 abilities unlocked)
┌──────────────────────────────────────┐
│ ✦ Abilities · fire on their own      │  h3.shop-section
│ ┌──────────┐┌──────────┐┌──────────┐ │  3 tiles, 100×96 each, gap 8 (328 px row)
│ │ [meteor] ││ [chrono] ││   🔒     │ │
│ │ Meteor   ││ Chrono   ││ Slot 3   │ │
│ │ Lv 6     ││ Lv 3     ││ ⓒ 40,000 │ │
│ │ Shower ✓ ││          ││Hardpoints│ │
│ └──────────┘└──────────┘└──────────┘ │
│ Tap a slot to change it. Upgrades →  │  .toggle-note
│ Abilities levels them.               │
└──────────────────────────────────────┘
```
- An empty tile shows a dashed outline, "+" and "Empty · tap to equip". A locked tile shows the lock, "Slot N"
  and "ⓒ price · Hardpoints". Tapping it opens Upgrades over the Loadout, scrolled to that slot's own row
  (`#hp-a1` / `#hp-a2`, centred and flashed); Back and Escape return to the Loadout, redrawn (section 20).
- With no abilities unlocked, slot 1 reads: "Finish a lifetime mission (Slayer or Survivor) to unlock your
  first ability." and tapping opens Missions → Lifetime over the Loadout (Back returns to it).
- In a pure run setup (meta off), the tiles dim (`.off`) under the note "Off in ★ PURE runs." Mid-run (Pause
  → Stats), tiles are read-only and the existing `#loadoutLiveNote` covers them.

**Picker sheet `#abilPick`** (overlay, closes with Escape or Back through `closeTopSheet`):

```
360×640                                   1280×800: same sheet, max-width 480, centred
┌──────────────────────────────────────┐
│ Equip an ability · Slot 2            │
│ [tempest] Tempest  Lv 4     [Equip]  │  row 56 px
│ [meteor]  Meteor   Lv 6  Slot 1 [Move here]
│ [chrono]  Chrono   Lv 3  ✓ here [Remove]
│ [cryo]    Cryo Nova  🔒 Veteran trail │  locked: no button
│ …                                    │
│               [Back]                 │
└──────────────────────────────────────┘
```
"Move here" swaps the two slots, and "Remove" leaves the slot empty. Changes apply from the next run and
persist at once.

**Upgrades → Abilities** replaces the specials list in the same container `#weaponCodex`. Each row:

```
┌──────────────────────────────────────┐
│ [meteor] Meteor Strike  Lv 6/10      │
│ Calls a meteor onto the densest      │
│ swarm. Every 4.8 s · radius 228 ·    │
│ 0.49× your damage ×144               │  live numbers from 4.2 at L (dm omitted)
│ Variant · Meteor Shower: …           │
│ [Standard | Shower]      [Lv 7 · ⓒ 1,922]
└──────────────────────────────────────┘
```
A locked row keeps today's text and the quest line. A maxed row shows "MAX" in place of the button.

**HUD ability tray `#abilTray`**: 1-3 icons of 26 px in a row under the XP bar (inside `.hud-bars`), with a
conic cooldown sweep and `pointer-events:none`. It is hidden when no ability is equipped and drawn by the
p35 HUD tick at 10 Hz (no per-frame DOM writes).

### 4.8 Data

```
save.p35.abil = {
  eq: ['meteor', 'chrono', null],   // length 3 always; slots beyond 1 + save.p35.hp.a are ignored
  lv: { meteor: 6, chrono: 3 }      // only unlocked keys; missing = 1 once unlocked
}
```
`save.unlockedWeapons` keeps listing unlocked abilities (no rename, so every reader keeps working).
`isUnlocked('weapon', k)` keeps meaning "ability k unlocked".

### 4.9 game.js hooks (A)

| # | Site | Change |
|---|---|---|
| A1 | `cardPool` L2481 | `if (def.unique || (typeof p35InPool === 'function' && !p35InPool(k))) continue;` (also the ship-pool gate, 5.6) |
| A2 | `cardPool` L2482 | weight `def.unique ? 4 : 2` → `2` (dead branch removed) |
| A3 | `updateWeapons` L1232 (after the loop, before `updateOrbs(dt)`) | `if (typeof p35AbilityTick === 'function') p35AbilityTick(dt);` |
| A4 | `newPlayer` L350, after `p3ApplyPlayer(player);` | `if (typeof p35ApplyPlayer === 'function') p35ApplyPlayer(player);` (abilities here, caps from B through the same function, 7.6) |
| A5 | `showWeaponUnlock` L3557-3561 | the three texts in 4.6 (a one-line template each) |
| A6 | `renderSpecialWeapons` L6041 first line | `if (typeof p35RenderAbilities === 'function') { p35RenderAbilities(); return; }` |
| A7 | `claimQuest` L3548 (after the push) | `if (typeof p35OnAbilityUnlock === 'function') p35OnAbilityUnlock(f.weapon);` (auto-equip into an empty slot) |
| A8 | `ULT_MIN_LEVEL` L235 | delete the const and its comment. The only readers are L2481 (A1), L2739 and L6048 (replaced) and L3561 (A5). |
| A9 | `p3StatsExtras` L5414 | PURE row text (4.5) and `if (typeof p35LoadoutAbilities === 'function') p35LoadoutAbilities(live);` at the end |
| A10 | index.html | `#abilSection` (h3 + `#abilSlots`) after `#statGrid`; `#abilPick` overlay; `#abilTray` in `.hud-bars`; texts at L217, L239 and L272 |
| A11 | none | `#abilPick`'s Back button carries `data-close="abilPick"`, so `closeTopSheet` (L6213, generic over `.screen.overlay`) closes it first with no change |


---

## 5. Ship-bound weapons (3.5.2)

### 5.1 Rule

Owning a ship adds its weapons to the **level-up pool of every ship**, account-wide. A weapon outside the
pool is never dealt: not as a new-weapon card, not by the early-weapon guarantee (L2508) and not by the
wave-skip auto-build (`applyWaveSkip` L2634, which draws through `rollCards`). The ship you fly always starts
with its own signature weapon. To own every weapon, you buy every ship.

### 5.2 Mapping

| Ship | Price | Brings to the pool | Why |
|---|---|---|---|
| Vanguard | free | **Plasma Blaster, Nova Pulse, Aegis Shield** | A gun, a crowd pulse and a guard. Together they reach every Phase 2 system in the first session: the Nova fork at Lv 4, the Pulse Capacitor amplifier, Overcharge (from a maxed Blaster) and two evolutions with no partner, Solar Flare (Nova + Reinforce ×4) and Riposte Field (Shield + Nanobots ×3). |
| Reaper | 800 coins | Scatter Cannon | its signature shotgun |
| Bastion | 2,500 coins | Aegis Orbs | its signature. Halo of Ruin needs the Aegis Shield partner, which Vanguard already brings. |
| Specter | 24,000 coins | Homing Swarm | its signature |
| Sovereign | 60,000 coins | Rail Beam | its signature. It also unlocks Blaster's evolution (Astral Railstorm needs a Rail Beam partner, `EVO_RECIPES.blaster`) and the Rail Beam fork and amplifier. |
| Corsair (Phase 4.4) | 40,000 coins | Harpoon, Mine Layer | the drop-1 ship brings its own new weapons |

There are 7 normal weapons for 5 ships, and every ship must bring its own signature gun. That leaves the two
unassigned weapons (Nova Pulse, Aegis Shield) for Vanguard. A Vanguard pool of 4 would need another ship to
bring nothing, which breaks "buy every ship to own every weapon". So the first session has **3 weapons
under a 4-weapon cap**. The empty 4th slot is the first goal: the pause build view and the level-up line both
say "Weapons 3/4", and the Hangar says "Reaper · brings the Scatter Cannon to every ship". Section 7.7 walks
through the first session.

### 5.3 Grandfathering (default, owner to confirm)

Every save with `lifeStats.runs ≥ 1` at migration keeps **all 7 weapons** in its pool:
`save.p35.pool = ['blaster','spread','missile','orbit','nova','laser','shield']`. These players could deal any
weapon before, and nothing they had is taken away. New saves get `save.p35.pool = []`. Later weapons (Phase 4.4
Harpoon and Mine Layer) are **not** grandfathered. They come with the Corsair. A grandfathered player who
buys Specter still gets the ship, its rule, its ladder and its paints. The Hangar line then reads "Homing
Swarm · already in your pool", so the purchase never claims a weapon it does not add.

### 5.4 Evolutions, forks and amplifiers

Gating already follows the pool, because each needs its weapon **held**:
- Evolution: `recipeMet` (L4298) needs the weapon at max and the partner held. A recipe whose weapon or partner
  is outside the pool can't be met. Blaster's evolution therefore needs the Sovereign.
- Forks: `phase2ForkOffers` (L1412) needs the weapon held at Lv 4.
- Amplifiers: `phase2AmpCards` `req: p => !!getW(p, key)` (L1436-1441).
- Overcharge: a maxed gun (L2490).

The only new code is in the views. The evolution codex (`renderEvoCodex` L4559) and the combination guide
(8.3) show a recipe whose weapon or partner is outside the pool **dimmed**, with the line
"Needs the <Ship>: buy it in the Hangar to add the <Weapon>." The recipe text itself follows the existing
discovery tiers, so nothing is revealed early.

### 5.5 UI

- **Hangar** ship card (`renderHangar` L2964 `<p class="ship-wpn">`): the line becomes
  `Brings: Plasma Blaster · Nova Pulse · Aegis Shield` (owned). For an unowned ship it reads
  `Brings to every ship: Scatter Cannon`. When grandfathered, it reads `Brings: Homing Swarm · already in your
  pool`. Each name follows its `WEAPONS[k].icon`.
- **Level-up** (`#luSub`): the slot line in 7.6 shows the effect without extra text.
- **Codex row** (evolution codex): the dimmed state from 5.4.
- **Menu:** no change. The measured menu has no room for another row (PLAY 373-426, grid 434-546, store bar
  554-609 at 360×640).

### 5.6 Data and hooks

```
const P35_SHIP_WEAPONS = { vanguard:['blaster','nova','shield'], reaper:['spread'], bastion:['orbit'],
                           specter:['missile'], sovereign:['laser'] };   // Phase 4.4 adds corsair:['harpoon','mines']
function p35InPool(k) {                       // a normal weapon may be dealt in this run
  if (G.p4Lend && G.p4Lend.guns && G.p4Lend.guns.includes(k)) return true;   // Phase 4.3 weekly (typeof-guarded there)
  if ((save.p35.pool || []).includes(k)) return true;
  return save.ships.some(s => (P35_SHIP_WEAPONS[s] || []).includes(k));
}
```
A boot assertion (console.warn only) checks that every ship's `SHIPS[s].weapon` is in its own list.
Hooks: A1 (4.9), plus A12 `renderHangar` L2964 (the ship-wpn template calls `p35ShipBrings(key)`) and A13
`renderEvoCodex` row (append `p35CodexPoolNote(k)`, which returns '' when in pool).

---

## 6. Every ship is priced in coins (3.5.3)

### 6.1 Prices

| Ship | Before | After | Target (median new player, pacing model 12.4) |
|---|---|---|---|
| Vanguard | free | free | — |
| Reaper | 800 coins | 800 coins (unchanged) | ≤ 2 h |
| Bastion | 2,500 coins | 2,500 coins (unchanged) | ≤ 3.5 h |
| Specter | 800 gems | **24,000 coins** | 4-7 h |
| Sovereign | 1,500 gems | **60,000 coins** | 8-13 h |
| Corsair (4.4) | — | **40,000 coins** | after Specter, before Sovereign for most players |

Derivation, from the Phase 3 run library (`tools/bot/runs/cpace-*`; coins per run lv0 108, lv3 698, lv6 1,629,
lv10 5,273, lv15 8,020, lv20 10,615, lv25 11,471, lv30 12,804) and the Phase 3 pacing snapshots (mean meta
2.5 / 5.8 / 20 / 28.3 at 1 / 2 / 5 / 10 h): cumulative income is about 0.7k at 1 h, 2.3k at 2 h, ~10k at 3 h,
~55k at 5 h, ~85k at 6 h and ~275k at 10 h. With the new ship fund (12.4: 40% of run coins while a ship is
unowned):
- Specter: (85k − 10k) × 0.4 ≈ 30k saved between Bastion (~3 h) and 6 h, so 24,000 lands at about 5-5.5 h.
- Sovereign: (275k − 60k) × 0.4 ≈ 86k saved by 10 h, so 60,000 lands at about 8.5-9.5 h.

These prices are first guesses. The tuner runs `pacing.js` (12.4) and moves them within the stated bands,
without going below 15,000 / 40,000. Reaper and Bastion stay unchanged, because existing players paid those
prices.

Purchases of 5,000 coins or more arm on the first tap ("Tap again · ⓒ 24,000") and buy on the second, as
the Rack does (Phase 3 review fix). The arm resets after 2.5 s (`SKIP_ARM_MS`, L4135) or on any other tap (`p3bArmTap` L5730 semantics).

### 6.2 Texts

- `SHIPS.specter`/`sovereign`: `cur:'gems'` becomes `cur:'coins'` (a region patch:
  `Object.assign(SHIPS.specter, { cost: 24000, cur: 'coins' })`, the same for Sovereign). The gem button branch in
  `renderHangar` (L2961, L2974-2975) becomes unreachable and is deleted in the sweep (9.6).
- `CLEAN_RULE` L3284: "crate relics off and ×2 Coins off (no paid boosts); gem ships and Fast Forward are
  allowed" becomes "crate relics off and ×2 Coins off (no paid boosts); every ship and Fast Forward are
  allowed".
- The comment at L3279 and decision #15's text in the ROADMAP: "Gem ships are allowed" becomes "Every ship is
  allowed (all are coin-priced)".
- Store: no ship is listed or sold in the Store, now or later. The README store promise (9.7) says so.
- `analyze.js` check `9.1 gem ship <= best coin ship + 5 pp` is renamed `9.1 late ships (Specter, Sovereign) <=
  best early ship + 5 pp`. The rule stays the same: price is not power.

### 6.3 Hooks

A14 region patch of `SHIPS.specter`/`SHIPS.sovereign` (`cost`, `cur`). A15 `renderHangar` click handler
L2971: `if (!owned && d.cost >= P35_ARM_MIN && typeof p3bArmTap === 'function') { p3bArmTap('ship:' + key,
buy, renderHangar); return; }`, with the existing body moved into a local `buy()` (the same lines, re-indented).

---

## 7. Per-run caps: Hardpoints (3.5.4)

### 7.1 Rules

- Every run has a **weapon cap** and a **passive cap**. Both start at **4** and rise to **6** through permanent
  coin purchases called **Hardpoints**.
- A new weapon card is dealt only while `weapons < weapon cap` and the weapon is in the pool. A stat card for
  a passive you don't hold is dealt only while `passives < passive cap`. Cards that level what you hold are
  always dealt until they max out.
- **Modules from caches never count** and keep their own rules (one of each, from caches only).
- Pure runs (meta off) use the base caps, 4 + 4, because Hardpoints are coin upgrades like meta. The weekly
  (Phase 4.3) uses a fixed 5 + 5.

### 7.2 Tiers and prices (Upgrades → Hardpoints, all coins)

| Row | Tier | Price | Prerequisite | Target (median, 12.4) | Note under the row |
|---|---|---|---|---|---|
| Passive slots 4 → 5 | `hp.p = 1` | 1,500 | — | ≤ 2.5 h | "Hold a 5th passive in every run." |
| Weapon slots 4 → 5 | `hp.w = 1` | 3,000 | — | ≤ 4 h | "Carry a 5th weapon in every run." With a pool of fewer than 5: "Your pool has N weapons: buy a ship to fill this slot." |
| Ability slots 1 → 2 | `hp.a = 1` | 6,000 | — | ≤ 5 h | "Equip a 2nd ability." With fewer than 2 unlocked: "You have N ability: unlock more in Missions → Lifetime." |
| Passive slots 5 → 6 | `hp.p = 2` | 12,000 | P 4→5 | ≤ 6 h | "Hold a 6th passive in every run." |
| Weapon slots 5 → 6 | `hp.w = 2` | 20,000 | W 4→5 | ≤ 8 h | as above, for 6 |
| Ability slots 2 → 3 | `hp.a = 2` | 40,000 | A 1→2 | ≤ 10 h | "Equip a 3rd ability." |

The total is 82,500 coins. Rows of 5,000 or more arm then confirm. A row whose prerequisite is missing shows
"After <row>" and no button. An owned row shows "OWNED". Hardpoints count as unlocks in the pacing model
(kind `hardpoint`, 6 items, 12.4) and in `p3bLog` (`p3bLog('hardpoint', 'w1', 'shop')`).
`P3_KINDS` gains no entry: `grantUnlock` never handles hardpoints, so the Board can't pay one by accident.

### 7.3 What counts as a passive

| Card | Passive? | Why |
|---|---|---|
| Stat cards: the 12 `STAT_UPS` (Amplify, Rapid Fire, Thrusters, Reinforce, Nanobots, Multishot, Targeting Array, Knockback, Magnet, Brilliance, Precision, Adrenaline) | **yes**, one slot per distinct card however many stacks | the genre's passive. Stacks are levels, not slots. |
| Amplifiers (Pulse Capacitor, Orb Lattice, Rail Coil) | **yes** | They are stat cards (`STAT_UPS`-shaped, max 5) that compete with stats for the same picks. Not counting them would give fork weapons up to 3 free passives. |
| Lethal Focus (crit damage) | **yes** | a stat card with a requirement |
| Trade-off cards (Overdrive, Heavy Rounds, Salvager) | **yes** | stat cards with a cost; the cap makes the cost real |
| Overcharge | no (a weapon upgrade) | It appears only once a gun is maxed and multiplies gun projectiles. It is shown under Weapons and keeps late hands useful. |
| Forks, evolutions | no | They change a weapon. Forks come from cards, evolutions from caches. |
| Modules | no (separate) | Caches are their own economy: 3 sector caches, supply pods, the finale. |
| Repair Kit, Supply Cache, Windfall | no | instant effects |
| Overflow, Ability Tune (7.4) | no | late cards on held passives and equipped abilities |

`p35bPassCount(p)` = the number of keys with `p.statLvl[k] > 0`. Only stat cards write `statLvl`
(`applyCardEffect` L2586, the single writer), so the count is exact.

### 7.4 When the caps are full: late hands stay meaningful

The hand is drawn in this order (`rollCards` L2501):
1. **The regular pool**, filtered by the caps: weapon levels, held passive stacks, forks, Overcharge, and new
   weapons or passives while slots are free.
2. **Late cards**, only if the pool can't fill the hand (`p35bLateCards`, hooked before the filler loop
   L2516):
   - **Overflow** for a held passive at its stack cap: the card again at **half value**, up to `ceil(max/2)`
     extra stacks. These are dealt for Amplify (+9% damage, ×6), Rapid Fire (+7%, ×5), Thrusters (×1.06, ×4),
     Reinforce (+15 HP, ×6), Nanobots (+0.4 HP/s, ×4), Targeting Array (+10%, ×3), Knockback (+0.15, ×4),
     Magnet (+22.5% pickup range, i.e. ×1.225, ×3), Brilliance (+10%, ×4), Adrenaline (+4% / +4%, ×4) and Lethal
     Focus (+17.5% crit damage, non-crit −2.5%, ×2; exact half values, as the cards read, release fix I2). Excluded: Multishot (whole projectiles), Precision (the crit chance cap), amplifiers
     and trade-off cards. Card: title "Overflow · Amplify", tag "OVERFLOW 1/6", text "+9% damage (half value,
     past the cap)". Weight 2. Stored in `p.p35of[key]`, never in `statLvl`.
   - **Ability Tune** for each equipped ability: +25% damage and −8% cooldown per stack (Chrono +0.4 s slow,
     Midas +1.5 s rush), max 3 per ability. Card: title "Meteor Strike Tune", tag "ABILITY TUNE 1/3".
     Weight 2. Stored in `p.p35tune[key]`.
3. **Fillers** (Repair Kit, Supply Cache, Windfall), as today.

Late cards are not banishable (`p2Banishable` is unchanged, so they're excluded) but can be locked and
skipped. They count as real decisions in the cadence metric: `p2RealLevelUp` maps Overflow to the category
`stat` and Ability Tune to `abil`. `CARD_ABBR` gains `overflow:'ov', abtune:'at'`, so `cardId` is
`ov.dmg` / `at.meteor`. With a full Decree or Wild Draft 4-card hand, the 4th card now comes from the late
cards before the fillers.

Follow-ups (18.4, 2026-12-20): from wave 31 an Ability Tune card can also come in a regular hand, and a hand whose cards
are all of one category swaps one card for a card of another category (8.1).

Estimate, for when exhaustion happens: with the base caps and Vanguard's 3 weapons, a run holds about 18 weapon
levels + 4 passives × ~5.5-8 stacks + 2 forks + 5 Overcharge = 47-57 picks, against ~45-50 levels by wave 40.
So late cards appear mostly in Reaper runs (double stacks) and long Endless runs. The cadence gate (12.3)
checks this.

### 7.5 Ship rules and modules mapped onto the caps

| Rule or module | Today | After 3.5 |
|---|---|---|
| Reaper · One Gun Short | `slotCap: 5` (absolute, L4977). Stat cards count double. | `slotDelta: −1`: weapon cap = Hardpoints cap − 1 (3 at base, 5 at full). Passive cap unchanged: doubled stacks are stacks, not slots. Trade text: "5 weapon slots." becomes "One weapon slot fewer." Region patch: `delete SHIP_RULES.reaper.slotCap; SHIP_RULES.reaper.slotDelta = -1;` (B). |
| Twin Core (module) | −1 weapon slot (min 3), damage ×1.40 (L5520-5524) | Unchanged code, now relative to the run's cap. At base cap 4 it leaves 3. The trade text is already dynamic ("Weapon slots 4 → 3"). |
| Spare Hardpoint (module) | +1 slot (max 7), damage ×0.88, req `weapons ≥ cap − 1 && cap < 7` | +1 weapon slot **once per run** (max = the run's starting cap + 1), damage ×0.88. The req adds "an unused weapon left in your pool" (`p35bPoolLeft(p) > 0`), so Vanguard-only players aren't offered a dead slot. Desc: "+1 weapon slot this run". Region patch on `MODULES.hardpoint` (B). |
| Sovereign · Decree | 4-card hands; an exhausted pool fills with Repair Kit, Supply Cache, Windfall | Unchanged rule. With full caps, the 4th card comes from Overflow and Ability Tune first (7.4). |
| Wild Draft (mutator, hand +1) | as Decree | as Decree |
| Resonance Core (module) | +8% damage per later weapon | Unchanged. It is worth less at low caps, which is acceptable (a module choice). |

### 7.6 Player state and UI

- `p35ApplyPlayer(player)` (A, the `newPlayer` hook) calls `p35bCaps(player)` (B, typeof-guarded):
  `player.slotCap = base + (rule.slotDelta | 0)`, where `base = pure ? 4 : weekly ? 5 : 4 + hp.w`, clamped ≥ 3.
  `player.pCap = pure ? 4 : weekly ? 5 : 4 + hp.p`. `player.p35of = {}`, `player.p35tune = {}`. It runs after
  `p3ApplyPlayer`, which no longer sets `slotCap` for any ship once the Reaper patch lands.
- **Level-up** `#luSub` ("Choose your power") becomes the slot line during a run:
  `Weapons 3/4 · Passives 4/4`. A full cap is drawn in the accent colour with "· full" (`Passives 4/4 · full`).
  A stat card that would take a new slot gets the tag prefix `NEW PASSIVE · ` (e.g. "NEW PASSIVE · UPGRADE
  1/12"). A new weapon card that takes the last slot reads "NEW WEAPON · LAST SLOT".
- **Loadout** (menu): under Combat Stats, one line `#capLine`: "Every run: 4 weapons · 4 passives · 1 ability
  (Hardpoints in Upgrades)".
- **Upgrades → Hardpoints** (`#hpHead` + `#hpList`) goes right after `#metaList` and before the Charge Rack:

```
360×640 — Upgrades, Hardpoints (scrolling screen)
┌──────────────────────────────────────┐
│ ⬡ Hardpoints · bigger builds in      │  h3.shop-section
│   every run                          │
│ [gun]   Weapon slots 4 → 5   [ⓒ 3,000]│  shop-item, 72 px
│         Carry a 5th weapon in every  │
│         run. Your pool has 4 weapons:│
│         buy a ship to fill this slot.│
│ [gun]   Weapon slots 5 → 6  After 4→5│
│ [stat]  Passive slots 4 → 5   OWNED  │
│ [stat]  Passive slots 5 → 6 [ⓒ 12,000]
│ [abil]  Ability slots 1 → 2  [Tap again]  armed state
│ [abil]  Ability slots 2 → 3 After 1→2│
└──────────────────────────────────────┘
1280×800: the same list in the 600 px column (the measured `#metaList` width), one row per line.
```

### 7.7 A new player's first session

1. **Run 1** (Vanguard, W1, meta 0). Blaster Lv 1. The first level-up comes at ~13 s (Phase 1a). The hand
   comes from Nova Pulse, Aegis Shield, Blaster Lv 2 and the 12 stat cards. The slot line reads
   "Weapons 1/4 · Passives 0/4". The early-weapon guarantee (L2508) still offers a second weapon by Lv 3-4.
2. By about Lv 8 the player holds all three Vanguard weapons. "Weapons 3/4" stays visible, and the pause
   build view says "1 slot free: buy a ship to add weapons". Passives reach 4/4 around Lv 9-12. After that,
   hands are weapon levels, passive stacks, the Nova fork at Lv 4, Pulse Capacitor and, late, Overcharge.
   Two evolutions are reachable (Nova + Reinforce ×4, Shield + Nanobots ×3).
3. The run typically ends at wave 12-17 with ~100-150 coins (lv0 library: wave 16.3, 108 coins). The results
   screen keeps its current flow.
4. **Menu after run 1.** The first meta levels cost 20-45 coins. Hangar: "Reaper · ⓒ 800 · Brings to every
   ship: Scatter Cannon". The Loadout ability slot shows the first-ability hint. Missions shows dailies and
   quest steps paid in coins (9.1).
5. **First hour** (~8-9 runs). First Board feats ("Full Rack" waits for a 4th weapon), dailies, first quest
   steps. The first purchases are the Reaper (800) and Passive slots 4 → 5 (1,500). The first ability comes at
   about 1.5-2.5 h (the Slayer trail of 12 steps or the Survivor trail of 10).

### 7.8 Hooks (B)

| # | Site | Change |
|---|---|---|
| B1 | `cardPool` stat loop L2486 | add `&& (typeof p35bPassOk !== 'function' \|\| p35bPassOk(p, s.key))` to the push condition |
| B2 | `rollCards` L2516, before the filler loop | `if (typeof p35bLateCards === 'function') for (const c of p35bLateCards(p, chosen, exclude)) { if (chosen.length >= N) break; chosen.push(c); }` |
| B3 | `applyCardEffect` L2570, first line | `if (typeof p35bApply === 'function' && p35bApply(c)) return;` (Overflow, Ability Tune) |
| B4 | `renderCards` L2555 (after the tag of a stat card) | `if (typeof p35bTag === 'function') tag = p35bTag(c, tag);` |
| B5 | `p2UpdateLuUi` L4242 (the non-fork branch) | after the `sub.textContent = …` line: `if (sub && typeof p35bSlotLine === 'function') sub.innerHTML = p35bSlotLine(G.pendingLevels);` ("Weapons 3/4 · Passives 4/4 · full", plus " · 2 upgrades queued" when queued). The fork branch is unchanged. |
| B6 | `CARD_ABBR` L3975, `P2_CAT` L4582 | add `overflow:'ov', abtune:'at'` and the `p2RealLevelUp` category mapping (B patches the objects in its region) |
| B7 | region patches | Reaper rule (7.5), `MODULES.hardpoint` req and desc (7.5) |


---

## 8. Pause: build view and combination guide (3.5.5)

### 8.1 Pause card

The pause card (`#pause .pause-card`, measured 328×471 at 360×640) gains:
- `#pauseBuild`, a strip under `#pauseP2` (charges and modules). Line 1 is the slot chips
  `Weapons 3/4 · Passives 4/4 · Abilities 2/2`. Line 2 is the held weapons as 28 px icons with a level badge
  ("7★" when evolved, "5" otherwise), at most 7. It is about 52 px tall.
- `#pauseBuildBtn` **"Build & Combos"** (icon `book`) directly under Resume.

New height ≈ 471 + 52 + 50 + 10 = 583 px. That fits 640 with the card centred (top ≈ 28). Below 600 px of
height (a landscape phone) the overlay scrolls. `shot.js` checks both cases (13.4).

```
360×640 — Pause
┌──────────────────────────────────────┐
│           Run suspended              │
│              Paused                  │
│  ⟲1  ⊘1  🔒1  ⏭1     (charges)       │  #pauseP2 (existing)
│  [optics] Targeting Optics  [chain]… │
│  Weapons 3/4 · Passives 4/4 · Abil 1/1│ #pauseBuild (new)
│  [gun]7★ [nova]5 [shield]3           │
│  [▶ Resume                         ] │
│  [📖 Build & Combos                ] │  new
│  [Stats] [Missions] [Settings]       │  (existing buttons, unchanged order)
│  [⚑ End Run (counts as defeat)     ] │
└──────────────────────────────────────┘
```

### 8.2 Build view (`#buildView`, tab "Build")

This is an overlay sheet on top of the pause card. The run stays paused, and Back or Escape returns to pause.
Eyebrow: `RUN BUILD · Wave 23 · Lv 31`. Tabs: **Build** | **Combos** (buttons with `aria-selected`; the last
tab is remembered in `G.p35bTab` for this run). At a viewport ≥ 900 px wide, both panes show side by side
(2 × 440 px) and the tabs hide.

Build tab, top to bottom:
1. **Slot chips:** `Weapons 3/4 · Passives 4/4 · Abilities 2/2`. A full cap is drawn in the accent colour.
2. **Weapons:** one row per held weapon (icon, name, `Lv 5/7`). The second line is the fork name when chosen,
   "Fork at Lv 4" for a fork weapon below Lv 4, or "★ Evolved · Astral Railstorm" / "Evolution ready · open a
   cache" when those apply. Free slots appear as one line: "⊕ 1 free slot". If the pool has no weapon left,
   it reads "⊕ 1 free slot · buy a ship to add weapons". Overcharge, when taken, shows as a row
   "Overcharge ×1.60 (guns)".
3. **Passives:** icon, name, stacks `6/12`, and "+2 overflow" when present. The Reaper shows its doubled
   stacks as stacks.
4. **Modules:** icon and name, with "used" on a spent Phoenix (the same markup as `#pauseP2`).
5. **Abilities:** icon, name, `Lv 6`, "+1 tune", the variant name when on, and the live cooldown
   ("every 4.8 s"). A pure run reads "Abilities off (★ PURE run)".

### 8.3 Combination guide (tab "Combos")

The rows are the 7 evolution recipes (9 after Phase 4.4), using the discovery tiers of `renderEvoCodex`
(L4559). **Tier 2** means discovered (`save.mastery.evolved`). **Tier 1** means maxed before
(`save.codex.maxed`). **Tier 0** means never maxed.

| State | Title line | Detail lines (this run's progress) |
|---|---|---|
| Evolved this run | `★ Astral Railstorm · evolved` | — |
| Ready (`recipeMet`) | `★ Solar Flare · ready` (tier 2) or `??? · Nova Pulse · ready` (tier < 2) | "Open a cache to evolve." (same as the toast) |
| Tier 2, in progress | `Solar Flare` | `Nova Pulse Lv 5/7 · Reinforce 3/4` and, with a partner, `· Aegis Shield ✓/✗`. A ✓ marks each met part. |
| Tier 1 | `??? · Aegis Shield` + the clue in quotes | `Lv 7/7 ✓ · Catalyst: Nanobots 1/3`. A partner shows as "needs a partner weapon", unnamed (as in the codex). |
| Tier 0 | `??? · Plasma Blaster` + the clue | `Lv 4/7 · Max this weapon to learn more.` |
| Held, out of reach (release fix, section 20) | as its tier, dimmed | its progress line, with " · passives full" after a catalyst at 0 when the passive slots are full, and " · weapons full" after a missing partner when the weapon slots are full (the Amplifiers line's wording) |
| Not held, in pool | as its tier, dimmed | "Not in this build" (no progress line) |
| Weapon or partner outside the pool | in a collapsed group **"Not in your pool (2)"** | "Needs the Sovereign: buy it in the Hangar to add the Rail Beam." The tier rules still apply to the title. |

The order is: ready → held, sorted by progress → in pool, not held, and held but out of reach (by progress) → the
not-in-pool group. Progress =
(weapon level / max + catalyst stacks / n + partner) / parts.

An **"Also in this run"** block (three lines) follows:
- "Forks at Lv 4: Nova Pulse ✓ Sunder Pulse · Aegis Orbs (Lv 2)". Fork weapons that are held, with the fork
  name once chosen. A fork's name shows before it is chosen only if `save.codex.forks` contains it (tried
  before).
- "Overcharge: max a gun (Blaster Lv 7 ✓)", or "Overcharge ×1.60 taken".
- "Amplifiers: Pulse Capacitor boosts Nova Pulse (2/5)". Only for held fork weapons.

```
360×640 — Build view, Combos tab (scrolls)
┌──────────────────────────────────────┐
│ RUN BUILD · Wave 23 · Lv 31          │
│ [  Build  ][ Combos ]                │
│ EVOLUTIONS · THIS RUN                │
│ ★ Riposte Field · ready              │
│   Open a cache to evolve.            │
│ Solar Flare                          │
│   Nova Pulse Lv 5/7 · Reinforce 3/4  │
│ ??? · Plasma Blaster                 │
│   "A storm of bolts wants many       │
│    barrels, and a rail to ride."     │
│   Lv 7/7 ✓ · Catalyst: Multishot 2/3 │
│   · needs a partner weapon           │
│ ▸ Not in your pool (2)               │
│ ALSO IN THIS RUN                     │
│ Forks at Lv 4: Nova Pulse ✓ Sunder   │
│ Overcharge ×1.30 taken               │
│ Amplifiers: Pulse Capacitor (2/5)    │
│ [← Back]                             │
└──────────────────────────────────────┘

1280×800 — Build view: one 900 px sheet, two columns (Build | Combos), no tabs, max-height 720, each column
scrolls on its own.
```

The texts reuse the existing data, so nothing new is invented: `EVO_RECIPES[k].clue`, `STAT_UPS` titles,
`WEAPONS[k].evolve.name` and `PHASE2_FORKS`. The guide never names an undiscovered evolution, catalyst or
partner beyond what the codex already shows for that tier.

### 8.4 Hooks (B)

| # | Site | Change |
|---|---|---|
| B8 | `p2RenderPause` L4549, last line | `if (typeof p35bRenderPause === 'function') p35bRenderPause();` (fills `#pauseBuild`) |
| B9 | index.html pause card | `<div id="pauseBuild" class="pause-build"></div>` after `#pauseP2`; `#pauseBuildBtn` after `#resumeBtn` |
| B10 | index.html, new overlay | `#buildView` (eyebrow, `.tabs` with 2 buttons, `#bvBuild`, `#bvCombos`, Back `data-close="buildView"`); z-index above `#pause` |
| B11 | B region wiring | `#pauseBuildBtn` → `p35bOpenBuild()` (render, then `show('buildView')`). `closeTopSheet` already handles the Back button, and Android back / Escape close it first. |

---

## 9. No premium currency: gems phased out (3.5.6)

*2026-12-18: no coins are sold either. Section 19 retires the ×2 Coins sale, the Free Coins ads and the Double Coins ad
that 9.1-9.7 describe.*

### 9.1 Every gem reward becomes coins

A new unit, the **gem-equivalent (ge)**, keeps every existing reward table as it is. Only the payout
changes:

`coins(ge) = round10(ge × max(GE_FLOOR, GE_K × ref))`, with `GE_K = 0.0125` and `GE_FLOOR = 8`.

`ref` is the player's **reference run income**, `save.p35.ref`. It updates at every committed run with at
least 3 waves played that is not a weekly:
`ref = round(0.8·ref + 0.2·base)`, clamped to [400, 25,000].
`base` = the run's banked coins ÷ 2 if ×2 Coins was active ÷ 2 if the ad double was used. Paid boosts never
inflate rewards. A new save starts at `ref = 400`. At `ref = 8,000` (a mid player's run), 1 ge = 100 coins.
Rewards therefore grow with the player, stay worth "a share of a run" and can't be farmed by quitting early
(early quits only lower `ref`).

| Clock | Before | After (ge, unchanged numbers) | Coins at ref 400 / 8,000 / 20,000 |
|---|---|---|---|
| Daily challenge (3 per day) | 10-14 gems (`CHAL_POOL`) | 10-14 ge | 80-110 / 1,000-1,400 / 2,500-3,500 |
| Login, days 1-7 | 50 coins, 5 gems, 120 coins, 8 gems, 250 coins, 12 gems, 30 gems + 1 key | 4, 5, 8, 8, 12, 12, 30 ge + 1 key on day 7. Days 1-7 never pay less than 50 / 60 / 120 / 130 / 250 / 260 / 300 (release fix, section 20: was 50 / – / 120 / – / 250 / – / –, which zig-zagged 50, 40, 120, 64, 250, 96, 240 at ref 400). | day 7: 300 / 3,000 / 7,500 |
| Quest step i | `max(6, 22 − 2i)` gems; Purist 22/20/18/16/30; a Crate Key every 2nd step | the same as ge; keys unchanged | 50-180 / 600-2,200 / 1,500-5,500 |
| Mastery | 12 (each evolution), 60 (all evolutions), 50 (all ships), 15 (Vanguard), 18 (other ships) | the same as ge | 100-480 / 1,200-6,000 |
| First expedition clear | 100 gems + 3 keys | 100 ge (minimum 2,000 coins) + 3 keys | 2,000 / 10,000 / 25,000 |
| Rewarded ad "Free Gems" | 3 per day × 5 gems | **Free Coins**: 3 per day × 5 ge | 40 / 500 / 1,250 |
| New save | 25 gems | nothing (starts at 0 coins, as today) | — |
| Supporter Pack bonus | +150 gems | **Starlight** paint for every ship (cosmetic) + the badge | — |
| Gem packs | 50 / 300 / 800 / 2,000 gems | removed | — |

**Why coins and not Crate Keys for the ad:** an Ad-Free owner taps ad buttons with no ad, so keys from an ad
button would be keys bought with money. Keys open crates of random relics, and paid random items are ruled
out (#19). The Crate Key economy is unchanged: 1 per sector boss, 3 per ultimate boss, login day 7, every 2nd
quest step and first clears.

Displayed amounts are computed from the current `ref` when the screen renders and again on claim. They only
change after a run. Claim buttons read `Claim ⓒ 1,200`, and toasts read `Challenge complete · +1,200 ⓒ`.

### 9.2 Every gem price is replaced

| Item | Before | After | Route |
|---|---|---|---|
| Specter | 800 gems | 24,000 coins | earned |
| Sovereign | 1,500 gems | 60,000 coins | earned |
| Fast Forward 1.33× (`speedPlus` 1) | 540 gems | 40,000 coins, **or** the Fast Forward Pack | earned or money |
| Fast Forward 1.67× (`speedPlus` 2) | 1,620 gems (needs 1.33×) | 120,000 coins (needs 1.33×), **or** the pack | earned or money |
| ×2 Coins, forever (`p2w.coinDoubler`) | 100 gems | **$2.99** (simulated) | money only |
| Gem revive (`5 + 5·n`, 1 per run) | gems | **removed**. The ad revive (1 per run) stays, and Ad-Free makes it a free tap. | ad |
| Coin rerolls, charges, Rack, variants, paints, wave-skip tiers | coins (never gems) | unchanged | earned |

Rule checks:
- Only speeds above real time are sold (#4). Fast Forward is the only speed product, and 1.0× stays free.
- ×2 Coins keeps its Loadout switch and stays off for clean runs (#15).
- Paid revives go: the gem revive is removed. The only revive is the ad revive, still capped at 1 per run
  (`REVIVE_CAP.ad`).
- No ship, weapon, ability or Hardpoint is sold for money.

Why ×2 Coins becomes money-only: a coin price would make it a must-buy that doubles every player's income,
and the pacing model never assumed it. As the only paid economy boost, with an off switch for clean runs, it
matches #15. Owners keep it. The alternative (owner to choose) is to retire it from sale and let owners keep
it (17).

### 9.3 Store line-up

The menu store bar (index.html L93) changes from "Premium Store" / "Passes · Speed · Crates · Gems" to
**"Store" / "Free coins · Crates · Passes"**. The sheet header (L289) changes from the gem icon and
"Premium Store" to the `store` icon and "Store". Its chips are coins and Crate Keys.

| Section (top → bottom) | Rows |
|---|---|
| Free coins | "Free Coins · 2/3 today" with "Watch a short ad for ⓒ 500" (Ad-Free: "Tap for ⓒ 500"). The counter resets at local midnight (`p35.ad`). |
| Supply Crates | unchanged (keys, odds and pity shown before every pull) |
| Fast Forward | 1.33× ⓒ 40,000 · 1.67× ⓒ 120,000, each with an "or get both in the Fast Forward Pack" text link to the pack row until 1.33× is owned; a 1.33× owner's pack reads "Adds 1.67× (you own 1.33×)", same price (section 20) |
| Passes and boosts | see the table below |
| (footer) | disclaimer, below |

| Product | USD (list) | Grants | Store text |
|---|---|---|---|
| Ad-Free Pass | 3.99 | `adFree` | "Every rewarded-ad button (free coins, free revive, double coins) gives its reward instantly, with no ad. One-time purchase." |
| Supporter Pack | 4.99 | `adFree` + `supporter` + Starlight paints | "Ad-Free Pass + the Starlight paint for every ship + a Supporter badge on the main menu. No combat power, just thanks for backing NOVA." |
| Supporter upgrade (Ad-Free owners) | 0.99 | `supporter` + Starlight paints | "You already own the Ad-Free Pass, so this upgrade is the Starlight paints + the Supporter badge. No combat power." |
| ×2 Coins, forever | 2.99 | `p2w.coinDoubler = 1` | "Double all coins earned. Economy only, no combat power. Switch it off in Loadout for clean runs." |
| Fast Forward Pack | 2.99 | `p2w.speedPlus = 2` | "Both speeds above real time: 1.33× and 1.67×. Faster is harder, not stronger. Real time stays free." |

Disclaimer (replaces L311): "Purchases and ads are **simulated** in this build. NOVA has **no premium
currency**: coins are earned by playing, and real money buys only the passes, speed and ×2 Coins above. No
ship, weapon or power is ever sold." List prices are in USD. Play sets local prices per country (verify in
Play Console). Phase 4.1 wires these five SKUs through the provider layer.

### 9.4 Migration of gems (part of 10)

**The rate: R = 120 coins per gem.** Derivation:
1. Gems a median player earned in 20 h under the old clocks (pacing model rules, 13.3 "days" of 90 min):
   start 25 + dailies 22/day × 13.3 = 293 + login 55/7 per day × 13.3 = 105 + quest steps ≈ 700 +
   first clear 100 + mastery ≈ 180 ≈ **1,400 gems**.
2. Coins the new clocks pay for the same events in the same 20 h: the same ge counts × `max(8, 0.0125·ref)`,
   with `ref` following the library's income curve (400 → ~1,500 at 2 h → ~8,000 at 5 h → ~13,000 at 10 h
   → ~16,000 at 20 h; the quest ge are front-loaded). Per hour band: 0.7k + 1.1k + 3.4k + 23k (2-5 h, first
   clear included) + 43k (5-10 h) + 80k (10-20 h) ≈ **151,000 coins**.
3. 151,000 ÷ 1,400 ≈ **108 coins per gem**: the coin value of a gem when the clocks pay the same events. We
   round **up** to 120, about 10% more, to be generous. For comparison, price equivalence would give only
   30-40 coins per gem (Specter 24,000 / 800, Sovereign 60,000 / 1,500). The tuner recomputes step 2 with the
   final `pacing.js` and may raise R, never lower it below 120.

**Credits** (each once, guarded by `p35v`):
- Gem balance: `gems × 120` coins.
- Gems spent on the Specter (owned): 800 × 120 = **96,000 coins**. The Sovereign: 1,500 × 120 = **180,000
  coins**. The ships stay owned. Ownership is the evidence, because both were sold only for gems.
  *Owner option:* credit the gems net of the new coin price instead (72,000 / 120,000): "as if you had kept
  your gems and bought the ship at today's price".
- No credit, item kept: Fast Forward tiers (`p2w.speedPlus`), ×2 Coins (`p2w.coinDoubler`), Ad-Free,
  Supporter. Supporter owners also receive the Starlight paints (`grantUnlock('paint', ship + '.sup',
  'supporter')` for every ship), so their 150-gem bonus is now a cosmetic they keep and the coins they got
  from it are kept too.
- A pending v1 store notice (`save.storeNotice`, from `migrateSave` in the same boot) is merged: its gem lines
  were already added to the balance, so the 3.5 notice lists them under the gem balance as a plain sub-line,
  "incl. N gems refunded earlier for <the v1 items>" (no + or gold of its own: they are inside the balance; the
  labels are kept in `p35.notice.earlierLines`, section 20), and `storeNotice` is cleared.

Example: the `saves.js` Sovereign owner (3,000 coins, 333 gems, Sovereign) ends with 3,000 + 39,960 + 180,000
= **222,960 coins**.

### 9.5 The one-time notice

`#p35Notice` (a `.modal-card`, the same style as the v2 store notice from `showStoreNotice` L3297) appears on
the first menu after migration for every save with `lifeStats.runs ≥ 1`. It never appears on a new save.

```
┌──────────────────────────────────────┐
│ ⓒ No more gems                       │
│ NOVA no longer has a premium         │
│ currency. Everything in the game is  │
│ earned by playing. Real money only   │
│ buys passes, speed and ×2 Coins:     │
│ never ships, weapons or power.       │
│ Your gems became coins (1 gem = 120):│
│  Gem balance · 333 gems   +39,960 ⓒ  │
│  Spent on the Sovereign · 1,500 gems │
│                          +180,000 ⓒ  │
│  (the Sovereign stays yours)         │
│ Total                    +219,960 ⓒ  │
│ Kept: Fast Forward 1.33×, ×2 Coins,  │
│ Ad-Free Pass.                        │
│ ─────────────────────────────────    │
│ Also new in 2.2                      │
│ • Ultimates are now abilities: equip │
│   them in Loadout. Your unlocks and  │
│   variants are kept.                 │
│ • Ships bring weapons to your level- │
│   ups. You keep all 7 weapons and    │
│   6 weapon + 6 passive slots.        │
│              [Got it]                │
└──────────────────────────────────────┘
```

Exact strings: the title is "No more gems". The lead is "NOVA no longer has a premium currency. Everything in
the game is earned by playing. Real money only buys passes, speed and ×2 Coins: never ships, weapons or
power." Line templates: "Gem balance · {n} gems", "Spent on the {Ship} · {n} gems" + "(the {Ship} stays
yours)", "Total", "Kept: {list}." The second block is "Also new in 2.2". The button is "Got it". A save with no
gems and no gem ships skips the first block and shows only "Also new in 2.2", with the title "Build identity
update". The bullet "You keep all 7 weapons and 6 weapon + 6 passive slots" shows only when those grants
applied (10.2). Dismissal sets `save.p35.notice.shown = 1`, and the notice data stays in the save for
`NOVA.p35.check()`.

### 9.6 UI and text sweep (every gem site)

| Site | Change |
|---|---|
| `DEFAULT_SAVE` L26 `gems: 25`, L51 `adGems` | removed (new saves have no gems) |
| `load` L85 `adGems` merge | removed |
| `migrateSave` L99-125 | unchanged: it still refunds a v1 save into `s.gems`, which p35 then converts |
| `refreshWallet` L2351 `gemBal…gemBal4` | replaced by `keyBal` (menu) and coin chips. Elements `#gemBal`, `#gemBal2`, `#gemBal3`, `#gemBal4` are removed from index.html (L55, L290, L259, L173). The menu chip shows Crate Keys (`cratekey` icon, `#keyBal`). |
| `doRevive` gem path L2436-2445, `reviveCost`, `gemRevivesLeft` L3254, `#reviveBtn` + `#reviveUsd` (index L137) | removed. `REVIVE_CAP` becomes `{ ad: 1 }`, and `renderReviveButtons` L3256-3277 shows only the ad revive. Its line L3273 becomes "Revives left this run: <b>{al}</b> {noAds ? 'free' : 'ad'}". |
| `P2W_DEFS` / `renderP2W` / `gemUsd` / `gemCostBtn` / `IAP_DEFS` / `iapBonusPct` / `BEST_USD_PER_GEM` L2798-2908 | replaced by the p35 store renderer (9.3). Gem packs are deleted. `RETIRED_P2W` note L2855 becomes "Retired: … Combat power is no longer sold; earlier purchases were refunded at full price (now in coins)." |
| `playRewardedAd` placements L2911-2930, `FREE_GEMS_PER_DAY`, `FREE_GEM_AMT`, `adGemsLeft` | Free Coins: `P35_AD_PER_DAY = 3`, `P35_AD_GE = 5`, `p35AdLeft()`, counter `save.p35.ad {date, n}`. The local-date fix at L3962 moves to `p35.ad`. |
| `PASS_DEFS.supporter` L2819-2821 (`gems:150`, texts) | the texts in 9.3. L2891 `save.gems += d.gems` becomes `p35GrantSupporterPaints()` |
| `renderHangar` L2961, L2974-2975 | coin-only (6.2), arm-tap (6.3) |
| `LOGIN_REWARDS` L2997, tiles L3014, claim L3021-3024 | ge table (9.1). Tiles show coins from the formula. Toast: "Day 4 reward claimed · +800 ⓒ". |
| `renderStats` empty hint L3094 | "No permanent upgrades yet. Earn coins in runs for <b>Upgrades</b> and <b>Hardpoints</b>; the <b>Store</b> sells passes and speed. Everything you own shows here." |
| `CLEAN_RULE` L3284, comment L3279 | 6.2 |
| `showStoreNotice` L3297-3310 | converted lines (9.4); new saves never see it |
| `claimChallenge` L3532-3535, `claimQuest` L3545/3552, mastery claim L3629-3631 | `p35Grant(ge, src)` + coin toasts |
| claim buttons L3575-3576, L3599-3600, L3618-3619 | `ico('coin',13)` + `fmt(p35Coins(ge))`; class `gemcost` → `coincost` (style.css: same rules) |
| `rlStart` `gems0` L3989, `rlRecord` `gems:` L4038, `rev.gem` | removed. Run log v4 drops `gems`, `rev.gem` stays 0 for old readers, and `cl` = clock coins claimed during the run is added. |
| `FIRST_CLEAR` L4648 `gems: 100`, L4800, L4851 | `{ keys: 3, ge: 100 }`. Victory line: "FIRST CLEAR! Endless unlocked · +3 🔑 +{coins} ⓒ" |
| `EARLY_RUNS` comment L4650 "no gem offers" | "no store offers before run 3" (behaviour unchanged) |
| index.html L44 `ctrlHint` "grab the XP gems to level up" | "grab the **XP shards** to level up" |
| `P3_VARIANTS.goldrush.desc` L5610 "XP gem" | "XP shard" |
| index.html L93, L289-290, L309 ("Passes &amp; Gems"), L311 | 9.3 texts; L309 becomes "Passes &amp; boosts" |
| `NOVA` exports L6278 `adGemsLeft` | replaced by `p35AdLeft`, with an alias `adGemsLeft: () => 0` kept one version for old tools |
| README (store section, "wiring real billing") | 9.7 |

Internal names that are not shown to players stay as they are: `G.gems` (XP orbs), `gemN`, `xpGem` sprites and
"gem shower" comments. A shot.js text check (13.4) asserts that no visible text on any screen matches
`/\bgems?\b/i`, except inside "XP shards" (which doesn't match).

### 9.7 README promise

The README store section opens with: **"No premium currency.** NOVA has one currency, coins, earned by
playing. Real money buys only an Ad-Free Pass, a Supporter Pack, ×2 Coins and Fast Forward speeds above real
time. No ship, weapon, ability or power is ever sold, and nothing random is sold." The stale suggestions
(gem packs, "wire Google Play billing directly") are replaced by the Phase 4.1 provider guide.


---

## 10. Migration

### 10.1 Boot order

`load()` (L60) → `migrateSave` (v1 → v2, refunds into `s.gems`) → … → `p3bNorm(); p3bGrandfather();`
(L6158-6159) → **`p35Norm()`** (new hook on the next line, A) → `p35bNorm()` if B needs one (it doesn't store
anything; none planned). Phase 4 norms come after p35. A Phase 4 transfer-code import writes the save and
reloads, so an imported 2.1 save takes the same path and is converted once.

### 10.2 `p35Norm`: what runs once and what runs every boot

**Atomicity.** The first-time migration works on a **deep copy** (`JSON.parse(JSON.stringify(save))`),
sets `p35v = 1` on the copy, and only then copies the result back into `save` and calls `persist()` once.
An exception before that swap leaves `save` untouched and `p35v` unset, and the next boot tries again. This
is checked by failure injection (13.1). No credit can ever apply twice. While the update is pending
(`p35Ok()` false), purchases that the retry would misread wait (`p35Gate`: "Restart NOVA to finish the 2.2
update first"): Hardpoints, ability levels and, since the release fixes (section 20, review F3), the
Specter and Sovereign in the Hangar, whose ownership step 5 reads as a gem purchase.

**Once (`save.p35v !== 1`)**, in this order:
1. **Backup.** If `localStorage.getItem('nova_survivor_save_pre35_backup')` is null and a stored save exists,
   copy the raw stored string to that key. A new save has nothing to back up. The key is never overwritten,
   and there is no UI to restore it (`NOVA.p35.backup()` reads it; support can restore it by hand).
2. **Shape.** `save.p35 = { v:1, ref, pool:[], hp:{ w:0, p:0, a:0 }, abil:{ eq:[null,null,null], lv:{} },
   ad:{ date:'', n:0 }, gf:{}, notice:null }`. Unknown keys are kept.
3. **Grandfather** (`lifeStats.runs ≥ 1`):
   - `pool` = the 7 weapons of 2.1, with `gf.pool = 1`.
   - `hp.w = 2`, `hp.p = 2` (6 + 6), with `gf.caps = 1`.
   - `hp.a = 1` (slot 2) if 2 or more abilities are unlocked, with `gf.slot2 = 1`.
4. **Abilities.** `lv[k] = 1` for every k in `save.unlockedWeapons`. Then `eq` fills slot 1 (and slot 2 if
   granted) with the first unlocked keys, in `save.unlockedWeapons` order (the order they were earned).
5. **Gems.** `g = num(save.gems)`. Credits: `g × R`, plus 800 × R if the Specter is owned, plus 1,500 × R if
   the Sovereign is owned (R = 120). Starlight paints go to Supporter owners. A pending `save.storeNotice` is
   merged (9.4). `delete save.gems; delete save.adGems` (today's ad count is carried into `p35.ad` when its
   date is today).
   The numbers read in steps 3 and 5 (`lifeStats.runs`, `gems`, `coins`) go through `p35Num` (release fix,
   section 20, review F1): a numeric string such as `"23456"`, which a hand-edited 2.1 save can hold, counts as
   its number (2.1 used it as one; before the fix the migration zeroed such coins and dropped such gems).
   Anything else that is not a finite number ≥ 0 counts as 0, and the credit is capped at 1e12 coins
   (`P35_CREDIT_MAX`; `gems: 2e306` made the coins `Infinity`, stored as `null`). The every-boot conversion
   below reads `gems` and `coins` the same way.
6. **`ref` seed.** The median `base` coins (9.1) of the last 10 run-log records with `wp ≥ 3`. With no
   records, `lifeStats.coins / max(1, lifeStats.runs)`. Clamped to [400, 25,000].
7. **Notice data.** `p35.notice = { gems: g, ships: { specter: 800 }, credit: total, kept: ['ff1','x2'],
   earlier: n, shown: 0, gf: {…} }` (only for saves with runs ≥ 1).
8. `save.p35v = 1`, swap, then `persist()`.

**Every boot (`p35v === 1`).** These are cheap, idempotent repairs:
- If `save.gems` exists (a downgrade to 2.1 wrote `gems: 25` through its `DEFAULT_SAVE`, or a bad import),
  convert **at most 25 gems** (`P35_LATE_CAP`, 2.1's starting gems) at R, delete it and append `[playSec, raw
  gem count]` to `p35.late`. No notice. This is an accepted, tiny exploit (15): 3,000 coins per loop at most.
  The cap (release fix, section 20, review F2) keeps 2.1's simulated gem packs and Free Gems ads from turning
  into coins (one 2,000-gem "Whale Hoard" tap in a 2.1 build on the same storage paid 243,000 coins).
- `eq` length 3, no duplicates, only unlocked keys, slots beyond `1 + hp.a` ignored (kept in the array).
- `hp.*` clamped to 0-2, `lv[k]` clamped to 1-10, `ref` clamped.
- Specter and Sovereign stay owned if present (never removed).

### 10.3 Save fields

| Field | Change |
|---|---|
| `save.gems`, `save.adGems` | **removed** (converted) |
| `save.p35v` | new guard, 1 |
| `save.p35.ref` | reference run income (9.1) |
| `save.p35.pool` | grandfathered weapon keys (`[]` for new saves) |
| `save.p35.hp` | Hardpoint tiers bought or granted: `w`, `p`, `a`, each 0-2 |
| `save.p35.abil` | `{ eq: [k\|null ×3], lv: { k: 1-10 } }` |
| `save.p35.ad` | Free Coins counter `{ date, n }` |
| `save.p35.gf` | what was grandfathered: `{ pool, caps, slot2 }` |
| `save.p35.notice` | the one-time notice data and `shown` |
| `save.p35.late` | later gem conversions `[[playSec, gems]]`, capped at 20 |
| `save.unlocks.paint` | `+ '<ship>.sup'` for Supporter owners (Starlight) |
| `save.unlockLog` | `p3bLog('hardpoint', 'w1'\|'w2'\|'p1'\|'p2'\|'a1'\|'a2', 'shop'\|'grandfather')`, `p3bLog('ability-lv', k + ':' + L, 'shop')` is **not** logged (levels aren't unlocks) |
| `localStorage['nova_survivor_save_pre35_backup']` | the raw pre-migration save |

`saveVer` stays 2. The guard is `p35v`, in the style of Phase 3's `p3v` / `p3bv`, not a schema version.

### 10.4 Run log v4

`rlRecord` (L4025) adds:
- `abil: [[k, L, tune]]`
- `caps: [wCap, pCap]`
- `pool: n` (weapons in pool)
- `pass: n` (passives held at the end)
- `of: n` (Overflow stacks)
- `ex: level` (the first level whose hand needed a late card or filler, or null)
- `cl: coins` (clock rewards claimed during the run, from the pause → Missions route)
- `v: 4`

It drops `gems`, and `rev.gem` is always 0. `CARD_ABBR` gains `ov`/`at`. `analyze.js` reads v3 and v4.

### 10.5 Saves that must survive (fixture expectations, R = 120)

| Fixture (`saves.js`) | Before | After the first boot |
|---|---|---|
| `p2mid` | 23,456 coins, 140 gems, V/B/R, Tempest + Meteor, ×2 Coins, FF 1, 120 runs | **40,256** coins; pool 7; hp 2/2/1; eq `[tempest, meteor, null]`; ×2 Coins and FF 1 kept |
| `p1a` | 5,400 coins, 60 gems, V/R, Tempest, 35 runs | **12,600**; pool 7; hp 2/2/0; eq `[tempest, null, null]` |
| `v1` (v1 key) | 900 coins, 50 gems + 760 v1 refunds, 6 runs | **98,100**; the v2 store notice is merged into the 3.5 notice as "incl. 760 gems refunded earlier for Mega Damage +50% ×2, VIP Pass, Guardian Angel, Game Speed ×2, Game Speed ×3"; pool 7; hp 2/2/0 |
| `sov` | 3,000 coins, 333 gems, Sovereign, 20 runs | **222,960** (3,000 + 39,960 + 180,000); Sovereign kept; pool 7; hp 2/2/0 |
| `vet` | 250,000 coins, 900 gems, all 5 ships, 7 abilities, 400 runs | **634,000** (+108,000 + 96,000 + 180,000); hp 2/2/1; eq `[tempest, chrono, null]`; all 7 variants kept |
| new: `sup` | 1,000 coins, 150 gems, Ad-Free + Supporter, 3 runs | 19,000; 5 Starlight paints unlocked; Ad-Free and Supporter kept |
| new: `fresh` (no stored save) | — | 0 coins, no gems, pool `[]`, hp 0/0/0, `ref` 400, no backup, no notice |
| shapes (`--only shapes`, review F1) | `p2mid` with `coins: "23456"`; `p1a` with `gems: "60"` and `runs: "35"`; `p1a` with `gems: 2e306` | **40,256**; **12,600**, pool 7, hp 2/2/0; 5,400 + 999,999,999,960 (whole gems up to 1e12); boot 2 changes nothing |

---

## 11. `NOVA.p35` and `NOVA.p35b`

Exports come from `novaPhase35Exports()` as two separate assignments, as Phase 3 does with `NOVA.p3` /
`NOVA.p3b`.

```
NOVA.p35 = {                                   // A
  state()           → { v, ref, pool, hp, abil, ad, gf, notice }
  check()           → { ok, problems[] }       // no gems/adGems; p35v 1; eq valid; hp 0-2; lv 1-10; backup present
                                               //   when a stored save existed; ships/unlocks/variants ⊇ backup's
                                               //   (release fix I1: "present" = the key exists; an unreadable save's
                                               //   backup is its raw string, which does not parse and skips the ⊇ test)
  tables()          → { R, GE_K, GE_FLOOR, REF_MIN, REF_MAX, SHIP_PRICE, HP_PRICE, ABIL, ABIL_COST(L),
                        ABIL_DMG_K, AD_PER_DAY, AD_GE, LOGIN_GE, FIRST_CLEAR_GE, SHIP_WEAPONS }
  coins(ge)         → coins at the current ref
  setRef(n)                                    // tests
  migrate(obj)      → { save, credits, notice } // dry run on a plain object, storage untouched (saves.js)
  backup()          → parsed backup or null
  give(kind, id)                               // 'ship' | 'ability' | 'hp' ('w'|'p'|'a') | 'pool' — test grants
  equip(slot, k), level(k, L)
  inPool(k), pool() → array of weapon keys
  abil()            → live ability objects in a run, else the equipped list
  off               // boolean: abilities off (tests)
  __failAt          // test-only: 'backup'|'credits'|'swap' throws there (13.1)
}
NOVA.p35b = {                                  // B
  caps(p?)          → { w, p, wHeld, pHeld, pool, poolLeft }
  passives(p?)      → held passive keys
  late(p?)          → the late cards a hand would get now
  forceLate()                                  // tests: maxes held items so the next hand is late
  openBuild(tab)                               // shot.js
  guide()           → [{ k, tier, state, parts:[{ name, have, need }] }]
  slotLine()        → the #luSub text
}
```

---

## 12. Re-tuning and exit tests

### 12.1 Bot profiles

The bot (`bot.js`, `bot-inpage.js`) learns:
- `--ships a,b,c` (owned ships, which set the pool)
- `--pool own|all` (all = grandfathered)
- `--hp w,p,a`
- `--abil meteor:6,chrono:3` (equipped, with levels)

`--profile` presets:

| Profile | Meta | Ships (pool size) | Hardpoints w/p/a | Abilities | Models |
|---|---|---|---|---|---|
| `fresh35` | lv0 | Vanguard (3) | 0/0/0 | none | the first session |
| `early35` | lv6 | V + Reaper (4) | 0/1/0 | Tempest 2 | ~1.5-2 h |
| `mid35` | lv15 | V + R + Bastion (5) | 1/1/1 | Tempest 4, Chrono 3 | ~4-5 h |
| `late35` | lv25 | all 5 (7) | 2/2/2 | Meteor 8, Tempest 8, Chrono 6 | ~10 h |
| `strong35` | lv40 | all 5 (7) | 2/2/2 | Meteor 10, Tempest 10, Singularity 10 | veteran |
| `vet35` | lv15 | Vanguard, grandfathered pool (7) | 2/2/0 | Tempest 1 | an existing player right after migration |
| `solo:<k>:<L>` | mid35 base | V + R + B | 1/1/1 | only k at L (5 or 10) | per-ability gates |

Bot valuation:
- Overflow cards score 0.5× their stat card.
- Ability Tune scores 8 for damage abilities and 4 for Chrono and Midas.
- A `NEW PASSIVE` card at a full cap is never offered, so it needs no rule.
- Midas keeps the Phase 3 `normal` policy logic (a coin card).

### 12.2 Clear-rate bands (rung 0; n = 40 unless stated; 5 ships × 8 seeds where ships are allowed)

| Profile | Band | Reference |
|---|---|---|
| `fresh35` | past wave 10 in ≥ 75% of runs; median end wave ≥ 14 | Phase 3 fresh 85% past w10; lv0 library median 16.3 |
| `early35` | clear 20-50% | lv6-lv10 library 17-58% |
| `mid35` | clear 70-90%; median length 12-16 min | Phase 3 mid 75-88%, 14.0 min |
| `late35` | clear 85-100% | lv25 100% |
| `strong35` | rung 0 100%; Threat 10 30-60% (n = 40; 18.4, was 5-40% at n = 20) | Phase 3 strong; the no-ability floor (18.4) |
| `vet35` | clear within ±8 pp of 81% (Phase 3 mid); read at n = 80 (18.4) | existing players must not feel a nerf |
| ship spread (`mid35`, each ship with its own pool) | best − worst ≤ 25 pp; Specter and Sovereign ≤ best of Vanguard/Reaper/Bastion + 5 pp | Phase 3 9.1 (price is not power) |

### 12.3 Gates

- **Kill share** (`analyze.js --p2 --abil`; abilities counted in the denominator):
  - top pooled source ≤ 40% (8.2a, unchanged);
  - each ability ≤ 15% of kills when equipped (`solo:<k>:10`);
  - all equipped abilities together ≤ 25% (`late35`, `strong35`), and ≥ 5% at `late35` (abilities matter);
  - Nova Pulse and Aegis Orbs ≥ 0.6× the top gun's share when owned (8.2b, unchanged).
- **Midas:** coins/min with Midas Lv 10 ≤ +30% over the same profile without it, and its clear rate
  ≥ (without − 10 pp). The same check runs under Horde (replaces the Phase 3 note).
- **Chrono and Cryo Nova:** clear-rate lift at Lv 10 (`solo`) ≤ +12 pp over no ability.
- **Late-run scaling:** at `late35`, the abilities' share of kills in waves 31-40 ≥ 0.7× their share in waves
  1-30. This closes "ultimates lack late scaling".
- **Decision cadence under caps** (8.1): runs reaching w40 with a max gap ≤ 90 s ≥ 80% for every profile and
  for Reaper runs alone; median gap ≤ 45 s. Late cards count as real decisions (7.4).
- **Late hands:** hands holding a filler before wave 40 ≤ 10% of hands (`mid35`, Reaper included). Median
  first late-card level (`rec.ex`) ≥ 38 at `mid35`.
- **No regressions:** charges, Banish and Lock use (8.4); soaks to w40 for every ship with 3 abilities
  (`--abil` at Lv 10) and to w60 at Threat 10, 0 errors; alive count ≤ cap + 5 (documented headroom,
  D16 in 16.5); `dpsbench.js` PASS; `dailies.js` 30/30 days.

### 12.4 Pacing model (`pacing.js`)

Model rules (replacing the gem logic at L26, L59, L89-90, L106, L114, L139):
- Clocks in ge: `DAILY_GE = 22` per 90-min day (about 2 claims), the login ge table, quest-step ge, first
  clear 100 ge, all paid through `coins(ge)` with `ref` updated per run as in the game (9.1).
- **Ship fund:** 40% of each run's coins while any ship is unowned, in price order (Reaper, Bastion,
  Specter, Sovereign). A ship is bought when the fund reaches its price, and leftovers stay in the fund.
- **Options:** 25% while ships remain, then 30%, spent cheapest-first. Hardpoints come first among options,
  skipping a weapon tier while the pool is smaller than the new cap. The existing options follow (skip
  tiers, Rack, variants, shop paints).
- **The rest** goes to meta and ability levels, cheapest level first. Abilities are equipped in unlock order
  up to the slot count.
- Abilities unlock at the end of a quest trail (today's `ult`, renamed `ability`).

Bands (median of 10 players, 20 h; `--players 10 --hours 20`):

| Check | Band |
|---|---|
| counted unlocks at 20 h (kinds: module, card, mutator, paint, ship, ability, hardpoint, shop option) | 45-56 (18.4; was 40-52) |
| first unlock / unlocks in the first hour / median gap / longest gap | ≤ 30 min / ≥ 2 / ≤ 40 min / ≤ 150 min |
| Board feats at 20 h | 15-21 (18.4; was 12-19) |
| kinds reached by 20 h | 8 of 8 |
| ships: Reaper / Bastion / Specter / Sovereign | ≤ 2 h / ≤ 3.5 h / 4-7 h / 8-13 h; all 5 by 13 h in ≥ 8 of 10 players |
| Hardpoints | P1 ≤ 2.5 h, W1 ≤ 4 h, A1 ≤ 5 h, P2 ≤ 6 h, W2 ≤ 8 h, A2 ≤ 10 h |
| ability levels (equipped, median) | ≥ 4 at 10 h, ≥ 7 at 20 h |
| R check | the model prints coins ÷ ge over 20 h; R must be ≥ it (9.4) |

### 12.5 Tuning knobs (try them in this order)

1. `ABIL_DMG_K` (0.6; range 0.4-0.8): the kill-share gates.
2. Per-ability `cd0`, `cd10`, `flMax` (Chrono and Midas first): the Midas, Chrono and Cryo gates.
3. Prices: Hardpoints (±50%), Specter 15,000-35,000, Sovereign 40,000-90,000, ability cost base and step
   (300 · 1.45; range 200-500 · 1.35-1.55): pacing.
4. Overflow value (0.5×; range 0.4-0.6) and its stack cap, and Tune +25% / −8%: cadence and late hands.
5. `GE_K`, `GE_FLOOR` and the `ref` clamp: pacing. R may only go up.
6. The ship-fund share (model only).

Fixed in this phase: enemies, bosses, the ladder, mutators and the 4 + 4 base caps (owner decision). If
`fresh35` misses its band, lower the first two Hardpoint prices before anything else. Any change to the base
caps or Vanguard's pool goes back to the owner.

---

## 13. Tooling

### 13.1 `saves.js`

- Fixtures (14-62): remove nothing. They keep `gems`, because they are old saves. Expected values are in
  10.5. Two new fixtures: `sup` (Supporter owner) and `fresh` (no stored save).
- Checks after boot 1:
  - no `gems` or `adGems`;
  - exact coins (10.5);
  - ships, `unlockedWeapons`, `unlocks.*`, `varSel`, `p2w.speedPlus`, `p2w.coinDoubler`, `adFree` and
    `supporter` all kept, and each a superset of the backup;
  - `p35.pool`, `p35.hp`, `p35.abil` as in 10.5;
  - the backup key equals the pre-boot raw string;
  - `p35v` is 1;
  - the notice lines and total;
  - `NOVA.p35.check().ok`.
- Boot 2: the save is unchanged except the volatile keys (`daily`, `login`, `p35.ad`, `playSec`). No second
  credit, and the notice does not reappear once `shown`.
- **Failure injection:** `NOVA.p35.__failAt = 'credits'` before boot. The boot leaves the save untouched
  (except the backup key) with `p35v` unset. The next boot (flag cleared) credits exactly once.
- **Downgrade:** a save with `p35v: 1, gems: 25` gains +3,000 coins, the field is deleted, there is no
  notice, and `p35.late` has 1 entry.
- The old checks at L100, L109, L114, L159 and L245-247 change: `gems` leaves the compared key lists,
  `adGems` becomes `p35.ad`, and the v1 check becomes `coins === 900 + 810 × 120`.

### 13.2 `dailies.js`

The fixtures drop nothing (old saves). The claimability check (`a[c.stat] >= c.target`) is unchanged. A new
assert checks that `c.reward` keeps its ge values (10-14) and that `NOVA.p35.coins(c.reward) > 0`.

### 13.3 `pacing.js`

The model in 12.4. Tables come from `NOVA.p35.tables()` plus `NOVA.p3b.tables()`. Kinds are renamed
`ultimate` → `ability`, and `hardpoint` is added. New report lines: ship times, Hardpoint times, ability
levels at 10/20 h, and R-equivalence. The library (step 1) is re-recorded with the 3.5 profiles:
`batch.js pace fresh35,early35 …` (≈160 runs, as before).

### 13.4 `shot.js`

- The fixture at L91 drops `gems: 85` and adds `p35v: 1` and a `p35` block: hp 1/1/1, two abilities, a
  pool of 5.
- New screens with the existing layout checks (no horizontal scroll, buttons ≥ 32 px, text ≥ 9 px) at
  phone360, phone and desktop:
  - Loadout with Abilities, and the ability picker;
  - Upgrades → Hardpoints (an armed row) and Upgrades → Abilities;
  - Hangar (brings line, an armed ship);
  - Store;
  - level-up with the slot line and a `NEW PASSIVE` tag;
  - a late hand (`NOVA.p35b.forceLate()`);
  - pause with the strip, also at 640×360, where the overlay must scroll and Resume must be reachable;
  - the Build view, both tabs, and two columns on desktop;
  - the 3.5 notice.
- **Text check:** on every screen above, plus menu, Missions (all tabs), results, victory and Settings, no
  visible text matches `/\bgems?\b/i`.

### 13.5 `analyze.js`

- `--abil`: per-ability and combined kill share, waves 1-30 against 31-40, and Midas coins/min delta.
- Late-card stats: `rec.ex`, filler share.
- Check 9.1 renamed (6.2).
- Run log v3 and v4 both read.

### 13.6 `bot.js`, `bot-inpage.js`, `soak.js`

- Profile flags (12.1), applied through `NOVA.p35.give/equip/level` before `#playBtn`.
- Late-card valuation.
- `soak.js --abil all` (Meteor, Tempest, Singularity at Lv 10) for the w40 and w60 soaks.


---

## 14. Build split

Conventions match Phase 3:
- Regions `// ===== PHASE 3.5 · A =====` … `// ===== end PHASE 3.5 · A =====`, then the same for B. They go after
  the Phase 3 · B region and before `// === wire up`.
- Edits outside a region are one-line hooks. Calls from A into B are `typeof`-guarded.
- Exports go through `novaPhase35Exports()`.
- `GAME_VERSION` becomes '2.2'.
- No new save block goes into `DEFAULT_SAVE`. `p35Norm` owns `save.p35`.
- Plain browser JS: no modules, `?.`, `??` or async in game.js.

### 14.1 3.5-A: abilities, ship pool, coin ships, gem removal, migration (builder 1)

Order of work. Each step stays runnable.
1. Region skeleton, `save.p35` shape, `p35Norm` (backup, deep-copy swap, `p35v`) and the boot hook. Add
   `NOVA.p35.state/check/migrate/backup` and the `__failAt` test hook.
2. Gem conversion, credits, Starlight grant data and notice data. Edit `DEFAULT_SAVE` and `load`
   (gems/adGems lines). Then **`saves.js`** with every fixture and check from 13.1. It must pass before
   step 3.
3. The ge formula and `ref`: hook `rlCommit` L4047 with `if (typeof p35OnRunLogged === 'function')
   p35OnRunLogged(rec);`. Then every clock site (9.6): dailies, login, quests, mastery, first clear, Free
   Coins, with their claim buttons and toasts.
4. Store renderer (9.3), revive removal (9.6), wallet chips, the full text sweep (9.6) and the README
   (9.7).
5. Ship prices (6), the Hangar brings line and arm-tap (A12, A15), `p35InPool` and the `cardPool` hooks
   (A1, A2), and the codex pool note (A13).
6. Abilities (4): data table, `p35ApplyPlayer` (abilities part, with the typeof call to `p35bCaps`), the tick
   (A3, which already reads `p.p35tune`), Loadout section, picker, HUD tray, Upgrades → Abilities (A6, levels,
   variants), auto-equip on unlock (A7), reveal texts (A5), PURE texts (A9), and removing `ULT_MIN_LEVEL`
   (A8).
7. The Hardpoints section with all 6 rows (7.2). The w/p tiers act in runs once B lands, and the a tiers act
   at once.
8. The notice UI (9.5) and the Starlight paint slot. Add `P3_PAINT_SLOTS.sup = { name:'Starlight', hex: '#8fa8ff'
   for every ship }` and push 'sup' to `P3_PAINT_ORDER`. Register `P3_PAINTS[ship + '.sup']` for each ship
   **explicitly**, because the Phase 3 generation loop (L5567) has already run when the 3.5 region loads.
   The locked-swatch hint in `p3bHangarPaints` reads "Supporter Pack (Store)". The Hangar paint row grows from
   5 to 6 swatches (`shot.js` hangar-paints check). A ship added later (the Corsair) registers its own
   '.sup' paint, and Phase 4.4 grants it to Supporter owners.
9. Tooling: `pacing.js` (12.4), `dailies.js`, the `shot.js` fixture and A screens, `analyze.js` 9.1 rename,
   bot profile flags.

**Done when:**
- `node --check` passes on every script;
- `saves.js` passes for every fixture, failure injection and downgrade;
- `shot.js` A screens pass with 0 console errors;
- the gem text check passes;
- a 40-wave soak passes for each ship;
- `dailies.js` passes 30/30.

### 14.2 3.5-B: caps, late hands, build view, combination guide (builder 2, after A is merged)

Order of work:
1. `p35bCaps`, the Reaper rule patch and the Spare Hardpoint patch (7.5).
2. The passive gate in `cardPool` (B1), the slot line (B5) and the card tags (B4).
3. Late cards (B2, B3, B6): Overflow and Ability Tune (stacks in `p.p35of` and `p.p35tune`).
4. Pause strip (B8, B9), the Build view and the Combos tab (B10, B11), and the two-column desktop layout.
5. `shot.js` B screens, including the 640×360 pause scroll, plus `analyze.js` late-card stats and the bot's
   late-card valuation.

**Done when:**
- the B `shot.js` checks pass at 360×640, 640×360 and desktop;
- the soaks pass;
- `NOVA.p35b.caps` is right for the 7 fixtures;
- a scripted Reaper run reaches wave 40 with only real decisions or late cards (no filler before wave 35).

### 14.3 Interface between A and B

| A provides | B provides |
|---|---|
| `save.p35.hp {w,p,a}`, `p35InPool(k)`, `p35ApplyPlayer(player)` (calls `p35bCaps(player)` when defined), `player.abil` objects `{key, abil, level, _cd}`, `P35_ABIL`, `p35AbilCd(a, p)` (cooldown, which reads `p.p35tune[key]`), the Tune math inside the tick (+25% damage and −8% cooldown per stack; Chrono +0.4 s, Midas +1.5 s), `NOVA.p35.give/equip/level` | `p35bCaps`, `p35bPassOk`, `p35bLateCards`, `p35bApply` (writes `p.p35of` and `p.p35tune`), `p35bTag`, `p35bSlotLine`, `p35bRenderPause`, `p35bOpenBuild`, `NOVA.p35b` |

### 14.4 After both builders

Then comes **tuning** by one tuner, using section 12 (bot library, bands, pacing, R recomputed). Then **two
reviews**, a code review and a UX review, as in Phase 3, with fixes. Then **deploy**: the Pages workflow
rebuilds `nova-survivor.html`, and the offline single-file build is tested over `file://`. Phase 4 builders
start only after 2.2 is deployed, because the weekly's fixed loadout, the store SKUs and the Corsair all
build on it.

Size: A is about 900-1,100 lines and B about 600-800. Tuning takes 2-3 days.

---

## 15. Risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | Migration credits twice or loses gems | deep-copy swap, `p35v` guard, untouched backup, exact `saves.js` expectations, failure injection (13.1) |
| 2 | Abilities are free power from wave 1 and flatten the run | `ABIL_DMG_K`, per-ability kill-share gates, combined ≤ 25%, the Midas coin gate, off in PURE |
| 3 | The 3-weapon first session feels thin | `fresh35` band; Phase 1b playtests (D2). Fallback for the owner: after Phase 4.4 adds 2 weapons, Vanguard may bring a 4th (Mine Layer) and the Corsair only the Harpoon. |
| 4 | Caps feel like a nerf to existing players | grandfather 6 + 6 and the pool; `vet35` band ±8 pp |
| 5 | Coin inflation from the clocks or R | `ref` clamp; pacing bands; R only goes up; meta costs are exponential, so +20% income ≈ +1 meta level |
| 6 | A gem mention survives | the `shot.js` text regex on every screen, plus a reviewer grep of `-i gem` in index.html and game.js, reviewed line by line (internal XP-orb names allowed) |
| 7 | Old tools read `rec.gems` or `adGemsLeft` | the alias stays one version; `analyze.js` reads v3 and v4 |
| 8 | Revenue mix shifts (gem packs gone) | #19 revenue lines updated; ARPDAU measured at soft launch (Phase 4 exit tests) |
| 9 | Downgrade loop (2.1 writes 25 gems, 2.2 converts them) | accepted: needs a 2.1 build on the same storage origin and pays 3,000 coins per loop; logged in `p35.late`. The conversion is capped at 25 gems per boot (`P35_LATE_CAP`, release fix F2), so gems bought or ad-earned in a 2.1 build never become coins; `p35.late` logs the raw count |
| 10 | Pause card height on short screens | the overlay scrolls; `shot.js` at 640×360 asserts Resume is reachable |
| 11 | Upgrades gets longer (4,606 px + ~700) | Hardpoints sits right after meta, where players already look; no other change |
| 12 | Phase 4 drafts assume gems or ultimates | the Phase 4 spec second pass (17, last row) |

---

## 16. ROADMAP text

### 16.1 Decision log: new rows (after the 2026-12-06 row)

| Date | Decision | Outcome |
|---|---|---|
| 2026-12-13 | **Billing stays simulated** | Purchases stay simulated behind a provider-agnostic layer, so RevenueCat or our own serverless validator can plug in later. Rewarded ads get the same layer (AdMob later). |
| 2026-12-13 | **No analytics until soft launch** | The consent prompt, event schema and a no-op sink ship now. While no provider is configured, the prompt stays hidden and Settings says no data is collected. |
| 2026-12-13 | **Cloud save: transfer code** | An offline transfer code now (versioned, compressed, checksummed, with a backup before import and undo). Play Games saved games come later. |
| 2026-12-13 | **Ultimates become abilities** | The 7 ultimates leave the level-up cards and become abilities equipped in Loadout. There is 1 slot, up to 3 bought with coins, and levels 1-10 bought with coins. Lifetime quests still unlock them, and variants carry over. They are off in ★ PURE runs and allowed in clean runs. |
| 2026-12-13 | **Weapons are bound to ships** | Owning a ship adds its weapons to every ship's level-up pool. Vanguard brings Blaster, Nova Pulse and Aegis Shield, and each other ship brings its signature weapon. Saves from before 2.2 keep all 7 weapons. |
| 2026-12-13 | **Every ship costs coins** | Specter costs 24,000 coins and Sovereign 60,000, tuned by the pacing model. No ship is ever sold for real money. |
| 2026-12-13 | **Per-run caps and a build view** | Runs start with 4 weapon and 4 passive slots, raised to 6 + 6 by coin Hardpoints. Modules stay outside the caps, and full caps deal Overflow and Ability Tune cards. Pause shows the build and an evolution guide. Saves from before 2.2 keep 6 + 6. |
| 2026-12-13 | **Gems phased out** | **No premium currency.** Every gem reward now pays coins, scaled to the player's run income. Balances convert at 1 gem = 120 coins, and gems spent on Specter or Sovereign are credited. Everything bought with gems stays owned. Real money buys only Ad-Free, the Supporter Pack, ×2 Coins and Fast Forward (simulated). |

### 16.2 Decision log: rows to update

- **#19 Monetization**, Outcome. Keep "Sell breadth, not power. Retire paid power and paid random items
  before real billing ships. Refund earned gems spent on retired items." Replace the revenue sentence with:
  "Revenue comes from opt-in rewarded ads, the Ad-Free Pass, the Supporter Pack, ×2 Coins, Fast Forward
  speeds above real time, and cosmetics. There is no premium currency, and no ship, weapon or power is sold
  (updated 2026-12-13)."
- **#15 Clean runs**, Outcome: "Gem ships are allowed." becomes "Every ship is allowed (all are
  coin-priced)."
- The note "How #15 is implemented": "×2 Coins is the only boost still sold" stays. "Gem ships are allowed."
  becomes "Every ship is allowed."
- "Accepted with the roadmap" row: #8 "gem ships are balanced as sidegrades" becomes "late ships are balanced
  as sidegrades". #17 "the special-weapons menu gets something to buy (Phase 3)" stays (done; now the
  abilities list).

### 16.3 New section, between Phase 3 and Phase 4

```markdown
## Phase 3.5 — Build identity  `[ ]`  (~2-3 weeks; spec `docs/phase35-build-identity.md`)

- [ ] 3.5.1 Ultimates become **abilities**, equipped in Loadout (1 slot; 2 and 3 for coins), levelled 1-10 with
      coins, unlocked by the lifetime quests; variants carry over; off in ★ PURE runs.
- [ ] 3.5.2 **Ship-bound weapons:** each ship adds its weapons to every ship's level-up pool (Vanguard: Blaster,
      Nova Pulse, Aegis Shield). Saves from before 2.2 keep all 7.
- [ ] 3.5.3 **Every ship costs coins** (Specter 24,000, Sovereign 60,000). No ship is sold for money.
- [ ] 3.5.4 **Hardpoints:** 4 weapon + 4 passive slots per run, up to 6 + 6 for coins; Overflow and Ability Tune
      cards keep late hands meaningful.
- [ ] 3.5.5 **Pause build view** with slot usage and a combination guide (evolution recipes with this run's
      progress, in the codex hint style).
- [ ] 3.5.6 **Gems phased out:** rewards pay coins scaled to run income, gem prices become coins or a few
      simulated real-money items, balances convert at 1 gem = 120 coins, with a backup and a one-time notice.

**Exit tests:** fresh saves pass wave 10 in ≥ 75% of runs with 3 weapons; mid clears 70-90%; abilities ≤ 15%
of kills each and ≤ 25% together; Midas ≤ +30% coins/min; a real decision every ≤ 90 s through wave 40 under
the caps; the pacing model puts Specter at 4-7 h, Sovereign at 8-13 h and 40-52 unlocks in 20 h; every save
fixture migrates exactly once with exact credits; no screen mentions gems (bot, `saves.js`, `shot.js`).
```

### 16.4 Phase 4 (heading and items; the Phase 4 spec's second pass finalizes the text)

```markdown
## Phase 4 — Breadth and cadence  `[ ]`  (~4-6 weeks after 3.5, then ongoing)

- [ ] 4.1 A provider-agnostic purchase and rewarded-ad layer with simulated providers, an entitlement ledger,
      restore and refund handling, and a README guide for RevenueCat or our own validator (verify before use).
      Catalog: Ad-Free, Supporter, ×2 Coins, Fast Forward Pack. An offline **transfer code** for moving a save.
- [ ] 4.2 Analytics plumbing with no provider: consent prompt (hidden until a provider exists), event schema,
      no-op sink, Play data-safety drafts.
- [ ] 4.3 A weekly seeded challenge with a fixed fair loadout, a result code and a local rivals list. No
      countdowns, no penalties for missing a week.
- [ ] 4.4 Content drop 1: the Corsair (coin-priced) with two new weapons, salvage beacons, cache carriers and
      Board feats; drops 2-3 on a calendar.
- [ ] 4.5 Cosmetics and an evergreen season log (Flight Log): earned by play, never expiring, no paid track.

**Soft-launch note:** analytics stay off until the soft launch. At soft launch the owner picks a provider, the
consent prompt turns on, and the data-safety form switches to the "with provider" draft. D1 and D7 need it.

**Exit tests:** soft-launch D1 near 26-30% and D7 measured against the 4% median and 12% top decile.
ARPDAU and conversion for the breadth store. Store reviews free of pay-to-win complaints (analytics,
store).
```

### 16.5 Deferred items (every unfinished item from Phases 0-3 and the Launch track)

Phase 0 has no open items. Every other unfinished line, open note and owner-only task:

| # | Item | From | Status and owner | Lands in |
|---|---|---|---|---|
| D1 | Frame rate at wave 40 on a ~$150 Android phone | 1a exit test | owner-only | before soft launch |
| D2 | 5-10 moderated first-session playtests at 1.0× and 0.67×, then lock the default speed | 1b | owner + playtesters | after 3.5 ships (also validates the 3-weapon, 4 + 4 first session) |
| D3 | A signature hazard or objective per sector (asteroid field, salvage, risk beacons) | 1a Later | open | salvage beacons in drop 1 (4.4); asteroid field drop 2; risk beacons drop 3 |
| D4 | Playtester run logs for the Phase 2 exit tests | 2 | needs playtesters (D19) | ongoing; required before soft launch |
| D5 | Forks for all 7 weapons | 2 Later | 3 of 7 done (Nova, Orbs, Rail) | drop 1: Blaster, Homing Swarm; drop 2: Scatter Cannon, Aegis Shield |
| D6 | Elites that carry caches | 2 Later | open | drop 1 (cache carriers) |
| D7 | "Super modules" from card pairs | 2 Later | open | drop 3 |
| D8 | Trade-off cards, including crit damage | 2 Later | **done** in Phase 3 (Overdrive, Heavy Rounds, Salvager, Lethal Focus) | close the line |
| D9 | A between-sector refit | 2 Later | open | drop 2 |
| D10 | A salvage beacon that banks one module per run | 3 Later | open | drop 1 |
| D11 | Sector mutators | 3 Later | open | drop 2 |
| D12 | Cosmetics | 3 Later | open | 4.5 Flight Log; Starlight paints in 3.5 |
| D13 | The 20-hour unlock test on real players (≥ 5 playtester `unlockLog` exports) | 3 | needs playtesters | re-run after 3.5 with the new pacing; before soft launch |
| D14 | Glass Hull pays the bot +25-33% coins/min (it picks Bounty Uplink more under it) | 3 tuner note | open | 3.5 tuning re-measures it. Over +15% (its own +10% plus noise), Glass Hull's coin bonus drops to +5%. |
| D15 | A Midas pilot does worse under Horde | 3 review note | superseded | 3.5: Midas is now an ability; the Midas gate runs under Horde (12.3) |
| D16 | The alive count exceeds the cap by up to 5 (203-205 vs 200) | 3 tuner note | open | 3.5 tuning: document it as headroom (splitter children and escorts spawn past the cap); soaks assert ≤ cap + 5 |
| D17 | Ultimates lack late scaling | 3 open | addressed by 3.5 | ability cooldowns scale with fire rate (up to ÷1.4), plus Ability Tune; gate "waves 31-40 share ≥ 0.7× waves 1-30" |
| D18 | The GitHub Pages build as a free demo linking to the Play listing | Launch | needs the listing URL (owner) | soft launch |
| D19 | A Discord server or subreddit for playtesters and run logs | Launch | owner-only | now (feeds D2, D4, D13) |
| D20 | A Play soft launch in 1-2 small markets with analytics live | Launch | owner; needs D24 | after Phase 4-A |
| D21 | A store page: short-run hook, 15-second clip, "no energy, no hard paywall, no premium currency" | Launch | owner (assets) | before global launch |
| D22 | Play Console: developer account, merchant profile, app signing, testing tracks | owner-only | open | before soft launch |
| D23 | Content rating (IARC questionnaire; PEGI 2026 rules on reward loops) and the Data safety form | owner-only | drafts in Phase 4.2 | before soft launch |
| D24 | Provider choice: billing (RevenueCat or own validator), ads (AdMob + UMP consent), analytics | owner-only | the layers are provider-agnostic | before soft launch |
| D25 | A privacy policy URL | owner-only | open | before soft launch |
| D26 | Real billing with receipt validation | old 4.1 | deferred (2026-12-13) | after D24 |
| D27 | Play Games saved games (cloud save) | old 4.1 | deferred; transfer code now | after soft launch |

---

## 17. Owner confirmations (defaults used in this spec)

| # | Decision | Default (recommended) | Alternative |
|---|---|---|---|
| 1 | Gem → coin rate | **R = 120**: the clock-equivalent rate of ~108, rounded up | 100 (simpler message) |
| 2 | Credit for Specter or Sovereign bought with gems | **full: 96,000 / 180,000 coins**, ship kept | net of the new price: 72,000 / 120,000 |
| 3 | Ship prices | **Specter 24,000, Sovereign 60,000** (tuner range 15-35k / 40-90k); Corsair 40,000 later | — |
| 4 | Vanguard's pool | **Blaster, Nova Pulse, Aegis Shield** (3 weapons under a 4 cap in the first session) | after drop 1: a 4th (Mine Layer) for Vanguard |
| 5 | Grandfathering (saves with ≥ 1 run) | **all 7 weapons, 6 + 6 caps, ability slot 2 if ≥ 2 abilities unlocked** | weapons only; caps from 4 + 4 like new players |
| 6 | Ability slots and levels | **max 3; slots 6,000 / 40,000; Lv 1-10 at 300 · 1.45^(L−1)** (18,219 per ability) | max 2 |
| 7 | Hardpoint prices | **1,500 / 3,000 / 12,000 / 20,000** (passive 5, weapon 5, passive 6, weapon 6) | — |
| 8 | What counts as a passive | **stat cards, amplifiers, Lethal Focus, trade-off cards; not Overcharge, forks or modules** | amplifiers free (attached to their weapon) |
| 9 | Pure runs | **abilities off and base caps 4 + 4** (Hardpoints are coin upgrades) | caps kept in pure runs |
| 10 | ×2 Coins | **$2.99, money only**; owners keep it; off for clean runs | retire it from sale (owners keep it) |
| 11 | Fast Forward | **coins (40,000 / 120,000) or the $2.99 pack** | money only |
| 12 | Gem revive | **removed**; the ad revive stays (1 per run) | — |
| 13 | Daily rewarded ad | **Free Coins, 3 a day × 5 ge** (coins, not keys: keys from an Ad-Free tap would be paid random items) | — |
| 14 | Supporter Pack's 150 gems | **Starlight paint for every ship**; current owners get it too | — |
| 15 | Reward scaling | **ge × max(8, 0.0125 × run income)**: rewards grow with the player | fixed coin tables per career stage |
| 16 | Midas as an ability | **support: rush 7.5 s per 30 → 22 s, ≤ +30% coins/min** | — |
| 17 | The notice | **every save with ≥ 1 run, once** | — |
| 18 | USD list prices | **Ad-Free 3.99, Supporter 4.99 (0.99 upgrade), ×2 Coins 2.99, Fast Forward Pack 2.99** | — |
| 19 | The 2.1 downgrade loop | **accepted** (logged, tiny; capped at 25 gems per boot since the release fixes, section 19) | keep a `gems: 0` tombstone in the save |
| 20 | Phase 4 follow-ups | the weekly's fixed loadout (5 + 5 caps, a lent ability of the week at Lv 5), the Corsair coin price, the store SKUs above | settled in the Phase 4 spec's second pass |

---

## 18. Tuned values (tuner addendum)

The body above is the spec as written before tuning, and it stays the design record. This section lists what the
tuner changed (spec value → tuned value, and why) and what the 12.5 knobs could not reach. The measurements, the
commands and the full before/after tables are in `tools/bot/README.md`, "Phase 3.5 tuning". The baseline is 8ada8cb
(both builders' finished build). The tuning took three rounds:
- round 1 (a1cbd53) and round 2 (b4c39f2) change the game;
- round 3 (60cd71d) changes only the pacing model.

Bot runs are deterministic per seed, ship and build. Every clear rate is at the 12.1 sample size with a Wilson 95%
interval, and every kill share and ratio has a bootstrap 95% interval over runs.

### 18.1 Knobs changed

| Knob (12.5 order) | Spec | Tuned | Why |
|---|---|---|---|
| 1 · `ABIL_DMG_K` | 0.6 | **0.8** | K alone cannot pass: at the range floor 0.4, solo Meteor only reaches its 15% cap (15.0%) and `strong35` stays over 25% (25.3%). Every cut of K or of casts lost the late waves first, because the hits stop killing tanky enemies: the late-scaling ratio went 0.69 → 0.57 from K 0.6 to 0.4 (n = 20). Fewer, bigger casts (K 0.8, the top of the range, with longer cooldowns) pass every share cap and keep the ratio where it was (0.65 → 0.63 [0.58-0.68] at n = 40; see 18.3). |
| 2 · Tempest `cd0 → cd10`, `flMax` | 4.5 → 3.2 s, 5 | **8.5 → 8 s, 3.5** | Tempest Lv 2 carried `early35` (57%, band 20-50%; 20% with no ability), and at Lv 10 it was the largest part of `strong35`'s 31.9% (cap 25%). Round 1 tried 9.5 → 9 s at `flMax` 5. Under it Nova Pulse's `mid35` kill share fell below the 8.2b bar (21% against 26% at n = 40; 24.1% against 24.2% at n = 80), probably because fewer chain hits leave fewer enemies for Nova to finish. At 8.5 → 8 s and 3.5, Nova is back at 28% (n = 40 and n = 80). |
| 2 · Meteor Strike | 6 → 4.2 s, `flMax` 5 | **13.2 → 9.25 s, 4.5** (18.4: 14.2 → 10 s) | Solo Lv 10 kill share 22.5% (cap 15%). Longer cooldowns alone stop at about 15%, because each cast lands on a denser crowd (9.75 s gave 15.5%). `flMax` 4.5 trims the radius 260 → 249 and the damage formula 345 → 322.5: 14.5% [13.8-15.3]. |
| 2 · Singularity | 9 → 6.3 s | **18 → 12.6 s** | Solo Lv 10 share 18.7% (cap 15%), and room under `strong35`'s 25% cap (Meteor + Tempest + Singularity at Lv 10 took 31.9%). |
| 2 · Annihilation | 14 → 10 s | **19 → 13.5 s** | Keeps its damage per second at K 0.8 (solo 11.2% → 11.0%). |
| 2 · Cryo Nova | 7 → 5 s | **8 → 6 s** | K 0.8 raised its damage × 1.33, and the Lv 10 clear lift went from +10 to +12.5 pp (cap +12). At 8 → 6 s: +5.0 pp [−10, +20], 3.2% of the kills. |
| 2 · Midas Protocol | 30 → 22 s | **72 → 54 s** (rush 7.5 s) | +64% coins/min at Lv 10 (cap +30%). The effect is linear in rush uptime: 34% → 14% gives +26% (Horde +23%), and the clear rate stays within 10 points (−5; Horde ±0). Owner confirmation 16's "30 → 22 s" becomes 72 → 54 s, the same rule with a cap it can meet. |
| 3 · Specter price | 24,000 | **35,000** coins | 12.4 Specter 4-7 h: 2.9 h at 24,000 (baseline library, 40% fund). The top of the tuner range is needed even with a lower fund (row 6). |
| 3 · Sovereign price | 60,000 | **80,000** coins | 12.4 Sovereign 8-13 h: 6.5 h at 60,000 (baseline library, 40% fund); 9.8 h at 80,000 (final library, 25% fund). |
| 6 · ship-fund share (model only) | 40% | **25%** | The last knob, and it lives only in `pacing.js`; the game is not changed by it. On the 160-run library the 40% fund puts the Specter at 3.8 h even at 45,000 coins, and at 30% it needs 40,000-45,000, above the range. At 25%: Specter **4.3 h**, Sovereign **9.8 h** (96-run spec set: 4.7 / 10.6 h). |

Per cast at Lv 10 (× the run's damage):
- Tempest: 14 chains × 78 every 3.2 s → 11 × 82 every 8 s.
- Meteor: radius 260, 207 every 4.2 s → radius 249, 258 every 9.25 s.
- Singularity: implodes for 112 every 6.3 s → 149 every 12.6 s.
- Annihilation: 189 every 10 s → 252 every 13.5 s.
- Cryo: 26 every 5 s → 35 every 6 s, freeze unchanged (3.0 s).

Damage per second against the spec values, at Lv 1 / Lv 10:
- Tempest × 0.71 / × 0.33
- Meteor × 0.61 / × 0.57
- Singularity × 0.67 / × 0.67
- Annihilation × 0.98 / × 0.99
- Cryo × 1.17 / × 1.11 (freeze uptime × 0.88 / × 0.83)

Fire rate still shortens the `fr` cooldowns by up to × 1.4. The tooltips (`p35AbilStats`) read the constants, so the text
follows. Ship purchase credits for 2.1 saves are unchanged (full: 96,000 / 180,000 coins, independent of the price),
and a gem balance that bought a ship at 800 / 1,500 gems still buys it (96,000 ≥ 35,000; 180,000 ≥ 80,000).

### 18.2 Knobs kept, and why

- **Hardpoint prices** (1,500 / 12,000 · 3,000 / 20,000 · 6,000 / 40,000): every Hardpoint time is in band (P1 1.0,
  W1 1.3, A1 1.8, P2 2.9, W2 4.7, A2 7.7 h). Raising them by 50% pushes A2 past 10 h, and not one unlock leaves the
  20 h count.
- **Ability level cost** (300 · 1.45^(L−1)): 500 · 1.55 changes nothing but the levels (6.65 at 10 h, still ≥ 4). No band
  needs it.
- **Overflow** (0.5×, ⌈max / 2⌉ stacks) and **Ability Tune** (+25% / −8%): late cards come only once the regular pool is
  exhausted. Before w40 that never happens at `late35`, `strong35` (rung 0 and 10) or `vet35`, and it happens in 2 of 40
  `mid35` runs, so these values cannot move a band. The cadence misses sit in hands that the regular pool still fills
  (18.3).
- **`GE_K`, `GE_FLOOR`, the ref clamp, R**: the clocks are about 15% of a player's coins. GE_K 0.0125 → 0.009 moved no ship
  or Hardpoint time. The R check passes (88.9 coins per ge on the 160-run library and 81.6 on the 96-run set, both
  ≤ R = 120), so R stays 120.
- **Chrono Field** (12 → 9 s): its Lv 10 lift is +10 pp (cap +12).

### 18.3 Not met with the 12.5 knobs (owner / spec decisions)

Each item lists the evidence, why the 12.5 knobs cannot reach it, and a recommendation. Nothing listed as fixed in 12.5
was changed.

1. **`late35` late-scaling ratio** (gate ≥ 0.7; fixed in 18.4, item 1):
   - **Evidence.** 0.65 [0.60-0.70] before, **0.63 [0.58-0.68]** after. Ten K / cooldown / `flMax` sets gave 0.52-0.69
     (n = 20-40), none of them above the baseline.
     - Tempest's chain hit stops killing grunts at about w21 (grunt HP 180 at w20, 405 at w35). From w26 its share is
       about 5% whatever the knobs.
     - Meteor holds its share: its own ratio is about 0.9.
   - **Why the knobs can't reach it.** The spec's late lever (D17, Ability Tune) never reaches the player before w40 at
     `late35`, because 7.4 deals late cards only once the regular pool is exhausted.
   - **What-ifs** on a scratch copy:
     - One Tune stack per equipped ability at w31, w34 and w37: ratio **1.22** [1.14-1.31], share 21.5% (cap 25%).
     - One stack at w31 only: **0.87** [0.82-0.92], share 18.6%.
   - **Recommendation:** deal one Ability Tune per equipped ability from w31 (a 7.4 rule), or accept 0.6 as the gate.
2. **`strong35` at Threat 10** (band 5-40%, n = 20; band reset in 18.4, item 4):
   - **Evidence.** 75% [53-89] before, **50% [30-70]** after. The same pilots with no ability clear **45%** [26-66]. The
     band sits below the no-ability floor, so the abilities would have to be a net loss to reach it.
   - **Why the knobs can't reach it.** The ladder and the enemies are fixed this phase.
   - **Recommendation** (owner): move the band to about 30-60%, or make rung 10 harder in the 4.x ladder pass.
3. **`early35` decision cadence** (8.1: max gap ≤ 90 s in ≥ 80% of the runs that reach w40, per profile and for the Reaper
   alone; fixed in 18.4, item 2):
   - **Evidence.** 78% before (Reaper 69%), **67%** after (Reaper 70%; 80 runs: 73%).
     - Every gap over 90 s is a Reaper run between w25 and w39.
     - Its weapon cap is 3 (4 + 4 base caps, Reaper −1) and all three weapons are maxed.
     - Its hands hold only passive cards, which the regular pool can still fill. That is one category, so not a decision
       by the 8.1 metric.
   - **Why the knobs can't reach it.** Overflow is itself a stat card, and late cards (Overflow, Tune) are not dealt while
     the regular pool fills the hand.
   - **Recommendation** (7.4): a hand whose cards are all one category swaps one card for a late card of another category,
     Ability Tune when an ability is equipped. The alternative is a Reaper weapon cap of 4 below the first weapon
     Hardpoint, which is an owner decision because it touches the base caps and a ship rule.
4. **`mid35` ship spread** (best − worst ≤ 25 pp; see 18.4, item 3):
   - **Evidence.** 13 pp before, **50 pp** after (n = 8 per ship: Sovereign 4/8). Over 32 seeds the Sovereign clears
     78% (baseline), 72% (round 1) and 72% (round 2), against 100% for the Bastion and the Reaper in every build.
     - The gap comes from the Sovereign's rule (Decree: 4 cards, but no base Reroll or Skip, coin rerolls at double
       cost, no fire-rate or XP bonus), not from the abilities.
     - At n = 8 per ship the gate also swings by two runs.
     - The paid-ship check (Specter / Sovereign ≤ best early ship + 5) passes.
   - **Why the knobs can't reach it.** Ship rules are not a 12.5 knob.
   - **Recommendation** (owner): review the Sovereign rule (for example, give back the base Skip), and read the spread at
     n ≥ 24 per ship.
5. **`vet35`** (band 73-89%; read at n = 80 in 18.4, item 4):
   - **Evidence.** 85% before, **90% [77-96]** after.
     - With no ability the same profile clears 85% [71-93], so its one ability (Tempest Lv 1) can only add 0-5 points.
     - The band's top is one run above the floor.
     - Over 80 runs (seeds 1-16): **88% [78-93]**, in band.
   - **Recommendation** (spec): read vet35 at n = 80, or widen the band to 75-92%.
6. **Counted unlocks and Board feats at 20 h** (40-52 and 12-19; bands set to the content in 18.4, item 4):
   - **Evidence.** **54** and **21** after (54 / 21 before).
     - A 3.5 player completes every Board feat but Ghost Protocol (t4_specter) by about 10 h (the Sovereign feat comes
       last, at 10.1 h).
     - At 20 h the unlock count is the catalogue minus one or two items.
   - **Why the knobs can't reach it.** No price inside the 12.5 ranges keeps three items locked at 20 h without breaking
     the ship and Hardpoint time bands: Hardpoints +50% still gave 53 and pushed A2 past 10 h.
   - **Recommendation** (spec): set the bands to the content (unlocks 45-56, feats 15-21), or raise the Board tier
     thresholds (`--tierNeed`, a content change).

Smaller notes:
- **8.2b at `mid35`.**
  - At n = 40, Aegis Orbs holds 26.5% of the kills against a 26.7% bar (0.6 × Missile's 44.4%, which is only 8 runs).
    The baseline passed by the same margin (24.0 vs 23.8).
  - At n = 80 all three pass: Nova 28.0%, Orbs 27.8% and Rail Beam 40.2% against a 25.1% bar.
  - Read 8.2b at n = 80, because its bar rests on the few runs that take Missile.
- **`mid35` at n = 80.** The clear rate is 91% [83-96], at the band's top. With no ability the base clears 85%.
- **Weapon slot 6.** W2 (weapon slot 6, 20,000 coins) adds nothing at the bot's play: the bot gets weaker when it fills
  slot 6 (`tools/bot/README.md`, "The bot's 6th weapon"). Playtests should check whether players feel the same.
- **Tempest Lv 10.** At round 1, solo Tempest Lv 10 cleared 7.5 points below no ability (McNemar p 0.45); after round 2:
  +5.0 pp [−7.5, +17.5]. Both are inside the noise at n = 40.

### 18.4 Follow-ups (2026-12-20)

After the tuning the owner took up the 18.3 recommendations: items 1, 3 and 4 (here items 1-3), and a second reading of
the borderline bands of items 2, 5 and 6 (item 4). Item 5 reads the final build's bands, gates and checks. This comes on
top of the 2026-12-18 coin decision (section 19). Each change below is the smallest that passes its gate. The commands
and the full tables are in `tools/bot/README.md`, "Phase 3.5 follow-ups". Measurements as in 18: deterministic bot runs
per seed, ship and build, Wilson 95% intervals for clear rates, bootstrap 95% intervals for kill shares and ratios;
"before" is the tuned build (t2 runs, b4c39f2 / d11b09d).

#### 1. Ability Tune from wave 31 (7.4; closes 18.3 item 1)

- **Rule (7.4, new).** From wave 31 an equipped ability with Tune stacks left can come as an Ability Tune card in a regular
  hand. Every dealt hand (the level-up's hand and each reroll) deals each such ability with chance `P35B_TUNE_P` = **0.2**
  (one random number per hand), and a hand holds at most one Tune card from this rule. The card takes the place of the
  hand's lightest card, as the early-weapon guarantee does, never the locked card. It stays a choice: it can be taken,
  skipped, locked or rerolled past, never banished. An exhausted hand still fills with every late card before the fillers.
  Before wave 31 the rule draws no random number, so a run deals exactly as before up to wave 30: all 40 `late35` runs
  matched the old build's kills at w30. Knobs `P35B_TUNE_W0` (31) and `P35B_TUNE_P`; code `p35bTuneDeal` and the
  `p2DealHand` hook `p35bHand` (B region).
- **Bot (12.1).** Tune scored 8 (damage) / 4 (Chrono, Midas), which only had to beat the fillers of an exhausted hand. In a
  regular hand 8 never wins: 0 Tune stacks in 40 `late35` runs at P 0.15 (ratio 0.62). From wave 31 the bot now scores a
  damage ability's Tune **55**: above any weapon level (45-52) and stat card, below Overcharge (58), a fork, an evolution or
  an emergency repair. That is the what-if's player, who takes Tune when it is offered in the last sector. Chrono scores
  **41** (the −14 of a weapon without damage) and Midas **12** (a coin card). At 49, the score of an ultimate's level card
  in Phase 3, the bot takes 1 Tune offer in 5, and even a Tune card in every hand (P 1/3) reaches only 0.70 [0.65-0.76].
  Before wave 31 Tune keeps 8 / 4 (item 2 says why).
- **Meteor makes room.** Solo Meteor Lv 10 sat at 14.5% (cap 15%). The chance is per ability, so a solo Meteor gets about as
  many Meteor Tunes as `late35`'s Meteor, and every chance that lifts the ratio adds 1 pp to it: 15.4% at P 0.10 and 15.6%
  at P 0.15, where the ratio is 0.67 and 0.72. Meteor's cooldown goes up 8%: 13.2 → 9.25 s becomes **14.2 → 10 s**
  (`flMax` 4.5 unchanged). At +6% (14 → 9.8 s) solo Meteor stays at 15.2% (P 0.20); at +13% (14.5 → 10.5 s, P 0.15)
  it drops to 13.0%.
- **Deal-chance sweep** (`late35`, n = 40, bot 55): P 0.10 → 0.9 Tune stacks per run, ratio 0.67; P 0.15 → 2.0, 0.72;
  P 1/3 → 3.3, 0.87. With Meteor at 14 → 9.8 s: P 0.15 → 0.75, P 0.20 → 0.76.
- **Results** (n = 40 = seeds 1-8 × 5 ships; solo profiles at mid35's base):

  | Gate (12.3) | Before | After |
  |---|---|---|
  | `late35` late-scaling ratio (≥ 0.7) | 0.63 [0.58-0.68] | **0.75** [0.68-0.81] |
  | `late35` all equipped abilities (5-25%) | 13.8% | 14.3% [13.5-15.2] |
  | `strong35` all equipped abilities (≤ 25%) | 22.2% | 21.5% [20.2-22.7] |
  | solo Meteor Lv 10 (≤ 15%) | 14.5% | 14.2% [13.4-14.9] (80 runs: 14.3%) |
  | solo Singularity / Annihilation Lv 10 (≤ 15%) | 12.6% / 11.0% | 13.6% / 12.0% |
  | Midas Lv 10 coins/min vs no ability (≤ +30%), clear rate (≥ −10 pp) | +26%, −5 | +27.6%, −5 |
  | Tune stacks per run: `late35` / `strong35` / solo Meteor | 0 / 0 / 0 | 2.2 / 3.5 / 1.5 |

  The bot never takes Midas Tune (12) and rarely Chrono Tune (0.1 stacks per `late35` run). `late35` and `strong35` still
  clear 40/40. Tempest, Cryo and Chrono solo are read again in the final table (`tools/bot/README.md`).

#### 2. One-category hands (8.1; closes 18.3 item 3)

- **Rule (7.4 / 8.1, new).** When a dealt hand's cards are all of one category of the cadence metric (`p2RealLevelUp`: new
  weapon, weapon level, stat, amplifier, Overcharge, ability; fillers and forks don't count), its lightest card (never the
  locked card) is swapped for a card of another category: a regular pool card the draw passed over, else a late card (in
  practice an Ability Tune for an equipped ability with stacks left; Overflow is a stat card). The swap draws one random
  number only when it happens: a hand that already holds two categories is dealt exactly as before (cards and random
  draws), as B did for the late-card hook. Code `p35bCat`, `p35bOneCat` in the `p35bHand` hook.
- **Bot.** With Tune at 55 at every wave, the bot took the swapped-in Tempest Lv 2 Tune over every stat card: the three
  stacks were gone after three such hands, the Reaper's stat-only hands came back (`early35` cadence 67%, Reaper 59%), and
  `early35` lost 11 pp of clears (29% [20-39] against 40%). Before wave 31 the bot keeps the 12.1 value (8 / 4): it keeps
  building its passives, so the Tune card stays in the pool as the hand's second category. From wave 31 it scores 55 as in
  item 1. Item 1's gates hold on the item 1 + 2 build (the swap changes some hands before w31, so these are new samples):
  `late35` ratio 0.78 [0.73-0.82], all equipped 14.8%; solo Meteor 13.6% [12.8-14.4].
- **Results** (`early35`, n = 80 = seeds 1-40 × Vanguard and Reaper; cadence over the runs that reach w40):

  | Check (8.1, gate) | Before (tuned) | Item 1 only | Item 1 + 2 |
  |---|---|---|---|
  | max gap ≤ 90 s, all runs (≥ 80%) | 24/33 = 73% [56-85] | 26/36 = 72% [56-84] | **26/30 = 87%** [70-95] |
  | max gap ≤ 90 s, Reaper alone (≥ 80%) | 16/23 = 70% [49-84] | 15/24 = 63% [43-79] | **20/23 = 87%** [68-95] |
  | median gap (≤ 45 s) | 15.1 s | 15.1 s | 14.5 s |
  | clear rate (band 20-50%) | 33/80 = 41% [31-52] | 32/80 = 40% [30-51] | 28/80 = 35% [25-46] |

  The clear rate's change is inside the noise (paired against item 1 only: −5 pp [−21, +11]); the Reaper clears 21/40 (23/40
  before). The Reaper check (`soak.js --ship reaper --waves 40 --nofiller 35 --hp 0,1,0 --abil tempest:2`) passes: 45 hands
  before w35, all real decisions, none single-category, none with a filler.

#### 3. The Sovereign (12.2 ship spread; closes 18.3 item 4)

- **Base Skip and Reroll are inert for the bot.** Giving back the base Skip, then the base Reroll as well, left all 24
  Sovereign runs (`mid35`, seeds 1-24) exactly as they were: 10/24 each time, with the same coins and last waves. With four
  cards the bot's best card never falls under its reroll bar (20) or its skip bar (12), and it never pays for a reroll, so
  Decree's charge trade-offs never come into play at the bot's level. **Decree stays as the owner approved it:** 4 cards,
  no base Reroll or Skip, coin rerolls cost double, no fire-rate or XP bonus.
- **Do items 1-2 cost the Sovereign?** Sovereign only, `mid35`, seeds 1-48. "Paired" pairs the same seed against the tuned
  build:

  | Build | Clear | Deaths ≤ w30 / w31-40 | Paired vs tuned (only tuned / only this) |
  |---|---|---|---|
  | tuned (t2) | 35/48 = 73% [59-83] | 8 / 5 | — |
  | item 1 | 30/48 = 63% [48-75] | 8 / 10 | −10.4 pp [−18.8, −2.1] (5 / 0) |
  | item 1, bot scores Tune 5 lower per level under Lv 8 (took 0 stacks) | 32/48 = 67% [53-78] | 8 / 8 | −6.3 pp [−16.7, +4.2] (5 / 2) |
  | items 1 + 2 (shipped bot: 0.8 Tune stacks per run) | 29/48 = 60% [46-73] | 7 / 12 | −12.5 pp [−27.1, +2.1] (10 / 4) |
  | items 1 + 2, bot scores Tune 5 lower per level under Lv 8 (0 stacks) | 29/48 = 60% [46-73] | 7 / 12 | −12.5 pp (10 / 4) |

  - The deaths move into the last sector, where item 1 deals its Tune cards.
  - But from wave 31 the deal draws one random number per hand, so every later card, spawn and crit is a new random sample:
    these pairs are matched only up to w30.
  - The counter-test uses the final stats below. With Ability Tune dealt only to abilities at Lv 5 or more (so never at
    `mid35`, Tempest 4 and Chrono 3), the Sovereign cleared 33/48 against 36/48 with the deal on (only deal-on 4, only
    deal-off 1).
  - Over all these pairs the deal-on build lost 10 and won 4 (sign test p ≈ 0.18).
  - The bot's Tune value is not the cause either: the Sovereign clears the same whether the bot takes the Tune or not.
  - So any cost is under about 10 pp and not established, and no rule changes.
- **Why the Sovereign trails** (waves 31-40, seeds 1-24):
  - Every ship's damage keeps up with the incoming enemy HP (effective DPS ÷ incoming HP per second 0.98-1.05).
  - But the Sovereign takes **4.5%** of its max HP per second, against 1.0-2.3% for the other four (Bastion 1.0, Vanguard
    1.7, Specter 2.1, Reaper 2.3). Slow, and with a short pickup range, it gets caught.
- **One knob at a time** (Sovereign, `mid35`, seeds 1-48):

  | Stats (`SHIPS.sovereign.mods`) | Clear | Damage taken w31-40 (% max HP/s) |
  |---|---|---|
  | damage +10%, speed −10%, pickup −30% (before) | 29/48 = 60% [46-73] | 4.5 |
  | pickup −15% | 31/48 = 65% [50-77] | — |
  | pickup −15%, speed −5% | **36/48 = 75%** [61-85]; 96 runs: **70/96 = 73%** [63-81] | 3.4 |
  | pickup −15%, speed −5%, damage +15% | 34/48 = 71% [57-82] | — |

  The damage step adds nothing, as the late-wave numbers predicted, so it stays at +10%.
- **Shipped:** speed −10% → **−5%** and pickup range −30% → **−15%**; damage +10% and Decree are unchanged. The Hangar's
  stat chips read `SHIPS.sovereign.mods`, so they update themselves. The ship's line ("slow, short-ranged and short on
  rerolls") still holds.
- **Results** (`mid35`, seeds 1-48 for every ship). The other four ships' stats are unchanged, so their runs are the items
  1 + 2 build's:

  | Ship | Before (items 1 + 2) | After |
  |---|---|---|
  | Vanguard | 45/48 = 94% [83-98] | same |
  | Reaper | 43/48 = 90% [78-95] | same |
  | Bastion | 48/48 = 100% [93-100] | same |
  | Specter | 41/48 = 85% [73-93] | same |
  | Sovereign | 29/48 = 60% [46-73] | **36/48 = 75%** [61-85] (96 runs: 70/96 = 73% [63-81]) |
  | spread, best − worst (≤ 25 pp) | 40 pp [25, 54] | **25 pp** [12, 39]: passes at the edge (27 pp against the 96-run Sovereign) |
  | Specter / Sovereign − best of V/R/B (≤ +5 pp) | −15 / −40 | −15 / −25 |

  `mid35` as a whole clears 213/240 = 89% [84-92] (band 70-90%). At `late35` the Sovereign clears every run (24/24, seeds
  1-24), as the other four ships do (32/32, seeds 1-8), so it is not the best ship anywhere.
- **Not fully met.** The gate passes at seeds 1-48 but sits on its edge; across 96 runs the Sovereign trails the Bastion by
  27 pp. It still takes about 1.5× the damage of the next-worst ship (3.4% of max HP per second against 2.3%). If the owner
  wants margin, the next lever is the same one: speed −5% → 0, or +10% hull. That would cost the Sovereign its "slow" line,
  so it is an owner call. Damage does not help.
- **Release fix B1 (code review, 2026-12-20; section 20).** On fresh seeds 101-148 the review read the Sovereign at 32/48 =
  67% [53-78] against the Bastion's 48/48: spread 33 pp [20, 47], so the edge pass above was the luck of seeds 1-48. The
  Sovereign gets **+10% hull** (`mods.hp 0.10`); damage +10%, speed −5%, pickup −15% and Decree are unchanged, and the
  "slow" line still holds. Measured on new seeds 149-196, 48 runs per ship, no tuning on them:

  | Ship (`mid35`, seeds 149-196) | Clear |
  |---|---|
  | Vanguard | 46/48 = 96% [86-99] |
  | Reaper | 45/48 = 94% [83-98] |
  | Bastion | 48/48 = 100% [93-100] |
  | Specter | 44/48 = 92% [80-97] |
  | Sovereign, +10% hull | **34/48 = 71%** [57-82] |
  | Sovereign without it (same seeds) | 31/48 = 65% [50-77]; paired +6.2 pp [−7.2, +19.7] (7 runs cleared only with it, 4 only without) |
  | spread, best − worst (≤ 25 pp) | **29 pp** [16, 43]: **still over** on the point estimate |
  | Specter / Sovereign − best of V/R/B (≤ +5 pp) | −8 / −29: not the best ship |

  `mid35` as a whole: 217/240 = 90.4% [86-94] (band 70-90%; the review read 85% [79-89] on seeds 101-148). At `late35`
  (seeds 101-108) every ship clears 8/8, the Sovereign included. As the review asked, no further knob was tried: the
  remaining gap (the Bastion has cleared 144/144 across the three seed sets) is an owner call between speed −5% → 0, a
  Bastion trim and a wider band.

#### 4. Borderline bands, read again (18.3 items 2, 5 and 6, and the 8.2b note)

All on the final build (items 1-3).

- **`strong35` at Threat 10** (n = 40 = seeds 1-8 × 5 ships, was n = 20):
  - With abilities: **15/40 = 38%** [24-53]. Without any ability: **13/40 = 33%** [20-48]. Paired, the abilities add
    +5.0 pp [−17.5, +25.0] (11 runs only with them, 9 only without).
  - **Overflow is not the cause:** no Threat 10 hand ever held an Overflow card (0 of 80 runs). Those runs die or end
    before a passive is maxed and the pool runs dry.
    - `bot.js --overflow off` (`NOVA.p35b.ofOff`, which `p35bLateFor` reads) gives the same 40 runs, identical in kills
      per wave, coins and last wave.
    - So `P35B_OF_K` stays 0.5.
  - Per ship, with / without abilities (n = 8): Vanguard 2 / 2, Reaper 5 / 1, Bastion 2 / 7, Specter 1 / 1, Sovereign
    5 / 2.
  - **Band:** **30-60%** at n = 40, set by the no-ability floor (33% here, 45% [26-66] in the tuned build at n = 20). The
    ladder is fixed this phase, so a band that sits under the floor (5-40%) cannot read the abilities. Both bands pass at
    n = 40.
- **`vet35`** (n = 80 = seeds 1-16 × 5 ships):
  - **67/80 = 84%** [74-90], inside 73-89%. The first 40 runs read 80% [65-90].
  - The tuned build read 88% [78-93] at n = 80 (90% at n = 40). Paired, −3.8 pp [−13.8, +8.8] (8 runs only after, 11
    only before), within the noise.
  - The band stays ±8 pp around 81%, read at n = 80. The Sovereign clears 14/16 (12/16 before).
- **8.2b at `mid35`** (n = 80 = seeds 1-16 × 5 ships):
  - Nova Pulse 28%, Aegis Orbs 31%, Rail Beam 37% of kills when owned.
  - The bar is 0.6 × max(Blaster 24%, Missile 41%) = 24.6%, so all three pass. The tuned build read 28.0 / 27.8 / 40.2
    against 25.1.
  - 8.2a: the top pooled source is Aegis Orbs at 26% (≤ 40%).
- **Counted unlocks and Board feats at 20 h:** the bands are set to the content, **45-56** and **15-21** (were 40-52 and
  12-19).
  - `pacing.js` on the tuned build's 160-run library reads **54** and **21**, so both pass, and every other 12.4 check still
    passes (Specter 4.3 h, Sovereign 9.8 h, Hardpoint A2 7.7 h, longest gap 119 min). The final build's library reads 53
    and 21 (last bullet).
  - Why these bands:
    - 54 is the catalogue minus one or two items, and a 3.5 player finishes every Board feat but Ghost Protocol by about
      10 h.
    - No price inside the 12.5 ranges keeps three items locked at 20 h without breaking the ship and Hardpoint bands:
      Hardpoints +50% still gave 53 and pushed A2 past 10 h (18.3 item 6).
  - `pacing.js` now checks 45-56 / 15-21.
  - Items 1-3 change the early runs' income, so the library is re-recorded on the final build (the 160 runs of 13.3 under
    the tags `pc6`, `pc6r`, `pc6x`). Paired against the tuned build:
    - `fresh35` (40 runs): coins per minute +49%; the runs last longer (median end wave 18, was 16) and 2 clear (0
      before). Only item 2 reaches these runs (no ability, the Vanguard): a small pool often deals one-category hands,
      and they now get a second category.
    - `early35` (80 runs): median +19%, but the mean ratio is −1.6% [−22.7, +23.9]. The library's 12-run early cells
      moved the other way (`early35` 4 clears of 12, against 6).
    - `mid35` +0.4% (mean ratio +1.2% [−4.0, +6.0]), `late35` +0.6% (+1.9% [−1.7, +6.8]), `strong35` +0.9%.
  - `pacing.js --lib pc6,pc6r,pc6x` (the final library) passes every 12.4 check: unlocks **53**, feats **21** at 20 h;
    Specter 4.7 h, Sovereign 10.9 h (4.3 / 9.8 h on the tuned library); Hardpoint A2 8.6 h; first unlock 8.3 min; median
    gap 16.6 min; longest gap 137 min (was 119; band ≤ 150); R check 82.6 coins per ge.

#### 5. The final build: bands, gates and checks

The before → after tables, with intervals, are in `tools/bot/README.md`, "Phase 3.5 follow-ups".
- **12.2:** every band passes at the spec's n except `mid35`, which reads 98% [87-100] at n = 40 (39/40; the Sovereign
  drew 8/8 on seeds 1-8). The rate sits at the band's top: 91% [83-96] at n = 80 (the tuned build also read 91%) and 89%
  [84-92] at n = 240. Recommendation: read `mid35` at n ≥ 80, as `vet35` is. No game change was made.
- **12.3:** every gate passes:
  - solo Lv 10 shares at most 13.5% (Meteor);
  - all equipped abilities 14.7% at `late35` and 22.9% at `strong35`;
  - `late35` ratio 0.77 [0.73-0.81];
  - Midas +26% coins per minute (+26.5% under Horde);
  - Chrono and Cryo lift the clear rate by +5.0 and +7.5 pp;
  - 8.1 cadence at `early35` 87% (the Reaper 87%);
  - no filler in the late hands.

  8.4's Lock at `fresh35` stays at 85%, as before.
- **12.4:** every check passes on the final library (item 4).
- **To watch:** Threat 10 deals two-card hands, and item 2's swap acts on each one that holds one category. On the
  paired seeds 1-4 Threat 10 reads 30% against 50% (−20 pp [−45, +5]; 2 runs against 6, not significant). The 30-60%
  band holds at n = 40.
- **Checks:** these all pass with 0 errors:
  - `saves.js` (the sovereign fixture now expects the new stats);
  - `shot.js` in all four modes;
  - `dailies.js` and `dpsbench.js`;
  - the 40-wave soaks of every ship (`--abil all --purity`);
  - the Reaper's `--nofiller 35` soak;
  - the w60 Threat 10 soak (max alive 203);
  - the single-file build over `file://`.

## 19. Owner decision 2026-12-18: no coins sold

**Decision.** No coins are ever sold. Coins are earned in play, and nothing bought with money or an ad adds coins. This
extends "no premium currency" (9, 2026-12-13): since every ship, Hardpoint and ability is priced in coins, selling coins
(directly, as a multiplier, or as an ad reward) would sell progression, which makes coins a premium currency in all but
name. It supersedes the parts of 9.1-9.7, 16 and 17 (rows 10, 13 and 18) that sell ×2 Coins or pay coins for an ad; those
sections stay as the record of the earlier design.

**What changed** (f39cbd6):

| Before | After |
|---|---|
| Store: **×2 Coins, forever**, $2.99 (`P35_BOOSTS`, `p2w.coinDoubler`) | Not sold. The Store's Retired note says "×2 Coins is no longer sold; owners keep it." Owners read "you keep yours (switch it in Loadout)." |
| Store: **Free Coins**, 3 rewarded ads a day × 5 ge in coins (`P35_AD_PER_DAY`, `P35_AD_GE`, `p35AdLeft`, `p35ClaimAd`, `NOVA.p35.adLeft` / `claimAd`) | Removed with its code. `save.p35.ad` stays in the save, unused, so old saves load unchanged. |
| Game over: **Double Coins** rewarded ad (`adDoubleBtn`, `G.adDoubled`) | Removed. The run log writes `adx2: 0`; old records keep their value, and `p35RunBase` still halves the ones that used it. |
| Ad-Free Pass, $3.99: "Every rewarded-ad button (free coins, free revive, double coins) gives its reward instantly, with no ad." | "The free revive (1 per run) is instant, with no ad. One-time purchase." |
| Supporter Pack, $4.99 ($0.99 upgrade): "Ad-Free Pass + the Starlight paint …" | "Ad-Free Pass (the free revive with no ad) + the Starlight paint for every ship + a Supporter badge on the main menu. No combat power, just thanks for backing NOVA." |
| The 2.2 notice's lead: "… Real money only buys passes, speed and ×2 Coins: never ships, weapons or power." (the Store disclaimer said the same) | "NOVA no longer has a premium currency. Everything in the game is earned by playing. Real money only buys passes and speed above real time: never coins, ships, weapons or power." The Store disclaimer now says the same. |
| Store bar: "Free coins · Crates · Passes"; section "Passes & boosts" | "Crates · Speed · Passes"; "Passes & packs" |

The Store now sells the Ad-Free Pass ($3.99), the Supporter Pack ($4.99, or $0.99 for an Ad-Free owner) and the Fast
Forward Pack ($2.99, speeds above real time). Crates are bought with coins. The only rewarded ad left is the opt-in free
revive (1 per run). Purchases and ads stay simulated until Phase 4.1.

**Owners lose nothing:**
- **×2 Coins owners** keep it: `save.p2w.coinDoubler`, the Loadout switch, and the clean-run rule (relics off and ×2 Coins
  off), all unchanged.
- **Ad-Free owners** get the revive with no ad, as before. The Free Coins row and the Double Coins button are gone for
  everyone.
- **Supporter owners** get the same, plus the Starlight paints and the badge.

**The 2.1 downgrade** (release fix, review F2, 2026-12-20). A 2.1 build on the same storage (its single-file build next to
2.2's over `file://`, or a sideloaded downgrade) can still write gems: its `DEFAULT_SAVE` adds 25, and its simulated gem
packs and Free Gems ads add more. 2.2 converts at most **25 gems per boot** (`P35_LATE_CAP`), which is the accepted loop of
risk 9 (3,000 coins), and logs the raw count in `p35.late` for support. Gems from 2.1's money or ads therefore never
become coins (before the cap, one "Whale Hoard" tap paid 243,000 coins: probe of the code review, re-run on the fix:
256 → 3,256 coins, `late [[0, 2025]]`).

**Pacing.** The pacing model (12.4) never counted ad coins, so every ship, unlock and Hardpoint time in 18 stands.
`pacing.js` now says that no ad pays coins.

**Checks:**
- `tools/shot.js`, every mode:
  - no Store, game-over or victory screen offers coins for an ad or for money (`coinOfferCheck`);
  - the Store line-up holds for a plain save and an owner save (`storeLineup`);
  - the death screen's only ad button is the revive.
- `tools/bot/saves.js` checks the new notice lead, and that the notice no longer sells ×2 Coins.
- Mutation checks: putting the ×2 Coins boost and the Double Coins button back fails `shot.js` on 6 screens. An Ad-Free
  text that promises free coins also fails it. The old notice lead fails `saves.js`.
- On the final build (2026-12-20) these checks pass in all four `shot.js` modes. The single-file build's Store offers no
  coins either (the `file://` test of 18.4 item 5).

## 20. Release fixes (review)

Two reviews of the 2.2 build were fixed on 2026-12-20, from f2ee911: a UX review (F01-F14) and a code and balance review
(F1-F3, I1, I2, B1 and a harness note). `GAME_VERSION` stays `'2.2'`. No save loses anything: the migration and
`p35Norm` stay idempotent (`saves.js`), no coins are sold or paid for ads, and Decree is unchanged.

### 20.1 UX review

| Fix | Finding | Change | Check |
|---|---|---|---|
| G1 | F01 (major): a double tap bought two ability levels. F12: 2.2 coin buys under 5,000 had no confirm | `p35CoinTap`, every 2.2 coin purchase (ships, ability levels, Hardpoints, Fast Forward): one of **5,000+ coins or 25%+ of the coins held** arms on the first tap and buys on the second. A second tap on the same row within 350 ms of a buy does nothing (the next price slid under the finger). `p3bArmTap`'s guard starts after the armed redraw | `t-buy.js` 28/28 (mouse and touch double taps, 77-127 ms apart); the old build bought twice |
| G2 | F06 (major): a skip start filled the passive slots with random 1-stack passives | `p35bSkipPick`: the skip's level-ups take held stats first, a new passive only while fewer than ⌊passive cap / 2⌋ are held, then a re-deal; otherwise the XP is banked for the player to pick | `t-skip.js` 54/54; bot below |
| G3 | F02: Loadout's ability tiles dropped the player on the main menu after Back | the tiles open Upgrades / Missions over the Loadout (`#metashop` z 31) and scroll to the Hardpoint row; Back returns to the Loadout, redrawn | `t-loadout.js` at 1280×800, 360×640, 640×360 |
| G4 | F03, F13: "or get both" rendered as a buy button; a 1.33× owner was sold both speeds | a plain link (`.p35-link`), hidden once 1.33× is owned; a 1.33× owner reads "Adds 1.67× (you own 1.33×)" | `t-store.js` |
| G5 | F04: a v1 player's notice looked double-counted | the earlier v1 refunds are one sub-line inside the gem credit, "incl. 760 gems refunded earlier for Mega Damage +50% ×2, …", with no "+" (`p35.notice.earlierLines`) | `t-notice.js`; `saves.js` v1 |
| G6 | F05: variant toggles clipped at 360 px | the toggle or buy button sits on its own full-width row (`.ab-var`) | `t-vartgl.js` |
| G7 | F07: Combos listed out-of-reach evolutions as in progress | " · passives full" / " · weapons full", dimmed, ranked with the out-of-reach rows (8.3); `NOVA.p35b.guide` exports `block` | `t-combos.js` |
| G8 | F10: variant texts said "per level" | `p35VarDesc(k, L)` prints the numbers at the ability's level (4.3); `NOVA.p35.varDesc` | `t-var.js`: every variant at Lv 1 and Lv 10 in a run, text = measured |
| G9 | F08: Overflow · Knockback read +0.2 | `p35bNum`: 2 decimals when needed (+0.15) | `t-of.js` |
| G10 | F11: the login calendar zig-zagged | day floors 50 / 60 / 120 / 130 / 250 / 260 / 300 coins: day 7 pays most (9.1) | `pacing.js`: every 12.4 line unchanged |
| G11 | F09: README "you can push further with money" | "You push further with coins you earn: …" | — |
| G12 | F14: the Reaper's card said "Fewer hardpoints" | "One weapon slot fewer, but most upgrades count twice." | — |

**Skip starts with the bot** (G2; `vet35` + `mid`, seeds 1-16, `--start` 11 / 21 / 31, n = 32 per start, 0 errors in
192 runs). No start got weaker; the bot's own picks at the banked level-ups beat the old random passives:

| Start | Before (f2ee911) | After | Difference |
|---|---|---|---|
| w11 | 23/32 = 72% [55-84] | 29/32 = 91% [76-97] | +18.8 pp [−0.7, +37.1] |
| w21 | 12/32 = 38% [23-55] | 27/32 = 84% [68-93] | +46.9 pp [+23.3, +63.9] |
| w31 | 10/32 = 31% [18-49] | 14/32 = 44% [28-61] | +12.5 pp [−10.8, +34.0] |

### 20.2 Code and balance review

| Fix | Finding | Change | Check |
|---|---|---|---|
| F3 | A Specter or Sovereign bought with coins while the update was pending counted as a gem purchase on the retry (+61,000 / +100,000 coins net) | the Hangar gates both ships while `p35Ok()` is false (`p35Gate`), at the tap and in `buy()` (10.2) | failure injection at backup, credits and swap: the ship neither arms nor buys, and boot 2 credits the gems only (52,000; the old build paid 113,000); with no failure it buys |
| F2 | 2.1's simulated gem packs became coins on a 2.1 round trip (2,025 gems → +243,000) | `P35_LATE_CAP`: at most 25 gems a boot; `p35.late` logs the raw count (10.2, risk 9, 19) | 2.1 (09cd227) and 2.2 on one origin: +3,000; `saves.js` downgrade with 25 and 2,025 gems |
| F1 | Numbers stored as text: coins zeroed, gems dropped, runs not grandfathered | `p35Num` reads `lifeStats.runs`, `gems` and `coins`; the credit is capped at 1e12 (`P35_CREDIT_MAX`; 10.2 step 5) | `saves.js` shapes (10.5); the old build fails all three |
| I1 | `check()` said "backup missing" for a save that was unreadable at boot | the backup is present when its key exists; the "nothing lost" test runs when it parses (11) | bad JSON, `"hello"` and `[1,2,3]` saves check ok; removing the key still reports |
| I2 | spec 7.4 rounded two Overflow values | Magnet +22.5% (×1.225), Lethal Focus +17.5% / −2.5% | docs only |
| harness | `file://` reloads can lose localStorage under load | `saves.js` never reloads (each boot is a fresh page on the previous boot's storage); each boot now waits for the game (20 s), and a boot on which it never came up without a page error runs once more | a dead page: retry, then a harness message; a page that throws: fails at once |
| B1 (major) | The `mid35` ship spread failed on fresh seeds: 33 pp [20, 47] | Sovereign **+10% hull**; damage +10%, speed −5%, pickup −15% and Decree unchanged (18.4 item 3) | below |

**B1** (`mid35`, new seeds 149-196, 48 runs per ship, 0 errors; table in 18.4 item 3): the Sovereign clears 34/48 = 71%
[57-82], against 31/48 = 65% [50-77] without the hull on the same seeds (paired +6.2 pp [−7.2, +19.7]). The Bastion
clears 48/48, so the spread is **29 pp [16, 43], still over 25 pp** on the point estimate. The Sovereign is not the best
ship anywhere. As the review asked, no further knob was tried (20.3). `mid35` as a whole: 217/240 = 90.4% [86-94].

**Gates on the final build** (seeds 101-108 × 5 ships, n = 40 each, 0 errors; Wilson intervals for rates, bootstrap over
runs for shares and ratios):

| Gate (12.3) | Result |
|---|---|
| `late35` clear | 40/40 [91-100]; every ship 8/8 |
| `late35` all equipped abilities (5-25%) | 14.6% [13.8-15.5]: Tempest 4.5%, Meteor 10.2%, Chrono 0.0% |
| `late35` late-scaling ratio (≥ 0.7) | 0.76 [0.70-0.82] |
| solo Meteor Lv 10 (≤ 15%) | 13.6% [12.8-14.3]; clear 35/40 |
| Midas Lv 10 against no ability, paired by seed and ship (≤ +30% coins/min; clear ≥ −10 pp) | +27.6% [+22.1, +33.7] (ratio of means; `analyze.js`'s ratio of medians +27.5% [+23.3, +36.0]); clear 34/40 against 30/40 |

Every gate passes on its point estimate, as the spec reads its gates; the Midas interval reaches past +30%. The B1
measurements ran on a snapshot (1bf3c5f + B1). Ten re-runs on the final build (seeds 149 and 153, every ship) match those
runs wave for wave, so later commits did not change the run.

### 20.3 For the owner

1. **The Sovereign.** With +10% hull the spread is 29 pp [16, 43], over the 25 pp gate. The Bastion has cleared 144/144
   `mid35` runs across seeds 1-48, 101-148 and 149-196. The next levers are speed −5% → 0 (the "slow" line goes), a Bastion
   trim, or a wider band.
2. **Skip starts are stronger** (G2): a w21 start now clears close to a full run (84% against 38%).
3. **`mid35` sits at the band's top:** 90.4% [86-94] on seeds 149-196, 85% [79-89] on 101-148 (band 70-90%).
4. **Midas** reads +27.6% coins per minute, under the +30% cap, but its interval reaches +33.7%.

### 20.4 Checks (final build)

These all pass with 0 errors:
- `node --check` on every script; the six game files parse at ES2019 (Chrome 87 / Safari 14 safe);
- `saves.js`: every fixture, the B actions, failure injection, the downgrade (25 and 2,025 gems) and the shapes;
- `shot.js` in all four modes (layout, coin-offer and Store line-up checks included);
- `dailies.js`: 30 days × 4 saves (12 fresh runs);
- the 40-wave soak of the Sovereign (`--abil all --purity`);
- the single-file build over `file://` at 360×640 and 1280×800, with every outside request aborted (none was made): it
  boots as v2.2, a run plays, the Store sells no coins, and the Hangar shows the Sovereign's +10% DMG / +10% HULL /
  −5% SPEED / −15% PICKUP.

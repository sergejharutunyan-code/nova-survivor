# NOVA SURVIVOR — Phase 4 spec: Breadth and cadence

**Status:** design spec for builders, written 2026-12-20 against `main` = `9593ebd` (v2.2, "Phase 3.5 · Build identity", live
on GitHub Pages). No game code changes with this document. Line numbers (`game.js:L…`, `index.html:L…`) are from `9593ebd`.

**Released:** 2.3 (4.1, 4.2) and 2.4 (4.3, 4.5) on 2026-12-22; 4.4 follows after Phase 5 (maps). Where the sections 4.1.14, 4.3.12 and 4.5.8
("as built") differ from the text around them, they are what ships.

**Scope:** ROADMAP Phase 4 items 4.1-4.5: a provider-agnostic purchase and revive-ad layer with an entitlement ledger and an
offline transfer code (4.1), analytics plumbing with no provider (4.2), a weekly seeded challenge (4.3), content drop 1
"Salvage Rights" with the Corsair and the calendar for drops 2-3 (4.4), and the Flight Log with earned cosmetics (4.5).

**Template:** `docs/phase35-build-identity.md` (same conventions: phase regions, one-line typeof-guarded hooks, idempotent
migrations with a backup, `NOVA.*` handles, bot-measured exit tests, builder parts with "Done when").

**Contents**

1. Summary
2. Goals, non-goals and the owner's rules
3. Baseline (what `9593ebd` already has)
- 4.1 Purchases, the revive ad and the transfer code
- 4.2 Analytics plumbing (no provider)
- 4.3 The weekly challenge
- 4.4 Content drop 1 "Salvage Rights", and drops 2-3
- 4.5 The Flight Log and cosmetics
5. Boot order and save summary (all parts)
6. `NOVA.p4` handles (all parts)
7. Build plan: releases, builder parts, reviews
8. Risks
9. ROADMAP text to change
10. Owner confirmations
- Appendix A. Changes from the first-pass notes (2026-12-13)

---

## 1. Summary

Phase 4 adds breadth (a sixth ship, two weapons, two forks, two map objectives, six feats, cosmetics) and cadence (a weekly
challenge, an evergreen Flight Log, a drop calendar), and it lays the plumbing a soft launch needs (purchases, the revive ad,
analytics consent, a way to move a save). Nothing in it sells power, coins or random items, and nothing expires.

| Part | What ships | Key numbers |
|---|---|---|
| 4.1 | `P4Billing` / `P4Ads` provider interfaces with simulated providers; the entitlement ledger `save.ent`; Restore purchases; refund / revoke handling; the revive as the only ad placement; an offline transfer code in Settings → Data & privacy | 4 SKUs on sale: Ad-Free $3.99, Supporter $4.99, Supporter upgrade $0.99, Fast Forward Pack $2.99; 1 retired, restore-only: ×2 Coins. Code `NVT1.…`: variable-width LZW + base64url + CRC-32; ≈ 2,000 characters for a new save, ≈ 9,150 for a 20-hour save |
| 4.2 | Consent record, event schema (19 events), allowlist validator, no-op sink, two Play data-safety drafts | Prompt hidden while `P4_AN_PROVIDER = null`; nothing is stored or sent |
| 4.3 | "Weekly" Missions tab: one fixed fair loadout per ISO week (lent ship, lent weapons, lent meta, caps 5 + 5, one lent ability at Lv 5), seeded deals, a score, medals, a result code, a local rivals list | Medal rewards 25 / 25 / 40 / 60 ge (150 ge a week at most); no countdown; a missed week costs nothing |
| 4.4 | The Corsair (40,000 coins; rule Scavenger), Harpoon and Mine Layer, Blaster and Homing Swarm forks, salvage beacons with the module bank, cache carriers, Board tier 5 (6 feats); the drop 2-3 calendar | Pacing model: Corsair at 8.3 h, Sovereign moves 10.9 → 13.7 h, all 6 ships by 15 h for 10/10 players |
| 4.5 | The Flight Log: log points from play, 24 marks per volume, earned cosmetics (trails, bolt tints, HUD frames, kill effects, menu backdrops, callsign colours, a Logbook paint) | 42,520 points per volume; the pacing model fills volume 1 in 19.3 h (first mark at 18 min); never expires; no paid track |

Releases: **2.3** = Phase 4-A (4.1 + 4.2, what a soft launch needs), **2.4** = Phase 4-B (4.3 + 4.5, the cadence), **2.5** =
Phase 4-C (4.4, drop 1). Drops 2 and 3 follow about 8 weeks apart (section 4.4.10).

## 2. Goals, non-goals and the owner's rules

**Goals**
- Ship the plumbing a soft launch needs (D20, D24) without choosing a provider: billing, ads and analytics stay behind
  interfaces, and the simulated providers exercise every path a real one will take (success, cancel, pending, failure,
  restore, refund).
- Let a player move a save between devices today, offline, with no account.
- Give returning players a reason to come back each week that never punishes a missed week.
- Add breadth through content that is earned with coins and feats: a ship, its two weapons, two forks, two objectives.
- Give long-term players an evergreen goal (the Flight Log) with rewards that are cosmetic only.

**Non-goals**
- Real billing, real ads, real analytics, receipt validation, cloud saves (D24, D26, D27; owner decisions 2026-12-13).
- Any online feature: no leaderboard server, no friend list; rivals are typed-in result codes.
- Rebalancing 3.5: the 3.5 bands stay; Phase 4 only re-measures them with the new content.

**The owner's rules (non-negotiable), and where this spec honours them**

| Rule | Where |
|---|---|
| Sell breadth, not power. No premium currency; no coins, ships, weapons or power are sold | 4.1.3 catalog: 4 SKUs, all non-power; 4.4 Corsair costs coins only |
| No paid random items, no energy timers, no FOMO; the weekly has no countdown pressure and no penalty for missing a week | 4.3.2 (date range, never a timer; past weeks never shown as "missed"); 4.4.10 drops are permanent; 4.5 never expires |
| Coins are earned in play only | 4.1.7 (the only ad revives); 4.3.6 rewards are earned medals; 4.5 marks pay cosmetics, never coins |
| Real time is the default speed; only speeds above real time may be sold | Unchanged; the Fast Forward Pack stays the only speed SKU (4.1.3) |
| A clean run means relics off and ×2 Coins off | Unchanged (`isCleanLoadout` `game.js:L3188`); the weekly is always clean (4.3.4) |
| Existing saves never lose anything; migrations are idempotent, with a backup | 5 (every migration has a version flag, a backup, a failure test); 4.1.4 grandfathered entitlements are never revoked |
| Nothing leaves the device | 4.1.8 the transfer code is text the player moves; 4.2 the sink is a no-op; billing simulated (4.1.2) |
| Bosses every 10th wave; a 40-wave expedition with a finale | Unchanged; beacons and carriers avoid boss waves and breathers (4.4.5, 4.4.6) |
| Weapons come with ships | 4.4.2 the Corsair brings Harpoon and Mine Layer into the pool |
| Caps 4 + 4 base, 6 + 6 max, raised by Hardpoints; abilities equipped in Loadout, levelled with coins | Unchanged; the weekly lends 5 + 5 (3.5's `P35B_CAP_WEEKLY`, `game.js:L6837`) |
| Billing "Keep simulated for now"; analytics "None until soft launch"; cloud save "Transfer code now" | 4.1, 4.2, 4.1.8 |

## 3. Baseline (what `9593ebd` already has)

| Area | Fact | Where |
|---|---|---|
| Save | Key `nova_survivor_save_v2`; v1 key and backup key; `DEFAULT_SAVE`; `P35_BOOT_RAW` (raw stored string before this boot); `load()` merges then `migrateSave()`; `persist()` writes the whole save | `game.js:L23-L56`, `L57`, `L60-L96`, `L99-L124`, `L125` |
| Save | The 2.2 migration: backup `nova_survivor_save_pre35_backup` written once and never overwritten; deep-copy swap; failure injection `NOVA.p35.__failAt`; every-boot repair converts a stray `gems` field (≤ 25 a boot) | `game.js:L6091`, `L6140-L6186`, `L6187-L6202`, `L6207-L6227` |
| Save | Settings live in `save.settings` | `game.js:L3749-L3765` |
| Store | `PASS_DEFS` (Ad-Free $3.99; Supporter $4.99, upgrade $0.99); `simulatedPurchase()` grants at once ("REAL BILLING HOOK"); `playRewardedAd()` skips for Ad-Free / Supporter ("REAL AD HOOK"), else a 2.3 s fake overlay | `game.js:L2807-L2813`, `L2816-L2820`, `L2826-L2837` |
| Store | `P35_BOOSTS` (Fast Forward Pack $2.99); `p35BuyMoney()` writes `save.adFree`, `save.supporter`, Starlight paints, `p2w.speedPlus`; no ledger, no restore, no refund path; the upgrade price is display-only | `game.js:L6717-L6721`, `L6732-L6739`, `L6746-L6782` |
| Store | ×2 Coins retired 2026-12-18: owners keep `save.p2w.coinDoubler` and the Loadout switch; `coinDoublerActive()` | `game.js:L6714-L6715`, `L312`, `L6759-L6760` |
| Ads | One placement: the revive, `REVIVE_CAP = { ad:1 }` per run, wired to `playRewardedAd(() => { G.adRevived = true; doRevive(true); … })` | `game.js:L3171-L3187`, `L7252` |
| Runs | `startRun` → `p3RunStart` (rung, mutator, `G.lp`, `G.metaOn = save.useMeta !== false`, pure, rule) → `newPlayer` → `p2RunStart` | `game.js:L2356-L2397`, `L5061-L5075` |
| Runs | `save.ship` is read during a run at 10 sites: `L319`, `L339`, `L3357`, `L3894`, `L4705`, `L4759`, `L4900`, `L5062`, `L5104`, `L5140` (`L2009` is the menu hero) | `game.js` |
| Runs | Deals and caches draw from `Math.random` (`weightedTake`, `pick`, `shuffle`) | `game.js:L2489-L2515`, `L4290-L4314` |
| Runs | Ladder params merge rule: `*K` multiply, shifts and deltas add, booleans OR, unknown keys ignored | `game.js:L4956-L4982` |
| 3.5 hooks for Phase 4 | `p35InPool` already honours `G.p4Lend.guns`; `p35ApplyPlayer` lends `G.p4Lend.abil` at Lv 5; `P35B_CAP_WEEKLY = 5`; `p35RefSeed` and `p35OnRunLogged` skip `rec.wk` | `game.js:L6300`, `L6366`, `L6837`, `L6119`, `L6274` |
| 3.5 hooks (bug) | `p35bCapsFor(rule, pure, weekly)` lets `pure` win, and its caller passes `G.metaOn === false`: a weekly that switches meta off would get 4 + 4, not 5 + 5 | `game.js:L6839-L6846` |
| Pool | `P35_WEAPONS` = every non-unique weapon; used both as "2.1's 7 weapons" (grandfathering `L6149`, notice `L6696`) and as "all normal weapons" (`L6304`, `L6415`, `L6788`, `L6856`, `L6860`, `L7051`) | `game.js:L6093` |
| Ships | `SHIPS` (5), `SHIP_RULES`, `P3_BASE_ACC`, `P3_PAINT_SLOTS`, the `P3_PAINTS` loop (runs at load), Starlight registration `p35PaintsRegister`, `P35_SHIP_WEAPONS` ("Phase 4.4 adds corsair") | `game.js:L277-L291`, `L4885-L4898`, `L5473-L5488`, `L6659-L6670`, `L6293` |
| Content | 14 weapons (7 normal, 7 abilities); forks for Nova / Orbs / Rail at level 4; 7 evolution recipes (catalysts used: proj, dmg, fire, speed, hp, range, regen); 20 modules; 5 mutators | `game.js:L184-L229`, `L1380-L1404`, `L4201-L4209`, `L4232-L4255` + `L5426`, `L5450-L5462` |
| Caches | Sources S / P / U; supply pods at `waveInSector` 4 from sector 2 (w15, 25, 35); `rollCache` deals 3 cards | `game.js:L4284-L4288`, `L4327`, `L4291` |
| Board | 22 feats in 4 tiers (a tier opens after 3 feats of the one before); rewards module / card / mutator / paint | `game.js:L5680-L5733` |
| Run log | `nova_runlog_v1`, 100 records, v4 fields; `rlCommit` calls `p3bOnRunLogged` and `p35OnRunLogged`; export via Blob + clipboard | `game.js:L3554`, `L3931-L3965`, `L3984` |
| UI | Missions has 4 tabs (`index.html:L279-L282`); Settings card 588 px tall at 360×640 and the overlay scrolls; the menu has no free row (PLAY 373-426, grid 434-546, store bar 554-609 at 360×640) | probes (section 3, note) |
| Bot | Seeded `Math.random` (mulberry32 from `#seed=N`), fixed dt 1/60; at most 3 browsers (`CONC=3`); pacing model with the final 3.5 library `pc6,pc6r,pc6x` | `tools/bot/bot-inpage.js:L9-L14`, `tools/bot/pacing.js` |

Probe note: the geometry rows were measured on `9593ebd` with Playwright at 360×640 and 1280×800 (fresh save: 2,822 bytes;
after one 12-wave run: 3,390 bytes; one 12-wave run-log record: 1,923 bytes). With five Missions tabs and 8 px dot badges each
tab is 60 px wide and "Mastery" overflows by 1 px (fix in 4.3.9).

---

## 4.1 Purchases, the revive ad and the transfer code

Code lives in a new region `// ===== PHASE 4 · A =====` placed after `PHASE 3.5 · B` (`game.js:L7245`) and before the wire-up
(`L7247`). Like the code around it, it uses Promises with `.then` (no `async` / `await`) and parses at ES2019.

### 4.1.1 Provider interfaces

Two objects, each replaceable as a whole. Every method returns a Promise that **never rejects**: failures resolve to
`{ ok:false, why }`. The game calls only these methods; nothing else in `game.js` knows a provider exists.

```js
// billing — one active provider at a time: window.P4Billing (default: the simulated provider, 4.1.2)
P4Billing = {
  id: 'sim',                                  // written into each ledger entry ('sim' now; later e.g. 'rc' or 'own')
  init(skus)   // → { ok, why? }               // connect; also redelivers purchases that completed while the app was closed
  prices(skus) // → { ok, list: { [sku]: { label:'$3.99', micros:3990000, cur:'USD' } } }
  buy(sku)     // → { ok:true, tx:{ id, sku, ts } } | { ok:false, why:'cancelled'|'pending'|'unavailable'|'error', msg? }
  restore()    // → { ok, items:[ { sku, tx:{ id, ts } } ], why? }
  finish(tx)   // → { ok }                     // acknowledge, called only after the grant is persisted
  onUpdate(cb) // cb({ type:'granted'|'revoked', sku, tx }) — a pending purchase that completes later, a refund, a chargeback
};
// rewarded ads — window.P4Ads (default: the simulated provider)
P4Ads = {
  id: 'sim',
  init()           // → { ok }
  ready(placement) // → boolean (sync)
  show(placement)  // → { rewarded:true } | { rewarded:false, why:'unavailable'|'closed'|'error' }
};
```

Rules:
- `P4_AD_PLACEMENTS = ['revive']`. `p4AdShow(p)` resolves `{ rewarded:false, why:'unavailable' }` for any other id without
  calling the provider. No ad pays coins (decision 2026-12-18).
- The game grants from **its own ledger**, never from a provider callback directly: `buy` → `p4EntAdd(tx, 'b')` → derive →
  mirrors → `persist()` → only then `finish(tx)`. A crash between persist and finish is safe: the store redelivers the purchase at
  the next `init`, and `p4EntAdd` is idempotent by `tx.id`. (Real stores refund purchases that are never acknowledged; see the
  README guide, 4.1.9.)
- `init` runs once per boot from the wire-up, after the menu renders, and never blocks it. Until it resolves, the Store shows the
  catalog's USD labels.

### 4.1.2 The simulated providers

`p4SimBilling` keeps a simulated store account in its own key, `nova_simstore_v1` = `{ v:1, owned:{ [sku]: txId }, pend:[…] }`,
so Restore has something to restore. It is not part of the save, like a real store account.

| Call | Simulated behaviour |
|---|---|
| `init` | `{ ok:true }`; moves every `pend` entry whose `due` has passed into `owned` and emits `onUpdate('granted')` |
| `prices` | The catalog USD (4.1.3) as labels |
| `buy(sku)` | Takes the next queued outcome from `NOVA.p4.simNext(…)` (default `'ok'`). `'ok'`: a new tx id `sim-<base36 time>-<4 random>`, recorded in `owned`. `'pending'`: recorded in `pend` with `due = now + 5 s`, resolves `{ ok:false, why:'pending' }`, and grants through `onUpdate` 5 s later (or at the next `init`). `'cancelled'`, `'unavailable'`, `'error'`: resolve as named |
| `restore` | `{ ok:true, items }` from `owned` (`simNext('error')` makes it fail once) |
| `finish` | `{ ok:true }` |
| `NOVA.p4.simRevoke(sku)` | Removes the SKU from `owned` and emits `onUpdate('revoked')` (tests the refund path) |

`p4SimAds.show('revive')` shows the existing fake overlay (`#adOverlay`, `index.html:L191`) for 2.3 s and resolves
`{ rewarded:true }`; `NOVA.p4.simNextAd('unavailable' | 'closed' | 'error')` queues one failure. `ready()` is true unless an
`'unavailable'` is queued.

### 4.1.3 Catalog

| SKU | Ledger key | Price (USD) | Sold | Grants |
|---|---|---|---|---|
| `nova.adfree` | `adFree` | 3.99 | yes, while no Ad-Free / Supporter is owned | the revive with no ad |
| `nova.supporter` | `supporter` | 4.99 | yes, while neither Ad-Free nor Supporter is owned | `adFree` + `supporter` (badge, the Starlight paint for every ship, including ships added later) |
| `nova.supporter.upgrade` | `supporter` | 0.99 | only to an owner of `nova.adfree` | `supporter` while an Ad-Free entitlement is active |
| `nova.ffpack` | `ff` | 2.99 | yes, while 1.67× is not owned | Fast Forward 1.33× and 1.67× |
| `nova.x2coins` | `x2` | — | **never** (retired 2026-12-18) | ×2 Coins for its owners: restorable, never listed for sale |

- `P4_CATALOG` replaces the prices in `PASS_DEFS` (`game.js:L2807-L2813`) and `P35_BOOSTS` (`L6717-L6721`) as the source of
  truth for SKU ids and USD; their names, icons and descriptions stay where they are.
- The upgrade is a separate SKU because a store cannot discount a product per buyer. The game shows it instead of
  `nova.supporter` when `own.adFree` comes from `nova.adfree` (4.1.4). If that Ad-Free purchase is later refunded, the upgrade's
  Supporter benefit pauses until an Ad-Free entitlement is active again (otherwise $0.99 + a refund buys the $4.99 pack).
- The Starlight grant is idempotent (`p35GrantSupporterPaints`, `game.js:L6722`: `grantUnlock` of `<ship>.sup` for every ship).
  Today it runs only on purchase (`L6735`) and in the 2.2 migration; `p4Norm`'s every-boot step calls it for Supporter owners,
  so the Corsair's Starlight paint (4.4.2) and a restored Supporter Pack (4.1.6) get their paints with no other code.

### 4.1.4 The entitlement ledger

```js
save.ent = {
  v: 1,
  tx: { '<txId>': { sku, ts, how:'b'|'r'|'g'|'x', prov:'sim'|'gf'|…, st:'ok'|'revoked', rts:0 } },
  own: { adFree:0, supporter:0, ff:0, x2:0 },      // derived by p4EntDerive(); never set directly
  ffBase: 0,                                        // Fast Forward tiers owned without the pack (coins, the old ×4/×5 speeds): 0-2
}
```

- `how`: `b` bought, `r` restored, `g` grandfathered (the 2.3 migration), `x` arrived in a transfer code (4.1.8).
- **Derive** (`p4EntDerive`, after every change and at every boot): a tx counts when `st === 'ok'` and (`how !== 'x'` or
  `p4XferEntOk()`, which is true while `P4Billing.id === 'sim'`). `adFree` = any counted `nova.adfree`, `nova.supporter` or
  grandfathered adFree / supporter; `supporter` = a counted `nova.supporter`, a grandfathered supporter, or a counted
  `nova.supporter.upgrade` while a counted `nova.adfree` exists; `ff` = a counted `nova.ffpack`; `x2` = a counted `nova.x2coins`.
- **Mirrors** (so the 2.2 readers stay unchanged): `save.adFree = own.adFree`, `save.supporter = own.supporter`,
  `save.p2w.coinDoubler = own.x2 ? 1 : 0`, `save.p2w.speedPlus = max(ffBase, own.ff ? 2 : 0)`, then
  `save.speedSel = min(save.speedSel, 2 + speedPlus)` (the speed in use clamps to what is owned).
- `p35BuyFF` (coins, `game.js:L6723`) also raises `ffBase` to the tier it sells: a one-line hook.
- **Grandfathering** (the 2.3 migration, once): `save.adFree` → tx `gf-adfree`; `save.supporter` → `gf-supporter` (and
  `gf-adfree`); `save.p2w.coinDoubler` → `gf-x2`; `ffBase = save.p2w.speedPlus | 0`. All `how:'g'`, `prov:'gf'`. The simulated
  account is seeded with the same SKUs so Restore on this device returns them. **Grandfathered entries are never revoked** (no
  store holds a record of them, and they were granted before real billing existed).

### 4.1.5 Store screen

The Store keeps its layout (`index.html:L304-L334`, rendered by `p35RenderStore`). Changes:

```
 Passes & packs                                    360×640
 ┌──────────────────────────────────────────────┐
 │ [ad]  Ad-Free Pass                  [ $3.99 ]│
 │ [crn] Supporter Pack                [ $4.99 ]│
 │ [ff]  Fast Forward Pack  PENDING    [  ···  ]│   ← a pending purchase: the button is disabled
 │        Restore purchases  ›                   │   ← new: a text link row under the list
 └──────────────────────────────────────────────┘
 Purchases and ads are simulated in this build. …   ← disclaimer, text below
```

| Moment | Text (exact) |
|---|---|
| Buy tapped | the button shows `···` and is disabled until `buy` resolves |
| `ok` | toast `<Name> unlocked` + ` (simulated)` while `P4Billing.id === 'sim'`, otherwise ` — thank you!` |
| `pending` | toast `Payment pending. <Name> unlocks when the store confirms it.`; the row shows a `PENDING` tag until granted |
| later `granted` | toast `<Name> unlocked — thank you!` (once per tx) |
| `cancelled` | no toast; the button returns |
| `unavailable` | toast `The store isn't available right now. Try again later.` |
| `error` | toast `The purchase didn't go through. Try again later.` |
| Restore found items | toast `Restored: <Name>, <Name>.` |
| Restore found none | toast `No purchases to restore on this account.` |
| Restore failed | toast `Couldn't reach the store. Try again later.` |
| Disclaimer (`index.html:L331`) | `Purchases and ads are simulated in this build. NOVA has no premium currency and sells no coins: coins are earned by playing. Money buys only the passes above and the speeds above real time.` |

### 4.1.6 Restore

"Restore purchases" sits under the Store's pass list and in Settings → Data & privacy (4.1.8). It calls `P4Billing.restore()`;
each item becomes `p4EntAdd(tx, 'r')` (idempotent by tx id), then derive, mirrors, persist, toast. **Restore only adds.** A
store that no longer lists a purchase does not take it away; only an explicit `revoked` update does (4.1.7). The Supporter's
Starlight paints are granted again by the idempotent boot step, so a restore on a new device brings them back.

### 4.1.7 Refunds, revokes and the revive ad

**Revoke** (`onUpdate({ type:'revoked' })`): the tx becomes `st:'revoked'`, `rts = now`; derive; mirrors; persist. What it
switches off is exactly what the money bought (owner confirmation 1):

| SKU revoked | Effect | Never touched |
|---|---|---|
| `nova.adfree` | the revive shows its ad again; a `nova.supporter.upgrade` Supporter benefit pauses | coins, runs, records, unlocks earned in play, grandfathered entitlements |
| `nova.supporter` | badge hidden; Starlight paints leave `unlocks.paint` (an equipped one reverts to Base); unlockLog gets `[t, 'paint', id, 'revoked']` | as above |
| `nova.ffpack` | `speedPlus` falls to `ffBase`; the selected speed clamps | as above |

A one-time notice (the `p35Notice` sheet, `index.html:L348`, reused): title `A purchase was refunded`, body `<Name>: its
benefit is off on this device. Everything you earned in play stays yours.`, button `OK`.

**The revive ad** (the only placement): `REVIVE_CAP = { ad:1 }` per run is unchanged (`game.js:L3171`). The wire-up at
`L7252` calls `p4Revive()`:

| Case | Behaviour | Text |
|---|---|---|
| `own.adFree` | revive at once (as today) | — |
| `rewarded:true` | `G.adRevived = true; doRevive(true)` and the `Free revive!` toast, as today; the cap is used | — |
| `why:'closed'` | no revive; the cap is not used; the button stays | toast `Ad closed early — no reward.` |
| `why:'unavailable'` or `'error'` | no revive; the cap is not used; the button stays | toast `No ad available right now. Try again in a minute.` |

Game audio is muted while an ad is on screen and restored after it. The run stays on the game-over screen throughout.

### 4.1.8 The transfer code

**Where:** Settings gains one row, `Data & privacy` (small text `Transfer code, purchases, analytics`), which opens a sheet.
Settings is reachable from the menu gear and from pause (`index.html:L389`); the sheet is a new overlay that scrolls like
Settings.

```
 ┌ Data & privacy ──────────────────────────────┐   360×640, overlay scrolls
 │ MOVE YOUR PROGRESS                            │
 │ A transfer code holds your whole save. Paste  │
 │ it on another device to continue there.       │
 │ [ Copy code ]  [ Save as file ]               │
 │ [ ] Include run history (longer code)         │
 │ [ Paste a code… ]  [ Open a file… ]           │
 │ Undo last import  ›     (only after an import)│
 │ PURCHASES                                     │
 │ Restore purchases  ›                          │
 │ ANALYTICS                                     │
 │ Off. This build has no analytics: nothing     │
 │ leaves your device.                           │
 │                                   [ Done ]    │
 └───────────────────────────────────────────────┘
```

**Format:** `NVT1.<rawLen>.<data>.<crc>`

- `data`: the payload JSON, UTF-8 encoded, compressed with LZW (codes start at 9 bits and widen to 16 as the dictionary grows;
  the dictionary freezes at 65,536 entries; bits packed most-significant first), then base64url without padding.
- `rawLen`: the byte length of the UTF-8 JSON, in decimal (catches truncation before decompressing).
- `crc`: CRC-32 (IEEE) of the text `NVT1|<rawLen>|<data>`, 8 lowercase hex digits. It detects copy errors; it is not security.
- Size, measured on `9593ebd` saves with a prototype of this encoder: a new save is 2,822 bytes of JSON → 1,478 bytes → about
  2,000 characters; a synthetic 20-hour save (400 unlock-log entries, 20 battle-log rows, full XP history) is 21,291 bytes →
  6,838 bytes → about 9,150 characters. (A fixed 12-bit LZW gave 1.6× and 2.7×; variable width gives 1.9× and 3.1×.)
  `CompressionStream` is not used: Safari 14 lacks it.
- Limits: codes over 200,000 characters or with `rawLen` over 1,000,000 are refused (E5).

**Payload:** `{ k:'nova-xfer', v:1, gv:'2.3', at:<ms>, sid, save, runs? }`. `save` is the save minus the device-local keys;
`runs` (the last 30 run-log records) only when "Include run history" is ticked (≈ 1.9 KB of JSON per 12-wave record).

**Device-local keys** (never exported; on import the device keeps its own): `settings`, `muted`, `consent` (4.2), `p4.dev`
(transfer history, below). **Entitlements:** the device keeps its own `ent`; transaction entries from the code are added as
`how:'x'`. While billing is simulated they count (no money exists, and testers keep their passes across devices); once a real
provider is active they count only after that store's Restore confirms them (4.1.4 derive). Grandfathered entries from a code
count everywhere. On-screen: `Purchases follow your store account: on the new device, tap Restore purchases.`

**Export:** `Copy code` writes the code to the clipboard (with the textarea fallback of `exportRunLog`, `game.js:L3984`) and
toasts `Transfer code copied (<n> characters).`; `Save as file` downloads `nova-transfer-<YYYY-MM-DD>.txt` through the same Blob
path. `p4.dev.lastExport = now`.

**Import** (`Paste a code…`): a textarea and `Check code`. A valid code shows a summary and two buttons:

```
 Code from Dec 20, 2026 · NOVA v2.3
 1,234,567 coins · 5 ships · 23 clears · 41 h played
 [ Cancel ]                  [ Replace my progress ]
```

Confirm text: `This replaces all progress on this device with the code's. A backup is kept, and Undo last import restores it.`
If the code has this device's `sid` and less `playSec`: an extra line `This code is older than this device's progress. Importing
it rolls back to that point.`

**Errors (exact text):**

| # | When | Text |
|---|---|---|
| E1 | no `NVT1.` prefix | `That isn't a NOVA transfer code.` |
| E2 | wrong field count, or decoded length ≠ `rawLen` | `The code is incomplete. Copy the whole code and try again.` |
| E3 | `v > 1` or `gv` newer than this build | `This code is from a newer version of NOVA (v<gv>). Update the game, then import it.` |
| E4 | CRC mismatch | `The code is damaged (checksum mismatch). Copy it again from the other device.` |
| E5 | too long, decompression or JSON fails, `k` wrong, `save` not an object, markup or a prototype key in a text or a key (4.1.14) | `The code can't be read.` |
| E6 | a storage write throws | `This device's storage is full. Free some space, then try again.` |
| E7 | same `sid`, same `playSec`, same `coins` | `This code holds the same progress as this device.` |
| E8 | the imported save failed to boot (next block) | `The imported progress couldn't start, so your previous progress was restored.` |

**Import through the boot pipeline** (so an imported 2.1 save gets the 2.2 migration exactly as it would in place):

1. Validate (E1-E5, E7).
2. Write the bundle `nova_xfer_backup_v1` = `{ at, save: <raw SAVE_KEY>, runlog: <raw nova_runlog_v1>, pre35: <raw
   nova_survivor_save_pre35_backup or null> }` (E6 on failure; nothing else has been written).
3. Build the new save: the payload's `save` + this device's device-local keys + the entitlement union. Write it to
   `nova_survivor_save_v2`; write the run log (`runs` or `[]`).
4. If the payload's save has no `p35v` (it is from 2.1 or older), remove `nova_survivor_save_pre35_backup` (its old content is in
   the bundle) so this boot's 2.2 migration backs up the imported save, as the never-overwrite rule (`game.js:L6212-L6214`)
   expects.
5. Write `nova_xfer_state = { st:'applying', at, gv, n:0 }` and reload.
6. Boot runs as always (`load` → `migrateSave` → … → `p35Norm` → `p4Norm`). The wire-up's last line calls `p4BootDone()`: state
   `applying` → `ok`, toast `Transfer complete. Welcome back, pilot.` A boot that starts with state `applying` increments
   `n`; at `n ≥ 2` (the imported save crashed a boot) it restores the bundle, sets `st:'failed'` and reloads, and the next menu
   shows E8.
7. **Undo last import** (shown while the bundle exists): confirm `Restore the progress this device had before the import on
   <date>? Progress made since then is lost.` → writes the bundle back (save, run log, pre-2.2 backup) → reload → toast
   `Previous progress restored.` The bundle is kept until Undo uses it or the next import replaces it (4.1.14).

**Abuse limits.** A code is a copy of a save; the design guarantees that nothing yields more than a copy implies.

| Scenario | Outcome |
|---|---|
| Copy a code to a second device and play both | two independent saves; nothing ever merges back (import replaces, never adds) |
| Import into a device with its own progress | replaced; the old progress is in the bundle (Undo) |
| Export, spend, import the old code | back to the exported state: the coins return and the purchases made with them are gone; no net gain |
| Claim a reward (daily, weekly medal, Flight Log mark), import an older code, claim again | the claim state travels with the coins it paid: the older code has neither; totals equal one claim |
| Play this week's weekly on two copies | each copy can earn the week's medals once: bounded by 150 ge per week per copy (4.3.6); accepted |
| Device-local data | only settings, mute, consent and transfer history stay local; no economic field is device-local, so no mix of two saves can duplicate coins |
| Entitlements | follow the store account once billing is real; a shared code cannot unlock a paid pass |
| Hand-edited codes | as possible as editing localStorage; the CRC is not security; nothing online exists to protect |

**Save fields:** `save.sid` (made once by `p4Norm`: `S` + 12 base32 characters from `crypto.getRandomValues`, `Math.random`
fallback) and `save.p4.dev = { lastExport:0, imports:[ { at, gv, sid } ] }` (last 5). The keys `nova_xfer_backup_v1`,
`nova_xfer_state` and `nova_simstore_v1` are not part of the save.

### 4.1.9 README guide (to add to README.md, section "Plugging in real billing and ads")

The guide replaces the AdMob paragraph (`README.md:L475-L490`) and extends the store section (`L441-L473`). Every SDK name,
method and policy below is marked **verify before use**: they are from the 2026-12-13 notes, not checked against current docs.

1. **Pick a provider (D24).** RevenueCat (`@revenuecat/purchases-capacitor`: `configure`, `getOfferings`, `purchasePackage`,
   `restorePurchases`, customer-info listener) or an own validator (a small serverless function that calls the Google Play
   Developer API `purchases.products.get`, acknowledges, and polls the Voided Purchases API).
2. **Write `P4Billing` for it** in a new file loaded before `game.js` (no edits inside the 4.1 region): map `init` /
   `prices` / `buy` / `restore` / `finish` / `onUpdate` to the SDK. Map store errors to the four `why` values. Keep the
   Promises non-rejecting.
3. **Acknowledge only after the grant is persisted** (`finish`). Unacknowledged Play one-time purchases are refunded after
   3 days (verify).
4. **Product ids** must equal the catalog's SKUs (4.1.3), created as one-time, non-consumable products. Never create a product
   for `nova.x2coins`.
5. **Revokes:** forward refunds and chargebacks as `onUpdate({ type:'revoked' })`.
6. **Ads:** `@capacitor-community/admob` rewarded ads (`prepareRewardVideoAd`, `showRewardVideoAd`, the reward event) with
   Google UMP consent before the first request (verify). Grant the revive only on the reward event. One ad unit: `revive`.
7. **Switch the transfer-code rule** happens by itself: `p4XferEntOk()` is false once `P4Billing.id !== 'sim'`.
8. **Test** with `tools/bot/billing.js` (4.1.11) against the new provider in a test track before release.

### 4.1.10 Save shape and migration (4.1 part)

`p4Norm()` runs at boot after `p35Norm` (`game.js:L6827`); it owns `save.p4`, `save.ent`, `save.sid` and `save.p4v`.

| Step | Once / every boot | What |
|---|---|---|
| backup | once (`p4v` absent) | raw stored save → `nova_survivor_save_pre23_backup` (written once, never overwritten; same rule as the 2.2 backup) |
| shape | every boot | `save.p4 = p4Shape(save.p4)` (unknown keys kept); `save.ent = p4EntShape(save.ent)` |
| grandfather | once | the `gf-*` entries and `ffBase` of 4.1.4; seeds `nova_simstore_v1` |
| sid | once | `save.sid` if missing |
| derive | every boot | `p4EntDerive()` and the mirrors |
| paints | every boot | `p35GrantSupporterPaints()` while `own.supporter` (idempotent; a revoke removes them instead, 4.1.7) |
| flag | once, last | `save.p4v = 1`, persist |

Failure injection: `NOVA.p4.__failAt = 'backup' | 'grandfather' | 'swap'` set before `game.js` runs; the migration runs on a deep
copy and swaps at the end (the 2.2 pattern, `game.js:L6216-L6218`), so any failure leaves the save untouched and the next boot
retries. Every 2.2 fixture must migrate exactly once (4.1.12).

### 4.1.11 Handles and tools (4.1 part)

`NOVA.p4`: `ent()` (a copy of the ledger), `catalog()`, `buy(sku)`, `restore()`, `simNext(outcome)`, `simNextAd(why)`,
`simRevoke(sku)`, `simAccount()`, `xferEncode(withRuns)` → code, `xferDecode(code)` → `{ ok, err?, payload? }`,
`xferImport(code, { dry:true })` → the summary without writing, `__failAt`.

Tools:
- **`tools/bot/billing.js`** (new): every outcome of 4.1.2 in a fresh page: buy each SKU (`ok`, `cancelled`, `pending` → granted
  after 5 s, `unavailable`, `error`), the upgrade path (Ad-Free then upgrade = Supporter; refund Ad-Free → Supporter paused),
  restore in a second page with the same simulated account (cleared save), revoke each SKU, kill the page between persist and
  `finish` (the next boot grants once). Asserts the ledger, the mirrors and the exact toasts.
- **`tools/bot/xfer.js`** (new): round trips for every `saves.js` fixture (encode → decode → deep-equal); 1,000 single-character
  mutations and 200 truncations of a 20-hour code (each rejected with E2 / E4 / E5; none imports); a cross-import matrix (each
  fixture imported into a device holding each other fixture: the result equals booting that fixture in place, coins exact,
  including the 2.2 credit for the 2.1 fixtures); E7 for a self-import; the boot-failure path (`__failAt:'boot'` → E8 and
  the bundle restored byte-for-byte); Undo restores byte-for-byte; the entitlement union under `sim` and under a stub
  provider with `id:'stub'`.
- **`saves.js`**: each fixture after two boots has `p4v === 1`, the right `gf-*` entries (the `sup` fixture: `gf-supporter` and
  `gf-adfree`; `p2mid`: `gf-x2`, `ffBase 1`), unchanged coins, and boot 2 changes nothing.
- **`tools/shot.js`**: the Data & privacy sheet, the import summary and an error at 360×640, 640×360 and 1280×800, with the
  existing overflow checks.

### 4.1.12 Exit tests (4.1 part)

| Test | Source | n | Pass |
|---|---|---|---|
| Every simulated outcome grants exactly once, with the exact text | `billing.js` | 5 outcomes × 4 SKUs + 6 flows | all |
| Restore on a cleared save returns every owned SKU; never removes | `billing.js` | 4 SKUs | all |
| Revoke switches off only the bought benefit; grandfathered entries never revoke | `billing.js` | 4 SKUs + 3 `gf` | all |
| Transfer round trip | `xfer.js` | 7 fixtures + 20-h synthetic | deep-equal |
| Corrupted codes never import | `xfer.js` | 1,200 mutations | 0 imports |
| Cross-import equals in-place boot (coins exact, 2.2 credit once) | `xfer.js` | 7 × 7 | all |
| Boot failure restores the device; Undo restores | `xfer.js` | 2 | byte-equal |
| A hostile code never imports; stored markup never runs (4.1.14) | `xfer.js` | 12 codes + every place that prints stored text | 0 imports, 0 scripts |
| Undo keeps purchases, restores, refunds and settings (4.1.14) | `xfer.js` | simulated and stub store | all |
| What 2.2 sold on a 2.3 save is kept (4.1.14) | `saves.js` | 4 cases | all |
| 2.3 migration once, backup written, boot 2 unchanged, failure injection retries | `saves.js` | 7 fixtures × 3 `__failAt` | all |
| Only `revive` can show an ad; no ad pays coins | `billing.js` + grep | — | all |

### 4.1.13 Build split (4.1 part)

**Part A1 — Billing, ledger, Store, revive ad** (one builder, about 4 days)
1. Region `PHASE 4 · A`; `P4_CATALOG`; the two simulated providers; `p4EntAdd` / `p4EntDerive` / mirrors; `p4Norm` (4.1.10).
2. Replace the body of `p35BuyMoney` with `p4Buy(sku)` (the function stays as the Store's entry point); `p35BuyFF` raises
   `ffBase`; `simulatedPurchase` and `playRewardedAd` stay as thin wrappers over the providers (other callers keep working).
3. Store: PENDING tag, `···`, Restore row, disclaimer; the upgrade SKU; the revoke notice; `p4Revive()` at `L7252`.
4. `NOVA.p4` handles; `billing.js`; `saves.js` additions.
- Commits: (1) "Phase 4-A1: provider interfaces, simulated providers and the entitlement ledger (2.3 migration)";
  (2) "Phase 4-A1: Store restore, pending and revoke; the revive through P4Ads"; (3) "Phase 4-A1: billing.js and saves.js checks".
- Done when: `billing.js` and `saves.js` pass with 0 console errors; `node --check` on all six game files; `shot.js` phone360,
  phone, landscape, desktop pass.

**Part A2 — Transfer code** (one builder, about 3 days; after A1 because it uses the ledger)
1. Encoder / decoder (LZW variable width, base64url, CRC-32), payload, device-local split.
2. The Data & privacy sheet, the Settings row, import with the boot pipeline, the crash guard, Undo.
3. `xfer.js`; `shot.js` sheets.
- Commits: (1) "Phase 4-A2: transfer code format and encoder"; (2) "Phase 4-A2: Data & privacy sheet, import through the boot
  pipeline, Undo"; (3) "Phase 4-A2: xfer.js".
- Done when: `xfer.js` passes all rows of 4.1.12; the single-file build (`build-standalone.py`) imports a code over `file://`.

### 4.1.14 Release fixes (review of 2026-12-22, before the 2.3 deploy)

Where this list differs from the text above, this list is what ships.

| # | Found | Fix |
|---|---|---|
| R1 | A crafted code ran script in the game: 17 of the 396 fields of a save reached a screen as HTML (upgrade levels, records, the battle log, the daily challenges, the 2.0 store notice) | `p4xClean`: a text or key with `<`, `>`, `"` or a prototype key makes the code unreadable (E5), and so does nesting deeper than 40. The 17 places escape or print a number; `ico()` draws known names only. Real saves hold none of these characters |
| R2 | Undo brought back the ledger from before the import: a pass bought since was gone, a refunded one active again | Undo keeps the ledger's changes since the import (the code's own `how:'x'` entries go with it), refund notices not seen yet, and this device's `settings`, `muted` and `consent`. Nothing changed: byte-equal, as before |
| R3 | 2.3 → 2.2 → 2.3 (a rollback) lost what 2.2 sold meanwhile | `p4Adopt` at boot: whatever the 2.2 fields hold beyond the ledger becomes a `gf-*` entry or `ffBase`. `p4xBuild` writes those fields from the code's ledger, so a code cannot use this |
| R4 | An ad that never answers muted the game and blocked the revive until a restart | the mute holds on the game-over screen only; a new run clears both; a late answer revives nothing |
| R5 | Restore said "Restored: Ad-Free Pass." for a purchase that stays refunded | it names what counts afterwards; `store_restore.n` counts the same |
| R6 | "Undo last import" stayed after an Undo (and after E8); a second one would have thrown away newer progress | the boot that shows the restored save drops the bundle |
| R7 | An import or Undo from a paused run ended the run without a word | `The run in progress ends and is not saved.` in the summary and in the Undo question |
| U1 | The ad placeholder showed a note for developers | `Simulated: this build shows no real ads.` |
| U2 | A code saved as a file could not be opened | **Open a file…** next to **Paste a code…**; it fills the box and checks the code |
| U3 | In the Android app "Save as file" only copied | the button is hidden there |
| U4 | At 360×640 and 640×360 the summary and its button lay below the fold | the answer scrolls into view |

**Open for the owner (D26):** purchases from the simulated store and grandfathered ones still count once billing is real, the
latter from a code too. That costs nothing today; it has to be decided before a real provider goes in.

---

## 4.2 Analytics plumbing (no provider)

Owner decision 2026-12-13: no analytics until the soft launch. This part ships the consent record, the event schema, a
validator and a no-op sink, so the soft launch only has to plug in a provider (D24) and switch the data-safety form. Code: the
`PHASE 4 · A` region. `9593ebd` makes no network request at all (no `fetch`, `XMLHttpRequest`, `sendBeacon` or external URL in
any game file); 4.2 keeps it that way and adds a test for it.

### 4.2.1 Consent

```js
save.consent = { an:'unset'|'granted'|'denied', at:0, prov:null }   // device-local (never in a transfer code)
const P4_AN_PROVIDER = null;   // e.g. 'Firebase' at soft launch; while null the prompt never shows and nothing is collected
```

- **Prompt** (shown only when `P4_AN_PROVIDER !== null` and `an === 'unset'`, once, on the menu after the player's first run
  ends; never at first boot, never during a run): the `p35Notice` sheet style.
  - Title: `Help improve NOVA SURVIVOR?`
  - Body: `Share anonymous gameplay statistics (runs, choices, performance) with <provider>. No personal data, no ad profile. You
    can change this any time in Settings → Data & privacy.`
  - Buttons, equal size and weight: `No thanks` | `Share statistics`. Back / outside tap = no answer (asked again after the next
    run, at most 3 times; then `denied`).
- **Settings → Data & privacy → Analytics:** while `P4_AN_PROVIDER === null`: the text `Off. This build has no analytics:
  nothing leaves your device.` With a provider: a switch `Share gameplay statistics` with the small text `Anonymous, sent to
  <provider>. Off unless you turn it on.`
- `prov` records which provider the answer was for; a new provider resets `an` to `unset` (the player is asked again).
- `p4AnOn()` = `P4_AN_PROVIDER !== null && save.consent.an === 'granted'`.

### 4.2.2 Event schema

`p4Track(name, props)` checks the name against `P4_EVENTS`, every key against the event's field list, and every value: finite
numbers, booleans, strings of at most 40 characters matching `/^[a-z0-9_.:\-]*$/i`, and arrays only where listed (at most 4
such strings). Anything else drops the event and counts it in `NOVA.p4.anStats().dropped`. When `p4AnOn()` is false the call
returns after validation. No event carries a name, callsign, free text, save id or device id; the provider assigns its own
install id at soft launch.

| Event | Fields | Emitted from |
|---|---|---|
| `app_open` | `gv`, `ships`, `clears`, `days` (days since first run) | `p4BootDone` |
| `run_start` | `ship`, `rung`, `mut`, `wk` (0/1), `meta`, `clean`, `pure`, `speed` | `startRun` hook |
| `run_end` | `ship`, `wk`, `out`, `ew`, `dur`, `kills`, `coins`, `lvl`, `rung`, `mut` | `p4OnRunLogged(rec)` |
| `card_pick` | `lvl`, `kind`, `id`, `offer` (array) | derived from `rec.lu` in `p4OnRunLogged` |
| `cache_pick` | `src`, `kind`, `id`, `wave` | from `rec.cache`; `src` is `S`, `P` or `U` for the three caches and, since 4.0, `E` for an evolution pod |
| `charge_use` | `kind`, `n` | from `rec.ch` |
| `unlock` | `kind`, `id`, `why` | `p3bLog` (`game.js:L5419`) hook |
| `ability_equip` | `id`, `slot`, `lv` | Loadout |
| `hardpoint_buy` | `t`, `n` | Upgrades |
| `store_view` | `from` | Store open |
| `store_buy` | `sku`, `result` | 4.1.5 |
| `store_restore` | `result`, `n` | 4.1.6 |
| `ad_show` | `placement`, `result` | 4.1.7 |
| `weekly_start` | `wk`, `gen` (2 since 4.0: only the present generation can be flown), `ship` | 4.3 |
| `weekly_end` | `wk`, `medal`, `score` | 4.3 |
| `log_mark` | `vol`, `mark` | 4.5 |
| `cos_equip` | `kind`, `id` | 4.5 |
| `xfer` | `op` (`export`, `import`, `undo`), `result` | 4.1.8 |
| `perf` | `fps10`, `fps50`, `alive`, `wave` | run end, from a 1 Hz frame-time sampler that runs only while `p4AnOn()` |

### 4.2.3 The sink

`P4AnSink = { id:null, send(batch) → Promise<{ ok:true }> }` (no-op). With a provider, events queue in memory (at most 200,
flushed at run end and on `visibilitychange` to hidden); nothing is written to localStorage. `NOVA.p4.anTap(true)` keeps the last
100 validated events in memory for tests (even with no provider and no consent); it is off by default and never persisted.

### 4.2.4 Play data-safety drafts (D23)

Two drafts go into `docs/play-data-safety.md` (a new file made by Part A3; the owner pastes them into Play Console).

**Draft 1 — now (no analytics provider, simulated billing, no ads SDK):**

| Question | Answer |
|---|---|
| Does the app collect or share any required user data types? | No |
| Is all user data encrypted in transit? | Not applicable (no data leaves the device) |
| Can users request that data be deleted? | Not applicable; all progress is on the device (uninstalling deletes it) |
| Notes for the reviewer | Purchases and ads are simulated in this build; the transfer code is text the player copies by hand |

**Draft 2 — with a provider (soft launch), to finish once D24 picks the SDKs (every row: verify against that SDK's own
disclosure):**

| Data type | Collected | Shared | Optional | Purpose |
|---|---|---|---|---|
| App activity: app interactions (the 4.2.2 events) | yes | no (processor only) | yes (consent prompt) | Analytics |
| App info and performance: diagnostics (`perf`) | yes | no | yes | Analytics |
| Device or other IDs (the provider's install id) | yes | no | yes | Analytics |
| Device or other IDs, approximate location, app interactions (AdMob, if rewarded ads ship) | per AdMob's disclosure | per AdMob | per UMP consent | Advertising (the revive ad only) |
| Financial info: purchase history (Play Billing / RevenueCat) | per the billing SDK's disclosure | per that SDK | no | App functionality |

Encrypted in transit: yes. Deletion: through the provider's deletion request process (link in the privacy policy, D25).

### 4.2.5 Save, handles, tools and exit tests (4.2 part)

- Save: `save.consent` (shape-checked every boot by `p4Norm`; device-local). No migration beyond the default `{ an:'unset' }`.
- Handles: `NOVA.p4.track(name, props)` (validate only), `anTap(on)`, `anEvents()`, `anStats()` → `{ sent, dropped, queued }`,
  `setProvider(name)` (test only: shows the prompt path; the sink stays a no-op).
- Tools: `tools/bot/net.js` (new, or a `--net` flag in `soak.js`): runs the bot with `page.on('request')` and fails on any request
  that is not `file:` or `data:`.

| Test | Source | n | Pass |
|---|---|---|---|
| No request leaves the page in a full bot run (menus, Store, buy, restore, revive ad, transfer export / import) | `net.js` | 12 runs (`mid35`, seeds 1-12) | 0 requests |
| No prompt while `P4_AN_PROVIDER === null` | `net.js` + `shot.js` | 12 runs | never shown |
| Every emitted event validates (with `anTap`) | `net.js` | 12 runs | 0 dropped |
| The prompt path with `setProvider('Test')`: shown once after run 1, equal buttons, answer stored, Settings switch works | `shot.js` | 360×640, 640×360, 1280×800 | layout checks pass |

### 4.2.6 Build split (4.2 part)

**Part A3 — Analytics plumbing** (one builder, about 2 days; can run beside A2)
1. `save.consent`, `P4_AN_PROVIDER`, `P4_EVENTS`, `p4Track`, `P4AnSink`, `p4OnRunLogged` (one-line hook in `rlCommit` next to
   `p35OnRunLogged`), the `p3bLog` hook, the prompt and the Settings text.
2. `net.js`; `shot.js` prompt shots; `docs/play-data-safety.md`.
- Commits: (1) "Phase 4-A3: consent, event schema and the no-op sink"; (2) "Phase 4-A3: net.js and the data-safety drafts".
- Done when: the 4.2.5 table passes with 0 console errors.

---

## 4.3 The weekly challenge

One fixed, fair loadout per week, the same for every player on the same generator. No countdown, no streak, no penalty for a
missed week; a past week is never shown as "missed". Code: a new region `// ===== PHASE 4 · B =====` after `PHASE 4 · A`.

### 4.3.1 Where it lives

- **The Missions screen gains a 5th tab, `Weekly`, placed second:** Daily · Weekly · Lifetime · Mastery · Board
  (`index.html:L279-L282`). It appears once `save.lifeStats.bosses ≥ 1` (the first sector boss), the same moment the Board
  starts to matter; before that the screen keeps 4 tabs.
- With 5 tabs at ≤ 400 px wide: tab font 11.5 px, letter-spacing `.02em`, 8 px dot badges (the probe measured a 1 px
  overflow on "Mastery" without this). `shot.js` asserts no tab overflows at 360×640, 640×360 and 1280×800.
- The Missions tile's small label (`index.html:L90`, today `Daily · Board`) becomes `Daily · Weekly · Board` once the tab exists
  (`shot.js` checks it for overflow).
- A dot on the Weekly tab and on the Missions tile (`updateBadges`, `game.js:L3418`) while this week's challenge has not been
  flown. It clears when the week is flown once or the tab is opened; it never returns that week.

```
 ┌ Missions ─────────────────────────────────────┐   360×640
 │ [Daily][Weekly•][Lifetime][Mastery][Board]     │
 │ WEEK 51 · DEC 14 – DEC 20                      │
 │ ┌────────────────────────────────────────────┐ │
 │ │ [ship] Reaper · lent for the week           │ │
 │ │ One Gun Short · stat cards count double     │ │
 │ │ Weapons: the 7 classic weapons · 5 + 5 slots│ │
 │ │ Ability: Cryo Nova Lv 5                      │ │
 │ │ Mutator: Horde · Twist: Ironclad             │ │
 │ │ Your best: 23,415 · SILVER                   │ │
 │ │ [        FLY THIS WEEK         ]             │ │
 │ └────────────────────────────────────────────┘ │
 │ Bronze 10,000 · Silver 20,000 · Gold 30,000    │
 │ · Platinum: clear the expedition               │
 │ RIVALS THIS WEEK                [Paste result] │
 │  1  KESTREL    41,220  GOLD                     │
 │  2  You        23,415  SILVER                   │
 │ Callsign: PILOT-7QX  [Edit]       Past weeks › │
 └────────────────────────────────────────────────┘
```

Exact text: header `WEEK <ww> · <MON D> – <MON D>` (no time, no "ends in"); the button `FLY THIS WEEK`; the explainer under
the medals (small): `Everyone flies the same ship, weapons and ability this week. Your upgrades, relics and Hardpoints stay in
the hangar. Fly it as often as you like; your best score counts.`

### 4.3.2 The week

- The ISO 8601 week of the device's local date (dailies already use the local date, `localDateStr`, `game.js:L3302`). Week id
  `YYYY-Www`. Index `idx` = whole weeks since Monday 2025-12-29 (2026-W01 = idx 0).
- Checked with `probe/isoweek.js`: 2026-12-20 is 2026-W51 (Monday 2026-12-14, idx 50); 2026 has a W53 (Monday 2026-12-28);
  2027-01-04 is 2027-W01 (idx 53).
- A new week appears on Monday (local). A run started before midnight on Sunday counts for the week it started in.

### 4.3.3 The setup generator (generation 1, frozen)

`seed = fnv1a32('nova-weekly|1|' + weekId)`; `R = mulberry32(seed)`. Generation 1 never changes after release: new content
(the Corsair, its weapons) enters only a later generation (4.3.10).

| Field | Rule |
|---|---|
| Ship | `GEN1_SHIPS[(idx * 2 + 1) % 5]`, `GEN1_SHIPS = ['vanguard','reaper','bastion','specter','sovereign']`: every ship once in 5 weeks, never twice in a row (W51: Reaper) |
| Ability | `GEN1_ABIL[idx % 6]`, `GEN1_ABIL = ['tempest','meteor','singularity','cryo','chrono','annihilate']` at Lv 5 (Midas Protocol is left out: it earns coins, not score) |
| Mutator | with chance 0.6 one of the 5 (`R` picks uniformly), else none |
| Twist | one of 8 (table below), drawn again while it would do nothing: `wide` with Wild Draft or in a Sovereign week |
| Finale | `G.runSeed = seed % 4` (a run draws 0-3 at `game.js:L2361`), so the wave-40 ultimate picked from it (`L803`, `L1700`) is fixed for the week |
| Setup hash | `fnv1a32(JSON.stringify([gen, ship, abil, mut, twist])) & 0xffff` (in the result code) |

| Twist | Card text | Params (merged into the run's `G.lp`) |
|---|---|---|
| `blitz` | `Blitz: waves last 25% less time.` | `waveTimeK 0.75` (new neutral key `waveTimeK: 1` in `ladderParams`; `waveDuration` × `LPk().waveTimeK`) |
| `escort` | `Escorts: bosses bring 2 more escorts.` | `escorts +2` |
| `surge` | `Elite Surge: surges of elites, as at Threat 6.` | `surge: true` |
| `drought` | `Drought: start with 1 fewer of each charge.` | `chargeDelta −1` |
| `overstock` | `Overstock: start with 1 more of each charge.` | `chargeDelta +1` |
| `wide` | `Wide Draft: level-ups show 1 more card (max 4).` | `handDelta +1` |
| `ironclad` | `Ironclad: bosses have 30% more HP and attack 13% more often.` | `bossHpK 1.3`, `bossCdK 0.87` |
| `hair` | `Hair Trigger: everyone deals 20% more damage.` | `dmgK 1.2`, `playerDmgK 1.2` |

`p4WeekParams()` = `ladderParams(0, mut)` merged with the twist by the same rule as mutators (`game.js:L4973-L4978`), with
`escorts` added to the keys that add (today only `affixShift`, `handDelta` and `chargeDelta` add; an unlisted key is ignored).

### 4.3.4 The fair start

| Part of the loadout | In a weekly run |
|---|---|
| Ship | the week's ship, lent: its stats (`SHIPS[k].mods`), rule (`SHIP_RULES`) and starting weapon; the player's paint for it if owned, else Base |
| Weapon pool | exactly the 7 classic weapons (`G.p4Lend.guns`); weapons the player owns beyond them are not dealt |
| Slots | 5 weapon + 5 passive (`P35B_CAP_WEEKLY`); Hardpoints ignored; ship rules that change slots apply as usual |
| Ability | the week's ability at Lv 5 in one slot; the player's abilities, levels and variants are off |
| Permanent upgrades | lent: every meta track at `P4_WK_META = 10` (the same for everyone); the player's own levels are off |
| Relics, ×2 Coins, Charge Rack | off (the run is clean by definition) |
| Modules and stat cards | the generation's modules and cards are lent (no Board gating): `P4_GEN1_MODS` / `P4_GEN1_CARDS`, frozen copies of the 2.4 lists, so modules and cards added later (4.4.7) never change a generation-1 week |
| Start, Threat, revive, Endless | W1, Threat 0 plus the week's mutator and twist; no revive of any kind; no Continue into Endless on victory |
| Speed | the player's choice (Calm or Fast Forward); the score uses game time, so speed never changes it |

Hooks (one line each, outside the region):

| # | Site | Change |
|---|---|---|
| B1 | `p3RunStart` (`game.js:L5061-L5075`) | when a weekly is pending: `G.wk`, `G.p4Lend`, `G.p4Ship`; rung 0, the week's mutator, `G.lp = freeze(p4WeekParams())`, `G.pure = false` |
| B2 | the in-run `save.ship` reads (`L319`, `L339`, `L3357`, `L3894`, `L4759`, `L5062`, `L5140`) | `p4RunShip()` (= `G.p4Ship` during a weekly, else `save.ship`) |
| B3 | `baseStats` (`L314-L316`) | `m = p4Meta() || (pure ? zeros : save.meta)`; relics zero when `G.p4Lend` |
| B4 | `p35InPool` (`L6301`) | `if (G.p4Lend && G.p4Lend.guns) return G.p4Lend.guns.includes(k);` (today it only adds the lent guns to the owned pool) |
| B5 | `p35bCapsFor` call (`L6846`) | pass `G.metaOn === false && !G.p4Lend` as `pure` (today a weekly with meta off would get 4 + 4) |
| B6 | `isUnlocked` (`L5404`) | modules and cards return true during a weekly run |
| B7 | `p3ChargeStart` (`L4906`) | no Rack during a weekly |
| B8 | `rollCards` / `rollCache` callers (`p2DealHand` `L2517`, `openCache` `L4389`) | through `p4Seeded(key, fn)` during a weekly (4.3.5) |
| B9 | `renderReviveButtons` (`L3173`), `expShowVictory` (`L4750`) | no revive buttons; `vEndless` hidden |
| B10 | `p3OnClear` (`L5103`), `expVictory` (`L4691-L4722`), `p3bOnRunLogged` (`L5797`), `commitSummary` mastery (`L3387-L3391`) | a weekly run never advances the ladder, never records `save.exp`, first clears, Board feats or ship mastery |
| B11 | `rlRecord` (`L3931`) | `rec.wk = { id, gen, setup, ship, mut, twist, score, medal }` (2.2's `p35RefSeed` and `p35OnRunLogged` already skip `rec.wk`) |
| B12 | `waveDuration` (`L431`) | `× LPk().waveTimeK` |

A weekly run is otherwise a real run: it pays its coins and Crate Keys and counts for lifetime stats, quests and dailies.

### 4.3.5 Seeded deals

Spawns stay random (they depend on frame timing), but every offer the player chooses from is seeded by the decisions so far:
`p4Seeded(key, fn)` swaps `Math.random` for `mulberry32(fnv1a32(seed + '|' + key))` inside `try / finally` and calls `fn`.

| Offer | Key |
|---|---|
| a level-up hand, including each reroll | `'deal:' + G.p4DealN++` |
| a cache (sector, supply pod, finale, salvage) | `'cache:' + src + ':' + G.wave + ':' + G.p4CacheN++` |
| forks | already deterministic (`phase2ForkOffers`, `game.js:L1412`) |

Two pilots who make the same choices see the same hands in the same order.

### 4.3.6 Score and medals

```
score = cleared ? 50,000 + max(0, 1,500 − T) × 10
                : (W − 1) × 1,000 + min(999, floor(K / 10))
```

T = run time in game seconds (`G.time`), W = the wave reached (`G.bestWave`), K = kills. A clear always outscores a loss
(a loss tops out at 39 × 1,000 + 999 = 39,999).

| Medal | Needs | Reward (once per week) |
|---|---|---|
| Bronze | 10,000 (reach wave 11) | 25 ge |
| Silver | 20,000 (reach wave 21) | 25 ge |
| Gold | 30,000 (reach wave 31) | 40 ge |
| Platinum | a clear | 60 ge |

- A run that earns several medals at once pays each. Medals already paid that week pay nothing again. Most a week: 150 ge.
- ge become coins by the 2.2 rule `p35Coins(ge, min)` (`game.js:L6264`) with `min = ge × 10`: 150 ge is 1,500 coins for a new
  player (ref 400) and 15,000 for a mid player (ref 8,000). Compare: the pacing model pays 22 ge of dailies per 90-minute day.
- The run's own coins arrive as in any run. No coins are sold and no ad pays any.

### 4.3.7 Result code, callsign and rivals

- **Callsign:** `save.p4.wk.cs`, up to 10 characters from `A-Z 0-9 space - _ .` (typed lowercase is uppercased). Default
  `PILOT-` + the first 3 characters of `save.sid` after the `S`. Edited in the Weekly tab.
- **Result screen:** the game-over and victory screens of a weekly show the tag `WEEKLY · WEEK 51`, the score, the medal(s) won
  (`+25 ge → 2,500 coins`), `New best!` when it is, and a `Share result` button that copies
  `NOVA SURVIVOR · Week 51 · Reaper · GOLD · 33,412 · NW1-XXXXX-XXXXX-…` and toasts `Result copied.`
- **Code `NW1-`:** Crockford base32, groups of 5 joined by `-`. Bits, most significant first: version 4 (= 1) · year − 2026 7 ·
  week 6 · gen 3 · setup 16 · ship 4 · outcome 2 (0 fell, 1 cleared) · wave 6 · time 12 (seconds, capped 4,095) · kills 16
  (capped 65,535) · weapon count 3 · per weapon: id 5 (`P4_WPN_IDS`, append-only), level − 1 3, evolved 1, fork 2 · callsign
  length 4 · callsign 6 bits per character · check 20 = `fnv1a32('nova-rc1|' + payloadHex) & 0xfffff`. The score is not
  stored; the decoder recomputes it. Five weapons and an 8-character callsign: 206 bits, 42 characters, about 54 with the
  prefix and dashes.
- **Rivals:** `Paste result` takes a code (or the whole shared line). Valid codes for this week, generation and setup join the
  list (at most 30 entries; a newer code with the same callsign replaces the older). Codes for another week are kept under
  `Past weeks`. Each row: rank, callsign, score, medal; tapping shows ship, wave, time, kills and weapons. `×` removes a rival.
  The player's own best is a row marked `You`.

| Paste result error | Text |
|---|---|
| not a code | `That isn't a NOVA weekly result.` |
| check fails | `The result code is damaged. Copy it again.` |
| newer version or unknown generation | `This result is from a newer weekly. Update the game to compare.` |
| another week | `Saved under Past weeks (Week <ww>).` (a toast, not an error) |
| your own code | `That's your own result.` |

### 4.3.8 Save shape and migration (4.3 part)

```js
save.p4.wk = {
  cs: '',                                    // callsign ('' = the default)
  best: { '2026-W51': { s, m, w, t, k, code } },   // best result per week flown; the last 12 weeks flown are kept
  paid: { '2026-W51': 2 },                   // medals paid that week (0-4); pruned with best
  riv:  [ { wk, gen, setup, cs, s, m, ship, w, t, k, wpn, at } ],   // at most 30 (current week first, then newest)
  seen: '2026-W51',                          // the week whose dot was cleared
};
```

No migration: `p4Shape` creates the block. Run-log records gain `rec.wk` (B11).

### 4.3.9 Handles, tools and exit tests (4.3 part)

`NOVA.p4.weekly`: `setup(weekId)` → the setup and its hash; `week(date?)` → `{ id, idx, from, to }`; `start(weekId)` (bot and
tests: starts a weekly run from the menu); `score(rec)`; `encode(result)` / `decode(code)`; `rivals()`; `pay(weekId, medal)`
is internal only.

Tools:
- `batch.js`: a `weekly` profile and `--weeks 2026-W40..2027-W03` (one weekly run per week per seed; the save is the profile's
  `mid35` save, which the weekly must ignore). `analyze.js --wk`: medal distribution per week and overall, score quartiles,
  deaths by wave.
- `tools/bot/weekly.js` (new): the generation-1 golden file `tools/bot/weekly-gen1.json` (setups for 2026-W01 … 2030-W52,
  committed); the determinism, fairness and result-code tests below.
- `pacing.js`: `--weekly 90` (ge per 7 model days, default 90 = bronze + silver + gold from the second model week), so the pacing
  bands include the weekly.
- `shot.js`: the Weekly tab (with rivals and without), the weekly result screen, at 360×640, 640×360, 1280×800.

| Test | Source | n | Pass |
|---|---|---|---|
| Generation 1 is frozen: 261 weeks equal the golden file, in 3 browsers | `weekly.js` | 261 × 3 | all equal |
| Seeded deals: the first hand and the first cache are identical under two different bot seeds | `weekly.js` | 10 weeks × 2 seeds | 20/20 |
| Fair start: run-start stats, caps, pool and first hand are identical for a `fresh35` and a `late35` save | `weekly.js` | 6 weeks × 2 saves | all equal |
| Caps are 5 + 5 in every weekly (the B5 fix), also with ★ PURE selected in the save | `weekly.js` | 6 weeks | all |
| Medal bands, bot `weekly` profile | `batch.js` + `analyze.js --wk` | 12 weeks × 4 seeds = 48 runs | bronze ≥ 85%, silver 50-85%, gold 15-50%, platinum 2-20% |
| Isolation: a weekly run changes no Board feat, ladder, `save.exp`, mastery, first-clear reward or income ref | `weekly.js` | 12 runs | all |
| Medals pay once per week; replays pay nothing | `weekly.js` | 3 replays | exact coins |
| Result codes: 10,000 random results round-trip; 2,000 single-character mutations rejected | `weekly.js` | 12,000 | 10,000 equal; ≤ 1 false accept |
| No countdown or "missed" text in any Weekly string | `weekly.js` (string scan) | — | none |
| 5 tabs fit; the Weekly tab and result screen pass the layout checks | `shot.js` | 3 sizes | all |

Knobs, in tuning order: `P4_WK_META` (10), the medal thresholds, the twist strengths, `P4_WK_ABIL_LV` (5),
`P35B_CAP_WEEKLY` (5).

### 4.3.10 Later generations

A generation is a frozen setup function. Generation 2 (with drop 1) adds the Corsair to the ship rotation, its two weapons to the lent pool
and the drop-1 modules and cards to the lent lists; it starts at a week fixed in the code that ships it, at least 4 weeks after that release, so most players
have updated by then. A build that does not know a generation plays the highest one it knows for that week; its results carry
the generation, so codes from different generations never rank together ("newer weekly" message).

### 4.3.11 Build split (4.3 part)

**Part B1 — Weekly core** (one builder, about 4 days)
1. Region `PHASE 4 · B`: ISO week, generator gen 1, twists, `p4WeekParams`, `p4Seeded`, score, medals and payment.
2. Hooks B1-B12; `NOVA.p4.weekly`; `weekly.js` with the golden file.
- Commits: (1) "Phase 4-B1: weekly generator (gen 1), fair start and seeded deals"; (2) "Phase 4-B1: weekly score, medals and
  isolation hooks"; (3) "Phase 4-B1: weekly.js and the gen-1 golden file".
- Done when: the determinism, fair-start, caps, isolation and payment rows pass; a soak of 4 weeks × 2 seeds to wave 40 has
  0 console errors.

**Part B2 — Weekly UI, result code and rivals** (one builder, about 3 days; after B1)
1. The Weekly tab, the dot, the 5-tab layout fix, callsign, result screen tag and share, result code, rivals, past weeks.
2. `batch.js` profile and `--weeks`, `analyze.js --wk`, `shot.js` shots; then the medal-band tuning pass (knob order above).
- Commits: (1) "Phase 4-B2: Weekly tab, result screen and callsign"; (2) "Phase 4-B2: result codes and rivals";
  (3) "Phase 4-B2: weekly bot profile, analyze --wk and shots".
- Done when: every row of 4.3.9 passes.

### 4.3.12 As built in 2.4 (2026-12-22)

Where this list differs from the text above, this list is what ships.

| Topic | As built | Why |
|---|---|---|
| Lent coin tracks (4.3.4) | level 8 (`P4_WK_META`), and enemies gain 2% HP and damage per wave after wave 20 (`P4_WK_LATE`, a `lateStep` key in `ladderParams`) | at level 10 without the ramp 65% of the bot's runs cleared; see the table below |
| Gating (B6) | `isUnlocked` stays as it is; `cardPool` and `rollCache` ask `p4CardOk` / `p4ModOk` | a lent module that is still locked on the Board must not count as found; forks and maxed weapons still do |
| Twist texts (4.3.3) | say what happens: "Two elite Brutes escort every sector boss.", "Waves 18, 28 and 38 are packed with elites.", "Sector bosses have 30% more HP and attack 15% more often." | cooldown × 0.87 is 15% more often, and "as at Threat 6" says nothing to a new player |
| Medals on screen | in coins, never "ge" | `p4WkPay()` shows exactly what is paid |
| Explainer | also says that enemies grow tougher after wave 20 | the ramp is part of the rules |
| Share (4.3.7) | on the results card and on the tab's own best, not on the victory screen; after Collect, Missions opens on the Weekly tab | the victory screen keeps two buttons; the result is final only after it |
| Result code | version 1 also holds the callsign's colour (2 bits), so 4.5 needs no version 2 | both parts ship together |
| Rivals | stored as `{ wk, code, at }`, everything else is read from the code; one row per callsign and week, the better score stays | a stored score could be edited; an older, better result should not vanish |
| Codes of other weeks | a past week: "Saved under Past weeks (Week NN)."; a later week: "Saved for Week NN."; the list is called "Other weeks" while it holds a later one | time zones: a friend's Monday starts earlier |
| Isolation (B10) | a weekly run also skips records, wave-skip tiers, the per-wave XP history, `mastery.evolved`, daily targets and the income reference; coins, Crate Keys, lifetime totals, quests, dailies and log points count | lent power must not raise what a player's own runs are measured against |
| Weekly run in progress | the tab shows the week, FLY is off with "Finish this run first" | Missions opens from Pause too |

**Tuning** (bot `--profile weekly`, 12 weeks 2026-W51 … 2027-W09, 0 page errors; share of runs that reach each medal):

| Lent level / ramp per wave after 20 | runs | bronze | silver | gold | platinum |
|---|---|---|---|---|---|
| band | | 85-100% | 50-85% | 15-50% | 2-20% |
| 10 / none (the spec) | 48 | 100% | 94% | 71% | 65% |
| 10 / 4% | 24 | 100% | 96% | 42% | 17% |
| 10 / 8% | 24 | 100% | 92% | 13% | 0% |
| 9 / 3% | 24 | 100% | 88% | 46% | 8% |
| 8 / 4% | 24 | 100% | 75% | 17% | 0% |
| **8 / 2% (shipped)** | 72 | 100% | 82% | 40% | 11% |
| 7 / 2% | 48 | 100% | 65% | 29% | 15% |
| 5 / none | 24 | 100% | 46% | 29% | 21% |
| 2 / none | 24 | 96% | 29% | 8% | 4% |

- Silver sits near its upper limit: the first 48 runs gave 85.4%, one run over it, so 24 more were flown.
- Level 7 passes too and has more room, but three of its twelve weeks (2027-W04, W08, W09) gave no silver at all; level 8 has no
  such week. One week is easy at both levels: 2026-W51 (Reaper, Wild Draft, Overstock), every run cleared.
- A run takes 9.4 minutes in the median, a clear 14.0. The bot is no human: D29 re-checks the bands with playtesters. The level,
  the ramp, the medal needs and the twists belong to generation 1 now, so a change comes with generation 2.

**Checks:** `tools/bot/weekly.js` covers every row of 4.3.9 except the medal bands (`batch.js --weeks`, `analyze.js --wk`) and the
layout (`shot.js`); it holds a second implementation of the generator, the ISO weeks and the result code, written from this spec.

---

## 4.4 Content drop 1 "Salvage Rights", and drops 2-3

Drop 1 ships as 2.5 (Phase 4-C). Code: a new region `// ===== PHASE 4 · C =====`; data rows go into the existing table
literals (4.4.8), because the Phase 3 and 3.5 loops read those tables when they run.

### 4.4.1 What drop 1 adds

| Item | Kind | How it is earned |
|---|---|---|
| Corsair | ship (6th) | 40,000 coins in the Hangar |
| Harpoon, Mine Layer | weapons | brought into every ship's pool by owning the Corsair (3.5 rule) |
| Blaster forks (Lancer, Storm Fan), Homing Swarm forks (Hunter-Killer, Cluster Warheads) | forks | free, at weapon level 4 like the other forks (D5) |
| Salvage beacons + the module bank | objective | in every run, waves 7, 17, 27, 37 (D3, D10) |
| Cache carriers | objective | in every run, waves 13, 23, 33 (D6) |
| Board tier 5 "Commodore": 6 feats | feats | rewards: 2 modules, 2 cards, 1 mutator, 1 paint |

### 4.4.2 The Corsair

```js
// SHIPS row (game.js:L277-L291)
corsair: { name:'Corsair', sprite:'ship_corsair', weapon:'harpoon', cost:40000, cur:'coins', role:'Raider',
           desc:'A salvage raider: richer caches and faster beacon captures, but it learns slowly.', mods:{ speed:0.06, magnet:0.20 } },
// SHIP_RULES row (game.js:L4885-L4898)
corsair: { id:'scavenger', name:'Scavenger', icon:'chest',
           desc:'Caches show 4 cards. Salvage beacons capture twice as fast.', trade:'XP gain −20%.',
           cacheCards:1, beaconK:2, xpK:0.8 },
```

- **Rule hooks:** `rollCache` deals `3 + (p3RunRule().cacheCards | 0)` cards (`game.js:L4296`, today `while (offer.length < 3)`);
  `beaconK` divides the capture time (4.4.5); `xpK` multiplies `player.xpMult` in `p3ApplyPlayer`.
- **Trade-off:** fewer level-ups (−20% XP) in exchange for better module choices; the ship leans on caches, beacons and
  carriers, so it rewards pilots who chase objectives.
- **Price: 40,000 coins** (between Specter 35,000 and Sovereign 80,000, as the 3.5 spec's placeholder, 5.2). The pacing model
  (`tools/bot/pacing.js` with the final 3.5 library `pc6,pc6r,pc6x`, 10 players, 20 h; a scratch copy that adds a sixth ship,
  library runs standing in for its own) gives:

  | Corsair price | Corsair (h, median [min-max]) | Sovereign (h) | All 6 ships (h) | All 6 by 15 h | Unlocks at 20 h |
  |---|---|---|---|---|---|
  | none (2.2) | — | 10.9 [10.3-12.2] | 10.9 (5 ships) | 10/10 | 53 |
  | 30,000 | 4.3 [3.6-4.8] (Specter moves to 7.7, out of its 4-7 band) | 13.2 | 13.2 | 10/10 | 53 |
  | **40,000** | **8.3 [7.6-9.3]** | **13.7 [13.1-14.7]** | **13.7** | **10/10** | **53-54** |
  | 45,000 | 8.8 [8.2-9.6] | 13.8 | 13.8 | 9/10 | 53-54 |
  | 50,000 | 9.2 [8.5-10.2] | 14.1 | 14.1 | 8/10 | 53-54 |
  | 55,000 | 9.5 [8.8-10.4] | 14.4 | 14.4 | 8/10 | 53-54 |
  | 40,000 and Sovereign 70,000 | 8.3 | 13.2 [12.2-14.1] | 13.2 | 10/10 | 53.5 |

  40,000 keeps the order of the fleet (Specter, Corsair, Sovereign), keeps Specter in its band, and puts every ship within
  15 hours for every simulated player. A sixth ship necessarily delays the last one for a player who buys all of them (the model
  buys in price order with a 25% ship fund), so the 3.5 bands "Sovereign 8-13 h" and "all 5 ships by 13 h" become "Corsair 7-10 h",
  "Sovereign 11-15 h" and "all 6 ships by 15 h for ≥ 8 of 10" (owner confirmation 6). Cutting the Sovereign to 70,000 only moves it
  to 13.2 h, so it is not recommended. For a player who already owns all five ships (ref ≈ 8,000-25,000 coins per run) the
  Corsair is 2-5 runs of income.
- **Look:** a swept, asymmetric raider hull with a forward harpoon spar (sprites.js `DEFS` row `ship_corsair`, `L1190-L1215`, with
  its nozzles, and `DEFER_ORDER`, `L1221-L1222`). Base accent **cobalt `#4f7dff`** (`P3_BASE_ACC`): about 32° of hue from
  Vanguard's `#5fe3ff` and 51° from the grunt's `#b56bff`, so the player ship never reads as an enemy.
- **Paints:** the four shared slots (`P3_PAINT_SLOTS` hex rows: Arctic `#bff6ff`, Gilded `#ffd36a`, Ember `#ff7a3d`, Apex
  `#ff4dd2`) plus Starlight (registered by `p35PaintsRegister`, `game.js:L6663`, and granted to Supporter owners by the
  idempotent boot step, 4.1.3). `corsair.board` is a tier-5 feat reward (4.4.7); `.r3` and `.r10` come from the Threat ladder
  as for every ship.

### 4.4.3 Harpoon and Mine Layer

Both are normal weapons (max level 7, a level-4 slot in the caps like any weapon) with an evolution on a catalyst no other
recipe uses (today's catalysts: proj, dmg, fire, speed, hp, range, regen; `game.js:L4201-L4209`).

```js
harpoon: { name:'Harpoon', icon:'harpoon', cd:1.6, dmg:42, speed:640, pierce:2, color:'#4f7dff', max:7, kb:0, normal:true,
           desc:'Fires a barbed harpoon at the toughest enemy in range. It pierces 2 foes and reels the last one 90 px toward you, stunned for 0.4 s.',
           evolve:{ name:'Leviathan Line', stat:'knock', statName:'Knockback', dmgMul:1.6,
                    desc:'The line chains 3 targets and slams them together: a 90 px blast for 60% damage where they meet.' } },
mines:   { name:'Mine Layer', icon:'mine', cd:1.2, dmg:26, color:'#9dff5c', max:7, kb:0.8,
           desc:'Drops a proximity mine behind you. Mines arm in 0.4 s, last 10 s and blast foes within 70 px. Up to 4 at once (+1 at levels 3, 5, 7).',
           evolve:{ name:'Minefield Matrix', stat:'magnet', statName:'Magnet', dmgMul:1.5,
                    desc:'Mines drift toward foes within 160 px, and each blast leaves a half-strength mine behind.' } },
```

| Rule | Harpoon | Mine Layer |
|---|---|---|
| Target | toughest enemy within 420 px (boss > elite > highest HP), else the nearest | none: dropped 24 px behind the ship |
| Per level | +12% damage; +1 pierce at levels 3 and 6; cooldown −4% | +12% damage; +1 mine at levels 3, 5, 7; radius +4 px |
| Reel | only non-elite, non-boss enemies; elites and bosses take +25% damage instead | — |
| Evolution recipe (`EVO_RECIPES`) | `harpoon: { stat:'knock', n:3, clue:'Pull hard enough and the line drags the deep along.' }` | `mines: { stat:'magnet', n:3, clue:'A field that hungers draws its prey in.' }` |
| Fire hook | `fireWeapon` switch (`game.js:L1246`): `case 'harpoon': case 'mines': p4cFire(w, p); break;` | same |
| Run-log id | `P4_WPN_IDS` index 7 | index 8 |

- **Pool:** `P35_SHIP_WEAPONS.corsair = ['harpoon', 'mines']` (`game.js:L6293`).
- **The `P35_WEAPONS` split (must ship with the weapons):** `P35_WEAPONS` (`game.js:L6093`) is every non-unique weapon, and it is
  also used as "the 7 weapons of 2.1" to grandfather pre-2.2 saves (`L6149`) and in the 2.2 notice (`L6696`). Adding two weapons
  would hand Harpoon and Mine Layer to every 2.1 save that migrates (or is imported, 4.1.8) under 2.5. Add a frozen
  `P35_POOL_21 = ['blaster','spread','missile','orbit','nova','laser','shield']` and use it at `L6149` and `L6696`; keep
  `P35_WEAPONS` (now 9) for the pool counters (`L6304`, `L6415`, `L6788`, `L6856`, `L6860`, `L7051`). The weekly's lent pool is
  `P35_POOL_21` in generation 1 (4.3.4).
- **Icons:** `harpoon` and `mine` in `icons.js`.

### 4.4.4 Blaster and Homing Swarm forks (D5)

Rows in `PHASE2_FORKS` (`game.js:L1381`), same shape and the same level (`FORK_LEVEL = 4`):

```js
blaster: [
  { id:'lancer', title:'Lancer', tags:['BOSS'], color:'#9fe8ff',
    desc:'One heavy bolt per volley instead of a fan. Each bolt it replaces adds 60% damage; it pierces 2 foes.',
    merge:true, mergeK:0.6, pierce:2 },
  { id:'stormfan', title:'Storm Fan', tags:['AREA'], color:'#3df0ff',
    desc:'+2 bolts in a 50% wider fan. Each bolt deals 20% less damage.',
    extraProj:2, spreadMul:1.5, dmgMul:0.8 },
],
missile: [
  { id:'hunter', title:'Hunter-Killer', tags:['BOSS'], color:'#ffb35b',
    desc:'Missiles lock onto the toughest foe in range. +45% damage, 1 fewer missile.',
    dmgMul:1.45, projDelta:-1, target:'toughest' },
  { id:'cluster', title:'Cluster Warheads', tags:['AREA'], color:'#ff7a3d',
    desc:'Each missile bursts into 3 bomblets on impact (35% damage each, 40 px). 15% slower fire.',
    bomblets:3, bombFrac:0.35, bombR:40, cdMul:1.15 },
],
```

Lancer's damage with n bolts in the fan: `base × (1 + 0.6 × (n − 1))`; Multishot still adds bolts to merge. The evolutions keep
working on top (Astral Railstorm pierces everything; Dragonfire Swarm adds 2 explosive missiles).

### 4.4.5 Salvage beacons and the module bank (D3, D10)

- **When:** at the start of every wave with `waveInSector(w) === 6`: waves 7, 17, 27, 37 (and every 10 waves in Endless).
  Never on a boss wave or a breather. Hook: `p2WaveStarted` (`game.js:L4327`), one line.
- **Where:** 520 px from the player at a random angle (in a weekly through `p4Seeded('beacon:' + w)`).
- **Capture:** a 90 px ring. 4.0 s inside it captures (÷ `beaconK`: 2.0 s in the Corsair; Signal Booster halves it again and
  widens the ring 40%). Progress drains at 0.5 s per second outside the ring. The beacon lasts 40 s from spawn.
- **Guards:** the first time the player enters the ring, 6 enemies of the wave's mix spawn 300 px around the beacon (plus one
  `brute` from sector 2 on). Guards are ordinary enemies (they count toward the alive cap).
- **Reward:** a **salvage cache** drops at the beacon: `CACHE_SRC.B = { name:'Salvage cache', charges:{ reroll:1 }, evos:1,
  floor:'rare', drift:3 }`, `RAR_W.B = { common:45, rare:40, epic:15 }`.
- **The module bank:** in a salvage cache, under each module card without a `req`, a small button `Bank for next run`. Banking
  takes no module now and stores it: `save.p4.bank = { mod, at }`. One bank per run and one banked module at a time (while one is
  stored the button reads `Bank full: <name>` and is disabled). The next run with meta on (not ★ PURE, not a weekly) starts with
  the module installed (toast `Banked module installed: <name>`) and the bank empties. Modules sit outside the caps.
- **Text:** spawn toast `Salvage beacon detected — hold the ring to capture it`; capture toast `Beacon captured!`; timeout toast
  `Beacon signal lost`. A cyan edge chevron (as `p2DrawCacheArrows`) and a progress arc on the ring.
- **Run log:** `rec.bc` (beacons captured), `rec.bank` (1 if the run started with a banked module).

### 4.4.6 Cache carriers (D6)

- **When:** at the start of every wave with `waveInSector(w) === 2` from sector 1: waves 13, 23, 33 (Endless: every 10). One
  carrier (two, and also at `waveInSector 7` from sector 0, under the Convoy mutator).
- **The enemy:** `E_DEF.carrier = { r:24, hp:140, spd:58, dmg:0, xp:6, coin:1, color:'#ffd36a', mass:3, carrier:true }`
  (`E_DEF`, `game.js:L624-L635`): HP scales with the wave like every enemy; it never attacks and never takes an elite affix. It
  spawns at the edge of the view and flees from the player (it moves away; beyond 700 px it wanders). After 15 s it escapes
  (fades out).
- **Reward:** destroyed, it drops a supply pod (`'P'`) where it died (Prize Crew: a sector cache `'S'` instead, and it flees 20%
  slower). Hook: `killEnemy` (`game.js:L1134-L1191`), one line beside `p2OnKill`.
- **Text:** spawn toast `Cache carrier spotted — catch it before it escapes!`; escape toast `The cache carrier escaped.`; a gold
  edge chevron while it is off screen.
- **Run log:** `rec.cc` (carriers destroyed).

### 4.4.7 Board tier 5 "Commodore"

`BOARD_TIERS` (`game.js:L5680`) gains `{ t:5, name:'Commodore', need:3 }`: it opens after 3 tier-4 feats, so veterans can start at
once and new players meet it after about 12 hours. No tier-5 feat is grandfathered (the content is new).

| id | Icon | Name | Condition (card text) | Test | Reward |
|---|---|---|---|---|---|
| `t5_salvage` | chest | Salvage Rights | Capture 3 salvage beacons in one run | `(r.bc \| 0) >= 3` | module `signal` |
| `t5_boarding` | target | Boarding Party | Destroy 3 cache carriers in one run | `(r.cc \| 0) >= 3` | mutator `convoy` |
| `t5_marque` | rocket | Letter of Marque | Clear the expedition in the Corsair | `r.cleared && r.ship === 'corsair'` | paint `corsair.board` |
| `t5_deepcatch` | starburst | Deep Catch | Evolve the Harpoon or the Mine Layer | `/^(harpoon\|mines):\d+E$/` in `r.wpn` | card `shortfuse` |
| `t5_branching` | swirl | Branching Paths | Choose 3 weapon forks in one run | `(r.fork \|\| []).length >= 3` | module `prize` |
| `t5_rainyday` | chest | Rainy Day | Clear the expedition with a banked module installed | `r.cleared && r.bank` | card `magclamp` |

New content behind them:

| Reward | Kind | Text |
|---|---|---|
| `signal` Signal Booster | module, rare | `Salvage beacons capture twice as fast, and their ring is 40% wider.` |
| `prize` Prize Crew | module, epic | `Cache carriers drop a sector cache (rare or better) instead of a supply pod, and flee 20% slower.` |
| `shortfuse` Short Fuse | card (gated, max 3) | `+25% blast radius (Nova Pulse, Mine Layer, explosions); −8% fire rate.` |
| `magclamp` Mag Clamp | card (gated, max 3) | `+60% pickup range; −6% move speed.` |
| `convoy` Convoy | mutator (+10% coins) | `Cache carriers come in pairs, every 5 waves. Enemies have 15% more HP.` params `{ hpK:1.15, convoy:true }` (new neutral key `convoy:false` in `ladderParams`) |
| `corsair.board` | paint | Arctic for the Corsair |

The module count goes from 20 to 22 (`MODULE_KEYS`), the mutators from 5 to 6, the feats from 22 to 28.

### 4.4.8 Registration (where each row goes)

The Phase 3 and 3.5 loops run once, at load, over the table literals, so the Corsair must be a **row in each literal**, not a
patch from the 4-C region:

| Table | Line | Row |
|---|---|---|
| `SHIPS` | `game.js:L277-L291` | `corsair` (4.4.2) |
| `SHIP_RULES` | `L4885-L4898` | `corsair` |
| `P3_BASE_ACC` | `L5473` | `corsair:'#4f7dff'` |
| `P3_PAINT_SLOTS` hex rows | `L5475-L5478` | `corsair:` per slot (the `P3_PAINTS` loop at `L5481-L5488` then makes its paints) |
| `P35_SHIP_WEAPONS` | `L6293` | `corsair:['harpoon','mines']` |
| `WEAPONS`, `EVO_RECIPES`, `PHASE2_FORKS` | `L184-L229`, `L4201-L4209`, `L1381` | 4.4.3, 4.4.4 |
| sprites.js `DEFS`, `DEFER_ORDER` | `sprites.js:L1190-L1215`, `L1221-L1222` | `ship_corsair` |

The ladder (`p3Norm`, `game.js:L5082-L5102`), paint selection (`p3bNorm`, `L5865`) and Starlight loops pick the row up at boot.
`tools/bot/saves.js` (`SHIPS` list at its top) and `pacing.js` (`SH` list and the "all ships" check) gain the Corsair.

### 4.4.9 Save shape and migration (4.4 part)

- New: `save.p4.bank = { mod:null, at:0 }`; run-log fields `rec.bc`, `rec.cc`, `rec.bank`.
- No migration: owning nothing new, a save simply sees a sixth ship for sale. Supporter owners get the Corsair's Starlight paint
  at the first 2.5 boot (idempotent grant). `p35Repair` keeps working for 2.1 saves with the `P35_POOL_21` split (4.4.3).
- `saves.js` asserts on every fixture: the Corsair row, 6 paints for it (Starlight owned only by the `sup` fixture), a ladder
  array for it, 7 (not 9) grandfathered pool weapons on the 2.1 fixtures, and no change to anything owned.

### 4.4.10 Drops 2 and 3: the calendar

| Drop | Release | Contents (from the ROADMAP deferred list) |
|---|---|---|
| 1 "Salvage Rights" | 2.5, about 3 weeks after 2.4 | this section |
| 2 "Deep Field" | about 8 weeks after drop 1 | asteroid field (D3), a between-sector refit (D9), sector mutators (D11), Scatter Cannon and Aegis Shield forks (D5, then all 7 classic weapons have forks), weekly generation 2 (the Corsair joins), Flight Log volume 2 |
| 3 "Risk and Reward" | about 8 weeks after drop 2 | risk beacons (D3), super modules from card pairs (D7), forks for Harpoon and Mine Layer |

Rules that keep the calendar free of FOMO:
- Every drop is **permanent**: nothing is time-limited, nothing says "available until", and a player who skips months finds every
  drop waiting.
- Dates are announced by month (release notes, the store listing), never as a countdown in the game.
- Each release shows one "What's new" sheet (the `p35Notice` sheet, once per version) and nothing else.
- A drop never moves a price, a medal or a feat that already exists.

### 4.4.11 Handles, tools and exit tests (4.4 part)

`NOVA.p4c`: `tables()` (beacon / carrier numbers, new rows), `beacon()` (spawns one now), `carrier()`, `bank()` (the bank),
`give('ship','corsair')` through the existing `NOVA.p35.give`.

Tools:
- **The library:** a new pacing library `p4lib` recorded with the 2.5 build: the 3.5 header commands (`pacing.js:L9-L17`) with
  `corsair` added to every `--ships` list that has `specter`, plus `--fleet …,corsair` on the lv30 cell.
- **Bot objectives:** `bot-inpage.js` moves into a live beacon ring when no enemy is within 140 px, and steers toward a live
  carrier when it is within 600 px (flag `--obj off` disables both, to measure a player who ignores them).
- `analyze.js --obj`: beacons spawned / captured, carriers spawned / destroyed, banked modules used; kill shares of Harpoon and
  Mine Layer; fork pick rates.
- `dpsbench.js`: the two new forks against their siblings (crowd and boss benches, as Phase 2).
- `shot.js`: Hangar with 6 ships (360×640 scroll), the Corsair paint row, a 4-card cache with the Bank button, Board tier 5.

| Test | Source | Profile, n | Pass |
|---|---|---|---|
| Pacing with drop 1 | `pacing.js --lib p4lib --weekly 90` | 10 players, 20 h | unlocks 48-60; Board feats 17-26 of 28; Reaper ≤ 2 h; Bastion ≤ 3.5 h; Specter 4-7 h; Corsair 7-10 h; Sovereign 11-15 h; all 6 ships by 15 h ≥ 8/10; Hardpoint bands as 3.5; R check ≤ 120 |
| Clears stay in the 3.5 band with beacons and carriers on | `batch.js` + `analyze.js` | `mid35`, 6 ships × 8 seeds = 48 | 70-90% |
| The first session still works | `batch.js` | `fresh35`, 48 | pass wave 10 in ≥ 75% with 3 weapons |
| Corsair is a sidegrade | `batch.js` | `mid35`, 48 per ship | Corsair within the spread of the other five (3.5 gate: ≤ 25 pp; Sovereign's 29 pp stays an open owner call) |
| New weapons are neither duds nor dominant | `batch.js --wpool harpoon` / `mines` | `mid35`, 48 each | kill share when owned 8-30% |
| New forks are real choices | `dpsbench.js` + `analyze.js` | bench + 48 runs | each fork within ±20% of its sibling on its own bench; each picked in ≥ 25% of its offers |
| Objectives are reachable, not mandatory | `analyze.js --obj` | `mid35`, 48 with `--obj on` and 48 with `--obj off` | captures 50-90% of beacons and destroys 40-80% of carriers (on); clear rate with `off` within 10 pp of `on` |
| Decisions keep their cadence | `analyze.js` (3.5 gap metric) | `mid35`, 48 | a real decision every ≤ 90 s through wave 40; ≤ 12 caches per expedition |
| The bank works and is never misused | `saves.js` + a scripted run | 6 flows | installed once at the next eligible run; never in a weekly or ★ PURE; never a module with `req` |
| Registration | `saves.js`, `shot.js` | 7 fixtures, 3 sizes | all |

### 4.4.12 Build split (4.4 part)

**Part C1 — The Corsair, its weapons and the forks** (one builder, about 5 days)
1. Rows (4.4.8), the `P35_POOL_21` split, the rule hooks, the sprite and icons.
2. Harpoon and Mine Layer behaviour (`p4cFire`), evolutions, the four forks.
3. `saves.js`, `shot.js`, `dpsbench.js` additions.
- Commits: (1) "Phase 4-C1: the Corsair (rows, rule, sprite, paints) and the 2.1 pool freeze"; (2) "Phase 4-C1: Harpoon and
  Mine Layer"; (3) "Phase 4-C1: Blaster and Homing Swarm forks".
- Done when: `saves.js` passes; soaks to wave 40 in the Corsair and with each new weapon have 0 console errors; the fork bench runs.

**Part C2 — Beacons, carriers, the bank and tier 5** (one builder, about 4 days; after C1)
1. Beacons, salvage caches, the bank; carriers; the Convoy mutator; Signal Booster, Prize Crew, Short Fuse, Mag Clamp; tier 5.
2. Bot objectives, `analyze.js --obj`, `shot.js` shots.
- Commits: (1) "Phase 4-C2: salvage beacons and the module bank"; (2) "Phase 4-C2: cache carriers and the Convoy mutator";
  (3) "Phase 4-C2: Board tier 5 and its rewards"; (4) "Phase 4-C2: bot objectives and analyze --obj".
- Done when: the registration, bank and objective rows of 4.4.11 pass with 0 console errors.

Then the tuning pass: record `p4lib`, run every row of 4.4.11, and turn the knobs in this order: beacon guards and capture time,
carrier HP and escape time, the salvage cache rarity, the Corsair's `xpK`, the new weapons' damage, the fork numbers.

---

## 4.5 The Flight Log and cosmetics

An evergreen log of play. It never expires, has no season end, no paid track and no premium lane; every reward is cosmetic.
Code: the `PHASE 4 · B` region (it ships with the weekly in 2.4).

### 4.5.1 Log points

| Source | Points |
|---|---|
| each wave flown (`rec.wp`, weekly runs included) | +10 |
| each sector boss defeated | +25 |
| the wave-40 finale defeated | +60 |
| an expedition cleared | +100 |
| a Board feat completed | +40 |
| weekly medals (once per week each, 4.3.6) | bronze +50 · silver +50 · gold +75 · platinum +100 |

Points are added once per run from the logged record (`p4OnRunLogged`), so a recovered run (the app killed on the victory
screen) is counted once, like its coins.

### 4.5.2 Marks and volumes

- A volume has 24 marks. Mark n costs `min(3,000, 400 + 120 × (n − 1))` points: 400 for mark 1, 3,000 for marks 23 and 24,
  42,520 for the volume.
- Points past mark 24 carry into the next volume, uncapped. Until volume 2 ships (with drop 2) they keep counting and the log
  says `Volume 2 arrives with a coming update. Your points keep counting.`
- Pacing model (`pacing.js` with LP added, Corsair 40,000, `--weekly 90`, 10 players): mark 1 at 0.3 h (18 min), mark 6 at
  2.1 h, mark 12 at 6.2 h, mark 18 at 11.7 h, mark 24 at 19.3 h; 10 marks at 5 h. (The first draft's table, 300 + 100 × (n − 1)
  capped at 2,500 = 34,700 a volume, filled volume 1 in 15.8 h; too fast for "about 20 hours".)
- **Retro credit** (the 2.4 migration, once): `10 × lifeStats.wavesPlayed + 25 × lifeStats.bosses + 100 × exp.clears`, capped at
  15,000 (13 marks), so a veteran starts part-way through volume 1 and still has most of it ahead.

### 4.5.3 Volume 1 rewards

| Mark | Reward | Kind | Mark | Reward | Kind |
|---|---|---|---|---|---|
| 1 | Ion Blue | trail | 13 | Ice | bolt tint |
| 2 | Brass | HUD frame | 14 | Cyan | callsign colour |
| 3 | Lime | bolt tint | 15 | Shards | kill effect |
| 4 | Sparks | kill effect | 16 | Plasma Pink | trail |
| 5 | Ion Belt | menu backdrop | 17 | Holo | HUD frame |
| 6 | Solar White | trail | 18 | Void Reach | menu backdrop |
| 7 | Gold | callsign colour | 19 | Gold | bolt tint |
| 8 | Violet | bolt tint | 20 | Rose | callsign colour |
| 9 | Circuit | HUD frame | 21 | Aurora (two-tone) | trail |
| 10 | Rings | kill effect | 22 | Halo | kill effect |
| 11 | Emerald | trail | 23 | Event Horizon | menu backdrop |
| 12 | Crimson Expanse | menu backdrop | 24 | Logbook paint for every ship (and every later ship) | paint |

| Kind | What it changes | Rules |
|---|---|---|
| Trail | the engine flame colour: `FX.thruster(…, color)` (`game.js:L1738`, today `'#ff9a3c'`) and a tinted copy of the plume canvas (`sprites.js:L1392-L1420`, cached per colour) | — |
| Bolt tint | the Plasma Blaster bolt colour (today `#3df0ff`) | no hue within ±25° of red, luminance ≥ 0.45, so player bolts never read as enemy fire |
| HUD frame | the border of the HP and XP bars | contrast with the bars ≥ 3:1 |
| Kill effect | a small burst on kills | at most 6 particles; off under Reduced effects |
| Menu backdrop | the menu stage shows another sector's theme (`Space.SECTORS`, `space.js:L753`) | menu text contrast ≥ 4.5:1 |
| Callsign colour | the callsign in the weekly rivals list and on shared results (a colour index, 2 bits, added in result-code version 2) | — |
| Logbook paint | a 7th paint slot `log` on every ship (`P3_PAINT_SLOTS.log`, registered like Starlight) | granted with `grantUnlock('paint', ship + '.log', 'log')` |

Cosmetics have no gameplay effect and do not touch clean or PURE rules. None is sold in Phase 4 (owner confirmation 9); if the
owner ever sells one, it is sold as a cosmetic at a fixed price, never in the log and never random.

### 4.5.4 Screens

The Hangar (`index.html:L167`, `renderHangar` `game.js:L2860`) gains a Flight Log panel under the ship list, and the
Hangar tile a dot when a new mark is reached (cleared when the log is opened).

```
 ┌ Hangar ───────────────────────────────────────┐   360×640
 │ … ships …                                       │
 │ FLIGHT LOG · VOLUME 1            MARK 9 OF 24   │
 │ [■■■■■■■■■□□□□□□□□□□□□□□□]                      │
 │ 1,240 / 1,360 to mark 10 · Rings kill effect    │
 │ [ Open the log ]                                │
 └─────────────────────────────────────────────────┘
```

The log sheet lists the 24 marks (icon, name, kind, `EARNED` / `EQUIPPED` / `NEXT` / locked), an `Equip` button per earned
cosmetic (one equipped per kind; `Off` restores the default), and the box `How to earn log points: +10 per wave · +25 per
sector boss · +60 the finale · +100 per clear · +40 per Board feat · weekly medals +50 / +50 / +75 / +100`, with the line `The
Flight Log never expires. Points carry over to the next volume.` A toast on a new mark: `Flight Log: mark <n> — <reward>`.

### 4.5.5 Save shape and migration (4.5 part)

```js
save.p4.fl  = { lp:0, ret:0, seen:0 };   // lifetime log points; retro credit given; marks seen (for the dot)
save.p4.cos = { trail:null, tint:null, frame:null, kfx:null, bg:null, csc:null };   // equipped cosmetic ids (null = default)
```

Earned marks are derived from `lp` (no ownership list to corrupt); the Logbook paints are granted idempotently at boot once mark
24 is reached. The retro credit runs once in the 2.4 migration (`p4v` 2, same backup and failure-injection rules as 4.1.10).

### 4.5.6 Handles, tools and exit tests (4.5 part)

`NOVA.p4.log`: `state()` → `{ lp, vol, mark, next, need }`, `add(points)` (tests), `equip(kind, id)`, `marks()`.

Tools: `pacing.js` adds log points per simulated run (4.5.1) and reports the hour of marks 1, 6, 12, 18, 24; `shot.js` shoots the
Hangar panel and the log sheet; `saves.js` checks the retro credit on every fixture (exact points, capped, once).

| Test | Source | n | Pass |
|---|---|---|---|
| Volume pacing | `pacing.js --lib p4lib --weekly 90` | 10 players | mark 1 ≤ 30 min; 8-12 marks at 5 h; mark 24 at 16-24 h |
| Retro credit exact, capped and once | `saves.js` | 7 fixtures × 2 boots | all |
| Cosmetic readability: bolt tints pass the hue and luminance rule; backdrops keep 4.5:1; kill effects ≤ 6 particles and none under Reduced effects | `shot.js` + a colour check script | all 24 | all |
| No frame-time cost: wave-40 soak with every cosmetic equipped vs none | `soak.js` | 2 × 3 seeds | p10 frame time within 5% |
| Log sheet and Hangar panel layout | `shot.js` | 3 sizes | all |

### 4.5.7 Build split (4.5 part)

**Part B3 — Flight Log and cosmetics** (one builder, about 4 days; beside B2, after B1)
1. Log points, marks, retro credit (2.4 migration), the Hangar panel, the log sheet, the dot.
2. The six cosmetic kinds and their hooks (thruster colour and plume tint, bolt tint, HUD frame CSS, kill effect, menu backdrop,
   callsign colour); the Logbook paint slot.
3. `pacing.js` log points; `shot.js`; `saves.js` retro checks.
- Commits: (1) "Phase 4-B3: Flight Log points, marks and the retro credit"; (2) "Phase 4-B3: cosmetics and the Logbook paint";
  (3) "Phase 4-B3: log pacing, shots and save checks".
- Done when: every row of 4.5.6 passes with 0 console errors.

### 4.5.8 As built in 2.4 (2026-12-22)

Where this list differs from the text above, this list is what ships.

| Topic | As built | Why |
|---|---|---|
| Points (4.5.1) | a clear counts +150 in one step (instead of +60 for the finale and +100 for the clear), in the credit for earlier flights too | the finale is the clear; one number is easier to read |
| Migration (4.5.5) | no `p4v` 2 and no backup of its own: `save.p4.fl.ret` says whether the credit was given | 2.3 keeps unknown blocks, so 2.4 → 2.3 → 2.4 gives it once as well |
| Panel (4.5.4) | above the ships, not below them | below them it was three screens down on a phone |
| Log sheet | opens at the first new reward, else at the next one; an equipped look has a "Take off" button instead of an `Off` entry; Back stays on screen | |
| Trails | also colour the nozzles of the ship (`Sprites.paintKey` with a nozzle colour) | an amber nozzle under a blue flame looks broken |
| Callsign colour | in result code version 1 | see 4.3.12 |
| Frame-time gate (4.5.6) | counts what a frame draws (`flightlog.js --only draws` since 3.0, limit +5%): +2.5% at wave 36 with 150 enemies (1,553 → 1,592 draw calls). The frame time is reported beside it (+3.0%, middle half −4.8 to +18.8%) | two identical halves already differ by about 5% in time on the test machine, so a 5% time gate would be noise |

Pacing (`pacing.js --lib pc6,pc6r,pc6x --weekly 90`, 10 players): mark 1 after 17 min (≤ 30), 10 marks at 5 h (8-12), mark 6 at 2.1 h,
12 at 6.3 h, 18 at 12 h, 24 at 19.8 h [19.6-20.1] (16-24). The weekly runs themselves are not flown in the model, only their medals count.

**Also in 2.4, outside this spec** (found while testing it): the daily reward popup opened 1.8 s after the start even over a running
game (now on the bare menu only); the version label and the counts on progress bars were too faint (2-3:1, now at least 5:1); a
phone held sideways has its own menu, pause card and weekly result in two columns, and FLY THIS WEEK beside the ship; the wave banner
no longer covers the HUD;
Back and Done stay at the bottom edge of long sheets (Upgrades is 9 to 11 screens long on a phone).

---

## 5. Boot order and save summary (all parts)

**Boot order** (new steps in bold): `load()` → `migrateSave()` (`game.js:L60-L124`) → Phase 3 `p3Norm()` (`L5369`) →
`p35PaintsRegister()` (`L6076`) → `p3bNorm()` / `p3bGrandfather()` (`L6077-L6078`) → `p35Norm()` (`L6827`) → **`p4Norm()`** (the
last line of the `PHASE 4 · A` region) → wire-up → **`p4BootDone()`** (the last line of the wire-up: transfer state, provider
`init`, `app_open`).

`p4Norm` runs its versioned steps in order; each is guarded by `save.p4v`, runs on a deep copy, swaps at the end, and has its own
once-only backup (the 2.2 pattern):

| `p4v` | Release | Steps | Backup key |
|---|---|---|---|
| 1 | 2.3 | shape `save.p4`, `save.ent`, `save.consent`; grandfather entitlements; `save.sid` | `nova_survivor_save_pre23_backup` |
| — | 2.4 | `save.p4.wk`, `save.p4.fl` (credit for earlier flights), `save.p4.cos` are plain shapes; `fl.ret` marks the credit as given (4.5.8) | none |
| 2 | 2.5 | `save.p4.bank`; the Starlight and Logbook paints for the Corsair come from the every-boot grants | none (adds an empty block only) |

Every boot (cheap, idempotent): shapes, `p4EntDerive` and mirrors, the Starlight and Logbook grants, the speed clamp.

| Field | Part | In a transfer code | Notes |
|---|---|---|---|
| `save.ent` | 4.1 | the device keeps its own; the code's entries join as `how:'x'` | 4.1.4 |
| `save.sid` | 4.1 | travels | lineage id for "older code" and E7 |
| `save.consent` | 4.2 | device-local | 4.2.1 |
| `save.p4.dev` | 4.1 | device-local | transfer history |
| `save.p4.wk` | 4.3 | travels | best, paid medals, rivals, callsign |
| `save.p4.fl`, `save.p4.cos` | 4.5 | travel | log points, equipped cosmetics |
| `save.p4.bank` | 4.4 | travels | one banked module |
| `save.p4v` | all | travels | 1-2; a 2.2 save imported into 2.5 runs every step |

Keys outside the save: `nova_simstore_v1` (simulated store account), `nova_xfer_backup_v1` and `nova_xfer_state` (transfer),
and the backups `nova_survivor_save_v1_backup`, `…_pre35_backup` and `…_pre23_backup`. Run-log records become version 5: `wk` (4.3), `bc`, `cc`, `bank` (4.4); older records stay readable.

A returning 2.1 player who skips straight to 2.5 boots through `migrateSave` → the 2.2 migration (gems → coins, `p35v`) → both
`p4` steps, each once; `saves.js` runs that path for every fixture.

## 6. `NOVA.p4` handles (all parts)

| Handle | Part | Use |
|---|---|---|
| `NOVA.p4.ent()`, `catalog()`, `buy(sku)`, `restore()` | 4.1 | ledger and purchases |
| `NOVA.p4.simNext(outcome)`, `simNextAd(why)`, `simRevoke(sku)`, `simAccount()` | 4.1 | the simulated providers |
| `NOVA.p4.xferEncode(withRuns)`, `xferDecode(code)`, `xferImport(code, { dry })` | 4.1 | transfer code |
| `NOVA.p4.track(name, props)`, `anTap(on)`, `anEvents()`, `anStats()`, `setProvider(name)` | 4.2 | analytics plumbing |
| `NOVA.p4.weekly.setup(id)`, `week(date)`, `start(id)`, `score(rec)`, `encode(r)`, `decode(code)`, `rivals()` | 4.3 | the weekly |
| `NOVA.p4.log.state()`, `add(points)`, `equip(kind, id)`, `marks()` | 4.5 | Flight Log |
| `NOVA.p4c.tables()`, `beacon()`, `carrier()`, `bank()` | 4.4 | drop 1 |
| `NOVA.p4.__failAt` (`'backup'`, `'grandfather'`, `'swap'`, `'boot'`) | 5 | failure injection, set before `game.js` runs |
| `NOVA.p4.check()` → `{ ok, problems }` | 5 | ledger shape, mirrors, `p4v`, backups present, nothing owned lost against the newest backup |

## 7. Build plan

**Conventions** (as in 3.5): one region per phase part (`PHASE 4 · A`, `· B`, `· C`); hooks outside a region are one line and
`typeof`-guarded; data rows go into the table literals (4.4.8); no `async` / `await`, no modules, ES2019; `node --check` on all six
game files; `tools/shot.js` (phone360, phone, landscape 640×360, desktop) with its layout checks; `saves.js` on every fixture;
0 console errors in every tool; at most 3 browsers at once (`CONC=3`); never `playwright install`. Each release bumps
`GAME_VERSION` (`game.js:L3553`, which the About line at `L3782` reads), rebuilds `nova-survivor.html` (`build-standalone.py`), and adds
its knobs to the README tables (`README.md:L492-L583`). The README's reset line still names the old key `nova_survivor_save_v1`
(`README.md:L584`); A1 corrects it to `nova_survivor_save_v2`.

| Release | Phase | Parts (in order) | Builders | Then |
|---|---|---|---|---|
| 2.3 | 4-A "Launch plumbing" | A1 (4.1.13) → A2 (4.1.13) ∥ A3 (4.2.6) | 2 | review, release fixes, deploy; soft launch possible after this (D20) once D22, D24, D25 are done |
| 2.4 | 4-B "Cadence" | B1 (4.3.11) → B2 (4.3.11) ∥ B3 (4.5.7) | 2 | medal-band and log tuning, review, deploy |
| 2.5 | 4-C "Salvage Rights" | C1 (4.4.12) → C2 (4.4.12) | 1-2 | record `p4lib`, tuning pass (4.4.12), review, deploy |

**Interfaces between parts**

| From → to | Contract |
|---|---|
| A1 → A2 | `p4EntAdd(tx, how)`, `p4EntDerive()`, `save.ent` shape; `p4XferEntOk()` |
| A1 → A3 | `p4Track('store_buy' …)` calls are placed by A1 behind `typeof p4Track === 'function'` |
| B1 → B2 | `NOVA.p4.weekly` (setup, score, medals, payment); `rec.wk` |
| B1 → B3 | `p4OnRunLogged(rec)` (log points), the weekly medal event (log bonus) |
| C1 → C2 | `p3RunRule().beaconK` / `cacheCards`; `P4_WPN_IDS`; the Corsair row |
| all → 4.2 | events listed in 4.2.2, emitted only through `p4Track` |

**After the builders of each release:** a tuner runs the part's exit tests and turns the listed knobs; then two reviews (a code
review for correctness and the 3.5 conventions, and a design review against this spec and the owner's rules); then release
fixes, the README update, the rebuilt single-file build tested over `file://`, and the deploy to GitHub Pages.

## 8. Risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | Adding weapons silently grandfathers them into 2.1 saves (`P35_WEAPONS` doubles as "2.1's 7") | `P35_POOL_21` (4.4.3); `saves.js` asserts 7 on the 2.1 fixtures |
| 2 | Weekly drift: a change to the generator, the deal code, the card weights or the lent lists changes past weeks | gen 1 frozen with a golden file (`weekly.js`); frozen lent lists; new content only in a new generation; deals are guaranteed identical only within one game version (a balance patch mid-week can change deals, so patches avoid card weights mid-week) |
| 3 | Importing a pre-2.2 save trips the never-overwrite backup rule | step 4 of the import moves the old backup into the bundle; the cross-import matrix in `xfer.js` |
| 4 | Real stores behave differently from the simulation (pending purchases, acknowledgement deadlines, revokes arriving late) | the interface mirrors Play's states; acknowledgement after persist; `billing.js` against the real provider in a test track; README "verify before use" |
| 5 | A refund is read as "the game took my items" | only the bought benefit switches off; earned items and grandfathered entitlements never; a clear notice; owner confirmation 1 |
| 6 | Long transfer codes get truncated in chat apps | `rawLen` and CRC catch it (E2 / E4); `Save as file`; the run history is optional |
| 7 | A sixth ship pushes the Sovereign past the 3.5 band | new 6-ship bands (owner confirmation 6); the Corsair is optional |
| 8 | Cache fatigue (pods + beacons + carriers + sector caches) | gate ≤ 12 caches per expedition and the 90 s decision cadence; knobs in 4.4.12 |
| 9 | The weekly is too hard or too easy for the medal bands | `P4_WK_META` first; thresholds second |
| 10 | Five tabs overflow on small phones | the 11.5 px rule and a `shot.js` check (4.3.1) |
| 11 | The bot's objective behaviour is not a human's | `--obj off` comparison; D2 playtests |
| 12 | localStorage quota (three backups, the transfer bundle, the simulated store) | about 100 KB at worst against the 5 MB quota; E6 on any failed write; nothing is half-written (the bundle is written first) |
| 13 | Sovereign's 3.5 spread (29 pp, an open owner call) muddies the Corsair's sidegrade gate | the Corsair is judged against the other five with the same measure; the Sovereign call stays separate |
| 14 | Turning analytics on later needs a privacy policy and ad consent | D25 before soft launch; UMP in the README guide (4.1.9) |

## 9. ROADMAP text to change

1. **Now (with this spec):** the Phase 4 heading gets the pointer: `## Phase 4 — Breadth and cadence  \`[ ]\`  (~4-6 weeks
   after 3.5, then ongoing; spec \`docs/phase4-breadth-and-cadence.md\`)`.
2. **Already due, outside this spec:** the Phase 3.5 heading still reads `[ ]` (`ROADMAP.md:L252`) although v2.2 shipped on
   2026-12-20; mark it `[x]  (done 2026-12-20, v2.2)` with its items.
3. **After the owner confirms section 10**, add a decision-log row:
   `| 2026-12-xx | **Phase 4 spec** | Corsair 40,000 coins; the weekly lends one fair loadout (meta 10, the 7 classic weapons,
   5 + 5 slots, one ability at Lv 5) and pays 25 / 25 / 40 / 60 ge medals once a week; the Flight Log fills a 42,520-point volume
   in about 20 hours and never expires; a refund switches off only what it bought; transfer codes carry real-money entitlements
   only while billing is simulated. |`
4. **Phase 4 items** (replace `ROADMAP.md:L273-L283`):

```
- [ ] 4.1 Purchases and the revive ad behind provider-agnostic interfaces (simulated now), an entitlement ledger with
      restore and refund handling, and an offline transfer code (Settings → Data & privacy). Catalog: Ad-Free $3.99,
      Supporter $4.99 ($0.99 upgrade), Fast Forward Pack $2.99; ×2 Coins restorable, never sold. (2.3)
- [ ] 4.2 Analytics plumbing with no provider: consent record and prompt (hidden), 19-event schema, no-op sink, Play
      data-safety drafts in docs/play-data-safety.md. (2.3)
- [ ] 4.3 The weekly challenge: one fair loadout per ISO week, seeded deals, score and medals, a result code and a local
      rivals list. No countdown, no penalty for a missed week. (2.4)
- [ ] 4.4 Drop 1 "Salvage Rights": the Corsair (40,000 coins) with Harpoon and Mine Layer, Blaster and Homing Swarm forks,
      salvage beacons with a module bank, cache carriers, Board tier 5. Drops 2-3 about 8 weeks apart. (2.5)
- [ ] 4.5 The Flight Log: 24 cosmetic marks per volume from play, never expiring, no paid track. (2.4)
```

5. **Exit tests:** keep the soft-launch tests and add `**Build exit tests (bot):** every row of 4.1.12, 4.2.5, 4.3.9, 4.4.11 and
   4.5.6 of the spec, including the 6-ship pacing bands (Corsair 7-10 h, Sovereign 11-15 h, all 6 by 15 h for ≥ 8 of 10).`
6. **Deferred table:** D3 "salvage beacons in drop 1 (2.5)"; D5 "drop 1 (2.5): Blaster, Homing Swarm"; D6 and D10 "drop 1
   (2.5)"; D12 "4.5 Flight Log (2.4)"; D20 "after 2.3 (Phase 4-A)"; D23 "drafts in `docs/play-data-safety.md` (2.3)". New row:
   `| D28 | Sovereign ship spread 29 pp (3.5 open call) | 3.5 release | owner | before drop 1's sidegrade gate |`.

## 10. Owner confirmations

Every decision this spec makes, with the recommended default. Rows 1-4, 17 and 18 shipped with 2.3 and rows 5, 7-11 and 19 with
2.4, each with its default (row 5 after tuning: coin tracks at level 8, see 4.3.12); the owner can still change any of them.

| # | Decision | Default (recommended) | Alternative |
|---|---|---|---|
| 1 | What a refund or chargeback removes | only the benefit that purchase bought (ad skip, badge, Starlight paints, speeds above `ffBase`); earned items and grandfathered entitlements never | keep everything after a refund |
| 2 | Real-money entitlements in a transfer code | count while billing is simulated; with a real provider only after that store's Restore | never carried / always carried |
| 3 | Product ids | `nova.adfree`, `nova.supporter`, `nova.supporter.upgrade`, `nova.ffpack`; `nova.x2coins` retired, never created in Play Console | other ids (must be set before D22) |
| 4 | The $0.99 upgrade after an Ad-Free refund | the Supporter benefit pauses until Ad-Free is active again | keep Supporter |
| 5 | The weekly's fair loadout | lent ship, the 7 classic weapons, every meta track at 10, 5 + 5 slots, one ability at Lv 5 (Midas excluded), no relics, no revive, no Endless | lent meta 0 (pure) or 15 |
| 6 | The Corsair's price and the 6-ship pacing bands | 40,000 coins; Corsair 7-10 h, Sovereign 11-15 h, all 6 ships by 15 h for ≥ 8 of 10 | 45,000; or cut the Sovereign to 70,000 (still 13.2 h) |
| 7 | Weekly medal rewards | 25 / 25 / 40 / 60 ge, once per week each (≤ 150 ge) | 15 / 15 / 25 / 45 (≤ 100 ge) |
| 8 | When the Weekly tab appears | after the first sector boss | from the first run |
| 9 | Selling cosmetics | none in Phase 4; all cosmetics are earned | a fixed-price cosmetic pack per drop, never random, never in the log |
| 10 | Flight Log size | 42,520 points a volume (about 19 h in the model); retro credit capped at 15,000 (13 marks) | 34,700 a volume (about 16 h) |
| 11 | Release split | 2.3 (4.1 + 4.2), 2.4 (4.3 + 4.5), 2.5 (4.4) | one release with all five |
| 12 | Drop calendar | drop 1 about 3 weeks after 2.4; drops 2 and 3 about 8 weeks apart; announced by month, never counted down; nothing time-limited | 6 or 12 weeks apart |
| 13 | The Corsair's identity | rule Scavenger (caches +1 card, beacons ×2, XP −20%), speed +6%, pickup +20%, cobalt accent `#4f7dff` | another rule from the review |
| 14 | Board tier 5 | opens after 3 tier-4 feats; 6 feats; nothing grandfathered | open with tier 4 |
| 15 | Objective schedule | beacons at waves 7 / 17 / 27 / 37, carriers at 13 / 23 / 33, never on boss waves or breathers | beacons from sector 2 only |
| 16 | The module bank | one module, banked from a salvage cache, installed at the next meta-on run (not weekly, not ★ PURE) | bank up to 2 |
| 17 | The consent prompt | after the first run ends, once (asked at most 3 times if dismissed), equal buttons; only when a provider exists | at first boot |
| 18 | Where transfer, restore and analytics live | Settings → Data & privacy | a menu entry |
| 19 | Weekly callsign | `PILOT-` + 3 characters of the save id, editable, letters, digits and `- _ .` only | none (results anonymous) |
| 20 | Weekly generation 2 | starts at least 4 weeks after the 2.5 release, adding the Corsair, its weapons and the drop-1 modules and cards | stay on generation 1 until drop 2 |

## Appendix A. Changes from the first-pass notes (2026-12-13)

The working notes predate the 3.5 rules, the 2026-12-13 decision to remove gems, and the 2026-12-18 decision that no coins are
sold. This spec changes them as follows.

| First-pass note | Now | Why |
|---|---|---|
| Catalog with `nova.x2coins` $2.99 for sale | `nova.x2coins` retired: restorable for owners, never listed or created | 2026-12-18: ×2 Coins left the Store |
| Ad placements: Free Coins (3 a day × 5 ge), revive, double coins | only `revive`; any other placement id is refused | 2026-12-18: no ad pays coins |
| Gem fields in the transfer code, analytics events and results; gem packs | no gem field anywhere; rewards in ge paid as coins (`p35Coins`) | 2026-12-13: no premium currency |
| Supporter bonus of 150 gems | the Starlight paints (3.5) | 2026-12-13 conversion |
| Corsair as a feat reward or a paid pack, with a `grantUnlock('ship')` kind | 40,000 coins, measured by the pacing model; no ship kind in `grantUnlock` | 2026-12-13: every ship costs coins, none is sold |
| Board feats rewarding weapons and ships | modules, cards, a mutator and a paint | weapons come with ships (3.5) |
| Weekly fixed loadout: all weapons, no caps | the 7 classic weapons lent, 5 + 5 slots, one lent ability at Lv 5, lent meta 10 | 3.5 caps, abilities and ship-bound weapons |
| Weekly ability rotation over 7 | 6 (Midas Protocol excluded) | an earning ability does not score |
| Flight Log 34,700 points a volume | 42,520 (the model filled 34,700 in 15.8 h) | measured |
| Transfer code with fixed 12-bit LZW | variable-width LZW (9-16 bits) | measured: 1.9× and 3.1× vs 1.6× and 2.7× |
| Import "replaces everything except entitlements (union)" | the same, plus: transferred entitlements count only while billing is simulated; the pre-2.2 backup is moved into the transfer bundle | abuse limits; the never-overwrite backup rule |
| Weekly hook list with `p4RunShip` at 11 sites | the same, plus the `p35InPool` exclusive pool, the `p35bCapsFor` pure fix, frozen lent lists | found in the `9593ebd` probe |

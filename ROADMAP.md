# NOVA SURVIVOR — Roadmap

The plan we follow, based on the research report
[Survivors genre depth and strategy](reports/Survivors%20genre%20depth%20and%20strategy.md).

**The thesis.** Reward clocks get players to run ten. Decisions keep run ten interesting. NOVA already
has the clocks. The plan finishes the run, gives every pick a cost, and swaps stat grinding for new
options. It also sells breadth, not power.

Legend: `[x]` done · `[~]` in progress · `[ ]` to do. Sizes are rough estimates for one developer.
Each exit test names its data source: the bot (`tools/bot`), the local run log, playtests, or
analytics.

---

## Decision log

| Date | Decision | Outcome |
|---|---|---|
| 2026-12-05 | **#4 Default game speed** | **Real time (1.0×) becomes the free default.** Slower "Calm" speeds (0.67×, 0.33×) stay free for accessibility. Only speeds above real time may be sold. |
| 2026-12-05 | **#19 Monetization** | **Sell breadth, not power.** Retire paid power and paid random items before real billing ships. Refund earned gems spent on retired items. Revenue comes from the Ad-Free Pass, the Supporter Pack, Fast Forward speeds above real time, cosmetics and the opt-in rewarded revive ad. There is no premium currency, and no coins, ships, weapons or power are sold (updated 2026-12-20). |
| 2026-12-05 | **#15 Clean runs** | **Clean = crate relics off and no paid boosts active.** Every ship is allowed (all are coin-priced). |
| 2026-12-05 | Accepted with the roadmap | #2 the ultimate boss becomes the finale of every 40-wave expedition. #5 wave-skip tiers move to sector starts. #7 coins also buy options. #8 late ships are balanced as sidegrades. #9 no ×100 pulls. #12 caches fill the late run, and auto-select is retired or repurposed. #13 rerolls cost coins or earned charges, not gems. #17 the special-weapons menu gets something to buy (Phase 3). |
| 2026-12-06 | Owner sign-off on Phase 0 choices | The Supporter Pack is a **$0.99 upgrade** for Ad-Free owners (simulated). **Crate Keys** come from: 1 per sector boss, 3 per ultimate, day 7 of the login cycle, and every 2nd step of each quest track (first-pass, tuned later with data). **Sovereign** keeps its new trade-offs; existing owners get no refund. |
| 2026-12-13 | **Billing stays simulated** | Purchases stay simulated behind a provider-agnostic layer, so RevenueCat or our own serverless validator can plug in later. Rewarded ads get the same layer (AdMob later). |
| 2026-12-13 | **No analytics until soft launch** | The consent prompt, event schema and a no-op sink ship now. While no provider is configured, the prompt stays hidden and Settings says no data is collected. |
| 2026-12-13 | **Cloud save: transfer code** | An offline transfer code now (versioned, compressed, checksummed, with a backup before import and undo). Play Games saved games come later. |
| 2026-12-13 | **Ultimates become abilities** | The 7 ultimates leave the level-up cards and become abilities equipped in Loadout. There is 1 slot, up to 3 bought with coins, and levels 1-10 bought with coins. Lifetime quests still unlock them, and variants carry over. They are off in ★ PURE runs and allowed in clean runs. |
| 2026-12-13 | **Weapons are bound to ships** | Owning a ship adds its weapons to every ship's level-up pool. Vanguard brings Blaster, Nova Pulse and Aegis Shield, and each other ship brings its signature weapon. Saves from before 2.2 keep all 7 weapons. |
| 2026-12-13 | **Every ship costs coins** | Specter costs 35,000 coins and Sovereign 80,000, tuned by the pacing model. No ship is ever sold for real money. |
| 2026-12-13 | **Per-run caps and a build view** | Runs start with 4 weapon and 4 passive slots, raised to 6 + 6 by coin Hardpoints. Modules stay outside the caps, and full caps deal Overflow and Ability Tune cards. Pause shows the build and an evolution guide. Saves from before 2.2 keep 6 + 6. |
| 2026-12-13 | **Gems phased out** | **No premium currency.** Every gem reward now pays coins, scaled to the player's run income. Balances convert at 1 gem = 120 coins, and gems spent on Specter or Sovereign are credited. Everything bought with gems stays owned. Real money buys only Ad-Free, the Supporter Pack and Fast Forward (simulated); ×2 Coins left the Store on 2026-12-18. |
| 2026-12-18 | **No coins are sold** | No coins are sold. ×2 Coins leaves the Store (owners keep it); ads no longer pay coins; the only rewarded ad is the revive. |
| 2026-12-22 | **Phase 4 spec, 2.4 defaults** | The recommended answers of spec section 10 (rows 5, 7-10, 19) apply to 2.4, as announced to the owner before the build; no objection so far. The weekly lends one fair loadout (coin tracks at level 8 after tuning, the 7 classic weapons, 5 + 5 slots, one ability at Lv 5) and pays 25 / 25 / 40 / 60 ge medals once a week. The Flight Log fills a 42,520-point volume in about 20 hours and never expires. No cosmetic is sold. |
| 2026-12-23 | **Owner: five changes** | (1) Ship bonuses and penalties are base stats: every upgrade in a run grows or shrinks with them. (2) A second, zoomed-out view that shows the whole attack range. (3) The wave skip goes. (4) The game gets maps: today's game is the first, a second one brings new enemies. (5) A bonus map plays like Galaxy Invaders, with every enemy. Items 1-3 are release 2.5, item 4 is 3.0, item 5 is 3.1. "Salvage Rights" (4.4) moves behind them. Negative stats stay, so the Sovereign keeps its −5% speed (D28). |
| 2026-12-23 | **Wave skip refunded** | Existing saves never lose anything: every sector start or older 5-wave tier a save had bought is paid back once in coins, at the highest price it ever cost. |
| 2026-12-24 | **Owner: two themes** | The Comic and Tarot designs from the owner's canvas become selectable looks **in addition to** the original. Release 3.2, before "Salvage Rights" (4.4). The original stays the default for every save, both looks are free, and a look never changes a rule, a number or a hit box. |
| 2026-12-24 | **Owner: VFX, enemies first** | Every hostile, sector boss and finale gets moving parts (release 3.3). The owner's question why some bosses look exactly alike had a plain cause: the Frontier's six sector bosses shared one picture. Each has a body of its own now. Looks only: no rule, number or hit box changes. "Salvage Rights" (4.4) waits behind the VFX steps. |
| 2026-12-25 | **Owner: weapons with a face of their own** | Every weapon, evolution, fork, ultimate and variant gets its own shot, mark, blow and icon (release 3.4). Looks only. |
| 2026-12-25 | **Owner: two kinds of ultimate** | An ultimate is a weapon or a utility, and a player carries at most one of each: two in all. The third slot is gone; whoever had bought it got the 40,000 coins back. Release 3.5. |
| 2026-12-25 | **Owner: the looks are earned** | Comic opens with a clear of wave 40 on The Frontier, Tarot with a clear of wave 40 on The Veil (the owner wrote "400 on the veil"; an expedition has 40 waves). Whoever wore a look when 3.5 came keeps it. |
| 2026-12-26 | **Owner: weapons first, then bosses, a ship and two years** | Forks and evolutions are looked at and reworked **together with the owner** before anything else. The boss entrances (6.4) are taken up again after that. A new ship and a plan of two years with a release every quarter are wanted. All of it stands on a private page for the owner, with every weapon filmed in the running game, the figures of 276 + 80 test flights, and a question for each decision. Drafts: `docs/weapons-rework.md`, `docs/new-ship.md`, `docs/boss-moments.md`, "Two-year plan" below. Nothing is built until the owner has answered. |
| 2026-12-26 | **Owner: the arsenal** | All seven weapons fork, and each form has its own evolution (14 endings, the seven of 3.5 stay). Every recipe is one passive with three stacks, nothing that belongs to another ship. The first evolution comes after five to six minutes. A card says what the next level adds; a recipe stays a riddle until it was solved once. All seven at once. Aegis Orbs as proposed, with one more rule: **Bulwark Ring can only be taken with the Aegis Shield on board**. The other six weapons were left open and are built from the ideas on the page, to be judged by playing. Rules: `docs/arsenal.md`. |
| 2026-12-27 | **Owner: partner weapons** | Like Bulwark Ring with the Aegis Shield, some more forms need a second weapon on board. Built: Breacher with the Shield, Cluster Warheads with the Scatter Cannon, Chain Arc with the Nova Pulse. Every weapon keeps a free form, and the three weapons of the first ship ask for nobody (docs/arsenal.md section 4) |
| 2026-12-27 | **Owner: notes on every weapon, "first finish the weapons"** | The owner flew all fourteen forms and wrote a note for each weapon. An evolution has to grow out of its form. Three endings are new (Kingslayer, Rail Dragons, Pulsar), the others and both shield forms reworked, and the partners changed: Hunter-Killer asks for the Scatter Cannon, Cluster Warheads for the Rail Beam, Bulwark Ring for the Shield, Breacher for nobody. Release 4.0.1, notes and answers in `docs/arsenal.md` section 10. The boss entrances come after it, then the Shepherd |
| 2026-12-26 | **Owner: far less explaining** | "There is also too much explanation on all the screens and prompts": one short introduction per screen or a tutorial is enough, and Settings keeps it all for whoever forgets. Part of 4.0. |
| 2026-12-26 | **Owner: the two-year plan is approved** | "Good, start with it." |
| 2026-12-26 | **Owner: the Shepherd** | Marked on the weapon page as the sixth ship (4.1): drones that hunt where the bow points and come back as a guard. Notes: `docs/new-ship.md`. |
| 2027-01-01 | **Owner: no passive for one weapon only** | "Orb lattice and Pulse Capacitor are a wasted space for a passive as they are one weapon spesific while taking space of a passive." Both are gone. Until the owner has picked from the ideas (`docs/arsenal.md` section 11) the Aegis Orbs evolve with Thrusters and the Nova Pulse with the Targeting Array. Release 4.0.2. |
| 2027-01-01 | **Owner: Revive as a passive** | "Add revive as a passive, max 2 levels equals 2 more lives." Release 4.0.2. |
| 2027-01-01 | **Owner: fewer slots** | "Reduce the weapons slots to 4 (3 not upgraded, also 3 passives 4 upgraded - using this upgrade affects rhe clean run. )" It replaces the 4 + 4 to 6 + 6 of 2026-12-13. Whoever had flown before keeps 4 + 4 for free and gets the price of every other slot back; a switch in the Loadout leaves the fourth slots at home for a clean run. Release 4.0.2. |
| 2027-01-01 | **The Reaper has three weapon slots** (decided while building, not by the owner) | Its rule was one weapon slot fewer. With three slots at the start that left two weapons, finales of two minutes and no level-up of real cards only from level 40 on. Now it starts with three like everybody and never gets a fourth. Release 4.0.2. |
| 2027-01-01 | **Owner: Banish only banishes** | "Banish does not work propperly, currently banishes and then gives the player a pick - should only banish and skip." The level-up ends with it, without Skip's hull and coins. Release 4.0.2. |
| 2027-01-01 | **Owner: an entrance for all nineteen bosses** | From the sketch: Crimson Ram and Horizon Eye "yes, like this", The Colossus "good, but play on the bosses ability - show off the spinning at the entrance instead of the cracking". All 19 bosses, and a switch in Settings. Planned for 4.1, built in 4.0.2. |
| — | Kept unchanged | #1 boss every 10th wave · #3 gradual specials · #6 minimal mega-boss gems · #10 short opening range · #11 near-zero base knockback · #14 relic toggle · #16 gold rush / Midas · #18 tiered red dots · #20 v2.0 visuals and Sector Director |

> **How #15 is implemented.** ×2 Coins is no longer sold, but owners keep it, so it keeps an on/off switch in
> Loadout, like relics, and must be off for a clean run. Fast Forward does not affect clean, because faster is
> harder, not stronger. Every ship is allowed.


---

## Phase 0 — Repair trust, pivot the store, start measuring  `[x]`  (done 2026-12-05)

**Trust**
- [x] 0.1 Daily challenges scale with the player's own records instead of compounding 35% per day.
      The weapon-level template clamps to the weapon maximum (7). The day key and the reset
      countdown use the same clock.
- [x] 0.2 A missed login day pauses the streak instead of resetting it.
- [x] 0.3 Veteran quest credit needs a minimum wave. Wave-skip starts no longer satisfy "reach wave"
      dailies.
- [x] 0.4 Knockback and drag decay use time, not frames, so the speed tier can't change physics.
- [x] 0.5 Settings screen with mute, music and SFX volume, reduced effects, and a damage-number toggle.

**Measuring**
- [x] 0.6 A local run log in localStorage records end wave, duration, cause of death, cards offered and
      taken, rerolls and purchases. An export button lets testers share it.
- [x] 0.7 Commit the headless bot harness to `tools/bot` so every later phase can be measured.

**Store pivot (decisions #4, #19, #15)**
- [x] 0.8 Real time is the free default; Calm 0.67× and 0.33× are free; only tiers above real time
      are premium. Retune coin yield and prices so meta progress per real hour stays roughly constant.
- [x] 0.9 Stop selling power: Mega Damage, VIP, Guardian Angel and Starting Arsenal are no longer
      sold. Save migration v2 refunds gems at purchase price and converts owned speed tiers.
- [x] 0.10 Crates become earn-only, opened with keys earned in play. Odds and the pity rule are shown
      before every pull, ×100 pulls are removed, and descriptions are honest.
- [x] 0.11 Paid revives are capped per run.
- [x] 0.12 Sovereign and the other gem ships become sidegrades, not strict upgrades.
- [x] 0.13 Breadth store: an ad-removal or supporter pack (billing still simulated), real-money
      equivalents for gem packs, and honest IAP labels.
- [x] 0.14 Clean runs follow decision #15 in the Purist quest and the battle log.

**Exit tests:** the bot replays 30 days and a median save can claim every daily (bot). Odds show
before every pull (manual check). An old v1 save migrates with correct refunds (scripted test).
Run-log export works (manual). A 60-wave soak shows zero console errors (bot).

**Results:**
- **Dailies:** `tools/bot/dailies.js` passes 30 of 30 days for new, fresh, mid and strong saves.
- **Migration:** five v1 purchase mixes migrate with exact refunds, run once only, and keep a backup.
- **Odds:** the odds and the pity rule show before every pull, and a 2M-pull simulation matches them.
- **Knockback:** push distance is now the same at 30-120 fps and at every speed from 0.33× to 1.67×.
- **Coins:** COIN_YIELD 0.34 keeps coins per real minute within 2% of the old ⅓-speed default over
  waves 1-30. Coins drop as whole values, so every pickup counts.
- **Soaks:** 30- and 60-wave soaks show 0 console errors.
- **Reviews:** two independent reviewers found no blockers, and every finding was fixed.
- **Deploy:** the Pages deploy now rebuilds `nova-survivor.html`, so a stale single-file build can't
  ship.

## Phase 1a — A finite, winnable run  `[x]`  (done 2026-12-06; owner phone test pending)

- [x] 1.1 A 40-wave **expedition**: four sectors, with the **ultimate boss at wave 40 as the
      finale**. Add a victory screen and a first-clear unlock, then a choice to extract or continue
      into Endless, which keeps today's scaling (Endless boss HP uses the Phase 0 curve x1.5, not the
      expedition retune; still a pure function of the wave).
- [x] 1.2 Patterned sector bosses, using lighter, telegraphed versions of the ultimate patterns: one
      per sector theme.
- [x] 1.3 Wave-skip tiers at sector starts (11, 21, 31), or start at any cleared sector. *(Removed in 2.5 on the owner's request; coins refunded.)*
- [x] 1.4 Retune coins per expedition and re-pace the lifetime quests (Ascendant L53, Boss Hunter 144).
  Done: Ascendant now ends at L45, Boss Hunter at 66 bosses, and a +10% clear bonus (was +50%, which lifted whole-expedition coins/min ~50% over Phase 0). COIN_YIELD is unchanged; review it in the coin-tuning step.
- [x] 1.5 First-session pass:
      - first level-up within about 15 seconds
      - a guaranteed reward at the first boss
      - an unlock on the first death
      - a controls hint
      - no store prompt before run 3
- [x] 1.6 Music and reward sound, procedural with WebAudio (no assets, no build step). Tracks for the
      menu, sectors, bosses and the finale; reward sounds for level-up, cache, evolution and victory.
- [x] 1.7 Performance safety: automatic quality steps (alive cap, effects budget) on slow devices.
- [ ] Later: one signature hazard or objective per sector (asteroid field, salvage, risk beacons).

**Exit tests:** the median expedition lasts 12-16 minutes including bosses at real time (bot). Most
mid saves reach the finale (bot). Frame rate stays stable at wave 40 on a ~$150 Android phone (owner
device test).

**Results (bot, 12 seeds per profile, 1.0x; details in `tools/bot/README.md`, "Phase 1a tuning"):**
- **Length:** the median mid expedition takes 14.5 minutes including bosses (15.5 for cleared runs).
- **Finale:** 67% of mid saves reach and clear it. Strong saves clear it 100% of the time. Fresh saves
  get past wave 10 75% of the time and never reach wave 40.
- **Boss fights:** the median mid fight lasts 33, 69 and 57 s at waves 10, 20 and 30. The wave-40
  ultimate lasts 81 s. Boss HP rose: `TUNE` bossHp 5.5, bossEase 0.7, ultraHp 1.7.
- **Coins:** coins per minute over waves 1-30 are within 1% of Phase 0 on the same bot. The first level-up
  on a fresh save comes at 13 s.
- **Coins over the whole expedition (tracked target: mid within ~15% of Phase 0):** with the +50% clear bonus,
  mid earned 742/min vs 489 (+52%). With +10% the same runs give about 545/min (+11%); strong saves stay ~+25%
  higher because the longer ultimate drops a bigger hoard.
- **Review fixes:** boss telegraphs are now >= 1.0 s of game time (>= 0.6 s real at 1.67x); the Crimson Ram
  really stands still while winding up. Both make sector bosses slightly easier: median mid boss fights at
  waves 10/20/30 fell to about 22-33 / 33-61 / 13-22 s. Mid finale clear rate over 24 seeds: 63% vs 75% before
  the fixes; the extra deaths are swarm waves 24-30 with weak builds, not bosses (seed divergence).
- **Still open:** the owner's phone frame-rate test.

## Phase 1b — Validate the default speed  `[ ]`  (~1 week)

- [ ] Run 5-10 moderated first-session playtests at 1.0× and 0.67× on a mid-range Android phone, then
      lock the default (playtests).

## Phase 2 — Every pick costs something  `[x]`  (core done 2026-12-06; playtester run logs pending)

- [x] 2.1 Earned Banish, Skip and Lock charges. Rerolls cost coins or charges, not gems.
- [x] 2.2 Boss **caches** offer one of three modules with a guaranteed floor. Evolutions happen only
      when a cache opens with the recipe met. Recipes get harder, and the codex hints at undiscovered
      recipes instead of announcing them.
- [x] 2.3 Forks at weapon level 4 for Nova Pulse, Aegis Orbs and Rail Beam (two behaviours each), each
      with its own amplifier, so Overcharge stops being Blaster-only.
- [ ] Later: forks for all 7 weapons, elites that carry caches, "super modules" from card pairs,
      trade-off cards (including crit damage), and a between-sector refit.

**Exit tests:** a cache or real decision at least every ~90 s through wave 40 (bot, run log). No
weapon family dominates kill share (bot). Banish and lock get used (run log).

**Results (bot, real game, 1.0x, 1/60 s step = a 60 Hz phone, 5 ships per seed; mid n=80, fresh / strong n=40;
spec `docs/phase2-weighted-picks.md`; details in `tools/bot/README.md`, "Phase 2 tuning"):**
- **Merge fixes:** a bullet hits each enemy once (the pierce fix; damage no longer depends on frame rate) and
  damage / kills are attributed per weapon. The pierce fix was a big hidden nerf, so the wave-pure `TUNE` was
  retuned (hpEarly 0.125, hpLate 0.01, bossHp 3.0, ultraHp 1.1, plus hpEndless 0.048 past wave 40). The bot now
  measures at 1/60 s by default.
- **Decision cadence:** 66 of 67 mid runs that reach wave 40 have no gap over 90 s between real decisions
  (worst 102 s); the median gap is 14 s, with 51 decisions and 6 caches per run. PASS.
- **Kill share:** no weapon takes over 25% of pooled mid kills. When owned at L4+, Nova Pulse takes 20-21% and
  Aegis Orbs 21-22% against a bar of 17-18% (0.6x Homing Swarm's 29%). PASS. To get there: Homing Swarm damage
  18 -> 14, bigger orb ring, stronger nova / orb amplifiers and forks, weaker Chain Arc arcs. Strong saves still
  lean on Rail Beam (37-41% pooled across seed sets; 38% at n=40 after the review fixes, with Nova Pulse and Aegis
  Orbs at 15-16% when owned), which the spec does not gate.
- **Charges:** the bot uses Banish in 100% and Lock in 98% of mid runs (about 3.5 and 3.3 per run). It never
  skips and seldom rerolls, so the human exit test (run logs from 5+ playtesters) is still open.
- **Difficulty and economy:** mid expeditions last 14.2 minutes. 84% reach the finale and 72.5% clear it (63%
  before this tuning; target 55-75%). Fresh saves get past wave 10 90% of the time; strong saves clear 100% in
  12.6 minutes. Mid coins/min over the whole expedition is 618-631 against Phase 1a's 545 measured at 1/180 s
  (+13-16%); per cleared run it is within ~10% of Phase 1a at the same step.
- **Review fixes (2026-12-10, mid n=80 on seeds 1-8 and 21-28, strong n=40):** the wave-40 Leech's drain could
  out-heal mid builds (7 of 11 Leech finales hit the bot's 360 s cap on seeds 21-28, paying more coins than a
  clear). It now heals at most half the damage taken since its last drain, capped at 6% max HP fading to 1.5%
  over two minutes; mid Leech finales now take a median of 96 s (max 209 s), in line with the other ultimates.
  The bot now follows evolution recipes (64 evolutions in 80 mid runs, against 11 in 40 before), and Nova Pulse
  base damage went 30 -> 33 to keep its share-when-owned above the bar once evolved Blasters / Swarms rose.
  Results: 100% of w40 runs within the 90 s gap (median 14.5 s), top pooled share Homing Swarm 28%, Nova 22% /
  Orbs 23% / Rail 31% when owned against a bar of 19%, Banish / Lock in 100% / 99% of runs. All PASS. Mid
  reach / clear the finale: 88% / 85%, above the 55-75% target: the old 72.5% counted Leech stalls as failures
  and the bot now evolves. Retuning ultraHp 1.1 -> 1.5 only lengthened finales (82 -> 111 s median) without
  changing clears, so it was not adopted; the clear-rate band is left for the playtester logs to settle.
  Coins/min 626, coins per cleared run 9,224. `analyze.js` prints finale length per ultimate, and
  `tools/bot/dpsbench.js` (spec 8.3) is committed.

## Phase 3 — Options over numbers  `[x]`  (shipped 2026-12-13 after two adversarial reviews; the 20-hour unlock exit test waits for playtester `unlockLog` exports)

- [x] 3.1 Ship rules: one rule-changing passive and a real trade-off per ship.
- [x] 3.2 A **per-ship Threat ladder** of 10 rungs, unlocked by clearing the expedition. Each rung
      changes composition: earlier affixes, elite waves, a two-boss finale, two cards instead of three.
      Rungs pay reward multipliers.
- [x] 3.3 A quest board that unlocks content (weapons, forks, modules, passives, mutators, cosmetics)
      gated by feats. Target about 40 unlocks in a new player's first 20 hours.
- [x] 3.4 The coin shop sells options (charges, forks in the special-weapons menu), a respec, and a meta
      toggle for ladder runs.
- [ ] Later: a salvage beacon that banks one module per run, sector mutators, cosmetics.
- [x] Ultimates balance: with all 7 ultimates unlocked a mid bot cleared 43% (n=40) vs 88% without. Mostly the game:
      ultimates were dealt from the first level-up, filled the weapon slots by Lv 5 and scale with damage only. They now
      join the level-up cards from Lv 12 (`ULT_MIN_LEVEL`): all 7 owned clear 84% (n=80) vs 91% without, 3 owned 90%,
      Threat 10 with all 7 30% (n=10). The bot's part (it rated Midas Protocol and Chrono Field above every weapon) is
      fixed in the bot (`--ultPolicy`). Details in `tools/bot/README.md`, "Ultimates balance".

**Exit tests:** 5 ships × 10 rungs live. About 40 unlocks in the first 20 hours, roughly one per 30
minutes (playtest logs).

**Results (bot, real game, 1.0x, 1/60 s step; spec `docs/phase3-options-over-numbers.md`; details in `tools/bot/README.md`,
"Phase 3 tuning"; mid n=80 at rung 0, n=30 per rung; strong n=20 per rung, 60 at Threat 10):**
- **Live:** 5 ships with a rule each, Threat 0-10 per ship, the Board (22 feats), 4 new modules, 3 trade-off cards, 5 mutators,
  the Charge Rack, a coin-meta respec, 7 ultimate variants and 20 paints. Existing saves keep everything (7/7 save fixtures pass).
- **Ship balance (3.1):** mid clears 75-88% per ship (Vanguard 75, Reaper 81, Bastion 88, Specter 75, Sovereign 88; band 65-95,
  spread 13 pp), 81% overall in 14.0 minutes. Strong saves clear 100% with every ship; fresh saves pass wave 10 85% of the time.
  Tuning: the Reaper cleared 100% because One Gun Short doubled the weapon amplifiers too; amplifiers, Reinforce and Nanobots now
  count once. Homing Swarm damage 14 -> 13 keeps Nova Pulse above the Phase 2 kill-share bar (21% vs 19%).
- **Threat ladder (3.2):** mid clears 73 / 53 / 23 / 13% at Threat 1-4; strong clears 100 / 100 / 95 / 75 / 30% at Threat 2, 4, 6, 8
  and 10, every step monotonic, every ship clears Threat 10 at least once in 12 tries. Twin finales: median 115 s, 0 stalls in 19.
  Threat 1 pays 1.18x the coins per minute of Threat 0.
- **Economy:** mid 618 coins/min and 9,036 per cleared run at Threat 0 (Phase 2: 626 / 9,224). The hard mutators pay about +10%
  (Horde +10%, Elite Hunt +9%, Big Game +6%; before: Horde +67%, Elite Hunt +122%), and Big Game clears 60% (was 35%).
  Horde was retuned after the review (below).
- **Unlock pacing (3.3, 3.4), a model:** `tools/bot/pacing.js` simulates 10 new players on 160 real bot runs: 45 unlocks in 20 hours,
  the 40th at 12.4 h, a median gap of 16 minutes and no gap over 121 minutes (spec prices gave 49 with a 7-hour empty tail).
  Options now cost variants 40,000, shop paints 50,000 and the Rack 5,200 / 10,000 / 16,000 / 26,000 coins. **The 20-hour exit
  test stays open** until 5 or more playtester `unlockLog` exports confirm it.
- **No regressions:** Phase 2 gates pass (decision gap <= 90 s in 66/66 finale runs, top kill share 26%, Banish / Lock in 100% of
  runs); soaks, daily challenges, the DPS bench and the phone / desktop layout checks pass with 0 errors.

**Review and fixes (2026-12-13; details in `tools/bot/README.md`, "Phase 3 review fixes", and the addendum at the top of the
spec).** A code review and a UX review of the tuned build found 4 major and 18 minor issues. All are fixed:
- **Midas Protocol × Horde:** the gold rush paid a flat bonus per kill, so Horde's 1.6× kills paid 1.6× the rush: a Midas pilot
  earned +84% coins/min under Horde. The rush now pays × the mutator's per-kill coin factor, like every per-kill coin, and an
  audit of every coin source found no other gap. The fix alone: +39%; with the Horde retune: −10% (n = 15 per arm).
- **Permafrost** held any boss frozen for good from Lv4 (the finale Warden 100% of the time, 0 bullets fired). Bosses now freeze
  for 30% of the duration and are then immune for 2 s: Permafrost 38% frozen, 300 of 480 bullets; Cryo Nova 72% → 22%.
- **Horde** was easier than no mutator while paid as a hard one (+10% coins): mid clears 98% vs 88%, strong Threat 10 75% vs 33%.
  Each kill now pays 38% less XP as well as coins (1.6× the kills had meant 1.6× the XP) and enemies keep more HP (×0.72 → ×0.8):
  mid 80% vs 88% at +9% coins/min (median; n = 40 per arm), Threat 10 44% vs 38% (n = 80).
- **UI and flow:** Run Setup and the Board describe each mutator; one ★ PURE rule drives the menu, Run Setup, the Loadout and the
  run; the victory card keeps EXTRACT / CONTINUE on screen at 360×640 and shows the rung and mutator bonuses apart; the Board
  toast after Collect is visible; Rack slots, variants, paints and the respec arm on the first tap and confirm on a second
  (a double tap never buys); Escape and the Android back button close the top sheet first; the Loadout switches lock during a
  run; the ladder grid has 28×30 cells and a caption; the Sovereign and Reaper texts are accurate.
- **Nothing lost:** a clear survives an app kill on the victory screen (the next launch commits the whole run once, as Collect
  would); level-up hands never repeat a card; Scrap Converter counts only the Rerolls that arrive; switching painted ships no
  longer keeps every ship's sprite frames (+5 MB per ship → +0.3 MB).
- **Verification (final build):** `node --check` on every script; `tools/shot.js` phone360 / phone / desktop with every Phase 3
  layout check; `saves.js` 7/7 and 6 corrupt-save fixtures; soaks to wave 40 for each ship and each mutator and to wave 60 at
  Threat 10 (purity probes pass); `dailies.js` (30 days × 4 saves) and `dpsbench.js`; a scripted Threat 1 clear (the coins shown
  are the coins credited, the first-clear key arrives once); the double-tap, victory-kill, Permafrost and paint-memory checks;
  the rebuilt `nova-survivor.html` offline over `file://`. All pass with 0 console errors.
- **Still open:** the 20-hour unlock count (playtester logs); ultimates are a fair 5th weapon but not a free extra late in a
  run (they scale with damage only; `tools/bot/README.md`, "Ultimates balance", Open); Glass Hull pays the bot +25-33%
  coins/min because it picks Bounty Uplink more often under it (tuner's note).

## Phase 3.5 — Build identity  `[x]`  (done 2026-12-20, v2.2; spec `docs/phase35-build-identity.md`)

- [x] 3.5.1 Ultimates become **abilities**, equipped in Loadout (1 slot; 2 and 3 for coins), levelled 1-10 with
      coins, unlocked by the lifetime quests; variants carry over; off in ★ PURE runs.
- [x] 3.5.2 **Ship-bound weapons:** each ship adds its weapons to every ship's level-up pool (Vanguard: Blaster,
      Nova Pulse, Aegis Shield). Saves from before 2.2 keep all 7.
- [x] 3.5.3 **Every ship costs coins** (Specter 35,000, Sovereign 80,000). No ship is sold for money.
- [x] 3.5.4 **Hardpoints:** 4 weapon + 4 passive slots per run, up to 6 + 6 for coins; Overflow and Ability Tune
      cards keep late hands meaningful.
- [x] 3.5.5 **Pause build view** with slot usage and a combination guide (evolution recipes with this run's
      progress, in the codex hint style).
- [x] 3.5.6 **Gems phased out:** rewards pay coins scaled to run income, gem prices become coins or a few
      simulated real-money items, balances convert at 1 gem = 120 coins, with a backup and a one-time notice.

**Exit tests:** fresh saves pass wave 10 in ≥ 75% of runs with 3 weapons; mid clears 70-90%; abilities ≤ 15%
of kills each and ≤ 25% together; Midas ≤ +30% coins/min; a real decision every ≤ 90 s through wave 40 under
the caps; the pacing model puts Specter at 4-7 h, Sovereign at 8-13 h and 45-56 unlocks in 20 h; every save
fixture migrates exactly once with exact credits; no screen mentions gems (bot, `saves.js`, `shot.js`).

## Phase 4 — Breadth and cadence  `[~]`  (2.3 and 2.4 done 2026-12-22; 4.4 follows after Phase 5; spec `docs/phase4-breadth-and-cadence.md`)

- [x] 4.1 Purchases and the revive ad behind provider-agnostic interfaces (simulated now), an entitlement ledger with
      restore and refund handling, and an offline transfer code (Settings → Data & privacy). Catalog: Ad-Free $3.99,
      Supporter $4.99 ($0.99 upgrade), Fast Forward Pack $2.99; ×2 Coins restorable, never sold. (2.3)
- [x] 4.2 Analytics plumbing with no provider: consent record and prompt (hidden), 19-event schema, no-op sink, Play
      data-safety drafts in docs/play-data-safety.md. (2.3)
- [x] 4.3 The weekly challenge: one fair loadout per ISO week, seeded deals, score and medals, a result code and a local
      rivals list. No countdown, no penalty for a missed week. (2.4)
      Results (bot, 12 weeks × 6 seeds = 72 runs): bronze 100%, silver 82%, gold 40%, platinum 11% (bands 85-100 / 50-85 /
      15-50 / 2-20). Two numbers differ from the spec: coin tracks lent at level 8 instead of 10, and enemies gain 2% HP and
      damage per wave after wave 20. Silver sits near its upper limit: the first 48 runs had 85.4%.
- [ ] 4.4 Drop 1 "Salvage Rights": the Corsair (40,000 coins) with Harpoon and Mine Layer, Blaster and Homing Swarm forks,
      salvage beacons with a module bank, cache carriers, Board tier 5. Drops 2-3 about 8 weeks apart. (after 3.1)
      The draft of the two-year plan (2026-12-26) spreads these over the quarters: forks in 4.0, ship and Board tier in 4.1.
- [x] 4.5 The Flight Log: 24 cosmetic marks per volume from play, never expiring, no paid track. (2.4)
      Results (pacing model, 10 players): mark 1 after 17 min, 10 marks at 5 h, mark 24 at 19.8 h (band 16-24 h). All looks
      together add 2.5% draw calls to a wave-36 fight with 150 enemies.
- Also in 2.4: menu, pause card and weekly result in two columns on phones held sideways; Back and Done stay on screen on long
  sheets; the daily reward no longer pops up over a running game.

**Soft-launch note:** analytics stay off until the soft launch. At soft launch the owner picks a provider, the
consent prompt turns on, and the data-safety form switches to the "with provider" draft. D1 and D7 need it.

**Build exit tests (bot):** every row of 4.1.12, 4.2.5, 4.3.9, 4.4.11 and 4.5.6 of the spec, including the
6-ship pacing bands (Corsair 7-10 h, Sovereign 11-15 h, all 6 by 15 h for ≥ 8 of 10).

**Exit tests:** soft-launch D1 near 26-30% and D7 measured against the 4% median and 12% top decile.
ARPDAU and conversion for the breadth store. Store reviews free of pay-to-win complaints (analytics,
store).

## Phase 5 — Maps  `[~]`  (owner request 2026-12-23; design `docs/phase5-maps.md`)

- [x] 5.1 Ship stats are base stats: a ship's bonuses and penalties scale every upgrade picked in a run, and the card shows the
      final number with a small ▲ / ▼ SHIP tag. Weekly flights of generation 1 keep the old numbers. (2.5)
- [x] 5.2 Normal and Wide view: the magnifier button (or Z) zooms out until the whole attack range fits the screen. (2.5)
- [x] 5.3 No wave skip: every run starts at Wave 1; the coins spent on it come back once. (2.5)
- [x] 5.4 Maps: a map selector above PLAY, records per map, and a second map, The Veil, with six backdrops of its own, ten new
      enemies with new behaviours, six new sector bosses and three new finales. (3.0)
      The Veil is cleared by 86% of the mid bot runs (the Frontier: 91%) and pays 13% more a minute; the Frontier is unchanged.
- [x] 5.5 The bonus map, Last Line: a fixed-screen shooter in the style of Galaxy Invaders with every enemy, boss and finale of both
      maps. (3.1)
      Last Line is cleared by 85% of the mid bot runs (the Frontier 91%, the Veil 86%) and pays 13% more a minute than the Frontier; an
      early account clears it in 50% of its runs (35% and 38% on the other maps).
- [x] 5.6 Looks: Comic and Tarot beside the original, chosen in Settings at any time, with their own menu, sprites, backdrops, effects,
      fonts and pictures between screens. Design, files and rules: `docs/themes.md`. (3.2)
      The same seeded flight is identical in all three looks on all three maps; a frame costs ×0.70-0.85 of the original's.

**Exit tests (bot):** the second map's clear rate within ±8 pp of the first for the same profile; every new enemy named and
shown alone before it mixes in; no run harder to read than wave 36 of the first map (enemies alive, shots on screen); 60 fps
budget as in 2.4; old saves open with every record on the first map.

## Phase 6 — VFX  `[~]`  (owner requests 2026-12-24 and 2026-12-25; design `docs/animation.md`, `docs/arms.md`)

- [x] 6.1 Every hostile moves: 19 hostiles, 12 sector bosses and 7 finales in 2-10 layers each, with a pose for walking, winding up, striking
      and being hit; wrecks in their own parts; all three looks, all three maps; the Maps sheet shows them alive. (3.3)
- [x] 6.2 A body of its own for each of the Frontier's six sector bosses, which had shared one picture. (3.3)
- [x] 6.3 Weapons and hits: every weapon, evolution, fork, ultimate and variant (42 kinds) with its own shot, muzzle, mark, blow and icon, told by the
      outline and not only by the colour; ten new solid sprites, twenty new icons; hostile shots drawn over all of it. (3.4) Owner, 2026-12-25: "make
      sure that ultimates and weapons all alike have unique effects and sprites". Until 3.3 all weapons had shared one muzzle flash, one hit spark, one
      bolt, one ring and one beam. Design and rules: `docs/arms.md`.
- [x] 6.4 Boss moments (4.0.2): every one of the nineteen bosses has a sign at the edge, an entrance with its name and a fall of its own, in all three looks. New rules with them: in view 2.2 s after
  its announcement from whatever side (finales 2.6 s), no shot before the pilot has seen it, nothing of a fallen boss hurts any more, and a boss still up after 90 seconds loses control.
  A switch in Settings. `docs/boss-moments.md`.
- [ ] 6.5 The pilot's ship: moving parts, thrust that follows the stick, damage you can see.

**Exit tests (bot):** the same seeded flight gives the same numbers as before; a slow device gives up the new pictures first and then costs what it
cost before them; nothing new moves with Reduced effects except warnings.

## Phase 7 — Unlocks in order  `[x]`  (owner request 2026-12-25, release 3.5; the full list: `docs/unlocks.md`)

- [x] 7.1 How everything is unlocked, listed from the running game: `docs/unlocks.md`.
- [x] 7.2 Ultimates of two kinds, one weapon and one utility at most, in the Loadout, the picker, Upgrades, the pause view and the weekly.
- [x] 7.3 Comic and Tarot are earned; the Maps sheet names them as the prize of the first clear, the victory card hands them over.
- [x] 7.4 Missions and feats judged on bot flights and corrected. Veteran asked for 210 runs (no bot player reached Cryo Nova in 20 hours) and asks
      for 32 now; every track says from its first step on which ultimate it ends with; Mastery knows the seventh weapon and has seven far goals.
- [ ] 7.5 Something new to unlock after the first 16 hours: a fifth tier of the Board, with 4.4 "Salvage Rights".

**Exit tests (bot):** 45-56 unlocks in 20 hours and no gap over 150 minutes (`pacing.js`: 52 and 111; with the rules of 3.4: 57 and 211).

## Phase 8 — Arsenal  `[x]`  (owner requests 2026-12-26 and 2026-12-27, releases 4.0 and 4.0.1; rules, looks and measurements: `docs/arsenal.md`)

- [x] 8.1 All seven weapons fork at level 4 (14 forms), and each form has an evolution of its own (14, the seven of 3.5 among them).
- [x] 8.2 One recipe for all: level 7 and three stacks of one passive. An evolution pod drops at once, no waiting for a cache.
- [x] 8.3 Four forms ask for a partner weapon on board (Bulwark Ring and Breacher the Aegis Shield, Cluster Warheads the Scatter Cannon, Chain Arc the Nova Pulse).
  Without it the form is shown locked, with "Not yet" as an answer. Three since 4.0.1, see 8.9.
- [x] 8.4 A shot, a mark, a blow and an icon for each of the 15 new kinds, in all three looks (51 kinds in all).
- [x] 8.5 Cards say what the next level adds ("Damage 14 → 16"). A recipe stays "???" in the Combo Guide until it was solved once.
- [x] 8.6 Few words: one short introduction per screen, the first time only. Settings → GUIDE keeps all of it, with the tutorial.
- [x] 8.7 Generation 2 of the weekly challenge, with the weapons of 4.0. Medals and old results stay.
- [x] 8.8 The firing range (`range.html`): every weapon, form and evolution at every level, on every map and in every look, without touching a save.
- [x] 8.9 Release 4.0.1, the owner's notes on every weapon (`docs/arsenal.md` section 10). New: Kingslayer, Rail Dragons, Pulsar. The Prism Array is a form and ends in the
  Live Grid. Reworked: Ricochet and Shrapnel Storm, Bulwark Ring and Citadel, Solar Flare, Faultline, Riposte Field, Ram Plate and Comet Hull. Three forms ask for a partner:
  Hunter-Killer the Scatter Cannon, Cluster Warheads the Rail Beam, Bulwark Ring the Aegis Shield.
- [x] 8.10 Generation 3 of the weekly challenge, from week 2026-W53 on, with the weapons of 4.0.1.

**Exit tests (bot):** an evolution in 89 % of the flights of a small account and in 97 % of a middle one, the first after 4.5 and 5.1 minutes (3.5: 36 and 67 %, after 7.1 and 8.1).
A middle account wins 26 of 30 flights, as many as in 3.5, a small one 22 of 36 instead of 6. Threat 1 to 4: 32 of 60 (28). Medals of the weekly: 100 / 81 / 29 / 15 %. No
page error in 472 flights. `pacing.js`: 50 unlocks in 20 hours, no gap over 133 minutes, one line out of its band: the Specter comes after 3.6 hours instead of 4 to 7,
because small accounts win more and so earn more. Its price stays, a ship a little sooner hurts nobody; the band in the tool now starts at 3.

**Exit tests of 4.0.1 (bot):** as hard as 4.0: a middle account wins 27 of 30 flights (26), a small one 25 of 36 (22), Threat 1 to 4 27 of 40 (32 of 60), a large one there 13 of 16 (16). An evolution in 97 % of the
flights of a small account and in all of a middle one, after 4.6 and 4.9 minutes. Each form in 24 planned flights: 219 of 336 won, no form below 6. The Rail wins 12 of 48, and other
weapons on its ship, the Sovereign, 7 of 24. Medals of the weekly over 32 weeks: 100 / 79 / 33 / 18 %. No page error in 682 flights. `pacing.js`: 50 unlocks in 20 hours, no gap over 147 minutes. Open: the Aegis Shield decides flights (D30).

## Two-year plan 2027-2028  `[~]`  (approved by the owner on 2026-12-26)

Eight releases, one per quarter. Each has one theme, something new to earn, one step in the store and one job that only the owner can do. The numbers behind
"done when" are proposals.

| Quarter | Release | For the player | Store and technology | Only the owner | Done when |
|---|---|---|---|---|---|
| 2027 Q1 | **4.0 Arsenal** (27 December 2026), 4.0.1 (31 December) | all seven weapons fork, every form has its own evolution (`docs/arsenal.md`) · the owner's notes on every weapon, built in · cards say what the next level adds · few words · a new generation of the weekly challenge | Play account, privacy policy (D25), start of the closed test | tries the weapons and says what should change · finds 12 people with Android phones | the test pilot evolves a weapon in 8 of 10 flights, by minute 7 |
| 2027 Q2 | **4.1 Raiders** | the sixth ship, the Shepherd, with two weapons (`docs/new-ship.md`) · an entrance and a fall for every boss (`docs/boss-moments.md`) · a fifth tier of the Board (7.5) | soft launch in one or two small countries with real payments (D20, D26) | chooses the ship and the providers (D24) | at least 1 of 4 new players comes back the next day |
| 2027 Q3 | **4.2 Deep Field** | a third map: an asteroid field with its own foes, six bosses and a finale (D3) · a refit stop between sectors (D9) · Flight Log, volume 2 | worldwide launch · the yearly Android update, probably in August | store page and a 15-second clip (D21) | rated 4.4 or better, 99.5 % of sessions without a crash |
| 2027 Q4 | **4.3 High Stakes** | risk beacons: call danger, win better loot (D3) · super modules (D7) · a fourth look to earn | first update for the holidays, new store pictures | designs the look | 4 to 7 of 10 flights take a risk |
| 2028 Q1 | **5.0 Second Wing** | the seventh ship · fusions: two evolved weapons become one · the next generation of the weekly challenge | saves in the cloud through Play Games (D27) | chooses the second ship | the ships win about equally often, at most 15 points apart |
| 2028 Q2 | **5.1 Gauntlet** | all bosses in a row, with medals for time · the ghost of the best flight · a boss of the week | medals in Play Games | picks the order of the bosses | 3 of 10 regular players try it every week |
| 2028 Q3 | **5.2 Far Side** | a fourth map · tablets, big screens and controllers · a fifth look to earn | the yearly Android update · a version for the PC, if it pays off | chooses the theme of the map | flights on tablets and with controllers are won as often as on phones |
| 2028 Q4 | **5.3 Last Light** | a last chapter across all maps with a real ending · new game plus · a hall that shows everything earned | a birthday update for everyone who stayed | decides how the story ends | 1 of 10 players sees the ending |

- **A quarter:** the first month to decide and try things out, the second to build, the third to test with people and release in its last full week. One small release in
  between for repairs.
- **Two points to turn.** End of June 2027: if fewer than 1 in 5 new players come back the next day, Deep Field waits and the first hour of the game gets the quarter. End of
  2027: the real numbers decide which half of 2028 comes first.
- **The rules stay:** drops are permanent, no countdowns, breadth and not power is sold, coins are earned in play only.
- **Not placed yet:** salvage beacons with the module bank (D10) and cache carriers (D6), once part of 4.4, and the pilot's ship with moving parts (6.5). They fit 4.2 or 4.3.
- **What Google sets** (looked up on 2026-12-26): a personal Play account opened after 13 November 2023 needs a closed test with at least 12 people over 14 days in a row
  ([Play help](https://support.google.com/googleplay/android-developer/answer/14151465)). Developers get verified, in four countries since 30 September 2026, worldwide from 2027
  ([Android Developers](https://developer.android.com/blog/posts/android-developer-verification-rolling-out-to-all-developers-on-play-console-and-android-developer-console)). New apps and updates
  have had to aim at API level 36 since 31 August 2026, and the step for 2027 has no date yet ([Play help](https://support.google.com/googleplay/android-developer/answer/11926878)).

## Launch track (runs in parallel)

- [ ] The GitHub Pages web build serves as a free demo that links to the Play listing.
- [ ] A Discord server or subreddit from Phase 1 to recruit playtesters and collect run logs.
- [ ] A Play soft launch in one or two small markets after Phase 2, with analytics live.
- [ ] A store page before global launch: short-run hook, 15-second clip, and the "no energy, no hard
      paywall" promise.

## Deferred items (as of 2026-12-13)

Phase 0 has no open items. Every other unfinished line, open note and owner-only task:

| # | Item | From | Status and owner | Lands in |
|---|---|---|---|---|
| D1 | Frame rate at wave 40 on a ~$150 Android phone | 1a exit test | owner-only | before soft launch |
| D2 | 5-10 moderated first-session playtests at 1.0× and 0.67×, then lock the default speed | 1b | owner + playtesters | after 3.5 ships (also validates the 3-weapon, 4 + 4 first session) |
| D3 | A signature hazard or objective per sector (asteroid field, salvage, risk beacons) | 1a Later | open | salvage beacons in drop 1; asteroid field drop 2; risk beacons drop 3 |
| D4 | Playtester run logs for the Phase 2 exit tests | 2 | needs playtesters (D19) | ongoing; required before soft launch |
| D5 | Forks for all 7 weapons | 2 Later | **done** in 4.0 (`docs/arsenal.md`) | close the line |
| D6 | Elites that carry caches | 2 Later | open | drop 1 (cache carriers) |
| D7 | "Super modules" from card pairs | 2 Later | open | drop 3 |
| D8 | Trade-off cards, including crit damage | 2 Later | **done** in Phase 3 (Overdrive, Heavy Rounds, Salvager, Lethal Focus) | close the line |
| D9 | A between-sector refit | 2 Later | open | drop 2 |
| D10 | A salvage beacon that banks one module per run | 3 Later | open | drop 1 |
| D11 | Sector mutators | 3 Later | open | drop 2 |
| D12 | Cosmetics | 3 Later | **done** in 2.4 (4.5 Flight Log); Starlight paints in 3.5 | volume 2 with drop 2 |
| D13 | The 20-hour unlock test on real players (≥ 5 playtester `unlockLog` exports) | 3 | needs playtesters | re-run after 3.5 with the new pacing; before soft launch |
| D14 | Glass Hull pays the bot +25-33% coins/min (it picks Bounty Uplink more under it) | 3 tuner note | open | 3.5 tuning re-measures it. Over +15% (its own +10% plus noise), Glass Hull's coin bonus drops to +5%. |
| D15 | A Midas pilot does worse under Horde | 3 review note | superseded | 3.5: Midas is now an ability; the Midas gate runs under Horde (12.3) |
| D16 | The alive count exceeds the cap by up to 5 (203-205 vs 200) | 3 tuner note | open | 3.5 tuning: document it as headroom (splitter children and escorts spawn past the cap); soaks assert ≤ cap + 5 |
| D17 | Ultimates lack late scaling | 3 open | met in 3.5: `late35` ratio 0.77 [0.73-0.81] (2026-12-20) | ability cooldowns scale with fire rate (up to ÷1.4), plus Ability Tune; gate "waves 31-40 share ≥ 0.7× waves 1-30" |
| D18 | The GitHub Pages build as a free demo linking to the Play listing | Launch | needs the listing URL (owner) | soft launch |
| D19 | A Discord server or subreddit for playtesters and run logs | Launch | owner-only | now (feeds D2, D4, D13) |
| D20 | A Play soft launch in 1-2 small markets with analytics live | Launch | owner; needs D24 | after 2.3 (Phase 4-A) |
| D21 | A store page: short-run hook, 15-second clip, "no energy, no hard paywall, no premium currency" | Launch | owner (assets) | before global launch |
| D22 | Play Console: developer account, merchant profile, app signing, testing tracks | owner-only | open | before soft launch |
| D23 | Content rating (IARC questionnaire; PEGI 2026 rules on reward loops) and the Data safety form | owner-only | drafts in `docs/play-data-safety.md` (2.3) | before soft launch |
| D24 | Provider choice: billing (RevenueCat or own validator), ads (AdMob + UMP consent), analytics | owner-only | the layers are provider-agnostic | before soft launch |
| D25 | A privacy policy: a web address, and a link to it (or its text) inside the app. Google Play asks every app for it, also one that collects nothing | owner-only | open; the place in the game is Settings → Data & privacy | before any Play release |
| D26 | Real billing with receipt validation. Decide first: do purchases from the simulated store, and those from before 2.3 (which also count from a transfer code), stay owned? Today they do | old 4.1; 2.3 review | deferred (2026-12-13) | after D24 |
| D27 | Play Games saved games (cloud save) | old 4.1 | deferred; transfer code now | after soft launch |
| D28 | Sovereign ship spread 29 pp (3.5 open call: speed −5% → 0, keep, or trim the Bastion). Measured again with base stats (2.5, 240 runs): Vanguard 96%, Reaper 92%, Bastion 100%, Specter 96%, Sovereign 71%, still 29 pp. In 4.0.1, over Threat 0 to 4, it is the Specter: 4 of 14, the others 11 to 14 of 14 (4.0: 5 of 18), with the Shield on board in only two of them (D30) | 3.5 release | owner; penalties stay for now (2026-12-23) | before drop 1's sidegrade gate |
| D29 | Weekly medal bands on real players. The bot sets them today: in generation 3 (4.0.1) 100 / 79 / 33 / 18% of its runs win bronze, silver, gold and platinum (32 weeks, foes grow 2% a wave after wave 20), the limits are 85-100 / 50-85 / 15-50 / 2-20. A generation is frozen once it is out, so a change comes with generation 4 | 2.4, 4.0, 4.0.1 | needs playtesters | generation 4 (5.0) |
| D30 | The Aegis Shield decides flights. Planned flights of a small account that came to wave 20 won 124 of 131 with it on board and 33 of 108 without (4.0: 81 of 86 and 7 of 60); a middle account at Threat 0 to 4 won 31 of 32 and 23 of 38. A test pilot takes more hits than a practised player, so real flights may lean on it less. A first step would be a longer recharge | 4.0.1 | owner; left as it is, the notes did not ask for it | 4.1 (Raiders) |

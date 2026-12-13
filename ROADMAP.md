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
| 2026-12-05 | **#19 Monetization** | **Sell breadth, not power.** Retire paid power and paid random items before real billing ships. Refund earned gems spent on retired items. Revenue comes from opt-in ads, ad removal or a supporter pack, ship and content packs priced as sidegrades, and cosmetics. |
| 2026-12-05 | **#15 Clean runs** | **Clean = crate relics off and no paid boosts active.** Gem ships are allowed. |
| 2026-12-05 | Accepted with the roadmap | #2 the ultimate boss becomes the finale of every 40-wave expedition. #5 wave-skip tiers move to sector starts. #7 coins also buy options. #8 gem ships are balanced as sidegrades. #9 no ×100 pulls. #12 caches fill the late run, and auto-select is retired or repurposed. #13 rerolls cost coins or earned charges, not gems. #17 the special-weapons menu gets something to buy (Phase 3). |
| 2026-12-06 | Owner sign-off on Phase 0 choices | The Supporter Pack is a **$0.99 upgrade** for Ad-Free owners (simulated). **Crate Keys** come from: 1 per sector boss, 3 per ultimate, day 7 of the login cycle, and every 2nd step of each quest track (first-pass, tuned later with data). **Sovereign** keeps its new trade-offs; existing owners get no refund. |
| — | Kept unchanged | #1 boss every 10th wave · #3 gradual specials · #6 minimal mega-boss gems · #10 short opening range · #11 near-zero base knockback · #14 relic toggle · #16 gold rush / Midas · #18 tiered red dots · #20 v2.0 visuals and Sector Director |

> **How #15 is implemented.** ×2 Coins is the only boost still sold, so it gets an on/off switch in Loadout,
> like relics, and must be off for a clean run. Fast Forward does not affect clean, because faster is
> harder, not stronger. Gem ships are allowed.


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
- [x] 1.3 Wave-skip tiers at sector starts (11, 21, 31), or start at any cleared sector.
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

## Phase 4 — Real billing, analytics and a content calendar  `[ ]`  (~4-6 weeks, then ongoing)

- [ ] 4.1 Real billing through Play Billing via a Capacitor plugin, hosted receipt validation, and
      cloud save via Play Games saved games.
- [ ] 4.2 Opt-in analytics with a consent prompt and a Play data-safety entry.
- [ ] 4.3 A weekly seeded challenge with rotating modifiers, plus a shareable result code.
- [ ] 4.4 A content drop every 2-3 months: a ship, a sector mechanic, 2-3 weapons, and the quests that
      unlock them.
- [ ] 4.5 Cosmetics and an evergreen season log, with no countdowns.

**Exit tests:** soft-launch D1 near 26-30% and D7 measured against the 4% median and 12% top decile.
ARPDAU and conversion for the breadth store. Store reviews free of pay-to-win complaints (analytics,
store).

## Launch track (runs in parallel)

- [ ] The GitHub Pages web build serves as a free demo that links to the Play listing.
- [ ] A Discord server or subreddit from Phase 1 to recruit playtesters and collect run logs.
- [ ] A Play soft launch in one or two small markets after Phase 2, with analytics live.
- [ ] A store page before global launch: short-run hook, 15-second clip, and the "no energy, no hard
      paywall" promise.

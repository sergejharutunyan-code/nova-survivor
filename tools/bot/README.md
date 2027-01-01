# tools/bot: headless measurement harness

Drives the **real** game (`index.html` + `game.js`) in headless Chromium through Playwright. The in-page bot
steps the actual update loop (`NOVA.step`) one tick at a time. It steers with synthetic key events, kites, and
resolves level-ups with a human-like card priority. Nothing is simulated outside the game code.

Requirements: Node 18+ and the `playwright` package with Chromium. Run the commands from the repository root.
Every script defaults to testing this checkout. Pass `--root DIR` to test another copy of the game. Results go
to `tools/bot/runs/`, which git ignores.

## Save profiles

| profile | coin meta upgrades | premium / relics | meaning |
|---|---|---|---|
| `fresh` | all tracks at level 0 | none | a new pilot after a few runs |
| `mid` | all tracks at level 15 | none | a median, regularly playing save |
| `strong` | all tracks at level 40 | none | a long-time player |
| `lvN` | all tracks at level N (Phase 3: `lv0` = fresh, `lv15` = mid, `lv40` = strong) | none | any meta investment |
| `fresh35` … `vet35`, `solo:<k>:<L>` | the Phase 3.5 presets (section "Phase 3.5 · A" below) | none | a 2.2 save: owned ships, Hardpoints, abilities |

Since Phase 3.5 (2.2) the old profiles are a **brand-new 2.2 save** at that meta level: the Vanguard plus the flown ship,
so the weapon pool is the Vanguard's 3 weapons (+ the flown ship's signature), no Hardpoints and no abilities. For the 2.1
conditions of earlier sweeps (all 7 weapons, 6 weapon and 6 passive slots once B's caps land) add `--wpool all --hp 2,2`.

## Scripts

| script | what it does | typical wall time |
|---|---|---|
| `bot.js` | one run of one profile; prints a line per wave and writes a JSON run file. With the Ram Plate on board the pilot flies into foes (4.0.1); `--trace '{"wave":20,"every":1200}'` writes a line of state every so many steps of that wave | 5-60 s |
| `batch.js` | many runs in parallel (`CONC=4` browsers by default) | 1-4 min |
| `aims.js` | releases 4.0 and 4.0.1, planned flights: `fly` = the pilot looks for one form, its partner and its passive, on the ship that brings the weapon; `report` = won, when it was taken and evolved, its shares, where the lost flights ended; `with` = wins with and without each weapon on board, over any run files | 24 flights 2 min |
| `analyze.js` | per-wave medians and economy over the runs of one tag | instant |
| `dailies.js` | the roadmap 0.1 exit test: 30 days of daily challenges against real runs | 2-4 min |
| `knockback.js` | knockback distance across frame rates and speed tiers (roadmap 0.4) | 10 s |
| `soak.js` | invulnerable soak to wave N; fails on any console error, NaN, a missing run-log v3 record, (with `--purity`) a director number off its pure function or (with `--nofiller W`) a filler card dealt before wave W | 5-20 s |
| `saves.js` | Phase 3 spec 9.6 + Phase 3.5 spec 13.1: save fixtures (new, Phase 2 mid, Phase 1a, v1, Sovereign owner, veteran, Supporter) booted twice; checks migrations (gems → coins at R = 120, exact credits, the backup, the 2.2 notice as drawn), idempotency and that nothing earned changes; the failure injection and the 2.1 downgrade; then B's actions (claim duplicate, respec math, Rack prices); Phase 4 spec 4.1.11: the 2.3 migration (grandfathered entries, the pre-2.3 backup) and its failure injection (`fail4`), and what 2.2 sells on a 2.3 save (`rollback`); 4.2.1: the consent record's shapes (`consent`) | 3-4 min |
| `billing.js` | Phase 4 spec 4.1.11 / 4.1.12 (Part A1): every simulated purchase outcome per SKU, the flows (upgrade path, a page killed between persist and finish, pending across a restart, Restore's answers, the 2.3 gate, a provider loaded before `game.js`, a store that still lists a refunded purchase), Restore on a cleared save, refunds of each SKU and of the grandfathered entries, the revive ad (also one that never answers); exact texts, no network requests | 2-3 min |
| `xfer.js` | Phase 4 spec 4.1.11 / 4.1.12 (Part A2): the transfer code: round trips (7 fixtures stored and booted, a 20-hour save), 1,000 mutations + 200 truncations (none imports), crafted E1-E6, hostile codes (markup, prototype keys) and stored markup, the 7 × 7 cross-import against booting in place, E7, the boot-failure path (E8), Undo (and what it keeps), the entitlement union under the simulated store and a stub provider, the consent record that never travels, the sheet with real reloads; no network requests | 4-5 min |
| `net.js` | Phase 4 spec 4.2.5 (Part A3): fails on any request that is not a file of the game or a `data:` URI, images and fonts included, in every screen, in a weekly and in 12 full runs; the consent prompt never shows, no event is dropped, queued, sent or stored; the consent gate and the event queue with a provider patched in | 3-4 min |
| `weekly.js` | Phase 4 spec 4.3.9: the weekly challenge against a second implementation of the generator, the ISO weeks and the result code: the frozen golden files `weekly-gen1.json` to `weekly-gen4.json`, one per generation, seeded deals, the fair start, isolation, medal pay, 10,000 codes and 2,000 damaged ones, the tab. `--only gen,week,deals,fair,iso,pay,boot,codes,ui`, `--file nova-survivor.html` | 1 min |
| `flightlog.js` | Phase 4 spec 4.5.6: mark costs and rewards, exact points of real runs, every look, colour and contrast rules, the Hangar panel and the log sheet. `--only marks,points,looks,colours,ui,draws` (draws: what a frame draws with all looks on and off, counted in eight fights); `--perf` (run it alone): the same as time | 1 min |
| `monkey.js` | random taps, keys and scrolls over menus and runs: fails on a page error, a broken value on screen, a damaged save or a screen without a button that works. `--seeds 1,2,3 --actions 1500 --size 360x640`; `--theme comic\|tarot` in a printed look, `--real 1` with real mouse clicks, so that they fall into the pictures between the screens too, `--jumpy 1` with an uneven clock (frames older than the last tap, frames far too late) | 1-2 min a seed |
| `pacing.js` | Phase 3 spec 8.3 / 9.4, Phase 3.5 spec 12.4 / 13.3: simulated new players over 20 h on a library of real bot runs; unlock timeline, gaps, ship / Hardpoint / ability-level times, the R check and the verdicts | 10 s (+ the library) |
| `dpsbench.js` | Phase 2 spec 3.3 DPS bench: weapons/forks vs frozen grunts (crowd + single) at dt 1/60 and 1/120; fails on a >8% frame-rate gap. The ±25% fork band is informational: a frozen dense crowd overstates area weapons, so in-run kill share (`analyze.js --p2`) is the binding balance test | 10 s |
| `shipstats.js` | release 2.5: every stat, module, trade-off and Overflow card changes each ship by the Vanguard's amount × the ship's factor, the card shows that number, and the weekly keeps the plain ones | 5 s |
| `view.js` | release 2.5: Normal and Wide at four screen sizes: zoom, ring, arrival time of newcomers, stragglers, button and key, the saved choice | 15 s |
| `perf.js` | release 2.5: what a frame of a late wave costs in both views (run it alone); fails above 1.35 × (same range) or 1.6 × (full range). `--look comic` does the same in a look; `--looks comic,tarot --maps frontier,veil,line` sets each look against the original | 30 s |
| `themes.js` | release 3.2, the Comic and Tarot looks (docs/themes.md): the choice in the save and in a transfer code, the same seeded flight in every look, the live switch and the exact way back, taps under the pictures between screens, menu cards that stay under the finger while they rise, sprite sizes, wording, inks, reduced effects, a run that goes on whatever happens to one picture (a frame older than the last tap, a drawing error, a tiny window), memory, the style sheet. Since 3.5 also `earn` (how the two looks are won) and `cards` (every relic and every ultimate card, the original look included). `--only save,flight,earn,switch,taps,hand,sizes,bars,cards,line,words,inks,calm,frames,memory,css --file nova-survivor.html` | 5-60 s a part |
| `anim.js` | release 3.3, the moving hostiles (docs/animation.md): layers and a pose for every creature, no two bosses alike in the table and in the real game at every boss wave to 120, 36,000 poses with odd values, wind-ups that can be seen, seeded flights with and without the animations, bakes in slices equal to whole ones, a real run with a pause and a change of the look in it, the layer budget, what a slow device gives up and in which order, wrecks, memory, the Maps sheet. `--only bodies,waves,poses,flight,slices,run,crowd,levels,falls,memory,maps --file nova-survivor.html` | 5-50 s a part |
| `arms.js` | releases 3.4, 4.0 and 4.0.1, the looks of weapons and ultimates (docs/arms.md): the same 51 kinds in the game's tables and in arms.js, an icon for each with no two alike, every kind alone in the real game under its own name, outlines that differ in one ink, 73,000 drawings with odd values, limits by level, memory, solid sprites baked in time, printed pictures cut without losing a pixel, hostile shots that stand out, a ship no blow covers, seeded flights equal in all looks, levels and with nothing drawn. `--only kinds,play,shapes,odd,levels,memory,ready,cut,seen,flight --file nova-survivor.html`; `--only speed --old DIR [--look comic]`: the cost of a picture against another build (run it alone) | 5-60 s a part |
| `weapons.js` | how the seven weapons grow (docs/arsenal.md): `report` = level 7, forms, evolutions, what was missing and the clock from the run files, by weapon, by form and by account; `plan` = flights with `--aim`; `bench` (`STACKS=3`, `CARDS=fire,speed`: with these passives on board) = damage of every state against a crowd, one foe and a horde (`NOVA_ROOT=DIR` for another copy of the game) | 1 s; bench 12 s |
| `forks.js` | release 4.0, the choice of a form and its partner weapon (docs/arsenal.md section 4): `rules` the table itself, `truth` the card of every level of every form: its numbers are measured in the flight, before the level and after it, and "a wider ring" or "a wider beam" stands there only when it comes, `choice` locked, "Not yet" and the moments the question comes back, for each form with a partner and for the weapon whose two forms both ask for one, `deal` a partner that is waited for turns up more often, `notes` what the owner asked for in 4.0.1, measured in the running game (volleys and depths of the Kingslayer, sizes of the Shrapnel, shares of the walls, angles and seconds of the Pulsar, blows of the ram), `looks` fork screen, cards, Combos and codex in three looks on five screens, `cards` every weapon, passive and module card in hands of three and four: no line touches the edge of its card or is cut off, no card is empty |
| `range.js` | the firing range (`range.html`): `save` a player's save is neither read nor written, `states` all 35 states fly, `rail` the Rail Dragons with every form of the Rail Beam, `use` links, buttons, bosses, a form and its evolution on the same wave, `looks` the panel in three looks on five screens |
| `guide.js` | release 4.0, few words (docs/arsenal.md section 8): `saves` which introductions an old and a new save still get, `once` each one comes once, on its own screen, in all looks, `run` the three lines in a flight, `book` the Guide holds everything and gives no recipe away, `fits` 80 screens without a cut or an overlap | 1 min |
| `rules.js` | release 4.0.2, the owner's rules of 2027-01-01 (`--only banish,lives,slots,clean,recipes`): a banished card ends the level-up and never comes back, two lives of half a hull each, 3 + 3 and 4 + 4 slots for eight kinds of pilots, which of 15 settings are clean, what each of the seven weapons asks for | 10 s |
| `boss.js` | release 4.0.2, how a boss comes in and how it falls (`--only times,line,looks,same,switch,rest,victory,twins,wild`, `--lane 1/3`): `times` 496 arrivals, all bosses from every side they can come from, in both views, on three screens, with a ship that stands still and one that flees: in view on the second, no shot before the pilot has seen it, never into the ship · `line` the same on the Last Line · `looks` every entrance and fall drawn in all looks, calm, switched off and at the lowest level: no error, all numbers finite, the canvas handed back as it was · `same` seeded flights with and without the pictures give the same numbers · `switch` the setting · `rest` nothing of a fallen boss hurts any more · `victory`, `twins` the end of a run · `wild` a boss that loses control strikes faster | 15 s a part |
| `bossfilm.js` | a strip or single pictures of any entrance and fall, in any look, view, screen and from any side: `bossfilm.js out u_colossus --look comic --sheet 1`, `all` for all nineteen | 10 s a boss |
| `../clips.js` | films weapons in the running game as loops without a joint (MP4, WebM, still picture), one line per state; needs ffmpeg | 16 s per state |
| `../regress.js` | every release check side by side, split into independent parts (`--list`); a rerun skips what already passed for exactly this build. `--lanes 3 --only net,shot-phone --list --minutes 9` | 25-30 min |

### One run

```sh
node tools/bot/bot.js --profile mid --seed 3 --maxWave 30
```

Options: `--root DIR`, `--dt 0.0166667` (sim step, default 1/60 s = a 60 Hz phone; the Phase 2 measurement standard. Phase 0 / 1a
tables used 1/180 s, which overstated frame-dependent damage before the pierce fix), `--maxWave 50`, `--maxGameTime 1500`,
`--wide` (flies the run in the Wide view of 2.5; the bot itself sees the same in both),
`--ship vanguard`, `--policy 4` (the tuned bot; 2 is the older fight-first policy), `--vp phone|desktop`,
`--out FILE`, `--shots 10,20 --shotDir DIR` (screenshots at those waves), `--tune '{"capMax":150}'`
(overrides the game's `TUNE` table through `window.NOVA_TUNE`), `--aim orbit` (the pilot plans this evolution: the
weapon, its levels and its passive come before every other card; `--aim orbit.bulwark` plans the form as well; without it
forms are picked evenly by seed), `--know off` (a pilot who has not solved a recipe yet), `--taste fixed` (the order in which the pilot until 3.5 levelled
the weapons; without it every seed has an order of its own), `--onVictory extract|continue` (what the bot
picks on the wave-40 victory screen; default `extract` ends the run there, `continue` plays on into Endless),
`--maxWaveTime 360` (a wave that lasts longer counts as stalled). The seed fixes `Math.random`, so a run is
reproducible for the same game build.

Every run file has an `expedition` block: `outcome` (`extracted`, `cleared` when continued, `died`, `stalled`
or `capped`), `reachedFinale`, `time` (game seconds to the clear, or to the end of the run, boss fights
included), `endWave`, `coins` (including the clear bonus), `clearBonus`, `firstLvlT` (game time of the first
level-up) and `bossFights` (per boss wave: `dur` from the first tick a boss is alive until the last boss
dies, `killed`, `maxHp`, `ultra`). Game seconds equal real seconds at the 1.0x default; time spent choosing
cards is not included.

### Batches and analysis

```sh
node tools/bot/batch.js base fresh,mid,strong 1,2,3,4 90      # tag, profiles, seeds, maxWave
node tools/bot/analyze.js base                                 # tables per profile
node tools/bot/analyze.js base mid --json /tmp/mid.json
node tools/bot/analyze.js base --summary                       # only the expedition summary table
node tools/bot/analyze.js base mid --seeds 1-4                 # only these seeds (also 1,2,5), in every section
```

The expedition summary gives one row per profile: the share of runs past wave 10, reaching wave 40 and
clearing it, median expedition length, median boss fight per boss wave, coins per minute over waves 1-30
(runs that reached wave 30), coins per minute and per expedition, and time to the first level-up.

Extra arguments after `maxWave` go to every `bot.js` (for example `--root ../other-copy --policy 2`).

### Phase 2 (weighted picks)

The in-page bot plays every choice screen through `NOVA.p2` (spec `docs/phase2-weighted-picks.md`, 8.3):
it banishes offers scoring below 15, rerolls hands whose best card scores below 20 (a charge, else coins
when the cost is at most 8% of run coins, at most 2 per level-up), skips hands below 12, locks a runner-up
scoring 50 or more, takes fork `seed % 2`, and scores cache options (evolution 100, then a module priority
list, +10 for a tag that fits the build, Salvage below 15). Every run file gets a `p2` block: the final
`NOVA.p2.state()`, `killBy` / `dmgBy`, and `rec`, the run-log v2 record (the bot calls `finalizeRun` at the
end). `soak.js` takes cache option 0 and the first card that is not locked (since 4.0 a form can wait for its partner weapon).

```sh
node tools/bot/batch.js p2 mid 1,2,3,4,5,6,7,8 40 --ships vanguard,reaper,bastion,specter,sovereign   # dt 1/60 by default
node tools/bot/analyze.js p2 mid --summary --p2      # exit tests 8.1 (decision gaps), 8.2 (kill share), 8.4 (charges)
```

`--ships a,b,c` runs every ship for every seed (files `<tag>-<profile>-s<seed>-<ship>.json`). Kill share
comes from `G.killBy` (damage attribution, spec 6.2); runs without it read N/A.

### Phase 3 · A (ship rules and the Threat ladder)

Spec `docs/phase3-options-over-numbers.md`, section 8.1. Every ship flies its rule (Quartermaster, One Gun Short,
Bulwark Core, Keen Edge, Decree); the bot is rule-aware (Keen Edge: crit +12, Bulwark Core: max HP +8; Twin Core
reads the ship's slot cap).

```sh
node tools/bot/bot.js --profile mid --ship bastion --rung 3 --seed 2      # Threat 3 (forced: NOVA.p3.setRung(3, true))
node tools/bot/bot.js --profile lv25 --pure --seed 4                       # meta level 25 on every track, but a pure run (meta off)
node tools/bot/batch.js p3r strong 1,2,3,4 40 --ships vanguard,bastion --rungs 2,4,6,8,10   # files p3r-strong-s1-vanguard-r2.json …
node tools/bot/analyze.js p3r mid,strong --summary --p3                     # per ship x rung tables + the 9.1 / 9.2 / 9.3 verdicts
node tools/bot/soak.js --waves 60 --rung 10 --purity                       # also --ship S, --pure, --assist 0
node tools/bot/saves.js                                                    # save fixtures (spec 9.6)
node tools/shot.js . shots phone360                                        # 360x640 + the Phase 3 screens and layout checks (also phone, landscape, desktop; --theme comic or --theme tarot: the same in a look)
```

- `bot.js --rung R` forces the rung (the unlock check is bypassed); `--pure` switches coin meta and relics off. Rung 8
  and higher default to `--maxWaveTime 480`, so twin finales are not cut short; a stall is a non-clear and shows in
  the `stalls` column. Every run file gets a `p3` block: `{ rung, mut, pure, lv, pool, rule, hand }`.
- `analyze.js --p3` groups by profile, ship and rung (from the run file) and prints n, reach w40, clears, past w10,
  median length (all / cleared), coins/min over the whole expedition (all / cleared runs), coins per clear, finale
  length, stalls and errors, then the verdicts with the spec's bands (the bands assume the spec's sample sizes).
- `soak.js` assist (default on): the motionless card-0 pilot vacuums XP gems and, after 150 s of a boss wave, the
  bosses take damage through `NOVA.dealDamage`. Without it an orbit-only Bastion never reaches the w10 boss (true at
  07e158e as well). `--purity` spawns a grunt and a brute at w15 / w25 / w35 and compares them with
  `E_DEF × NOVA.p3.hpScale / dmgScale` (±1e-9 relative).

### Phase 3 · B (Board, unlock gating, coin-shop options)

Spec sections 8.2 and 8.3. A new save starts from the starter pool (11 modules, the stat cards, no mutators); the Board
unlocks the rest. The bot therefore picks its pool explicitly:

```sh
node tools/bot/bot.js --profile mid --seed 2 --pool all                 # every module, trade-off card and mutator unlocked
node tools/bot/bot.js --profile mid --seed 2 --pool all --mutator horde # forced mutator (NOVA.p3b.setMutator(id, true))
node tools/bot/bot.js --profile lv6 --seed 1 --pool starter --rack 2    # a new player's pool, Rack: +1 Reroll, +1 Banish
node tools/bot/soak.js --waves 30 --mutator wilddraft --pool all --purity
node tools/bot/pacing.js --lib pace,pacer --players 10 --hours 20      # 9.4, after the library below
```

- `--pool p2` (the default) = the 16 Phase 2 modules, the starter cards and no mutators: the Phase 2 baseline, so earlier
  sweeps stay comparable. `starter` = a new player's 11 modules; `all` = 20 modules, the 3 trade-off cards and the 5
  mutators. `--rack N` racks the first N of reroll, banish, lock, skip; `--variants on` selects every ultimate variant;
  `--ults goldrush,cryo` gives the pilot exactly these ultimates (special weapons). The run file's `p3` block carries
  `pool`, `rack`, `variants` and `ults`.
- **Bots own no ultimates** unless `--ults` is given (a bot save starts with none), so every band in this file is measured
  without them. With all 7 a mid bot used to clear 43% (n = 40) against 88% without; since the ultimates balance (last
  section) ultimates are dealt from Lv 12 and the bot values each by what it does (`--ultPolicy`): 85% against 88%.
- Bot policy: modules `gravwell 60`, `hardpoint 54` (only with weapons ≥ slot cap − 1), `leech 52`, `scrapper 36`;
  cards `heavy 36`, `overdrive 30` (8 below 50% HP), `salvager 12`.
- `pacing.js` needs its run library first (about 160 runs, 3 min at `CONC=4`):

```sh
node tools/bot/batch.js pace  lv0,lv3,lv6,lv10    1,2,3,4 40 --ships vanguard,reaper,bastion --pool starter
node tools/bot/batch.js pace  lv15,lv20,lv25,lv30 1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign --pool all
node tools/bot/batch.js pacer lv15,lv25           1,2     40 --ships vanguard,bastion --rungs 1,2,3,4 --pool all
```

  It then simulates players from a new save (one library run per loop, coins scaled to the player's Greed and rung),
  evaluates the Board through the real game (`NOVA.p3b.lifeFold` / `featsMet` in a live page) and prices / quest steps
  from `NOVA.p3b.tables()`. What-ifs for the tuner (9.4 allows Board data and option prices only):
  `--price variant=15000,paint=9000,rack=5200/10000/16000/26000`, `--tierNeed 4`, `--options 0.3`.

### Phase 3.5 · A (build identity: abilities, ship-bound pool, Hardpoints, one currency)

Spec `docs/phase35-build-identity.md`, sections 12-13. A 2.2 save has a **weapon pool** set by its owned ships (the
Vanguard brings Blaster, Nova Pulse and Aegis Shield; Reaper, Bastion, Specter and Sovereign one weapon each; a grandfathered
2.1 save keeps all 7), **Hardpoints** (coin tiers: weapon, passive and ability slots) and **abilities** (the former ultimates,
equipped in 1-3 Loadout slots at levels 1-10, firing on their own). Bots get all three through `NOVA.p35.give / equip / level /
buyHp` before PLAY:

```sh
node tools/bot/bot.js --profile mid35 --seed 2                                  # preset: lv15, 3 ships, Hardpoints 1/1/1, Tempest 4 + Chrono 3
node tools/bot/bot.js --profile solo:meteor:10 --ship reaper --seed 1           # mid35 with only Meteor Strike at Lv 10 (also solo-meteor-10)
node tools/bot/bot.js --profile lv15 --wpool all --hp 2,2,0 --abil all          # the flags alone: all 7 weapons, 6 + 6 slots, three Lv 10 abilities
node tools/bot/batch.js p35 mid35,late35 1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign
node tools/bot/analyze.js p35 mid35,late35 --summary --abil                     # 12.3 ability checks (kill share, late scaling, Midas)
node tools/bot/soak.js --waves 40 --ship specter --abil all                     # the 13.6 soak, once per ship
```

| preset | meta | owned ships (pool) | Hardpoints w/p/a | abilities (slot order, level) |
|---|---|---|---|---|
| `fresh35` | lv0 | Vanguard (3) | 0/0/0 | none |
| `early35` | lv6 | Vanguard, Reaper (4) | 0/1/0 | Tempest 2 |
| `mid35` | lv15 | + Bastion (5) | 1/1/1 | Tempest 4, Chrono Field 3 |
| `late35` | lv25 | all 5 (7) | 2/2/2 | Meteor 8, Tempest 8, Chrono Field 6 |
| `strong35` | lv40 | all 5 (7) | 2/2/2 | Meteor 10, Tempest 10, Singularity 10 |
| `vet35` | lv15 | Vanguard, grandfathered pool (7) | 2/2/0 | Tempest 1 |
| `solo:<k>:<L>` | lv15 | as `mid35` | 1/1/1 | only `k` at level `L` |

- Flags (each overrides that part of a preset): `--fleet a,b,c` owned ships (the flown `--ship` is always owned; the spec's
  `--ships`, renamed because `batch.js --ships` sweeps the flown ship), `--wpool own|all` (the spec's `--pool`, renamed because
  `--pool` is B's module pool), `--hp w,p,a` Hardpoint tiers 0-2, `--abil k:L,…` equipped in that slot order (`all` = Meteor,
  Tempest and Singularity at Lv 10). Without `--hp` the ability slots rise to fit `--abil`.
- `--ults` (Phase 3) now only unlocks abilities and prints a note; `--ultPolicy` has nothing left to judge (abilities are never
  dealt as level-up cards, and `ULT_MIN_LEVEL` is gone).
- Every run file gets a `p35` block (`fleet`, `wpool`, `abil`, `hp`, what the page actually granted, and the run's pool), the
  run-log **v4** record in `p2.rec` (`abil` [key, level, Tune stacks] per active slot, `caps`, `pool`, `pass`, `of`, `ex`, `cl`
  clock coins, `x2`) and, per wave, `kb`: the cumulative kills by source (abilities included), which `analyze.js --abil` splits
  into waves 1-30 and 31-40.
- `analyze.js --abil` (spec 12.3 / 13.5): per-ability kill share when equipped (pooled and run mean; a solo ability ≤ 15%),
  all equipped abilities together (`late35` 5-25%, `strong35` ≤ 25%), late scaling (the share in waves 31-40 at least 0.7× that
  of waves 1-30 at `late35`), and Midas Protocol: coins/min with it against without (≤ +30%) and the clear rate (no more than
  10 points lower). Check 9.1 of `--p3` is renamed "late ships (Specter, Sovereign) <= best early ship + 5 pp" (spec 6.2).
- `pacing.js` runs the 12.4 model (header of the script): the clocks pay gem-equivalents in coins at the reference income,
  25% of each loop's coins fund the next ship (price order; the spec's 40%, tuned as 12.5 knob 6, see "Phase 3.5 tuning"),
  25% / 30% go to options (Hardpoints first), the rest to meta and ability levels. Its report adds ship times, Hardpoint
  times, ability levels at 10 h / 20 h, the R check (coins per ge stays ≤ R = 120) and the 12.4 verdicts. The 3.5 library
  is re-recorded with the presets plus `pace35x` cells between them (160 runs, the Phase 3 library's meta cells lv0/3/6/10/
  15/20/25/30; without them a player between two presets plays the lower one's runs), `CONC=3`:

```sh
CONC=3 node tools/bot/batch.js pace35  fresh35,early35 1,2,3,4 40 --ships vanguard,reaper,bastion
CONC=3 node tools/bot/batch.js pace35  mid35,late35    1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign
CONC=3 node tools/bot/batch.js pace35r mid35,late35    1,2     40 --ships vanguard,bastion --rungs 1,2,3,4
CONC=3 node tools/bot/batch.js pace35x lv3  1,2,3,4 40 --ships vanguard,reaper,bastion
CONC=3 node tools/bot/batch.js pace35x lv10 1,2,3,4 40 --ships vanguard,reaper,bastion --fleet vanguard,reaper --hp 1,1,0 --abil tempest:3
CONC=3 node tools/bot/batch.js pace35x lv20 1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign --fleet vanguard,reaper,bastion,specter --hp 2,2,1 --abil tempest:6,chrono:4
CONC=3 node tools/bot/batch.js pace35x lv30 1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign --fleet vanguard,reaper,bastion,specter,sovereign --hp 2,2,2 --abil meteor:9,tempest:9,chrono:7
node tools/bot/pacing.js            # --lib pace35,pace35r,pace35x by default (--lib pace35,pace35r: the spec's 96 runs; --lib pace,pacer: the Phase 3 library)
```

- `saves.js` (spec 13.1) migrates every fixture once (gems × 120 into coins, gem-bought ships credited, the backup key, the
  notice data) and checks the 2.2 notice as the player sees it on the first boot (title, lines, totals, "Got it" records it),
  then boots again and diffs (idempotency). `--failAt credits` injects a migration failure; the downgrade fixture is a 2.1 save
  played after 2.2 (`p35v: 1` with `gems: 25`): +3,000 coins, no notice.
- `tools/shot.js` adds the Phase 3.5 · A screens and the gem text check (no visible "gem" anywhere but the one-time notice).

### Phase 3.5 · B (per-run caps, late hands, the Build view)

Spec sections 7, 8 and 12-13. A run carries `slotCap` weapons and `pCap` passives: 4 + 4 plus the Hardpoints tiers (★ PURE
runs 4 + 4), the Reaper one weapon fewer. A passive is one slot however many stacks it holds. When the capped pool can't fill
a hand, **late cards** are dealt before the fillers (Repair Kit, Supply Cache, Windfall): **Overflow** (`ov.<stat>` in the run
log, a maxed passive again at half value) and **Ability Tune** (`at.<ability>`). `NOVA.p35b` has `caps()`, `passives()`,
`late()`, `forceLate()` (fills and maxes everything: the next hand is late), `handInfo(hand)` (the 8.1 view of a hand: real
decision, late and filler counts), `guide()` and `tables()`.

```sh
node tools/bot/soak.js --ship reaper --waves 40 --nofiller 35 --hp 0,1,0 --abil tempest:2   # the Reaper check (14.2): no filler before w35
node tools/bot/analyze.js p35 mid35 --late                                                   # 12.3 "Late hands": filler share, rec.ex, late cards
node tools/shot.js . shots landscape                                                         # 640x360: the whole suite
```

- Bot valuation (spec 12.1): an Overflow card scores half its stat card; Ability Tune scores 8 for a damage ability and 4 for
  Chrono Field and Midas Protocol. Since the 2026-12-20 follow-up (Tune also in regular hands from w31, spec 18.4) Tune scores
  55 for a damage ability, 41 for Chrono Field and 12 for Midas Protocol from wave 31, and keeps 8 / 4 before it ("Phase 3.5
  follow-ups" below). Late cards are never banished (the game refuses) and the bot doesn't lock them. A late hand
  that scores under 20 is rerolled and under 12 skipped, as any hand. Run files' `build` adds `pCap`, `of` and `tune`.
- `soak.js --nofiller W` (default 35) classifies every hand the card-0 pilot is dealt, with `NOVA.p35b.handInfo`: a real decision
  (2+ cards in 2+ categories), a hand with late cards, a hand with a filler, or a single-category regular hand (three stat
  cards, say: still a choice, not a real decision by the 8.1 metric). It fails if a hand dealt before wave W holds a filler and
  prints the counts before / after W, the first late hand, `rec.ex`, the caps, the passives held and the Overflow / Tune stacks.
  The Reaper check above uses `early35`'s Hardpoints and ability (the first preset that owns the Reaper); it passes on seeds
  1-16. Without any ability (Overflow only, 3 weapons + 4 passives) 3 of seeds 1-8 deal a filler from wave 29-34: two of the
  four passives were ones that can't overflow (Multishot, Precision) or Lethal Focus ran out (2 stacks), so fewer than three
  distinct late cards were left (a tuning note, not a check).
- `analyze.js --late` (spec 12.3 / 13.5), per profile and ship: clear rate, the caps, how often they are full at the end and
  the median level / wave the last free slot was taken, `rec.ex` (median; a run that never ran out counts as above any level),
  late cards dealt and taken per run, Overflow and Tune stacks, and the hands before wave 40 that hold a filler (a level-up's
  `t` mapped to its wave by the per-wave end times). Gates at `mid35`: filler hands ≤ 10% of the hands before w40 (also printed
  for the Reaper alone) and median `rec.ex` ≥ 38. A hand of Overflow cards only is one category (stat), so it is not a real
  decision in the 8.1 cadence metric; Overflow with Ability Tune is.
- `tools/shot.js` adds the B screens (`<mode>-p35b-01-levelup` … `-06-combos-more`): the level-up slot line with NEW PASSIVE and
  LAST SLOT tags, a late hand (Overflow and Ability Tune only), the pause strip, the Build view (two 440 px columns on desktop),
  the Combos tab and the Escape order (the view first, then resume). The `landscape` mode (640×360) runs the whole suite. The
  pause card must fit without scrolling in every mode (since 2.4 in `landscape` too). `saves.js` checks `NOVA.p35b.caps()` on every fixture.

### Phase 4 · A (purchases, the revive ad, the 2.3 migration)

Spec `docs/phase4-breadth-and-cadence.md` 4.1. Purchases go through `window.P4Billing` and the revive ad through
`window.P4Ads`; both are simulated (the store account lives in localStorage `nova_simstore_v1`). `NOVA.p4` has `ent()` (a
copy of the ledger `save.ent`), `catalog()`, `buy(sku)`, `restore()`, `revive()`, `simNext(outcome)` (the next simulated
`buy` answers `ok`, `cancelled`, `pending`, `unavailable` or `error`; `error` also fails the next `restore`), `simNextAd(why)`
(`unavailable`, `closed` or `error` for the next ad), `simRevoke(sku)` (the store refunds it), `simAccount()`, `pending()`,
`adShow(placement)`, `adMuted()`, `check()` (ledger shape, mirrors, `p4v`, the backup, nothing owned lost) and `__failAt`
(set on `window.NOVA.p4` before `game.js` runs: `'backup'`, `'grandfather'` or `'swap'`).

```sh
node tools/bot/billing.js                      # all groups (2-3 min, 3 pages at a time in one browser)
node tools/bot/billing.js --only outcomes      # or flows, restore, revoke, ads
node tools/bot/saves.js --only fail4           # the 2.3 failure injection alone (7 fixtures × 3 steps)
```

- `billing.js` groups: **outcomes** (each of the 5 simulated outcomes for each of the 4 SKUs on sale, in a fresh page: the
  `···` button, the exact toast, the ledger entry, the mirrors, the acknowledged store account; a pending purchase shows
  PENDING, is granted once 5 s later and not again at the next boot); **flows** (Ad-Free then the $0.99 upgrade = Supporter, an
  Ad-Free refund pauses it and a new Ad-Free Pass resumes it; a page killed between persist and `finish` and a purchase the
  game never saved are each granted once at the next boot; pending across a restart; Restore with nothing owned and with a
  failing store; purchases wait while the 2.3 update is unfinished; a stub provider loaded before `game.js` with its own
  price labels, toasts and a throwing / rejecting `buy`); **restore** (a cleared save on the same store account gets back
  ×2 Coins, Ad-Free, the upgrade and the pack, then the full Supporter Pack on another account; a store that no longer lists
  anything takes nothing away); **revoke** (each SKU switches off only its benefit, earned coins and paints stay, the notice
  and its Escape; two refunds queue two notices, also across a restart; `gf-*` entries never revoke); **ads** (a grep: the
  only placement is `revive`, no ad code touches coins, and no `fetch`, `XMLHttpRequest`, `sendBeacon` or external URL in
  the game files; the revive ad closed / unavailable / error / rewarded with game audio muted under it, once per run; Ad-Free
  and Supporter revive at once). Every page fails on a console error or a network request.
- `saves.js` checks the 2.3 migration on every fixture (`EXP4`: the `gf-*` entries and `ffBase`; coins unchanged; the
  pre-2.3 backup `nova_survivor_save_pre23_backup` equals the pre-boot raw string; the store account seeded; `check()`;
  boot 2 changes nothing), and `fail4` runs each fixture with each `__failAt`: the failed boot writes nothing of 2.3, the
  next boot migrates once, the one after changes nothing.
- `tools/shot.js` adds `<mode>-p4a-1-store-pending` … `-4-revive-ad`: a pending pack (PENDING, `···`), the Restore row and the
  disclaimer, the pack granted 5 s later, a refund notice, and the revive ad over the results.

**The transfer code (Part A2, spec 4.1.8).** `NOVA.p4.xferEncode(withRuns)` → a code (`xferEncode(withRuns, { save, runs })`
encodes a given save: tests only), `xferDecode(code)` → `{ ok, err?, text?, payload? }` (never writes), `xferImport(code,
{ dry: true })` → the summary or the error (E1-E5, E7) without writing; without `dry` it imports (`{ reload: false }`: the
test handle that leaves the reload to the harness), `xferUndo()`, `xferState()` (`nova_xfer_state`), `xferBundle()`
(`nova_xfer_backup_v1`). `__failAt: 'boot'` makes a boot with an import applying stop short of `p4BootDone`'s "done", as a
crash would.

```sh
node tools/bot/xfer.js                         # all groups (4-5 min, 3 pages at a time in one browser)
node tools/bot/xfer.js --only cross            # or round, mutate, self, boot, undo, ent, consent, ui
node tools/bot/xfer.js --only ui --file nova-survivor.html    # the single-file build imports a code over file://
node tools/bot/billing.js --only outcomes,restore --file nova-survivor.html   # and sells and restores (simulated)
```

- `xfer.js` groups: **round** (each `saves.js` fixture as stored and as booted, and a synthetic 20-hour save with 30 runs:
  encode → decode → deep-equal; the format is written a second time inside `xfer.js` from the spec, and each side reads the
  other's codes); **mutate** (1,000 single-character mutations and 200 truncations of the 20-hour code, each imported for
  real: only E2 / E4 / E5, none imports, the storage unchanged; crafted codes for E1-E5 and E3 with their exact texts; a code
  wrapped over lines still reads; E6 when any of the four writes throws, with nothing left written); **cross** (each fixture's
  code imported into a device holding each fixture: the boot after it equals booting that fixture in place, coins exact
  (the 2.2 credit for the 2.1 fixtures), the device's settings and ledger kept, the code's grandfathered entries and `ffBase`
  joined, the Starlight paints with the Supporter, `check()`, "Transfer complete"; the second boot changes nothing);
  **self** (E7 for a self-import, the "older" line, in the sheet too); **boot** (`__failAt: 'boot'`: the imported save never
  finishes a boot, the next boot puts the save, run log and both backups back byte-for-byte and shows E8; the boot after that
  is ordinary); **hostile** (codes with `<`, `>`, `"` or `__proto__` / `constructor` / `prototype` in any text or key, and one
  nested 60,000 deep: E5, nothing written; a save with markup in every place that prints stored text: no script runs);
  **undo** (the sheet's Undo text, then the device byte-for-byte, the used bundle gone); **keep** (a purchase, a refund, a Restore
  and a setting after the import survive its Undo, under the simulated and a stub store); **ent** (a code with a
  bought Supporter Pack and Fast Forward Pack and `gf-x2`, into a device with its own Ad-Free Pass: under the simulated store
  everything counts; under a stub provider (`id: 'stub'`) only the device's purchase and `gf-x2` count until that store's
  Restore confirms the same transactions); **consent** (4.2.1: no code holds the consent record, a crafted code that does changes
  nothing, and Undo puts the progress back but keeps the latest answer); **ui** (the Settings row and the sheet's texts, Copy code, Save as file (a download
  holding the code), the errors in the sheet, a wrapped code → the summary → Replace my progress → the reload → "Transfer
  complete", then Undo through the sheet, with real reloads; Open a file at 640×360 and from a paused run; the app's buttons).
- `tools/shot.js` adds `<mode>-p4x-1-settings-row` … `-4-error`: the Settings row, the Data & privacy sheet, the import summary
  and an error (E2), with the layout and gem checks (phone360, landscape and desktop are the spec's 360×640, 640×360 and
  1280×800).

**Analytics plumbing (Part A3, spec 4.2).** The build has no analytics provider (`P4_AN_PROVIDER` is `null`), so the prompt never
shows and nothing is queued, stored or sent. `NOVA.p4` has `track(name, props)` (validates one event against `P4_EVENTS`; never
queued), `anTap(true)` (keeps the last 100 valid events in memory, whatever the consent says), `anEvents()`, `anStats()` →
`{ sent, dropped, queued, why }` (`why` = the last drop) and `setProvider(name)` (the prompt path for tests; the sink stays a
no-op). `window.NOVA = { p4: { __anTap: true } }` before `game.js` taps from the first event, `app_open`.

```sh
node tools/bot/net.js                          # all groups (3-4 min, 3 pages at a time in one browser)
node tools/bot/net.js --only static,self,tour  # without the bot runs (1 min); or runs, sink
node tools/bot/net.js --only runs --seeds 3,7  # two of the 12 runs
node tools/bot/net.js --file nova-survivor.html   # the single-file build, which may load nothing but itself
```

- Three detectors watch every page of `net.js`, because none of them sees everything: Playwright's request log (also workers,
  popups and iframes); a proxy on 127.0.0.1 that is the browser's only way out and refuses everything, so nothing leaves this
  machine; and a watcher in the page for what the other two miss: `<link>` icons, `preconnect` and `dns-prefetch`, WebRTC.
- Its groups: **static** (follows `index.html` to every file it names: no external URL, no network API, no missing file,
  `P4_AN_PROVIDER` is `null`); **self** (26 kinds of request, made from the game's page to `.invalid` hosts, must all be caught);
  **tour** (every `.screen` must have been shown, with its buttons, tabs and switches pressed; a new screen fails until the tour
  opens it); **runs** (12 `mid35` runs, seeds 1-12, each with the menus, buy + restore, an export, a death and the revive ad,
  Collect and the import; every tapped event is checked again against its own copy of the 4.2.2 table, and the run's events
  against its run-log record); **sink** (`game.js` served with a provider patched in, the files untouched: events reach the sink
  only after the player's yes, at a run's end and when the app is hidden; at most 200 wait, in memory only; a batch the sink
  refuses is kept; switching off ends it; another provider asks again; with no provider a sink and a stored yes get nothing).
- **sink** also works on a build that has its provider: the name is patched, and a stub stands in for the provider's sink. So an
  SDK that starts before the player's yes fails here.
- A new event needs its row in `P4_EVENTS` and in `SCHEMA` in `net.js`, and something in the tour or a run that makes it (with all
  groups, a row no page made fails). A new screen needs its step in the tour.
- Headless Chromium starts 10-30 % of `file://` reloads with an empty localStorage (a page without any game code does it too; a
  headed browser and pages over http do not). `net.js` notices that and repeats the import.
- `saves.js --only consent` boots 12 stored shapes of `save.consent` twice each: anything that is not an answer to a named provider
  reads as unset.
- `tools/shot.js` adds `<mode>-p4n-1-prompt` … `-3-switch-off`: the prompt through `setProvider('Test')` on a new save (never at
  boot, in a run or on the results; shown after the first run; exact texts; two equal buttons; a tap at the moment it comes up is
  no answer), no answer three times, a stored yes and no, the Settings switch; and no prompt and no switch without a provider.

### Daily-challenge exit test

```sh
node tools/bot/dailies.js                  # plays 12 fresh bot runs (tag "dly"), then checks 30 days
node tools/bot/dailies.js --reuse          # reuse tools/bot/runs/dly-* from a previous call
node tools/bot/dailies.js --seeds 1,2,3,4,5,6 --days 30 --maxWave 90 --tag dly2
```

The script builds each profile's save records from its own runs: best wave, level, survival time, kills,
most waves played and the battle log. It also tests a brand-new save with no records, judged against the
fresh runs. It then mocks the clock for each day, lets the game generate that day's challenges, and checks
every target against what each run achieved. A day passes when at least half of the runs (the median run)
clear all three challenges in one run. The script also fails if targets change from day to day for the
same records, which would mean they compound. Since Phase 3.5 (spec 13.2) it also asserts that every generated challenge
keeps its ge reward (10-14) and pays coins (`NOVA.p35.coins(c.reward) > 0`): the `[PASS] rewards:` line prints the ge
band and the coin range at the current reference income. Exit code 0 means PASS.

### Knockback measurement

```sh
git archive HEAD~1 | (mkdir -p /tmp/old && tar -x -C /tmp/old)   # optional: an older build to compare
node tools/bot/knockback.js --old /tmp/old
```

The script applies one standard hit (Plasma Blaster, base Knockback stat) and one fully upgraded Scatter hit
to a motionless grunt. It runs at 30, 60 and 120 fps and at speed multipliers 0.33, 0.67, 1.0, 1.33 and 1.67,
then prints the displacement in pixels.

### Soak

```sh
node tools/bot/soak.js --waves 60
node tools/bot/soak.js --waves 40 --ship bastion --abil all --purity   # Phase 3.5: Meteor, Tempest, Singularity at Lv 10 equipped
```

Since Phase 3.5 `--ults` only unlocks abilities (they are never dealt as cards, so a soak no longer "takes one whenever
dealt"); `--abil all|k:L,…`, `--hp w,p,a`, `--fleet` and `--wpool` work as in `bot.js`. The summary lists each equipped
ability with its share of kills and checks the run-log v4 record (`abil` holds one entry per active slot).

## Phase 1a tuning

Measured on the merged Phase 1a build (92d5e27) with 12 seeds per profile (`node tools/bot/batch.js <tag>
fresh,mid,strong 1,2,...,12 50`, then `analyze.js <tag> --summary`). All runs are at 1.0x real time, extract
at the victory screen, and have 0 console errors. Times are game time, which equals real time at 1.0x
without card picks. "Phase 0" is commit e8d883b played by the same bot (it has no victory screen, so its row
measures reaching wave 40).

The change is three `TUNE` values: `bossHp` 2.2 → 5.5, `bossEase` 0.6 → 0.7 and `ultraHp` 1.0 → 1.7. Boss HP
rises x1.9 at wave 10, x2.3 at waves 20-30, x2.5 at 40 and later, and the wave-40 ultimate rises x4.2.
`bossHpK(w)` is still a pure function of the wave. Pattern damage, the victory reward (then +50% of run coins, plus
3 keys and 100 gems on the first clear) and `COIN_YIELD` are unchanged.

Review follow-up: the clear bonus is now +10% (the +50% lifted mid coins/min over the whole expedition from 489 to
742; +10% gives about 545). Endless (wave 41+) boss HP uses the Phase 0 curve x1.5 and ultimates x1.0 there, so
the retune applies to the expedition only. Sector-boss telegraphs are >= 1.0 s of game time, and `spdMul = 0`
now really stops a boss (it used to fall back to 1). Re-measured mid seeds 13-24: this build 75% clear, the
previous build 83%; seeds 1-12: 50% vs 67% (deaths in swarm waves 24-30, not boss fights).

| mid save (12 seeds) | Phase 0 | before (92d5e27) | after | target |
|---|---|---|---|---|
| median expedition length, min (all / cleared) | 12.1 to w40 | 12.6 / 12.6 | **14.5 / 15.5** | 12-16 |
| reach the wave-40 finale | 67% | 58% | **67%** | most |
| clear the finale | - | 58% | **67%** | - |
| boss fight median, s (w10 / w20 / w30) | 10 / 5 / 3 | 18 / 24 / 13 | **33 / 69 / 57** | ~30-90 |
| ultimate (wave 40) median, s | 13 | 18 | **81** | ~60-150 |
| coins per minute, waves 1-30 | 239 | 238 | **236** | 199 ±20% (Phase 0 econ table) |
| coins per expedition (all / cleared) | 6,057 | 10,144 / 10,638 | **11,522 / 12,401** | - |
| first level-up, s | 12.4 | 9.2 | 9.2 | - |

| fresh / strong (12 seeds each) | before | after | target |
|---|---|---|---|
| fresh: past wave 10 | 83% | **75%** | most |
| fresh: reach wave 40 | 8% | **0%** | rarely |
| fresh: wave-10 boss fight median, s | 38 | **59** | - |
| fresh: first level-up median, s | 13.0 | **13.0** | <= ~15 |
| strong: reach / clear wave 40 | 100% / 100% | **100% / 100%** | clear most |
| strong: expedition length, min | 12.1 | **13.0** | - |
| strong: boss fights w10 / w20 / w30 / ultimate, s | 5 / 6 / 4 / 7 | **6 / 12 / 17 / 34** | - |
| strong: coins per expedition | 18,845 | **20,039** | - |

Rounds: `bossHp` 5.5, `bossEase` 0.7 and `ultraHp` 2.0 gave a 117 s ultimate, and one of 8 mid runs stalled
past 240 s. `ultraHp` 1.7 was kept. `bossEase` 0.75 gave mid wave-10 and wave-30 fights below 30 s without
saving any fresh run. Spreads are wide: mid fights at wave 20 (Ion Warden) run 3-341 s, because the bot
weaves radial volleys poorly. Fresh deaths at wave 10 come from escorts and adds while the boss is alive
(2 of the 3 also died there before the change). Coins per minute is 1% below the same-bot Phase 0 figure.
It is 19% above the 199 in the Phase 0 econ table, which was measured with an older bot and other seeds.
The invulnerable 60-wave soak passes with 0 errors. Its weak auto-pick pilot needs about 3.4x more game time
for the bosses (22,096 s instead of 6,484 s).


## Phase 2 tuning

After merging Phase 2 (A: charges, caches, modules; B: forks, amplifiers) the merge added the pierce fix (spec 6.1:
a bullet hits each enemy once, so damage no longer depends on the frame rate) and damage attribution (spec 6.2:
`G.dmgBy` / `G.killBy`). The pierce fix removed most of the late-run damage, so only wave-pure `TUNE` constants were
retuned (spec section 10). All rows: 5 ships (vanguard, reaper, bastion, specter, sovereign), `--dt 0.0166667`.

| build | profile | n | past w10 | clear w40 | exp. length min (cleared) | boss w10 / w20 / w30 s | finale s |
|---|---|---|---|---|---|---|---|
| merged, no pierce fix (old TUNE) | mid | 20 | 100% | 40% | 14.6 | 22 / 33 / 34 | 98 |
| pierce fix, old TUNE | mid | 20 | 100% | 0% | - | 23 / 55 / 93 | 360 (stalled) |
| pierce fix, old TUNE | strong | 20 | 100% | 50% | 15.5 | 8 / 17 / 42 | 308 |
| pierce fix, new TUNE | mid (seeds 1-8) | 40 | 100% | 63% | 14.0 | 16 / 24 / 29 | 74 |
| pierce fix, new TUNE | fresh | 20 | 100% | 0% | - | 38 / - / - | - |
| pierce fix, new TUNE | strong | 20 | 100% | 100% | 12.8 | 3 / 7 / 14 | 37 |

New values: `hpEarly` 0.13 → 0.125, `hpLate` 0.058 → 0.01, `bossHp` 5.5 → 3.0, `ultraHp` 1.7 → 1.1, plus
`hpEndless` 0.048 from `hpEndFrom` 40, which puts the old ~6%/wave toughness growth back past the finale so Endless
still escalates. Phase 1a targets met: mid clears 55-75%, fresh past w10 ≥ 70%, strong clears ≥ 90%, expedition
12-16 min. Exit test 8.2b (Nova Pulse and Aegis Orbs at ≥ 0.6× the top gun's kill share when owned) still fails:
11-13% against a 24% bar (40 mid runs). That is weapon balance, outside a wave-constant retune.

### Phase 2 exit-test tuning (weapon / fork / amplifier numbers)

The merge left exit test 8.2b failing (Nova Pulse and Aegis Orbs far below 0.6x the top gun's share when owned).
This pass changed only fork, amplifier and weapon numbers, no `TUNE` constant, no charge source and no cache odds.
Every row: real game, 1.0x, `--dt 0.0166667` (now the default), 5 ships per seed, 0 console errors, maxWave 40.
"Before" is b1314e4 (seeds 1-8). "After" mid is seeds 1-16 (n=80); fresh and strong are seeds 1-8 (n=40 each).

Changes (in `game.js`): Homing Swarm damage 18 -> 14. Aegis Orbs ring 0.5 -> 0.6 of the firing range. Pulse
Capacitor / Orb Lattice +8% -> +12% damage per stack, plus +6% radius per stack. Overpressure +25% / +45% ->
+35% radius / +60% damage. Sunder Pulse gains 20% faster pulses. Bulwark Ring orb damage x1.25 -> x1.5. Twin
Orbit orb damage x0.72 -> x0.9. Chain Arc arcs deal 70% -> 60%.

| mid (exit-test sweep) | before (n=40) | after (n=80) | target |
|---|---|---|---|
| 8.1 runs reaching w40 with max gap <= 90 s | 29/29 | 66/67 (99%) | >= 80% |
| 8.1 max gap, median / worst run, s | 53 / 90 | 49-55 / 102 | ~90 |
| 8.1 median gap, s | 14.3 | 14.2 | <= 45 |
| decisions per run / caches per run (median) | 51 / 6 | 51 / 6 | - |
| 8.2a top pooled kill share | missile 32% | laser 25%, missile 24% | <= 40% |
| share when owned: blaster / missile (bar = 0.6x max) | 24% / 43% (bar 26%) | 20-25% / 29% (bar 17-18%) | - |
| 8.2b share when owned: nova / orbit / laser | 15% / 15% / 36% | 20-21% / 21-22% / 33% | >= bar |
| 8.4 runs with >= 1 Banish / Lock | 100% / 100% | 100% / 98% | >= 90% |
| Banish / Lock / charge rerolls per run (mean) | 3.3 / 3.0 / 0.1 | 3.5 / 3.3 / 0.15 | - |
| runs with >= 1 Skip / coin reroll | 0% / 0% | 0% / 0% | info |
| reach / clear the w40 finale | 73% / 63% | 84% / 72.5% | most / 55-75% |
| expedition length, min (all / cleared) | 13.9 / 14.3 | 14.2 / 14.3 | 12-16 |
| boss fights w10 / w20 / w30, finale, s | 15 / 28 / 35, 91 | 14 / 24 / 33, 82 | - |
| coins/min over the expedition (median per run) | 612 | 618-631 | Phase 1a 545 +-15% |
| coins/min, cleared runs pooled | 661 | 660-698 | - |

| fresh / strong (n=40 each) | before | after |
|---|---|---|
| fresh: past w10 / reach w40 | 90% / 0% | 90% / 0% |
| fresh: median run length, min | 5.3 | 5.2 |
| strong: clear w40 / length, min | 100% / 12.7 | 100% / 12.6 |
| strong: top pooled kill share | laser 40% | laser 37% |
| strong: nova / orbit share when owned (bar) | 9% / 6% (26%) | 18% / 15% (21%) |

Rounds: (1) the interrupted attempt's patch (Swarm 15, amplifiers +12% and radius, stronger Overpressure /
Bulwark / Twin / Sunder at 25% faster) plus Chain Arc 60%: mid clear rose to 75% and orbit missed the bar (19% vs
20%). (2) Swarm 14, Sunder 20% faster, orb ring 0.6x: every mid gate passes on both seed halves. (3) Rail Beam
damage 34 -> 31 did not lower the clear rate (71% over 80 runs) and pushed Nova to the bar exactly (20% vs 20%),
so it was reverted; the shipped numbers are round 2.

Coins: Phase 1a's 545/min was measured at 1/180 s. The Phase 1a build (e6baaf1) on this bot at 1/60 s clears
only 28% of mid runs and earns 296/min (620/min in cleared runs), so the whole-run median mostly tracks the clear
rate. Per cleared run Phase 2 earns within ~10% of Phase 1a at the same step; the whole-run median sits at +13-16%
of the 545 reference. The bot never skips (its rule is "best offer < 12") and almost never rerolls, so the Skip
and reroll costs need human run logs. Strong saves still miss 8.2b (not gated: the spec gates the mid sweep).

## Phase 3 tuning (Builder A: ship rules and the Threat ladder)

Measured on the Phase 3 A build (spec `docs/phase3-options-over-numbers.md`, section 9) with the bot at 1.0x,
`--dt 0.0166667`, maxWave 40 and the 16 Phase 2 modules (B's `--pool` option does not exist yet, so every run uses
the Phase 2 pool). Every run below logged 0 console errors.

```sh
node tools/bot/batch.js p3s mid 1,2,...,16 40 --ships vanguard,reaper,bastion,specter,sovereign
node tools/bot/batch.js p3s strong,fresh 1,2,...,8 40 --ships vanguard,reaper,bastion,specter,sovereign
node tools/bot/analyze.js p3s mid,strong,fresh --summary --p3
```

### 9.1 Ship balance at rung 0

| mid (n = 16 per ship) | clear | expedition min | coins/min (expedition) | coins per clear | finale s | band |
|---|---|---|---|---|---|---|
| Vanguard (Quartermaster) | 81% | 14.0 | 625 | 9,212 | 81 | 65-95% |
| Reaper (One Gun Short) | **100%** | 13.3 | 628 | 8,359 | 43 | 65-95% |
| Bastion (Bulwark Core) | 94% | 14.5 | 614 | 9,108 | 91 | 65-95% |
| Specter (Keen Edge) | 81% | 13.3 | 625 | 8,547 | 69 | 65-95% |
| Sovereign (Decree) | 81% | 13.8 | 619 | 8,775 | 65 | 65-95% |
| **all 80** | **88%** (band 75-90%) | **13.7** (12-16) | **625** (563-689) | **8,744** (8,100-10,350) | | |

- Spread best − worst 19 pp (band ≤ 25 pp). Gem ships 81% / 81% against the best coin ship 100% (≤ +5 pp): pass.
- Strong (n = 8 per ship): 100% for every ship (band ≥ 90%). Fresh past w10 (n = 8): Vanguard 88%, Reaper 75%,
  Bastion / Specter / Sovereign 100%, pooled 93% (bands ≥ 60% each, ≥ 75% pooled).
- **Reaper** is the one ship out of band. Its 1.3 knob was applied (`mods.dmg` 0.10 → 0.05) and re-run on seeds
  17-32: 16/16. A further step to 0.00 (seeds 33-48) was also 16/16, so the knob was left at the spec's 0.05. The run
  log explains it: the median Reaper run never drops below 85% HP (Vanguard 22%, Bastion 68%), because One Gun Short
  doubles Reinforce and Nanobots as well as the damage cards. This is an open item for the tuner: the next lever is the
  rule, not a stat (for example, double only non-defensive stat cards, or `hp` −0.20 → −0.30).
- Phase 2 baseline for comparison: mid 85% clear (Bastion 100%, Specter 75%).

### 9.3 Economy at rung 0

Mid coins/min over the expedition 625 (Phase 2: 626) and coins per cleared run 8,744 (Phase 2: 9,224): both in band.
Fresh (5 ships × 8 seeds) against the Phase 2 build (07e158e content, same seeds): 17 vs 16 coins/min over the run
(+6%, band ±15%), 88 vs 88 coins per run, 93% vs 93% past w10.

### 9.2 Rung curve

```sh
node tools/bot/batch.js p3r mid 1,2,3,4,5,6 40 --ships vanguard,reaper,bastion,specter,sovereign --rungs 1,2,3,4
node tools/bot/batch.js p3r strong 1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign --rungs 2,4,6,8,10
```

| profile | r0 | r1 | r2 | r3 | r4 | r6 | r8 | r10 |
|---|---|---|---|---|---|---|---|---|
| mid clear (n = 80 / 30 each) | 88% | **83%** (60-90) | **47%** (35-75) | **23%** (15-60) | **20%** (10-40) | – | – | – |
| strong clear (n = 40 / 20 each) | 100% | – | **100%** (≥ 85) | – | **100%** (≥ 70) | **95%** (50-95) | **70%** (40-90) | **25%** (5-40) |
| coins/min over the expedition (median per run) | 625 / 1,146 | 728 | 560 / 1,654 | 321 | 299 / 2,153 | 3,002 | 3,646 | 1,853 |

- Every band holds and every step is monotonic, so `LADDER.hpStep` stays at 1.14 (strong r8 sits mid-band at 70%;
  the 1.12 retune is not needed).
- Rung pays: mid coins/min at r1 is 1.16× r0 (band 1.00-1.35×).
- Strong r10 clears 5/20 (Reaper 4/4, Specter 1/4, Vanguard, Bastion and Sovereign 0/4). The twin finale's median is
  70 s (band ≤ 240 s). One of the 6 r10 runs that reached w40 stalled (strong s3 Vanguard, Colossus + Overlord, at the
  480 s cap with full HP, so DPS-limited, not lethal). That is 17% against the ≤ 10% band, on too small a sample to
  retune; the knob is `LADDER.twinHpK` 0.6 → 0.5.
- Strong r8 clears by ship: Vanguard 4/4, Reaper 3/4, Sovereign 3/4, Bastion 2/4, Specter 2/4. Reaper is the strongest
  ship on every rung measured (see 9.1).

### 9.5 No Phase 2 regressions (rung 0)

| check | value | band |
|---|---|---|
| 8.1 max gap ≤ 90 s (runs reaching w40) / median gap | 71/71 / 14.2 s | ≥ 80% / ≤ 45 s |
| 8.2a top pooled kill share | missile 29% | ≤ 40% |
| 8.2b nova / orbit / laser share when owned (bar 0.6 × missile 35% = 21%) | **20%** / 23% / 28% | ≥ bar |
| 8.4 runs with ≥ 1 Banish / Lock | 100% / 100% | ≥ 90% |
| `soak.js --waves 60` and `--waves 60 --rung 10`, with `--purity` | PASS / PASS (twin finale cleared, 5 surge waves) | 0 errors, v3 record |
| `soak.js --waves 30 --ship S --purity`, every ship | 5 / 5 PASS | 0 errors |
| `dpsbench.js` | PASS | frame-rate gap ≤ 8% |
| `knockback.js --old <07e158e>` | identical in all 15 cases | ±1 px |
| `saves.js` (new, Phase 2 mid, Phase 1a, v1, Sovereign owner) | 5 / 5 PASS | idempotent, nothing earned changes |
| `dailies.js` | PASS, 30 days × 4 saves | 30 / 30 |
| `tools/shot.js` phone, phone360, desktop (Phase 3 screens + layout checks) | 0 errors, every check passes | 9.7 |

8.2b misses by 1 pp. Nova's share is unchanged from Phase 2 (20-21%), but the bar rose: missile share when owned is
44% in Specter runs (Keen Edge) and 39% in Reaper runs (doubled Multishot), against 29-33% elsewhere (Phase 2: 29%).
This is a ship-rule interaction with a Phase 2 weapon gate, left to the tuner (Phase 2 weapon numbers are outside the
Phase 3 A knobs).

## Phase 3 tuning (Builder B: Board, unlock gating, coin-shop options)

Measured on the Phase 3 B build with the bot at 1.0x, `--dt 0.0166667`, maxWave 40. Every run below logged 0 console
errors. Spec prices are unchanged (Rack 2,600 / 5,000 / 8,000 / 13,000, variants 5,000, paints 3,000).

### 9.4 Unlock pacing (`pacing.js`, 10 simulated new players, library of 160 real runs)

```sh
node tools/bot/pacing.js --lib pace,pacer --players 10 --hours 20
```

| check (median of 10 players) | value | band | verdict |
|---|---|---|---|
| counted unlocks at 20 h | **49** (49-50) | 34-46 | FAIL |
| first unlock | 7 min | ≤ 30 min | PASS |
| unlocks in the first hour | 6 | ≥ 2 | PASS |
| median gap between unlocks | 16 min | ≤ 40 min | PASS |
| longest gap within 20 h (incl. the stretch after the last unlock) | **410 min** (279-493) | ≤ 150 min | FAIL |
| Board feats done at 20 h | 19 / 22 | 12-19 | PASS |
| kinds reached by 20 h | 7 / 7 | all | PASS |

- **Time to the 40th unlock: 7.2 h** (6.6-8.3). The last reachable unlock lands at ~13 h; the longest gap *between* two
  unlocks is 88 min, so the FAIL is the empty tail after ~13 h, not a mid-game drought.
- Cumulative unlocks (median): 1 h 6 · 2 h 11 · 3 h 21 · 5 h 31 · 7 h 40 · 10 h 45 · 13 h 49 · 20 h 49. By kind at 20 h:
  modules 9, cards 2, mutators 5, paints 7 (3 Board + 4 ladder), ships 3, ultimates 6, Rack 4, variants 6, shop paints 4,
  skip tiers 3. Not reached in 20 h: Sovereign (1,500 gems), the 7th ultimate, Threat 10 paints, Ghost Protocol /
  Divine Right, the 3rd trade-off card some players.
- Cause: mean meta reaches lv 20 at 5 h and lv 29 at 10 h; income at that level (50-100k coins/h) outgrows flat option
  prices, so all 17 coin options are bought by ~9.5 h. The Board's Recruit and Pilot tiers complete within ~2-5 h.
- What-ifs for the tuner (9.4 allows Board data and option prices only; `--tierNeed 4` changes nothing because the
  first run already completes 4 Recruit feats):

| what-if | 40th unlock | count at 20 h | longest gap | 9.4 |
|---|---|---|---|---|
| spec prices | 7.2 h | 49 | 410 min | FAIL (2) |
| variants 15k, paints 9k, Rack ×2 | 10.8 h | 49 | 262 min | FAIL (2) |
| options share 15% (spec prices) | 9.2 h | 49 | 420 min | FAIL (2) |
| **variants 40k, paints 20k, Rack ×3 (7.8k / 15k / 24k / 39k)** | 11.6 h | 45 | 142 min | **PASS** |

### 9.5 No regressions after B, and B's content checks

| check | value | band |
|---|---|---|
| mid r0, `--pool p2` (the Phase 2 baseline pool), 5 ships × 8 seeds | 88% clear, 616 coins/min, 8,672 per clear; identical runs to A's build on the same seeds for Vanguard, Bastion, Specter, Sovereign (A's own files: 90% / 623 on seeds 1-8, 88% / 625 on n = 80); Reaper differs (Twin Core now removes one of its 5 slots) | ± a few pp |
| new content: `--pool all` mid r0, 5 ships × 8 seeds | 95% clear (+7 pp), 633 coins/min, top kill share missile 25%, all Phase 2 8.1 / 8.2 / 8.4 rows PASS | −5 / +10 pp; ≤ 40% |
| mutators, mid r0 `--pool all`, 5 ships × 4 seeds: Horde / Glass Hull / Elite Hunt / Big Game / Wild Draft | clear 95 / 80 / 85 / **35** / 80%; coins/min 1,056 / 684 / 1,405 / 186 / 625; 0 errors; max alive 202 / 132 / 191 / 202 / 137 | −40 / +10 pp of 95%; alive cap ≤ 200 |
| `soak.js --waves 30 --purity`; `--mutator horde --pool all`; `--mutator wilddraft --pool all --purity`; `--mutator biggame --pool all --ship bastion` | 4 / 4 PASS (v3 records, purity probes pass, hand 4 under Wild Draft) | 0 errors |
| variants smoke (all 7 ultimates at L3, variants on vs off, 40 s at w12) | 0 errors; Haste Field active 19 s; Insight Rush pays XP instead of gold | — |
| `dailies.js` / `dpsbench.js` | PASS / PASS | — |

- **Big Game** misses the band (35% vs 95%): 40% fewer kills also means 40% less XP, so pilots arrive at w20 three
  levels low and die at w25-28. What-if `xpK: 1.6` (each kill pays 60% more XP as well as coins): 60%, in band.
- **Horde and Elite Hunt are coin farms**: Horde pays +67% coins/min (60% more kills, each with its coin drop) at 95% clear;
  Elite Hunt +122%. What-ifs: Horde `coinPerKillK: 0.625` → +9% coins/min (the intended +10%), 100% clear; Elite Hunt
  `eliteCoinK: 1.5` → still +64% (needs ≤ 1). Mutator runs never advance the ladder, but these would still be the best
  farming runs in the game.
- The max-alive figure is the same 200-203 with and without mutators (splitter children and escorts spawn past the cap).

### 9.6 Saves (`saves.js`)

7 / 7 PASS: new (only the 11 starter modules, nothing done), Phase 2 mid (all 16 Phase 2 modules, the 5 gated ones logged
with src `grandfather`; 9 history feats done, none claimed), Phase 1a, v1, Sovereign owner, **veteran** (Threat 10 ladder,
all ultimates, run-log history: 13 feats done, Ember + Apex paints granted from existing clears, nothing earned changes),
and B's actions (claim duplicate +1 key and no log entry; respec refunds exactly Σ prices at lv 30 = 397,660, free first,
then fee ceil(10%) = 39,766; Rack 2,600 → 5,000 → 8,000 → 13,000; refunds do not touch `lifeStats.coins`). Both boots are
identical (idempotent).

### 9.7 UI (`tools/shot.js` phone360, phone, desktop)

0 errors and every layout check passes in all three modes, including B's screens `p3b-1-board` … `p3b-8-hangar-paints`:
Missions → Board (4 tabs fit 360 px; locked tiers dimmed with their open condition; two feat columns on desktop),
Upgrades (respec at the right end of the quantity row, armed text `Tap again: refund 16,226 (fee 0)`, Charge Rack,
special-weapon variants with the Standard / Variant toggle), and the Hangar paint rows (5 swatches of 32 px per owned
ship, the equipped paint baked into the ship sprite).

## Phase 3 tuning (tuner: every exit test in its band)

Game numbers final at c9223bf (later commits touch only docs). The rung-0 and ladder sweeps ran at be4fbd3, which differs only in
two mutator coin bonuses and the option prices, neither of which those runs touch. Bot at 1.0×, `--dt 0.0166667`, maxWave 40,
0 console errors in every run. "Before" is the builders' build (ce11457) and their numbers above, unless a row says otherwise.

```sh
node tools/bot/batch.js c1s mid 1,2,...,16 40 --ships vanguard,reaper,bastion,specter,sovereign     # 9.1, 9.3, 9.5 (--p2)
node tools/bot/batch.js c1s strong,fresh 1,2,...,8 40 --ships vanguard,reaper,bastion,specter,sovereign
node tools/bot/batch.js c1r mid 1,2,3,4,5,6 40 --ships ... --rungs 1,2,3,4                            # 9.2
node tools/bot/batch.js c1r strong 1,2,3,4 40 --ships ... --rungs 2,4,6,8,10                          # + r10 on seeds 5-12
node tools/bot/batch.js c1m-<mutator> mid 1,2,3,4 40 --ships ... --pool all --mutator <mutator>        # none / horde: seeds 1-8
node tools/bot/pacing.js --lib cpace,cpacer --players 10 --hours 20                                    # library rebuilt on this build
```

### What changed

| # | issue | change | before | after |
|---|---|---|---|---|
| 1 | Reaper above the 9.1 band | One Gun Short: **weapon amplifiers (Pulse Capacitor, Orb Lattice, Rail Coil), Reinforce and Nanobots count once** (`SHIP_RULES.reaper.statOnce`); every other stat card still counts double. Rule text and ship description say so. | mid r0 clear 100% (16/16 at A's build, 8/8 at ce11457) | **81%** (13/16) |
| 2 | 8.2b: Nova Pulse 1 pp under the kill-share bar | Homing Swarm damage 14 → **13** | Nova 20% vs bar 21% (n=80; 18% vs 20% at ce11457, n=40) | **21% vs 19%** (n=80) |
| 3 | one twin finale stalled (1/6) | none: `twinHpK` stays 0.6 after a 3× bigger sample | 1/6 finale stalls, median 70 s | **0/19** finale stalls, median **115 s** (60 r10 runs) |
| 4 | 9.4 pacing fails 2 of 7 checks | variants 5,000 → **40,000**; shop paints 3,000 → **50,000**; Rack ×2 → **5,200 / 10,000 / 16,000 / 26,000** | 49 unlocks at 20 h, longest gap 412 min (spec prices on the new library) | **45**, longest gap **121 min**: PASS 7/7 |
| 5 | Big Game −60 pp | `xpK: 1.6` (each kill pays 60% more XP as well as coins) | 35% vs 95% | **60% vs 85%** (−25 pp) |
| 6 | Horde and Elite Hunt are coin farms | Horde `coinPerKillK: 0.625`; Elite Hunt `eliteCoinK` 3 → **1/3** (elites drop a single coin); Elite Hunt and Big Game get the +10% coin bonus (`coin: 0.10`) like Horde and Glass Hull | Horde +67%, Elite Hunt +122%, Big Game −71% coins/min | Horde **+10%**, Elite Hunt **+9%**, Big Game **+6%** |

Tool fixes: `analyze.js` counts 9.2 stalls among the r10 runs that reach w40 (a w20 boss stall never reaches the finale; it
prints those separately); `saves.js` and `shot.js` fund the Rack and a variant from the game's price table instead of fixed
coin amounts.

**Reaper rounds** (mid r0, Reaper only, seeds 1-16 unless noted; every what-if is on top of the checkpoint). With Reinforce and
Nanobots single, the median Reaper run still took only 0.16 max HP of damage over the whole expedition (Vanguard 0.74) and its
lowest point had a median of 87% HP. Healing was not what kept it alive: doubled amplifiers (+24% weapon damage per pick plus
double the pulse radius / ring radius / beam width, and an extra Orb Lattice orb with each of the first two picks) cleared the
screen before anything reached it, so hull and damage cuts could not bite.

| what-if | clears | median min HP |
|---|---|---|
| Reinforce and Nanobots once (the checkpoint 923cb2e) | 16/16 | 0.87 |
| + damage bonus −10% (`mods.dmg` −0.10) | 16/16 | 0.80 |
| + damage bonus −20% | 16/16 | 0.78 |
| + Multishot once | 16/16 | 0.76 |
| **+ weapon amplifiers once** (shipped) | **15/16; 14/16 on seeds 17-32** | 0.69 |

**Pacing rounds** (10 simulated players, 20 h). On B's library (pace / pacer) variants 40k + paints 20k passed on the edge
(46 unlocks, 149 min), and variants 30k + paints 40k + Rack ×1.5 passed with 45 / 133 min. The rebuilt library (this build:
the weaker Reaper and Swarm, 160 runs) pays more per hour (meta lv 35.5 at 20 h), so that set gave 47 (FAIL); the shipped set
gives 45 (range 45-46 over the 10 players) and 121 min (101-161).

### Re-confirmation (final build)

**9.1 ship balance at rung 0** (mid n = 16 per ship; strong and fresh n = 8 per ship):

| ship | mid clear before (A) | mid clear after | mid min (all) | coins/min | coins per clear | finale s | strong clear | fresh past w10 |
|---|---|---|---|---|---|---|---|---|
| Vanguard | 81% | **75%** | 14.2 | 606 | 9,137 | 82 | 100% | 75% |
| Reaper | 100% | **81%** | 13.7 | 618 | 8,723 | 53 | 100% | 75% |
| Bastion | 94% | **88%** | 14.1 | 626 | 9,075 | 70 | 100% | 100% |
| Specter | 81% | **75%** | 13.8 | 614 | 8,693 | 69 | 100% | 75% |
| Sovereign | 81% | **88%** | 14.2 | 625 | 8,940 | 74 | 100% | 100% |
| **all** | 88% | **81%** (75-90) | **14.0** (12-16) | **618** (563-689) | **9,036** (8,100-10,350) | 70 | 100% (≥ 90 each) | **85%** (≥ 75 pooled, ≥ 60 each) |

Spread best − worst 13 pp (≤ 25). Gem ships: Specter 75%, Sovereign 88% against the best coin ship (Bastion 88%) + 5 pp: pass.
Fresh coins/min 16 (Phase 2 build on the same seeds: 16).

**9.2 rung curve** (mid n = 30 per rung, strong n = 20, strong r10 n = 60):

| profile | r0 | r1 | r2 | r3 | r4 | r6 | r8 | r10 |
|---|---|---|---|---|---|---|---|---|
| mid clear before (A) | 88% | 83% | 47% | 23% | 20% | – | – | – |
| mid clear after | 81% | **73%** (60-90) | **53%** (35-75) | **23%** (15-60) | **13%** (10-40) | – | – | – |
| strong clear before (A) | 100% | – | 100% | – | 100% | 95% | 70% | 25% |
| strong clear after | 100% | – | **100%** (≥ 85) | – | **100%** (≥ 70) | **95%** (50-95) | **75%** (40-90) | **30%** (5-40) |

Every step is monotonic. Rung pays: mid coins/min r1 / r0 = 730 / 618 = **1.18×** (1.00-1.35). Strong r10 clears by ship:
Bastion 4/12, Reaper 6/12, Specter 3/12, Vanguard 3/12, Sovereign 2/12 (before: only Reaper and Specter cleared). Twin finale:
median 115 s, longest 442 s, 0 stalls in 19 arrivals; two r10 runs (Vanguard s7, Reaper s9)
stalled at the w20 Ion Warden instead (480 s cap, 3% of r10 runs; they count as non-clears).

**9.5 Phase 2 gates** (`analyze.js c1s mid --p2`, n = 80):

| check | before (A, n = 80) | after | band |
|---|---|---|---|
| 8.1 runs reaching w40 with max gap ≤ 90 s / median gap | 71/71 / 14.2 s | **66/66** / 14.3 s | ≥ 80% / ≤ 45 s |
| 8.2a top pooled kill share | missile 29% | **missile 26%** | ≤ 40% |
| 8.2b nova / orbit / laser share when owned | 20% / 23% / 28% (bar 21%) | **21% / 22% / 30% (bar 19%)** | ≥ 0.6 × max(blaster, missile) |
| missile share when owned (Specter / Reaper / others) | 44% / 39% / 29-33% | 35% / 34% / 25-33% | – |
| 8.4 runs with ≥ 1 Banish / Lock | 100% / 100% | **100% / 100%** | ≥ 90% |

**9.5 content and mutators** (mid r0, `--pool all`, 5 ships × 4 seeds; none and Horde × 8 seeds):

| mutator | clear before (B) | clear after | coins/min before (B) | coins/min after | vs none | band |
|---|---|---|---|---|---|---|
| none | 95% | 88% | 633 | 623 | – | – |
| Horde | 95% | 98% | 1,056 (+67%) | 687 | **+10%** | −40 / +10 pp |
| Glass Hull | 80% | 90% | 684 (+8%) | 769 | +25%* | |
| Elite Hunt | 85% | 85% | 1,405 (+122%) | 674 | **+9%** | |
| Big Game | 35% | **60%** | 186 | 657 | **+6%** | |
| Wild Draft | 80% | 85% | 625 | 615 | 0% | |

\* Glass Hull itself pays +10%: under it the bot took Bounty Uplink in 12 of 20 runs (2 of 20 without a mutator), which drops 10%
more coin value. 0 errors in every run; the highest alive count is 203 under Horde and 202 without a mutator (splitter
children and escorts spawn past the cap, as B noted).

**9.4 pacing** (`pacing.js --lib cpace,cpacer`): 45 unlocks at 20 h (34-46), first unlock 7.3 min, 6 in the first hour, median
gap 15.7 min, longest gap 121 min (≤ 150), Board feats 19/22, 7/7 kinds: **PASS**. Cumulative: 1 h 6 · 2 h 8 · 5 h 28 · 10 h 35 ·
13 h 40 · 15 h 42 · 20 h 45. The Rack is complete at 8.9 h and the first variant arrives at 11.1 h; 6 variants by 20 h, shop paints
after 20 h (the model buys the cheapest option first). For a mid save (≈ 626 coins/min) the whole Rack is 91 minutes of income, a
variant 64 minutes and a paint 80 minutes. This is a model: the 20-hour exit test stays open until 5 or more playtester
`unlockLog` exports exist.

**Other checks:** `soak.js --waves 40 --ship S --purity` for all 5 ships, `--waves 60 --rung 10 --purity` and `--waves 30
--mutator horde|elitehunt|biggame --pool all --purity`: PASS, 0 errors. `saves.js`: 7/7 PASS. `dpsbench.js`: PASS (Swarm L7 +MS5
+OC5 3,313 crowd / 832 single at 1/60 s). `dailies.js`: PASS, 30 days × 4 saves. `tools/shot.js` phone360 / phone / desktop:
0 errors, every layout check passes (Upgrades shows the 40,000 variant buttons, the Hangar the longer Reaper rule line).

**Open:** Horde clears 98% against 88% (+10 pp, the band's edge; it is easier for the bot, not harder); if playtesters agree, the
next lever is its `hpK` 0.72 → 0.8. Glass Hull's coin rate depends on module picks (see above). The 20-hour unlock count is a
model until playtester logs exist. (Horde: retuned after the review, see the next section.)

## Phase 3 review fixes

A code review and a UX review of the tuned build (70e7959) found 4 major and 18 minor issues; all are fixed (37e9f5d majors,
5456bf7 + a599024 minors, then the Horde retune below). Bot at 1.0×, `--dt 0.0166667`, maxWave 40, `--pool all`, the 5 ships on
every seed, 0 console errors in every run. "Before" is a pristine copy of 70e7959 on the same seeds. Runs without a mutator are
identical on both builds, run for run (same clears, coins and levels), so one no-mutator arm serves every comparison.
Coins/min is the median over runs (as `analyze.js --p3`); "vs none" pairs runs by seed and ship: the clear difference in pp,
and the ratio of mean coins/min. At Threat 10 the medians are bimodal (a clear pays about 70,000), so the paired mean is the
steadier coins/min figure there.

```sh
SH=vanguard,reaper,bastion,specter,sovereign
node tools/bot/batch.js rv-none mid    1,2,3,4,5,6,7,8 40 --ships $SH --pool all                  # + --mutator horde
node tools/bot/batch.js rv-r10  strong 1,2,...,16      40 --ships $SH --rungs 10 --pool all       # + --mutator horde
node tools/bot/batch.js rv-<m>  mid    1,2             40 --ships $SH --pool all --mutator elitehunt|biggame|glass
node tools/bot/batch.js rv-mx   mid    101,102,103     40 --ships $SH --pool all --ults goldrush  # + --mutator horde
```

### Midas Protocol × Horde (major 1)

The gold rush paid a flat bonus per kill with no per-kill coin factor, so Horde's 1.6× kills paid 1.6× the rush. It now pays
× `LPk().coinPerKillK`, like every per-kill coin. An audit of every coin source (a source whose count scales with kills takes
`coinPerKillK`, one that scales with elites `eliteCoinK`, fixed-count sources such as bosses, waves, caches and level-ups
neither) found no other gap. Mid r0, `--ults goldrush` (the pilot owns Midas Protocol), seeds 101-103, n = 15 per arm:

| build | none: clear / coins/min | Horde: clear / coins/min | Horde vs none |
|---|---|---|---|
| before (70e7959) | 73% / 1,330 | 93% / 2,303 | +20 pp / +84% |
| Midas fix only (Horde as before) | 73% / 1,330 | 93% / 1,794 | +20 pp / +39% |
| Midas fix + Horde XP ×0.625 (retune iteration 1) | 73% / 1,330 | 80% / 1,462 | +7 pp / +3% |
| **shipped** (Midas fix + the Horde retune) | 73% / 1,330 | **53% / 940** | **−20 pp / −10%** |

The fix alone halves the gap; the rest was Horde being easier (next section). With the shipped Horde a Midas pilot clears less
and earns less per minute under Horde than without it (n = 15, so ±18 pp): no longer a coin farm.

### Cryo Nova and Permafrost against bosses (major 2)

`freezeEnemy(e, dur)`: a boss (sector bosses and ultimates, twins included) freezes for `BOSS_FREEZE.k` = 30% of the duration
and is then immune for `BOSS_FREEZE.immune` = 2 s after thawing. Cryo Nova Lv5 cast at a boss for 60 s with the pilot hovering
150 px away; share of the time frozen and boss bullets fired (480 without Cryo at the finale):

| scene | Cryo Nova: frozen / bullets | Permafrost: frozen / bullets |
|---|---|---|
| finale Warden, before | 72% / 140 | **100% / 0** |
| finale Warden, after | **22% / 380** | **38% / 300** |
| Threat 10 twins (Warden + Colossus), before | 72% + 49% / 120 | 100% + 68% / 0 |
| Threat 10 twins, after | 22% + 12% / 360 | 38% + 20% / 280 |
| w20 sector bosses (169 bullets without), before | 72% + 55% / 78 | 100% + 68% / 51 |
| w20 sector bosses, after | 22% + 18% / 143 | 38% + 29% / 117 |

Targets: Permafrost ≤ 40% frozen with at least half the bullets, Cryo ≤ 30%: pass. Both texts now say "Bosses resist".

### Horde retune

Before the review Horde paid +10% coins as a hard mutator but was easier than no mutator: its 1.6× kills also paid 1.6× the XP
(level 15 / 34 / 46 at waves 10 / 20 / 30 against 13 / 31 / 43), and its HP factor reaches the sector bosses and the finale
ultimates (`difficultyScale`), where strong Threat 10 runs die. Iteration 1 scaled XP per kill like coins (`xpK` 0.625, the
mirror of Big Game's `xpK` 1.6); iteration 2 raised `hpK` 0.72 → 0.8. Targets (same seeds, Horde vs none): mid r0 clear ≤ +5 pp,
strong Threat 10 clear ≤ +10 pp, coins/min +0 to +15%. Mid r0: seeds 1-8, n = 40 per arm; strong Threat 10: seeds 1-8, n = 40
per arm, and seeds 1-16, n = 80, for the shipped build.

| build | Horde params | mid clear none → Horde | mid coins/min none → Horde (paired) | Threat 10 clear none → Horde | Threat 10 coins/min, paired | verdict |
|---|---|---|---|---|---|---|
| before (70e7959) | rate ×1.6, HP ×0.72, coins/kill ×0.625 | 88% → 98% (**+10 pp**) | 622 → 684, +10% (+16%) | 33% → 75% (**+42.5 pp**) | +63% | fail |
| iteration 1 | + XP/kill ×0.625 | 88% → 85% (−2.5 pp) | 622 → 676, +9% (+8%) | 33% → 53% (**+20 pp**) | +29% | fail (r10) |
| **iteration 2 (shipped)** | + HP ×0.8 | 88% → 80% (**−7.5 pp**) | 622 → 677, **+9%** (+1%) | 38% → 44% (**+6 pp**, n = 80; seeds 1-8: 33% → 43%, +10 pp) | **+3%** (median +11%; seeds 1-8: +15%) | **pass** |

Levels under the shipped Horde match no mutator (13 / 30 / 43 at waves 10 / 20 / 30 mid; 19 / 39 / 49 against 19 / 40 / 49
at Threat 10). At Threat 10 the runs that clear under both earn 5% more per minute under Horde (14 pairs). The coin bonus stays
+10%; the text reads "60% more enemies, each with 20% less HP and 38% fewer coins and XP."

### The other mutators and the mid band (unchanged)

| set (mid r0) | n | clear | coins/min | vs none | before |
|---|---|---|---|---|---|
| none, seeds 1-8 | 40 | 88% | 622 (8,702 per clear, 13.9 min) | – | identical |
| Elite Hunt | 10 | 80% | 670 | −10 pp / +9% | identical |
| Big Game | 10 | 70% | 656 | −20 pp / −2% | identical |
| Glass Hull | 10 | 100% | 797 | +10 pp / +33% | identical |
| none, fresh seeds 9-12, final tree | 20 | 95% | 629 (8,949 per clear, 14.0 min) | – | – |

Mid band (75-90% clear, 563-689 coins/min, 8,100-10,350 per clear, 12-16 min): coins/min, coins per clear and length pass on
both samples; clears pass at n = 40 (88%) and pooled over all 60 runs (90%, the edge), while the fresh 20 alone read 95% (19 of
20; one death more is 90%). `--pool all` clears more than the tuner's default pool (B measured +7 pp), and no-mutator runs are
the same run for run as before the review. Glass Hull's coin rate is the tuner's note above (Bounty Uplink picks).

### The minors, and how each was checked

Scripted Playwright checks at 360×640 and 1280×800 (kept out of `tools/`), 0 console errors in each:

| fix | check |
|---|---|
| Mutator rules under the Run Setup chips; a locked chip names its Board feat; Board chips carry a one-line rule | each mutator selected and a locked one tapped; text fits at 360 |
| One ★ PURE rule (`p3PureState`) for the menu chip, Run Setup, the Loadout and the run | a Skip start and a mutator strike the chip and name what is missing ("PURE needs Wave 1 · no mutator"), in Run Setup and the Loadout too; that run starts not pure, a Wave 1 run without a mutator starts pure |
| Board toast after Collect | "Board: 2 feats complete" visible over the menu |
| Victory card: rung and mutator bonus rows apart; EXTRACT / CONTINUE in a sticky footer | 360×640 (buttons at 526-575 / 585-630) and 430×880; `tools/shot.js` now fails if either is off screen |
| A clear survives an app kill on the victory screen (`pendingRun` v2 holds the run summary and run-log record) | kill-and-reload commits the same coins, records, run log and Board feats as Collect, once, also after a second reload; older and junk `pendingRun` shapes bank coins only or are dropped |
| Arm-then-confirm purchases (`p3bArmTap`, 350-2,500 ms): Rack slots, variants, shop paints, respec | a double tap (60-80 ms apart) never buys; a deliberate second tap buys once; after 2.7 s the next tap re-arms |
| Level-up hands never repeat a card; Banish with nothing left shrinks the hand | Sovereign with an exhausted pool: Repair Kit / Supply Cache / Windfall |
| Scrap Converter counts and toasts only Rerolls that arrive | at the Reroll cap: nothing counted, no toast |
| Live Loadout locks the coin-meta, relic and ×2 switches ("Change between runs") | toggles disabled in a paused run, a click is ignored |
| Ladder grid and PURE switch hidden until the ladder opens; 28×30 cells and a caption under the grid | new save: hidden; 360: 28×30, desktop 40×32 |
| Escape and the Android back button (`@capacitor/app`) close the top sheet, then pause / resume; back on the bare menu minimizes | stubbed `Capacitor.Plugins.App`: Run Setup, Settings over pause, pause, resume, minimize once |
| Painted ships release their rotation frames on a ship switch | 5 ships flown with a paint: canvases 20.8 → 21.9 MB (before 20.8 → 41.3 MB) |
| Texts: Decree, Reaper trade, "Respec · 10% fee", Board intro, `package.json` description | read in the Hangar, Upgrades and Board screenshots |

### Verification (final build)

| check | result |
|---|---|
| `node --check` on the 6 game scripts, `tools/shot.js` and `tools/bot/*.js` | pass |
| `tools/shot.js` phone360 / phone / desktop | 0 errors, every Phase 3 layout check passes (victory buttons on screen included) |
| `saves.js` / corrupt saves (garbage types, ladder shapes, claimed-not-done, migrated flags, nulls, NaN ladder) | 7/7 PASS / 6 fixtures, 0 errors, the second boot changes nothing |
| `soak.js --waves 40 --ship S --purity`, 5 ships | PASS, 0 errors |
| `soak.js --waves 60 --rung 10 --purity` | PASS, 0 errors (cleared at 40, max alive 205) |
| `soak.js --waves 40 --mutator M --pool all --purity`, all 5 mutators | PASS, 0 errors |
| `dailies.js` | PASS, 30 days × 4 saves |
| `dpsbench.js` | PASS (1/60 vs 1/120 within 8%) |
| scripted Threat 1 clear → Extract → Collect, then a second clear | victory card and results show 711 coins, Collect credits 711; the first-clear key +1 once (boss keys apart), +0 at Collect, after a reload and on the second clear (716 shown = 716 credited) |
| double tap, victory kill, Permafrost, paint memory | as in the tables above, 0 errors |
| `python3 build-standalone.py` → `nova-survivor.html` over `file://`, every other request aborted | boots (fonts inlined), Run Setup, Board, Upgrades, Hangar render, a Threat 2 Horde run starts; 0 requests aborted, 0 errors at 360×640 and 1280×800 |

## Ultimates balance

The open item from Phase 3: a mid bot with all 7 ultimates unlocked cleared 10-20% of expeditions (n = 10) against about 90%
without, every band above is measured without ultimates (a bot save owns none), and the pacing model has players owning 4-6
of them after about 5 hours (`pacing.js` on the `cpace` library: Tempest 1.7 h, Chrono Field 2.4 h, Midas Protocol 3.0 h,
Singularity 3.6 h, Meteor Strike 5.4 h, Annihilation 6.4 h, Cryo Nova not within 20 h). The 3-ultimate arm below is therefore
Tempest, Chrono Field and Midas Protocol.

**Result.** Most of the gap was the game: ultimates were dealt from the first level-up at twice a normal weapon's weight, so
the weapon slots filled with them by Lv 5, and an ultimate scales with damage only (no fire rate, Multishot, amplifier,
evolution or fork), so a build of 2-4 ultimates and 1-2 normal weapons fell behind by waves 20-30. A smaller part was the
bot: its card scores rated Midas Protocol (coins only) and Chrono Field (slow only) above every weapon. Both are fixed:
ultimates now join the level-up cards from **Lv 12** (`ULT_MIN_LEVEL`), and the bot values each ultimate by what it does.
With all 7 owned the mid bot now clears 84% (n = 80) against 91% without, with 3 owned 90%.

Mid r0, `--pool all`, the 5 ships, bot at 1.0×, dt 1/60, maxWave 40, 0 console errors in every run. Seeds 1-4 (n = 20) are
the original reproduction; decisions use seeds 1-8 (n = 40) or 1-16 (n = 80): the 95% interval of a clear rate is about
±20 pp at n = 20, ±13 at n = 40 and ±9 at n = 80. What-ifs ran on a scratch copy of the game with the lever patched in
(`--root`); the copy with every lever off reproduced this build run for run.

```sh
SH=vanguard,reaper,bastion,specter,sovereign; S=1,2,3,4,5,6,7,8                       # n = 80: also 9,...,16
CONC=3 node tools/bot/batch.js u0 mid $S 40 --ships $SH --pool all                     # no ultimates
CONC=3 node tools/bot/batch.js u7 mid $S 40 --ships $SH --pool all --ults all          # + --ultPolicy eager|decline|fit|sixth, --variants on
CONC=3 node tools/bot/batch.js u3 mid $S 40 --ships $SH --pool all --ults tempest,chrono,goldrush
CONC=3 node tools/bot/batch.js us strong 1,2 40 --ships $SH --pool all --ults all --rungs 0,10
node tools/bot/analyze.js u7 mid --ults [--runs] [--seeds 1-4]      # the tables below; --p2 for the Phase 2 gates
node tools/bot/dpsbench.js --ults [--dm 3.08 --fr 2.15 --ms 3]       # per-level damage of every ultimate vs the normal weapons
```

New tooling: the run file's `build` block (weapons with levels, evolutions, forks; stat levels; every level-up: level, time,
every card dealt including rerolls and banishes, the card taken), `analyze.js --ults` (clear rate, death waves, coins/min,
level at w10 / w20 / w30, the build at the end, hands, and per ultimate: runs offered, first offered at, runs picked, picked
at, final level, kill and damage share when picked, clear when picked; `--runs` adds one row per run), `--seeds`,
`dpsbench.js --ults`, `soak.js --ults / --variants` (with `--ults` the soak pilot takes an ultimate's card whenever one is
dealt, so they fire) and `bot.js --ultPolicy`. Meteor Strike and Singularity damage used to book to "other" (their hazards
had no damage source); they book to their ultimate now, which changes no gameplay (identical runs).

### Before (bb4bb78; old bot scoring, now `--ultPolicy eager`)

| arm | n | clear | reach w40 | deaths w11-20 / 21-30 / 31-40 | coins/min | level w10 / w20 / w30 | normal weapons: n, levels, evolutions, forks | ultimates | amplifiers | Reinforce / Nanobots | ultimates' kills / damage |
|---|---|---|---|---|---|---|---|---|---|---|---|
| none | 40 | **88%** (seeds 1-4: 85%) | 90% | 0 / 2 / 3 | 622 | 13 / 31 / 43 | 5.0, 27.0, 0.8, 1.6 | 0 | 7.7 | 0.8 / 0.1 | – |
| all 7 | 40 | **43%** (55%) | 48% | 5 / 10 / 8 | 604 | 13 / 31 / 43 | 1.7, 8.9, 0.2, 0.6 | 3.5 | 3.1 | 1.4 / 0.5 | 50% / 48% |
| Tempest, Chrono, Midas | 40 | **53%** (45%) | 53% | 5 / 10 / 3 (+1 in w1-10) | 604 | 13 / 31 / 43 | 2.8, 14.8, 0.5, 0.9 | 2.4 | 4.0 | 1.1 / 0.3 | 16% / 15% |

Levels track the no-ultimate arm to wave 30, so XP is not the problem; the builds are. With all 7 the bot took its 2nd, 3rd,
4th and 5th weapon at median Lv 2 / 3 / 4 / 5 (no ultimates: Lv 2 / 4 / 8 / 12), 3.5 of them ultimates, picked at Lv 3-5.
Per ultimate (all 7, n = 40): offered in 35-38 runs from Lv 4-5, picked in 17-27; kill share when picked Meteor Strike 30%,
Tempest 22%, Singularity 20%, Annihilation 17%, Cryo Nova 9%, Chrono Field and Midas Protocol 0%. Runs that picked Midas
cleared 3/18. Effective DPS (median, runs alive) was 19-20% under the no-ultimate arm at waves 10 and 20, and the field held
more enemies (106 vs 85 alive at wave 39 with all 7; 82 vs 50 at wave 25 with the 3). The end-of-run build had the same damage
and fire-rate multipliers (×3.3 / ×2.4 vs ×3.1 / ×2.2) but no Overcharge (no gun reached its max level), and the ultimates
use only the first of those.

### Bot or game?

| arm (n = 40) | all 7 | Tempest, Chrono, Midas | what it isolates |
|---|---|---|---|
| `eager` (the old scores) | 43% | 53% | |
| `decline`: never takes an ultimate, never banishes one | **88%** | 80% (n = 20) | hand dilution: an ultimate in 59% of hands, 0.9 ultimate cards per level-up, the same clear rate as no ultimates |
| `fit`: takes one only with 3+ normal weapons at Lv 4+, a free slot after it, at most 2 ultimates | 85% (n = 20) | 80% (n = 20) | the rule rarely fires (0.1-0.3 ultimates per run): the bot holds 5 weapons by Lv 13 |
| `normal` (new): Midas scores as a coin card (12, like Salvager), Chrono Field takes Aegis Shield's −14, the rest unchanged | 50% | **78%** | the bot's valuation |
| no ultimates | 88% | 88% | |

So the hand itself costs nothing, and everything is in what the bot takes. The old scores gave every ultimate +6 over any new
weapon, including Midas Protocol, which deals no damage (the same bot rates coin cards 2-12), and Chrono Field, which only
slows (the same bot rates its other weapon without damage, Aegis Shield, −14). That part is a bot artifact: on the old game
the new scores recover 7 pp of the 45 pp all-7 gap and 25 pp of the 35 pp 3-ultimate gap (`normal` is the new default;
`eager` keeps the old scores).

The rest is the game. With the new scores the all-7 bot still took 3.0 ultimates by Lv 4 (Tempest 28 runs, Annihilation 24,
Cryo 23, Meteor 23, Singularity 21, Chrono 2, Midas 0) and cleared 50%: 2.4 normal weapons, 12.5 weapon levels, 0.2
evolutions, 3.9 amplifier levels. One damage ultimate taken at Lv 6 is roughly neutral (single-ultimate arms, `eager`, n = 20,
seeds 1-4, picked in 17/20 runs: Meteor 90%, Singularity 90%, Tempest 85%, Annihilation 80% against 85% without; Cryo 70%,
Chrono 70%, Midas 65% at twice the coins per minute, 1,227); three of them leave too few weapons to carry the build.
`dpsbench.js --ults` shows why (damage per second, a dense crowd of 127 grunts within 450 px / one grunt at 150 px; an ultimate
is measured per cast over its cooldown):

| weapon | crowd Lv 1 / 3 / 5 / 7 | one target Lv 1 / 3 / 5 / 7 |
|---|---|---|
| Plasma Blaster | 22 / 86 / 352 / 834 | 21 / 83 / 103 / 123 |
| Scatter Cannon | 34 / 65 / 103 / 147 | 7 / 10 / 22 / 31 |
| Homing Swarm | 24 / 64 / 125 / 199 | 12 / 32 / 59 / 92 |
| Nova Pulse | 446 / 757 / 1,069 / 1,381 | 17 / 28 / 40 / 51 |
| Aegis Orbs | 236 / 755 / 1,550 / 2,303 | 14 / 45 / 93 / 136 |
| Rail Beam | 228 / 444 / 783 / 1,012 | 33 / 55 / 78 / 101 |
| Tempest | 77 / 249 / 595 / – | 13 / 25 / 42 / – |
| Meteor Strike | 688 / 1,518 / 3,129 / – | 28 / 51 / 85 / – |
| Singularity | 521 / 1,141 / 2,343 / – | 21 / 38 / 63 / – |
| Cryo Nova | 158 / 453 / 1,061 / – | 5 / 9 / 16 / – |
| Annihilation | 897 / 1,779 / 3,077 / – | 10 / 19 / 33 / – |
| Chrono Field, Midas Protocol | 0 (slow / coins) | 0 |

At bare stats an ultimate is not weak for its slot, Lv 1 included: in a crowd Meteor Strike, Singularity and Annihilation
beat every normal weapon of the same level, and Tempest and Cryo Nova beat the three guns (not Nova Pulse, Aegis Orbs or Rail
Beam). What they lack is the rest of the build. A normal weapon multiplies its damage by the run's fire rate, Multishot,
Overcharge, its amplifier, its evolution and its forks; an ultimate only by damage (by design: "they ignore the standard
per-level/fire-rate rules"), and its level cap is 5. With the no-ultimate arm's end-of-run stats (`--dm 3.08 --fr 2.15
--ms 3`; still no amplifier, evolution, fork or Overcharge) every ultimate gains exactly ×3.08 and the normal weapons ×3.3-11
(Lv 7 crowd: Plasma Blaster 7,284, Nova Pulse 8,507, Aegis Orbs 7,591, Rail Beam 6,428; Lv 5 ultimates: Meteor 9,636,
Annihilation 9,478, Singularity 7,216, Cryo 3,267, Tempest 1,832). Against one target the gap is 2-5× (Lv 7 weapons 281-1,019,
Lv 5 ultimates 49-260), which is what a boss fight asks for. Taken early, ultimates also take the level-ups and slots that
would have grown normal weapons (all 7: 1.7 normal weapons, 8.9 levels, 0.2 evolutions, 3.1 amplifier levels against 5.0,
27.0, 0.8 and 7.7). They block nothing directly: a fork needs a normal weapon at Lv 4, an evolution one at its max level with
its catalyst stat (some also a partner weapon), Overcharge a gun at its max; there were simply fewer of those.

### What-ifs (all 7, the new bot scores; the levers on a scratch copy)

| lever | n | clear | 95% CI | ultimates per run | normal weapons | ultimates' kill share |
|---|---|---|---|---|---|---|
| none (this build before the fix) | 40 | 50% | 35-65% | 3.0 | 2.4 | 46% |
| offer weight 4 → 2 (a normal weapon's) | 40 | 65% | 50-78% | 2.6 | 2.7 | 36% |
| at most 2 ultimates held | 40 | 73% | 57-84% | 2.0 | 3.1 | 28% |
| no ultimate before Lv 8 | 40 | 80% | 65-90% | 1.4 | 3.9 | 14% |
| no ultimate before Lv 10 | 80 | 74% | 63-82% | 1.1 | 4.1 | 11% |
| Lv 10 + weight 2 | 80 | 79% | 69-86% | 1.0 | 4.2 | 11% |
| Lv 10 + weight 1 | 40 | 80% | 65-90% | 0.6 | 4.5 | 6% |
| **no ultimate before Lv 12** (shipped) | 80 | **84%** | 74-90% | 0.8 | 4.4 | 8% |
| Lv 12 + weight 2 | 80 | 79% | 69-86% | 0.6 | 4.5 | 7% |
| no ultimates | 80 | 91% | 83-96% | 0 | 5.0 | – |

With the old bot scores (`eager`; 43% at n = 40, 55% on seeds 1-4): weight 2 45% and at most one ultimate per hand 45%
(seeds 1-4, n = 20), weight 1 63% and Lv 10 75% (n = 40). Weight and per-hand caps leave the early picks in place (the bot
still takes an ultimate whenever one shows before its slots fill); only a level gate moves them after the core weapons. The
gate's level matters more than its weight: by Lv 12 the no-ultimate bot has taken its 5th weapon (median), so an ultimate
competes for the last slot or none. A damage buff was not the lever: there is no early weakness to fix (an Lv 1 Meteor
Strike, Singularity or Annihilation already beats any Lv 1 weapon in a crowd), and a buff would have to reach both
`uniqueFire()` and the variants' own fire paths (`p3bVariantFire()`), or the coin-bought variants, sold as sidegrades, would
turn into downgrades.

### The fix

- **Game** (`game.js`): `ULT_MIN_LEVEL = 12`. `cardPool()` deals an unlocked ultimate once the pilot is Lv 12 (before: from
  the first level-up); the offer weight stays 4 (twice a normal weapon's), so a player with one or two ultimates still sees
  them. A Skip start's auto-build draws from the same pool, so it follows the same rule. The codex lines and the unlock card
  say "from Lv 12". Nothing else changes: no ultimate is taken away, the 7 quests and the variants are untouched (a variant
  rides on its ultimate's card), and a save without ultimates plays exactly as before (identical runs).
- **Bot** (`bot-inpage.js`): `--ultPolicy normal`, the default, values each ultimate by what it does (above); `eager` keeps
  the old scores, `decline` and `fit` are the study arms, and `sixth` also lets a damage ultimate take the spare 6th slot
  (the bot otherwise stops at 5 weapons).

### After

Mid r0, this build (`ULT_MIN_LEVEL` 12, bot `normal`). "Before" is bb4bb78 with the old bot scores. The no-ultimate runs are
identical to before, run for run (40/40 on seeds 1-8), and the all-7 runs on seeds 1-8 are identical to the Lv 12 what-if on
the scratch copy (40/40), so its seeds 9-16 count for this build.

| arm | seeds 1-4 (n = 20) before → after | seeds 1-8 (n = 40) before → after | seeds 1-16 (n = 80) after | ultimates per run | normal weapons, levels, evolutions, forks, amplifiers | ultimates' kill share |
|---|---|---|---|---|---|---|
| none | 85% → **85%** (identical) | 88% → **88%** (identical) | 91% | 0 | 5.0, 27.0, 0.8, 1.6, 7.7 | – |
| all 7 | 55% → **75%** (−10 pp) | 43% → **85%** (−3 pp) | **84%** (−7 pp, 74-90) | 3.5 → 0.7 | 1.7, 8.9, 0.2, 0.6, 3.1 → 4.5, 23.7, 0.6, 1.5, 7.0 | 50% → 7% |
| Tempest, Chrono, Midas | 45% → **95%** (+10 pp) | 53% → **95%** (+7 pp) | **90%** (−1 pp, 81-95) | 2.4 → 0.5 | 2.8, 14.8, 0.5, 0.9, 4.0 → 4.6, 25.6, 0.7, 1.7, 7.4 | 16% → 3% |

Coins/min (620-625 against 622) and the level curve (13 / 31 / 43 at waves 10 / 20 / 30) match the no-ultimate arm in both.

**Bot or game, by arm** (n = 40, seeds 1-8; no ultimates 88%): the gate alone closes the gap even for the old bot, so the
gap was the game's; the bot's scores mattered only while Midas and Chrono could be taken early.

| | before the gate | after the gate |
|---|---|---|
| all 7, `eager` (old scores) | 43% | **88%** (seeds 1-4: 80%) |
| all 7, `normal` (new scores) | 50% | **85%** (75%) |
| Tempest, Chrono, Midas, `eager` | 53% | **88%** (90%) |
| Tempest, Chrono, Midas, `normal` | 78% | **95%** (95%) |

Averaged over both orders, the gate is worth about 40 pp and the bot's scores about 2 pp of the 42 pp the all-7 arm gained
(the gap was 45 pp, 3 remain); for the 3-ultimate arm about 26 and 16 pp of 42 (the gap was 35 pp; the arm now sits 7 pp
above the no-ultimate arm, within noise).

**Are they still offered and worth taking?** All 7, n = 80: each ultimate was offered in 62-67 runs (first at a median Lv
14-16) and the bot took 0.8 per run, at Lv 12-13, into its 5th slot when that was still free (it stops at 5 weapons). Kill
share when picked: Meteor Strike 16%, Singularity 15%, Tempest 9%, Annihilation 9%, Cryo Nova 3% (a normal 5th weapon: 16%);
runs that took one cleared 83%, runs that took none 85%. A single owned ultimate (Tempest, the first one a player unlocks,
n = 20) was offered in 19/20 runs from a median Lv 14 and taken in 7 (before: offered in 20 from Lv 6, taken in 17); those
runs cleared 95% (before 85%). So as the 5th weapon an ultimate is a fair trade. It is not a free extra: with
`--ultPolicy sixth` (a damage ultimate also takes the spare 6th slot) the all-7 bot took 1.6 per run and cleared **65%**
(n = 40; 3 ultimates: 85%): the pick and its ~4 level-ups (the bot rates an ultimate level above most stat cards) are worth
more on the normal build late in the run, where the deaths were (waves 38-40, the finale; an ultimate's single-target damage
is low). See the open item below.

**Strong** (n = 10 per rung, seeds 1-2 × 5 ships, all 7 owned): r0 10/10 before and after (no ultimates 10/10); **Threat 10
3/10 after** (before 1/10, no ultimates 3/10; band 5-40%). **Phase 2 gates with all 7 owned** (`analyze.js --p2`, n = 80): 8.1
max gap ≤ 90 s in 100% of the runs that reach wave 40 (median gap 14.2 s); 8.2a top pooled kill share missile 23% (21% with
the ultimates counted; ≤ 40%); 8.2b Nova Pulse 30%, Aegis Orbs 30%, Rail Beam 34% against a 22% bar; 8.4 100% / 96%. All
pass. **Variants** (`--variants on`, every variant selected, all 7, n = 40): 83% after (seeds 1-4: 80%), the same as without
them (85%), so they stay sidegrades; before the gate the same arm cleared 23% (old scores; 43% without variants).

**Open.** Ultimates scale with damage only, so late in a run an ultimate is worth less than the level-ups it takes; the gate
makes them a mid-run choice for the 5th slot instead of an early trap, but not a late-run bonus. If they should be one, the
next lever is late-game scaling for the damage ultimates (with fire rate or the matching amplifier, say), applied in both
`uniqueFire()` and `p3bVariantFire()` so the variants stay sidegrades. A flat ×1.5 on their damage is not it (scratch copy,
variants off, n = 40): `sixth` 65% → 75%, `normal` 85% → 78% (noise). The larger option, an ultimate slot outside the 6
weapon slots, is a redesign and is not built.

### Verification (ultimates build)

| check | result |
|---|---|
| `node --check` on the 6 game scripts, `tools/shot.js` and `tools/bot/*.js` | pass |
| `tools/shot.js` phone360 / desktop | 0 errors, every Phase 3 layout check passes; the special-weapons screen reads "Appears in your level-up card choices from Lv 12." and fits at 360 |
| `saves.js` | 7/7 PASS (empty, p2mid, p1a, v1, sovereign, veteran, B actions) |
| `soak.js --waves 40 --ship S --purity`, 5 ships | PASS, 0 errors |
| `soak.js --waves 40 --ults all --pool all --purity` | PASS, 0 errors; the pilot ended with Midas Protocol Lv 4 and Meteor Strike Lv 5 |
| the same with `--variants on` | PASS, 0 errors; Meteor Shower Lv 5 and Focused Annihilation Lv 5 |
| `dailies.js` | PASS, 30 days × 4 saves |
| `dpsbench.js`, `--ults`, `--ults --dm 3.08 --fr 2.15 --ms 3` | PASS (1/60 vs 1/120 within 8%), no page errors |
| `python3 build-standalone.py` → `nova-survivor.html` over `file://`, every other request aborted | boots at 360×640 and 1280×800 (fonts inlined), a run starts and plays; 0 requests aborted, 0 errors |
| the bot runs above (about 1,860) | 0 console errors |

## Phase 3.5 tuning

Spec `docs/phase35-build-identity.md`, 12.1-12.5. The tuned values and the reasons for them are in its section 18.

- **Baseline:** 8ada8cb, the two builders' finished build.
- **Tuned build:** three rounds:
  - round 1 (a1cbd53): `ABIL_DMG_K` and cooldowns;
  - round 2 (b4c39f2): Tempest, Meteor, Cryo and the ship prices;
  - round 3 (60cd71d): the pacing model's ship fund, 25%.
- **Sample sizes:** every 12.1 profile at the spec's n:
  - 5 ships × 8 seeds
  - `fresh35`: Vanguard × 40 seeds
  - `early35`: Vanguard and Reaper × 20 seeds
  - Threat 10: 5 ships × 4 seeds
- **Intervals:** clear rates carry a Wilson 95% interval. Kill shares and ratios carry a bootstrap 95% interval over runs.
- **Pairing:** runs are deterministic per seed, ship and build, so "before → after" pairs the same (seed, ship).
- **Reused runs:** profiles that no round-2 knob reaches keep their round-1 runs: `fresh35`, `solo:none`, Midas, Chrono,
  Singularity, Annihilation and Horde. 15 of 15 re-runs on the final build matched them exactly (kills by source, coins,
  last wave, game time).

```sh
# every 12.2 band and 12.3 gate (tags t2, t2r Threat 10; t1 / t1h for the arms round 2 does not touch), CONC=3
# (4 CPUs: never more than 3 bot browsers)
SH=vanguard,reaper,bastion,specter,sovereign; S8=1,2,3,4,5,6,7,8
CONC=3 node tools/bot/batch.js t2 mid35,late35,vet35,strong35 $S8 40 --ships $SH
CONC=3 node tools/bot/batch.js t2 fresh35 $(seq -s, 1 40) 40
CONC=3 node tools/bot/batch.js t2 early35 $(seq -s, 1 20) 40 --ships vanguard,reaper
CONC=3 node tools/bot/batch.js t2r strong35 1,2,3,4 40 --ships $SH --rungs 10
CONC=3 node tools/bot/batch.js t2 solo:none,solo:goldrush:10,solo:chrono:10,solo:cryo:10,solo:tempest:10,solo:meteor:10,solo:singularity:10,solo:annihilate:10 $S8 40 --ships $SH
CONC=3 node tools/bot/batch.js t2h solo:none,solo:goldrush:10 $S8 40 --ships $SH --mutator horde
node tools/bot/analyze.js t2 mid35,late35,strong35,vet35 --abil --summary     # kill shares, late scaling, 8.2a / 8.2b with abilities
node tools/bot/analyze.js t2 solo:none,solo:goldrush:10 --abil --summary      # Midas: coins/min and clear against no ability
node tools/bot/analyze.js t2 mid35,early35,late35,vet35 --late --summary      # caps, late hands, rec.ex
node tools/bot/analyze.js t2 fresh35,early35,mid35,late35,strong35,vet35 --p2 --summary   # 8.1 cadence, 8.4
# 12.4: the 160-run library on the build under test, then the model (pace35x cells: see Phase 3.5 · A above)
node tools/bot/pacing.js                                    # --lib pace35,pace35r,pace35x; --lib pace35,pace35r = the 96-run spec set
```

New in the tools:
- `--profile solo:none`: the solo base with no ability. It is the "without" arm of the Midas, Chrono and Cryo gates.
- `--wpnFill five|cap`: below.
- `analyze.js --abil` prints 8.2a / 8.2b with the abilities in the denominator, as 12.3 reads them.
- `pacing.js` reads the 160-run library by default (`pace35x` cells), and its ship fund is 25%.

**The bot's 6th weapon (`--wpnFill`).** The bot values a new weapon at 12 once it holds 5 weapons (the Phase 2 rule). A
cap-6 run therefore seldom fills slot 6. Setting `--wpnFill cap` (a new weapon scores 48-53 while any slot is free) fills
it, and the bot gets weaker, not stronger: ~50 level-ups spread over 6 weapons reach fewer max levels.

| profile | 5-weapon rule | fill to cap | paired |
|---|---|---|---|
| `late35` | 40/40 | 40/40; weapon Lv 5.57 → 5.10 | 0 pp |
| `vet35` | 85% | 73% | −12.5 pp [−32.5, +2.5] |
| `strong35` Threat 10 | 75% | 60% | −15 pp [−40, +10] |

So `five` stays the default, and the Phase 3 references were measured with it. One owner note follows from this: weapon
slot 6 (W2, 20,000 coins) adds nothing at the bot's play.

### Before → after: 12.2 bands (spec n)

| profile (n) | band | before (8ada8cb) | after (b4c39f2) | verdict |
|---|---|---|---|---|
| `fresh35` (Vanguard × 40) | past w10 ≥ 75%, median end wave ≥ 14 | 88% [74-95], w16 | 88% [74-95], w16 (no abilities: identical runs) | PASS |
| `early35` (V, R × 20) | 20-50% | 57% [42-71] | **38% [24-53]** (80 runs: 41% [31-52]) | PASS |
| `mid35` (5 × 8) | 70-90%, 12-16 min | 93% [80-97], 14.3 min | **88% [74-95]**, 14.2 min (80 runs: 91% [83-96]) | PASS |
| `late35` | 85-100% | 100% [91-100] | 100% [91-100] | PASS |
| `strong35` rung 0 | 100% | 100% [91-100] | 100% [91-100] | PASS |
| `strong35` Threat 10 (5 × 4) | 5-40% | 75% [53-89] | **50% [30-70]** (no abilities: 45% [26-66]) | FAIL (floor) |
| `vet35` | 73-89% | 85% [71-93] | 90% [77-96] (80 runs: **88% [78-93]**; no ability 85%) | FAIL by one run at n = 40 |
| `mid35` ship spread | best − worst ≤ 25 pp | 13 pp | 50 pp (Sovereign 4/8; over 32 seeds 72%) | FAIL |
| `mid35` paid ships | Specter / Sovereign ≤ best V/R/B + 5 | 88 / 88 vs 100 | 88 / 50 vs 100 | PASS |

### Before → after: 12.3 gates

| gate | before | after | verdict |
|---|---|---|---|
| 8.2a top pooled source at `mid35` (abilities counted) ≤ 40% | Nova 28% | Blaster 26% | PASS |
| solo Lv 10 kill share ≤ 15% each | Tempest 14.4, **Meteor 22.5**, **Singularity 18.7**, Annihilation 11.2, Cryo 3, Chrono 0, Midas 0 | Tempest 6.2, Meteor 14.5 [13.8-15.3], Singularity 12.6, Annihilation 11.0, Cryo 3.2, Chrono 0, Midas 0 | PASS |
| all equipped at `late35` 5-25% | 23.8% | 13.8% [13.0-14.6] | PASS |
| all equipped at `strong35` ≤ 25% | **31.9%** | 22.2% [20.4-24.1] | PASS |
| 8.2b at `mid35`: Nova / Orbs / Rail Beam ≥ 0.6 × max(Blaster, Missile) | 28.5 / 24.0 / 33.6 vs 23.8 | 28.2 / **26.5** / 42.3 vs 26.7 (80 runs: 28.0 / 27.8 / 40.2 vs 25.1) | Orbs −0.2 at n = 40; PASS at 80 |
| Midas Lv 10: coins/min ≤ +30%, clear ≥ without − 10 | **+64%**, ±0 | +26%, −5 | PASS |
| Midas Lv 10 under Horde | **+59%**, −7.5 | +23%, ±0 | PASS |
| Chrono Lv 10 clear lift ≤ +12 pp | +10 | +10 | PASS |
| Cryo Lv 10 clear lift ≤ +12 pp | +10 (round 1: **+12.5**) | +5.0 | PASS |
| `late35` ratio (share w31-40 ≥ 0.7 × share w1-30) | **0.65** [0.60-0.70] | **0.63** [0.58-0.68] | FAIL |
| 8.1: max gap ≤ 90 s in ≥ 80% of the w40 runs, per profile and the Reaper alone; median ≤ 45 s | `early35` **78%** (Reaper 69%); every other profile 100%; medians 14-15 s | `early35` **67%** (Reaper 70%; 80 runs 73%); every other profile 100%; medians 13.8-15.1 s | FAIL `early35` |
| late hands at `mid35`: filler ≤ 10%, median rec.ex ≥ 38 | 0%, never (5 of 40 ran out) | 0%, never (2 of 40) | PASS |
| 8.4 Banish / Lock ≥ 90% | every profile but `fresh35` (98% / 83%) | the same (`fresh35` identical runs) | no regression |

### Before → after: 12.4 pacing (`pacing.js`, 10 players, 20 h; the 160-run library, the spec's 96-run set in brackets)

The library is re-recorded on each build with the commands in "Phase 3.5 · A" above (the 13.3 commands plus the
`pace35x` cells).
- **Before:** the library on 8ada8cb, ship fund 40%, Specter 24,000, Sovereign 60,000.
- **After:** the library on b4c39f2, ship fund 25%, Specter 35,000, Sovereign 80,000.

| check | band | before | after | verdict |
|---|---|---|---|---|
| counted unlocks at 20 h | 40-52 | 54 [53] | 54 [53] | FAIL |
| first unlock | ≤ 30 min | 8.8 min [8.8] | 8.8 min [8.8] | PASS |
| unlocks in the first hour | ≥ 2 | 9 [7.5] | 14.5 [8] | PASS |
| median gap | ≤ 40 min | 16.3 min [16.4] | 16.5 min [16] | PASS |
| longest gap | ≤ 150 min | 104 min [104.6] | 119 min [118.6] | PASS |
| Board feats at 20 h | 12-19 | 21 [21] | 21 [21]; all but Ghost Protocol by 10.1 h | FAIL |
| kinds reached | 8 of 8 | 8 [8] | 8 [8] | PASS |
| Reaper | ≤ 2 h | 0.5 h [0.5] | 0.7 h [0.6] | PASS |
| Bastion | ≤ 3.5 h | 1.1 h [1.5] | 1.0 h [1.1] | PASS |
| Specter | 4-7 h | **2.9 h** [4.0] | 4.3 h [4.7] | PASS |
| Sovereign | 8-13 h | **6.5 h** [8.1] | 9.8 h [10.6] | PASS |
| players with all 5 ships by 13 h | ≥ 8 of 10 | 10 [10] | 10 [10] | PASS |
| Hardpoints P1 / W1 / A1 / P2 / W2 / A2 | ≤ 2.5 / 4 / 5 / 6 / 8 / 10 h | 1.1 / 1.4 / 2.2 / 3.3 / 5.5 / 8.5 h [A2 **10.1**] | 1.0 / 1.3 / 1.8 / 2.9 / 4.7 / 7.7 h [A2 8.4] | PASS |
| equipped ability level at 10 h | ≥ 4 | 9 [8.15] | 10 [9.3] | PASS |
| equipped ability level at 20 h | ≥ 7 | 10 [10] | 10 [10] | PASS |
| R check: coins per ge over 20 h | ≤ R = 120 | 82.1 [67.6] | 88.9 [81.6] | PASS; R stays 120 |

Which ship fund the final library needs:
- **30%:** Specter 3.7 h. The final build's `early35` library cell cleared 6 of 12 runs, against 4 of 12 on 8ada8cb, so
  early income is higher.
- **40%:** even a 45,000-coin Specter lands at 3.8 h.
- **25% (shipped):** Specter 4.3 h, Sovereign 9.8 h.
- **20%:** Specter 5.3 h, Sovereign 11.5 h.

```sh
node tools/bot/pacing.js                                   # the 160-run library, ship fund 25%
node tools/bot/pacing.js --lib pace35,pace35r              # the spec's 96 runs
node tools/bot/pacing.js --shipFund 0.40 --price specter=45000   # a what-if
```

### What was tried (scratch copies; n = 20 = seeds 1-4 × 5 ships unless stated)

**K alone (knob 1).** K is not enough. At the range floor 0.4, solo Meteor only reaches its 15% cap (15.0% [14.0-15.9])
and `strong35` stays over 25% (25.3%), while the `late35` ratio falls to 0.57: a lower K cuts the late kills first,
because the hits stop killing tanky enemies.

| K | solo Meteor / Singularity / Tempest / Annihilation | `strong35` all equipped | `late35` all equipped, ratio | `early35` (n = 40) |
|---|---|---|---|---|
| 0.6 (spec) | 22.1 / 19.1 / 14.3 / 11.4 | 32.4% | 22.7%, 0.69 | 57% |
| 0.45 | 17.9 / 15.7 / 12.0 / 9.3 | 27.2% | 19.4%, 0.60 | 23% |
| 0.40 | 15.0 / 13.2 / 10.7 / 8.2 | 25.3% | 17.3%, 0.57 | 30% |

**Fewer casts at K 0.55-0.6** (e2, knob 2; cooldowns × 1.3-1.9). Every set passes the solo caps (Meteor 14.3%,
Singularity 14.7%) and brings `early35` into band (35-45%), but `strong35` stays at 25.5% and the `late35` ratio drops to
0.52-0.55. In the early waves Meteor's kills are limited by crowd density, so fewer casts land on denser crowds. In the
late waves its kills are limited by casts and damage.

**Fewer, bigger casts** (K 0.8 with cooldowns about doubled: e3). This family keeps the ratio and passes every share cap.

| set (K 0.8) | `late35` share, ratio | `strong35` | solo Tempest / Meteor / Singularity |
|---|---|---|---|
| e3b: Tempest 8.5/8 fl 3.5, Singularity 16/11.2 | 14.6%, 0.65 | 25.2% | 6.3 / 14.8 / 13.5 |
| e3d: Tempest 9.5/9 fl 5, Singularity 18/12.6 | 16.8%, 0.67 | 23.8% | 7.4 / - / - |

- Round 1 shipped e3d.
- Round 2 went back to e3b's Tempest. Under e3d, `mid35` lost Nova Pulse kills (8.2b Nova 21% at n = 40), probably
  because fewer chain hits leave fewer enemies for Nova to finish.
- Round 2 also set Meteor `flMax` to 4.5. Lengthening the cooldown instead (cd10 9.25 → 9.75) raised the solo share to
  15.5%, because each cast lands on a denser crowd.

**Why the `late35` ratio stays near 0.65** (kill shares per 5-wave bucket):
- **Tempest:** 18% of the kills in w1-20 and 5-7% from w26 at every setting tried. Its Lv 8 chain hit stops one-shotting
  grunts at about w21 (grunt HP 15 at w1, 180 at w20, 405 at w35; the run's damage multiplier 2.5 → 3.6).
- **Fire rate (D17):** fire rate moves the `fr` divider only 1.25 → 1.39 over the run.
- **Ability Tune:** never dealt before w40 at `late35` (the W2 / P2 slots keep the regular pool open).
- **What-ifs** on the round-1 build:
  - One Tune stack per equipped ability at w31, w34 and w37: ratio 1.22 [1.14-1.31], share 21.5%.
  - One stack at w31 only: 0.87 [0.82-0.92], share 18.6%.

**Support abilities** (n = 40, paired against `solo:none`):

| change | Lv 10 coins/min | clear rate | Horde |
|---|---|---|---|
| Midas 30/22 → 72/54 s (uptime 34% → 14%) | +64% → +26% | −5 | +59% → +23%, clear ±0 |

| change | Lv 10 clear lift |
|---|---|
| Cryo 7/5 s at K 0.8 | +12.5 |
| Cryo 9/6.5 s | +2.5 |
| Cryo 8/6 s (shipped) | +5.0 |
| Chrono (unchanged) | +10 |

**Pacing what-ifs** (the 160-run library on 8ada8cb):
- Specter at 35,000 (the top of the range) with the 40% fund: 3.6 h.
- The same price with a 35% fund: 4.0 h; with a 30% fund: 4.2 h.
- Hardpoints +50%: A2 > 10 h, and unlocks at 20 h still 53.
- Ability levels at 500 · 1.55: 6.65 at 10 h, nothing else moves.
- GE_K 0.009 (−28% clock coins): Specter 3.6 h, no change.

### Not met, and why (details and recommendations: spec section 18.3)

| check | after | why the 12.5 knobs can't reach it | recommendation |
|---|---|---|---|
| `late35` ratio ≥ 0.7 | 0.63 | Tempest's chain hit stops killing grunts at about w21, and Ability Tune (D17) is never dealt before w40 at `late35` | deal Tune from w31: one stack per equipped ability at w31 gives 0.87, at w31/34/37 1.22 |
| `strong35` Threat 10 5-40% | 50% | the no-ability floor is 45%, and the ladder is fixed | band about 30-60%, or a harder rung 10 |
| `early35` cadence ≥ 80% | 67% (Reaper 70%) | Reaper hands at w25-39 are stat-only while the regular pool fills them; Overflow is a stat card too | 7.4: a one-category hand swaps a card for a late card of another category |
| `mid35` spread ≤ 25 pp | 50 pp | the Sovereign's rule (72% over 32 seeds in every build); n = 8 per ship | Sovereign rule review; read at n ≥ 24 per ship |
| `vet35` 73-89% | 90% (80 runs: 88%) | no-ability floor 85%: the band's top is one run above it | read at n = 80 |
| 8.2b Orbs at n = 40 | 26.5 vs bar 26.7 | the bar rests on 8 Missile runs; at n = 80 it passes (27.8 vs 25.1) | read at n = 80 |
| unlocks 40-52 / feats 12-19 at 20 h | 54 / 21 | every feat but Ghost Protocol by 10 h; no in-range price keeps 3 items locked at 20 h | bands to the content (45-56 / 15-21), or higher Board tier thresholds |

### Verification (final build b4c39f2)

| check | result |
|---|---|
| `saves.js` | every fixture PASS (old saves, `sup`, `fresh`, B actions, failure injection, downgrade) |
| `tools/shot.js` phone / phone360 / landscape / desktop | 0 errors, every layout and gem text check passes; the Hangar arms the Specter at "Tap again · 35,000" (the p35a fixture now holds 36,000 coins) and lists the Sovereign at 80,000 |
| `dailies.js` | PASS, 30 days × 4 saves |
| `dpsbench.js` | PASS (1/60 vs 1/120 within 8% for every build), no page errors |
| `soak.js --waves 40 --abil all --purity`, 5 ships | PASS, 0 errors, purity PASS; max alive 97-202 (cap 200, headroom 5) |
| `soak.js --ship reaper --waves 40 --nofiller 35 --hp 0,1,0 --abil tempest:2` | PASS: no filler hand before w35, 0 errors |
| `soak.js --waves 60 --rung 10 --abil all` | PASS to w60, 0 errors, max alive 203 (≤ 205) |
| `python3 build-standalone.py` → `nova-survivor.html` over `file://`, every other request aborted | boots at 360×640 and 1280×800 (fonts inlined), Specter 35,000 / Sovereign 80,000, Tempest Lv 10 cooldown 8 s, a run starts and plays; 0 requests aborted, 0 errors |
| the bot runs behind these tables (about 4,000, baseline and scratch copies included) | 0 page errors |


## Phase 3.5 follow-ups

Spec `docs/phase35-build-identity.md`, 18.4 (the four follow-ups) and 19 (no coins sold, 2026-12-18).
- **Before:** the tuned build (b4c39f2; d11b09d has the same game). Its runs are tagged t2 (t2x for seeds 9-40, t2r for
  Threat 10, t1 / t1h for the arms its round 2 did not touch).
- **After:** five commits on top of it, and step 6 changes no game code:
  - f39cbd6: coins are earned in play only;
  - 547551f: Ability Tune from wave 31;
  - 15383e2: one-category hands;
  - 6aee771: Sovereign stats;
  - 55073c6: `--overflow off` and the pacing bands.
- **Statistics:** runs are deterministic per seed, ship and build. Clear rates carry a Wilson 95% interval. Kill shares
  and ratios carry a bootstrap 95% interval over runs. Differences carry a paired bootstrap interval over the same
  (seed, ship). The spread carries a Newcombe interval.

**Bot valuation (12.1).** The bot scores Ability Tune 8 (damage) / 4 (Chrono, Midas) before wave 31, as 12.1 has it. From
wave 31 it scores 55 / 41 / 12: above any weapon level and stat card, below Overcharge, a fork, an evolution or an emergency
repair (`bot-inpage.js` `scoreCard`, case `abtune`).
- At 8 the bot never takes Tune from a regular hand: 0 stacks in 40 `late35` runs.
- At 55 at every wave, it spends an `early35` Tempest Lv 2's three stacks on the first one-category hands, which costs
  `early35` 11 pp of clears.

**New in the tools:**
- `bot.js --overflow off`: no Overflow card is dealt. It sets `NOVA.p35b.ofOff`, which `p35bLateFor` reads. It is the
  "without" arm of the Threat 10 check; `batch.js` passes it through.
- `pacing.js` checks the content's bands: counted unlocks 45-56 and Board feats 15-21 at 20 h (before: 40-52 and 12-19).
- `saves.js`: the sovereign fixture expects the Sovereign's new stats.

```sh
# every 12.2 band and 12.3 gate on the final build (CONC=3: 4 CPUs, never more than 3 bot browsers)
SH=vanguard,reaper,bastion,specter,sovereign; S8=1,2,3,4,5,6,7,8
CONC=3 node tools/bot/batch.js fin fresh35 $(seq -s, 1 40) 40
CONC=3 node tools/bot/batch.js fin early35 $(seq -s, 1 40) 40 --ships vanguard,reaper       # spec n: seeds 1-20
CONC=3 node tools/bot/batch.js fin mid35 $(seq -s, 1 48) 40 --ships $SH                    # spec n: seeds 1-8; spread: 48 per ship
CONC=3 node tools/bot/batch.js fin late35,strong35 $S8 40 --ships $SH
CONC=3 node tools/bot/batch.js fin vet35 $(seq -s, 1 16) 40 --ships $SH                    # n = 80
CONC=3 node tools/bot/batch.js finr strong35 $S8 40 --ships $SH --rungs 10                 # Threat 10, n = 40
CONC=3 node tools/bot/batch.js finr0 strong35 $S8 40 --ships $SH --rungs 10 --abil ,       # no ability
CONC=3 node tools/bot/batch.js finro strong35 $S8 40 --ships $SH --rungs 10 --overflow off  # no Overflow
CONC=3 node tools/bot/batch.js fin solo:none,solo:goldrush:10,solo:chrono:10,solo:cryo:10,solo:tempest:10,solo:meteor:10,solo:singularity:10,solo:annihilate:10 $S8 40 --ships $SH
CONC=3 node tools/bot/batch.js finh solo:none,solo:goldrush:10 $S8 40 --ships $SH --mutator horde
node tools/bot/analyze.js fin mid35 --abil --summary --seeds 1-16                          # 8.2a / 8.2b at n = 80
node tools/bot/analyze.js fin late35,strong35 --abil --summary                             # all equipped, late scaling
node tools/bot/analyze.js fin mid35 --late --summary --seeds 1-8                           # late hands, rec.ex
node tools/bot/analyze.js fin fresh35,early35,mid35,late35,strong35,vet35 --p2 --summary  # 8.1 cadence, 8.4
node tools/bot/soak.js --ship reaper --waves 40 --nofiller 35 --hp 0,1,0 --abil tempest:2  # the Reaper's hands
# 12.4: the 13.3 library on the final build under the tags pc6 / pc6r / pc6x, then
node tools/bot/pacing.js --lib pc6,pc6r,pc6x
```

The `fin` runs were gathered from the steps' own runs wherever the final build is the same for that ship and profile:
`early35` from step 3, `mid35` / `late35` from step 3 for the Vanguard, Reaper, Bastion and Specter and from step 4 for the
Sovereign, `vet35` and Threat 10 from step 5. 15 of 15 re-runs on the final build (`mid35` seeds 1-2 × 5 ships, `early35`
seed 1 × 2, `vet35` seed 1 × 3) matched them exactly: kills per wave, coins, last wave and game time.

### Final build: 12.2 bands (spec n; bigger samples after the semicolon)

| profile (n) | band | before (tuned) | after | verdict |
|---|---|---|---|---|
| `fresh35` (Vanguard × 40) | past w10 ≥ 75%, median end wave ≥ 14 | 88% [74-95], w16, 0 clears | 85% [71-93], w18, 2 clears | PASS |
| `early35` (V, R × 20) | 20-50% | 38% [24-53]; 80 runs 41% [31-52] | 38% [24-53]; 80 runs 35% [25-46] | PASS |
| `mid35` (5 × 8) | 70-90%, 12-16 min | 88% [74-95], 14.2 min; 80 runs 91% [83-96] | **98%** [87-100], 14.5 min (the Sovereign drew 8/8); 80 runs 91% [83-96] (paired +0.0 pp [−7.5, +7.5]); 240 runs **89%** [84-92] | **FAIL** at n = 40 (3 runs over); 1 run over at n = 80, as before; PASS at n = 240 |
| `late35` (5 × 8) | 85-100% | 100% [91-100] | 100% [91-100] | PASS |
| `strong35` rung 0 (5 × 8) | 100% | 100% [91-100] | 100% [91-100] | PASS |
| `strong35` Threat 10 (5 × 8) | **30-60%** (was 5-40% at n = 20) | 50% [30-70] (n = 20); no abilities 45% [26-66] | **38%** [24-53] (seeds 1-4: 30%, paired −20 pp [−45, +5], 2 vs 6 runs); no abilities 33% [20-48] | PASS |
| `vet35` (5 × 16) | 73-89% | 88% [78-93] | **84%** [74-90] (n = 40: 80%) | PASS |
| `mid35` spread (n = 8 per ship; 48 per ship after the semicolon) | best − worst ≤ 25 pp | 50 pp (Sovereign 4/8); the tuned Sovereign over 48 seeds 73% [59-83]; items 1 + 2: 40 pp [25, 54] | 13 pp; **25 pp** [12, 39] (Bastion 100%, Sovereign 75%; 96 Sovereign runs 73%: 27 pp) | PASS at its edge |
| `mid35` paid ships | Specter / Sovereign ≤ best V/R/B + 5 | 88 / 50 vs 100 | 100 / 100 vs 100; 48 per ship: 85 / 75 vs 100 | PASS |

### Final build: 12.3 gates (spec n)

| gate | before (tuned) | after | verdict |
|---|---|---|---|
| 8.2a top pooled source at `mid35` (abilities counted) ≤ 40% | Blaster 26% | Nova Pulse 27% (80 runs: Aegis Orbs 26%) | PASS |
| solo Lv 10 kill share ≤ 15% each | Tempest 6.2, Meteor 14.5 [13.8-15.3], Singularity 12.6, Annihilation 11.0, Cryo 3.2, Chrono 0, Midas 0 | Tempest 6.2, Meteor 13.5 [12.7-14.3], Singularity 12.8 [12.0-13.4], Annihilation 12.1 [11.2-12.9], Cryo 3.6, Chrono 0, Midas 0 | PASS |
| all equipped at `late35` 5-25% | 13.8% [13.0-14.6] | 14.7% [13.9-15.6] | PASS |
| all equipped at `strong35` ≤ 25% | 22.2% [20.4-24.1] | 22.9% [21.5-24.4] | PASS |
| 8.2b at `mid35`: Nova / Orbs / Rail Beam ≥ 0.6 × max(Blaster, Missile) | 28.2 / **26.5** / 42.3 vs 26.7 (80 runs: 28.0 / 27.8 / 40.2 vs 25.1) | 30 / 33 / 37 vs 23.4 (80 runs: 28 / 31 / 37 vs 24.6) | PASS |
| Midas Lv 10: coins/min ≤ +30%, clear ≥ without − 10 pp | +26%, −5 | +26.0% (mean ratio +25.1% [21.5, 29.0]), +2.5 pp | PASS |
| Midas Lv 10 under Horde | +23%, ±0 | +26.5% (mean ratio +23.5% [16.2, 30.9]), −2.5 pp | PASS |
| Chrono Lv 10 clear lift ≤ +12 pp | +10 | +5.0 pp [−10.0, +20.0] | PASS |
| Cryo Lv 10 clear lift ≤ +12 pp | +5.0 | +7.5 pp [−2.5, +17.5] | PASS |
| `late35` ratio (share w31-40 ≥ 0.7 × share w1-30) | **0.63** [0.58-0.68] | **0.77** [0.73-0.81]; 2.5 Tune stacks per run | PASS |
| 8.1: max gap ≤ 90 s in ≥ 80% of the w40 runs, per profile and the Reaper alone; median ≤ 45 s | `early35` **67%** (Reaper 70%; 80 runs 73%, Reaper 70%); every other profile 100% | `early35` 82% at n = 40 (Reaper 12/14), 80 runs **87%** [70-95] (Reaper 20/23 = 87%); every other profile 100% (`fresh35`: the 2 runs that reach w40); medians 13.8-15.3 s | PASS |
| late hands at `mid35`: filler ≤ 10%, median rec.ex ≥ 38 | 0%, never (2 of 40 ran out) | 0% (0 of 1,916 hands; the Reaper 0 of 381), never (0 of 40 ran out) | PASS |
| 8.4 Banish / Lock ≥ 90% | every profile but `fresh35` (98% / 83%) | the same: every profile ≥ 99% but `fresh35` (98% / 85%) | no regression |

### Final build: 12.4 pacing (`pacing.js`, 10 players, 20 h; the 160-run library, the spec's 96-run set in brackets)

Items 1-3 change the early runs (paired against the tuned build: `fresh35` coins per minute +49%, the runs last longer and
2 of 40 clear; `early35` median +19%, mean ratio −1.6% [−22.7, +23.9]; `mid35` +0.4%, `late35` +0.6%, `strong35` +0.9%), so
the library is re-recorded on the final build with the 13.3 commands under the tags `pc6`, `pc6r`, `pc6x` (`mid35` and
`late35` seeds 1-4 are the `fin` runs). Its 12-run early cells moved the other way: `early35` cleared 4 of 12 (6 on the
tuned build), median coins per run 1,775 (4,069).

| check | band | before (tuned library) | after (final library) | verdict |
|---|---|---|---|---|
| counted unlocks at 20 h | **45-56** (was 40-52) | 54 [53] | 53 [53] | PASS |
| first unlock | ≤ 30 min | 8.8 min [8.8] | 8.3 min [8.3] | PASS |
| unlocks in the first hour | ≥ 2 | 14.5 [8] | 14 [14] | PASS |
| median gap | ≤ 40 min | 16.5 min [16] | 16.6 min [16.8] | PASS |
| longest gap | ≤ 150 min | 119 min [118.6] | 137.2 min [127.7] | PASS |
| Board feats at 20 h | **15-21** (was 12-19) | 21 [21] | 21 [21] | PASS |
| kinds reached | 8 of 8 | 8 [8] | 8 [8] | PASS |
| Reaper | ≤ 2 h | 0.7 h [0.6] | 0.6 h [0.6] | PASS |
| Bastion | ≤ 3.5 h | 1.0 h [1.1] | 1.1 h [1.3] | PASS |
| Specter | 4-7 h | 4.3 h [4.7] | 4.7 h [5.5] | PASS |
| Sovereign | 8-13 h | 9.8 h [10.6] | 10.9 h [11.6] | PASS |
| players with all 5 ships by 13 h | ≥ 8 of 10 | 10 [10] | 10 [10] | PASS |
| Hardpoints P1 / W1 / A1 / P2 / W2 / A2 | ≤ 2.5 / 4 / 5 / 6 / 8 / 10 h | 1.0 / 1.3 / 1.8 / 2.9 / 4.7 / 7.7 h [A2 8.4] | 1.0 / 1.3 / 1.9 / 3.1 / 5.2 / 8.6 h [A2 9.3] | PASS |
| equipped ability level at 10 h | ≥ 4 | 10 [9.3] | 9 [9] | PASS |
| equipped ability level at 20 h | ≥ 7 | 10 [10] | 10 [10] | PASS |
| R check: coins per ge over 20 h | ≤ R = 120 | 88.9 [81.6] | 82.6 [73.9] | PASS; R stays 120 |

```sh
node tools/bot/pacing.js --lib pc6,pc6r,pc6x     # the final build's 160-run library
node tools/bot/pacing.js --lib pc6,pc6r          # its 96-run spec set
```

### What was tried (scratch copies; n = 40 = seeds 1-8 × 5 ships unless stated)

**Ability Tune: deal chance and bot value** (item 1; `late35`, solo Meteor at `mid35`'s base). The chance is per equipped
ability with stacks left, per dealt hand, from wave 31.

| deal chance | Meteor cooldown (Lv 0 → 10) | bot's Tune value (damage / Chrono / Midas) | Tune stacks per `late35` run | `late35` ratio | solo Meteor Lv 10 |
|---|---|---|---|---|---|
| none (tuned build) | 13.2 → 9.25 s | 8 / 4 / 4 | 0 | 0.63 [0.58-0.68] | 14.5% |
| 0.15 | 13.2 → 9.25 s | 8 / 4 / 4 (12.1) | 0 | 0.62 | — |
| 0.15 | 13.2 → 9.25 s | 49 / 35 / 12 (an ultimate's level card) | 0.6 | 0.64 | — |
| 1/3 | 13.2 → 9.25 s | 49 / 35 / 12 | 1.45 | 0.70 [0.65-0.76] | 15.7% |
| 1/3 | 13.2 → 9.25 s | 55 / 41 / 12 | 3.3 | 0.87 [0.80-0.95] | — |
| 0.10 | 13.2 → 9.25 s | 55 / 41 / 12 | 0.9 | 0.67 [0.63-0.72] | 15.4% |
| 0.15 | 13.2 → 9.25 s | 55 / 41 / 12 | 2.0 | 0.72 [0.67-0.79] | 15.6% |
| 0.15 | 14 → 9.8 s | 55 / 41 / 12 | — | 0.75 [0.69-0.81] | 14.9% |
| 0.20 | 14 → 9.8 s | 55 / 41 / 12 | — | 0.76 [0.71-0.82] | 15.2% |
| 0.15 | 13.2 → 9.25 s, `flMax` 4.0 | 55 / 41 / 12 | — | — | 13.1% |
| 0.15 | 14.5 → 10.5 s | 55 / 41 / 12 | — | — | 13.0% |
| 0.20 | 14.5 → 10.5 s | 55 / 41 / 12 | — | — | 13.1% (n = 80) |
| **0.20 (shipped)** | **14.2 → 10 s** | 55 / 41 / 12 | 2.2 | **0.75** [0.68-0.81] | **14.2%** (n = 80: 14.3%) |

**One-category hands: the bot's Tune value before wave 31** (item 2; `early35`, n = 80 = seeds 1-40 × Vanguard, Reaper):

| build, bot | cadence, all w40 runs | Reaper alone | clear |
|---|---|---|---|
| item 1 only | 26/36 = 72% | 15/24 = 63% | 40% |
| items 1 + 2, Tune 55 at every wave | 16/24 = 67% | 10/17 = 59% | 29% [20-39] |
| **items 1 + 2, Tune 8 / 4 before w31, 55 / 41 / 12 from w31 (shipped)** | **26/30 = 87%** | **20/23 = 87%** | 35% [25-46] |

At 55 the bot spends a Tempest Lv 2's three Tune stacks on the first three one-category hands, and the stat-only hands
come back.

**The Sovereign** (item 3; `mid35`, Sovereign × seeds 1-48; the details are in the spec, 18.4 item 3):
- Base Skip back, then base Skip and Reroll back: 10/24 = 10/24 = 10/24 (seeds 1-24), identical runs. The bot never skips or
  rerolls a four-card hand, so Decree's trade-offs are inert at its level. Decree is unchanged.
- Items 1-2 against the tuned build: the deaths move to w31-40, but the deal draws new random numbers from w31, so the pairs
  are matched only to w30. A Tune deal gated at Lv 5 (never at `mid35`), and a bot that never takes a low-level Tune, were
  tried; neither helps. Pooled, deal on against deal off: 10 against 4 discordant runs, p ≈ 0.18.
- Late-wave metrics (w31-40, seeds 1-24): DPS ÷ incoming HP per second is 0.98-1.05 for every ship, but the Sovereign takes
  4.5% of its max HP per second (Bastion 1.0, Vanguard 1.7, Specter 2.1, Reaper 2.3).

| `SHIPS.sovereign.mods` | Clear (seeds 1-48) | Damage taken, w31-40 |
|---|---|---|
| damage +10%, speed −10%, pickup −30% (before) | 29/48 = 60% [46-73] | 4.5% max HP/s |
| pickup −15% | 31/48 = 65% [50-77] | — |
| **pickup −15%, speed −5% (shipped)** | **36/48 = 75%** [61-85]; 96 runs 70/96 = 73% [63-81] | 3.4% |
| pickup −15%, speed −5%, damage +15% | 34/48 = 71% [57-82] | — |

**Threat 10 and Overflow** (item 4; `strong35 --rungs 10`, seeds 1-8 × 5 ships): with Overflow 15/40, `--overflow off`
the same 40 runs (identical kills per wave, coins and last wave: no Threat 10 hand ever held an Overflow card), no ability
(`--abil ,`) 13/40.

### Not met, and why (details: spec 18.4)

| check | after | why | recommendation |
|---|---|---|---|
| `mid35` 70-90% at the spec's n = 40 | 98% [87-100] | seeds 1-8 are a lucky draw for the Sovereign (8/8; 75% over 48 seeds). The rate sits at the band's top: 91% at n = 80 (the tuned build also read 91%), 89% [84-92] at n = 240 | read `mid35` at n ≥ 80, as `vet35` is, or raise the band's top; no game change made |
| `mid35` spread ≤ 25 pp | 25 pp [12, 39] at 48 per ship; 27 pp against the 96-run Sovereign | the Sovereign still takes about 1.5× the damage of the next-worst ship in w31-40 (3.4% of max HP per second against 2.3%) | owner call: speed −5% → 0, or +10% hull (damage does not help) |

To watch: at Threat 10 the paired seeds 1-4 read 30% against the tuned build's 50% (−20 pp [−45, +5], 2 against 6 runs,
not significant). Threat 10 deals two-card hands, and item 2's swap acts on every such hand that holds one category; no run
matches the tuned build at w30. The new band (30-60%, n = 40) holds: 38% [24-53], 33% without abilities.

### Verification (final build)

| check | result |
|---|---|
| `saves.js` | every fixture PASS (fresh, p2mid, p1a, v1, sovereign, veteran, sup, B actions, failure injection, downgrade). The sovereign fixture now expects the new mods (+10% damage, −5% speed, −15% pickup); it still expected −10% / −30% |
| `tools/shot.js` phone / phone360 / landscape / desktop | 0 errors, 0 failed checks (layout, gem text, the coin-offer check and the Store line-up) |
| `dailies.js` | PASS, 30 days × 4 saves |
| `dpsbench.js` | PASS (1/60 vs 1/120 within 8% for every build), no page errors |
| `soak.js --waves 40 --abil all --purity`, 5 ships | PASS, 0 errors, purity PASS; max alive 72-201 |
| `soak.js --ship reaper --waves 40 --nofiller 35 --hp 0,1,0 --abil tempest:2` | PASS: 46 hands before w35, all real decisions, none single-category, none with a filler |
| `soak.js --waves 60 --rung 10 --abil all --purity` | PASS to w60, 0 errors, max alive 203 (≤ 205), purity PASS |
| `python3 build-standalone.py` → `nova-survivor.html` over `file://`, every other request aborted | boots at 360×640 and 1280×800 (fonts inlined, 0 requests aborted), the Store sells no coins, the Hangar shows the Sovereign's +10% DMG / −5% SPEED / −15% PICKUP, a run starts and plays; 0 errors |
| the bot runs behind these tables (3,114, scratch copies included) | 0 page errors; 6 stalls (a wave over `--maxWaveTime`, counted as a non-clear) |

## Release fixes (review, 2026-12-20)

Details: spec section 20. Run tags in `runs/` (not committed): `rf` = the B1 build (1bf3c5f + Sovereign +10% hull),
`rf0` = the Sovereign on the same seeds without the hull (1bf3c5f), `rfh` = re-runs on the final build, `dlyrf` = dailies.
Intervals: Wilson for rates, Newcombe / paired for differences, bootstrap over runs for shares and ratios.

### B1: the Sovereign, +10% hull (`mid35`, new seeds 149-196, 48 runs per ship, 0 errors)

| Ship | Clear |
|---|---|
| Vanguard | 46/48 = 96% [86-99] |
| Reaper | 45/48 = 94% [83-98] |
| Bastion | 48/48 = 100% [93-100] |
| Specter | 44/48 = 92% [80-97] |
| Sovereign, +10% hull | 34/48 = 71% [57-82] |
| Sovereign without it (`rf0`) | 31/48 = 65% [50-77]; paired +6.2 pp [−7.2, +19.7] (7 against 4) |
| spread, best − worst (≤ 25 pp) | 29 pp [16, 43]: **not met** (owner call, spec 20.3) |
| all ships | 217/240 = 90.4% [86-94] (band 70-90%) |

### Gates on the final build (seeds 101-108 × 5 ships, n = 40 each, 0 errors)

| Gate | Result |
|---|---|
| `late35` clear / all abilities (5-25%) / ratio (≥ 0.7) | 40/40 [91-100] / 14.6% [13.8-15.5] / 0.76 [0.70-0.82] |
| solo Meteor Lv 10 (≤ 15%) | 13.6% [12.8-14.3] |
| Midas Lv 10 against `solo:none`, paired (≤ +30% coins/min) | +27.6% [+22.1, +33.7]; medians +27.5% [+23.3, +36.0]; clear 34/40 against 30/40 |

### Skip starts after G2 (`vet35` + `mid`, seeds 1-16, n = 32 per start, 0 errors)

| Start | Before (f2ee911) | After |
|---|---|---|
| w11 | 72% [55-84] | 91% [76-97] (+18.8 pp [−0.7, +37.1]) |
| w21 | 38% [23-55] | 84% [68-93] (+46.9 pp [+23.3, +63.9]) |
| w31 | 31% [18-49] | 44% [28-61] (+12.5 pp [−10.8, +34.0]) |

### Verification (final build)

| check | result |
|---|---|
| `saves.js` | every fixture PASS (fresh, p2mid, p1a, v1, sovereign with the new mods, veteran, sup, B actions, failure injection, downgrade with 25 and 2,025 gems, shapes) |
| `tools/shot.js` phone / phone360 / landscape / desktop | exit 0, 0 errors, 0 failed checks |
| `dailies.js` | PASS, 30 days × 4 saves (12 fresh runs, 0 errors) |
| `soak.js --ship sovereign --waves 40 --abil all --purity` | PASS, 0 errors, purity PASS, max alive 117 |
| determinism | 10 `mid35` re-runs on the final build (seeds 149 and 153, every ship) match the `rf` runs wave for wave |
| `python3 build-standalone.py` → `nova-survivor.html` over `file://` | 360×640 and 1280×800: boots as v2.2, a run plays, the Store sells no coins, the Sovereign shows +10% HULL; 0 outside requests, 0 errors |

## Phase 4 · B (release 2.4, 2026-12-22)

Spec `docs/phase4-breadth-and-cadence.md` 4.3 and 4.5, as built in 4.3.12 and 4.5.8.

```sh
node tools/bot/weekly.js && node tools/bot/flightlog.js                    # every rule of the weekly and of the Flight Log
node tools/bot/bot.js --profile weekly --weekly 2027-W03 --seed 1          # the bot flies one weekly
node tools/bot/batch.js wkfin weekly 1,2,3,4,5,6 40 --weeks 2026-W51,2026-W52,2026-W53,2027-W01   # … several, with every seed
node tools/bot/analyze.js wkfin weekly --summary --wk                      # medals per week, ship, mutator and twist, and the four gates
node tools/bot/soak.js --weekly 2026-W52 --looks                           # a weekly through its finale, one look of every kind on
node tools/bot/soak.js --ship vanguard --waves 60 --looks                  # any soak with looks
node tools/bot/pacing.js --lib pc6,pc6r,pc6x --weekly 90                   # unlocks and Flight Log marks over 20 h; 90 = bronze + silver + gold
node tools/bot/flightlog.js --perf                                         # what the looks cost in time per frame (alone, no other job running)
node tools/bot/monkey.js --seeds 1,2,3                                     # random taps
```

The profile `weekly` is a new player's save; the week lends the ship, the coin tracks, the weapons and the ability, so the
loadout flags do nothing. `rec.wk` in the run log (version 5) and the `weekly` block of a run file hold the week, the score and
the medal.

### Medal bands (72 runs = 12 weeks × 6 seeds, tag `wkfin`, 0 page errors)

| Medal | Share | Band |
|---|---|---|
| Bronze (wave 11) | 100% | 85-100% |
| Silver (wave 21) | 82% | 50-85% |
| Gold (wave 31) | 40% | 15-50% |
| Platinum (a clear) | 11% | 2-20% |

Score quartiles 23,186 / 27,316 / 37,572; 9.4 game minutes in the median, clears 14.0. By ship (silver / gold / platinum): Bastion
75 / 8 / 0%, Reaper 83 / 67 / 44%, Sovereign 100 / 58 / 0%, Specter 67 / 44 / 0%, Vanguard 92 / 8 / 0%. All settings that were tried are
in spec 4.3.12.

### Verification (final build)

| check | result |
|---|---|
| `weekly.js`, `flightlog.js` | all PASS, on `index.html` and on `nova-survivor.html` |
| `saves.js` | every fixture PASS, also 2.4 → 2.3 → 2.4: points, looks and paints survive |
| `xfer.js` | all PASS (1,200 broken codes and 12 hostile ones refused), on `index.html` and on `nova-survivor.html` |
| `billing.js`, `net.js` | all PASS; 0 requests in 21 screens, a weekly and 12 runs; every kind of event in the table was made |
| `tools/shot.js` phone / phone360 / landscape / desktop | exit 0, 0 errors, 0 failed checks |
| `dailies.js` | PASS, 30 days × 4 saves |
| `soak.js`, each with one look of every kind on | PASS, 0 errors: Vanguard to wave 60, Sovereign at Threat 6 to wave 45, the weekly 2027-W03 to its finale |
| `pacing.js --lib pc6,pc6r,pc6x --weekly 90` | PACING PASS (figures in spec 4.5.8) |
| `monkey.js --seeds 21,22,23,24` | PASS, 10,000 random actions |

### Notes for the next tuner

- `soak.js --ship reaper --waves 40 --nofiller 35` can fail by a single hand: a filler card just before wave 35. Over 6 seeds,
  2.3 failed once (seed 1, wave 33) and 2.4 never; an earlier 2.4 run failed on seed 7 and passed when repeated. The pilot of a soak
  does not replay exactly, so judge this check over several seeds.
- Two identical fights differ by about 5% in frame time here, so the gate for the looks counts draw calls and only reports the time.

## Release 2.5 (2026-12-23)

Three owner requests: a ship's bonuses and penalties are base stats, a Normal and a Wide view, no wave skip. Rules and numbers are in
`docs/phase5-maps.md` 5.1-5.3.

```sh
node tools/regress.js                                                          # every release check, split into 70 independent parts
node tools/bot/shipstats.js                                                    # what each card gives each ship
node tools/bot/view.js                                                         # both views at four screen sizes
node tools/bot/perf.js                                                         # what a frame costs in both views (alone)
node tools/bot/batch.js k1 mid35 $(seq -s, 149 196) 40 --ships vanguard,reaper,bastion,specter,sovereign
node tools/bot/batch.js vw25 mid35 $(seq -s, 149 196) 40 --ships vanguard,sovereign --wide     # … the same flights in the Wide view
```

### The ships after "base stats" (`mid35`, seeds 149-196, 48 runs per ship, 0 page errors)

| Ship | Factor on upgrades | Cleared before (2.4) | Cleared now | 95% interval |
|---|---|---|---|---|
| Vanguard | none | 96% | 96% | 86-99% |
| Reaper | damage ×1.05, hull and regen ×0.8 | 94% | 92% | 80-97% |
| Bastion | damage ×0.85, hull and regen ×1.4 | 100% | 100% | 93-100% |
| Specter | hull and regen ×0.9, crit ×1.1 | 92% | 96% | 86-99% |
| Sovereign | damage, hull and regen ×1.1 | 71% | 71% | 57-82% |
| All | | 90.4%, spread 29 pp | 90.8%, spread 29 pp | |

Boss medians 15 / 25 / 33 s, finale 86 s, 624 coins a minute. The rule moves no ship outside its interval, so no other number was
changed. The Sovereign stays the hardest ship to clear with. In ten waves it loses 17% of a hull on average, the Vanguard, Reaper and
Specter 11-12%, the Bastion 7%.

### Normal against Wide (`mid35`, the same 48 seeds, Vanguard and Sovereign)

| | Normal | Wide, first version | Wide, as released |
|---|---|---|---|
| Cleared | 80 of 96 | 33 of 48 (Normal on these seeds: 41) | 79 of 96 |
| Coins a minute, median | 626 | 610 (647) | 628 |
| Kills, median | 6,990 | | 6,978 |
| Wave-10 boss / finale, median | 13.8 / 96.6 s | | 15.4 / 97.3 s |

The first version let every hostile outside the normal ring hurry in, also those the pilot had left behind, and moved stragglers ahead
at another distance. Now only newcomers hurry, and the distances follow the view. Of the 96 pairs, 12 were cleared only in Normal and
11 only in Wide: a difference of −1 point, 95% interval −11 to +9. The bot reads the game's state and not the picture, so this says
nothing about how much a person gains by seeing more.

### Checks for 2.5 (9ca79c1, 2026-12-23)

| check | result |
|---|---|
| `tools/regress.js --lanes 3` | all 53 parts PASS in 870 s: pictures in four sizes with 0 errors, 10,000 random actions, every screen and 12 full runs without a request, transfer code, purchases, save fixtures, weekly, Flight Log, soaks, dailies, DPS bench, ship stats, views; the standalone file as well |
| `perf.js` | PASS: 24.5 ms a frame in Normal, 18.2 ms in Wide; at full range 19.5 and 9.4 ms (software rendering, no GPU) |
| `flightlog.js --perf` | PASS: every ship look on adds 1.3% draw calls and 3.4% frame time at wave 36 with 150 enemies |
| `pacing.js --lib pc6,pc6r,pc6x --weekly 90` | PACING PASS |

The first full pass found three failures, all from the refund notice of the removed wave skip: it held the message line for five
seconds, so "Code copied" and "Saved as file" stayed unanswered, and it moved the login popup behind the point where two tests
expected it. Priority messages now hold the line only during a run.

## Release 3.0 (2026-12-23): maps

A map is a row in `MAPS`: the Frontier is the game as it was, the Veil brings its own hostiles, bosses, finales and backdrops. Rules and
numbers: `docs/phase5-maps.md` 5.4.

```sh
node tools/bot/maps.js                                                         # rules, foes, bosses, records, menu (--only …, --file nova-survivor.html)
node tools/bot/bot.js --profile mid35 --seed 157 --map veil                    # one flight on the Veil; batch.js takes --map too
node tools/bot/batch.js v7 mid35 $(seq -s, 157 180) 40 --ships vanguard,reaper,bastion,specter,sovereign --map veil
node tools/bot/soak.js --map veil --waves 60
node tools/bot/perf.js --maps frontier,veil                                    # what a frame costs on each map (alone)
```

`bot-inpage.js` reads the marks of the Veil's attacks (rings, lanes, coils, arms, dark spots) and the traits (wakes, tendrils, dives): the pilot
avoids what a person can see coming. `NOVA.p5.hit()` names the last hit, so a run's record holds the damage by cause.

### The Veil against the Frontier (`mid35`, five ships, 0 page errors)

| Batch | Seeds | Runs | Cleared | What changed before it |
|---|---|---|---|---|
| k1 (Frontier, 2.5) | 149-196 | 240 | 91% | |
| v5 | 149-156 | 40 | 88% | tuned on these seeds |
| v6 | 157-180 | 120 | 78% | nothing: fresh seeds |
| v7 | 157-180 | 120 | 84% | Spitter, Grasper, rings, star and slam lighter; 55% fewer escorts in boss waves |
| v8 | 181-204 | 120 | 79% | Spitter, Urchin, Angler, Leviathan lighter again |
| v9 (as released) | 205-228 | 120 | 86% | all damage on this map ×0.9 |

Tune on some seeds, prove on others: the eight tuning seeds flattered the map by ten points. The gates and all results are in
`docs/phase5-maps.md` 5.4.5 and 5.4.6.

### Checks for 3.0 (d2fd140, 2026-12-23 and 24)

| check | result |
|---|---|
| `tools/regress.js --lanes 3` | all 64 parts PASS in 16 minutes. New: the Veil's rules, hostiles, bosses, records and menu, and a soak on it to wave 60; pictures in four sizes, 10,000 random actions, 12 full runs without a request, transfer code, purchases, save fixtures, weekly, Flight Log, dailies, ship stats, views; the standalone file as well |
| `perf.js` | PASS: 15.2 ms a frame in Normal, 12.0 ms in Wide; at full range 11.2 and 5.9 ms (software rendering, no GPU) |
| `perf.js --maps frontier,veil` | PASS: a frame on the Veil takes 1.06 times one on the Frontier (limit 1.35) |
| `flightlog.js --only draws`, `--perf` | PASS: every ship look on adds 3.6% draw calls and 3.4% frame time at wave 36 with 150 enemies |
| `pacing.js --lib pc6,pc6r,pc6x --weekly 90` | PACING PASS |
| the Frontier against 2.5 | five full runs, one per ship, are equal in every recorded value (about 3,100 each) |

Two tests had to be made reliable. The refund check waited for fixed times and failed once on a busy machine; it now waits for the notice, at
most 8 seconds. The look test counted draw calls in too few fights: +1.3% for 2.5 and +6.7% for 3.0, although both draw exactly
the same in the same fight. `draws` now compares 112 pairs in eight fights, off, on, on, off (2.5: +3.2%, 3.0: +3.6% and +3.8%), and
needs no quiet machine any more.

## Release 3.1 (2026-12-24): the bonus map "Last Line"

Rules and numbers: `docs/phase5-maps.md` 5.5.

```sh
node tools/bot/maps.js --only line,linebosses                                  # field, squads, dives, traits, loot, a turned phone; all 19 bosses and finales
node tools/bot/batch.js l9 mid35 $(seq -s, 157 180) 40 --ships vanguard,reaper,bastion,specter,sovereign --map line
node tools/bot/bot.js --profile mid35 --seed 157 --map line --line '{"hp":[[1,1],[40,1.6]]}'   # one flight with other numbers of LNQ (batch.js passes it on)
node tools/bot/soak.js --map line --waves 52 --abil all --wpool all --hp 2,2,2
node tools/bot/perf.js --maps frontier,veil,line                               # alone
```

On this map the pilot is `decideLine()` in `bot-inpage.js`: it strafes in its strip, lines up targets (first of all what is about to get past it),
dodges shots, dives and marked attacks and collects what falls. It judges the whole way of a move and may stop half-way: a gap between two
marked lanes can be narrower than one step.

### Last Line against the other maps (`mid35`, five ships, 0 page errors)

| Batch | Seeds | Runs | Cleared | What changed before it |
|---|---|---|---|---|
| k1 (Frontier) | 149-196 | 240 | 91% | |
| v9 (the Veil) | 205-228 | 120 | 86% | |
| b1 | 149-156 | 40 | 78% | |
| b3 | 165-172 | 40 | 90% | bosses eased |
| b4 | 173-180 | 40 | 70% | hull up in waves 12-29 |
| b5 | 173-180 | 40 | 90% | hull ×2 in waves 12-16, ×1.35 at wave 25 |
| p1 | 181-204 | 120 | 85% | nothing: fresh seeds. All six losses in the finale were the Abyss Queen's |
| b6 | 181-188 | 40 | 88% | a breakthrough costs points of hull instead of a share |
| b7 | 189-196 | 40 | 93% | the Queen's star lighter; hull ×1.55 at wave 25 |
| b8 | 189-196 | 40 | 75% | hull ×1.7 at wave 25 |
| p2 | 205-228 | 120 | 76% | hull ×1.62; the loop out of the formation has one size |
| p3 (as released) | 229-252 | 120 | 85% | hull ×1.45 |

Two kinds of weaker accounts flew the candidates as well: `early35` (seeds 1-20 and 21-40, Vanguard and Reaper) and `fresh35` (30 seeds). The gates and
all results are in `docs/phase5-maps.md` 5.5.5 and 5.5.6.

Two checks were wrong, not the game. "The rest of a full formation dives" looked once after nine seconds, when nearly all of them were already
home; it now watches the whole flight. The boss test counted a called diver that got home as a hit of the boss, although its pilot has no weapons;
it now checks that such a diver takes at least 1.2 s. One rare failure was real: dives that ended beyond the side of a phone's screen.

`perf.js --maps` measured one crowd, and that was luck: the same build gave the Veil ×0.99 to ×1.69 of the Frontier's frame time, depending on how
many large hostiles were alive (without a graphics chip the painted area is the cost). It now takes 24 crowds from twelve waves and compares each
with the Frontier's crowd of the same moment: ×0.74 to ×1.18 for the Veil in 3.0 and 3.1 alike, ×0.73 to ×0.95 for Last Line.

### Checks for 3.1 (42ced88, 2026-12-24)

| check | result |
|---|---|
| `tools/regress.js --lanes 3` | all 70 parts PASS in 17 minutes. New: the bonus map's field, squads, dives and loot, its 19 bosses and finales, and two soaks on it (52 waves; threat 10 in Horde mode); random input, pictures and the save, network and transfer checks cover it too |
| `maps.js --only line` | 28 of 28 repeats PASS (before its two fixes about one in nine failed) |
| `perf.js --maps frontier,veil,line` | PASS: a frame costs ×1.18 on the Veil and ×0.90 on Last Line (limit 1.35) |
| `perf.js` | PASS: 12.8 ms a frame in Normal, 10.4 ms in Wide; at full range 9.1 and 4.8 ms (software rendering, no GPU) |
| `flightlog.js --perf` | PASS: every ship look on changes the frame time by 0.4% |
| `pacing.js --lib pc6,pc6r,pc6x --weekly 90` | PACING PASS |
| the Frontier and the Veil against 3.0 | six full runs: equal in every recorded value (about 3,150 each), except for the Veil's finale. A run now draws one number out of 84 instead of 12, so the same seed can meet another of the three; each still comes in a third of the runs |

## Release 3.3 (2026-12-25): the hostiles move

How it works, rules for new hostiles, memory and time per picture: `docs/animation.md`.

```sh
node tools/bot/anim.js                                                         # all eleven parts, about four minutes
node tools/bot/anim.js --only bodies,waves                                     # no two bosses alike: the table, the pictures, the real game to wave 120
node tools/bot/anim.js --only levels,crowd                                     # what a slow device gives up, and in which order
node tools/previews.js                                                         # the pictures of the README, drawn by the game
```

Lessons for the next tests of this kind:

- **Seeded flights need their own clock.** Some effects read the real time to keep to their budget and then ask `Math.random()` less often. On a busy
  machine three of eighteen flights "differed" from 3.2 although nothing had changed. With `performance.now` and `Date.now` in the hands of the
  test all 54 were equal.
- **A test that can fly zero seconds passes.** Called without a duration, the first comparison said "equal" about empty flights. It now fails on them.
- **Bake before measuring.** A run stepped in one go has no idle time, so the moving parts never came and `perf.js` measured still pictures.
  It bakes first now and prints how many layers it painted.
- **Compare builds in turn, with the same crowd.** Whoever runs second is faster on this machine, and a page that is stepped more often has more
  hostiles on it.
- **Measure the exception, not only the rule.** "At the lowest level only bosses and elites move" cost nothing in a crowd with four elites. The real
  director puts 58 to 67 elites into a full field of 200 at Threat Level 10, and there a picture took 1.4 times as long as in 3.2. The part `crowd`
  has a field of nothing but elites now.
- **A helper that tidies up can tidy away what the check waits for.** The refund check of `billing.js` failed once in this regression. After a restart
  the login popup comes after 1.8 s and the refund notice after 2.5 s; the helper closes everything twice, and when it began 150 to 300 ms late its
  second sweep clicked the notice away. Found by moving its start in steps of 50 ms.

### Checks for 3.3 (887958d, 2026-12-25)

| check | result |
|---|---|
| `tools/regress.js --lanes 3` | all 115 parts PASS, 114 of them in the first round (29 minutes), the last one after the fix of its helper. New: twelve parts `anim-*`, on the page and on the single file |
| `anim.js`: bodies | 42 creatures in three looks. The layers at rest cover at least 72% of the still picture. No two of the 19 bosses look alike; the nearest are The Warden and The Abyss Queen with 83 to 85% of their outline in common (limit 86% with like colours, 93% in any) |
| `anim.js`: waves | all boss waves to 120 on every map, 288 bosses: no two sector bosses of a map share a body |
| `anim.js`: poses, crowd, levels | 35,784 poses with odd values. Most layers in a picture by level: 570 / 153 / 0, in a field of nothing but elites 640 / 220 / 0. A device that is a little too slow has given up everything after 15 s, a fast one has everything back after 52 s |
| flights against 3.2 | 54 flights of 60 s, three maps, three looks, from waves 1 to 49, with the same clock: every number equal |
| `perf.js` | PASS. Original: Normal 12.4 ms, Wide 11.8 ms (×0.95), at full range 8.2 and 6.7 ms (×0.82). Comic ×1.08 and ×0.88, Tarot ×0.97 and ×0.89 |
| `perf.js --looks comic,tarot --maps frontier,veil,line` | PASS: the printed looks cost ×0.64 to ×0.96 of the original on the same map (limit 1.35) |
| `flightlog.js --perf` | PASS: every ship look on changes the frame time by -1.3% |
| Auto in real time, 80 to 160 hostiles after five calm seconds, 3.2 and 3.3 | both end at the same quality level: 2 on the bare machine, 3 with the processor slowed to a quarter. 3.3 gives up the parts one to six seconds after the crowd arrives |
| an older browser | without `requestIdleCallback`, `roundRect`, `letterSpacing`, `Array.at`, `replaceAll`, `Object.fromEntries`: run, maps and falls PASS |
| broken on purpose | 16 faults in copies of the game, all found |
| not checked | a real phone with its graphics chip, Safari |

## Release 3.4 (2026-12-25): weapons and ultimates with a face of their own

What each of the 51 kinds looks like, how it works, rules for new ones: `docs/arms.md`.

```sh
node tools/bot/arms.js                                                         # ten parts, about four minutes
node tools/bot/arms.js --only kinds,shapes                                     # no two kinds alike: tables, icons, outlines
node tools/bot/arms.js --only seen                                             # hostile shots and the ship stay visible in the thick of it
node tools/bot/arms.js --only speed --look comic --old ../nova-3.3             # alone on a quiet machine: a picture against another build
node tools/previews.js --only arms --look comic                                # the sheet of all 51 kinds, drawn by the game
```

Lessons for the next tests of this kind:

- **Effects may not take their chance from the flight.** The effects asked `Math.random()`, more often at a higher level of detail, so a seeded flight went
  on differently on a slow phone. They have a source of their own now, and a flight with `arms.js` drawing nothing at all gives the same numbers.
- **Let the game say what it draws.** The part `play` flies the real game with one weapon at a time and listens at every function of `arms.js`: each must hear
  the name of that weapon and no other. An evolution that announces itself as its base (planted on purpose) is caught there; in a picture it is easily
  missed.
- **Compare outlines, not pictures.** Two rings in two colours differ in every pixel and still look alike. In one ink, at the best of 36 angles, they do not.
- **A check of the middle is no check of the whole.** "No blow covers the ship" compared a small square in the middle of the hull and passed while wedges
  flew over her wings. It compares every solid pixel now, and four calls and blows had to go below her.
- **One drawing is no measurement.** The same code cost ×1.24 in one run and ×1.42 in the next. Each picture is drawn twice now and the better time counts:
  a hiccup of the machine is no cost of the game.
- **Time the calls, not the functions.** Hooks round `stroke`, `fill` and `drawImage`, set before the page loads, gave the cost of every line of code. Ten
  crescent blades cost more than all rings together, because half of each picture was empty edge. Other things that cost more than they show: round
  line ends (twice a square one), a screen of dots under each blade (as much as the blade), a big picture of something thin (three times its outline).
- **A fixed seed proves nothing by itself.** With the effects off the flight's chance, every seeded flight is another one than in 3.3, and `maps.js --only
  bosses` failed: a pilot who reads the marks was hit by 4 of 6 coils. In 24 flights a version it is 43 % in 3.3 and 44 % in 3.4: the old seed had been a lucky
  one. A first flight over the limit is now a reason for seven more, all eight are judged together, and each starts from its seed after the menu, which used
  to take a different number of chances each time. A coil that reaches further than its mark (planted) still fails.
- **What is made in time slices differs from run to run.** A turned sprite is baked for at most 8 ms a picture and the nearest angle stands in until then, so
  "painted exactly as before" failed in one run of four (`anim.js --only crowd`). The test bakes the angles before it compares.

### Checks for 3.4 (910373d, 2026-12-25)

| check | result |
|---|---|
| `tools/regress.js --lanes 3` | 122 of 125 parts PASS in the first round (29 minutes). The other three were faults of the tests (the last two lessons above); after the repair all 125 PASS. New: ten parts `arms-*`, two of them on the single file |
| `arms.js`: kinds, shapes | 42 kinds, 34 icons. The two icons with most in common are Sunder Pulse and Permafrost (55 %), the two marks Piercing Lance and Prism Array with Chain Arc (70 %), the two shields 68 % of their outline |
| `arms.js`: play | every kind alone in the real game, in three looks, page and single file: its shots, marks and blows carry its own name. The smallest covers 0.3 % of the screen (Scatter Cannon), the largest 44 % (Meteor Strike) |
| `arms.js`: seen | 1,280 hostile shots a look in the thick of it, contrast to what lies round them: middle 62 / 68 / 70 (Original, Comic, Tarot), the worst twentieth 36 / 52 / 54. 22 blows and calls, none covers the ship |
| `arms.js`: odd, levels, memory, ready, cut | 48,384 drawings with odd values. Marks and pieces at most 46 / 90 / 160 / 260 by level (700 with a call). 151 pictures, 2.4 to 4.4 MB. The solid sprites the ship and her abilities need are baked at the menu, a dragon once the swarm is picked. 58 sprites and 53 small pictures cut without losing a pixel |
| seeded flights | 48 comparisons over 10 s with the Original look at the highest level: Comic, Tarot at the middle level with Reduced effects, the lowest level, nothing drawn at all. Every number equal. Against 3.3 with its effects on a chance of their own: twelve comparisons over 15 s, equal |
| `arms.js --only speed` against 3.3 | a picture with six weapons and three calls: evolved ×1.12 / ×1.23 / ×1.15 (Original, Comic, Tarot), with forks ×0.78 / ×1.14 / ×0.93, lowest level ×0.90 and ×0.80 |
| `perf.js` | PASS. Original: Normal 10.9 ms, Wide 10.9 ms (×1.00), at full range 7.4 and 6.3 ms (×0.85) |
| `perf.js --looks comic,tarot --maps frontier,veil,line` | PASS: the printed looks cost ×0.53 to ×0.93 of the original on the same map (limit 1.35) |
| `flightlog.js --perf` | PASS: every ship look on changes the frame time by 2.2 %, within the swing of the machine |
| the three finales of the Veil, 3.3 and 3.4 | 72 flights a version, the pilot reads the marks: hit by 43 and 44 % of the Leviathan's coils, 28 and 25 % of the Queen's rings, by nothing else |
| an older browser | without `requestIdleCallback`, `roundRect`, `letterSpacing`, `createConicGradient`, `Array.at`, `replaceAll`, `Object.fromEntries`: all weapons, forks, evolutions, ultimates and variants fly in three looks |
| broken on purpose | 16 faults in copies of the game, all found (14 for `arms.js`, one for the bosses, one for the crowd) |
| not checked | a real phone with its graphics chip, Safari |

## Release 3.5 (2026-12-25): unlocks in order

The list of everything that is unlocked, and how: `docs/unlocks.md`.

```sh
node tools/bot/saves.js --only kinds                          # 15 saves of 3.4 and their first two starts in 3.5
node tools/bot/themes.js --only earn                          # the looks: old saves, locked tiles, a real clear on each map
node tools/bot/pacing.js --lib g35,g35r,g35x --goals          # when each mission step, feat and mastery goal is reached
node tools/bot/pacing.js --lib g35,g35r,g35x,g35veil,g35line --goals --maps 2,1,1    # the same with all three maps flown
```

`--goals` is new. For every step of a mission track it gives the hour (median of the simulated players), how many flights the step took, and the share
of steps that needed only one. The model knows the two kinds of ultimate, Veteran's own rule and the looks. The library is the usual one (160 flights on
the Frontier) with legal pairs of ultimates, plus 58 flights on each of the other maps.

What the numbers said about the missions of 3.4 (library `g34`, 160 flights with the arms of 3.4):

| | 3.4 | 3.5 | 3.5, all maps |
|---|---|---|---|
| unlocks in 20 h (45-56) | 57 | 52 | 54 |
| longest time without one (150 min) | 211 min | 111 min | 109 min |
| Veteran's last step, Cryo Nova | never (0 of 10) | 9.5 h | 9.3 h |

Balance, old arms (3.4, up to three ultimates of any kind) against new ones (one weapon, one utility). Clear rate and median time of the finale:

| Account and place | 3.4 | 3.5 |
|---|---|---|
| every account with one ultimate, or with one of each kind already (84 flights) | — | the same flights to the last digit |
| late account, Frontier, Threat 0 (20 flights) | 100 %, 45 s | 100 %, 39 s |
| late account, Frontier, Threat 1-4 (16) | 100 % | 94 % |
| level-20 and level-30 accounts, Frontier (40) | 100 %, 58 and 37 s | 100 %, 63 and 36 s |
| strongest account, Frontier, Threat 8 (10) | 90 %, 111 s | 80 %, 118 s |
| late account, The Veil (10) | 100 %, 32 s | 100 %, 29 s |
| late account, Last Line (10) | 100 %, 58 s | 100 %, 45 s |

One flight in ten or sixteen is within chance, so no number was changed.

Lessons:

- **Ask of every goal when it is reached, not only whether it can be.** All tests of 3.4 were green while one ultimate of seven lay about 58 hours of play away (210 flights at 3.6 an hour). The unlock
  count at 20 hours hid it, because the model gave a point for a third slot at the same time.
- **A rule that pays for the number of flights pays for short flights.** Veteran counted every flight of four waves, so the best way was to end each one after
  80 seconds. It counts flights of ten waves now.
- **Old arms need the old tools.** `bot.js` can only carry legal pairs now. A comparison with 3.4 flies the exported build with its own `tools/bot`.
- **A first start in the wrong order.** `theme.js` reads the save before the page is painted, long before the game decides what is owned. A save whose list
  and whose worn look disagree showed the original at the first start and Comic at the second. The case came from the test's list of odd saves, not from play.


### Checks for 3.5 (e985004, 2026-12-25)

| check | result |
|---|---|
| `tools/regress.js --lanes 3` | first round 127 of 128 parts PASS (28 minutes). The other one was a real fault, found by `themes.js --only inks`: the label on an ultimate tile had a letter spacing of its own in Comic. The last round, on the final build: 128 of 129 in 1818 s; the other one (`themes-cards`) had measured an ultimate card in the first instant of its pop-in, at half its size. The test holds the cards still now; with it all 129 parts PASS |
| `saves.js --only kinds` | 14 saves of 3.4 and an empty one, two starts each: of each kind the better ultimate stays, a free slot takes the best one of the other kind, the 40,000 coins of the third slot come back once, junk in the slots goes, a prize of Master of Arms that was ready stays ready, the note comes once and a new player never sees it |
| a transfer code from the real 3.4 build | third slot bought, three ultimates equipped (two weapons), Comic worn; entered on a device with 3.5: 40,000 coins back once, the stronger weapon and the utility stay, Comic stays, the note comes once |
| `themes.js --only earn` | page and single file: 11 odd saves started twice; the locked tiles name the way and cannot be worn; the finale beaten on each of the three maps (waves skipped ahead) gives Comic, Tarot, nothing; "Wear it" |
| `themes.js --only cards` (new) | all 16 relics and the cards of all 7 ultimates in the three looks on twelve screens, page and single file. Its first runs found real faults: on 320×568 two names wider than their card and two ultimate cards higher than the screen, at 600×720 the buttons of the crate out of view |
| one flight from start to end | a middle account, steered by the bot from wave 1 to wave 40 on the Frontier: the victory card hands over Comic, "Wear it" puts it on |
| `pacing.js --goals` | PASS on all 23 checks, with the Frontier alone and with three maps |
| into Endless | 18 flights with three accounts: 17 clears, then on to waves 54 to 80 (four of them still alive at the time limit of the test) |
| `perf.js` | PASS. Original: Wide ×0.89 of Normal, at full range ×0.65 (limits 1.35 and 1.6) |
| `perf.js` against 3.4, ten rounds each in turn | 9.5 ms against 10.1 ms in Normal, 9.1 against 9.2 in Wide: no slower. One run alone says nothing here, the same build took 8.1 to 13.5 ms |
| `perf.js --looks comic,tarot --maps frontier,veil,line` | PASS: ×0.58 to ×0.93 of the original on the same map (limit 1.35) |
| `flightlog.js --perf` | PASS: every ship look on is within the swing of the machine (-4.1%) |
| the whole change since 3.4 read once more, line by line | no fault in the rules, but texts that were no longer true: a locked ultimate said "finish the Slayer mission" although a mission is one step of the track; "no paid boosts" and the tag PREMIUM although nothing of the kind is sold; ×2 Coins named to players who never owned it; "R4" for Threat 4; a record label cut on phones. All corrected before the last full regression |
| 20 flights of the pacing library flown again on the final build | Frontier, Threat 2 and 4, Veil, Last Line: the same to the last digit but for the version number and the time of day. The pacing, balance and Endless numbers hold |
| not checked | a real phone, Safari, the live page itself (blocked from the build machine; the files on `main` and the finished Pages run were compared instead) |

## Release 4.0 (2026-12-27): Arsenal

The rules, the looks and the result: `docs/arsenal.md`. This part is about how it was measured.

```sh
node tools/bot/weapons.js bench                               # damage per second of all 49 states of the seven weapons, half a minute
node tools/bot/weapons.js report '^g-'                        # had, level 7, evolved, when, what was missing, both forms side by side
node tools/bot/bot.js --profile early35 --ship bastion --aim orbit.bulwark --seed 1    # one planned flight: this weapon, this form, its partner and its passive first
node tools/bot/batch.js x mid35 1,2 40 --ships vanguard --know off                     # a pilot who has not solved a recipe yet
node tools/bot/forks.js                                       # the rules of 14 forms, what the cards promise, the choice with a partner missing, the deck, every card on 15 screens
node tools/bot/range.js                                       # the firing range: 35 states, and that it never touches a save
node tools/bot/guide.js                                       # the introductions, once each, and the Guide
node tools/bot/analyze.js mH early35,mid35 --summary          # new: under the summary, how many flights are lost in which sector
```

**The pilot has tastes now** (`--taste mixed`, the default). Until 3.5 it levelled its weapons in one fixed order, so every flight measured the same build
and the Orbs always came last. Now each seed draws an order of its own, and the weapon of the ship stands two steps higher. The yardstick of 3.5 below was flown again with it.

### How hard it is (472 flights, 0 page errors)

| Account and place | won 3.5 | finale | evolves | won 4.0 | finale | evolves |
|---|---|---|---|---|---|---|
| new, Frontier | 1 of 12 | 351 s | 8 %, 9.8 min | 1 of 18 | 87 s | 39 %, 3.9 min |
| small, Frontier | 6 of 36 | 107 s | 36 %, 7.1 min | 22 of 36 | 104 s | 89 %, 4.5 min |
| small, Frontier, no recipe known | 1 of 12 | 57 s | 8 %, 8.6 min | 4 of 12 | 146 s | 50 %, 6.0 min |
| middle, Frontier | 26 of 30 | 81 s | 67 %, 8.1 min | 26 of 30 | 95 s | 97 %, 5.1 min |
| middle, Frontier, Threat 1 | 8 of 10 | 99 s | 80 %, 8.5 min | 9 of 10 | 76 s | 100 %, 6.1 min |
| middle, Frontier, Threat 2 | 4 of 10 | 83 s | 60 %, 8.3 min | 5 of 10 | 67 s | 70 %, 5.7 min |
| middle, Frontier, Threat 3 | 5 of 10 | 106 s | 60 %, 7.7 min | 6 of 10 | 75 s | 100 %, 5.7 min |
| middle, Frontier, Threat 4 | 11 of 30 | 110 s | 43 %, 7.4 min | 12 of 30 | 156 s | 93 %, 4.9 min |
| middle, The Veil | 10 of 10 | 56 s | 60 %, 7.1 min | 10 of 10 | 35 s | 100 %, 5.4 min |
| middle, Last Line | 8 of 10 | 83 s | 70 %, 9.7 min | 10 of 10 | 74 s | 100 %, 5.0 min |
| large, Frontier | 10 of 10 | 34 s | 80 %, 9.5 min | 10 of 10 | 42 s | 100 %, 5.4 min |
| large, Frontier, Threat 1 to 4 | — | — | — | 16 of 16 | 53 to 107 s | 100 %, 5.6 to 7.3 min |
| large, The Veil | 10 of 10 | 33 s | 50 %, 7.6 min | 10 of 10 | 27 s | 100 %, 5.5 min |
| large, Last Line | 10 of 10 | 58 s | 50 %, 7.5 min | 10 of 10 | 66 s | 100 %, 5.5 min |

The weekly challenge of generation 2 (48 flights, tag `f40W`): 100 / 81 / 29 / 15 % win bronze, silver, gold and platinum. The model of the first 20 hours
(`pacing.js --lib f40,f40R,f40X --goals`): 50 unlocks, no gap over 133 minutes; with three maps 54 and 111. The Specter comes after 3.6 hours, it was 4 to 7 until 3.5: small
accounts win more now and so earn more. Endless: ten clears, then on to waves 59 to 90.

Lessons:

- **What everybody gets at minute five lifts small accounts most.** With the foes of 3.5 a small account won 19 of 24 flights, so the foes had to grow. Five curves were
  flown, 387 flights in all. Foes that grow late (×2.3 at wave 40) took flights from returning pilots, down from 87 to 73 %.
- **A clear rate can hide a wall.** Foes that grow early (×1.7 at wave 15, flat after it) looked right in the clear rate: 53 to 61 % for a small account. But 23 to 31 % of
  the flights that got there ended between waves 16 and 20, and the sectors after it were easier than that one. `analyze.js --summary` prints the losses of each sector since then. The curve that
  was kept rises until wave 25, and a small account loses 6, 12 and 13 % of its flights in the third, fourth and fifth of these sectors.
- **A bench with one still crowd praises rings.** The third column, a horde walking in, showed what the first two did not: the forms of the Shield and the Rail hold a horde
  far better than their damage on a crowd that stands around the ship suggests.
- **The first evolution is worth helping along, the next ones are not.** Without the extra weight of its passive after the first pod the number of evolutions stayed
  the same (2.3 to 2.5 a flight for a small account), and the later hands hold more to choose from.
- **Weapon or ship?** Planned flights with the Rail were lost 11 of 16 times. With half as much power again it won no more. The Nova and the Ricochet, flown on the Rail's
  ship, the Sovereign, won 1 and 2 of 8 there instead of 7 and 7 on their own: it was the ship that is harder, not the weapon that is weak. Fly a weapon on another ship
  before you make it stronger.
- **A picture wider than its hit.** The wyverns were drawn 72 pixels wide and struck only 28. Foes flew through the wings unharmed. They strike as wide as they look now.
- **One heavy hit is wasted on a small foe.** More damage did nothing for the Hunter-Killer. Three foes per missile did: the losses in waves 14 to 17 went away.
- **Eight flights cannot tell two versions of a weapon apart.** A stronger Swarm took the Specter from 5 to 8 wins of 18, and planned flights with it from 11 down to 8 of 24.
  Over all 50 flights each, both versions won 21 and 22. Nothing was changed.
- **Read a round before it is complete, but do not report it.** 20 of 30 flights of the middle account said 80 %, all 30 said 73 %.
- **Fly some flights twice.** The same weekly came out a little different each time. When the pilot takes the clock away from the browser, one last real frame is already on its
  way; in an ordinary flight it falls into the menu, a weekly starts at once and took it along now and then. `bot.js` lets it pass before the start now, and the same flight is
  the same flight. The medal figures above stay: such a flight is as good a sample as one with another seed.
- **A pilot who always takes the first card** met a locked one (a form that waits for its partner) and stood there for good. The scripts take the first card that can be taken.

### Checks for 4.0 (dbf05b9, 2026-12-27)

| check | result |
|---|---|
| `tools/regress.js --lanes 3` | first round 137 of 149 parts PASS (1833 s): eleven outdated expectations of the tests and one real fault, no muzzle flash of the Corona at the lowest level of effects. Second round 149 of 151: `anim-slices-falls` had looked for falling hostiles before any had arrived, and the pilot of `soak-weekly` always took the first card, which since 4.0 can be a form that waits for its partner: it stood there for good. No player can: the other form is always free. Last round, on the final build: all 151 parts PASS (1798 s) |
| `forks.js` (new) | the table of 14 forms; the four with a partner weapon in eleven situations each; the deck; 75 screens; 1050 hands with every weapon, passive and module card in three looks on five screens. It found names wider than their card, a last line cut off in Tarot on low screens, a lone dot between two values |
| `forks.js --only truth` (new) | 126 level cards with 427 numbers and promises, each measured in the flight before the level and after it. On the build before the last one it shows four faults: Chain Arc promised a beam width it does not use, the card of a Shield that recharges as fast as it can was empty, the Rail Coil and the Orb Lattice named pixels and percents of a width that a phone does not give |
| `guide.js`, `range.js` (new) | the introductions once each and the Guide in three looks on eight screens; the firing range with its 35 states, which never touches a save |
| a transfer code from the real 3.5 build | 4,321 coins, two keys, four ships, both looks (Comic worn), three forks tried, the records of the three maps, 31 runs and 6 clears arrive; the four evolutions of 3.5 count as found endings; "New in 4.0" comes once |
| the week of the change | week 52 flown to silver with the real 3.5, then opened with 4.0: the medal stays and is not paid again, the score starts anew, the week can be flown with the new weapons. A code of 3.5 in 4.0, and the other way round, is refused with one sentence that says why |
| 36 saves started twice | no note came a second time; 18 times the browser under test had lost its own marker |
| balance | 472 flights, 0 page errors (tables above); 41 of them flown again on the final build: 40 the same to the last digit but for the time of day. The other one, a weekly, showed a fault of the pilot, not of the game (see the lessons) |
| `pacing.js --goals` | PASS with the Frontier alone and with three maps |
| `perf.js` | PASS. Original: Wide ×1.00 of Normal, at full range ×0.74 (limits 1.35 and 1.6) |
| `perf.js --looks comic,tarot --maps frontier,veil,line` | PASS: ×0.61 to ×0.77 of the original on the same map (limit 1.35) |
| `flightlog.js --perf` | PASS: every ship look on is within the swing of the machine (-1.4%) |
| `arms.js`: cost of the drawing | the thick of wave 34 with six evolved weapons and three ultimates against 3.5, over all looks: ×1.08 to ×1.14 with the new endings, ×1.20 to ×1.36 with those of 3.5, ×1.22 to ×1.43 with the other forms. The limit is ×1.35; why three scenes that touch it were left as they are stands in `docs/arms.md` |
| the whole change since 3.5 read once more, line by line | three of the four card texts above; nothing in the rules |
| not checked | a real phone, Safari, the live page itself (blocked from the build machine; the files on `main` and the finished Pages run were compared instead) |

## Release 4.0.1 (2026-12-31): the owner's notes on every weapon

What was asked for and what became of it: `docs/arsenal.md` section 10. This part is about how it was measured.

```sh
node tools/bot/forks.js --only notes                          # what the notes asked for, measured in the running game: volleys, depths, angles, sizes, shares
node tools/bot/range.js --only rail                           # the Rail Dragons with each form of the Rail Beam in the firing range
node tools/bot/bot.js --profile early35 --ship vanguard --aim shield.ram --seed 1      # with the Ram Plate on board the pilot rams
node tools/bot/weekly.js --only gen                           # generation 3: 209 weeks from 2026-W53 on (weekly-gen3.json)
node tools/bot/aims.js fly x 1-24 orbit,shield.ram            # planned flights: each of these forms on the ship of its weapon, 24 seeds, two minutes per 24
node tools/bot/aims.js report x                               # won, when it evolved, its share, where the lost flights ended
node tools/bot/aims.js with '^x\.' '^mH-mid35'                # wins with and without each weapon on board
```

### How hard it is (682 flights, 0 page errors)

| Account and place | won 4.0 | finale | evolves | won 4.0.1 | finale | evolves |
|---|---|---|---|---|---|---|
| new, Frontier | 1 of 18 | 87 s | 39 %, 3.9 min | 1 of 18 | 112 s | 50 %, 3.9 min |
| small, Frontier | 22 of 36 | 104 s | 89 %, 4.5 min | 25 of 36 | 53 s | 97 %, 4.6 min |
| small, Frontier, no recipe known | 4 of 12 | 146 s | 50 %, 6.0 min | 3 of 12 | 92 s | 50 %, 6.1 min |
| middle, Frontier | 26 of 30 | 95 s | 97 %, 5.1 min | 27 of 30 | 54 s | 100 %, 4.9 min |
| middle, Frontier, Threat 1 | 9 of 10 | 76 s | 100 %, 6.1 min | 8 of 10 | 54 s | 100 %, 5.5 min |
| middle, Frontier, Threat 2 | 5 of 10 | 67 s | 70 %, 5.7 min | 8 of 10 | 43 s | 100 %, 5.0 min |
| middle, Frontier, Threat 3 | 6 of 10 | 75 s | 100 %, 5.7 min | 7 of 10 | 38 s | 90 %, 4.2 min |
| middle, Frontier, Threat 4 | 12 of 30 | 156 s | 93 %, 4.9 min | 4 of 10 | 81 s | 100 %, 5.3 min |
| middle, The Veil | 10 of 10 | 35 s | 100 %, 5.4 min | 10 of 10 | 36 s | 100 %, 5.5 min |
| middle, Last Line | 10 of 10 | 74 s | 100 %, 5.0 min | 8 of 10 | 97 s | 90 %, 3.9 min |
| large, Frontier | 10 of 10 | 42 s | 100 %, 5.4 min | 10 of 10 | 31 s | 100 %, 5.4 min |
| large, Frontier, Threat 1 to 4 | 16 of 16 | 53 to 107 s | 100 %, 5.6 to 7.3 min | 13 of 16 | 60 to 84 s | 94 %, 4.9 to 6.7 min |
| large, The Veil | 10 of 10 | 27 s | 100 %, 5.5 min | 10 of 10 | 22 s | 100 %, 6.3 min |
| large, Last Line | 10 of 10 | 66 s | 100 %, 5.5 min | 10 of 10 | 43 s | 100 %, 6.2 min |

The forms and the bench: `docs/arsenal.md` section 9. The weekly challenge of generation 3: see the lessons.

Lessons:

- **A weapon that kills bosses does not keep a ship alive.** The first Kingslayer had only the great bolt, one every 1.65 seconds, as the Lancer has one lance. It won 5 of 24 flights
  where the Astral Railstorm had won 18: nothing stopped the Dashers any more. Ten versions of the great bolt (faster, wider, two at once, with shards) won 5 to 15. The version that
  was kept leaves the lance alone and adds the great bolt to every third shot: 18 of 24, and the bosses of waves 20, 30 and 40 fall in 16, 17 and 39 seconds instead of 34, 48 and 98.
- **A form that is flown needs a pilot who flies it.** The Ram Plate asks for the one thing the pilot never does: fly into foes. It avoided them, won 10 of 24 flights and circled the
  boss of wave 20 without ever hitting it in 8 more. Now it rams, as long as more than one charge and a third of its health are left, and only with this form on board: all other flights
  are the same as before. Both releases were flown again with it: 8 of 24 with the Ram Plate of 4.0, 10 with the new one, 14 since a ram gives the same third of a second of grace
  as a blocked hit, and 16 with the two rules further below.
- **Look into a flight that is stuck.** `--trace '{"wave":20,"every":1200}'` writes a line of state every so many steps (where, health, foes by kind, damage). Two flights circled a crowd of fifty
  tanks, which seven healers kept alive, at full health. A boss walks inside such a crowd, and healers do not heal bosses: whoever reaches the boss ends it. So a boss now takes the
  five blows of a charge at once.
- **Measure a weapon on every map.** The Pulsar turns against the clock. On the Last Line every foe is above the ship, and a beam that started at a foe on the left swept the empty
  space below it: a middle account won 5 of 12 flights with it, 11 of 12 with the Live Grid. Now the beam turns towards the field, and to the horizon at most: 9 of 12.
- **The weekly bands need the ramp again.** With the new evolutions 40% of the weekly flights won platinum, where 20% is the limit: the last boss fell in half the time. The ramp of
  generation 1 is back, 2% more health and damage a wave after wave 20.
- **In a weekly the weeks are the sample, not the flights.** Everybody gets the same cards in a week, so its six flights win or lose together: with the final ramp the eight weeks of
  4.0 gave 23% platinum, six of the eleven clears in one single week. Twenty-four more weeks with two flights each gave 17%. Over all 32 weeks it is 100 / 79 / 33 / 18% for bronze, silver, gold
  and platinum, inside every band. Take many weeks with few seeds: `batch.js x weekly 1,2 40 --weeks a,b,c…`.
- **What eight flights call scatter, 24 can prove.** In 4.0 the Twin Orbit won 3 of 8 planned flights and the Bulwark Ring 7, too few to say anything. With 24 each it was 7 against 23: the
  Bulwark Ring hits harder, and since this release it stops shots as well. Twin Orbit hits 13% harder now, the Halo of Ruin 30%, and it wins 17 of 24, amid the other forms.
- **Ask what the won flights have in common.** `aims.js with` counts wins with and without each weapon on board. Whatever form was planned, a small account that came to wave 20 won
  124 of 131 flights with the Aegis Shield on board and 33 of 108 without it. It was like that in 4.0: 81 of 86 and 7 of 60. It also explains why the Breacher fell from 8 of 8 to
  16 of 24: it no longer asks for the Shield. The Shield itself is unchanged, an open point (D30 in `ROADMAP.md`).
- **Two flights of 682 stay stuck.** A Ram Plate (seed 3) circles the boss of wave 20 and a weekly (2027-W10, seed 1) the finale, at full health, until the clock of the test stops them. Ninety
  and 170 foes stand around these bosses, and the pilot does not dare. They count as lost.
- **A test that fails now and then has found something.** `range.js --only states` flies every state for 20 seconds in the firing range and asks for any damage at all. The Ram Plate failed
  some of the time, and it was no whim of the test: in 16 of 120 such flights the ram did nothing. Foes trailing behind the ship touched it, and every charge that came back was gone at once.
  Real flights had the same fault, only hidden: five charges a minute were spent for nothing. Now a foe that touches the side or the stern of the flying ship takes whatever is left of the
  charge in one blow and is thrown off. Not one of 240 flights stays at zero any more; the weakest does 4,318 damage, the median went from 1,443 to 12,047.
- **Count how often the prize really comes.** The Comet Hull used to start its comet with every charge up. In real flights that happened 0.4 times a minute, and the ship was a comet for 1% of the
  time: nobody would have seen what the evolution does. Counted in 24 flights each, the comet comes 0.6 times a minute with the rule above alone, 1.8 times with four charges up and 3.6 times
  with three, every 17 seconds. All of them win 15 to 18 of 24, so three it is, and the bow glows when it is ready.
- **The same seed was not always the same flight.** Eighteen of 119 flights flown again began differently from the first second on. The menu before a flight runs in real time and draws a random
  number now and then, so a flight began at another place of the row whenever the machine was busier. The pilot now seeds again right before the flight (`__reseed`), and eight or ten at once make
  no difference any more. All but the last 16 of the flights above are older than that: flown again they are other flights of the same kind, not the same ones.
- **Damage a second is the wrong figure for a weak weapon.** In the firing range at wave 25 the Piercing Lance did 21,000 damage a second and the Pulsar 7,400. But the Lance let 200 foes pile up and
  killed hardly one a second, while the Pulsar kills eight and keeps the field at 50. The range now shows the kills beside the damage.
- **Compare libraries of the same kind.** `pacing.js` found a gap of 156 minutes between two unlocks, where 150 is the limit. The sixteen flights of a large account at Threat 1 to 4, which 4.0 had in
  its library, were missing in this one. With them the longest gap is 147 minutes.
- **A bench needs the weapon as it is flown.** `weapons.js bench` puts one weapon on board and holds the ship still. The Rail Dragons then have no Rail Beam to fire and the Ram Plate
  nothing to ram. Now an evolution that fires its partner's weapon gets it (at level 1, and only what the game books to the evolution counts), and the ship with the Ram Plate flies.
- **A picture is late on a busy machine.** Two screens of `forks.js --only looks` failed while flights ran beside them: the cards were still on their way. The test now waits until
  no animation with an end is running.

### Checks for 4.0.1 (b6f45b5, 2026-12-31)

| check | result |
|---|---|
| `tools/regress.js --lanes 3` | all 154 parts PASS (35 minutes on three lanes) |
| `forks.js --only notes` (new) | what the owner asked of each weapon, measured in the flight: whom the Kingslayer aims at and how its hits grow, what is left of a pellet after each leap, the dragons' half of the pilot's own beam in each of its forms, three shots of four stopped, ground that burns until the next ring, one crack more with every ring, 27% of the circle and the time of the Pulsar with every Targeting Array, the half circle of the Riposte, five foes to a charge of the ram, the rest of a charge for whoever touches the flying ship from behind, the comet with three charges up |
| `forks.js --only truth` | 126 level cards with 439 numbers, each measured before the level and after it |
| `weekly.js --only gen` | generation 3 against a second implementation: 209 weeks from 2026-W53 on, the weeks before it unchanged |
| a save and a transfer code of the real 4.0 | coins, ships, finds, maps and looks arrive. Whoever had found the Chain Arc's ending keeps it as the Prism Array's, the Combo Guide shows the new names, and no notice comes |
| the week of the change | flown with the real 4.0, then opened with 4.0.1: the medal stays and is not paid again, the score starts anew |
| balance | 682 flights, 0 page errors (above). All 108 with a Ram Plate on board were flown again after its last change, and eleven others beside them: nine came out the same to the last digit, two began differently (see the lesson on seeds) |
| `range.js`, and both ram states 120 times each | none of the 35 states without damage; the panel counts kills beside it |
| `pacing.js --goals` | PASS: 50 unlocks in 20 hours, no gap over 147 minutes (limit 150), Specter after 3.6 and Sovereign after 9.7 hours |
| `perf.js` | PASS. Original: Wide ×0.91 of Normal, at full range ×0.68 (limits 1.35 and 1.6) |
| `perf.js --looks comic,tarot --maps frontier,veil,line` | PASS: ×0.66 to ×0.86 of the original on the same map (limit 1.35) |
| `flightlog.js --perf` | PASS: every ship look on is within the swing of the machine |
| `arms.js`: cost of the drawing | the thick of wave 34 with six evolved weapons and three ultimates against 4.0, over all looks: ×1.03 to ×1.30 in two rounds (limit 1.35). The one ending that grew is Solar Flare, whose ground burns until the next ring (`docs/arms.md`) |
| not checked | a real phone, Safari, the live page itself (blocked from the build machine; the files on `main` and the finished Pages run were compared instead) |

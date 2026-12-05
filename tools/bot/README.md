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

## Scripts

| script | what it does | typical wall time |
|---|---|---|
| `bot.js` | one run of one profile; prints a line per wave and writes a JSON run file | 5-60 s |
| `batch.js` | many runs in parallel (`CONC=4` browsers by default) | 1-4 min |
| `analyze.js` | per-wave medians and economy over the runs of one tag | instant |
| `dailies.js` | the roadmap 0.1 exit test: 30 days of daily challenges against real runs | 2-4 min |
| `knockback.js` | knockback distance across frame rates and speed tiers (roadmap 0.4) | 10 s |
| `soak.js` | invulnerable soak to wave N; fails on any console error, NaN or missing run-log record | 5-20 s |

### One run

```sh
node tools/bot/bot.js --profile mid --seed 3 --maxWave 30
```

Options: `--root DIR`, `--dt 0.0055556` (sim step, default 1/180 s), `--maxWave 50`, `--maxGameTime 1500`,
`--start 1` (wave-skip start), `--skipAvgXp N` (lifetime average XP per wave fed to the skip head start),
`--ship vanguard`, `--policy 4` (the tuned bot; 2 is the older fight-first policy), `--vp phone|desktop`,
`--out FILE`, `--shots 10,20 --shotDir DIR` (screenshots at those waves), `--tune '{"capMax":150}'`
(overrides the game's `TUNE` table through `window.NOVA_TUNE`). The seed fixes `Math.random`, so a run is
reproducible for the same game build.

### Batches and analysis

```sh
node tools/bot/batch.js base fresh,mid,strong 1,2,3,4 90      # tag, profiles, seeds, maxWave
node tools/bot/analyze.js base                                 # tables per profile
node tools/bot/analyze.js base mid --json /tmp/mid.json
```

Extra arguments after `maxWave` go to every `bot.js` (for example `--root ../other-copy --policy 2`).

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
same records, which would mean they compound. Exit code 0 means PASS.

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
```

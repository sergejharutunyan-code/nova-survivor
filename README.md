# ⭐ NOVA SURVIVOR — Idle Galaxy Defender

A hyper-addictive, **from-scratch** HTML5 auto-survivor (the Vampire Survivors / Survivor.io formula)
with roguelite level-ups, meta progression, and a **fair, breadth-first store with no premium currency**
(no paid power, no paid random items). The plan we follow is in [ROADMAP.md](ROADMAP.md).

- **Zero art downloads** — every sprite is **generated procedurally** at startup and *pre-lit*
  like a 3D render (see [sprites.js](sprites.js)), so the game ships with **no image files** (only
  self-hosted fonts) and runs **fully offline**. Perfect for wrapping into an Android APK.

![NOVA SURVIVOR v2.0: main menu, a sector boss fight, and a Crimson Expanse wave](showcase.jpg)

- **Touch-first** — floating joystick + auto-firing weapons (also playable with WASD/mouse).
- **Built-in monetization hooks**: an Ad-Free Pass, a Supporter Pack and a Fast Forward Pack (the only
  things money buys; **no coins are ever sold**), one rewarded ad (a free revive, once per run) and one
  coin currency, earned in play, for everything else. Every ship is earned with coins. Crates are
  **earn-only**, and their odds are shown before every pull. Purchases and the ad are simulated behind
  two provider objects (`P4Billing`, `P4Ads`); "Plugging in real billing and ads" below says how to swap them.

```
platform/
├── index.html            # shell + all UI screens + boot splash
├── style.css             # design tokens, fonts, every screen + HUD
├── icons.js              # custom inline-SVG icon set (replaces all emoji)
├── sprites.js            # procedural pre-lit sprite atlas (no image files)
├── space.js              # cinematic menu backdrop + twelve sector backgrounds (six per map)
├── fx.js                 # pooled VFX library (explosions, smoke, hostile shots, damage numbers)
├── anim.js               # the hostiles move: their layers, poses and wrecks (docs/animation.md)
├── stage.js              # how each of the 19 bosses comes in and falls: sign, entrance, name card, fall (docs/boss-moments.md)
├── arms.js               # what every weapon, form, evolution and ultimate looks like (docs/arms.md)
├── audio.js              # procedural WebAudio soundtrack + reward SFX (no audio files)
├── theme.js, themes.css, themepics.js, themeart.js, themeui.js, thememenu.js   # the Comic and Tarot looks (docs/themes.md)
├── tools/bot/            # headless real-game bot: balance runs, dailies, soak, saves, purchases, network check
├── game.js               # the entire engine + game + economy + Sector Director
├── build-standalone.py   # bundles everything into one offline nova-survivor.html
├── nova-survivor.html    # generated single-file build (open anywhere, no server)
├── range.html            # the firing range: every weapon, form and evolution to try at once (web only)
├── .github/workflows/    # GitHub Pages auto-deploy on push to main
├── manifest.json         # PWA manifest
├── assets/               # app icon, splash, favicon; fonts/ (Saira + Manrope, and five for the looks: woff2, OFL)
├── package.json          # dev server + capacitor scripts
├── capacitor.config.json # Android wrapper config
├── *-preview.png         # rendered art references (+ showcase.jpg); node tools/previews.js draws them anew
└── README.md
```

---

## ✨ v2.0: the premium overhaul

**Graphics & "3D" sprites** ([sprites.js](sprites.js)). Each sprite is built from albedo, height,
material and emissive maps. Normals are derived from the height map and lit per pixel (diffuse +
specular + environment reflection + ambient occlusion + emissive bloom) under one **world-fixed
key light** from the upper-left. Rotating sprites use pre-lit frames, so highlights stay put while a
ship turns, and the player's ship **banks into turns** with pre-lit roll frames. Ships have amber
thrusters and shape-matched cast shadows. The main menu shows a **hi-res hero bake** of your
equipped ship on a holo pedestal. Bakes are spread over idle time (~80 ms at boot).

![sprite atlas](sprite-preview.png)

**Cinematic space** ([space.js](space.js)). The menu backdrop is a nebula with an ice-giant planet,
a moon and sun glare, with slow drift and pointer parallax. Gameplay runs across **six sector
themes** with parallax layers and crossfades, kept low-contrast so enemies and bullets stand out:
Outer Rim, Ion Belt, Crimson Expanse, Void Reach, Solar Forge and Event Horizon.

![sector themes](play-bg-preview.png)

**Effects** ([fx.js](fx.js), `window.FX`). Pooled particles drawn from cached additive glow
textures: layered explosions (flash, fireball, shockwave, debris, embers, smoke) scaled from
swarmers up to mega bosses, hit sparks, muzzle flashes, thruster trails, plasma bolts and beams,
damage numbers and a low-HP danger vignette. Effects have per-frame budgets and nothing uses
`shadowBlur` at runtime.

**Menu, fonts & colour** ([style.css](style.css), [index.html](index.html)). Self-hosted
**Saira** (display; variable width + weight) and **Manrope** (text), both SIL OFL
([assets/fonts/OFL.txt](assets/fonts/OFL.txt)). A tokenised palette: ink and graphite glass, an
"ignition amber" call to action, ice-cyan accents, and a gold-foil premium store. The main menu
has a live hero-ship stage, a 2×2 tile grid and a two-column layout on desktops and on phones held
sideways, and fits a 360×640 screen without scrolling. Every screen and the HUD are restyled, including a sector chip and a
two-line wave banner tinted by the sector.

**Logical difficulty escalation: the "Sector Director".** Every stat is a pure function of the
wave number, never of the run's history, so a wave is exactly as hard in every run.
- **Sectors of 10 waves**, each with its own name, backdrop and intro banner. Wave 10, 20, 30… is
  the sector boss, and the wave right after a boss is a short **breather**.
- **Pressure grows in several ways, not only HP:** a calm-to-surge intensity curve inside each
  wave, a ramp across the sector, a threat-point spawn budget (tougher enemy types cost more), and
  an alive cap of 200 that favours fewer, tougher enemies late.
- **Enemy HP** follows a hybrid curve: polynomial early, then a gentle exponential that tracks
  measured player power. **Enemy damage** is targeted against player max HP: late hits hurt, but an
  upgraded pilot isn't one-shot. Blasts are capped at 45% of max HP.
- **Elite affixes from sector 3**, one new affix per sector, each announced. Armored (wave 25),
  Swift (32), Regenerating (42), Shielded (52) and Volatile (62) elites have visible markers. Elite
  chance grows per sector.
- **New enemy types** debut one at a time with a "NEW THREAT" call-out.
- **Fairness fixes:** contact damage is now a steady stream that no longer collapses at high
  waves or varies with frame rate, and bosses are immune to healer pulses. A blaster-only pilot is
  offered a second weapon early. Enemies left far behind are moved back in front of you, so
  kiting a stuck crowd no longer stalls a run.
- Ultimate bosses land on every 4th boss wave (40, 80, 120…) with big loot.
- Measured with a real-game bot against the old model: fresh pilots now clear the first boss
  **8/8** (was 3/8), and median end waves rose from 10 / 33.5 / 41 to **16.5 / 51 / 70** for fresh /
  mid / strong saves, while coins per minute over waves 1-30 stayed within about ±25% of the old
  economy.

## ▶ Run it (web)

It's just static files — any static server works.

```powershell
# from this folder
npm start          # serves on http://localhost:8080  (uses npx serve)
```

Or open `index.html` directly in a browser. (A server is recommended so `localStorage` saves persist
under a stable origin, and so audio unlocks cleanly.)

**Play online** — every push to `main` auto-deploys to GitHub Pages via
`.github/workflows/deploy-pages.yml`: <https://sergejharutunyan-code.github.io/nova-survivor/>

**Firing range** — <https://sergejharutunyan-code.github.io/nova-survivor/range.html> starts the real game with one weapon in the state you
pick: as it comes, either form at level 7, or its evolution, against the foes of wave 5, 15, 25, 35 or a sector boss. It counts kills
and damage a second: go by the kills, a weak weapon does much damage to the crowd it lets pile up. A link can name the state, `range.html#missile.hunter.e`. It plays on a store of its own: a saved game is neither read nor written.

**Single-file build** — `npm run build:standalone` (or `python3 build-standalone.py`) inlines all
JS/CSS into **`nova-survivor.html`**, one fully-offline file you can open directly or host anywhere.

**Controls**
- **Mobile:** touch & hold anywhere to spawn a joystick; drag to move. Guns fire automatically.
- **Desktop:** WASD / arrow keys to move, `Z` for the Normal / Wide view, `Esc` to pause.

---

## 🎮 The addiction loop (why it works)

1. **Easy to start, impossible to stop** — one input (move), instant action, numbers fly everywhere.
2. **Level-up every few seconds** — pick 1 of 3 roguelite cards (new weapons / stat boosts).
   Instead of a pick you can **Banish** a card out of the run (it ends the level-up, 4.0.2), **Lock** one for the
   next level-up or **Skip** for hull and coins, each for an earned charge; **Rerolls** cost a reroll charge
   or run coins (escalating within a level-up, never money). At Lv 4 every
   weapon **forks** into one of two forms for the rest of the flight; four of the fourteen need a
   partner weapon on board, such as the Aegis Shield for the Bulwark Ring (4.0).
3. **Weapon EVOLUTIONS** — bring a weapon to Lv 7 with three stacks of the right passive and an **evolution
   pod** drops beside the ship. Which passive is a riddle until you solved it once. Each form ends in an
   evolution of its own: 14 in all (4.0, `docs/arsenal.md`).
4. **Death is progress** — every run banks 🪙 coins → permanent **Upgrades** (meta shop).
5. **The wall** — difficulty escalates sector by sector (see the Sector Director above); a **boss every 10th wave**, plus a rare **mega-boss** on every 4th boss wave. You push further with coins you earn: upgrades, ships, ability levels and Hardpoints.
6. **A fair store with no premium currency** (v2.0 store pivot, v2.2). Coins are the only currency and
   are earned by playing: they buy upgrades, ships (sidegrades), Hardpoints, ultimate levels and the
   **Fast Forward** speeds above real time. Money buys only an **Ad-Free Pass**, a **Supporter Pack**
   (the Starlight paints and a badge) and the **Fast Forward Pack**. **No coins are sold** (owner
   decision, 2026-12-18): ×2 Coins left the Store (owners keep it) and no ad pays coins. Nothing that
   raises combat power is sold. **Supply crates** of permanent stat relics (Common → Mythic, 10-pull pity) open
   only with **Crate Keys** earned from sector and finale bosses, first clears of maps and Threat levels,
   day 7 of the login cycle and every 2nd mission step. The full odds are shown before every pull. Relics
   can be **toggled off**: a *clean* run means crate relics off (and ×2 Coins off, for whoever still owns it).
7. **Come back tomorrow** — daily login streak (7-day escalating rewards) and daily challenges
   form the habit loop.
8. **Missions, three tiers deep** — short-term, long-term, and identity goals, each paying coins that
   grow with your run income.

All progress saves to `localStorage`. Everything that affects a fight is earned in play; money buys
convenience, breadth and support.

### 🌊 Wave-based progression (v1.3)

Difficulty no longer rides a raw clock — runs advance through discrete **waves** (Brotato-style),
which makes enemy scaling far easier to tune:

- **Each wave** sets enemy HP and damage, the spawn budget and the enemy mix as pure functions of
  the wave number (`hpMult(wave)`, `dmgMult(wave)`, `threatRate(wave)`, `enemyTypeFor(wave)`; v2.0
  Sector Director). Normal waves last `WAVE_TIME` seconds, post-boss breathers `BREATHER_TIME`.
  **Every 10th wave is a BOSS wave** that holds the run until it's cleared. Every 4th boss wave
  (40, 80, …) is a rare, far tougher **mega-boss** event with a big loot payout.
- **A run is a 40-wave expedition (Phase 1a).** Sectors 1-4 end in sector bosses at waves 10/20/30;
  the **ultimate boss at wave 40 is the finale**. Beating it freezes the action, plays a short
  celebration and opens the **Expedition Complete** screen: run stats, a clear bonus (+10% of the
  run's coins), a one-time **first-clear reward** (3 Crate Keys + coins, at least 2,000) and two choices:
  **Extract** (bank everything) or **Continue into Endless** (wave 41+, today's scaling, an ultimate
  every 40 waves; the run ends on death or surrender as before). The HUD shows `WAVE 12 /40`, or
  `47 · ENDLESS`. Records: clears (total, clean, per ship), best clear time and fastest clear per
  ship, best Endless wave. The run log and battle log store the outcome
  (`extracted`, `endless`, `fell`, `surrender`).
- **First session.** The first level-up comes at about 13 s at 1x (level 1 needs 8 XP), a controls
  hint shows until the first move, the first-ever boss kill pays a bonus Crate Key, the first run's
  end tops coins up to afford a first Might level and puts a dot on Upgrades.
- **Every run starts at Wave 1** (since 2.5). The wave skip of earlier versions is gone. A save that had
  bought sector starts got those coins back once, at the highest price they ever cost (`expSkipRefund`).
- Survival time is still tracked (HUD timer, "survive X seconds" challenges) — waves just drive the
  difficulty and the new **Reach Wave N** daily challenge.

Tuning knobs: `TUNE`, `WAVE_TIME`, `BREATHER_TIME`, `BOSS_EVERY`, `hpMult`, `dmgMult`,
`threatRate`, `aliveCap`, `eliteChance`, `AFFIXES`, `enemyTypeFor`, `EXPEDITION_WAVES`, `EXP_CLEAR_BONUS`,
`NORMAL_PER_ULTIMATE`.

Enemies are introduced **one type at a time on a complexity ramp** (basics dominate early and thin
out to a floor; specials enter rare and grow more common), tuned in `enemyTypeFor()`.

### 🗺 Maps (3.0, 3.1)

The row above PLAY chooses the map; a tap on its name opens the **Maps** sheet with every map's hostiles, bosses and records.

| | **The Frontier** | **The Veil** |
|---|---|---|
| Opens | from the start | when the Frontier's wave-20 boss is down |
| How they move | straight at you | they swim: in pulses, schools, circles and waves |
| Hostiles | 9 | 10 new ones, each with its own answer |
| Sector bosses | Ion Warden, Crimson Ram, Horizon Eye, … | Tide Matron, Coral Tyrant, Volt Serpent, Dread Manta, Brood Mother, Deep Lantern |
| Finale (wave 40) | Overlord, Warden, Colossus, Leech | Leviathan, Kraken, Abyss Queen |
| Coins | ×1 | +15% |

- Every map is a 40-wave expedition on the same difficulty curve. Best wave, clears, best clear time and best Endless wave are kept per map
  (`save.maps`); missions, mastery, the Board and the Threat ladder count on all of them. The first clear of the Veil pays 3 Crate Keys and coins.
- The Frontier is the game as it was: its row in the table points at the old tables. The weekly challenge always flies the Frontier.
- **Bonus map: Last Line (3.1).** Arcade rules: the screen stands still, the ship slides left and right (and a little up and down) above the
  edge of the home world, its guns fire up. All 19 hostiles of both maps fly in as squads, march in formation, step down and dive, each in its
  own way; what gets past the ship reaches home and costs hull. All 12 sector bosses and all 7 finales come here too. Loot falls to the ship.
  Everything else works as on the other maps: weapons, level-ups, caches, abilities, 40 waves, Endless. It opens with the Veil's wave-10 boss
  and pays +15% coins.
- A map is one row in `MAPS` (`game.js`): sectors, hostiles with their first waves, bosses, finales. Design and numbers: `docs/phase5-maps.md`.

### 🎭 Looks: Original, Comic, Tarot (3.2)

![The menu and the same fight in the three looks](docs/looks.jpg)

**Settings** starts with the look of the game, in the menu and in a paused run. The original stays the default. The two others are earned
(3.5): **Comic** by clearing wave 40 on The Frontier, **Tarot** by clearing wave 40 on The Veil. A locked tile says how; whoever wore a look
when 3.5 came keeps it.

- **Comic:** a page of slanted panels, ink outlines, halftone dots, bursts and sound words. Screens change behind hangar doors, a flag, a
  blast or a turning page.
- **Tarot:** a fanned hand of printed cards, woodcut lines, brass and blood red. The card you tap rises and turns over; upgrades are dealt.
- A look changes the drawing only: sprites, backdrops, effects, fonts and every screen. Rules, numbers and hit boxes are the same: with the
  effects' own dice set aside, a seeded flight is equal in all three down to the last digit. A frame costs less than in the original.
- Reduced effects (or the system's reduced motion) switches the moving pictures between screens off.
- Files, hooks and rules for changes: `docs/themes.md`.

### 🦂 Living hostiles (3.3)

![Six hostiles and bosses in motion, two in each look: going, winding up, striking, hit, falling apart](docs/hostiles.jpg)

Every hostile, sector boss and finale moves in parts: legs walk by the way covered, wings beat, tentacles wave, jaws open, eyes follow you.

- **A pose is a warning.** Before a shot, a dash, a heal or a boss attack the creature winds up where you can see it, then it strikes.
- They flinch when hit, show their damage and break into their own parts when they fall.
- **Each of the Frontier's six sector bosses has a body of its own.** Until 3.2 all six were drawn with one shared picture. All nineteen bosses:

  ![The twelve sector bosses and the seven finales](boss-preview.png)

- The Maps sheet shows the hostiles you have met alive.
- Looks only: the same flight gives the same numbers with and without it, in all three looks. A slow device gives up the moving parts first,
  before effects or resolution; bosses always keep them. Reduced effects takes the wrecks and after-images away and keeps the warnings.
- How it works, and what a new hostile needs: `docs/animation.md`.

### 💥 Weapons and ultimates with a face of their own (3.4)

![Every weapon, form, evolution, ultimate and variant in a fight](docs/arms.jpg)

Every weapon, form, evolution, ultimate and variant has its own shot, its own mark where it strikes, its own blow and its own icon: 51 kinds,
told by their outline and not only by their colour. Until 3.3 they shared one bolt, one ring, one beam and one hit spark.

- Forms and evolutions change shape: pellets become throwing stars or small suns, missiles become wyverns or dragons, orbs become crescent blades or a
  closed golden wall, the ship behind a full shield becomes a comet.
- Ultimates have a call of their own: a storm cloud, a falling rock with a crater, a black hole with a glowing disc, a snow crystal, a clock
  whose hand runs backwards, a star of judgement, a great coin. Their variants have another one.
- **Hostile shots lie over everything you fire**, nothing of yours is red, and your own blows never hide your ship.
- Looks only: the same flight gives the same numbers in all three looks, at every level of detail, and with these effects switched off.
- How it works, and what a new weapon needs: `docs/arms.md`.

### 🚨 How a boss comes, and how it falls (4.0.2)

![The Colossus from the sign at the edge to its fall, in six pictures](docs/bosses.jpg)

Each of the nineteen bosses has a sign of its own at the edge, its own way in, a name card that arrives like the boss does, and its own fall. The Crimson Ram tears along a red lane, the
Kraken pulls itself over the edge with its arms, the Colossus shows off its spinning.

- **Every boss is on the screen 2.2 seconds after its announcement**, a finale after 2.6, from whatever side. It holds its fire until you have seen it, and then its first attack is announced
  at once. It never comes in under the buttons, and it does not run into a ship that stands still.
- **What a boss left behind goes out with it:** mines, rings and shots.
- **A boss still up after 90 seconds loses control.** It trembles and glows red, strikes faster and faster, and every hit hurts it more.
- *Settings → Full boss entrances* off: a sign at the edge, one line of text, a short fall. The rules stay the same, so nobody flies easier or harder.
- All nineteen, with every rule: `docs/boss-moments.md`.

### ⏩ Game speed

**Real time (1×) is the free default.** Two free **Calm** speeds, 0.67× and 0.33×, suit players who
want a slower pace or need it for accessibility. The **Fast Forward** tiers, 1.33× and 1.67×, are the
only speeds sold (40,000 and 120,000 coins, or both in the Fast Forward Pack), and you can **switch between owned speeds live** with the in-run speed button.
Everything scales off `gameSpeedMult()` (`SPEEDS`). Knockback and drift decay over time, not per
frame, so physics feels the same at every speed and frame rate. A single `COIN_YIELD` constant keeps
coins per *real* minute at 1× equal to what the old ⅓-speed default paid; the bot measured +2% over
waves 1-30.

### 🔭 Normal and Wide view (2.5)

The magnifier button under the speed button (or `Z`) switches between two views, live in a run; the choice is kept.

- **Normal** is the camera as before.
- **Wide** zooms out until your whole attack range fits the screen (the ring, drawn brighter there), at least 25%
  farther out than Normal. As range upgrades widen the ring, the view follows. Damage numbers, health bars and enemy shots
  shrink less than the ships, so they stay readable.

The view changes what you see, not the fight. Hostiles still come from beyond the screen edge, but in Wide they cover the
extra distance in under a second, so they reach you at about the same moment; those you leave behind move as in Normal.
Only Annihilation, which hits every enemy on screen, gains from it.

### 🎯 Missions: five tabs

The **Missions** screen (was "Goals") has a tab per reward cadence:

| Tab | What it is | Resets? |
|-----|------------|---------|
| **Daily** | Per-run objectives, 3/day, seeded by date; targets follow the player's own records | Daily |
| **Weekly** (2.4) | One fixed, fair loadout per week with four medals ([below](#-the-weekly-challenge-and-the-flight-log-phase-4--b-v24)); from the first sector boss on | A new one every Monday; a missed week costs nothing |
| **Lifetime** | Chained quest tracks (`QUEST_FIELDS`) accumulating lifetime stats; each track ends in an **ultimate** (equipped in Loadout, never a card), and its row says which one from the first step on | Never |
| **Mastery** | One-time achievements bound to specific **weapons & ships**, and seven far goals (3.5) | Never |
| **Board** | 22 feats that unlock modules, cards, mutators and paints (Phase 3) | Never |

Every way to unlock something, with prices and steps, is in **[docs/unlocks.md](docs/unlocks.md)**.

**Mastery** is split between the two identity systems players invest in (rewards in
gem-equivalents, **ge**, paid in coins since 2.2: about 100 coins per ge at a mid player's run income):
- *Weapon* — evolve each of the 7 weapons (12 ge each), plus **Master of Arms** for evolving all 7 (60 ge).
- *Hangar* — **Full Hangar** (own all 5 ships, 50 ge) plus a signature challenge per ship that
  rewards how that ship actually plays: Vanguard lifetime kills, Reaper run-level, Bastion survival
  time, Specter lifetime kills, Sovereign total runs (15–18 ge each).
- *Far* (3.5) — goals for the long run: 250,000 enemies, a clear of the Veil and of the Last Line, a clear in all five ships,
  Threat 5, Threat 10, wave 60 in Endless (40–100 ge each).

Mastery progress is lifetime: evolutions record the instant they happen, per-ship stats commit at
run-end (`commitRun`). The menu/pause badge counts claimable items across all tiers.

### ⤴ Forms and evolutions (4.0, reworked in 4.0.1)

At level 4 a weapon takes one of two forms. At level 7 with **three stacks of its passive** an evolution pod drops beside the ship: fly to it, and the
weapon becomes the evolution of its form. Both forms of a weapon ask for the same passive.

| Weapon | its passive ×3 | Form → evolution | Form → evolution |
|---|---|---|---|
| Plasma Blaster | Multishot | Lancer → **Kingslayer** | Storm Fan → **Corona** |
| Scatter Cannon | Amplify | Breacher → **Supernova Burst** | Ricochet → **Shrapnel Storm** |
| Homing Swarm | Rapid Fire | Hunter-Killer (needs the Scatter Cannon) → **Wyvern Pair** | Cluster Warheads (needs the Rail Beam) → **Rail Dragons** |
| Aegis Orbs | Thrusters | Bulwark Ring (needs the Aegis Shield) → **Citadel** | Twin Orbit → **Halo of Ruin** |
| Nova Pulse | Targeting Array | Overpressure → **Solar Flare** | Sunder Pulse → **Faultline** |
| Rail Beam | Rail Coil | Piercing Lance → **Pulsar** | Prism Array → **Live Grid** |
| Aegis Shield | Nanobots | Mirror Plate → **Riposte Field** | Ram Plate → **Comet Hull** |

Three forms ask for a partner weapon on board. A weapon whose two forms both ask for one (the Homing Swarm) opens the first by itself when neither partner can come any
more, so no weapon is stuck without a form. What each form does, what the owner wanted changed and how the numbers were found: `docs/arsenal.md`.

### 📖 Few words (4.0)

A screen says what is there, what it costs and what it does. How it works stands in one short introduction on the first visit and, for good, in
**Settings → Guide**: the numbers behind everything, the hostiles met so far with what they do, the marks of elites. The rules: `docs/arsenal.md` section 8.

### 🛡 Combat depth — ranges, knockback & the Shield

- **Shared ranges** — the on-screen ring is the **Plasma Blaster**'s reach; **Scatter Cannon** shares
  it, **Nova Pulse** = ¾, **Aegis Orbs** orbit at ½, **Rail Beam** reaches 3×. (`firingRange()`)
- **Knockback** starts near-zero and is its own upgrade. Final push =
  `KB_BASE × weapon.kb × player Knockback ÷ enemy mass` — per-weapon `kb` (Nova 2, Scatter 1.3,
  Plasma 1, Orbs 0.2, Rail 0.1, Homing 0) and enemy **mass** (swarm 0.6 … brute 8, boss 30, mega 60),
  so heavy foes barely budge.
- **Aegis Shield** (a 7th weapon) — a barrier with **charges** (1 + level/2) that each block one hit,
  from a shot or a touch. A charge takes 6 s to build up; the uneven levels, Rapid Fire and Nanobots
  shorten that to 2.5 s at best. From level 4 on a blocked hit strikes back in the way of its form.

### 📜 Records, battle log & the Purist run

- **Records + Battle Log** (Loadout & Stats screen) — personal bests plus a history of recent runs,
  each tagged **CLEAN** vs **BOOSTED** (crate relics, fourth slots or ×2 Coins on), so scores compare.
- **Purist** — a mission track for high waves in a **clean run** (crate relics and fourth slots off). It unlocks **Midas Protocol**, a utility
  ultimate that periodically triggers a **gold rush** (bonus gold per kill).
- **Ultimates** (2.2, two kinds since 3.5): the 7 ultimates are never dealt as cards. Each one is a **weapon** (Tempest, Meteor
  Strike, Singularity, Annihilation) or a **utility** (Cryo Nova, Chrono Field, Midas Protocol), and a run carries at most one of
  each. Equip them in **Loadout → Ultimates** (one slot, the second from Hardpoints) and they fire on their own cooldown from the
  first second. **Upgrades → Ultimates** levels each one (Lv 1-10, coins), shows its live numbers and holds
  its variant. A ★ PURE run (meta off) switches them off; a clean run keeps them.
- **Hardpoints** (2.2, reduced in 4.0.2; Upgrades, right after the coin upgrades): three coin rows. One more weapon (3 → 4), one more
  passive (3 → 4) and the second ultimate. A row of 5,000+ coins (or of a quarter of your coins or more) arms then confirms, and the
  notes say when your weapon pool or unlocked ultimates can't fill the slot yet. The **fourth slots are not clean**: the Loadout's
  switch *Fourth slots* leaves them at home. Up to 4.0.1 a run began with 4 + 4 and grew to 6 + 6; whoever had flown before keeps 4 + 4
  for free and got the price of every other slot back (up to 36,500 coins).
- **Per-run caps** (2.2, reduced in 4.0.2): a run carries 3 weapons and 3 passives, 4 and 4 with the Hardpoints (★ PURE runs: 3 + 3; the
  weekly 4 + 4). A passive takes one slot however many times you stack it. The level-up shows your
  slots (*Weapons 3/4 · Passives 4/4 · full*); a card that opens a new passive slot is tagged **NEW
  PASSIVE**, and a new weapon into your last free slot **NEW WEAPON · LAST SLOT**. The Reaper never
  has a fourth weapon slot; Twin Core takes one for the run (not below 2), and Spare Hardpoint adds one (once per run,
  when your pool still has a weapon to fill it).
- **Revive** (4.0.2): a passive with two stacks, each one more life. The hull comes back at half, two seconds of safety, and the hostiles
  around are thrown back. It comes on top of the one free revive a run has, and the HUD counts the lives on board.
- **Late cards** (2.2): when a capped build has nothing left to deal, level-ups offer **Overflow** (a
  maxed passive again at half value, up to half its stacks once more) and **Ability Tune** (+25%
  damage and −8% cooldown for an equipped ability, up to 3 times; Chrono Field +0.4 s slow, Midas
  Protocol +1.5 s rush) before Repair Kit, Supply Cache or Windfall. From wave 31 an Ability Tune
  card can also come in any hand (each equipped ability with Tune left: 1 hand in 5, at most one Tune
  card per hand), so your abilities keep growing in the last sector. A hand whose cards are all of
  one kind (three stat cards, say) swaps one of them for another kind: a card the draw passed over,
  else an Ability Tune. Late cards can be locked and skipped, not banished.
- **Build & Combos** (2.2, pause): the pause card shows your slots and weapons at a glance. **Build &
  Combos** opens the run's build (weapons with forms and evolutions, passives with Overflow, modules,
  abilities with Tune) and a combination guide: this run's evolutions with their parts and what is
  missing, at the tier you have discovered, and the recipes that need a ship you don't own yet. On a
  wide screen both sit side by side; Escape or Android back closes it before resuming.
- **Ships bring weapons** (2.2): level-ups deal the weapons your owned ships bring. The Vanguard
  brings the Plasma Blaster, Nova Pulse and Aegis Shield; every other ship adds its signature weapon
  (Scatter Cannon, Aegis Orbs, Homing Swarm, Rail Beam) to the runs of every ship you fly. The Hangar
  shows what a ship brings before you buy it, and an evolution codex row names the ship that adds a
  missing weapon. Saves from before 2.2 keep all 7 weapons.
- **One currency** (2.2): gems are gone. Ships, Hardpoints, ability levels and every option cost coins
  earned by playing, and the reward clocks (login days, dailies, quests, mastery, the first clear) pay
  coins that grow with your run income. No coins are sold, and no ad pays coins. See [the Store](#-the-store-and-real-purchases).

### 🪙 Economy & quality-of-life

- **Meta (coin) upgrades are limitless** (smaller per-level effect, exponential price) — buy in bulk
  with **×1 / ×10 / ×100 / MAX**.
- **Exponential XP curve** (`xpForLevel`) so leveling decelerates the higher you climb.
- **Reroll** spends a Reroll charge, else coins: the coin price doubles with each reroll in the same
  level-up and scales with the wave. When only filler cards remain you can **auto-pick** them.
- **Supply crates** open with earned keys in **×1 / ×10** pulls, with odds and pity shown first.
  **Per-tab Mission badges** show which of Daily, Lifetime or Mastery has something to claim.
- **Fair dailies.** Daily-challenge targets follow your own records, they don't compound day after day,
  and the reset uses your local midnight. A **missed login day pauses** the 7-day cycle instead of
  resetting it.
- **Settings** (menu gear, or from pause): sound on/off, effects and music volume, reduced effects, and
  damage numbers on/off.
- **Run log** (Stats screen → *Export run log*): the last 100 runs as JSON for playtest analysis, also
  available as `NOVA.runLog()`.
- **Sector bosses with attack patterns.** Each sector theme has its own boss and telegraphed attack:
  - **Rim Marauder** calls in escorts.
  - **Ion Warden** fires radial volleys with a gap.
  - **Crimson Ram** charges down a marked lane.
  - **Void Maw** pulls you in with gravity.
  - **Forge Tyrant** lays mines around you.
  - **Horizon Eye** sweeps a beam.

  Every telegraph lasts at least 1 s of game time, which is still 0.6 s of real time at 1.67× (`SECTOR_BOSSES`).
- **Procedural soundtrack.** [audio.js](audio.js) synthesizes menu, sector, boss, finale and victory
  music, plus reward sounds, with WebAudio (no audio files). Volume and mute live in Settings.
- **Automatic graphics quality.** The game watches frame time and steps effects and render scale
  down on slow devices. You can set Settings → Graphics quality to Auto, High, Medium or Low.

### 🚀 Pilot ships (v1.1)

Five ships in the **Hangar**, each with its own starting weapon and stat trade-offs:
Vanguard (free, balanced) · Reaper (800 🪙, glass cannon) · Bastion (2,500 🪙, tank) ·
Specter (35,000 🪙, fast crit) · Sovereign (80,000 🪙, command flagship). Since Phase 3 each ship also
has a rule (see below), so the later ships are sidegrades, not upgrades.

**Ship stats are base stats (2.5).** A ship's bonuses and penalties also scale the upgrades you pick in a run: the
Bastion (+40% hull, −15% damage) gets +42 max HP from Reinforce but +15.3% damage from Amplify, the Sovereign (+10%
both) gets +33 and +19.8%, the Vanguard the plain +30 and +18%. The card shows the final number and a small ▲ / ▼
**SHIP** tag with the reason. It covers damage, fire rate, hull, regen, XP and crit cards, the modules and trade-off
cards with those stats, and Overflow; speed and pickup range already multiplied. Since 4.0 this also holds in the weekly
challenge, for the week's ship (`shipGrow()`, `gk()`).

### 🎚 Options over numbers (Phase 3)

After the first expedition clear, progress widens instead of inflating stats
([spec](docs/phase3-options-over-numbers.md)):

- **Ship rules.** Each ship has one rule-changing passive and a real trade-off, shown in the Hangar
  and the Loadout. Vanguard *Quartermaster*: +1 of every charge, charges cap at 7. Reaper *One Gun
  Short*: stat cards count double, no fourth weapon slot. Bastion *Bulwark Core*: orbs deal +10% damage per
  100 max HP, all damage −15%. Specter *Keen Edge*: each 1% crit chance adds +2% crit damage,
  non-crit hits −10%. Sovereign *Decree*: 4 cards per level-up, no base Reroll or Skip, coin
  rerolls cost double, no fire-rate or XP bonus (since 2026-12-20 its speed and pickup-range
  penalties are −5% and −15%).
- **Threat ladder.** Each ship has 10 Threat rungs; clearing a rung opens the next. A rung changes
  the fight, not just the numbers: earlier elite affixes, boss escorts, one fewer starting charge,
  Elite Surge waves, two-card hands, tougher sector bosses and, at Threat 10, two bosses at once
  in the finale. Each rung pays +15% coins. The first clear of a rung gives a Crate Key, and
  Threats 3 and 10 give a paint. Pick the rung on the menu row or in **Run Setup**. The Loadout
  shows the 5 × 10 grid (tap a cell for its rules).
- **★ PURE runs.** Switch coin upgrades and relics off (Run Setup or Loadout). With ×2 Coins off
  and no mutator, a clear adds a star to the grid. The menu, Run Setup and Loadout use the same rule
  and name what is missing ("PURE needs ×2 Coins off · no mutator").
- **Mutators.** One-run rule sets in Run Setup, each unlocked by a Board feat: Horde, Glass Hull,
  Elite Hunt and Big Game (+10% coins each) and Wild Draft. A mutator run never advances the ladder.
- **The Board** (Missions → Board): 22 feats in 4 tiers unlock content, not power: modules,
  trade-off cards, mutators and paints. A tier opens after 3 feats of the tier before it, and its
  feats start counting then. Feats never expire.
- **Coin options** (Upgrades, Hangar): the **Charge Rack** (+1 starting charge of one type per slot),
  a **respec** of the coin upgrades (exact refund; the first is free, then a 10% fee), one
  **variant** per ability (switch freely between runs) and shop **paints**. Every purchase
  arms on the first tap ("Tap again") and confirms on a second tap 0.35-2.5 s later, so a double
  tap never buys. The 2.2 coin purchases (ships, ability levels, Hardpoints, Fast Forward) arm the same
  way when the price is 5,000+ coins or a quarter of your coins or more; a cheaper one buys on one tap,
  and a second tap on the same row within 0.35 s is ignored, so a double tap buys it once.
- **Nothing lost.** A clear survives an app kill on the victory screen: the next launch commits it
  exactly as Collect would (coins, records, run log, Board feats). Escape, and the Android back
  button, close the open sheet first, then pause or resume a run.

The knobs for all of this are in the [tuning table](#-tuning-knobs-all-in-gamejs) (Phase 3 rows at the
end); measured results are in [ROADMAP.md](ROADMAP.md) and [tools/bot/README.md](tools/bot/README.md).

### 🗓 The weekly challenge and the Flight Log (Phase 4 · B, v2.4)

**The weekly challenge** (Missions → Weekly, from the first sector boss on). Every Monday brings one fixed setup, the same for
every player: a lent ship, the 7 classic weapons, 4 + 4 slots, one ability at Lv 5, a twist (8 of them) and in most weeks a
mutator. Your upgrades, relics and Hardpoints stay in the hangar, so a new player and a veteran fly the same run.
- **Same choices, same offers.** Level-up hands, rerolls and caches are seeded by the week; only the spawns are random.
- **Score and medals.** 1,000 points per wave plus kills; a clear is worth 50,000 and more the faster it is. Bronze (10,000),
  Silver (20,000), Gold (30,000) and Platinum (any clear) each pay coins once a week. Fly it as often as you like.
- **Rivals without a server.** *Share result* copies one line with a code; a friend pastes it into their Weekly tab. The code
  holds the whole result, the score is worked out from it, and a damaged code is refused. Nothing is sent anywhere.
- **No countdown, no streak, no "missed".** A weekly run is a real run for coins, Crate Keys, lifetime totals, quests and
  dailies, but it touches no record, skip tier, ladder rung, Board feat or mastery.

**The Flight Log** (Hangar). Every flight adds points: +10 a wave, +25 a boss, +150 a clear, +40 a Board feat, +50 to +100 a new
weekly medal. 24 marks (about 20 hours) each give a look: 5 engine trails, 4 blaster bolt colours, 3 HUD frames, 4 kill effects,
4 menu backdrops, 3 callsign colours and, last, the Logbook paint for every ship. It never expires, nothing in it is sold, and
no look changes a ship's numbers. Flights from before 2.4 count for up to 15,000 points (13 marks).

**Phones held sideways** have their own menu, pause card and weekly result in two columns, the Weekly tab shows FLY THIS WEEK
without scrolling, and on every long sheet the way out (Back, Done) stays at the bottom edge.

### 📈 Why these features (market notes, mid-2026)

Built to match what's working in the survivors-like market:
- **Evolutions** are the genre's defining mechanic (Vampire Survivors) — build variety + late-run
  power spike + a discovery metagame.
- **A character roster** is the retention backbone of Survivor.io & co. — "endless things to
  unlock" is what keeps D7+ retention alive.
- **Rewarded ads** are roughly a third of revenue for top mobile survivors-likes (Survivor.io runs
  ~65/35 IAP/ads). This build ships one opt-in placement, the free revive (once per run; simulated,
  one hook to make real). Since 2026-12-18 no ad pays coins: coins are earned in play only.
- **Daily login streaks** + daily challenges are the standard habit layer.
- Deliberately **no energy system** and no hard paywall — the two loudest churn complaints in
  player reviews of the genre leader.

---

## 📱 Migrate to Android (Capacitor — recommended)

Capacitor wraps these exact web files into a native Android app with no rewrite.

**Prerequisites:** Node.js, Android Studio (with an SDK + emulator or a device), JDK 17.

```powershell
# 1. init node + capacitor (in this folder); @capacitor/app gives the game the hardware back button
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/app

# 2. (capacitor.config.json is already provided — webDir is ".")
npx cap add android          # creates the /android Gradle project

# 3. whenever web files change:
npx cap sync android

# 4. open in Android Studio to build/run the APK/AAB:
npx cap open android
```

Then in Android Studio: **Run ▶** to an emulator/device, or **Build → Generate Signed Bundle/APK**
for a Play Store `.aab`.

**App icon & splash** are provided in [assets/](assets/) (`icon.png` 1024², `splash.png` 2732²). Generate
every native density automatically:
```powershell
npm install @capacitor/assets --save-dev
npx @capacitor/assets generate --android      # writes all launcher icons + splash screens
```
The web build also ships a PWA `manifest.json`, favicon, and an animated in-app boot splash.

> Tip: the game already sets `viewport-fit=cover`, `touch-action:none`, and safe-area insets, so it
> fills the screen edge-to-edge and ignores pinch-zoom inside the webview.

**Android back button.** The game listens for it through the `@capacitor/app` plugin: back closes the
open sheet (Run Setup, Loadout, Missions, Settings, …), pauses or resumes a run, and on the bare main
menu sends the app to the background. Install the plugin **before** `npx cap sync android` (step 1
above). Without it the game never sees the button and Android's default applies (the app exits).

### Alternative wrappers
- **PWABuilder / TWA** — host the files on HTTPS, add a `manifest.json`, generate a Play package.
- **Cordova** — same idea as Capacitor (`cordova create`, drop files in `www/`).

---

## 💳 The Store and real purchases

**No premium currency, and no coins sold.** NOVA has one currency, coins, earned by playing. Real money
buys only an Ad-Free Pass, a Supporter Pack and Fast Forward speeds above real time. No coins, ship,
weapon, ability or power is ever sold, and nothing random is sold. Since the owner decision of
2026-12-18 coins are earned in play only: ×2 Coins left the Store (owners keep it, with its Loadout
switch and the clean-run rule), and the only rewarded ad left is the free revive (once per run).

| Product | SKU | List price (USD) | Grants |
|---|---|---|---|
| Ad-Free Pass | `nova.adfree` | 3.99 | the free revive (1 per run) is instant, with no ad |
| Supporter Pack | `nova.supporter`; `nova.supporter.upgrade` for Ad-Free owners | 4.99; the upgrade 0.99 | the Ad-Free Pass, the Starlight paint for every ship and a menu badge |
| Fast Forward Pack | `nova.ffpack` | 2.99 | both speeds above real time (1.33× and 1.67×; also sold for coins). A 1.33× owner reads "Adds 1.67× (you own 1.33×)" and no longer sees the "or get both" link |
| ×2 Coins (retired 2026-12-18) | `nova.x2coins` | never sold | its owners keep it and Restore returns it; never create this product in a store |

Every reward clock (login days, dailies, quests, mastery, the first clear) pays **gem-equivalents** in
coins that scale with your reference run income (`p35Coins`). Play sets local prices per country (check them in the Play
Console).

**How a purchase works (2.3).** The game talks only to two provider objects, `window.P4Billing` and
`window.P4Ads` (region `PHASE 4 · A` in [game.js](game.js); `simulatedPurchase()` and `playRewardedAd()`
stay as thin wrappers for old callers). Both are **simulated** in this build: the simulated store keeps
a store account in localStorage (`nova_simstore_v1`, not part of the save, like a real store account),
so Restore has something to return, and the simulated ad is the 2.3 s overlay. The game grants from its
own ledger, `save.ent`, never from a provider callback: buy → ledger entry → derive → the 2.2 fields
(`save.adFree`, `save.supporter`, `save.p2w.coinDoubler`, `save.p2w.speedPlus`) → save → only then
`finish` (the acknowledgement). A purchase the game had not saved yet is delivered again at the next
start and granted once.

- **Pending payments:** the row shows PENDING and `···` until the store confirms, then "*Name* unlocked — thank you!".
- **Restore purchases** (the link under the pass list) adds everything the store account owns and never removes anything.
- **Refunds** switch off only what that purchase bought: the ad skip, the badge and the Starlight paints
  (an equipped one goes back to Base), the speeds above those bought with coins. Coins, runs, records and
  everything earned in play stay, and a one-time notice says so. A refunded Ad-Free Pass pauses a $0.99
  upgrade's Supporter benefit until an Ad-Free Pass is active again.
- **2.2 purchases are grandfathered** at the first 2.3 boot (`gf-adfree`, `gf-supporter`, `gf-x2` in the
  ledger, and the Fast Forward tiers owned as `ffBase`): they are never revoked, and the simulated account
  is seeded with them. The untouched pre-2.3 save is kept under `nova_survivor_save_pre23_backup` (written
  once). If that update fails on a boot, the save stays as it was and it runs again on the next boot;
  until then purchases wait ("Restart NOVA to finish the 2.3 update first").
- **Tests:** `NOVA.p4` (`ent()`, `catalog()`, `buy(sku)`, `restore()`, `simNext(outcome)`,
  `simNextAd(why)`, `simRevoke(sku)`, `simAccount()`, `check()`) and [tools/bot/billing.js](tools/bot/billing.js).

**Moving your progress (2.3).** Settings → **Data & privacy** makes a *transfer code*: the whole save as one
line of text (about 2,100 characters for a new save, about 10,000 after 20 hours of play; "Include run history"
adds the last 30 runs). Copy it, or save it as `nova-transfer-<date>.txt` (the Android app only copies: its
WebView drops downloads), then on the other device tap **Paste a code…** or **Open a file…**: the game shows what the code holds ("Code from Dec 20, 2026 · NOVA v2.3", coins, ships,
clears, hours played) and replaces this device's progress only on **Replace my progress**. If a run is
paused, it says that this run ends. The code is offline: nothing is sent anywhere, the player carries it.

- An import **replaces** the save and never merges, so a code is worth exactly one copy of a save (spend,
  then import an older code: the coins come back and what they bought is gone). Settings, mute and analytics
  consent stay the device's own. Purchases follow the store account: "on the new device, tap Restore
  purchases" (while billing is simulated, a code's passes count at once; grandfathered 2.2 purchases count
  everywhere). Fast Forward tiers bought with coins travel with the save.
- Before it writes anything, the import keeps this device's save, run log and the 2.2 / 2.3 backups in
  `nova_xfer_backup_v1`. **Undo last import** (in the same sheet) puts them back, once. Purchases, restores and
  refunds made since the import stay, and so do the settings and the consent answer. An imported save that fails
  to start is undone by itself at the next start ("The imported progress couldn't start, so your previous
  progress was restored."). An imported 2.1 save goes through the 2.2 and 2.3 updates on its first boot,
  exactly as it would on its own device.
- **A code can come from anyone**, so the game trusts nothing in it: a code whose texts or field names hold
  `<`, `>`, `"` or a prototype key (`__proto__`, `constructor`, `prototype`) is refused ("can't be read"), and
  every screen escapes the texts it reads from a save. If you add a screen that prints a stored value, use
  `p3Esc()` for a text and `+x || 0` for a number; if you store a new text, keep those characters out of it.
- Errors, word for word: not a code; incomplete (a cut-off code); a newer version of NOVA; damaged (the
  checksum); can't be read; storage full; the same progress as this device. A code that is older than this
  device's own progress says so before you confirm.
- Format `NVT1.<rawLen>.<data>.<crc>`: the payload JSON `{ k:'nova-xfer', v:1, gv, at, sid, save, runs? }` as
  UTF-8, LZW-compressed (each code as wide as the largest code the dictionary could hold at that point: 9 bits
  at first, 16 at most; at most 65,536 entries; most significant bit first; the last byte padded with zero
  bits), then base64url without padding. `rawLen` is the JSON's length in bytes, `crc` the CRC-32 (IEEE) of
  `NVT1|<rawLen>|<data>` as 8 lowercase hex digits (it catches copy errors; it is not security). Codes over
  200,000 characters or 1,000,000 bytes are refused.
- **Tests:** `NOVA.p4.xferEncode(withRuns)`, `xferDecode(code)`, `xferImport(code, { dry: true })` and
  [tools/bot/xfer.js](tools/bot/xfer.js).

Never wire a billing SDK straight into a grant: entitlements need receipt validation by the store or a
server (client `localStorage` is trivially editable). The next section says how to plug one in.

Saves from 2.1 or earlier convert once on the first 2.2 boot: 1 gem = 120 coins, an owned Specter or
Sovereign also credits the gems it cost (96,000 / 180,000 coins, the ship stays yours), and Supporter
owners get the Starlight paints. The untouched pre-2.2 save is kept under the localStorage key
`nova_survivor_save_pre35_backup`, and a one-time notice on the first menu ("No more gems", or "Build
identity update" for a save that had no gems) lists every credit, what was kept and what else is new.
A brand-new save never sees it. A v1 player's earlier store refunds show as one line inside the gem
credit ("incl. 760 gems refunded earlier for …"), not as a second credit. The conversion reads numbers
a hand-edited save holds as text (`"23456"` coins count) and caps the credit at 1e12 coins. If the
update fails on a boot, the save stays as it was and the update runs again on the next boot; until then,
Hardpoints, ability levels and the Specter and Sovereign wait ("Restart NOVA to finish the 2.2 update
first"), so the retry cannot misread them.

## 🔌 Plugging in real billing and ads

Real billing and real ads replace the two provider objects; nothing inside the `PHASE 4 · A` region
changes. **Every SDK name, method and store policy below comes from the 2026-12-13 notes and was not
checked against current docs: verify before use.**

1. **Pick a provider** (ROADMAP D24). RevenueCat (`@revenuecat/purchases-capacitor`: `configure`,
   `getOfferings`, `purchasePackage`, `restorePurchases`, the customer-info listener; verify before use),
   or an own validator: a small serverless function that calls the Google Play Developer API
   `purchases.products.get`, acknowledges, and polls the Voided Purchases API (verify before use).
2. **Write `P4Billing` for it** in a new file loaded before `game.js` in `index.html` (a provider object
   that exists when `game.js` runs replaces the simulated one; no edits inside the region). Map `init(skus)`,
   `prices(skus)`, `buy(sku)`, `restore()`, `finish(tx)` and `onUpdate(cb)` to the SDK, with the shapes in
   spec 4.1.1 (`docs/phase4-breadth-and-cadence.md`). Map store errors to the four `why` values
   (`cancelled`, `pending`, `unavailable`, `error`) and keep every Promise non-rejecting (a failure resolves
   `{ ok:false, why }`). Give it its own `id` (e.g. `'rc'` or `'own'`): it is written into each ledger
   entry, and the Store's "simulated" sentence disappears.
3. **Acknowledge only after the grant is saved.** The game calls `finish(tx)` once the purchase is
   persisted. Unacknowledged Play one-time purchases are refunded after 3 days (verify before use).
4. **Product ids** must equal the catalog's SKUs (`P4_CATALOG`): `nova.adfree`, `nova.supporter`,
   `nova.supporter.upgrade`, `nova.ffpack`, created as one-time, non-consumable products. Never create a
   product for `nova.x2coins`.
5. **Refunds and chargebacks:** forward them as `onUpdate({ type:'revoked', sku, tx })`; the game switches
   off only that purchase's benefit. At `init`, send the refunds that happened while the game was closed too
   (the game ignores repeats). `restore()` should not list refunded purchases; if it does, the game keeps them
   off and does not name them.
6. **Ads:** write `P4Ads` (`init()`, `ready(placement)`, `show(placement)`) over `@capacitor-community/admob`
   rewarded ads (`prepareRewardVideoAd`, `showRewardVideoAd`, the reward event; verify before use), with
   Google UMP consent before the first ad request (verify before use). Resolve `{ rewarded:true }` only on
   the reward event, so closing the ad early grants nothing. Always answer: if `show` never does, that run's
   revive is lost (the next run starts clean). One ad unit: `revive`, the only placement
   (`p4AdShow` refuses any other id, and no ad pays coins).
7. **The transfer-code rule switches by itself:** `p4XferEntOk()` is false once `P4Billing.id !== 'sim'`,
   so purchases that arrive in a transfer code count only after that store's Restore confirms them.
   **Decide before you switch (ROADMAP D26):** purchases made in the simulated store (`prov: 'sim'`) stay owned
   on their device, and those from before 2.3 (`gf-*`) count everywhere, from a code too, so anyone can write a
   code that holds one. Both cost nothing today. `p4Counted()` is the one place that decides.
8. **Test** with `node tools/bot/billing.js` against the new provider in a test track before release.

### Plugging in analytics

2.3 has the plumbing and **no provider**: `P4_AN_PROVIDER` is `null`, so the consent prompt never shows, no
event is queued, stored or sent, and Settings → Data & privacy says "Off. This build has no analytics: nothing
leaves your device." The game still checks each event against a fixed list (`P4_EVENTS`), so a wrong one shows
up in the tests now (`NOVA.p4.anStats()`). To switch it on for the soft launch:

1. **Pick a provider** (ROADMAP D24) and have the privacy policy online (D25).
2. **Write the sink** in a new file loaded before `game.js` in `index.html`:
   `window.P4AnSink = { id: 'myprovider', send(batch) { … } }`. `batch` is a list of `{ name, props }`. Resolve
   `{ ok: true }` once the SDK has taken it; any other answer keeps the batch for the next flush. Start the SDK
   inside the first `send`, never when the file loads: the game calls `send` only after the player's yes. Turn off
   the SDK's own collection (sessions, screens, advertising ID), because the prompt promises "No personal data, no
   ad profile".
3. **Set the name:** `P4_AN_PROVIDER = 'Name'` in `game.js` (at most 40 characters). The player reads it in the
   prompt and in Settings. An answer counts for that name only, so a new name asks everyone again.
4. **Add the file** to the script list in `build-standalone.py` too.
5. **Switch the Play Console form** to draft 2 of [docs/play-data-safety.md](docs/play-data-safety.md).
6. **Test:** `node tools/bot/net.js` now fails by design: `static` finds the provider, `tour` and `runs` see the
   prompt. `node tools/bot/net.js --only sink` must still pass; it fails if the SDK sends anything before
   the yes. In a test track, check the same on a real device.

What the player sees: after their first run with that build, a prompt on the main menu with two equal buttons
("No thanks", "Share statistics"). Closed without an answer, it comes back after the next run; the third time
counts as no. The switch in Settings → Data & privacy changes the answer at any time. The answer stays on the
device: it is never in a transfer code, and Undo last import keeps the latest one.

---

## 🛠 Tuning knobs (all in `game.js`)

| What | Where |
|------|-------|
| Weapon stats / unlocks | `WEAPONS` |
| Forms and evolutions: every number | `PHASE2_FORKS` (`evolve:{…}`), read by `wStats()`; firing in `fireWeapon()` and the functions after it |
| Recipes, and how much sooner their passive turns up | `EVO_RECIPES`, `EVO_CALL`, `cardPool()` |
| The Guide and the introductions | region GUIDE: `INTRO`, `INTRO_AT`, `guideBook()` |
| Pilot ships (roster, costs, perks) | `SHIPS`, `baseStats()`, sprite palettes in [sprites.js](sprites.js) `SHIP_PALS` |
| Daily login rewards | `LOGIN_REWARDS`, `loginDayIndex()` |
| Rewarded-ad placement (the free revive only; no ad pays coins) | `P4_AD_PLACEMENTS`, `p4AdShow()`, `p4Revive()` (`#adReviveBtn`), `REVIVE_CAP`; provider `window.P4Ads` |
| Level-up stat cards | `STAT_UPS` |
| Enemy types & behaviors | `E_DEF`, `enemyTypeFor()`, `killEnemy()` |
| Wave engine (timing, boss waves) | `WAVE_TIME`, `BOSS_EVERY`, `updateWaves()`, `advanceWave()` |
| Ship stats as base stats (2.5) | `shipGrow()`, `runGrow()`, `gk()`, `STAT_UPS` `k` / `txt` |
| Maps (3.0) | `MAPS`, `MP()`, `mapSet()`, `mapUnlock()`, `MAP_OPEN_WAVE`, `save.map`, `save.maps`, `renderMaps()` |
| The Veil's hostiles and bosses (3.0) | `VL` (all numbers), `VEIL_INTRO`, `veilMove()`, `VEIL_BOSSES`, `VEIL_ULTRAS`, `VEIL_ATK` |
| Last Line, the bonus map (3.1) | `LNQ` (all numbers), `LINE_SQUAD`, `LINE_INTRO`, `lineSpawn()`, `lineDive()`, `LINE_BOSSES`, `LINE_ULTRAS`, `LINE_ATK`, `LINE_OPEN_WAVE` |
| Looks: Original, Comic, Tarot (3.2) | `theme.js` (`IDS`, ink tables, print), `themes.css`, `themeart.js` (`SKY`, `FX`), `themeui.js` (`PAGES`, `POPS`), `thememenu.js`, `themepics.js`; `setTheme()`, `save.theme` |
| Moving hostiles (3.3) | `anim.js`: `RIG` (layers), `POSE` (one function per creature), `CD` and `TURN`, `BUDGET` (layers per picture), `ELITE` (how far elites may go beyond it) and `F_CAP` (wrecks) by level, `QA.anim` in `game.js` (the level: what a slow device gives up first); `sprites.js`: `P.on('group')` in the painters, `rig…()`; `SECTOR_BOSSES` `sprite` |
| Looks of weapons and ultimates (3.4) | `arms.js`: `PAL` (inks by kind and look), `PD` (pictures), `MZ`, `HIT`, `PULSE`, `CAST` (what an event looks like), `shotPic`, `beams`, `hazard`, `fields`; solid sprites `a_…` in [sprites.js](sprites.js); `wIcon()` in `game.js`; `docs/arms.md` |
| Normal / Wide view (2.5) | `VIEW_STEP`, `VIEW_MIN`, `VIEW_RUSH_T`, `zoomNormal()`, `zoomWide()`, `toggleView()`, `save.view` |
| Difficulty (Sector Director) | `TUNE`, `hpMult()`, `dmgMult()`, `threatRate()`, `aliveCap()`, `spawnWave()`, `sectorOf()`, `SECTOR_NAMES`, `BREATHER_TIME` |
| Elite affixes | `AFFIXES`, `eliteChance()`, `rollAffix()`, `dealDamage()` |
| Debut call-outs & wave banner | `THREAT_INFO`, `announceWave()` |
| Ultimate bosses (roster, attacks, combos) | `ULTRA_BOSSES`, `updateUltraAttack()`, `ultraComboFor()`, `NORMAL_PER_ULTIMATE` |
| Boss cadence | `BOSS_EVERY` (every Nth wave is a boss wave) |
| How a boss comes in (4.0.2) | `ARR` (seconds until it is in view, seconds it holds its fire, distances), `BOSS_WAY` (its way of moving in), `bossArrive()`; the pictures: `stage.js` `ACT` |
| A boss out of control (4.0.2) | `WILD`: after 90 s, +50% attack rate and +100% damage taken a minute, at most ×3 and ×5 |
| Game speed (free 1× default, Calm and Fast Forward tiers) | `SPEEDS`, `gameSpeedMult()`, `cycleGameSpeed()`, `P35_FF_PRICE` (`p2w.speedPlus`) |
| Coin yield per real minute | `COIN_YIELD` |
| Knockback + enemy mass | `WEAPONS` `kb`, `KB_BASE`, `E_DEF` `mass`, `dealDamage()`, STAT_UP `knock` |
| Aegis Shield | `updateShield()`, `shieldArc()`, `hurtPlayer()` |
| XP curve | `xpForLevel()` |
| Records & battle log | `renderStats()`, `commitRun()`, `save.battleLog` |
| Daily reward popup | `dailyPop()` | 1.8 s after the start, on the bare main menu only |
| Clean-run rule (crate relics off, ×2 Coins off) | `isCleanLoadout()`, `relicsActive()`, `save.useRelics`, quest `purist` |
| Daily challenges and login streak | `dailyTargets()`, `genDailyChallenges()`, `loginDayIndex()` |
| Settings and run log | `save.settings`, `NOVA.runLog()` (localStorage `nova_runlog_v1`) |
| Save versioning and migration | `SAVE_KEY` (v2), `migrateSave()` (backup `nova_survivor_save_v1_backup`), `p35Norm()` (2.2, `save.p35v`, backup `nova_survivor_save_pre35_backup`), `p4Norm()` (2.3, `save.p4v`, backup `nova_survivor_save_pre23_backup`) |
| Headless test bot (balance, dailies, soak, knockback) | [tools/bot/](tools/bot/) |
| Meta (coin) shop | `META_DEFS` |
| Store (Fast Forward, passes; no coins sold) | `p35RenderStore()`, `p4RenderPasses()`, `PASS_DEFS`, `P35_BOOSTS`, `P35_FF_PRICE`, `P4_CATALOG`, `p4Buy()`, `p4Restore()` |
| Supply crate (earn-only keys, odds, pity) | `GACHA`, `CRATE_PITY`, `doPull()`, `save.crateKeys` |
| Revive limits | `REVIVE_CAP` |
| Starting save / economy | `DEFAULT_SAVE` (no gems since 2.2) |
| Lifetime quest tracks (chains, gates, ultimates) | `QUEST_FIELDS`, `questSteps()`, `VET_WAVES`, `VET_STEPS` (Veteran) |
| Daily challenges (pool, difficulty creep) | `CHAL_POOL`, `genDailyChallenges()` |
| Mastery challenges (weapons, ships, far goals) | `MASTERY_DEFS`, `renderMastery()`, per-ship tracking in `commitRun()` |
| Abilities (the former ultimates: mechanics, levels, cooldowns) | `WEAPONS` `unique:true`, `uniqueFire()`, `P35_ABIL`, `p35AbilCd()`, `p35AbilityTick()` |
| Sprite art (shapes, materials, lighting) | [sprites.js](sprites.js) `DEFS` |
| Backgrounds & sector themes | [space.js](space.js) `SECTORS` |
| Visual effects that belong to no weapon | [fx.js](fx.js) (`FX.explosion`, `FX.drawEnemyBullet`, …) |
| UI icons (add/restyle) | [icons.js](icons.js) `P` map + `.ic-<name>` colors in CSS |
| Theme (colors, fonts, glass) | [style.css](style.css) `:root` tokens (`--font-display`, `--font-text`, …) |

**Phase 3 knobs** (options over numbers; values as shipped):

| What | Where in `game.js` | Value |
|------|-------|-------|
| Threat ladder: per-rung steps | `LADDER` `hpStep`, `dmgStep`, `rateStep`, `coinStep`, `xpStep`; `ladderParams()` | enemy HP ×1.14 per rung (compounding); damage +9%, spawn rate +3%, coins +15%, XP +3% per rung |
| Threat ladder: composition | `LADDER` `affixFloor`, `escortN`, `addsFill`, `addsRamp`, `surgeK`, `surgeChance`, `bossHpK`, `bossCdK`, `twinHpK`; `RUNG_TEXT` | affixes 8 waves early from Threat 2 (16 from Threat 9); 2 Brute escorts from Threat 3; boss-wave adds while the field is under 55% of the cap, ×1.6; Elite Surge 25% elites; sector bosses HP ×1.25, cooldowns ×0.8 from Threat 8; twin-finale HP ×0.6 each |
| Threat ladder: rewards | `LADDER` `keyFirstClear`, `paintRungs`; `p3OnClear()` | 1 Crate Key per first clear; paints at Threat 3 and 10 |
| Ship rules | `SHIP_RULES` (`chargeStart`, `chargeCap`, `statStep`, `statOnce`, `slotMax`, `orbHpK`, `critPerCrit`, `nonCrit`, `handDelta`, `rerollK`) | Vanguard +1 each charge, cap 7 · Reaper stat cards ×2 (amplifiers, Reinforce, Nanobots once), never more than three weapon slots (`slotMax`, since 4.0.2; one fewer than the others before) · Bastion orbs +10% per 100 max HP, damage ×0.85 · Specter +2% crit damage per 1% crit, non-crits ×0.9 · Sovereign +1 card, −1 Reroll and Skip, coin rerolls ×2 |
| Mutators | `P3_MUTATORS` `params`, `coin`; `p3bMutatorParams()` | Horde spawn rate ×1.6, HP ×0.8, coins and XP per kill ×0.625 · Glass Hull max HP ×0.5, damage ×1.25 · Elite Hunt affixes 14 waves early, elites ×2, elite coins ×1/3 · Big Game spawn rate ×0.6, HP ×1.7, damage ×1.25, coins and XP per kill ×1.6 · Wild Draft +1 card, unweighted · coin bonus +10% (Wild Draft 0) |
| ★ PURE rule | `p3PureState()`, `p3PureNext()` | coin upgrades and relics off + clean loadout (×2 Coins off) + no mutator |
| Board | `FEATS`, `BOARD_TIERS`, `p3bFeatsMet()` | 22 feats in 4 tiers; 3 feats open the next tier |
| Charge Rack | `RACK_PRICES`, `CHARGE_CAP` | 5,200 / 10,000 / 16,000 / 26,000 coins; charges cap at 5 per type (Vanguard 7) |
| Respec | `RESPEC_FEE`, `respecQuote()` | exact refund of the coins paid; first free, then a 10% fee |
| Variants | `P3_VARIANTS`, `VARIANT_PRICE` | 7 (one per ability), 40,000 coins each |
| Paints | `P3_PAINTS`, `P3_PAINT_ORDER`, `PAINT_PRICE` | 6 per ship (base, Board, shop, Threat 3, Threat 10, Starlight); shop paint 50,000 coins; Starlight `#8fa8ff` comes with the Supporter Pack (`p35PaintsRegister()`) |
| Boss freeze resistance (Cryo Nova, Permafrost) | `BOSS_FREEZE`, `freezeEnemy()` | bosses freeze for 30% of the duration, then 2 s immune after thawing |
| Purchase confirm | `ARM_GUARD_MS`, `SKIP_ARM_MS`, `p3bArmTap()` | a second tap 350-2,500 ms after the first confirms |
| Victory-screen safety bank | `expPendingRun()`, `expBankPending()`, `save.pendingRun` | the clear is committed like Collect at the next launch |
| Escape / Android back | `closeTopSheet()`, `wireBackButton()` | topmost sheet first, then pause / resume |

**Phase 3.5 knobs** (build identity; tuned values: spec section 18, `tools/bot/README.md` "Phase 3.5 tuning"):

| What | Where in `game.js` | Value |
|------|-------|-------|
| Abilities: cooldowns and formula level | `P35_ABIL` (`cd0`, `cd10`, `flMax`, `fr`), `p35AbilCd()` | Tempest 8.5 → 8 s, Meteor 14.2 → 10 s, Singularity 18 → 12.6 s, Cryo 8 → 6 s, Chrono 12 → 9 s, Annihilation 19 → 13.5 s, Midas 72 → 54 s (Lv 1 → Lv 10); formula level at Lv 10 (`flMax`): Tempest 3.5, Meteor 4.5, Singularity 5, Cryo 4, Chrono 3, Annihilation 5, Midas 1; fire rate shortens the `fr` ones by up to ×1.4; never under 0.5 s |
| Abilities: damage | `P35_ABIL_DMG_K`, `p35DmgK()` | 0.8 × (0.6 at Lv 1 … 1.0 at Lv 10) of the old ultimate formula |
| Abilities: levels | `p35AbilCost()`, `P35_ABIL_MAX` | Lv L → L+1 costs ⌊300 · 1.45^(L−1)⌋ coins (300 … 5,862; 18,219 per ability); Lv 1-10 |
| Ultimates: kinds (3.5) | `P35_KIND`, `p35KindIx()`, `save.p35.abil.eq` = [weapon, utility] | weapon: Tempest, Meteor Strike, Singularity, Annihilation · utility: Cryo Nova, Chrono Field, Midas Protocol; a new ultimate needs a row here (`NOVA.p35.check()` says so) |
| Ultimates: slots | `P35_SLOT_PRICE` (reads `P35_HP_PRICE.a`), `save.p35.hp.a` | 1 free; the second 6,000 coins (Hardpoints). Until 3.4 a third for 40,000 (`P35_SLOT3`, paid back by `p35Kinds()`) |
| Looks: how they are earned (3.5) | `LOOK_WAY`, `lookNorm()`, `save.unlocks.look` | Comic: a clear on the Frontier · Tarot: a clear on the Veil |
| Hardpoints | `P35_HP_PRICE`, `save.p35.hp` (`w`, `p`, `a` 0-1), `save.useSlots` (the Loadout's switch), `slotsActive()` | passive 4,000 · weapon 9,000 · ultimate 6,000 coins; until 4.0.1 two tiers each for weapons and passives (`P35_HP_OLD`, paid back by `p35Fourth()`) |
| Ability Tune (late cards, Builder B; regular hands from w31, 2026-12-20) | `P35_TUNE`, `P35B_TUNE_W0`, `P35B_TUNE_P`, `p35bTuneDeal()` | +25% damage and −8% cooldown per stack, max 3; Chrono +0.4 s slow, Midas +1.5 s rush. From wave 31 (`P35B_TUNE_W0`) each dealt hand (and reroll) deals each equipped ability with stacks left with chance 0.2 (`P35B_TUNE_P`), at most one Tune card per hand, in place of the lightest card (never the locked one); waves 1-30 deal as before |
| One-category hands (2026-12-20) | `p35bOneCat()`, `p35bCat()` (the `p2DealHand` hook `p35bHand()`) | a dealt hand whose cards are all one category of the 8.1 cadence metric (weapon new / level, stat, amplifier, Overcharge, ability) swaps its lightest card (never the locked one) for a card of another category: a regular pool card first, else a late card (in practice an Ability Tune); no knob, and a hand with two categories draws no extra random |
| Per-run caps | `P35B_CAP`, `P35B_CAP_MAX`, `P35B_CAP_WEEKLY`, `P35B_CAP_MIN_W`, `p35bCapsFor()` | 3 weapons + 3 passives, 4 + 4 with the Hardpoints; ★ PURE runs 3 + 3; the weekly a fixed 4 + 4; the Reaper 3 weapons at most; Twin Core never takes the weapon cap below 2 |
| Revive, the passive (4.0.2) | `REVIVE`, `STAT_UPS` `life`, `livesLeft()` | 2 stacks; back with 50% of the hull, 2 s safe, hostiles within 260 px are thrown back 170 px |
| Reaper and Spare Hardpoint (B patches) | `SHIP_RULES.reaper.slotMax`, `MODULES.hardpoint` | Reaper three weapons, with or without the fourth slot; Spare Hardpoint +1 weapon slot once per run (max the run's starting cap + 1), damage ×0.88, only while an unused weapon is left in the pool |
| Overflow (late cards) | `P35B_OF_K`, `P35B_OF`, `P35B_LATE_W`; `NOVA.p35b.ofOff` (tests and `bot.js --overflow off`: no Overflow is dealt; default `false`) | a maxed passive again at 0.5× its card (tuning 0.4-0.6), up to ⌈max / 2⌉ extra stacks: Amplify +9%, Rapid Fire +7%, Thrusters ×1.06, Reinforce +15 HP, Nanobots +0.4 HP/s, Targeting Array +10%, Knockback +0.15, Magnet ×1.225, Brilliance +10%, Adrenaline +4% fire / ×1.04 speed, Lethal Focus +17.5% crit damage (non-crits −2.5%); never Multishot, Precision, amplifiers or trade-off cards. Each late card (Overflow, Ability Tune) has draw weight 2 |
| Ship-bound weapon pool | `P35_SHIP_WEAPONS`, `p35InPool()` | Vanguard: Blaster, Nova Pulse, Aegis Shield · Reaper: Scatter · Bastion: Orbs · Specter: Swarm · Sovereign: Rail Beam |
| Ship prices | `SHIPS` (A14 patch in the Phase 3.5 region) | Reaper 800, Bastion 2,500, Specter 35,000, Sovereign 80,000 coins |
| Sovereign stats (2026-12-20) | `SHIPS.sovereign.mods` | +10% damage, +10% hull, −5% speed, −15% pickup range (was −10% and −30%, no hull bonus; spec 18.4 and 20). Its *Decree* rule is unchanged |
| Purchase confirm threshold | `P35_ARM_MIN`, `P35_ARM_SHARE`, `p35CoinTap()` | 2.2 coin purchases (ships, ability levels, Hardpoints, Fast Forward) of 5,000+ coins or 25%+ of the coins held arm on the first tap; a repeat buy of the same row within `ARM_GUARD_MS` (350 ms) is ignored (release fix, 2026-12-20) |
| Gem conversion (2.1 saves) | `P35_R`, `P35_GEM_SHIPS` | 1 gem = 120 coins (the tuner may raise it, never lower it); an owned Specter / Sovereign credits 800 / 1,500 gems |
| Reward clocks pay coins | `p35Coins()`, `P35_GE_K`, `P35_GE_FLOOR` | gem-equivalents (ge) × max(8, 0.0125 × reference income), rounded to 10 (100 coins per ge at a reference of 8,000) |
| Reference run income | `P35_REF_MIN`, `P35_REF_MAX`, `p35OnRunLogged()`, `save.p35.ref` | ref = 0.8 · ref + 0.2 · the run's base coins (runs of 3+ waves, without ×2 Coins; older records also without the retired ad double), clamped 400-25,000; a new save starts at 400 |
| Clock rewards in ge | `LOGIN_REWARDS`, `FIRST_CLEAR`, daily / quest / mastery `reward` | login 4 / 5 / 8 / 8 / 12 / 12 / 30 (days 1-7 never under 50 / 60 / 120 / 130 / 250 / 260 / 300 coins, so no day pays less than the one before; day 7 adds a Crate Key); dailies 10-14; first clear 100 ge (at least 2,000 coins) + 3 keys |
| Fast Forward for coins | `P35_FF_PRICE` | 1.33× 40,000 coins, then 1.67× 120,000 coins (or the Fast Forward Pack) |
| Store products | `P35_BOOSTS` (names, texts), `P4_CATALOG` (SKUs and prices since 2.3), `p35RenderStore()` | Fast Forward Pack 2.99 (USD list price; Ad-Free and Supporter as in the Store section). No coins are sold: ×2 Coins (2.99 until 2026-12-18) left the Store, owners keep it (`save.p2w.coinDoubler`) |
| Later conversions (2.1 downgrade) | `P35_LATE_CAP`, `P35_LATE_MAX`, `save.p35.late` | gems a 2.1 build wrote after 2.2 convert on the next boot at the same rate, at most 25 per boot (2.1's starting gems: its gem packs and ads never become coins), no notice; the raw count is logged, the last 20 kept |

**Phase 4 · A knobs** (launch plumbing, release 2.3; spec `docs/phase4-breadth-and-cadence.md` 4.1 and 4.2):

| What | Where in `game.js` | Value |
|------|-------|-------|
| Catalog | `P4_CATALOG`, `p4ForSale()` | `nova.adfree` 3.99 (while no Ad-Free / Supporter is owned) · `nova.supporter` 4.99 (while neither is owned) · `nova.supporter.upgrade` 0.99 (only to an owner of `nova.adfree`) · `nova.ffpack` 2.99 (while 1.67× is not owned) · `nova.x2coins` retired: restorable, never sold |
| Providers | `window.P4Billing`, `window.P4Ads` (defaults `p4SimBilling`, `p4SimAds`) | simulated; a provider object that exists before `game.js` runs replaces them |
| Simulated store | `P4_SIM_KEY`, `P4_SIM_PENDING_MS`, `P4_SIM_DELAY_MS`; `NOVA.p4.simNext()`, `simNextAd()`, `simRevoke()` | the account in `nova_simstore_v1`; a pending payment completes after 5 s; the store answers after 0.25 s |
| Ad placements | `P4_AD_PLACEMENTS` | `['revive']` only; Ad-Free and Supporter skip the ad |
| Entitlement ledger | `save.ent`, `p4EntAdd()`, `p4EntDerive()`, `p4Mirrors()` | entries `{ sku, ts, how, prov, st, rts }` (`how`: bought, restored, grandfathered, transfer); `speedPlus = max(ffBase, pack ? 2 : 0)` |
| Refunds | `p4Revoke()`, `p4DropStarlight()`, `save.p4.dev.rvk` | only that purchase's benefit; grandfathered entries (`prov: 'gf'`) never; one notice per refund |
| 2.3 migration | `p4Norm()`, `p4Migrate()`, `P4_BACKUP_KEY`; `NOVA.p4.__failAt`, `NOVA.p4.check()` | once (`save.p4v` 1): backup `nova_survivor_save_pre23_backup`, grandfathered `gf-*` entries, `save.sid`; every boot: shapes, what an older version sold meanwhile (`p4Adopt()`), derive, mirrors, the Starlight grant |
| Transfer code | `P4X_PREFIX`, `P4X_MAX_CHARS`, `P4X_MAX_RAW`, `P4X_RUNS`, `P4X_LOCAL`; `p4xEncode()`, `p4xDecode()`, `P4X_ERR` | `NVT1`; at most 200,000 characters and 1,000,000 bytes of JSON; `p4xClean()` refuses markup and prototype keys; the last 30 run-log records with "Include run history"; device-local (never in a code): `settings`, `muted`, `consent`, `save.p4.dev` |
| Import and Undo | `p4xImport()`, `p4xBuild()`, `p4xBootGuard()`, `p4xUndo()`; `P4X_BUNDLE_KEY`, `P4X_STATE_KEY` | the bundle `nova_xfer_backup_v1` (save, run log, 2.2 and 2.3 backups; kept until Undo uses it or the next import replaces it) and the state `nova_xfer_state`; the second boot that starts while an import applies puts the bundle back (E8) |
| Analytics provider | `P4_AN_PROVIDER`, `window.P4AnSink` (default `p4NoSink`); `NOVA.p4.setProvider(name)` (tests) | `null`: no prompt, nothing queued, stored or sent; a sink that exists before `game.js` runs replaces the no-op |
| Analytics events | `P4_EVENTS`, `P4_EVENT_ARR`, `P4_AN_STR`, `p4Track()`; `NOVA.p4.anTap()`, `anEvents()`, `anStats()` | 19 events with fixed fields: numbers, booleans and strings of at most 40 characters out of `A-Z a-z 0-9 _ . : -`; anything else is dropped and counted |
| Analytics queue | `P4_AN_QUEUE`, `P4_AN_TAP`, `p4AnFlush()` | 200 events in memory (never in storage; the oldest drops first), sent at a run's end and when the app is hidden; the test tap keeps 100 |
| Analytics consent | `save.consent`, `P4_AN_ASKS`, `p4AskDue()`, `p4ConsentSet()`, `P4_AN_TXT` | `{ an, at, prov }`: unset, granted or denied, for one provider; 3 prompts without an answer = denied; a tap in the prompt's first 0.7 s (`P4_AN_GUARD`) is no answer; a no empties the queue |
| Performance sample | `p4PerfTick()`, the `perf` event | only after a yes: one fps sample per second of play; sends the slowest tenth, the median and the most enemies |

**Phase 4 · B knobs** (cadence, release 2.4; spec 4.3 and 4.5, as built: 4.3.12 and 4.5.8). The weekly's lists and numbers belong to
a generation and are **frozen**: changing one would make two builds fly different weeklies. New content comes with a new generation.
Generation 2 began with release 4.0, generation 3 with 4.0.1 and generation 4 with 4.0.2 (`P4W_FIRST`): weeks flown under older rules keep their results and medals but cannot be flown any more.

| What | Where in `game.js` | Value |
|------|-------|-------|
| The week | `p4Week()`, `p4WeekById()`, `P4W_DAY0` | ISO 8601 week of the device's local date; index 0 = 2026-W01 |
| Setup generator | `p4WkSetup()`, `P4W_GEN`, `P4W_SHIPS`, `P4W_ABIL`, `P4W_MUTS`, `P4W_TWIST_IDS`, `P4W_GUNS`, `P4W_MODS`, `P4W_CARDS` | frozen (`tools/bot/weekly-gen1.json` to `weekly-gen4.json`): 5 ships and 6 abilities in turn, a mutator with chance 0.6, one of 8 twists |
| Twists | `P4W_TWISTS` | Blitz, Escorts, Elite Surge, Drought, Overstock, Wide Draft, Ironclad, Hair Trigger |
| The loan | `P4_WK_META`, `P4_WK_ABIL_LV`, `P35B_CAP_WEEKLY` | every coin track at level 8, the ability at Lv 5, 4 + 4 slots (5 + 5 up to generation 3) |
| Late ramp | `P4_WK_LATE` (`lateStep` of `p4WeekParams()`) | extra enemy HP and damage per wave after wave 20: 2% in generation 1, none in generation 2 (4.0), 2% again since 4.0.1 |
| Medals | `P4W_MEDALS`, `p4WkScore()`, `p4WkPay()` | 10,000 / 20,000 / 30,000 / a clear; 25 / 25 / 40 / 60 ge, paid in coins, once a week each |
| Seeded offers | `p4Seeded()`, `p4Deal()`, `p4DealCache()` | `Math.random` is the week's own generator while a hand or a cache is dealt |
| Result code | `p4RcEncode()`, `p4RcDecode()`, `P4_SHIP_IDS`, `P4_WPN_IDS`, `P4W_CS`, `P4_CC` | `NW1-…`, version 1, a 20-bit check; the lists are append only |
| Weekly save | `save.p4.wk`, `P4W_KEEP`, `P4W_RIVALS` | own results of the last 12 weeks flown, 30 rivals' codes, the callsign |
| Log points | `P4L_RATE`, `p4LogRun()` | wave 10, boss 25, clear 150, Board feat 40, weekly medals 50 / 50 / 75 / 100 |
| Marks | `p4LogCost()`, `P4L_MARKS` | mark n costs min(3,000, 400 + 120 × (n − 1)) points; 24 marks = 42,520 |
| Earlier flights | `p4LogCredit()`, `P4L_RETRO` | 10 a wave, 25 a boss, 150 a clear, at most 15,000, once |
| Looks | `P4_COS`, `p4CosApply()`; drawn by `Sprites.setTrail()`, `FX.killFx()`, `Space.setMenuTheme()`, `.fr-*` in `style.css` | one per kind; kill effects have at most 6 particles, 5 effects a frame, none with Reduced effects |
| Test handles | `NOVA.p4.weekly`, `NOVA.p4.log` | setup, start, score, codes; state, add, equip |

Reset your save anytime from the browser console:
```js
localStorage.removeItem('nova_survivor_save_v2'); location.reload();
```
The simulated store account (`nova_simstore_v1`) survives a reset, so Restore purchases still returns
what you bought; remove that key too for a clean store account. The transfer keys (`nova_xfer_backup_v1`,
`nova_xfer_state`) are not part of the save either: Undo last import stays available after a reset.

---

## ⚖️ Note on monetization & sprites

- **Sprites:** all art is **generated procedurally** in [sprites.js](sprites.js). Material maps are
  lit per pixel into offscreen canvases at load, so there's no licensing, no downloads and almost no
  weight. To use bitmap art instead (e.g. CC0 sheets from Kenney.nl / OpenGameArt), load the
  images and swap the `Sprites.draw(...)` calls in `game.js` for `ctx.drawImage` of your atlas.
- **Fonts:** Saira and Manrope are self-hosted under the SIL Open Font License 1.1 (see
  [assets/fonts/OFL.txt](assets/fonts/OFL.txt)); `build-standalone.py` inlines them into the
  single-file build.
- **Store policy:** randomized rewards are earn-only, and their odds and pity rule are shown before
  every pull. Nothing sold changes combat power. In many markets paid random items mean odds-disclosure
  laws and higher age ratings (for example PEGI 16 from June 2026); keep it that way when real billing
  ships. See [ROADMAP.md](ROADMAP.md) for the decision log.

Built from scratch. MIT licensed. Have fun — and go easy on the whales. 🐳

# Looks: Original, Comic, Tarot (release 3.2)

Owner request of 2026-12-24: the two designs of the owner's canvas "Nova Survivor UI", Comic and Tarot, as themes **in addition to** the
original look.

- A look is chosen at the top of **Settings**, in the menu and in a paused run. It changes at once and a run goes on.
- **Comic and Tarot are earned (3.5,** owner request of 2026-12-25**):** Comic with a clear of wave 40 on The Frontier, Tarot with one on The Veil.
  Any ship and any Threat level count, with or without a mutator; the weekly does not. The victory card shows the new look with a button *Wear it*,
  the gear in the menu gets a dot, the Maps sheet names the look as the prize of the first clear, and a tap on a locked tile says how. Whoever
  wore a look when 3.5 came keeps it, and clears from before count (`LOOK_WAY`, `lookNorm()`, `save.unlocks.look`).
- The original stays the default. A save without the field, a new player, a locked look and an unknown value all get the original.
- **A look never changes the rules.** The same seeded flight gives the same ship, hostiles, cards, coins and chance to the last digit in all
  three looks on all three maps (`themes.js --only flight`). The bonus map has the same rows and columns in every look.
- The original is unchanged. 79 scenes compared with release 3.1 under a fixed clock and fixed chance: same canvas, same page, same picture;
  only Settings has its new row. After Comic → Tarot → Original the page is exactly the original again.

| | **Comic** | **Tarot** |
|---|---|---|
| Idea | loud panels, ink outlines, halftone dots, sound words | a hand of printed cards, woodcut lines, brass and blood red |
| Fonts | Protest Strike, Comic Neue | Grenze Gotisch, Grenze |
| Menu | a page of six slanted panels around PLAY! | a big Play card and a fanned hand of five cards |
| Ways between screens | hangar doors, a flag, a blast, fire, coins, a page | the tapped card rises and turns over |
| Run | two dot screens, ink outlines, bursts, POW! | a star chart, fine rays, stars, numbered waves (XVII) |
| Level-up | full-width coloured panels | three dealt cards |

## Files

| File | Holds |
|---|---|
| `theme.js` | loaded first: reads `save.theme`, sets `html.th.comic` or `html.th.tarot` before the first paint; ink tables; the print step for sprites; `window.Theme` |
| `themes.css` | every rule of both looks. Each selector starts at `.th`, `.comic` or `.tarot`, so the original never sees it |
| `themepics.js` | 46 drawings as SVG text (panels, cards, doors, tiles) |
| `themeart.js` | the canvas: backdrops, effects, bolts, warnings, damage numbers, health bars, the pen that inks the game's own strokes |
| `themeui.js` | the page: titles, back arrows, picture heads, cards, HUD wording, sentence case; `undress()` takes everything back |
| `thememenu.js` | both menus, the pictures between screens, the moving drawings |
| `assets/fonts/` | five font families of the looks, subset to Latin, OFL 1.1 (`OFL.txt`) |

`game.js` only calls hooks: `TH.shown(id)`, `TH.hud(p, G)`, `TH.card(...)`, `TH.home(...)`, `TH.bossBar(...)` and `applyTheme()` / `setTheme(id)`.
All of them do nothing in the original look.

## How it works

- **Sprites.** The bake (albedo, height, material, light) stays the same. A look adds a print step: posterised light, halftone or engraved
  lines, an ink outline, its own colours per hostile. Sizes and hit boxes do not change. A look has one picture per sprite and turns it. Since 3.3 the
  hostiles move in parts: each layer is printed by itself, in the tones of the whole sprite, so all parts of a creature share one paper and ink.
- **Colours on the canvas.** `themeart.js` puts a pen on the game's canvas: every colour the game sets is mapped to the look's inks, additive
  light becomes flat print, and a coloured stroke gets an ink line under it. Warnings keep their shape, place and time.
- **Backdrops** draw only small signs one by one and lay the dot screens on whole device pixels. Nothing but the ground colour covers the
  whole page. The large tiles are painted over in turn (`slot()`): new inks never mean a new canvas. A frame costs ×0.70-0.85 of the
  original's on all maps (`perf.js --looks comic,tarot --maps frontier,veil,line`), and both looks need less memory.
- **Words.** The game's shouted labels become sentences ("WAVE 20 · BOSS" → "Wave 20 · Boss"). Names of maps, sectors, bosses, ships and
  weapons keep their capitals (`names()`). A `MutationObserver` rewords what the game writes before it is painted.
- **Pictures between screens** start with a real tap on a menu button; the game's own click follows at half time, under the picture. None of
  it runs with Reduced effects or the system's reduced motion.
- **The way back.** `undress()` moves every node back, removes its own nodes and gives every text its first wording.

## Rules for changes

1. A new screen needs an entry in `PAGES` or `POPS` (`themeui.js`): its title, its picture head, its back arrow.
2. A new hostile or boss works at once (colour from the ink table by its own colour); give it a line in `FOES` (`theme.js`) for a hand-picked ink. What it
   needs to move is in `docs/animation.md`; the looks print its layers without further work.
3. New canvas drawing needs nothing if it uses plain strokes and fills. Glow, bolts and text go through `FX`.
4. No `Math.random()` in a look: use `rnd()` in `themeart.js`, or the flights of the looks drift apart.
5. No `:has()`, `:is()`, `inset:`, `aspect-ratio`, no list that mixes `:focus-visible` with others (Android WebView 87, Safari 14).
6. A button that moves when touched must still answer where it stood, at every moment of the move, or the tap is lost under the finger: the menu cards of
   Tarot carry a copy of their own area (`::after`) that goes the opposite way at the same pace. The part `hand` steps through it.
7. An effect must bear any age: keep `age / life` between 0 and 1. A circle of negative radius is an error, not an empty picture. The main loop
   asks for the next frame first and never steps back (`frame()` in `game.js`), so one error costs one picture; the part `frames` tries it.
8. A new look needs: an id in `IDS` and its inks in `theme.js`, a tile in Settings, its rules in `themes.css`, a backdrop table `SKY`, and a map in
   `LOOK_WAY` (`game.js`) that opens it, with its name and picture beside it.

## Checks

`node tools/bot/themes.js` (parts save, flight, earn, switch, taps, hand, sizes, bars, cards, line, words, inks, calm, frames, memory, css), `node tools/shot.js . shots phone360 --theme tarot`
(every screen with its layout checks, four sizes), `node tools/bot/net.js --only tour --look comic` (every button once), all in `tools/regress.js`.

The look is stored as `save.theme` (`''`, `'comic'`, `'tarot'`), the earned ones as `save.unlocks.look`. Both travel with a transfer code. `theme.js` reads
both before the page is painted, so a locked look never flashes up. A name of a later version stays in the save and shows as the original.

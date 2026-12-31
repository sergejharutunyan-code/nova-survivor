# The sixth ship: the Shepherd (three ideas, one chosen)

Owner, 2026-12-26: "I also want to create a new ship". Three ideas stand on the owner's private weapon page, each with a picture and a small sketch that can be flown.
**The owner marked the Shepherd on that page (2026-12-26).** Nothing is built yet. By the two-year plan the ship comes with release 4.1, and one of the other two ideas as the
seventh ship with 5.0. The first step of 4.1 is a playable Herd on the trial page, so that "close to the Homing Swarm" (below) is settled by feel before anything is drawn.

![From the left: the Vanguard for comparison, Corsair, Weaver, Shepherd, one of the Shepherd's drones](ships-draft.jpg)

| | Corsair, the raider (my proposal) | Weaver, the spinner | Shepherd, the carrier (**chosen**) |
|---|---|---|---|
| In one line | hooks a foe from afar, drags it through the crowd and into its mines | draws a wake of light; close a loop, and everything inside bursts | sends drones where the bow points; hold still, and they come back as a guard |
| First weapon | **Harpoon:** takes the toughest foe in reach and pulls it in, whatever stands in the way gets hurt | **Light Wake:** the path you fly burns foes that touch it | **Herd:** three drones that hunt, return to the deck and start again |
| Second weapon | **Mine Layer:** leaves mines behind the ship | **Noose:** pulls foes a little towards the middle of your last loop | **Beacon:** marks a spot that all drones attack at once |
| Its rule | Scavenger: four cards in every cache instead of three, 20 % less experience | Loose thread: no weapon fires forward at the start, flying is the attack | Open deck: six drones at most, but the ship itself is slow |
| For it | control over where foes are, which is new here; fully worked out on paper | the most unusual one, and made for a single thumb | you command instead of aiming; drones are easy to read and nice to collect |
| Against it | hook and mines are known from other games | needs the most trying out; in a dense crowd a loop is hard to close | close to the Homing Swarm, which also hunts by itself |

- **The numbers of the Corsair** (40,000 coins, speed +6 %, magnet +20 %, the weapons with levels and evolutions) are in `phase4-breadth-and-cadence.md`, section 4.4.2 on. They were
  written for release 2.5: base stats, maps and two kinds of ultimate came later, and the recipes follow whatever `weapons-rework.md` ends with.
- **The drawings** use the tools of `sprites.js`: `drafts/ship-hulls.js` holds one function per hull, `node docs/drafts/render-ships.js <folder>` makes the pictures.
- **What the build has to respect:** a ship costs coins earned in play and is never sold; its two weapons join every ship's pool once it is owned; they fork and evolve by
  the rules of 4.0.1 (a form may ask for a partner weapon); `P35_WEAPONS` (the seven weapons of old saves) must be a fixed list before an eighth weapon exists, because it is filled from `WEAPONS` today; the ship
  joins the weekly challenge only with the next generation (generation 3 runs since 28 December 2026, so that is the fourth); a picture, a paint job per look, shots, marks and icons in all three looks.
- **What changed around it with 4.0.1:** two evolutions of the Homing Swarm now fly as well. The Wyvern Pair hunts by itself, the Rail Dragons stay at the wings and fire the pilot's Rail Beam.
  So the Herd has to be told apart at a glance, and by its rule: drones go where the bow points and come back as a guard when the ship holds still. No other weapon can be sent.

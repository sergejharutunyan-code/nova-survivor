# Engagement Psychology and Design Depth in Survivors-likes and Roguelites

Method note for the report writer: this session's network blocked direct page fetches (no allowed hosts), and the shared web-search budget ran out partway through. Every finding below comes from search-result extracts of the cited pages, not full-text reads. Source-type tags: **[peer-reviewed]**, **[designer/primary]** (developer statements or talks), **[press]** (journalism or interviews), **[opinion/blog]**, **[guide/fan]**, **[secondary]** (a summary of another source). "Verify" means the claim had only secondhand support.

---

## 1. Reward psychology: why survivors-likes feel "addictive" in the moment

### Takeaway
Survivors-likes stack several reinforcement mechanisms in one short loop:
- near-continuous XP feedback
- randomized level-up offers and chest contents, which are variable-ratio style rewards
- slot-machine-style reveal theatre
- a fast escalation from weak to overwhelming power
- a fixed run length that turns most failures into "near misses"

The evidence supports the parallels with gambling at the level of presentation and reinforcement schedule. In Vampire Survivors none of these rewards is sold for money. Research on "juice" shows that feedback helps most when it is tied to player success and kept moderate. Amplifying it for its own sake does not help.

### Cited Findings
**Slot-machine lineage of the Vampire Survivors chest**
- Before Vampire Survivors, creator Luca Galante worked in the gambling industry. He used his knowledge of "flashy graphics for slot machines as part of the appeal for the game's chest-opening animations." — [Wikipedia: Vampire Survivors](https://en.wikipedia.org/wiki/Vampire_Survivors); PC Gamer, reporting Noclip's documentary under the headline "Vampire Survivors saved its creator from working on mobile gambling games" — [PC Gamer](https://pcgamer.com/vampire-survivors-saved-its-creator-from-working-on-mobile-gambling-games) [press]
- The chest sequence cycles potential rewards past the player "just like a slot machine, as a gold counter ticks up below." A slot game's treasure-chest jingle inspired it. Galante says the gambling work mostly taught him modular coding. — [The Xbox Hub](https://www.thexboxhub.com/the-treasure-chest-trick-behind-vampire-survivors/) [press/secondary]
- Sources disagree on how far the influence goes:
  - Game Developer's summary of a Game Informer interview (print only; the interview was never published online) says Galante's gambling-app background "didn't really influence the whole game's design, just the treasure chest openings." — [Game Developer](https://gamedeveloper.com/design/vampire-survivors-development-sounds-like-an-open-source-fueled-fever-dream) [press/secondary]
  - The Conversation says Galante "has applied his previous experience in the gambling industry to Vampire Survivors." — [The Conversation](https://theconversation.com/vampire-survivors-how-developers-used-gambling-psychology-to-create-a-bafta-winning-game-203613)
  - Kotaku reports that the gambling experience directly influenced the slot-machine-inspired animation that plays when a chest opens. — [Kotaku](https://kotaku.com/enter-the-gungeon-balatro-vampire-survivors-roguelikes-gambling-dodge-roll-cash-grab-2000690804)
- Galante on gambling harms: "When you go through those courses, when you find out how many people had their life ruined through gambling … that really changes something." — reported via [PC Gamer/Noclip coverage](https://pcgamer.com/vampire-survivors-saved-its-creator-from-working-on-mobile-gambling-games) [press] (verify exact wording against the Noclip documentary)

**Variable-ratio reinforcement and the compulsion loop**
- John Hopson (then at Microsoft, later Bungie's research lead) wrote in Gamasutra (2001) about reward schedules:
  - Fixed reward schedules produce bursts of activity followed by pauses, and players may walk away during those pauses.
  - Variable-ratio schedules sustain a high, steady rate of play.
  - Secondary sources credit this article with bringing the "compulsion loop" concept to games. — [GameAnalytics, "The compulsion loop explained"](https://www.gameanalytics.com/blog/the-compulsion-loop-explained) [secondary]
- In his 2012 retrospective, Hopson noted: "People had been making games with random loot drops for years before anyone pointed out that they were creating variable ratio schedules." Behavioral game design has been called "creepy" and "freaking disturbing" and accused of promoting addiction. — [Game Developer, "10 years of behavioral game design with Bungie's research boss"](https://gamedeveloper.com/design/10-years-of-behavioral-game-design-with-bungie-s-research-boss) [press/secondary]
- Drummond & Sauer (2018, *Nature Human Behaviour* 2:530–532) studied 22 console games from 2016–17 that contain loot boxes. Almost half met five established characteristics that distinguish gambling from other risk-taking. Their central argument is that loot boxes use the variable-ratio reinforcement schedule that underpins many forms of gambling. — [Springer/Nature](https://link.springer.com/article/10.1038/s41562-018-0360-1); [Massey University release](https://www.massey.ac.nz/about/news/videogame-loot-boxes-similar-to-gambling/) [peer-reviewed]

**Near-misses**
- Clark et al. (2009, *Neuron*) used a simplified slot machine:
  - Near-misses were rated less pleasant than full misses but increased the desire to keep playing.
  - Near-misses recruited striatal and insula circuitry that also responds to monetary wins.
  - Near-miss activity in the rostral anterior cingulate varied with personal control.
  - Insula response correlated with self-reported urge and with a measure of gambling propensity.
  - Participants were non-gamblers; n = 40 in Experiment 1. — [PMC2658737](https://pmc.ncbi.nlm.nih.gov/articles/PMC2658737) [peer-reviewed]
- Game design lecturer Peter Howell (University of Portsmouth) argues that Vampire Survivors' structure makes nearly every failure a near miss: "every run in which players don't reach the 30 minute mark (considered a 'successful' run) will elicit this feeling." — [The Conversation](https://theconversation.com/vampire-survivors-how-developers-used-gambling-psychology-to-create-a-bafta-winning-game-203613); [University of Portsmouth blog](https://www.port.ac.uk/news-events-and-blogs/blogs/popular-culture/vampire-survivors-how-developers-used-gambling-psychology-to-create-a-bafta-winning-game) [expert commentary]

**Anticipation and layered rewards**
- Howell describes Vampire Survivors as built on "multilayered rewards":
  - gold collected in each run
  - gold spent between runs to enhance character abilities
  - a long list of achievements and unlocks — [The Conversation](https://theconversation.com/vampire-survivors-how-developers-used-gambling-psychology-to-create-a-bafta-winning-game-203613)
- Teddy Lee (Rogue Legacy) at GDC 2014, on the reward cycle: "You had something to look forward to, which made it fun." — [Engadget](https://www.engadget.com/2014/03/17/rogue-legacy-dubbed-a-descendent-of-dark-souls-2d/) [designer/primary via press]

**Juice and game feel (sensory feedback)**
- Hicks et al. (2019, CHI PLAY), "Juicy Game Design: Understanding the Impact of Visual Embellishments on Player Experience":
  - Two studies: n = 40 on two research games, and n = 32 on *Quake 3 Arena*.
  - Visual embellishments raised visual appeal in all games but affected perceived competence "only under specific circumstances."
  - The work builds on their DiGRA 2018 framework, "Good Game Feel: An Empirically Grounded Framework for Juicy Design." — [CORE PDF](https://core.ac.uk/download/492524999.pdf); [DOI 10.1145/3311350.3347171](https://unpaywall.org/10.1145%2F3311350.3347171) [peer-reviewed]
- Kao (2020, *Entertainment Computing* 34) ran the largest juiciness study to date. N = 3,018 played four otherwise identical versions of an action RPG with None, Medium, High or Extreme juice. A later citing paper reports that None and Extreme both significantly decreased player experience. — [x-mol abstract page](https://www.x-mol.com/paper/1307980428882448384); [dblp](https://dblp.uni-trier.de/rec/journals/entcom/Kao20.html) [peer-reviewed; per-level result is secondhand, verify in DOI 10.1016/j.entcom.2020.100359]
- A CHI 2024 study co-authored by Kao, Ballou, Gerling, Breitsohl and Deterding, "How does juicy game feedback motivate? Testing curiosity, competence, and effectance":
  - It varied three properties of feedback in an action RPG: amplification, dependence on player success, and variability.
  - **Success-dependence enhanced all measured motives. Amplification unexpectedly reduced them.** — [Imperial College Spiral](https://spiral.imperial.ac.uk/entities/publication/253c32f5-d124-4a23-88b5-9aaaf114608d) [peer-reviewed]
- Juicy haptics (University of Waterloo, 38 participants): vibrotactile feedback improved player-experience measures in both its "low juicy" and "high juicy" versions. — [Waterloo Haptic Experience Lab](https://uwaterloo.ca/haptic-experience-lab/projects/juicy-haptic-design-vibrotactile-embellishments-can-improve) [peer-reviewed project]
- A 2025 follow-up on "lushness" (decorative, non-interactive embellishments) did not support the hypothesis that it raises visual appeal. It also tested whether lushness adds cognitive load. — [KIT repository](https://publikationen.bibliothek.kit.edu/1000180225/158028424) [peer-reviewed; mapping of this URL to the lushness paper comes from a search extract, verify]

**Flow and low cognitive load**
- Jenova Chen, "Flow in Games (and Everything Else)" (*CACM* 50(4), 2007): well-designed games move players into their personal "Flow Zones." Designing interactive experiences centers on keeping players in flow. His thesis game flOw (2006) explored "User-Centered Dynamic Difficulty Adjustment" based on player choice. — [CACM](https://cacmb4.acm.org/magazines/2007/4/5692-flow-in-games-and-everything-else/fulltext); [Wikipedia: flOw](https://en.wikipedia.org/wiki/Flow_(video_game)) [primary/academic viewpoint]
- Game Maker's Toolkit, "How to Keep Players Engaged (Without Being Evil)":
  - Each new item gives an exciting reason to stay engaged, but the effect fades quickly.
  - Flow only arrives when a challenge is neither too easy nor too hard. — [GMTK transcript (Amara)](https://amara.org/videos/GiPVDnjaCxBU/en/3100863) [respected design analysis]
- Removing manual aiming lowers the skill barrier, while weapon evolutions and Hyper mode keep players chasing bigger screen-clearing moments. — [Choost Games tier list](https://choostgames.com/blog/vampire-survivors-tier-list/) [opinion/blog]
- **Power fantasy curve:** auto-attacks, build optimization and escalating swarms make the genre "a power fantasy about numbers rather than a survival test about reflexes." — [Choost Games subgenre guide](https://choostgames.com/blog/bullet-hell-subgenres-guide/) [opinion/blog]
- Galante, as headlined: "I felt like playing 30 hours of story mode was actually the tutorial… too many RPGs and JRPGs end after their combat really gets good… which is where the roguelike formula is so great." — [GamesRadar](https://www.gamesradar.com/games/roguelike/i-felt-like-playing-30-hours-of-story-mode-was-actually-the-tutorial-too-many-rpgs-and-jrpgs-end-after-their-combat-really-gets-good-vampire-survivors-creator-says-which-is-where-the-roguelike-formula-is-so-great) [designer/primary via press]

**Criticism of choice cadence**
- Dave Crooks, co-founder of Dodge Roll (*Enter the Gungeon*), April 2026:
  - The "slot machine" aspect of Balatro and Vampire Survivors has shifted roguelike design.
  - "The most obvious thing I see is a screen that pops up three choices every 45 seconds."
  - He calls the genre "a little cash-grabby." — [Kotaku](https://kotaku.com/enter-the-gungeon-balatro-vampire-survivors-roguelikes-gambling-dodge-roll-cash-grab-2000690804); [PC Gamer](https://pcgamer.com/games/roguelike/as-enter-the-gungeon-celebrates-its-10th-anniversary-its-creators-have-some-choice-words-for-the-modern-roguelike-were-seeing-it-mutate-to-the-version-of-itself-that-popularity-obfuscates) [designer opinion]

### Inferences
- A typical survivors-like run runs several reinforcement schedules at once:
  - near-continuous reinforcement from XP gems
  - variable outcomes from level-up offers, softened by player choice
  - variable-ratio rewards from chests, presented as a slot reveal
  - steady accumulation of meta-currency

  Hopson's model predicts a high, steady rate of play with no "post-reinforcement pause" in which the player would naturally stop. That is a plausible mechanism for "one more run." This is an inference; no study tests it in survivors-likes.
- Clark et al. found that near-miss effects depend on personal control. Roguelites give players a lot of control, through build choice and positioning, so they may strengthen the "I almost had it" pull compared with pure chance. This has not been tested in games.
- The juice findings point the same way:
  - Feedback that tracks player success (kills, crits, evolutions) motivates.
  - Indiscriminate amplification, extreme effects or non-interactive decoration does not, and may cost readability.
- The gambling-style elements in Vampire Survivors are presentational and unmonetized. The ethical risk appears when the same theatre is attached to paid randomness or engineered near-misses around purchases (see Section 5).

### Gaps
- **Sunk cost:** I found no peer-reviewed study of the sunk-cost effect in roguelites or survivors-likes. The search budget ran out before I could look further.
- **"Number go up":** I found no research on incremental number displays specifically. Quantic Foundry's "Power" motivation is the nearest empirical construct (Section 2).
- **Session length and "one more run":** I found no direct research on the "one more run" or Zeigarnik effect in games, and no reliable mobile session-length benchmarks (e.g., GameAnalytics); searches ran out.
- **Anticipation:** I did not research the neuroscience of anticipation, such as dopamine reward-prediction work, in this session.
- **Primary text:** I could not read the full text of Hopson (2001), so the claims attributed to him come from secondary summaries.

---

## 2. Motivation frameworks: Self-Determination Theory, Quantic Foundry, player types

### Takeaway
Self-Determination Theory (SDT) research shows that games pull people in mainly by satisfying competence, autonomy and relatedness. Need satisfaction predicts "harmonious" engagement, while unmet needs predict "obsessive" engagement. Need satisfaction explains a game's appeal better than it explains problematic play.

In Quantic Foundry's empirical model, survivors-likes most directly serve four motivations:
- Power, which bridges Mastery-Achievement and Action-Social
- Destruction and Excitement (Action)
- Completion (unlock checklists)
- Discovery (secrets and evolutions)

They serve Social and Story motivations weakly.

### Cited Findings
**SDT core research**
- Ryan, Rigby & Przybylski (2006), "The motivational pull of video games: A self-determination theory approach" (*Motivation and Emotion* 30:347–363):
  - Four studies.
  - "the psychological 'pull' of games is largely due to their capacity to engender feelings of autonomy, competence, and relatedness."
  - Games can also enhance psychological wellness, "at least short-term." — [Springer PDF](https://link.springer.com/content/pdf/10.1007%2Fs11031-006-9051-8.pdf); [University of Rochester release](https://www.rochester.edu/news/printable.php?id=2719) [peer-reviewed]
- Follow-up: Przybylski, Rigby & Ryan (2010), "A Motivational Model of Video Game Engagement," *Review of General Psychology*. — [Essex repository record](https://repository.essex.ac.uk/7228/) [peer-reviewed; not read; record identity not verified]

**Harmonious vs obsessive engagement**
- Przybylski, Weinstein, Ryan & Rigby (2009), "Having to versus Wanting to Play" (*Cyberpsychology & Behavior* 12(5):485–492):
  - Drawing on SDT and the dualistic model of passion, they hypothesized that need satisfaction fosters *harmonious* passion.
  - Later citing papers summarize that harmonious passion was linked to better life satisfaction, more energy after play and higher enjoyment. — [Essex repository](https://repository.essex.ac.uk/1605/) [peer-reviewed; outcome details secondhand]
- A later study, "Unsatisfied needs as a predictor of obsessive passion for videogame play," links unmet needs to obsessive passion. — [QUT ePrints](https://eprints.qut.edu.au/211964) [peer-reviewed]
- An SDT "pull and push" study found that "the pull toward problematic video game engagement is explained in part by both the appeal of video games and the risk of developing a problematic style of engagement." Appeal and risk are distinct factors. — [Carleton GOAL Lab PDF](https://carleton.ca/goallab/wp-content/uploads/Exploring-the-Pull-and-Push-Underlying-Problem-Video-Game-Use_-A-Self-Determination-Theory-Approach.pdf) [peer-reviewed]

**SDT applied to Vampire Survivors**
- Howell explicitly ties Vampire Survivors' appeal to the basic needs of **competence** and **autonomy**. — [The Conversation](https://theconversation.com/vampire-survivors-how-developers-used-gambling-psychology-to-create-a-bafta-winning-game-203613)

**Quantic Foundry Gamer Motivation Model**
- Structure:
  - 12 motivations: Destruction, Excitement, Competition, Community, Challenge, Strategy, Completion, Power, Fantasy, Story, Design, Discovery.
  - Grouped into 6 pairs by correlation.
  - Three higher-level clusters (Immersion-Creativity, Action-Social, Mastery-Achievement) that held across regions.
  - Two bridges: **Discovery** links Immersion-Creativity with Mastery-Achievement, and **Power** links Mastery-Achievement with Action-Social.
  - Derived by factor analysis and hierarchical clustering. — [Nick Yee, ironSource LevelUp](https://medium.com/ironsource-levelup/what-motivates-gamers-ccbffe9180c0); [Quantic Foundry, GMP v2 write-up](https://quanticfoundry.com/2015/07/20/how-we-developed-the-gamer-motivation-profile-v2/) [primary/industry research]
- Sample sizes reported across Quantic Foundry materials: more than 400,000 gamers in the original analysis and more than 520,000 in a 2024 report. — [Nick Yee, ironSource LevelUp](https://medium.com/ironsource-levelup/what-motivates-gamers-ccbffe9180c0); [Quantic Foundry Insight Report](https://quanticfoundry.com/insight-report/) [verify which figure belongs to which source] A 2026 overview cites more than 1.75 million participants. — [Quantic Foundry overview via Game Industry Library](https://gameindustrylibrary.com/documents/pdf-overview-of-the-key-features)
- Definitions:
  - **Power:** "The importance of becoming powerful within the context of the game world."
  - **Completion:** "The desire to complete every mission, get every collectible, and discover hidden things."
  - Power and Completion often go together, though some players collect cosmetics without caring about power.
  - **Destruction:** high scorers are "agents of chaos and destruction." — [QF v2 write-up](https://quanticfoundry.com/2015/07/20/how-we-developed-the-gamer-motivation-profile-v2/); [QF Model Reference](https://quanticfoundry.com/wp-content/uploads/2019/04/Gamer-Motivation-Model-Reference.pdf)
  - **Excitement:** players are "drawn to action-packed gameplay full of surprises." — [Nick Yee, "A Closer Look into the 12 Gamer Motivations"](https://medium.com/ironsource-levelup/a-closer-look-into-the-12-gamer-motivations-8d156ff0151a)
  - **Discovery:** "Explore. Tinker. Experiment." — [QF GDC 2020 slides](https://quanticfoundry.com/wp-content/uploads/2020/08/GDC-2020-Slides-Player-Segments-Quantic-Foundry.pdf)

### Inferences
**Mapping survivors-likes onto Quantic Foundry's model** (my inference; Quantic Foundry has published no genre data that I found):
- **Strongly served:**
  - Power (the weak-to-godlike curve)
  - Destruction and Excitement (screen-filling effects, swarms, surprise chests)
  - Completion (long unlock and achievement lists, relic and character collection)
  - Discovery (secret characters, weapon evolutions, hidden stages)
- **Moderately served:** Strategy (build planning) and Challenge (difficulty ladders, curses).
- **Weakly served:** Competition and Community (mostly solo), Story and Fantasy (minimal narrative, except Hades-style designs), and Design (little self-expression beyond builds).
- Because Power bridges the Action and Mastery clusters, the genre can attract both "action" and "achievement" players. That breadth may help explain its mass appeal.

**SDT lens:**
- Competence comes from visible escalation and mastery.
- Autonomy comes from build choice and route or character selection.
- Relatedness is the least-served need in typical survivors-likes. It is a plausible differentiator: Hades-style characters, co-op, asynchronous comparison or community seeds.

**Healthy-engagement implication:** design for "wanting to play" (harmonious passion) by satisfying needs inside the game, not by applying pressure from outside it (timers, streak penalties). The SDT literature links need frustration, not playtime as such, to obsessive engagement.

### Gaps
- I found no Quantic Foundry data specific to roguelike, roguelite or survivors-like audiences. Their game-audience dashboards may contain it, but they were not reachable.
- I did not research Bartle's player types (Hearts, Clubs, Diamonds, Spades, 1996) in this session, so I have no sourced claims about them. They were derived from multiplayer MUD players and are less relevant to a single-player survivors-like than Quantic Foundry's survey-derived model, but treat that as unsourced background.
- I did not reach the PENS (Player Experience of Need Satisfaction) instrument details, or effect sizes from the Ryan 2006 and Przybylski 2009 papers.

---

## 3. Meta-progression: genuine growth vs grind treadmill vs mastery; unlocks vs stats

### Takeaway
Designers of the genre's landmark games converge on one goal: make death feel like progress rather than punishment. They differ in how they deliver it:
- Hades uses narrative plus many progression channels.
- Dead Cells uses "death as progression," with blueprints and banked cells.
- Rogue Legacy uses stat-buying manor upgrades.
- Slay the Spire uses minimal meta-progression and a difficulty ladder.

Practitioner consensus, which comes from industry blogs rather than research, favors unlocks that add *options* or change behavior over flat stat increases that add *power*. Flat stats compound, undermine skill and invite a grind. Opt-in assist systems such as Hades' God Mode are the cleanest way to give struggling players power without corrupting the core challenge.

### Cited Findings
**The core design decision**
- Game Maker's Toolkit, "Roguelikes, Persistency, and Progression" (Season 5, Episode 2):
  - "One of the biggest decisions for any developer making a roguelike is whether or not to add persistent upgrades."
  - Roguelikes can be accused of offering no sense of progression.
  - Some games give a feeling of advancement without changing difficulty. Its example is a hub shop where run money buys things, but not core power boosts like extra health. — [GMTK transcript (Amara)](https://amara.org/v/C3BEW); [TheTVDB listing](https://thetvdb.com/series/game-makers-toolkit/episodes/7018765) [respected design analysis]

**Hades (Supergiant)**
- Supergiant set out to make dying and restarting interesting by focusing on story and adding more elements of permanent progression. It chose many channels of permanent progression plus a narrative that evolves between playthroughs (paraphrased from the interview). — [Tom's Guide interview](https://www.tomsguide.com/features/hades-exclusive-interview-supergiant) [designer/primary via press]
- Greg Kasavin built Hades' narrative hooks around the same persistence structure that roguelikes use for gear. He describes *reactivity* as a core goal: moments where players feel the game is paying attention to them (paraphrase). — [Game Developer](https://gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death) [designer via press]
- Where other games hand out story as a reward for success, Hades uses it to reward failure. — [PC Gamer review](https://www.pcgamer.com/hades-review) [press/critic]
- Each death brings a minor reward: resources to buy upgrades or, more enticingly, nuggets of court gossip from conversations with the gods (paraphrase). — [NPR](https://www.npr.org/2020/11/15/934539471/life-is-hellish-enough-thats-why-i-had-to-stop-playing-hades) [press/critic]
- Kasavin's team asked whether death could feel like something players look forward to rather than dread. The internal label was "narrative roguelike." — [Vice](https://www.vice.com/en/article/how-hades-made-a-genre-known-for-being-impossibly-hard-accessible) [press]
- The Hades II director, as headlined: "If you don't finish the run, it doesn't mean that you failed." — [GamesRadar](https://gamesradar.com/games/hades/hades-2-director-challenges-roguelike-convention-if-you-dont-finish-the-run-it-doesnt-mean-that-you-failed) [designer via press]
- Kasavin cited replayability as a foremost goal, with "multiplicative design content and story that adapts to player progression" as key focuses. — quoted in [Benjamin Glover, Substack](https://benjaminglover.substack.com/p/why-hades-was-a-success) [secondary/opinion; verify against original]
- **God Mode:**
  - Starts at 20% damage resistance and adds 2% per death, capped at 80% (reached after 30 deaths).
  - It does not disable achievements. Guides for Hades II report it can be toggled without losing accumulated resistance ([Vandal](https://vandal.elespanol.com/en/hades-2/god-mode-in-hades-2-how-to-enable-it-benefits-and-drawbacks.html)).
  - It is widely framed as an accessibility feature. — [Inverse interview](https://inverse.com/gaming/hades-god-mode-interview); [PC Gamer guide](https://www.pcgamer.com/au/hades-guide-tips-and-tricks); [GamesRadar](https://www.gamesradar.com/hades-god-mode-achievements); [Lords of Gaming](https://lordsofgaming.net/2020/11/hades-godmode-is-an-accessibility-feature) [press/guide]
- One design analysis classifies Hades as combining unlocks with a permanent stat source, the Mirror of Night. — [a327ex, "Roguelite Design Analysis"](https://a327ex.com/posts/roguelite-design-analysis) [opinion/analysis]

**Dead Cells (Motion Twin)**
- Sébastien Bénard's GDC 2019 talk, "Dead Cells: What the F*n!?", describes choosing to treat "death as progression" rather than punishment. — [Game Developer](https://www.gamedeveloper.com/design/the-secrets-of-dead-cells-smart-constraints-unlocking-the-vault-3); [GDC-talk summary blog](https://stevelilleyschool.blogspot.com/2019/04/gdc-2019-talks-into-breach-and-dead.html) [designer talk via secondary summaries]
- A related GDC video carries the title "How cheating and making player life easier helped Dead Cells shine." — [Game Developer](https://gamedeveloper.com/design/video-how-cheating-and-making-player-life-easier-helped-i-dead-cells-i-shine) [designer talk; title only]
- Mechanics:
  - Cells can only be spent at the end of a dungeon section. Dying before then loses all collected Cells.
  - New upgrades come from blueprints found in levels, which must be carried out of the level to count. — [Wikipedia: Dead Cells](https://en.wikipedia.org/wiki/Dead_Cells)
- A Game Informer interview with Bénard describes the game as rewarding time spent with power boosts that make later runs easier. — [Game Informer](https://gameinformer.com/interview/2018/12/30/dead-cells-designer-discusses-scrapped-ideas-roguelikes-and-the-potential-for) [designer via press]
- Steve Filby of Motion Twin (PAX East 2019): the team considered letting players lock items but rejected it because it would reduce variety and push players toward one build (paraphrase). — [The Young Folks](https://www.theyoungfolks.com/video-games/131438/dead-cells-dlc-interview-with-motion-twins-steve-filby/) [designer via press]
- Bénard (in French): "La plus grosse difficulté était de ne pas lasser le joueur" ("the biggest difficulty was not to tire/bore the player"). — [CNC](https://www.cnc.fr/jeu-video/actualites/sebastien-benard-dead-cells---la-plus-grosse-difficulte-etait-de-ne-pas-lasser-le-joueur_905050) [designer via press]
- Critique: permanent upgrades can create an awkward middle period in which players feel too weak without upgrades but have not yet unlocked the substantial ones. The same critic sees this problem in Vampire Survivors. — [Kokutech blog](https://www.kokutech.com/blog/gamedev/design-patterns/flow-state/dead-cells) [opinion/blog]

**Rogue Legacy (Cellar Door Games)**
- Cellar Door's early design notes sketch the loop as "Play -> Fun + Change -> Death -> RPG." Features unlock as the player progresses and dies. — [Cellar Door design notes](https://cellardoorgames.com/rogue-legacy-design-notes); [Game Developer](https://gamedeveloper.com/design/take-a-look-at-the-early-design-notes-that-led-to-i-rogue-legacy-i-) [designer/primary]
- An experience system was cut during development. Teddy Lee describes "a local and a meta experience system giving you stat bonuses" that made the game messy. — [Wikipedia: Rogue Legacy](https://en.wikipedia.org/wiki/Rogue_Legacy) [secondary; quote attribution verify]
- Lee compared Rogue Legacy with Spelunky and The Binding of Isaac. The aim was a more forgiving, accessible game with permanent progression ("making failure fun"). — [Shacknews](https://shacknews.com/article/80415/cellar-doors-teddy-lee-discusses-rogue-legacy-and-making-failure) [designer via press]
- GDC 2014 postmortem, "Rogue Legacy Design Postmortem: Budget Development." — [GDC Vault](https://gdcvault.com/play/1020541/contactUs) [designer/primary; not read]

**Slay the Spire (Mega Crit)**
- Anthony Giovannetti's GDC 2019 talk, "Slay the Spire: Metrics Driven Design and Balance." The team collated data on every run to make specific changes to individual cards and enemies. — [GDC](https://gdconf.com/news/learn-slay-spires-successful-metrics-driven-approach-game-balancing-gdc-2019); [Game Developer](https://gamedeveloper.com/design/how-i-slay-the-spire-i-s-devs-use-data-to-balance-their-roguelike-deck-builder) [designer/primary via press]
- An unverified community study page characterizes the original game's meta-progression as "variety, not power": unlocks expand the space and never raise base stats. — [saschb2b game-mechanics notes](https://saschb2b.github.io/game-mechanics/games/slay-the-spire/) [unverified]
- Casey Yano on Slay the Spire 2 — [Destructoid](https://www.destructoid.com/were-microtransaction-haters-slay-the-spire-2-devs-explain-approach-to-early-access-confirm-easier-modding-and-win-streak-tracker/) [designer via press]:
  - The article's headline calls the team "microtransaction haters."
  - "If we update too often or make too many aggressive balance changes, progress and accomplishments may feel less impactful."
  - Win streaks are tracked per character "so you can be a bit more competitive—against your past even."

**Unlocks vs stats (practitioner views)**
- Many roguelites favor unlocks that add options (weapons, routes, characters) over flat stat increases. Flat stats compound, while unlocks that widen choice age better and keep balance manageable. — [Heroic Labs](https://heroiclabs.com/blog/what-is-meta-progression-in-games/) [industry vendor blog]
- Ask whether each unlock changes player behavior; if it does not, it is probably filler. Permanent upgrades that are too strong undermine skill; too weak, and players feel stuck. — [Entalto Studios](https://entaltostudios.com/5-essential-tips-to-make-your-roguelite-game-work/) [studio blog/opinion]
- Player pushback against stat-based meta-progression as dulling challenge. — [ResetEra thread](https://www.resetera.com/threads/im-starting-to-feel-that-stat-based-meta-progression-is-starting-to-ruin-roguelites-generally-speaking.1509337/) [player opinion]
### Inferences
**A useful taxonomy:**
1. *Option unlocks* add breadth: new weapons, characters, maps, modifiers. This sustains novelty and Discovery/Completion motivation without bypassing skill.
2. *Stat upgrades* add power: HP, damage, revives. These lower difficulty and serve competence for weaker players, but they compound, flatten challenge and turn into a grind treadmill.
3. *Knowledge/mastery progression* adds nothing to the save file. Players get better through learning. This is Slay the Spire's main axis and Koster's "fun = learning" (Section 4).
4. *Narrative/relational progression*, Hades' innovation, gives a reason to return that does not inflate power.

**Where the designers converge:**
- Make every death yield something visible (Hades, Dead Cells, Rogue Legacy).
- Keep the core challenge skill-dominant.
- Use opt-in systems for power assistance: God Mode is transparent, player-chosen and leaves achievements enabled.

**The "middle-period" trap.** Players feel weak until the important upgrades arrive. It argues for:
- front-loading the most impactful meta upgrades
- or capping stat meta at a modest total
- or making stat meta a toggleable assist

### Gaps
- **Risk of Rain:** I found no designer statement on its challenge-based unlock system; not researched.
- **Roguelike Celebration talks** on meta-progression: not reached.
- **Primary sources:** I could not access the Dead Cells and Rogue Legacy GDC talk transcripts or the Hades GDC material. There appears to be no dedicated Supergiant GDC talk on Hades meta-progression.
- **Teddy Lee quote:** search summaries attributed this to him: "The meta-genre as a whole seems to be going further and further into becoming time-burner gacha games." I could not pin down the original source, so it is excluded from the findings.
- **Mirror of Night:** no developer explanation of its specific design rationale found.

---

## 4. Depth and longevity: decisions, builds, discovery, mastery, difficulty ladders, readability

### Takeaway
Long-lived roguelites keep three things going:
- a learnable decision space that stays rich (Koster: fun is learning patterns, and boredom sets in when nothing is left to learn)
- decisions that remain interesting on the tenth repetition, not just the first (Sid Meier)
- an opt-in difficulty ladder for experts (Hades Heat, Slay the Spire Ascension)

Variety must be protected through data-driven balance and resistance to dominant builds. Readability limits how much spectacle a screen can carry.

### Cited Findings
**Interesting decisions**
- Sid Meier's GDC 2012 talk "Interesting Decisions" — [Game Developer](https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions); [GDC Vault](https://gdcvault.com/play/1015756/Interesting) [designer/primary]:
  - He revisited his 1989 line that a game is a series of interesting decisions.
  - He covered customization, trade-offs, and long-term vs short-term benefits.
  - On a cut secondary tech tree in Civilization, as reported: "something that's interesting you do once doesn't mean it's something interesting to do ten times."

**Fun as learning**
- Raph Koster, *A Theory of Fun*:
  - Fun is the brain's feedback while absorbing patterns.
  - "When we grasp a pattern, we usually get bored with it and iconify it."
  - Boredom sets in once nothing is left to learn.
  - Koster distinguishes fun (learning) from flow (exercising mastery).
  - The book asks "why do some games become boring quickly, while others remain fun for years?" — [Koster's slides (PDF)](https://www.raphkoster.com/gaming/atof/theoryoffun.pdf); [O'Reilly book page](https://oreilly.com/library/view/theory-of-fun/9781449363208); [Nick Montfort review](https://grandtextauto.soe.ucsc.edu/?p=656) [designer/primary + review]

**Novelty**
- Novelty is a strong but fast-fading engagement driver. — [GMTK transcript](https://amara.org/videos/GiPVDnjaCxBU/en/3100863)
- The Slay the Spire 2 team tried reducing the card pool, but players rejected it: "We need new stuff!" — [PC Gamer](https://www.pcgamer.com/games/roguelike/slay-the-spire-2-dev-says-an-early-idea-was-to-actually-reduce-the-card-pool-but-players-hated-it-we-need-new-stuff/) [designer via press]

**Run length and coherence**
- Yano on why Slay the Spire 2 has no endless mode: "the deckbuilding gets less exciting the longer a run goes on." — [GamesRadar](https://www.gamesradar.com/games/roguelike/slay-the-spire-2-wont-get-an-endless-mode-like-balatro-because-it-limits-infinite-strategies-but-creator-says-maybe-a-modder-will-think-of-a-way-to-make-it-work/) [designer via press]

**Build expression and variety protection**
- Motion Twin rejected item-locking because it reduces variety and funnels players into one build. — [The Young Folks](https://www.theyoungfolks.com/video-games/131438/dead-cells-dlc-interview-with-motion-twins-steve-filby/)
- Slay the Spire tuned individual cards and enemies from run-level data. — [Game Developer](https://gamedeveloper.com/design/how-i-slay-the-spire-i-s-devs-use-data-to-balance-their-roguelike-deck-builder)
- In survivors-likes, automated combat shifts "the entire design space… to build construction." Builds tend to come together "within a few minutes or not at all." — blog commentary: [Choost Games (Medium)](https://medium.com/@choost-games/why-bullet-heaven-games-are-the-best-thing-to-happen-to-roguelikes-b801262e2212); [Raja Arh (Medium)](https://rajaarh.medium.com/vampire-survivors-bullet-heaven-c70ed722fc32) [opinion/blog; exact attribution between these two posts unverified]

**Mastery**
- "At its heart, the roguelite genre is about mastery through repetition." — [Feed Me Design](https://www.feedme.design/why-we-cant-stop-playing-these-roguelites) [opinion]
- Roguelikes "offer you the possibility to keep trying, dying, and improving in a positive loop." — [Kwalee](https://www.kwalee.com/blog/can-roguelikes-teach-us-what-indie-gamers-really-want) [industry blog/opinion]

**Difficulty ladders**
- *Hades' Pact of Punishment and Heat:*
  - It unlocks after first defeating Hades and serves as the game's endgame loop. — [Kotaku](https://kotaku.com/everything-you-need-to-know-about-hades-endgame-1845239105)
  - Heat is self-imposed difficulty set before each run, built from "Conditions" with escalating "Ranks." Higher Heat yields better rewards up to a ceiling. — [Hades Wiki](https://hades.fandom.com/wiki/Heat); [RPG Site](https://rpgsite.net/feature/10287-hades-pact-of-punishment-heat-modifiers-and-how-to-maximize-your-rewards) [guide/fan]
  - Fan sources report a maximum of 63 Heat outside Hell Mode, with no rewards at that level. Sources disagree on where rewards stop. — [TheGamer](https://www.thegamer.com/hades-heat-pact-punishment-trivia/) [guide/fan; verify]
  - Headline claim: at the hardest settings, top players say a single attempt takes at least 85 hours. — [GamesRadar](https://www.gamesradar.com/hades-highest-difficulty-is-so-tough-that-top-players-say-a-single-attempt-takes-at-least-85-hours-to-pull-off) [press; unverified]
- *Slay the Spire Ascension:*
  - The original has 20 Ascension levels, each adding a modifier, on a per-character track. The top levels include enhanced elite movesets (18), enhanced boss movesets (19) and a double boss at the end of Act 3 (20).
  - Slay the Spire 2 cut the ladder to 10 levels. Guides note that many of the original's 20 steps "introduced only marginal changes."
  - Sources disagree on the exact unlock rule. — [PocketGamer guide](https://www.pocketgamer.com/slay-the-spire/ascension-guide); [AllThings.How](https://allthings.how/slay-the-spire-2-ascension-explained-every-level-and-how-it-differs-from-the-original/); [PCGamesN](https://www.pcgamesn.com/slay-the-spire-2/ascension-levels) [guide]

**Readability limits on spectacle**
- Extreme juice reduced player experience in the largest juiciness study. — [Kao 2020 (x-mol)](https://www.x-mol.com/paper/1307980428882448384)
- Amplifying feedback reduced motivation, while making it success-dependent increased it. — [CHI 2024 study](https://spiral.imperial.ac.uk/entities/publication/253c32f5-d124-4a23-88b5-9aaaf114608d)
- Decorative, non-interactive "lushness" did not raise visual appeal. — [KIT repository](https://publikationen.bibliothek.kit.edu/1000180225/158028424) [verify]

### Inferences
**Depth formula for a roguelite** (synthesis): sustained learning × meaningful trade-offs × opt-in escalation × protected variety × readable feedback.
- Survivors-likes front-load spectacle and power. Their depth must come from build interactions such as synergies and evolutions, from route and risk decisions, and from opt-in modifiers. These need to stay learnable for dozens of hours.

**Decision density vs decision quality:**
- Crooks's "three choices every 45 seconds" critique (Section 1) and Meier's "interesting once ≠ interesting ten times" point the same way.
- A high frequency of level-up picks is fine only if the picks carry real trade-offs. Otherwise they become slot-pulls dressed as choices.
- Options: escalate the stakes of choices over a run, mix in rarer high-impact decisions (evolutions, curses, branching paths), and allow rerolls, skips and banishes so players can express strategy.

**Difficulty ladders:**
- They extend expert longevity at low content cost.
- The Slay the Spire 2 revision suggests fewer, more meaningful rungs beat many marginal ones.
- Hades shows that *player-composed* modifiers (pick your own Conditions) add autonomy that a fixed ladder lacks.

**Discovery and secrets** feed Quantic Foundry's Discovery and Completion motivations (Section 2). They are a cheap source of longevity, provided secrets can be found through play rather than paywalled.

### Gaps
- I found no rigorous study defining or measuring "decision density" in roguelites.
- I found no research specific to survivors-likes on readability or visual clutter. The juice and lushness studies used other genres.
- I found no designer statements on synergy design, e.g., Binding of Isaac, Brotato or Vampire Survivors evolutions, and none on "variety vs coherence" (such as Hades' boon-by-god structure). Searches ran out.

---

## 5. Healthy vs exploitative engagement: dark patterns, evidence, ethical guidance

### Takeaway
The research separates engagement that serves the player (need satisfaction, harmonious passion, opt-in challenge) from engagement that serves business at the player's expense. The second kind runs on temporal, monetary and social dark patterns, aggressive ad prompts, pay-for-advantage, FOMO and paid randomness.

Most evidence is correlational:
- Loot-box spending correlates with problem gambling at roughly r ≈ .26–.27.
- FoMO links to gaming disorder through impulsivity and playtime.
- Pay-for-advantage scores correlate with worse Steam review scores, and the relationship strengthens over time.

Ethical-design guidance (Hodent, the Ethical Games code) reduces to one test: does this pressure serve the player's interests or mainly the business?

### Cited Findings
**Taxonomies of exploitative design**
- Zagal, Björk & Lewis (2013, FDG), "Dark Patterns in the Design of Games," classify "dark game design patterns" in three groups:
  - **Temporal:** demands on time invested, e.g., grinding, often paired with pay-to-skip.
  - **Monetary:** e.g., disguising true costs, pushing frequent microtransactions.
  - **Social-capital-based:** e.g., pressuring players to recruit friends or compete with peers. — [Chalmers record](https://research.chalmers.se/en/publication/177148); [Deceptive.design summary](https://deceptive.design/articles/dark-patterns-in-the-design-of-games); [arXiv 2024 mobile dark patterns study](https://arxiv.org/pdf/2412.05039) [peer-reviewed + secondary descriptions]
- Counterpoint: Deterding, Stenros & Montola (DiGRA 2020), "Against 'Dark Game Design Patterns'," argue the concept is not a productive starting point for ethical analysis. They note the original paper treats most other patterns as "value-neutral." — [White Rose PDF](https://eprints.whiterose.ac.uk/156460/1/DiGRA_2020_paper_189.pdf) [peer-reviewed]
- Petrovskaya & Zendle (2022, *Journal of Business Ethics*), "Predatory Monetisation?":
  - 1,104 players described transactions they found misleading, aggressive or unfair.
  - They identified **35 techniques across 8 domains**, including game dynamics designed to drive spending, predatory advertising and in-game currencies.
  - "Aggressive advertising" means pestering players to purchase "so often that it detracts from their enjoyment."
  - Many practices potentially conflict with the UK Consumer Protection from Unfair Trading Regulations 2008. — [Springer](https://link.springer.com/article/10.1007/s10551-021-04970-6) [peer-reviewed]

**Effects on reviews and reception**
- Petrovskaya, Deterding & Zendle (CHI 2022) ran a content analysis of 801 negative reviews of top-grossing games. Problematic microtransactions were prevalent and salient, with **mobile games featuring more frequent and different techniques than desktop games.** — [REPHRAIN](https://www.rephrain.ac.uk/paper/prevalence-and-salience-of-problematic-microtransactions-in-top-grossing-mobile-and-pc-games-a-content-analysis-of-user-reviews/) [peer-reviewed]
- A Kennesaw State working paper (Schymanski) scored Steam games on cosmetic, quality-of-life, time-saver, item and direct-power microtransactions. It found a "moderately strong negative correlation" between pay-for-advantage scores and positive-review percentage, and the correlation strengthened with time since release. — [Kennesaw PDF](https://campus.kennesaw.edu/colleges-departments/coles/centers/markets-economic-opportunity/docs/j-schymanski.pdf) [working paper; correlational]
- Lin, Bezemer, Zou & Hassan (*Empirical Software Engineering*) analyzed reviews of 6,224 Steam games. Players complain more about game design than about bugs, and most negative reviews are posted within the first seven hours. — [Springer](https://link.springer.com/10.1007/s10664-018-9627-4); [PC Gamer coverage](https://pcgamer.com/steam-study-finds-users-leave-negative-reviews-more-quickly-than-positive-ones) [peer-reviewed; older dataset]

**Loot boxes**
- Zendle & Cairns (2018, *PLOS ONE*), n = 7,422: loot-box spending was linked to problem-gambling severity (η² = 0.054). The direction is unclear: loot boxes may be a gateway, or problem gamblers may be drawn to them. — [PMC6248934](https://pmc.ncbi.nlm.nih.gov/articles/PMC6248934) [peer-reviewed]
- Follow-ups: a 2019 replication ("Loot boxes are again linked to problem gambling") and a study of 16–18-year-olds (n = 1,155) also found the link. — [Zendle & Cairns evidence to UK Parliament](https://committees.parliament.uk/writtenevidence/98535/html/)
- Garea, Drummond, Sauer, Hall & Williams (2021, *International Gambling Studies* 21(3):460–479) meta-analysed loot-box spending against problem gambling (15 studies) and excessive gaming (7 studies). The pooled correlation with problem gambling was r ≈ 0.26: "small-to-moderate, but clinically relevant." — [IDEAS/RePEc](https://ideas.repec.org/a/taf/intgms/v21y2021i3p460-479.html); [UTAS figshare](https://figshare.utas.edu.au/articles/journal_contribution/Meta-analysis_of_the_relationship_between_problem_gambling_excessive_gaming_and_loot_box_spending/22996898) [peer-reviewed meta-analysis]
- Massey University's coverage notes the causal direction still needs investigation. — [Massey](https://massey.ac.nz/about/news/the-loot-box-problem)
- Spicer et al., "Loot boxes, problem gambling and problem video gaming: A systematic review and meta-synthesis," reports a similar r ≈ 0.27. — [Plymouth PEARL](https://pearl.plymouth.ac.uk/handle/10026.1/17268) [peer-reviewed]

**Fear of missing out (FOMO)**
- Li, Griffiths et al. (1,127 Chinese university students): the link from trait FoMO to gaming disorder was fully mediated by impulsivity and gaming time. — [CORE PDF](https://core.ac.uk/download/327065538.pdf) [peer-reviewed]
- *Frontiers in Psychiatry* (2022, n = 324): depression and stress related to internet gaming disorder, partly through FoMO. — [PubMed 35222126](https://pubmed.ncbi.nlm.nih.gov/35222126/) [peer-reviewed]
- *Computers in Human Behavior Reports* (Dec 2024) proposes a "FoMO-Driven Loot Boxes Spiral Hypothesis." — [DOAJ](https://doaj.org/article/9e858f67693d4eebb05936643cdeca43) [peer-reviewed]
- Industry argument that limited-time content inflates perceived value because "if they can't get it now, they may never be able to get it." — [Game Developer](https://www.gamedeveloper.com/design/how-video-games-abuse-the-fear-of-missing-out) [opinion]

**Ethical guidance**
- Celia Hodent (PhD in cognitive and developmental psychology) is a former UX director at Epic Games (Fortnite) who has also worked at Ubisoft and LucasArts. — [Game Developer write-up of her GDC 2019 ethics talk](https://www.gamedeveloper.com/business/ethics-in-the-videogame-industry-a-mythbusting-and-scientific-approach); [Gamasutra interview](https://gamedeveloper.com/design/former-i-fortnite-i-ux-lead-digs-into-ethical-game-design); [GamesBeat op-ed, "Fun or addictive?"](https://gamesbeat.com/fun-or-addictive-addressing-warranted-concerns-while-avoiding-moral-panics-around-video-games-celia-hodent/) [expert/primary]
  - Her GDC 2019 talk addressed addiction, loot boxes, dark patterns and violence.
  - She prefers the term "exploitative patterns": design that benefits the company at the user's expense.
  - Her test is whether a game's pressures serve gameplay and players' interests or mainly business goals.
  - She argues the industry talks about addiction too lightly, which shuts down more useful discussion of over-rewarding engagement. Her GamesBeat op-ed also warns against moral panics.
- **Ethical Games:**
  - Founded by Hodent to develop an industry code of ethics. — [ACM Games](https://games.acm.org/?p=1655)
  - The first Ethical Games Conference took place on January 11–12, 2024. Partners include Thriving in Games Group (formerly the Fair Play Alliance) and KU Leuven's Digital Society Institute. — [ACM Games](https://games.acm.org/?p=1738)
  - The draft code includes these principles:
    - Engagement features such as notifications, time-limited events and progression should support enjoyment rather than manipulation or coercion.
    - Monetization should respect player autonomy and informed choice and avoid deceptive or exploitative dark patterns.
    - Games should be inclusive and accessible. — [GamesBeat](https://gamesbeat.com/group-launches-proposed-code-of-ethics-for-the-game-industry/); [Game Developer](https://www.gamedeveloper.com/game-platforms/there-s-a-new-initiative-to-create-a-game-industry-code-of-ethics); [Deceptive.design summary](https://deceptive.design/articles/ethical-games-toward-evidence-based-guidance-for-safeguarding-players-and-developers) [primary/press; code is a draft]
  - A 2025 paper examines the code's content, appeal and applicability. — [ORBi (ULiège)](https://orbi.uliege.be/handle/2268/341471) [peer-reviewed; not read]

**Monetization models in the genre**
- Vampire Survivors on mobile is free with no microtransactions. Its only monetization is optional ads watched for revives and gold. — [PocketGamer.biz](https://www.pocketgamer.biz/news/80396/vampire-survivors-surprise-launches-to-mobile/); [Tom's Guide](https://www.tomsguide.com/news/play-one-of-2022s-biggest-games-for-free-on-android-and-ios-now) [press]
- Poncle says it "couldn't find a 'non-predatory' mobile developer, so it did the job itself," and Galante is personally not a fan of microtransactions. — [PC Gamer](https://www.pcgamer.com/vampire-survivors-studio-says-it-couldnt-find-a-non-predatory-mobile-developer-so-it-did-the-job-itself) [designer via press]
- The App Store listing carries an "Offers In-App Purchases" label, which may relate to other content; this is unresolved. — [App Store](https://apps.apple.com/app/id6444525702)

**Gambling imagery and ratings**
- Balatro's poker theme temporarily earned it a PEGI 18 rating in 2024. Gambling-themed roguelikes such as Raccoin and CloverPit followed. — [Kotaku](https://kotaku.com/enter-the-gungeon-balatro-vampire-survivors-roguelikes-gambling-dodge-roll-cash-grab-2000690804) [press]
- CloverPit's developers: "Many AAA titles have been exploiting players." — [Gamepressure](https://www.gamepressure.com/newsroom/many-aaa-titles-have-been-exploiting-players-cloverpit-developers/ze89e8) [designer opinion]

### Inferences
- **The healthy/exploitative line is about whose interests the pressure serves, not about whether a mechanic is fun or compelling.** Variable rewards, juice and power curves are value-neutral tools. They become exploitative when coupled with:
  - money (paid randomness, pay-for-advantage)
  - coercive time structures (energy gates, streak punishment, FOMO events)
  - opacity (hidden odds, disguised costs)
  - pestering (aggressive ad or purchase prompts)
- The evidence on retention and reputation is limited and correlational, but it points one way:
  - Pay-for-advantage correlates with declining Steam sentiment over time.
  - Players complain more about mobile monetization than desktop.
  - The genre's landmark hits (Vampire Survivors, Slay the Spire, Hades) avoided predatory monetization and earned strong critical reception.

  This does not prove causation, but it undercuts the assumption that exploitative patterns are needed for longevity.
- For a mobile survivors-like, rewarded ads are the main monetization risk. Petrovskaya & Zendle's "aggressive advertising" category suggests capping prompts and keeping ads strictly opt-in.

### Gaps
- I found no causal or longitudinal study showing that dark patterns reduce long-term retention or lifetime value. The evidence is cross-sectional or review-based.
- I could not verify current app-store or regulatory requirements in this session: loot-box odds disclosure on Apple/Google, the Belgian ban, or China's disclosure rules. The search budget ran out.
- I found no direct study of energy timers' effects on player wellbeing or retention.
- The ESRB and industry counter-positions on loot-box harm were not systematically collected.

---

## 6. Direct analyses of why Vampire Survivors and survivors-likes are compelling

### Takeaway
The most credible direct analysis, by Portsmouth game-design lecturer Peter Howell in The Conversation, attributes Vampire Survivors' pull to four things:
- multilayered rewards
- satisfaction of the competence and autonomy needs
- slot-derived reward presentation
- a 30-minute structure that turns failures into near misses

Developer and critic commentary adds two more: low-friction auto-attacking and a numbers-driven power fantasy. Critics such as Dodge Roll's Dave Crooks warn that the genre's frequent-choice, slot-like cadence can tip into compulsion without depth.

### Cited Findings
- Vampire Survivors won Best Game at the 2023 BAFTA Games Awards, beating *God of War Ragnarök* and *Elden Ring*. — [The Conversation](https://theconversation.com/vampire-survivors-how-developers-used-gambling-psychology-to-create-a-bafta-winning-game-203613)
- **Howell's analysis** ("how developers used gambling psychology to create a BAFTA-winning game") — [The Conversation](https://theconversation.com/vampire-survivors-how-developers-used-gambling-psychology-to-create-a-bafta-winning-game-203613); [University of Portsmouth](https://www.port.ac.uk/news-events-and-blogs/blogs/popular-culture/vampire-survivors-how-developers-used-gambling-psychology-to-create-a-bafta-winning-game); [Stuff (republication)](https://stuff.co.za/2023/05/03/vampire-survivors-psychology-bafta-winning/) [expert commentary]:
  - multilayered rewards: gold in-run, upgrades between runs, a long achievement and unlock list
  - competence and autonomy as the satisfied needs
  - the near-miss effect created by the 30-minute "successful run" threshold
  - Galante's use of gambling-industry experience
- Galante says his gambling background shaped only the chest openings. — [Game Developer](https://gamedeveloper.com/design/vampire-survivors-development-sounds-like-an-open-source-fueled-fever-dream) The chest uses slot-style cycling rewards, a gold counter and a jingle. — [The Xbox Hub](https://www.thexboxhub.com/the-treasure-chest-trick-behind-vampire-survivors/) [press]
- Galante values the roguelike formula because it keeps players in the part of the game where combat "really gets good." Many RPGs end just as their combat peaks. — [GamesRadar](https://www.gamesradar.com/games/roguelike/i-felt-like-playing-30-hours-of-story-mode-was-actually-the-tutorial-too-many-rpgs-and-jrpgs-end-after-their-combat-really-gets-good-vampire-survivors-creator-says-which-is-where-the-roguelike-formula-is-so-great) [designer via press]
- **Genre definition:** in "bullet heaven," the player's character generates the bullets, usually as an auto-shooter, to clear waves while the player moves. The "survivors-like" name comes from Vampire Survivors' popularity. — [Wikipedia: Vampire Survivors–like](https://en.wikipedia.org/wiki/Vampire_Survivors%E2%80%93like)
- **Commentary on the core appeal** [opinion/blog]:
  - Removing aiming lowers the skill barrier. — [Choost Games](https://choostgames.com/blog/vampire-survivors-tier-list/)
  - The genre is a power fantasy about numbers rather than reflexes. — [Choost Games](https://choostgames.com/blog/bullet-hell-subgenres-guide/)
  - "By minute 20… you're walking through armies like they're made of paper." — [Choost Games (Medium)](https://medium.com/@choost-games/why-bullet-heaven-games-are-the-best-thing-to-happen-to-roguelikes-b801262e2212) [exact attribution among blog posts unverified]
- Critics argue gambling-style techniques exploit players. — [HackerNoon](https://hackernoon.com/the-vampire-survivors-effect-how-developers-utilize-gambling-psychology-to-create-addictive-games) [secondary/opinion; treat with caution]
- **Counter-critique from a genre peer:** Crooks says the "slot machine" aspect of Vampire Survivors and Balatro shifted roguelike design toward "a screen that pops up three choices every 45 seconds," and the genre has become "a little cash-grabby." — [Kotaku](https://kotaku.com/enter-the-gungeon-balatro-vampire-survivors-roguelikes-gambling-dodge-roll-cash-grab-2000690804); [PC Gamer](https://pcgamer.com/games/roguelike/as-enter-the-gungeon-celebrates-its-10th-anniversary-its-creators-have-some-choice-words-for-the-modern-roguelike-were-seeing-it-mutate-to-the-version-of-itself-that-popularity-obfuscates) [designer opinion, 2026]
- **Business-model contrast:** the mobile port is free with optional rewarded ads and no microtransactions. — [PocketGamer.biz](https://www.pocketgamer.biz/news/80396/vampire-survivors-surprise-launches-to-mobile/)

### Inferences
Vampire Survivors' compellingness is best explained as a stack, with each layer mapping to a mechanism in Sections 1–2:
1. One-input control (move only) keeps cognitive load near zero and makes flow easy to enter.
2. A steep in-run power curve satisfies the Power, Destruction and Excitement motivations and SDT competence.
3. Randomized but player-shaped builds supply variable reward plus autonomy.
4. Slot-style reward theatre heightens anticipation.
5. A dense unlock checklist and secrets feed Completion and Discovery.
6. A fixed 30-minute arc creates a goal gradient and near-miss pull.
7. Cheap price and short runs remove friction to starting another run.

Its ethical defensibility rests on decoupling all of this from money. Crooks's critique marks the design risk for imitators: choice frequency without choice weight.

### Gaps
- I found no peer-reviewed empirical study of Vampire Survivors players' motivation or behavior.
- I could not retrieve content from Noclip's Vampire Survivors documentary, the Epic Games Store genre feature ("How Vampire Survivors built its own unlikely genre"), or a Game Maker's Toolkit episode on Vampire Survivors. The search budget ran out.
- I found no direct analysis by a psychologist beyond Howell, who is a game-design lecturer rather than a psychologist.

---

## 7. Actionable design principles for a mobile-first survivors-like

### Takeaway
Keep the genre's proven in-the-moment hooks: escalating power, success-contingent juice, randomized but player-shaped builds and celebratory reveals. Separate them completely from money and coercive time pressure. Build longevity from options-based meta-progression, decisions that matter, discovery, and an opt-in difficulty ladder.

### Cited Findings
These are the evidence anchors, each detailed in the section indicated:
- Feedback that depends on player success boosts motivation, while pure amplification reduces it. — [CHI 2024 study](https://spiral.imperial.ac.uk/entities/publication/253c32f5-d124-4a23-88b5-9aaaf114608d) (§1)
- No juice and extreme juice both hurt player experience. — [Kao 2020](https://www.x-mol.com/paper/1307980428882448384) (§1)
- Haptic feedback improves player experience. — [Waterloo](https://uwaterloo.ca/haptic-experience-lab/projects/juicy-haptic-design-vibrotactile-embellishments-can-improve) (§1)
- Loot-box spending correlates with problem gambling (r ≈ .26–.27). — [Garea et al.](https://ideas.repec.org/a/taf/intgms/v21y2021i3p460-479.html); [Spicer et al.](https://pearl.plymouth.ac.uk/handle/10026.1/17268) (§5)
- Mobile games show more problematic microtransaction techniques than desktop. — [Petrovskaya et al. CHI 2022](https://www.rephrain.ac.uk/paper/prevalence-and-salience-of-problematic-microtransactions-in-top-grossing-mobile-and-pc-games-a-content-analysis-of-user-reviews/) (§5)
- Pay-for-advantage correlates with declining review scores. — [Kennesaw working paper](https://campus.kennesaw.edu/colleges-departments/coles/centers/markets-economic-opportunity/docs/j-schymanski.pdf) (§5)
- Hades God Mode: 20% damage resistance, +2% per death, capped at 80%, toggleable. — [PC Gamer guide](https://www.pcgamer.com/au/hades-guide-tips-and-tricks) (§3)
- "Death as progression" — [Dead Cells, Game Developer](https://www.gamedeveloper.com/design/the-secrets-of-dead-cells-smart-constraints-unlocking-the-vault-3); many progression channels plus narrative — [Hades, Tom's Guide](https://www.tomsguide.com/features/hades-exclusive-interview-supergiant) (§3)
- Unlocks that add options age better than flat stats. — [Heroic Labs](https://heroiclabs.com/blog/what-is-meta-progression-in-games/); [Entalto](https://entaltostudios.com/5-essential-tips-to-make-your-roguelite-game-work/) (§3, opinion)
- "Interesting once ≠ interesting ten times." — [Sid Meier](https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions) (§4)
- The "three choices every 45 seconds" critique. — [Kotaku](https://kotaku.com/enter-the-gungeon-balatro-vampire-survivors-roguelikes-gambling-dodge-roll-cash-grab-2000690804) (§1)
- Difficulty ladders: Hades Heat — [Hades Wiki](https://hades.fandom.com/wiki/Heat); Slay the Spire 2 cut Ascension from 20 to 10 levels — [AllThings.How](https://allthings.how/slay-the-spire-2-ascension-explained-every-level-and-how-it-differs-from-the-original/) (§4)
- Need satisfaction predicts harmonious engagement; unmet needs predict obsessive engagement. — [Przybylski et al. 2009](https://repository.essex.ac.uk/1605/); [QUT](https://eprints.qut.edu.au/211964) (§2)
- Ethical Games code: engagement features should support enjoyment, not coercion, and monetization should respect autonomy. — [GamesBeat](https://gamesbeat.com/group-launches-proposed-code-of-ethics-for-the-game-industry/) (§5)
- Aggressive advertising is a recognized predatory-monetization category. — [Petrovskaya & Zendle](https://link.springer.com/article/10.1007/s10551-021-04970-6) (§5)
- Vampire Survivors mobile model: free, optional rewarded ads for revives and gold, no microtransactions. — [PocketGamer.biz](https://www.pocketgamer.biz/news/80396/vampire-survivors-surprise-launches-to-mobile/) (§5)
- Slay the Spire balanced using data from every run. — [Game Developer](https://gamedeveloper.com/design/how-i-slay-the-spire-i-s-devs-use-data-to-balance-their-roguelike-deck-builder); Yano warns that over-frequent balance changes make accomplishments feel less impactful — [Destructoid](https://www.destructoid.com/were-microtransaction-haters-slay-the-spire-2-devs-explain-approach-to-early-access-confirm-easier-modding-and-win-streak-tracker/) (§3–4)
- Novelty fades fast; players demand new content. — [GMTK](https://amara.org/videos/GiPVDnjaCxBU/en/3100863); [PC Gamer on Slay the Spire 2](https://www.pcgamer.com/games/roguelike/slay-the-spire-2-dev-says-an-early-idea-was-to-actually-reduce-the-card-pool-but-players-hated-it-we-need-new-stuff/) (§4)
- Gambling imagery alone can raise age ratings; Balatro was briefly rated PEGI 18 in 2024. — [Kotaku](https://kotaku.com/enter-the-gungeon-balatro-vampire-survivors-roguelikes-gambling-dodge-roll-cash-grab-2000690804) (§5)

### Inferences
**Actionable design principles.** These are my synthesis, grounded in the anchors above.

1. **Celebrate randomness, never sell it.**
   - Keep chest reveals, rolling level-up offers and gold tick-ups as *earned, free, in-run* celebrations.
   - Do not sell randomized rewards (loot boxes, gacha, paid rerolls).
   - Avoid casino iconography (reels, cards, coins-as-slots) to limit age-rating and regulatory exposure.
2. **Never engineer near-misses around anything purchasable.**
   - Use the structural "almost made it" pull (timer or boss thresholds) only with transparent, fair outcomes.
   - Pair every failure with a visible gain: a run summary showing currency, unlock progress and new discoveries ("death as progression").
3. **Make juice success-contingent and budgeted.**
   - Tie hit-stop, shake, sound, haptics and number pops to *player-caused* events: kills, crits, evolutions, near-dodges.
   - Aim for moderate-to-high intensity, never extreme.
   - On small phone screens, set a clutter budget: damage numbers that can be toggled or aggregated, enemy projectiles that stay readable above player effects, and a reduced-effects option.
   - Use phone haptics sparingly for meaningful events.
4. **Deliver the power fantasy fast, then deepen it.**
   - Reach the "combat gets good" phase within the first few minutes of each run.
   - Keep controls to a single thumb (auto-attack plus movement) for low cognitive load.
   - Put depth in build interactions (synergies, evolutions, trade-offs), not in input complexity.
5. **Weight choices, not just their frequency.**
   - Avoid the "three choices every 45 seconds" slot-pull feel.
   - Give each level-up real trade-offs.
   - Escalate decision stakes across a run.
   - Mix in rarer high-impact decisions: evolutions, curses or risk modifiers, branching rewards.
   - Offer reroll, skip and banish tools so strategy can be expressed.
   - Test whether a pick would still be interesting the tenth time (Meier).
6. **Make meta-progression mainly "more options," lightly "more power."**
   - Prioritize unlocks that change behavior: characters, weapons, stages, modifiers, starting loadouts.
   - Keep permanent stat upgrades small, capped and front-loaded to avoid the "too weak until the big upgrades" middle period.
   - Offer a transparent opt-in assist in the God Mode style (incremental, toggleable, no achievement penalty) instead of a hidden stat grind.
7. **Use several progression channels.**
   - Collection codex, secrets, character stories or relationships, and cosmetic unlocks give reasons to return without inflating power.
   - Relatedness is the genre's least-served SDT need. Light narrative or characters, or asynchronous social features (daily seed, friend leaderboards), can fill it.
8. **Make the endgame an opt-in, player-composed difficulty ladder.**
   - Give players granular modifiers they combine themselves (Heat-style), with rewards up to a ceiling.
   - Make every rung meaningfully different. Slay the Spire 2's cut from 20 marginal levels to 10 suggests fewer, weightier rungs.
   - Track streaks or bests per character for self-competition.
9. **Make sessions mobile-native without coercion.**
   - Use short complete runs (for example 10–20 minutes, an assumption to test since I retrieved no benchmark data) with pause/resume and natural stopping points.
   - No energy timers.
   - No punishing streak resets.
   - No FOMO-only content: if events exist, rotate them back.
   - Notifications should be opt-in and informational.
   - Design for "wanting to," not "having to," play.
10. **Monetize ethically and transparently.**
    - Follow the Vampire Survivors mobile template (free, optional rewarded ads for revives and gold, no microtransactions). Other non-exploitative additions to consider are a one-time premium or ad-removal purchase and cosmetics; these are my suggestions, not part of the Vampire Survivors model.
    - Cap rewarded-ad prompts and never interrupt a run to solicit.
    - Never sell power, pay-to-skip progression or revives in competitive modes.
    - Pay-for-advantage correlates with eroding review scores over time.
11. **Apply Hodent's test to every retention feature:** "Does this pressure serve gameplay and the player's interests, or mainly the business?" Document the answer in design reviews, and use the draft Ethical Games code as a checklist.
12. **Balance with data, patch with restraint.**
    - Instrument pick rates and win rates per upgrade and character.
    - Use the data to break dominant builds and protect variety.
    - Avoid churn-inducing over-patching that devalues players' accomplishments.
13. **Plan a novelty pipeline.**
    - Novelty is the fastest-fading hook.
    - Schedule content drops (characters, stages, evolutions) and hidden discoveries that the community can find through play, not through payment.

### Gaps
- I found no published A/B or retention data comparing option-based and stat-based meta-progression in survivors-likes. The recommendations rest on designer consensus and correlational review evidence.
- Ideal run length and session length for mobile survivors-likes is unverified. I retrieved no benchmark data.
- I could not confirm current platform rules on randomized-item disclosure and ads (Apple, Google), regional loot-box law, or age ratings for a mobile launch in this session. Verify before shipping any randomized purchasable item or casino-styled presentation.

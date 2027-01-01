/* =====================================================================
   NOVA SURVIVOR — Idle Galaxy Defender
   A single-file HTML5 auto-survivor with roguelite upgrades + P2W economy.
   Pure Canvas + emoji sprites => no asset loading => Android-portable.
   ===================================================================== */
(() => {
'use strict';

// ------------------------------------------------------------------ utils
const $  = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const rand  = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick  = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, ay, bx, by) => { const dx = ax-bx, dy = ay-by; return dx*dx + dy*dy; };
const fmt   = (n) => n >= 1e6 ? (n/1e6).toFixed(1)+'M' : n >= 1e3 ? (n/1e3).toFixed(1)+'k' : Math.floor(n);
const mmss  = (s) => Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0');
// deep clone with a fallback for older WebViews that predate structuredClone (the save is plain JSON)
const deepClone = (o) => (typeof structuredClone === 'function') ? structuredClone(o) : JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------------ save
const SAVE_KEY = 'nova_survivor_save_v2';
const SAVE_KEY_V1 = 'nova_survivor_save_v1', SAVE_BACKUP_KEY = 'nova_survivor_save_v1_backup';   // store pivot: v1 -> v2 migration
const DEFAULT_SAVE = {
  coins: 0,   // Phase 3.5: no gems (a new save starts with nothing, as before; 2.1 saves are converted by p35Norm)
  meta:   { might:0, vitality:0, swift:0, greed:0, magnet:0, haste:0 },
  // megaDmg/guardian/vip/arsenal/gameSpeed are RETIRED (v2 store pivot) — kept only so old saves merge; they never apply.
  // speedPlus = owned premium Fast-Forward tiers above real time (1 = 1.33x, 2 = 1.67x)
  p2w:    { coinDoubler:0, megaDmg:0, guardian:0, vip:0, arsenal:0, gameSpeed:0, speedPlus:0 },
  // v2 store pivot: chosen speed index (SPEEDS, 2 = 1x real time), earn-only crate keys, passes, pending store notice
  theme: '',   // release 3.2: the look ('' = the original, 'comic', 'tarot'); theme.js reads it before the page is painted
  saveVer: 2, speedSel: 2, crateKeys: 0, adFree: 0, supporter: 0, storeNotice: null,
  relics: { dmg:0, hp:0, speed:0, firerate:0, magnet:0, xp:0, crit:0 },
  best:   { time:0, kills:0 },
  // highest wave ever reached · the view in a run (0 Normal, 1 Wide). Every run starts at Wave 1 (release 2.5: no wave skip)
  maxWave: 1, view: 0,
  // lifetime + best stats that feed quests
  lifeStats: { kills:0, coins:0, bosses:0, runs:0, bestTime:0, bestLevel:0, bestWeapons:1, bestWave:0, totalXp:0, wavesPlayed:0 },
  // per-field count of quests completed (chain progress)
  quests: { slayer:0, survivor:0, tycoon:0, ascend:0, boss:0, veteran:0, purist:0 },
  // progress toward the CURRENT active step, counted only since it became active
  questProg: { slayer:0, survivor:0, tycoon:0, ascend:0, boss:0, veteran:0, purist:0 },
  // abilities (the former ultimates) unlocked at the end of quest trails; Phase 3.5 keeps the name so every reader works
  unlockedWeapons: [],
  // daily challenge set
  daily:  { date:'', tier:0, chals:[] },
  // pilot ships (hangar)
  ships: ['vanguard'], ship: 'vanguard',
  // daily login streak (save.p35.ad: the retired Free Coins ad counter, inert since 2026-12-18)
  login:  { last:'', streak:0 },
  // mastery tier — lifetime weapon-evolution + per-ship piloting achievements
  mastery: { evolved:[], shipKills:{}, shipRuns:{}, shipBestTime:{}, shipBestLevel:{}, claimed:{} },
  // Phase 2: module keys taken, fork ids taken ('nova.sunder'), weapon keys ever maxed; release 4.0: evolutions found, by the fork that leads to them
  codex: { mods:[], forks:[], maxed:[], evos:[] },
  pity:   0, muted:0, useRelics:true, useSlots:true, battleLog:[],
};
if (typeof p4xBootGuard === 'function') p4xBootGuard();   // Phase 4 · A (4.1.8): a boot after an import counts; an import that crashed a boot is undone before the save loads
const P35_BOOT_RAW = (function () { try { return localStorage.getItem(SAVE_KEY) || localStorage.getItem(SAVE_KEY_V1); } catch (_) { return null; } })();   // Phase 3.5 · A: the stored save before this boot writes it (pre-2.2 backup, p35Norm)
let save = load();
persist();   // write the (possibly migrated) save under the v2 key right away
function load() {
  try {
    let raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      // first boot on v2: pick up a v1 save (kept untouched + copied to a backup key) and migrate it below
      const v1 = localStorage.getItem(SAVE_KEY_V1);
      if (!v1) return deepClone(DEFAULT_SAVE);
      try { if (!localStorage.getItem(SAVE_BACKUP_KEY)) localStorage.setItem(SAVE_BACKUP_KEY, v1); } catch (_) {}
      raw = v1;
    }
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return deepClone(DEFAULT_SAVE);
    if (!(s.saveVer >= 2)) s.saveVer = 1;            // a save without a version is v1 (DEFAULT_SAVE would mask it)
    // merge to be forward-compatible, then run the (idempotent) version migrations
    return migrateSave({
      ...deepClone(DEFAULT_SAVE), ...s,
      meta:      { ...DEFAULT_SAVE.meta,      ...(s.meta||{})      },
      p2w:       { ...DEFAULT_SAVE.p2w,       ...(s.p2w||{})       },
      relics:    { ...DEFAULT_SAVE.relics,    ...(s.relics||{})    },
      best:      { ...DEFAULT_SAVE.best,      ...(s.best||{})      },
      lifeStats: { ...DEFAULT_SAVE.lifeStats, ...(s.lifeStats||{}) },
      quests:    { ...DEFAULT_SAVE.quests,    ...(s.quests||{})    },
      questProg: { ...DEFAULT_SAVE.questProg, ...(s.questProg||{}) },
      daily:     { ...DEFAULT_SAVE.daily,     ...(s.daily||{})     },
      login:     { ...DEFAULT_SAVE.login,     ...(s.login||{})     },
      mastery:   { ...deepClone(DEFAULT_SAVE.mastery), ...(s.mastery||{}),
                   evolved: Array.isArray(s.mastery&&s.mastery.evolved) ? s.mastery.evolved : [] },
      unlockedWeapons: Array.isArray(s.unlockedWeapons) ? s.unlockedWeapons : [],
      codex:     { mods:  Array.isArray(s.codex&&s.codex.mods)   ? s.codex.mods   : [],      // Phase 2 (old saves: empty)
                   forks: Array.isArray(s.codex&&s.codex.forks)  ? s.codex.forks  : [],
                   maxed: Array.isArray(s.codex&&s.codex.maxed)  ? s.codex.maxed  : [],
                   evos:  Array.isArray(s.codex&&s.codex.evos)   ? s.codex.evos   : [],     // release 4.0 (codexNorm)
                   r2: s.codex && s.codex.r2 ? 1 : 0 },
      ships: Array.isArray(s.ships) && s.ships.length ? s.ships : ['vanguard'],
      ship:  typeof s.ship === 'string' ? s.ship : 'vanguard',
    });
  } catch { return deepClone(DEFAULT_SAVE); }
}
// ---- SAVE MIGRATION v1 -> v2 (store pivot, decisions #4/#19). Idempotent: guarded by saveVer and it zeroes
// what it refunds, so a second pass can never pay twice. Prices are the exact v1 purchase prices.
function migrateSave(s) {
  const num = (v) => (typeof v === 'number' && isFinite(v) && v > 0) ? Math.floor(v) : 0;
  if (!(s.saveVer >= 2)) {
    const p = s.p2w, lines = []; let refund = 0;
    const add = (label, gems) => { if (gems > 0) { lines.push({ label, gems }); refund += gems; } };
    const mega = Math.min(5, num(p.megaDmg));
    add('Mega Damage +50%' + (mega > 1 ? ' ×' + mega : ''), mega * 80);            // flat 80 per tier
    if (num(p.vip))      add('VIP Pass', 240);
    if (num(p.guardian)) add('Guardian Angel', 120);
    if (num(p.arsenal))  add('Starting Arsenal', 160);
    // old Game Speed tiers: 60 (×2 = 0.67x) and 180 (×3 = 1x) are free now; 540 (×4) / 1620 (×5) carry over
    const gs = Math.min(4, num(p.gameSpeed));
    if (gs >= 1) add('Game Speed ×2 (0.67x — now free)', 60);
    if (gs >= 2) add('Game Speed ×3 (1x real time — now free)', 180);
    const plus = Math.max(0, gs - 2);
    p.speedPlus = Math.max(num(p.speedPlus), plus);
    // remembered speed: old step index == new SPEEDS index; real time is the floor for migrated saves (decision #4)
    const oldSel = s.gameSpeedSet == null ? gs : Math.max(0, Math.min(gs, num(s.gameSpeedSet)));
    s.speedSel = Math.max(2, Math.min(2 + p.speedPlus, oldSel));
    p.megaDmg = 0; p.vip = 0; p.guardian = 0; p.arsenal = 0; p.gameSpeed = 0;
    s.gems = num(s.gems) + refund;
    const kept = plus > 0 ? ['Fast Forward ' + (plus >= 2 ? '1.33x + 1.67x' : '1.33x') + ' (your old ×4' + (plus >= 2 ? '/×5' : '') + ' speeds) — kept'] : [];
    if (refund > 0 || kept.length) s.storeNotice = { refund, lines, kept };
    s.saveVer = 2;
  }
  return s;
}
function persist() { if (typeof p4xHeld === 'function' && p4xHeld()) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} }   // Phase 4 · A: not over an import / Undo

// ------------------------------------------------------------------ audio (tiny synth, lazy)
let actx = null;
// any state but running/closed is resumable (iOS WebKit uses 'interrupted' after calls / Siri / lock)
function audioNeedsResume(c) { return !!c && c.state !== 'running' && c.state !== 'closed' && !document.hidden; }
function beep(freq, dur=0.06, type='square', vol=0.04) {
  if (save.muted) return;
  vol *= sfxVolume();                       // Settings: effects volume (0..1)
  if (vol <= 0) return;
  try {
    if (!actx) actx = (window.Music && Music.context && Music.context()) || new (window.AudioContext || window.webkitAudioContext)();
    if (audioNeedsResume(actx)) actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.value = vol;
    o.connect(g); g.connect(actx.destination);
    const t = actx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur);
  } catch {}
}
const SFX = {
  shoot:()=>beep(420,0.04,'square',0.015),
  great:()=>{beep(120,0.16,'sawtooth',0.022);beep(560,0.09,'triangle',0.02);},          // the great bolt of the Kingslayer
  hit:  ()=>beep(180,0.05,'sawtooth',0.02),
  coin: ()=>beep(880,0.05,'triangle',0.03),
  level:()=>{beep(660,0.08,'square',0.05);setTimeout(()=>beep(990,0.1,'square',0.05),80);},
  hurt: ()=>beep(110,0.12,'sawtooth',0.05),
  boss: ()=>beep(80,0.4,'sawtooth',0.06),
  buy:  ()=>{beep(520,0.06,'triangle',0.05);setTimeout(()=>beep(780,0.08,'triangle',0.05),70);},
  legend:()=>{[523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,0.12,'square',0.05),i*90));},
};

// ------------------------------------------------------------------ canvas
const canvas = $('game');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
let renderScale = 1;                  // auto quality (1.7): 0.75 at level 2+
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2) * renderScale;
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (typeof heroState !== 'undefined') heroState.dirty = true;
}
window.addEventListener('resize', resize);
resize();
const TH = window.Theme || { id: '' };                       // the look (theme.js, themeart.js); id '' = the original
if (TH.canvasLook) TH.canvasLook(ctx);
// canvas text uses the UI display face (Saira); ask the browser to load it early. Text drawn before it
// lands simply uses the system fallback (FX caches font strings, so the swap happens automatically).
const UI_FONT = "Saira, 'Segoe UI', Arial, sans-serif";
if (typeof FX !== 'undefined') FX.FONT = UI_FONT;
try { if (document.fonts && document.fonts.load) { document.fonts.load('800 16px Saira'); document.fonts.load('700 12px Saira'); } } catch (_) {}

// ------------------------------------------------------------------ definitions
// Seven normal weapons. Each takes one of two forms at level 4 and ends in the evolution of that form (region ARSENAL, docs/arsenal.md): every number
// of a form or an evolution stands in PHASE2_FORKS, the recipes in EVO_RECIPES.
const WEAPONS = {
  blaster: { name:'Plasma Blaster', icon:'gun', desc:'Fires bolts at the foe ahead.',
             cd:0.55, dmg:12, speed:520, color:'#3df0ff', max:7, normal:true, kb:1 },
  spread:  { name:'Scatter Cannon', icon:'scatter', desc:'A blast of pellets that throws foes back.',
             cd:0.95, dmg:9, speed:460, color:'#ffcf3a', max:7, normal:true, kb:1.3 },
  missile: { name:'Homing Swarm', icon:'rocket', desc:'Small missiles that hunt on their own.',
             cd:1.15, dmg:13, speed:300, color:'#ff8a5b', max:7, normal:true, kb:0 },   // dmg 18 -> 14 in the Phase 2 tuning, 14 -> 13 in the Phase 3 tuning (top kill share when owned)
  orbit:   { name:'Aegis Orbs', icon:'orbit', desc:'Orbs circle the ship and smash what they touch.',
             cd:0, dmg:18, color:'#8a5bff', max:7, kb:0.2 },
  nova:    { name:'Nova Pulse', icon:'nova', desc:'A shockwave all around the ship.',
             cd:2.2, dmg:33, color:'#ff4d6d', max:7, kb:2 },
  laser:   { name:'Rail Beam', icon:'beam', desc:'A beam through everything in line.',
             cd:1.3, dmg:34, color:'#34e07a', max:7, kb:0.1 },
  shield:  { name:'Aegis Shield', icon:'shield', desc:'A charge blocks one hit, then builds up again.',
             cd:0, dmg:0, color:'#39e3ff', max:7, kb:0 },

  // ===== ULTIMATES — unlocked at the end of quest trails. Cooldown-based, each
  // has its OWN mechanic & scaling (they ignore the standard per-level/fire-rate rules). =====
  tempest:     { name:'Tempest',      icon:'tempest', unique:true, cd:4.5, color:'#3df0ff', max:5,
                 desc:'Chain lightning leaps between many enemies for huge burst damage.' },
  meteor:      { name:'Meteor Strike',icon:'comet', unique:true, cd:6,   color:'#ff8a5b', max:5,
                 desc:'Calls a meteor onto the densest swarm — devastating area damage.' },
  singularity: { name:'Singularity',  icon:'blackhole', unique:true, cd:9,   color:'#b56bff', max:5,
                 desc:'Tears open a black hole that drags enemies in, then implodes.' },
  cryo:        { name:'Cryo Nova',    icon:'snow', unique:true, cd:7,   color:'#bff6ff', max:5,
                 desc:'Flash-freezes nearby foes solid; frozen enemies take +50% damage. Bosses thaw 3× faster.' },
  chrono:      { name:'Chrono Field', icon:'hourglass', unique:true, cd:11,  color:'#8a5bff', max:5,
                 desc:'Warps time — drastically slows every enemy on the field for seconds.' },
  annihilate:  { name:'Annihilation', icon:'starburst', unique:true, cd:14,  color:'#ffcf3a', max:5,
                 desc:'Unleashes a screen-wide blast that obliterates everything in view.' },
  goldrush:    { name:'Midas Protocol', icon:'coins', unique:true, cd:18, color:'#ffd166', max:5,
                 desc:'Periodically triggers a GOLD RUSH: for a few seconds, every kill drops bonus gold.' },
};
const WEAPON_KEYS = Object.keys(WEAPONS);
function wIcon(k, w) {                              // the icon of a weapon as it stands (release 3.4): its evolution, its fork, the variant of an ability, else its own
  const d = WEAPONS[k]; if (!d) return 'gun';
  const f = phase2Fork(w), V = P3_VARIANTS[k]; if (f) return w.evolved ? f.evolve.icon : f.icon;
  return V && (G.state === 'menu' ? isUnlocked('variant', k) && (save.varSel || {})[k] : (G.var || {})[k]) ? V.icon : d.icon;
}
const KB_BASE = 80;   // reference knockback impulse; each weapon's `kb` scales it (then ×player.knockback ÷ enemy mass)

// ---- release 2.5: a ship's stats are BASE stats (owner request 2026-12-23). Every upgrade of a run is a share of the ship's own base:
// p.k[stat] = 1 + the ship's mod, so a bonus makes each upgrade bigger and a penalty makes it smaller (permanent upgrades and relics
// always worked this way, baseStats). Repairs follow the hull. Move speed and pickup range need no factor: their upgrades multiply the
// current value. shipGrow() sets p.k in newPlayer; a card shows its real number and the ship's share (statText, statChip).
const gk = (p, s) => (p && p.k && p.k[s]) || 1;
const kNum = (x, d) => String(+x.toFixed(d == null ? 1 : d));       // 19.8, 42, 1.12
const kPct = (x) => kNum(x * 100) + '%';
const addHp = (p, v) => { p.maxHp += v; p.hp = Math.min(p.maxHp, p.hp + v); };
const livesLeft = (p) => (p && p.statLvl ? Math.max(0, (p.statLvl.life | 0) - (p.livesUsed | 0)) : 0);      // release 4.0.2: the passive Revive, one more life a stack
const STAT_UPS = [
  // every stat has a natural cap (max stacks); once maxed it stops appearing. k: the ship factor the card grows with; txt: its text for a ship
  { key:'dmg',    icon:'sword', title:'Amplify',     desc:'+18% damage',          k:'dmg',  txt:p=>`+${kPct(0.18*gk(p,'dmg'))} damage`,     apply:p=>p.damageMult+=0.18*gk(p,'dmg'),      max:12 },
  { key:'fire',   icon:'fire', title:'Rapid Fire',  desc:'+14% fire rate',        k:'fire', txt:p=>`+${kPct(0.14*gk(p,'fire'))} fire rate`, apply:p=>p.fireRateMult+=0.14*gk(p,'fire'),   max:10 },
  { key:'speed',  icon:'boot', title:'Thrusters',   desc:'+12% move speed',       apply:p=>p.moveSpeed*=1.12,                                   max:8 },
  { key:'hp',     icon:'heart', title:'Reinforce',  desc:'+30 max HP & heal',     k:'hp',   txt:p=>`+${kNum(30*gk(p,'hp'))} max HP & heal`, apply:p=>addHp(p,30*gk(p,'hp')),              max:12 },
  { key:'regen',  icon:'heartplus', title:'Nanobots', desc:'+0.8 HP/sec regen',   k:'regen',txt:p=>`+${kNum(0.8*gk(p,'regen'),2)} HP/sec regen`, apply:p=>p.regen+=0.8*gk(p,'regen'),     max:8 },
  { key:'proj',   icon:'plus', title:'Multishot',   desc:'+1 projectile (Blaster, Scatter, Swarm)', apply:p=>p.projBonus+=1,                                   max:5 },
  { key:'range',  icon:'range', title:'Targeting Array', desc:'+20% firing range', apply:p=>p.rangeMult+=0.20,                                   max:6 },
  { key:'knock',  icon:'power', title:'Knockback',       desc:'+0.3 knockback force — shove enemies back', apply:p=>p.knockback+=0.3,             max:8 },
  { key:'magnet', icon:'magnet', title:'Magnet',     desc:'+45% pickup range',    apply:p=>p.pickupRange*=1.45,                                 max:5 },
  { key:'xp',     icon:'graph', title:'Brilliance',  desc:'+20% XP gain',         k:'xp',   txt:p=>`+${kPct(0.20*gk(p,'xp'))} XP gain`,     apply:p=>p.xpMult+=0.20*gk(p,'xp'),           max:8 },
  { key:'crit',   icon:'target', title:'Precision',  desc:'+6% crit chance',      k:'crit', txt:p=>`+${kPct(0.06*gk(p,'crit'))} crit chance`, apply:p=>p.crit=Math.min(1,p.crit+0.06*gk(p,'crit')), max:10 },
  { key:'haste2', icon:'fastforward', title:'Adrenaline', desc:'+8% fire & +8% speed', k:'fire', txt:p=>`+${kPct(0.08*gk(p,'fire'))} fire & +8% speed`, apply:p=>{p.fireRateMult+=0.08*gk(p,'fire');p.moveSpeed*=1.08;}, max:8 },
  { key:'life',   icon:'revive', title:'Revive',     desc:'One more life: a lethal hit leaves you at half hull', apply:p=>{}, max:2, tags:['GUARD'] },      // release 4.0.2 (hurtPlayer → passiveRevive)
];
function statText(s, p) { return s.txt ? s.txt(p) : s.desc; }       // a stat card's or module's text with this ship's numbers
function statChip(s, p) {                                            // '▲ SHIP +10%' / '▼ SHIP −15%': why the number differs from the standard card
  const d = s && s.k ? Math.round((gk(p, s.k) - 1) * 100) : 0;
  return d ? `<i class="tag-chip k-${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲ SHIP +' + d : '▼ SHIP −' + -d}%</i>` : '';
}

// gacha pool: permanent relic boosts. weight by rarity.
const GACHA = [
  { rar:'common', w:55, items:[
    {icon:'nut',nm:'Scrap Bolt',  stat:'dmg', amt:1}, {icon:'shield',nm:'Plate', stat:'hp', amt:1},
    {icon:'swirl',nm:'Gyro',        stat:'speed',amt:1}, {icon:'clock',nm:'Spring',stat:'firerate',amt:1},
  ]},
  { rar:'rare', w:28, items:[
    {icon:'shard',nm:'Core Shard',  stat:'dmg', amt:2}, {icon:'magnet',nm:'Lodestone',stat:'magnet',amt:2},
    {icon:'book',nm:'Codex',       stat:'xp',  amt:2}, {icon:'target',nm:'Scope',    stat:'crit', amt:1},
  ]},
  { rar:'epic', w:12, items:[
    {icon:'sword',nm:'Trident Core',stat:'dmg', amt:4}, {icon:'heart',nm:'Heart Engine',stat:'hp',amt:4},
    {icon:'gear',nm:'Overclock',   stat:'firerate',amt:4},
  ]},
  { rar:'legend', w:4, items:[
    {icon:'crown',nm:'Crown of Power', stat:'dmg', amt:8}, {icon:'trophy',nm:'Titan Heart', stat:'hp', amt:8},
    {icon:'medal',nm:'Warlord Sigil',  stat:'crit',amt:4},
  ]},
  { rar:'mythic', w:1, items:[
    {icon:'starburst',nm:'Quasar', stat:'dmg', amt:16}, {icon:'starburst',nm:'Star Forge', stat:'firerate',amt:10},
  ]},
];
const RAR_LABEL = { common:'Common', rare:'Rare', epic:'Epic', legend:'Legendary', mythic:'MYTHIC' };

// ------------------------------------------------------------------ pilot ships
// Unlockable ships = the "character roster" retention layer every top
// survivors-like has. Each flies differently: own starting weapon + stat trade-offs.
const SHIPS = {
  vanguard:  { name:'Vanguard',  sprite:'player',         weapon:'blaster', cost:0,    cur:null,  role:'All-Rounder',
               mods:{} },
  reaper:    { name:'Reaper',    sprite:'ship_reaper',    weapon:'spread',  cost:800,  cur:'coins', role:'Glass Cannon',
               mods:{ dmg:0.05, hp:-0.20 } },   // Phase 3: dmg .15 → .10 (spec) → .05 (the 1.3 knob; mid 16/16 at .10, .05 and .00: One Gun Short drives it)
  bastion:   { name:'Bastion',   sprite:'ship_bastion',   weapon:'orbit',   cost:2500, cur:'coins', role:'Fortress',
               mods:{ hp:0.40, regen:1, speed:-0.12, dmg:-0.15 } },
  specter:   { name:'Specter',   sprite:'ship_specter',   weapon:'missile', cost:800,  cur:'gems', role:'Assassin',
               mods:{ speed:0.15, crit:0.10, hp:-0.10 } },
  sovereign: { name:'Sovereign', sprite:'ship_sovereign', weapon:'laser',   cost:1500, cur:'gems', role:'Flagship',
               // sidegrade: Phase 3 Decree (4-card level-ups) replaces the fire-rate and XP bonuses (owner approved, no refund).
               // 2026-12-20 (spec 18.4, ship spread): speed −10% → −5%, pickup range −30% → −15%; Decree unchanged
               // release fix (review B1, 2026-12-20): hull +10% (the spread failed on fresh seeds 101-148); the rest unchanged.
               // Seeds 149-196: 34/48 (31/48 without), spread 29 pp, still over 25 pp: an owner call (spec 20)
               mods:{ dmg:0.10, hp:0.10, speed:-0.05, magnet:-0.15 } },
};
if (!SHIPS[save.ship] || !save.ships.includes(save.ship)) save.ship = 'vanguard';
function shipGrow(ship) {                        // the ship's base stats as growth factors of every in-run upgrade (gk, STAT_UPS)
  const m = (SHIPS[ship] || SHIPS.vanguard).mods, k = (s) => 1 + (m[s] || 0);
  return { dmg: k('dmg'), fire: k('fire'), hp: k('hp'), regen: k('hp'), xp: k('xp'), crit: k('crit') };
}

// ------------------------------------------------------------------ game state
const G = {
  state: 'menu',        // menu | play | levelup | pause | gameover
  player: null,
  enemies: [], bullets: [], ebullets: [], gems: [], coins: [], parts: [], texts: [], orbs: [],
  beams: [],            // transient laser visuals
  hazards: [],          // black holes, meteors (ultimate effects)
  time: 0, kills: 0, runCoins: 0,
  wave: 1, waveT: 0, bossWave: false, bestWave: 1,
  spawnT: 0, bossesKilled: 0, bossesAlive: 0, bossEvent: 0, ultraIndex: 0,
  camX: 0, camY: 0, shake: 0, slowT: 0, flash: 0, zoom: 1,
  revives: 0, pendingCards: [], pendingLevels: 0, rerolls: 0, goldRush: 0, cleanRun: false, premiumUsed: false, runXp: 0, runWaves: 0,
};

// Derived starting stats from all permanent sources (meta + premium + relics + ship).
// Shared by newPlayer() and the Loadout/Stats screen so they never drift apart.
// loot-crate relics are "premium equipment" — only deployed while the player leaves them switched on
function coinDoublerActive() { return !!(save.p2w && save.p2w.coinDoubler) && save.useCoinDoubler !== false && !p4Lent(); }   // Phase 4 · B: off in a weekly run
function relicsActive() { return !p4Lent() && save.useMeta !== false && save.useRelics !== false && Object.values(save.relics).some(v => v > 0); }   // Phase 3: meta off = relics off
function baseStats() {
  // Phase 3 meta toggle (save.useMeta false = a PURE run): every coin track and every relic reads 0; the ship stays
  const wk = p4Lent();                           // Phase 4 · B: a weekly run lends its ship and coin tracks; no relics
  const pure = !wk && save.useMeta === false, m = wk ? wk.meta : pure ? { might:0, vitality:0, swift:0, greed:0, magnet:0, haste:0 } : save.meta, p = save.p2w;
  const r = (wk || pure || save.useRelics === false) ? { dmg:0, hp:0, speed:0, firerate:0, magnet:0, xp:0, crit:0 } : save.relics;
  // v2 store pivot: Mega Damage, VIP, Guardian Angel and Starting Arsenal are retired and never apply (refunded on migration)
  const sh = SHIPS[p4RunShip()] || SHIPS.vanguard, mod = sh.mods;
  return {
    maxHp:        (100 + m.vitality*10 + r.hp*8) * (1 + (mod.hp||0)),
    moveSpeed:    (200 + m.swift*7 + r.speed*4) * (1 + (mod.speed||0)),
    damageMult:   (1 + m.might*0.06 + r.dmg*0.03) * (1 + (mod.dmg||0)),
    fireRateMult: (1 + m.haste*0.04 + r.firerate*0.02) * (1 + (mod.fire||0)),
    pickupRange:  (75 + m.magnet*8 + r.magnet*5) * (1 + (mod.magnet||0)),
    coinMult:     (1 + m.greed*0.06) * (coinDoublerActive() ? 2 : 1),
    xpMult:       (1 + r.xp*0.02) * (1 + (mod.xp||0)),
    crit:         0.05 + r.crit*0.01 + (mod.crit||0),
    critMult:     2.1,
    regen:        mod.regen || 0,
    startLevel:   1,
    sprite:       sh.sprite,
    weapon:       sh.weapon,
  };
}
function newPlayer() {
  const s = baseStats();
  const player = {
    x:0, y:0, r:18, face:0, moving:false, sprite: p3bShipSprite(p4RunShip()),   // Phase 3 · B: the equipped paint (base when none)
    maxHp: s.maxHp, regen: s.regen,
    moveSpeed: s.moveSpeed, damageMult: s.damageMult, fireRateMult: s.fireRateMult,
    pickupRange: s.pickupRange, coinMult: s.coinMult, xpMult: s.xpMult,
    crit: s.crit, critMult: s.critMult, projBonus: 0, projMult: 1, rangeMult: 1, knockback: 0.1, shield: 0, shieldMax: 0, shieldCD: 0, statLvl: {},
    level: 1, xp: 0, xpNext: xpForLevel(1),
    weapons: [{ key: s.weapon, level:1 }],
    invuln: 0, guardianUsed: false,
    mods: [], areaMult: 1, slotCap: P35B_CAP.w, phoenixUsed: false,     // Phase 2 modules (2.2); the slots: p35bCaps
    k: shipGrow(p4RunShip()),                                  // release 2.5: the ship's base stats scale every upgrade of the run
  };
  p3ApplyPlayer(player);                                       // Phase 3: ship rule + ladder / mutator offsets
  if (typeof p35ApplyPlayer === 'function') p35ApplyPlayer(player);   // Phase 3.5 · A4: abilities from Loadout; caps (B) through the same hook
  player.hp = player.maxHp; player.speed0 = player.moveSpeed;
  return player;
}
function getW(p, key) { return p.weapons.find(w => w.key === key); }
function xpForLevel(lv) { return lv <= 1 ? 8 : Math.floor(6 + 4*(lv-1) + 5*Math.pow(1.16, lv-1)); }   // exponential: each level needs ~16% more than the last; L1 needs 8 (not 11) so the first level-up lands ≈ 13-15 s in at 1x (roadmap 1.5)

// ------------------------------------------------------------------ input (floating joystick + keyboard)
const input = { active:false, sx:0, sy:0, cx:0, cy:0, kx:0, ky:0 };
const keys = {};
const TURN_RATE = 11;   // player facing turns at this rate (rad/s) — smooth, not instant
function moveVector() {
  let dx = 0, dy = 0;
  if (input.active) {
    dx = input.cx - input.sx; dy = input.cy - input.sy;
    const m = Math.hypot(dx, dy);
    // analog: direction = unit vector, magnitude ramps 0→1 over a 6px deadzone up to a 60px throw
    if (m > 6) { const k = Math.min(m, 60) / 60; dx = dx/m * k; dy = dy/m * k; } else { dx = dy = 0; }
  }
  // keyboard overrides/adds
  let kx = (keys['d']||keys['arrowright']?1:0) - (keys['a']||keys['arrowleft']?1:0);
  let ky = (keys['s']||keys['arrowdown']?1:0) - (keys['w']||keys['arrowup']?1:0);
  if (kx || ky) { const m = Math.hypot(kx,ky); dx = kx/m; dy = ky/m; }
  return { x:dx, y:dy };
}
function pointerDown(e) {
  if (G.state !== 'play') return;
  const t = e.touches ? e.touches[0] : e;
  input.active = true; input.sx = input.cx = t.clientX; input.sy = input.cy = t.clientY;
  if (audioNeedsResume(actx)) actx.resume();
}
function pointerMove(e) {
  if (!input.active) return;
  const t = e.touches ? e.touches[0] : e;
  input.cx = t.clientX; input.cy = t.clientY;
}
function pointerUp() { input.active = false; }
canvas.addEventListener('mousedown', pointerDown);
window.addEventListener('mousemove', pointerMove);
window.addEventListener('mouseup', pointerUp);
canvas.addEventListener('touchstart', e=>{e.preventDefault();pointerDown(e);}, {passive:false});
canvas.addEventListener('touchmove',  e=>{e.preventDefault();pointerMove(e);}, {passive:false});
canvas.addEventListener('touchend',   e=>{e.preventDefault();pointerUp(e);},  {passive:false});
window.addEventListener('keydown', e=>{ keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup',   e=>{ keys[e.key.toLowerCase()] = false; });

// ------------------------------------------------------------------ waves & sectors
// ESCALATION MODEL v2 — "Sector Director".
//  • A SECTOR is 10 waves: s = floor((w-1)/10), k = (w-1)%10. k0 = arrival (after a boss it is a
//    SHORT, calm breather with no elites), k1..k8 = the ramp, k9 = BOSS (every 4th boss = ULTIMATE).
//  • Every enemy stat is a pure function of the wave number — never of run history — so a
//    wave is exactly as hard in every run.
//  • Pressure has four levers:
//      toughness  hpMult(w)      hybrid curve: ~12.5%/wave early → ~1%/wave late (w23-40) → ~6%/wave in Endless (w41+)
//      damage     dmgMult(w)     gentle polynomial, sized against the player's max HP
//      density    threatRate(w)  a director spends threat points/s (each type has a cost); the budget
//                                grows per wave, steps up through each sector, and every wave builds
//                                from a calm start to a surge
//      variety    one new special at a time (announced), elite affixes from sector 3, chance ↑/sector
//    Late waves get fewer, tougher bodies (alive cap ≤ 200 on every device).
const TUNE = Object.assign({
  // Phase 2 retune (after the pierce fix, spec §10; bot-measured at dt 1/60, mid 70% clear): was hpEarly 0.13, hpLate
  // 0.058, bossHp 5.5, ultraHp 1.7. hpEndless restores the old ~6%/wave growth past the wave-40 finale only.
  // Release 4.0 (every weapon evolves, the first one after about five minutes): foes grow faster until wave 25 and slower after it. Against 3.5
  // (0.125 / 0.01) they have 1.1 times the health at wave 5, 1.4 at wave 15 and 1.7 from wave 25 on (docs/arsenal.md, section 7).
  hpEarly: 0.1525, hpLate: 0.005, hpEndless: 0.048, hpEndFrom: 40, hpKnee: 22, hpSoft: 5, hpGrace: 0.30, hpGraceTau: 3,
  dmgA: 0.12, dmgB: 0.0008,
  r0: 0.75, rMax: 49, rHalf: 28, rP: 1.9,
  capBase: 60, capPerWave: 8, capMax: 200, capMaxTouch: 200,   // one gameplay cap on every device (FX scale separately)
  // boss HP (Phase 1a tuning, bot-measured at 1.0x for a mid save): sector bosses ~30-70 s, the wave-40 finale ~60-120 s
  // (was 2.2 / 0.6 / 1.0: 10-20 s fights). bossHpK(w) stays a pure function of the wave. 4.0: was 3.0 / 0.7 / 1.1; the fights last as long as before.
  bossHp: 2.9, bossEase: 0.73, ultraHp: 1.2, eliteHp: 2.2, eliteDmg: 1.2, bossAddsFill: 0.35,
  lootW: 0.12, lootW0: 9, lootWCap: 30, lootW2: 0.05, lootW2From: 40, xpW: 0.08, xpW0: 10, xpCap: 2.6,
  blastCap: 0.45,                       // a death blast (bomber / volatile) never takes more than 45% max HP
  relocEvery: 0.5, relocMax: 8,
}, (typeof window !== 'undefined' && window.NOVA_TUNE) || {});
const WAVE_TIME = 20;                 // seconds per normal wave
const BREATHER_TIME = 14;             // the wave right after a boss is a short breather
const BOSS_EVERY = 10;                // every Nth wave is a boss wave (= sector length)
const isBossWave = (w) => w % BOSS_EVERY === 0;
const sectorOf = (w) => Math.floor((Math.max(1, w) - 1) / BOSS_EVERY);
const waveInSector = (w) => (Math.max(1, w) - 1) % BOSS_EVERY;
const isBreather = (w) => w > BOSS_EVERY && waveInSector(w) === 0;
const waveDuration = (w) => (isBreather(w) ? BREATHER_TIME : WAVE_TIME) * LPk().waveTimeK;   // Phase 4 · B: the weekly twist Blitz
const SECTOR_NAMES = ['Outer Rim', 'Ion Belt', 'Crimson Expanse', 'Void Reach', 'Solar Forge', 'Event Horizon'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
function sectorName(s) {
  const N = MP().sectors, tier = Math.floor(s / N.length) + 1;
  return N[s % N.length] + (tier > 1 ? ' ' + (ROMAN[tier] || tier) : '');
}
function updateWaves(dt) {
  if (G.bossWave) {                   // a boss wave holds the run until it's cleared
    if (G.bossesAlive === 0) { G.bossWave = false; p2BossWaveCleared(G.wave); expBossWaveCleared(); if (G.state === 'victory') return; advanceWave(); p2WaveStarted(G.wave); }   // expedition hook (1.1/1.5) + Phase 2 caches
    return;
  }
  G.waveT += dt;
  if (G.waveT >= waveDuration(G.wave)) { advanceWave(); p2WaveStarted(G.wave); }   // Phase 2: supply pods
}
function advanceWave() {
  G.wave++; G.waveT = 0;
  G.runWaves = (G.runWaves || 0) + 1;       // waves actually played this run
  if (G.wave > G.bestWave) G.bestWave = G.wave;
  if (isBossWave(G.wave)) { G.bossWave = true; spawnBossEvent(); announceWave(G.wave, true); }
  else                    announceWave(G.wave, false);
  prewarmBossFor(G.wave);
}
// first appearance of each threat — announced once, at a readable moment (never on a breather/boss)
const THREAT_INFO = {
  swarm:   ['Swarmer',  'fast and fragile — keep moving'],
  tank:    ['Tank',     'slow, armoured bullet-sponge'],
  dasher:  ['Dasher',   'flashes, then charges — sidestep'],
  shooter: ['Shooter',  'fires from range — weave its bolts'],
  splitter:['Splitter', 'bursts into swarmers on death'],
  bomber:  ['Bomber',   'detonates on death — kill it at range'],
  healer:  ['Healer',   'mends nearby hostiles — kill it first'],
  brute:   ['Brute',    'elite heavy — hits like a truck'],
};
// keep the banner's main line inside the viewport (12px gutters): shrink its font if it would overflow
function fitBanner(el) {
  const m = el.firstChild; if (!m || !m.style) return;
  m.style.fontSize = '';
  const maxW = Math.max(120, (window.innerWidth || 360) - 24), cw = m.scrollWidth;
  if (cw > maxW) m.style.fontSize = Math.floor(parseFloat(getComputedStyle(m).fontSize) * maxW / cw) + 'px';
}
function announceWave(w, boss, intro) {
  const s = sectorOf(w), k = waveInSector(w);
  const name = (typeof Space !== 'undefined' && Space.sectorName && !MP().mode) ? Space.sectorName(s, MP().ix) : sectorName(s);
  G.sector = s;
  const el = $('waveBanner');
  if (el) {
    const ultra = boss && isUltraWave(w);
    el.className = 'wave-banner' + (boss ? ' boss' : '') + (ultra ? ' ultra' : '') + (k === 0 || intro ? ' sector-intro' : '');
    el.innerHTML = '<span class="wb-main">' + (boss ? ico('boss', 20) + ' ' : '') + 'WAVE ' + w + expBannerSuffix(w, boss, ultra) + '</span>'
                 + '<span class="wb-sub' + (intro && G.wk ? ' wk' : '') + '">' + (intro && G.wk ? p4WkTitle().toUpperCase() : 'SECTOR ' + (s + 1) + ' · ' + name.toUpperCase()) + '</span>';   // Phase 4 · B: a weekly run opens with its rules
    fitBanner(el);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');  // restart anim
  }
  const wc = $('waveChip'); if (wc) wc.textContent = w;
  expHudTick();
  const sn = $('sectorName'); if (sn) sn.textContent = name;
  const chip = $('sectorChip');
  if (typeof Space !== 'undefined' && Space.sectorAccent) {      // shared contract: accent for chip + banner
    const acc = Space.sectorAccent(s, mapSky(MP()));
    if (chip) chip.style.setProperty('--sector-accent', acc);
    if (el) el.style.setProperty('--sector-accent', acc);
    const hud = $('hud'); if (hud) hud.style.setProperty('--sector-accent', acc);
  }
  // debut call-outs: a new hostile or a new elite affix, as long as this pilot has not come that far on this map (release 4.0; Settings → Guide keeps them)
  let debut = null;
  const M = MP(), far = mapRec(M.id).w, b0 = THREAT_INFO[M.basics[0]], b1 = THREAT_INFO[M.basics[1]];
  const neu = (d) => 'NEW THREAT: <b>' + d[0] + '</b> — ' + d[1];
  for (const t in M.intro) if (p3IntroWave(t) === w && far < M.intro[t][0]) debut = neu([THREAT_INFO[t][0], foeSay(M, t)]);
  if (w === 1 && far < 1) debut = M.hello || (b0 ? neu(b0) : null);         // a later map's first hostile is new too
  if (w === 2 && far < 2) debut = neu([b1[0], foeSay(M, M.basics[1])]);
  mapPrewarm(w);
  for (const a of AFFIXES) if (p3AffixDebut(a) === w && far < a.debut) debut = 'ELITE AFFIX: <b>' + a.title + '</b> — ' + a.desc;
  if (p3IsSurge(w) && !boss) debut = (debut ? debut + '<br>' : '') + 'ELITE SURGE: <b>' + p3SurgePool(w).map(a => a.title).join(', ') + '</b> elites inbound';   // Phase 3 rung 6
  p3WaveStart(w);                       // Phase 3 run log: sector HP floor, surge count
  if (debut && !boss) setTimeout(() => { if (G.state === 'play' || G.state === 'levelup') toast(ico('skull', 15) + ' ' + debut, 2600, true); }, 1100);
}
function foeSay(M, t) { return (M.info && M.info[t]) || (THREAT_INFO[t] || ['', 'comes straight at you'])[1]; }      // what a hostile does, in half a line

// ------------------------------------------------------------------ spawning
// Threat cost per type ≈ how much killing-power + attention it demands (base HP, speed, effect).
const THREAT = { grunt:1, swarm:0.6, tank:3.2, shooter:2.2, dasher:1.8, splitter:3, bomber:2.2, healer:3, brute:9 };
// density multiplier by wave-in-sector: k0 breather … k8 peak, k9 = adds during the boss fight
const SECTOR_RAMP = [0.55, 0.80, 0.86, 0.92, 0.98, 1.04, 1.10, 1.16, 1.22, 0.50];
function threatRate(w) {             // threat points / s: slow start, steepest through sectors 2-4, saturating late
  const x = Math.max(0, w - 1), q = Math.pow(x, TUNE.rP);
  return TUNE.r0 + TUNE.rMax * q / (q + Math.pow(TUNE.rHalf, TUNE.rP));
}
function sectorRamp(w) {             // sector 1 is the on-ramp: no dip below 1 (its k0 is wave 1, not a breather)
  const k = waveInSector(w);
  return w < BOSS_EVERY ? clamp(SECTOR_RAMP[k], 1, 1.1) : SECTOR_RAMP[k];
}
function waveIntensity(w, t) {        // t = 0..1 through the wave: calm start → surge at the end (mean ≈ 0.96)
  if (isBreather(w)) return 0.8 + 0.4 * t;
  const f = (u) => 0.7 + 0.6 * Math.pow(clamp(u, 0, 1), 1.3);
  // the last ramp wave (k8) tapers over its final 20% so the boss doesn't spawn into the sector's densest moment
  if (waveInSector(w) === BOSS_EVERY - 2 && t > 0.8) return f(0.8) + (0.6 - f(0.8)) * clamp((t - 0.8) / 0.2, 0, 1);
  return f(t);
}
function spawnRange() { return (Math.max(W, H) * 0.62 + 80) / (G.zoom || 1); }   // spawn ring, beyond the (zoom-aware) view
// Far stragglers (the player out-ran them) are moved back onto the spawn ring AHEAD of the player, and enemies
// stamped 2+ waves ago are re-statted to the current wave — so escalation stays visible while the field sits at
// the alive cap (no "safe kiting" behind a stale blob) and off-screen bodies stop costing frames.
function relocateStragglers(dt) {
  G.relocT = (G.relocT || 0) - dt;
  if (G.relocT > 0) return;
  G.relocT = TUNE.relocEvery;
  const p = G.player, w = G.wave, R = spawnRange();
  const crowded = G.enemies.length >= aliveCap(w) * 0.9, vk = viewK();
  const far = vk * (crowded ? R * 1.5 : Math.hypot(W, H) / (G.zoom || 1) * 1.6);   // × vk: the normal view's distance in both views
  const far2 = far * far, heading = p.moving ? p.face : Math.random() * TAU;
  let n = 0;
  for (const e of G.enemies) {
    if (n >= TUNE.relocMax) break;
    if (e.dead || e.boss || e.ultra) continue;
    if (dist2(e.x, e.y, p.x, p.y) < far2 || (vk < 0.97 && inView(e, 40))) continue;   // Wide: never one the pilot can see
    const ang = heading + rand(-1.22, 1.22);                       // ±70° around the travel direction
    e.x = p.x + Math.cos(ang) * R; e.y = p.y + Math.sin(ang) * R; e.inb = inbound(R);
    if (e.knock) { e.knock.x = 0; e.knock.y = 0; }
    if (e.dash) { e.dashState = 'approach'; e.dashT = 0; } else if (e.ai) veilReset(e);
    if ((e.w || w) <= w - 2) restatEnemy(e, w);
    n++;
  }
  return n;
}
// re-stamp an enemy's stats to wave w, keeping its HP / shield fraction (pure function of the wave, like spawnEnemy)
function restatEnemy(e, w) {
  const d = E_DEF[e.type]; if (!d || d.boss) return;
  const f = e.maxHp > 0 ? clamp(e.hp / e.maxHp, 0, 1) : 1;
  let hp = d.hp * difficultyScale(w), dmg = d.dmg * dmgScale(w);   // Phase 3: × the run's G.lp
  if (e.isChild) hp = Math.max(8, hp * 0.4);
  if (e.affix) { hp *= TUNE.eliteHp; dmg *= TUNE.eliteDmg; }
  e.maxHp = hp; e.hp = Math.max(1, hp * f); e.dmg = dmg;
  e.spd = d.spd * (e.spdR || 1) * speedMult(w) * (e.affix === 'swift' ? 1.5 : 1) * (e.isChild ? 1.25 : 1);
  e.coinV = coinValue(w) * LPk().coinPerKillK; e.xp = d.xp * xpValue(w);
  if (e.shieldMax) { const sf = clamp(e.shield / e.shieldMax, 0, 1); e.shieldMax = hp * 0.5; e.shield = e.shieldMax * sf; }
  e.w = w;
}
const TOUCH_UI = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
let qTouchCap = Infinity;             // auto quality (1.7): 150 on touch devices at level 2+ (the only gameplay-visible step)
function aliveCap(w) { return Math.min(TOUCH_UI ? Math.min(TUNE.capMaxTouch, qTouchCap) : TUNE.capMax, TUNE.capBase + TUNE.capPerWave * w); }
function spawnWave(dt) {
  const w = G.wave;
  // boss waves are a duel: adds only trickle in while the field is thin (a leftover blob must not
  // shield the boss), at half the sector's rate
  const LP = LPk();                                                  // Phase 3: rung 5 boss adds, rateK density
  if (G.bossWave && G.enemies.length >= aliveCap(w) * LP.addsFill) return;
  const t = G.bossWave ? 0.5 : G.waveT / waveDuration(w);
  const rate = threatRate(w) * sectorRamp(w) * (G.bossWave ? LP.addsRamp * (MP().addsK || 1) : waveIntensity(w, t)) * LP.rateK;
  G.threat = Math.min((G.threat || 0) + rate * dt, 12 + rate);     // banked threat (bounded while capped)
  const cap = aliveCap(w);
  for (let n = 0; n < 24 && G.enemies.length < cap; n++) {
    if (!G.nextType) G.nextType = enemyTypeFor(w);
    const cost = THREAT[G.nextType] || 1, many = E_DEF[G.nextType].school ? G.nextN || (G.nextN = schoolSize(G.nextType)) : 1;   // the Veil: a school comes as one
    if (G.threat < cost * many) break;
    G.threat -= cost * many;
    if (many > 1) spawnSchool(w, G.nextType, many, true); else spawnEnemy(w, G.nextType, true);
    G.nextType = null; G.nextN = 0;
  }
}
// Weighted spawn pool. Basics (grunt/swarm) dominate the opening and thin out to a floor (never
// zero). Specials debut ONE at a time at readable moments — never on a breather or boss wave —
// with a showcase weight in their debut wave, then grow to a cap. [intro wave, base, growth/wave, max]
const ENEMY_INTRO = {
  tank:     [4,  2.0, 0.40, 14],
  dasher:   [6,  2.0, 0.45, 15],
  shooter:  [8,  2.0, 0.38, 13],
  splitter: [12, 2.0, 0.36, 12],
  bomber:   [15, 2.0, 0.40, 12],
  healer:   [18, 1.5, 0.25, 8],
  brute:    [22, 1.2, 0.20, 6],
};
function enemyTypeFor(w) {
  const M = MP(), pool = [[M.basics[0], Math.max(2.5, 12 - (w - 1) * 0.42)]];
  if (w >= 2) pool.push([M.basics[1], Math.max(1.5, 8 - (w - 2) * 0.22) * M.basicK]);
  for (const type in M.intro) {
    const [, base, growth, max] = M.intro[type], intro = p3IntroWave(type);   // Phase 3 rung 5: early specials
    if (w < intro) continue;
    pool.push([type, w === intro ? base * 1.6 : Math.min(max, base + (w - intro) * growth)]);   // debut = showcase
  }
  let total = 0; for (const e of pool) total += e[1];
  let r = Math.random() * total;
  for (const [type, wt] of pool) { r -= wt; if (r <= 0) return type; }
  return M.basics[0];
}
const E_DEF = {
  grunt:   { r:16, hp:22,   spd:62,  dmg:8,  xp:1, coin:0.18, color:'#b56bff', mass:1 },
  swarm:   { r:13, hp:11,   spd:104, dmg:6,  xp:1, coin:0.12, color:'#34e07a', mass:0.6 },
  tank:    { r:26, hp:90,   spd:40,  dmg:16, xp:3, coin:0.5,  color:'#ff8a5b', mass:4, shoots:false },
  shooter: { r:18, hp:38,   spd:50,  dmg:10, xp:3, coin:0.5,  color:'#3df0ff', shoots:true, mass:1.5 },
  dasher:  { r:15, hp:30,   spd:50,  dmg:16, xp:2, coin:0.3,  color:'#ff4d6d', dash:true, mass:1.2 },
  splitter:{ r:22, hp:75,   spd:52,  dmg:12, xp:3, coin:0.5,  color:'#34e07a', splits:true, mass:2.5 },
  bomber:  { r:18, hp:42,   spd:74,  dmg:9,  xp:3, coin:0.5,  color:'#ff8a5b', bomb:true, mass:1.4 },
  healer:  { r:18, hp:64,   spd:44,  dmg:6,  xp:4, coin:0.7,  color:'#34e07a', heals:true, mass:1.8 },
  brute:   { r:34, hp:300,  spd:33,  dmg:30, xp:8, coin:1.5,  color:'#ff4d6d', elite:true, mass:8 },
  boss:    { r:54, hp:1400, spd:46,  dmg:28, xp:40,coin:18,   color:'#ff4d6d', boss:true, mass:30 },
};
// TOUGHNESS — hybrid: ~13%/wave early (the level-up power curve), bending (softplus knee ≈ wave 23)
// to ~1%/wave through the expedition, then ~6%/wave past wave 40 (Endless, hpEndless). Continuous; finite to wave ~12,000.
function hpMult(w) {
  const x = Math.max(0, w - 1), s = TUNE.hpSoft;
  const sp = (v) => v > 30 ? v : Math.log1p(Math.exp(v));          // softplus, overflow-safe
  const grace = 1 - TUNE.hpGrace * Math.exp(-x / TUNE.hpGraceTau);   // on-ramp: −30% at w1, −15% w3, −6% w6, ~0 by w14
  return grace * Math.exp(TUNE.hpEarly * x - (TUNE.hpEarly - TUNE.hpLate) * s * (sp((x - TUNE.hpKnee) / s) - sp(-TUNE.hpKnee / s))
                         + TUNE.hpEndless * Math.max(0, w - TUNE.hpEndFrom));
}
// DAMAGE — gentle polynomial: late hits hurt (vs ~280 max HP mid-meta), a geared pilot isn't one-shot.
function dmgMult(w) { const x = Math.max(0, w - 1); return 1 + TUNE.dmgA * x + TUNE.dmgB * x * x; }
function speedMult(w) { return 1 + 0.4 * (1 - Math.exp(-Math.max(0, w - 1) / 22)); }   // → +40% max
// LOOT — later waves have fewer, tougher kills, so each kill (and each boss) is worth more.
// Coin value scales linearly from wave 10 (keeps coins/min ≈ the old model over waves 1-30 and makes
// deeper sectors richer). XP per gem scales too but is CAPPED: the in-run levelling plateau (~L45-50)
// is what lets permanent (meta) power — not just run length — decide how deep a pilot gets.
function lootMult(w) {
  return 1 + TUNE.lootW * clamp(w - TUNE.lootW0, 0, TUNE.lootWCap) + TUNE.lootW2 * Math.max(0, w - TUNE.lootW2From);
}
// coins: no on-ramp floor needed (measured: sector-1 coins/min already above OLD once the 2nd weapon is guaranteed);
// XP keeps an on-ramp floor (sector 1 has fewer, weaker kills), continuous with the main curve at waves 10-11
function coinValue(w) { return lootMult(w); }
// COIN_YIELD (v2 store pivot, decision #4): real time (1.0x) is now the default instead of 1/3 speed, so a run earns
// coins ~3x faster per REAL minute. This single factor on every in-run coin source keeps coins per real minute at
// 1.0x within ~±20% of the old default (bot-measured, mid profile, waves 1-30). Meta prices are unchanged.
const COIN_YIELD = 0.34;
function xpValue(w)   { return Math.max(1.4 - 0.045 * (w - 1), Math.min(TUNE.xpCap, 1 + TUNE.xpW * Math.max(0, w - TUNE.xpW0))); }
// kept for compatibility (NOVA handle, tests): stats depend on the wave only — no run history
function p4Late(w) { const s = LPk().lateStep; return s > 0 && w > 20 ? 1 + s * (w - 20) : 1; }   // Phase 4 · B: weekly runs only (P4_WK_LATE); 1 in every other run
function difficultyScale(w) { return hpMult(w) * LPk().hpK * p4Late(w); }   // Phase 3: × the run's frozen rung / mutator offset (G.lp)
function dmgScale(w) { return dmgMult(w) * LPk().dmgK * p4Late(w); }

// ELITE AFFIXES — from sector 3, one new affix per sector (announced), chance grows per sector.
const AFFIXES = [
  { key:'armored',      debut:25, title:'Armored',      desc:'takes 40% less damage' },
  { key:'swift',        debut:32, title:'Swift',        desc:'moves 50% faster' },
  { key:'regenerating', debut:42, title:'Regenerating', desc:'heals itself when not under fire' },
  { key:'shielded',     debut:52, title:'Shielded',     desc:'a barrier soaks the first hits' },
  { key:'volatile',     debut:62, title:'Volatile',     desc:'detonates when destroyed' },
];
function eliteChance(w) {
  const L = LPk(), k = waveInSector(w);
  if (k === 0 || k === BOSS_EVERY - 1) return 0;                       // breathers & boss adds stay clean
  if (p3IsSurge(w)) return LADDER.surgeChance;                          // Phase 3 rung 6: Elite Surge
  if (w < p3AffixDebut(AFFIXES[0])) return 0;
  const s = sectorOf(w + (L.affixShift || 0));                         // Phase 3: the chance of the wave it was shifted from
  return Math.min(0.2, Math.max(0.03, 0.03 + 0.02 * (s - 2)) + 0.002 * k) * (L.eliteK || 1);
}
function rollAffix(w) {
  if (Math.random() >= eliteChance(w)) return null;
  if (p3IsSurge(w)) return pick(p3SurgePool(w)).key;                    // Phase 3: a surge elite may preview the next sector's affix
  const open = AFFIXES.filter(a => w >= p3AffixDebut(a));
  if (!open.length) return null;
  const newest = open[open.length - 1];
  // the newest affix is featured in the sector it debuts in
  if (sectorOf(w) === sectorOf(p3AffixDebut(newest)) && Math.random() < 0.5) return newest.key;
  return open[(Math.random() * open.length) | 0].key;
}
function applyAffix(e, key) {
  e.affix = key; e.elite = true;
  e.hp = e.maxHp = e.maxHp * TUNE.eliteHp; e.dmg *= TUNE.eliteDmg; e.r = Math.round(e.r * 1.12); e.mass *= 1.5;
  if (key === 'swift') { e.spd *= 1.5; e.dashK = 0.6; e.dashCD *= 0.6; }
  if (key === 'shielded') e.shield = e.shieldMax = e.maxHp * 0.5;
}
function spawnEnemy(w, type, director) {
  type = type || enemyTypeFor(w);
  const d = E_DEF[type];
  const hs = difficultyScale(w), ds = dmgScale(w);
  const ang = Math.random() * TAU;
  const range = spawnRange();                             // spawn beyond the (zoom-aware) view
  const spdR = type === 'boss' ? 1 : rand(0.85, 1.1);
  const e = {
    type, r:d.r, color:d.color,
    x: G.player.x + Math.cos(ang)*range,
    y: G.player.y + Math.sin(ang)*range,
    hp: d.hp * hs, maxHp: d.hp * hs,
    spd: d.spd * spdR * speedMult(w), spdR, w,
    dmg: d.dmg * ds,
    xp: d.xp * xpValue(w), coin: d.coin, coinV: coinValue(w) * LPk().coinPerKillK, threat: THREAT[type] || 1,
    mass: d.mass || 1, shoots: d.shoots, boss: d.boss, elite: d.elite,
    dash: d.dash, splits: d.splits, bomb: d.bomb, heals: d.heals, ai: d.ai, spines: d.spines, face: d.face, hd: null,   // ai / spines / face / hd: the Veil
    hitFlash:0, orbCD:0, novaCD:0, shootCD:rand(1,2.5), knock:{x:0,y:0}, frozen:0, hazCD:0,
    healCD:rand(2,3.5), dashState:'approach', dashCD:rand(1.5,3), dashT:0, dvx:0, dvy:0, isChild:false,
    affix: null, sinceHit: 0, inb: inbound(range),
  };
  if (director && !d.boss && !d.elite) { const af = rollAffix(w); if (af) applyAffix(e, af); }
  G.enemies.push(e);
  return e;
}
// boss toughness vs a basic enemy of the same wave (×E_DEF.boss.hp): eased for the first bosses
// (×0.65 at wave 10, ×0.82 at 20, ×0.91 at 30 …) — still a pure function of the wave
// Endless (wave 41+) keeps the Phase 0 curve (2.2 / 0.6, ultimates x1.0) times a flat x1.5, so post-expedition
// bosses do not carry the 2.5x expedition retune into the long tail. Still a pure function of the wave.
const ENDLESS_BOSS_FROM = 41, ENDLESS_BOSS_K = 1.5;
function bossHpK(w) {
  if (w >= ENDLESS_BOSS_FROM) return ENDLESS_BOSS_K * 2.2 * (1 - 0.6 * Math.exp(-(w - 10) / 15));
  return TUNE.bossHp * (1 - TUNE.bossEase * Math.exp(-(Math.max(10, w) - 10) / 15));
}
const BOSS_HP_K = TUNE.bossHp;
const ULTRA_HP_K = TUNE.ultraHp;      // ultimates: extra toughness on top (they already have 3000-4400 base HP ×MEGA_HP)
function ultraHpK(w) { return w >= ENDLESS_BOSS_FROM ? 1 : ULTRA_HP_K; }
function spawnBoss() {
  const b = spawnEnemy(G.wave, 'boss');
  b.hp = b.maxHp = E_DEF.boss.hp * difficultyScale(G.wave) * bossHpK(G.wave) * LPk().bossHpK;   // Phase 3 rung 8: ×1.25
  G.bossesAlive++;
  const bdef = initBossPattern(b, G.wave);                         // 1.2: telegraphed pattern per sector theme
  if (!bdef.veil) { b.pk = bdef.sprite; b.color = bdef.color; }    // release 3.3: a body of its own (pk: a picture only; sk of the Veil's bosses also names them in the run log)
  if (bdef.veil) veilBossUp(b, bdef); if (bdef.line) { b.color = bdef.color; lineBossUp(b, bdef); }                              // release 3.0: its own sprite, body and way of moving
  bossArrive(b, bdef.sprite);                                      // release 4.0.2: where and how it comes in
  const esc = p3BossEscorts(b); p3BossStart(b);                    // Phase 3: rung 3 Brute escorts, run-log boss record
  G.shake = 14; SFX.boss();
  const crew = esc ? esc+' '+THREAT_INFO[MP().escort][0]+(esc > 1 ? 's' : '') : '', hint = mapRec(MP().id).w <= G.wave ? bdef.hint : '';      // the hint until this pilot has come past it once
  if (!Stage.enter(b, b.bossName, (crew ? 'with '+crew : '')+(crew && hint ? ' \u00b7 ' : '')+hint)) toast(ico('boss',16)+' '+b.bossName+(crew ? ' + '+crew : '')+(hint ? ' &nbsp;<small>'+hint+'</small>' : ''), 2400);
  return b;
}

// ===== ULTIMATE BOSSES — unique, with their own attacks =====
const NORMAL_PER_ULTIMATE = 3;   // after this many normal bosses, a (rare) MEGA-boss event fires
const MEGA_HP = 1.3, MEGA_DMG = 1.25;  // mega bosses tank & hit harder than a normal boss of the same wave
const ULTRA_BOSSES = [
  { sprite:'u_overlord', name:'The Overlord', hp:3200, r:60, spd:40, dmg:34, attack:'summon', color:'#b56bff' },
  { sprite:'u_warden',   name:'The Warden',   hp:3000, r:58, spd:34, dmg:30, attack:'radial', color:'#3df0ff' },
  { sprite:'u_colossus', name:'The Colossus', hp:4400, r:70, spd:38, dmg:42, attack:'charge', color:'#ff8a5b' },
  { sprite:'u_leech',    name:'The Leech',    hp:3000, r:58, spd:42, dmg:28, attack:'drain',  color:'#34e07a' },
];
// every unique combination, ordered by size: all singles, then all pairs, then triples … (2^n − 1 total)
function buildCombos(n) {
  const all = [];
  for (let size = 1; size <= n; size++) {
    (function rec(start, cur) {
      if (cur.length === size) { all.push(cur.slice()); return; }
      for (let i = start; i < n; i++) { cur.push(i); rec(i+1, cur); cur.pop(); }
    })(0, []);
  }
  return all;
}
const ULTRA_COMBOS = buildCombos(ULTRA_BOSSES.length);
function ultraComboFor(u) {                    // u = 0,1,2,… ; loops with rising "ascension"
  const C = MP().combos, total = C.length;
  return { keys: C[u % total], asc: Math.floor(u / total) };
}
function spawnUltra(def, hs, angle) {
  const range = (Math.max(W, H) * 0.55 + 60) / viewK();     // Wide: still from beyond the screen edge
  const e = {
    type: def.sprite, ultra:true, boss:true, name:def.name, attack:def.attack,
    r:def.r, color:def.color,
    x: G.player.x + Math.cos(angle)*range,
    y: G.player.y + Math.sin(angle)*range,
    hp: def.hp*hs*MEGA_HP, maxHp: def.hp*hs*MEGA_HP,
    spd: def.spd, dmg: def.dmg * dmgScale(G.wave) * MEGA_DMG,
    xp:90, coin:30, coinV: coinValue(G.wave), mass:60, boss:true,
    hitFlash:0, knock:{x:0,y:0}, frozen:0, hazCD:0, orbCD:0,
    atkCD: rand(2,4), spin:0, chargeT:0, spdMul:1, inb: inbound(range),
  };
  G.enemies.push(e); G.bossesAlive++;
  if (def.veil || def.line) veilUltraUp(e, def); if (def.line) lineBossUp(e, def);
  bossArrive(e, def.sprite);
  return e;
}
// every (NORMAL_PER_ULTIMATE+1)th boss wave is an ULTIMATE: waves 40, 80, 120 … — indexed by the wave
// number (not by bosses met this run): every run meets the same boss at the same wave.
function isUltraWave(w) { return isBossWave(w) && (w / BOSS_EVERY) % (NORMAL_PER_ULTIMATE + 1) === 0; }
function clearForBoss() {
  if (lineOn()) { lineBossClear(); return 0; }                    // the formation makes way
  const p = G.player, lim = spawnRange() * viewK() * 1.2, lim2 = lim * lim;
  let n = 0;
  for (const e of G.enemies) if (!e.dead && !e.boss && !e.elite && dist2(e.x, e.y, p.x, p.y) > lim2) {
    e.dead = true; n++; if (inView(e, 0)) { FX.explosion(e.x, e.y, e.color, 0.5); Anim.down(e); }   // Wide view: the pilot sees them go
  }
  return n;
}
function spawnBossEvent() {
  const w = G.wave;
  clearForBoss(); Anim.boss(bossKeysFor(w));                     // (already baked during the wave before)
  if (isUltraWave(w)) {
    const u = w / (BOSS_EVERY * (NORMAL_PER_ULTIMATE + 1)) - 1;   // 0 at w40, 1 at w80, …
    let { keys, asc } = ultraComboFor(u);
    const U = MP().ultras;
    if (u < U.length) keys = [(u + (G.runSeed || 0)) % U.length];
    G.ultraIndex = u + 1;
    let hs = difficultyScale(w) * bossHpK(w) * ultraHpK(w) * (1 + asc*0.6);
    const tk = p3TwinKeys(w, keys); if (tk !== keys) { keys = tk; hs *= LADDER.twinHpK; }   // Phase 3 rung 10: twin finale, each ×0.6
    const from = H > W ? -Math.PI/2 : 0, star = asc > 0 ? '  ✦' + (asc+1) : '';            // release 4.0.2: along the long side of the view, where it has room
    const up = keys.map((idx, k) => spawnUltra(U[idx], hs, from + (k/keys.length)*TAU + rand(-0.3,0.3)));
    const names = keys.map(i => U[i].name);
    const title = ico('boss',16) + (keys.length > 1 ? ' FINALE: ' + names.join(' + ') : ' FINALE BOSS: ' + names[0]);
    G.shake = 18; SFX.boss();
    if (!up.map(e => Stage.enter(e, e.name + star, (w === EXPEDITION_WAVES ? 'The finale of ' + MP().name : ''))).every(Boolean)) toast(title + star, 2400);
  } else {
    spawnBoss();
  }
  G.bossEvent++;
}
// Release 4.0.2: no fight without an end. With three weapons a careful ship could circle a boss for minutes, too strong to fall and too weak to win. A boss that is
// still up after WILD.after seconds loses control: its attacks follow each other faster and faster (their warnings stay as long as ever), and every hit hurts it more
const WILD = { after: 90, per: 60, rush: 0.5, most: 4 };
function bossWild(e, dt) {
  const t = e.upT = (e.upT || 0) + dt, was = e.wild || 0; e.wild = clamp((t - WILD.after) / WILD.per, 0, WILD.most);
  if (e.wild > 0 && !was) { ring(e.x, e.y, e.r + 46, e.color); G.shake = Math.max(G.shake, 8); toast(ico('fire', 16) + ' ' + String(e.ultra ? e.name : e.bossName).toUpperCase() + ' LOSES CONTROL<br><small>It strikes faster, and every hit hurts it more</small>', 2600); }
}
const wildRush = (e) => 1 + WILD.rush * (e.wild || 0);
// ================================================================== HOW A BOSS COMES IN (release 4.0.2, the owner's pick of 2027-01-01: all nineteen)
// In 4.0.1 it took 0.7 to 10 seconds from the announcement until a boss was in view, and two of three first attacks began before it was. Now it is at the edge of the
// view the same time after its announcement, from whatever side and in both views; it covers the last bit in a way of its own (BOSS_WAY), and its first warning starts
// when the pilot has had a look at it. These are rules, on game time, the same in every look and with every setting. What they look like: stage.js, anim.js.
// e.arr: t since the announcement, k since it is in view (-1 before), ex ey the point of the edge (px of the screen from its middle), a where that edge looks
const ARR = { come:2.2, comeU:2.6, hush:1.3, hushU:1.6, from:560, top:112, room:52, near:30, keep:5 };
// k → px of the screen a second, straight in from the edge; below 0: it is through and moves as ever
const WAY_STEP = (k, T, on, v, n) => (k < T * n ? (k % T < on ? v : 0) : -1), WAY_BELL = (k, t, T) => (k > t && k < t + T ? Math.sin(Math.PI * (k - t) / T) : 0);
const BOSS_WAY = {
  f_marauder:(k) => (k < 1.2 ? 92 : -1),                           f_ion:(k) => (k < 1.3 ? 84 : -1),                     f_ram:(k) => (k < 0.34 ? 520 * (1 - k / 0.34) + 90 : -1),
  f_maw:(k) => (k < 1.1 ? 0 : -1),                                 f_forge:(k) => WAY_STEP(k, 0.45, 0.15, 290, 3),       f_eye:(k) => (k < 0.9 ? 105 : -1),
  b_matron:(k) => (k < 1.1 ? 230 * Math.max(0, 1 - k / 0.8) + 40 : -1), b_tyrant:(k) => (k < 1.2 ? (k < 0.25 ? 300 : 55) : -1), b_dread:(k) => (k < 1.2 ? (k < 0.4 ? 80 : 330 * Math.max(0, 1 - (k - 0.4) / 0.5) + 40) : -1),
  b_brood:(k) => (k < 1.3 ? 98 : -1),                              b_lantern:(k) => (k < 1.3 ? 92 : -1),
  u_overlord:(k) => (k < 1.4 ? 190 * Math.max(0, 1 - k / 1.2) + 28 : -1), u_warden:(k) => (k < 1.4 ? (k < 0.9 ? 150 : 0) : -1),
  u_colossus:(k) => (k < 1.5 ? (k < 0.46 ? 335 : 335 * Math.max(0, 1 - (k - 0.46) / 0.14)) : -1),
  u_leech:(k) => (k < 1.2 ? 365 * (WAY_BELL(k, 0, 0.3) + WAY_BELL(k, 0.6, 0.3)) : -1), v_kraken:(k) => (k < 1.3 ? 358 * (WAY_BELL(k, 0.04, 0.34) + WAY_BELL(k, 0.6, 0.34)) : -1), v_queen:(k) => (k < 1.2 ? 125 : -1),
};
const arrTest = { ARR, WILD, side: null };           // for the checks: NOVA.arrive (side: the next boss comes from there, in radians)
function bossArrive(e, key) {                      // after everything else of its start: the point of the edge it comes in at. It stays clear of the bars and of the buttons (top right)
  const u = !!e.ultra, A = e.arr = { t:0, k:-1, come:u ? ARR.comeU : ARR.come, hush:u ? ARR.hushU : ARR.hush, ex:0, ey:0, a:0, way:BOSS_WAY[key] || null, maw:key === 'f_maw', dir:1, go:0, px:G.player.x, py:G.player.y, esc:null };
  const hw = W / 2 - 2, up = H / 2 - Math.min(ARR.top, H * 0.17), dn = H / 2 - 2; e.inb = 0;
  if (lineOn()) {                                  // the Last Line: from above; a serpent from the side of the field
    const L = lineBossStart(e), z = LN.Z; if (e.segs) { A.ex = -L.sd * LN.W / 2 * z; A.ey = (lineStage(e) - 30) * z; A.a = L.sd > 0 ? Math.PI : 0; } else { A.ex = e.x * z; A.ey = -up; A.a = -Math.PI / 2; }
  } else {
    const g = arrTest.side != null ? arrTest.side : Math.atan2(e.y - G.player.y, e.x - G.player.x), c = Math.cos(g), s = Math.sin(g);
    if (hw * Math.abs(s) < (s < 0 ? up : dn) * Math.abs(c)) { A.ex = c < 0 ? -hw : hw; A.ey = clamp(s / Math.abs(c) * hw, -up * 0.6, dn * 0.5); if (c > 0) A.ey = Math.max(A.ey, Math.min(255 - H / 2, dn * 0.35)); A.a = c < 0 ? Math.PI : 0; }
    else { A.ey = s < 0 ? -up : dn; A.ex = clamp(c / Math.abs(s) * Math.abs(A.ey), -hw * 0.45, hw * 0.45); if (s < 0) A.ex = Math.min(A.ex, Math.max(0, hw - 160)); A.a = s < 0 ? -Math.PI / 2 : Math.PI / 2; }
    A.dir = A.ex * Math.sin(A.a) - A.ey * Math.cos(A.a) > 0 ? 1 : -1;      // a serpent wheels round on the side with more room
  }
  arrHold(e);
}
function arrHold(e) {                              // not in view yet: as far beyond the edge as its time says, wherever the ship flies meanwhile. Its escort and its body come with it
  const A = e.arr, z = G.zoom || 1, c = Math.cos(A.a), s = Math.sin(A.a), d = ARR.from * Math.max(0, 1 - A.t / A.come) + e.r * z, x = e.x, y = e.y;
  e.x = G.camX + W / 2 + (A.ex + c * d) / z; e.y = G.camY + H / 2 + (A.ey + s * d) / z; e.knock.x = e.knock.y = 0; A.px = G.player.x; A.py = G.player.y;
  if (e.face) { if (e.hd == null) e.vt = Math.random() * 10; e.hd = A.a + Math.PI; }
  if (A.esc) for (const q of A.esc) if (!q.dead) { q.x += e.x - x; q.y += e.y - y; }
  if (e.segs) { let q = e, i = 0; for (const b of e.segs) { const w = Math.sin(++i * 0.9) * 5; b.x = q.x + c * b.gap - s * w; b.y = q.y + s * b.gap + c * w; b.hd = e.hd; q = b; } }
}
const arrGap = (e, p) => Math.hypot(p.x - e.x, p.y - e.y) - e.r - p.r;
function arrWheel(e, p) {                          // how far beside the ship a serpent aims: as wide as the view has room on that side, or it would be out of it again at once
  const z = G.zoom || 1, a = Math.atan2(p.y - e.y, p.x - e.x), m = e.r * z + 16;
  return clamp(Math.atan2(Math.min((W / 2 - m) / Math.max(0.01, Math.abs(Math.sin(a))), (H / 2 - m) / Math.max(0.01, Math.abs(Math.cos(a)))), (arrGap(e, p) + e.r + p.r) * z), 0.28, 0.95);
}
function bossIn(e, p, dt, mt, line) {              // the foe loop: true while its arrival steers it
  const A = e.arr; A.t += dt;
  if (A.k < 0) { arrHold(e); if (A.t < A.come) return true; A.k = 0; if (A.maw) { const d = Math.min(e.r * 2.25, Math.max(0, arrGap(e, p) - ARR.near)); e.x -= Math.cos(A.a) * d; e.y -= Math.sin(A.a) * d; } if (e.ai === 'serp' && !line) e.hd = A.a + Math.PI + A.dir * arrWheel(e, p); }      // the Maw is simply there
  else if ((A.k += dt) > ARR.keep) { e.arr = null; return false; }
  if (line || A.k >= A.hush) return false;
  const z = G.zoom || 1, a = Math.atan2(p.y - e.y, p.x - e.x), ca = Math.cos(a), sa = Math.sin(a), gap = arrGap(e, p), near = gap < ARR.room, v = e.frozen > 0 ? 0 : A.way ? A.way(A.k) : -1;
  // while it comes in it keeps up with a ship that flies off, or nobody would see it; whoever flies at it comes closer
  let mx = p.x - A.px, my = p.y - A.py; const al = mx * ca + my * sa, f = e.frozen > 0 ? 0 : 1 - clamp((A.k - 0.8) / (A.hush - 0.8), 0, 1); A.px = p.x; A.py = p.y;
  if (al < 0) { mx -= al * ca; my -= al * sa; } mx *= f; my *= f; e.x += mx; e.y += my;
  if (e.segs) { for (const b of e.segs) { b.x += mx; b.y += my; } const q = (A.k < 0.9 ? 330 : 330 - 230 * clamp((A.k - 0.9) / 0.4, 0, 1)) / z; e.vt += mt; e.hd = angTo(e.hd, a + A.dir * (near ? 1.5 : arrWheel(e, p)), 2.2 * mt); swim(e, e.hd, q * mt); return true; }
  const go = Math.min((v < 0 ? e.spd : v / z) * mt, Math.max(0, gap - ARR.near)), s = v < 0 ? a : A.a + Math.PI; e.x += Math.cos(s) * go + e.knock.x * KD.knockS; e.y += Math.sin(s) * go + e.knock.y * KD.knockS;
  return true;
}
function bossHush(e, dt, a) {                      // true: it holds its fire. Then its first warning starts at once
  const A = e.arr; if (A.k >= A.hush) { if (!A.go) { A.go = 1; if (e.bp) e.bp.cd = Math.min(e.bp.cd, 0); else e.atkCD = Math.min(e.atkCD, 1); } return false; }
  if (e.face && !e.ai && !e.ln && A.k > 0) e.hd = angTo(e.hd, a, 1.8 * dt);
  return true;
}
function updateUltraAttack(e, p, dt, a) {
  if (e.bp) { updateVeilBoss(e, p, dt, a); return; }               // a finale of the Veil
  e.atkCD -= dt * wildRush(e);
  switch (e.attack) {
    case 'summon':
      if (e.atkCD <= 0) { e.atkCD = 5;
        for (let i = 0; i < 4 && G.enemies.length < aliveCap(G.wave); i++) { const c = spawnEnemy(G.wave, Math.random()<0.5?'grunt':'dasher');
          c.x = e.x + rand(-50,50); c.y = e.y + rand(-50,50); }
        ring(e.x, e.y, e.r+30, e.color);
      }
      break;
    case 'radial':
      if (e.atkCD <= 0) { e.atkCD = 2.4; const num = 20;
        for (let i = 0; i < num; i++) { const ang = i/num*TAU + e.spin;
          G.ebullets.push({ x:e.x, y:e.y, vx:Math.cos(ang)*210, vy:Math.sin(ang)*210, r:7, dmg:e.dmg*0.5, life:5, src:e }); }
        e.spin += 0.4; G.shake = Math.max(G.shake, 4);
      }
      break;
    case 'charge':
      if (e.chargeT > 0) { e.chargeT -= dt; if (e.chargeT <= 0) { e.spdMul = 1; e.atkCD = rand(3, 4.5); } }
      else if (e.atkCD <= 0) { e.chargeT = 0.85; e.spdMul = 4.5; G.shake = Math.max(G.shake, 8); ring(e.x, e.y, e.r+24, e.color); }
      break;
    case 'drain':
      if (e.atkCD <= 0) { e.atkCD = 4;
        // self-limiting: heals at most half the damage taken since the last drain (never out-heals any build),
        // and the 6% cap fades to 1.5% over two minutes of fight
        e.drainN = (e.drainN || 0) + 1;
        const lost = Math.max(0, (e.drainHp != null ? e.drainHp : e.hp) - e.hp);
        e.hp = Math.min(e.maxHp, e.hp + Math.min(e.maxHp*0.06*Math.max(0.25, 1 - e.drainN/30), lost*0.5));
        e.drainHp = e.hp; ring(e.x, e.y, e.r+20, '#34e07a'); FX.heal(e.x, e.y);
        for (let k = -1; k <= 1; k++) { const ang = a + k*0.25;
          G.ebullets.push({ x:e.x, y:e.y, vx:Math.cos(ang)*240, vy:Math.sin(ang)*240, r:8, dmg:e.dmg*0.6, life:5, src:e }); }
      }
      break;
  }
}

// ================================================================== SECTOR BOSS PATTERNS (Phase 1a, roadmap 1.2)
// Every sector boss (waves 10, 20, 30, 50 ... - ultimates keep their own patterns) fights with ONE telegraphed
// pattern picked by the sector theme (theme = sectorOf(w) % 6). They are lighter versions of the ultimate
// mechanics. Rules:
//  - every attack is announced by a readable telegraph of >= 1.0 s of game time, so it still lasts >= 0.6 s of
//    real time at the premium 1.67x Fast Forward (telegraphs stay in game time: difficulty = f(wave) only)
//  - damage = boss base damage x dmgMult(w) x k, and one hit never exceeds a share of max HP (<= TUNE.blastCap)
//  - cooldowns depend on the wave only (one step faster per 6-sector loop); difficulty stays a function of the wave
const SECTOR_BOSSES = [
  { key:'summon', name:'Rim Marauder', hint:'calls in escorts - thin them out',           color:'#b56bff', cd:7.0, tele:1.0, sprite:'f_marauder' },
  { key:'radial', name:'Ion Warden',   hint:'radial volleys - slip through the gap',      color:'#3df0ff', cd:3.4, tele:1.0, sprite:'f_ion' },
  { key:'charge', name:'Crimson Ram',  hint:'charges down the red lane - sidestep',       color:'#ff4d5e', cd:3.6, tele:1.0, sprite:'f_ram' },
  { key:'pull',   name:'Void Maw',     hint:'gravity pull - thrust away from it',         color:'#a77bff', cd:6.5, tele:1.0, sprite:'f_maw' },
  { key:'mines',  name:'Forge Tyrant', hint:'mines around you - step out of the circles', color:'#ff9a3c', cd:6.5, tele:0.4, sprite:'f_forge' },
  { key:'beam',   name:'Horizon Eye',  hint:'sweeping beam - get outside the arc',        color:'#ff4d8d', cd:5.5, tele:1.0, sprite:'f_eye' },
];
// mines: the boss's 0.4 s cast is followed by each mine's own 1.1 s fuse ring, so the warning is 1.1 s
const BP_FIRST_CD = 2.2, BP_MINE_FUSE = 1.1, BP_MINE_R = 58, BP_PULL_R = 480, BP_BEAM_LEN = 600, BP_CHARGE_SPD = 600, BP_CHARGE_T = 0.45;
function mapBossN(M, w) { const s = sectorOf(w); return M.ix ? s - Math.floor((s + 1) / (NORMAL_PER_ULTIMATE + 1)) : s; }   // which sector boss: the Frontier by sector theme (as always), later maps without the finales' places
function sectorBossFor(w) { const M = MP(); if (M.mode === 'line') return M.bosses[(mapBossN(M, w) + 3 * ((G.runSeed || 0) % 4)) % M.bosses.length];   // another trio each run
  return M.bosses[mapBossN(M, w) % M.bosses.length]; }
function bossAtkDmg(w, k, capFrac) {
  const p = G.player, cap = (p ? p.maxHp : 100) * Math.min(TUNE.blastCap, capFrac == null ? TUNE.blastCap : capFrac);
  return Math.min(E_DEF.boss.dmg * dmgScale(w) * k, cap) * (lineOn() ? LNQ.bossD : 1);
}
function initBossPattern(e, w) {
  const def = sectorBossFor(w), tier = Math.floor(mapBossN(MP(), w) / MP().bosses.length);
  e.bp = { key:def.key, def, phase:'idle', t:0, teleT:def.tele, cd:BP_FIRST_CD, cdK:1 / (1 + 0.15 * tier) * LPk().bossCdK, tier,
           ang:0, dir:1, hitDone:false, spots:null, gap:0, n:0 };
  e.bossName = def.name.toUpperCase() + (tier > 0 ? ' ' + (ROMAN[tier + 1] || (tier + 1)) : '');
  return def;
}
function bossPatternBeep(f, d, type, v) { try { beep(f, d, type, v); } catch (_) {} }
function updateBossPattern(e, p, dt, a) {
  if (e.bp.def.veil || e.bp.def.line) { updateVeilBoss(e, p, dt, a); return; }
  const b = e.bp, w = e.w || G.wave;
  b.t += dt;
  if (b.phase === 'idle') {
    e.spdMul = 1; e.charging = false;
    b.cd -= dt * wildRush(e);
    const reach = b.key === 'charge' ? 460 : 720;                          // attack only when it can be seen (ram: close)
    if (b.cd <= 0 && dist2(e.x, e.y, p.x, p.y) < reach * reach) {
      b.phase = 'tele'; b.t = 0; b.teleT = b.def.tele;
      switch (b.key) {
        case 'summon': { const n = Math.min(5, 3 + b.tier); b.spots = [];
          for (let i = 0; i < n; i++) { const an = a + (i - (n - 1) / 2) * 0.75, d = e.r + 80;
            b.spots.push({ dx: Math.cos(an) * d, dy: Math.sin(an) * d }); }
          break; }
        case 'radial': b.n = 16; b.gap = (Math.random() * b.n) | 0; b.ang = Math.random() * TAU; break;
        case 'charge': b.ang = a;                                              // lane is locked at wind-up start and ends just
          b.len = clamp(Math.sqrt(dist2(e.x, e.y, p.x, p.y)) + 40, 160, BP_CHARGE_SPD * BP_CHARGE_T); break;   // past the pilot (stays in the brawl)
        case 'beam':   b.dir = Math.random() < 0.5 ? -1 : 1; b.ang = a - b.dir * 0.95; break;
      }
      bossPatternBeep(b.key === 'charge' ? 140 : 300, 0.18, 'triangle', 0.035);
    }
    return;
  }
  if (b.phase === 'tele') {
    if (b.key === 'charge') e.spdMul = 0; else if (b.key === 'beam' || b.key === 'radial') e.spdMul = 0.35;
    if (b.t < b.teleT) return;
    b.phase = 'act'; b.t = 0;
    switch (b.key) {
      case 'summon': {
        for (const s of b.spots || []) {
          if (G.enemies.length >= aliveCap(w)) break;
          const c = spawnEnemy(w, w >= 20 && Math.random() < 0.35 ? 'dasher' : (Math.random() < 0.5 ? 'grunt' : 'swarm'));
          c.x = e.x + s.dx; c.y = e.y + s.dy; ring(c.x, c.y, 34, b.def.color);
        }
        ring(e.x, e.y, e.r + 30, b.def.color); bossPatternBeep(520, 0.12, 'triangle', 0.035);
        break;
      }
      case 'radial': {
        const sp = 150 + 12 * b.tier, dmg = bossAtkDmg(w, 0.22, 0.2);
        for (let i = 0; i < b.n; i++) {
          const k = (i - b.gap + b.n) % b.n; if (k < 3) continue;              // a 3-slot gap to slip through
          const an = b.ang + i / b.n * TAU;
          G.ebullets.push({ x:e.x + Math.cos(an) * e.r * 0.6, y:e.y + Math.sin(an) * e.r * 0.6, vx:Math.cos(an) * sp, vy:Math.sin(an) * sp, r:8, dmg, life:5, src:e });
        }
        G.shake = Math.max(G.shake, 4); bossPatternBeep(200, 0.16, 'sawtooth', 0.04);
        break;
      }
      case 'charge': e.charging = true; b.hitDone = false; G.shake = Math.max(G.shake, 6); ring(e.x, e.y, e.r + 20, b.def.color); bossPatternBeep(90, 0.3, 'sawtooth', 0.05); break;
      case 'pull': ring(e.x, e.y, e.r + 40, b.def.color); bossPatternBeep(70, 0.5, 'sine', 0.06); break;
      case 'mines': {
        const n = 5, rot = Math.random() * TAU, dmg = bossAtkDmg(w, 0.6, 0.22);
        const put = (x, y, snd) => G.hazards.push({ type:'bmine', x, y, t:0, life:BP_MINE_FUSE, fuse:BP_MINE_FUSE, radius:BP_MINE_R, color:b.def.color, dmg, src:e, snd });
        put(p.x, p.y, true);
        for (let i = 0; i < n; i++) { const an = rot + i / n * TAU; put(p.x + Math.cos(an) * 175, p.y + Math.sin(an) * 175, false); }
        bossPatternBeep(380, 0.1, 'square', 0.03);
        break;
      }
      case 'beam': b.hitDone = false; bossPatternBeep(880, 0.25, 'sawtooth', 0.03); break;
    }
    return;
  }
  // phase 'act': the sustained part of an attack
  let done = true;
  switch (b.key) {
    case 'charge':
      if (b.t < (b.len || 270) / BP_CHARGE_SPD) { done = false; e.spdMul = 0; e.x += Math.cos(b.ang) * BP_CHARGE_SPD * dt; e.y += Math.sin(b.ang) * BP_CHARGE_SPD * dt;
        const rr = e.r + p.r;                                                  // one capped impact per charge (plus normal contact)
        if (!b.hitDone && dist2(e.x, e.y, p.x, p.y) < rr * rr) { b.hitDone = true; rlHit('charge', e); hurtPlayer(bossAtkDmg(w, 0.7, 0.25), b.ang + Math.PI); }
      }
      break;
    case 'pull':
      if (b.t < 2.2) { done = false;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
        if (d > e.r + p.r && d < BP_PULL_R) { const f = 95 * (0.55 + 0.45 * (1 - d / BP_PULL_R)) * dt; p.x += dx / d * f; p.y += dy / d * f; }
      }
      break;
    case 'beam': {
      const T = 1.7, sweep = 1.9;
      if (b.t < T) { done = false;
        const an = b.ang + b.dir * sweep * (b.t / T), c = Math.cos(an), s = Math.sin(an);
        const dx = p.x - e.x, dy = p.y - e.y, along = dx * c + dy * s, perp = Math.abs(-dx * s + dy * c);
        if (!b.hitDone && along > 0 && along < BP_BEAM_LEN && perp < 15 + p.r) {   // one hit per sweep
          b.hitDone = true; rlHit('beam', e); hurtPlayer(bossAtkDmg(w, 0.4, 0.22), Math.atan2(-s, -c));
        }
      }
      break;
    }
  }
  if (done) { b.phase = 'idle'; b.t = 0; b.cd = b.def.cd * b.cdK; e.spdMul = 1; e.charging = false; }
}
function updateBossMine(hz, p) {
  if (hz.life > 0 || hz.done) return;
  hz.done = true;
  FX.explosion(hz.x, hz.y, hz.color, 1.1); FX.shockwave(hz.x, hz.y, hz.radius, hz.color);
  if (hz.snd) { G.shake = Math.max(G.shake, 7); bossPatternBeep(70, 0.3, 'sawtooth', 0.06); }
  const rr = hz.radius + p.r * 0.5;
  if (dist2(hz.x, hz.y, p.x, p.y) < rr * rr && rlHit('blast', hz.src || 'mine'))
    hurtPlayer(Math.min(hz.dmg, p.maxHp * TUNE.blastCap), Math.atan2(hz.y - p.y, hz.x - p.x));
}
function drawBossMine(hz, hx, hy) {
  const k = clamp(hz.t / (hz.fuse || 1), 0, 1), pulse = 0.5 + 0.5 * Math.sin(hz.t * (14 + 30 * k));
  ctx.save();
  ctx.fillStyle = 'rgba(255,90,40,' + (0.07 + 0.16 * k * pulse).toFixed(3) + ')';
  ctx.beginPath(); ctx.arc(hx, hy, hz.radius, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,170,90,.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(hx, hy, hz.radius, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,241,214,.95)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(hx, hy, Math.max(4, hz.radius * (1 - k)), 0, TAU); ctx.stroke();
  ctx.restore();
  FX.glow(ctx, hx, hy, 12 + 8 * pulse, hz.color, 0.85);
}
// telegraphs + sustained attacks, drawn under the enemies (world layer; screen = world + ox/oy)
function drawBossTelegraphs(ox, oy) {
  for (const e of G.enemies) {
    const b = e.bp; if (!b || e.dead) continue;
    const ex = e.x + ox, ey = e.y + oy, col = b.def.color;
    if (b.def.line) { drawLineTelegraph(e, b, ex, ey, ox, oy); continue; }
    if (b.def.veil) { drawVeilTelegraph(e, b, ex, ey, ox, oy); continue; }
    FX.glow(ctx, ex, ey, e.r * 2.1, col, 0.16 + (b.phase === 'tele' ? 0.22 * (0.5 + 0.5 * Math.sin(G.time * 18)) : 0));
    if (b.phase === 'idle') continue;
    const k = b.phase === 'tele' ? clamp(b.t / b.teleT, 0, 1) : 1;
    ctx.save();
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round';
    switch (b.key) {
      case 'summon':
        if (b.phase === 'tele') for (const s of b.spots || []) {
          const x = ex + s.dx, y = ey + s.dy;
          ctx.globalAlpha = 0.25 + 0.5 * k; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(x, y, 30 * (1.4 - 0.6 * k), 0, TAU); ctx.stroke();
          ctx.globalAlpha = 0.6; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
          FX.glow(ctx, x, y, 22 + 14 * k, col, 0.5 * k);
        }
        break;
      case 'radial':
        if (b.phase === 'tele') {
          ctx.lineWidth = 3; ctx.globalAlpha = 0.25 + 0.55 * k;
          for (let i = 0; i < b.n; i++) {
            if ((i - b.gap + b.n) % b.n < 3) continue;
            const an = b.ang + i / b.n * TAU, c = Math.cos(an), s = Math.sin(an), r0 = e.r * 1.05, r1 = e.r * 1.05 + 30 + 90 * k;
            ctx.beginPath(); ctx.moveTo(ex + c * r0, ey + s * r0); ctx.lineTo(ex + c * r1, ey + s * r1); ctx.stroke();
          }
        }
        break;
      case 'charge': {
        const L = (b.len || 270) + e.r, hw = e.r * 0.85, c = Math.cos(b.ang), s = Math.sin(b.ang);
        if (b.phase === 'tele') {
          ctx.translate(ex, ey); ctx.rotate(b.ang);
          ctx.globalAlpha = 0.12; ctx.fillRect(0, -hw, L, hw * 2);
          ctx.globalAlpha = 0.28; ctx.fillRect(0, -hw, L * k, hw * 2);
          ctx.globalAlpha = 0.85; ctx.lineWidth = 2; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -G.time * 80;
          ctx.strokeRect(0, -hw, L, hw * 2); ctx.setLineDash([]);
          ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.5 * k;
          for (let i = 1; i <= 3; i++) { const x = L * 0.25 * i; ctx.beginPath(); ctx.moveTo(x - 14, -hw * 0.5); ctx.lineTo(x, 0); ctx.lineTo(x - 14, hw * 0.5); ctx.stroke(); }
        } else FX.glow(ctx, ex - c * e.r, ey - s * e.r, e.r * 1.6, col, 0.5);
        break;
      }
      case 'pull': {
        if (b.phase === 'tele') {
          ctx.lineWidth = 2.5; ctx.setLineDash([14, 10]); ctx.lineDashOffset = G.time * 60;
          for (let j = 0; j < 3; j++) { const f = 1 - ((b.t * 1.2 + j / 3) % 1);     // dashed rings collapsing inward
            ctx.globalAlpha = (0.2 + 0.5 * k) * f; ctx.beginPath(); ctx.arc(ex, ey, e.r + (BP_PULL_R - e.r) * f, 0, TAU); ctx.stroke(); }
          ctx.setLineDash([]);
          const pdx = G.player.x - e.x, pdy = G.player.y - e.y, pd = Math.hypot(pdx, pdy) || 1;
          if (pd < BP_PULL_R) {                                                     // chevrons from the pilot toward the maw
            const ux = -pdx / pd, uy = -pdy / pd, px0 = G.player.x + ox, py0 = G.player.y + oy;
            ctx.lineWidth = 3; ctx.globalAlpha = 0.4 + 0.5 * k;
            for (let j = 1; j <= 3; j++) { const d = 26 + j * 22 + ((b.t * 60) % 22), cx = px0 + ux * d, cy = py0 + uy * d;
              ctx.beginPath(); ctx.moveTo(cx - ux * 9 - uy * 9, cy - uy * 9 + ux * 9); ctx.lineTo(cx, cy); ctx.lineTo(cx - ux * 9 + uy * 9, cy - uy * 9 - ux * 9); ctx.stroke(); }
          }
        } else {
          ctx.lineWidth = 2;
          for (let j = 0; j < 3; j++) { const f = 1 - ((b.t * 0.9 + j / 3) % 1);
            ctx.globalAlpha = 0.45 * f; ctx.beginPath(); ctx.arc(ex, ey, e.r + (BP_PULL_R - e.r) * f, 0, TAU); ctx.stroke(); }
          FX.glow(ctx, ex, ey, e.r * 2.6, col, 0.35);
        }
        break;
      }
      case 'mines':
        if (b.phase === 'tele') FX.glow(ctx, ex, ey, e.r * (1.6 + k), col, 0.4 * k);
        break;
      case 'beam': {
        const sweep = 1.9, a0 = b.ang, a1 = b.ang + b.dir * sweep;
        ctx.globalAlpha = b.phase === 'tele' ? 0.06 + 0.08 * k : 0.07;
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.arc(ex, ey, BP_BEAM_LEN, Math.min(a0, a1), Math.max(a0, a1)); ctx.closePath(); ctx.fill();
        if (b.phase === 'tele') {
          ctx.globalAlpha = 0.5 + 0.4 * k; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(a0) * BP_BEAM_LEN, ey + Math.sin(a0) * BP_BEAM_LEN); ctx.stroke(); ctx.setLineDash([]);
          const am = a0 + b.dir * sweep * 0.5, ar = BP_BEAM_LEN * 0.82;          // sweep-direction arrow
          ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ex, ey, ar, Math.min(a0, am), Math.max(a0, am)); ctx.stroke();
          const tx = ex + Math.cos(am) * ar, ty = ey + Math.sin(am) * ar, ta = am + b.dir * Math.PI / 2;
          ctx.beginPath(); ctx.moveTo(tx + Math.cos(ta) * 14, ty + Math.sin(ta) * 14);
          ctx.lineTo(tx + Math.cos(ta + 2.5) * 12, ty + Math.sin(ta + 2.5) * 12); ctx.moveTo(tx + Math.cos(ta) * 14, ty + Math.sin(ta) * 14);
          ctx.lineTo(tx + Math.cos(ta - 2.5) * 12, ty + Math.sin(ta - 2.5) * 12); ctx.stroke();
        } else {
          const an = a0 + b.dir * sweep * clamp(b.t / 1.7, 0, 1), c = Math.cos(an), s = Math.sin(an);
          ctx.globalAlpha = 1;
          FX.drawBeam(ctx, ex + c * e.r * 0.7, ey + s * e.r * 0.7, ex + c * BP_BEAM_LEN, ey + s * BP_BEAM_LEN, col, 0.95, 7);
        }
        break;
      }
    }
    ctx.restore();
  }
}

// ================================================================== MAPS (release 3.0, docs/phase5-maps.md 5.4)
// A map = its own sectors, hostiles, bosses, finales and backdrops on the one wave curve. The first row points at the tables the game
// always had, so none of its numbers can move. G.mp is the run's row; MP() is safe everywhere (outside a run: the last run's map).
const VEIL_NAMES = ['Glow Shallows', 'Coral Drift', 'Kelp Dark', 'Storm Trench', 'Brood Deep', 'Leviathan Maw'];
const VEIL_INTRO = {                               // [first wave, base, growth/wave, max], as ENEMY_INTRO
  urchin:    [4,  2.0, 0.26, 8],
  manta:     [6,  2.0, 0.42, 14],
  spitter:   [8,  2.0, 0.28, 8],
  eel:       [12, 2.0, 0.34, 11],
  shellback: [15, 2.0, 0.40, 13],
  nautilus:  [18, 1.3, 0.22, 7],
  grasper:   [22, 1.2, 0.20, 6],
  angler:    [26, 1.8, 0.30, 10],
};
// Sector bosses of the Veil (waves 10, 20, 30, 50 …). key = the attack (VEIL_ATK); face: the sprite turns with its heading; seg: a body of segN parts
const VEIL_BOSSES = [
  { key:'rings',  name:'Tide Matron',  hint:'rings roll out - slip through the gap',             color:'#ff7fc8', cd:5.4, tele:1.0, veil:1, sprite:'b_matron',  r:54 },
  { key:'star',   name:'Coral Tyrant', hint:'spines follow the thin lines - stand between them', color:'#ff6f91', cd:4.4, tele:1.0, veil:1, sprite:'b_tyrant',  r:54 },
  { key:'coil',   name:'Volt Serpent', hint:'it coils around you - leave by the open side',   color:'#ffd84a', cd:4.6, tele:1.0, veil:1, sprite:'b_serpent', r:36, seg:'b_volt', segN:9, segR:19, gap:33, spd:108, hpK:1.3, ai:'serp' },
  { key:'sweep',  name:'Dread Manta',  hint:'three sweeps along the marked curves',              color:'#4a8dff', cd:5.0, tele:1.0, veil:1, sprite:'b_dread',   r:54, face:1 },
  { key:'spiral', name:'Brood Mother', hint:'turning arms of shots - drift along with a lane', color:'#ffb060', cd:5.6, tele:1.0, veil:1, sprite:'b_brood',   r:54, face:1 },
  { key:'dark',   name:'Deep Lantern', hint:'it strikes where its lights fall',                  color:'#ffe28a', cd:5.0, tele:1.0, veil:1, sprite:'b_lantern', r:54, face:1 },
];
// Finales of the Veil: seq = their attacks in turn
const VEIL_ULTRAS = [
  { sprite:'v_leviathan', name:'The Leviathan',   hp:4900, r:46, spd:112, dmg:26, attack:'seq', seq:['ram', 'coil'],            cd:3.4, color:'#ff5ad0', veil:1, seg:'v_levseg', tail:'v_levtail', segN:14, segR:25, gap:43, ai:'serp' },
  { sprite:'v_kraken',    name:'The Kraken',      hp:3700, r:66, spd:36,  dmg:34, attack:'seq', seq:['slam', 'pull'],           cd:3.2, color:'#b06bff', veil:1 },
  { sprite:'v_queen',     name:'The Abyss Queen', hp:3200, r:62, spd:38,  dmg:32, attack:'seq', seq:['rings', 'star', 'brood'], cd:3.0, color:'#c77bff', veil:1 },
];
const MAPS = [
  { id:'frontier', ix:0, name:'The Frontier', line:'Hostile space. They come straight at you.', accent:'#7aa2ff', coinK:1, sectors:SECTOR_NAMES,
    basics:['grunt', 'swarm'], basicK:1, intro:ENEMY_INTRO, introR5:null, bosses:SECTOR_BOSSES, ultras:ULTRA_BOSSES, combos:ULTRA_COMBOS, escort:'brute' },
  { id:'veil', ix:1, name:'The Veil', line:'A living nebula. They swim in pulses, schools and circles.', accent:'#4ff0c0', coinK:1.15, sectors:VEIL_NAMES,
    basics:['drifter', 'needle'], basicK:0.27, intro:VEIL_INTRO, introR5:{ urchin:3, manta:5, spitter:6, eel:8, shellback:12, nautilus:14, grasper:19, angler:22 },
    addsK:0.45, dmgK:0.9, bosses:VEIL_BOSSES, ultras:VEIL_ULTRAS, combos:buildCombos(VEIL_ULTRAS.length), escort:'grasper' },
];
function MP() { return G.mp || MAPS[0]; }
function mapById(id) { for (const m of MAPS) if (m.id === id) return m; return MAPS[0]; }
function bossParts(defs) {                         // the sprite keys of bosses, bodies included (prewarming)
  const o = []; for (const d of defs) for (const k of [d.sprite, d.seg, d.tail]) if (k && o.indexOf(k) < 0) o.push(k); return o;
}
function mapHostiles(M) { const o = M.basics.concat(Object.keys(M.intro).sort((a, b) => M.intro[a][0] - M.intro[b][0])), i = o.indexOf('nautilus'); if (i >= 0) o.splice(i + 1, 0, 'hatch'); return o; }
function mapPrewarm(w) {                           // announceWave: the frames of a hostile are ready before the wave it debuts in
  const M = MP(); if (!M.ix || !Sprites.prewarm) return;
  const o = []; if (w === 1) o.push(M.basics[1]);
  for (const t in M.intro) if (p3IntroWave(t) === w + 1) { o.push(t); if (E_DEF[t].ai === 'brood') o.push('hatch'); }
  if (o.length) Sprites.prewarm(o);
}

// ------------------------------------------------------------------ THE VEIL: hostiles
// ai = how it swims (veilMove). face: the sprite turns with its heading.
Object.assign(THREAT, { drifter:1, needle:0.5, urchin:3.2, manta:1.9, spitter:2.8, eel:2.6, shellback:3.4, nautilus:3.6, hatch:0.3, grasper:9, angler:2.4 });
Object.assign(E_DEF, {
  drifter:  { r:16, hp:24,  spd:62,  dmg:10, xp:1,   coin:0.25, color:'#ff8ad8', mass:1,   ai:'pulse', face:true },
  needle:   { r:10, hp:9,   spd:150, dmg:9,  xp:0.8, coin:0.15, color:'#7fe7ff', mass:0.5, ai:'school', school:[4, 6], face:true },
  urchin:   { r:25, hp:88,  spd:38,  dmg:14, xp:3,   coin:0.64,  color:'#b06bff', mass:4,   spines:true },
  manta:    { r:20, hp:34,  spd:112, dmg:16, xp:2,   coin:0.47,  color:'#4f9dff', mass:1.4, ai:'manta', face:true },
  spitter:  { r:19, hp:42,  spd:66,  dmg:11, xp:3,   coin:0.58,  color:'#b6f03c', mass:2,   ai:'spit' },
  eel:      { r:15, hp:52,  spd:78,  dmg:12, xp:3,   coin:0.64,  color:'#ffd84a', mass:1.3, ai:'eel', face:true },
  shellback:{ r:24, hp:92,  spd:48,  dmg:14, xp:3,   coin:0.58,  color:'#ff9a5a', mass:4,   ai:'shell', face:true },
  nautilus: { r:24, hp:84,  spd:40,  dmg:10, xp:4,   coin:1,  color:'#ff9ec2', mass:3,   ai:'brood' },
  hatch:    { r:9,  hp:8,   spd:116, dmg:5,  xp:0,   coin:0,    color:'#ff9ec2', mass:0.4, face:true },
  grasper:  { r:34, hp:300, spd:34,  dmg:16, xp:8,   coin:1.65,  color:'#ff4f7d', mass:8,   ai:'grasp', elite:true, face:true },
  angler:   { r:20, hp:58,  spd:60,  dmg:14.5, xp:3, coin:0.55,  color:'#ffe9a0', mass:1.8, ai:'lure', face:true },
});
Object.assign(THREAT_INFO, {
  drifter:  ['Drifter',   'surges, then glides — sidestep the surge'],
  needle:   ['Needles',   'a school that turns slowly — cut across its path'],
  urchin:   ['Urchin',    'bursts into spines on death — finish it at range'],
  manta:    ['Manta',     'circles, lights up, sweeps in — leave its curve'],
  spitter:  ['Spitter',   'drops anchor and lobs acid — keep moving'],
  eel:      ['Eel',       'leaves a charged wake — do not cross it'],
  shellback:['Shellback', 'its shell stops most shots — hit it from the side'],
  nautilus: ['Nautilus',  'releases its young — kill it first'],
  grasper:  ['Grasper',   'elite heavy — reels you in with a tendril'],
  angler:   ['Angler',    'only its lure glows — then it lunges'],
});
const VL = {                                       // tuning: s, px, px/s, rad
  pulse:  { T:1.25, on:0.45, hi:2.6, lo:0.34 },
  school: { gap:30, turn:1.4 },
  manta:  { R:250, circle:[1.7, 2.9], wind:0.55, sweep:0.8, sp:470, bend:1.5 },
  spit:   { hold:340, loose:520, first:0.8, cd:3.4, fuse:1.1, r:50, k:0.34, lead:0.35, max:2 },
  eel:    { amp:50, w:2.6, every:0.11, life:1.5, r:12, k:0.9 },
  shell:  { turn:0.95, arc:0.96, k:0.55 },
  brood:  { R:300, cd:4.6, n:2, max:6 },
  grasp:  { r:245, out:305, pull:44, T:2.4, wind:0.55, cd:[2.8, 4], max:2 },
  lure:   { see:225, r:215, wind:0.5, dash:0.42, sp:560, cd:[1.5, 2.6] },
  spines: { n:6, sp:135, life:1.25, k:0.18 },
  gap: 0.72,                                       // half the open side of a Tide Matron's ring
  bodyK: 0.2,                                      // contact with a serpent's body part, of its head's
  segK: 0.45,                                      // a hit on a boss's body part counts this much
};
const angDiff = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const angTo = (cur, want, max) => cur + clamp(angDiff(want - cur), -max, max);
const swim = (e, hd, v) => { e.x += Math.cos(hd) * v; e.y += Math.sin(hd) * v; };
function schoolSize(type) { const s = E_DEF[type].school; return s ? s[0] + ((Math.random() * (s[1] - s[0] + 1)) | 0) : 1; }
function spawnSchool(w, type, n, director) {       // an arrowhead, its point toward the pilot; each fish keeps its place in it
  const p = G.player, an = Math.random() * TAU, R = spawnRange(), c = Math.cos(an), s = Math.sin(an), g = VL.school.gap, pace = rand(0.9, 1.08);
  for (let i = 0; i < n; i++) {
    const e = spawnEnemy(w, type, director), row = (i + 1) >> 1, off = row * g * 0.8 * (i % 2 ? -1 : 1);
    e.spd *= pace / e.spdR; e.spdR = pace;
    e.x = p.x + c * (R + row * g) - s * off; e.y = p.y + s * (R + row * g) + c * off;
    e.hd = an + Math.PI; e.ox = -s * off; e.oy = c * off;
  }
}
// One creature's move. go = its speed factor (0 frozen, slowed, or hurried in from the edge of the Wide view), mt = the time it lives through.
function veilMove(e, p, dt, a, go, mt) {
  if (e.hd == null) { e.hd = a; e.vt = Math.random() * 10; }
  const sp = e.spd * go * dt, d = Math.hypot(p.x - e.x, p.y - e.y), rush = e.inb > 0;
  e.vt += mt;
  switch (e.ai) {
    case 'pulse': {                                // drifter: the heading is set at the start of each surge
      const q = VL.pulse; e.pt = e.pt == null ? Math.random() * q.T : e.pt + mt;
      if (e.pt >= q.T) { e.pt -= q.T; e.hd = a + rand(-0.14, 0.14); }
      swim(e, rush ? a : e.hd, sp * (rush ? 1 : e.pt < q.on ? q.hi : q.lo)); break; }
    case 'school': {
      const want = Math.atan2(p.y + (e.oy || 0) - e.y, p.x + (e.ox || 0) - e.x);
      e.hd = angTo(e.hd, want, VL.school.turn * (d > 380 ? 2.4 : 1) * mt); swim(e, e.hd, sp); break; }
    case 'manta': {
      const q = VL.manta; e.mT = (e.mT || 0) - mt; e.dashState = 'approach';
      if (!e.ms) { e.hd = angTo(e.hd, a, 5 * mt); swim(e, e.hd, sp); if (d < q.R + 40) { e.ms = 1; e.mT = rand(q.circle[0], q.circle[1]); e.dir = Math.random() < 0.5 ? -1 : 1; } }
      else if (e.ms === 1) {
        e.hd = angTo(e.hd, a + e.dir * (Math.PI / 2 - clamp((d - q.R) / 90, -1, 1) * 0.9), 4.5 * mt); swim(e, e.hd, sp * 1.1);
        if (e.mT <= 0 && d < q.R + 110) { e.ms = 2; e.mT = q.wind; }
      } else if (e.ms === 2) { e.hd = angTo(e.hd, a + e.dir * 0.55, 7 * mt); swim(e, e.hd, sp * 0.25); if (e.mT <= 0) { e.ms = 3; e.mT = q.sweep; e.hd = a + e.dir * 0.55; } }
      else { e.dashState = 'dash'; e.hd -= e.dir * q.bend * mt; swim(e, e.hd, q.sp * mt); if (e.mT <= 0) e.ms = 0; }
      break; }
    case 'spit': {
      const q = VL.spit;
      if (!e.anch) { swim(e, a, sp); if (d < q.hold) { e.anch = 1; e.aCD = q.first; } }
      else if (d > q.loose) e.anch = 0;
      else if ((e.aCD -= mt) <= 0) {
        let n = 0; for (const h of G.hazards) if (h.type === 'acid') n++;
        if (n >= q.max) { e.aCD = rand(0.2, 0.7); break; }                     // never a carpet of acid, however many there are
        e.aCD = q.cd * rand(0.9, 1.15);
        const v = p.moving ? p.moveSpeed * q.lead : 0, x = p.x + Math.cos(p.face) * v + rand(-18, 18), y = p.y + Math.sin(p.face) * v + rand(-18, 18);
        G.hazards.push({ type:'acid', vl:1, x, y, sx:e.x, sy:e.y, t:0, life:q.fuse, fuse:q.fuse, radius:q.r, color:e.color, dmg:e.dmg * q.k, src:e });
      }
      break; }
    case 'eel': {
      const q = VL.eel, k = clamp((d - 40) / 120, 0.15, 1), lat = q.amp * q.w * Math.cos(e.vt * q.w) * k * mt, ox = e.x, oy = e.y;
      swim(e, a, sp); e.x -= Math.sin(a) * lat; e.y += Math.cos(a) * lat;
      if (mt > 0) e.hd = angTo(e.hd, Math.atan2(e.y - oy, e.x - ox), 9 * mt);
      veilWake(e, p, dt, mt); break; }
    case 'shell': e.hd = angTo(e.hd, a, VL.shell.turn * mt); swim(e, e.hd, sp); if (e.blk > 0) e.blk -= dt; break;
    case 'brood': {
      const q = VL.brood;
      if (d > q.R) swim(e, a, sp); else swim(e, a + Math.PI / 2, sp * 0.5);
      if (d < 620 && (e.aCD = (e.aCD == null ? 1.6 : e.aCD) - mt) <= 0) { e.aCD = q.cd; veilBrood(e, q.n, q.max); }
      break; }
    case 'grasp': {
      const q = VL.grasp; e.hd = angTo(e.hd, a, 3 * mt); swim(e, a, sp * (e.gs === 2 ? 0.5 : 1)); e.gT = (e.gT == null ? 1 : e.gT) - mt;
      if (!e.gs) { if (e.gT <= 0 && d < q.r && mt > 0) { let n = 0; for (const o of G.enemies) if (o.gs && !o.dead) n++; if (n < q.max) { e.gs = 1; e.gT = q.wind; } } }
      else if (d > q.out || mt <= 0) { e.gs = 0; e.gT = rand(q.cd[0], q.cd[1]); }                     // broken off, or frozen
      else if (e.gs === 1) { if (e.gT <= 0) { e.gs = 2; e.gT = q.T; } }
      else { if (d > e.r + p.r) { const v = q.pull * dt; p.x -= Math.cos(a) * v; p.y -= Math.sin(a) * v; } if (e.gT <= 0) { e.gs = 0; e.gT = rand(q.cd[0], q.cd[1]); } }
      break; }
    case 'lure': {
      const q = VL.lure; e.mT = (e.mT == null ? rand(q.cd[0], q.cd[1]) : e.mT) - mt; e.dashState = 'approach';
      if (e.hitFlash > 0) e.lit = 1.1; else if (e.lit > 0) e.lit -= dt;
      const show = e.ms || e.lit > 0 || d < q.see || e.frozen > 0; e.vis = clamp((e.vis || 0) + (show ? 4 : -1.6) * dt, 0, 1);
      if (!e.ms) { e.hd = angTo(e.hd, a, 3.2 * mt); swim(e, e.hd, sp); if (e.mT <= 0 && d < q.r) { e.ms = 1; e.mT = q.wind; } }
      else if (e.ms === 1) { e.hd = angTo(e.hd, a, 1.6 * mt); if (e.mT <= 0) { e.ms = 2; e.mT = q.dash; } }
      else { e.dashState = 'dash'; swim(e, e.hd, q.sp * mt); if (e.mT <= 0) { e.ms = 0; e.mT = rand(q.cd[0], q.cd[1]); } }
      break; }
    case 'serp': veilSerp(e, p, sp, a, d, mt); break;
  }
  e.x += e.knock.x * KD.knockS; e.y += e.knock.y * KD.knockS;
}
function veilWake(e, p, dt, mt) {                  // an eel's charged wake: a trail that hurts while it glows
  const q = VL.eel, T = e.tr || (e.tr = []), rr = q.r + p.r * 0.6; e.trT = (e.trT || 0) - mt;
  if (e.trT <= 0) { e.trT = q.every; T.push(e.x, e.y, G.time); }
  while (T.length && G.time - T[2] > q.life) T.splice(0, 3);
  for (let i = 0; i < T.length - 6; i += 3) if (dist2(T[i], T[i + 1], p.x, p.y) < rr * rr) { rlHit('contact', e); hurtPlayer(e.dmg * q.k * 1.4 * dt, Math.atan2(T[i + 1] - p.y, T[i] - p.x), true); break; }
}
function veilReset(e) { e.hd = null; e.tr = null; e.ms = 0; e.gs = 0; e.anch = 0; if (e.dashState) e.dashState = 'approach'; }   // moved to another place: its states start over
function veilBrood(e, n, max) {                    // young: no loot, so a mother is no farm
  let alive = 0; for (const o of G.enemies) if (o.mum === e && !o.dead) alive++;
  for (let i = 0; i < n && alive < max && G.enemies.length < aliveCap(G.wave); i++, alive++) {
    const c = spawnEnemy(G.wave, 'hatch'), g = Math.random() * TAU; c.mum = e; c.inb = 0;
    c.x = e.x + Math.cos(g) * e.r; c.y = e.y + Math.sin(g) * e.r;
  }
  ring(e.x, e.y, e.r + 18, e.color);
}
function veilSpines(e) {                           // an urchin's death: spines all round, slow enough to step between, gone before they reach a pilot who fired from afar
  const q = VL.spines, g = Math.random() * TAU;
  for (let i = 0; i < q.n; i++) { const an = g + i / q.n * TAU; G.ebullets.push({ x:e.x + Math.cos(an) * e.r * 0.6, y:e.y + Math.sin(an) * e.r * 0.6, vx:Math.cos(an) * q.sp, vy:Math.sin(an) * q.sp, r:6, dmg:e.dmg * q.k, life:q.life, src:e }); }
}
// dealDamage: what a Veil hostile's body does to a hit → the damage that gets through
function veilArmour(e, dmg) {
  if (e.ai !== 'shell' || e.hd == null) return dmg;
  const from = fxHitAng != null ? fxHitAng : Math.atan2(G.player.y - e.y, G.player.x - e.x);
  if (Math.abs(angDiff(from - e.hd)) > VL.shell.arc) return dmg;
  e.blk = 0.14; return dmg * VL.shell.k;
}

// ------------------------------------------------------------------ THE VEIL: bosses
function veilBossUp(b, d) {                       // spawnBoss: a sector boss of the Veil
  b.sk = d.sprite; b.r = d.r; b.color = d.color; b.ai = d.ai; b.face = !!(d.face || d.seg);
  if (d.spd) b.spd = d.spd * speedMult(b.w);
  if (d.hpK) b.hp = b.maxHp = b.maxHp * d.hpK;
  if (d.seg) veilBody(b, d);
}
function veilUltraUp(e, d) {                       // spawnUltra: a finale of the Veil. It takes its attacks in turn (seq)
  e.w = G.wave; e.ai = d.ai; e.hd = null; e.face = !!(d.face || d.seg);
  e.bp = { key:d.seq[0], seq:d.seq, si:0, def:d, phase:'idle', t:0, teleT:1, cd:BP_FIRST_CD, cdK:1, tier:0, ang:0, dir:1, hitDone:false, spots:null, n:0, i:0 };
  if (d.seg) veilBody(e, d);
}
// Serpents: a head (the boss) and body parts that trail it. A part is an enemy of its own (host = the head): it blocks shots, passes
// VL.segK of a hit on to the head and hurts on contact. One blast that covers several parts counts once.
let segAt = null;                                  // the body part a hit struck: sparks, flash and number show there
function veilBody(h, D) {
  const n = G.enemies.length - 1; let prev = h; const S = [];
  for (let i = 0; i < D.segN; i++) {
    const tail = D.tail && i === D.segN - 1, k = 1 - 0.38 * Math.max(0, (i - D.segN * 0.55) / (D.segN * 0.45));
    const s = { type:h.type, sk:tail ? D.tail : D.seg, host:h, prev, boss:true, ultra:h.ultra, r:Math.round(D.segR * (tail ? 1 : k)), color:h.color, x:h.x, y:h.y, gap:D.gap * (0.6 + 0.4 * k),
      hp:h.hp, maxHp:h.maxHp, dmg:h.dmg * VL.bodyK, spd:0, mass:1e6, xp:0, coin:0, coinV:0, hitFlash:0, knock:{ x:0, y:0 }, frozen:0, hazCD:0, orbCD:0, novaCD:0, hd:0, face:true, w:h.w };
    S.push(s); prev = s;
  }
  G.enemies.splice(n, 0, ...S.slice().reverse());  // under the head, the tail lowest
  h.segs = S;
}
function veilBodyMove(h, p, dt) {                  // after the head: each part follows the one before it
  let hurt = 0, hx = 0, hy = 0;
  for (const s of h.segs) {
    s.hitFlash = Math.max(0, s.hitFlash - dt); s.frozen = h.frozen; s.hp = h.hp; s.maxHp = h.maxHp; s.burnT = 0; s.sunderT = h.sunderT; s.sunderN = h.sunderN;
    s.knock.x = s.knock.y = 0;
    const q = s.prev, dx = q.x - s.x, dy = q.y - s.y, d = Math.hypot(dx, dy) || 1;
    if (d > s.gap) { const k = 1 - s.gap / d; s.x += dx * k; s.y += dy * k; }
    s.hd = Math.atan2(dy, dx);
    const rr = s.r * 0.85 + p.r; if (dist2(s.x, s.y, p.x, p.y) < rr * rr && s.dmg > hurt) { hurt = s.dmg; hx = s.x; hy = s.y; }
  }
  if (hurt) { rlHit('contact', h); hurtPlayer(hurt * dt * 1.4, Math.atan2(hy - p.y, hx - p.x), true); }   // one contact stream for the whole body
}
function veilBodyDown(h, show) { let i = 0; for (const s of h.segs) { s.dead = true; Anim.down(s); if (i++ % 2 === 0 && !show) FX.explosion(s.x, s.y, h.color, 1.2); } }      // show: link by link (stage.js)
function veilSegHit(s, dmg, crit) {                // dealDamage on a body part
  const h = s.host; if (h.dead) return;
  if (fxHitAng == null) { if (h.aoeT === G.time && h.aoeS === DSRC) return; h.aoeT = G.time; h.aoeS = DSRC; }
  segAt = s; dealDamage(h, dmg * VL.segK, 0, 0, crit); segAt = null;
}
function veilSerp(e, p, sp, a, d, mt) {            // the head swims past and wheels round; coil and ram steer it themselves
  const b = e.bp; if (b && b.phase === 'act' && VEIL_ATK[b.key].steers) return;
  sp *= e.spdMul == null ? 1 : e.spdMul;
  let want = a + Math.sin(e.vt * 2.1) * 0.55, turn = 1.9;
  if (b && b.phase === 'tele' && b.key === 'coil') { const g = Math.atan2(e.y - b.cy, e.x - b.cx) + b.dir * 0.7; want = Math.atan2(b.cy + Math.sin(g) * b.R0 - e.y, b.cx + Math.cos(g) * b.R0 - e.x); turn = 5; sp *= 2.4; }
  else if (b && b.phase === 'tele' && b.key === 'ram') { want = b.ang; turn = 5; }
  e.hd = angTo(e.hd, want, turn * mt); swim(e, e.hd, sp);
}
const veilHurt = (e, b, k, cap, kind, ang) => { rlHit(kind, e); hurtPlayer(bossAtkDmg(e.w || G.wave, k, cap) * (e.ultra ? 1.15 : 1), ang); };
// lanes from the boss outward (Coral Tyrant's spines, the Kraken's arms): round i has its angles in veilLanes, a round every P s, out for 0.25 s
const LANE = { star:{ P:1.2, L:620, hw:12 }, slam:{ P:1.25, L:540, hw:32 } };
function veilLanes(b, i) {
  if (b.def.line && b.key === 'star') { const o = []; for (let k = -3; k <= 3; k++) o.push(b.ang + (k + (i % 2) * 0.5) * 0.24); return o; }
  if (b.key === 'star') { const n = 8, o = []; for (let k = 0; k < n; k++) o.push(b.ang + (k + (i % 2) * 0.5) / n * TAU); return o; }
  return i % 2 ? [-0.93, -0.31, 0.31, 0.93].map(x => b.ang + x) : [-0.62, 0, 0.62].map(x => b.ang + x);
}
function veilLaneAct(e, b, p, w) {
  const q = LANE[b.key], i = Math.floor(b.t / q.P), u = b.t - i * q.P;
  if (i >= b.n) return true;
  if (b.i !== i) { b.i = i; b.hitDone = false; }
  if (u < 0.25) {
    if (!b.snd || b.snd !== i + 1) { b.snd = i + 1; G.shake = Math.max(G.shake, b.key === 'slam' ? 9 : 5); bossPatternBeep(b.key === 'slam' ? 75 : 240, 0.2, 'sawtooth', 0.05); }
    const L = (b.L || q.L) * Math.min(1, u / 0.12), dx = p.x - e.x, dy = p.y - e.y;
    if (!b.hitDone) for (const g of veilLanes(b, i)) { const c = Math.cos(g), s = Math.sin(g), al = dx * c + dy * s; if (al > 0 && al < L && Math.abs(-dx * s + dy * c) < q.hw + p.r * 0.7) { b.hitDone = true; veilHurt(e, b, b.key === 'slam' ? 0.5 : 0.3, b.cap || 0.17, 'blast', g + Math.PI); break; } }
  }
  return i === b.n - 1 && u >= 0.25;
}
const VEIL_ATK = {
  rings: {                                         // rings that run outward, each with one gap; the next gap is never far from the last
    begin(e, b, p, a) { b.n = Math.min(4, 2 + b.tier + (e.ultra ? 1 : 0)); b.i = 0; b.ang = a + (Math.random() < 0.5 ? -1 : 1) * rand(0.45, 1.15); },
    act(e, b, p, dt, w) {
      if (b.i < b.n && b.t >= b.i * 0.9) {
        G.hazards.push({ type:'tide', vl:1, x:e.x, y:e.y, t:0, life:3.3, r0:e.r * 0.7, sp:168, gap:b.ang, gw:VL.gap, color:b.def.color, src:e, k:0.32, hit:false });
        b.ang += (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 0.95); b.i++; ring(e.x, e.y, e.r + 24, b.def.color); bossPatternBeep(180 + 40 * b.i, 0.25, 'sine', 0.06);
      }
      return b.i >= b.n && b.t > b.n * 0.9;
    } },
  star: { hold: 0, speed: 0, begin(e, b, p, a) { b.ang = a + rand(-0.08, 0.08); b.n = Math.min(4, 2 + b.tier + (e.ultra ? 1 : 0)); b.i = -1; b.snd = 0; }, act: veilLaneActOf },
  slam: { hold: 0.2, speed: 0, begin(e, b, p, a) { b.ang = a; b.n = 2; b.i = -1; b.snd = 0; }, act: veilLaneActOf },
  coil: { steers: 1, speed: 1,                     // swims half round the pilot, lies still as a C, then discharges inside: the open side is the way out
    begin(e, b, p, a) { const u = e.ultra; b.cx = p.x; b.cy = p.y; b.R0 = u ? 285 : 235; b.R1 = u ? 150 : 112; b.v = u ? 470 : 400; b.T1 = u ? 1.9 : 1.6; b.T = b.T1 + 1.5; b.dir = Math.random() < 0.5 ? -1 : 1; },
    act(e, b, p, dt) {
      const th0 = Math.atan2(e.y - b.cy, e.x - b.cx), R = Math.hypot(e.x - b.cx, e.y - b.cy);
      if (b.t < b.T1) {
        const k = Math.min(1, b.t / (b.T1 * 0.55)), Rw = b.R0 + (b.R1 + b.def.segR * 0.5 - b.R0) * k;
        if (k < 1) { const dx = p.x - b.cx, dy = p.y - b.cy, d = Math.hypot(dx, dy); if (d > 1) { const v = Math.min(d, 70 * dt); b.cx += dx / d * v; b.cy += dy / d * v; } }   // the ring drifts after the pilot, then stays
        const v = b.v * dt, R2 = R + clamp(Rw - R, -v * 0.6, v * 0.6), th = th0 + b.dir * v / Math.max(60, R2);
        const x = b.cx + Math.cos(th) * R2, y = b.cy + Math.sin(th) * R2; e.hd = Math.atan2(y - e.y, x - e.x); e.x = x; e.y = y;
      } else e.hd = angTo(e.hd, Math.atan2(b.cy - e.y, b.cx - e.x) + Math.sin(b.t * 5) * 0.12, 2.6 * dt);   // it lies still and looks in
      if (b.t < b.T) return false;
      FX.explosion(b.cx, b.cy, b.def.color, 2); FX.shockwave(b.cx, b.cy, b.R1, b.def.color); G.shake = Math.max(G.shake, 9); bossPatternBeep(95, 0.35, 'sawtooth', 0.06);
      if (dist2(p.x, p.y, b.cx, b.cy) < (b.R1 + 6) * (b.R1 + 6)) veilHurt(e, b, 0.65, 0.22, 'blast', Math.atan2(b.cy - p.y, b.cx - p.x));
      return true;
    } },
  ram: { steers: 1, hold: 0.25,
    begin(e, b, p, a) { b.ang = a; b.len = clamp(Math.hypot(p.x - e.x, p.y - e.y) + 280, 420, 820); },
    tele(e, b, p, dt) { if (b.t < 0.45) { b.ang = angTo(b.ang, Math.atan2(p.y - e.y, p.x - e.x), 1.6 * dt); } b.x0 = e.x; b.y0 = e.y; },
    act(e, b, p, dt) {
      const v = 780 * dt; e.hd = b.ang; swim(e, b.ang, v);
      const rr = e.r + p.r; if (!b.hitDone && dist2(e.x, e.y, p.x, p.y) < rr * rr) { b.hitDone = true; veilHurt(e, b, 0.7, 0.24, 'charge', b.ang + Math.PI); }
      return b.t >= b.len / 780;
    } },
  sweep: { hold: 0.05, speed: 0, again: 0.9,       // three passes along marked curves
    begin(e, b, p) { b.i = 0; veilCurve(e, b, p); },
    act(e, b, p, dt) {
      const k = Math.min(1, b.t / b.T), q = bez(b, k), q2 = bez(b, Math.min(1, k + 0.02)); e.x = q[0]; e.y = q[1]; if (k < 0.98) e.hd = Math.atan2(q2[1] - q[1], q2[0] - q[0]);
      const rr = e.r * 0.85 + p.r; if (!b.hitDone && dist2(e.x, e.y, p.x, p.y) < rr * rr) { b.hitDone = true; veilHurt(e, b, 0.6, 0.21, 'charge', e.hd + Math.PI); }
      if (k < 1) return false;
      if (++b.i >= 3) return true;
      veilCurve(e, b, p); return 'again';
    } },
  spiral: { hold: 0.3, speed: 0.15,                // rings of shots, each turned a little further: curved arms with open lanes between them
    begin(e, b, p, a) { b.n = 8 + Math.min(2, b.tier); b.ang = a + Math.PI / b.n; b.dir = Math.random() < 0.5 ? -1 : 1; b.i = 0; },
    act(e, b, p, dt, w) {
      while (b.i < 7 && b.t >= b.i * 0.42) {
        const dmg = bossAtkDmg(w, 0.35, 0.17), q = e.r * 0.8; b.i++; b.ang += b.dir * 0.22; if (b.i % 2) bossPatternBeep(330 + 30 * b.i, 0.09, 'triangle', 0.03);
        for (let i = 0; i < b.n; i++) { const g = b.ang + i / b.n * TAU, c = Math.cos(g), s = Math.sin(g); G.ebullets.push({ x:e.x + c * q, y:e.y + s * q, vx:c * 145, vy:s * 145, r:7, dmg, life:4.6, src:e }); }
      }
      if (b.i < 7) return false;
      veilBrood(e, 4, 8); return true;
    } },
  brood: { begin() {}, act(e) { veilBrood(e, 6, 10); bossPatternBeep(520, 0.12, 'triangle', 0.035); return true; } },
  pull: { hold: 0.3, speed: 0.1, begin() {},       // the Kraken drags everything in, then strikes all round itself
    act(e, b, p, dt) {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1, R = 190;
      if (b.t < 2.3) { if (d > e.r + p.r && d < 520) { const f = 105 * (0.6 + 0.4 * (1 - d / 520)) * dt; p.x += dx / d * f; p.y += dy / d * f; } return false; }
      FX.shockwave(e.x, e.y, R, b.def.color); FX.explosion(e.x, e.y, b.def.color, 2.2); G.shake = Math.max(G.shake, 11); bossPatternBeep(60, 0.4, 'sawtooth', 0.07);
      if (d < R + p.r * 0.5) veilHurt(e, b, 0.7, 0.24, 'blast', Math.atan2(dy, dx));
      return true;
    } },
  dark: { hold: 0.1, speed: 0,                     // darkness; it strikes its lights one after the other
    begin(e, b, p) { b.n = 4 + Math.min(2, b.tier); b.i = 0; b.spots = []; const g0 = Math.random() * TAU; for (let i = 0; i < b.n; i++) { const g = g0 + i * 2.4, q = i ? 90 + 28 * i : 0; b.spots.push({ x:p.x + Math.cos(g) * q, y:p.y + Math.sin(g) * q }); } },
    act(e, b, p, dt) {
      const G1 = 0.5, s = b.spots[b.i]; if (!s) return b.t > b.n * G1 + 0.2;
      const k = Math.min(1, dt * 14); e.hd = angTo(e.hd == null ? 0 : e.hd, Math.atan2(s.y - e.y, s.x - e.x), 12 * dt); e.x += (s.x - e.x) * k; e.y += (s.y - e.y) * k;
      if (b.t >= (b.i + 1) * G1) {
        b.i++; FX.explosion(s.x, s.y, b.def.color, 1.4); FX.shockwave(s.x, s.y, 84, b.def.color); G.shake = Math.max(G.shake, 7); bossPatternBeep(110, 0.18, 'sawtooth', 0.05);
        if (dist2(s.x, s.y, p.x, p.y) < 84 * 84) veilHurt(e, b, 0.5, 0.19, 'blast', Math.atan2(s.y - p.y, s.x - p.x));
      }
      return false;
    } },
};
function veilLaneActOf(e, b, p, dt, w) { return veilLaneAct(e, b, p, w); }
function veilCurve(e, b, p) {                      // the next sweep: through the pilot's place, bent to one side, ending beyond it
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, s = (Math.random() < 0.5 ? -1 : 1) * clamp(d * 0.45, 70, 190), L = d + 250;
  b.P = [e.x, e.y, e.x + ux * L / 2 - uy * s, e.y + uy * L / 2 + ux * s, e.x + ux * L - uy * s * 0.1, e.y + uy * L + ux * s * 0.1];
  // the curve's middle passes at half the bend: shift the control point so that it runs through the pilot
  const q = d / L, w1 = 2 * q * (1 - q) || 0.5; b.P[2] = (p.x - (1 - q) * (1 - q) * b.P[0] - q * q * b.P[4]) / w1; b.P[3] = (p.y - (1 - q) * (1 - q) * b.P[1] - q * q * b.P[5]) / w1;
  const mx = (b.P[0] + b.P[4]) / 2, my = (b.P[1] + b.P[5]) / 2; b.P[2] = clamp(b.P[2], mx - 420, mx + 420); b.P[3] = clamp(b.P[3], my - 420, my + 420);
  b.T = clamp(L / 620, 0.55, 1.05); b.hitDone = false;
}
function bez(b, k) { const P = b.P, u = 1 - k; return [u * u * P[0] + 2 * u * k * P[2] + k * k * P[4], u * u * P[1] + 2 * u * k * P[3] + k * k * P[5]]; }
function updateVeilBoss(e, p, dt, a) {
  const b = e.bp, w = e.w || G.wave, L = b.def.line, A = (L ? LINE_ATK : VEIL_ATK)[b.key];
  b.t += dt;
  if (e.face && !e.ai && !L && !(b.phase === 'act' && (b.key === 'sweep' || b.key === 'dark'))) e.hd = e.hd == null ? a : angTo(e.hd, a, 1.8 * dt);
  if (b.phase === 'idle') {
    e.spdMul = 1; b.cd -= dt * wildRush(e);        // it attacks from where its warning can be seen; a pilot who only runs is not left alone
    if (b.cd <= 0 && (L ? e.ln && e.ln.here : dist2(e.x, e.y, p.x, p.y) < 620 * 620 && (inView(e, 0) || b.cd < -3.5))) { b.phase = 'tele'; b.t = 0; b.teleT = b.def.tele || 1; b.hitDone = false; A.begin(e, b, p, a, w); bossPatternBeep(300, 0.18, 'triangle', 0.035); }
    return;
  }
  if (b.phase === 'tele') { e.spdMul = A.hold == null ? 0.35 : A.hold; if (A.tele) A.tele(e, b, p, dt); if (b.t >= b.teleT) { b.phase = 'act'; b.t = 0; } return; }
  e.spdMul = A.speed == null ? 0.35 : A.speed;
  const r = A.act(e, b, p, dt, w);
  if (r === 'again') { b.phase = 'tele'; b.t = 0; b.teleT = A.again; return; }
  if (r) { b.phase = 'idle'; b.t = 0; b.cd = b.def.cd * b.cdK; e.spdMul = 1; if (b.seq) { b.si = (b.si + 1) % b.seq.length; b.key = b.seq[b.si]; } }
}
function veilHazard(hz, p) {                       // updateHazards: rings and acid
  if (hz.type === 'tide') {
    hz.r = hz.r0 + hz.sp * hz.t; if (hz.life <= 0) { hz.done = true; return; }
    if (hz.hit) return;
    const dx = p.x - hz.x, dy = p.y - hz.y;
    if (Math.abs(Math.hypot(dx, dy) - hz.r) < 9 + p.r * 0.5) { if (Math.abs(angDiff(Math.atan2(dy, dx) - hz.gap)) > hz.gw) { hz.hit = true; veilHurt(hz.src, null, hz.k, 0.17, 'blast', Math.atan2(-dy, -dx)); } }
  } else if (hz.life <= 0 && !hz.done) {
    hz.done = true; FX.explosion(hz.x, hz.y, hz.color, 0.9); FX.shockwave(hz.x, hz.y, hz.radius, hz.color);
    const rr = hz.radius + p.r * 0.4; if (dist2(hz.x, hz.y, p.x, p.y) < rr * rr) { rlHit('blast', hz.src); hurtPlayer(Math.min(hz.dmg, p.maxHp * TUNE.blastCap), Math.atan2(hz.y - p.y, hz.x - p.x)); }
  }
}

// ------------------------------------------------------------------ THE VEIL: drawing
function drawVeilHazard(hz, hx, hy) {
  ctx.save(); ctx.lineCap = 'round';
  if (hz.type === 'tide') {
    const r = hz.r || hz.r0, a0 = hz.gap + hz.gw, a1 = hz.gap - hz.gw + TAU, f = clamp(hz.life * 2.5, 0, 1);
    ctx.strokeStyle = hz.color; for (const [lw, al] of [[22, 0.10], [11, 0.22], [4, 0.95]]) { ctx.lineWidth = lw; ctx.globalAlpha = al * f; ctx.beginPath(); ctx.arc(hx, hy, r, a0, a1); ctx.stroke(); }
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.8 * f; ctx.beginPath(); ctx.arc(hx, hy, r, a0, a1); ctx.stroke();
    ctx.restore(); for (const g of [a0, a1]) FX.glow(ctx, hx + Math.cos(g) * r, hy + Math.sin(g) * r, 17, '#ffffff', 0.85 * f);
    return;
  }
  const k = clamp(hz.t / hz.fuse, 0, 1), pulse = 0.5 + 0.5 * Math.sin(hz.t * 26);      // acid: the marked spot, and the blob on its way
  ctx.fillStyle = hz.color; ctx.strokeStyle = hz.color; ctx.globalAlpha = 0.07 + 0.13 * k; ctx.beginPath(); ctx.arc(hx, hy, hz.radius, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.85; ctx.lineWidth = 2; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -hz.t * 50; ctx.beginPath(); ctx.arc(hx, hy, hz.radius, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  ctx.globalAlpha = 0.5 + 0.4 * pulse; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(hx, hy, Math.max(3, hz.radius * (1 - k)), 0, TAU); ctx.stroke(); ctx.restore();
  const ox = hx - hz.x, oy = hy - hz.y, bx = hz.sx + (hz.x - hz.sx) * k + ox, by = hz.sy + (hz.y - hz.sy) * k + oy, up = Math.sin(k * Math.PI);
  FX.glow(ctx, bx, by - up * 46, 15 + 9 * up, hz.color, 0.95); FX.glow(ctx, bx, by - up * 46, 6 + 4 * up, '#ffffff', 0.9);
}
function drawVeilWakes(ox, oy) {                   // eels' charged wakes and graspers' tendrils, under the hostiles
  const p = G.player; let open = false;
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (e.tr && e.tr.length > 5) {
      if (!open) { ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.globalCompositeOperation = 'lighter'; open = true; }
      const T = e.tr, n = T.length; ctx.strokeStyle = e.color;
      for (const [lw, al] of [[15, 0.10], [6, 0.26], [2, 0.8]]) { ctx.lineWidth = lw; ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(T[0] + ox, T[1] + oy); for (let i = 3; i < n; i += 3) { const j = lw < 5 ? (hashNoise(i + e.w * 7, (G.time * 14) | 0) - 0.5) * 9 : 0; ctx.lineTo(T[i] + ox + j, T[i + 1] + oy - j); } ctx.lineTo(e.x + ox, e.y + oy); ctx.stroke(); }
    }
    if (e.gs) {
      if (!open) { ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.globalCompositeOperation = 'lighter'; open = true; }
      const q = VL.grasp, k = e.gs === 1 ? clamp(1 - e.gT / q.wind, 0, 1) : 1, dx = p.x - e.x, dy = p.y - e.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      ctx.strokeStyle = e.color;
      for (const [lw, al] of [[13, 0.14], [6, 0.45], [2, 0.95]]) { ctx.lineWidth = lw * (e.gs === 2 ? 1 : 0.6); ctx.globalAlpha = al * (e.gs === 2 ? 1 : 0.55); ctx.beginPath(); ctx.moveTo(e.x + ox, e.y + oy);
        for (let i = 1; i <= 10; i++) { const u = i / 10 * k, s = Math.sin(u * 9 + G.time * 11) * 9 * Math.sin(Math.PI * u) * (e.gs === 2 ? 0.6 : 1.4); ctx.lineTo(e.x + dx * u + nx * s + ox, e.y + dy * u + ny * s + oy); } ctx.stroke(); }
    }
  }
  if (open) ctx.restore();
}
function hashNoise(i, s) { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }
// a hostile's own light or plate, over its sprite
function drawVeilMark(e, ex, ey) {
  if (e.ai === 'manta' && e.ms >= 2) { const k = e.ms === 3 ? 1 : 0.5 + 0.5 * Math.abs(Math.sin(G.time * 30)); FX.glow(ctx, ex, ey, e.r * 2.1, '#bfe0ff', 0.5 * k); }
  else if (e.ai === 'shell') {
    const g = e.hd, on = e.blk > 0; ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = on ? '#fff2e2' : e.color; ctx.globalAlpha = on ? 0.95 : 0.42; ctx.lineWidth = on ? 4 : 2.5;
    ctx.beginPath(); ctx.arc(ex, ey, e.r * 1.22, g - VL.shell.arc, g + VL.shell.arc); ctx.stroke(); ctx.restore();
  } else if (e.ai === 'lure') {
    const f = e.r * 1.16, x = ex + Math.cos(e.hd || 0) * f, y = ey + Math.sin(e.hd || 0) * f, k = 0.65 + 0.35 * Math.sin(G.time * 5 + (e.vt || 0));
    FX.glow(ctx, x, y, e.r * (e.ms === 1 ? 1.5 : 0.85), e.color, 0.85 * k); FX.glow(ctx, x, y, e.r * 0.34, '#ffffff', 0.95);
    if (e.ms === 1) FX.glow(ctx, ex, ey, e.r * 1.8, '#ff4d5e', 0.4 * Math.abs(Math.sin(G.time * 34)));
  }
}
function drawVeilTelegraph(e, b, ex, ey, ox, oy) {
  const col = b.def.color, tele = b.phase === 'tele', k = tele ? clamp(b.t / b.teleT, 0, 1) : 1, p = G.player;
  FX.glow(ctx, ex, ey, e.r * 2.1, col, 0.16 + (tele ? 0.22 * (0.5 + 0.5 * Math.sin(G.time * 18)) : 0));
  if (b.phase === 'idle') return;
  ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round';
  switch (b.key) {
    case 'rings': if (tele) {                      // the first ring's gap, shown as the open side of a dashed circle
      for (const [r, al] of [[e.r * 1.25 + 26 * k, 0.8], [e.r * 1.25 + 60 * k, 0.35]]) { ctx.globalAlpha = al * (0.35 + 0.65 * k); ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -G.time * 50; ctx.beginPath(); ctx.arc(ex, ey, r, b.ang + VL.gap, b.ang - VL.gap + TAU); ctx.stroke(); }
      ctx.setLineDash([]); const c = Math.cos(b.ang), s = Math.sin(b.ang), r = e.r * 1.25 + 74 * k; ctx.globalAlpha = 0.6 + 0.4 * k; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      for (let j = 0; j < 2; j++) { const q = r + j * 13; ctx.beginPath(); ctx.moveTo(ex + c * q - s * 9 - c * 8, ey + s * q + c * 9 - s * 8); ctx.lineTo(ex + c * q, ey + s * q); ctx.lineTo(ex + c * q + s * 9 - c * 8, ey + s * q - c * 9 - s * 8); ctx.stroke(); }
    } break;
    case 'star': case 'slam': {
      const q0 = LANE[b.key], q = { P:q0.P, L:b.L || q0.L, hw:q0.hw }, i = tele ? 0 : Math.floor(b.t / q.P), u = tele ? 9 : b.t - i * q.P, arm = b.key === 'slam';
      const show = (list, kk) => { for (const g of list) { ctx.save(); ctx.translate(ex, ey); ctx.rotate(g);
        if (arm) { ctx.globalAlpha = 0.10 + 0.12 * kk; ctx.fillRect(0, -q.hw, q.L, q.hw * 2); ctx.globalAlpha = 0.22; ctx.fillRect(0, -q.hw, q.L * kk, q.hw * 2); ctx.globalAlpha = 0.8; ctx.lineWidth = 2; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -G.time * 70; ctx.strokeRect(0, -q.hw, q.L, q.hw * 2); ctx.setLineDash([]); }
        else { ctx.globalAlpha = 0.10 + 0.10 * kk; ctx.lineWidth = q.hw * 2; ctx.beginPath(); ctx.moveTo(e.r, 0); ctx.lineTo(q.L, 0); ctx.stroke(); ctx.globalAlpha = 0.45 + 0.5 * kk; ctx.lineWidth = 1.6 + 1.6 * kk; ctx.beginPath(); ctx.moveTo(e.r, 0); ctx.lineTo(q.L, 0); ctx.stroke(); }
        ctx.restore(); } };
      if (tele) show(veilLanes(b, 0), k);
      else if (u < 0.34) { const L = q.L * Math.min(1, u / 0.12), f = 1 - clamp((u - 0.2) / 0.14, 0, 1);
        for (const g of veilLanes(b, i)) { ctx.save(); ctx.translate(ex, ey); ctx.rotate(g); ctx.globalAlpha = f;
          if (arm) { ctx.fillStyle = '#3a2a5c'; ctx.beginPath(); ctx.moveTo(0, -q.hw * 0.95); ctx.quadraticCurveTo(L * 0.7, -q.hw * 0.7, L, 0); ctx.quadraticCurveTo(L * 0.7, q.hw * 0.7, 0, q.hw * 0.95); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = 'rgba(240,205,196,.8)'; for (let j = 1; j < 9; j++) { const x = L * j / 9; ctx.beginPath(); ctx.arc(x, 0, q.hw * 0.34 * (1 - j / 11), 0, TAU); ctx.fill(); } }
          else { ctx.fillStyle = '#ffd6de'; ctx.beginPath(); ctx.moveTo(e.r * 0.5, -q.hw * 0.8); ctx.lineTo(L, 0); ctx.lineTo(e.r * 0.5, q.hw * 0.8); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke(); }
          ctx.restore(); if (!arm) FX.glow(ctx, ex + Math.cos(g) * L, ey + Math.sin(g) * L, 18, col, 0.9 * f); } }
      if (!tele && u > 0.25 && i + 1 < b.n) show(veilLanes(b, i + 1), clamp((u - 0.25) / (q.P - 0.25), 0, 1));
      break; }
    case 'coil': {
      const cx = b.cx + ox, cy = b.cy + oy, q = tele ? 0 : clamp(b.t / b.T, 0, 1), still = !tele && b.t >= b.T1;
      if (!still) { const R = b.R0 + (b.R1 - b.R0) * (tele ? 0 : Math.min(1, b.t / (b.T1 * 0.55))); ctx.globalAlpha = 0.25 + 0.4 * k; ctx.lineWidth = 2; ctx.setLineDash([12, 10]); ctx.lineDashOffset = -b.dir * G.time * 70; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
      ctx.globalAlpha = 0.05 + 0.22 * q; ctx.beginPath(); ctx.arc(cx, cy, b.R1, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.75; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, b.R1, 0, TAU); ctx.stroke();
      if (!tele) { ctx.globalAlpha = 0.9; ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, b.R1 * (1 - q * 0.96), 0, TAU); ctx.stroke(); }
      if (still && e.segs) {                       // arrows out of the open side
        const T = e.segs[e.segs.length - 1], h = Math.atan2(e.y - b.cy, e.x - b.cx), tl = Math.atan2(T.y - b.cy, T.x - b.cx), gap = (((tl - h) * b.dir) % TAU + TAU) % TAU, g = h + b.dir * gap / 2, c = Math.cos(g), s = Math.sin(g), f = (G.time * 1.6) % 1;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5; for (let i = 0; i < 3; i++) { const r = b.R1 - 34 + (i + f) * 22; ctx.globalAlpha = 0.9 * Math.sin(Math.PI * clamp((i + f) / 3, 0, 1)); ctx.beginPath(); ctx.moveTo(cx + c * (r - 9) - s * 11, cy + s * (r - 9) + c * 11); ctx.lineTo(cx + c * r, cy + s * r); ctx.lineTo(cx + c * (r - 9) + s * 11, cy + s * (r - 9) - c * 11); ctx.stroke(); }
      }
      break; }
    case 'ram': {
      const L = b.len + e.r, hw = e.r * 0.9; if (!tele) { FX.glow(ctx, ex, ey, e.r * 2.2, col, 0.6); break; }
      ctx.translate(ex, ey); ctx.rotate(b.ang); ctx.globalAlpha = 0.12; ctx.fillRect(0, -hw, L, hw * 2); ctx.globalAlpha = 0.26; ctx.fillRect(0, -hw, L * k, hw * 2);
      ctx.globalAlpha = 0.85; ctx.lineWidth = 2; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -G.time * 80; ctx.strokeRect(0, -hw, L, hw * 2); ctx.setLineDash([]);
      ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.5 * k; for (let i = 1; i <= 4; i++) { const x = L * 0.2 * i; ctx.beginPath(); ctx.moveTo(x - 14, -hw * 0.5); ctx.lineTo(x, 0); ctx.lineTo(x - 14, hw * 0.5); ctx.stroke(); }
      break; }
    case 'sweep': {
      const P = b.P, hw = e.r * 0.85; ctx.beginPath(); ctx.moveTo(P[0] + ox, P[1] + oy); ctx.quadraticCurveTo(P[2] + ox, P[3] + oy, P[4] + ox, P[5] + oy); ctx.lineCap = 'butt';
      ctx.globalAlpha = tele ? 0.12 + 0.12 * k : 0.16; ctx.lineWidth = hw * 2; ctx.stroke(); ctx.globalAlpha = tele ? 0.55 + 0.4 * k : 0.4; ctx.lineWidth = 2.5; ctx.setLineDash([14, 9]); ctx.lineDashOffset = -G.time * 110; ctx.stroke(); ctx.setLineDash([]);
      if (tele) { const q = bez(b, 0.92), q2 = bez(b, 1), g = Math.atan2(q2[1] - q[1], q2[0] - q[0]); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(q2[0] + ox - Math.cos(g - 0.6) * 22, q2[1] + oy - Math.sin(g - 0.6) * 22); ctx.lineTo(q2[0] + ox, q2[1] + oy); ctx.lineTo(q2[0] + ox - Math.cos(g + 0.6) * 22, q2[1] + oy - Math.sin(g + 0.6) * 22); ctx.stroke(); }
      break; }
    case 'spiral': if (tele) { ctx.lineWidth = 2.5; ctx.globalAlpha = 0.3 + 0.6 * k; const n = b.n;
      for (let i = 0; i < n; i++) { ctx.beginPath(); for (let j = 0; j <= 14; j++) { const r = e.r + j * 9 * k, g = b.ang + i / n * TAU - b.dir * j * 0.034; ctx.lineTo(ex + Math.cos(g) * r, ey + Math.sin(g) * r); } ctx.stroke(); } } break;
    case 'brood': if (tele) FX.glow(ctx, ex, ey, e.r * (1.6 + k), '#ff7fc8', 0.5 * k); break;
    case 'pull': {
      const R = 190, u = tele ? 0 : clamp(b.t / 2.3, 0, 1); ctx.lineWidth = 2.5; ctx.setLineDash([14, 10]); ctx.lineDashOffset = G.time * 60;
      for (let j = 0; j < 3; j++) { const f = 1 - ((b.t * 1.1 + j / 3) % 1); ctx.globalAlpha = (0.2 + 0.4 * k) * f; ctx.beginPath(); ctx.arc(ex, ey, e.r + (520 - e.r) * f, 0, TAU); ctx.stroke(); } ctx.setLineDash([]);
      ctx.globalAlpha = 0.06 + 0.16 * u; ctx.beginPath(); ctx.arc(ex, ey, R, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.85; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ex, ey, R, 0, TAU); ctx.stroke();
      if (!tele) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ex, ey, Math.max(e.r, R * (1 - u)), 0, TAU); ctx.stroke(); }
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d < 520) { const ux = dx / d, uy = dy / d; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.globalAlpha = 0.4 + 0.5 * k; for (let j = 1; j <= 3; j++) { const q = 26 + j * 22 + ((b.t * 60) % 22), x = p.x + ox + ux * q, y = p.y + oy + uy * q; ctx.beginPath(); ctx.moveTo(x - ux * 9 - uy * 9, y - uy * 9 + ux * 9); ctx.lineTo(x, y); ctx.lineTo(x - ux * 9 + uy * 9, y - uy * 9 - ux * 9); ctx.stroke(); } }
      break; }
    case 'dark': for (let i = tele ? 0 : b.i; i < b.n; i++) { const s = b.spots[i], x = s.x + ox, y = s.y + oy, left = tele ? b.teleT - b.t + (i + 1) * 0.5 : (i + 1) * 0.5 - b.t, f = clamp(1 - left / 1.9, 0.12, 1);
      ctx.globalAlpha = 0.10 + 0.16 * f; ctx.beginPath(); ctx.arc(x, y, 84, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.45 + 0.5 * f; ctx.lineWidth = 2 + 1.5 * f; ctx.beginPath(); ctx.arc(x, y, 84, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, Math.max(4, 84 * clamp(left / 1.6, 0, 1)), 0, TAU); ctx.stroke(); FX.glow(ctx, x, y, 16 + 22 * f, col, 0.35 + 0.5 * f); } break;
  }
  ctx.restore();
}
function veilTick(dt) {                            // update(), on the Veil only
  let on = 0; if (G.bossesAlive > 0) for (const e of G.enemies) if (e.bp && e.bp.key === 'dark' && e.bp.phase !== 'idle' && !e.dead) on = 1;
  G.dark = clamp((G.dark || 0) + (on ? 2.4 : -1.8) * dt, 0, 1);
}
function drawVeilDark(ox, oy) {                    // Deep Lantern: the screen falls dark but for the pilot's own light (screen space, under the HUD)
  const p = G.player, Z = G.zoom || 1, x = W / 2 + (p.x + ox - W / 2) * Z, y = H / 2 + (p.y + oy - H / 2) * Z, R = Math.max(W, H) * 0.62, g = ctx.createRadialGradient(x, y, 70 * Z, x, y, R);
  g.addColorStop(0, 'rgba(1,3,6,0)'); g.addColorStop(0.45, 'rgba(1,3,6,' + (0.52 * G.dark).toFixed(3) + ')'); g.addColorStop(1, 'rgba(1,3,6,' + (0.80 * G.dark).toFixed(3) + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ================================================================== THE BONUS MAP: LAST LINE (release 3.1, docs/phase5-maps.md 5.5)
// A fixed field, like an old arcade game: the ship below, facing up. Squads of every hostile of both maps fly in, take their places in a
// formation that marches from side to side and steps down, and dive. Weapons, loot, waves, bosses and records are the one game's.
// World: (0, 0) is the middle of the field. LN = the field, measured from the screen; e.ln = what a hostile is doing.
const LNQ = {
  W:480, H:620, cell:49, sway:52, step:12, depth:72, march:[22, 50],        // least field, a place in the formation, its march (px, px/s)
  band:0.2, reach:2.2, aim:0.32, fall:165, drift:46,                        // the pilot's strip, all ranges ×, aim assist (rad), loot (px/s)
  enter:300, seek:260, back:150, boss:210,                                  // px/s: entry path, to its place, back to it after a push, a boss
  rate:[1.7, 1.4], hp:[[1, 1], [10, 1], [12, 1.8], [16, 2], [20, 1.6], [25, 1.45], [29, 1.3], [32, 1.2]],   // against the other maps: threat a second at wave 1 / 40; hull of a hostile at these waves, a line between them (1 in a boss wave)
  loot:1.12,                                                                // XP and coins of a hostile: this ÷ rate, so a run pays what it should
  burst:0.55, gap:[0.34, 0.15], crowd:[20, 0.8, 1.4],                       // share of a wave that flies in at its start, s between two squads; so many in the formation shoot and dive at the rates below (fewer, more: ×0.8-1.4)
  bolt:{ every:[1.2, 0.32], sp:[200, 320], k:0.42, aimed:0.4, from:6 },      // falling bolts of the front rank: s between two; from wave 6 this share is aimed
  dive:{ every:[2.2, 0.6], sp:250, turn:2.3 }, touch:0.95, cap:0.2,          // a dive's hit: × the hostile's damage, at most this share of the hull
  breach:{ hull:2, fly:0.5, cap:0.08 },                                     // one that reaches home is gone and costs this much hull × the wave's damage factor (half for those that fly through), at most this share of the hull (an elite: twice)
  bossK:1.45, serpK:2.2, bossD:0.75,                                        // hull of a boss, of a serpent (every shot of the ship goes its way here); damage of their attacks (a strip leaves less room)
};
// type → [least, most of a squad, its rank (0 front, 1 middle, 2 back, -1 = flies through), how it dives]
const LINE_SQUAD = {
  grunt:[5, 8, 0, 'peel'], swarm:[7, 10, -1, 'stream'], tank:[2, 4, 0, 'drop'], dasher:[3, 4, 1, 'dash'], shooter:[3, 4, 2, ''], splitter:[2, 3, 1, 'peel'],
  bomber:[2, 4, 1, 'bomb'], healer:[1, 2, 1, ''], brute:[1, 1, 2, 'drop'], drifter:[5, 7, -1, 'pulse'], needle:[5, 7, -1, 'school'], urchin:[2, 3, 0, 'drop'],
  manta:[2, 3, 1, 'sweep'], spitter:[2, 3, 2, ''], eel:[2, 3, -1, 'snake'], shellback:[2, 4, 0, 'drop'], nautilus:[1, 2, 2, ''], grasper:[1, 1, 2, ''], angler:[2, 3, 1, 'lunge'],
};
const LN = { W:480, V:480, H:900, Z:1, y0:200, y1:400, low:0, dep:72, cols:8, rows:5, slots:[], ox:0, oy:0, dir:1, dn:1, scroll:0, diveT:0, boltT:0, mx:0, br:0, got:0, told:0, wv:0, sqT:0, thud:0, safe:0 };
function lineOn() { return MP().mode === 'line'; }
const lineK = () => clamp((G.wave - 1) / 39, 0, 1.25), lineAt = (r) => r[0] + (r[1] - r[0]) * Math.min(1, lineK());
function lineHull(w) { if (G.bossWave) return 1; const P = LNQ.hp; let i = 1; while (i < P.length - 1 && w > P[i][0]) i++; const a = P[i - 1], b = P[i]; return a[1] + (b[1] - a[1]) * clamp((w - a[0]) / (b[0] - a[0]), 0, 1); }
function lineFit() {                               // the field for this screen; whoever held a place gets one in the new grid
  const q = LNQ, Z = Math.min(1.3, W / q.W, H / q.H), FH = H / Z, V = W / Z, FW = Math.min(V, FH * 1.25), tall = H > W;   // V = what the screen shows: on a wide one the field has edges
  if (LN.slots.length && Math.abs(LN.V - V) < 1 && Math.abs(LN.H - FH) < 1) return;
  const bar = document.querySelector('#hud .hud-top'), br = bar && bar.getBoundingClientRect(), hud = (bar ? Math.min(H * 0.24, TH.id && TH.hudEnd ? TH.hudEnd(br, W, G.rung | 0) : br.bottom) : 90) / Z;
  LN.Z = Z; LN.V = V; LN.W = FW; LN.H = FH; LN.y1 = FH / 2 - (tall ? clamp(FH * 0.145, 80, 170) : clamp(FH * 0.09, 46, 90)); LN.y0 = LN.y1 - clamp(FH * q.band, 120, 190);   // on a phone the ship flies above the thumb
  LN.dep = clamp(FH * 0.085, 46, q.depth); LN.low = LN.y0 - clamp(FH * 0.2, 118, 225) - LN.dep;      // a low screen marches less deep: the back rank stays clear of the bar
  LN.rows = clamp(Math.floor((LN.low + FH / 2 - hud - 24) / q.cell) + 1, 3, 6); LN.cols = clamp(Math.floor((FW - 2 * q.sway - 20) / q.cell), 7, 14);
  const old = LN.slots.filter((e, i, A) => e && !e.dead && A.indexOf(e) === i); LN.slots = new Array(LN.cols * LN.rows).fill(null);
  for (const e of old) linePlace(e);
}
function lineReset() {                             // a run on this map starts
  Object.assign(LN, { slots:[], ox:0, oy:0, dir:1, dn:1, scroll:0, diveT:4, boltT:3, mx:0, br:0, got:0, told:0, wv:0, sqT:0, thud:0, safe:0, to:null }); lineFit(); G.threat = 0;
}
// ---- places
function lineX(i) { return (i % LN.cols - (LN.cols - 1) / 2) * LNQ.cell + LN.ox; }
function lineY(i) { return LN.low - Math.floor(i / LN.cols) * LNQ.cell + LN.oy; }
function linePlace(e) {                            // the free place nearest to the middle of the rank it belongs to; a big one takes two
  const q = LINE_SQUAD[e.type], C = LN.cols, R = LN.rows, big = e.r > 28, r0 = !q || q[2] <= 0 ? 0 : q[2] === 1 ? (R - 1) / 2 : R - 1; let best = -1, bd = 1e9;
  for (let i = 0; i < C * R; i++) {
    const c = i % C; if (LN.slots[i] || (big && (c === C - 1 || LN.slots[i + 1]))) continue;
    const d = Math.abs(Math.floor(i / C) - r0) * 3 + Math.abs(c + (big ? 0.5 : 0) - (C - 1) / 2) * 0.8; if (d < bd) { bd = d; best = i; }
  }
  if (e.ln) e.ln.s = best; if (best < 0) return false;
  LN.slots[best] = e; if (big) LN.slots[best + 1] = e; return true;
}
function lineSpot(e) { const i = e.ln.s, b = e.r > 28 ? LNQ.cell / 2 : 0; return [lineX(i) + b, lineY(i) + Math.sin(G.time * 2.1 + i) * 2.5]; }
function lineLeave(e) { for (let i = 0; i < LN.slots.length; i++) if (LN.slots[i] === e) LN.slots[i] = null; }
// ---- entry paths in shares of the field: x -1…1 from side to side, y 0 = the top … 1 = just above the pilot's strip
const LINE_PATHS = [
  [[-1.2, 0.10], [-0.55, 0.52], [0.15, 0.86], [0.72, 0.62], [0.55, 0.28], [0.1, 0.22]],                          // down across, up on the far side
  [[-0.22, -0.12], [-0.25, 0.42], [-0.6, 0.86], [-0.86, 0.5], [-0.45, 0.25]],                                    // down the middle, out and round
  [[-1.2, 0.82], [-0.4, 0.74], [0.3, 0.55], [0.5, 0.25], [0.05, 0.12], [-0.25, 0.3]],                           // in from the side, low
  [[-0.7, -0.12], [-0.72, 0.5], [-0.2, 0.84], [0.2, 0.55], [-0.1, 0.3]],                                         // down one side, a loop in the middle
];
function linePath(k, m) { const t = -LN.H / 2, h = LN.y0 - t; return LINE_PATHS[k].map(q => [Math.abs(q[0]) > 1 ? Math.sign(q[0]) * m * (LN.V / 2 + 50) : q[0] * m * LN.W / 2, t + q[1] * h]); }
function lineOnPath(P, u) {                        // Catmull-Rom through the points
  const n = P.length - 1, i = clamp(Math.floor(u), 0, n - 1), f = clamp(u - i, 0, 1), a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], o = [];
  for (let k = 0; k < 2; k++) o.push(0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f));
  return o;
}
// ---- the director: the same threat budget as everywhere, spent on whole squads
function lineSpawn(dt) {
  const w = G.wave, q = LNQ, LP = LPk(), cap = Math.min(aliveCap(w), LN.slots.length + 24), t = G.bossWave ? 0.5 : G.waveT / waveDuration(w);
  if (G.bossWave && G.enemies.length >= cap * LP.addsFill * 0.6) return;
  const full = threatRate(w) * sectorRamp(w) * LP.rateK * lineAt(q.rate), first = G.bossWave ? 0 : full * waveDuration(w) * q.burst;
  if (LN.wv !== w) { LN.wv = w; G.threat = Math.min(G.threat || 0, 26) + first; }                   // a wave begins with its formation flying in …
  const rate = full * (G.bossWave ? LP.addsRamp : waveIntensity(w, t) * (1 - q.burst));
  G.threat = Math.min((G.threat || 0) + rate * dt, first + 26 + rate);                              // … the rest follows through the wave
  if ((LN.sqT -= dt) > 0 || G.enemies.length >= cap) return;
  if (!G.nextType) { G.nextType = enemyTypeFor(w); const s = LINE_SQUAD[G.nextType]; G.nextN = s[0] + ((Math.random() * (s[1] - s[0] + 1)) | 0); }
  const cost = (THREAT[G.nextType] || 1) * G.nextN; if (G.threat < cost) return;
  G.threat -= cost; lineSquad(w, G.nextType, G.nextN); G.nextType = null; G.nextN = 0; LN.sqT = lineAt(q.gap);
}
function lineSquad(w, type, n) {
  if (G.bossWave && !LINE_SQUAD[type][3]) type = 'grunt';                       // a boss has the stage: only divers and fly-throughs come
  const q = LINE_SQUAD[type], m = Math.random() < 0.5 ? -1 : 1, P = linePath((Math.random() * LINE_PATHS.length) | 0, m), pace = rand(0.95, 1.06), p = G.player;
  const x0 = clamp(p.x + rand(-70, 70), -LN.W / 2 + 110, LN.W / 2 - 110), side = rand(-0.2, 0.75) * LN.H * 0.35, hk = lineHull(w), lk = LNQ.loot / lineAt(LNQ.rate), S = { x0, m, sx: m * (LN.V / 2 + 40), sy: -LN.H / 2 + Math.max(0, side) };
  for (let i = 0; i < n; i++) {
    const e = spawnEnemy(w, type, true), row = (i + 1) >> 1, off = row * (i % 2 ? -1 : 1);
    e.hp = e.maxHp = e.maxHp * hk; e.xp *= lk; e.coinV *= lk; e.inb = 0; e.spd *= pace / e.spdR; e.spdR = pace; e.ln = { m:'in', s:-1, u:0, wait:i * (e.r * 2 + 14) / LNQ.enter, P, t:0, i, off, row, S };
    if (q[2] < 0 || G.bossWave || !linePlace(e)) lineSend(e, q[3] || 'peel', i * (type === 'swarm' ? 0.15 : 0.32));
    const at = e.ln.m === 'in' ? P[0] : [e.x, e.y]; e.x = at[0]; e.y = at[1];
  }
}
// ---- dives. k = how. Whoever gets below the field is home (lineBreach); one that leaves at a side comes again from the top
function lineSend(e, k, wait) {
  const L = e.ln || (e.ln = { s:-1, i:0, off:0, row:0 }), p = G.player, S = L.S, top = -LN.H / 2 - e.r - 20;
  L.m = 'dive'; L.k = k; L.t = 0; L.wait = wait || 0; L.hit = 0; L.ph = 0; L.hd = null; e.dashState = e.dash || e.ai === 'lure' ? 'approach' : e.dashState; e.ms = 0; e.tr = null;
  if (L.s >= 0 || L.loose) return;                 // from its place in the formation, or from where it was born
  if (k === 'school') {                            // an arrowhead from a corner or a side, straight at where the pilot is now
    const sx = S.sx, sy = S.sy, g = Math.atan2(p.y - sy, p.x - sx), c = Math.cos(g), s = Math.sin(g), gap = VL.school.gap;
    e.x = sx - c * L.row * gap - s * L.off * gap * 0.8; e.y = sy - s * L.row * gap + c * L.off * gap * 0.8; L.hd = g; L.wait = 0;
  } else if (k === 'stream' || k === 'snake') { e.x = S.x0; e.y = top; L.cx = S.x0; L.pa = S.m * Math.PI / 2; if (k === 'snake') L.cx = clamp(S.x0 + L.off * 96, -LN.W / 2 + 90, LN.W / 2 - 90); }
  else { e.x = clamp(S ? S.x0 + L.off * 62 : p.x + rand(-160, 160), -LN.W / 2 + 40, LN.W / 2 - 40); e.y = top - L.row * 26; }
}
function lineAgain(e, L) {                         // it left at a side: back to its place, or one more pass
  if (L.s >= 0) { L.m = 'seek'; e.x = lineX(L.s); e.y = -LN.H / 2 - e.r - 30; e.tr = null; e.ms = 0; if (e.dashState) e.dashState = 'approach'; return; }
  if (L.S) { L.S.sy = -LN.H / 2 - 30; L.S.x0 = clamp(G.player.x + rand(-70, 70), -LN.W / 2 + 110, LN.W / 2 - 110); if (L.i === 0) { L.S.m *= -1; L.S.sx *= -1; } }
  L.loose = 0; lineSend(e, L.k, 1.1 + L.i * (L.k === 'stream' ? 0.15 : 0.3));
}
function lineDive(e, L, p, dt, mt) {
  const a = Math.atan2(p.y - e.y, p.x - e.x), sm = e.spd / Math.max(1, E_DEF[e.type] ? E_DEF[e.type].spd : e.spd), q = LNQ.dive; let v = q.sp * sm;
  switch (L.k) {
    case 'drop': v = 92 * sm; e.hd = Math.PI / 2; e.y += v * mt; e.x += clamp(p.x - e.x, -26, 26) * mt; return;      // a wall that comes down
    case 'stream': L.y = (L.y == null || L.t === 0 ? 0 : L.y) + 215 * sm * mt; e.y = -LN.H / 2 - 30 + L.y; { const ox = e.x; e.x = L.cx + Math.sin(L.y / 105 + L.pa) * Math.min(105, LN.W * 0.2); e.hd = Math.atan2(215 * sm * mt, e.x - ox); } return;
    case 'snake': e.y += 128 * sm * mt; L.cx += clamp(p.x - L.cx, -22, 22) * mt; { const ox = e.x; e.x = L.cx + Math.sin(L.t * 2.5 + L.i) * 84; if (mt > 0) e.hd = Math.atan2(128 * sm * mt, e.x - ox); } veilWake(e, p, dt, mt); return;
    case 'pulse': { const P = VL.pulse, u = (L.t + L.i * 0.21) % P.T; if (L.hd == null || u < mt) L.hd = clamp(a, 0.7, Math.PI - 0.7) + rand(-0.12, 0.12); e.hd = L.hd; swim(e, L.hd, 124 * sm * (u < P.on ? P.hi : P.lo) * mt); return; }
    case 'school': e.hd = L.hd; swim(e, L.hd, 265 * sm * mt); return;
    case 'dash': case 'lunge': {                   // it stops, lights up, and shoots through where the pilot was
      const T = L.k === 'dash' ? 0.6 : 0.55;
      if (L.t < T) { e.hd = a; if (L.k === 'dash') e.dashState = 'telegraph'; else { e.ms = 1; e.vis = 1; } L.hd = a; return; }
      e.dashState = 'dash'; if (L.k === 'lunge') { e.ms = 2; e.vis = 1; } e.hd = L.hd; swim(e, L.hd, 590 * Math.min(1.15, sm) * mt); return; }
    case 'bomb': {                                 // down to the pilot's height, a short fuse, a blast: it is gone without loot
      if (L.fuse > 0) { L.fuse -= mt; if (L.fuse <= 0) { e.dead = true; Anim.down(e); lineLeave(e); } return; }
      L.hd = L.hd == null ? Math.PI / 2 : angTo(L.hd, a, 1.7 * mt); swim(e, L.hd, 185 * sm * mt);
      if (e.y > LN.y0 && (dist2(e.x, e.y, p.x, p.y) < 80 * 80 || e.y > p.y - 12)) { L.fuse = 0.7; G.hazards.push({ type:'fuse', x:e.x, y:e.y, t:0, life:0.7, fuse:0.7, radius:92, color:e.color, dmg:Math.min(e.dmg * 1.4, p.maxHp * 0.24), src:e }); }
      return; }
    case 'sweep': {                                // manta: to one side above the pilot, wings light up, then through in a curve
      const M = VL.manta;
      if (!L.ph) { const x = clamp(p.x + (L.sd = L.sd || (e.x < p.x ? -1 : 1)) * 190, -LN.W / 2 + 30, LN.W / 2 - 30), y = LN.y0 - 120, g = Math.atan2(y - e.y, x - e.x); L.hd = angTo(L.hd == null ? Math.PI / 2 : L.hd, g, 4 * mt); e.hd = L.hd; swim(e, L.hd, 240 * sm * mt); if (dist2(e.x, e.y, x, y) < 46 * 46 || L.t > 4) { L.ph = 1; L.pt = M.wind; e.ms = 2; } return; }
      L.pt -= mt;
      if (L.ph === 1) { e.hd = angTo(e.hd, a - L.sd * 0.5, 8 * mt); if (L.pt <= 0) { L.ph = 2; e.ms = 3; e.dashState = 'dash'; L.hd = a - L.sd * 0.5; } return; }
      L.hd += L.sd * 1.15 * mt; e.hd = L.hd; swim(e, L.hd, M.sp * mt); return; }
    case 'home': v = Math.min(300, e.spd * 1.5); L.hd = L.hd == null ? a : angTo(L.hd, clamp(a, 0.35, Math.PI - 0.35), 1.5 * mt); break;
    default:                                       // peel: a loop out of the formation, as wide at any speed, then down at the pilot
      if (L.hd == null) { const o = e.x < p.x ? -1 : 1; L.hd = -Math.PI / 2 + (Math.abs(e.x + o * 190) > LN.W / 2 + 40 ? -o : o) * 0.75; }   // away from the ship where there is room for the loop
      if (!L.ph && Math.cos(L.hd - a) > 0.88) L.ph = 1;
      if (e.y < LN.y0 - 30 || L.t < 0.9) L.hd = angTo(L.hd, a, q.turn * (L.ph ? 1 : Math.max(1, sm)) * mt);
  }
  e.hd = L.hd; swim(e, L.hd, v * mt);
}
// ---- one hostile's step (update(): in place of the other maps' movement)
function lineMove(e, p, dt, a, mt) {
  const L = e.ln || (lineSend(Object.assign(e, { ln:{ s:-1, i:0, off:0, row:0, loose:1 } }), 'home', 0), e.ln);     // split-offs, hatchlings, escorts
  if (e.vt == null) e.vt = Math.random() * 10; e.vt += mt;
  if (e.ai === 'lure') { if (e.hitFlash > 0) e.lit = 1.1; else if (e.lit > 0) e.lit -= dt; const show = L.m !== 'hold' || e.lit > 0 || e.frozen > 0; e.vis = clamp((e.vis || 0) + (show ? 4 : -1.6) * dt, 0, 1); }
  if (e.blk > 0) e.blk -= dt;
  if (L.wait > 0) { L.wait -= mt; if (L.m === 'in') { e.x = L.P[0][0]; e.y = L.P[0][1]; } else if (L.s < 0) return; }
  else if (L.m === 'in') {
    const c = lineOnPath(L.P, L.u), d = lineOnPath(L.P, L.u + 0.03), len = Math.hypot(d[0] - c[0], d[1] - c[1]) / 0.03 || 1;
    L.u += LNQ.enter * mt / len; const n = lineOnPath(L.P, L.u); if (mt > 0) e.hd = Math.atan2(n[1] - e.y, n[0] - e.x); e.x = n[0]; e.y = n[1];
    if (L.u >= L.P.length - 1) L.m = 'seek';
  } else if (L.m === 'seek' || L.m === 'hold') {
    const q = lineSpot(e), dx = q[0] - e.x, dy = q[1] - e.y, d = Math.hypot(dx, dy), v = Math.min(d, (L.m === 'seek' ? LNQ.seek : LNQ.back) * mt); if (d > 0.01) { e.x += dx / d * v; e.y += dy / d * v; }
    if (L.m === 'seek') { e.hd = d > 30 ? Math.atan2(dy, dx) : Math.PI / 2; if (d < 9) { L.m = 'hold'; e.ms = 0; } } else if (e.ai !== 'shell') e.hd = Math.PI / 2;
    if (L.m === 'hold') lineTrait(e, L, p, dt, mt);
  } else if (L.m === 'off') { e.y -= 430 * mt; e.hd = -Math.PI / 2; if (e.y < -LN.H / 2 - 60) { e.dead = true; lineLeave(e); } }      // it makes way for a boss
  else {
    const t0 = L.t; lineDive(e, L, p, dt, mt); L.t += mt; if (t0 === 0 && L.t === 0) return;
    if (e.y > LN.H / 2 + e.r + 24) { e.dead = true; lineLeave(e); lineBreach(e); return; }
    if ((Math.abs(e.x) > LN.V / 2 + 70 && e.x * Math.cos(e.hd) > 0) || (e.y < -LN.H / 2 - 260 && L.k !== 'school')) lineAgain(e, L);      // outward only: the rear of a school starts beyond the side
  }
  e.x += e.knock.x * KD.knockS * 0.6; e.y += e.knock.y * KD.knockS * 0.6;
}
function lineTrait(e, L, p, dt, mt) {              // what it does from its place
  if (e.type === 'spitter') { if ((e.aCD = (e.aCD == null ? rand(1, 3) : e.aCD) - mt) <= 0) { const q = VL.spit; e.aCD = q.cd * rand(0.95, 1.3); const x = p.x + LN.mx * p.moveSpeed * q.lead + rand(-18, 18), y = clamp(p.y + rand(-20, 20), LN.y0 - 10, LN.y1 + 10);
    G.hazards.push({ type:'acid', vl:1, x, y, sx:e.x, sy:e.y, t:0, life:q.fuse, fuse:q.fuse, radius:q.r, color:e.color, dmg:e.dmg * q.k, src:e }); } }
  else if (e.ai === 'shell') e.hd = Math.PI / 2 + Math.sin(e.vt * 0.9) * 1.5;                                     // its shell turns: wait for the open side
  else if (e.ai === 'brood') { if ((e.aCD = (e.aCD == null ? 2 : e.aCD) - mt) <= 0) { e.aCD = VL.brood.cd; veilBrood(e, VL.brood.n, VL.brood.max); } }
  else if (e.ai === 'grasp') {                     // its tendril reaches down and drags the ship under it
    const q = VL.grasp, d = Math.hypot(p.x - e.x, p.y - e.y); e.gT = (e.gT == null ? 1.5 : e.gT) - mt;
    if (!e.gs) { if (e.gT <= 0 && mt > 0) { let n = 0; for (const o of G.enemies) if (o.gs && !o.dead) n++; if (n < 1) { e.gs = 1; e.gT = q.wind * 1.4; } } }
    else if (mt <= 0 || Math.abs(p.x - e.x) > 330) { e.gs = 0; e.gT = rand(q.cd[0], q.cd[1]); }
    else if (e.gs === 1) { if (e.gT <= 0) { e.gs = 2; e.gT = q.T; } }
    else { p.x += clamp(e.x - p.x, -1, 1) * 78 * dt; p.y -= 34 * dt; if (e.gT <= 0 || d < e.r) { e.gs = 0; e.gT = rand(q.cd[0], q.cd[1]); } }
  }
}
function lineBreach(e) {                           // it got through to the home world: that costs hull, whatever shield or grace after a hit the ship has
  if (G.time < LN.safe) return;                    // … but not right after the ship was saved
  const p = G.player, q = LNQ.breach, s = LINE_SQUAD[e.type], inv = p.invuln, sh = p.shield, k = e.elite ? 2 : 1, n = Math.min(q.hull * e.dmg / (E_DEF[e.type] || E_DEF.grunt).dmg * (s && s[2] < 0 ? q.fly : 1), p.maxHp * q.cap) * k, y = LN.H / 2;
  LN.br = 1; LN.got++; spawnText(clamp(e.x, -LN.V / 2 + 24, LN.V / 2 - 24), Math.max(LN.y1 + 22, y - 100), '−' + Math.max(1, Math.round(n)), '#ff8a7a'); FX.shockwave(e.x, y - 24, 38, '#ff5a4a');
  if (inv > 0) p.invuln = 0; if (sh > 0) p.shield = 0;
  rlHit('breach', e); p.dotFx = 0; hurtPlayer(n, null, true);
  if (p.dotFx > 0 && G.state === 'play') { p.dotFx = 0; if (!(LN.thud > 0)) { LN.thud = 0.16; G.shake = Math.max(G.shake, 4); SFX.hurt(); } }       // heard and felt: the eyes are on the upper field
  if (inv > 0) p.invuln = Math.max(p.invuln || 0, inv); if (sh > 0) p.shield = Math.max(p.shield || 0, sh);
  if (!LN.told && G.state === 'play' && mapRec('line').w < 10) { LN.told = 1; toast(ico('skull', 15) + ' <b>IT GOT THROUGH</b> — each one that reaches home costs hull', 2800, true); }
}
function lineTouch(e, p, a) {                      // a hostile that runs into the ship: one hit a pass
  const L = e.ln; if (!L || L.hit || L.m === 'in') return; L.hit = 1;
  rlHit('contact', e); hurtPlayer(Math.min(e.dmg * LNQ.touch * (e.dashState === 'dash' ? 1.5 : 1), p.maxHp * LNQ.cap), a + Math.PI);
}
// ---- the field's step (update(), before the hostiles): the march, dives and falling bolts, the pilot's strip, loot
function lineTick(p, mv, dt) {
  lineFit(); const q = LNQ, slow = G.slowT > 0 ? 0.4 : 1, S = LN.slots; LN.scroll += 70 * dt; LN.mx = mv.x; LN.br = Math.max(0, LN.br - 2.2 * dt); LN.thud -= dt;
  p.face = -Math.PI / 2; p._lastFace = p.face; p.bank = (p.bank || 0) + (clamp(mv.x, -1, 1) * 0.9 - (p.bank || 0)) * Math.min(1, dt * 9);
  let n = 0; for (let i = 0; i < S.length; i++) { if (S[i] && S[i].dead) S[i] = null; if (S[i]) n++; }
  LN.ox += LN.dir * lineAt(q.march) * (1.7 - 0.9 * Math.min(1, n / (S.length * 0.6))) * dt * slow;                  // the fewer, the faster
  if (Math.abs(LN.ox) > q.sway && LN.ox * LN.dir > 0) { LN.dir *= -1; if (LN.oy + q.step * LN.dn > LN.dep || LN.oy + q.step * LN.dn < 0) LN.dn *= -1; LN.to = LN.oy + q.step * LN.dn; }
  if (LN.to != null) { LN.oy += clamp(LN.to - LN.oy, -40 * dt, 40 * dt); if (Math.abs(LN.to - LN.oy) < 0.5) LN.to = null; }
  if (G.bossWave && G.bossesAlive > 0) return;                                                                      // a boss has the stage
  const crowd = clamp(n / q.crowd[0], q.crowd[1], q.crowd[2]) * slow;
  if ((LN.diveT -= dt * crowd) <= 0) {
    LN.diveT = lineAt(q.dive.every) * rand(0.75, 1.25);
    const can = G.enemies.filter(e => e.ln && e.ln.m === 'hold' && !e.dead && !(e.frozen > 0) && LINE_SQUAD[e.type] && LINE_SQUAD[e.type][3]); if (can.length) {
      const e = can[(Math.random() * can.length) | 0], k = LINE_SQUAD[e.type][3], more = 1 + ((Math.random() * (1 + G.wave / 14)) | 0);
      const mates = can.filter(o => o.type === e.type).sort((x, y) => dist2(x.x, x.y, e.x, e.y) - dist2(y.x, y.y, e.x, e.y)).slice(0, Math.min(3, more)); mates.forEach((o, i) => lineSend(o, k, i * 0.28));
    }
  }
  if ((LN.boltT -= dt * crowd) <= 0) {
    LN.boltT = lineAt(q.bolt.every) * rand(0.6, 1.4);
    const c0 = (Math.random() * LN.cols) | 0; for (let j = 0; j < LN.cols; j++) { const c = (c0 + j) % LN.cols; let e = null; for (let r = 0; r < LN.rows && !e; r++) { const o = S[r * LN.cols + c]; if (o && o.ln.m === 'hold' && !(o.frozen > 0) && o.type !== 'healer') e = o; }
      if (e) { const v = lineAt(q.bolt.sp), g = G.wave >= q.bolt.from && Math.random() < q.bolt.aimed ? clamp(Math.atan2(p.y - e.y, p.x - e.x), LDOWN - 0.55, LDOWN + 0.55) : LDOWN;
        G.ebullets.push({ x:e.x, y:e.y + e.r * 0.7, vx:Math.cos(g) * v, vy:Math.sin(g) * v, r:6, dmg:e.dmg * q.bolt.k, life:7, src:e }); break; } }
  }
}
function linePilot(p) { p.x = clamp(p.x, -LN.W / 2 + p.r + 6, LN.W / 2 - p.r - 6); p.y = clamp(p.y, LN.y0, LN.y1); }
function lineLoot(dt) {                            // loot falls to the pilot's strip and drifts to the ship: nothing is lost
  const p = G.player, y = LN.y1 - 8, f = (g) => { if (g.y < y) g.y = Math.min(y, g.y + LNQ.fall * dt); else g.x += clamp(p.x - g.x, -1, 1) * LNQ.drift * dt; g.x = clamp(g.x, -LN.W / 2 + 12, LN.W / 2 - 12); };
  for (const g of G.gems) f(g); for (const c of G.coins) f(c); if (G.caches) for (const c of G.caches) f(c);
}
function lineBossClear() { for (const e of G.enemies) if (!e.dead && !e.boss && !e.elite && e.ln) { e.ln.m = 'off'; e.ln.wait = 0; } }

// ------------------------------------------------------------------ LAST LINE: bosses
// Every boss of both maps, on a stage at the top of the field. The attacks are the ones the pilot knows, laid out for a ship that moves in
// a strip: { begin, tele, act → true when over, hold / speed (its own pace while it warns / strikes), moves: the attack moves the boss }.
const lineRow = (T, key, o) => Object.assign({}, T.filter(d => d.key === key || d.sprite === key)[0], { line:1 }, o);
const LINE_BOSSES = [                              // three a run (waves 10, 20, 30), four different trios
  lineRow(SECTOR_BOSSES, 'radial', { hint:'walls of shots - fly to the gap', cd:3.6 }), lineRow(VEIL_BOSSES, 'rings', { hint:'rings roll down - fly to the gap', cd:4.2 }), lineRow(SECTOR_BOSSES, 'charge', { hint:'it comes down the red lane - sidestep' }),
  lineRow(VEIL_BOSSES, 'star'), lineRow(SECTOR_BOSSES, 'beam', { hint:'a beam sweeps the red wedge - get out of it', cd:4 }), lineRow(VEIL_BOSSES, 'spiral', { cd:4.4 }),
  lineRow(SECTOR_BOSSES, 'mines', { hint:'mines in a row - up, down or between them', cd:4.2, tele:0.5 }), lineRow(VEIL_BOSSES, 'dark'), lineRow(SECTOR_BOSSES, 'pull', { hint:'it drags you under it, then strikes straight down', cd:4 }),
  lineRow(VEIL_BOSSES, 'sweep', { hint:'three sweeps down and up again' }), lineRow(SECTOR_BOSSES, 'summon', { hint:'calls divers - thin them out', cd:5 }), lineRow(VEIL_BOSSES, 'coil', { key:'volley', hint:'it winds down to you and fires from its body', cd:3.2, tele:0.9 }),
];
const LINE_ULTRAS = [
  lineRow(ULTRA_BOSSES, 'u_overlord', { seq:['summon', 'radial'], cd:2.4 }), lineRow(ULTRA_BOSSES, 'u_warden', { seq:['radial', 'beam'], cd:2.8 }), lineRow(ULTRA_BOSSES, 'u_colossus', { seq:['charge', 'mines'], cd:2.1 }),
  lineRow(ULTRA_BOSSES, 'u_leech', { seq:['drain', 'spiral'], cd:3.6 }), lineRow(VEIL_ULTRAS, 'v_leviathan', { seq:['volley', 'volley', 'summon'], cd:1.9 }), lineRow(VEIL_ULTRAS, 'v_kraken', { seq:['slam', 'pull'] }), lineRow(VEIL_ULTRAS, 'v_queen', { seq:['rings', 'star', 'brood'], cd:3.6 }),
];
const LDOWN = Math.PI / 2, LGAP = 0.17;            // straight down; half a gap (rad)
const lineGap = (g, d) => clamp(g + (Math.random() < 0.5 ? -1 : 1) * rand(d, d * 1.9), LDOWN - 0.3, LDOWN + 0.3);   // the next gap is never far from the last
function lineShot(e, g, sp, r, dmg, q) { const c = Math.cos(g), s = Math.sin(g); G.ebullets.push({ x:e.x + c * q, y:e.y + s * q, vx:c * sp, vy:s * sp, r, dmg, life:LN.H * 1.3 / sp, src:e }); }
const lineLean = (e, s, p) => LDOWN - clamp((p.x - s.x) / (e.ultra ? 640 : 1400), e.ultra ? -0.42 : -0.12, e.ultra ? 0.42 : 0.12);      // a serpent's body fires down, leaning to the ship
function lineStage(e) { return Math.max(-LN.H / 2 + e.r + 74, LN.low - 125); }
const LINE_ATK = {
  radial: { hold:0.2, speed:0.3, begin(e, b) { b.n = Math.min(4, 2 + b.tier + (e.ultra ? 1 : 0)); b.i = 0; b.gw = e.ultra ? 0.135 : LGAP; b.ang = lineGap(LDOWN, 0.1); },
    act(e, b, p, dt, w) {
      if (b.i < b.n && b.t >= b.i * 0.8) { const dmg = bossAtkDmg(w, 0.25, 0.17); for (let i = 0; i < 28; i++) { const g = 0.55 + (Math.PI - 1.1) * i / 27; if (Math.abs(g - b.ang) > b.gw) lineShot(e, g, 195, 7, dmg, e.r * 0.6); }
        G.shake = Math.max(G.shake, 4); bossPatternBeep(200 + 25 * b.i, 0.16, 'sawtooth', 0.04); b.i++; b.ang = lineGap(b.ang, 0.13); }
      return b.i >= b.n && b.t > b.n * 0.8;
    } },
  rings: { hold:0.2, speed:0.3, begin(e, b) { b.n = Math.min(4, 3 + b.tier); b.i = 0; b.gw = LGAP; b.ang = lineGap(LDOWN, 0.1); },
    act(e, b) {
      if (b.i < b.n && b.t >= b.i * 0.85) { G.hazards.push({ type:'tide', vl:1, x:e.x, y:e.y, t:0, life:LN.H / 190, r0:e.r * 0.7, sp:190, gap:b.ang, gw:LGAP, color:b.def.color, src:e, k:0.42, hit:false }); ring(e.x, e.y, e.r + 24, b.def.color); bossPatternBeep(180 + 40 * b.i, 0.25, 'sine', 0.06); b.i++; b.ang = lineGap(b.ang, 0.12); }
      return b.i >= b.n && b.t > b.n * 0.85;
    } },
  charge: { hold:0, moves:1, begin(e, b, p, a) { b.ang = a; b.hitDone = false; }, tele(e, b, p, dt) { if (b.t < 0.4) b.ang = angTo(b.ang, Math.atan2(p.y - e.y, p.x - e.x), 1.2 * dt); },
    act(e, b, p, dt) {
      swim(e, b.ang, 880 * dt); const rr = e.r + p.r; if (!b.hitDone && dist2(e.x, e.y, p.x, p.y) < rr * rr) { b.hitDone = true; veilHurt(e, b, 0.62, 0.24, 'charge', b.ang + Math.PI); }
      if (e.y < LN.H / 2 + e.r + 20) return false; e.y = -LN.H / 2 - e.r - 40; e.x = clamp(e.x, -LN.W / 3, LN.W / 3); if (e.ln) e.ln.here = 0; return true;
    } },
  beam: { hold:0, speed:0, begin(e, b, p, a) { b.dir = Math.random() < 0.5 ? -1 : 1; b.sw = 0.36; b.T = 1.5; b.ang = a - b.dir * b.sw * 0.5; b.hitDone = false; },
    act(e, b, p) {
      const g = b.ang + b.dir * b.sw * b.t / b.T, c = Math.cos(g), s = Math.sin(g), dx = p.x - e.x, dy = p.y - e.y;
      if (!b.hitDone && dx * c + dy * s > 0 && Math.abs(-dx * s + dy * c) < 14 + p.r) { b.hitDone = true; veilHurt(e, b, 0.42, 0.2, 'beam', g + Math.PI); }
      return b.t >= b.T;
    } },
  mines: { hold:0.4, speed:0.6, begin(e, b) { b.n = Math.min(3, 2 + b.tier); b.i = 0; },
    act(e, b, p, dt, w) {
      if (b.i < b.n && b.t >= b.i * 1.15) { b.i++; const dmg = bossAtkDmg(w, 0.55, 0.2); for (let i = -2; i <= 2; i++) G.hazards.push({ type:'bmine', x:p.x + i * 150, y:clamp(p.y, LN.y0 + 10, LN.y1 - 10), t:0, life:BP_MINE_FUSE, fuse:BP_MINE_FUSE, radius:BP_MINE_R, color:b.def.color, dmg, src:e, snd:!i }); bossPatternBeep(380, 0.1, 'square', 0.03); }
      return b.i >= b.n;
    } },
  pull: { hold:0, speed:0, begin(e, b) { b.T = 2; b.hw = 58; },
    act(e, b, p, dt) {
      if (b.t < b.T) { p.x += clamp(e.x - p.x, -1, 1) * 130 * dt; return false; }
      FX.explosion(e.x, LN.y1, b.def.color, 1.8); G.beams.push({ x1:e.x, y1:e.y + e.r * 0.6, x2:e.x, y2:LN.H / 2 + 20, life:0.3, color:b.def.color, w:22 }); G.shake = Math.max(G.shake, 10); bossPatternBeep(60, 0.4, 'sawtooth', 0.07);
      if (Math.abs(p.x - e.x) < b.hw + p.r * 0.5) veilHurt(e, b, 0.65, 0.24, 'blast', -LDOWN); return true;
    } },
  sweep: { hold:0.05, speed:0, moves:1, again:0.9, begin(e, b, p) { b.i = 0; lineCurve(e, b, p); },
    act(e, b, p) {
      const k = Math.min(1, b.t / b.T), q = bez(b, k), q2 = bez(b, Math.min(1, k + 0.02)); e.x = q[0]; e.y = q[1]; if (k < 0.98) e.hd = Math.atan2(q2[1] - q[1], q2[0] - q[0]);
      const rr = e.r * 0.8 + p.r; if (!b.hitDone && dist2(e.x, e.y, p.x, p.y) < rr * rr) { b.hitDone = true; veilHurt(e, b, 0.55, 0.2, 'charge', e.hd + Math.PI); }
      if (k < 1) return false; if (++b.i >= 3) return true; lineCurve(e, b, p); return 'again';
    } },
  summon: { hold:0.3, speed:0.5, begin(e, b, p, a, w) { const n = Math.min(7, 4 + b.tier + (e.ultra ? 2 : 0)); b.spots = []; for (let i = 0; i < n; i++) b.spots.push({ dx:(i - (n - 1) / 2) * 50, dy:e.r + 34 }); },
    act(e, b, p, dt, w) {
      const T = [['grunt', 'peel'], ['dasher', 'dash'], ['drifter', 'pulse'], ['needle', 'peel'], ['manta', 'sweep']][(Math.random() * 5) | 0];
      b.spots.forEach((s, i) => { if (G.enemies.length >= aliveCap(w)) return; const c = spawnEnemy(w, T[0]); c.inb = 0; c.x = clamp(e.x + s.dx, -LN.W / 2 + 20, LN.W / 2 - 20); c.y = e.y + s.dy; c.ln = { s:-1, i, off:0, row:0, loose:1 }; lineSend(c, T[1], i * 0.22); ring(c.x, c.y, 34, b.def.color); });
      bossPatternBeep(520, 0.12, 'triangle', 0.035); return true;
    } },
  drain: { hold:0.3, speed:0.4, begin() {},
    act(e, b, p, dt, w) {                          // heals at most half of what it lost since the last time, and less each time
      e.drainN = (e.drainN || 0) + 1; const lost = Math.max(0, (e.drainHp != null ? e.drainHp : e.hp) - e.hp); e.hp = Math.min(e.maxHp, e.hp + Math.min(e.maxHp * 0.03 * Math.max(0.25, 1 - e.drainN / 20), lost * 0.3)); e.drainHp = e.hp; ring(e.x, e.y, e.r + 20, '#34e07a'); FX.heal(e.x, e.y);
      const a = Math.atan2(p.y - e.y, p.x - e.x), dmg = bossAtkDmg(w, 0.24, 0.13); for (let i = -1; i <= 1; i++) lineShot(e, a + i * 0.2, 230, 8, dmg, e.r * 0.5); bossPatternBeep(260, 0.16, 'sawtooth', 0.04); return true;
    } },
  star: { hold:0, speed:0, begin(e, b) { b.n = Math.min(4, 2 + b.tier); b.cap = 0.13; b.i = -1; b.snd = 0; b.L = LN.H * 1.1; b.ang = LDOWN + rand(-0.05, 0.05); }, act: veilLaneActOf },
  slam: { hold:0, speed:0, begin(e, b, p, a) { b.ang = a; b.n = 3; b.cap = 0; b.i = -1; b.snd = 0; b.L = LN.H * 1.1; }, act: veilLaneActOf },
  spiral: { hold:0.2, speed:0.15, begin(e, b) { b.dir = Math.random() < 0.5 ? -1 : 1; b.ang = rand(0, 0.24); b.i = 0; b.n = e.ultra ? 7 : 9; },
    act(e, b, p, dt, w) {
      while (b.i < b.n && b.t >= b.i * 0.42) { const dmg = bossAtkDmg(w, 0.26, 0.13); b.i++; b.ang += b.dir * 0.055; for (let j = 0; j < 11; j++) { const g = 0.36 + (b.ang + j * 0.24 + 24) % 2.64; if (g > 0.5 && g < Math.PI - 0.5) lineShot(e, g, 165, 7, dmg, e.r * 0.7); } if (b.i % 2) bossPatternBeep(330 + 30 * b.i, 0.09, 'triangle', 0.03); }
      if (b.i < b.n) return false; if (!e.ultra) veilBrood(e, 4, 8); return true;
    } },
  brood: VEIL_ATK.brood,
  dark: { hold:0.1, speed:0, moves:1, begin(e, b, p) { VEIL_ATK.dark.begin(e, b, p); for (const s of b.spots) { s.x = clamp(p.x + (s.x - p.x) * 1.15, -LN.W / 2 + 40, LN.W / 2 - 40); s.y = clamp(p.y + (s.y - p.y) * 0.35, LN.y0, LN.y1); } }, act: VEIL_ATK.dark.act },
  volley: { speed:1, hold:1, begin(e, b) { const n = e.ultra ? 7 : 5, S = e.segs || []; b.spots = []; for (let i = 0; i < n; i++) { const s = S[Math.floor((i + 0.5) / n * S.length)]; if (s) b.spots.push(s); } },
    act(e, b, p, dt, w) { const dmg = bossAtkDmg(w, 0.3, 0.17); for (const s of b.spots) lineShot({ x:s.x, y:s.y, w:e.w, type:e.type, ultra:e.ultra, boss:true, sk:e.sk }, lineLean(e, s, p), 215, 7, dmg, s.r * 0.6); bossPatternBeep(240, 0.18, 'sawtooth', 0.04); return true; } },
};
const lineMoves = (e) => !!(e.bp && e.bp.phase === 'act' && LINE_ATK[e.bp.key] && LINE_ATK[e.bp.key].moves);      // an attack that moves the boss hits by its own strike, not by its body as well
function lineCurve(e, b, p) {                      // down through the pilot's place and up again to the other side
  const x4 = (e.x > 0 ? -1 : 1) * rand(60, LN.W / 2 - 70), y4 = lineStage(e), x0 = e.x, y0 = e.y; b.P = [x0, y0, 2 * p.x - (x0 + x4) / 2, 2 * p.y - (y0 + y4) / 2, x4, y4]; b.T = clamp((p.y - y0) * 2 / 760, 0.9, 1.9); b.hitDone = false;
}
function lineBossUp(e, d) { e.maxHp = Math.round(e.maxHp * (d.seg ? LNQ.serpK : LNQ.bossK)); e.hp = e.maxHp; }
function lineBossStart(e) {
  let n = 0; for (const o of G.enemies) if (o.boss && !o.host && o !== e && !o.dead) n++;
  const L = e.ln = { m:'stage', s:-1, t:rand(0, 6), here:0, k:n }; e.x = n ? 90 : 0; e.y = -LN.H / 2 - e.r - 50; e.inb = 0; if (e.segs) L.sd = Math.random() < 0.5 ? -1 : 1; return L;
}
function lineBossMove(e, p, dt, mt) {              // the stage: from side to side at the top; a twin finale shares it
  const b = e.bp, L = e.ln || lineBossStart(e);
  if (e.segs) { lineCrawl(e, L, mt); return; }
  L.t += mt; if (lineMoves(e)) return;
  const twin = G.bossesAlive > 1, hx = Math.sin(L.t * 0.55) * (LN.W / 2 - e.r - 44) * (twin ? 0.42 : 0.8) + (twin ? (L.k ? 1 : -1) * LN.W * 0.24 : 0), hy = lineStage(e) + Math.sin(L.t * 1.3) * 9;
  const dx = hx - e.x, dy = hy - e.y, d = Math.hypot(dx, dy), v = Math.min(d, LNQ.boss * (e.spdMul == null ? 1 : e.spdMul) * mt); if (d > 0.01) { e.x += dx / d * v; e.y += dy / d * v; }
  if (Math.abs(dy) < 40) L.here = 1; if (e.face && !(b && b.phase === 'act' && b.key === 'dark')) e.hd = angTo(e.hd == null ? LDOWN : e.hd, Math.atan2(p.y - e.y, p.x - e.x), 3 * mt);
}
function lineCrawl(e, L, mt) {                     // a serpent winds down the field row by row, looks into the pilot's strip and swims up again
  const X = LN.W / 2 - e.r - 14, y0 = lineStage(e) - 30, y1 = LN.y0 + (LN.y1 - LN.y0) * 0.22, R = Math.max(3, Math.round((y1 - y0) / 92)), up = L.r > R; if (L.r == null) L.r = 0;
  const tx = L.sd * X, ty = up ? y0 : y0 + (y1 - y0) * L.r / R; L.here = 1;
  if (dist2(e.x, e.y, tx, ty) < 44 * 44) { if (up) { L.r = 0; L.sd *= -1; } else if (++L.r <= R) L.sd *= -1; }
  e.hd = angTo(e.hd == null ? 0 : e.hd, Math.atan2(ty - e.y, tx - e.x), 4.4 * mt); swim(e, e.hd, (e.ultra ? 225 : 195) * (up ? 1.4 : 1) * mt);
}
// ------------------------------------------------------------------ LAST LINE: drawing
function drawLineTelegraph(e, b, ex, ey, ox, oy) {
  const col = b.def.color, tele = b.phase === 'tele', k = tele ? clamp(b.t / b.teleT, 0, 1) : 1;
  if (b.phase === 'idle' || b.key === 'star' || b.key === 'slam' || b.key === 'sweep' || b.key === 'dark' || b.key === 'brood') { drawVeilTelegraph(e, b, ex, ey, ox, oy); return; }
  FX.glow(ctx, ex, ey, e.r * 2.1, col, 0.16 + (tele ? 0.22 * (0.5 + 0.5 * Math.sin(G.time * 18)) : 0));
  ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round';
  const lane = (x, w2, y0, y1, f) => { ctx.globalAlpha = 0.12; ctx.fillRect(x - w2, y0, w2 * 2, y1 - y0); ctx.globalAlpha = 0.26; ctx.fillRect(x - w2, y0, w2 * 2, (y1 - y0) * f); ctx.globalAlpha = 0.85; ctx.lineWidth = 2; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -G.time * 80; ctx.strokeRect(x - w2, y0, w2 * 2, y1 - y0); ctx.setLineDash([]); };
  switch (b.key) {
    case 'radial': case 'rings': if (tele || b.i < b.n) {                   // where the next gap is: arrows run down through it
      const c = Math.cos(b.ang), s = Math.sin(b.ang), f = tele ? k : 1, L = LN.H; ctx.globalAlpha = 0.10 + 0.10 * f; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.arc(ex, ey, L, b.ang - b.gw, b.ang + b.gw); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.35 + 0.45 * f; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ex, ey, e.r * 1.35, b.ang + b.gw * 2.4, b.ang - b.gw * 2.4 + TAU); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      for (let j = 0; j < 4; j++) { const q = e.r * 1.5 + ((G.time * 170 + j * 60) % 240), al = Math.sin(Math.PI * clamp((q - e.r * 1.5) / 240, 0, 1)); ctx.globalAlpha = 0.85 * al * f; ctx.beginPath(); ctx.moveTo(ex + c * q - s * 11 - c * 9, ey + s * q + c * 11 - s * 9); ctx.lineTo(ex + c * q, ey + s * q); ctx.lineTo(ex + c * q + s * 11 - c * 9, ey + s * q - c * 11 - s * 9); ctx.stroke(); }
    } break;
    case 'charge': if (tele) { const L = (LN.H / 2 + 40 - e.y) / Math.max(0.3, Math.sin(b.ang)), hw = e.r * 0.85; ctx.translate(ex, ey); ctx.rotate(b.ang - LDOWN); lane(0, hw, 0, L, k); ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.5 * k; for (let i = 1; i <= 4; i++) { const y = L * 0.2 * i; ctx.beginPath(); ctx.moveTo(-hw * 0.5, y - 14); ctx.lineTo(0, y); ctx.lineTo(hw * 0.5, y - 14); ctx.stroke(); } } else FX.glow(ctx, ex, ey, e.r * 2, col, 0.5); break;
    case 'beam': { const a0 = b.ang, a1 = b.ang + b.dir * b.sw, L = LN.H * 1.2, lo = Math.min(a0, a1), hi = Math.max(a0, a1); ctx.globalAlpha = tele ? 0.10 + 0.14 * k : 0.10; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.arc(ex, ey, L, lo, hi); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.5 + 0.4 * k; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); for (const g of [lo, hi]) { ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(g) * L, ey + Math.sin(g) * L); ctx.stroke(); } ctx.setLineDash([]);
      if (!tele) { const g = a0 + b.dir * b.sw * clamp(b.t / b.T, 0, 1), c = Math.cos(g), s = Math.sin(g); ctx.globalAlpha = 1; FX.drawBeam(ctx, ex + c * e.r * 0.7, ey + s * e.r * 0.7, ex + c * L, ey + s * L, col, 0.95, 8); } break; }
    case 'pull': { const y1 = LN.H / 2 + oy, f = tele ? k * 0.3 : 0.3 + 0.7 * clamp(b.t / b.T, 0, 1), P = G.player, px = P.x + ox, py = P.y + oy, d = P.x < e.x ? 1 : -1; lane(ex, b.hw, ey + e.r * 0.5, y1, f); ctx.lineWidth = 3;
      for (let j = 1; j <= 3; j++) { const x = px + d * (22 + j * 20 + ((G.time * 60) % 20)); ctx.globalAlpha = 0.4 + 0.5 * k; ctx.beginPath(); ctx.moveTo(x - d * 9, py - 9); ctx.lineTo(x, py); ctx.lineTo(x - d * 9, py + 9); ctx.stroke(); } break; }
    case 'summon': if (tele) for (const s of b.spots) { const x = clamp(e.x + s.dx, -LN.W / 2 + 20, LN.W / 2 - 20) + ox, y = ey + s.dy; ctx.globalAlpha = 0.25 + 0.5 * k; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 26 * (1.4 - 0.6 * k), 0, TAU); ctx.stroke(); FX.glow(ctx, x, y, 20 + 12 * k, col, 0.5 * k); } break;
    case 'volley': if (tele) for (const s of b.spots) { FX.glow(ctx, s.x + ox, s.y + oy, s.r * (1.3 + k), '#ffffff', 0.7 * k); ctx.globalAlpha = 0.25 * k; ctx.lineWidth = 1.5; const g = lineLean(e, s, G.player), d = (LN.H / 2 - s.y) / Math.sin(g); ctx.beginPath(); ctx.moveTo(s.x + ox, s.y + oy); ctx.lineTo(s.x + Math.cos(g) * d + ox, LN.H / 2 + oy); ctx.stroke(); } break;
    default: if (tele) FX.glow(ctx, ex, ey, e.r * (1.5 + k), col, 0.5 * k);              // mines, drain, spiral
  }
  ctx.restore();
}
let linePlanetC = null;                            // the home world's edge at the bottom of the screen, painted once per size and sector
function drawLineField(ox, oy) {                   // world layer, under everything
  if (LN.V > LN.W + 30) for (const s of [-1, 1]) {   // a wide screen: the field's two edges
    const x = s * LN.W / 2 + ox, w = (LN.V - LN.W) / 2 + 40, y = -LN.H / 2 + oy, g = ctx.createLinearGradient(x, 0, x + s * w, 0); g.addColorStop(0, 'rgba(3,6,14,.30)'); g.addColorStop(1, 'rgba(3,6,14,.72)');
    ctx.fillStyle = g; ctx.fillRect(Math.min(x, x + s * w), y - 40, w, LN.H + 80); ctx.globalAlpha = 0.35; ctx.fillStyle = MP().accent; ctx.fillRect(x - 1, y - 40, 2, LN.H + 80); ctx.globalAlpha = 1; }
  const p = G.player, sec = (G.sector || 0) % 6, w = Math.ceil(W), h = Math.ceil(Math.min(H * 0.17, 150)), id = w + 'x' + h + ':' + sec + TH.id;
  if (!linePlanetC || linePlanetC.id !== id) {
    const d = Math.min(2, window.devicePixelRatio || 1), c = document.createElement('canvas'), x = c.getContext('2d'), R = w * 1.35, cy = h * 0.42 + R; c.width = Math.ceil(w * d); c.height = Math.ceil(h * d); x.scale(d, d); c.id = id; linePlanetC = c;
    if (TH.id) TH.home(x, w, h, cy, R, sec); else {
    const A = ['#5fb6ff', '#7ae0c0', '#ffb36b', '#c79bff', '#ff8f7a', '#8fd0ff'][sec], hx = (al) => A + ('0' + Math.round(al * 255).toString(16)).slice(-2), g = x.createRadialGradient(w / 2, cy, R - 4, w / 2, cy, R + h * 0.42);
    g.addColorStop(0, hx(0.62)); g.addColorStop(0.25, hx(0.22)); g.addColorStop(1, hx(0)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const b = x.createLinearGradient(0, h * 0.42, 0, h); b.addColorStop(0, '#27405f'); b.addColorStop(0.35, '#13233a'); b.addColorStop(1, '#060b15'); x.save(); x.beginPath(); x.arc(w / 2, cy, R, 0, TAU); x.clip(); x.fillStyle = b; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const a = hashNoise(i, 3), q = hashNoise(i, 7), y = h * (0.5 + 0.5 * q); x.globalAlpha = 0.10 + 0.14 * hashNoise(i, 11); x.fillStyle = i % 3 ? '#5f88b8' : A; x.beginPath(); x.ellipse(a * w, y, 16 + 70 * hashNoise(i, 13), 1.5 + 5 * q, 0, 0, TAU); x.fill(); }
    for (let i = 0; i < 60; i++) { x.globalAlpha = 0.25 + 0.55 * hashNoise(i, 17); x.fillStyle = '#ffd9a0'; const q = hashNoise(i, 19); x.fillRect(hashNoise(i >> 2, 23) * w + (hashNoise(i, 29) - 0.5) * 60, h * (0.55 + 0.45 * q), 1.3, 1.3); } x.restore();
    x.globalAlpha = 0.95; x.strokeStyle = '#e8f6ff'; x.lineWidth = 1.4; x.beginPath(); x.arc(w / 2, cy, R, -2.4, -0.75); x.stroke();
    }
  }
  const Z = G.zoom || 1, k = 1 / Z; ctx.save(); ctx.translate(ox, LN.H / 2 + oy); ctx.scale(k, k); ctx.drawImage(linePlanetC, -w / 2, -h, w, h);
  if (LN.br > 0.02) { const y = -h * 1.25, g = ctx.createLinearGradient(0, 0, 0, y); g.addColorStop(0, 'rgba(255,64,58,.75)'); g.addColorStop(0.5, 'rgba(255,64,58,.32)'); g.addColorStop(1, 'rgba(255,64,58,0)'); ctx.globalAlpha = LN.br; ctx.fillStyle = g; ctx.fillRect(-w / 2, y, w, -y); }   // one got through
  ctx.restore();
  const near = clamp(1 - Math.abs(p.y - LN.y0) / 60, 0, 1); if (near > 0.02) { ctx.save(); ctx.strokeStyle = MP().accent; ctx.globalAlpha = 0.45 * near; ctx.lineWidth = 2; ctx.setLineDash([16, 12]); ctx.lineDashOffset = -G.time * 26; ctx.beginPath(); ctx.moveTo(-LN.W / 2 + ox, LN.y0 - p.r + oy); ctx.lineTo(LN.W / 2 + ox, LN.y0 - p.r + oy); ctx.stroke(); ctx.restore(); }
}

// ------------------------------------------------------------------ LAST LINE: its row in the map table
const LINE_OPEN_WAVE = 10;                         // the bonus map opens with the Veil's first sector boss
const LINE_NAMES = ['High Orbit', 'Picket Line', 'The Gauntlet', 'Last Line', 'Rearguard', 'No Retreat'];
const LINE_INTRO = {                               // every special of both maps, one debut at a time
  drifter:[3, 2.0, 0.22, 7], tank:[4, 1.8, 0.22, 7], needle:[5, 2.0, 0.24, 8], dasher:[6, 1.8, 0.24, 8], shooter:[7, 1.6, 0.18, 6], urchin:[8, 1.8, 0.18, 6], manta:[9, 1.8, 0.24, 8], splitter:[12, 1.8, 0.20, 6], spitter:[13, 1.5, 0.16, 5],
  bomber:[14, 1.8, 0.24, 7], eel:[15, 1.8, 0.22, 7], shellback:[16, 1.7, 0.20, 6], healer:[17, 1.2, 0.14, 4], nautilus:[18, 1.0, 0.14, 4], brute:[22, 1.0, 0.14, 4], angler:[24, 1.6, 0.22, 7], grasper:[26, 0.9, 0.12, 3],
};
const LINE_INFO = {                                // the call-outs: here every hostile comes from above
  grunt:'peel off and home in on you', swarm:'stream past in a snake line', drifter:'sinks in pulses — sidestep the surge', tank:'sinks like a wall — break it early', needle:'a school shoots straight through — leave its line',
  dasher:'lights up, then dives straight at you', shooter:'aims at you from the back rank', urchin:'bursts into spines — finish it high up', manta:'swoops down beside you, then sweeps across', splitter:'breaks into small ones that hunt you',
  spitter:'lobs acid on your place — keep moving', bomber:'dives to your height and blows up — get away', eel:'snakes down and leaves a charged wake', shellback:'its shell swings — shoot when it turns away', healer:'mends the others — shoot it first',
  nautilus:'releases its young — shoot it first', brute:'elite heavy — comes down slowly, hits hard', angler:'only its lure glows — then it lunges', grasper:'drags you under it with a tendril',
};
MAPS.push({ id:'line', ix:2, mode:'line', sky:0, name:'Last Line', line:'Arcade rules. Hold the line above home.', accent:'#ffb648', coinK:1.15, sectors:LINE_NAMES,
  hello:'LAST LINE: <b>your guns fire up</b> — let nothing through, it costs hull', note:'You fly from side to side, your guns fire up. Every hostile and every boss of both maps comes in formation, marches, steps down and dives. What gets past you hits home and costs hull.',
  basics:['grunt', 'swarm'], basicK:1, intro:LINE_INTRO, introR5:{ drifter:3, tank:4, needle:5, dasher:6, shooter:7, urchin:8, manta:9, splitter:12, spitter:13, bomber:14, eel:15, shellback:16, healer:17, nautilus:18, brute:19, angler:22, grasper:23 },
  info:LINE_INFO, bosses:LINE_BOSSES, ultras:LINE_ULTRAS, combos:buildCombos(LINE_ULTRAS.length), escort:'brute' });
function mapSky(M) { return M.sky == null ? M.ix : M.sky; }                    // which backdrops and tracks a map uses
function lineThumb(x, w, h) {                      // the Maps sheet: two ranks of the formation, clear of the card's text
  const T = ['shooter', 'manta', 'splitter', 'spitter', 'dasher', 'urchin', 'grunt', 'drifter', 'bomber', 'angler'], s = Math.min(21, h * 0.18), n = Math.max(5, Math.floor((w * 0.62) / (s * 1.28)));
  for (let r = 0; r < (h > 100 ? 2 : 1); r++) for (let i = 0; i < n - r; i++) { const k = T[(r * 5 + (i >> 1)) % T.length]; x.globalAlpha = r ? 0.55 : 0.95; Sprites.draw(x, k, 14 + s * 0.6 + (i + r * 0.5) * s * 1.28, h * 0.14 + r * s * 1.04, s, E_DEF[k].face ? Math.PI : 0); }
  x.globalAlpha = 1;
}

// ------------------------------------------------------------------ combat helpers
// Damage attribution (spec §6.2): DSRC names the weapon dealing the current hit; dealDamage books it into
// G.dmgBy / G.killBy (run-log v2 kill share). Set around each damage call, reset to null afterwards.
let DSRC = null, AKIND = null;                      // AKIND: the kind of arm (arms.js) where DSRC does not say it: a bolt in flight, a hazard, a burn
function setDmgSrc(k) { DSRC = k; }
function armKind() {
  if (AKIND || !DSRC) return AKIND;
  const w = getW(G.player, DSRC); return w ? Arms.kindOf(w) : WEAPONS[DSRC] ? DSRC + (WEAPONS[DSRC].unique && G.var && G.var[DSRC] ? 'V' : '') : null;
}
// Freezes (Cryo Nova and its Permafrost variant). Bosses resist (Phase 3 review): sector bosses and ultimates, the twin finale
// included, stay frozen for BOSS_FREEZE.k of the duration and cannot be re-frozen for BOSS_FREEZE.immune s after they thaw, so no
// Cryo build locks a boss fight down (Permafrost Lv5 was 100% frozen, 0 boss shots). Every other enemy freezes in full.
const BOSS_FREEZE = { k: 0.3, immune: 2.0 };
function freezeEnemy(e, dur) {
  if (e.host) e = e.host;                                             // a serpent's body: the head freezes
  if (!e.boss) { e.frozen = Math.max(e.frozen || 0, dur); return true; }
  if (!(e.frozen > 0) && e.frzImm > 0) return false;                  // still immune after the last thaw
  e.frozen = Math.max(e.frozen || 0, dur * BOSS_FREEZE.k); return true;
}
function dealDamage(e, dmg, knockX=0, knockY=0, crit=false) {
  if (e.host) { veilSegHit(e, dmg, crit); return; }                  // a serpent's body passes a part of the hit on to its head
  const at = segAt || e;                                              // where the hit shows (the body part that was struck)
  if (e.ai === 'shell') dmg = veilArmour(e, dmg);
  if (e.frozen > 0) dmg *= 1.5;          // frozen enemies take +50% (Cryo Nova shatter)
  if (e.sunderT > 0) dmg *= phase2SunderAmp(e);   // Sunder Pulse fork: +20% from every source (PHASE 2 · B)
  if (e.wild) dmg *= 1 + e.wild;                  // release 4.0.2: a boss that lost control
  if (e.affix) {
    e.sinceHit = 0;
    if (e.affix === 'armored') dmg *= 0.6;                         // Armored elite: −40% damage taken
    if (e.shield > 0) {                                            // Shielded elite: the barrier soaks first
      const soak = Math.min(e.shield, dmg); e.shield -= soak; dmg -= soak;
      if (dmg <= 0) { fxHitCol = '#7fe8ff'; fxHit(e, crit); fxHitCol = null; e.hitFlash = 0.08; spawnText(e.x, e.y - e.r, Math.round(soak), '#7fe8ff', crit); return; }
    }
  }
  fxHit(at, crit);
  if (G.dmgBy && dmg > 0) { const k = DSRC || 'other'; G.dmgBy[k] = (G.dmgBy[k] || 0) + Math.min(Math.max(0, e.hp), dmg); }
  e.hp -= dmg; at.hitFlash = 0.08;
  if (G.p3Leech) p3bOnDamage(e, dmg);    // Phase 3 · B: Nanite Leech
  if (knockX || knockY) {                 // knockback scales with the player's Knockback stat and inversely with enemy mass
    const kf = (G.player ? (G.player.knockback || 0) : 0) / (e.mass || 1);
    e.knock.x += knockX * kf; e.knock.y += knockY * kf;
  }
  spawnText(at.x, at.y - at.r, Math.round(dmg), crit ? '#ffcf3a' : '#ffffff', crit);
  if (e.hp <= 0) {
    if (!e.dead && G.killBy) { const k = DSRC || 'other'; G.killBy[k] = (G.killBy[k] || 0) + 1; }
    killEnemy(e);
  }
}
function rollDamage(base) {
  const p = G.player, crit = Math.random() < Math.min(1, p.crit);
  // Lethal Focus (PHASE 2 · B): critMult already holds +0.35/stack; non-crit hits lose 5% per stack
  // Phase 3 Keen Edge (G.keen, Specter): crit damage + 2 × crit chance, non-crit hits ×0.9
  const lf = ((p.statLvl && p.statLvl.critdmg) || 0) + (p.p35lf || 0), K = G.keen;   // p35lf: Phase 3.5 · B Overflow stacks (×0.5 each)
  return { dmg: base * (crit ? p.critMult + (K ? K.cm * Math.min(1, p.crit) : 0) : (lf ? 1 - 0.05*lf : 1) * (K ? K.non : 1)), crit };
}
// what the fall of a boss takes from the game: a tone, a blast, and at its last blow the sound of a fallen boss and the pilot's own kill effect
Stage.wire({ beep:(f, d, type, v) => beep(f, d, type, v), boom:(x, y, c, k) => FX.explosion(x, y, c, k), last:(x, y) => { SFX.bossDown(); if (P4C.kfx && !SET.reducedFx) FX.killFx(P4C.kfx, x, y, 2.2); } });
function killEnemy(e) {
  e.dead = true; Anim.down(e);
  const show = !!e.boss && Stage.fall(e, G.bossesAlive <= 1);        // release 4.0.2: for the rules it is dead now; what is seen of its fall goes on (stage.js)
  G.kills++;
  // Midas Protocol gold rush: +base gold/kill. × the mutator's per-kill factor like every per-kill coin (e.coinV), so
  // Horde (1.6× kills, coinPerKillK 0.625) and Big Game (0.6×, 1.6) stay coin-neutral apart from their stated bonus
  if (G.goldRush > 0 && !(G.var && G.var.goldrush)) G.runCoins += Math.max(COIN_YIELD, G.player.coinMult * coinValue(G.wave) * LPk().coinPerKillK * COIN_YIELD);
  const gemN = e.ultra ? 6 : e.boss ? 14 : e.elite ? 5 : e.xp > 0 ? 1 : 0;   // mega bosses pay out in coins, not XP-gem orbs
  for (let i = 0; i < gemN; i++) {
    G.gems.push({ x:e.x+rand(-e.r,e.r), y:e.y+rand(-e.r,e.r), vx:rand(-40,40), vy:rand(-40,40), xp:e.xp, r:5 });
  }
  // coin drops (bosses & elites always drop a handful; ultimates a hoard)
  let coinN = e.ultra ? 48 : e.boss ? 12 : e.elite ? 3 : 1;
  if ((e.boss || e.elite) && G.player.mods && G.player.mods.includes('bounty')) coinN = Math.round(coinN * 1.5);   // Phase 2 Bounty Uplink
  if (e.affix) coinN = Math.round(coinN * LPk().eliteCoinK);                                   // Phase 3 mutator (Elite Hunt)
  if (e.boss || e.elite || Math.random() < e.coin) {
    // COIN_YIELD is applied here with stochastic rounding (same expected value): every coin that drops is worth
    // at least 1, so each pickup visibly moves the counter instead of adding an invisible 0.34.
    const per = (e.ultra?5:e.boss?2:1) * (e.coinV||1) * COIN_YIELD, base = Math.floor(per), frac = per - base;
    for (let i=0;i<coinN;i++) {
      const v = base + (Math.random() < frac ? 1 : 0);
      if (v > 0) G.coins.push({ x:e.x+rand(-e.r,e.r), y:e.y+rand(-e.r,e.r), vx:rand(-50,50), vy:rand(-50,50), v, r:6 });
    }
  }
  // splitter — bursts into fast swarmlings
  if (e.splits && !e.isChild) {
    for (let i = 0; i < 3; i++) {
      const c = spawnEnemy(G.wave, 'swarm');
      c.x = e.x + rand(-18,18); c.y = e.y + rand(-18,18);
      c.isChild = true; c.hp = c.maxHp = Math.max(8, c.maxHp*0.4); c.spd *= 1.25;
    }
  }
  if (e.segs) veilBodyDown(e, show);                                 // a serpent goes down with its body
  if (e.spines && !e._exploded) { e._exploded = true; veilSpines(e); }   // urchin
  // bomber — detonates, hitting the player if caught in the blast
  if (e.bomb && !e._exploded) {
    e._exploded = true; const R = 115;
    FX.explosion(e.x, e.y, '#ff8a5b', 1.8); FX.shockwave(e.x, e.y, R, '#ffcf3a'); G.shake = Math.max(G.shake, 8); SFX.boss();
    if (dist2(e.x, e.y, G.player.x, G.player.y) < R*R && rlHit('blast', e))
      hurtPlayer(Math.min(e.dmg * 2.5, G.player.maxHp * TUNE.blastCap), Math.atan2(e.y - G.player.y, e.x - G.player.x));
  } else if (e.affix === 'volatile' && !e._exploded) {           // Volatile elite: leaves a 0.6 s fused charge
    e._exploded = true;
    G.hazards.push({ type:'fuse', x:e.x, y:e.y, t:0, life:0.6, fuse:0.6, radius:95, color:e.color,
      dmg: E_DEF.bomber.dmg * TUNE.eliteDmg * 1.8 * dmgScale(G.wave), src:e });
  }
  if (!show) FX.explosion(e.x, e.y, e.color, e.ultra ? 4 : e.boss ? 2.6 : e.elite ? 1.6 : (e.type === 'swarm' || e.isChild || e.r < 12) ? 0.6 : 1);
  if (P4C.kfx && !SET.reducedFx && !show) FX.killFx(P4C.kfx, e.x, e.y, e.boss ? 2.2 : e.elite ? 1.5 : (e.type === 'swarm' || e.isChild || e.r < 12) ? 0.7 : 1);   // Phase 4 · B: the Flight Log's kill effect
  if (e.boss) {
    G.bossesAlive = Math.max(0, G.bossesAlive - 1); G.bossesKilled++; G.shake = show ? Math.max(G.shake, 6) : 12;
    for (const h of G.hazards) if (h.src === e && !h.done) { if (h.type === 'tide') { h.hit = true; h.life = Math.min(h.life, 0.3); } else { h.done = true; FX.sparkle(h.x, h.y, h.color); } }      // release 4.0.2: its mines, its rings and its shots go out with it
    for (const b of G.ebullets) if (b.src === e && !b.dead) { b.dead = true; FX.sparkle(b.x, b.y, '#ff6a4a'); }
    G.p2BossX = e.x; G.p2BossY = e.y;                                 // Phase 2: the sector cache drops at the last boss's death point
    p3NoteBoss(e);                                                    // Phase 3: run-log boss record
    const bonus = Math.max(1, Math.round((e.ultra ? 60 : 8) * G.player.coinMult * lootMult(G.wave) * COIN_YIELD));
    G.runCoins += bonus;
    if (!show) SFX.bossDown();
    const keysGot = bossKeyDrop(e);                                   // earn-only Crate Keys (store pivot 0.10)
    toast((e.ultra ? (e.name||'Ultimate')+' down!' : 'Boss down!') + ' &nbsp;+'+bonus+' '+ico('coin',14) + (keysGot ? ' &nbsp;+'+keysGot+' '+ico('cratekey',14) : ''), 1500);
  }
  p2OnKill(e);                                                        // Phase 2: Chain Reactor module
  p3bOnKill(e);                                                       // Phase 3 · B: Scrap Converter, Insight Rush
  faultKill(e);                                                       // release 4.0: Faultline
  SFX.hit();
}

// ------------------------------------------------------------------ weapons fire
function nearestEnemy(x, y, maxR=Infinity) {
  let best = null, bd = maxR*maxR;
  const arr = G.enemies;
  for (let i = 0; i < arr.length; i++) {
    const e = arr[i]; if (e.dead) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
function fireBullet(x, y, ang, def, dmgBase, extra={}) {
  const { dmg, crit } = rollDamage(dmgBase), col = extra.color || def.color;
  const sp = def.speed * (extra.speedMul||1);
  const mt = muzzleT[def.name];
  if (mt == null || G.time - mt > 0.07 || G.time < mt) {
    muzzleT[def.name] = G.time;
    if (!extra.mute) Arms.muzzle(extra.k, extra.from || G.player, ang, extra.tint, !!extra.from);
  }
  G.bullets.push({
    x, y, vx:Math.cos(ang)*sp, vy:Math.sin(ang)*sp,
    dmg, crit, r: extra.r||6, pierce: extra.pierce||0, life: extra.life||1.6,
    color: col, homing: extra.homing||false, emoji: extra.emoji,
    blast: extra.blast||0, kb: (def.kb != null ? def.kb : 1) * (extra.kbMul || 1), twirl: extra.twirl || 0, spin: extra.spin || 0,
    src: DSRC, k: extra.k, tint: extra.tint, l0: extra.life||1.6,
    tgt: extra.tgt || null, turn: extra.turn || 6, hunt: extra.hunt || false,            // release 4.0: whom it hunts, how sharply it turns (seek)
    near: extra.near || 0, nearK: extra.nearK || 1, leaps: extra.leaps || 0, fade: extra.fade || false, hop: 1, d0: dmg, r0: extra.blast||0, subs: extra.subs || 0, deep: extra.deep || 0,
  });
}
function updateWeapons(dt) {
  const p = G.player;
  for (const w of p.weapons) {
    const def = WEAPONS[w.key];
    if (w.key === 'orbit' || w.key === 'shield') continue; // continuous / passive
    if (w._cd === undefined) w._cd = 0;
    w._cd -= dt;
    if (w._cd > 0) continue;
    // Ultimates ignore fire-rate scaling; their cooldown shrinks with their OWN level instead.
    w._cd = def.unique ? def.cd * Math.max(0.5, 1 - (w.level-1)*0.08) : wCd(w, p);
    DSRC = w.key; fireWeapon(w, def, p); DSRC = null;   // attribution (spec §6.2)
  }
  if (typeof p35AbilityTick === 'function') p35AbilityTick(dt);   // Phase 3.5 · A3: equipped abilities fire on their own cooldowns
  updateOrbs(dt); updateShield(dt); arsenalTick(dt);
}
// base projectile count per normal weapon, before multishot + overcharge multiplier
function baseProj(key, lvl) {
  if (key === 'blaster') return 1 + (lvl-1);        // 1..7
  if (key === 'spread')  return 2 + lvl;            // 3..9
  if (key === 'missile') return 1 + Math.floor(lvl/2); // 1..4
  return 1;
}
// multishot (+N) and overcharge (×projMult) apply to ALL normal weapons
function projCount(w, p) {
  return Math.max(1, Math.round((baseProj(w.key, w.level) + p.projBonus) * p.projMult));
}
function fireWeapon(w, def, p) {
  if (def.unique) { uniqueFire(w, def, p); return; }
  const S = wStats(w, p), f = phase2Fork(w), E = evoOf(w), k = Arms.kindOf(w);
  switch (w.key) {
    case 'blaster': {                               // snaps onto the nearest enemy inside a cone in front of the ship; otherwise fires straight
      const target = aimAssist(p, lineOn() ? LNQ.aim : 0.6, S.reach), aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.face;
      const sp = (E && E.speedMul) || (f && f.speedMul) || 1, x = { pierce: S.pierce, r: S.r, life: S.reach / (def.speed * sp), speedMul: sp, color: P4C.tint, tint: P4C.tint, k };
      const n = S.n, v = w._v = (w._v | 0) + 1, side = v & 1 ? 1 : -1;
      if (f && f.id === 'lancer') {                          // one lance. Kingslayer: every third shot a great bolt joins it, for the strongest foe, wherever that is
        const t = E && v % E.every === 0 ? kingFoe(w, p, S.reach) : null; if (E) x.k = 'blaster.lancer';
        if (t) { fireBullet(p.x, p.y, Math.atan2(t.y - p.y, t.x - p.x), def, S.dmg * E.great, Object.assign({}, x, { k, r: E.greatR, deep: E.deep, tgt: t, turn: 5 })); SFX.great(); }
        fireBullet(p.x, p.y, aim, def, S.dmg, x);
      }
      else if (E) for (let i = 0; i < n; i++) fireBullet(p.x, p.y, aim + (i + (v % 3) / 3) * TAU / n, def, S.dmg, x);      // Corona: a full circle that turns by a third of a gap
      else if (f) { const step = Math.min(f.step, f.arc / (n - 1)); for (let i = 0; i < n; i++) fireBullet(p.x, p.y, aim + (i - (n - 1) / 2 + side * 0.25) * step, def, S.dmg, x); }     // Storm Fan: a volley fills the gaps of the last
      else { const step = n > 1 ? Math.min(0.11, 0.9 / (n - 1)) : 0; for (let i = 0; i < n; i++) fireBullet(p.x, p.y, aim + Math.ceil(i / 2) * (i & 1 ? side : -side) * step, def, S.dmg, x); }   // one bolt always goes down the middle
      SFX.shoot(); break;
    }
    case 'spread': {                                // shotgun: a jittery spray with real punch
      const target = aimAssist(p, lineOn() ? LNQ.aim : (f && f.aim) || 0.6, S.reach), aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.face;
      const x = { r:5, life: S.reach / def.speed, pierce: S.pierce, blast: S.blast, near: S.near, nearK: S.nearK, leaps: S.leaps, fade: !!(E && E.fade), kbMul: (f && f.kbMul) || 1, k };
      for (let i = 0; i < S.n; i++) fireBullet(p.x, p.y, aim + (S.n > 1 ? (i / (S.n - 1) - 0.5) * S.arc : 0) + rand(-0.06, 0.06), def, S.dmg, x);
      SFX.shoot(); break;
    }
    case 'missile': {                               // burst out to the sides & back, twirl, then hunt
      if (E && f.id === 'hunter') return;           // Wyvern Pair: updateWyverns
      let active = 0; for (const b of G.bullets) if (b.homing && !b.sub && !b.dead) active++;
      const launch = Math.max(0, Math.min(S.n, 12 + w.level*4 + (E ? 12 : 0) + p.projBonus*4 - active));   // no more than this many in the air at once
      const arc = Math.PI * 1.5, D = E && E.dragons && G.drg.length ? G.drg : null;      // spread across the rear ~270° (sides + back, not straight ahead). Rail Dragons: from the pair, each to its own side
      for (let i = 0; i < launch; i++) {
        const o = D ? D[i % D.length] : p, a = D ? Math.atan2(o.y - p.y, o.x - p.x) + rand(-1.1, 1.1) : (p.face + Math.PI) + (launch > 1 ? (i/(launch-1) - 0.5) * arc : 0) + rand(-0.1, 0.1);
        const spin = (Math.random() < 0.5 ? -1 : 1) * rand(3.5, 5.5);   // twirl direction
        fireBullet(o.x, o.y, a, def, S.dmg,
          { homing:true, r: S.r, life:3.8*p.rangeMult, pierce: S.pierce, emoji:'missile', blast: S.blast, twirl: rand(0.5, 0.9) * ((f && f.twirl) || 1), spin, speedMul: (f && f.speedMul) || 1, turn: (f && f.turn) || 6,
            hunt: !!(f && f.hunt), subs: S.subs, k, from: D ? o : null });
      }
      if (launch > 0) SFX.shoot();
      break;
    }
    case 'nova': phase2NovaFire(w, def, p, S, f, E, k); break;
    case 'laser': { const t = railFire(w, p, p, 1, 'laser'); w._cd = t || 0.2; if (t) SFX.shoot(); break; }
  }
}
// nearest living enemy within a cone (±maxAng radians) of the facing direction
function aimAssist(p, maxAng, maxR) {
  let best = null, bd = maxR*maxR;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = dist2(p.x, p.y, e.x, e.y);
    if (d >= bd) continue;
    let da = Math.atan2(e.y - p.y, e.x - p.x) - p.face;
    while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) <= maxAng) { bd = d; best = e; }
  }
  return best;
}
// the n nearest living enemies (Prism Array)
function nearestEnemies(x, y, n) {
  const arr = [];
  for (const e of G.enemies) { if (!e.dead) arr.push([dist2(x,y,e.x,e.y), e]); }
  arr.sort((a,b) => a[0]-b[0]);
  return arr.slice(0, n).map(a => a[1]);
}
// the living enemy with the most health (Hunter-Killer, Wyvern Pair); skip: a Set of those already struck
function strongestEnemy(x, y, maxR, skip) {
  let best = null, bh = 0; const m = maxR * maxR;
  for (const e of G.enemies) { if (e.dead || e.host || e.hp <= bh || dist2(x, y, e.x, e.y) > m || (skip && skip.has(e))) continue; bh = e.hp; best = e; }
  return best;
}
// ===== ARSENAL =====  release 4.0 (docs/arsenal.md): seven weapons, each with two forms from level FORK_LEVEL on and an evolution for each form.
// PHASE2_FORKS holds every number of a form, f.evolve those of its evolution (a number of the evolution stands in for the form's; dmgMul multiplies).
// needs: the partner weapon a form asks for (owner, 2026-12-26 and 27). The weapons of the first ship ask for nobody. Both forms of the Swarm ask for one: if neither can
// come any more, the first form opens by itself (forkFree), so that no weapon is stuck without a form.
// wStats() turns them into what a weapon does at its level with the pilot's passives. The firing code, the cards and the pause guide all read it, so a
// card cannot promise what the weapon does not do.
const FORK_LEVEL = 4;
const PHASE2_FORKS = {                                       // the order is part of the result code: append only, three forms at most
  blaster: [
    { id:'lancer', title:'Lancer', icon:'lancer', tags:['BOSS'], color:'#9fe0ff', desc:'All bolts melt into one heavy lance.',
      dmgMul:0.95, pierce:2, reach:1.25, speedMul:1.4, r:9,
      evolve:{ name:'Kingslayer', icon:'kingslayer', desc:'Every third shot, a great plasma bolt joins the lance and hunts the strongest foe. Each hit burns deeper.',
               dmgMul:1.2, reach:1.7, speedMul:1.6, r:9, every:3, great:2.4, greatR:22, deep:0.25, most:5 } },
    { id:'fan', title:'Storm Fan', icon:'stormfan', tags:['AREA'], color:'#7dc8ff', desc:'Two more bolts in a fan twice as wide.',
      dmgMul:1.1, extra:2, step:0.2, arc:1.6,
      evolve:{ name:'Corona', icon:'corona', desc:'Piercing bolts burst out all around the ship.', dmgMul:1.7, extra:8, reach:1.2, r:7 } },
  ],
  spread: [
    { id:'breacher', title:'Breacher', icon:'breacher', tags:['BOSS'], color:'#ffb02e', desc:'A narrow cone, twice as hard up close.',
      arc:0.55, aim:1.0, near:0.6, nearK:2, pierce:1, kbMul:1.4,
      evolve:{ name:'Supernova Burst', icon:'supernova', desc:'Every pellet explodes.', dmgMul:1.9, blast:80 } },
    { id:'ricochet', title:'Ricochet', icon:'ricochet', tags:['AREA'], color:'#ffe27a', desc:'Twice as hard up close, then on to two more foes.',
      near:0.6, nearK:2, leaps:2, leapR:180,
      evolve:{ name:'Shrapnel Storm', icon:'shrapnel', desc:'Pellets explode, leap on and explode again: half, a third, a quarter.', dmgMul:1.7, leaps:3, blast:80, fade:true } },
  ],
  missile: [
    { id:'hunter', title:'Hunter-Killer', icon:'hunter', tags:['BOSS'], color:'#ffb27a', needs:'spread', desc:'Fewer, heavier missiles. The strongest foe first, then the next.',
      hunt:true, share:0.5, dmgMul:3.5, speedMul:1.45, turn:9, twirl:0.35, r:10, pierce:3,
      evolve:{ name:'Wyvern Pair', icon:'wyvern', desc:'Two wyverns that never burn out. They turn and strike again.',
               dmgMul:0.65, wyvern:2, speed:540, turn:6.5, again:0.3, r:30 } },                  // r: as wide as its wings are drawn
    { id:'cluster', title:'Cluster Warheads', icon:'cluster', tags:['AREA'], color:'#ffd08a', needs:'laser', desc:'Every missile breaks into three.',
      subs:3, subK:0.95, subR:230, subLife:0.8, subSpeed:1.25, pierce:0,
      evolve:{ name:'Rail Dragons', icon:'raildragon', desc:'Two dragons launch the warheads and fire your Rail Beam, each at half its damage.',
               dmgMul:2.1, extra:2, dragons:2, railK:0.5, off:62 } },
  ],
  orbit: [
    { id:'bulwark', title:'Bulwark Ring', icon:'bulwark', tags:['GUARD'], color:'#7fe8ff', needs:'shield', desc:'A wall from orb to orb stops three shots of four. The orbs hit harder, but turn slower.',
      dmgMul:1.5, spinMul:0.85, block:0.75,
      evolve:{ name:'Citadel', icon:'citadel', desc:'The wall strikes too, and a second ring swings through it.',
               dmgMul:1.7, extra:3, spinMul:1.2, innerR:0.7, outerR:1.6, weave:1.2, close:0.75 } },
    { id:'twin', title:'Twin Orbit', icon:'twinorbit', tags:['AREA'], color:'#ff5bd8', desc:'One more orb and a second ring that turns the other way.',
      dmgMul:1.3, extra:1, innerR:0.85, outerR:1.4, outerSpin:0.8,
      evolve:{ name:'Halo of Ruin', icon:'halo', desc:'Three more golden blades. The two rings swing through each other.', dmgMul:2.3, extra:3, spinMul:1.4, innerR:0.5, outerR:1.6, weave:1.2 } },
  ],
  nova: [
    { id:'overpressure', title:'Overpressure', icon:'overpressure', tags:['AREA'], color:'#ff7a3d', desc:'Bigger and far stronger rings, but slower.',
      reach:1.35, dmgMul:1.6, cdMul:1.40, kbMul:1.5,
      evolve:{ name:'Solar Flare', icon:'solarflare', desc:'Every ring leaves the ground burning until the next one.', dmgMul:1.2, burn:0.35 } },
    { id:'sunder', title:'Sunder Pulse', icon:'sunder', tags:['SUPPORT','BOSS'], color:'#b06bff', desc:'Faster rings that crack foes: slower, and +20% damage from everything.',
      sunderT:2.0, sunderAmp:1.2, sunderSlow:0.75, cdMul:0.8,
      evolve:{ name:'Faultline', icon:'faultline', desc:'Every ring cracks deeper. The third shatters the foe and cracks its neighbours.', dmgMul:1.35, sunderT:3.5, deep:3, fault:0.35, faultR:95, gap:0.25 } },
  ],
  laser: [
    { id:'lance', title:'Piercing Lance', icon:'lance', tags:['AREA','BEAM'], color:'#c6ff4a', desc:'A much wider beam, but slower.',
      widthMul:1.6, dmgMul:1.4, cdMul:1.25,
      evolve:{ name:'Pulsar', icon:'pulsar', desc:'The beam stays for seconds and sweeps round the ship.', dmgMul:1.7, stay:2, turn:0.27, tick:0.2, tickK:0.65 } },
    { id:'prism', title:'Prism Array', icon:'prism', tags:['BOSS','BEAM'], color:'#ff9ad0', desc:'Three beams at three foes. A lone foe takes all three.',
      dmgMul:0.55, beams:3,
      evolve:{ name:'Live Grid', icon:'livegrid', desc:'Every beam leaps on, and the arcs stay as a net that burns what touches it.', dmgMul:1.7, arcs:9, arcFrac:0.6, arcRange:190, net:1.3, netK:0.17 } },
  ],
  shield: [
    { id:'mirror', title:'Mirror Plate', icon:'mirror', tags:['GUARD'], color:'#a8f0ff', desc:'A blocked shot flies back.',
      hit:60,
      evolve:{ name:'Riposte Field', icon:'riposte', desc:'Every blocked hit sends a great wave back that hurls foes away.', dmgMul:1.4, extra:2, wave:1.3, waveT:0.5, hurl:190 } },
    { id:'ram', title:'Ram Plate', icon:'ram', tags:['GUARD','AREA'], color:'#6fc3ff', desc:'Fly into foes: the bow hurls them into the others. A charge lasts for five.',
      hit:120, bow:1.05, rams:5, safe:0.6, grace:0.35, hurl:120, knock:0.6,
      evolve:{ name:'Comet Hull', icon:'comethull', desc:'Ram with three charges up, and the ship is a comet for a moment.', dmgMul:1.4, extra:2, comet:1.6, full:3, cost:2, tick:0.25, r:46, hurl:170, safe:0.6 } },
  ],
};
const FORK0 = { blaster:'lancer', spread:'breacher', missile:'cluster', orbit:'twin', nova:'overpressure', laser:'lance', shield:'mirror' };   // the form that leads to the evolution a weapon had until 3.5
const formOf = (k, id) => (PHASE2_FORKS[k] || []).find(f => f.id === id) || null;
function phase2Fork(w) { return !w ? null : w.fork ? formOf(w.key, w.fork) : w.evolved ? formOf(w.key, FORK0[w.key]) : null; }     // the form a weapon took, or null
function evoOf(w) { const f = w && w.evolved ? phase2Fork(w) : null; return f ? f.evolve : null; }                                  // what it has become, or null
function phase2Amp(p, key) { return (p && p.statLvl && p.statLvl[key]) || 0; }   // amplifier stacks

// What a weapon does at its level, in its form, with the pilot's passives
function wStats(w, p) {
  const k = w.key, d = WEAPONS[k], f = phase2Fork(w), E = evoOf(w), l = w.level, R = firingRange(p), area = p.areaMult || 1;
  const v = (q, z) => (E && E[q] != null ? E[q] : f && f[q] != null ? f[q] : z), more = ((f && f.extra) || 0) + ((E && E.extra) || 0);
  const mul = p.damageMult * ((f && f.dmgMul) || 1) * ((E && E.dmgMul) || 1);
  const gun = d.dmg * (1 + (l - 1) * 0.16) * mul, one = d.dmg * (1 + (l - 1) * 0.35) * mul;      // the guns also gain shots by level, the others only force
  switch (k) {
    case 'blaster': { const n = projCount(w, p), L = f && f.id === 'lancer';
      return { dmg: L ? gun * n : gun, n: L ? 1 : n + more, pierce: E ? 999 : Math.floor((l - 1) / 3) + v('pierce', 0), reach: R * v('reach', 1), r: v('r', 6) }; }
    case 'spread': return { dmg: gun, n: projCount(w, p) + 2, pierce: v('pierce', 0), arc: v('arc', 1.2), near: R * v('near', 0), nearK: v('nearK', 1), blast: v('blast', 0) * area, leaps: v('leaps', 0), reach: R * 1.15 };
    case 'missile': { const n = projCount(w, p) + more, m = f && f.hunt ? Math.max(1, Math.ceil(n * f.share)) : n;      // Hunter-Killer: the whole force of the swarm in fewer missiles
      return E && E.wyvern ? { dmg: gun * 1.1 * n, n: E.wyvern } : { dmg: gun * 1.1 * (f && f.hunt ? n * f.share / m : 1), n: m, pierce: v('pierce', 1), blast: v('blast', 0) * area, subs: v('subs', 0), r: v('r', 7) }; }
    case 'orbit': return { dmg: d.dmg * (1 + (l - 1) * 0.36) * mul * (G.orbHpK ? 1 + G.orbHpK * p.maxHp / 100 : 1), n: 2 + Math.floor(l * 0.8) + more };       // Phase 3 Bulwark Core (Bastion): +10% per 100 max HP
    case 'nova': return { dmg: d.dmg * (1 + (l - 1) * 0.42) * mul, reach: R * 0.75 * area * v('reach', 1) };        // 3/4 of the blaster's range: Targeting Array widens every wave. Orbs 0.36, Nova 0.42 a level (until 4.0.1 0.3 and 0.35): what their own passives gave them
    case 'laser': { const a = phase2Amp(p, 'ampLaser'); return { dmg: one * 1.2 * (1 + 0.12 * a), width: (16 + l * 3 + 2 * a) * v('widthMul', 1), n: v('beams', 1), arcs: v('arcs', 0), reach: R * 3 }; }
    case 'shield': return { n: 1 + Math.floor(l / 2) + more, dmg: f ? f.hit * (1 + (l - 1) * 0.35) * mul : 0,
      cd: Math.max(2.5, 6 * Math.pow(0.88, Math.floor((l - 1) / 2)) * Math.pow(0.9, phase2Amp(p, 'regen')) / (p.fireRateMult || 1)) };       // odd levels and Nanobots recharge faster; never below 2.5 s
  }
  return { dmg: one, n: 1 };
}
function wCd(w, p) { const f = phase2Fork(w); return WEAPONS[w.key].cd * ((f && f.cdMul) || 1) / (p.fireRateMult * (G.hasteT > 0 ? 1.35 : 1)); }     // seconds between two shots (Phase 3 · B Haste Field)
// the same as rows for a card or the guide: [name, value]
const wNum = (x) => (x >= 1e4 ? fmt(x) : String(x < 10 ? +x.toFixed(1) : Math.round(x)));
function wRows(w, p) {
  const S = wStats(w, p), D = ['Damage', wNum(S.dmg)];
  switch (w.key) {
    case 'blaster': return [D].concat(S.n > 1 || !w.fork ? [['Bolts', S.n]] : [], S.pierce < 99 ? [['Pierces', S.pierce]] : []);
    case 'spread':  return [D, ['Pellets', S.n]];
    case 'missile': return S.n > 0 && evoOf(w) && evoOf(w).wyvern ? [D] : [D, ['Missiles', S.n]];
    case 'orbit':   return [D, ['Orbs', S.n]];
    case 'laser':   return [D, ['Width', Math.round(S.width)]];
    case 'shield':  return [['Charges', S.n], ['Recharge', S.cd.toFixed(1) + ' s']].concat(S.dmg ? [D] : []);
  }
  return [D];
}
function wNext(w, p) {                                        // what the next level adds: 'Damage 14 → 16  Bolts 2 → 3', a pair stays on one line as long as the card is wide enough
  const a = wRows(w, p), b = wRows({ key: w.key, level: w.level + 1, fork: w.fork }, p);
  const t = b.map((q, i) => (a[i] && String(a[i][1]) !== String(q[1]) ? `<span class="nr">${q[0]} <b class="nx">${a[i][1]} → ${q[1]}</b></span>` : '')).filter(Boolean).join(' ');
  return t ? '<span class="nrs">' + t + '</span>' : 'One level closer to its ' + (w.level < FORK_LEVEL ? 'form.' : 'evolution.');      // a Shield that recharges as fast as it can
}

// ---- the choice at level FORK_LEVEL. A form that needs a partner weapon is shown locked without it, and as long as the partner can still come aboard the pilot may
// answer "Not yet": its card then turns up more often (MATE_CALL). The question returns with the partner, with every level of the weapon and when its recipe is complete.
const MATE_CALL = 4;                               // cardPool: how much more weight the card of a partner has that a weapon waits for
function mateCan(p, k) { return p.weapons.length < p.slotCap && (typeof p35InPool !== 'function' || p35InPool(k)) && !(G.banished && G.banished.has('wn.' + k)); }      // can it still come aboard?
function mateSay(k) {                              // "Needs the Scatter Cannon." and whose weapon it is, as long as the pilot does not own that ship
  const s = typeof p35InPool === 'function' && !p4Lent() && !p35InPool(k) ? p35ShipOf(k) : null; return 'Needs the ' + WEAPONS[k].name + '.' + (s ? ' It comes with the ' + SHIPS[s].name + '.' : '');
}
function mateOpens(p, k) {                         // the forms weapon k would open now: those a weapon waits for, and those the pilot has flown before
  const L = []; if (p) for (const w of p.weapons) if (!w.fork && !w.evolved) for (const f of PHASE2_FORKS[w.key] || []) if (f.needs === k && (w.later || save.codex.forks.includes(w.key + '.' + f.id))) L.push(f);
  return L;
}
const mateHere = (p, f) => !f.needs || !!getW(p, f.needs);
function forkFree(p, w, f) {                       // can this form be taken now? If every form asks for a partner and none of them can come any more, the first one opens by itself
  const F = PHASE2_FORKS[w.key]; return mateHere(p, f) || (f === F[0] && F.every(x => !mateHere(p, x) && !mateCan(p, x.needs)));
}
function forkOpen(p, w) {
  const F = PHASE2_FORKS[w.key], q = w.later; if (!F || w.fork || w.evolved || w.level < FORK_LEVEL) return false;
  if (!q || F.some(f => f.needs && getW(p, f.needs) && !q.had.includes(f.needs))) return true;
  return F.some(f => forkFree(p, w, f)) && (w.level > q.lv || (!q.met && recipeStacks(p, w.key)) || F.every(f => !mateHere(p, f)));      // nothing to choose from: it keeps quiet
}
function phase2ForkOffers(p) {
  const w = p && p.weapons ? p.weapons.find(x => forkOpen(p, x)) : null; if (!w) return [];
  let wait = false;
  const L = PHASE2_FORKS[w.key].map(f => {
    const off = !forkFree(p, w, f); if (off && mateCan(p, f.needs)) wait = true;
    return { kind:'fork', key:w.key, fork:f.id, icon:f.icon, title:f.title, desc: off ? mateSay(f.needs) : f.desc, tag: off ? 'LOCKED' : f.tags.join(' · '), tags: [], weight:0, off, mate: off || mateHere(p, f) ? f.needs : null };
  });
  if (wait) L.push({ kind:'fork', key:w.key, fork:'', later:true, icon:'clock', title:'Not yet', desc:'Choose later.', tag:'WAIT', tags:[], weight:0 });
  return L;
}
function applyForkCard(card) {
  const p = G.player, w = card && p ? getW(p, card.key) : null;
  if (!w || w.fork) return;
  if (card.later) { w.later = { lv: w.level, had: PHASE2_FORKS[w.key].filter(f => f.needs && getW(p, f.needs)).map(f => f.needs), met: recipeStacks(p, w.key) }; return; }      // had: the partners that were there already
  const f = formOf(w.key, card.fork); if (!f || !forkFree(p, w, f)) return;
  w.fork = f.id; delete w.later;
  if (w.key === 'orbit') G.orbs.length = 0;                // rebuild the ring layout on the next tick
  Arms.evolve(Arms.kindOf(w), p.x, p.y); FX.levelUp(p.x, p.y);
  spawnText(p.x, p.y - p.r - 18, f.title.toUpperCase(), f.color, true);
}
function phase2AmpCards() {                                 // STAT_UPS-shaped; A pushes them into STAT_UPS once
  return [
    { key:'ampLaser', icon:'beam',  title:'Rail Coil', desc:'+12% Rail Beam damage, a wider beam', apply:p=>{}, max:5,
      req:p=>!!getW(p,'laser'), weight:3, tags:['BEAM'], amp:'laser' },
    { key:'critdmg', icon:'starburst', title:'Lethal Focus', desc:'+35% crit damage; non-crit hits −5%', apply:p=>{ p.critMult += 0.35; }, max:4,
      req:p=>p.crit >= 0.15 - 1e-9, weight:2, tags:['CRIT'] },
  ];
}

// ---- Kingslayer: the strongest foe within reach, first of all among those on the screen. It stays the target until it falls or gets away, or something far stronger comes
function kingFoe(w, p, R) {
  const m = R * R, t = w._tgt; let a = null, b = null;
  for (const e of G.enemies) { if (e.dead || e.host || dist2(p.x, p.y, e.x, e.y) > m) continue; if (!b || e.hp > b.hp) b = e; if ((!a || e.hp > a.hp) && inView(e, 0)) a = e; }
  const q = a || b; if (q && t && !t.dead && dist2(p.x, p.y, t.x, t.y) <= m && (!a || inView(t, 0)) && q.hp < t.maxHp * 1.5) return t;
  return (w._tgt = q);
}
function deeper(b, e) {                                      // every hit of it on the same foe goes deeper: 1, 1.25 … 2.25 times the damage
  const h = e.host || e, n = h.dp | 0; if (h === e) h.dp = Math.min(n + 1, PHASE2_FORKS.blaster[0].evolve.most); return 1 + b.deep * n;
}

// ---- bullets with a will of their own
const NEWB = [];                                             // born while the bullets are being moved; they join them afterwards
function steer(b, t, rate, dt) {
  const sp = Math.hypot(b.vx, b.vy), cur = Math.atan2(b.vy, b.vx); let da = Math.atan2(t.y - b.y, t.x - b.x) - cur;
  while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
  const na = cur + clamp(da, -rate * dt, rate * dt); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
}
function seek(b, p, dt) {                                    // a missile hunts: the nearest foe, the strongest (hunt) or the one it was sent to (tgt)
  let t = b.tgt && !b.tgt.dead && !(b.hitSet && b.hitSet.has(b.tgt)) ? b.tgt : null; const R = firingRange(p) * 3;
  if (!t && b.homing) { t = b.hunt ? strongestEnemy(b.x, b.y, R, b.hitSet) : nearestEnemy(b.x, b.y, R); if (b.hunt) b.tgt = t; }
  if (t) steer(b, t, b.turn, dt); else b.tgt = null;
}
function leap(b, e) {                                        // Ricochet: on to the nearest foe it has not struck yet. Shrapnel Storm: with half, a third, a quarter of the first blow
  const F = formOf('spread', 'ricochet'); let t = null, d = F.leapR * F.leapR;
  for (const o of G.enemies) { if (o.dead || b.hitSet.has(o) || (o.host || o) === (e.host || e)) continue; const q = dist2(b.x, b.y, o.x, o.y); if (q < d) { t = o; d = q; } }
  if (!t) return false;
  const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(t.y - b.y, t.x - b.x); b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
  b.tgt = t; b.turn = 14; b.life = b.l0 = Math.sqrt(d) / sp + 0.2; b.near = 0; b.leaps--;
  if (b.fade) { b.hop++; b.dmg = b.d0 / b.hop; b.blast = b.r0 / b.hop; }
  return true;
}
function breakUp(b, e) {                                     // Cluster Warheads, Rail Dragons: small ones that seek the foes around
  const F = formOf('missile', 'cluster'), L = [], a0 = Math.atan2(b.vy, b.vx), sp = WEAPONS.missile.speed * F.subSpeed;
  for (const o of G.enemies) { if (o.dead || o === e) continue; const d = dist2(b.x, b.y, o.x, o.y); if (d < F.subR * F.subR) L.push([d, o]); }
  L.sort((x, y) => x[0] - y[0]);
  for (let i = 0; i < b.subs; i++) {
    const t = L.length ? L[i % L.length][1] : null, a = t ? Math.atan2(t.y - b.y, t.x - b.x) + (i - 1) * 0.3 : a0 + (i - (b.subs - 1) / 2) * 0.9;
    NEWB.push(Object.assign({}, b, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: b.dmg * F.subK, r: 5, pierce: 0, blast: 0, subs: 0, sub: 1, twirl: 0, turn: 12, life: F.subLife, l0: F.subLife, tgt: t, hunt: false, hitSet: new Set([e]), dead: false }));
  }
}
function ignite(e, dps, src) { if (e.host) e = e.host; if (!(e.burnT > 0)) e.burnTick = 0.5; e.burnT = 3; e.burnDps = dps; e.burnBy = src; }      // may be called at every step: the ticks go on
// everything within r of x, y takes dmg; k: the look, src: the weapon it is booked to, then: what else happens to a foe that stands, gap: a foe takes only one of these within so many seconds
function areaHit(k, src, x, y, r, dmg, kb, then, gap) {
  Arms.burst(k, x, y, r); DSRC = src; AKIND = k;
  for (const e of G.enemies) {
    if (e.dead || dist2(x, y, e.x, e.y) > r * r) continue; if (gap) { if (e.arT > G.time) continue; e.arT = G.time + gap; }
    const q = rollDamage(dmg), a = Math.atan2(e.y - y, e.x - x); dealDamage(e, q.dmg, Math.cos(a) * kb, Math.sin(a) * kb, q.crit); if (then && !e.dead) then(e);
  }
  DSRC = AKIND = null;
}

// ---- thrown foes (Ram Plate, Riposte Field): they fly d px on their way out, the heavier the less, a boss hardly moves
const HURL = 7;
function hurl(e, a, d) {                                     // -> how far it flies
  if (e.host || e.dead) return 0; const m = d * (0.95 + 0.5 * (G.player.knockback || 0)) / Math.sqrt(Math.max(0.6, e.mass || 1)), h = G.hurls.find(x => x.e === e) || { e };
  h.x = Math.cos(a) * m * HURL; h.y = Math.sin(a) * m * HURL; if (!G.hurls.includes(h)) G.hurls.push(h); return m;
}
function updateHurls(dt) {
  const L = G.hurls; if (!L.length) return; const f = Math.exp(-HURL * dt), k = (1 - f) / HURL;
  for (const h of L) {
    if (h.e) { h.e.x += h.x * k; h.e.y += h.y * k; h.x *= f; h.y *= f; continue; }
    h.px += h.x * k; h.py += h.y * k; h.x *= f; h.y *= f; DSRC = 'shield'; AKIND = h.k; const v = Math.hypot(h.x, h.y) || 1;                                    // a skittle of the Ram Plate
    for (const o of G.enemies) { const r = h.r + o.r; if (o.dead || h.hit.has(o) || dist2(h.px, h.py, o.x, o.y) > r * r) continue; h.hit.add(o); const q = rollDamage(h.dmg); dealDamage(o, q.dmg, h.x / v * KB_BASE, h.y / v * KB_BASE, q.crit); }
    DSRC = AKIND = null;
  }
  G.hurls = L.filter(h => !(h.e && h.e.dead) && h.x * h.x + h.y * h.y > (h.e ? 400 : 6400));
}

// ---- Wyvern Pair: two great missiles that never burn out. They go for the strongest foe, fly through it, turn and strike again
function updateWyverns(dt) {
  const p = G.player, w = getW(p, 'missile'), E = evoOf(w);
  if (!E || !E.wyvern) { if (G.wyv && G.wyv.length) G.wyv = []; return; }
  const L = G.wyv || (G.wyv = []), S = wStats(w, p), hf = 0.7 + 0.3 * p.fireRateMult * (G.hasteT > 0 ? 1.35 : 1), far = Math.max(W, H) * 0.6 / (G.zoom || 1);     // Rapid Fire makes them quicker
  while (L.length < E.wyvern) { const a = p.face + (L.length & 1 ? 2.2 : -2.2), sp = E.speed; L.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, tgt: null, look: 0, past: 0.3, i: L.length }); }
  DSRC = 'missile'; AKIND = Arms.kindOf(w);
  for (const v of L) {
    v.look -= dt; v.past -= dt;
    if (!v.tgt || v.tgt.dead || v.look <= 0) {              // the pair shares a boss and splits on everything else
      const o = L[v.i ? 0 : 1], q = strongestEnemy(p.x, p.y, far); v.look = 0.6;
      v.tgt = q && !q.boss && v.i && o && o.tgt === q ? strongestEnemy(p.x, p.y, far, new Set([q])) || q : q;
    }
    const sp = E.speed * hf, m = Math.hypot(v.vx, v.vy) || 1; v.vx *= sp / m; v.vy *= sp / m;
    if (v.tgt) { if (v.past <= 0) steer(v, v.tgt, E.turn * hf, dt); if (dist2(v.x, v.y, v.tgt.x, v.tgt.y) < 1600) v.past = 0.22; }
    else steer(v, { x: p.x + Math.cos(G.time * 2 + v.i * Math.PI) * 90, y: p.y + Math.sin(G.time * 2 + v.i * Math.PI) * 90 }, 7, dt);
    v.x += v.vx * dt; v.y += v.vy * dt;
    if (dist2(v.x, v.y, p.x, p.y) > far * far * 2.6) { v.x = p.x; v.y = p.y; }      // left far behind (a jump of the ship)
    for (const e of G.enemies) {                            // a serpent's body counts as one foe, however long it is, and its head as another
      const h = e.host || e, key = (v.i ? 'wyB' : 'wyA') + (e.host ? 'b' : ''); if (e.dead || h[key] > G.time) continue; const r = E.r + e.r; if (dist2(v.x, v.y, e.x, e.y) > r * r) continue;
      h[key] = G.time + E.again / hf; const q = rollDamage(S.dmg); fxHitAng = Math.atan2(-v.vy, -v.vx); fxHitCol = '#ff9a3c'; dealDamage(e, q.dmg, v.vx / sp * 30, v.vy / sp * 30, q.crit); fxHitAng = fxHitCol = null;
    }
  }
  DSRC = AKIND = null;
}

// ---- Nova Pulse
function phase2NovaFire(w, def, p, S, f, E, k) {
  const r = S.reach, kb = KB_BASE * def.kb * ((f && f.kbMul) || 1);
  if (E && E.burn) {                                        // Solar Flare: the ground burns until the next ring comes
    for (const h of G.hazards) if (h.type === 'blaze') h.life = Math.min(h.life, 0.25);
    G.hazards.push({ type: 'blaze', k, dsrc: 'nova', x: p.x, y: p.y, t: 0, life: wCd(w, p) + 0.25, radius: r, dps: S.dmg * E.burn });
  }
  if (E && E.fault) G.fault = { dmg: S.dmg * E.fault, r: E.faultR * (p.areaMult || 1), k, n: (G.fault ? G.fault.n : 0) + 1 };      // n: the ring's number
  Arms.pulse(k, p.x, p.y, r);
  for (const e of G.enemies) {
    if (e.dead || dist2(p.x, p.y, e.x, e.y) >= r * r) continue;
    const a = Math.atan2(e.y-p.y, e.x-p.x), { dmg:d, crit } = rollDamage(S.dmg);
    dealDamage(e, d, Math.cos(a)*kb, Math.sin(a)*kb, crit);
    if (!e.dead && f && f.sunderT) crack(e, E);            // applied after the hit: the next pulse benefits
  }
  G.shake = Math.max(G.shake, f && f.id === 'overpressure' ? 6 : 4);
}
function crack(e, E) {                                       // the Sunder Pulse knows one crack, Faultline three: with the third the foe shatters, once between two rings
  if (e.host) e = e.host; const f = PHASE2_FORKS.nova[1]; if (!E) { e.sunderT = f.sunderT; e.sunderN = 1; return; }
  const n = Math.min(E.deep, (e.sunderT > 0 ? e.sunderN : 0) + 1); e.sunderT = E.sunderT; e.sunderN = n;
  if (n >= E.deep && e.shatN !== G.fault.n && G.fq.length < 40) { e.shatN = G.fault.n; e.sunderN = 1; G.fq.push({ x: e.x, y: e.y, e }); }
}
function phase2SunderAmp(e) { return e.sunderT > 0 ? 1 + (PHASE2_FORKS.nova[1].sunderAmp - 1) * (e.sunderN || 1) : 1; }                       // +20% damage from every source for each crack
function phase2SunderSlow(e) { return e.sunderT > 0 && !e.boss ? PHASE2_FORKS.nova[1].sunderSlow - 0.1 * ((e.sunderN || 1) - 1) : 1; }        // and slower (not a boss)
function faultKill(e) { if (e.sunderT > 0 && G.fault && G.fq && G.fq.length < 40) G.fq.push({ x: e.x, y: e.y, e }); }     // killEnemy hook: Faultline. The burst comes a moment later, so that a crack is seen to run through a crowd

// ---- Rail Beam. o: who fires it, the ship or one of the Rail Dragons; K: its share of the damage; src: the weapon it is booked to. Returns the seconds until the next
// shot of this origin, 0 without a target
function railFire(w, p, o, K, src) {
  const def = WEAPONS.laser, S = wStats(w, p), f = phase2Fork(w), E = evoOf(w), k = Arms.kindOf(w), kb = KB_BASE * def.kb, lr = S.reach, dmg = S.dmg * K, oi = o === p ? 0 : 1 + o.i;
  const T = nearestEnemies(o.x, o.y, S.n).filter(e => dist2(o.x, o.y, e.x, e.y) <= lr * lr); if (!T.length) return 0;
  const cd = wCd(w, p), hit = new Set(); DSRC = src; AKIND = k;
  for (let i = 0; i < S.n; i++) {
    const t = T[i % T.length], a0 = Math.atan2(t.y - o.y, t.x - o.x), off = i < T.length ? 0 : (i & 1 ? 22 : -22);        // Prism Array: beams without a foe of their own meet in another one, from beside the ship
    const x = o.x - Math.sin(a0) * off, y = o.y + Math.cos(a0) * off, a = off ? Math.atan2(t.y - y, t.x - x) : a0, B = { x1: x, y1: y, x2: x + Math.cos(a) * lr, y2: y + Math.sin(a) * lr, life: 0.12, k, i, w: S.width };
    if (E && E.stay) {                                      // Pulsar: the beam stays and sweeps against the clock. Its time grows with the fire rate and the range, half of each; the way it goes with the range
      const T0 = E.stay * (1 + (p.fireRateMult * (G.hasteT > 0 ? 1.35 : 1) + p.rangeMult - 2) / 2); let tot = E.turn * TAU * p.rangeMult;
      if (lineOn()) { const u = Math.atan2(Math.cos(a), -Math.sin(a)); tot = Math.min(tot, Math.abs(u) + Math.PI / 2) * (u < 0 ? -1 : 1); }      // the Last Line: all foes are above the ship, so from the left it sweeps to the right, and to the horizon at most
      B.life = T0; B.sw = { o, a, tot, t: 0, T: T0, tk: E.tick, dmg: dmg * E.tickK, r: lr, src };
    }
    G.beams.push(B); railHit(B, dmg, kb);
    if (!E || !S.arcs) continue;
    let from = t; hit.add(t);                               // Live Grid: from its foe every beam leaps on, and the arcs stay as a net
    for (let j = 0; j < Math.round(S.arcs / S.n); j++) {
      let z = null, bd = E.arcRange * E.arcRange;
      for (const e of G.enemies) { if (e.dead || hit.has(e)) continue; const d = dist2(from.x, from.y, e.x, e.y); if (d < bd) { bd = d; z = e; } }
      if (!z) break; hit.add(z);
      G.beams.push({ x1: from.x, y1: from.y, x2: z.x, y2: z.y, life: E.net, l0: E.net, k, i: j, arc: 1, net: dmg * E.netK, src, o: oi });
      const q = rollDamage(dmg * E.arcFrac); dealDamage(z, q.dmg, 0, 0, q.crit); from = z;
    }
  }
  DSRC = AKIND = null; return cd + (E && E.stay ? G.beams[G.beams.length - 1].life : 0);
}
function railHit(b, dmg, kb) {                               // everything a beam touches. b.w: half of its width
  const a = Math.atan2(b.y2 - b.y1, b.x2 - b.x1), kx = Math.cos(a) * kb, ky = Math.sin(a) * kb;
  for (const e of G.enemies) { if (e.dead || pointSegDist2(e.x, e.y, b.x1, b.y1, b.x2, b.y2) >= (b.w + e.r) * (b.w + e.r)) continue; const q = rollDamage(dmg); dealDamage(e, q.dmg, kx, ky, q.crit); }
}
function updateBeams(dt) {                                   // Pulsar: the beam goes with its ship and turns; Live Grid: the net burns what touches it, once for each origin
  let net = false;
  for (const b of G.beams) {
    if (b.net) net = true; const s = b.sw; if (!s) continue;
    s.t += dt; const a = s.a - s.tot * Math.min(1, s.t / s.T); b.x1 = s.o.x; b.y1 = s.o.y; b.x2 = b.x1 + Math.cos(a) * s.r; b.y2 = b.y1 + Math.sin(a) * s.r;
    s.tk -= dt; if (s.tk <= 0) { s.tk += PHASE2_FORKS.laser[0].evolve.tick; DSRC = s.src; AKIND = b.k; railHit(b, s.dmg, 0); DSRC = AKIND = null; }
  }
  G.netT = (G.netT || 0) - dt; if (G.netT > 0) return; G.netT = 0.25; if (!net) return;
  const N = G.beams.filter(b => b.net && b.life > 0), top = [0, 0, 0]; AKIND = N.length ? N[0].k : null;
  for (const e of G.enemies) {
    if (e.dead) continue; top[0] = top[1] = top[2] = 0; const r = (9 + e.r) * (9 + e.r);
    for (const b of N) if (b.net > top[b.o] && pointSegDist2(e.x, e.y, b.x1, b.y1, b.x2, b.y2) < r) top[b.o] = b.net;
    for (let i = 0; i < 3 && !e.dead; i++) if (top[i]) { DSRC = i ? 'missile' : 'laser'; const q = rollDamage(top[i]); dealDamage(e, q.dmg, 0, 0, q.crit); }
  }
  DSRC = AKIND = null;
}

// ---- Rail Dragons: a pair beside the ship. They launch the warheads (fireWeapon) and fire the pilot's own Rail Beam, in its form and evolution, each at a part of its damage
function updateDragons(dt) {
  const p = G.player, E = evoOf(getW(p, 'missile')), L = G.drg; if (!E || !E.dragons) { if (L.length) L.length = 0; return; }
  const w = getW(p, 'laser'), born = !L.length; while (L.length < E.dragons) L.push({ x: p.x, y: p.y, i: L.length, a: p.face + (L.length ? 1 : -1) * Math.PI / 2, hd: p.face, cd: w ? wCd(w, p) * (L.length + 1) / 3 : 0, look: 0, la: 0 });
  if (born) Arms.evolve(Arms.kindOf(getW(p, 'missile')), p.x, p.y);
  let d = p.face + Math.PI / 2 - L[0].a; d = Math.atan2(Math.sin(2 * d), Math.cos(2 * d)) / 2;                          // the shorter way: either of them may fly on either side
  const turn = d * Math.min(1, dt * 6);
  for (const v of L) {
    v.a += turn; const q = E.off + Math.sin(G.time * 1.7 + v.i * 2) * 5, tx = p.x + Math.cos(v.a) * q - Math.cos(p.face) * 10, ty = p.y + Math.sin(v.a) * q - Math.sin(p.face) * 10, k = Math.min(1, dt * 14);
    if (dist2(v.x, v.y, p.x, p.y) > 9e4) { v.x = tx; v.y = ty; } v.x += (tx - v.x) * k; v.y += (ty - v.y) * k;                          // left behind (a jump of the ship)
    const b = w && G.beams.find(x => x.sw && x.sw.o === v); v.look = b ? 0.25 : v.look - dt; if (b) v.la = Math.atan2(b.y2 - b.y1, b.x2 - b.x1);
    const g = v.look > 0 ? v.la : p.face, h = g - v.hd; v.hd += Math.atan2(Math.sin(h), Math.cos(h)) * Math.min(1, dt * (v.look > 0 ? 22 : 9));
    if (!w) continue; v.cd -= dt; if (v.cd > 0) continue;
    const n = G.beams.length; v.cd = railFire(w, p, v, E.railK, 'missile') || 0.2; if (G.beams.length > n) { const c = G.beams[n]; v.look = 0.3; v.la = v.hd = Math.atan2(c.y2 - c.y1, c.x2 - c.x1); }
  }
}

// ---- what goes on between the shots: the wyverns, the dragons, beams that stay, the bursts of Faultline, waves and thrown foes
function arsenalTick(dt) {
  updateWyverns(dt); updateDragons(dt); updateBeams(dt); updateFronts(dt); updateHurls(dt);
  if (G.fq.length && G.fault) {
    const F = G.fault, E = PHASE2_FORKS.nova[1].evolve; G.fqN = Math.min(4, (G.fqN || 0) + dt * 30);       // at most thirty bursts a second
    while (G.fq.length && G.fqN >= 1) { G.fqN--; const q = G.fq.shift(); areaHit(F.k, 'nova', q.x, q.y, F.r, F.dmg, KB_BASE * 0.6, e => { if (e !== q.e) crack(e, E); }, E.gap); }
  }
}

// ---- Aegis Orbs
function orbRings(w, p) {                                    // [inner, outer] radius
  const f = phase2Fork(w), E = evoOf(w), base = firingRange(p) * 0.6 * (p.areaMult || 1);    // 0.6 of range (0.5 before the Phase 2 tuning)
  const lim = lineOn() ? 1e9 : Math.min(W, H) / 2 / zoomNormal(p) - 20;       // release 4.0: a ring never leaves the screen of the Normal view
  const oR = (E && E.outerR) || (f && f.outerR); if (!oR) { const r = Math.min(base, lim); return [r, r]; }
  const out = Math.min(base * oR, lim), inn = Math.min(base * ((E && E.innerR) || f.innerR), out * 0.64); if (!E) return [inn, out];
  const lo = inn * (E.close || 1), m = (lo + out) / 2, h = (out - lo) / 2 * Math.cos(G.time * E.weave); return [E.close ? inn : m - h, m + h];     // Halo of Ruin: the rings swing through each other. Citadel: the outer one through the wall, which stays
}
function updateOrbs(dt) {
  const p = G.player, w = getW(p, 'orbit');
  if (!w) { G.orbs.length = 0; G.ring = G.ring2 = 0; return; }
  const f = phase2Fork(w), E = evoOf(w), S = wStats(w, p), R = orbRings(w, p), kb = KB_BASE * WEAPONS.orbit.kb, id = (w.fork || '') + (E ? 'E' : '');
  if (G.orbs.length !== S.n || G.orbs._fork !== id) { G.orbs = phase2OrbLayout(w, S.n); G.orbs._fork = id; }
  const spin = 2.4 * p.fireRateMult * Math.max(1, p.moveSpeed / p.speed0) * ((E && E.spinMul) || (f && f.spinMul) || 1);   // fire rate spins the orbs faster, and so does a ship that got faster in this run
  const again = 0.28 * 2.4 / spin;                                 // … and a faster ring strikes the same foe again sooner (until 4.0.1 never below 0.28 s: many orbs gained nothing from speed)
  for (const o of G.orbs) {
    o.a += dt * spin * (o.outer ? -f.outerSpin : 1);       // Twin Orbit: the outer ring turns the other way at 0.8×
    const r = o.outer ? R[1] : R[0];
    o.x = p.x + Math.cos(o.a)*r;
    o.y = p.y + Math.sin(o.a)*r;
  }
  G.ring = f && f.block ? R[0] : 0; G.ring2 = G.ring && E ? R[1] : 0;       // the wall of the Bulwark Ring, the second closed ring of the Citadel
  if (G.ring) wallBlock(p, G.ring, f.block, Arms.kindOf(w));
  for (const e of G.enemies) {
    if (e.dead) continue;
    e.orbCD -= dt;
    if (e.orbCD > 0) continue;
    let hx = 0, hy = 0, hit = false; const a = Math.atan2(e.y-p.y, e.x-p.x);
    if (G.ring2) { const d = Math.hypot(e.x - p.x, e.y - p.y); for (const r of R) if (!hit && Math.abs(d - r) < 15 + e.r) { hit = true; hx = p.x + Math.cos(a) * r; hy = p.y + Math.sin(a) * r; } }
    else for (const o of G.orbs) if (dist2(o.x,o.y,e.x,e.y) < (18+e.r)*(18+e.r)) { hit = true; hx = o.x; hy = o.y; break; }
    if (!hit) continue;
    const { dmg:d, crit } = rollDamage(S.dmg);
    DSRC = 'orbit'; fxHitAng = Math.atan2(hy-e.y, hx-e.x); dealDamage(e, d, Math.cos(a)*kb, Math.sin(a)*kb, crit); DSRC = fxHitAng = null;
    e.orbCD = again;
  }
}
function phase2OrbLayout(w, count) {                          // count orbs: ring, colour and size of each
  const f = phase2Fork(w), twin = f && f.id === 'twin', bul = f && f.id === 'bulwark';
  const inner = twin ? Math.ceil(count / 2) : count, outer = count - inner;
  return Array.from({length:count}, (_, i) => {
    const out = twin && (i % 2 === 1), j = twin ? Math.floor(i / 2) : i, n = out ? outer : inner;
    const col = w.evolved ? (out ? '#ff9a3c' : bul ? '#fff1a8' : '#ffcf3a') : (out ? f.color : bul ? f.color : '#8a5bff');
    return { a:(j / n) * TAU + (out ? Math.PI / n : 0), outer:out, col, sz:bul ? (w.evolved ? 15 : 13) : (w.evolved ? 14 : 11) };
  });
}
function wallBlock(p, r, chance, k) {                        // the wall of light from orb to orb: one throw for every hostile shot in its life, whichever way it meets the wall
  for (const b of G.ebullets) {
    if (b.dead || b.wl || Math.abs(Math.hypot(b.x - p.x, b.y - p.y) - r) > b.r + 11) continue;
    b.wl = 1; if (Math.random() >= chance) continue;
    b.dead = true; Arms.hit(k, b.x, b.y, Math.atan2(b.y - p.y, b.x - p.x), false, 14); FX.sparkle(b.x, b.y, '#ffffff');
  }
}

// ---- Aegis Shield: a charge blocks one hit whole; its form decides what a blocked hit sets off
let HBY = null;                                               // whoever deals the hit that hurtPlayer is told of: a foe or its shot
const MIRROR = { name:'mirror', speed:520, color:'#39e3ff', kb:0.5 };
function shieldRegenInterval(p) { const w = getW(p, 'shield'); return w ? wStats(w, p).cd : 6; }
function updateShield(dt) {
  const p = G.player, w = getW(p, 'shield');
  if (!w) { p.shieldMax = 0; p.shield = 0; return; }
  const S = wStats(w, p); p.shieldMax = S.n;
  if (p.shield == null || p.shield > p.shieldMax) p.shield = p.shieldMax;
  if (p.shield < p.shieldMax || p.ram > 0) {                // p.ram: the foes that the charge in use has thrown aside (Ram Plate)
    p.shieldCD = (p.shieldCD || S.cd) - dt;
    if (p.shieldCD <= 0) { if (p.shield < p.shieldMax) p.shield++; else p.ram = 0; p.shieldCD = S.cd; Arms.charge(p, w); }
  } else p.shieldCD = S.cd;
  if (p.comet > 0) cometTick(p, w, S, dt);
  const E = evoOf(w); p.hot = !!(E && E.full && p.shield >= E.full && !(p.comet > 0));      // the bow glows: the next ram starts the comet
}
function mirrorShot(b, p, dmg, k) {                           // a hostile shot turns round and flies at whoever fired it
  const s = b.src && !b.src.dead && b.src.hp > 0 ? b.src : nearestEnemy(b.x, b.y, 700), a = s ? Math.atan2(s.y - b.y, s.x - b.x) : Math.atan2(-b.vy, -b.vx);
  b.dead = true; DSRC = 'shield'; fireBullet(b.x, b.y, a, MIRROR, dmg, { r:8, pierce:1, life:1.8, tgt:s, turn:9, k, mute:true }); DSRC = null;
}
function shieldForm(p, w, ang, by) {                          // a hit was blocked. ang: where it came from, by: the foe or the shot
  const f = phase2Fork(w), foe = by && by.maxHp != null, shot = by && !foe; if (!f || ang == null) return;
  if (f.rams && foe && !by.dead && (p.moving || lineOn())) {       // Ram Plate: whoever touches the side or the stern of the flying ship is thrown off too, and takes all that is left of the charge in one blow
    const g = ang - p.face, n = f.rams - (p.ram | 0); p.ram = 0; throwOff(p, w, by, Math.atan2(Math.sin(g), Math.cos(g)), f.hurl, f.safe, n); return;
  }
  if (f.id !== 'mirror') return;
  const E = evoOf(w), S = wStats(w, p), k = Arms.kindOf(w);
  if (shot) mirrorShot(by, p, S.dmg, k);
  if (E) {                                                   // Riposte Field: a half circle of a wave to where the hit came from
    const q = { x: p.x, y: p.y, a: ang, t: 0, T: E.waveT, r: p.r, R: firingRange(p) * E.wave * (p.areaMult || 1), dmg: S.dmg, hurl: E.hurl, k, hit: new Set() }; G.fronts.push(q); Arms.wave(k, q); G.shake = Math.max(G.shake, 6);
  } else if (foe && !by.dead) { const q = rollDamage(S.dmg); DSRC = 'shield'; AKIND = k; dealDamage(by, q.dmg, Math.cos(ang) * KB_BASE * 2, Math.sin(ang) * KB_BASE * 2, q.crit); DSRC = AKIND = null; }
}
function updateFronts(dt) {                                   // the waves of the Riposte Field: every foe once, thrown back; hostile shots in their way turn round
  if (!G.fronts.length) return; const p = G.player;
  const by = (q, o, m) => { const x = o.x - q.x, y = o.y - q.y, r = q.r + m; return x * x + y * y < r * r && x * Math.cos(q.a) + y * Math.sin(q.a) > -m; };
  for (const q of G.fronts) {
    q.t += dt; const u = Math.min(1, q.t / q.T); q.r = p.r + (q.R - p.r) * u * (2 - u); DSRC = 'shield'; AKIND = q.k;
    for (const e of G.enemies) {
      if (e.dead || q.hit.has(e) || !by(q, e, e.r)) continue; q.hit.add(e);
      const a = Math.atan2(e.y - q.y, e.x - q.x), d = rollDamage(q.dmg); hurl(e, a, q.hurl); dealDamage(e, d.dmg, 0, 0, d.crit);
    }
    DSRC = AKIND = null; for (const b of G.ebullets) if (!b.dead && by(q, b, b.r)) mirrorShot(b, p, q.dmg, q.k);
  }
  G.fronts = G.fronts.filter(q => q.t < q.T);
}
function ramFoe(p, e, a) {                                    // Ram Plate: the bow of the flying ship strikes a foe and throws it aside. a: from the foe to the ship. true: this touch does no harm
  if (e.ramT > G.time) return true;
  const w = p.shield > 0 && !(p.comet > 0) ? getW(p, 'shield') : null, f = w && phase2Fork(w); if (!f || !f.rams || !(p.moving || lineOn())) return false;
  const d = Math.atan2(Math.sin(a + Math.PI - p.face), Math.cos(a + Math.PI - p.face)), E = evoOf(w); if (Math.abs(d) > f.bow) return false;
  if (E && p.shield >= E.full) { p.comet = E.comet; p.shield = Math.max(0, p.shield - E.cost); p.ram = 0; G.shake = Math.max(G.shake, 8); SFX.legend(); }           // Comet Hull: with three charges up
  else { p.ram = (p.ram | 0) + 1; if (e.boss || p.ram >= f.rams) { p.shield--; p.ram = 0; } SFX.hit(); }                                                          // a boss costs a whole charge …
  p.invuln = Math.max(p.invuln, f.grace);                   // the same short grace as after a blocked hit: a ship that keeps ramming is not torn at from the sides
  Arms.ram(Arms.kindOf(w), p, e, a + Math.PI); throwOff(p, w, e, d, f.hurl, f.safe, e.boss ? f.rams : 1); return true;                                                      // … and takes its five blows in one
}
function throwOff(p, w, e, d, far, safe, n) {                    // d: its angle off the bow. The foe flies off to that side like a skittle: whoever is in its way is struck too, even if the blow was its end
  const D = wStats(w, p).dmg, q = rollDamage(D * (n || 1)), a = p.face + (d < 0 ? -1 : 1) * (0.9 + 0.5 * Math.abs(d)), k = Arms.kindOf(w), m = hurl(e, a, far); e.ramT = G.time + safe;
  if (m > 30) { G.hurls.push({ e: null, x: Math.cos(a) * m * HURL, y: Math.sin(a) * m * HURL, px: e.x, py: e.y, r: e.r, dmg: D * phase2Fork(w).knock, k, hit: new Set([e]) }); Arms.toss(k, e.x, e.y, a, m, e.r); }
  DSRC = 'shield'; AKIND = k; dealDamage(e, q.dmg, 0, 0, q.crit); DSRC = AKIND = null;
}
function cometTick(p, w, S, dt) {                             // Comet Hull: untouchable, faster, and whatever is in the way is thrown aside
  const E = evoOf(w); if (!E || !E.comet) { p.comet = 0; return; }
  p.comet -= dt; p.invuln = Math.max(p.invuln, 0.12);
  for (const e of G.enemies) {
    if (e.dead || e.cmT > G.time) continue; const r = E.r + e.r; if (dist2(p.x, p.y, e.x, e.y) > r * r) continue; e.cmT = G.time + E.tick;
    const g = Math.atan2(e.y - p.y, e.x - p.x) - p.face; throwOff(p, w, e, Math.atan2(Math.sin(g), Math.cos(g)), E.hurl, E.safe);
  }
}
// ===== end ARSENAL =====
function pointSegDist2(px,py,ax,ay,bx,by){
  const dx=bx-ax, dy=by-ay; const l2=dx*dx+dy*dy;
  let t = l2 ? ((px-ax)*dx+(py-ay)*dy)/l2 : 0; t=clamp(t,0,1);
  const cx=ax+t*dx, cy=ay+t*dy; return dist2(px,py,cx,cy);
}

// ------------------------------------------------------------------ ABILITIES (the former ULTIMATE weapons; Phase 3.5: fired by p35AbilityTick)
// the enemy with the most neighbours within R (best cluster to hit)
function densestPoint(R=150) {
  const arr = G.enemies; let best = null, bc = -1;
  for (const e of arr) { if (e.dead) continue;
    let c = 0; for (const o of arr) { if (!o.dead && dist2(e.x,e.y,o.x,o.y) < R*R) c++; }
    if (c > bc) { bc = c; best = e; }
  }
  return best;
}
function chainLightning(p, chains, dmg) {
  let from = { x:p.x, y:p.y }; const hit = new Set();
  for (let i = 0; i < chains; i++) {
    let best = null, bd = 520*520;
    for (const e of G.enemies) { if (e.dead || hit.has(e)) continue;
      const d = dist2(from.x,from.y,e.x,e.y); if (d < bd) { bd = d; best = e; } }
    if (!best) break;
    hit.add(best);
    G.beams.push({ x1:from.x, y1:from.y, x2:best.x, y2:best.y, life:0.18, color:'#3df0ff', k:'tempest', arc:1 });
    const { dmg:d, crit } = rollDamage(dmg);
    dealDamage(best, d, 0, 0, crit);
    from = { x:best.x, y:best.y };
  }
}
function uniqueFire(w, def, p) {
  if (G.var && G.var[w.key] && typeof p3bVariantFire === 'function' && p3bVariantFire(w, def, p)) return;   // Phase 3 · B variants
  const lvl = w.level, dm = p.damageMult;
  switch (w.key) {
    case 'tempest': {                                   // chain lightning burst
      const target = nearestEnemy(p.x, p.y); if (!target) { w._cd = 0.3; break; }
      Arms.cast('tempest', p.x, p.y); chainLightning(p, 4 + lvl*2, (40 + lvl*18) * dm); SFX.legend(); break;
    }
    case 'meteor': {                                    // delayed AoE on densest cluster
      const t = densestPoint() || nearestEnemy(p.x, p.y); if (!t) { w._cd = 0.3; break; }
      G.hazards.push({ type:'meteor', x:t.x, y:t.y, life:0.85, t:0, radius:150 + lvl*22,
                       dmg:(120 + lvl*45) * dm, done:false, dsrc:'meteor', k:'meteor' });
      SFX.boss(); break;
    }
    case 'singularity': {                               // black hole: pull + DoT + implode
      const t = densestPoint() || nearestEnemy(p.x, p.y); if (!t) { w._cd = 0.3; break; }
      G.hazards.push({ type:'blackhole', x:t.x, y:t.y, life:2.2, t:0, radius:150 + lvl*22,
                       dmg:(22 + lvl*8) * dm, pull:240, exploded:false, dsrc:'singularity', k:'singularity' });
      SFX.legend(); break;
    }
    case 'cryo': {                                      // freeze nearby + damage
      const radius = 180 + lvl*26, dur = 1.6 + lvl*0.35;
      let any = false;
      for (const e of G.enemies) { if (e.dead) continue;
        if (dist2(p.x,p.y,e.x,e.y) < radius*radius) {
          freezeEnemy(e, dur); any = true;
          const { dmg:d, crit } = rollDamage((16 + lvl*7) * dm); dealDamage(e, d, 0, 0, crit);
        } }
      Arms.cast('cryo', p.x, p.y, radius); if (any) G.shake = Math.max(G.shake, 6); SFX.hit(); break;
    }
    case 'chrono': {                                    // global slow
      G.slowT = Math.max(G.slowT, 2.5 + lvl*0.5);
      Arms.cast('chrono', p.x, p.y, 260); SFX.legend(); break;
    }
    case 'annihilate': {                                // screen-wide nuke
      const dmg = (90 + lvl*45) * dm;
      for (const e of G.enemies) { if (e.dead || !inView(e, 60)) continue;
        const { dmg:d, crit } = rollDamage(dmg); dealDamage(e, d, 0, 0, crit);
      }
      G.flash = 0.35; G.shake = 16; Arms.cast('annihilate', p.x, p.y, Math.max(W,H) * 0.62 / (G.zoom || 1)); SFX.legend(); break;
    }
    case 'goldrush': {                                  // periodic GOLD RUSH — bonus gold per kill
      G.goldRush = Math.max(G.goldRush||0, 6 + lvl*1.5);
      Arms.cast('goldrush', p.x, p.y, 220); G.flash = Math.max(G.flash, 0.12); SFX.legend();
      toast(ico('coin',16)+' GOLD RUSH! &nbsp;bonus gold per kill', 1800); break;
    }
  }
}
function updateHazards(dt) {
  const p = G.player;
  for (const hz of G.hazards) {
    hz.t += dt; hz.life -= dt; DSRC = hz.dsrc || null; AKIND = hz.k || null;   // Phase 3 · B: Gravity Well damage books to 'module'; meteor / black hole to their ultimate
    if (hz.type === 'blackhole') {
      for (const e of G.enemies) { if (e.dead) continue;
        if (dist2(hz.x,hz.y,e.x,e.y) < hz.radius*hz.radius) {
          const a = Math.atan2(hz.y-e.y, hz.x-e.x);
          e.x += Math.cos(a)*hz.pull*dt; e.y += Math.sin(a)*hz.pull*dt;
          e.hazCD -= dt; if (e.hazCD <= 0) { e.hazCD = 0.18;
            const { dmg:d, crit } = rollDamage(hz.dmg*0.25); dealDamage(e, d, 0, 0, crit); }
        } }
      if (hz.life <= 0 && !hz.exploded) { hz.exploded = true; if (hz.noImplode) { Arms.land(hz); continue; }   // Phase 3 · B White Hole
        for (const e of G.enemies) { if (e.dead) continue;
          if (dist2(hz.x,hz.y,e.x,e.y) < hz.radius*hz.radius) {
            const { dmg:d, crit } = rollDamage(hz.dmg*3); dealDamage(e, d, 0, 0, crit); } }
        Arms.land(hz); G.shake = 9;
      }
    } else if (hz.type === 'blaze') {                              // Solar Flare: whoever stands in it burns
      for (const e of G.enemies) if (!e.dead && dist2(hz.x, hz.y, e.x, e.y) < hz.radius * hz.radius) ignite(e, hz.dps, 'nova');
    } else if (hz.type === 'fuse') {                               // Volatile elite charge: detonates after its fuse
      if (hz.life <= 0 && !hz.done) { hz.done = true;
        FX.explosion(hz.x, hz.y, '#ff8a5b', 1.8); FX.shockwave(hz.x, hz.y, hz.radius, '#ffcf3a'); G.shake = Math.max(G.shake, 8); SFX.boss();
        if (dist2(hz.x, hz.y, p.x, p.y) < hz.radius*hz.radius && rlHit('blast', hz.src || 'volatile'))
          hurtPlayer(Math.min(hz.dmg, p.maxHp * TUNE.blastCap), Math.atan2(hz.y - p.y, hz.x - p.x));
      }
    } else if (hz.type === 'bmine') {                              // sector boss mine (1.2)
      updateBossMine(hz, p);
    } else if (hz.vl) {                                            // the Veil: rings and acid
      veilHazard(hz, p);
    } else if (hz.type === 'meteor') {
      if (hz.life <= 0 && !hz.done) { hz.done = true;
        for (const e of G.enemies) { if (e.dead) continue;
          if (dist2(hz.x,hz.y,e.x,e.y) < hz.radius*hz.radius) {
            const { dmg:d, crit } = rollDamage(hz.dmg); dealDamage(e, d, 0, 0, crit); } }
        Arms.land(hz); G.shake = 13;
      }
    }
  }
  DSRC = AKIND = null;
  G.hazards = G.hazards.filter(h => !((h.type==='blackhole'&&h.exploded) || (h.type==='blaze'&&h.life<=0) || ((h.type==='meteor'||h.type==='fuse'||h.type==='bmine'||h.vl)&&h.done)));
}

// ------------------------------------------------------------------ fx
function spawnText(x,y,txt,color,big=false){
  if (!SET.dmgNumbers && typeof txt === 'number') return;   // Settings: damage numbers off
  if (!big && G.texts.length >= 70) return;            // readability + fill-rate cap in huge crowds (crits always show)
  G.texts.push({x,y,txt,color,life:0.7,vy:-34,big,age:0});
}
// legacy effect helpers, now routed to the pooled FX engine (fx.js)
function burst(x,y,color,n){ FX.explosion(x, y, color, n>=26 ? 2.6 : n>=20 ? 1.6 : n<=6 ? 0.6 : 1); }
function ring(x,y,radius,color){ FX.shockwave(x, y, radius, color); }
// hit sparks: budgeted so 300 enemies under fire never spawn thousands of sparks
let fxHitBudget = 6, fxHitCol = null, fxHitAng = null;
const muzzleT = {};
function fxHit(e, crit) {
  if (fxHitBudget < 1 || e.hitFlash > 0.05) return;    // one spark burst per enemy per flash
  fxHitBudget -= 1;
  const p = G.player, k = armKind();
  const a = fxHitAng != null ? fxHitAng : Math.atan2(p.y - e.y, p.x - e.x), x = e.x + Math.cos(a)*e.r*0.7, y = e.y + Math.sin(a)*e.r*0.7;
  if (!k || !Arms.hit(k, x, y, a, crit, e.r)) FX.hit(x, y, crit ? '#ffcf3a' : (fxHitCol || e.color), a);     // every arm leaves its own mark
}
// sprite keys of the boss(es) a boss wave will bring (for background prewarming)
function bossKeysFor(w) {
  if (!isUltraWave(w)) return bossParts([sectorBossFor(w)]);
  const u = w / (BOSS_EVERY * (NORMAL_PER_ULTIMATE + 1)) - 1;
  let keys = ultraComboFor(u).keys;
  const U = MP().ultras; if (u < U.length) keys = [(u + (G.runSeed || 0)) % U.length];
  return bossParts(p3TwinKeys(w, keys).map(i => U[i]));
}
function prewarmBossFor(w) { if (isBossWave(w + 1)) Anim.boss(bossKeysFor(w + 1)); }     // its moving parts bake during the wave before

// ------------------------------------------------------------------ core update
function update(dt) {
  const p = G.player;
  G.time += dt;
  dragUpdate(dt); rlTick(dt);
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt*40);
  if (G.goldRush > 0) G.goldRush = Math.max(0, G.goldRush - dt);

  // movement
  const mv = moveVector();
  p.moving = !!(mv.x || mv.y);
  if (mv.x || mv.y) {
    // rotate toward the input direction at a fixed turn rate instead of snapping
    let d = Math.atan2(mv.y, mv.x) - p.face;
    while (d >  Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    const step = TURN_RATE * dt;
    p.face += Math.abs(d) <= step ? d : Math.sign(d) * step;
    if (p.face >  Math.PI) p.face -= TAU; else if (p.face < -Math.PI) p.face += TAU;
  }
  const hasteK = (G.hasteT > 0 ? 1.20 : 1) * (p.comet > 0 ? 1.35 : 1);          // Phase 3 · B Haste Field; Comet Hull
  p.x += mv.x * p.moveSpeed * hasteK * dt;
  p.y += mv.y * p.moveSpeed * hasteK * dt;
  const line = lineOn(); if (line) { lineTick(p, mv, dt); linePilot(p); }   // release 3.1: the bonus map's fixed field
  // visual roll into turns (smoothed turn rate of the facing angle) + eased engine power
  if (!line) { let dA = p.face - (p._lastFace == null ? p.face : p._lastFace); dA = Math.atan2(Math.sin(dA), Math.cos(dA)); p._lastFace = p.face;
    const tgt = clamp(dA / Math.max(dt, 1e-4) / (TURN_RATE * 0.55), -1, 1);
    p.bank = (p.bank || 0) + (tgt - (p.bank || 0)) * Math.min(1, dt * 10);
    p.thr = (p.thr == null ? 0.35 : p.thr) + ((p.moving ? 1 : 0.35) - (p.thr == null ? 0.35 : p.thr)) * Math.min(1, dt * 6);
    if (p.moving) {
      const key = p.sprite || 'player', sz = p.r * 3.0, rot = p.face + Math.PI/2, en = (Sprites.engines && Sprites.engines(key)) || [];
      let nx = 0, ny = 0.42;
      if (en.length) { nx = 0; ny = 0; for (const n of en) { nx += n.x; ny += n.y; } nx /= en.length; ny /= en.length; }
      const c = Math.cos(rot), sn = Math.sin(rot), lx = nx*sz, ly = ny*sz;
      FX.thruster(p.x + lx*c - ly*sn, p.y + lx*sn + ly*c, p.face + Math.PI, P4C.trail ? P4C.trail[(FX.dice() * P4C.trail.length) | 0] : '#ff9a3c', 0.8);
    } }

  // regen + invuln + ultimate timers
  if (p.regen) p.hp = Math.min(p.maxHp, p.hp + p.regen*dt);
  if (p.invuln > 0) p.invuln -= dt;
  if (G.slowT > 0) G.slowT -= dt;
  if (G.flash > 0) G.flash -= dt;
  G.zoom += (zoomFor(p) - G.zoom) * Math.min(1, dt*4);   // the chosen view (Normal / Wide)

  // camera follows
  if (line) { G.camX = -W/2; G.camY = -H/2; } else {
    G.camX += (p.x - W/2 - G.camX) * Math.min(1, dt*12);
    G.camY += (p.y - H/2 - G.camY) * Math.min(1, dt*12);
  }

  // wave progression — advances on a timer; boss waves hold until cleared
  updateWaves(dt);

  if (line) lineSpawn(dt); else { spawnWave(dt); relocateStragglers(dt); }
  updateWeapons(dt);
  updateHazards(dt);

  // enemies
  const slowMul = G.slowT > 0 ? 0.4 : 1;
  const vK = viewK(), rushV = vK < 0.97 ? spawnRange() * (1 - vK) / VIEW_RUSH_T : 0;   // Wide view: newcomers cross the extra distance in this time (0: no rush)
  for (const e of G.enemies) {
    if (e.dead || e.host) continue;                          // host: a serpent's body part moves with its head (veilBodyMove)
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.frozen > 0) { e.frozen -= dt; if (e.frozen <= 0) { Arms.thaw(e.x, e.y, e.r); if (e.boss) e.frzImm = BOSS_FREEZE.immune; } }   // a boss thaws into a short immunity
    else if (e.frzImm > 0) e.frzImm -= dt;
    if (e.sunderT > 0) e.sunderT -= dt;                     // Sunder Pulse debuff timer (PHASE 2 · B)
    // burn DoT (Solar Flare) — ticks every half second
    if (e.burnT > 0) {
      e.burnT -= dt; e.burnTick -= dt;
      if (e.burnTick <= 0) { e.burnTick = 0.5; DSRC = e.burnBy || 'nova'; AKIND = 'burn'; dealDamage(e, e.burnDps*0.5); DSRC = AKIND = null; if (e.dead) continue; }
    }
    if (e.affix) {                                           // elite affix upkeep
      e.sinceHit = (e.sinceHit || 0) + dt;
      if (e.affix === 'regenerating' && e.sinceHit > 1.5 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.05 * dt);
      else if (e.affix === 'shielded' && e.sinceHit > 2.5 && e.shield < e.shieldMax) e.shield = Math.min(e.shieldMax, e.shield + e.shieldMax * 0.35 * dt);
    }
    const a = Math.atan2(p.y-e.y, p.x-e.x);
    const move = (e.frozen > 0 ? 0 : 1) * slowMul * phase2SunderSlow(e);   // frozen = stopped; chrono / Sunder = slowed
    let go = move;
    if (e.inb) {                                            // Wide view: a newcomer hurries from the screen edge to where the normal view spawns it
      const d = Math.hypot(p.x - e.x, p.y - e.y) / e.inb;
      if (d > 1.02 && rushV) go *= 1 + rushV / Math.max(20, e.spd) * Math.min(1, (d - 1) * 4); else e.inb = 0;
    }

    if (e.arr && bossIn(e, p, dt, move * dt, line)) { /* it comes in */ }
    else if (line) { if (e.boss) lineBossMove(e, p, dt, move * dt); else lineMove(e, p, dt, a, move * dt); if (e.dead) continue; }
    else if (e.ai) {                                         // the Veil: they swim
      veilMove(e, p, dt, a, go, move * dt);
    } else if (e.dash) {
      // charger: approach -> wind-up (telegraph) -> high-speed dash
      if (e.dashState === 'dash') {
        e.dashT -= dt;
        e.x += e.dvx*dt*slowMul; e.y += e.dvy*dt*slowMul;
        if (e.dashT <= 0) { e.dashState = 'approach'; e.dashCD = rand(2, 3.5) * (e.dashK || 1); }
      } else if (e.dashState === 'telegraph') {
        e.dashT -= dt;                                       // winds up in place
        if (e.dashT <= 0 && e.frozen <= 0) { e.dashState = 'dash'; e.dashT = 0.45; const sp = 540; e.dvx = Math.cos(a)*sp; e.dvy = Math.sin(a)*sp; }
      } else {
        e.x += Math.cos(a)*e.spd*dt*go; e.y += Math.sin(a)*e.spd*dt*go;
        e.dashCD -= dt*move;
        if (e.dashCD <= 0 && dist2(e.x,e.y,p.x,p.y) < 380*380) { e.dashState = 'telegraph'; e.dashT = 0.5; }
      }
      e.x += e.knock.x*KD.knockS; e.y += e.knock.y*KD.knockS;
    } else {
      const sp = e.spd * (e.spdMul == null ? 1 : e.spdMul);              // ultimate chargers lunge fast
      e.x += Math.cos(a)*sp*dt*go + e.knock.x*KD.knockS;
      e.y += Math.sin(a)*sp*dt*go + e.knock.y*KD.knockS;
    }
    e.knock.x *= KD.knockF; e.knock.y *= KD.knockF;   // time-based decay (frame-rate & speed-tier independent)

    // ultimate boss attack patterns
    if (e.boss && !(e.arr && e.arr.k < 0)) bossWild(e, dt);
    if (e.arr && bossHush(e, dt, a)) { /* no attack before it has been seen */ }
    else if (e.ultra && e.frozen <= 0) updateUltraAttack(e, p, dt, a);
    else if (e.bp && e.frozen <= 0) updateBossPattern(e, p, dt, a);   // sector boss pattern (1.2)

    if (e.segs) veilBodyMove(e, p, dt);

    // healer — periodically restores HP to nearby enemies (prioritize killing it!)
    if (e.heals && e.frozen <= 0) {
      e.healCD -= dt;
      if (e.healCD <= 0) {
        e.healCD = 3; let healed = false;
        for (const o of G.enemies) {
          if (o.dead || o === e || o.hp >= o.maxHp) continue;
          if (!o.boss && dist2(e.x,e.y,o.x,o.y) < 170*170) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp*(o.elite ? 0.05 : 0.12)); healed = true; }
        }
        if (healed) { ring(e.x, e.y, 170, '#34e07a'); FX.heal(e.x, e.y); }
      }
    }
    // shooter behavior (frozen enemies can't shoot)
    if (e.shoots && e.frozen <= 0) {
      e.shootCD -= dt;
      if (e.shootCD <= 0 && (line ? e.y > -LN.H/2 : dist2(e.x,e.y,p.x,p.y) < 520*520)) {
        e.shootCD = rand(1.8,3);
        G.ebullets.push({ x:e.x, y:e.y, vx:Math.cos(a)*220, vy:Math.sin(a)*220, r:7, dmg:e.dmg*0.6, life:line ? 7 : 4, src:e });
      }
    }
    // contact damage (dashing/charging enemies hit much harder)
    if (dist2(e.x,e.y,p.x,p.y) < (e.r+p.r)*(e.r+p.r)) {
      if (ramFoe(p, e, a)) continue;                        // Ram Plate
      if (line && (!e.boss || lineMoves(e))) { if (!e.boss) lineTouch(e, p, a); continue; }
      const cm = (e.dashState==='dash' ? 2.4 : 1) * ((e.spdMul||1) > 1 ? 1.8 : 1);
      rlHit('contact', e); HBY = e; hurtPlayer(e.dmg*dt*1.4 * cm, Math.atan2(e.y - p.y, e.x - p.x), true); HBY = null;   // contact = damage stream
    }
  }

  if (MP().ix) veilTick(dt);

  // player bullets
  for (const b of G.bullets) {
    if (b.homing) {
      if (b.twirl > 0) {
        b.twirl -= dt;                               // twirl/circle phase — lingers before hunting
        const sp = Math.hypot(b.vx, b.vy);
        const na = Math.atan2(b.vy, b.vx) + b.spin * dt;
        b.vx = Math.cos(na)*sp; b.vy = Math.sin(na)*sp;
      } else seek(b, p, dt);                         // finds targets at 3x plasma range
    } else if (b.tgt) seek(b, p, dt);                // a pellet that leapt, a shot sent back
    b.x += b.vx*dt; b.y += b.vy*dt; b.life -= dt;
    if (b.life <= 0) { b.dead = true; continue; }
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (dist2(b.x,b.y,e.x,e.y) < (b.r+e.r)*(b.r+e.r)) {
        // pierce fix (spec §6.1): a bullet hits each enemy at most once, independent of the frame rate
        if (b.hitSet && b.hitSet.has(e)) continue; (b.hitSet || (b.hitSet = new Set())).add(e);
        DSRC = b.src || null;
        const _m = Math.hypot(b.vx, b.vy) || 1, _ki = KB_BASE * (b.kb || 0), kx = b.vx/_m*_ki, ky = b.vy/_m*_ki;
        fxHitAng = Math.atan2(-b.vy, -b.vx); fxHitCol = b.emoji ? '#ff9a3c' : b.color; AKIND = b.k || null;
        const dmg = b.dmg * (b.near && (b.l0 - b.life) * _m < b.near ? b.nearK : 1) * (b.deep ? deeper(b, e) : 1);      // Scatter Cannon: its forms are twice as hard up close; Kingslayer: deeper with every hit
        dealDamage(e, dmg, kx, ky, b.crit);
        fxHitAng = null; fxHitCol = null;
        // explosive rounds: detonate on impact, splashing 60% damage. Shrapnel Storm leaps on and explodes again
        if (b.blast) {
          Arms.burst(b.k, b.x, b.y, b.blast);
          for (const o of G.enemies) {
            if (o.dead || o === e) continue;
            if (dist2(b.x,b.y,o.x,o.y) < b.blast*b.blast) dealDamage(o, dmg*0.6);
          }
          DSRC = AKIND = null; if (!(b.leaps > 0 && leap(b, e))) b.dead = true; break;
        }
        DSRC = AKIND = null;
        if (b.subs) { breakUp(b, e); b.dead = true; break; }
        if (b.leaps > 0 && leap(b, e)) break;        // on to the next foe
        if (b.pierce > 0) { b.pierce--; } else { b.dead = true; break; }
      }
    }
  }
  if (NEWB.length) { for (const b of NEWB) G.bullets.push(b); NEWB.length = 0; }

  // enemy bullets
  for (const b of G.ebullets) {
    if (b.dead) continue;                             // stopped by a ring or a shield in this very moment
    b.x += b.vx*dt; b.y += b.vy*dt; b.life -= dt;
    if (b.life <= 0) { b.dead = true; continue; }
    if (dist2(b.x,b.y,p.x,p.y) < (b.r+p.r)*(b.r+p.r)) { rlHit('bullet', b.src); HBY = b; hurtPlayer(b.dmg, Math.atan2(-b.vy, -b.vx)); HBY = null; b.dead = true; }
  }

  // beams fade
  for (const bm of G.beams) bm.life -= dt;

  // gems (xp) pickup + magnet
  const pr = p.pickupRange, pr2 = pr*pr;
  for (const g of G.gems) {
    g.x += g.vx*KD.itemS; g.y += g.vy*KD.itemS; g.vx*=KD.itemF; g.vy*=KD.itemF;
    const d2 = dist2(g.x,g.y,p.x,p.y);
    if (d2 < pr2*2.4) {
      const a = Math.atan2(p.y-g.y, p.x-g.x), pull = 320;
      g.x += Math.cos(a)*pull*dt; g.y += Math.sin(a)*pull*dt;
    }
    if (d2 < (p.r+8)*(p.r+8)) { g.dead = true; FX.gemPop(g.x, g.y); gainXP(g.xp); }
  }
  // coins pickup
  for (const c of G.coins) {
    c.x += c.vx*KD.itemS; c.y += c.vy*KD.itemS; c.vx*=KD.itemF; c.vy*=KD.itemF;
    const d2 = dist2(c.x,c.y,p.x,p.y);
    if (d2 < pr2*2.4) {
      const a = Math.atan2(p.y-c.y, p.x-c.x), pull = 340;
      c.x += Math.cos(a)*pull*dt; c.y += Math.sin(a)*pull*dt;
    }
    if (d2 < (p.r+8)*(p.r+8)) { c.dead = true; FX.coinPop(c.x, c.y); G.runCoins += c.v * p.coinMult; SFX.coin(); }
  }

  if (line) { lineLoot(dt); linePilot(p); }
  p2UpdateCaches(dt);                     // Phase 2: cache pickups + Chain Reactor queue
  p3bUpdate(dt);                          // Phase 3 · B: Haste Field timer, Nanite Leech bank, Gravity Well

  // particles & text
  FX.update(dt); Arms.update(dt);
  fxHitBudget = Math.min(8, fxHitBudget + dt * 90);
  for (const t of G.texts) { t.y += t.vy*KD.textS; t.vy*=KD.textF; t.life-=dt; t.age = (t.age||0) + dt; }

  // cull
  G.enemies = G.enemies.filter(e=>!e.dead);
  G.bullets = G.bullets.filter(b=>!b.dead);
  G.ebullets= G.ebullets.filter(b=>!b.dead);
  G.gems    = G.gems.filter(g=>!g.dead);
  G.coins   = G.coins.filter(c=>!c.dead);
  G.texts   = G.texts.filter(t=>t.life>0);
  G.beams   = G.beams.filter(b=>b.life>0);

  updateHUD();
}

function hurtPlayer(amount, srcAng, dot) {
  const p = G.player;
  if (p.invuln > 0) return;
  // Aegis Shield: a charge fully blocks the hit (projectile or contact), then a brief grace window
  if (p.shield > 0) {
    const sw = getW(p, 'shield');
    p.shield--; p.shieldCD = shieldRegenInterval(p); p.invuln = 0.35;
    Arms.block(p, sw, srcAng); SFX.hit();
    if (sw) shieldForm(p, sw, srcAng, HBY);
    return;
  }
  amount *= MP().dmgK || 1;              // release 3.0: a map's own factor (none on the Frontier)
  p.hp -= amount;
  p3NoteHit();                          // Phase 3 run log v3: sector HP floor, boss pattern hits
  if (dot) {                            // contact stream: no i-frames (frame-rate independent), but a hurt
    p.dotFx = (p.dotFx || 0) + amount;  // cue every ~5% max HP so sustained contact still reads
    if (p.dotFx >= p.maxHp * 0.05) { p.dotFx = 0; G.shake = Math.max(G.shake, 4); SFX.hurt(); }
  } else if (amount > 2) { p.invuln = 0.4; G.shake = Math.max(G.shake, 6); SFX.hurt(); }
  if (p.hp <= 0) {
    if (p2Phoenix(p) || passiveRevive(p)) return;      // Phase 2: Phoenix Matrix module (once per run); release 4.0.2: the passive Revive
    p.hp = 0;
    gameOver();   // (the paid Guardian Angel auto-revive was retired in the v2 store pivot)
  }
}
function gainXP(n) {
  const p = G.player;
  const got = n * p.xpMult;
  p.xp += got;
  G.runXp = (G.runXp || 0) + got;          // tracks XP actually earned this run
  // Crossing several thresholds at once (boss gem showers, big single gems) queues one
  // card pick PER level; they're presented one at a time so no level-up is ever skipped.
  const lv0 = p.level;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext; p.level++; p.xpNext = xpForLevel(p.level);
    G.pendingLevels++;
  }
  if (p.level > lv0) FX.levelUp(p.x, p.y);
  if (G.pendingLevels > 0 && G.state !== 'levelup' && G.state !== 'cache') openLevelUp();
}
function updateHUD() {
  const p = G.player;
  $('hpFill').style.width = clamp(p.hp/p.maxHp*100,0,100) + '%';
  $('hpText').textContent = Math.ceil(p.hp) + '/' + Math.ceil(p.maxHp);
  const lf = livesLeft(p), le = $('hpLives'); if (le._n !== lf) { le._n = lf; le.innerHTML = ico('heart', 13).repeat(lf); }      // a heart for every life still on board
  $('xpFill').style.width = clamp(p.xp/p.xpNext*100,0,100) + '%';
  $('xpText').textContent = 'Lv ' + p.level;
  $('timeText').textContent = mmss(G.time);
  $('coinRun').textContent = fmt(Math.round(G.runCoins));   // same rounding as game over / banked coins
  $('killText').textContent = G.kills;
  const wc = $('waveChip'); if (wc) wc.textContent = G.wave;
  expHudTick();                                  // expedition progress + controls hint (1.1/1.5)
  if (TH.id && TH.hud) TH.hud(p, G);             // a printed look words the HUD itself
}

// ------------------------------------------------------------------ rendering
// ---- render helpers -------------------------------------------------------------
function rrectPath(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, h / 2, w / 2));
  c.beginPath();
  if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
const AO = { t:0, p:null, view:[0, 0, 0, 0], slow:1, level:0, lite:false, prn:false, state:'' };      // what anim.js needs to know about a picture
const BIG_SHADOW = { tank:1, brute:1, splitter:1, f_marauder:1, f_ion:1, f_ram:1, f_maw:1, f_forge:1, f_eye:1, u_overlord:1, u_warden:1, u_colossus:1, u_leech:1,
  urchin:1, shellback:1, nautilus:1, grasper:1, b_matron:1, b_tyrant:1, b_serpent:1, b_dread:1, b_brood:1, b_lantern:1, v_leviathan:1, v_kraken:1, v_queen:1 };
// Menu hero: the equipped ship showcased inside #menuHero's rect, painted on the main canvas.
var heroState = { rect: null, dirty: true, t: 0, key: null };
function heroRectRefresh() {
  const el = $('menuHero'), m = $('menu');
  heroState.rect = null;
  if (!el || !m || m.classList.contains('hidden')) return;
  const r = el.getBoundingClientRect();
  if (r.width > 8 && r.height > 8) heroState.rect = { x: r.left, y: r.top, w: r.width, h: r.height };
}
function drawMenuHero(t) {
  const now = performance.now();
  if (heroState.dirty || now - heroState.t > 400) { heroState.dirty = false; heroState.t = now; heroRectRefresh(); }
  const r = heroState.rect; if (!r || !Sprites.drawHero) return;
  const key = p3bShipSprite(save.ship);                 // Phase 3 · B: the equipped paint (base when none)
  // NOTE: no Sprites.prewarmHero() here: drawHero() already bakes the hi-res variant in 7 ms per-frame slices,
  // and running both at once trips a null-callback race inside sprites.js (prewarmHero's timer step).
  heroState.key = key;
  const size = Math.min(r.w * 0.78, r.h * 0.74);
  Sprites.drawHero(ctx, key, r.x + r.w / 2, r.y + r.h * 0.45, size, t);
}

const AR = { rt: 0, p: null, uk: 1, calm: false, view: [0, 0, 0, 0], slow: 0, haste: 0, rush: 0, v: null, hz: null, ring: 0, ring2: 0 };     // what arms.js is told for a picture
const SEEN = [];                                    // the hostile shots of this picture
function render() {
  ctx.clearRect(0,0,W,H);
  const rt = performance.now() * 0.001;              // real time: visual flicker only
  // living backdrop + hero ship behind the menu and any menu-opened overlay (shops/stats/goals)
  if (G.state === 'menu') { if (!TH.id) { Space.draw(ctx, W, H, rt); drawMenuHero(rt); } return; }   // a printed menu covers the canvas

  let sx = 0, sy = 0;
  if (G.shake > 0 && !SET.reducedFx) { sx = FX.rnd(-G.shake,G.shake); sy = FX.rnd(-G.shake,G.shake); }
  const ox = -G.camX + sx, oy = -G.camY + sy + Stage.jolt;
  const line = lineOn();
  Space.drawPlay(ctx, W, H, G.camX, G.camY - (line ? LN.scroll : 0), rt, G.sector || 0);   // parallax sector backdrop (screen-space)
  Stage.begin({ w:W, h:H, z:G.zoom, ox, oy, t:G.time, line }); Stage.sky(ctx);                   // a boss on its way in, or falling (stage.js): its colour in the sky

  const p = G.player, Z = G.zoom;
  const vx0 = W/2 - W/2/Z, vx1 = W/2 + W/2/Z, vy0 = H/2 - H/2/Z, vy1 = H/2 + H/2/Z;   // visible world rect (screen units)
  const wide = viewK() < 0.97, tk = wide ? Math.pow(Z, -0.6) : 1;   // Wide view: numbers and bars shrink less than the ships,
  const uk = wide ? Math.pow(Z, -0.28) : 1;                         // and ships, pickups and shots less than the space between them (looks only: hits use the true size)
  // ---- world layer (zoomed around the player) ----
  ctx.save();
  ctx.translate(W/2, H/2); ctx.scale(Z, Z); ctx.translate(-W/2, -H/2);

  // firing-range indicator: hairline + slowly drifting tick ring (where your shots stop)
  const rr = firingRange(p), pxr = p.x+ox, pyr = p.y+oy;
  if (TH.id) TH.rangeRing(ctx, pxr, pyr, rr, rt, Z, wide); else {
  ctx.save();
  ctx.lineWidth = 1/Z; ctx.strokeStyle = wide ? 'rgba(150,205,255,0.13)' : 'rgba(150,205,255,0.07)';
  ctx.beginPath(); ctx.arc(pxr, pyr, rr, 0, TAU); ctx.stroke();
  const seg = rr * TAU / 72;
  ctx.setLineDash([seg * 0.18, seg * 0.82]); ctx.lineDashOffset = -rt * 6;
  ctx.lineWidth = 2/Z; ctx.strokeStyle = wide ? 'rgba(150,215,255,0.34)' : 'rgba(150,215,255,0.16)';
  ctx.beginPath(); ctx.arc(pxr, pyr, rr, 0, TAU); ctx.stroke();
  ctx.setLineDash([]); ctx.restore();
  }

  if (line) drawLineField(ox, oy);
  FX.draw(ctx, ox, oy, 'under');                        // scorch decals + floor light
  AR.rt = rt; AR.p = p; AR.uk = uk; AR.calm = !!SET.reducedFx; AR.view[0] = vx0; AR.view[1] = vx1; AR.view[2] = vy0; AR.view[3] = vy1; AR.slow = G.slowT; AR.haste = G.hasteT || 0; AR.rush = G.goldRush || 0; AR.v = G.var || null; AR.hz = G.hazards; AR.ring = G.ring || 0; AR.ring2 = G.ring2 || 0;
  Arms.begin(AR); Arms.under(ctx, ox, oy);              // the arms (arms.js): craters, ice, the clock

  // pickups (culled)
  for (const g of G.gems) { const x = g.x+ox, y = g.y+oy; if (x < vx0-12 || x > vx1+12 || y < vy0-12 || y > vy1+12) continue; Sprites.draw(ctx, 'gem', x, y, 16*uk); }
  for (const c of G.coins) { const x = c.x+ox, y = c.y+oy; if (x < vx0-14 || x > vx1+14 || y < vy0-14 || y > vy1+14) continue; Sprites.draw(ctx, 'coin', x, y, 22*uk); }
  p2DrawCaches(ox, oy, rt);                                     // Phase 2 cache pickups

  // hazards (black holes / meteors / volatile fuses), under enemies
  for (const hz of G.hazards) drawHazard(hz, ox, oy);
  drawBossTelegraphs(ox, oy);                           // sector boss telegraphs / beams (1.2)

  if (MP().ix) drawVeilWakes(ox, oy);

  // enemies (anim.js poses and draws them; what is left of the fallen lies under the living)
  AO.t = G.time; AO.p = p; AO.view[0] = vx0; AO.view[1] = vx1; AO.view[2] = vy0; AO.view[3] = vy1; AO.slow = G.slowT > 0 ? 0.4 : 1; AO.level = QA.anim; AO.lite = !!SET.reducedFx; AO.prn = !!TH.id; AO.state = G.state; AO.pace = Stage.pace;
  Anim.begin(ctx, AO); Anim.wrecks(ctx, ox, oy);
  const bosses = [];
  const bigShadows = G.enemies.length < 60;             // silhouette cast shadows only while the field is light
  for (const e of G.enemies) {
    const push = e.boss ? Stage.shift(e) : null, rage = e.wild > 0 ? Math.min(1, 0.6 + 0.2 * e.wild) : 0, hot = rage && (SET.reducedFx ? 0.5 : 0.5 + 0.5 * Math.sin(rt * 9)), tr = rage && !SET.reducedFx ? 2.2 * rage : 0;      // out of control: it trembles and glows red
    const ex = e.x+ox + (push ? push[0] : 0) + (tr ? FX.rnd(-tr, tr) : 0), ey = e.y+oy + (push ? push[1] : 0) + (tr ? FX.rnd(-tr, tr) : 0), m = e.r*2;
    if (ex < vx0 - m || ex > vx1 + m || ey < vy0 - m || ey > vy1 + m) continue;   // zoom-aware cull
    let rot = 0;
    const key = e.sk || e.pk || e.type, see = e.ai === 'lure' ? 0.10 + 0.90 * (e.vis || 0) : e.boss ? Stage.fade(e) : 1;   // sk: a Veil boss's own sprite; an angler is almost invisible far away
    if (e.face && e.hd != null) rot = e.hd + Math.PI/2;   // the Veil: it looks where it swims
    else if (e.ultra) rot = G.time*0.12;                       // slow, heavy drift: lit frames keep the light world-fixed
    else if (e.boss) rot = G.time*0.22;
    else if (e.dash) rot = Math.atan2(p.y-e.y, p.x-e.x) + Math.PI/2;   // charger faces the player
    const sz = e.r*2.7, grow = uk > 1 && !e.boss && !e.ultra;
    rot = Anim.pose(e, key, ex, ey, sz, rot, grow ? uk : 1);
    if (grow) { ctx.save(); ctx.translate(ex, ey); ctx.scale(uk, uk); ctx.translate(-ex, -ey); }
    const part = !!e.boss && Stage.cut(ctx, e);                 // the Overlord comes out of its gate: what is not through yet is not to be seen
    if (BIG_SHADOW[key] && (e.boss || e.ultra || bigShadows)) Sprites.castShadow(ctx, key, ex, ey, sz, rot, 0.6 * see);
    else Sprites.shadow(ctx, ex, ey + e.r*0.5, e.r*2.3, e.r*1.0, see);   // contact shadow grounds the enemy
    if (e.affix) drawAffixUnder(e, ex, ey, p, rt);
    if (rage) FX.glow(ctx, ex, ey, e.r * (2.5 + 0.4 * hot), '#ff3a24', rage * (0.7 + 0.3 * hot));
    Anim.draw(ctx, see);
    if (rage) FX.glow(ctx, ex, ey, e.r * 1.7, '#ff2410', rage * (0.3 + 0.5 * hot));
    if (e.ai) drawVeilMark(e, ex, ey);
    if (e.hitFlash > 0) Anim.mask(ctx, clamp(e.hitFlash/0.08,0,1)*0.85);
    if (e.frozen > 0) { Anim.mask(ctx, 0.38); Arms.frost(ctx, e, ex, ey, e.r); }   // frost: pale silhouette, crystals (Permafrost: a block)
    if (e.burnT > 0) Arms.burn(ctx, e, ex, ey, e.r, rt);                           // Solar Flare: licking flames
    if (e.sunderT > 0) Arms.sunder(ctx, e, ex, ey, e.r, rt);                       // Sunder Pulse: a ring of broken glass
    if (e.dp) Arms.deep(ctx, e, ex, ey, e.r, rt);                                  // Kingslayer: how deep it burns already
    if (e.affix) drawAffixOver(e, ex, ey, rt);
    if (e.dash && e.dashState === 'telegraph') {              // wind-up warning
      const k = 0.5 + 0.5*Math.abs(Math.sin(G.time*38));
      FX.glow(ctx, ex, ey, e.r*1.9, '#ff4d5e', 0.35*k);
      ctx.save(); ctx.globalAlpha = 0.35 + 0.45*k; ctx.strokeStyle = '#ff4d5e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ex, ey, e.r+7, 0, TAU); ctx.stroke(); ctx.restore();
    }
    if (grow) ctx.restore();
    if (part) ctx.restore();
    if (e.boss) { if (!e.host) bosses.push(e); }
    else if (e.elite && e.hp < e.maxHp) drawMiniBar(e, ex, ey - (uk - 1)*e.r, tk);
  }

  // the pilot's arms (arms.js): bolts, missiles, wyverns, beams, dragons, orbs
  if (Arms.shots(ctx, G.bullets, ox, oy, uk, rt)) Arms.missiles(ctx, G.bullets, ox, oy, uk, rt);
  Arms.wyverns(ctx, G.wyv, ox, oy, uk, rt);
  Arms.beams(ctx, G.beams, ox, oy, rt);
  Arms.dragons(ctx, G.drg, ox, oy, uk, rt);
  Arms.orbs(ctx, G.orbs, getW(p, 'orbit'), ox, oy, uk, rt);

  // player ship: cast shadow, amber plume under the hull, lit hull with roll into turns
  const px = p.x+ox, py = p.y+oy, pk = p.sprite || 'player', prot = p.face + Math.PI/2, psz = p.r*3.0*uk, bank = p.bank || 0;
  Sprites.castShadow(ctx, pk, px, py, psz, prot, 0.55);
  Sprites.drawThrust(ctx, pk, px, py, psz, prot, p.thr == null ? 0.35 : p.thr, rt);
  Sprites.drawShip(ctx, pk, px, py, psz, prot, bank);
  if (p.invuln > 0 && p.invuln < 60) Sprites.drawMask(ctx, pk, px, py, psz, prot, 0.18 + 0.22*Math.abs(Math.sin(rt*22)), bank);
  Arms.gear(ctx, p, px, py, uk, rt); Arms.shield(ctx, p, getW(p, 'shield'), px, py, uk, rt);     // the prism, the breath of Nova Pulse, one plate for every charge

  FX.draw(ctx, ox, oy, 'over');                         // fire, flashes, sparks, shockwaves, debris, smoke
  Arms.over(ctx, ox, oy);                               // marks, blows, falling rocks, what turns over the ship

  ctx.restore(); Stage.over(ctx);                       // signs, light and dust of a boss: on the screen, in both views alike, under the hostile shots
  ctx.save(); ctx.translate(W/2, H/2); ctx.scale(Z, Z); ctx.translate(-W/2, -H/2);

  // hostile shots lie over all that the pilot fires (release 3.4): however much burns, they are seen
  if (G.ebullets.length) {
    const rMin = wide ? 4.4 / Z : 0, L = SEEN; L.length = 0;   // a shot never gets too small to see
    for (const b of G.ebullets) { const x = b.x+ox, y = b.y+oy; if (x < vx0-20 || x > vx1+20 || y < vy0-20 || y > vy1+20) continue; L.push(b); if (!TH.id) FX.bedEnemyBullet(ctx, x, y, Math.max(b.r, rMin)); }
    FX.batchBegin(ctx);
    for (const b of L) FX.drawEnemyBullet(ctx, b.x+ox, b.y+oy, Math.max(b.r, rMin), G.time);
    FX.batchEnd(ctx); L.length = 0;
  }

  if (wide) ctx.scale(tk, tk);
  for (const e of bosses) if (Stage.bar(e)) drawBossBar(e, (e.x+ox)/tk, (e.y+oy)/tk, vx0/tk, vx1/tk, vy0/tk, vy1/tk, tk);
  // floating damage numbers
  for (const t of G.texts) FX.drawText(ctx, (t.x+ox)/tk, (t.y+oy)/tk, t.txt, t.color, t.big, clamp(t.life*1.6,0,1), t.age||0);

  ctx.restore();   // ---- end world layer (back to screen space) ----
  if (G.dark > 0.01) drawVeilDark(ox, oy);                      // the Deep Lantern's darkness
  p2DrawCacheArrows(ox, oy, rt);                                // Phase 2: edge chevrons toward off-screen caches

  FX.drawVignette(ctx, W, H, p.hp / p.maxHp, rt);     // low-HP danger vignette
  // ultimate screen-space overlays (chrono slow tint + nuke flash)
  if (G.slowT > 0) { ctx.save(); ctx.fillStyle = 'rgba(138,91,255,0.10)'; ctx.fillRect(0,0,W,H); ctx.restore(); }
  if (G.flash > 0) { ctx.save(); ctx.globalAlpha = clamp(G.flash*2.6,0,1) * (SET.reducedFx ? 0.3 : 1); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,W,H); ctx.restore(); ctx.globalAlpha = 1; }

  // joystick (graphite glass base + ice knob)
  if (input.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(14,19,30,.35)'; ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(input.sx, input.sy, 52, 0, TAU); ctx.fill(); ctx.stroke();
    let dx=input.cx-input.sx, dy=input.cy-input.sy; const m=Math.hypot(dx,dy);
    if (m>52){dx=dx/m*52;dy=dy/m*52;}
    ctx.fillStyle = 'rgba(95,227,255,.30)'; ctx.strokeStyle = 'rgba(215,248,255,.65)';
    ctx.beginPath(); ctx.arc(input.sx+dx, input.sy+dy, 22, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
// Elite affix markers: emissive only, tinted by the type's signature hue, readable at a glance.
function drawAffixUnder(e, ex, ey, p, rt) {
  switch (e.affix) {
    case 'swift': {                                       // short speed streaks trailing away from the chase
      const a = Math.atan2(e.y - p.y, e.x - p.x), c = Math.cos(a), s = Math.sin(a), nx = -s, ny = c;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = e.color; ctx.lineCap = 'round'; ctx.lineWidth = TH.id ? 3 : 2;
      for (let i = -1; i <= 1; i++) {
        const off = i * e.r * 0.5, L = e.r * (i ? 0.9 : 1.4), st = e.r * 0.95 + ((rt * 90 + i * 17) % 10);
        ctx.globalAlpha = (i ? 0.35 : 0.55) * (TH.id ? 1.8 : 1);   // flat print: no light to add up
        ctx.beginPath(); ctx.moveTo(ex + c*st + nx*off, ey + s*st + ny*off); ctx.lineTo(ex + c*(st+L) + nx*off, ey + s*(st+L) + ny*off); ctx.stroke();
      }
      ctx.restore(); break;
    }
    case 'regenerating': {                                // soft green pulse, stronger while actively healing
      const active = (e.sinceHit || 0) > 1.5 && e.hp < e.maxHp;
      FX.glow(ctx, ex, ey, e.r * 1.9, '#3ddc97', (active ? 0.42 : 0.16) * (0.75 + 0.25 * Math.sin(rt * (active ? 7 : 3))));
      break;
    }
  }
}
function drawAffixOver(e, ex, ey, rt) {
  switch (e.affix) {
    case 'armored': {                                     // gunmetal hex plating ring, slowly turning
      const R = e.r * 1.18, a0 = rt * 0.5;
      ctx.save(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(176,190,212,.55)'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) { const a = a0 + i * TAU / 6; i ? ctx.lineTo(ex + Math.cos(a)*R, ey + Math.sin(a)*R) : ctx.moveTo(ex + Math.cos(a)*R, ey + Math.sin(a)*R); }
      ctx.stroke();
      ctx.fillStyle = e.color;
      for (let i = 0; i < 6; i++) { const a = a0 + i * TAU / 6; ctx.fillRect(ex + Math.cos(a)*R - 1.5, ey + Math.sin(a)*R - 1.5, 3, 3); }
      ctx.restore(); break;
    }
    case 'shielded': {                                    // ice-cyan barrier bubble, alpha follows remaining barrier
      const k = e.shieldMax ? clamp(e.shield / e.shieldMax, 0, 1) : 0;
      if (k <= 0) break;
      const flash = e.hitFlash > 0 ? 0.5 : 0, R = e.r * 1.28;
      FX.glow(ctx, ex, ey, R * 1.25, '#5fe3ff', 0.12 + 0.18 * k + flash * 0.4);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(140,235,255,' + (0.25 + 0.45 * k + flash).toFixed(3) + ')'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(ex, ey, R, 0, TAU); ctx.stroke(); ctx.restore();
      break;
    }
    case 'volatile': {                                    // unstable orange-white core with a fuse flicker
      const f = 0.55 + 0.45 * Math.abs(Math.sin(rt * 13 + e.y * 0.1));
      FX.glow(ctx, ex, ey, e.r * 1.0, '#ff9a3c', 0.4 * f);
      FX.glow(ctx, ex, ey, e.r * 0.4, '#fff1d6', 0.45 * f);
      break;
    }
  }
}
function drawHazard(hz, ox, oy) {
  const hx = hz.x+ox, hy = hz.y+oy;
  if (hz.vl) { drawVeilHazard(hz, hx, hy); return; }
  if (hz.k) { Arms.hazard(ctx, hz, hx, hy, hz.t); return; }  // an ultimate's or a module's own
  if (hz.type === 'fuse') {                         // volatile-elite charge: telegraph ring collapsing to detonation
    const k = clamp(hz.t / (hz.fuse || 0.6), 0, 1), pulse = 0.5 + 0.5 * Math.sin(hz.t * 40);
    FX.glow(ctx, hx, hy, hz.radius * (0.6 + 0.5 * k), '#ff6a1f', 0.18 + 0.3 * k * pulse);
    ctx.save();
    ctx.fillStyle = 'rgba(255,106,31,' + (0.06 + 0.12 * k * pulse).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(hx, hy, hz.radius, 0, TAU); ctx.fill();
    ctx.setLineDash([10, 7]); ctx.lineDashOffset = -hz.t * 60;
    ctx.strokeStyle = 'rgba(255,154,60,.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(hx, hy, hz.radius, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,241,214,.95)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(hx, hy, hz.radius * (1 - k) + 6, 0, TAU); ctx.stroke();
    ctx.restore();
    FX.glow(ctx, hx, hy, 16 + 10 * pulse, '#fff1d6', 0.7);
  } else if (hz.type === 'bmine') {
    drawBossMine(hz, hx, hy);
  }
}
// Boss health: rounded graphite plate, gradient fill, segment ticks, ultimate name plate.
function drawBossBar(e, ex, ey, vx0, vx1, vy0, vy1, tk) {   // tk: the wide view's text scale (coordinates come divided by it)
  const k = clamp(e.hp/e.maxHp, 0, 1), ult = !!e.ultra;
  const w = clamp(e.r*2.3, 92, 176), h = ult ? 8 : 6;
  let y = ey - e.r*1.12/(tk || 1) - 16;
  if (vx0 != null && vx1 - vx0 > w + 12) ex = clamp(ex, vx0 + w/2 + 6, vx1 - w/2 - 6);   // keep plate + label on screen
  if (vy0 != null && vy1 - vy0 > 60) y = clamp(y, vy0 + (W < 600 && H > W ? 16 + (ARR.top + (TH.id === 'comic' ? 13 : 0)) / ((G.zoom || 1) * (tk || 1)) : 26), vy1 - 12);      // on a phone: below the bars and chips, not behind them
  if (vx0 != null && W < 600 && H > W) { const s = (G.zoom || 1) * (tk || 1); if ((y - vy0) * s < 180) ex = Math.max(vx0 + w/2 + 6, Math.min(ex, vx1 - w/2 - 6 - 54 / s)); }      // … and beside the buttons, not under them
  const x = ex - w/2;
  if (TH.id) { TH.bossBar(ctx, e, ex, y, w, h, k, ult, ult ? String(e.name || 'Ultimate') : (e.bossName || 'Sector Boss')); return; }
  ctx.save();
  ctx.fillStyle = 'rgba(5,7,13,.78)'; rrectPath(ctx, x-3, y-3, w+6, h+6, (h+6)/2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
  if (k > 0) {
    const fw = Math.max(h, w*k), g = ctx.createLinearGradient(x, 0, x + w, 0);
    if (ult) { g.addColorStop(0, '#ff4d8d'); g.addColorStop(1, '#ffb03a'); }
    else     { g.addColorStop(0, '#ff4d5e'); g.addColorStop(1, '#ff9a3c'); }
    ctx.fillStyle = g; rrectPath(ctx, x, y, fw, h, h/2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.30)'; rrectPath(ctx, x + 2, y + 1, Math.max(0, fw - 4), h*0.32, h*0.16); ctx.fill();
  }
  ctx.fillStyle = 'rgba(5,7,13,.55)';
  for (let i = 1; i < 10; i++) ctx.fillRect(Math.round(x + w*i/10), y + 1, 1, h - 2);
  const label = ult ? String(e.name || 'Ultimate').toUpperCase() : (e.bossName || 'SECTOR BOSS');
  ctx.font = (ult ? '700 13px ' : '700 10px ') + UI_FONT;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = ult ? '2px' : '1.5px';
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,13,.85)';
  ctx.strokeText(label, ex, y - 7);
  ctx.fillStyle = ult ? '#ffd9a0' : 'rgba(238,242,248,.85)'; ctx.fillText(label, ex, y - 7);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
}
function drawMiniBar(e, ex, ey, tk) {
  const s = tk || 1, w = 40*s, h = 4*s, x = ex-w/2, y = ey - e.r - 7 - h, k = clamp(e.hp/e.maxHp,0,1);
  if (TH.id) { TH.miniBar(ctx, x, y, w, h, k, e.affix === 'shielded' && e.shield > 0); return; }
  ctx.fillStyle = 'rgba(5,7,13,.7)'; rrectPath(ctx, x-1.5, y-1.5, w+3, h+3, 3.5); ctx.fill();
  ctx.fillStyle = e.affix === 'shielded' && e.shield > 0 ? '#7fe8ff' : '#ff9a3c';
  if (k > 0) { rrectPath(ctx, x, y, Math.max(h, w*k), h, 2); ctx.fill(); }
}
// world radius your shots reach (blaster is the reference gun)
function firingRange(p) { return WEAPONS.blaster.speed * 0.5 * p.rangeMult * (lineOn() ? LNQ.reach : 1); }   // short to start; range upgrades visibly widen it

// ---- VIEW (release 2.5, owner request 2026-12-23): Normal (the camera as before) or Wide, zoomed out until the whole attack range fits the
// screen. The HUD button and the Z key switch it; the choice is kept (save.view). The view changes what you see, not the fight: hostiles
// still come from beyond the screen edge, but a newcomer covers the extra distance in VIEW_RUSH_T seconds (e.inb), so it reaches the ring where
// the normal view spawns them at about the same moment.
const VIEW_STEP = 0.75, VIEW_MIN = 0.3, VIEW_RUSH_T = 0.8;   // Wide is at least this much farther out; 0.3 still fits the ring at full range (×2.2) on a 360 px phone
function zoomNormal(p) { return clamp(1 - (p.rangeMult - 1) * 0.12, 0.80, 1); }   // eases out slightly as the firing range grows
function zoomWide(p) { return clamp(Math.min((Math.min(W, H) / 2 - 8) / firingRange(p), zoomNormal(p) * VIEW_STEP), VIEW_MIN, 1); }   // the ring fits the shorter side
function zoomFor(p) { return lineOn() ? LN.Z : save.view === 1 ? zoomWide(p) : zoomNormal(p); }
function inbound(range) { const k = viewK(); return k < 0.97 ? range * k : 0; }   // where a newcomer's rush ends (0: none, the normal view)
function viewK() { return G.player ? clamp((G.zoom || 1) / zoomNormal(G.player), 0.1, 1) : 1; }   // 1 in the normal view, less in Wide
function inView(e, m) {                          // is e on the screen (m px of margin)? The Annihilation ability hits what you see
  const z = G.zoom || 1; return Math.abs(e.x - G.camX - W / 2) < W / 2 / z + m && Math.abs(e.y - G.camY - H / 2) < H / 2 / z + m;
}
function updateViewBtn() {
  const b = $('viewBtn'); if (!b) return; b.classList.toggle('hidden', lineOn());
  const wide = save.view === 1;
  b.innerHTML = '<span class="i">' + ico(wide ? 'zoomin' : 'zoomout', 22) + '</span>';
  b.classList.toggle('on', wide); b.setAttribute('aria-pressed', wide ? 'true' : 'false');
  b.setAttribute('aria-label', wide ? 'Normal view' : 'Wide view'); b.title = (wide ? 'Normal view' : 'Wide view: your whole attack range') + ' (Z)';
}
function toggleView() {
  if (lineOn()) return;                                           // the bonus map shows its whole field
  save.view = save.view === 1 ? 0 : 1; persist(); updateViewBtn();
  toast(ico(save.view ? 'zoomout' : 'zoomin', 15) + (save.view ? ' Wide view' : ' Normal view'), 900);
}

// ------------------------------------------------------------------ main loop
// ---- GAME SPEED (v2 store pivot, decision #4) ------------------------------------------------
// Real time (1x) is the free default for everyone. Calm 0.67x / 0.33x are free too. Only speeds ABOVE
// real time are premium (Fast Forward tiers, save.p2w.speedPlus). save.speedSel remembers the last choice.
const SPEEDS = [
  { m: 1/3, label: '0.33x' }, { m: 2/3, label: '0.67x' }, { m: 1, label: '1x' },
  { m: 4/3, label: '1.33x', premium: 1 }, { m: 5/3, label: '1.67x', premium: 2 },
];
const SPEED_FREE_TOP = 2;                                   // index of 1x real time
function speedTopOwned() { return clamp(SPEED_FREE_TOP + ((save.p2w && save.p2w.speedPlus) | 0), SPEED_FREE_TOP, SPEEDS.length - 1); }
function curSpeedIdx() {
  const v = save.speedSel;
  return clamp(typeof v === 'number' && isFinite(v) ? Math.round(v) : SPEED_FREE_TOP, 0, speedTopOwned());
}
function curSpeedTier() { return curSpeedIdx(); }           // legacy name (old step index == SPEEDS index)
function gameSpeedMult() { return SPEEDS[curSpeedIdx()].m; }
function updateSpeedBtn() {
  const btn = $('speedBtn'); if (!btn) return;
  const sp = SPEEDS[curSpeedIdx()];
  btn.classList.remove('hidden');
  btn.classList.toggle('calm', sp.m < 1); btn.classList.toggle('fast', sp.m > 1);
  btn.textContent = sp.label;
  btn.setAttribute('aria-label', 'Game speed ' + sp.label + ' (tap to change)');
}
function cycleGameSpeed() {
  save.speedSel = (curSpeedIdx() + 1) % (speedTopOwned() + 1);   // cycles through the speeds you own
  persist(); updateSpeedBtn();
  toast(ico('fastforward', 15) + ' Speed ' + SPEEDS[curSpeedIdx()].label + (gameSpeedMult() < 1 ? ' (Calm)' : gameSpeedMult() > 1 ? ' (Fast Forward)' : ' (real time)'), 900);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);                      // first of all: an error further down costs one picture, never the run
  let dt = Math.max(0, (now - last) / 1000); last = now;   // a tap (start, resume) sets `last` too, on a busy phone later than this frame's own time: never a step back
  const rawMs = dt * 1000, t0 = performance.now();
  dt = Math.min(dt, 0.05);
  if (G.state === 'play') { const d = dt * gameSpeedMult() * Stage.pace; update(d); Stage.tick(d, dt); Stage.show(); }
  else if (G.state === 'victory' && Stage.busy()) { const d = dt * Stage.pace; FX.update(d); Arms.update(d); G.shake = Math.max(0, G.shake - d * 30); Stage.tick(d, dt); Stage.show(); }
  render();
  novaFrameHooks(rawMs, performance.now() - t0);     // auto quality (1.7) + music director (1.6)
}
requestAnimationFrame(frame);

// ================================================================== UI / FLOW
function show(id){ $(id).classList.remove('hidden'); if (id === 'menu') heroState.dirty = true; introAt(id); if (TH.id && TH.shown) TH.shown(id); }
function hide(id){ $(id).classList.add('hidden'); if (id === 'menu') heroState.dirty = true; introOff(id); }
let toastT = null, toastPrioUntil = 0;
function hideToast() { const el = $('toast'); clearTimeout(toastT); toastT = null; toastPrioUntil = 0; if (el) el.classList.add('hidden'); }
function toast(msg, ms=1200, prio=false) {
  const now = performance.now();
  if (!prio && now < toastPrioUntil && G.state !== 'menu') return;   // a debut call-out is on screen (in the menus a tap is always answered)
  if (prio) toastPrioUntil = now + ms;
  const el = $('toast'), mm = /^\s*(<svg[\s\S]*?<\/svg>)\s*([\s\S]*)$/.exec(String(msg));
  el.innerHTML = mm ? mm[1] + '<span>' + mm[2] + '</span>' : '<span>' + msg + '</span>';
  // placement: on the menu the toast goes to the top (it would cover the tiles it points to); in a run it lifts
  // above the first-run controls hint while that card is up
  const vis = (id) => { const x = $(id); return !!x && !x.classList.contains('hidden'); };
  const onMenu = vis('menu') && !vis('hud');
  let modal = false; if (onMenu) document.querySelectorAll('.screen.overlay').forEach(o => { if (!o.classList.contains('hidden')) modal = true; });
  el.classList.toggle('top', onMenu && modal);                      // above a popup's card
  el.classList.toggle('top-menu', onMenu && !modal);                // over the logo, below the wallet bar
  el.classList.toggle('above-hint', vis('hud') && vis('ctrlHint'));
  el.classList.toggle('low', !onMenu && lineOn() && vis('hud') && !vis('ctrlHint'));   // the bonus map: under the ship's strip, never on it
  el.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(()=>el.classList.add('hidden'), ms);
}
function refreshWallet() {
  for (const id of ['coinBal','coinBal2','coinBal3','coinBal4','coinBal5']) { const el=$(id); if(el) el.textContent = fmt(save.coins); }
  for (const id of ['keyBal','keyBal2']) { const el=$(id); if(el) el.textContent = fmt(save.crateKeys | 0); }   // Phase 3.5: no gems; Crate Keys
}

function startRun() {
  p4WkArm();                                       // Phase 4 · B: arms a weekly run (or clears the last one's loan)
  Object.assign(G, {
    state:'play', enemies:[], bullets:[], ebullets:[], gems:[], coins:[], parts:[], texts:[], orbs:[], beams:[], hazards:[],
    time:0, kills:0, dmgBy:{}, killBy:{}, runCoins:0, runXp:0, runWaves:0, spawnT:0, threat:3, nextType:null, sector:0, relocT:0,
    runSeed:(Math.random() * 4) | 0, nextN:0, dark:0, bossesKilled:0, bossesAlive:0, bossEvent:0, ultraIndex:0, revives:0, finalized:false, pendingLevels:0,
    wave:1, waveT:0, bossWave:false, bestWave:1,
    slowT:0, flash:0, zoom:1, adRevived:false, wyv:[], drg:[], fq:[], fault:null, ring:0, ring2:0, netT:0, fronts:[], hurls:[],   // region ARSENAL: wyverns, dragons, bursts of Faultline, closed rings, waves, thrown foes
    endless:false, cleared:false, extracted:false, clearTime:null, clearBonus:0, outcome:null,   // 1.1 expedition
  });
  p3RunStart();                                    // Phase 3: rung, mutator, meta toggle, ship rule (G.lp frozen for the run)
  G.player = newPlayer();
  FX.clear(); Arms.clear(); Anim.clear(); Stage.clear(); Anim.only(mapHostiles(MP()), QA.anim); armsWant();     // the moving parts of this map's hostiles, in the order they appear; before them the sprites of what is on board
  if (Sprites.prewarm) {
    const sk = G.player.sprite || 'player';
    Sprites.prewarm([sk, 'missile'].concat(MP().ix ? MP().basics : ['dasher']));
    // free every other ship's rotation frames: its base key and its equipped paint's key (a painted key is its own sprite)
    if (Sprites.release) {
      const keys = []; for (const k in SHIPS) for (const key of [SHIPS[k].sprite, p3bShipSprite(k)]) if (key !== sk && !keys.includes(key)) keys.push(key);
      if (Sprites.group && !MP().ix) keys.push.apply(keys, Sprites.group('veil'));      // the Veil's frames go when the run is on another map
      Sprites.release(keys);
    }
  }
  // run flags: clean loadout (isCleanLoadout: relics off + no paid combat boosts), what Purist needs
  G.premiumUsed  = !isCleanLoadout();
  G.cleanRun     = !G.premiumUsed;
  G.goldRush     = 0;
  p2RunStart();                                    // Phase 2: charges, banish list, caches
  hide('menu'); hide('gameover'); show('hud');
  if (lineOn()) { lineReset(); G.player.y = (LN.y0 + LN.y1 * 2) / 3; G.player.face = -Math.PI / 2; }
  G.camX = lineOn() ? -W/2 : G.player.x - W/2; G.camY = lineOn() ? -H/2 : G.player.y - H/2; G.zoom = zoomFor(G.player);
  updateSpeedBtn(); updateViewBtn();
  announceWave(1, false, true);
  prewarmBossFor(1);
  if (audioNeedsResume(actx)) actx.resume();
  rlStart();
  expRunStart();                                 // expedition flags + first-run controls hint (1.1/1.5)
  if (typeof p4OnRunStart === 'function') p4OnRunStart();   // Phase 4 · A (4.2.2): run_start
}
// Defeat screen (death OR surrender). Does NOT bank yet — revive can continue the run.
function gameOver() {
  if (G.state === 'gameover') return;
  G.state = 'gameover';
  rlDeath();
  hide('hud'); hide('pause'); hideToast();
  const earned = Math.round(G.runCoins);
  $('goTime').textContent  = mmss(G.time);
  $('goKills').textContent = G.kills;
  const gw = $('goWave'); if (gw) gw.textContent = G.bestWave;
  $('goCoins').innerHTML = ico('coin',18)+' '+fmt(earned);
  // one ad revive per run and one ad coin-doubler per run (Phase 3.5: the gem revive is gone) — see renderReviveButtons()
  renderReviveButtons();
  expResultsText();                              // YOU FELL / ENDLESS - reached wave N (1.1)
  show('gameover');
  SFX.hurt();
}
// Run truly ends here — bank coins + commit objective progress exactly ONCE.
function finalizeRun() {                         // → the "rewards ready" toast text (or ''); Collect shows it on the menu
  if (G.finalized) return '';
  G.finalized = true;
  const earned = Math.round(G.runCoins);
  save.coins += earned;
  save.pendingRun = null;                        // the victory-screen safety bank is now superseded
  if (!G.wk && G.time > save.best.time) save.best.time = G.time;      // Phase 4 · B: a weekly run sets no personal record
  if (!G.wk && G.kills > save.best.kills) save.best.kills = G.kills;
  G.outcome = expOutcome();                      // extracted / endless / fell / surrender (1.1)
  commitRun(earned);
  rlFinish(earned);
  expRunEnd(earned);                             // records + first-death unlock (1.1/1.5)
  persist(); refreshWallet(); updateBadges();
  return rewardsToastText();
}
function rewardsToastText() {                    // after a run: Board feats first ("Board: 2 feats complete"), else the generic line
  const ready = claimableCount();
  const bt = p3bToastText();                     // Phase 3 · B (also clears the run's feat count)
  return ready > 0 ? ico('quests',16)+' '+(bt || ready+' reward'+(ready>1?'s':'')+' ready to claim!') : '';
}
function doRevive() {                            // the ad revive (Phase 3.5: the paid gem revive is removed, 9.2)
  const p = G.player; p.hp = p.maxHp; p.invuln = 2.5; LN.safe = G.time + 2.5;
  // clear nearby threats
  for (const e of G.enemies) {
    if (dist2(e.x,e.y,p.x,p.y) < 320*320 && !e.boss) { e.dead = true; Anim.down(e); FX.explosion(e.x, e.y, e.color, 0.6); }
  }
  FX.shockwave(p.x, p.y, 320, '#5fe3ff'); FX.levelUp(p.x, p.y); G.shake = 10;
  hide('gameover'); show('hud'); G.state = 'play'; SFX.level();
}

// ---- level up (Phase 2 · A, roadmap 2.1): Banish / Lock / Skip / Reroll charges, coin rerolls (never gems),
// fork mode, filler cards repurposed (the auto-pick filler toggle is retired, #12). Charge state + caches: PHASE 2 · A.
const isFiller = (c) => !!c && (c.kind === 'heal' || c.kind === 'coins' || c.kind === 'charge');
const GUN_KEYS = ['blaster', 'spread', 'missile'];
function openLevelUp() {
  G.state = 'levelup';
  G.pickMode = 'level'; G.luMode = null; G.skipArm = 0;
  G.rerolls = 0; G.coinRerolls = 0; G.luActs = '';  // reroll escalation resets every new level
  // a card locked in the previous level-up fills slot 1 (the charge was spent when it was locked)
  const lk = G.locked; G.locked = null; G.lockShown = null;
  if (lk) {
    if (p2CardValid(lk)) G.lockShown = lk;
    else { grantCharges({ lock: 1 }); toast(ico('lock', 14) + ' Lock refunded', 1300); }
  }
  G.pendingCards = p2DealHand(); G.luIntro = introLine('levelup');
  renderCards();
  show('levelup'); hide('hud'); SFX.level();
}
// the pool every level-up draws from (banished cards, frozen weapons and the slot cap are excluded)
function cardPool(p) {
  const pool = [], B = G.banished || new Set();
  for (const w of p.weapons) {
    if (w.level < WEAPONS[w.key].max && !B.has('wl.' + w.key)) pool.push({ kind:'wlvl', key:w.key, weight:3 });
  }
  // new weapons (Phase 3.5: abilities are never dealt; only weapons in the ship pool), as long as a slot is free
  if (p.weapons.length < p.slotCap) {
    for (const k of WEAPON_KEYS) {
      if (getW(p,k) || B.has('wn.' + k)) continue;
      const def = WEAPONS[k];
      if (def.unique || (typeof p35InPool === 'function' && !p35InPool(k))) continue;   // Phase 3.5 · A1: abilities fire on their own (Loadout); ship-bound pool (5.6)
      pool.push({ kind:'wnew', key:k, weight: 2 + (p.weapons.some(w => w.later && !w.fork && PHASE2_FORKS[w.key].some(f => f.needs === k)) ? MATE_CALL : 0) });
    }
  }
  // stats (amplifiers and Lethal Focus included) — only offered until their natural cap, and when eligible. Release 4.0: the passive a weapon with a form
  // evolves with turns up about twice as often until it is there (a silent clue). It ends with the first evolution pod of the flight, and since 4.0.2 it is
  // there only for a riddle that this pilot has not solved yet: with three weapons on board the first evolution came too soon otherwise (evoCall)
  const call = G.p2Met && G.p2Met.size ? [] : p.weapons.filter(w => w.fork && !w.evolved && EVO_RECIPES[w.key] && evoCall(w.key)).map(w => EVO_RECIPES[w.key].stat);
  for (const s of STAT_UPS) {
    if ((p.statLvl[s.key]||0) < s.max && (!s.req || s.req(p)) && p4CardOk(s) && !B.has('st.' + s.key) && (typeof p35bPassOk !== 'function' || p35bPassOk(p, s.key))) pool.push({ kind:'stat', key:s.key, weight: (s.weight || 2) + (call.includes(s.key) && (p.statLvl[s.key]||0) < EVO_CALL.n ? EVO_CALL.w : 0) });
  }
  // OVERCHARGE — unlocked once ANY gun (Blaster, Scatter, Swarm) is fully upgraded; multiplies projectiles 1 → 2.5
  if (p.projMult < 2.5 && !B.has('oc') && p.weapons.some(w => GUN_KEYS.includes(w.key) && w.level >= WEAPONS[w.key].max))
    pool.push({ kind:'overcharge', weight:4 });
  return pool;
}
const FILLERS = () => [{ kind:'heal' }, { kind:'charge', icon:'chest', title:'Supply Cache', desc:'+1 Reroll, +1 Banish', tag:'SUPPLY' }, { kind:'coins' }];
function weightedTake(bag) {
  let total = bag.reduce((a,c)=>a+c.weight,0), r = Math.random()*total, idx = 0;
  for (let i=0;i<bag.length;i++){ r-=bag[i].weight; if(r<=0){idx=i;break;} }
  return bag.splice(idx,1)[0];
}
// exclude: optional Set of cardId()s that must not be dealt (the locked card, the offers already on screen)
function rollCards(exclude) {
  const p = G.player, pool = cardPool(p).filter(c => !exclude || !exclude.has(cardId(c)));
  const chosen = [], N = p3HandSize();             // Phase 3: Decree +1, rung 7 −1, Wild Draft (B) +1 → 2 to 4 cards
  const bag = pool.slice();
  if (LPk().uniformDraft) for (const c of bag) c.weight = 1;
  while (chosen.length < N && bag.length) chosen.push(weightedTake(bag));
  // early-weapon guarantee: still single-weapon at the 2nd/3rd level-up → swap the lightest card for a new weapon
  if (p.weapons.length < 2 && p.level >= 3 && p.level <= 4 && chosen.length && !chosen.some(c => c.kind === 'wnew')) {
    const opts = pool.filter(c => c.kind === 'wnew' && !WEAPONS[c.key].unique);
    if (opts.length) {
      let li = 0; for (let i = 1; i < chosen.length; i++) if ((chosen[i].weight || 0) < (chosen[li].weight || 0)) li = i;
      chosen[li] = pick(opts);
    }
  }
  if (chosen.length < N && G.p35ex == null && G.player === p) G.p35ex = p.level;   // Phase 3.5 run log v4: rec.ex (first hand that needed late cards or fillers)
  if (chosen.length < N && typeof p35bLateCards === 'function') for (const c of p35bLateCards(p, chosen, exclude)) { if (chosen.length >= N) break; chosen.push(c); }   // Phase 3.5 · B2: Overflow, Ability Tune
  // fewer cards left in the pool than the hand holds: top up with Repair Kit, Supply Cache, Windfall (in that order), each at
  // most once. A hand never repeats a card: with an exhausted pool a 4-card hand (Decree, Wild Draft) shrinks to 3.
  for (const f of FILLERS()) { if (chosen.length >= N) break; if (!exclude || !exclude.has(cardId(f))) chosen.push(f); }
  return chosen;
}
// a hand for this level-up: the locked card (if any) keeps slot 1 through rerolls
function p2DealHand() { return p4Deal(p2DealHand0); }   // Phase 4 · B: seeded in a weekly run
function p2DealHand0() {
  const lk = G.lockShown;
  if (!lk) return typeof p35bHand === 'function' ? p35bHand(rollCards(), null) : rollCards();   // Phase 3.5 · C1: Tune from w31
  const hand = rollCards(new Set([cardId(lk)]));
  if (hand.length >= p3HandSize()) hand.pop();    // a short hand (exhausted pool) keeps all its cards
  hand.unshift(lk);
  return typeof p35bHand === 'function' ? p35bHand(hand, lk) : hand;   // Phase 3.5 · C1 (the locked card is never swapped)
}
// the tag of a weapon's card: a level that opens a form or an evolution says so; the recipe itself only once it was solved (owner, 2026-12-26: "Levels yes, recipes no")
function p2LvTag(w) {
  const d = WEAPONS[w.key], r = EVO_RECIPES[w.key], n = w.level + 1;
  if (n < d.max) return 'LV ' + w.level + ' → ' + n + (n === FORK_LEVEL ? ' · FORK' : '');
  return r && recipeKnown(w.key) ? 'MAX LEVEL · ' + STAT_UPS.find(s => s.key === r.stat).title.toUpperCase() + ' ×' + r.n : 'MAX LEVEL';
}
function renderCards() {
  const wrap = $('cards'); if (!wrap) return;
  wrap.innerHTML = '';
  wrap.dataset.n = (G.pendingCards || []).length;   // Phase 3: 2-4 card layouts
  const p = G.player;
  G.pendingCards.forEach((c, i) => {
    let icon = 'starburst', title = '', desc = '', tag = '', kind = '', chipK = c.chipK || '';
    if (c.title) {                       // generic display rule: forks, Supply Cache, modules … carry their own text
      icon = c.icon || icon; title = c.title; desc = c.desc || ''; tag = c.tag || '';
      if (c.kind === 'fork') kind = 'fork';
    }
    else if (c.kind === 'wnew') { const d=WEAPONS[c.key]; icon=d.icon; title=d.name; desc=d.desc; tag=d.unique?'★ ULTIMATE':'NEW WEAPON'; kind=d.unique?'ult':'new'; chipK=mateOpens(p, c.key).map(f => `<i class="tag-chip k-mate">${ico(f.icon, 12)} Opens ${f.title}</i>`).join(''); }
    else if (c.kind === 'wlvl') { const d=WEAPONS[c.key], w=getW(p,c.key); icon=wIcon(c.key,w); title=d.name; desc=wNext(w,p); tag=p2LvTag(w); }
    else if (c.kind === 'overcharge') { const nv=Math.min(2.5,p.projMult+0.3); icon='power'; title='Overcharge'; desc=`Gun projectiles ×${nv.toFixed(2)} (now ×${p.projMult.toFixed(2)})`; tag='OVERCHARGE'; }
    else if (c.kind === 'heal')  { icon='heartplus'; title='Repair Kit'; desc='Instantly restore 35% HP'; tag='RECOVER'; }
    else if (c.kind === 'coins') { icon='coin'; title='Windfall'; desc='+' + p2CoinUnit() + ' coins for this run'; tag='BONUS'; }
    else { const s=STAT_UPS.find(x=>x.key===c.key); if (!s) return; const lv=(p.statLvl[c.key]||0), n=p3StatStep(p,s); icon=s.icon; title=s.title; desc=statText(s,p); chipK=statChip(s,p); tag='UPGRADE '+(lv+1)+(n>1?'-'+(lv+n):'')+'/'+s.max+(n>1?' · ×'+n:''); if (s.amp || s.key === 'critdmg') kind='amp'; if (s.tags && !c.tags) c.tags = s.tags; }
    if (typeof p35bTag === 'function') tag = p35bTag(c, tag);   // Phase 3.5 · B4: NEW PASSIVE · / NEW WEAPON · LAST SLOT
    if (c === G.lockShown) { kind = 'locked'; tag = 'LOCKED · ' + tag; }
    const lockedNext = G.locked && cardId(G.locked) === cardId(c);
    const chips = chipK + (c.tags || []).map(t => `<i class="tag-chip">${t}</i>`).join('') + (lockedNext ? `<i class="tag-chip lock-chip">${ico('lock',10)} NEXT LEVEL-UP</i>` : '');
    const el = document.createElement('div');
    el.className = 'card' + (c.off ? ' is-off' : '') + (G.luMode === 'banish' && p2Banishable(c) ? ' pick-banish' : '') + (G.luMode === 'lock' && p2Lockable(c) ? ' pick-lock' : '') + (lockedNext ? ' is-locked' : '');
    if (kind) el.dataset.kind = kind;
    el.innerHTML = `<div class="ic">${ico(icon,38)}${c.mate ? `<i class="mate">${ico(WEAPONS[c.mate].icon, 24)}</i>` : ''}</div><span class="lvl">${tag}</span><h3>${title}</h3><p>${desc}${chips ? '<span class="chips">' + chips + '</span>' : ''}</p>`;
    if (TH.id && TH.card) TH.card(el, c, tag, desc);   // a printed look: the big number of the card
    el.onclick = () => p2CardTap(i);
    wrap.appendChild(el);
  });
  p2UpdateLuUi();
}
// the sprites of the weapons and abilities on board, for arms.js: those of a run, or what the menu's loadout would bring
function armsWant() {
  const p = G.state === 'menu' ? null : G.player, s = SHIPS[save.ship] || SHIPS.vanguard, kinds = p ? p.weapons.map(w => w.key) : [s.weapon || 'blaster'], v = p ? G.var || {} : save.varSel || {};
  for (const a of p ? p.abil || [] : P35().abil.eq.slice(0, p35Slots()).filter(p35AbilUnlocked)) { const k = a.key || a; kinds.push(k + (v[k] ? 'V' : '')); }
  Arms.want(kinds);
}
// pure mutation — no UI/SFX
function applyCardEffect(c) {
  if (typeof p35bApply === 'function' && p35bApply(c)) return;   // Phase 3.5 · B3: Overflow, Ability Tune (late cards)
  const p = G.player;
  if (c.kind === 'wnew') {
    p.weapons.push({ key:c.key, level:1 }); armsWant();
    if (p.mods && p.mods.includes('resonance')) p.damageMult += 0.08 * gk(p, 'dmg');   // Resonance Core: +8% per later weapon
  }
  else if (c.kind === 'evolve') {
    const w = getW(p, c.key), id = c.key + '.' + (w.fork || FORK0[c.key]); w.evolved = true;
    if (!G.wk) { if (!save.mastery.evolved.includes(c.key)) save.mastery.evolved.push(c.key); if (!save.codex.evos.includes(id)) save.codex.evos.push(id); }   // Phase 4 · B: no mastery from a weekly run
  }
  else if (c.kind === 'wlvl') { const w = getW(p, c.key); w.level++; if (w.level >= WEAPONS[c.key].max) p2NoteMaxed(c.key); }
  else if (c.kind === 'overcharge') p.projMult = Math.min(2.5, p.projMult + 0.3);
  else if (c.kind === 'heal')  p.hp = Math.min(p.maxHp, p.hp + p.maxHp*0.35);
  else if (c.kind === 'coins') G.runCoins += p2CoinUnit();
  else if (c.kind === 'charge') grantCharges({ reroll:1, banish:1 });
  else if (c.kind === 'module') p2ApplyModule(c.key);
  else if (c.kind === 'fork') { if (typeof applyForkCard === 'function') applyForkCard(c); }
  else { const s = STAT_UPS.find(x=>x.key===c.key); if (s) { const n = p3StatStep(p, s); p.statLvl[c.key] = (p.statLvl[c.key]||0) + n; for (let i = 0; i < n; i++) s.apply(p); } }   // Phase 3 One Gun Short: n = 2
}
function applyCard(c) {
  if (!c) return;
  if (c.kind === 'fork') {             // a fork pick does NOT consume a pending level
    if (c.off) return;
    applyCardEffect(c); if (!c.later) p2RecordFork(c); SFX.buy();
    G.pickMode = 'level'; p2CheckRecipes(true);
    p2Advance(); return;
  }
  rlCard(c);
  // picking the card you locked in this level-up cancels the lock and keeps the charge
  if (G.locked && cardId(G.locked) === cardId(c)) { G.locked = null; grantCharges({ lock: 1 }); }
  applyCardEffect(c);
  if (c.kind === 'evolve') p2EvolveFx(c.key);
  p2CheckRecipes(true);
  SFX.buy();
  // resolve queued level-ups one at a time; only return to play once the queue is empty
  G.pendingLevels = Math.max(0, G.pendingLevels - 1);
  p2Advance();
}
// after every pick / skip: a pending fork first, then the next queued level-up, else back to play
function p2Advance() {
  if (maybeFork()) return;
  G.pickMode = 'level'; G.luMode = null;
  if (G.pendingLevels > 0) openLevelUp();
  else { hide('levelup'); show('hud'); G.state = 'play'; }
}
// ---- pause
function pauseGame(){ if (G.state!=='play') return; G.state='pause'; hide('hud'); p2RenderPause(); show('pause'); }
function resumeGame(){ if (G.state!=='pause') return; G.state='play'; hide('pause'); show('hud'); last=performance.now(); }

// ================================================================== SHOPS
// Meta upgrades are LIMITLESS: a smaller per-level effect, gated by an
// exponential coin cost (base * step^level). No cap — the price is the cap.
const META_DEFS = [
  { key:'might',    icon:'sword',       name:'Might',     desc:'+6% base damage / lvl',    base:30, step:1.22 },
  { key:'vitality', icon:'heart',       name:'Vitality',  desc:'+10 max HP / lvl',         base:25, step:1.20 },
  { key:'swift',    icon:'boot',        name:'Swiftness', desc:'+7 move speed / lvl',      base:25, step:1.20 },
  { key:'haste',    icon:'fastforward', name:'Haste',     desc:'+4% base fire rate / lvl', base:35, step:1.24 },
  { key:'magnet',   icon:'magnet',      name:'Magnetism', desc:'+8 pickup range / lvl',    base:20, step:1.18 },
  { key:'greed',    icon:'coins',       name:'Greed',     desc:'+6% coin gain / lvl',      base:45, step:1.26 },
];
function metaCost(d){ return Math.floor(d.base * Math.pow(d.step, save.meta[d.key])); }
let metaBuyQty = 1;                                    // 1 / 10 / 100 / 'max' bulk-buy amount
function metaCostN(d, n) {                              // total coins to buy the next n levels
  let lvl = save.meta[d.key], total = 0;
  for (let i = 0; i < n; i++) total += Math.floor(d.base * Math.pow(d.step, lvl + i));
  return total;
}
function affordableMeta(d) {                            // how many levels you can buy with current coins
  let coins = save.coins, lvl = save.meta[d.key], n = 0;
  for (; n < 100000; n++) { const c = Math.floor(d.base * Math.pow(d.step, lvl + n)); if (coins < c) break; coins -= c; }
  return n;
}
function buyMetaLevels(d, n) {                          // buy up to n levels, as many as affordable
  let bought = 0;
  for (let i = 0; i < n; i++) { const c = metaCost(d); if (save.coins < c) break; save.coins -= c; save.meta[d.key]++; bought++; }
  if (!bought) { toast('Not enough '+ico('coin',13)); return; }
  persist(); refreshWallet(); renderMeta(); SFX.buy();
  if (bought > 1) toast(d.name+' +'+bought+' lvls');
}
function renderMeta() {
  const list = $('metaList'); list.innerHTML = '';
  const qsel = $('metaQty');
  if (qsel) {
    qsel.innerHTML = [1,10,100,'max'].map(o =>
      `<button class="qty-btn${metaBuyQty===o?' active':''}" data-q="${o}">${o==='max'?'MAX':'×'+o}</button>`).join('');
    qsel.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
      const q = b.dataset.q; metaBuyQty = (q === 'max') ? 'max' : +q; renderMeta();
    });
  }
  const isMax = metaBuyQty === 'max';
  for (const d of META_DEFS) {
    const lvl = save.meta[d.key];
    const n = isMax ? affordableMeta(d) : metaBuyQty;
    const costN = (isMax && n === 0) ? metaCost(d) : metaCostN(d, n);
    const can = save.coins >= metaCost(d);
    const el = document.createElement('div'); el.className='shop-item';
    el.innerHTML = `<div class="ic">${ico(d.icon,26)}</div>
      <div class="info"><h4>${d.name} <span class="lvltag">Lv ${+lvl || 0}</span></h4><p>${d.desc}</p></div>
      <button ${can?'':'disabled'}>${ico('coin',14)} ${fmt(costN)}${n>1?` <span class="cost">×${n}</span>`:''}</button>`;
    el.querySelector('button').onclick = () => buyMetaLevels(d, isMax ? affordableMeta(d) : metaBuyQty);
    list.appendChild(el);
  }
  p3bShopExtras();                                      // Phase 3 · B: respec button + Charge Rack
  if (typeof p35RenderHardpoints === 'function') p35RenderHardpoints();   // Phase 3.5 · A (7.2): Upgrades → Hardpoints
}

// ---- special-weapons codex (Upgrades screen): which unique weapons exist & how to unlock each
function renderWeaponCodex() {
  if (typeof renderSpecialWeapons === 'function') { renderSpecialWeapons(); return; }   // Phase 3 · B: the variants menu
  const list = $('weaponCodex'); if (!list) return;
  const src = {}; for (const f of QUEST_FIELDS) if (f.weapon) src[f.weapon] = f;
  const uniques = WEAPON_KEYS.filter(k => WEAPONS[k].unique);
  list.innerHTML = uniques.map(k => {
    const d = WEAPONS[k], owned = save.unlockedWeapons.includes(k), q = src[k];
    const status = owned ? `<span class="lvltag ult">${ico('trophy',12)} UNLOCKED</span>`
                         : `<span class="lvltag">${ico('lock',12)} LOCKED</span>`;
    const how = owned ? 'Equip it in Loadout → Ultimates.'
              : q ? questHow(q)
                  : 'Locked.';
    return `<div class="shop-item${owned?'':' locked-item'}"><div class="ic">${ico(d.icon,26)}</div>
      <div class="info"><h4>${d.name} ${status}</h4><p>${d.desc}</p><p class="qsub">${how}</p></div></div>`;
  }).join('');
}

// ================================================================== STORE PIVOT (Phase 0 B — roadmap 0.8-0.14)
// Decision #19: sell breadth, not power. Combat-power items are retired (refunded by migrateSave). Phase 3.5: NOVA has
// no premium currency (gems are converted to coins once, PHASE 3.5 · A); money buys only the passes and the Fast Forward
// Pack, and p35RenderStore draws the whole Store. Owner decision 2026-12-18: no coins are ever sold, coins are earned in
// play (×2 Coins left the Store, owners keep it; no ad pays coins). Phase 4 · A (2.3): billing and ads go through the
// provider interfaces window.P4Billing and window.P4Ads (simulated by default; README "Plugging in real billing and ads").
const PASS_DEFS = [   // names, icons and texts; SKU ids and USD prices live in P4_CATALOG (Phase 4 · A, 4.1.3)
  { key:'adFree',    sku:'nova.adfree', icon:'ad',    name:'Ad-Free Pass',
    desc:'Your revive comes at once, without an ad. One-time purchase.' },
  { key:'supporter', sku:'nova.supporter', icon:'crown', name:'Supporter Pack',
    desc:'The Ad-Free Pass, a Starlight paint for every ship and a badge. No power, just thanks.',
    upgSku:'nova.supporter.upgrade', upgDesc:'Adds the Starlight paints and the badge to your Ad-Free Pass. No power, just thanks.' },
];
const usd = (v) => '$' + v.toFixed(2);
function renderP2W() { p35RenderStore(); }      // Phase 3.5: the Store is drawn by p35RenderStore (PHASE 3.5 · A)
// === REAL BILLING HOOK (Phase 4 · A): purchases go through window.P4Billing (4.1.1). This thin wrapper stays for old
// callers: sku is a catalog SKU or a PASS_DEFS / P35_BOOSTS key; onGranted runs once the ledger holds the purchase.
function simulatedPurchase(sku, onGranted) {
  const d = PASS_DEFS.concat(P35_BOOSTS).find(x => x.key === sku), s = d && typeof p4StoreSku === 'function' ? p4StoreSku(d) : sku;
  if (typeof p4Buy === 'function') p4Buy(s).then(r => { if (r && r.ok && onGranted) onGranted(); });
  return true;
}
function renderIAP() { p35RenderStore(); }      // Phase 3.5: the passes and the Fast Forward Pack (p35RenderStore)

// ---- rewarded ads. One placement: the free revive (1 per run). Since 2026-12-18 no ad pays coins (the double-coins
// button and the Store's Free Coins are gone); the Ad-Free Pass and the Supporter Pack skip the revive's ad.
// === REAL AD HOOK (Phase 4 · A): the ad comes from window.P4Ads (4.1.7; the simulated provider shows #adOverlay) ===
function playRewardedAd(onDone) {               // a thin wrapper over p4AdShow('revive'); the revive button uses p4Revive
  if (save.adFree || save.supporter) { if (onDone) onDone(); return; }   // Ad-Free Pass / Supporter Pack: no ad
  if (typeof p4AdShow === 'function') p4AdShow('revive').then(r => { if (r && r.rewarded && onDone) onDone(); });
}
// cosmetic Supporter badge on the main menu (no gameplay effect)
function updateSupporterBadge() {
  const host = document.querySelector('#menu .menu-callsign'); if (!host) return;
  let b = $('supporterBadge');
  if (!save.supporter) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('span'); b.id = 'supporterBadge'; b.className = 'supporter-badge'; host.appendChild(b); }
  b.innerHTML = ico('crown', 12) + ' Supporter';
}

// ---- hangar (pilot ships)
const SHIP_MOD_LABELS = { dmg:'DMG', hp:'HULL', fire:'FIRE RATE', speed:'SPEED', crit:'CRIT', xp:'XP', regen:'REGEN', magnet:'PICKUP' };
function shipModChips(mods) {
  const chips = [];
  for (const k in mods) {
    const v = mods[k];
    if (k === 'regen') { chips.push(`<span class="ship-tag pos">+${v} HP/s</span>`); continue; }
    const pct = Math.round(v * 100);
    chips.push(`<span class="ship-tag ${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '+' : ''}${pct}% ${SHIP_MOD_LABELS[k] || k.toUpperCase()}</span>`);
  }
  if (!chips.length) chips.push('<span class="ship-tag neutral">Base stats</span>');   // Phase 3: the trade-off now lives in the ship rule line
  return `<div class="ship-tags">${chips.join('')}</div>`;
}
function renderHangar() {
  refreshWallet(); p4LogPanel();
  const list = $('shipList'); list.innerHTML = '';
  for (const key in SHIPS) {
    const d = SHIPS[key], owned = save.ships.includes(key), sel = save.ship === key;
    const el = document.createElement('div'); el.className = 'shop-item' + (sel ? ' selected-ship' : '');
    const armed = !owned && typeof p3bArmed === 'function' && p3bArmed('ship:' + key);   // Phase 3.5 · A15: 5,000+ arms first
    const btn = sel ? '<button disabled>EQUIPPED</button>'
      : owned ? '<button>EQUIP</button>'
      : `<button class="${armed ? 'armed' : ''}">${armed ? '<small>Tap again</small>' : ''}${ico('coin',14)} ${commas(d.cost)}</button>`;
    el.innerHTML = `<canvas class="ship-cv" width="144" height="144" data-ship="${key}"></canvas>
      <div class="info">
        <h4>${d.name} <span class="ship-role">${d.role}</span></h4>
        <p class="ship-wpn">${typeof p35ShipBrings === 'function' ? p35ShipBrings(key) : ico('rocket',12) + ' ' + WEAPONS[d.weapon].name}</p>
        <p class="ship-rule">${p3RuleLine(key)}</p>
        ${shipModChips(d.mods)}
      </div>${btn}`;
    const b = el.querySelector('button');
    if (!sel) b.onclick = () => {
      const buy = () => {
        if (!owned) {
          if (P35_GEM_SHIPS[key] && !p35Ok()) return p35Gate();   // release fix (review F3): while the 2.2 update is pending, a coin-bought
                                                                 // Specter / Sovereign would read as a gem purchase on the retry (credit)
          if (save.coins < d.cost) { toast('Not enough '+ico('coin',13)); return; }   // Phase 3.5: every ship is priced in coins
          save.coins -= d.cost; save.ships.push(key); p3bLog('ship', key, 'shop'); SFX.legend();
          toast(d.name+' unlocked!', 1600);
        } else SFX.buy();
        save.ship = key; persist(); refreshWallet(); renderHangar(); updateShipTag(); renderRungSelect();
      };
      if (!owned && P35_GEM_SHIPS[key] && !p35Ok()) { p35Gate(); return; }   // review F3: no arm either (the same gate as Hardpoints / ability levels)
      if (!owned && typeof p35CoinTap === 'function') { p35CoinTap('ship:' + key, d.cost, buy, renderHangar); return; }   // A15 + review F01/F12: 5,000+ or 25%+ of the coins arms first
      if (typeof p3bDisarm === 'function') p3bDisarm();
      buy();
    };
    list.appendChild(el);
  }
  p3bHangarPaints(list);                                  // Phase 3 · B: paint rows
  list.querySelectorAll('canvas[data-ship]').forEach(cv => {
    const c2 = cv.getContext('2d'), k = p3bShipSprite(cv.dataset.ship), cx = cv.width/2, cy = cv.height*0.48, sz = cv.width*0.9;
    if (Sprites.castShadow) Sprites.castShadow(c2, k, cx, cy, sz, 0, 0.6);
    if (Sprites.drawThrust) Sprites.drawThrust(c2, k, cx, cy, sz, 0, 0.55, 1.3);
    Sprites.draw(c2, k, cx, cy, sz, 0);
  });
}
function updateShipTag() {
  const el = $('shipTag'); if (el) el.textContent = (SHIPS[save.ship] || SHIPS.vanguard).name;
}

// ---- daily login streak (7-day cycle)
// Phase 3.5: gem-equivalents (ge) paid in coins at the reference run income (p35Coins, 9.1); day 7 adds a Crate Key (the
// key-source wrapper below). Floors (release fix, review F11): 50 / 60 / 120 / 130 / 250 / 260 / 300, so the calendar never
// pays less than the day before (days 1 / 3 / 5 keep the old 50 / 120 / 250; at ref 400 it was 50, 40, 120, 64, 250, 96, 240)
const LOGIN_REWARDS = [
  { ge:4, min:50 }, { ge:5, min:60 }, { ge:8, min:120 }, { ge:8, min:130 }, { ge:12, min:250 }, { ge:12, min:260 }, { ge:30, min:300 },
];
// today's claimable day index, or null if already claimed. A missed day PAUSES the 7-day cycle:
// you pick up on the next tile whenever you come back (nothing resets).
function loginDayIndex() {
  const today = todayStr();
  if (save.login.last === today) return null;
  return (save.login.streak|0) % 7;
}
function renderDaily() {
  const idx = loginDayIndex(); if (idx === null) return;
  $('dailySub').textContent = 'Day '+(idx+1)+' of 7';
  $('dailyGrid').innerHTML = LOGIN_REWARDS.map((r, i) => {
    const cls = i < idx ? 'past' : i === idx ? 'today' : '';
    return `<div class="day-tile ${cls}"><span class="d">Day ${i+1}</span>${ico('coin',22)}<b>${fmt(p35Coins(r.ge, r.min))}</b>${i === 6 ? `<small class="key-bonus">+1 ${ico('cratekey',13)} Key</small>` : ''}</div>`;
  }).join('');
}
function claimDaily() {
  const idx = loginDayIndex(); if (idx === null) { hide('daily'); return; }
  const r = LOGIN_REWARDS[idx];
  const got = p35Grant(r.ge, 'login', r.min);      // Phase 3.5: coins (9.1)
  save.login.last = todayStr(); save.login.streak++;
  persist(); refreshWallet(); SFX.legend();
  toast('Day '+(idx+1)+' reward claimed · +'+commas(got)+' '+ico('coin',14), 1800);
  hide('daily');
}

// ---- loadout / stats overview
const RELIC_META = {
  dmg:['shard','Damage'], hp:['shield','Health'], speed:['swirl','Move Speed'],
  firerate:['gear','Fire Rate'], magnet:['magnet','Magnet'], xp:['book','XP Gain'], crit:['target','Crit'],
};
function powerRating(s) {
  // a single feel-good number combining offense, survivability and crit
  // Phase 3: expected hit = (1 − c)·nonCrit + c·critMult (= 1 + c·(critMult − 1) when nonCrit is 1); Keen Edge passes its values
  const c = Math.min(1, s.crit), non = s.nonCrit || 1;
  return Math.round(s.damageMult * s.fireRateMult * (s.maxHp/100) * ((1 - c) * non + c * s.critMult) * 100);
}
// mode: 'base' (permanent build from menu) or 'live' (current run, from pause)
function renderStats(mode='base') {
  const live = mode === 'live' && G.player;
  const pl = G.player;
  const s = live
    ? { damageMult:pl.damageMult, fireRateMult:pl.fireRateMult, maxHp:pl.maxHp, moveSpeed:pl.moveSpeed,
        crit:pl.crit, critMult:pl.critMult, pickupRange:pl.pickupRange, coinMult:pl.coinMult, xpMult:pl.xpMult }
    : baseStats();
  p3KeenStats(s, live ? (G.rule || p3Rule()) : p3Rule(save.ship));   // Phase 3 Keen Edge: effective crit damage (row + power)
  const lvlLabel = live ? 'Level' : 'Start Level';
  const lvlVal   = live ? pl.level : baseStats().startLevel;
  $('statsTitle').innerHTML = ico('stats',22) + ' ' + (live ? 'Run Loadout' : 'Loadout');
  $('powerVal').textContent = fmt(powerRating(s));

  const rows = [
    ['sword','Damage',       '×'+s.damageMult.toFixed(2)],
    ['fire','Fire Rate',     '×'+s.fireRateMult.toFixed(2)],
    ['heart','Max HP',        Math.round(s.maxHp)],
    ['boot','Move Speed',     Math.round(s.moveSpeed)],
    ['target','Crit Chance',  Math.round(s.crit*100)+'%'],
    ['starburst','Crit Damage','×'+s.critMult.toFixed(1)],
    ['magnet','Pickup Range',  Math.round(s.pickupRange)],
    ['coin','Coin Bonus',     '×'+s.coinMult.toFixed(2)],
    ['graph','XP Bonus',      '×'+s.xpMult.toFixed(2)],
    ['power', lvlLabel,        lvlVal],
  ];
  $('statGrid').innerHTML = rows.map(([ic,l,v]) =>
    `<div class="stat-card"><div class="ic">${ico(ic,22)}</div><div class="sc-meta"><span>${l}</span><b>${v}</b></div></div>`
  ).join('');

  const comps = [];
  const sh = SHIPS[p4RunShip()] || SHIPS.vanguard;   // Phase 4 · B: a weekly run's lent ship
  comps.push(['rocket', 'Ship · '+sh.name, WEAPONS[sh.weapon].name, 'p2w']);
  if (live) {
    for (const w of pl.weapons) {
      const d = WEAPONS[w.key], V = evoOf(w), f = phase2Fork(w);
      comps.push([wIcon(w.key, w), V ? V.name : d.name + (f ? ' · ' + f.title : ''), V ? '★ EVO' : 'Lv '+w.level, 'weapon']);
    }
    if (pl.projBonus > 0) comps.push(['plus','Multishot','+'+pl.projBonus,'weapon']);
    if (pl.projMult > 1)  comps.push(['power','Overcharge','×'+pl.projMult.toFixed(2),'weapon']);
    if (pl.rangeMult > 1) comps.push(['range','Firing Range','×'+pl.rangeMult.toFixed(2),'weapon']);
    if (pl.knockback > 0.1) comps.push(['power','Knockback','×'+pl.knockback.toFixed(2),'weapon']);
    if (pl.shieldMax > 0) comps.push(['shield','Shield',(pl.shield||0)+'/'+pl.shieldMax,'weapon']);
    if (pl.regen > 0)     comps.push(['heartplus','Regen','+'+pl.regen.toFixed(1)+'/s','weapon']);
  } else {
    const m = save.meta, p = save.p2w, r = save.relics;
    for (const d of META_DEFS)  if (m[d.key] > 0) comps.push([d.icon, d.name, 'Lv '+m[d.key], 'meta']);
    if ((p.speedPlus | 0) > 0) comps.push(['fastforward', 'Fast Forward', (p.speedPlus | 0) >= 2 ? '1.33× + 1.67×' : '1.33×', 'p2w']);   // Phase 3.5 (P2W_DEFS is gone)
    if (p.coinDoubler) comps.push(['coin', '×2 Coins, forever', 'OWNED', 'p2w']);
    for (const k in r) if (r[k] > 0 && RELIC_META[k]) { const [ic,nm] = RELIC_META[k]; comps.push([ic, 'Relic · '+nm, '+'+r[k], 'relic']); }
  }
  $('compSection').textContent = live ? 'Equipped Weapons' : 'Active Components';

  $('compList').innerHTML = comps.length
    ? comps.map(([ic,nm,tag,cls]) =>
        `<div class="comp-row c-${cls}"><span class="ic">${ico(ic,18)}</span><span class="nm">${nm}</span><span class="tag">${tag}</span></div>`).join('')
    : '<p class="empty-hint">Nothing yet</p>';

  p3StatsExtras(!!live);                          // Phase 3: rule line, meta toggle, Threat ladder grid

  // ---- records / high scores (lifetime personal bests) ----
  const L = save.lifeStats || {};
  const recGrid = $('recordGrid');
  if (recGrid) {
    const recs = [
      ['fastforward','Best Wave',   +L.bestWave||0],
      ['clock','Best Survival',     mmss(L.bestTime||0)],
      ['power','Best Level',        +L.bestLevel||1],
      ['gun','Most Weapons',        +L.bestWeapons||1],
      ['skull','Total Kills',       fmt(L.kills||0)],
      ['boss','Bosses Slain',       fmt(L.bosses||0)],
      ['coin','Lifetime Coins',     fmt(L.coins||0)],
      ['refresh','Runs Played',     fmt(L.runs||0)],
      ...expRecordCards(),                        // 1.1 expedition clears + best clear time
    ];
    recGrid.innerHTML = recs.map(([ic,l,v]) =>
      `<div class="stat-card"><div class="ic">${ico(ic,22)}</div><div class="sc-meta"><span>${l}</span><b>${v}</b></div></div>`
    ).join('');
  }

  // premium-relic deploy toggle reflects the saved setting
  const rt = $('relicToggle'); if (rt) rt.checked = save.useRelics !== false; applyCleanRuleText();
  // battle log — recent runs tagged CLEAN vs BOOSTED (crate relics or ×2 Coins on; until 3.4 the tag said PREMIUM, but nothing of it is sold); SKIP marks an old run from before 2.5
  const log = $('battleLog');
  if (log) {
    const rows = (save.battleLog || []).slice(0, 12);
    log.innerHTML = rows.length
      ? rows.map(r => {
          const tag = r.premium ? `<span class="tag bl-prem">BOOSTED</span>` : `<span class="tag bl-clean">CLEAN</span>`;
          const skip = (r.skipped ? ` <span class="tag bl-skip">SKIP</span>` : '') + expLogTag(r);
          return `<div class="comp-row c-${r.premium?'p2w':'weapon'}"><span class="nm">Wave ${+r.wave||0} · ${mmss(r.time||0)} · ${fmt(r.kills||0)} kills</span>${tag}${skip}</div>`;
        }).join('')
      : '<p class="empty-hint">No runs yet</p>';
  }
}

// ---- SUPPLY CRATE (store pivot 0.10): EARN-ONLY. Opened with Crate Keys earned in play — never sold
// or money. One key = one pull = one permanent stat relic. No ×100 pulls.
const CRATE_PITY = 10;                                      // the 10th pull of a dry streak is forced to Legendary
const KEY_SOURCES = { boss:1, ultra:3, login7:1, questEvery:2 };
const STAT_LABEL = { dmg:'Damage', hp:'Hull', speed:'Move speed', firerate:'Fire rate', magnet:'Magnet', xp:'XP gain', crit:'Crit' };
function rarityRoll() {
  const total = GACHA.reduce((a,g)=>a+g.w,0); let r = Math.random()*total;
  for (const g of GACHA) { r -= g.w; if (r <= 0) return g; }
  return GACHA[0];
}
// exact odds from the GACHA weights + the pity rule as doPull implements it
function crateOdds() {
  const total = GACHA.reduce((a,g)=>a+g.w,0);
  const base = GACHA.map(g => ({ rar:g.rar, p:g.w/total, items:g.items }));
  const q = base.filter(b => b.rar === 'legend' || b.rar === 'mythic').reduce((a,b)=>a+b.p,0);
  const myth = (base.find(b => b.rar === 'mythic') || { p:0 }).p;
  // expected pulls per Legendary+ with a forced hit on the CRATE_PITY-th dry pull: sum_{k<PITY} (1-q)^k
  const cycle = q > 0 ? (1 - Math.pow(1 - q, CRATE_PITY)) / q : CRATE_PITY;
  return { base, total, legendPlusEff: 1 / cycle, mythicEff: myth };
}
const pctStr = (p) => (Math.round(p * 1000) / 10) + '%';
function crateOddsHTML(compact) {
  const o = crateOdds();
  const dry = Math.min(save.pity | 0, CRATE_PITY - 1);
  if (compact) return o.base.map(b => `<span class="co-chip r-${b.rar}">${RAR_LABEL[b.rar]} ${pctStr(b.p)}</span>`).join('');
  const pityTxt = `After <b>${CRATE_PITY-1}</b> crates in a row without a Legendary or Mythic, the next one holds at least a Legendary. You are at <b>${dry}/${CRATE_PITY-1}</b>.`;
  const rows = o.base.map(b => {
    const seen = {}, rel = [];
    for (const it of b.items) { const k = it.stat + it.amt; if (!seen[k]) { seen[k] = 1; rel.push('+' + it.amt + ' ' + (STAT_LABEL[it.stat] || it.stat)); } }
    return `<tr class="r-${b.rar}"><td class="co-r">${RAR_LABEL[b.rar]}</td><td class="co-p">${pctStr(b.p)}</td><td class="co-i">${rel.join(' · ')}</td></tr>`;
  }).join('');
  const sum = o.base.reduce((a,b)=>a+Math.round(b.p*1000),0) / 10;
  return `<table class="crate-odds-t"><thead><tr><th>Rarity</th><th>Chance</th><th>One of these relics</th></tr></thead>
    <tbody>${rows}</tbody><tfoot><tr><td>Total</td><td>${sum}%</td><td></td></tr></tfoot></table>
    <p class="co-pity">${pityTxt}</p>
    <p class="co-eff">All in all about 1 crate in ${Math.round(1 / o.legendPlusEff)} is Legendary or better.</p>`;
}
function renderCrate() {
  const k = save.crateKeys | 0;
  const bal = $('crateKeyBal'); if (bal) bal.textContent = fmt(k);
  const odds = $('crateOdds'); if (odds) odds.innerHTML = crateOddsHTML(false);
  const b1 = $('pull1'), b10 = $('pull10');
  if (b1) b1.disabled = k < 1;
  if (b10) b10.disabled = k < 10;
  const off = $('crateOff'); if (off) off.hidden = save.useRelics !== false;
}
function grantCrateKeys(n) {
  n = n | 0; if (n <= 0) return 0;
  save.crateKeys = (save.crateKeys | 0) + n; persist();
  return n;
}
function bossKeyDrop(e) { return grantCrateKeys(e && e.ultra ? KEY_SOURCES.ultra : KEY_SOURCES.boss); }
let lastPull = { n:1 };   // last crate pull, so the result popup can offer "Open again ×N"
function doPull(n) {
  n = n === 10 ? 10 : 1;
  if ((save.crateKeys | 0) < n) { toast('Not enough ' + ico('cratekey',13) + ' Crate Keys'); return; }
  lastPull = { n };
  save.crateKeys = (save.crateKeys | 0) - n;
  const results = [];
  for (let i = 0; i < n; i++) {
    let tier = rarityRoll();
    // pity (shown to the player by crateOddsHTML): CRATE_PITY-th consecutive pull without Legendary+ becomes Legendary
    if (tier.rar==='legend' || tier.rar==='mythic') save.pity = 0; else save.pity = (save.pity | 0) + 1;
    if (save.pity >= CRATE_PITY) { tier = GACHA.find(g=>g.rar==='legend'); save.pity = 0; }
    const item = pick(tier.items);
    save.relics[item.stat] = (save.relics[item.stat] || 0) + item.amt;
    results.push({ ...item, rar:tier.rar });
  }
  persist(); refreshWallet(); renderCrate();
  SFX.crate(Math.max(...results.map(r => ['common','rare','epic','legend','mythic'].indexOf(r.rar))));
  showGacha(results);
}
function showGacha(results) {
  $('gachaTitle').textContent = results.length>1 ? results.length+'× Crate Results!' : 'You Got…'; $('gachaResult').classList.toggle('one', results.length < 2);
  const wrap = $('gachaItems'); wrap.innerHTML='';
  results.forEach((r,i)=>{
    const el = document.createElement('div');
    el.className = 'gacha-card r-'+r.rar; el.style.animationDelay = Math.min(i*0.05, 1.2)+'s';
    el.innerHTML = `<div class="ic">${ico(r.icon,30)}</div><div class="nm">${r.nm}</div>
      <div class="rr">${RAR_LABEL[r.rar]}</div><div class="g-desc">+${r.amt} ${STAT_LABEL[r.stat] || r.stat}</div>`;
    wrap.appendChild(el);
  });
  const again = $('gachaAgain'), keys = save.crateKeys | 0;
  if (again) {
    again.classList.toggle('hidden', keys < lastPull.n);
    again.innerHTML = `${ico('refresh',15)} Open Again ×${lastPull.n} <span class="cost">${ico('cratekey',13)} ${lastPull.n}</span>`;
  }
  const ol = $('gachaOddsLine'); if (ol) { ol.innerHTML = crateOddsHTML(true) + ` <span class="co-keys">${ico('cratekey',12)} ${fmt(keys)} key${keys===1?'':'s'} left</span>`; ol.classList.remove('hidden'); }
  const c = $('gachaClose'); if (c) c.textContent = 'Awesome!';
  show('gachaResult');
}
function closeGachaResult() {
  hide('gachaResult');
  const ol = $('gachaOddsLine'); if (ol) { ol.innerHTML = ''; ol.classList.add('hidden'); }
  const c = $('gachaClose'); if (c) c.textContent = 'Awesome!';
}

// ---- earn-only key sources outside combat: day-7 login, every 2nd lifetime-quest step. Wrapped here (not edited
// in place) so the login / quest code stays untouched.
{
  const _claimDaily = claimDaily;
  claimDaily = function () {
    const idx = loginDayIndex(), before = save.login.streak | 0;
    const r = _claimDaily.apply(this, arguments);
    if (idx === 6 && (save.login.streak | 0) > before && grantCrateKeys(KEY_SOURCES.login7))
      setTimeout(() => toast('Day 7 bonus &nbsp;+' + KEY_SOURCES.login7 + ' ' + ico('cratekey',14) + ' Crate Key', 1800), 1900);
    return r;
  };
  const _claimQuest = claimQuest;
  claimQuest = function (id) {
    const before = (save.quests && save.quests[id]) | 0;
    const r = _claimQuest.apply(this, arguments);
    const after = (save.quests && save.quests[id]) | 0;
    if (after > before && after % KEY_SOURCES.questEvery === 0 && grantCrateKeys(1))
      setTimeout(() => toast('Mission milestone &nbsp;+1 ' + ico('cratekey',14) + ' Crate Key', 1600), 1700);
    return r;
  };
}

// ---- REVIVES are capped per run (0.11): Phase 3.5 removes the paid gem revive; the ad revive (1 per run) stays,
// and the Ad-Free Pass makes it a free tap
const REVIVE_CAP = { ad:1 };
function adRevivesLeft()  { return G.adRevived || p4Lent() ? 0 : REVIVE_CAP.ad; }   // Phase 4 · B: none in a weekly run
function renderReviveButtons() {
  const noAds = !!(save.adFree || save.supporter);
  const al = adRevivesLeft();
  const ab = $('adReviveBtn');
  if (ab) { ab.style.display = al > 0 ? 'flex' : 'none'; const c = ab.querySelector('.cost'); if (c) c.textContent = noAds ? 'FREE' : 'AD'; }
  const left = $('reviveLeft');
  if (left) left.innerHTML = al > 0 ? `Revives left this run: <b>${al}</b> ${noAds ? 'free' : 'ad'}` : p4Lent() ? '' : 'No revives left this run';   // Phase 4 · B: the Weekly tab says that there is none
}

// ---- CLEAN RUNS (0.14, decision #15) — the ONE place that decides it.
// Clean (owner decision #15) = crate relics switched off AND no premium-shop boost active. ×2 Coins (no longer sold since
// 2026-12-18; owners keep it) has its own on/off switch (save.useCoinDoubler). Since 4.0.2 the fourth slots count as well (owner, 2027-01-01): their
// switch is save.useSlots. Every ship (all are coin-priced) and Fast Forward speeds (faster is harder, not stronger) do not affect it. Legacy combat
// boosts are refunded and zeroed by migrateSave.
const PAID_COMBAT_KEYS = ['megaDmg', 'vip', 'guardian', 'arsenal'];
function paidCombatBoostsActive() { const p = save.p2w || {}; return PAID_COMBAT_KEYS.filter(k => (p[k] | 0) > 0); }
const slotsBought = () => { const hp = P35().hp || {}; return ['w', 'p'].filter(t => hp[t] && !(t === 'w' && p3Rule().slotMax)); };      // the fourth slots this ship can use
const slotsOwned = () => slotsBought().length > 0;
const slotsActive = () => slotsOwned() && save.useSlots !== false && save.useMeta !== false && !p4Lent();
function isCleanLoadout() { return !relicsActive() && !coinDoublerActive() && !slotsActive() && paidCombatBoostsActive().length === 0; }
const andList = (L) => (L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1]);
const cleanOff = () => andList(['crate relics'].concat(slotsOwned() ? ['fourth slots'] : [], save.p2w && save.p2w.coinDoubler ? ['×2 Coins'] : [])) + ' off';     // only what this pilot has
function applyCleanRuleText() {                    // the switches of the Loadout that decide it, and the one line under them
  const purist = QUEST_FIELDS.find(q => q.id === 'purist');
  if (purist) purist.unit = 'in a clean run (' + cleanOff() + ')';
  const sw = (id, own, on) => { const el = $(id), row = el && el.closest('label'); if (row) row.hidden = !own; if (el) el.checked = on !== false; };
  const st = document.querySelector('#slotsToggle + span small'); if (st) st.textContent = slotsBought().map(t => 'one more ' + (t === 'w' ? 'weapon' : 'passive')).join(', ').replace(/^o/, 'O');
  sw('slotsToggle', slotsOwned(), save.useSlots); sw('coinDoublerToggle', !!(save.p2w && save.p2w.coinDoubler), save.useCoinDoubler);
  const note = $('cleanNote'); if (note) note.innerHTML = isCleanLoadout() ? '<b>The next run is CLEAN.</b>' : 'A <b>CLEAN</b> run: ' + cleanOff() + '.';
}

// ---- one-time "Store update" modal after the v1 -> v2 migration (reuses the reward popup)
const commas = (v) => String(Math.round(v) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');   // exact, never "1.2k"
function showStoreNotice() {
  const n = save.storeNotice; if (!n || typeof n !== 'object') return;
  const t = $('gachaTitle'), items = $('gachaItems'); if (!t || !items) return;
  const lines = (Array.isArray(n.lines) ? n.lines : []).filter(l => l && typeof l === 'object'), kept = Array.isArray(n.kept) ? n.kept : [];
  t.innerHTML = ico('store',24) + ' Store update';
  items.innerHTML = `<div class="store-notice">
    <p>NOVA no longer sells combat power, and real time (1x) is now free for everyone. What you spent on items that were retired or became free is back in your wallet at full price, in coins:</p>
    ${lines.length ? `<ul>${lines.map(l => `<li><span>${p3Esc(l.label)}</span><b>+${commas((l.gems|0) * P35_R)} ${ico('coin',13)}</b></li>`).join('')}</ul>
    <p class="sn-total">Total refunded: <b>+${commas((n.refund|0) * P35_R)} ${ico('coin',14)}</b></p>` : ''}
    ${kept.map(k => `<p class="sn-kept">${ico('fastforward',13)} ${p3Esc(k)}</p>`).join('')}
    <p class="sn-foot">Relics you already own are kept. Crates now open with Crate Keys earned in play (bosses, first clears, login day 7, missions).</p>
  </div>`;
  const again = $('gachaAgain'); if (again) again.classList.add('hidden');
  $('gachaResult').classList.remove('one'); const c = $('gachaClose'); if (c) c.textContent = 'Got it';
  show('gachaResult');
  save.storeNotice = null; persist();   // shown exactly once
}

// ================================================================== GOALS: quests + daily challenges
// Quest tracks: each is a CHAIN — step N unlocks only after step N-1 is claimed.
// A whole track also stays hidden until you've claimed `unlockAt` quests overall
// (the "finish a prior SET" gate). Rewards start HIGH then settle to NORMAL,
// while targets balloon — so later goals get steadily harder for the same payout.
function questSteps(base, mult, count) {
  const s = []; let t = base;
  for (let i = 0; i < count; i++) { s.push({ target: Math.round(t), reward: Math.max(6, 22 - i*2) }); t *= mult; }
  return s;
}
// agg 'sum'  => each step counts events accumulated SINCE the step became active (resets on claim)
// agg 'max'  => each step needs a single run (after activation) to hit the target
// Progress only counts AFTER a track unlocks — nothing earned beforehand carries over.
// The final step of every trail unlocks that track's ability (Phase 3.5: equipped in Loadout, never a card).
// Roadmap 1.4 re-pace for 40-wave expeditions (rewards unchanged: 22, 20, … 6 per step; Phase 3.5: ge paid in coins).
// Ascendant ends at L45 (bots: mid L42 at W30, L46 at W35, L49-50 at W40) instead of L53, which only an Endless run
// reached. Boss Hunter totals 66 bosses (≈17 full clears at 4 bosses each) instead of 144 (36 clears).
const EXP_ASCEND_STEPS = [5, 7, 9, 12, 15, 19, 24, 30, 37, 45].map((t, i) => ({ target: t, reward: Math.max(6, 22 - i*2) }));
const EXP_BOSS_STEPS   = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15].map((t, i) => ({ target: t, reward: Math.max(6, 22 - i*2) }));
// release 3.5: Veteran asked for 210 runs of 4+ waves (3, 4, 6 … 62): out of reach (no bot account finished it in 20 h, it takes about 58) and it paid for ending runs
// early. Now 32 runs that play 10 waves, so past the first sector boss. Counted runs and claimed steps stay.
const VET_WAVES = 10, VET_STEPS = [1, 1, 2, 2, 3, 3, 4, 5, 5, 6].map((t, i) => ({ target: t, reward: Math.max(6, 22 - i*2) }));
const QUEST_FIELDS = [
  { id:'slayer',   icon:'skull', name:'Slayer',      stat:'kills',     agg:'sum', verb:'Defeat',      unit:'enemies',      unlockAt:0,  weapon:'tempest',     steps:questSteps(25,  1.5,  12) },
  { id:'survivor', icon:'clock', name:'Survivor',    stat:'bestTime',  agg:'max', verb:'Survive',     unit:'s in a run',   unlockAt:0,  weapon:'chrono',      steps:questSteps(30,  1.35, 10) },
  { id:'tycoon',   icon:'coin', name:'Tycoon',      stat:'coins',     agg:'sum', verb:'Earn',        unit:'coins',        unlockAt:3,  weapon:'meteor',      steps:questSteps(150, 1.5,  12) },
  { id:'ascend',   icon:'starburst', name:'Ascendant',   stat:'bestLevel', agg:'max', verb:'Reach level', unit:'in one run',   unlockAt:6,  weapon:'singularity', steps:EXP_ASCEND_STEPS },
  { id:'boss',     icon:'boss', name:'Boss Hunter', stat:'bosses',    agg:'sum', verb:'Slay',        unit:'bosses',       unlockAt:9,  weapon:'annihilate',  steps:EXP_BOSS_STEPS },
  { id:'veteran',  icon:'medal', name:'Veteran',     stat:'runs',      agg:'sum', verb:'Fly',         unit:'runs of 10+ waves', unlockAt:12, weapon:'cryo',       steps:VET_STEPS, waves:VET_WAVES },
  { id:'purist',   icon:'shield', name:'Purist',      stat:'cleanWave', agg:'max', verb:'Reach wave',  unit:'in a clean run (crate relics off)', unlockAt:3, weapon:'goldrush',
    steps:[{target:8,reward:22},{target:12,reward:20},{target:16,reward:18},{target:20,reward:16},{target:25,reward:30}] },
];
function questRunContribution(f, earned) {
  switch (f.stat) {
    case 'kills':     return G.kills;
    case 'coins':     return earned;
    case 'bosses':    return G.bossesKilled;
    case 'runs':      return (G.runWaves || 0) >= (f.waves || QUALIFY_WAVES) ? 1 : 0;   // only runs that played that many waves
    case 'bestTime':  return Math.floor(G.time);
    case 'bestLevel': return G.player.level;
    case 'cleanWave': return G.cleanRun ? G.bestWave : 0;   // only counts runs with no premium gear
  }
  return 0;
}
// Daily challenge templates (per-run objectives). 3 picked per day, seeded by date.
const CHAL_POOL = [
  { id:'kills',  stat:'kills',       icon:'skull', verb:'Defeat',             unit:'enemies', base:80,  reward:12 },
  { id:'time',   stat:'time',        icon:'clock', verb:'Survive',            unit:'seconds', base:90,  reward:12 },
  { id:'level',  stat:'level',       icon:'starburst', verb:'Reach level',        unit:'',        base:9,   reward:10 },
  { id:'waves',  stat:'waves',       icon:'fastforward', verb:'Clear',              unit:'waves',   base:5,   reward:12 },
  { id:'coins',  stat:'coins',       icon:'coin', verb:'Collect',            unit:'coins',   base:150, reward:10 },
  { id:'boss',   stat:'bosses',      icon:'boss', verb:'Kill',               unit:'boss(es)',base:1,   reward:14 },
  { id:'weapon', stat:'weaponLevel', icon:'gun', verb:'Get a weapon to Lv', unit:'',        base:5,   reward:10 },
];

// ---- Mastery tier — one-time achievements tied to specific weapons & ships, and (release 3.5) to the far end of the game.
// Lifetime (never resets); progress is committed at run-end like quests.
function evHas(k)   { return save.mastery.evolved.includes(k) ? 1 : 0; }
const EV_KEYS = ['blaster','spread','missile','orbit','nova','laser','shield'];
function evCount()  { return EV_KEYS.filter(k => save.mastery.evolved.includes(k)).length; }
function shKills(s) { return save.mastery.shipKills[s]     || 0; }
function shRuns(s)  { return save.mastery.shipRuns[s]      || 0; }
function shTime(s)  { return save.mastery.shipBestTime[s]  || 0; }
function shLevel(s) { return save.mastery.shipBestLevel[s] || 0; }
function shCleared() { const S = (save.exp && save.exp.ship) || {}; return Object.keys(SHIPS).filter(k => S[k] && S[k].clears > 0).length; }
function topThreat() { let t = 0; for (const k in save.ladder || {}) { const c = (save.ladder[k] || {}).c || []; for (let r = c.length - 1; r > t; r--) if (c[r] > 0) t = r; } return t; }   // the highest level cleared in any ship
const EVO = (k) => ({ id:'evo_' + k, tier:'weapon', icon:WEAPONS[k].icon, name:WEAPONS[k].name, desc:'Evolve it once', reward:12, prog:()=>[evHas(k),1] });      // release 4.0: either ending counts
const MASTERY_DEFS = [
  // ---- weapon mastery: evolve each weapon (lifetime) ----
  ...EV_KEYS.map(EVO),
  { id:'evo_all',     tier:'weapon', icon:'trophy',  name:'Master of Arms',   desc:'Evolve all 7 weapons',      reward:60, prog:()=>[save.mastery.six ? 7 : evCount(),7] },   // six: ready under the old rule (6)
  { id:'evo_ends',    tier:'weapon', icon:'corona',  name:'Full Arsenal',     desc:'Find all 14 evolutions',    reward:100, prog:()=>[save.codex.evos.length,EVO_TOTAL] },   // release 4.0
  // ---- hangar mastery: own & pilot each ship ----
  { id:'ship_all',    tier:'hangar', icon:'rocket',  name:'Full Hangar',        desc:'Unlock all 5 ships',                   reward:50, prog:()=>[save.ships.length,5] },
  { id:'m_vanguard',  tier:'hangar', icon:'medal',   name:'Old Reliable',       desc:'2,000 lifetime kills in the Vanguard', reward:15, prog:()=>[shKills('vanguard'),2000] },
  { id:'m_reaper',    tier:'hangar', icon:'skull',   name:'Glass Tactician',    desc:'Reach level 18 in a Reaper run',       reward:18, prog:()=>[shLevel('reaper'),18] },
  { id:'m_bastion',   tier:'hangar', icon:'shield',  name:'Immovable',          desc:'Survive 4 min in a Bastion run',       reward:18, prog:()=>[shTime('bastion'),240] },
  { id:'m_specter',   tier:'hangar', icon:'swirl',   name:'Ghost in the Dark',  desc:'1,500 lifetime kills in the Specter',  reward:18, prog:()=>[shKills('specter'),1500] },
  { id:'m_sovereign', tier:'hangar', icon:'crown',   name:'Long Live the King', desc:'Complete 10 runs (4+ waves) in the Sovereign',    reward:18, prog:()=>[shRuns('sovereign'),10] },
  // ---- far goals (release 3.5): the maps, Threat and Endless had no goal at all ----
  { id:'far_kills',   tier:'far', icon:'skull',   name:'Swarm Breaker',       desc:'Defeat 250,000 enemies in all runs',      reward:40,  prog:()=>[save.lifeStats.kills | 0,250000] },
  { id:'far_veil',    tier:'far', icon:'map',     name:'Through the Veil',    desc:'Clear wave 40 on The Veil',               reward:40,  prog:()=>[Math.min(1, mapRec('veil').c),1] },
  { id:'far_line',    tier:'far', icon:'shield',  name:'Hold the Line',       desc:'Clear wave 40 on the Last Line',          reward:40,  prog:()=>[Math.min(1, mapRec('line').c),1] },
  { id:'far_fleet',   tier:'far', icon:'rocket',  name:'Every Ship Home',     desc:'Clear the expedition in all 5 ships',     reward:50,  prog:()=>[shCleared(),5] },
  { id:'far_threat5', tier:'far', icon:'threat',  name:'Danger Pay',          desc:'Clear Threat 5 in any ship',              reward:40,  prog:()=>[topThreat(),5] },
  { id:'far_threat10',tier:'far', icon:'threat',  name:'Nothing Left to Fear',desc:'Clear Threat 10 in any ship',             reward:100, prog:()=>[topThreat(),10] },
  { id:'far_endless', tier:'far', icon:'nova',    name:'Past the Edge',       desc:'Reach wave 60 in Endless',                reward:40,  prog:()=>[(save.exp && save.exp.endlessBest) | 0,60] },
];
// once, at the first start of 3.5: who had Master of Arms ready to claim with the six weapons of the old rule keeps it ready
function masteryNorm() { const M = save.mastery; if (M.v35 === 1) return; M.v35 = 1; if (!M.claimed.evo_all && EV_KEYS.slice(0, 6).every(k => evHas(k))) M.six = 1; }
// release 4.0: a weapon evolved before there were two endings has found the one there was. Once, for the second round of the weapons: Chain Arc gave its place and its
// evolution to Prism Array, and who knew the evolution that had this name knows the form
function codexNorm() { const C = save.codex, ok = new Set();
  if (!C.r2) { C.r2 = 1; for (const k of ['forks', 'evos']) C[k] = C[k].map(x => (x === 'laser.chain' ? 'laser.prism' : x)).filter((x, i, a) => a.indexOf(x) === i); if (C.evos.includes('laser.lance') && !C.forks.includes('laser.prism')) C.forks.push('laser.prism'); }
  const L = C.evos; for (const k in PHASE2_FORKS) for (const f of PHASE2_FORKS[k]) ok.add(k + '.' + f.id);
  save.codex.evos = L.filter((x, i) => ok.has(x) && L.indexOf(x) === i); for (const k of EV_KEYS) if (evHas(k) && !save.codex.evos.some(x => x.indexOf(k + '.') === 0)) save.codex.evos.push(k + '.' + FORK0[k]); }
const masteryDone      = (d) => { const [c,t]=d.prog(); return c>=t; };
const masteryClaimable = (d) => !save.mastery.claimed[d.id] && masteryDone(d);

// LOCAL calendar date — the same clock as resetCountdown() (local midnight). Old saves used UTC keys;
// dailyClockMigrate() (Phase-0 region) relabels them once so nobody loses or double-claims a day.
function localDateStr(d) { const p2 = (n) => (n < 10 ? '0' : '') + n; return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); }
function todayStr() { return localDateStr(new Date()); }
function hashStr(s) { let h=2166136261>>>0; for (let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619);} return h>>>0; }
function seededRng(seed) { let a=seed>>>0; return () => { a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
// Targets come from the player's OWN records (dailyTargets, Phase-0 region) and never compound per
// day played. `src` is an optional save-like object (tests); a number (the old `tier`) is ignored.
function genDailyChallenges(dateStr, src) {
  const T = dailyTargets(src && typeof src === 'object' ? src : save);
  const rng = seededRng(hashStr(dateStr));
  const pool = CHAL_POOL.filter(t => T[t.stat] != null), picks = [];
  for (let i=0;i<3 && pool.length;i++) picks.push(pool.splice(Math.floor(rng()*pool.length),1)[0]);
  return picks.map(t => ({
    tmpl:t.id, stat:t.stat, icon:t.icon, verb:t.verb, unit:t.unit, note:t.note,
    target: Math.max(1, Math.round(T[t.stat])),
    reward: t.reward,
    prog: 0, claimed: false,
  }));
}
function ensureDaily() {
  const today = todayStr(), set = save.daily.chals;
  if (save.daily.date !== today || !Array.isArray(set) || set.some(c => !c || typeof c !== 'object')) {   // a new day, or a damaged set
    save.daily.date = today; save.daily.v = 2;
    save.daily.chals = genDailyChallenges(today);
    persist();
  }
}
function resetCountdown() {
  const now = new Date(), end = new Date(now); end.setHours(24,0,0,0);
  const ms = end-now, h = Math.floor(ms/3.6e6), m = Math.floor(ms%3.6e6/6e4);
  return h+'h '+m+'m';
}
// current run's value for a given stat (0 when not in a run)
function runValue(stat) {
  if (G.state === 'menu' || !G.player) return 0;
  switch (stat) {
    case 'kills':       return G.kills;
    case 'time':        return Math.floor(G.time);
    case 'waves':       return G.runWaves || 0;              // waves cleared this run
    case 'wave':        return (G.runWaves || 0) + 1;        // legacy 'reach wave N' sets: as if started from wave 1
    case 'coins':       return Math.round(G.runCoins);
    case 'level':       return G.player.level;
    case 'bosses':      return G.bossesKilled;
    case 'weaponLevel': return Math.max(1, ...G.player.weapons.map(w=>w.level));
  }
  return 0;
}
const challengeName  = (c) => p3Esc(`${c.verb} ${fmt(c.target)}${c.unit?' '+c.unit:''} in a run`);   // HTML-safe: the set is stored in the save
const challengeEffProg = (c) => Math.max(c.prog, runValue(c.stat));
const totalQuestsClaimed = () => Object.values(save.quests).reduce((a,b)=>a+b,0);
const questProgressVal = (f) => save.questProg[f.id] || 0;
function questHow(f) {                                 // how to get the ultimate at the end of a track: how far it is, or when it opens
  const n = f.steps.length, t = totalQuestsClaimed();
  return `Missions → <b>${f.name}</b>: ` + (t < f.unlockAt ? `opens after ${f.unlockAt} missions (${t} so far)` : `${Math.min(save.quests[f.id] | 0, n)} of ${n} done`);
}
// run end, split in two so the victory screen can store it (Phase 3 fix): runSummary() reads the finished run (G) into
// plain data, commitSummary() writes it into the save. Collect does both at once (commitRun); expVictory keeps the
// summary in pendingRun and the next boot commits it if the app died before Collect (expBankPending).
function runSummary(earned, outcome) {
  const p = G.player, ship = p4RunShip(), q = {}, dv = {}, wk = G.wk ? G.wk.id : undefined;   // wk: a weekly run (Phase 4 · B)
  for (const f of QUEST_FIELDS) q[f.id] = questRunContribution(f, earned);
  for (const c of CHAL_POOL) dv[c.stat] = runValue(c.stat);
  return {
    earned, kills: G.kills, bosses: G.bossesKilled, xp: G.runXp || 0, waves: G.runWaves || 0, time: G.time,
    level: p.level, weapons: p.weapons.length, bestWave: G.bestWave, ship, qual: runQualifies() ? 1 : 0, q, dv, day: todayStr(), wk, map: MP().id,
    // battle log: newest first, flags whether premium loot-crate gear was deployed
    log: { wave:G.bestWave, time:Math.floor(G.time), kills:G.kills, coins:earned,
           premium:!!G.premiumUsed, ship, cy:1,   // cy: coins already at COIN_YIELD
           out:outcome||'fell', cleared:G.cleared?1:0, r:G.rung|0, m:G.mut||null, pu:G.pure?1:0, wk, mp:MP().ix ? MP().id : undefined },   // 1.1 outcome · Phase 3 rung / mutator / pure
  };
}
function commitSummary(S) {
  const L = save.lifeStats;
  L.kills      += S.kills;
  L.coins      += S.earned;
  L.bosses     += S.bosses;
  L.runs       += 1;
  L.totalXp     = (L.totalXp||0) + (S.xp||0);
  L.wavesPlayed = (L.wavesPlayed||0) + (S.waves||0);
  if (!S.wk) {                                   // Phase 4 · B: a weekly run (lent loadout) sets no record and counts for no ship
    L.bestTime    = Math.max(L.bestTime,  Math.floor(S.time));
    L.bestLevel   = Math.max(L.bestLevel, S.level);
    L.bestWeapons = Math.max(L.bestWeapons||1, S.weapons);
    L.bestWave    = Math.max(L.bestWave||0, S.bestWave);
    L.bestRunWaves = Math.max(L.bestRunWaves||0, S.waves||0);   // most waves actually played in one run
    if (S.bestWave > (save.maxWave||1)) save.maxWave = S.bestWave;
    const R = mapRec(typeof S.map === 'string' ? S.map : MAPS[0].id); R.w = Math.max(R.w | 0, S.bestWave);   // release 3.0
  }
  save.battleLog = save.battleLog || [];
  save.battleLog.unshift(Object.assign({}, S.log));
  if (save.battleLog.length > 20) save.battleLog.length = 20;
  // per-ship piloting stats (drives the hangar Mastery challenges)
  const ship = S.ship || 'vanguard', mk = save.mastery;
  if (!S.wk) {
    mk.shipKills[ship]     = (mk.shipKills[ship]||0) + S.kills;
    mk.shipRuns[ship]      = (mk.shipRuns[ship]||0) + (S.qual ? 1 : 0);
    mk.shipBestTime[ship]  = Math.max(mk.shipBestTime[ship]||0,  Math.floor(S.time));
    mk.shipBestLevel[ship] = Math.max(mk.shipBestLevel[ship]||0, S.level);
  }
  // quests: accumulate ONLY for unlocked, not-yet-finished tracks (counts from unlock onward)
  const total = totalQuestsClaimed();
  for (const f of QUEST_FIELDS) {
    if (total < f.unlockAt || save.quests[f.id] >= f.steps.length) continue;
    const v = +(S.q || {})[f.id] || 0;
    if (f.agg === 'max') save.questProg[f.id] = Math.max(save.questProg[f.id], v);
    else                 save.questProg[f.id] += v;
  }
  ensureDaily();                                 // dailies: only the day the run was played (a recovered run may be older)
  if (!S.day || S.day === save.daily.date) for (const c of save.daily.chals) c.prog = Math.max(c.prog, +(S.dv || {})[c.stat] || 0);
}
function commitRun(earned) { commitSummary(runSummary(earned, G.outcome)); }
function claimableCount() {
  ensureDaily();
  let n = 0;
  for (const c of save.daily.chals) if (!c.claimed && challengeEffProg(c) >= c.target) n++;
  const total = totalQuestsClaimed();
  for (const f of QUEST_FIELDS) {
    if (total < f.unlockAt) continue;
    const step = f.steps[save.quests[f.id]];
    if (step && questProgressVal(f) >= step.target) n++;
  }
  for (const d of MASTERY_DEFS) if (masteryClaimable(d)) n++;
  try { n += p3bClaimable(); } catch (_) {}   // Phase 3 · B: Board feats ready to claim
  return n;
}
function updateBadges() {
  const n = claimableCount();
  for (const id of ['goalsBadge','pauseGoalsBadge']) {
    const el = $(id); if (!el) continue;
    if (n > 0) { el.textContent = n; el.classList.remove('hidden'); } else el.classList.add('hidden');
  }
  p4WkBadges(n);                                 // Phase 4 · B: the Weekly tab, its dot, the Missions tile
  p4LogDot();                                    // the Hangar tile's dot: a new Flight Log reward
}
function updateTabBadges() {
  ensureDaily();
  let daily=0, lifetime=0, mastery=0;
  for (const c of save.daily.chals) if (!c.claimed && challengeEffProg(c) >= c.target) daily++;
  const total = totalQuestsClaimed();
  for (const f of QUEST_FIELDS) { if (total < f.unlockAt) continue; const step=f.steps[save.quests[f.id]]; if (step && questProgressVal(f) >= step.target) lifetime++; }
  for (const d of MASTERY_DEFS) if (masteryClaimable(d)) mastery++;
  const set = (id,n) => { const el=$(id); if(!el) return; if(n>0){el.textContent=n; el.classList.remove('hidden');} else el.classList.add('hidden'); };
  set('tabBadgeChal', daily); set('tabBadgeQuest', lifetime); set('tabBadgeMastery', mastery);
  let board = 0; try { board = p3bClaimable(); } catch (_) {} set('tabBadgeBoard', board);   // Phase 3 · B
  p4WkBadges(claimableCount());                  // Phase 4 · B
}
function claimChallenge(i) {
  const c = save.daily.chals[i];
  if (!c || c.claimed || challengeEffProg(c) < c.target) return;
  c.prog = challengeEffProg(c); c.claimed = true; const got = p35Grant(c.reward, 'daily');   // Phase 3.5: c.reward is in ge
  persist(); refreshWallet(); SFX.legend(); toast('Challenge complete · +'+commas(got)+' '+ico('coin',14), 1600);
  renderChallenges(); updateBadges();
}
function claimQuest(id) {
  const f = QUEST_FIELDS.find(x=>x.id===id); if (!f) return;
  if (totalQuestsClaimed() < f.unlockAt) return;
  const idx = save.quests[id], step = f.steps[idx];
  if (!step || questProgressVal(f) < step.target) return;
  save.quests[id] = idx + 1;
  save.questProg[id] = 0;                 // the next step starts counting fresh
  const got = p35Grant(step.reward, 'quest');       // Phase 3.5: step.reward is in ge
  let unlocked = null;
  if (save.quests[id] >= f.steps.length && f.weapon && !save.unlockedWeapons.includes(f.weapon)) {
    save.unlockedWeapons.push(f.weapon); unlocked = f.weapon; p3bLog('weapon', f.weapon, 'quest:' + id);   // finished the trail!
    if (typeof p35OnAbilityUnlock === 'function') p35OnAbilityUnlock(f.weapon);   // Phase 3.5 · A7: Lv 1, auto-equip into an empty slot
  }
  persist(); refreshWallet(); SFX.legend();
  if (unlocked) showWeaponUnlock(unlocked);
  else toast('Mission complete · +'+commas(got)+' '+ico('coin',14), 1600);
  renderQuests(); updateBadges();
}
function showWeaponUnlock(key) {
  const d = WEAPONS[key], kd = P35_KIND[key];
  $('gachaTitle').innerHTML = ico('trophy',24) + ' ULTIMATE UNLOCKED!';   // the prize of a mission track (3.5): one card with room for its words
  $('gachaItems').innerHTML =
    `<div class="gacha-card r-legend ult-card ult-${kd}"><div class="ic">${ico(d.icon,56)}</div><div class="nm">${d.name}</div>
     <div class="rr">${P35_KIND_NAME[kd]} ultimate</div><p class="g-desc">${d.desc}</p><p class="g-how">${p35UnlockLine(key)}</p></div>`;
  $('gachaAgain').classList.add('hidden');   // not a crate pull — no "pull again" here
  $('gachaResult').classList.add('one'); show('gachaResult');
}
function renderGoals() {
  ensureDaily(); refreshWallet();
  $('chalReset').textContent = resetCountdown();
  renderChallenges(); renderQuests(); renderMastery(); renderBoard(); updateBadges(); updateTabBadges();
}
function renderChallenges() {
  const list = $('chalList');
  list.innerHTML = save.daily.chals.map((c,i) => {
    const prog = challengeEffProg(c), pct = clamp(prog/c.target*100,0,100), can = !c.claimed && prog>=c.target;
    const btn = c.claimed ? `<button disabled>✓ Done</button>`
      : can ? `<button class="coincost claimable" data-cidx="${i}">Claim ${ico('coin',13)}${commas(p35Coins(c.reward))}</button>`
      : `<button disabled>${ico('coin',13)}${commas(p35Coins(c.reward))}</button>`;
    return `<div class="goal-item ${c.claimed?'done':''}"><div class="ic">${ico(c.icon,24)}</div>
      <div class="info"><h4>${challengeName(c)}</h4>
      <div class="pbar"><div class="pfill" style="width:${pct}%"></div><span>${fmt(Math.min(prog,c.target))}/${fmt(c.target)}</span></div></div>${btn}</div>`;
  }).join('');
  list.querySelectorAll('[data-cidx]').forEach(b => b.onclick = () => claimChallenge(+b.dataset.cidx));
}
function renderQuests() {
  const total = totalQuestsClaimed();
  $('questList').innerHTML = QUEST_FIELDS.map(f => {
    const done = save.quests[f.id], wd = f.weapon ? WEAPONS[f.weapon] : null, kd = P35_KIND[f.weapon];
    const own = wd && save.unlockedWeapons.includes(f.weapon), end = wd ? `<p class="q-end ab-${kd}">${ico(wd.icon,14)} <span>${own ? 'Yours:' : 'Ends with'} <b>${wd.name}</b>, a&nbsp;${P35_KIND_NAME[kd].toLowerCase()}</span></p>` : '';
    if (total < f.unlockAt)
      return `<div class="goal-item locked"><div class="ic">${ico('lock',24)}</div>
        <div class="info"><h4>${f.name}</h4><p class="qsub">Opens after ${f.unlockAt} finished missions (${total} so far)</p>${end}</div></div>`;
    const step = f.steps[done];
    if (!step)
      return `<div class="goal-item done"><div class="ic">${ico(f.icon,24)}</div>
        <div class="info"><h4>${f.name} <span class="lvltag">★ MAXED</span></h4><p class="qsub">All ${f.steps.length} missions complete</p>${end}</div><button disabled>✓</button></div>`;
    const prog = questProgressVal(f), pct = clamp(prog/step.target*100,0,100), can = prog>=step.target;
    const isFinal = done === f.steps.length-1;
    const reward = isFinal && wd
      ? `<button class="coincost ${can?'claimable':''}" ${can?`data-qid="${f.id}"`:'disabled'}>${ico(wd.icon,15)} Unlock</button>`
      : (can ? `<button class="coincost claimable" data-qid="${f.id}">Claim ${ico('coin',13)}${commas(p35Coins(step.reward))}</button>`
             : `<button disabled>${ico('coin',13)}${commas(p35Coins(step.reward))}</button>`);
    return `<div class="goal-item ${isFinal?'final':''}"><div class="ic">${ico(f.icon,24)}</div>
      <div class="info"><h4>${f.name} <span class="lvltag">Step ${done+1}/${f.steps.length}</span></h4>
      <p class="qsub">${f.verb} ${fmt(step.target)} ${step.target === 1 ? f.unit.replace(/^(run|boss)(e?s)\b/, '$1') : f.unit}</p>
      <div class="pbar"><div class="pfill" style="width:${pct}%"></div><span>${fmt(Math.min(prog,step.target))}/${fmt(step.target)}</span></div>${end}</div>${reward}</div>`;
  }).join('');
  $('questList').querySelectorAll('[data-qid]').forEach(b => b.onclick = () => claimQuest(b.dataset.qid));
}
function renderMastery() {
  const m = save.mastery, fmtT = (d,c) => d.id==='m_bastion' ? mmss(c) : fmt(c);
  $('masteryList').innerHTML = MASTERY_DEFS.map(d => {
    const [cur, tgt] = d.prog(), claimed = !!m.claimed[d.id], done = cur >= tgt;
    const pct = clamp(cur/tgt*100, 0, 100);
    const tierTag = d.tier === 'weapon' ? `<span class="lvltag">${ico('power',12)} WEAPON</span>`
      : d.tier === 'far' ? `<span class="lvltag far">${ico('flag',12)} FAR</span>` : `<span class="lvltag ult">${ico('rocket',12)} HANGAR</span>`;
    const btn = claimed ? `<button disabled>✓ Done</button>`
      : done ? `<button class="coincost claimable" data-mid="${d.id}">Claim ${ico('coin',13)}${commas(p35Coins(d.reward))}</button>`
      : `<button disabled>${ico('coin',13)}${commas(p35Coins(d.reward))}</button>`;
    return `<div class="goal-item ${claimed?'done':''}"><div class="ic">${ico(d.icon,24)}</div>
      <div class="info"><h4>${d.name} ${tierTag}</h4><p class="qsub">${d.desc}</p>
      <div class="pbar"><div class="pfill" style="width:${pct}%"></div><span>${fmtT(d,Math.min(cur,tgt))}/${fmtT(d,tgt)}</span></div></div>${btn}</div>`;
  }).join('');
  $('masteryList').querySelectorAll('[data-mid]').forEach(b => b.onclick = () => claimMastery(b.dataset.mid));
}
function claimMastery(id) {
  const d = MASTERY_DEFS.find(x => x.id === id);
  if (!d || !masteryClaimable(d)) return;
  save.mastery.claimed[id] = true; const got = p35Grant(d.reward, 'mastery');   // Phase 3.5: d.reward is in ge
  persist(); refreshWallet(); SFX.legend();
  toast(ico('trophy',16)+' Mastery complete · +'+commas(got)+' '+ico('coin',14), 1600);
  renderMastery(); updateBadges();
}
function switchGoalTab(tab) {
  document.querySelectorAll('#goals .tab').forEach(t => t.classList.toggle('active', t.dataset.tab===tab));
  $('chalPane').classList.toggle('hidden', tab!=='chal');
  $('questPane').classList.toggle('hidden', tab!=='quest');
  $('masteryPane').classList.toggle('hidden', tab!=='mastery');
  const bp = $('boardPane'); if (bp) bp.classList.toggle('hidden', tab!=='board');   // Phase 3 · B
  const wp = $('weekPane'); if (wp) wp.classList.toggle('hidden', tab!=='week');     // Phase 4 · B
  if (tab === 'board') renderBoard();
  if (tab === 'week') p4WkTab();
  introAt('goals');
}

// ================================================================== PHASE 0 · TRUST + MEASURING (roadmap 0.1-0.6)
// Settings, record-scaled daily targets + local-clock migration, qualifying runs, time-based drag
// and the local run log. Hooks elsewhere: update() → dragUpdate/rlTick, startRun → rlStart,
// gameOver → rlDeath, finalizeRun → rlFinish, applyCard → rlCard, hurtPlayer call sites → rlHit.
const GAME_VERSION = '4.0.1';
const RUNLOG_KEY = 'nova_runlog_v1', RUNLOG_MAX = 100, RL_MAX_LEVELUPS = 150;   // 0.6 run log (below)
// 0.3 — a run counts for the Veteran quest (and per-ship run mastery) only after 4 waves were actually
// PLAYED: that is "reach wave 5" from a normal start. Wave-based (not minutes) so it means the same
// at every speed tier and can't be met by idling in a pause menu; instant surrenders never count.
const QUALIFY_WAVES = 4;
function runQualifies() { return (G.runWaves || 0) >= QUALIFY_WAVES; }

// ---- 0.4 time-based drag. Velocity decays as v·e^(−k·t) and position integrates it exactly, so the
// travel distance (v0/k) is identical at any frame rate and any speed tier. k is calibrated so the
// distance equals what the OLD per-frame decay gave at the old default (1/3 speed, 60 fps: dt = 1/180 s):
//   old distance = v0·dt/(1−f)  →  knock f=.86 → 1/k = (1/180)/.14 → k = 25.2 /s
//   pickups f=.90 → k = 18 /s      floating text f=.92 → k = 14.4 /s
const KNOCK_DECAY = 25.2, ITEM_DECAY = 18, TEXT_DECAY = 14.4;
const KD = { dt:-1, knockF:1, knockS:0, itemF:1, itemS:0, textF:1, textS:0 };
function dragUpdate(dt) {
  if (dt === KD.dt) return;
  KD.dt = dt; const d = dt > 0 ? dt : 0;
  let f = Math.exp(-KNOCK_DECAY * d); KD.knockF = f; KD.knockS = (1 - f) / KNOCK_DECAY;
  f = Math.exp(-ITEM_DECAY * d);      KD.itemF  = f; KD.itemS  = (1 - f) / ITEM_DECAY;
  f = Math.exp(-TEXT_DECAY * d);      KD.textF  = f; KD.textS  = (1 - f) / TEXT_DECAY;
}

// ================================================================== AUTO QUALITY (Phase 1a, roadmap 1.7)
// Measures the real frame interval (rAF to rAF) and the busy time (update + render) while a run is playing.
// 0.5 s buckets, 3 s rolling window. Step DOWN when the 3 s average interval stays above 22 ms (< ~45 fps).
// Step UP when frames hold ~the display rate (interval < 19 ms) and the busy time is comfortably low (< 11 ms)
// for upWait seconds (8 s, doubling up to 120 s each time a step-up is undone within 20 s: no flapping).
//   level 0 High     full effects
//   level 1 Medium   particle detail x0.6, particle cap 560 (fewer sparks / debris)
//   level 2 Low      + canvas render scale 0.75 x DPR, and on touch devices the alive cap 200 -> 150
//   level 3 Minimal  + particle detail x0.3, particle cap 320
// The touch alive-cap step at level 2+ is the ONLY gameplay-visible change (fewer simultaneous enemies on weak
// phones); enemy stats stay pure functions of the wave. Settings: Auto (default) / High (0) / Medium (1) / Low (3).
// Release 3.3: the hostiles' moving parts give way first. QA.anim 0 all, 1 fewer (anim.js BUDGET), 2 only bosses, all others as before 3.3; from there
// on it is the ladder above, so the animations never cost a device its effects or its hostiles. On the way up the levels come back first, then the parts.
var QUALITY_LEVELS = [
  { name:'High',    fx:1,   cap:900, scale:1,    touchCap:Infinity },
  { name:'Medium',  fx:0.6, cap:560, scale:1,    touchCap:Infinity },
  { name:'Low',     fx:0.6, cap:560, scale:0.75, touchCap:150 },
  { name:'Minimal', fx:0.3, cap:320, scale:0.75, touchCap:150 },
];
var GFX_FIXED = { high:0, medium:1, low:3 }, GFX_ANIM = { high:0, medium:1, low:2 };
var QA = { mode:'auto', level:0, anim:0, bT:0, bSum:0, bBusy:0, bN:0, win:[], clock:0, lastChange:-1e9, lastUp:-1e9, upHold:0, upWait:8,
           warm:1, downs:0, ups:0, avgMs:0, busyMs:0, wasPlay:false };
var Q_DOWN_MS = 22, Q_UP_MS = 19, Q_UP_BUSY = 11, Q_BUCKET = 0.5, Q_WIN = 6, Q_ANIM_MS = 36;   // (Q_ANIM_MS: slower than this, the moving parts go in one step)
function qualityFxMul() { return QUALITY_LEVELS[QA.level] ? QUALITY_LEVELS[QA.level].fx : 1; }
function applyQualityLevel(level) {
  level = clamp(level | 0, 0, QUALITY_LEVELS.length - 1);
  const L = QUALITY_LEVELS[level], changed = level !== QA.level;
  QA.level = level;
  try {
    if (typeof FX !== 'undefined') {
      FX.detail = ((save.settings && save.settings.reducedFx) ? 0.45 : 1) * L.fx;
      if (FX.setCap) FX.setCap(L.cap);
    }
  } catch (_) {}
  qTouchCap = L.touchCap;
  if (renderScale !== L.scale) { renderScale = L.scale; resize(); }
  return changed;
}
function setQualityMode(mode) {
  const prev = QA.mode;
  QA.mode = (mode === 'high' || mode === 'medium' || mode === 'low') ? mode : 'auto';
  QA.win.length = 0; QA.upHold = 0; QA.upWait = 8; QA.lastChange = QA.clock;
  // back to Auto from a fixed level: start at High and let the step-down logic find the device's level
  if (QA.mode !== 'auto') QA.anim = GFX_ANIM[QA.mode]; else if (prev !== 'auto') QA.anim = 0;
  applyQualityLevel(QA.mode === 'auto' ? (prev === 'auto' ? QA.level : 0) : GFX_FIXED[QA.mode]);
  renderGfxSeg();
}
// The display's own cadence: the smallest 0.5 s bucket average of the last 60 s (reset on window resize /
// visibility change). A phone capped at 30 Hz (iOS Low Power Mode, Android battery saver) has period ~33 ms
// and is NOT slow; a device that drops from its 16.7 ms cadence to 30 ms is.
var Q_PERIOD_WIN = 60, Q_HEAVY_FRAC = 0.6, Q_HEAVY_MS = 14;
QA.pHist = []; QA.period = 0;
function qualityResetPeriod() { QA.pHist.length = 0; QA.period = 0; }
function qualityPeriod(avg) {
  const h = QA.pHist; h.push([QA.clock, avg]);
  while (h.length && QA.clock - h[0][0] > Q_PERIOD_WIN) h.shift();
  let m = Infinity; for (const x of h) if (x[1] < m) m = x[1];
  return (QA.period = m);
}
// one sample per rendered frame: intervalMs = time since the previous frame, busyMs = update + render time
function qualitySample(intervalMs, busyMs) {
  if (!(intervalMs > 0) || intervalMs > 250) return;          // tab switch / long hitch: not a frame-rate signal
  const s = intervalMs / 1000;
  QA.clock += s;
  if (QA.warm > 0) { QA.warm -= s; return; }                   // settle after (re)entering play
  QA.bT += s; QA.bSum += intervalMs; QA.bBusy += busyMs || 0; QA.bN++;
  if (QA.bT < Q_BUCKET) return;
  const bAvg = QA.bSum / QA.bN;
  QA.win.push([bAvg, QA.bBusy / QA.bN]); if (QA.win.length > Q_WIN) QA.win.shift();
  QA.bT = 0; QA.bSum = 0; QA.bBusy = 0; QA.bN = 0;
  const period = qualityPeriod(bAvg);
  let a = 0, b = 0; for (const w of QA.win) { a += w[0]; b += w[1]; }
  QA.avgMs = a / QA.win.length; QA.busyMs = b / QA.win.length;
  if (QA.mode !== 'auto' || QA.win.length < Q_WIN) return;
  // DOWN: frames are slow AND either the CPU is really loaded, or the cadence fell well below what this
  // display showed recently (GPU-bound drops). A steady refresh cap with spare time per frame never steps down.
  const heavy = QA.busyMs > Q_HEAVY_FRAC * QA.avgMs || QA.busyMs > Q_HEAVY_MS;
  const dropped = QA.avgMs > Math.max(Q_DOWN_MS, period * 1.25);
  // UP: frames hold the display's own cadence (or ~60 fps) with comfortable busy time
  const atCadence = QA.avgMs < Q_UP_MS || QA.avgMs <= period * 1.1;
  if (QA.avgMs > Q_DOWN_MS && (heavy || dropped) && (QA.anim < 2 || QA.level < QUALITY_LEVELS.length - 1) && QA.clock - QA.lastChange >= 3) {
    if (QA.clock - QA.lastUp < 20) QA.upWait = Math.min(120, QA.upWait * 2);   // the last step-up didn't hold
    if (QA.anim < 2) QA.anim = QA.avgMs > Q_ANIM_MS ? 2 : QA.anim + 1; else applyQualityLevel(QA.level + 1);
    QA.downs++;
    QA.lastChange = QA.clock; QA.win.length = 0; QA.upHold = 0; renderGfxSeg();
  } else if ((QA.level > 0 || QA.anim > 0) && atCadence && QA.busyMs < Q_UP_BUSY) {
    QA.upHold += Q_BUCKET;
    if (QA.upHold >= QA.upWait && QA.clock - QA.lastChange >= QA.upWait) {
      if (QA.level > 0) applyQualityLevel(QA.level - 1); else QA.anim--;
      QA.ups++;
      QA.lastChange = QA.lastUp = QA.clock; QA.win.length = 0; QA.upHold = 0; renderGfxSeg();
    }
  } else QA.upHold = 0;
}
try {
  window.addEventListener('resize', qualityResetPeriod);
  document.addEventListener('visibilitychange', qualityResetPeriod);
} catch (_) {}
function qualityFrame(rawMs, busyMs) {
  const play = G.state === 'play';
  if (play && !QA.wasPlay) { QA.warm = 1; QA.win.length = 0; QA.bT = QA.bSum = QA.bBusy = QA.bN = 0; }
  QA.wasPlay = play;
  if (play) qualitySample(rawMs, busyMs);
}
function qualityInfo() {
  const L = QUALITY_LEVELS[QA.level];
  return { mode:QA.mode, level:QA.level, anim:QA.anim, name:L.name, renderScale, fxDetail: (typeof FX !== 'undefined') ? FX.detail : null,
           particleCap:L.cap, touchCap: TOUCH_UI ? Math.min(TUNE.capMaxTouch, qTouchCap) : null, avgMs:+QA.avgMs.toFixed(2),
           busyMs:+QA.busyMs.toFixed(2), periodMs:+(isFinite(QA.period) ? QA.period : 0).toFixed(2), downs:QA.downs, ups:QA.ups, upWait:QA.upWait };
}
function renderGfxSeg() {
  const row = $('setGfxRow'); if (!row) return;
  const mode = QA.mode;
  row.querySelectorAll('[data-gfx]').forEach(b => { const on = b.getAttribute('data-gfx') === mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  const note = $('setGfxNote');
  if (note) note.textContent = mode === 'auto' ? 'Now ' + QUALITY_LEVELS[QA.level].name : '';
}
(function wireQuality() {
  const row = $('setGfxRow');
  if (row) row.addEventListener('click', e => {
    const b = e.target && e.target.closest ? e.target.closest('[data-gfx]') : null; if (!b) return;
    e.preventDefault();
    if (!save.settings) normSettingsSafe();
    save.settings.gfx = b.getAttribute('data-gfx'); persist(); setQualityMode(save.settings.gfx);
  });
  ['settingsBtn', 'pauseSettingsBtn'].forEach(id => { const el = $(id); if (el) el.addEventListener('click', renderGfxSeg); });
})();
function normSettingsSafe() { try { normSettings(); } catch (_) { save.settings = save.settings || {}; } }

// ================================================================== MUSIC DIRECTOR + REWARD SFX (Phase 1a, roadmap 1.6)
// audio.js (window.Music) owns synthesis; game.js only says WHICH context should play. Polled once per frame so
// every flow (menu, run start, revive, sector change, boss / ultimate spawn and death, game over)
// lands on the right context without hooks in each code path. Unknown states (e.g. a victory screen) are left
// alone: that screen calls Music.sting('victory') / Music.play('victory') itself.
// save.muted (the "Sound effects" switch) silences effects only; the soundtrack follows the Music volume slider.
var MUSIC_DIR = { state:null, boss:false, ultra:false, sector:-1, hold:false };
function musicSfx(name, arg) {
  if (save.muted) return true;
  try { return !!(window.Music && Music.sfx && Music.sfx(name, arg)); } catch (_) { return false; }
}
function audioTick() {
  const M = window.Music; if (!M || !M.play) return;
  if (typeof p4AdMuted === 'function' && p4AdMuted()) { M.pause(true); M.setLevels(0, 0, true); return; }   // Phase 4 · A (4.1.7): no game audio under an ad
  const S = save.settings || {};
  M.setLevels(S.musicVol == null ? 0.7 : S.musicVol, S.sfxVol == null ? 0.8 : S.sfxVol, !!save.muted);
  const st = G.state, d = MUSIC_DIR, inRun = st === 'play' || st === 'levelup' || st === 'cache' || st === 'pause';
  const victory = (M.current().name === 'victory');      // set by the victory screen: never cut it with a defeat sting
  if (st !== d.state) {
    if (st === 'gameover' && d.state && d.state !== 'menu' && !victory) { M.sting('defeat'); M.play('none'); }
    if (st === 'menu') { d.sector = -1; d.boss = d.ultra = false; }
    d.state = st; d.hold = false;                       // any state change releases a victory hold (e.g. continue into Endless)
  } else if (victory) d.hold = true;
  M.pause(st === 'pause');
  M.duck(st === 'levelup' || st === 'cache' ? 0.6 : 1);
  if (d.hold && st !== 'menu') return;
  if (st === 'menu') { M.play('menu'); return; }
  if (!inRun) return;
  let boss = false, ultra = false;
  if (G.bossesAlive > 0) for (const e of G.enemies) if (e.boss && !e.dead) { boss = true; if (e.ultra) { ultra = true; break; } }
  const sec = G.sector || 0, theme = sec % 6 + 6 * mapSky(MP());      // six tracks per map
  if (G.wave === EXPEDITION_WAVES && !G.endless) ultra = true;   // the whole wave-40 finale gets the finale theme (1.1 x 1.6)
  if (ultra)     { if (!d.ultra) M.sting('ultimate'); M.play('finale', theme); }
  else if (boss) { if (!d.boss) M.sting('boss'); M.play('boss', theme); }
  else           { if (d.sector >= 0 && sec !== d.sector) M.sting('sector'); M.play('sector', theme); }
  d.boss = boss; d.ultra = ultra; d.sector = sec;
}
// richer reward sounds (fall back to the old beeps when WebAudio is unavailable)
SFX.coin   = () => { if (!musicSfx('coin')) beep(880, 0.05, 'triangle', 0.03); };
SFX.level  = () => { if (!musicSfx('level')) { beep(660,0.08,'square',0.05); setTimeout(()=>beep(990,0.1,'square',0.05),80); } };
SFX.buy    = () => { if (!musicSfx('buy')) { beep(520,0.06,'triangle',0.05); setTimeout(()=>beep(780,0.08,'triangle',0.05),70); } };
SFX.crate  = (rar) => { if (!musicSfx('crate', rar)) (rar >= 3 ? SFX.legend : SFX.buy)(); };
SFX.evolve = () => { if (!musicSfx('evolve')) SFX.legend(); };
SFX.bossDown = () => { if (!musicSfx('bossdown')) beep(660, 0.2, 'triangle', 0.05); };
function novaFrameHooks(rawMs, busyMs) {
  try { qualityFrame(rawMs, busyMs); } catch (_) {}
  try { audioTick(); } catch (_) {}
  try { if (typeof p4PerfTick === 'function') p4PerfTick(rawMs); } catch (_) {}   // Phase 4 · A (4.2.2): the fps sampler, idle while analytics are off
}

// ---- 0.5 settings (persisted in save.settings; the old save.muted flag stays the mute switch)
const SETTINGS_DEFAULTS = { sfxVol:0.8, musicVol:0.7, reducedFx:0, dmgNumbers:1, bossShow:1 };
function prefersReducedMotion() {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
}
function normSettings() {
  const raw = (save.settings && typeof save.settings === 'object') ? save.settings : {};
  const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? clamp(v, 0, 1) : d;
  save.settings = {
    sfxVol:     num(raw.sfxVol, SETTINGS_DEFAULTS.sfxVol),
    musicVol:   num(raw.musicVol, SETTINGS_DEFAULTS.musicVol),
    reducedFx:  raw.reducedFx == null ? (prefersReducedMotion() ? 1 : 0) : (raw.reducedFx ? 1 : 0),
    dmgNumbers: raw.dmgNumbers == null ? 1 : (raw.dmgNumbers ? 1 : 0),
    bossShow:   raw.bossShow == null ? 1 : (raw.bossShow ? 1 : 0),                                // release 4.0.2: full boss entrances
    gfx:        ['auto', 'high', 'medium', 'low'].indexOf(raw.gfx) >= 0 ? raw.gfx : 'auto',   // 1.7 graphics quality
  };
  return save.settings;
}
let SET = normSettings();
function applySettings() {
  SET = save.settings || normSettings();
  if (typeof FX !== 'undefined') FX.detail = (SET.reducedFx ? 0.45 : 1) * qualityFxMul();   // fewer, lighter particles (x auto quality)
  if (SET.reducedFx) G.shake = 0;
  Stage.set({ full:SET.bossShow, calm:SET.reducedFx });
  if (TH.calm) TH.calm();                       // the printed looks stand still too
}
function sfxVolume() { return SET ? SET.sfxVol : 1; }
applySettings();
setQualityMode(save.settings.gfx);
function renderSettings() {
  const s = save.settings || normSettings();
  const setC = (id, v) => { const el = $(id); if (el) el.checked = !!v; };
  const setR = (id, v) => { const el = $(id); if (el) el.value = String(Math.round(v * 100)); const o = $(id + 'Out'); if (o) o.textContent = Math.round(v * 100) + '%'; };
  setC('setSfx', !save.muted); setR('setSfxVol', s.sfxVol); setR('setMusicVol', s.musicVol);
  setC('setReduced', s.reducedFx); setC('setDmg', s.dmgNumbers); setC('setBoss', s.bossShow);
  document.querySelectorAll('#setTheme [data-thm]').forEach(b => {
    const id = b.dataset.thm, on = id === TH.id, open = lookOpen(id), sm = b.querySelector('small'); b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    b.classList.toggle('locked', !open); b.setAttribute('aria-disabled', open ? 'false' : 'true');
    if (sm) { if (!sm.dataset.own) sm.dataset.own = sm.textContent; sm.textContent = open ? sm.dataset.own : lookHow(id); }
  });
  const sv = $('setSfxVol'); if (sv) sv.disabled = !!save.muted;
  const ab = $('setAbout'); if (ab) ab.textContent = 'NOVA SURVIVOR v' + GAME_VERSION + ' · offline';
}
function openSettings() { renderSettings(); show('settings'); if (save.lookNu) { save.lookNu = 0; persist(); } lookDot(); }
// ---- the look (release 3.2, docs/themes.md): the original, Comic or Tarot. In Settings, also from the pause menu; it changes at once and a run goes on.
// Release 3.5: the two printed looks are earned (save.unlocks.look). Any clear of the map counts: every ship, every Threat level, with or without a mutator;
// a weekly run does not. Whoever wore a look at the update keeps it.
const LOOK_WAY = { comic: 'frontier', tarot: 'veil' }, LOOK_NAME = { comic: 'Comic', tarot: 'Tarot' }, LOOK_PIC = { comic: 'c_tile', tarot: 't_tile' };
const LOOK_FIRST = !(save.unlocks && Array.isArray(save.unlocks.look));                // the first start of 3.5 with this save (p3bNorm writes the list later in this boot)
function lookOpen(id) { return !id || !LOOK_WAY[id] || isUnlocked('look', id); }
function lookOf(map) { for (const id in LOOK_WAY) if (LOOK_WAY[id] === map) return id; return ''; }
function lookHow(id) { return 'Clear wave ' + EXPEDITION_WAVES + ' on ' + mapById(LOOK_WAY[id]).name; }
function lookTell(id) {                                // a tap on a locked tile
  const m = LOOK_WAY[id], w = mapRec(m).w;
  const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  toast(ico('lock', 14) + ' <b>' + LOOK_NAME[id] + '</b>: ' + low(lookHow(id)) + '. ' + (!mapIsOpen(m) ? 'To open that map, ' + low(mapHow(m)) : w > 1 ? 'Best so far: wave ' + w : 'You have not flown there yet'), 3200);
}
function lookDot() { const el = $('setDot'); if (el) el.classList.toggle('hidden', !save.lookNu); }
function lookNorm() {                                  // every boot, after mapNorm
  const cur = TH.norm ? TH.norm(save.theme) : ''; save.lookNu = save.lookNu ? 1 : 0;
  if (LOOK_FIRST && cur) grantUnlock('look', cur, 'worn');
  for (const id in LOOK_WAY) if (mapRec(LOOK_WAY[id]).c > 0) grantUnlock('look', id, 'clear');
  if (cur && (!lookOpen(cur) || TH.id !== cur)) save.theme = '';   // what the page did not show at its start is not what the save says
  lookDot();
}
function themeNorm() { if (typeof save.theme !== 'string' || !/^[a-z]{0,12}$/.test(save.theme)) save.theme = ''; }   // a look of a later version stays in the save and shows as the original
themeNorm();
TH.game = {                                      // what themeui.js may ask the game
  ship: (k) => p3bShipSprite(k || save.ship), sel: () => save.ship, shipName: () => (SHIPS[save.ship] || SHIPS.vanguard).name, calm: () => !!SET.reducedFx || prefersReducedMotion(),
  power: () => { const s = baseStats(); p3KeenStats(s, p3Rule(save.ship)); return powerRating(s); }, keys: () => save.crateKeys | 0, coins: () => save.coins | 0, claims: () => claimableCount(),
  afford: () => META_DEFS.filter(d => save.coins >= metaCost(d)).length, state: () => G.state,
  names: () => ['NOVA SURVIVOR'].concat(...MAPS.map(m => [m.name].concat(m.sectors, m.bosses.map(b => b.name), m.ultras.map(b => b.name)))).concat(...[SHIPS, WEAPONS, P3_MUTATORS, PHASE2_FORKS].map(T => Object.keys(T).map(k => T[k].name || T[k].title)), ...Object.keys(PHASE2_FORKS).map(k => [].concat(...PHASE2_FORKS[k].map(f => [f.title, f.evolve.name]))), STAT_UPS.map(s => s.title || s.name)).filter(n => typeof n === 'string'),
};
function applyTheme() {                                // sprites, space, effects and screens follow TH.id
  Sprites.reset(); if (TH.canvasLook) TH.canvasLook(ctx); if (TH.undress) TH.undress(); hydrateIcons(); if (TH.dress) TH.dress(); heroState.dirty = true; if (G.state === 'menu') mapRigs(900);
  if (typeof Space !== 'undefined' && Space.setMap) Space.setMap(mapSky(G.state === 'menu' ? mapSel() : MP()));
  p4CosApply(); refreshWallet(); updateBadges(); renderMapSelect(); renderRungSelect(); renderSettings();
}
function setTheme(id, quick) {                         // quick: without the picture that covers the change (tests)
  if (!TH.norm) return false; id = TH.norm(id); if (id === TH.id || !lookOpen(id)) return false;
  const go = () => { save.theme = id; persist(); TH._set(id); applyTheme(); };
  if (TH.turnTo && !quick) TH.turnTo(id, go); else go();
  return true;
}
(function wireSettings() {
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  const commit = () => { applySettings(); persist(); renderSettings(); };
  on('settingsBtn', 'click', openSettings);
  document.querySelectorAll('#setTheme [data-thm]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.thm; if (!lookOpen(id)) lookTell(id); else if (setTheme(id)) SFX.buy(); }));
  on('pauseSettingsBtn', 'click', openSettings);
  on('setSfx', 'change', e => { save.muted = e.target.checked ? 0 : 1; commit(); if (!save.muted) SFX.coin(); });
  on('setSfxVol', 'input', e => { save.settings.sfxVol = clamp((+e.target.value || 0) / 100, 0, 1); const o = $('setSfxVolOut'); if (o) o.textContent = Math.round(save.settings.sfxVol * 100) + '%'; applySettings(); });
  on('setSfxVol', 'change', () => { commit(); SFX.coin(); });
  on('setMusicVol', 'input', e => { save.settings.musicVol = clamp((+e.target.value || 0) / 100, 0, 1); const o = $('setMusicVolOut'); if (o) o.textContent = Math.round(save.settings.musicVol * 100) + '%'; });
  on('setMusicVol', 'change', commit);
  on('setReduced', 'change', e => { save.settings.reducedFx = e.target.checked ? 1 : 0; commit(); });
  on('setDmg', 'change', e => { save.settings.dmgNumbers = e.target.checked ? 1 : 0; commit(); });
  on('setBoss', 'change', e => { save.settings.bossShow = e.target.checked ? 1 : 0; commit(); });
  // Escape / Android back close Settings like any other sheet: see closeTopSheet (boot wiring)
})();

// ---- 0.1 daily targets: scaled to the player's OWN records, never compounding with days played.
// Each target is the LOWER of a fraction of the best-ever value and a fraction of the lower quartile of
// the last 10 runs (run log; battle log for older saves), so one lucky run can't make dailies unreachable
// and an uneven pilot is judged by an ordinary run, not a great one.
// Floors keep brand-new pilots in reach; caps keep every daily inside one normal run (~8 min).
// Computed once per day, when the set is generated. Rows: [× best, × recent lower quartile, floor, cap].
const WEAPON_MAX_LV = Math.max(...Object.values(WEAPONS).filter(w => !w.unique).map(w => w.max || 7));
const DAILY_RULES = {
  kills: [0.45, 0.85, 60, 2500],          // most kills in one run
  time:  [0.50, 0.85, 75, 480],           // longest survival (s)
  level: [0.65, 0.90, 7, 40],             // best level
  waves: [0.60, 0.85, 5, 25],             // most waves played in one run
  coins: [0.25, 0.75, Math.round(45 * COIN_YIELD), Infinity],   // best single-run coins; floor ~15 at today's yield (~wave 7-8 fresh)
};
// Runs logged before the v2 store pivot (no cy flag) paid ~1/COIN_YIELD more coins per run; scale them to today's yield.
function preYieldCoins(r) { const c = +(r && r.coins) || 0; return (r && r.cy) ? c : c * COIN_YIELD; }
function lowQuartile(a) {                      // 25th percentile (linear), needs 3+ values
  const b = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y);
  if (b.length < 3) return null;
  const i = (b.length - 1) * 0.25, lo = Math.floor(i); return b[lo] + (b[Math.min(lo + 1, b.length - 1)] - b[lo]) * (i - lo);
}
function recentRunQuartiles(s) {
  const log = (Array.isArray(s.battleLog) ? s.battleLog : []).filter(r => r && !r.wk);   // Phase 4 · B: weekly runs (lent loadout) set no daily target
  let rows = (s === save ? rlRead() : (Array.isArray(s.runLog) ? s.runLog : [])).filter(r => r && !r.wk).slice(-10).filter(r => (+r.wp || 0) >= 1)
    .map(r => ({ kills: +r.kills || 0, time: +r.sim || 0, level: +r.lvl || 0, waves: +r.wp || 0, coins: preYieldCoins(r), bosses: +r.bosses || 0 }));
  if (rows.length < 3) rows = log.slice(0, 10).filter(Boolean).map(r => ({ kills: +r.kills || 0, time: +r.time || 0, level: null,
    waves: r.skipped ? null : Math.max(0, (+r.wave || 1) - 1), coins: preYieldCoins(r), bosses: null }));
  const out = {};
  for (const k of ['kills', 'time', 'level', 'waves', 'coins', 'bosses']) out[k] = lowQuartile(rows.map(r => r[k]));
  return out;
}
function dailyTargets(s) {
  s = s || save;
  const L = s.lifeStats || {}, B = s.best || {}, log = (Array.isArray(s.battleLog) ? s.battleLog : []).filter(r => r && !r.wk);
  let runW = L.bestRunWaves;
  if (runW == null) {                        // saves from before bestRunWaves: unskipped battle-log runs
    runW = 0; for (const r of log) if (r && !r.skipped) runW = Math.max(runW, (+r.wave || 1) - 1);
  }
  const best = { kills: +B.kills || 0, time: +(L.bestTime || B.time) || 0, level: +L.bestLevel || 0, waves: +runW || 0,
                 coins: Math.max(0, ...log.slice(0, 20).map(r => r ? preYieldCoins(r) : 0)) };
  const med = recentRunQuartiles(s), T = {};
  for (const k in DAILY_RULES) {
    const [fb, fm, lo, hi] = DAILY_RULES[k];
    let v = best[k] * fb;
    if (med[k] != null) v = Math.min(v, med[k] * fm);
    T[k] = clamp(Math.round(v), lo, hi);
  }
  const bestW = +L.bestWave || 0;
  // the first boss sits on wave 10: offer boss dailies only once the pilot has been there
  T.bosses = (bestW >= 11 || (+L.bosses || 0) > 0)
    ? clamp(Math.min(Math.floor(bestW * 0.04), med.bosses != null ? Math.floor(med.bosses) : 9), 1, 2) : null;
  const lvRef = med.level != null ? Math.min(best.level, med.level) : best.level * 0.8;
  T.weaponLevel = clamp(Math.round(2 + 0.12 * lvRef), 3, WEAPON_MAX_LV);
  return T;
}
// Old saves keyed dailies/login/ad counters by the UTC date while the countdown used local midnight.
// One-time switch to the local date: a key equal to TODAY'S UTC date means "already handled today".
// West of UTC (UTC date ahead of local) it is relabelled to today's local date, so it can't be claimed twice.
// East of UTC (local date ahead) the UTC date already equals local YESTERDAY, so it is left as is: the pilot
// may claim on the new local day (one claim per UTC day before the switch, one per local day after). Today's old,
// compounded challenge set is re-targeted if nothing in it was claimed yet (progress carries over).
function dailyClockMigrate() {
  if (save.clock === 'local') return;
  try {
    const utc = new Date().toISOString().slice(0, 10), loc = todayStr();
    if (utc > loc) {
      if (save.daily && save.daily.date === utc) save.daily.date = loc;
      if (save.login && save.login.last === utc) save.login.last = loc;
      const ad = save.p35 ? save.p35.ad : save.adGems; if (ad && ad.date === utc) ad.date = loc;   // Phase 3.5: the old free-ad counter (p35.ad, inert since 2026-12-18)
    }
    const d = save.daily;
    if (d && d.date === loc && d.v !== 2 && Array.isArray(d.chals) && !d.chals.some(c => c && c.claimed)) {
      const old = d.chals; d.chals = genDailyChallenges(loc); d.v = 2;
      for (const c of d.chals) { const o = old.find(x => x && x.tmpl === c.tmpl); if (o) c.prog = +o.prog || 0; }
    }
  } catch (_) {}
  save.clock = 'local'; persist();
}
dailyClockMigrate();

// ---- 0.6 local run log: ring buffer of the last RUNLOG_MAX runs in its own localStorage key
const CARD_ABBR = { wnew:'wn', wlvl:'wl', evolve:'ev', overcharge:'oc', heal:'hl', coins:'cn', stat:'st', fork:'fk', module:'md', charge:'ch' };
let RL = null;                                   // the run in progress
const RL_HIT = { k:'', src:null };               // most recent damage source (resolved to a name on death)
function rlHit(kind, src) { RL_HIT.k = kind; RL_HIT.src = src; return true; }
function rlName(e) {
  if (!e) return '';
  if (typeof e === 'string') return e;
  return e.ultra ? 'ultimate:' + (e.type || '') : e.boss ? (e.sk ? 'boss:' + e.sk : 'boss') : ((e.affix ? e.affix + ' ' : '') + (e.type || 'enemy'));
}
function cardId(c) { if (!c) return '?'; const k = CARD_ABBR[c.kind] || c.kind || '?'; return c.key ? k + '.' + c.key + (c.kind === 'fork' && c.fork ? '.' + c.fork : '') : k; }
function curSpeed() { try { const m = typeof gameSpeedMult === 'function' ? +gameSpeedMult() : 1; return m > 0 && isFinite(m) ? m : 1; } catch (_) { return 1; } }
function rlStart() {
  let relics = null; try { relics = typeof relicsActive === 'function' ? (relicsActive() ? 1 : 0) : null; } catch (_) {}
  RL = { ts: Date.now(), ship: p4RunShip(), sw: 1, real: 0, spd: {}, lastM: -1, lastK: '',
         lu: [], luCut: 0, rr: 0, cl: 0, relics, deaths: [],   // Phase 3.5: cl = clock coins paid during the run (p35Grant)
         ch: { b:0, l:0, s:0, rc:0, rcoin:0, coinsSpent:0 }, ban: [], cache: [], fork: [], decT: [], finT: null };   // Phase 2 (v2)
  RL_HIT.k = ''; RL_HIT.src = null;
  p3RlStart();                                   // Phase 3 (v3): minHpS, boss, surge
}
function rlTick(dt) {                            // sim dt → real seconds at the current speed multiplier
  if (!RL || !(dt > 0)) return;
  const m = curSpeed();
  if (m !== RL.lastM) { RL.lastM = m; RL.lastK = m.toFixed(2); }
  const r = dt / m; RL.real += r; RL.spd[RL.lastK] = (RL.spd[RL.lastK] || 0) + r;
}
function rlCard(c) {                             // c === 'skip' logs a Skip (Phase 2), 'ban' a Banish (since 4.0.2 it ends the level-up)
  if (!RL || !G.player) return;
  const rr = G.rerolls || 0; RL.rr += rr;
  const hand = G.pendingCards || [], acts = G.luActs || '';
  if (p2RealLevelUp(hand, acts)) p2Dec();          // exit test 8.1: a level-up that is a real decision
  if (RL.lu.length >= RL_MAX_LEVELUPS) { RL.luCut++; return; }
  const offered = hand.map(cardId), none = typeof c === 'string', id = none ? c : cardId(c), i = none ? -1 : offered.indexOf(id);
  RL.lu.push([G.player.level, offered.join('|'), i >= 0 ? i : id, rr, Math.round(G.time), acts]);   // [level, offered, taken index|id|'skip'|'ban', rerolls, t, acts]
}
function rlDeath() {
  if (!RL) return;
  const p = G.player;
  const d = (p && p.hp <= 0) ? { w: G.wave, k: RL_HIT.k || 'unknown', by: rlName(RL_HIT.src) } : { w: G.wave, k: 'surrender' };
  RL.deaths.push(d);
}
function rlRead() {
  try { const a = JSON.parse(localStorage.getItem(RUNLOG_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; }
}
function rlWrite(arr) {
  for (let tries = 0; tries < 4; tries++) {
    try { localStorage.setItem(RUNLOG_KEY, JSON.stringify(arr)); return true; }
    catch (_) { if (arr.length <= 1) return false; arr.splice(0, Math.ceil(arr.length / 2)); }   // quota: drop the oldest half
  }
  return false;
}
function rlRecord(earned, outcome) {             // the finished run's v5 run-log record (rlCommit adds play + feats; Phase 3.5: v4; Phase 4 · B: v5, wk)
  if (!RL) return null;
  try {
    const p = G.player || {}, r1 = (x) => Math.round((+x || 0) * 10) / 10, spd = {};
    for (const k in RL.spd) spd[k] = r1(RL.spd[k]);
    const last = RL.deaths[RL.deaths.length - 1] || { w: G.wave, k: 'unknown' };
    const rec = {
      v: 5, cy: 1, ts: RL.ts, ver: GAME_VERSION, ship: RL.ship, sw: RL.sw, ew: G.bestWave, wp: G.runWaves || 0,
      dur: r1(RL.real), wall: Math.round((Date.now() - RL.ts) / 1000), sim: r1(G.time), spd,
      cause: last, deaths: RL.deaths.length, lvl: p.level || 1,
      wpn: (p.weapons || []).map(w => w.key + ':' + w.level + (w.evolved ? 'E' : '')),
      lu: RL.lu, luCut: RL.luCut || undefined, rr: RL.rr,
      rev: { gem: 0, ad: G.adRevived ? 1 : 0, guardian: p.guardianUsed ? 1 : 0, life: p.livesUsed | 0 }, adx2: 0,   // v4: no gem revive; no ad doubles coins since 2026-12-18 (both 0 for old readers)
      coins: earned | 0, cl: RL.cl | 0, x2: coinDoublerActive() ? 1 : 0, kills: G.kills | 0, bosses: G.bossesKilled | 0,   // v4: no gems; cl clock coins, x2 ×2 Coins on
      relics: RL.relics, clean: G.cleanRun ? 1 : 0, skip: 0, q: runQualifies() ? 1 : 0,
      out: outcome || 'fell', cleared: G.cleared ? 1 : 0, clearT: G.clearTime != null ? r1(G.clearTime) : undefined,   // 1.1 expedition outcome
    };
    Object.assign(rec, p2RunLogFields());          // Phase 2: ch, ban, cache, fork, mods, kill, dmg, dec, gapMax, gapMed
    Object.assign(rec, p3RunLogFields());          // Phase 3 (v3): rung, mut, meta, pure, rule, hand, ch0, minHpS, boss, ultT, crit, surge, unl
    if (typeof p35RunLogFields === 'function') Object.assign(rec, p35RunLogFields());   // Phase 3.5 (v4): abil, caps, pool, pass, of, ex
    if (MP().ix) rec.map = MP().id;                // release 3.0: a missing map is the Frontier
    if (G.wk) rec.wk = p4WkRec();                  // Phase 4 · B (v5): the weekly's setup, score, medal and result code
    return rec;
  } catch (_) { return null; }
}
function rlCommit(rec, real) {                   // lifetime play time, Board feats, then the record (once per run: its ts)
  if (!rec) return;
  try {
    save.playSec = Math.round(((+save.playSec || 0) + (+real || 0)) * 10) / 10; rec.play = Math.round(save.playSec);
    rec.feats = typeof p3bOnRunLogged === 'function' ? (p3bOnRunLogged(rec) || []) : [];   // B: Board feats completed by this run
    const arr = rlRead();
    if (!arr.some(r => r && r.ts === rec.ts)) {
      if (typeof p35OnRunLogged === 'function') p35OnRunLogged(rec);   // Phase 3.5 · A: the reference run income (9.1), once per run
      if (typeof p4OnRunLogged === 'function') p4OnRunLogged(rec);     // Phase 4 · A (4.2.2): the run's events and the consent prompt; never throws
      arr.push(rec); while (arr.length > RUNLOG_MAX) arr.shift(); rlWrite(arr);
    }
  } catch (_) {}
}
function rlFinish(earned) {
  if (!RL) return;
  const real = RL.real || 0, rec = rlRecord(earned, G.outcome);
  RL = null;
  rlCommit(rec, real);
}
function runLogJson() {
  return JSON.stringify({ game: 'NOVA SURVIVOR', ver: GAME_VERSION, exported: new Date().toISOString(),
    fields: 'sw/ew start/end wave (sw is 1 since 2.5) · wp waves played · dur active real s · wall s · sim game s · spd real s per speed multiplier · lu [level, offered, taken index|id|skip, rerolls, t game s, acts (B banish L lock S skip R charge reroll C coin reroll)] · ch run charge totals {b,l,s,rc,rcoin,coinsSpent} · ban banished ids · cache [wave, src S|P|U, offered ids, taken index|salvage, t] · fork [weapon, fork, wave, t] · mods modules held · kill/dmg by weapon · dec real decisions, gapMax/gapMed s between them (to the w40 finale) · rev revives (gem always 0 since v4) · cl clock coins paid during the run (v4) · x2 1 = ×2 Coins on (v4) · abil [ability, level 1-10, Tune stacks] equipped (v4) · caps [weapon cap, passive cap] (v4) · pool weapons in the ship pool (v4) · pass passives held (v4) · of Overflow stacks (v4) · ex first level whose hand needed late cards or fillers (v4) · q counts for Veteran · v3: rung 0-10 · mut mutator id · meta 1 = coin meta + relics on · pure 1 = ★ pure run (meta off, clean, W1) · rule ship rule id · hand level-up hand size · ch0 starting charges {b,l,s,r} · minHpS min HP fraction per sector · boss {wave: {k pattern, hit pattern hits taken, kill, t s}} · ultT finale s · crit crit chance at the end · surge Elite Surge waves · play lifetime real play s · unl unlocks this run · feats Board feats · evo evolved weapons · top level: unlocks [play s, kind, id, src] and playSec (the unlock timeline)',
    runs: rlRead(), unlocks: Array.isArray(save.unlockLog) ? save.unlockLog : [], playSec: Math.round(+save.playSec || 0) }, null, 1);   // Phase 3 · B: the unlock timeline
}
function renderRunLogInfo() {
  const el = $('runLogInfo'); if (!el) return;
  const n = rlRead().length;
  el.textContent = n ? n + ' of ' + RUNLOG_MAX + ' runs kept' : 'No runs yet';
  const ta = $('runLogText'); if (ta) ta.classList.add('hidden');
}
function exportRunLog() {
  const json = runLogJson(), name = 'nova-runlog-' + todayStr() + '.json';
  let filed = false;
  const native = !!(window.Capacitor && (typeof window.Capacitor.isNativePlatform !== 'function' || window.Capacitor.isNativePlatform()));
  if (!native && typeof Blob === 'function' && window.URL && URL.createObjectURL) {
    try {
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 5000);
      filed = true;
    } catch (_) {}
  }
  // fallback (and always offered): selectable text + clipboard; Android WebViews may drop downloads silently
  const ta = $('runLogText');
  if (ta) { ta.value = json; ta.classList.remove('hidden'); try { ta.focus(); ta.select(); } catch (_) {} }
  const copied = () => toast('Run log copied to the clipboard', 1800);
  const legacyCopy = () => {
    try { if (ta) { ta.select(); if (document.execCommand && document.execCommand('copy')) { copied(); return; } } } catch (_) {}
    if (!filed) toast('Select the text below to copy the run log', 2200);
  };
  if (filed) toast('Run log saved as ' + name + ' · also shown below', 2200);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(json).then(filed ? () => {} : copied, filed ? () => {} : legacyCopy);
    else if (!filed) legacyCopy();
  } catch (_) { if (!filed) legacyCopy(); }
}
(function wireRunLog() {
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  on('runLogExport', 'click', exportRunLog);
  on('statsBtn', 'click', renderRunLogInfo);
  on('pauseStatsBtn', 'click', renderRunLogInfo);
})();
// debug / test handles (separate assignments so the NOVA literal stays untouched)
function novaPhase0Exports() {
  if (!window.NOVA) return;
  NOVA.runLog = () => rlRead();
  NOVA.runLogJson = runLogJson;
  NOVA.dailyTargets = dailyTargets;
  NOVA.dealDamage = dealDamage;
  NOVA.settings = () => save.settings;
  NOVA.applySettings = applySettings;
  NOVA.todayStr = todayStr;
  NOVA.dailyClockMigrate = dailyClockMigrate;
  NOVA.KNOCK = { KNOCK_DECAY, ITEM_DECAY, TEXT_DECAY, KB_BASE, QUALIFY_WAVES };
}

// ===== PHASE 2 · A =====
// ================================================================== PHASE 2 · A · WEIGHTED PICKS (roadmap 2.1-2.2)
// Spec: docs/phase2-weighted-picks.md. Charges (Banish / Lock / Skip / Reroll), coin rerolls (never gems, #13),
// caches (sector cache at boss clears, supply pods at w15/25/35, the finale cache on Continue) with run-only
// MODULES, the evolution recipes (EVO_RECIPES) and the codex. Hooks elsewhere:
// openLevelUp / rollCards / renderCards / applyCard (level-up flow) · startRun → p2RunStart · updateWaves →
// p2BossWaveCleared / p2WaveStarted · expContinue → p2OnContinue · killEnemy → p2OnKill (+ Bounty, boss point) ·
// hurtPlayer → p2Phoenix · update → p2UpdateCaches · render → p2DrawCaches / p2DrawCacheArrows · pauseGame →
// p2RenderPause · rlCard / rlFinish → run log v2 · metaBtn → renderEvoCodex.
// Builder B provides phase2ForkOffers / applyForkCard / phase2AmpCards / setDmgSrc; every call is typeof-guarded.
const CHARGE_KEYS  = ['banish', 'lock', 'skip', 'reroll'];
const CHARGE_START = { banish:1, lock:1, skip:1, reroll:1 };   // Phase 3 hook: coin-shop ranks may add to this (coins, never gems)
const CHARGE_CAP   = 5;                                          // per type; the excess is lost (shown as MAX)
const CHARGE_NAME  = { banish:'Banish', lock:'Lock', skip:'Skip', reroll:'Reroll' };
const CHARGE_ICON  = { banish:'ban', lock:'lock', skip:'fastforward', reroll:'refresh' };
const REROLL_K = 20;
const SKIP_ARM_MS = 2500;
// Builder B's amplifier + Lethal Focus cards join the stat pool once (STAT_UPS-shaped; rollCards honours req/weight)
try { if (typeof phase2AmpCards === 'function') for (const d of phase2AmpCards()) if (d && !STAT_UPS.some(s => s.key === d.key)) STAT_UPS.push(d); } catch (_) {}

// ---- charges + coin values
function grantCharges(obj) {              // → the number of charges actually added (the cap clamps the excess)
  if (!G.charges) G.charges = { ...CHARGE_START };
  let added = 0;
  for (const k of CHARGE_KEYS) if (obj && obj[k]) {
    const before = G.charges[k] || 0;
    G.charges[k] = Math.min(p3ChargeCap(), before + obj[k]);   // Phase 3: Quartermaster cap 7
    added += Math.max(0, G.charges[k] - before);
  }
  return added;
}
function p2CoinUnit() {                  // one first reroll's worth: Skip consolation, Windfall filler
  const p = G.player; return Math.max(1, Math.round(REROLL_K * lootMult(G.wave) * (p ? p.coinMult : 1) * COIN_YIELD));
}
function rerollCoinCost() {              // n = coin rerolls already made in THIS level-up; ×coinMult keeps ×2 Coins neutral
  const n = Math.min(G.coinRerolls || 0, 4), p = G.player;
  return Math.max(5, Math.round(REROLL_K * (1 << n) * lootMult(G.wave) * (p ? p.coinMult : 1) * COIN_YIELD * (G.rerollK || 1)));   // Phase 3 Decree ×2
}
function p2Banishable(c) { return !!c && (c.kind === 'wnew' || c.kind === 'wlvl' || c.kind === 'stat' || c.kind === 'overcharge'); }
function p2Lockable(c)   { return (p2Banishable(c) || (typeof p35bIsLate === 'function' && p35bIsLate(c))) && c !== G.lockShown; }   // Phase 3.5 · B: late cards lock, never banish
function p2CardValid(c)  { const id = cardId(c); if (typeof p35bIsLate === 'function' && p35bIsLate(c)) return p35bLateValid(c); return !!G.player && cardPool(G.player).some(x => cardId(x) === id); }
function p2RunStart() {
  Object.assign(G, { charges: p3ChargeStart(), banished: new Set(), locked: null, lockShown: null, coinRerolls: 0, luActs: '',
    pickMode: 'level', luMode: null, skipArm: 0, caches: [], cacheSrc: null, cacheCards: null, p2Met: new Set(), p2ChainQ: [],
    p2ChainSec: -1, p2ChainN: 0, p2BossX: null, p2BossY: null });
  G.p3Ch0 = { ...G.charges };                     // Phase 3 run log ch0 (rule + Rack + rung)
  const c = $('cache'); if (c) c.classList.add('hidden');
}

// ---- level-up actions (taps on the choice screen only)
function p2Act(ch) { G.luActs = (G.luActs || '') + ch; }
function p2CardTap(i) {
  if (G.state !== 'levelup') return;
  const c = G.pendingCards[i]; if (!c) return;
  if (G.luMode === 'banish') { if (!p2Banish(i)) toast('That card cannot be banished', 1100); return; }
  if (G.luMode === 'lock')   { if (!p2Lock(i)) toast('That card cannot be locked', 1100); return; }
  if (c.off) { toast(ico('lock', 14) + ' ' + c.desc, 1300); return; }     // a form without its partner
  applyCard(c);
}
function p2Banish(i) {                     // the card leaves the run and the level-up is over: no other card, no pick (owner, 2027-01-01). Skip repairs and pays, this does not
  if (G.state !== 'levelup' || G.pickMode === 'fork' || !(G.charges.banish > 0)) return false;
  const c = G.pendingCards[i]; if (!p2Banishable(c)) return false;
  const id = cardId(c);
  G.charges.banish--; G.banished.add(id); p2Act('B');
  if (RL) { RL.ch.b++; RL.ban.push(id); }
  if (G.locked && cardId(G.locked) === id) { G.locked = null; grantCharges({ lock: 1 }); }
  rlCard('ban');
  const own = c.kind === 'wlvl', nm = own || c.kind === 'wnew' ? WEAPONS[c.key].name : (STAT_UPS.find(s => s.key === c.key) || { title: 'Overcharge' }).title;
  toast(ico('ban', 14) + ' <b>' + nm + '</b>' + (own ? ': no more levels in this run' : ' is out of this run'), 1300);
  SFX.buy();
  G.pendingLevels = Math.max(0, G.pendingLevels - 1);
  p2Advance();
  return true;
}
function p2Lock(i) {
  if (G.state !== 'levelup' || G.pickMode === 'fork' || !(G.charges.lock > 0) || G.locked) return false;
  const c = G.pendingCards[i]; if (!p2Lockable(c)) return false;
  G.charges.lock--; G.locked = { kind: c.kind, key: c.key, weight: c.weight }; p2Act('L');
  if (RL) RL.ch.l++;
  G.luMode = null; SFX.buy();
  renderCards();
  return true;
}
function p2Skip() {
  if (G.state !== 'levelup' || G.pickMode === 'fork' || !(G.charges.skip > 0)) return false;
  const p = G.player, coins = p2CoinUnit();
  G.charges.skip--; p2Act('S'); G.skipArm = 0;
  if (RL) RL.ch.s++;
  p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.25); G.runCoins += coins;
  rlCard('skip');
  toast(ico('fastforward', 14) + ' Skipped · +25% HP · +' + coins + ' ' + ico('coin', 13), 1300);
  SFX.coin();
  G.pendingLevels = Math.max(0, G.pendingLevels - 1);
  p2Advance();
  return true;
}
function p2Reroll() {
  if (G.state !== 'levelup' || G.pickMode === 'fork') return false;
  if (G.charges.reroll > 0) { G.charges.reroll--; p2Act('R'); if (RL) RL.ch.rc++; }
  else {
    const cost = rerollCoinCost();
    if (G.runCoins < cost) return false;
    G.runCoins -= cost; G.coinRerolls = (G.coinRerolls || 0) + 1; p2Act('C');
    if (RL) { RL.ch.rcoin++; RL.ch.coinsSpent += cost; }
  }
  G.rerolls = (G.rerolls || 0) + 1; G.luMode = null;
  G.pendingCards = p2DealHand(); renderCards(); SFX.buy();
  return true;
}
function p2SetMode(m) { G.luMode = G.luMode === m ? null : m; G.skipArm = 0; renderCards(); }
function p2UpdateLuUi() {
  const fork = G.pickMode === 'fork', ch = G.charges || CHARGE_START, hand = G.pendingCards || [];
  const set = (id, v) => { const el = $(id); if (el) el.innerHTML = v; };
  const tt = $('luTitle'), sub = $('luSub'), acts = $('luActions');
  if (fork) {
    const w = hand[0] && WEAPONS[hand[0].key];
    if (tt) tt.textContent = 'FORK';
    if (sub) sub.innerHTML = (w ? w.name : 'Your weapon') + (G.luIntro ? '<br>' + G.luIntro : '');
  } else {
    if (tt) tt.textContent = TH.id && G.player ? 'Level ' + (G.player.level - Math.max(0, G.pendingLevels - 1)) + (TH.id === 'comic' ? '!' : '') : 'LEVEL UP!';
    if (sub) sub.innerHTML = G.luIntro || p35bSlotLine(G.pendingLevels);   // Phase 3.5 · B5: the run's slots; the very first time what to do here
  }
  if (acts) acts.classList.toggle('hidden', fork);
  const btn = (id, n, can, on) => { const b = $(id); if (!b) return; b.disabled = !can; b.classList.toggle('on', !!on); };
  set('banishN', ch.banish | 0); set('lockN', ch.lock | 0); set('skipN', ch.skip | 0);
  btn('banishBtn', ch.banish, ch.banish > 0 && hand.some(p2Banishable), G.luMode === 'banish');
  btn('lockBtn',   ch.lock,   ch.lock > 0 && !G.locked && hand.some(p2Lockable), G.luMode === 'lock');
  const armed = G.skipArm && performance.now() - G.skipArm < SKIP_ARM_MS;
  btn('skipBtn',   ch.skip,   ch.skip > 0, armed);
  const cost = ch.reroll > 0 ? 0 : rerollCoinCost();
  set('rerollCostVal', ch.reroll > 0 ? ch.reroll + ' ' + ico('power', 12) : fmt(cost) + ' ' + ico('coin', 12) + '<small class="luBal">/ ' + fmt(G.runCoins | 0) + '</small>');
  btn('rerollBtn', 0, true, false);
  const rb0 = $('rerollBtn'); if (rb0) rb0.classList.toggle('unaff', !(ch.reroll > 0 || G.runCoins >= cost));
  const rb = $('rerollBtn'); if (rb) rb.setAttribute('aria-label', ch.reroll > 0 ? 'Reroll, 1 charge' : 'Reroll for ' + cost + ' coins');
  const hint = fork ? '' : G.luMode === 'banish' ? 'Tap the card to throw out of this run. You pick none this time.'
             : G.luMode === 'lock'   ? 'Tap a card to carry it into your next level-up'
             : armed ? 'Tap Skip again: +25% HP, +' + p2CoinUnit() + ' coins'
             : G.locked ? 'Locked card returns in your next level-up' : '';
  set('luHint', hint);
  const sk = $('skipBtn'); if (sk) { const b = sk.querySelector('b'); if (b) b.textContent = armed ? 'Again?' : 'Skip'; }
}
// fork mode (B's data, A's flow): opened after a pick whenever a weapon sits at L4 without a fork
function maybeFork() {
  const f = typeof phase2ForkOffers === 'function' && G.player ? (phase2ForkOffers(G.player) || []) : [];
  if (!f.length) return false;
  G.pickMode = 'fork'; G.luMode = null; G.pendingCards = f; G.luIntro = introLine('fork');
  p2Dec();
  renderCards(); show('levelup'); hide('hud'); G.state = 'levelup';
  return true;
}
function p2RecordFork(c) {
  const fid = c.key + '.' + c.fork;
  if (save.codex && !save.codex.forks.includes(fid)) { save.codex.forks.push(fid); persist(); }
  if (RL) RL.fork.push([c.key, c.fork, G.wave, Math.round(G.time)]);
  const p = G.player; if (p) FX.levelUp(p.x, p.y);
}

// ---- evolutions (release 4.0): level 7 and three stacks of one passive, the same for both forms of a weapon. A complete recipe drops a pod beside the ship at once.
// The recipe is a riddle until the weapon evolved once (recipeKnown)
const EVO_RECIPES = {
  blaster: { stat:'proj',     n:3, clue:'Give it more barrels, and it outshines the stars.' },
  spread:  { stat:'dmg',      n:3, clue:'Enough raw force turns pellets into suns.' },
  missile: { stat:'fire',     n:3, clue:'Feed the swarm faster, and something with wings wakes up.' },
  orbit:   { stat:'speed',    n:3, clue:'Carry them faster and faster, until the blades are one.' },
  nova:    { stat:'range',    n:3, clue:'Send the wave further and further, until nothing is out of its reach.' },
  laser:   { stat:'ampLaser', n:3, clue:'Wind the coil again. One beam will not be enough.' },
  shield:  { stat:'regen',    n:3, clue:'A barrier that heals itself learns to strike back.' },
};
const EVO_CALL = { n: 3, w: 2 };                   // cardPool: how much more weight the passive of a forked weapon has, until its n-th stack
const evoCall = (k) => !!G.wk || !recipeKnown(k);  // while its riddle is unsolved; in a weekly flight for everybody, so that all pilots get the same hands
const EVO_TOTAL = Object.keys(PHASE2_FORKS).reduce((n, k) => n + PHASE2_FORKS[k].length, 0);      // 14
const recipeKnown = (k) => save.mastery.evolved.includes(k);
const evoFound = (k, id) => save.codex.evos.includes(k + '.' + id);
function recipeStacks(p, k) { const r = EVO_RECIPES[k]; return !!r && ((p.statLvl && p.statLvl[r.stat]) || 0) >= r.n; }
function recipeMet(p, k) { const w = p && getW(p, k); return !!(w && EVO_RECIPES[k] && !w.evolved && w.fork && w.level >= WEAPONS[k].max && recipeStacks(p, k)); }
function p2NoteMaxed(k) { if (save.codex && !save.codex.maxed.includes(k)) save.codex.maxed.push(k); }
function p2CheckRecipes(announce) {      // a complete recipe: its evolution pod, once per weapon and run
  const p = G.player; if (!p || !G.p2Met) return;
  for (const k in EVO_RECIPES) if (recipeMet(p, k) && !G.p2Met.has(k)) {
    const n = G.caches.filter(c => c.src === 'E').length, a = p.face + (n & 1 ? -0.7 : 0.7) * Math.ceil(n / 2), line = lineOn();      // ahead of the ship, a second one beside it
    G.p2Met.add(k); G.caches.push({ x: p.x + (line ? (n & 1 ? -70 : 70) : Math.cos(a) * 170), y: p.y + (line ? 0 : Math.sin(a) * 170), src: 'E', key: k, t: 0 });
    if (announce) { SFX.level(); toast(ico(evoNext(p, k).icon, 16) + ' <b>' + WEAPONS[k].name + '</b> is ready to evolve', 2000, true); }
  }
}
function evoNext(p, k) { const f = phase2Fork(getW(p, k)) || formOf(k, FORK0[k]); return f.evolve; }     // what weapon k will become (or has become)
function p2EvolveFx(k) {
  const p = G.player;
  persist(); updateBadges();            // mastery progress recorded in applyCardEffect
  Arms.evolve(Arms.kindOf(getW(p, k) || { key: k, evolved: true }), p.x, p.y); FX.levelUp(p.x, p.y); G.shake = Math.max(G.shake, 8); SFX.evolve();
  spawnText(p.x, p.y - p.r - 18, evoNext(p, k).name.toUpperCase(), '#ffd75a', true); p.invuln = Math.max(p.invuln, 1);
}

// ---- modules: unique run-only items from caches (no slot cap). Effects apply once, on pick.
const RAR_RANK = { common:0, rare:1, epic:2 };
const mulHp = (p, k) => { p.maxHp *= k; p.hp = Math.min(p.maxHp, p.hp * k); };
const MODULES = {
  salvage:   { rar:'common', icon:'gear',      title:'Salvage Rig',      tags:['CHARGE'],         desc:'+1 Banish, +1 Lock, +1 Reroll', apply:p=>grantCharges({ banish:1, lock:1, reroll:1 }) },
  plating:   { rar:'common', icon:'shield',    title:'Hull Plating',     tags:['GUARD'],          desc:'+40 max HP, heal 40', k:'hp', txt:p=>`+${kNum(40*gk(p,'hp'))} max HP, heal ${kNum(40*gk(p,'hp'))}`, trade:'Move speed −5%', apply:p=>{ addHp(p, 40*gk(p,'hp')); p.moveSpeed *= 0.95; } },
  tractor:   { rar:'common', icon:'magnet',    title:'Tractor Array',    tags:['LOOT'],           desc:'Pickup range ×1.5, coins +10%', apply:p=>{ p.pickupRange *= 1.5; p.coinMult *= 1.10; } },
  lens:      { rar:'common', icon:'target',    title:'Targeting Lens',   tags:['CRIT'],           desc:'+8% crit chance', k:'crit', txt:p=>`+${kPct(0.08*gk(p,'crit'))} crit chance`, apply:p=>{ p.crit = Math.min(1, p.crit + 0.08*gk(p,'crit')); } },
  dampers:   { rar:'common', icon:'boot',      title:'Inertial Dampers', tags:['TEMPO'],          desc:'Move speed +10%, +0.6 HP/s regen', k:'regen', txt:p=>`Move speed +10%, +${kNum(0.6*gk(p,'regen'),2)} HP/s regen`, apply:p=>{ p.moveSpeed *= 1.10; p.regen += 0.6*gk(p,'regen'); } },
  capacitor: { rar:'common', icon:'clock',     title:'Flux Capacitor',   tags:['TEMPO'],          desc:'+10% fire rate', k:'fire', txt:p=>`+${kPct(0.10*gk(p,'fire'))} fire rate`, apply:p=>{ p.fireRateMult += 0.10*gk(p,'fire'); } },
  glass:     { rar:'rare',   icon:'shard',     title:'Glass Reactor',    tags:['POWER','RISK'],   desc:'Damage ×1.30', trade:'Max HP and HP ×0.75', apply:p=>{ p.damageMult *= 1.30; mulHp(p, 0.75); } },
  feed:      { rar:'rare',   icon:'plus',      title:'Twin Feed',        tags:['GUN'],            desc:'+1 projectile for Blaster, Scatter, Swarm (beyond Multishot)', trade:'Fire rate −8%',
               req:p=>p.weapons.some(w => GUN_KEYS.includes(w.key)), apply:p=>{ p.projBonus += 1; p.fireRateMult -= 0.08; } },
  lattice:   { rar:'rare',   icon:'nova',      title:'Shock Lattice',    tags:['AREA'],           desc:'+20% area: Nova radius, orb ring, explosions',
               req:p=>!!(getW(p,'nova') || getW(p,'orbit')), apply:p=>{ p.areaMult = (p.areaMult || 1) + 0.20; } },
  optics:    { rar:'rare',   icon:'starburst', title:'Hunter Optics',    tags:['CRIT'],           desc:'Crit damage +40%', trade:'Crit chance −3%',
               req:p=>p.crit >= 0.10, apply:p=>{ p.critMult += 0.40; p.crit = Math.max(0, p.crit - 0.03); } },
  adrenal:   { rar:'rare',   icon:'heartplus', title:'Adrenal Loop',     tags:['TEMPO','RISK'],   desc:'+20% fire rate', k:'fire', txt:p=>`+${kPct(0.20*gk(p,'fire'))} fire rate`, trade:'Max HP and HP ×0.85', apply:p=>{ p.fireRateMult += 0.20*gk(p,'fire'); mulHp(p, 0.85); } },
  bounty:    { rar:'rare',   icon:'coins',     title:'Bounty Uplink',    tags:['LOOT','CHARGE'],  desc:'+1 Reroll. Elites and bosses drop 50% more coins', apply:p=>grantCharges({ reroll:1 }) },
  twincore:  { rar:'epic',   icon:'power',     title:'Twin Core',        tags:['POWER','RISK'],   desc:'Damage ×1.40', trade:p=>{ const n = p ? p.slotCap : P35B_CAP.w; return 'Weapon slots ' + n + ' → ' + (n - 1); },
               req:p=>p.weapons.length < p.slotCap && p.slotCap > P35B_CAP_MIN_W, apply:p=>{ p.damageMult *= 1.40; p.slotCap--; } },      // takes a slot that is still free
  resonance: { rar:'epic',   icon:'swirl',     title:'Resonance Core',   tags:['SYNERGY'],        desc:'+8% damage per weapon held, and per weapon added later',
               k:'dmg', txt:p=>`+${kPct(0.08*gk(p,'dmg'))} damage per weapon held, and per weapon added later`,
               req:p=>p.weapons.length >= 3, apply:p=>{ p.damageMult += 0.08*gk(p,'dmg') * p.weapons.length; } },
  phoenix:   { rar:'epic',   icon:'fire',      title:'Phoenix Matrix',   tags:['GUARD'],          desc:'Once per run, a lethal hit leaves you at 30% HP, safe for 2 s', apply:p=>{} },
  chain:     { rar:'epic',   icon:'comet',     title:'Chain Reactor',    tags:['AREA'],           desc:'Every kill blasts 15% of the victim\'s max HP into foes within 70 px', apply:p=>{} },
};
for (const k in MODULES) MODULES[k].key = k;
const MODULE_KEYS = Object.keys(MODULES);
function moduleCard(m) { return { kind:'module', key:m.key, rar:m.rar, icon:m.icon, title:m.title, desc:statText(m, G.player), chipK:statChip(m, G.player), trade:typeof m.trade === 'function' ? m.trade(G.player) : (m.trade || ''), tags:m.tags.slice() }; }
function p2ApplyModule(k) {
  const m = MODULES[k], p = G.player; if (!m || !p) return;
  if (!p.mods) p.mods = [];
  if (p.mods.includes(k)) return;
  p.mods.push(k); m.apply(p);
  if (save.codex && !save.codex.mods.includes(k) && (!G.wk || isUnlocked('module', k))) save.codex.mods.push(k);   // Phase 4 · B: a lent module is not a find
}
function p2Phoenix(p) {                  // hurtPlayer hook, before gameOver()
  if (!p || p.phoenixUsed || !p.mods || !p.mods.includes('phoenix')) return false;
  p.phoenixUsed = true; p.hp = p.maxHp * 0.3; p.invuln = 2; LN.safe = G.time + 2.5;
  FX.shockwave(p.x, p.y, 260, '#ff7a3d'); FX.levelUp(p.x, p.y); G.shake = Math.max(G.shake, 10); SFX.legend();
  toast(ico('fire', 15) + ' <b>Phoenix Matrix</b> · back from the brink!', 1800, true);
  return true;
}
const REVIVE = { hp: 0.5, safe: 2, r: 260, push: 170 };          // the passive Revive: the share of the hull it leaves, seconds of safety, and how far the foes around are thrown
function passiveRevive(p) {              // hurtPlayer hook, before gameOver(): one life a stack
  if (!livesLeft(p)) return false;
  p.livesUsed = (p.livesUsed | 0) + 1; p.hp = p.maxHp * REVIVE.hp; p.invuln = REVIVE.safe; LN.safe = G.time + REVIVE.safe + 0.5;
  for (const e of G.enemies) if (!e.dead && dist2(e.x, e.y, p.x, p.y) < REVIVE.r * REVIVE.r) hurl(e, Math.atan2(e.y - p.y, e.x - p.x), REVIVE.push);
  for (const b of G.ebullets) if (dist2(b.x, b.y, p.x, p.y) < REVIVE.r * REVIVE.r) b.dead = true;
  FX.shockwave(p.x, p.y, REVIVE.r, '#ff8aa0'); FX.levelUp(p.x, p.y); G.shake = Math.max(G.shake, 10); SFX.legend();
  const n = livesLeft(p); toast(ico('revive', 15) + ' <b>Revived</b> · ' + (n ? n + ' more ' + (n > 1 ? 'lives' : 'life') : 'that was the last life'), 1800, true);
  return true;
}
let p2ChainActive = false;
function p2OnKill(e) {                   // killEnemy hook: Chain Reactor queues a blast (processed in p2UpdateCaches)
  const p = G.player;
  if (p2ChainActive || !p || !p.mods || !p.mods.includes('chain') || !G.p2ChainQ) return;
  const sec = Math.floor(G.time);
  if (G.p2ChainSec !== sec) { G.p2ChainSec = sec; G.p2ChainN = 0; }
  if (G.p2ChainN >= 12) return;           // at most 12 explosions per second
  G.p2ChainN++;
  G.p2ChainQ.push({ x: e.x, y: e.y, dmg: 0.15 * (e.maxHp || 0) });
}

// ---- caches: world pickups → the cache screen
const CACHE_SRC = {
  S: { name:'Sector cache', charges:{ banish:1, lock:1, skip:1, reroll:1 }, floor:'rare', drift:2 },
  P: { name:'Supply pod',   charges:{ reroll:1 },                           floor:null,   drift:8 },
  U: { name:'Finale cache', charges:{ banish:2, lock:2, skip:2, reroll:2 }, floor:'epic', drift:2 },
  E: { name:'Evolution',    charges:{},                                     floor:null,   drift:1.5 },      // release 4.0: one weapon's evolution (p2CheckRecipes); the other three hold modules only
};
const RAR_W = { S:{ common:55, rare:33, epic:12 }, P:{ common:70, rare:25, epic:5 }, U:{ common:30, rare:45, epic:25 } };
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function rollCache(src) {
  const p = G.player, cfg = CACHE_SRC[src] || CACHE_SRC.S, W = RAR_W[src] || RAR_W.S;
  const elig = MODULE_KEYS.map(k => MODULES[k]).filter(m => !(p.mods || []).includes(m.key) && (!m.req || m.req(p)) && p4ModOk(m.key));   // Phase 3 · B gating (Phase 4 · B: a weekly run lends every module of its generation)
  const offer = [], used = new Set();
  while (offer.length < 3) {
    let r = Math.random() * (W.common + W.rare + W.epic);
    const rar = (r -= W.common) < 0 ? 'common' : (r -= W.rare) < 0 ? 'rare' : 'epic';
    let opts = elig.filter(m => m.rar === rar && !used.has(m.key));
    if (!opts.length) opts = elig.filter(m => !used.has(m.key));
    if (opts.length) { const m = pick(opts); used.add(m.key); offer.push(moduleCard(m)); continue; }
    const have = new Set(offer.map(cardId));   // nothing eligible left: Supply Cache, then Windfall, then Repair Kit
    offer.push([FILLERS()[1], { kind:'coins' }, { kind:'heal' }].find(f => !have.has(cardId(f))) || { kind:'coins' });
  }
  // guaranteed floor (sector: rare+, finale: epic)
  const fr = cfg.floor ? RAR_RANK[cfg.floor] : null;
  if (fr != null && !offer.some(c => c.kind === 'module' && RAR_RANK[c.rar] >= fr)) {
    let li = -1; for (let i = offer.length - 1; i >= 0; i--) if (offer[i].kind === 'module') { li = i; break; }
    const opts = elig.filter(m => RAR_RANK[m.rar] >= fr && !used.has(m.key));
    if (opts.length) { if (li < 0) li = offer.length - 1; offer[li] = moduleCard(pick(opts)); }
  }
  // the badge promises the floor only when the hand actually meets it (all floor-rarity modules may be owned)
  offer.floorMet = fr == null || offer.some(c => c.kind === 'module' && RAR_RANK[c.rar] >= fr);
  return offer;
}
function p2SalvageValue() { const p = G.player; return Math.max(1, Math.round(60 * lootMult(G.wave) * (p ? p.coinMult : 1) * COIN_YIELD)); }
function p2DropCache(src, x, y) {
  const p = G.player; if (!p) return;
  if (x == null || !isFinite(x)) { const a = Math.random() * TAU; x = p.x + Math.cos(a) * 320; y = p.y + Math.sin(a) * 320; }
  G.caches.push({ x, y, src, t: 0 });
  toast(ico('chest', 15) + ' ' + (CACHE_SRC[src] || CACHE_SRC.S).name + ' dropped!', 1500);
}
function p2BossWaveCleared(w) {          // updateWaves hook (before expBossWaveCleared)
  if (isUltraWave(w) && w === EXPEDITION_WAVES && !G.endless) return;    // the finale cache opens on Continue
  p2DropCache(isUltraWave(w) ? 'U' : 'S', G.p2BossX, G.p2BossY);
  G.p2BossX = G.p2BossY = null;
}
function p2WaveStarted(w) {              // updateWaves hook (after advanceWave)
  if (sectorOf(w) >= 1 && waveInSector(w) === 4) p2DropCache('P');      // supply pods: w15, w25, w35, w45 …
  if (w === EXPEDITION_WAVES && !G.endless && RL && RL.finT == null) RL.finT = G.time;   // decision gaps stop at the finale
}
function p2OnContinue() { openCache('U'); }
function p2UpdateCaches(dt) {
  const p = G.player; if (!p) return;
  // Chain Reactor blasts queued by kills this tick (explosion kills do not chain)
  if (G.p2ChainQ && G.p2ChainQ.length) {
    const q = G.p2ChainQ.splice(0); p2ChainActive = true;
    if (typeof setDmgSrc === 'function') setDmgSrc('module');
    try {
      for (const b of q) {
        if (!SET.reducedFx) Arms.cast('chain', b.x, b.y, 70); AKIND = 'chain';
        for (const e of G.enemies) if (!e.dead && dist2(e.x, e.y, b.x, b.y) < 70 * 70) dealDamage(e, b.dmg);
      }
    } finally { if (typeof setDmgSrc === 'function') setDmgSrc(null); p2ChainActive = false; AKIND = null; }
  }
  const cs = G.caches; if (!cs || !cs.length) return;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i], cfg = CACHE_SRC[c.src] || CACHE_SRC.S;
    c.t += dt;
    const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
    if (c.t > cfg.drift && d > 1) { const s = Math.min(d, 160 * dt) / d; c.x += dx * s; c.y += dy * s; }   // never lost
    if (G.state === 'play' && d < 40 + p.r) { cs.splice(i, 1); openCache(c.src, c.key); return; }
  }
}
function p2DrawChest(x, y, s, rt, a) {
  ctx.save(); ctx.translate(x, y);
  const pulse = 0.5 + 0.5 * Math.sin(rt * 4);
  ctx.globalAlpha = a; ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,211,106,' + (0.35 + 0.4 * pulse) + ')';
  ctx.beginPath(); ctx.arc(0, 0, s * (1.15 + 0.18 * pulse), 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(255,190,70,0.16)'; ctx.beginPath(); ctx.arc(0, 0, s * 1.1, 0, TAU); ctx.fill();
  const w = s * 1.25, h = s * 0.8;
  ctx.fillStyle = '#3a2a10'; ctx.strokeStyle = '#ffd36a'; ctx.lineWidth = 2;
  rrectPath(ctx, -w / 2, -h * 0.25, w, h, 3); ctx.fill(); ctx.stroke();                         // body
  ctx.beginPath(); ctx.moveTo(-w / 2, -h * 0.25); ctx.lineTo(-w * 0.38, -h * 0.75); ctx.lineTo(w * 0.38, -h * 0.75); ctx.lineTo(w / 2, -h * 0.25); ctx.closePath();
  ctx.fillStyle = '#5a4116'; ctx.fill(); ctx.stroke();                                           // lid
  ctx.fillStyle = '#ffd36a'; ctx.fillRect(-3, -h * 0.35, 6, h * 0.42);                           // latch
  ctx.restore();
}
function p2DrawPod(c, x, y, rt) { Arms.pod(ctx, Arms.kindOf(Object.assign({}, getW(G.player, c.key), { evolved: true })), x, y, c.t, rt); }     // release 4.0: an evolution pod wears the colours of what is in it
function p2DrawCaches(ox, oy, rt) {
  const cs = G.caches; if (!cs || !cs.length) return;
  for (const c of cs) if (c.src === 'E') p2DrawPod(c, c.x + ox, c.y + oy, rt); else p2DrawChest(c.x + ox, c.y + oy, c.src === 'P' ? 15 : 19, rt, 1);
}
function p2DrawCacheArrows(ox, oy, rt) {  // screen space: an edge chevron points at each off-screen cache
  const cs = G.caches; if (!cs || !cs.length) return;
  const Z = G.zoom || 1, m = 26;
  for (const c of cs) {
    const sx = W / 2 + (c.x + ox - W / 2) * Z, sy = H / 2 + (c.y + oy - H / 2) * Z;
    if (sx > 0 && sx < W && sy > 0 && sy < H) continue;
    const ang = Math.atan2(sy - H / 2, sx - W / 2);
    const kx = (W / 2 - m) / Math.max(1e-6, Math.abs(Math.cos(ang))), ky = (H / 2 - m) / Math.max(1e-6, Math.abs(Math.sin(ang)));
    const k = Math.min(kx, ky), x = W / 2 + Math.cos(ang) * k, y = H / 2 + Math.sin(ang) * k;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(rt * 5);
    ctx.fillStyle = '#ffd36a'; ctx.strokeStyle = 'rgba(5,7,13,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -10); ctx.lineTo(-2, 0); ctx.lineTo(-7, 10); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
  }
}
function openCache(src, key) {
  if (!G.player || !CACHE_SRC[src] || (src === 'E' && !recipeMet(G.player, key))) return;
  G.state = 'cache'; G.cacheSrc = src; G.cacheCards = src === 'E' ? [{ kind:'evolve', key }] : p4DealCache(src, () => rollCache(src)); G.luMode = null;   // Phase 4 · B: seeded in a weekly run
  p2Dec(); const t = src === 'E' ? '' : introLine('cache'), h = $('cacheHint'); if (h) { h.textContent = t; h.classList.toggle('hidden', !t); }
  renderCache();
  hide('levelup'); hide('hud'); show('cache'); SFX.level();
}
function renderCache() {
  const src = G.cacheSrc, cfg = CACHE_SRC[src] || CACHE_SRC.S, ch = G.charges || CHARGE_START;
  const set = (id, v) => { const el = $(id); if (el) el.innerHTML = v; };
  set('cacheSrc', cfg.name);
  const fl = $('cacheFloor');
  const met = !!cfg.floor && !(G.cacheCards && G.cacheCards.floorMet === false);
  if (fl) { fl.textContent = cfg.floor === 'epic' ? '★ EPIC GUARANTEED' : cfg.floor === 'rare' ? '★ RARE+ GUARANTEED' : ''; fl.classList.toggle('hidden', !met); }
  const chg = src === 'P' ? p3PodCharges() : cfg.charges, cap = p3ChargeCap();      // Phase 3: rung 4 pods, Quartermaster cap
  set('cacheBonus', CHARGE_KEYS.filter(k => chg[k]).map(k => '+' + chg[k] + ' ' + CHARGE_NAME[k] + ((ch[k] || 0) >= cap ? ' (MAX)' : '')).join(' · '));
  set('cacheSalvageVal', fmt(p2SalvageValue()));
  const wrap = $('cacheCards'); if (!wrap) return;
  const scr = $('cache'), W0 = src === 'E' && G.cacheCards && G.cacheCards[0] ? getW(G.player, G.cacheCards[0].key) : null;
  if (scr) { scr.classList.toggle('is-evo', src === 'E'); if (W0) scr.style.setProperty('--evc', Arms.ink(Arms.kindOf({ key: W0.key, fork: W0.fork, evolved: true }))[0]); }       // an evolution: one big card in its own light, nothing to salvage
  wrap.innerHTML = '';
  (G.cacheCards || []).forEach((c, i) => {
    let icon = c.icon || 'chest', title = c.title || '', desc = c.desc || '', tag = c.tag || '', rar = '', kind = '';
    if (c.kind === 'evolve') { const V = evoNext(G.player, c.key); icon = V.icon; title = V.name; desc = V.desc; tag = WEAPONS[c.key].name; kind = 'evolve'; }
    else if (c.kind === 'module') { rar = c.rar; tag = (RAR_LABEL[c.rar] || c.rar) + ' module'; }
    else if (c.kind === 'coins') { icon = 'coin'; title = 'Windfall'; desc = '+' + p2CoinUnit() + ' coins for this run'; tag = 'BONUS'; }
    else if (c.kind === 'heal') { icon = 'heartplus'; title = 'Repair Kit'; desc = 'Instantly restore 35% HP'; tag = 'RECOVER'; }
    const chips = (c.chipK || '') + (c.tags || []).map(t => `<i class="tag-chip">${t}</i>`).join('');
    const el = document.createElement('div');
    el.className = 'card cache-card';
    if (rar) el.dataset.rar = rar;
    if (kind) el.dataset.kind = kind;
    el.style.animationDelay = (i * 0.25) + 's';
    el.innerHTML = `<div class="ic">${ico(icon, kind === 'evolve' ? 74 : 38)}</div><span class="lvl">${tag}</span><h3>${title}</h3><p>${desc}${c.trade ? ' <em class="trade">' + c.trade + '</em>' : ''}${chips ? '<span class="chips">' + chips + '</span>' : ''}</p>`;
    el.onclick = () => pickCache(i);
    wrap.appendChild(el);
  });
}
function pickCache(i) {
  if (G.state !== 'cache') return false;
  const src = G.cacheSrc, cards = G.cacheCards || [], cfg = CACHE_SRC[src] || CACHE_SRC.S;
  if (src === 'E') i = 0;                          // there is one card, and it is not for sale
  let taken;
  if (i === -1) {
    const v = p2SalvageValue(); G.runCoins += v; taken = 'salvage';
    toast(ico('coin', 14) + ' Salvaged for +' + v + ' coins', 1300); SFX.coin();
  } else {
    const c = cards[i]; if (!c) return false;
    taken = i;
    applyCardEffect(c);
    if (c.kind === 'evolve') p2EvolveFx(c.key);
    else { SFX.buy(); if (c.kind === 'module') toast(ico(c.icon, 15) + ' <b>' + c.title + '</b> installed', 1400); }
  }
  grantCharges(src === 'P' ? p3PodCharges() : cfg.charges);   // the charges come either way (Phase 3: rung 4 pods drop none)
  if (RL) RL.cache.push([G.wave, src, cards.map(cardId), taken, Math.round(G.time)]);
  G.cacheCards = null; G.cacheSrc = null;
  hide('cache');
  p2CheckRecipes(true);
  G.state = 'play'; show('hud'); last = performance.now();
  if (!maybeFork() && G.pendingLevels > 0) openLevelUp();
  return true;
}

// ---- pause screen: modules + charge counts
function p2RenderPause() {
  const el = $('pauseP2'); if (!el) return;
  const p = G.player, ch = G.charges || CHARGE_START, mods = (p && p.mods) || [];
  el.innerHTML = (G.wk ? `<p class="wk-pause">${p4WkTitle()}</p>` : '') + `<div class="p2-charges">${CHARGE_KEYS.map(k => `<span title="${CHARGE_NAME[k]}">${ico(CHARGE_ICON[k], 14)}<b>${ch[k] | 0}</b></span>`).join('')}</div>`
    + (mods.length ? `<div class="p2-mods">${mods.map(k => { const m = MODULES[k]; if (!m) return '';
        return `<span class="p2-mod${k === 'phoenix' && p.phoenixUsed ? ' used' : ''}" data-rar="${m.rar}">${ico(m.icon, 14)} ${m.title}</span>`; }).join('')}</div>`
      : '');
  if (typeof p35bRenderPause === 'function') p35bRenderPause();   // Phase 3.5 · B8: the build strip (#pauseBuild)
}

// ---- codex (Upgrades screen): both ways of every weapon as far as they were found, and the modules. A tap on a picture says what it does ([data-tip], codexTip)
function recipeLine(k, p) {                                  // "Lv 7 + [icon] Multishot x3" once the recipe was solved, before that its riddle. p: with the counts of this run
  const r = EVO_RECIPES[k], st = STAT_UPS.find(s => s.key === r.stat);
  const w = p && getW(p, k);
  return recipeKnown(k) ? `Lv ${w ? w.level + '/' : ''}${WEAPONS[k].max} + <span class="evo-cat">${ico(st.icon, 14)}</span> ${st.title} ${p ? Math.min(p.statLvl[r.stat] | 0, r.n) + '/' + r.n : '×' + r.n}` : `“${r.clue}”`;
}
const p2Esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
function codexPic(icon, on, name, desc, sz, mate) {            // mate: the partner weapon a form needs, a small badge on its picture. The fork screen says it too, so it is no secret
  const tip = [on ? '<b>' + name + '</b> · ' + desc : '', mate ? mateSay(mate) : ''].filter(Boolean).join(' ');
  return `<span class="codex-mod${on ? '' : ' evo-sil'}"${tip ? ` role="button" tabindex="0" data-tip="${p2Esc(tip)}"` : ''} title="${on ? name : '???'}">${ico(icon, sz || 18)}${mate ? `<i class="mate">${ico(WEAPONS[mate].icon, 13)}</i>` : ''}</span>`;
}
function evoWays(k, w) {                                     // fork -> evolution, twice. w: the weapon of this run, the way it took stands out
  return PHASE2_FORKS[k].map(f => { const a = save.codex.forks.includes(k + '.' + f.id), b = evoFound(k, f.id);
    return `<div class="evo-way${w && w.fork ? w.fork === f.id ? ' on' : ' off' : ''}">${codexPic(f.icon, a, f.title, f.desc, 18, f.needs)}<b>${a ? f.title : '???'}</b><span class="evo-arrow">→</span>${codexPic(f.evolve.icon, b, f.evolve.name, f.evolve.desc)}<b>${b ? f.evolve.name : '???'}</b></div>`; }).join('');
}
function renderEvoCodex() {
  const list = $('evoCodex'); if (!list) return;
  const cx = save.codex, rows = Object.keys(EVO_RECIPES).map(k => {
    const d = WEAPONS[k], pn = typeof p35CodexPoolNote === 'function' ? p35CodexPoolNote(k) : '';   // Phase 3.5 · A13: a weapon outside the ship pool is dimmed and names the ship
    return `<div class="shop-item evo-row t${recipeKnown(k) ? 2 : 0}${pn ? ' p35-out' : ''}"><div class="ic">${ico(d.icon, 26)}</div><div class="info"><h4>${d.name}</h4>${evoWays(k)}<p class="${recipeKnown(k) ? 'qsub' : 'evo-clue'}">${recipeLine(k)}</p>${pn}</div></div>`;
  });
  const modsHave = MODULE_KEYS.filter(k => cx.mods.includes(k)).length;
  list.innerHTML = rows.join('') + `<div class="codex-count"><b>Modules ${modsHave}/${MODULE_KEYS.length}</b><div class="codex-mods">${MODULE_KEYS.map(k => p3bCodexMod(k, cx)).join('')}</div></div>`;   // Phase 3 · B: locked modules show a lock and their Board feat
  const n = $('evoCount'); if (n) n.textContent = cx.evos.length + '/' + EVO_TOTAL;
}
document.addEventListener('click', (e) => { const t = e.target && e.target.closest ? e.target.closest('[data-tip]') : null; if (t) toast(t.dataset.tip, 2600); });      // the codex and the pause guide: a tap on a picture tells what it is

// ---- run log v2 helpers (exit test 8.1: real decisions and the gaps between them)
function p2Dec() { if (RL && RL.decT) RL.decT.push(G.time); }
const P2_CAT = { wnew:'wnew', wlvl:'wlvl', overcharge:'oc' };
function p2RealLevelUp(hand, acts) {
  if (acts) return true;
  const cats = new Set(); let n = 0;
  for (const c of hand) {
    if (!c || isFiller(c) || c.kind === 'fork') continue;
    n++;
    if (c.kind === 'stat') { const s = STAT_UPS.find(x => x.key === c.key); cats.add(s && (s.amp || s.key === 'critdmg') ? 'amp' : 'stat'); }
    else cats.add(P2_CAT[c.kind] || c.kind);
  }
  return n >= 2 && cats.size >= 2;
}
function p2RunLogFields() {
  if (!RL) return {};
  const p = G.player || {}, endT = RL.finT != null ? RL.finT : G.time;
  const ts = (RL.decT || []).filter(t => t <= endT).sort((a, b) => a - b), gaps = [];
  let prev = 0; for (const t of ts) { gaps.push(t - prev); prev = t; } gaps.push(Math.max(0, endT - prev));
  const g = gaps.slice().sort((a, b) => a - b), m = g.length >> 1;
  const med = g.length ? (g.length % 2 ? g[m] : (g[m - 1] + g[m]) / 2) : 0;
  const ints = (o) => { const r = {}; if (o && typeof o === 'object') for (const k in o) r[k] = Math.round(+o[k] || 0); return r; };
  return { ch: RL.ch, ban: RL.ban, cache: RL.cache, fork: RL.fork, mods: (p.mods || []).slice(),
           kill: ints(G.killBy), dmg: ints(G.dmgBy), dec: (RL.decT || []).length,
           gapMax: Math.round(Math.max(...gaps) * 10) / 10, gapMed: Math.round(med * 10) / 10 };
}

// ---- wiring (null-safe) + the NOVA.p2 debug / bot API
(function p2Wire() {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  on('banishBtn', () => { if (G.state === 'levelup' && G.charges.banish > 0) p2SetMode('banish'); });
  on('lockBtn',   () => { if (G.state === 'levelup' && G.charges.lock > 0 && !G.locked) p2SetMode('lock'); });
  on('skipBtn',   () => {
    if (G.state !== 'levelup' || !(G.charges.skip > 0)) return;
    G.luMode = null;
    if (G.skipArm && performance.now() - G.skipArm < SKIP_ARM_MS) { p2Skip(); return; }
    G.skipArm = performance.now(); renderCards();
    setTimeout(() => { if (G.state === 'levelup') p2UpdateLuUi(); }, SKIP_ARM_MS + 50);
  });
  on('rerollBtn', () => { if (G.state === 'levelup' && !p2Reroll()) toast('Not enough coins ' + ico('coin', 13), 1100); });
  on('cacheSalvage', () => pickCache(-1));
  on('cache', () => { if (G.state === 'cache' && G.cacheSrc === 'E') pickCache(0); });       // an evolution: a tap anywhere takes it
})();
function novaPhase2AExports() {
  if (!window.NOVA) return;
  NOVA.p2 = {
    state: () => ({ mode: G.pickMode || 'level', charges: { ...(G.charges || CHARGE_START) }, locked: G.locked ? cardId(G.locked) : null,
                    banished: [...(G.banished || [])], mods: [...(G.player && G.player.mods ? G.player.mods : [])],
                    cache: G.state === 'cache' ? { src: G.cacheSrc, cards: G.cacheCards } : null,
                    rerollCost: G.charges && G.charges.reroll > 0 ? 0 : rerollCoinCost() }),
    banish: (i) => p2Banish(i), lock: (i) => p2Lock(i), skip: () => p2Skip(), reroll: () => p2Reroll(),
    pickCache: (i) => pickCache(i), openCache: (src, key) => openCache(src || 'S', key), grantCharges,
    recipeMet, rollCache, rerollCoinCost, renderEvoCodex, MODULES, EVO_RECIPES, CHARGE_START, CHARGE_CAP,
  };
}

// ================================================================== PHASE 1a · EXPEDITION + FIRST SESSION (roadmap 1.1, 1.3-1.5)
// A run is a 40-wave EXPEDITION: sectors 1-4, sector bosses at 10/20/30 and the ultimate (isUltraWave) at 40 as the
// finale. Clearing wave 40 freezes the action (not a death), celebrates, then #victory offers EXTRACT (bank, results
// read EXPEDITION COMPLETE) or CONTINUE INTO ENDLESS (wave 41+, today's scaling, an ultimate every 40 waves; the run
// then ends on death/surrender as before). Endless is offered on every clear; the first clear pays FIRST_CLEAR.
// Hooks elsewhere: updateWaves → expBossWaveCleared · announceWave → expBannerSuffix · updateHUD/announceWave →
// expHudTick · startRun → expRunStart · gameOver → expResultsText · finalizeRun → expOutcome + expRunEnd ·
// commitRun/rlFinish store G.outcome · renderStats → expRecordCards/expLogTag · renderReviveButtons →
// earlyRuns · claimBtn → expMenuRefresh · metaBtn → expClearUpgradeDot.
const EXPEDITION_WAVES = 40;
const EXP_CLEAR_BONUS = 0.1;                  // clearing pays +10% of the coins earned this run
                                              // (0.5 lifted whole-expedition coins/min ~50% over Phase 0)
const FIRST_CLEAR = { keys: 3, ge: 100, min: 2000 };   // first-ever clear (also marks Endless as unlocked); Phase 3.5: 100 ge, at least 2,000 coins
const FIRST_BOSS_KEYS = 1;                    // 1.5: bonus Crate Key at the first-ever boss kill
const EARLY_RUNS = 2;                         // 1.5: no store offers before run 3

function earlyRuns() { return ((save.lifeStats && save.lifeStats.runs) | 0) < EARLY_RUNS; }
// New save fields are NOT in DEFAULT_SAVE on purpose: the load() merge would hand an old save "fresh" defaults.
// Here a missing block is derived from the save's history instead (idempotent; runs at boot).
function expNorm() {
  const L = save.lifeStats || {};
  if (!save.fs || typeof save.fs !== 'object') {
    const vet = (L.runs | 0) > 0;
    save.fs = { boss: (L.bosses | 0) > 0 ? 1 : 0, death: vet ? 1 : 0, hint: vet ? 1 : 0, dot: 0 };
  }
  const e = (save.exp && typeof save.exp === 'object') ? save.exp : {};
  const n = (v) => (typeof v === 'number' && isFinite(v) && v > 0) ? v : 0;
  const ship = {};
  if (e.ship && typeof e.ship === 'object') for (const k in e.ship) { const r = e.ship[k] || {}; ship[k] = { clears: n(r.clears) | 0, best: n(r.best) }; }
  save.exp = { clears: n(e.clears) | 0, cleanClears: n(e.cleanClears) | 0, firstClear: n(e.firstClear), bestTime: n(e.bestTime),
               endlessBest: n(e.endlessBest) | 0, ship };
}
// Release 2.5 (owner request 2026-12-23): the wave skip is gone, every run starts at Wave 1. Each start a save had bought is paid back
// once, at the highest price it ever cost: 150 × 1.7^(tier − 1), which is above the later 150 / 550 / 2,000. A save that saw the 1.3
// change (skipV 2) owns the starts 11, 21 and 31 up to skipMax (the other old tiers were paid back then); an older one owns every
// fifth wave (6, 11, 16, …) up to it. skipV 3 marks it done; the fields nothing reads any more leave the save.
function expSkipRefund() {
  if (save.skipV === 3) return;
  const max = Math.max(1, Math.floor(+save.skipMax || 1)), step = save.skipV === 2 ? 10 : 5;
  let refund = 0;
  for (let w = 1 + step; w <= max && w <= (step === 10 ? 31 : 1000); w += step) refund += Math.floor(150 * Math.pow(1.7, Math.max(1, Math.round((w - 1) / 5)) - 1));
  if (refund > 0) {
    refund = Math.min(1e9, refund);                // a hand-edited save cannot turn the balance into an endless number
    save.coins = (+save.coins || 0) + refund;
    save.skipNotice = { refund };
  }
  for (const k of ['skipMax', 'startWave', 'skipOn']) delete save[k];
  if (save.lifeStats) { delete save.lifeStats.xpWS; delete save.lifeStats.xpWN; }
  save.skipV = 3; persist();
}
expNorm();
expSkipRefund();
// a cleared expedition whose results screen never got its Collect (app killed / reloaded on the victory screen).
// Called from the boot (after every module is set up: Board feats need Phase 3 · B's tables). A v2 pending run carries
// what Collect would have committed (expVictory → expPendingRun): coins, the run summary (lifetime stats, battle log,
// mastery, quests, dailies) and the run-log record (Board feats), committed through the same functions as Collect, as
// an extraction. An older { coins, time, ts } pending run banks its coins and best time only. pendingRun is cleared in
// the same persist, and the run log skips a record it already holds, so a reload can never count a run twice.
function expBankPending() {
  const r = save.pendingRun;
  let banked = 0, feats = '';
  if (r && typeof r === 'object') {
    const c = Math.round(+r.coins);
    if (isFinite(c) && c > 0) { save.coins = (+save.coins || 0) + c; banked = c; }
    const wk = !!(r.sum && r.sum.wk);            // Phase 4 · B: a weekly clear sets no personal record
    const t = +r.time; if (!wk && isFinite(t) && save.best && t > (save.best.time || 0)) save.best.time = t;
    const k = +r.kills; if (!wk && isFinite(k) && save.best && k > (save.best.kills || 0)) save.best.kills = k;
    const S = r.sum, ok = r.v === 2 && !!S && typeof S === 'object' && !!S.log && typeof S.log === 'object'
      && ['earned', 'kills', 'bosses', 'time', 'level', 'weapons', 'bestWave'].every(k => typeof S[k] === 'number' && isFinite(S[k]));
    if (ok) {                                    // a damaged summary is skipped whole: the coins above are still banked
      try { commitSummary(S); } catch (_) {}
      try { if (r.rec && typeof r.rec === 'object') rlCommit(r.rec, +r.real || 0); } catch (_) {}
      try { expRunEnd(); } catch (_) {}
      try { feats = p3bToastText(); } catch (_) {}
    }
  }
  if (r !== undefined && r !== null) { save.pendingRun = null; persist(); }
  if (banked > 0) setTimeout(() => {
    toast(ico('coin', 15) + ' Banked <b>+' + fmt(banked) + '</b> ' + ico('coin', 13) + ' from your last expedition clear.'
      + (feats ? '<br><small>' + feats + '</small>' : ''), 3600, true);
    refreshWallet();
  }, save.skipNotice ? 7200 : 2600);
}
function expPendingRun() {                       // expVictory: the clear as Collect would commit it (outcome: extracted)
  const coins = Math.max(0, Math.round(G.runCoins)), out = 'extracted';
  let sum = null, rec = null;
  try { sum = runSummary(coins, out); } catch (_) {}
  rec = rlRecord(coins, out);
  const P = { v: 2, coins, time: G.time, kills: G.kills, ts: Date.now(), sum, rec, real: RL ? +RL.real || 0 : 0 };
  try { return JSON.parse(JSON.stringify(P)); } catch (_) { return { coins, time: G.time, ts: P.ts }; }   // a snapshot: Endless must not change it
}
setTimeout(() => {                          // one-time note about the wave-skip refund
  const n = save.skipNotice; if (!n || typeof n !== 'object') return;
  save.skipNotice = null; persist();
  if (n.refund > 0) toast(ico('coin', 15) + ' Every run now starts at Wave 1. Your Wave Skip was refunded: <b>+' + commas(n.refund) + '</b> ' + ico('coin', 13), 5200, true);
  refreshWallet();
}, 2600);

// ---- HUD: expedition progress ("12 /40", "47 · ENDLESS") + the first-run controls hint
let expHudLast = '';
function expHudTick() {
  if (!G.player) return;
  p3HudTick();                                   // Phase 3: #rungTag
  const txt = G.endless ? '· ENDLESS' : '/' + EXPEDITION_WAVES;
  if (txt !== expHudLast) {
    expHudLast = txt;
    const el = $('waveOf'); if (el) el.textContent = txt;
    const chip = el && el.closest ? el.closest('.chip') : null; if (chip) chip.classList.toggle('endless', !!G.endless);
  }
  if (G.player.moving && save.fs && !save.fs.hint && G.state === 'play') {    // the hint goes on the first movement
    save.fs.hint = 1; persist();
    const h = $('ctrlHint'); if (h) h.classList.add('hidden');
  }
}
function expBannerSuffix(w, boss, ultra) {
  if (ultra && w === EXPEDITION_WAVES && !G.endless) return LPk().twinFinale ? ' · TWIN FINALE' : ' · FINALE';   // Phase 3 rung 10
  if (ultra) return ' · FINALE BOSS';
  if (boss) return ' · BOSS';
  if (p3IsSurge(w)) return ' · ELITE SURGE';                                                                   // Phase 3 rung 6
  return G.endless ? ' · ENDLESS' : '';
}
let expVictoryShown = false, expCelebT = null;
function expRunStart() {
  expVictoryShown = false; clearTimeout(expCelebT); expCelebT = null; expHudLast = '';
  const h = $('ctrlHint'); if (h) h.classList.toggle('hidden', !(save.fs && !save.fs.hint));
  const v = $('victory'); if (v) v.classList.add('hidden');
  expHudTick();
}

// ---- boss wave cleared: first-ever boss reward (1.5) and the expedition finale (1.1)
function expBossWaveCleared() {
  if (save.fs && !save.fs.boss && G.bossesKilled > 0) {
    save.fs.boss = 1;
    const k = grantCrateKeys(FIRST_BOSS_KEYS); persist();
    const p = G.player; if (p) { FX.levelUp(p.x, p.y); FX.shockwave(p.x, p.y, 260, '#ffd36a'); }
    setTimeout(() => { if (G.state === 'play' || G.state === 'levelup')
      toast('FIRST BOSS DOWN! <b>+' + k + '</b> ' + ico('cratekey', 16), 2400, true); }, 1500);
  }
  if (G.wave >= MAP_OPEN_WAVE && !G.wk && MP().ix === 0) mapUnlock('veil');   // release 3.0
  if (G.wave >= LINE_OPEN_WAVE && MP().ix === 1) mapUnlock('line');           // release 3.1
  if (G.wave === EXPEDITION_WAVES && !G.endless && !G.cleared) expVictory();
}
function expRecordClear() {
  const X = save.exp, ship = save.ship || 'vanguard';
  const sh = X.ship[ship] || (X.ship[ship] = { clears: 0, best: 0 });
  X.clears++; sh.clears++;
  if (G.cleanRun) X.cleanClears++;
  const rec = { first: !X.firstClear, best: false, shipBest: false }, M = MP(), R = mapRec(M.id);
  rec.mapFirst = M.ix > 0 && !R.c; R.c++;                    // release 3.0: the map's own record
  if (!R.t || G.time < R.t) R.t = G.time;
  if (rec.mapFirst) { grantCrateKeys(FIRST_CLEAR.keys); rec.mfc = p35Grant(FIRST_CLEAR.ge, 'mapclear', FIRST_CLEAR.min); }
  const lk = lookOf(M.id); if (lk && grantUnlock('look', lk, 'clear')) { rec.look = lk; save.lookNu = 1; lookDot(); }      // release 3.5: Comic / Tarot
  if (!X.bestTime || G.time < X.bestTime) { X.bestTime = G.time; rec.best = true; }
  if (!sh.best || G.time < sh.best) { sh.best = G.time; rec.shipBest = true; }
  if (rec.first) { X.firstClear = Date.now(); grantCrateKeys(FIRST_CLEAR.keys); rec.fc = p35Grant(FIRST_CLEAR.ge, 'firstclear', FIRST_CLEAR.min); }
  G.victoryRec = rec;
}
function expVictory() {
  const p = G.player;
  G.cleared = true; G.clearTime = G.time; G.state = 'victory';
  p.invuln = Math.max(p.invuln || 0, 1e6);                 // nothing can hurt the ship during the freeze
  // the field is cleared: hostiles burst, shots and hazards vanish, the boss hoard is banked
  let fx = 0;
  for (const e of G.enemies) if (!e.dead) { e.dead = true; Anim.down(e); if (fx++ < 24) FX.explosion(e.x, e.y, e.color, 0.7); }
  G.enemies = []; G.ebullets = []; G.hazards = [];
  let hoard = 0; for (const c of G.coins) hoard += c.v * p.coinMult;
  G.coins = []; G.runCoins += hoard;
  G.heldGems = G.gems; G.gems = [];                         // XP waits for Endless (no level-up over the victory screen)
  const bonus = Math.max(1, Math.round(G.runCoins * EXP_CLEAR_BONUS));
  G.runCoins += bonus; G.clearBonus = bonus;
  // records (for the future Threat ladder): clears total / clean / per ship, best clear time (Wave-1 starts only)
  G.victoryRec = G.p3Rec = null;
  if (!G.wk) expRecordClear();                             // Phase 4 · B: a weekly clear counts for the week only
  if (!G.wk) p3OnClear();                                  // Phase 3: ladder record, first-clear key, paint, rung unlock, ★
  // the clear is recorded now, so the run must survive an app kill on the victory screen: the pending run holds its
  // coins, summary and run-log record; finalizeRun clears it, the next boot commits it if it is still there
  save.pendingRun = expPendingRun();
  persist(); refreshWallet(); hideToast();
  const wait = Stage.left(); clearTimeout(expCelebT);      // release 4.0.2: the finale falls first (seconds; 0 without pictures)
  if (wait > 0.05) expCelebT = setTimeout(() => { if (G.state === 'victory' && !expVictoryShown) expCelebrate(); }, wait * 1000); else expCelebrate();
}
function expCelebrate() {
  const p = G.player, colors = ['#ffd36a', '#5fe3ff', '#ff6bd0', '#3ddc97', '#ffffff'];
  const el = $('waveBanner');
  if (el) {
    el.className = 'wave-banner ultra sector-intro';
    el.innerHTML = '<span class="wb-main">' + ico('trophy', 20) + ' EXPEDITION COMPLETE</span><span class="wb-sub">' + (MP().ix ? MP().name.toUpperCase() + ' · ' : '') + 'ALL 4 SECTORS CLEARED</span>';
    fitBanner(el); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  FX.shockwave(p.x, p.y, 420, '#ffd36a'); FX.levelUp(p.x, p.y); G.shake = 10;
  // victory sting + theme (1.6 x 1.1): the music director holds 'victory' until G.state changes (Endless / menu)
  let musicOk = false;
  try { if (window.Music && Music.sting && Music.play) { Music.sting('victory'); Music.play('victory'); musicOk = true; } } catch (_) {}
  if (!musicOk) { try { SFX.legend(); } catch (_) {} }
  let lastT = performance.now(), acc = 0, n = 0;
  const tick = (now) => {
    if (G.state !== 'victory' || expVictoryShown) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)); lastT = now; acc += dt;
    FX.update(dt); Arms.update(dt);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);
    if (acc > 0.17 && n < 12) { acc = 0; n++; const a = FX.dice() * TAU, r = 70 + FX.dice() * 170;
      FX.explosion(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, colors[n % colors.length], 1.2); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  clearTimeout(expCelebT);
  expCelebT = setTimeout(expShowVictory, prefersReducedMotion() ? 700 : 2400);   // timer, so it works without rAF too
}
function expShowVictory() {
  if (G.state !== 'victory' || expVictoryShown) return;
  expVictoryShown = true;
  hide('hud'); hideToast();
  const p = G.player, rec = G.victoryRec || {}, set = (id, v) => { const el = $(id); if (el) el.innerHTML = v; };
  set('vTime', mmss(G.time)); set('vKills', fmt(G.kills)); set('vLevel', p.level);
  set('vCoins', ico('coin', 18) + ' ' + fmt(Math.round(G.runCoins)));
  set('vWeapons', p.weapons.map(w => { const d = WEAPONS[w.key] || {};
    return `<span class="v-wpn${w.evolved ? ' evo' : ''}" title="${d.name || w.key}">${ico(wIcon(w.key, w), 18)}<i>${w.evolved ? 'EVO' : 'L' + w.level}</i></span>`; }).join(''));
  const shipName = (SHIPS[p4RunShip()] || SHIPS.vanguard).name;
  set('vTags', (G.premiumUsed ? '<span class="tag bl-prem">BOOSTED</span>' : '<span class="tag bl-clean">CLEAN</span>')
             + ' <span class="tag bl-ship">' + shipName + '</span>' + p3TagsHtml());
  p4WkVictory();                                           // Phase 4 · B: a weekly run: its tag, no Endless, the note
  const X = save.exp, rw = [];
  rw.push(`<li><span>Expedition bonus <small>+${Math.round(EXP_CLEAR_BONUS * 100)}% of run coins</small></span><b class="c">+${fmt(G.clearBonus)} ${ico('coin', 14)}</b></li>`);
  if (rec.first) rw.push(`<li class="first"><span>FIRST CLEAR! <small>Endless unlocked</small></span><b>+${FIRST_CLEAR.keys} ${ico('cratekey', 14)} +${commas(rec.fc || 0)} ${ico('coin', 14)}</b></li>`);
  if (rec.mapFirst) rw.push(`<li class="first"><span>FIRST CLEAR OF ${MP().name.toUpperCase()}</span><b>+${FIRST_CLEAR.keys} ${ico('cratekey', 14)} +${commas(rec.mfc || 0)} ${ico('coin', 14)}</b></li>`);
  else if (rec.first) { /* its row is above */ }
  else if (rec.best) rw.push(`<li><span>New best clear time</span><b>${mmss(G.time)}</b></li>`);
  else if (rec.shipBest) rw.push(`<li><span>Fastest clear in the ${shipName}</span><b>${mmss(G.time)}</b></li>`);
  if (lineOn()) rw.push(`<li class="dim"><span>${LN.got ? 'Got through' : 'Nothing got through'}</span><b>${fmt(LN.got)}</b></li>`);
  if (rec.look) rw.push(`<li class="first look"><span class="lk-pic">${TH.pic ? TH.pic(LOOK_PIC[rec.look]) : ''}</span><span>NEW LOOK: ${LOOK_NAME[rec.look].toUpperCase()}<small>Always there in Settings</small></span><button type="button" class="lk-wear" data-look="${rec.look}">Wear it</button></li>`);
  p3VictoryRows(rw);                                       // Phase 3: rung bonus, first-clear key, paint, unlock, ★
  if (!G.wk) rw.push(`<li class="dim"><span>Expeditions cleared</span><b>${fmt(X.clears)}</b></li>`);
  set('vRewards', rw.join(''));
  const wear = document.querySelector('#vRewards .lk-wear');
  if (wear) wear.onclick = () => { if (setTheme(wear.dataset.look)) SFX.buy(); wear.disabled = true; wear.textContent = 'Worn'; save.lookNu = 0; persist(); lookDot(); };
  show('victory');
}
// EXTRACT: bank everything — the results screen (#gameover, reused) reads EXPEDITION COMPLETE, no revive offers
function expExtract() {
  if (G.state !== 'victory') return;
  expVictoryShown = true; clearTimeout(expCelebT);
  G.extracted = true; G.state = 'gameover';
  hide('victory'); hide('hud'); hideToast();
  const gt = $('goTime'); if (gt) gt.textContent = mmss(G.time);
  const gk = $('goKills'); if (gk) gk.textContent = G.kills;
  const gc = $('goCoins'); if (gc) gc.innerHTML = ico('coin', 18) + ' ' + fmt(Math.round(G.runCoins));
  renderReviveButtons();
  expResultsText();
  show('gameover');
}
// CONTINUE INTO ENDLESS: wave 41+, same pure-function scaling, ultimates every 40 waves; ends on death/surrender
function expContinue() {
  if (G.state !== 'victory' || G.wk) return;     // Phase 4 · B: a weekly run ends with its clear
  expVictoryShown = true; clearTimeout(expCelebT);
  hide('victory'); show('hud');
  G.endless = true; G.state = 'play';
  if (G.heldGems) { G.gems = G.gems.concat(G.heldGems); G.heldGems = null; }
  const p = G.player; p.invuln = 2.5; p.hp = p.maxHp;       // a refit between the finale and Endless
  p2OnContinue();                                            // Phase 2: the finale cache opens before wave 41
  advanceWave();
  last = performance.now();
}
function expResultsText() {
  const card = document.querySelector('#gameover .go-card'); if (!card) return;
  const eb = card.querySelector('.eyebrow'), h = card.querySelector('h2');
  const win = !!G.extracted, endless = !win && !!G.endless;
  if (eb) {
    eb.textContent = win ? 'Extraction complete · run report' : endless ? 'Expedition complete · endless run' : 'Hull breach · run report';
    eb.classList.toggle('danger-eyebrow', !win && !endless); eb.classList.toggle('win-eyebrow', win || endless);
  }
  if (h) {
    h.innerHTML = win ? 'EXPEDITION COMPLETE' : endless ? 'ENDLESS<small class="go-sub">Reached wave ' + G.bestWave + '</small>' : 'YOU FELL';
    h.classList.toggle('danger', !win && !endless); h.classList.toggle('win', win || endless);
  }
  const gw = $('goWave'); if (gw) gw.textContent = (win || endless) ? G.bestWave : G.bestWave + ' / ' + EXPEDITION_WAVES;
  if (win) {                                           // nothing to revive after an extraction
    for (const id of ['reviveBtn', 'adReviveBtn']) { const b = $(id); if (b) b.style.display = 'none'; }
    const l = $('reviveLeft'); if (l) l.textContent = '';
  }
  p3ResultsLine();                                     // Phase 3: #goRung
}
function expOutcome() {
  if (G.extracted) return 'extracted';
  if (G.endless) return 'endless';
  return (G.player && G.player.hp <= 0) ? 'fell' : 'surrender';
}
// run end: Endless record + the first-run "death is progress" unlock (1.5)
function expRunEnd() {
  if (G.endless) { save.exp.endlessBest = Math.max(save.exp.endlessBest | 0, G.bestWave | 0); if (G.mp) { const R = mapRec(G.mp.id); R.e = Math.max(R.e | 0, G.bestWave | 0); } }
  if (save.fs && !save.fs.death) {
    save.fs.death = 1; save.fs.dot = 1;
    const might = META_DEFS.find(d => d.key === 'might'), need = might ? metaCost(might) : 30;
    const top = Math.max(0, need - Math.floor(save.coins || 0));
    save.coins = (save.coins || 0) + top;
    setTimeout(() => toast(ico('upgrades', 16) + ' Salvage' + (top ? ' <b>+' + top + '</b> ' + ico('coin', 14) : '')
      + ' · spend it in <b>Upgrades</b>', 3000, true), 2100);
  }
}
function expMenuRefresh() {
  const b = $('metaBadge'); if (b) b.classList.toggle('hidden', !(save.fs && save.fs.dot));
}
function expClearUpgradeDot() { if (save.fs && save.fs.dot) { save.fs.dot = 0; persist(); } expMenuRefresh(); }
function expRecordCards() {
  const X = save.exp || {};
  return [['trophy', 'Expeditions', fmt(X.clears || 0)], ['flag', 'Best Clear', X.bestTime ? mmss(X.bestTime) : '—'], p3RecordCard()];
}
function expLogTag(r) {
  if (!r) return '';
  const p3 = (r.mp && !r.wk ? ' <span class="tag bl-map">' + p3Esc(mapById(r.mp).name).toUpperCase() + '</span>' : '') + p3LogTag(r);   // the map · Phase 3: R3 / mutator / PURE
  if (r.out === 'extracted') return ' <span class="tag bl-clear">CLEARED</span>' + p3;
  if (r.out === 'endless') return ' <span class="tag bl-clear">ENDLESS W' + (r.wave | 0) + '</span>' + p3;
  return p3;
}
(function wireExpedition() {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  on('vExtract', expExtract);
  on('vEndless', expContinue);
})();
function novaPhase1aExports() {
  if (!window.NOVA) return;
  // a frozen victory screen is not simulated (headless bots call NOVA.expeditionContinue / Extract)
  NOVA.step = (dt = 0.016, n = 1) => { for (let i = 0; i < n; i++) { if (G.state === 'victory') break; update(dt); } };
  NOVA.expedition = { WAVES: EXPEDITION_WAVES, CLEAR_BONUS: EXP_CLEAR_BONUS, FIRST_CLEAR, FIRST_BOSS_KEYS };
  NOVA.expeditionExtract = expExtract;
  NOVA.expeditionContinue = expContinue;
  NOVA.expShowVictory = expShowVictory;
  NOVA.expSkipRefund = expSkipRefund;
  NOVA.expNorm = expNorm;
  NOVA.xpForLevel = xpForLevel;
  NOVA.earlyRuns = earlyRuns;
}

// ===== PHASE 3 · A =====
// ================================================================== PHASE 3 · A · SHIP RULES + THREAT LADDER (roadmap 3.1, 3.2, meta toggle of 3.4)
// Spec: docs/phase3-options-over-numbers.md, sections 1, 2, 5, 6 and 7. Builder B's region follows this one and may call
// everything here directly; every call from A into B is typeof-guarded, so this build runs on its own.
// Hooks elsewhere (one line each): SHIPS mods / desc · baseStats + relicsActive (meta toggle) · newPlayer → p3ApplyPlayer ·
// startRun → p3RunStart · p2RunStart / grantCharges / renderCache → p3ChargeStart / p3ChargeCap · rollCards → p3HandSize ·
// renderCards / applyCardEffect → p3StatStep · rerollCoinCost × G.rerollK · rollDamage (Keen Edge) · updateOrbs (Bulwark Core) ·
// director: difficultyScale / dmgScale × G.lp, restatEnemy, spawnEnemy, spawnWave, enemyTypeFor, eliteChance, rollAffix,
// announceWave → p3WaveStart, spawnBoss → p3BossEscorts / p3BossStart, initBossPattern, bossAtkDmg, the volatile fuse,
// spawnBossEvent / bossKeysFor → p3TwinKeys, killEnemy → p3NoteBoss · pickCache / renderCache → p3PodCharges ·
// hurtPlayer → p3NoteHit · rlStart → p3RlStart · rlFinish → p3RunLogFields (run log v3) · expVictory → p3OnClear ·
// expShowVictory / expResultsText / expBannerSuffix / expHudTick / expRecordCards / expLogTag · commitRun (battle log r/m/pu) ·
// renderHangar (rule line) · renderStats / powerRating (Keen Edge, meta toggle, grid).
// G.lp is frozen at run start: every director number is f(wave) × G.lp, so difficulty stays a pure function of the wave.

// ---- 3.1 ship rules (tuning knobs: chargeCap, statStep, orbHpK, critPerCrit, nonCrit, rerollK, plus SHIPS[k].mods). say: the rule in one line, as the screens
// show it (release 4.0); desc and trade: the whole rule, in Settings → Guide
const SHIP_RULES = {
  vanguard:  { id:'quartermaster', name:'Quartermaster', icon:'chest', say:'Every run starts with +1 of each charge.',
               desc:'Launch with +1 of every charge. Charges cap at 7.', trade:'No stat edge.',
               chargeStart:{ banish:1, lock:1, skip:1, reroll:1 }, chargeCap:7 },
  reaper:    { id:'onegunshort', name:'One Gun Short', icon:'sword', say:'Stat cards count double. No fourth weapon slot.',
               desc:'Stat cards count double: twice the effect, two stacks toward the cap. Rail Coil, Reinforce, Nanobots and Revive count once.', trade:'Three weapon slots at most.', slotMax:3,      // release 4.0.2: one fewer than the others at the top. One fewer at the start as well would be two weapons, and the level-ups run dry from level 40 on
               statStep:2, statOnce:['hp', 'regen', 'ampLaser', 'life'] },   // Phase 3 tuning: doubling everything cleared 100% of mid runs
  bastion:   { id:'bulwarkcore', name:'Bulwark Core', icon:'shield', say:'Orbs grow stronger with max HP.',
               desc:'Orbs deal +10% damage per 100 max HP.', trade:'All damage −15%.', orbHpK:0.10 },
  specter:   { id:'keenedge', name:'Keen Edge', icon:'target', say:'Crit chance also raises crit damage.',
               desc:'Each 1% crit chance adds +2% crit damage.', trade:'Non-crit hits −10%.', critPerCrit:2.0, nonCrit:0.90 },
  sovereign: { id:'decree', name:'Decree', icon:'crown', say:'Level-ups show 4 cards. Rerolls are scarce.',
               desc:'Level-ups show 4 cards.', trade:'No base Reroll or Skip (Charge Rack slots still add theirs). Coin rerolls cost double. No fire-rate or XP bonus.',
               handDelta:1, chargeStart:{ skip:-1, reroll:-1 }, rerollK:2 },
};
function p3Rule(ship) { return SHIP_RULES[ship || save.ship] || SHIP_RULES.vanguard; }
function p3RunRule() { return G.rule && G.state !== 'menu' ? G.rule : p3Rule(); }   // the run's rule; the equipped ship's on the menu
function p3RuleLine(ship) { const r = p3Rule(ship); return `${ico(r.icon, 13)} <b>${r.name}</b> · ${r.say}`; }
function p3ChargeCap() { return p3RunRule().chargeCap || CHARGE_CAP; }
function p3ChargeStart() {                       // base 1 + ship rule + Charge Rack (B) + rung offset, clamped to [0, cap]
  const r = p3RunRule(), L = LPk(), cap = p3ChargeCap(), out = {};
  const rack = typeof p3bRackStart === 'function' && !p4Lent() ? (p3bRackStart() || {}) : {};   // Phase 4 · B: no Rack in a weekly run
  for (const k of CHARGE_KEYS)
    out[k] = clamp((CHARGE_START[k] | 0) + ((r.chargeStart || {})[k] | 0) + (rack[k] | 0) + (L.chargeDelta | 0), 0, cap);
  return out;
}
function p3StatStep(p, s) {                      // Reaper: 2 stacks per pick (one for its statOnce cards), never past the card's cap
  const r = p3RunRule(), st = r.statStep || 1;
  if (st <= 1 || (r.statOnce && r.statOnce.includes(s.key))) return 1;
  return Math.max(1, Math.min(st, s.max - ((p.statLvl && p.statLvl[s.key]) | 0)));
}
function p3HandSize() { return clamp(3 + (p3RunRule().handDelta | 0) + (LPk().handDelta | 0), 2, 4); }
function p3ApplyPlayer(p) {                      // newPlayer, just before hp = maxHp
  const L = LPk();
  p.coinMult *= L.coinK * MP().coinK; p.xpMult *= L.xpK;
  p.maxHp *= L.playerHpK; p.damageMult *= L.playerDmgK;
}
// Keen Edge on the Loadout / power rating: effective crit damage (critMult + 2·crit) and the non-crit factor
function p3KeenStats(s, rule) {
  const k = rule && rule.critPerCrit;
  if (k) { s.critMult += k * Math.min(1, s.crit); s.nonCrit = rule.nonCrit || 1; }
  return s;
}

// ---- 3.2 the Threat ladder: one pure function (rung, mutator) → director offsets, frozen per run as G.lp
const LADDER = {                                   // tuning knobs: hpStep first (owner-approved retune 1.14 → 1.12), dmgStep, then composition
  MAX: 10, hpStep: 1.14, dmgStep: 0.09, rateStep: 0.03, coinStep: 0.15, xpStep: 0.03,
  affixFloor: [5, 7, 12, 13, 15],                  // earliest debut per AFFIXES index when shifted
  escortN: 2, escortType: 'brute', escortOff: 150,
  INTRO_R5: { tank:3, dasher:5, shooter:6, splitter:8, bomber:12, healer:14, brute:19 },
  addsFill: 0.55, addsRamp: 1.6,                   // boss waves: adds while the field < 55% of cap (was 35%), rate ×1.6 (k9 ramp 0.5 → 0.8)
  surgeK: 7, surgeChance: 0.25, surgeLook: 10,     // Elite Surge: k = 7 of sectors 2+; 25% elites; affixes debuting by w+10
  bossHpK: 1.25, bossCdK: 0.8, twinHpK: 0.6,
  keyFirstClear: 1, paintRungs: [3, 10],
};
const RUNG_TEXT = [
  'Standard expedition',
  'Threat rises: tougher, harder-hitting, denser',
  'Elite affixes arrive 8 waves early',
  'Two elite heavies escort every sector boss',
  'One fewer starting charge of each type; supply pods drop no Reroll',
  'Specials arrive early; boss waves draw more adds',
  'Elite Surge waves (w18, w28, w38, then every sector)',
  'Level-ups show one card fewer',
  'Sector bosses: +25% HP, attack 25% more often',
  'Elite affixes arrive 16 waves early',
  'Twin finale: two bosses at once at wave 40',
];
const P3_PAINT_NAME = { 3: 'Ember', 10: 'Apex' };   // ladder paints <ship>.r3 / <ship>.r10 (B owns P3_PAINTS, the swatches and the bake)
const P3_PAINT_ICON = 'brush';                      // B adds the icon; until then ico() draws a dot (a swatch)
function ladderParams(rung, mutId) {               // pure: (rung, mutator) → params. Never reads run history.
  const r = Math.max(0, Math.min(LADDER.MAX, rung | 0));
  const L = {
    rung: r, mut: mutId || null,
    hpK: Math.pow(LADDER.hpStep, r), dmgK: 1 + LADDER.dmgStep * r, rateK: 1 + LADDER.rateStep * r,
    coinK: 1 + LADDER.coinStep * r, xpK: 1 + LADDER.xpStep * r,
    affixShift: r >= 9 ? 16 : r >= 2 ? 8 : 0,
    escorts: r >= 3 ? LADDER.escortN : 0,
    chargeDelta: r >= 4 ? -1 : 0, podReroll: r < 4,
    introR5: r >= 5, addsFill: r >= 5 ? LADDER.addsFill : TUNE.bossAddsFill, addsRamp: r >= 5 ? LADDER.addsRamp : 1,
    surge: r >= 6, handDelta: r >= 7 ? -1 : 0,
    bossHpK: r >= 8 ? LADDER.bossHpK : 1, bossCdK: r >= 8 ? LADDER.bossCdK : 1,
    twinFinale: r >= 10,
    // mutator-only keys (B's P3_MUTATORS use them; rungs leave them neutral)
    eliteK: 1, eliteCoinK: 1, coinPerKillK: 1, playerHpK: 1, playerDmgK: 1, uniformDraft: false,
    waveTimeK: 1,                                  // Phase 4 · B: the weekly twist Blitz
    lateStep: 0,                                   // Phase 4 · B: weekly runs: enemies gain this share of HP and damage per wave after wave 20
  };
  return p3MergeParams(L, mutId && typeof p3bMutatorParams === 'function' ? p3bMutatorParams(mutId) : null);
}
function p3MergeParams(L, M) {                     // a mutator's (Phase 4 · B: or a weekly twist's) params into L: *K keys multiply,
  if (M) for (const k in M) {                      // shifts / deltas / escorts add, booleans OR, unknown keys ignored
    if (!(k in L) || k === 'rung' || k === 'mut') continue;
    if (typeof L[k] === 'boolean') L[k] = L[k] || !!M[k];
    else if (k === 'affixShift' || k === 'handDelta' || k === 'chargeDelta' || k === 'escorts') L[k] += +M[k] || 0;
    else if (/K$/.test(k)) L[k] *= +M[k] || 1;
  }
  return L;
}
const LP0 = Object.freeze(ladderParams(0, null));
const P3_FORCE = { rung: null, mut: null };        // debug / bot override (NOVA.p3.setRung(r, true), B's setMutator(id, true))
function LPk() { return G.lp && G.state !== 'menu' ? G.lp : LP0; }   // the params of the run in progress (LP0 on the menu)

// ---- 3.2 director composition (2.3 / 2.4)
function p3AffixDebut(a, L) {
  L = L || LPk(); const sh = L.affixShift | 0; if (!sh) return a.debut;
  let w = Math.max(LADDER.affixFloor[AFFIXES.indexOf(a)] || 5, a.debut - sh);
  while (isBossWave(w) || isBreather(w)) w++;      // never debut on a boss wave or a breather
  return w;
}
function p3IntroWave(type) {
  const M = MP(), R5 = M.introR5 || LADDER.INTRO_R5;
  return LPk().introR5 && R5[type] != null ? R5[type] : M.intro[type][0];
}
function p3IsSurge(w) { return !!LPk().surge && w > BOSS_EVERY && waveInSector(w) === LADDER.surgeK; }   // 18, 28, 38, 48 …
function p3SurgePool(w) { const o = AFFIXES.filter(a => p3AffixDebut(a) <= w + LADDER.surgeLook); return o.length ? o : [AFFIXES[0]]; }
// twin finale (rung 10): a seeded pair, never the same boss twice (Overlord+Warden, Warden+Colossus, Colossus+Overlord, Leech+Warden)
function p3TwinKeys(w, keys) {
  if (w === EXPEDITION_WAVES && !G.endless && LPk().twinFinale && keys.length === 1)
    return [keys[0], (keys[0] + 1 + (((G.runSeed || 0) >> 1) & 1)) % MP().ultras.length];
  return keys;
}
function p3BossEscorts(b) {                       // rung 3: elite Brutes either side of a SECTOR boss (normal enemies, not bosses)
  const n = LPk().escorts | 0, p = G.player;
  if (!n || !b || b.ultra || !p) return 0;
  const a = Math.atan2(b.y - p.y, b.x - p.x), px = -Math.sin(a), py = Math.cos(a);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? -1 : 1, off = LADDER.escortOff * (1 + (i >> 1));
    const e = spawnEnemy(G.wave, MP().ix ? MP().escort : LADDER.escortType);
    e.x = b.x + px * off * side; e.y = b.y + py * off * side; e.inb = 0;
    if (b.arr && !lineOn()) (b.arr.esc || (b.arr.esc = [])).push(e);      // release 4.0.2: at its side until it is in view
  }
  return n;
}
function p3PodCharges() { return LPk().podReroll ? CACHE_SRC.P.charges : {}; }   // rung 4: supply pods drop no Reroll

// ---- run log v3 trackers (7.1): per-sector HP floor, sector-boss fights, surge waves
const P3_BOSS_HITS = { bullet: 1, charge: 1, beam: 1, blast: 1 };   // pattern attacks; contact does not count
function p3RlStart() {                            // end of rlStart
  if (!RL) return;
  RL.minHpS = [1]; RL.boss = {}; RL.surge = 0;
}
function p3WaveStart(w) {                          // announceWave
  const p = G.player; if (!RL || !p) return;
  const m = RL.minHpS || (RL.minHpS = []), s = sectorOf(w);
  if (m[s] == null) m[s] = clamp(p.hp / (p.maxHp || 1), 0, 1);
  if (p3IsSurge(w)) RL.surge = (RL.surge | 0) + 1;
}
function p3BossStart(b) {                         // spawnBoss: opens RL.boss[w]
  if (!RL || !b || !b.bp) return;
  if (!RL.boss) RL.boss = {};
  RL.boss[b.w] = { k: b.bp.key, hit: 0, kill: 0, t: 0, t0: G.time };
}
function p3NoteBoss(e) {                          // killEnemy boss branch: closes it
  if (!RL || !RL.boss || !e || !e.bp) return;
  const r = RL.boss[e.w]; if (r && !r.kill) { r.kill = 1; r.t = Math.round(G.time - r.t0); }
}
function p3NoteHit() {                            // hurtPlayer, right after p.hp -= amount (shield blocks and i-frames are not hits)
  const p = G.player; if (!RL || !p) return;
  const m = RL.minHpS || (RL.minHpS = []), s = sectorOf(G.wave), f = clamp(p.hp / (p.maxHp || 1), 0, 1);
  if (m[s] == null || f < m[s]) m[s] = f;
  const src = RL_HIT.src;
  if (src && src.bp && RL.boss && P3_BOSS_HITS[RL_HIT.k]) { const r = RL.boss[src.w]; if (r) r.hit++; }
}

// ---- ★ PURE (spec 2.7 + review): the ONE eligibility rule. The menu chip, Run Setup, the Loadout, G.pure (HUD, results, battle
// log, run log, the ladder star) all read it. Pure = coin upgrades & relics off (the meta toggle) + a clean loadout (isCleanLoadout:
// ×2 Coins off, no paid boost) + no mutator (mutator runs never advance the ladder, so they cannot earn a star).
// → { on: the toggle asks for a pure run, ok: this run would be pure, why: [what is still needed] }
function p3PureState(mutId) {
  const on = save.useMeta === false, why = [];
  if (!isCleanLoadout()) why.push('×2 Coins off');
  if (mutId) why.push('no mutator');
  return { on, ok: on && !why.length, why };
}
function p3PureNext() { return p3PureState(p3MutAvailable(save.mutSel) ? save.mutSel : null); }   // the next run (menu)
function p3PureWhy(ps) { return 'PURE needs ' + ps.why.join(' · '); }

// ---- run start (startRun, after the G reset and before newPlayer / p2RunStart)
function p3MutAvailable(id) { return !!id && typeof isUnlocked === 'function' && !!isUnlocked('mutator', id); }
function p3RunStart() {
  G.mp = G.wk ? MAPS[0] : mapForRun();             // release 3.0: the map; a weekly run always flies the Frontier
  if (G.mp.ix) G.runSeed = (Math.random() * 84) | 0;   // its three finales and the twin, evenly (the Frontier draws as it always did)
  if (Space.setMap) Space.setMap(mapSky(G.mp));
  const wk = G.wk, ship = p4RunShip();             // Phase 4 · B: a weekly run is Threat 0 with the week's ship, mutator and twist
  G.rung = wk ? 0 : P3_FORCE.rung != null ? clamp(P3_FORCE.rung | 0, 0, LADDER.MAX) : p3SelRung(ship);
  G.mut = wk ? wk.mut : P3_FORCE.mut ? P3_FORCE.mut : (p3MutAvailable(save.mutSel) ? save.mutSel : null);
  G.lp = Object.freeze(wk ? p4WeekParams(wk) : ladderParams(G.rung, G.mut));
  if (wk) G.runSeed = wk.seed % 4;                 // the week's finale
  G.metaOn = !!wk || save.useMeta !== false;       // the weekly's coin tracks are lent, whatever the player's toggle says
  G.pure = !wk && p3PureState(G.mut).ok;           // the one rule (meta off, clean, no mutator)
  G.rule = p3Rule(ship);
  G.keen = G.rule.critPerCrit ? { cm: G.rule.critPerCrit, non: G.rule.nonCrit } : null;
  G.orbHpK = G.rule.orbHpK || 0;
  G.rerollK = G.rule.rerollK || 1;
  G.p3Unl = []; G.p3Rec = null; G.p3Ch0 = null;
  p3HudLast = null;
  if (typeof p3bRunStart === 'function') p3bRunStart();
}

// ---- 2.5 ladder records and rewards
function p3LadderOpen() { return ((save.exp && save.exp.clears) | 0) > 0; }
function p3UnlockedRung(ship) { const c = ((save.ladder || {})[ship] || {}).c || []; let r = 0; while (r < LADDER.MAX && c[r] > 0) r++; return r; }
function p3SelRung(ship) { return Math.min((save.rungSel || {})[ship] | 0, p3UnlockedRung(ship)); }
// 6: idempotent normalization of A's save fields (runs at boot after expNorm / expSkipRefund, before B's p3bNorm)
function p3Norm() {
  const int = (v) => (typeof v === 'number' && isFinite(v) && v > 0) ? Math.floor(v) : 0;
  const arr = (a) => { const o = []; for (let i = 0; i <= LADDER.MAX; i++) o.push(int(Array.isArray(a) ? a[i] : 0)); return o; };
  save.useMeta = save.useMeta !== false;
  const old = (save.ladder && typeof save.ladder === 'object' && !Array.isArray(save.ladder)) ? save.ladder : {}, lad = {};
  for (const k in old) if (!SHIPS[k]) lad[k] = old[k];                   // unknown ships are kept untouched (never lose data)
  for (const k in SHIPS) { const o = old[k] || {}; lad[k] = { c: arr(o.c), p: arr(o.p) }; }
  save.ladder = lad;
  if (save.p3v !== 1) {                            // once: rung-0 history from the expedition records (opens Threat 1)
    const X = (save.exp && save.exp.ship) || {};
    for (const k in SHIPS) { const n = int(X[k] && X[k].clears); if (n > lad[k].c[0]) lad[k].c[0] = n; }
    save.p3v = 1;
  }
  const rs = (save.rungSel && typeof save.rungSel === 'object') ? save.rungSel : {}, sel = {};
  for (const k in SHIPS) sel[k] = Math.min(int(rs[k]), p3UnlockedRung(k));
  save.rungSel = sel;
  save.mutSel = typeof save.mutSel === 'string' && save.mutSel ? save.mutSel : null;
  // B's P3_MUTATORS is still in its TDZ at boot: B's p3bNorm drops an unknown id; p3RunStart re-checks isUnlocked anyway
  try { if (save.mutSel && typeof p3bMutatorParams === 'function' && !p3bMutatorParams(save.mutSel)) save.mutSel = null; } catch (_) {}
  const ps = +save.playSec; save.playSec = isFinite(ps) && ps > 0 ? ps : 0;
}
function p3OnClear() {                             // expVictory, after save.exp is updated
  const ship = save.ship || 'vanguard', r = G.rung | 0;
  const rec = G.p3Rec = { rung: r, mut: G.mut || null, first: false, key: 0, paint: null, paintDue: null, unlocked: null, star: false };
  if (G.mut) return rec;                           // mutator runs never advance the ladder (they still count in save.exp)
  if (!save.ladder || !save.ladder[ship]) p3Norm();
  const L = save.ladder[ship], first = !(L.c[r] > 0);
  L.c[r] = (L.c[r] | 0) + 1;
  if (G.pure) { rec.star = !(L.p[r] > 0); L.p[r] = (L.p[r] | 0) + 1; }
  if (first) {
    rec.first = true;
    if (r >= 1) rec.key = grantCrateKeys(LADDER.keyFirstClear);
    if (LADDER.paintRungs.includes(r)) {
      const id = ship + '.r' + r;
      if (typeof grantUnlock === 'function') { if (grantUnlock('paint', id, 'ladder:' + ship + ':' + r)) { rec.paint = id; G.p3Unl.push('paint:' + id); } }
      else rec.paintDue = id;                      // the entitlement is ladder.c[r] > 0; B's grandfathering grants the paint
    }
    if (r < LADDER.MAX) rec.unlocked = r + 1;
  }
  persist();
  return rec;
}

// ---- results, battle log and records (5.5)
const p3Esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function p3MutInfo(id) {                           // B's p3bMutators() → [{ id, name, coin, unlocked, hint, icon? }]
  if (!id) return null;
  let m = null;
  try { if (typeof p3bMutators === 'function') m = (p3bMutators() || []).find(x => x && x.id === id) || null; } catch (_) {}
  return m || { id, name: String(id), coin: 0, icon: 'skull' };
}
function p3MutName(id) { const m = p3MutInfo(id); return m ? m.name : ''; }
function p3TagsHtml() {                            // #vTags
  return (MP().ix && !G.wk ? ' <span class="tag bl-map">' + MP().name.toUpperCase() + '</span>' : '')
       + (G.rung > 0 ? ' <span class="tag bl-rung">THREAT ' + G.rung + '</span>' : '')
       + (G.mut ? ' <span class="tag bl-mut">' + p3Esc(p3MutName(G.mut)).toUpperCase() + '</span>' : '')
       + (G.pure ? ' <span class="tag bl-pure">★ PURE</span>' : '');
}
function p3VictoryRows(rw) {                       // #vRewards
  if (G.wk) return p4WkRows(rw);                   // Phase 4 · B: score and medals instead of ladder rows
  const rec = G.p3Rec || {}, r = G.rung | 0, shipName = (SHIPS[save.ship] || SHIPS.vanguard).name;
  // one row per coin bonus (the rung's, the mutator's): they multiply into the run's coinK; the % and the × agree
  const bonusRow = (name, k) => { const pct = Math.round((k - 1) * 100);
    if (pct > 0) rw.push(`<li class="dim"><span>${name} bonus <small>coins +${pct}% (included above)</small></span><b>${ico('coin', 14)} ×${(1 + pct / 100).toFixed(2)}</b></li>`); };
  if (r > 0) bonusRow('Threat ' + r, ladderParams(r, null).coinK);
  if (G.mut) bonusRow(p3Esc(p3MutName(G.mut)), (p3bMutatorParams(G.mut) || {}).coinK || 1);
  if (G.mut) { rw.push(`<li class="dim"><span>Mutator run <small>the ladder does not advance</small></span><b>${p3Esc(p3MutName(G.mut))}</b></li>`); return rw; }
  if (rec.first && rec.key) rw.push(`<li class="first"><span>FIRST THREAT ${r} CLEAR</span><b>+${rec.key} ${ico('cratekey', 14)}</b></li>`);
  if (rec.paint || rec.paintDue) rw.push(`<li class="first"><span>Paint unlocked <small>${P3_PAINT_NAME[r] || 'Paint'} (${shipName})</small></span><b>${ico(P3_PAINT_ICON, 14)}</b></li>`);
  if (rec.unlocked) rw.push(`<li><span>Threat ${rec.unlocked} unlocked <small>for the ${shipName}</small></span><b>${ico('threat', 14)} ${rec.unlocked}</b></li>`);
  if (G.pure) rw.push(`<li${rec.star ? ' class="first"' : ''}><span>★ Pure clear <small>${rec.star ? 'a new star on the ladder grid' : 'coin upgrades and relics off'}</small></span><b>★</b></li>`);
  return rw;
}
function p3ResultsLine() {                         // #goRung under the results h2: "THREAT 3 · HORDE · ★ PURE", empty at rung 0
  p4WkResults();                                   // Phase 4 · B: #goWeek, a weekly run's score, medals and Share
  const el = $('goRung'); if (!el) return;
  const parts = G.wk ? ['WEEKLY', 'WEEK ' + G.wk.w, SHIPS[G.wk.ship].name.toUpperCase()] : [];
  if (MP().ix && !G.wk) parts.push(MP().name.toUpperCase());
  if (lineOn()) parts.push((LN.got ? fmt(LN.got) : 'NOTHING') + ' GOT THROUGH');
  if (G.rung > 0) parts.push('THREAT ' + G.rung);
  if (G.mut && !G.wk) parts.push(p3MutName(G.mut).toUpperCase());
  if (G.pure) parts.push('★ PURE');
  el.innerHTML = parts.map(s => '<span>' + p3Esc(s) + '</span>').join(' · ');      // a line may break between two parts only
  el.classList.toggle('hidden', !parts.length);
}
function p3LogTag(r) {                             // battle-log tags through expLogTag
  if (!r) return '';
  if (r.wk) return ' <span class="tag bl-rung">WEEKLY</span>';   // Phase 4 · B
  return ((r.r | 0) > 0 ? ' <span class="tag bl-rung">R' + (r.r | 0) + '</span>' : '')
       + (r.m ? ' <span class="tag bl-mut">' + p3Esc(p3MutName(r.m)).toUpperCase() + '</span>' : '')
       + (r.pu ? ' <span class="tag bl-pure">PURE</span>' : '');
}
function p3RecordCard() {                          // expRecordCards: "Best Threat · 4 Bastion"
  let best = 0, ship = '';
  for (const k in SHIPS) {
    const c = ((save.ladder || {})[k] || {}).c || [];
    for (let r = LADDER.MAX; r > best; r--) if (c[r] > 0) { best = r; ship = SHIPS[k].name; break; }
  }
  return ['threat', 'Best Threat', best ? best + ' <small class="sc-sub">' + ship + '</small>' : '—'];
}

// ---- run log v3 fields (7.1), written by rlFinish
function p3RunLogFields() {
  if (!RL) return {};
  const p = G.player || {}, c0 = G.p3Ch0 || {}, r2 = (x) => Math.round((+x || 0) * 100) / 100, m = RL.minHpS || [], boss = {}, minHpS = [];
  for (const w in (RL.boss || {})) { const b = RL.boss[w]; boss[w] = { k: b.k, hit: b.hit | 0, kill: b.kill | 0, t: b.t | 0 }; }
  for (let i = 0; i < m.length; i++) minHpS.push(m[i] == null ? null : r2(m[i]));
  return {
    rung: G.rung | 0, mut: G.mut || null, meta: G.metaOn === false ? 0 : 1, pure: G.pure ? 1 : 0,
    rule: p3RunRule().id, hand: p3HandSize(), ch0: { b: c0.banish | 0, l: c0.lock | 0, s: c0.skip | 0, r: c0.reroll | 0 },
    minHpS, boss, ultT: G.cleared && RL.finT != null && G.clearTime != null ? Math.round((G.clearTime - RL.finT) * 10) / 10 : undefined,
    crit: r2(p.crit), surge: RL.surge | 0, unl: (G.p3Unl || []).slice(),
  };
}

// ---- choices (menu row, Run Setup sheet, Loadout toggle)
function p3SetRung(r) {
  const ship = save.ship || 'vanguard';
  if (!save.rungSel || typeof save.rungSel !== 'object') save.rungSel = {};
  save.rungSel[ship] = clamp(r | 0, 0, p3UnlockedRung(ship));
  persist(); p3Refresh();
}
function p3SetMutator(id) { save.mutSel = id && p3MutAvailable(id) ? id : null; persist(); p3Refresh(); }
function p3SetMeta(on) { save.useMeta = !!on; persist(); p3Refresh(); if (G.state === 'menu' && p3Vis('stats')) renderStats('base'); }
function cycleRung(dir) { const ship = save.ship || 'vanguard'; p3SetRung(clamp(p3SelRung(ship) + (dir | 0), 0, p3UnlockedRung(ship))); }
const p3Vis = (id) => { const el = $(id); return !!el && !el.classList.contains('hidden'); };
function p3Refresh() { renderMapSelect(); renderRungSelect(); if (p3Vis('runSetup')) renderRunSetup(); }

// ---- 5.1 menu row #rungSelect (above PLAY; shown once the ladder is open)
function renderRungSelect() {
  const wrap = $('rungSelect'); if (!wrap) return;
  const open = p3LadderOpen();
  if (wrap.classList.contains('hidden') === open) heroState.dirty = true;
  wrap.classList.toggle('hidden', !open);
  if (!open) return;
  const ship = save.ship || 'vanguard', name = (SHIPS[ship] || SHIPS.vanguard).name;
  const un = p3UnlockedRung(ship), r = p3SelRung(ship), mut = p3MutAvailable(save.mutSel) ? p3MutInfo(save.mutSel) : null;
  const L = ladderParams(r, mut ? mut.id : null), ps = p3PureNext(), set = (id, v) => { const el = $(id); if (el) el.innerHTML = v; };
  set('rungVal', (r > 0 ? 'Threat <b>' + r + '</b>' : '<b>Standard</b>')
    + (ps.ok ? ' <i class="rs-pure">★ PURE</i>' : ps.on ? ' <i class="rs-pure off" title="' + p3PureWhy(ps) + '">★ PURE</i>' : ''));   // the one rule
  let line;
  if (un === 0) line = 'Clear with ' + name + ' to unlock Threat 1';
  else if (mut) line = p3Esc(mut.name).toUpperCase() + (mut.coin ? ' · +' + Math.round(mut.coin * 100) + '% ' + ico('coin', 11) : '');
  else if (r > 0) line = 'HP ×' + L.hpK.toFixed(2) + ' · +' + Math.round((L.coinK - 1) * 100) + '% ' + ico('coin', 11);
  else line = 'Threat 1' + (un > 1 ? '-' + un : '') + ' unlocked for the ' + name;
  if (ps.on && !ps.ok) line = '<span class="rs-why">' + p3PureWhy(ps) + '</span>';   // why it is not pure ("… no mutator" names the mutator case)
  set('rungSub', line);
  const dn = $('rungDown'), up = $('rungUp');
  if (dn) dn.disabled = r <= 0;
  if (up) up.disabled = r >= un;
  wrap.classList.toggle('locked', un === 0);
}

// ---- 5.2 Run Setup sheet #runSetup (B fills the mutator chips through p3bMutators)
let p3RsPreview = null;                            // the locked mutator chip last tapped: its rules and unlock feat are shown
function renderRunSetup() {
  const ship = save.ship || 'vanguard', sh = SHIPS[ship] || SHIPS.vanguard, set = (id, v) => { const el = $(id); if (el) el.innerHTML = v; };
  set('rsTitle', ico('threat', 20) + ' Run Setup · ' + sh.name);
  const un = p3UnlockedRung(ship), sel = p3SelRung(ship), lad = (save.ladder || {})[ship] || { c: [], p: [] }, open = p3LadderOpen();
  const rows = [];
  for (let r = 0; r <= LADDER.MAX; r++) {
    const L = ladderParams(r, null), locked = r > un, cl = lad.c[r] | 0, st = lad.p[r] | 0;
    const stats = r === 0 ? 'The base expedition'
      : 'HP ×' + L.hpK.toFixed(2) + ' · dmg +' + Math.round((L.dmgK - 1) * 100) + '% · ' + ico('coin', 11) + ' +' + Math.round((L.coinK - 1) * 100) + '%';
    let status = '';
    if (locked) status = `<span class="rs-lock">${ico('lock', 12)} ${!open ? 'Clear W40' : 'Clear ' + (r === 1 ? 'Standard' : r - 1)}</span>`;
    else {
      if (cl) status += `<span class="rs-ok">✓ ${cl}</span>`;
      if (st) status += '<span class="rs-star">★</span>';
      if (!cl && r >= 1) status += `<span class="rs-key" title="+1 Crate Key on the first clear">${ico('cratekey', 14)}</span>`;
    }
    if (LADDER.paintRungs.includes(r) && !cl) status += `<span class="rs-paint" title="${P3_PAINT_NAME[r]} paint on the first clear">${ico(P3_PAINT_ICON, 13)}</span>`;
    rows.push(`<button type="button" class="rs-row${r === sel ? ' sel' : ''}${locked ? ' locked' : ''}" data-r="${r}"><span class="rs-radio"></span>`
      + `<span class="rs-n">${r}</span><span class="rs-txt"><b>${r === 0 ? 'Standard' : RUNG_TEXT[r]}</b><small>${stats}</small></span><span class="rs-st">${status}</span></button>`);
  }
  set('rsRungs', rows.join(''));
  const muts = typeof p3bMutators === 'function' ? (p3bMutators() || []) : [];
  const cur = p3MutAvailable(save.mutSel) ? save.mutSel : null;
  const prev = p3RsPreview && muts.find(m => m.id === p3RsPreview && !m.unlocked) || null;   // a tapped locked chip, shown until the next pick
  set('rsMuts', !muts.length ? '<p class="rs-note">Mutators unlock on the Board.</p>'
    : [{ id: '', name: 'None', unlocked: true }].concat(muts).map(m => {
        const on = (m.id || null) === cur, lk = !m.unlocked;
        return `<button type="button" class="rs-chip${on ? ' sel' : ''}${lk ? ' locked' : ''}${prev && prev.id === m.id ? ' peek' : ''}" data-mut="${p3Esc(m.id || '')}">`
          + (lk ? ico('lock', 12) + ' ' + p3Esc(m.name) + (m.hint ? ' · ' + p3Esc(m.hint) : '') : p3Esc(m.name) + (m.coin ? ' +' + Math.round(m.coin * 100) + '%' : '')) + '</button>';
      }).join(''));
  // the selected (or a tapped locked) mutator's rules, under the chips
  const dm = prev || (cur && muts.find(m => m.id === cur)) || null, coinTxt = (m) => m.coin ? ' <span class="rs-coin">+' + Math.round(m.coin * 100) + '% ' + ico('coin', 11) + '</span>' : '';
  set('rsMutDesc', !dm ? '' : (prev ? ico('lock', 11) + ' ' : '') + '<b>' + p3Esc(dm.name) + '</b> · ' + p3Esc(dm.desc) + coinTxt(dm) + (prev ? '<br><i>Unlock: ' + dm.need + '</i>' : '<br><i>The Threat ladder stands still.</i>'));
  const mt = $('rsMeta'); if (mt) mt.checked = save.useMeta !== false;
  const ps = p3PureNext();                         // the one rule, for the next run
  set('rsPureNote', ps.ok ? '<b class="ok">★ This run is PURE</b> · a clear adds a star at Threat ' + sel
    : ps.on ? '<span class="rs-why">' + p3PureWhy(ps) + '</span>' : '');
}

// ---- 5.3 HUD #rungTag (inside the wave chip): the Threat sign and its level + mutator icon + ★; hidden at rung 0 with no mutator
let p3HudLast = null;
function p3HudTick() {                             // expHudTick (every HUD update; cached)
  const r = G.rung | 0, key = r + '|' + (G.mut || '') + '|' + (G.pure ? 1 : 0) + '|' + (G.wk ? G.wk.id : '');
  if (key === p3HudLast) return;
  p3HudLast = key;
  const el = $('rungTag'); if (!el) return;
  const on = r > 0 || !!G.mut || !!G.wk;
  el.classList.toggle('hidden', !on);
  if (!on) return;
  const mi = G.mut ? p3MutInfo(G.mut) : null;
  el.innerHTML = (G.wk ? 'WK' : r > 0 ? ico('threat', 12) + r : '') + (mi ? ico(mi.icon || 'skull', 12) : '') + (G.wk ? ico(P4W_TWISTS[G.wk.twist].icon, 12) : '') + (G.pure ? '<i>★</i>' : '');
}

// ---- 5.6 Loadout: rule line, meta toggle state, the 5×10 ladder grid
const P3_SHIP_ABBR = { vanguard: 'VG', reaper: 'RP', bastion: 'BS', specter: 'SP', sovereign: 'SV' };
function renderLadderGrid() {
  const g = $('ladderGrid'); if (!g) return;
  let cleared = 0, stars = 0, total = 0;
  const head = '<div class="lg-row lg-cols"><span class="lg-ship"></span>' + RUNG_TEXT.slice(1).map((_, i) => `<span class="lg-n">${i + 1}</span>`).join('') + '</div>';
  const rows = [head];
  for (const k in SHIPS) {
    total += LADDER.MAX;
    const L = (save.ladder || {})[k] || { c: [], p: [] }, ab = P3_SHIP_ABBR[k] || k.slice(0, 2).toUpperCase();
    for (let r = 1; r <= LADDER.MAX; r++) { if (L.c[r] > 0) cleared++; if (L.p[r] > 0) stars++; }
    const lbl = `<span class="lg-ship${k === save.ship ? ' cur' : ''}" title="${SHIPS[k].name}">${ab}</span>`;
    if (!save.ships.includes(k)) { rows.push(`<div class="lg-row">${lbl}<span class="lg-locked">${ico('lock', 12)} ${SHIPS[k].name} not owned</span></div>`); continue; }
    const un = p3UnlockedRung(k);
    let cells = '';
    for (let r = 1; r <= LADDER.MAX; r++) {
      const cl = L.c[r] > 0, st = L.p[r] > 0, op = !cl && r <= un;
      const sel = p3LgSel && p3LgSel.ship === k && p3LgSel.r === r;
      cells += `<span class="lg-cell ${cl ? 'clear' : op ? 'open' : 'locked'}${st ? ' star' : ''}${!cl && LADDER.paintRungs.includes(r) ? ' paint' : ''}${sel ? ' sel' : ''}" data-ship="${k}" data-r="${r}" title="Threat ${r}"></span>`;
    }
    rows.push(`<div class="lg-row">${lbl}${cells}</div>`);
  }
  const cap = p3LgSel && save.ships.includes(p3LgSel.ship) ? p3CellText(p3LgSel.ship, p3LgSel.r) : 'Tap a level';
  g.innerHTML = rows.join('')
    + `<p class="lg-cap" id="ladderCap" aria-live="polite">${cap}</p>`   // the tapped cell's detail (a toast would cover the grid)
    + `<p class="lg-legend"><span><i class="lg-cell clear"></i> cleared</span><span><i class="lg-cell open"></i> unlocked</span><span><i class="lg-cell locked"></i> locked</span>`
    + `<span>★ pure clear</span><span><i class="lg-cell paint locked"></i> paint</span><span><i class="lg-dot"></i> first-clear key</span></p>`;
  const hd = $('ladderHead');
  if (hd) hd.innerHTML = ico('threat', 15) + ' Threat Ladder <span class="lg-count">' + cleared + '/' + total + ' cleared' + (stars ? ' · ★ ' + stars : '') + '</span>';
}
let p3LgSel = null;                                // the tapped ladder cell { ship, r }: its detail sits in the caption under the grid
function p3CellText(ship, r) {
  const L = (save.ladder || {})[ship] || { c: [], p: [] }, cl = L.c[r] | 0, un = p3UnlockedRung(ship), nm = (SHIPS[ship] || {}).name || ship;
  const rew = [cl ? 'cleared ×' + cl + (L.p[r] > 0 ? ' · ★ pure' : '') : r <= un ? 'first clear: +1 ' + ico('cratekey', 13) : 'locked · clear ' + (r === 1 ? 'Standard' : 'Threat ' + (r - 1)) + ' first'];
  if (LADDER.paintRungs.includes(r)) rew.push(P3_PAINT_NAME[r] + ' paint');
  return ico('threat', 14) + ' <b>' + nm + ' · Threat ' + r + '</b> · ' + RUNG_TEXT[r] + '<br><small>' + rew.join(' · ') + '</small>';
}
function p3CellTap(ship, r) { p3LgSel = { ship: ship, r: r }; renderLadderGrid(); }
function p3StatsExtras(live) {                     // renderStats: rule line, pure note, toggles, grid
  const list = $('compList'), rule = live && G.rule ? G.rule : p3Rule(save.ship);
  const ps = p3PureNext();                         // the one rule (meta off, clean, W1, no mutator)
  if (list) list.insertAdjacentHTML('afterbegin', `<p class="ship-rule comp-rule">${ico(rule.icon, 13)} <b>${rule.name}</b> · ${rule.say}</p>`
    + (!live && ps.on ? `<div class="comp-row c-pure${ps.ok ? '' : ' off'}"><span class="ic">★</span><span class="nm">Coin upgrades, ultimates &amp; relics off`
       + (ps.ok ? ': a pure run' : ` · <span class="rs-why">${p3PureWhy(ps)}</span>`) + `</span><span class="tag">PURE</span></div>` : ''));
  const mt = $('metaToggle'), rt = $('relicToggle'), ct = $('coinDoublerToggle'), st = $('slotsToggle'), off = save.useMeta === false, open = p3LadderOpen();
  const rowOf = (el) => el && el.closest ? el.closest('label') : null;
  const dis = (el, d) => { if (!el) return; el.disabled = d; const row = rowOf(el); if (row) row.classList.toggle('disabled', d); };
  // every toggle here is read at run start: mid-run (Pause → Loadout) they are locked, with a note, until the run ends
  if (mt) { mt.checked = !off; dis(mt, !!live); const row = rowOf(mt); if (row) row.hidden = !open && !off; }   // no ladder yet → no PURE toggle (kept while off, so it can be undone)
  dis(rt, off || !!live); dis(st, off || !!live); dis(ct, !!live); applyCleanRuleText();
  const note = $('loadoutLiveNote'); if (note) note.hidden = !live;
  // the Threat Ladder grid appears with the menu's rung row (the first expedition clear)
  const hd = $('ladderHead'), gr = $('ladderGrid'); if (hd) hd.classList.toggle('hidden', !open); if (gr) gr.classList.toggle('hidden', !open);
  if (open) renderLadderGrid();
  if (typeof p35LoadoutAbilities === 'function') p35LoadoutAbilities(live);   // Phase 3.5 · A9: the Abilities tiles (#abilSlots)
}

// ---- wiring (null-safe) + boot normalization
(function p3Wire() {
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  on('rungDown', 'click', () => cycleRung(-1));
  on('rungUp', 'click', () => cycleRung(1));
  on('rungSetupBtn', 'click', () => { p3RsPreview = null; renderRunSetup(); show('runSetup'); });
  on('rsRungs', 'click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-r]') : null; if (!b) return;
    const r = +b.dataset.r, ship = save.ship || 'vanguard';
    if (r > p3UnlockedRung(ship)) { toast(ico('lock', 14) + ' Clear ' + (r === 1 ? 'the expedition' : 'Threat ' + (r - 1)) + ' with the ' + (SHIPS[ship] || SHIPS.vanguard).name + ' first', 1700); return; }
    p3SetRung(r); SFX.buy();
  });
  on('rsMuts', 'click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-mut]') : null; if (!b) return;
    const id = b.dataset.mut || null;
    if (id && !p3MutAvailable(id)) {               // locked: show its rules under the chips and what unlocks it
      const m = p3MutInfo(id) || {};
      p3RsPreview = id; renderRunSetup();
      toast(ico('lock', 14) + ' <b>' + p3Esc(m.name || id) + '</b> · unlock: ' + (m.need || 'a Board feat'), 2600); return;
    }
    p3RsPreview = null; p3SetMutator(id); SFX.buy();
  });
  on('rsMeta', 'change', (e) => p3SetMeta(e.target.checked));
  on('metaToggle', 'change', (e) => p3SetMeta(e.target.checked));
  on('ladderGrid', 'click', (e) => { const c = e.target && e.target.closest ? e.target.closest('[data-r]') : null; if (c) p3CellTap(c.dataset.ship, +c.dataset.r); });
})();
p3Norm();
persist();
function novaPhase3AExports() {
  if (!window.NOVA) return;
  NOVA.p3 = {
    SHIP_RULES, LADDER, RUNG_TEXT, ladderParams, lp: () => LPk(),
    hpScale: (w, rung, mut) => hpMult(w) * ladderParams(rung, mut).hpK, dmgScale: (w, rung, mut) => dmgMult(w) * ladderParams(rung, mut).dmgK,
    affixDebut: (i, rung, mut) => p3AffixDebut(AFFIXES[i], ladderParams(rung, mut)), introWave: p3IntroWave, isSurge: p3IsSurge,
    unlockedRung: p3UnlockedRung, ladder: () => JSON.parse(JSON.stringify(save.ladder)),
    setRung: (r, force) => { if (force) P3_FORCE.rung = r == null ? null : r; else p3SetRung(r); },   // force: bot / tests, bypasses the unlock check
    setMeta: p3SetMeta, handSize: p3HandSize, chargeStart: p3ChargeStart, chargeCap: p3ChargeCap,
    state: () => ({ rung: G.rung, mut: G.mut, pure: !!G.pure, rule: G.rule && G.rule.id, hand: p3HandSize(), surge: p3IsSurge(G.wave) }),
    // test / tool extras
    P3_FORCE, norm: p3Norm, selRung: p3SelRung, setMutator: p3SetMutator, surgePool: p3SurgePool, twinKeys: p3TwinKeys,
    runLogFields: p3RunLogFields, renderRunSetup, renderLadderGrid, renderRungSelect,
  };
}
// ===== end PHASE 3 · A =====

// ===== PHASE 3 · B =====
// ================================================================== PHASE 3 · B · QUEST BOARD, GATING, CONTENT, COIN-SHOP OPTIONS (roadmap 3.3, 3.4)
// Spec: docs/phase3-options-over-numbers.md, sections 3, 4, 5.7-5.9, 6 and 7. Runs after A's region and calls A directly.
// Hooks elsewhere (one line each): rollCache / cardPool (gating) · moduleCard (Twin Core's trade is a function) ·
// killEnemy → p3bOnKill (+ Insight Rush gold line) · dealDamage → p3bOnDamage · update → p3bUpdate · updateWeapons cooldown +
// movement (Haste Field) · uniqueFire → p3bVariantFire · updateHazards (white hole, module damage source) · newPlayer /
// drawMenuHero / renderHangar → p3bShipSprite + paint rows · claimableCount / updateTabBadges / switchGoalTab / renderGoals →
// Board · renderEvoCodex (x/20, locks) · renderMeta → respec + Charge Rack · renderWeaponCodex → renderSpecialWeapons ·
// claimQuest / ship purchase → p3bLog · runLogJson (unlock export) · finalizeRun (Board toast).
// Sell breadth, not power: everything bought here costs COINS only and is an option (a slot, a behaviour, a colour).

// ---- 3.1 gating API
const P3_KINDS = ['module', 'card', 'mutator', 'paint', 'variant', 'rack', 'look'];       // stored in save.unlocks[kind]
const P2_MODULE_KEYS = ['salvage','plating','tractor','lens','dampers','capacitor','glass','feed','lattice','optics','adrenal','bounty',
                        'twincore','resonance','phoenix','chain'];                  // the 16 Phase 2 modules (grandfathered set)
const P3_STARTER = { module: ['salvage','plating','tractor','lens','dampers','capacitor','glass','feed','lattice','twincore','phoenix'] };
function isUnlocked(kind, id) {
  if (kind === 'fork') return true;                                                  // all 6 Phase 2 forks are starter
  if (kind === 'weapon') return save.unlockedWeapons.includes(id);                   // ultimates: the 7 quest chains, unchanged
  if (kind === 'ship') return save.ships.includes(id);
  if (kind === 'card') { const s = STAT_UPS.find(x => x.key === id); if (s && !s.gated) return true; }   // every non-gated stat card is starter
  if (kind === 'module' && P3_STARTER.module.includes(id)) return true;
  if (kind === 'paint' && /\.base$/.test(id)) return true;
  const L = save.unlocks && save.unlocks[kind]; return Array.isArray(L) && L.includes(id);
}
function grantUnlock(kind, id, src) {              // true = newly granted; false = already owned (a Board claim then pays +1 Crate Key)
  if (isUnlocked(kind, id) || !P3_KINDS.includes(kind)) return false;
  if (!save.unlocks || typeof save.unlocks !== 'object') save.unlocks = {};
  (save.unlocks[kind] = Array.isArray(save.unlocks[kind]) ? save.unlocks[kind] : []).push(id);
  p3bLog(kind, id, src); persist(); return true;
}
function p3bLog(kind, id, src) {                   // every unlock, including ships / abilities bought or earned elsewhere
  if (!Array.isArray(save.unlockLog)) save.unlockLog = [];
  save.unlockLog.push([Math.round(+save.playSec || 0), kind, id, src || '']);
  if (save.unlockLog.length > 400) save.unlockLog.splice(0, save.unlockLog.length - 400);
  if (typeof p4Track === 'function') p4Track('unlock', { kind, id, why: src || '' });   // Phase 4 · A (4.2.2)
}

// ---- 3.4 new modules (9 are locked behind the Board)
const P3_NEW_MODULES = {
  scrapper:  { rar:'common', icon:'nut',       title:'Scrap Converter', tags:['CHARGE'],         desc:'+1 Reroll for every 120 kills (up to +4 this run)', apply:p=>{} },
  leech:     { rar:'rare',   icon:'heartplus', title:'Nanite Leech',    tags:['GUARD'],          desc:'Heal 1% of the damage you deal, up to 3 HP/s', trade:'HP regen ×0.5',
               apply:p=>{ p.regen *= 0.5; G.p3Leech = true; G.p3LeechBank = 3; } },
  hardpoint: { rar:'epic',   icon:'gun',       title:'Spare Hardpoint', tags:['SYNERGY','RISK'], desc:'+1 weapon slot this run', trade:'Damage ×0.88',      // never more than four; only with a pool weapon left to fill it
               req:p=>p.slotCap < P35B_CAP_MAX && p.weapons.length >= p.slotCap - 1 && p35bPoolLeft(p) > 0, apply:p=>{ p.slotCap++; p.damageMult *= 0.88; } },
  gravwell:  { rar:'epic',   icon:'blackhole', title:'Gravity Well',    tags:['AREA'],           desc:'Every 7 s a small singularity opens on the densest swarm', apply:p=>{ G.p3GwT = 0; } },
};
for (const k in P3_NEW_MODULES) { if (!MODULES[k]) MODULES[k] = Object.assign({ key: k }, P3_NEW_MODULES[k]); if (!MODULE_KEYS.includes(k)) MODULE_KEYS.push(k); }

// ---- 3.4 trade-off cards (STAT_UPS-shaped, gated: they join the pool once unlocked on the Board)
const P3_CARDS = [
  { key:'overdrive', icon:'fire',  title:'Overdrive',    desc:'+20% fire rate; max HP ×0.90', k:'fire', txt:p=>`+${kPct(0.20*gk(p,'fire'))} fire rate; max HP ×0.90`, apply:p=>{ p.fireRateMult += 0.20*gk(p,'fire'); mulHp(p, 0.90); },      max:4, weight:2, tags:['TEMPO','RISK'], gated:true },
  { key:'heavy',     icon:'sword', title:'Heavy Rounds', desc:'+30% damage; move speed ×0.90', k:'dmg', txt:p=>`+${kPct(0.30*gk(p,'dmg'))} damage; move speed ×0.90`, apply:p=>{ p.damageMult += 0.30*gk(p,'dmg'); p.moveSpeed *= 0.90; },  max:3, weight:2, tags:['POWER','RISK'], gated:true },
  { key:'salvager',  icon:'coins', title:'Salvager',     desc:'Coins ×1.15 this run; damage ×0.94',  apply:p=>{ p.coinMult *= 1.15; p.damageMult *= 0.94; },  max:4, weight:2, tags:['LOOT','RISK'],  gated:true },
];
for (const d of P3_CARDS) if (!STAT_UPS.some(s => s.key === d.key)) STAT_UPS.push(d);

// ---- 3.4 mutators: opt-in, one at a time, any unlocked rung; never advance the ladder (A: p3OnClear). Harder ones pay +10%.
const P3_MUTATORS = {   // params use only ladderParams keys (2.2); coin → coinK = 1 + coin. desc: Run Setup; short: Board reward chip
  horde:     { name:'Horde',      icon:'skull',   coin:0.10, desc:'60% more enemies, each with 20% less HP and 38% fewer coins and XP.', short:'60% more enemies, 20% less HP each',
               params:{ rateK:1.6, hpK:0.8, coinPerKillK:0.625, xpK:0.625 } },     // review retune: xpK (1.6x kills no longer mean 1.6x XP), hpK 0.72 → 0.8
  glass:     { name:'Glass Hull', icon:'shard',   coin:0.10, desc:'Max HP −50%, damage +25%.',                                       short:'Max HP −50%, damage +25%',
               params:{ playerHpK:0.5, playerDmgK:1.25 } },
  elitehunt: { name:'Elite Hunt', icon:'medal',   coin:0.10, desc:'Elite affixes arrive 14 waves early and twice as often. Elites drop a single coin.', short:'Elites 14 waves early, twice as often',
               params:{ affixShift:14, eliteK:2, eliteCoinK:1/3 } },
  biggame:   { name:'Big Game',   icon:'boss',    coin:0.10, desc:'40% fewer enemies with +70% HP and +25% damage. Each kill pays 60% more coins and XP.', short:'40% fewer, tougher enemies; richer kills',
               params:{ rateK:0.6, hpK:1.7, dmgK:1.25, coinPerKillK:1.6, xpK:1.6 } },
  wilddraft: { name:'Wild Draft', icon:'refresh', coin:0,    desc:'Level-ups show one extra card (max 4), drawn without weights.', short:'+1 card per level-up, unweighted',
               params:{ uniformDraft:true, handDelta:1 } },
};
function p3bMutatorParams(id) { const m = P3_MUTATORS[id]; return m ? Object.assign({}, m.params, { coinK: 1 + (m.coin || 0) }) : null; }
function p3bMutators() {   // A's Run Setup chips + HUD tag: [{ id, name, icon, coin, desc, short, unlocked, hint, need }]
  return Object.keys(P3_MUTATORS).map(id => {
    const m = P3_MUTATORS[id], f = p3bFeatFor('mutator', id), T = f ? BOARD_TIERS.find(x => x.t === f.t) : null;
    return { id, name: m.name, icon: m.icon, coin: m.coin, desc: m.desc, short: m.short || m.desc, unlocked: isUnlocked('mutator', id),
             hint: f ? 'Board: ' + f.name : 'Board',
             need: f ? 'Board feat <b>' + f.name + '</b>' + (T ? ' (' + T.name + ' tier)' : '') + ': ' + f.cond : 'a Board feat' };   // what unlocks it
  });
}

// ---- 3.4 paints: 4 shared colourways per ship (spec 11.5), each swaps the ship's accent colour in its baked sprite
const P3_BASE_ACC = { vanguard:'#5fe3ff', reaper:'#ff3b5c', bastion:'#ffb03a', specter:'#3dffa8', sovereign:'#ffd36b' };
const P3_PAINT_SLOTS = {
  board: { name:'Arctic', hex:{ vanguard:'#eafcff', reaper:'#bff6ff', bastion:'#bff6ff', specter:'#bff6ff', sovereign:'#bff6ff' } },
  shop:  { name:'Gilded', hex:{ vanguard:'#ffd36a', reaper:'#ffd36a', bastion:'#fff1a8', specter:'#ffd36a', sovereign:'#b98bff' } },
  r3:    { name:'Ember',  hex:{ vanguard:'#ff7a3d', reaper:'#ffa63d', bastion:'#ff5a3d', specter:'#ff7a3d', sovereign:'#ff7a3d' } },
  r10:   { name:'Apex',   hex:{ vanguard:'#ff4dd2', reaper:'#b98bff', bastion:'#ff4dd2', specter:'#ff4dd2', sovereign:'#ff4dd2' } },
  log:   { name:'Logbook', hex:{ vanguard:'#c6ff4a', reaper:'#c6ff4a', bastion:'#c6ff4a', specter:'#c6ff4a', sovereign:'#c6ff4a' } },   // Phase 4 · B: Flight Log, mark 24
};
const PAINT_PRICE = 50000;                          // Phase 3 tuning (9.4 pacing): 3,000 → 50,000 (cosmetic: after the variants)
const P3_PAINTS = {};                               // '<ship>.<slot>' → { id, ship, slot, name, hex }
for (const ship in SHIPS) {
  P3_PAINTS[ship + '.base'] = { id: ship + '.base', ship, slot: 'base', name: 'Base', hex: P3_BASE_ACC[ship] || '#5fe3ff' };
  for (const sl in P3_PAINT_SLOTS) {
    const S = P3_PAINT_SLOTS[sl], id = ship + '.' + sl;
    P3_PAINTS[id] = { id, ship, slot: sl, name: sl === 'shop' && ship === 'sovereign' ? 'Regal' : S.name, hex: S.hex[ship] || '#ffffff' };
  }
}
const P3_PAINT_ORDER = ['base', 'board', 'shop', 'r3', 'r10', 'log'];
function p3bShipSprite(ship, paintId) {            // the sprite key of a ship in its equipped (or the given) paint; base when none
  ship = SHIPS[ship] ? ship : 'vanguard';
  const base = SHIPS[ship].sprite, id = paintId || (save.paintSel || {})[ship], P = id ? P3_PAINTS[id] : null;
  const plain = !P || P.slot === 'base' || P.ship !== ship || !isUnlocked('paint', id), noz = P4C.trail && P4C.trail[0];   // Phase 4 · B: a Flight Log trail lights the nozzles too
  if (plain && !noz || typeof Sprites === 'undefined' || !Sprites.paintKey) return base;
  try { return Sprites.paintKey(base, (plain ? 'base' : id) + (noz || ''), plain ? null : P.hex, noz) || base; } catch (_) { return base; }
}
function p3bPaintName(id) { const P = P3_PAINTS[id]; return P ? (SHIPS[P.ship] || {}).name + ' · ' + P.name : id; }
function setPaint(id) {
  const P = P3_PAINTS[id]; if (!P || !isUnlocked('paint', id)) return false;
  if (!save.paintSel || typeof save.paintSel !== 'object') save.paintSel = {};
  const old = save.paintSel[P.ship];
  save.paintSel[P.ship] = id; persist();
  if (old && old !== id && typeof Sprites !== 'undefined' && Sprites.release) { const ok = p3bShipSprite(P.ship, old); if (ok.indexOf('@') > 0) Sprites.release(ok); }
  if (typeof heroState !== 'undefined') heroState.dirty = true;
  return true;
}
function buyPaint(id) {                             // the shop paint (Gilded / Regal): coins only, the ship must be owned
  const P = P3_PAINTS[id]; if (!P || P.slot !== 'shop') return false;
  if (isUnlocked('paint', id)) return setPaint(id);
  if (!save.ships.includes(P.ship)) { toast(ico('lock', 14) + ' Own the ' + SHIPS[P.ship].name + ' first', 1500); return false; }
  if (save.coins < PAINT_PRICE) { toast('Not enough ' + ico('coin', 13)); return false; }
  save.coins -= PAINT_PRICE; grantUnlock('paint', id, 'shop'); setPaint(id); refreshWallet(); SFX.legend();
  toast(ico('brush', 15) + ' <b>' + p3bPaintName(id) + '</b> paint applied', 1700);
  return true;
}

// ---- 4.3 special-weapon variants: one sidegrade per ultimate for 40,000 coins, switching is free (applies from the next run)
const VARIANT_PRICE = 40000;                        // Phase 3 tuning (9.4 pacing): 5,000 → 40,000
const P3_VARIANTS = {
  tempest:     { id:'forked',     icon:'forkedbolt', short:'Forked',     name:'Forked Tempest',       desc:'Fewer chains (2 + level) at ×1.9 damage; the first bolt seeks the toughest enemy in range.' },
  meteor:      { id:'shower',     icon:'meteors', short:'Shower',     name:'Meteor Shower',        desc:'Three smaller meteors on the three densest packs, 0.15 s apart (radius ×0.6, damage ×0.45 each).' },
  singularity: { id:'whitehole',  icon:'whitehole', short:'White Hole', name:'White Hole',           desc:'The hazard pushes enemies away; damage over time ×1.3, no implosion.' },
  cryo:        { id:'permafrost', icon:'icecage', short:'Permafrost', name:'Permafrost',           desc:'Radius ×0.65; freezes 1.75× longer for ×1.5 damage. Bosses resist: 30% of the freeze, then 2 s immune.' },
  chrono:      { id:'haste',      icon:'haste', short:'Haste',      name:'Haste Field',          desc:'Instead of slowing enemies, you get fire rate ×1.35 and move speed ×1.2 for 2.5 s + 0.5 s per level.' },
  annihilate:  { id:'focus',      icon:'focusfire', short:'Focus',      name:'Focused Annihilation', desc:'Hits only the 12 toughest enemies on screen for ×3 damage; cooldown ×0.85.' },
  goldrush:    { id:'insight',    icon:'insight', short:'Insight',    name:'Insight Rush',         desc:'During the rush each kill drops an extra XP shard worth the victim\'s XP instead of bonus gold.' },
};
function buyVariant(k) {
  const V = P3_VARIANTS[k]; if (!V) return false;
  if (isUnlocked('variant', k)) return setVariant(k, 1);
  if (!save.unlockedWeapons.includes(k)) { toast(ico('lock', 14) + ' Unlock ' + WEAPONS[k].name + ' first', 1500); return false; }
  if (save.coins < VARIANT_PRICE) { toast('Not enough ' + ico('coin', 13)); return false; }
  save.coins -= VARIANT_PRICE; grantUnlock('variant', k, 'shop'); save.varSel[k] = 1; persist(); refreshWallet(); SFX.legend();
  toast(ico(V.icon, 15) + ' <b>' + V.name + '</b> unlocked · active from your next run', 1900);
  p3bShopRefresh(); return true;
}
function setVariant(k, on) {
  if (!P3_VARIANTS[k] || (on && !isUnlocked('variant', k))) return false;
  if (!save.varSel || typeof save.varSel !== 'object') save.varSel = {};
  save.varSel[k] = on ? 1 : 0; persist(); p3bShopRefresh(); return true;
}
function p3bChain(p, first, chains, dmg) {         // Forked Tempest: the first jump is given, then nearest-next like chainLightning
  let from = { x: p.x, y: p.y }, cur = first; const hit = new Set();
  for (let i = 0; i < chains && cur; i++) {
    hit.add(cur);
    G.beams.push({ x1: from.x, y1: from.y, x2: cur.x, y2: cur.y, life: 0.2, color: '#9ad7ff', k: 'tempestV', arc: 1 });
    const r = rollDamage(dmg); dealDamage(cur, r.dmg, 0, 0, r.crit);
    from = { x: cur.x, y: cur.y }; let nb = null, bd = 520 * 520;
    for (const e of G.enemies) { if (e.dead || hit.has(e)) continue; const d = dist2(from.x, from.y, e.x, e.y); if (d < bd) { bd = d; nb = e; } }
    cur = nb;
  }
}
function p3bDensest(n, R) {                        // up to n cluster centres, greedy and non-overlapping (Meteor Shower)
  const out = [], arr = G.enemies.filter(e => !e.dead), R2 = R * R;
  for (let k = 0; k < n; k++) {
    let best = null, bc = 0;
    for (const e of arr) {
      if (out.some(o => dist2(o.x, o.y, e.x, e.y) < R2)) continue;
      let c = 0; for (const o of arr) if (dist2(e.x, e.y, o.x, o.y) < R2) c++;
      if (c > bc) { bc = c; best = e; }
    }
    if (!best) break;
    out.push({ x: best.x, y: best.y });
  }
  return out;
}
function p3bVariantFire(w, def, p) {               // uniqueFire hook: true = the variant handled this shot
  const lvl = w.level, dm = p.damageMult;
  switch (w.key) {
    case 'tempest': {
      let first = null, hp = -1;
      for (const e of G.enemies) if (!e.dead && e.hp > hp && dist2(p.x, p.y, e.x, e.y) < 520 * 520) { hp = e.hp; first = e; }
      if (!first) { w._cd = 0.3; return true; }
      Arms.cast('tempestV', p.x, p.y, 0, first); p3bChain(p, first, 2 + lvl, (40 + lvl * 18) * dm * 1.9); SFX.legend(); return true;
    }
    case 'meteor': {
      const pts = p3bDensest(3, 150);
      if (!pts.length) { const t = nearestEnemy(p.x, p.y); if (!t) { w._cd = 0.3; return true; } pts.push({ x: t.x, y: t.y }); }
      pts.forEach((t, i) => G.hazards.push({ type:'meteor', x:t.x, y:t.y, life:0.85 + 0.15 * i, t:-0.15 * i, radius:(150 + lvl * 22) * 0.6,
                                            dmg:(120 + lvl * 45) * dm * 0.45, done:false, dsrc:'meteor', k:'meteorV' }));
      SFX.boss(); return true;
    }
    case 'singularity': {
      const t = densestPoint() || nearestEnemy(p.x, p.y); if (!t) { w._cd = 0.3; return true; }
      G.hazards.push({ type:'blackhole', x:t.x, y:t.y, life:2.2, t:0, radius:150 + lvl * 22, dmg:(22 + lvl * 8) * dm * 1.3, pull:-240, exploded:false, noImplode:true, dsrc:'singularity', k:'singularityV' });
      SFX.legend(); return true;
    }
    case 'cryo': {
      const radius = (180 + lvl * 26) * 0.65, dur = (1.6 + lvl * 0.35) * 1.75; let any = false;
      for (const e of G.enemies) {
        if (e.dead || dist2(p.x, p.y, e.x, e.y) >= radius * radius) continue;
        freezeEnemy(e, dur); any = true;
        const r = rollDamage((16 + lvl * 7) * dm * 1.5); dealDamage(e, r.dmg, 0, 0, r.crit);
      }
      Arms.cast('cryoV', p.x, p.y, radius); if (any) G.shake = Math.max(G.shake, 6); SFX.hit(); return true;
    }
    case 'chrono': {                                // Haste Field: read at the cooldown line and the movement lines (G.hasteT)
      G.hasteT = Math.max(G.hasteT || 0, 2.5 + lvl * 0.5);
      Arms.cast('chronoV', p.x, p.y, 200); SFX.legend(); return true;
    }
    case 'annihilate': {
      const on = [];
      for (const e of G.enemies) if (!e.dead && inView(e, 60)) on.push(e);
      on.sort((a, b) => b.hp - a.hp);
      const dmg = (90 + lvl * 45) * dm * 3; Arms.cast('annihilateV', p.x, p.y);
      for (const e of on.slice(0, 12)) {
        if (e.dead) continue;
        G.beams.push({ x1: p.x, y1: p.y, x2: e.x, y2: e.y, life: 0.22, color: '#ffcf3a', k: 'annihilateV' });
        const r = rollDamage(dmg); dealDamage(e, r.dmg, 0, 0, r.crit);
      }
      w._cd *= 0.85; G.flash = Math.max(G.flash, 0.2); G.shake = Math.max(G.shake, 10); SFX.legend(); return true;
    }
    case 'goldrush': {                              // Insight Rush: p3bOnKill drops the XP gem; killEnemy skips the bonus gold
      G.goldRush = Math.max(G.goldRush || 0, 6 + lvl * 1.5);
      Arms.cast('goldrushV', p.x, p.y, 220); G.flash = Math.max(G.flash, 0.12); SFX.legend();
      toast(ico('graph', 16) + ' INSIGHT RUSH! &nbsp;bonus XP per kill', 1800); return true;
    }
  }
  return false;
}

// ---- 4.1 Charge Rack: four slots, +1 starting charge each of the chosen type (coins; read by A's p3ChargeStart)
const RACK_PRICES = [5200, 10000, 16000, 26000];   // slots 1-4 = 57,200 coins in total (Phase 3 tuning, 9.4 pacing: ×2)
const RACK_DESC = { banish:'Throw a card out of the run instead of picking one.', lock:'Hold a card for the next level-up.', skip:'Pass on a hand for a small coin refund.', reroll:'Redraw a hand for free.' };
function rackNextPrice() { const n = CHARGE_KEYS.filter(k => save.rack && save.rack[k]).length; return n < 4 ? RACK_PRICES[n] : null; }
function buyRack(type) {
  if (!CHARGE_KEYS.includes(type)) return false;
  if (!save.rack || typeof save.rack !== 'object') p3bNorm();
  if (save.rack[type]) return false;
  const price = rackNextPrice(); if (price == null) return false;
  if (save.coins < price) { toast('Not enough ' + ico('coin', 13)); return false; }
  save.coins -= price; save.rack[type] = 1; p3bLog('rack', type, 'shop'); persist();
  refreshWallet(); SFX.buy();
  toast(ico(CHARGE_ICON[type], 15) + ' Charge Rack · every run starts with +1 <b>' + CHARGE_NAME[type] + '</b>', 1800);
  p3bShopRefresh(); return true;
}
function p3bRackStart() { const o = {}; for (const k of CHARGE_KEYS) o[k] = save.rack && save.rack[k] ? 1 : 0; return o; }

// ---- one arm-then-confirm rule for every coin purchase on these screens (Charge Rack slots, variants, the shop paints,
// respec): the first tap arms the button, a second tap on the same button between ARM_GUARD_MS and SKIP_ARM_MS later
// confirms. A faster second tap (a double tap, a bounce) is ignored and leaves it armed; the arm lapses after SKIP_ARM_MS.
const ARM_GUARD_MS = 350;
let p3bArm = { id: null, t: 0, timer: 0 };
function p3bArmed(id) { return p3bArm.id === id && performance.now() - p3bArm.t < SKIP_ARM_MS; }
function p3bDisarm() { clearTimeout(p3bArm.timer); p3bArm = { id: null, t: 0, timer: 0 }; }
function p3bArmTap(id, onConfirm, redraw) {      // → 'arm' | 'guard' | 'confirm'; redraw() repaints the armed / idle state
  const now = performance.now();
  if (p3bArmed(id)) {
    if (now - p3bArm.t < ARM_GUARD_MS) return 'guard';
    p3bDisarm(); onConfirm(); return 'confirm';
  }
  clearTimeout(p3bArm.timer);
  p3bArm = { id: id, t: now, timer: setTimeout(() => { if (p3bArm.id === id) { p3bArm = { id: null, t: 0, timer: 0 }; if (redraw) redraw(); } }, SKIP_ARM_MS + 60) };
  if (redraw) redraw();
  p3bArm.t = performance.now();                    // release fix: the guard counts from the armed redraw, so a 2nd tap queued behind a slow repaint is still a double tap
  return 'arm';
}

// ---- 4.2 respec of the coin meta: refunds exactly what was paid; the first is free, then a 10% fee
const RESPEC_FEE = 0.10;
const p3bNum = (n) => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');   // exact coins: 16,226 (fmt would say 16.2k)
function metaSpent(d) { let t = 0; for (let i = 0; i < (save.meta[d.key] | 0); i++) t += Math.floor(d.base * Math.pow(d.step, i)); return t; }
function respecQuote() {
  const refund = META_DEFS.reduce((a, d) => a + metaSpent(d), 0);
  const fee = (save.respecs | 0) > 0 ? Math.ceil(refund * RESPEC_FEE) : 0; return { refund, fee, net: refund - fee };
}
function respecMeta() {                             // refunds are not earned coins: Tycoon and lifeStats.coins never see them
  const q = respecQuote(); if (q.refund <= 0) return null;
  for (const d of META_DEFS) save.meta[d.key] = 0;
  save.coins += q.net; save.respecs = (save.respecs | 0) + 1; if (p3bArm.id === 'respec') p3bDisarm();
  persist(); refreshWallet(); SFX.legend();
  toast(ico('refresh', 15) + ' Coin upgrades reset · +' + p3bNum(q.net) + ' ' + ico('coin', 14) + (q.fee ? ' (fee ' + p3bNum(q.fee) + ')' : ' (free)'), 2000);
  p3bShopRefresh(); return q;
}
function p3bRespecTap() {
  const q = respecQuote(); if (q.refund <= 0) return;
  p3bArmTap('respec', respecMeta, p3bShopExtras);
}

// ---- 3.2 / 3.3 the Board: 22 feats in 4 tiers, each rewarding CONTENT. Tier t opens after 3 feats of tier t-1 are done.
const BOARD_TIERS = [ { t:1, name:'Recruit', need:0 }, { t:2, name:'Pilot', need:3 }, { t:3, name:'Veteran', need:3 }, { t:4, name:'Ace', need:3 } ];
const p3bEvo = (r) => r && r.evo != null ? r.evo | 0 : ((r && r.wpn) || []).filter(x => /E$/.test(String(x))).length;
const p3bW1 = (r) => (r.sw | 0) === 1;             // always true since 2.5; a run stored by an older build can hold a skipped start
const p3bBossClean = (r, w, k) => { const b = r.boss && r.boss[w]; return !!b && b.k === k && (b.kill | 0) === 1 && (b.hit | 0) === 0; };
const p3bShipClears = (s, k) => (((s.exp && s.exp.ship) || {})[k] || {}).clears | 0;
// FEATS[i] = { id, t, icon, name, cond (display text), test(rec, life) → bool, hist(save, log) → bool (grandfathering), reward:{ kind, id } }
const FEATS = [
  { id:'t1_boss',      t:1, icon:'boss',      name:'First Blood',       cond:'Defeat a sector boss',
    test:(r) => (r.bosses | 0) >= 1,                                       hist:(s) => ((s.lifeStats || {}).bosses | 0) >= 1,        reward:{ kind:'module', id:'bounty' } },
  { id:'t1_arsenal',   t:1, icon:'gun',       name:'Full Rack',         cond:'Hold 3 weapons at once',
    test:(r) => (r.wpn || []).length >= 3,                                 hist:(s) => ((s.lifeStats || {}).bestWeapons | 0) >= 3,   reward:{ kind:'card', id:'overdrive' } },
  { id:'t1_fork',      t:1, icon:'swirl',     name:'Crossroads',        cond:'Choose a weapon fork',
    test:(r) => (r.fork || []).length >= 1,                                hist:(s) => ((s.codex || {}).forks || []).length >= 1,    reward:{ kind:'module', id:'optics' } },
  { id:'t1_banish',    t:1, icon:'ban',       name:'Curator',           cond:'Banish 2 cards in one run',
    test:(r) => ((r.ch || {}).b | 0) >= 2,                                 hist:(s, log) => log.some(x => x && ((x.ch || {}).b | 0) >= 2), reward:{ kind:'module', id:'scrapper' } },
  { id:'t1_caches',    t:1, icon:'chest',     name:'Treasure Hunter',   cond:'Open 4 caches in one run (Salvage counts)',
    test:(r) => (r.cache || []).length >= 4,                               hist:(s, log) => log.some(x => x && (x.cache || []).length >= 4), reward:{ kind:'mutator', id:'wilddraft' } },
  { id:'t1_steady',    t:1, icon:'shield',    name:'Steady Hands',      cond:'Clear sector 1 without dropping below 50% HP',
    test:(r) => p3bW1(r) && (r.bosses | 0) >= 1 && r.minHpS != null && r.minHpS[0] != null && r.minHpS[0] >= 0.5, hist:null, reward:{ kind:'paint', id:'vanguard.board' } },
  { id:'t2_deep',      t:2, icon:'rocket',    name:'Deep Space',        cond:'Reach wave 30',
    test:(r) => p3bW1(r) && (r.ew | 0) >= 30,                              hist:(s) => ((s.lifeStats || {}).bestWave | 0) >= 30,     reward:{ kind:'module', id:'adrenal' } },
  { id:'t2_evolve',    t:2, icon:'starburst', name:'Evolution',         cond:'Evolve a weapon',
    test:(r) => p3bEvo(r) >= 1,                                            hist:(s) => ((s.mastery || {}).evolved || []).length >= 1, reward:{ kind:'module', id:'resonance' } },
  { id:'t2_warden',    t:2, icon:'nova',      name:'Eye of the Storm',  cond:'Defeat the Ion Warden (The Frontier, wave 20) without taking a hit from its radial volley',
    test:(r) => p3bBossClean(r, '20', 'radial'),                           hist:null,                                                 reward:{ kind:'module', id:'leech' } },
  { id:'t2_lean',      t:2, icon:'target',    name:'Lean Machine',      cond:'Reach wave 21 and end the run with 2 weapons or fewer',
    test:(r) => p3bW1(r) && (r.ew | 0) >= 21 && (r.wpn || []).length <= 2, hist:null,                                                 reward:{ kind:'card', id:'heavy' } },
  { id:'t2_clean',     t:2, icon:'medal',     name:'By the Book',       cond:'Reach wave 20 in a clean run',
    test:(r) => !!r.clean && (r.ew | 0) >= 20,                             hist:(s) => ((s.quests || {}).purist | 0) >= 4,           reward:{ kind:'mutator', id:'biggame' } },
  { id:'t2_reaper',    t:2, icon:'sword',     name:'Glass Act',         cond:'Reach wave 20 in the Reaper',
    test:(r) => r.ship === 'reaper' && p3bW1(r) && (r.ew | 0) >= 20,
    hist:(s) => (s.battleLog || []).some(b => b && b.ship === 'reaper' && (b.wave | 0) >= 20) || p3bShipClears(s, 'reaper') >= 1, reward:{ kind:'paint', id:'reaper.board' } },
  { id:'t3_clear',     t:3, icon:'trophy',    name:'Expedition Complete', cond:'Clear the expedition',
    test:(r) => !!r.cleared,                                               hist:(s) => ((s.exp || {}).clears | 0) >= 1,              reward:{ kind:'module', id:'chain' } },
  { id:'t3_ram',       t:3, icon:'boot',      name:'Matador',           cond:'Defeat the Crimson Ram (The Frontier, wave 30) without taking its charge',
    test:(r) => p3bBossClean(r, '30', 'charge'),                           hist:null,                                                 reward:{ kind:'module', id:'hardpoint' } },
  { id:'t3_twin',      t:3, icon:'comet',     name:'Double Helix',      cond:'Evolve 2 weapons in one run',
    test:(r) => p3bEvo(r) >= 2,                                            hist:(s, log) => log.some(x => p3bEvo(x) >= 2),           reward:{ kind:'card', id:'salvager' } },
  { id:'t3_rung1',     t:3, icon:'threat',    name:'Threat Rising',     cond:'Clear Threat 1 or higher without a mutator',
    test:(r) => !!r.cleared && (r.rung | 0) >= 1 && !r.mut,                hist:null,                                                 reward:{ kind:'mutator', id:'horde' } },
  { id:'t3_bastion',   t:3, icon:'shield',    name:'Immovable Object',  cond:'Clear the expedition in the Bastion',
    test:(r) => !!r.cleared && r.ship === 'bastion',                       hist:(s) => p3bShipClears(s, 'bastion') >= 1,             reward:{ kind:'paint', id:'bastion.board' } },
  { id:'t4_fleet',     t:4, icon:'rocket',    name:'Fleet Admiral',     cond:'Clear the expedition with 3 different ships',
    test:(r, life) => ((life && life.shipsCleared) | 0) >= 3,
    hist:(s) => Object.keys((s.exp && s.exp.ship) || {}).filter(k => p3bShipClears(s, k) > 0).length >= 3, reward:{ kind:'module', id:'gravwell' } },
  { id:'t4_rung4',     t:4, icon:'threat',    name:'Red Alert',         cond:'Clear Threat 4 or higher without a mutator',
    test:(r) => !!r.cleared && (r.rung | 0) >= 4 && !r.mut,                hist:null,                                                 reward:{ kind:'mutator', id:'glass' } },
  { id:'t4_exec',      t:4, icon:'skull',     name:'Executioner',       cond:'Defeat the wave-40 finale in under 60 s',
    test:(r) => !!r.cleared && r.ultT != null && r.ultT <= 60,             hist:null,                                                 reward:{ kind:'mutator', id:'elitehunt' } },
  { id:'t4_specter',   t:4, icon:'target',    name:'Ghost Protocol',    cond:'Clear the expedition in the Specter with 40%+ crit chance at the end',
    test:(r) => !!r.cleared && r.ship === 'specter' && (+r.crit || 0) >= 0.40, hist:null,                                            reward:{ kind:'paint', id:'specter.board' } },
  { id:'t4_sovereign', t:4, icon:'crown',     name:'Divine Right',      cond:'Clear the expedition in the Sovereign without rerolling',
    test:(r) => !!r.cleared && r.ship === 'sovereign' && (((r.ch || {}).rc | 0) + ((r.ch || {}).rcoin | 0)) === 0, hist:null,       reward:{ kind:'paint', id:'sovereign.board' } },
];
const P3_KIND_LABEL = { module:'Module', card:'Card', mutator:'Mutator', paint:'Paint', variant:'Variant', rack:'Rack slot' };
function p3bFeatFor(kind, id) { return FEATS.find(f => f.reward.kind === kind && f.reward.id === id) || null; }
function p3bRewardName(rw) {
  if (!rw) return '';
  if (rw.kind === 'module') return (MODULES[rw.id] || {}).title || rw.id;
  if (rw.kind === 'card') return (STAT_UPS.find(s => s.key === rw.id) || {}).title || rw.id;
  if (rw.kind === 'mutator') return (P3_MUTATORS[rw.id] || {}).name || rw.id;
  if (rw.kind === 'paint') return p3bPaintName(rw.id);
  return rw.id;
}
function p3bRewardIcon(rw) {
  if (rw.kind === 'module') return (MODULES[rw.id] || {}).icon || 'gear';
  if (rw.kind === 'card') return (STAT_UPS.find(s => s.key === rw.id) || {}).icon || 'plus';
  if (rw.kind === 'mutator') return (P3_MUTATORS[rw.id] || {}).icon || 'skull';
  return 'brush';
}
function p3bDoneMap(done) {                         // done as { fid: playSec } or [fid] → { fid: 1 }
  const D = {};
  if (Array.isArray(done)) { for (const id of done) D[id] = 1; }
  else if (done && typeof done === 'object') { for (const k in done) if (done[k] != null && done[k] !== false) D[k] = 1; }
  return D;
}
function p3bTierOpen(t, D) {
  const T = BOARD_TIERS.find(x => x.t === t); if (!T) return false;
  return t === 1 || FEATS.filter(f => f.t === t - 1 && D[f.id]).length >= T.need;
}
function boardOpenTier(t) { return p3bTierOpen(t, p3bDoneMap(save.board && save.board.done)); }
function p3bLife() {                                // { runs, clears, ships, shipsCleared, bestWave, evolved, ladder } from the save
  const L = save.lifeStats || {}, X = (save.exp && save.exp.ship) || {}, ships = [], ladder = {};
  for (const k in X) if (((X[k] && X[k].clears) | 0) > 0) ships.push(k);
  for (const k in (save.ladder || {})) ladder[k] = ((save.ladder[k] || {}).c || []).slice();
  return { runs: L.runs | 0, clears: (save.exp && save.exp.clears) | 0, ships, shipsCleared: ships.length, bestWave: L.bestWave | 0,
           evolved: ((save.mastery && save.mastery.evolved) || []).slice(), ladder };
}
function p3bLifeFold(life, rec) {                  // pure: the lifetime summary after this record (pacing.js uses it)
  const o = JSON.parse(JSON.stringify(life || {}));
  o.runs = (o.runs | 0) + 1; o.ships = Array.isArray(o.ships) ? o.ships : []; o.evolved = Array.isArray(o.evolved) ? o.evolved : [];
  o.ladder = o.ladder && typeof o.ladder === 'object' ? o.ladder : {};
  if (rec && rec.cleared) {
    o.clears = (o.clears | 0) + 1;
    if (rec.ship && !o.ships.includes(rec.ship)) o.ships.push(rec.ship);
    if (!rec.mut && rec.ship) { const c = o.ladder[rec.ship] || (o.ladder[rec.ship] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); const r = clamp(rec.rung | 0, 0, 10); c[r] = (c[r] | 0) + 1; }
  }
  o.shipsCleared = o.ships.length; o.bestWave = Math.max(o.bestWave | 0, (rec && rec.ew) | 0);
  for (const x of ((rec && rec.wpn) || [])) { const m = /^(\w+):\d+E$/.exec(String(x)); if (m && !o.evolved.includes(m[1])) o.evolved.push(m[1]); }
  return o;
}
function p3bFeatsMet(rec, life, done) {            // pure: ids of open-tier, not-done feats this record completes (tiers checked in order)
  const D = p3bDoneMap(done), out = [];
  if (!rec) return out;
  for (const T of BOARD_TIERS) {
    if (!p3bTierOpen(T.t, D)) continue;
    for (const f of FEATS) {
      if (f.t !== T.t || D[f.id]) continue;
      let ok = false; try { ok = !!f.test(rec, life || {}); } catch (_) {}
      if (ok) { D[f.id] = 1; out.push(f.id); }
    }
  }
  return out;
}
let p3bFeatsNew = 0;                                // feats completed by the run just logged (finalizeRun's toast)
function p3bOnRunLogged(rec) {                     // rlFinish hook → rec.feats
  p3bFeatsNew = 0;
  if (!rec || rec.wk) return [];                   // Phase 4 · B: a weekly run (lent loadout) completes no Board feat
  if (rec.evo == null) rec.evo = p3bEvo(rec);
  if (!save.board || typeof save.board !== 'object' || !save.board.done) p3bNorm();
  const ids = p3bFeatsMet(rec, p3bLife(), save.board.done), now = Math.round(+save.playSec || 0);
  for (const id of ids) save.board.done[id] = now;
  p3bFeatsNew = ids.length;
  return ids;
}
function p3bToastText() {                          // finalizeRun: "Board: 2 feats complete" replaces the generic line
  const n = p3bFeatsNew; p3bFeatsNew = 0;
  return n > 0 ? 'Board: ' + n + ' feat' + (n > 1 ? 's' : '') + ' complete' : '';
}
function p3bClaimable() {
  const B = save.board; if (!B || !B.done) return 0;
  let n = 0; for (const f of FEATS) if (B.done[f.id] != null && !(B.claimed || {})[f.id]) n++;
  return n;
}
function claimFeat(fid) {
  const f = FEATS.find(x => x.id === fid), B = save.board;
  if (!f || !B || B.done[fid] == null || B.claimed[fid]) return false;
  B.claimed[fid] = 1;
  const fresh = grantUnlock(f.reward.kind, f.reward.id, 'feat:' + fid);
  if (!fresh) grantCrateKeys(1);                   // already owned (e.g. a grandfathered module): +1 Crate Key, nothing logged
  persist(); refreshWallet(); SFX.legend();
  const M = f.reward.kind === 'mutator' ? P3_MUTATORS[f.reward.id] : null;
  toast(fresh ? ico(p3bRewardIcon(f.reward), 15) + ' ' + P3_KIND_LABEL[f.reward.kind] + ' unlocked · <b>' + p3bRewardName(f.reward) + '</b>'
                + (M ? '<br><small>' + (M.short || M.desc) + ' · pick it in Run Setup</small>' : '')
              : ico('cratekey', 15) + ' ' + p3bRewardName(f.reward) + ' already owned · +1 Crate Key', M && fresh ? 2600 : 1900);
  renderBoard(); updateBadges(); updateTabBadges();
  return { fresh, key: fresh ? 0 : 1 };
}

// ---- in-run hooks (p3bRunStart is called at the end of A's p3RunStart, before newPlayer)
const P3B_FORCE = { variants: false };             // bot: --variants on
function p3bRunStart() {
  const v = {};
  for (const k in P3_VARIANTS) if (!G.wk && (P3B_FORCE.variants || (((save.varSel || {})[k]) && isUnlocked('variant', k)))) v[k] = 1;   // Phase 4 · B: none in a weekly run
  G.var = v;                                        // a switch on the menu applies from the next run
  G.hasteT = 0; G.p3Scrap = { n: 0, got: 0 }; G.p3Leech = false; G.p3LeechBank = 0; G.p3GwT = 0;
}
function p3bOnKill(e) {                            // end of killEnemy
  const p = G.player; if (!p || !e) return;
  if (G.goldRush > 0 && G.var && G.var.goldrush) G.gems.push({ x: e.x, y: e.y, vx: rand(-40, 40), vy: rand(-40, 40), xp: e.xp, r: 5 });   // Insight Rush
  if (p.mods && p.mods.includes('scrapper') && G.p3Scrap) {
    const S = G.p3Scrap; S.n++;
    // a grant at the reroll cap is not spent: only a charge that really arrives counts toward the +4 and is announced
    if (S.n % 120 === 0 && S.got < 4 && grantCharges({ reroll: 1 }) > 0) { S.got++; toast(ico('nut', 14) + ' Scrap Converter · +1 Reroll', 1100); }
  }
}
function p3bOnDamage(e, dmg) {                     // dealDamage, after e.hp -= dmg, only while G.p3Leech (Nanite Leech)
  const p = G.player; if (!p || !(dmg > 0) || !(G.p3LeechBank > 0) || p.hp >= p.maxHp) return;
  const dealt = Math.min(dmg, Math.max(0, e.hp + dmg)), h = Math.min(G.p3LeechBank, dealt * 0.01);
  if (h > 0) { p.hp = Math.min(p.maxHp, p.hp + h); G.p3LeechBank -= h; }
}
function p3bUpdate(dt) {                           // update(), next to p2UpdateCaches
  const p = G.player; if (!p) return;
  if (G.hasteT > 0) G.hasteT = Math.max(0, G.hasteT - dt);
  if (G.p3Leech) G.p3LeechBank = Math.min(3, (G.p3LeechBank || 0) + 3 * dt);   // the 3 HP/s cap as a refilling bank
  if (p.mods && p.mods.includes('gravwell')) {
    G.p3GwT = (G.p3GwT || 0) + dt;
    if (G.p3GwT >= 7) {
      const t = densestPoint();
      if (t) { G.p3GwT = 0; G.hazards.push({ type:'blackhole', x:t.x, y:t.y, life:1.8, t:0, radius:120, pull:180, dmg:(22 + 8 * 3) * p.damageMult * 0.6, exploded:false, dsrc:'module', k:'gravwell' }); }
      else G.p3GwT = 6.5;
    }
  }
}

// ---- 6: save fields (normalized every boot) and the one-time grandfathering migration (3.5)
function p3bNorm() {
  const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  const strs = (a) => { const o = []; if (Array.isArray(a)) for (const x of a) if (typeof x === 'string' && x && !o.includes(x)) o.push(x); return o; };
  const u = obj(save.unlocks); for (const k of P3_KINDS) u[k] = strs(u[k]); save.unlocks = u;     // unknown kinds are kept as they are
  save.unlockLog = Array.isArray(save.unlockLog) ? save.unlockLog.filter(e => Array.isArray(e) && e.length >= 3).slice(-400) : [];
  const B = obj(save.board), bd = obj(B.done), bc = obj(B.claimed), done = {}, claimed = {};
  for (const k in bd) { const v = +bd[k]; if (bd[k] != null && isFinite(v) && v >= 0) done[k] = Math.round(v); }
  for (const k in bc) if (bc[k]) { claimed[k] = 1; if (done[k] == null) done[k] = 0; }          // a claim implies done (never lose it)
  save.board = { done, claimed };
  const r = obj(save.rack), rack = {}; for (const k of CHARGE_KEYS) rack[k] = r[k] ? 1 : 0; save.rack = rack;
  const rs = +save.respecs; save.respecs = isFinite(rs) && rs > 0 ? Math.floor(rs) : 0;
  const vs = obj(save.varSel), varSel = {}; for (const k in P3_VARIANTS) varSel[k] = vs[k] && isUnlocked('variant', k) ? 1 : 0; save.varSel = varSel;
  const ps = obj(save.paintSel), paintSel = {};
  for (const k in SHIPS) { const id = ps[k], P = typeof id === 'string' ? P3_PAINTS[id] : null; paintSel[k] = P && P.ship === k && isUnlocked('paint', id) ? id : k + '.base'; }
  save.paintSel = paintSel;
  if (save.mutSel && !P3_MUTATORS[save.mutSel]) save.mutSel = null;                            // A: drop unknown mutator ids
}
function p3bGrandfather() {                        // once (p3bv): never removes anything; history becomes Board progress
  if (save.p3bv === 1) return;
  const L = save.lifeStats || {}, cx = save.codex || {};
  const existing = (L.runs | 0) > 0 || (Array.isArray(cx.mods) && cx.mods.length > 0) || ((save.exp && save.exp.clears) | 0) > 0;
  if (existing) for (const k of P2_MODULE_KEYS) {   // an existing save had all 16 Phase 2 modules in its cache pool: keep them all
    if (save.unlocks.module.includes(k)) continue;
    save.unlocks.module.push(k);                    // stored explicitly, so a later starter-pool change can never take one away
    if (!P3_STARTER.module.includes(k)) p3bLog('module', k, 'grandfather');
  }
  const log = rlRead(), now = Math.round(+save.playSec || 0);
  for (const f of FEATS) {                          // history-proven feats are DONE, not claimed (any tier)
    if (save.board.done[f.id] != null || typeof f.hist !== 'function') continue;
    let ok = false; try { ok = !!f.hist(save, log); } catch (_) {}
    if (ok) save.board.done[f.id] = now;
  }
  for (const ship in SHIPS) {                       // ladder paints from existing clears (repairs clears made before B landed)
    const c = ((save.ladder || {})[ship] || {}).c || [];
    for (const r of LADDER.paintRungs) if (c[r] > 0) grantUnlock('paint', ship + '.r' + r, 'grandfather');
  }
  save.p3bv = 1; persist();
}

// ---- 5.7 Missions → Board tab
function renderBoard() {
  const list = $('boardList'); if (!list) return;
  const B = save.board || { done: {}, claimed: {} }, D = p3bDoneMap(B.done);
  list.innerHTML = BOARD_TIERS.map(T => {
    const feats = FEATS.filter(f => f.t === T.t), open = p3bTierOpen(T.t, D), nDone = feats.filter(f => D[f.id]).length;
    let sub = nDone + '/' + feats.length + ' done';
    if (!open) { const prev = BOARD_TIERS.find(x => x.t === T.t - 1), have = FEATS.filter(f => f.t === T.t - 1 && D[f.id]).length;
      sub = ico('lock', 12) + ' complete ' + T.need + ' ' + prev.name + ' feats (' + have + '/' + T.need + ')'; }
    return `<section class="board-tier${open ? '' : ' locked'}"><h3 class="board-head"><b>Tier ${T.t} · ${T.name}</b><small>${sub}</small></h3>`
      + `<div class="board-feats">${feats.map(f => p3bFeatRow(f, open, B)).join('')}</div></section>`;
  }).join('');
  list.querySelectorAll('[data-feat]').forEach(b => b.onclick = () => claimFeat(b.dataset.feat));
}
function p3bFeatRow(f, open, B) {
  const done = B.done[f.id] != null, cl = !!(B.claimed || {})[f.id], own = isUnlocked(f.reward.kind, f.reward.id);
  const dup = own && !cl ? ` <i class="feat-dup">✓ owned → +1 ${ico('cratekey', 12)}</i>` : '';
  const M = f.reward.kind === 'mutator' ? P3_MUTATORS[f.reward.id] : null;   // mutators are picked blind otherwise: show what they do
  const chip = `<span class="feat-rw${cl ? ' got' : ''}">${ico(p3bRewardIcon(f.reward), 13)}<span>${P3_KIND_LABEL[f.reward.kind]} · ${p3bRewardName(f.reward)}${dup}`
    + (M ? `<small class="feat-rwd">${M.short || M.desc}${M.coin ? ' · +' + Math.round(M.coin * 100) + '% coins' : ''}</small>` : '') + `</span></span>`;
  const btn = cl ? '<button disabled>✓</button>' : done ? `<button class="claimable" data-feat="${f.id}">CLAIM</button>` : '';
  return `<div class="goal-item feat${cl ? ' done' : ''}${done && !cl ? ' ready' : ''}"><div class="ic">${ico(f.icon, 24)}</div>`
    + `<div class="info"><h4>${f.name}</h4><p class="qsub">${f.cond}${typeof p35FeatHint === 'function' ? p35FeatHint(f, done) : ''}</p>${chip}</div>${btn}</div>`;
}

// ---- 5.8 Upgrades: respec button (#metaQty), Charge Rack (#rackList), abilities + variants (#weaponCodex; Phase 3.5 · A6 draws it)
function p3bShopExtras() {                         // renderMeta hook
  const q = $('metaQty');
  if (q) {
    const old = $('respecBtn'); if (old) old.remove();
    const Q = respecQuote(), armed = p3bArmed('respec') && Q.refund > 0;
    const label = armed ? `Tap again: refund ${p3bNum(Q.net)} ${ico('coin', 12)} ${Q.fee ? '(fee ' + p3bNum(Q.fee) + ')' : '(free)'}`
                        : `${ico('refresh', 13)} Respec · ${(save.respecs | 0) > 0 ? '10% fee' : 'free'}`;
    q.insertAdjacentHTML('beforeend', `<button id="respecBtn" class="qty-btn respec-btn${armed ? ' armed' : ''}" ${Q.refund > 0 ? '' : 'disabled'} title="Refund every coin upgrade (exact coins paid)">${label}</button>`);
    const b = $('respecBtn'); if (b) b.onclick = p3bRespecTap;
  }
  renderRack();
}
function renderRack() {
  const list = $('rackList'); if (!list) return;
  const price = rackNextPrice(), n = CHARGE_KEYS.filter(k => save.rack && save.rack[k]).length;
  const hd = $('rackHead'); if (hd) hd.innerHTML = ico('chest', 15) + ' Charge Rack <span class="rack-n">' + n + '/4</span>';
  list.innerHTML = ['banish', 'lock', 'skip', 'reroll'].map(k => {
    const got = !!(save.rack && save.rack[k]);
    const armed = !got && price != null && p3bArmed('rack:' + k);
    const btn = got ? '<button disabled>RACKED</button>' : price == null ? '<button disabled>FULL</button>'
      : `<button data-rack="${k}" class="${armed ? 'armed' : ''}" ${save.coins >= price ? '' : 'disabled'}>${armed ? '<small>Tap again</small>' : ''}${ico('coin', 14)} ${p3bNum(price)}</button>`;
    return `<div class="shop-item rack-item${got ? ' racked' : ''}"><div class="ic">${ico(CHARGE_ICON[k], 26)}</div>`
      + `<div class="info"><h4>+1 starting ${CHARGE_NAME[k]}</h4><p>${RACK_DESC[k]}</p></div>${btn}</div>`;
  }).join('');
  list.querySelectorAll('[data-rack]').forEach(b => b.onclick = () => { const k = b.dataset.rack; p3bArmTap('rack:' + k, () => buyRack(k), renderRack); });
}
function renderSpecialWeapons() {
  if (typeof p35RenderAbilities === 'function') { p35RenderAbilities(); return; }   // Phase 3.5 · A6: Upgrades → Abilities
  const list = $('weaponCodex'); if (!list) return;
  const src = {}; for (const f of QUEST_FIELDS) if (f.weapon) src[f.weapon] = f;
  list.innerHTML = WEAPON_KEYS.filter(k => WEAPONS[k].unique).map(k => {
    const d = WEAPONS[k], owned = save.unlockedWeapons.includes(k), q = src[k], V = P3_VARIANTS[k];
    const has = !!V && isUnlocked('variant', k), on = has && !!(save.varSel || {})[k];
    const status = owned ? `<span class="lvltag ult">${ico('trophy', 12)} UNLOCKED</span>` : `<span class="lvltag">${ico('lock', 12)} LOCKED</span>`;
    const how = owned ? 'Equip it in Loadout → Ultimates.'
      : q ? questHow(q) : 'Locked.';
    let vline = '', btn = '';
    if (V) {
      vline = `<p class="var-line${owned ? '' : ' dim'}"><b>Variant · ${V.name}:</b> ${V.desc}</p>`;
      if (has) vline += `<div class="var-tgl" role="group" aria-label="${d.name} behaviour"><button type="button" class="${on ? '' : 'on'}" data-var="${k}" data-v="0">Standard</button>`
        + `<button type="button" class="${on ? 'on' : ''}" data-var="${k}" data-v="1">${V.short}</button></div>`;
      else btn = owned ? `<button data-varbuy="${k}" class="${p3bArmed('var:' + k) ? 'armed' : ''}" ${save.coins >= VARIANT_PRICE ? '' : 'disabled'}>${p3bArmed('var:' + k) ? '<small>Tap again</small>' : ''}${ico('coin', 14)} ${p3bNum(VARIANT_PRICE)}</button>`
                       : `<button disabled>${ico('lock', 13)} ${p3bNum(VARIANT_PRICE)}</button>`;
    }
    return `<div class="shop-item sw-item${owned ? '' : ' locked-item'}"><div class="ic">${ico(d.icon, 26)}</div>`
      + `<div class="info"><h4>${d.name} ${status}</h4><p>${d.desc}</p><p class="qsub">${how}</p>${vline}</div>${btn}</div>`;
  }).join('');
  list.querySelectorAll('[data-varbuy]').forEach(b => b.onclick = () => { const k = b.dataset.varbuy; p3bArmTap('var:' + k, () => buyVariant(k), renderSpecialWeapons); });
  list.querySelectorAll('[data-var]').forEach(b => b.onclick = () => { if (setVariant(b.dataset.var, b.dataset.v === '1')) SFX.buy(); });
}
function p3bShopRefresh() { renderMeta(); renderSpecialWeapons(); }
function p3bCodexMod(k, cx) {                      // renderEvoCodex: found / unseen / locked behind a Board feat
  const m = MODULES[k];
  if (!isUnlocked('module', k)) { const f = p3bFeatFor('module', k); return `<span class="codex-mod locked" data-lockmod="${k}" title="Locked · Board: ${f ? f.name : '?'}">${ico('lock', 14)}</span>`; }
  return codexPic(m.icon, cx.mods.includes(k), m.title, m.desc);
}

// ---- 5.9 Hangar: a paint row (5 swatches; 6 with Phase 3.5's Starlight) under every owned ship
function p3bPaintSource(P) {
  if (P.slot === 'sup') return 'Supporter Pack (Store)';                 // Phase 3.5 · A: the Starlight paint
  if (P.slot === 'board') { const f = p3bFeatFor('paint', P.id); return 'Board feat: ' + (f ? f.name : '?'); }
  if (P.slot === 'shop') return p3bNum(PAINT_PRICE) + ' coins';
  if (P.slot === 'r3') return 'first Threat 3 clear with the ' + SHIPS[P.ship].name;
  if (P.slot === 'r10') return 'first Threat 10 clear with the ' + SHIPS[P.ship].name;
  if (P.slot === 'log') return 'Flight Log, mark ' + P4L_MARKS.length;
  return '';
}
function p3bHangarPaints(list) {                   // renderHangar hook: rows go after each owned ship's button
  if (!list) return;
  list.querySelectorAll('canvas[data-ship]').forEach(cv => {
    const ship = cv.dataset.ship, item = cv.closest ? cv.closest('.shop-item') : null;
    if (!item || !save.ships.includes(ship)) return;
    const sel = (save.paintSel || {})[ship] || ship + '.base';
    const sw = P3_PAINT_ORDER.map(sl => {
      const P = P3_PAINTS[ship + '.' + sl], own = isUnlocked('paint', P.id), cur = P.id === sel;
      const tip = P.name + (own ? '' : ' · ' + p3bPaintSource(P));
      return `<button type="button" class="sw${cur ? ' sel' : ''}${own ? '' : ' locked'}${P.slot === 'shop' && !own ? ' shop' : ''}${!own && p3bArmed('paint:' + P.id) ? ' armed' : ''}" data-paint="${P.id}" style="--sw:${P.hex}" title="${tip}" aria-label="${tip}">${own ? '' : ico(P.slot === 'shop' ? 'coin' : 'lock', 12)}</button>`;
    }).join('');
    const cur = P3_PAINTS[sel] || P3_PAINTS[ship + '.base'];
    item.insertAdjacentHTML('beforeend', `<div class="paint-row"><span class="pr-name">${ico('brush', 15)} ${cur.name}</span><span class="sw-set">${sw}</span></div>`);
  });
  list.querySelectorAll('[data-paint]').forEach(b => b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); p3bPaintTap(b.dataset.paint); });
}
function p3bPaintArmDraw() { document.querySelectorAll('#shipList [data-paint]').forEach(b => b.classList.toggle('armed', p3bArmed('paint:' + b.dataset.paint))); }
function p3bPaintTap(id) {
  const P = P3_PAINTS[id]; if (!P) return;
  if (isUnlocked('paint', id)) { if (setPaint(id)) { SFX.buy(); toast(ico('brush', 14) + ' ' + p3bPaintName(id), 1100); renderHangar(); } return; }
  if (P.slot !== 'shop') { toast(ico('lock', 14) + ' <b>' + p3bPaintName(id) + '</b> · ' + p3bPaintSource(P), 1900); return; }
  // the shop paint (coins only): the first tap arms, a second tap 0.35-2.5 s later buys
  const r = p3bArmTap('paint:' + id, () => { if (buyPaint(id)) renderHangar(); }, p3bPaintArmDraw);
  if (r === 'arm') toast(ico('brush', 14) + ' <b>' + p3bPaintName(id) + '</b> · ' + p3bNum(PAINT_PRICE) + ' ' + ico('coin', 13) + ' — tap again to buy', 2200);
}

// ---- tools: the debug / bot / pacing API (NOVA.p3b)
function p3bSetPool(pool) {                         // bot: 'starter' (new player) | 'p2' (the 16 Phase 2 modules, Phase 2 baseline) | 'all'
  const u = save.unlocks;
  if (pool === 'starter') { u.module = []; u.card = []; u.mutator = []; }
  else if (pool === 'p2') { u.module = P2_MODULE_KEYS.slice(); u.card = []; u.mutator = []; }
  else if (pool === 'all') { u.module = MODULE_KEYS.slice(); u.card = P3_CARDS.map(c => c.key); u.mutator = Object.keys(P3_MUTATORS); }
  else return null;
  persist(); return pool;
}
function p3bUnlockAll(kind) {                       // debug: every item of a kind (or of every kind)
  const all = { module: MODULE_KEYS, card: P3_CARDS.map(c => c.key), mutator: Object.keys(P3_MUTATORS), paint: Object.keys(P3_PAINTS), variant: Object.keys(P3_VARIANTS) };
  let n = 0;
  for (const k in all) if (!kind || kind === k) for (const id of all[k]) if (grantUnlock(k, id, 'debug')) n++;
  return n;
}
function p3bTables() {                              // serialisable game data for tools/bot/pacing.js
  return {
    META: META_DEFS.map(d => ({ key: d.key, base: d.base, step: d.step })),
    SHIPS: Object.keys(SHIPS).map(k => ({ key: k, cost: SHIPS[k].cost, cur: SHIPS[k].cur })),
    QUESTS: QUEST_FIELDS.map(f => ({ id: f.id, stat: f.stat, agg: f.agg, unlockAt: f.unlockAt, weapon: f.weapon || null, waves: f.waves || 0, steps: f.steps.map(s => ({ target: s.target, reward: s.reward })) })),
    FEATS: FEATS.map(f => ({ id: f.id, t: f.t, name: f.name, reward: f.reward })), BOARD_TIERS,
    RACK_PRICES, VARIANT_PRICE, PAINT_PRICE, VARIANTS: Object.keys(P3_VARIANTS), PAINTS: Object.keys(P3_PAINTS).filter(id => !/\.base$/.test(id)),
    LOGIN_REWARDS, KEY_SOURCES, FIRST_CLEAR,
    LADDER: { MAX: LADDER.MAX, coinStep: LADDER.coinStep, paintRungs: LADDER.paintRungs, keyFirstClear: LADDER.keyFirstClear },
    STARTER: P3_STARTER, P2_MODULE_KEYS, MODULE_KEYS: MODULE_KEYS.slice(), GREED_K: 0.06,
  };
}
function novaPhase3BExports() {
  if (!window.NOVA) return;
  NOVA.p3b = {
    FEATS, BOARD_TIERS, P3_STARTER, P2_MODULE_KEYS, P3_MUTATORS, P3_PAINTS, P3_VARIANTS, RACK_PRICES, P3_CARDS, VARIANT_PRICE, PAINT_PRICE, RESPEC_FEE,
    isUnlocked, grantUnlock, unlockAll: p3bUnlockAll, setPool: p3bSetPool,
    setMutator: (id, force) => { if (force) P3_FORCE.mut = id || null; else p3SetMutator(id); return id || null; },
    setVariants: (on) => { P3B_FORCE.variants = !!on; },
    boardState: () => ({ done: Object.assign({}, save.board.done), claimed: Object.assign({}, save.board.claimed) }),
    claimFeat, lifeNow: p3bLife, lifeFold: p3bLifeFold, featsMet: p3bFeatsMet, boardOpenTier, claimable: p3bClaimable,
    buyRack, rackNextPrice, rackStart: p3bRackStart, respecQuote, respecMeta, metaSpent, buyVariant, setVariant, buyPaint, setPaint,
    shipSprite: p3bShipSprite, mutators: p3bMutators, mutatorParams: p3bMutatorParams, norm: p3bNorm, grandfather: p3bGrandfather,
    renderBoard, renderSpecialWeapons, renderRack, tables: p3bTables,
  };
}
(function p3bWire() {                              // a tap on a locked codex module names it and the feat that unlocks it
  const ec = $('evoCodex');
  if (ec) ec.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target.closest('[data-lockmod]') : null; if (!t) return;
    const m = MODULES[t.dataset.lockmod], f = p3bFeatFor('module', t.dataset.lockmod);
    if (m) toast(ico('lock', 14) + ' <b>' + m.title + '</b> · unlock it on the Board: ' + (f ? f.name + ' (' + f.cond + ')' : '?'), 2400);
  });
})();
if (typeof p35PaintsRegister === 'function') p35PaintsRegister();   // Phase 3.5 · A: Starlight paints exist before p3bNorm checks paintSel
p3bNorm();
p3bGrandfather();
persist();
// ===== end PHASE 3 · B =====

// ===== PHASE 3.5 · A =====
// Build identity, part A (docs/phase35-build-identity.md, 14.1): the one-time 2.2 migration (10) with its backup and
// deep-copy swap, gems phased out (9), coin ships (6), the ship-bound weapon pool (5), abilities (4) and Hardpoints (7.2).
// Hooks outside this region are one line each. Calls into Phase 3.5 · B (p35b…) are typeof-guarded, so the game runs
// without B. save.p35 belongs to p35Norm (never DEFAULT_SAVE). Sell breadth, not power: everything here costs coins.

// ---- 10: the 2.2 migration
const P35_R = 120;                                           // coins per gem (9.4): the tuner may raise it, never lower it
const P35_BACKUP_KEY = 'nova_survivor_save_pre35_backup';    // the raw stored save from before 2.2: written once, never overwritten
const P35_REF_MIN = 400, P35_REF_MAX = 25000;                // reference run income clamp (9.1); a new save starts at 400
const P35_GEM_SHIPS = { specter: 800, sovereign: 1500 };     // 2.1 sold these two only for gems: owning one proves the spend
const P35_WEAPONS = WEAPON_KEYS.filter(k => !WEAPONS[k].unique);    // the 7 weapons of 2.1 (an existing pilot's pool)
const P35_ABIL_KEYS = WEAPON_KEYS.filter(k => WEAPONS[k].unique);   // the 7 ultimates (4)
// release 3.5 (owner decision 2026-12-25): an ultimate is a weapon or a utility, and a pilot carries one of each at most. save.p35.abil.eq =
// [the weapon ultimate, the utility ultimate], null = none; hp.a 0: one slot, so only one of the two; hp.a 1 (a Hardpoint): both.
const P35_KIND = { tempest: 'w', meteor: 'w', singularity: 'w', annihilate: 'w', cryo: 'u', chrono: 'u', goldrush: 'u' };
const P35_KINDS = ['w', 'u'], P35_KIND_NAME = { w: 'Weapon', u: 'Utility' };
const p35KindIx = (k) => P35_KINDS.indexOf(P35_KIND[k]);
const P35_SLOT3 = 40000;                                     // what the third slot of 2.2-3.4 cost: a save that bought it gets the coins back
const P35_LATE_MAX = 20;                                     // later gem conversions kept in p35.late (a 2.1 downgrade, 10.2)
const P35_LATE_CAP = 25;                                     // release fix (review F2): at most 2.1's starting 25 gems convert per boot
const p35Obj = (o) => (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
const p35Int = (v, lo, hi) => { const n = Math.floor(+v); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
function p35Shape(o) {                             // the normalized save.p35 block (10.3); unknown keys are kept
  const P = Object.assign({}, p35Obj(o)), hp = p35Obj(P.hp), ab = p35Obj(P.abil), lv0 = p35Obj(ab.lv), ad = p35Obj(P.ad), lv = {};
  for (const k in lv0) lv[k] = p35Int(lv0[k], 1, 10);
  const eq = Array.isArray(ab.eq) ? ab.eq : [], pool = [];
  if (Array.isArray(P.pool)) for (const k of P.pool) if (typeof k === 'string' && k && !pool.includes(k)) pool.push(k);
  P.v = 1;
  P.ref = P.ref == null ? P35_REF_MIN : p35Int(P.ref, P35_REF_MIN, P35_REF_MAX);
  P.pool = pool;
  P.hp = Object.assign({}, hp, { w: p35Int(hp.w, 0, P.s4 === 1 ? 1 : 2), p: p35Int(hp.p, 0, P.s4 === 1 ? 1 : 2), a: p35Int(hp.a, 0, 2) });      // s4: p35Fourth
  P.abil = Object.assign({}, ab, { eq: [0, 1, 2].slice(0, Math.max(2, Math.min(3, eq.length))).map(i => typeof eq[i] === 'string' && eq[i] ? eq[i] : null), lv });
  P.ad = { date: typeof ad.date === 'string' ? ad.date : '', n: p35Int(ad.n, 0, 99) };   // the retired Free Coins counter (inert since 2026-12-18)
  P.gf = Object.assign({}, p35Obj(P.gf));
  P.notice = P.notice && typeof P.notice === 'object' && !Array.isArray(P.notice) ? P.notice : null;
  if (P.n35 != null) { const n = p35Obj(P.n35); P.n35 = { back: p35Int(n.back, 0, P35_SLOT3), was: (Array.isArray(n.was) ? n.was : []).filter(k => p35KindIx(k) >= 0).slice(0, 3), shown: n.shown ? 1 : 0 }; }   // release 3.5
  if (P.n42 != null) { const n = p35Obj(P.n42); P.n42 = { back: p35Int(n.back, 0, P35_HP_OLD_SUM), shown: n.shown ? 1 : 0 }; }      // release 4.0.2
  P.late = Array.isArray(P.late) ? P.late.filter(Array.isArray).slice(-P35_LATE_MAX) : [];
  return P;
}
function p35RunBase(r, x2Now) {                    // 9.1: a run's banked coins without ×2 Coins and without the ad double
  const x2 = r.x2 != null ? !!r.x2 : (!r.clean && x2Now);   // run-log v3 has no x2 field: a non-clean run of a ×2 owner counts as doubled
  return Math.max(0, +r.coins || 0) / (x2 ? 2 : 1) / (r.adx2 ? 2 : 1);
}
function p35RefSeed(s, log) {                      // 10.2 step 6: the median base of the last 10 runs of 3+ waves, else coins per run
  const x2Now = !!(s.p2w && s.p2w.coinDoubler) && s.useCoinDoubler !== false;
  const b = (Array.isArray(log) ? log : []).filter(r => r && (+r.wp || 0) >= 3 && !r.wk).slice(-10).map(r => p35RunBase(r, x2Now)).sort((x, y) => x - y);
  let v;
  if (b.length) { const m = b.length >> 1; v = b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
  else { const L = p35Obj(s.lifeStats); v = (+L.coins || 0) / Math.max(1, +L.runs || 0); }
  return p35Int(Math.round(v), P35_REF_MIN, P35_REF_MAX);
}
function p35Kept(s) {                              // paid items a 2.1 save keeps without a credit (9.4), for the notice
  const p = p35Obj(s.p2w), k = [];
  if ((p.speedPlus | 0) >= 1) k.push((p.speedPlus | 0) >= 2 ? 'ff2' : 'ff1');
  if (p.coinDoubler) k.push('x2');
  if (s.adFree) k.push('adfree');
  if (s.supporter) k.push('sup');
  return k;
}
// 10.2 once (save.p35v !== 1), steps 2-8, on a deep copy of a plain save object. Storage is never touched here: p35Norm
// writes the backup first and swaps the result in; NOVA.p35.migrate is the dry run. ctx: { log, today, failAt, bk }.
// release fix (review F1): a number or a numeric string ("23456", as a hand-edited 2.1 save may hold) → a finite number, else NaN
function p35Num(v) { const n = typeof v === 'number' ? v : typeof v === 'string' && /\S/.test(v) ? +v : NaN; return isFinite(n) ? n : NaN; }
const P35_CREDIT_MAX = 1e12;                       // review F1: the first migration's credit never exceeds this (gems: 2e306 made coins Infinity → null)
function p35Migrate(src, ctx) {
  ctx = ctx || {};
  const s = JSON.parse(JSON.stringify(src)), num = (v) => { const n = p35Num(v); return n > 0 ? Math.floor(n) : 0; };   // review F1: strings coerced
  const runs = num(p35Obj(s.lifeStats).runs);
  const unl = (Array.isArray(s.unlockedWeapons) ? s.unlockedWeapons : []).filter(k => P35_ABIL_KEYS.includes(k));
  const logU = (kind, id, why) => { if (!Array.isArray(s.unlockLog)) s.unlockLog = []; s.unlockLog.push([Math.round(+s.playSec || 0), kind, id, why]); };
  const P = s.p35 = p35Shape(s.p35), gf = {};                           // 2. shape
  if (ctx.bk) P.bk = 1;                                                 // a backup exists (NOVA.p35.check asks for it)
  if (runs >= 1) {                                                      // 3. grandfather: 2.1 gave every run all 7 weapons, 6 + 6 slots
    for (const k of P35_WEAPONS) if (!P.pool.includes(k)) P.pool.push(k);
    gf.pool = 1;
    for (const t of ['w', 'p']) while (P.hp[t] < 2) { P.hp[t]++; logU('hardpoint', t + P.hp[t], 'grandfather'); }
    gf.caps = 1;
    if (unl.length >= 2 && P.hp.a < 1) { P.hp.a = 1; logU('hardpoint', 'a1', 'grandfather'); gf.slot2 = 1; }
  }
  for (const k of unl) if (!P.abil.lv[k]) P.abil.lv[k] = 1;            // 4. every unlocked ultimate at Lv 1, equipped in the order earned: one of
  P.abil.eq = p35EqFix(P.abil.eq.concat(unl), unl, P.hp.a); P.k2 = 1;   //    each kind (3.5), as many as there are slots
  if (ctx.failAt === 'credits') throw new Error('test failure at credits');
  const g = Math.min(num(s.gems), Math.floor(P35_CREDIT_MAX / P35_R)), credits = { gems: g * P35_R, ships: {}, earlier: 0, total: 0 }, spent = {};   // 5. gems become coins (9.4)
  for (const k in P35_GEM_SHIPS) if (Array.isArray(s.ships) && s.ships.includes(k)) { spent[k] = P35_GEM_SHIPS[k]; credits.ships[k] = P35_GEM_SHIPS[k] * P35_R; }
  credits.total = Math.min(P35_CREDIT_MAX, credits.gems + Object.keys(credits.ships).reduce((a, k) => a + credits.ships[k], 0));
  const c0 = p35Num(s.coins);                      // review F1: "23456" counts (it was zeroed); NaN / negative → 0
  s.coins = (c0 > 0 ? c0 : 0) + credits.total;     // not lifeStats.coins: nothing was earned in play
  if (s.supporter) for (const ship in SHIPS) {                          // the Supporter Pack's 150 gems become the Starlight paints
    const id = ship + '.sup', U = s.unlocks = p35Obj(s.unlocks), L = U.paint = Array.isArray(U.paint) ? U.paint : [];
    if (!L.includes(id)) { L.push(id); logU('paint', id, 'supporter'); }
  }
  const sn = s.storeNotice;                                             // a pending v1 store notice (same boot): its gems are in g already
  let earlierLines = [];                                                // release fix (review F04): what those gems refunded, by name
  if (sn && typeof sn === 'object') {
    credits.earlier = num(sn.refund); s.storeNotice = null;
    earlierLines = (Array.isArray(sn.lines) ? sn.lines : []).map(l => l && typeof l === 'object' ? String(l.label || '').replace(/\s*\(.*\)\s*$/, '').slice(0, 48) : '')
      .filter(Boolean).slice(0, 8);                                     // 'Game Speed ×2 (0.67x — now free)' → 'Game Speed ×2'
  }
  const ad = p35Obj(s.adGems);                                          // today's free-ad count (inert: Free Coins retired 2026-12-18)
  if (ctx.today && ad.date === ctx.today) P.ad = { date: ad.date, n: p35Int(ad.n, 0, 99) };
  delete s.gems; delete s.adGems;
  P.ref = p35RefSeed(s, ctx.log);                                       // 6. ref seed
  P.gf = Object.assign(P.gf, gf);
  if (runs >= 1) P.notice = { gems: g, ships: spent, credit: credits.total, kept: p35Kept(s), earlier: credits.earlier, earlierLines: earlierLines, shown: 0, gf: Object.assign({}, gf) };   // 7. notice data
  s.p35v = 1;                                                           // 8. the guard: no step above can apply twice
  return { save: s, credits, notice: P.notice };
}
function p35EqFix(list, unl, a) {                  // a list of keys (the first of a kind wins) → [weapon | null, utility | null]: unlocked ones only, one of them while a = 0
  const eq = [null, null];
  for (const k of list) { const i = p35KindIx(k); if (i < 0 || eq[i] || !unl.includes(k) || (!(a > 0) && eq[1 - i])) continue; eq[i] = k; }
  return eq;
}
// release 3.5: from three slots for any ultimates to one of each kind. The third slot's price goes back whenever a save says that it was bought
// (hp.a 2: this version writes 0 or 1, so a save pays once). Once per save (k2) the choice is made for the pilot: of each kind the equipped
// ultimate with the highest level stays; if that leaves fewer than were equipped, the best unlocked one of the other kind takes the free slot.
function p35Kinds(s, P, unl) {
  const slots = 1 + P.hp.a, best = (a, b) => (P.abil.lv[b] | 0) - (P.abil.lv[a] | 0);
  let back = 0;
  if (P.hp.a > 1) { const c0 = p35Num(s.coins); P.hp.a = 1; back = P35_SLOT3; s.coins = (c0 > 0 ? c0 : 0) + back; }
  if (P.k2 !== 1) {
    const was = P.abil.eq.slice(0, slots).filter(k => k && unl.includes(k) && p35KindIx(k) >= 0);
    P.abil.eq = p35EqFix(was.slice().sort(best), unl, P.hp.a); P.k2 = 1;
    if (P.abil.eq.filter(Boolean).length < Math.min(was.length, 1 + P.hp.a)) P.abil.eq = p35EqFix(P.abil.eq.concat(unl.slice().sort(best)), unl, P.hp.a);
    P.n35 = { back, was, shown: p35Num(p35Obj(s.lifeStats).runs) >= 1 ? 0 : 1 };      // the note "New in 3.5" is for whoever has played before
  } else { P.abil.eq = p35EqFix(P.abil.eq, unl, P.hp.a); if (back) P.n35 = { back, was: [], shown: 0 }; }
}
// release 4.0.2 (owner, 2027-01-01): three and three slots at the start and one more of each for coins; before that it was four and four, up to six and six. Once per save
// (s4): whoever has flown before keeps the four and four it always had, and the price of every slot beyond them comes back
const P35_HP_OLD = { p: [1500, 12000], w: [3000, 20000] }, P35_HP_OLD_SUM = 36500;
function p35Fourth(s, P) {
  if (P.s4 === 1) return; P.s4 = 1;
  const flown = p35Num(p35Obj(s.lifeStats).runs) >= 1; let back = 0;
  for (const t of ['w', 'p']) { for (let i = 0; i < P.hp[t]; i++) back += P35_HP_OLD[t][i]; P.hp[t] = flown || P.hp[t] > 0 ? 1 : 0; }
  if (back) { const c0 = p35Num(s.coins); s.coins = (c0 > 0 ? c0 : 0) + back; }
  P.n42 = { back, shown: flown ? 0 : 1 };
}
function p35Repair(s) {                            // every boot (10.2): cheap, idempotent repairs on a migrated save
  const P = s.p35 = p35Shape(s.p35), unl = (Array.isArray(s.unlockedWeapons) ? s.unlockedWeapons : []).filter(k => P35_ABIL_KEYS.includes(k));
  if ('gems' in s) {                               // a 2.1 downgrade (its DEFAULT_SAVE writes gems: 25) or a bad import: convert, no notice (15)
    const raw = Math.floor(p35Num(s.gems)), g = Math.min(P35_LATE_CAP, raw); delete s.gems;   // review F2: capped at 25 gems a boot, so 2.1's
    if (g > 0 && isFinite(raw)) {                  // simulated gem packs / Free Gems ads never become coins; p35.late logs the raw count
      const c0 = p35Num(s.coins);                  // review F1: the same coercion as the first migration
      s.coins = (c0 > 0 ? c0 : 0) + g * P35_R; P.late.push([Math.round(+s.playSec || 0), raw]); P.late = P.late.slice(-P35_LATE_MAX);
    }
  }
  delete s.adGems;
  for (const k of unl) if (!P.abil.lv[k]) P.abil.lv[k] = 1;
  p35Kinds(s, P, unl); p35Fourth(s, P);
  return P;
}
const p35FailFlag = () => { try { const N = window.NOVA; return N && N.p35 && typeof N.p35.__failAt === 'string' ? N.p35.__failAt : null; } catch (_) { return null; } };
let P35_VOLATILE = null;                           // this boot's migration failed: a computed p35 block in memory only, retried next boot
function P35() { return save.p35v === 1 && save.p35 && typeof save.p35 === 'object' ? save.p35 : (P35_VOLATILE || (P35_VOLATILE = p35Shape(null))); }
function p35Ok() { return save.p35v === 1 && !!save.p35; }   // purchases that store into save.p35 wait for a finished migration
function p35Norm() {                               // boot, after p3bNorm / p3bGrandfather (10.1)
  if (save.p35v !== 1) {
    const failAt = p35FailFlag();                  // test hook (13.1): set on window.NOVA.p35 before game.js runs
    try {
      if (failAt === 'backup') throw new Error('test failure at backup');
      let bk = 0;                                  // 1. backup: the raw stored string, never overwritten (a new save has none)
      if (localStorage.getItem(P35_BACKUP_KEY) != null) bk = 1;
      else if (P35_BOOT_RAW) { localStorage.setItem(P35_BACKUP_KEY, P35_BOOT_RAW); bk = 1; }
      const r = p35Migrate(save, { log: rlRead(), today: todayStr(), failAt, bk });
      if (failAt === 'swap') throw new Error('test failure at swap');
      for (const k of Object.keys(save)) if (!(k in r.save)) delete save[k];   // the swap: the migrated copy becomes the save
      Object.assign(save, r.save);
    } catch (e) {
      console.warn('NOVA 2.2 save update did not finish; the save is unchanged and the update runs again next boot.', e && e.message);
      try { P35_VOLATILE = p35Migrate(save, { log: rlRead(), today: todayStr() }).save.p35; } catch (_) { P35_VOLATILE = null; }
      return;
    }
  }
  p35Repair(save);
  persist();
}
function p35Backup() { try { const r = localStorage.getItem(P35_BACKUP_KEY); return r ? JSON.parse(r) : null; } catch (_) { return null; } }
function p35Check() {                              // NOVA.p35.check (11) → { ok, problems }
  const pr = [], s = save, P = s.p35;
  if (s.p35v !== 1) pr.push('p35v ' + s.p35v);
  if ('gems' in s) pr.push('gems present'); if ('adGems' in s) pr.push('adGems present');
  if (!P || typeof P !== 'object') { pr.push('no save.p35'); return { ok: false, problems: pr }; }
  const unl = Array.isArray(s.unlockedWeapons) ? s.unlockedWeapons : [], eq = P.abil && P.abil.eq;
  for (const k of P35_ABIL_KEYS) if (p35KindIx(k) < 0) pr.push('the ultimate ' + k + ' has no kind');
  if (!Array.isArray(eq) || eq.length !== 2) pr.push('abil.eq shape');
  else {
    const on = eq.filter(Boolean);
    for (let i = 0; i < 2; i++) if (eq[i] && p35KindIx(eq[i]) !== i) pr.push('abil.eq kind: ' + eq[i] + ' as ' + P35_KIND_NAME[P35_KINDS[i]]);
    if (on.length > 1 + ((P.hp && P.hp.a) | 0)) pr.push('abil.eq over the slots');
    for (const k of on) if (!unl.includes(k) || !P35_ABIL_KEYS.includes(k)) pr.push('abil.eq not unlocked: ' + k);
  }
  for (const t of ['w', 'p', 'a']) { const v = P.hp && P.hp[t]; if (!(v === 0 || v === 1)) pr.push('hp.' + t + ' ' + v); }
  for (const k in (P.abil && P.abil.lv) || {}) { const v = P.abil.lv[k]; if (!(v >= 1 && v <= 10 && v === Math.floor(v))) pr.push('abil.lv.' + k + ' ' + v); }
  if (!(P.ref >= P35_REF_MIN && P.ref <= P35_REF_MAX)) pr.push('ref ' + P.ref);
  if (P.bk) {                                      // release fix (review I1): the backup key must exist; an unreadable save
    let raw = null; try { raw = localStorage.getItem(P35_BACKUP_KEY); } catch (_) {}   // (bad JSON boots as a new save) is
    const b = p35Backup();                         // backed up as its raw string, which is present but does not parse
    if (raw == null) pr.push('backup missing');
    else if (b && typeof b === 'object') {         // nothing the old save owned may be missing now
      const sup = (have, had, what) => { if (Array.isArray(had)) for (const x of had) if (!(Array.isArray(have) && have.includes(x))) pr.push(what + ' lost: ' + x); };
      sup(s.ships, b.ships, 'ship'); sup(s.unlockedWeapons, b.unlockedWeapons, 'ability');
      for (const k in p35Obj(b.unlocks)) sup((s.unlocks || {})[k], b.unlocks[k], 'unlocks.' + k);
    }
  }
  return { ok: !pr.length, problems: pr };
}
function p35State() {                              // NOVA.p35.state (11): a copy of the p35 block
  const P = P35();
  return JSON.parse(JSON.stringify({ v: P.v, ref: P.ref, pool: P.pool, hp: P.hp, abil: P.abil, ad: P.ad, gf: P.gf, notice: P.notice, n35: P.n35, n42: P.n42, s4: P.s4, late: P.late, p35v: save.p35v === 1 ? 1 : 0 }));
}
// ---- 9.1 gem-equivalents (ge): every reward table keeps its numbers and pays coins that grow with the player
const P35_GE_K = 0.0125, P35_GE_FLOOR = 8;        // coins per ge = max(GE_FLOOR, GE_K × ref): 100 at a mid player's ref of 8,000
// Owner decision 2026-12-18: no coins are ever sold. The Store's Free Coins ad (3 a day × 5 ge) is retired with its
// constants and NOVA.p35 exports; every clock left here pays for play (dailies, login, quests, mastery, first clear).
function p35Coins(ge, min) {                       // displayed at render, recomputed on claim: amounts only move after a run
  const k = Math.max(P35_GE_FLOOR, P35_GE_K * P35().ref);
  return Math.max(min | 0, Math.round((+ge || 0) * k / 10) * 10);
}
function p35Grant(ge, src, min) {                  // pays a clock reward in coins; the caller persists and refreshes
  const c = p35Coins(ge, min);
  save.coins += c;
  if (RL) RL.cl = (RL.cl || 0) + c;                // run log v4 `cl`: clock coins paid while a run is in progress (pause → Missions)
  return c;
}
function p35OnRunLogged(rec) {                     // rlCommit (once per run): ref = 0.8·ref + 0.2·base, runs of 3+ waves, no weeklies
  if (!rec || !p35Ok() || (+rec.wp || 0) < 3 || rec.wk) return;
  const P = save.p35, r = rec.x2 != null ? rec : Object.assign({}, rec, { x2: coinDoublerActive() ? 1 : 0 });
  P.ref = p35Int(Math.round(0.8 * P.ref + 0.2 * p35RunBase(r, false)), P35_REF_MIN, P35_REF_MAX);
}
// ---- 6: every ship is priced in coins (A14). 2.1 sold the Specter and the Sovereign for gems only.
Object.assign(SHIPS.specter, { cost: 35000, cur: 'coins' });     // tuned (12.5 knob 3; spec 24,000): pacing 12.4 Specter 4-7 h
Object.assign(SHIPS.sovereign, { cost: 80000, cur: 'coins' });   // tuned (12.5 knob 3; spec 60,000): Sovereign 8-13 h
const P35_ARM_MIN = 5000;                          // a purchase of 5,000+ coins arms on the first tap and buys on the second (6.1)
const P35_ARM_SHARE = 0.25;                        // release fix (review F12): so does one of 25%+ of the coins held (a new player's first big buy)
let p35LastBuy = { id: null, t: 0 };               // release fix (review F01): the last 2.2 coin purchase, by row
function p35CoinTap(id, price, buy, redraw) {      // every 2.2 coin purchase (ships, ability levels, Hardpoints, Fast Forward) → 'guard' | 'arm' | 'confirm' | 'buy'
  if (p35LastBuy.id === id && performance.now() - p35LastBuy.t < ARM_GUARD_MS) return 'guard';   // a double tap: the row's next price slid under the finger
  const done = () => { if (buy() !== false) p35LastBuy = { id: id, t: performance.now() }; };
  if (save.coins >= price && (price >= P35_ARM_MIN || price >= P35_ARM_SHARE * save.coins)) return p3bArmTap(id, done, redraw);
  p3bDisarm(); done(); return 'buy';
}

// ---- 5: ship-bound weapons. Owning a ship adds its weapons to the level-up pool of every ship, account-wide;
// a weapon outside the pool is never dealt (cardPool A1 → new-weapon cards and the early-weapon guarantee).
const P35_SHIP_WEAPONS = { vanguard: ['blaster', 'nova', 'shield'], reaper: ['spread'], bastion: ['orbit'],
                           specter: ['missile'], sovereign: ['laser'] };   // Phase 4.4 adds corsair: ['harpoon', 'mines']
function p35OwnPool(k) {                           // the account's pool: grandfathered (p35.pool) or brought by an owned ship
  if ((P35().pool || []).includes(k)) return true;
  return save.ships.some(s => (P35_SHIP_WEAPONS[s] || []).includes(k));
}
function p35InPool(k) {                            // a normal weapon may be dealt in this run
  const wk = p4Lent();                             // Phase 4 · B: a weekly run deals exactly its lent guns
  return wk ? wk.guns.includes(k) : p35OwnPool(k);
}
function p35PoolKeys() { return P35_WEAPONS.filter(p35OwnPool); }
function p35ShipOf(k) { for (const s in SHIPS) if ((P35_SHIP_WEAPONS[s] || []).includes(k)) return s; return null; }
(function p35PoolAssert() {                        // boot assertion (5.6), console only: every ship brings its own signature weapon
  for (const s in SHIPS) if (!(P35_SHIP_WEAPONS[s] || []).includes(SHIPS[s].weapon)) console.warn('[p35] ' + s + ' does not bring its signature weapon ' + SHIPS[s].weapon);
})();
function p35ShipBrings(key) {                      // Hangar .ship-wpn line (A12, 5.5): what buying / owning this ship adds to the pool
  const ws = (P35_SHIP_WEAPONS[key] || []).filter(k => WEAPONS[k]);
  const names = (ks) => ks.map(k => `<span class="p35-w">${ico(WEAPONS[k].icon, 12)} ${WEAPONS[k].name}</span>`).join(' ');
  const lead = (t) => `<span class="p35-bl">${t}</span> `, also = ' <span class="p35-bl">(yours already)</span>';
  if (!ws.length) return `${ico('rocket', 12)} ${WEAPONS[SHIPS[key].weapon].name}`;
  if (save.ships.includes(key)) return lead('Brings:') + names(ws);
  const fresh = ws.filter(k => !p35OwnPool(k)), had = ws.filter(k => p35OwnPool(k));
  if (!fresh.length) return lead('Brings:') + names(ws) + also;   // grandfathered: the purchase never claims a weapon it does not add
  return lead('Brings:') + names(fresh) + (had.length ? ' ' + names(had) + also : '');
}
function p35CodexPoolNote(k) {                     // evolution codex row (A13, 5.4): '' when the weapon is in the pool, else the ship that brings it
  const s = p35OwnPool(k) ? '' : p35ShipOf(k);
  return s ? `<p class="qsub p35-pool">${ico('rocket', 12)} Comes with the <b>${SHIPS[s].name}</b>.</p>` : '';
}
function p35FeatHint(f, done) {                    // Board (4.6): Full Rack needs a 4th weapon in the pool
  return f.id === 't1_arsenal' && !done && p35PoolKeys().length < 4 ? ' <i class="p35-hint">(a 4th weapon comes with your first new ship)</i>' : '';
}

// ---- 4: ultimates ("abilities" in this code). They sit in the Loadout, fire on their own cooldown from the first second at
// their coin-bought level (1-10) and are never dealt as cards (cardPool A1). One weapon and one utility at most (P35_KIND);
// slots: 1 + save.p35.hp.a (max 2).
// An ability is a weapon-shaped object { key, abil: L, level: fl(L), _cd } handed to the existing uniqueFire, so every
// formula and variant (p3bVariantFire) works unchanged; damage is scaled by dmgK through p.damageMult for the call.
const P35_ABIL = {                                 // cd0 → cd10 s · flMax = formula level at Lv 10 · fr: fire rate shortens the cooldown (≤ ×1.4)
  // tuned (12.5 knobs 1-2; spec section 18 "Tuned values"): fewer, bigger casts at K 0.8 (spec: K 0.6, cooldowns about half these)
  tempest:     { cd0: 8.5,  cd10: 8,    flMax: 3.5, fr: 1 },   // spec 4.5 → 3.2, flMax 5
  meteor:      { cd0: 14.2, cd10: 10,   flMax: 4.5, fr: 1 },   // spec 6 → 4.2, flMax 5; 18.4: 13.2 → 9.25 s → +8% (solo Lv 10 ≤ 15% with Tune from w31)
  singularity: { cd0: 18,   cd10: 12.6, flMax: 5,   fr: 1 },   // spec 9 → 6.3
  cryo:        { cd0: 8,    cd10: 6,    flMax: 4,   fr: 1 },   // spec 7 → 5 (Lv 10 clear lift ≤ +12 pp)
  chrono:      { cd0: 12,   cd10: 9,    flMax: 3,   fr: 0 },   // spec
  annihilate:  { cd0: 19,   cd10: 13.5, flMax: 5,   fr: 1 },   // spec 14 → 10
  goldrush:    { cd0: 72,   cd10: 54,   flMax: 1,   fr: 0 },   // spec 30 → 22. Midas: rush 7.5 s per 72 → 54 s (Lv 10 uptime 14%: ≤ +30% coins/min)
};
const P35_ABIL_DMG_K = 0.8;                        // main tuning knob (12.5; spec 0.6): damage = today's formula × 0.8 × (0.6 at Lv 1 … 1.0 at Lv 10)
const P35_ABIL_MAX = 10;
const P35_TUNE = { dmg: 0.25, cd: 0.08, max: 3, chrono: 0.4, goldrush: 1.5 };   // Ability Tune per stack (cards dealt by B: late hands, regular hands from w31)
const P35_HP_PRICE = { p: [4000], w: [9000], a: [6000] };   // Hardpoints in coins, one of each kind: the fourth passive, the fourth weapon (release 4.0.2), the second ultimate (3.5)
const P35_SLOT_PRICE = [0].concat(P35_HP_PRICE.a);  // the first ultimate slot is free (either kind); the Hardpoint a1 lets you carry both kinds
function p35AbilCost(L) { return Math.floor(300 * Math.pow(1.45, L - 1) + 1e-6); }   // Lv L → L+1: 300, 435, 630 … 5,862 (18,219 per ability)
function p35Fl(k, L) { const T = P35_ABIL[k]; return T ? 1 + (L - 1) * (T.flMax - 1) / 9 : 1; }   // formula level (radius, chains, duration)
function p35DmgK(L) { return P35_ABIL_DMG_K * (0.6 + 0.4 * (L - 1) / 9); }
function p35TuneN(p, k) { return Math.min(P35_TUNE.max, ((p && p.p35tune) || {})[k] | 0); }
function p35AbilCd(a, p) {                         // the cooldown after a cast (14.3): level, fire rate (fr), Ability Tune; never under 0.5 s
  const T = P35_ABIL[a.key]; if (!T) return 1;
  const L = clamp(a.abil | 0 || 1, 1, P35_ABIL_MAX);
  let cd = T.cd0 + (T.cd10 - T.cd0) * (L - 1) / 9;
  if (T.fr && p) cd /= Math.min(1.4, 1 + 0.25 * ((+p.fireRateMult || 1) - 1));
  const n = p35TuneN(p, a.key); if (n) cd *= 1 - P35_TUNE.cd * n;
  return Math.max(0.5, cd);
}
function p35Slots() { return 1 + clamp(P35().hp.a | 0, 0, P35_HP_PRICE.a.length); }   // 1: a weapon or a utility ultimate, 2: both
function p35Eq() {                                 // the ultimates that fly: unlocked, one of each kind, weapon first, at most p35Slots()
  const out = [];
  for (let i = 0; i < 2; i++) { const k = (P35().abil.eq || [])[i]; if (k && p35KindIx(k) === i && p35AbilUnlocked(k) && out.length < p35Slots()) out.push(k); }
  return out;
}
function p35AbilUnlocked(k) { return !!P35_ABIL[k] && save.unlockedWeapons.includes(k); }
function p35AbilLv(k) { return clamp(((P35().abil || {}).lv || {})[k] | 0 || 1, 1, P35_ABIL_MAX); }
function p35AbilObj(k, L, i) { return { key: k, abil: L, level: p35Fl(k, L), _cd: 1.0 + 0.6 * i }; }   // first casts at 1.0 / 1.6 / 2.2 s
function p35Off() { return !!(window.NOVA && NOVA.p35 && NOVA.p35.off); }
function p35ApplyPlayer(player) {                  // newPlayer hook (A4), after p3ApplyPlayer: abilities here, the caps from B (p35bCaps)
  player.p35of = {}; player.p35tune = {}; player.abil = []; G.p35ex = null;
  if (typeof p35bCaps === 'function') p35bCaps(player);
  if (G.p4Lend) {                                  // Phase 4.3 weekly: the week's lent ability at Lv 5 in 1 slot; the player's own are off
    const k = G.p4Lend.abil; if (k && P35_ABIL[k]) player.abil.push(p35AbilObj(k, G.p4Lend.lv, 0));
  } else if (G.metaOn !== false && !p35Off()) {    // ★ PURE (meta off) switches abilities off, like every coin upgrade; clean runs keep them
    for (const k of p35Eq()) player.abil.push(p35AbilObj(k, p35AbilLv(k), player.abil.length));
  }
  p35DrawTray(player);
}
let p35TrayT = 0;
function p35AbilityTick(dt) {                      // updateWeapons hook (A3), after the weapon loop: never in the menu or a level-up
  const p = G.player;
  if (p && p.abil) for (const a of p.abil) {
    const def = WEAPONS[a.key]; if (!def) continue;
    a._cd -= dt; if (a._cd > 0) continue;
    a._cd = p35AbilCd(a, p);                       // uniqueFire may shorten it (0.3 s retry with no target, Focus ×0.85)
    const n = p35TuneN(p, a.key), dm = p.damageMult;
    p.damageMult = dm * p35DmgK(a.abil) * (1 + P35_TUNE.dmg * n);   // hazards (meteor, black hole) keep the value from the cast
    DSRC = a.key;                                  // kills and damage book to the ability's key (rec.kill / rec.dmg)
    try { uniqueFire(a, def, p); } finally { p.damageMult = dm; DSRC = null; }
    if (n && a.key === 'chrono') { if (G.var && G.var.chrono) G.hasteT = (G.hasteT || 0) + P35_TUNE.chrono * n; else G.slowT += P35_TUNE.chrono * n; }
    if (n && a.key === 'goldrush') G.goldRush = (G.goldRush || 0) + P35_TUNE.goldrush * n;
  }
  p35TrayT += dt; if (p35TrayT >= 0.1) { p35TrayT = 0; p35DrawTray(p); }   // the HUD tray at 10 Hz, no per-frame DOM writes
}
function p35DrawTray(p) {                          // HUD #abilTray: 1-2 icons under the XP bar with a conic cooldown sweep
  const el = $('abilTray'); if (!el) return;
  const A = (p && p.abil) || [], sig = A.map(a => a.key + '.' + wIcon(a.key)).join(',');
  if (el.dataset.sig !== sig) {
    el.dataset.sig = sig; el.classList.toggle('hidden', !A.length);
    el.innerHTML = A.map(a => `<span class="abil-ic ab-${P35_KIND[a.key]}" title="${WEAPONS[a.key].name}">${ico(wIcon(a.key), 16)}</span>`).join('');
  }
  for (let i = 0; i < A.length; i++) {
    const c = el.children[i]; if (!c) continue;
    const f = clamp(A[i]._cd / (p35AbilCd(A[i], p) || 1), 0, 1);
    c.style.setProperty('--cd', Math.round(f * 100) + '%'); c.classList.toggle('ready', f <= 0);
  }
}
function p35RunLogFields() {                       // rlRecord (run log v4, 10.4): abilities, caps, pool, passives, Overflow, exhaustion
  const p = G.player || {}, of = p.p35of || {}, sl = p.statLvl || {};
  return {
    abil: (p.abil || []).map(a => [a.key, a.abil | 0, p35TuneN(p, a.key)]),
    caps: [p.slotCap | 0, p.pCap | 0],             // pCap is B's (0 before the passive cap exists)
    pool: P35_WEAPONS.filter(p35InPool).length,
    pass: typeof p35bPassCount === 'function' ? p35bPassCount(p) : Object.keys(sl).filter(k => sl[k] > 0).length,
    of: Object.keys(of).reduce((n, k) => n + (of[k] | 0), 0),
    ex: G.p35ex != null ? G.p35ex : null,
  };
}

// unlock (A7) and its popup line (A5)
let p35AutoEq = null;                              // the last auto-equip, for showWeaponUnlock
function p35OnAbilityUnlock(k) {                   // claimQuest after the unlock (A7): Lv 1, and equipped if the slot of its kind is free
  if (!P35_ABIL[k]) return;
  const P = P35(), eq = P.abil.eq, i = p35KindIx(k); p35AutoEq = null;
  if (!P.abil.lv[k]) P.abil.lv[k] = 1;
  if (eq[i] || (p35Slots() < 2 && eq[1 - i])) return;
  eq[i] = p35AutoEq = k;
  toast(ico(wIcon(k), 15) + ' <b>' + WEAPONS[k].name + '</b> equipped', 1800);
}
function p35UnlockLine(k) {
  return p35AutoEq === k ? 'Equipped as your ' + P35_KIND_NAME[P35_KIND[k]].toLowerCase() + ' ultimate' : 'Equip it in Loadout';
}

// Loadout → Ultimates tiles (A9) and the picker sheet #abilPick
function p35Gate() {                               // purchases that store into save.p35 wait for a finished 2.2 migration
  if (p35Ok()) return true;
  toast(ico('lock', 14) + ' Restart NOVA to finish the 2.2 update first', 2200); return false;
}
function p35LoadoutAbilities(live) {               // two tiles, weapon left and utility right; with one slot the other tile names the Hardpoint
  const box = $('abilSlots'); if (!box) return;
  const on = p35Eq(), both = p35Slots() > 1, none = !P35_ABIL_KEYS.some(p35AbilUnlocked);
  const off = live ? G.metaOn === false : save.useMeta === false, dis = live ? ' disabled' : '';
  const tile = (kd, cls, go, ic, body) => `<button type="button" class="abil-tile ab-${kd}${cls}" data-abt="${go}"${dis}><i class="ab-kind">${P35_KIND_NAME[kd]}</i>${ic}${body}</button>`;
  box.innerHTML = none ? `<button type="button" class="abil-tile first" data-abt="quest"${dis}>${ico('quests', 22)}<small>None yet · finish a track in Missions</small></button>`
    : P35_KINDS.map((kd, i) => {
      const k = on.find(x => P35_KIND[x] === kd), V = k && P3_VARIANTS[k], von = !!V && isUnlocked('variant', k) && !!(save.varSel || {})[k];
      if (k) return tile(kd, ' eq', i, ico(von ? V.icon : WEAPONS[k].icon, 24), `<b>${WEAPONS[k].name}</b><small>Lv ${p35AbilLv(k)}</small>${von ? `<small class="v">${V.short} ✓</small>` : ''}`);
      if (!both && on.length) return tile(kd, ' locked', 'hp', ico('lock', 20), `<b>Carry both</b><small>${ico('coin', 11)} ${commas(P35_SLOT_PRICE[1])} · Hardpoints</small>`);
      if (!P35_ABIL_KEYS.some(x => P35_KIND[x] === kd && p35AbilUnlocked(x))) return tile(kd, ' locked', 'quest', ico('quests', 20), '<b>None yet</b><small>Unlock one in Missions</small>');
      return tile(kd, ' empty', i, '<span class="plus">+</span>', '<small>Empty · tap to equip</small>');
    }).join('');
  box.classList.toggle('off', !!off);
  p35CapLine(live);
  const note = $('abilNote');
  if (note) { note.hidden = !off; note.textContent = off ? 'Off in ★ PURE runs.' : ''; }
  if (live && p4Lent()) box.innerHTML = p4WkAbilTile();   // Phase 4 · B: the week's lent ultimate, not the player's own
  if (live) return;                                // mid-run (Pause → Loadout): read-only, #loadoutLiveNote covers it
  box.querySelectorAll('[data-abt]').forEach(b => b.onclick = () => {
    const t = b.dataset.abt;
    if (t === 'hp') p35OpenUpgrades('hp-a1');      // the second slot's own Hardpoint row
    else if (t === 'quest') { renderGoals(); show('goals'); switchGoalTab('quest'); }   // over the Loadout: Back / Escape return to it
    else p35OpenPick(+t);
  });
}
// Loadout → Upgrades over the Loadout (release fix, review F02: #metashop z 31 > #stats 30, so Back / Escape return to the
// Loadout, which redraws on the way back), scrolled to a row (centred, fully in view, flashed) or to a section's heading
function p35OpenUpgrades(anchor) {
  const mb = $('metaBtn'); if (mb && mb.onclick) mb.onclick();
  const el = $(anchor) || $('weaponCodex');
  if (!el) return;
  setTimeout(() => {
    const hd = el.previousElementSibling, row = el.classList.contains('shop-item');
    (row ? el : hd && hd.classList.contains('shop-section') ? hd : el).scrollIntoView({ block: row ? 'center' : 'start' });
    if (row) { el.classList.remove('p35-flash'); void el.offsetWidth; el.classList.add('p35-flash'); }
  }, 30);
}
let p35PickSlot = 0;                               // the kind whose tile was tapped: 0 weapon, 1 utility
function p35OpenPick(i) {
  p35PickSlot = i ? 1 : 0;
  p35RenderPick(); show('abilPick');
}
function p35RenderPick() {                         // both slots: the ultimates of this kind; one slot: all of them, either kind takes it
  const list = $('abilPickList'), head = $('abilPickTitle'); if (!list) return;
  const on = p35Eq(), both = p35Slots() > 1, src = {}, kd = P35_KINDS[p35PickSlot];
  for (const f of QUEST_FIELDS) if (f.weapon) src[f.weapon] = f;
  if (head) head.innerHTML = ico('tempest', 22) + (both ? ' ' + P35_KIND_NAME[kd] + ' ultimate' : ' Your ultimate');
  const row = (k) => {
    const d = WEAPONS[k], own = p35AbilUnlocked(k), at = on.includes(k), L = p35AbilLv(k);
    const btn = !own ? '' : at ? `<button type="button" data-pk="rm" data-pi="${p35KindIx(k)}">Remove</button>` : `<button type="button" class="coincost" data-pk="${k}">Equip</button>`;
    return `<div class="shop-item abil-row${own ? '' : ' locked-item'}${at ? ' here' : ''}"><div class="ic">${ico(wIcon(k), 24)}</div>`
      + `<div class="info"><h4>${d.name}${own ? ` <span class="lvltag ult">Lv ${L}</span>` : ''}${at ? ' <span class="lvltag">Equipped</span>' : ''}</h4>`
      + `<p class="qsub">${own ? p35AbilStats(k, L) : `${ico('lock', 12)} ${src[k] ? questHow(src[k]) : 'Locked'}`}</p></div>${btn}</div>`;
  };
  list.innerHTML = (both ? [kd] : P35_KINDS).map(x => (both ? '' : `<p class="ab-group">${P35_KIND_NAME[x]}</p>`) + P35_ABIL_KEYS.filter(k => P35_KIND[k] === x).map(row).join('')).join('')
    + (both ? '' : `<p class="pane-sub ab-foot">A second slot: ${ico('coin', 12)} ${commas(P35_SLOT_PRICE[1])} in Upgrades → Hardpoints</p>`);
  list.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { if (b.dataset.pk === 'rm') p35Equip(+b.dataset.pi, null); else p35Equip(p35KindIx(b.dataset.pk), b.dataset.pk); hide('abilPick'); SFX.buy(); });
}
function p35Equip(i, k) {                          // equip k (it takes the slot of its kind, and with one slot the only one); null empties kind i. Persists at once.
  const eq = P35().abil.eq;
  if (k != null && !p35AbilUnlocked(k)) return eq.slice();
  const at = k != null ? p35KindIx(k) : i ? 1 : 0;
  eq[at] = k || null; if (k && p35Slots() < 2) eq[1 - at] = null;
  persist();
  if (typeof p4Track === 'function') p4Track('ability_equip', { id: k || 'none', slot: at + 1, lv: k ? p35AbilLv(k) : 0 });   // Phase 4 · A (4.2.2); slot 1 = weapon, 2 = utility
  if (G.state === 'menu' && $('stats') && !$('stats').classList.contains('hidden')) p35LoadoutAbilities(false);
  if (k) toast(ico(wIcon(k), 15) + ' <b>' + WEAPONS[k].name + '</b> · from your next run', 1500);
  return eq.slice();
}

// Upgrades → Ultimates (A6): levels for coins, the variants (same ids, price and toggles), the live numbers of 4.2
function p35AbilStats(k, L) {                      // the numbers at level L, at ×1 damage (the run's damage bonus multiplies them)
  const fl = p35Fl(k, L), dk = p35DmgK(L), cd = p35AbilCd({ key: k, abil: L }, null).toFixed(1) + ' s', r = (x) => Math.round(x);
  switch (k) {
    case 'tempest':     return `Every ${cd} · ${Math.ceil(4 + fl * 2)} chains · ${r((40 + fl * 18) * dk)} damage each`;
    case 'meteor':      return `Every ${cd} · radius ${r(150 + fl * 22)} · ${r((120 + fl * 45) * dk)} damage`;
    case 'singularity': return `Every ${cd} · radius ${r(150 + fl * 22)} · pulls and burns, then implodes for ${r((22 + fl * 8) * dk * 3)}`;
    case 'cryo':        return `Every ${cd} · radius ${r(180 + fl * 26)} · freezes ${(1.6 + fl * 0.35).toFixed(1)} s · ${r((16 + fl * 7) * dk)} damage`;
    case 'chrono':      return `Every ${cd} · slows every enemy for ${(2.5 + fl * 0.5).toFixed(1)} s`;
    case 'annihilate':  return `Every ${cd} · ${r((90 + fl * 45) * dk)} damage to every enemy on screen`;
    case 'goldrush':    return `Every ${cd} · a ${(6 + fl * 1.5).toFixed(1)} s gold rush: bonus gold per kill`;
  }
  return '';
}
// release fix (review F10): the variant line with its live numbers at the ability's level L, at ×1 damage like p35AbilStats
// (p3bVariantFire's formulas at formula level p35Fl, damage × p35DmgK); the old v2.1 texts said "per level" / "(2 + level)"
function p35VarDesc(k, L) {
  const fl = p35Fl(k, L), dk = p35DmgK(L), r = (x) => Math.round(x), V = P3_VARIANTS[k] || {};
  switch (k) {
    case 'tempest':     return `${Math.ceil(2 + fl)} chains · ${r((40 + fl * 18) * dk * 1.9)} damage each (×1.9); the first bolt seeks the toughest enemy in range.`;
    case 'meteor':      return `Up to three smaller meteors, one per dense pack, 0.15 s apart: radius ${r((150 + fl * 22) * 0.6)} · ${r((120 + fl * 45) * dk * 0.45)} damage each.`;
    case 'singularity': return `The hazard pushes enemies away (radius ${r(150 + fl * 22)}) and burns ${r((22 + fl * 8) * dk * 1.3 * 0.25 / 0.18)} a second (×1.3) for 2.2 s; no implosion.`;
    case 'cryo':        return `Radius ${r((180 + fl * 26) * 0.65)} · freezes ${((1.6 + fl * 0.35) * 1.75).toFixed(1)} s · ${r((16 + fl * 7) * dk * 1.5)} damage. Bosses resist: 30% of the freeze, then 2 s immune.`;
    case 'chrono':      return `Instead of slowing enemies, you get fire rate ×1.35 and move speed ×1.2 for ${(2.5 + fl * 0.5).toFixed(1)} s.`;
    case 'annihilate':  return `Hits only the 12 toughest enemies on screen: ${r((90 + fl * 45) * dk * 3)} damage each (×3), every ${(p35AbilCd({ key: k, abil: L }, null) * 0.85).toFixed(1)} s.`;
  }
  return V.desc || '';                             // Insight Rush: no number of its own (the rush lasts as long as the standard one)
}
function p35BuyLevel(k) {
  if (!p35AbilUnlocked(k) || !p35Gate()) return false;
  const L = p35AbilLv(k); if (L >= P35_ABIL_MAX) return false;
  const c = p35AbilCost(L);
  if (save.coins < c) { toast('Not enough ' + ico('coin', 13)); return false; }
  save.coins -= c; P35().abil.lv[k] = L + 1;       // levels are not unlocks: no p3bLog (10.3)
  persist(); refreshWallet(); SFX.buy();
  toast(ico(wIcon(k), 15) + ' <b>' + WEAPONS[k].name + '</b> Lv ' + (L + 1), 1300);
  p35RenderAbilities(); return true;
}
function p35RenderAbilities() {
  const list = $('weaponCodex'); if (!list) return;
  const src = {}; for (const f of QUEST_FIELDS) if (f.weapon) src[f.weapon] = f;
  const eq = p35Eq();
  const row = (k) => {
    const d = WEAPONS[k], owned = p35AbilUnlocked(k), q = src[k], V = P3_VARIANTS[k], L = p35AbilLv(k), at = eq.indexOf(k);
    const has = !!V && isUnlocked('variant', k), on = has && !!(save.varSel || {})[k];
    const status = owned ? `<span class="lvltag ult">Lv ${L}/${P35_ABIL_MAX}</span>${at >= 0 ? ' <span class="lvltag">Equipped</span>' : ''}`
      : `<span class="lvltag">${ico('lock', 12)} LOCKED</span>`;
    const how = owned ? p35AbilStats(k, L)
      : q ? questHow(q) : 'Locked.';
    let vline = '', vrow = '';                      // release fix (review F05): the toggle / buy button gets its own full-width row (.ab-var)
    if (V) {
      vline = `<p class="var-line${owned ? '' : ' dim'}">${ico(V.icon, 15)} <b>Variant · ${V.name}:</b> ${p35VarDesc(k, L)}</p>`;
      if (has) vrow = `<div class="ab-var"><div class="var-tgl" role="group" aria-label="${d.name} behaviour"><button type="button" class="${on ? '' : 'on'}" data-var="${k}" data-v="0">Standard</button>`
        + `<button type="button" class="${on ? 'on' : ''}" data-var="${k}" data-v="1">${V.short}</button></div></div>`;
      else if (owned) { const va = p3bArmed('var:' + k);
        vrow = `<div class="ab-var"><button type="button" data-varbuy="${k}" class="var-buy${va ? ' armed' : ''}" ${save.coins >= VARIANT_PRICE ? '' : 'disabled'}>${va ? '<small>Tap again</small>' : ''}${ico('coin', 13)} ${p3bNum(VARIANT_PRICE)} · ${V.short}</button></div>`; }
    }
    let btn = '';
    if (owned) {
      if (L >= P35_ABIL_MAX) btn = '<button disabled>MAX</button>';
      else { const c = p35AbilCost(L), armed = p3bArmed('ablv:' + k);
        btn = `<button class="coincost${armed ? ' armed' : ''}" data-ablv="${k}" ${save.coins >= c ? '' : 'disabled'}>${armed ? '<small>Tap again</small>' : ''}<span class="ab-next">Lv ${L + 1}</span><span>${ico('coin', 13)} ${commas(c)}</span></button>`; }
    }
    return `<div class="shop-item sw-item ab-item${owned ? '' : ' locked-item'}" id="ab-${k}"><div class="ic">${ico(on ? V.icon : d.icon, 26)}</div>`
      + `<div class="info"><h4>${d.name} ${status}</h4><p>${d.desc}</p><p class="qsub ab-stats">${how}</p>${vline}</div>${btn}${vrow}</div>`;
  };
  list.innerHTML = P35_KINDS.map(kd => `<p class="ab-group">${P35_KIND_NAME[kd]} ultimates</p>` + P35_ABIL_KEYS.filter(k => P35_KIND[k] === kd).map(row).join('')).join('');
  list.querySelectorAll('[data-ablv]').forEach(b => b.onclick = () => {
    const k = b.dataset.ablv;
    p35CoinTap('ablv:' + k, p35AbilCost(p35AbilLv(k)), () => p35BuyLevel(k), p35RenderAbilities);
  });
  list.querySelectorAll('[data-varbuy]').forEach(b => b.onclick = () => { const k = b.dataset.varbuy; p3bArmTap('var:' + k, () => buyVariant(k), renderSpecialWeapons); });
  list.querySelectorAll('[data-var]').forEach(b => b.onclick = () => { if (setVariant(b.dataset.var, b.dataset.v === '1')) SFX.buy(); });
}

// ---- 7.2 Upgrades → Hardpoints (#hpHead + #hpList, after the coin meta): bigger builds in every run. Three rows, all coins.
// w and p add the fourth weapon / passive slot through B's p35bCaps (7.6), as long as the Loadout's switch is on (save.useSlots: with it a run is not clean); a lets a
// weapon and a utility ultimate fly together (p35Slots). Rows of P35_ARM_MIN+ arm then confirm. Logged as unlocks (p3bLog 'hardpoint'), never in P3_KINDS.
const P35_HP_ROWS = [['w', 1], ['p', 1], ['a', 1]];   // the mock's order (7.6): weapons, passives, ultimates
const P35_HP_ICON = { w: 'gun', p: 'gear', a: 'tempest' };
const p35Ord = (n) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
function p35HpStep(t, n) { const b = t === 'a' ? 0 : P35B_CAP[t] - 1; return (b + n) + ' → ' + (b + n + 1); }   // 'w', 1 → "3 → 4"; 'a', 1 → "1 → 2"
function p35HpTitle(t, n) { return (t === 'w' ? 'Weapon' : t === 'p' ? 'Passive' : 'Ultimate') + ' slots <span class="lvltag">' + p35HpStep(t, n) + '</span>'; }
function p35HpNote(t, n) {                         // the line under each row (7.2)
  if (t !== 'a') { const pool = p35PoolKeys().length; return (t === 'w' && p3Rule().slotMax ? 'The ' + SHIPS[save.ship].name + ' carries three at most. ' : t === 'w' && pool <= P35B_CAP.w ? 'You own ' + pool + ' weapons. A new ship brings more. ' : '') + 'A run that uses it is not <b>CLEAN</b>.'; }
  const own = P35_KINDS.filter(kd => P35_ABIL_KEYS.some(k => P35_KIND[k] === kd && p35AbilUnlocked(k)));
  return 'One weapon and one utility at once.' + (own.length > 1 ? '' : own.length ? ' You have no ' + P35_KIND_NAME[own[0] === 'w' ? 'u' : 'w'].toLowerCase() + ' yet.' : ' You have none yet.');
}
function p35RenderHardpoints() {
  const list = $('hpList'); if (!list) return;
  const hp = P35().hp;
  list.innerHTML = P35_HP_ROWS.map(([t, n]) => {
    const have = (hp[t] | 0) >= n, open = (hp[t] | 0) === n - 1, price = P35_HP_PRICE[t][n - 1], id = 'hp:' + t + n;
    const armed = open && p3bArmed(id);
    const right = have ? '<button disabled>OWNED</button>'
      : !open ? `<span class="hp-after">After ${p35HpStep(t, 1)}</span>`
      : `<button data-hp="${t}${n}" class="${armed ? 'armed' : ''}" ${save.coins >= price ? '' : 'disabled'}>${armed ? '<small>Tap again</small>' : ''}${ico('coin', 14)} ${commas(price)}</button>`;
    return `<div class="shop-item hp-item${have ? ' owned' : ''}${!have && !open ? ' hp-wait' : ''}" id="hp-${t}${n}"><div class="ic">${ico(P35_HP_ICON[t], 26)}</div>`
      + `<div class="info"><h4>${p35HpTitle(t, n)}</h4><p>${p35HpNote(t, n)}</p></div>${right}</div>`;
  }).join('');
  list.querySelectorAll('[data-hp]').forEach(b => b.onclick = () => {
    const t = b.dataset.hp.charAt(0), n = +b.dataset.hp.charAt(1);
    p35CoinTap('hp:' + t + n, P35_HP_PRICE[t][n - 1], () => p35BuyHp(t), p35RenderHardpoints);
  });
}
function p35BuyHp(t) {                             // the next tier of t ('w' | 'p' | 'a'); a tier 2 row needs tier 1 (it is the next one)
  if (!P35_HP_PRICE[t] || !p35Gate()) return false;
  const hp = P35().hp, n = (hp[t] | 0) + 1; if (n > P35_HP_PRICE[t].length) return false;
  const price = P35_HP_PRICE[t][n - 1];
  if (save.coins < price) { toast('Not enough ' + ico('coin', 13)); return false; }
  save.coins -= price; hp[t] = n; p3bLog('hardpoint', t + n, 'shop');
  if (typeof p4Track === 'function') p4Track('hardpoint_buy', { t, n });   // Phase 4 · A (4.2.2)
  let msg = t === 'a' ? 'weapon + utility ultimate' : (P35B_CAP[t] + n) + (t === 'w' ? ' weapon' : ' passive') + ' slots in every run';
  if (t === 'a') {                                 // the new slot fills itself like an unlock does (4.1): the best ultimate of the kind that is missing
    const eq = P35().abil.eq, got = [];
    P35_KINDS.forEach((kd, i) => { if (eq[i]) return; let k = null; for (const x of P35_ABIL_KEYS) if (P35_KIND[x] === kd && p35AbilUnlocked(x) && (!k || p35AbilLv(x) > p35AbilLv(k))) k = x; if (k) { eq[i] = k; got.push(WEAPONS[k].name); } });
    msg += got.length ? ' · <b>' + got.join(' + ') + '</b> equipped' : ' at once';
  }
  persist(); refreshWallet(); applyCleanRuleText(); SFX.buy();
  toast(ico(P35_HP_ICON[t], 15) + ' Hardpoints · ' + msg, 1900);
  p3bShopRefresh(); return true;
}
function p35CapLine(live) {                        // 7.6 #capLine under Combat Stats
  const el = $('capLine'); if (!el) return; const h = p35bCapLine(live); el.hidden = !h; el.innerHTML = h || '';
}

// ---- 9.2 / 14.1 step 8: the Starlight paint slot (the Supporter Pack's former 150 gems). The Phase 3 generation loop has
// run before this region loads, so each ship's '.sup' paint is registered here explicitly; the call sits before p3bNorm
// (a hoisted function: it reads only Phase 3 tables), which would otherwise reset a selected Starlight paint to base.
// A ship added later registers its own '.sup' paint the same way (Phase 4.4 grants it to Supporter owners).
function p35PaintsRegister() {
  const S = P3_PAINT_SLOTS.sup = P3_PAINT_SLOTS.sup || { name: 'Starlight', hex: {} };
  for (const ship in SHIPS) {
    if (!S.hex[ship]) S.hex[ship] = '#8fa8ff';
    const id = ship + '.sup';
    if (!P3_PAINTS[id]) P3_PAINTS[id] = { id, ship, slot: 'sup', name: S.name, hex: S.hex[ship] };
  }
  if (P3_PAINT_ORDER.indexOf('sup') < 0) P3_PAINT_ORDER.push('sup');
}
p35PaintsRegister();

// ---- 9.5 the one-time notice #p35Notice: on the first menu after the 2.2 update, for saves with runs >= 1 (the data is
// written by p35Migrate). "Got it" (or Escape / back) sets notice.shown = 1; the data stays for NOVA.p35.check().
const P35_KEPT_NAME = { ff1: 'Fast Forward 1.33×', ff2: 'Fast Forward 1.33× and 1.67×', x2: '×2 Coins', adfree: 'Ad-Free Pass',
  sup: 'Supporter badge + the Starlight paints' };
function p35NoticeHtml(n) {
  const g = n.gems | 0, ships = n.ships && typeof n.ships === 'object' ? n.ships : {}, gf = n.gf || {};
  const sk = Object.keys(ships).filter(k => SHIPS[k] && (ships[k] | 0) > 0), conv = g > 0 || sk.length > 0;
  const plus = (v) => `<b>+${commas(v)} ${ico('coin', 13)}</b>`;
  const el = (Array.isArray(n.earlierLines) ? n.earlierLines : []).filter(x => typeof x === 'string' && x).slice(0, 8).map(p3Esc);
  let body = '';
  if (conv) {                                      // the first block: only for a save that had gems or a gem ship
    const kept = (Array.isArray(n.kept) ? n.kept : []).map(k => P35_KEPT_NAME[k]).filter(Boolean);
    body += `<p class="p35n-lead">NOVA no longer has a premium currency. Everything in the game is earned by playing. Real money only buys passes and speed above real time: never coins, ships, weapons or power.</p>`
      + `<p>Your gems became coins (1 gem = ${P35_R}):</p><ul>`
      + (g > 0 ? `<li><span>Gem balance · ${commas(g)} gems</span>${plus(g * P35_R)}</li>` : '')
      + ((n.earlier | 0) > 0 ? `<li class="p35n-sub"><span>incl. ${commas(n.earlier | 0)} gems refunded earlier ${el.length ? 'for ' + el.join(', ') : '(retired store items)'}</span></li>` : '')   // review F04: part of the balance above, no + of its own
      + sk.map(k => `<li><span>Spent on the ${SHIPS[k].name} · ${commas(ships[k] | 0)} gems<small>(the ${SHIPS[k].name} stays yours)</small></span>${plus((ships[k] | 0) * P35_R)}</li>`).join('')
      + `</ul><p class="sn-total"><span>Total</span>${plus(n.credit | 0)}</p>`
      + (kept.length ? `<p class="sn-kept">Kept: ${kept.join(', ')}.</p>` : '');
  }
  body += `<h3 class="p35n-new">Also new in 2.2</h3><ul class="p35n-list">`
    + `<li>Ultimates are no longer cards: equip them in Loadout, one weapon and one utility. Your unlocks and variants are kept.</li>`
    + `<li>Ships bring weapons to your level-ups.${gf.pool ? ' You keep all ' + P35_WEAPONS.length + ' weapons.' : ''}</li></ul>`;
  return { title: conv ? ico('coin', 22) + ' No more gems' : ico('tempest', 22) + ' Build identity update', body };
}
// release 4.0: the same sheet once more, for a save with flights from before (save.guide.n40). It also stands in for the note of 3.5 whoever never read that one:
// the two kinds of ultimates and the price of the third slot back
function p40NewsHtml(n) {
  const late = !!n && !n.shown, back = late ? n.back | 0 : 0, row = (ic, t, x) => `<li>${ico(ic, 28)}<span><b>${t}</b>${x}</span></li>`;
  return { title: ico('starburst', 22) + ' New in 4.0', body: '<ul class="p40n">' + row('lancer', 'Two forms', 'At level 4 every weapon takes one of two.')
    + row('corona', 'Two evolutions', 'Each form has its own, ' + EVO_TOTAL + ' in all. Their recipes have changed.')
    + row('book', 'A guide', 'How everything works stands in Settings from now on.')
    + (late ? row('tempest', 'Ultimates', 'Each is a weapon or a utility. One of each at most flies with you.') : '') + '</ul>'
    + (back ? '<ul><li><span>The third slot is gone<small>(its price comes back)</small></span><b>+' + commas(back) + ' ' + ico('coin', 13) + '</b></li></ul>' : '') };
}
// release 4.0.2: once more, after the other two (P.n42, p35Fourth)
function p42NewsHtml(n) {
  const row = (ic, t, x) => `<li>${ico(ic, 28)}<span><b>${t}</b>${x}</span></li>`, back = (n || {}).back | 0;
  return { title: ico('starburst', 22) + ' New in 4.0.2', body: '<ul class="p40n">' + row('gun', 'Fewer slots', `Three weapons and three passives fit on board. You keep a fourth of each, and a clean run leaves them at home.`)
    + row('revive', 'Revive', 'A new passive: one more life, two at most.') + row('ban', 'Banish', 'It throws out a card instead of picking one.')
    + row('orbit', 'Orbs and Nova', 'Both evolve with another passive now.') + row('boss', 'Bosses', 'Each has its own way in and its own fall. Settings turns the show off.') + '</ul>'
    + (back ? '<ul><li><span>Slots beyond the fourth<small>(their price comes back)</small></span><b>+' + commas(back) + ' ' + ico('coin', 13) + '</b></li></ul>' : '') };
}
let P35_UP = 'notice';                             // which of the three notes is on the sheet
function p35ShowNews(force) {
  if (!force && !p35Ok()) return false; const n42 = P35().n42;
  if (force ? force === 'n42' : save.guide.n40) {
    if (!force && (!n42 || n42.shown)) return false; const el = $('p35Notice');
    if (!force && G.state !== 'menu') { setTimeout(() => { try { p35ShowNews(); } catch (_) {} }, 2000); return false; }
    const h = p42NewsHtml(n42); $('p35NoticeTitle').innerHTML = h.title; $('p35NoticeBody').innerHTML = h.body; P35_UP = 'n42'; show('p35Notice'); el.scrollTop = 0; return true;
  }
  const el = $('p35Notice'), t = $('p35NoticeTitle'), body = $('p35NoticeBody'); if (!el || !t || !body) return false;
  if (!force && G.state !== 'menu') { setTimeout(() => { try { p35ShowNews(); } catch (_) {} }, 2000); return false; }
  const h = p40NewsHtml(P35().n35); t.innerHTML = h.title; body.innerHTML = h.body; P35_UP = 'n40';
  show('p35Notice'); el.scrollTop = 0; return true;
}
function p35ShowNotice(force) {                    // → true when shown; force (tests, shot.js) ignores shown and the menu wait
  const n = P35().notice;
  if (!force && (!n || typeof n !== 'object' || n.shown)) return p35ShowNews();
  if (!n || typeof n !== 'object' || (!force && !p35Ok())) return false;
  const el = $('p35Notice'), t = $('p35NoticeTitle'), body = $('p35NoticeBody'); if (!el || !t || !body) return false;
  if (!force && G.state !== 'menu') { setTimeout(() => { try { p35ShowNotice(); } catch (_) {} }, 2000); return false; }   // a run is up: after it
  const h = p35NoticeHtml(n); t.innerHTML = h.title; body.innerHTML = h.body; P35_UP = 'notice';
  show('p35Notice'); el.scrollTop = 0; return true;
}
function p35NoticeDone() {
  if (!p35Ok()) return; const n = P35()[P35_UP === 'n40' ? 'n35' : P35_UP]; if (n && typeof n === 'object') n.shown = 1;      // P35_UP 'n42' is its own field
  if (P35_UP === 'n40') save.guide.n40 = 1; persist();
}
(function p35NoticeWire() {                        // the [data-close] wiring (boot) hides the sheet; this listener records the dismissal
  const b = $('p35NoticeOk'); if (b) b.addEventListener('click', p35NoticeDone);
})();

// ---- 9.3 the Store: Supply Crates (unchanged) · Fast Forward (coins, or the pack) · Passes and packs.
// One currency, coins, earned by playing. Money buys only the passes and the Fast Forward Pack (all simulated). Owner
// decision 2026-12-18: no coins are ever sold. ×2 Coins left the Store (owners keep it: save.p2w.coinDoubler, the Loadout
// switch and the clean-run rule are unchanged) and the Free Coins row is gone; the retired note tells owners they keep it.
const P35_FF_PRICE = [40000, 120000];             // Fast Forward 1.33× / 1.67× in coins (1.67× needs 1.33×)
const P35_BOOSTS = [   // the USD price lives in P4_CATALOG (Phase 4 · A, 4.1.3)
  { key:'ffPack', sku:'nova.ffpack', icon:'fastforward', name:'Fast Forward Pack',
    desc:'1.33× and 1.67×. Harder, not stronger.',
    ownDesc:'Adds 1.67×. Harder, not stronger.' },   // release fix (review F13): a 1.33× owner
];
function p35GrantSupporterPaints() { let n = 0; for (const ship in SHIPS) if (grantUnlock('paint', ship + '.sup', 'supporter')) n++; return n; }
function p35BuyFF(t) {                             // Fast Forward tier t (1 = 1.33×, 2 = 1.67×) for coins
  const sp = save.p2w.speedPlus | 0, price = P35_FF_PRICE[t - 1];
  if (sp >= t || (t === 2 && sp < 1) || save.coins < price) return false;
  save.coins -= price; save.p2w.speedPlus = t;
  if (typeof p4FfBase === 'function') p4FfBase(t);            // Phase 4 · A (4.1.4): a coin tier is owned without the pack (ffBase)
  save.speedSel = speedTopOwned(); updateSpeedBtn();          // the new top speed is selected, as before
  persist(); refreshWallet(); SFX.buy();
  toast(ico('fastforward', 14) + ' Fast Forward ' + (t === 1 ? '1.33×' : '1.67×') + ' unlocked', 1600);
  return true;
}
function p35BuyMoney(d) {                          // the Store's entry point for a real-money product (9.3): Phase 4 · A's p4Buy (4.1.13)
  return typeof p4Buy === 'function' && d ? p4Buy(p4StoreSku(d)) : null;
}
function p35StoreOwned(key) {
  const p = save.p2w || {};
  return key === 'adFree' ? !!(save.adFree || save.supporter) : key === 'supporter' ? !!save.supporter
    : key === 'ffPack' ? (p.speedPlus | 0) >= 2 : false;
}
function p35RenderStore() {                        // renderP2W / renderIAP delegate here (the menu Store button calls both)
  const row = (id, ic, h, body, btn) =>
    `<div class="shop-item"${id ? ` id="${id}"` : ''}><div class="ic">${ico(ic, 26)}</div><div class="info"><h4>${h}</h4>${body}</div>${btn}</div>`;
  const ff = $('p2wList');
  if (ff) {
    const sp = save.p2w.speedPlus | 0, txt = 'Harder, not stronger.';
    ff.innerHTML = [1, 2].map(t => {
      const owned = sp >= t, price = P35_FF_PRICE[t - 1], needs = t === 2 && sp < 1, armed = !owned && p3bArmed('ff:' + t);
      const btn = owned ? '<button disabled>OWNED</button>' : needs ? `<button disabled>${ico('lock', 13)} 1.33× first</button>`
        : `<button data-p35ff="${t}" class="coincost${armed ? ' armed' : ''}" ${save.coins >= price ? '' : 'disabled'}>${armed ? '<small>Tap again</small>' : ''}${ico('coin', 14)} ${commas(price)}</button>`;
      return row('', 'fastforward', 'Fast Forward ' + (t === 1 ? '1.33×' : '1.67×') + (owned ? ' <span class="lvltag">OWNED</span>' : ''),
        `<p>${txt}</p>` + (sp >= 1 ? '' : '<button type="button" class="p35-link" data-p35pack>or get both in the Fast Forward Pack</button>'), btn);   // review F13: not once 1.33× is owned
    }).join('');
    ff.querySelectorAll('[data-p35ff]').forEach(b => b.onclick = () => {
      const t = +b.dataset.p35ff;
      p35CoinTap('ff:' + t, P35_FF_PRICE[t - 1], () => { const ok = p35BuyFF(t); p35RenderStore(); return ok; }, p35RenderStore);
    });
    ff.querySelectorAll('[data-p35pack]').forEach(b => b.onclick = () => {
      const el = $('p35pack'); if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      el.classList.remove('p35-flash'); void el.offsetWidth; el.classList.add('p35-flash');
    });
  }
  const pass = $('iapList');
  if (pass && typeof p4RenderPasses === 'function') p4RenderPasses(pass);   // Phase 4 · A (4.1.5): passes, the pack, PENDING, ···, Restore
  refreshWallet();
}
function p35Give(kind, id) {                       // NOVA.p35.give (11, tests and bot profiles): 'ship' | 'ability' | 'hp' ('w'|'p'|'a') | 'pool' (key or 'all')
  const P = P35();
  if (kind === 'ship' && SHIPS[id] && !save.ships.includes(id)) save.ships.push(id);
  else if (kind === 'ability' && P35_ABIL[id] && !save.unlockedWeapons.includes(id)) { save.unlockedWeapons.push(id); p35OnAbilityUnlock(id); }
  else if (kind === 'hp' && /^[wpa]$/.test(id)) P.hp[id] = Math.min(P35_HP_PRICE[id].length, (P.hp[id] | 0) + 1);
  else if (kind === 'pool') for (const k of (id === 'all' ? P35_WEAPONS : [id])) { if (P35_WEAPONS.includes(k) && !P.pool.includes(k)) P.pool.push(k); }
  if (p35Ok()) persist();
  return p35State();
}
function p35SetLevel(k, L) {                       // NOVA.p35.level (tests): sets an unlocked ability's level 1-10
  if (!p35AbilUnlocked(k)) return null;
  P35().abil.lv[k] = clamp(L | 0 || 1, 1, P35_ABIL_MAX); if (p35Ok()) persist();
  return P35().abil.lv[k];
}
function novaPhase35Exports() {
  if (!window.NOVA) return;
  NOVA.p35 = {
    state: p35State, check: p35Check, backup: p35Backup,
    tables: () => ({ R: P35_R, GE_K: P35_GE_K, GE_FLOOR: P35_GE_FLOOR, REF_MIN: P35_REF_MIN, REF_MAX: P35_REF_MAX,
      LOGIN_GE: LOGIN_REWARDS.map(r => Object.assign({}, r)), FIRST_CLEAR_GE: FIRST_CLEAR.ge, FIRST_CLEAR_MIN: FIRST_CLEAR.min,
      SHIP_PRICE: Object.keys(SHIPS).reduce((o, k) => { o[k] = SHIPS[k].cost | 0; return o; }, {}), FF_PRICE: P35_FF_PRICE.slice(), ARM_MIN: P35_ARM_MIN, ARM_SHARE: P35_ARM_SHARE,
      SHIP_WEAPONS: JSON.parse(JSON.stringify(P35_SHIP_WEAPONS)), ABIL: JSON.parse(JSON.stringify(P35_ABIL)), ABIL_COST: p35AbilCost,
      ABIL_DMG_K: P35_ABIL_DMG_K, ABIL_MAX: P35_ABIL_MAX, KIND: Object.assign({}, P35_KIND), SLOT3: P35_SLOT3, TUNE: Object.assign({}, P35_TUNE), SLOT_PRICE: P35_SLOT_PRICE.slice(),
      HP_PRICE: JSON.parse(JSON.stringify(P35_HP_PRICE)) }),
    coins: (ge, min) => p35Coins(ge, min), onRunLogged: p35OnRunLogged,   // adLeft / claimAd: retired with Free Coins (2026-12-18)
    renderStore: p35RenderStore, buyFF: p35BuyFF, FF_PRICE: P35_FF_PRICE, BOOSTS: P35_BOOSTS, ARM_MIN: P35_ARM_MIN,
    inPool: (k) => p35InPool(k), pool: () => p35PoolKeys(), SHIP_WEAPONS: P35_SHIP_WEAPONS,
    give: p35Give, equip: (slot, k) => p35Equip(slot, k == null ? null : k), level: p35SetLevel,
    abil: () => (G.player && G.player.abil && G.state !== 'menu') ? G.player.abil
      : p35Eq().map(k => ({ key: k, abil: p35AbilLv(k), level: p35Fl(k, p35AbilLv(k)) })),
    abilCd: (k, L, fr) => p35AbilCd({ key: k, abil: L | 0 || 1 }, { fireRateMult: fr || 1 }), abilStats: p35AbilStats, varDesc: p35VarDesc,
    openPick: p35OpenPick, renderAbilities: p35RenderAbilities, off: false,
    buyHp: p35BuyHp, renderHardpoints: p35RenderHardpoints, hp: () => Object.assign({}, P35().hp),
    showNotice: (force) => p35ShowNotice(!!force), showNews: (force) => p35ShowNews(force === 'n42' ? force : !!force), noticeHtml: (n) => p35NoticeHtml(n || P35().notice || {}),
    setRef: (n) => { const P = P35(); P.ref = p35Int(n, P35_REF_MIN, P35_REF_MAX); if (p35Ok()) persist(); return P.ref; },
    migrate: (obj, log) => {                       // dry run on a plain object (saves.js): storage untouched
      const o = obj && typeof obj === 'object' ? obj : save;
      if (o.p35v === 1) { const c = JSON.parse(JSON.stringify(o)), c0 = +o.coins || 0; p35Repair(c); return { save: c, credits: { gems: (+c.coins || 0) - c0, ships: {}, earlier: 0, total: (+c.coins || 0) - c0 }, notice: null }; }
      return p35Migrate(o, { log: Array.isArray(log) ? log : rlRead(), today: todayStr(), failAt: NOVA.p35 && NOVA.p35.__failAt });
    },
    __failAt: null,
  };
  if (typeof p35bExports === 'function') p35bExports();   // Phase 3.5 · B: NOVA.p35b (11)
}
p35Norm();
setTimeout(() => { try { p35ShowNotice(); } catch (_) {} }, 1500);   // 9.5: the first menu after the update (the v2 store notice's slot)
// ===== end PHASE 3.5 · A =====

// ===== PHASE 3.5 · B =====
// Per-run caps (Hardpoints, spec 7), late hands (Overflow and Ability Tune, 7.4), the pause build strip, the Build view and
// the combination guide (8). Edits outside this region are one-line hooks (B1-B6, B8, B11, the lock and refill hooks).

// ---- 7.1 / 7.6 per-run caps. Owner, 2027-01-01 (release 4.0.2): 3 + 3, and a Hardpoint each for the fourth; before that 4 + 4, up to 6 + 6.
const P35B_CAP = { w: 3, p: 3 }, P35B_CAP_MAX = 4;  // what every run has (★ PURE and CLEAN runs stay at it), and the most a run ever has
const P35B_CAP_WEEKLY = 4;                         // Phase 4.3 weekly (G.p4Lend): a fixed 4 + 4
const P35B_CAP_MIN_W = 2;                          // Twin Core doesn't take the weapon cap below 2
function p35bCapsFor(rule, pure, weekly) {        // → { w, p } at run start: base + Hardpoints (unless the Loadout leaves them at home); a ship rule's slotMax is the most weapons it carries
  const hp = P35().hp || {}, cap = (t) => (weekly ? P35B_CAP_WEEKLY : P35B_CAP[t] + (!pure && save.useSlots !== false ? clamp(hp[t] | 0, 0, 1) : 0));
  return { w: Math.min(cap('w'), (rule && rule.slotMax) || P35B_CAP_MAX), p: cap('p') };
}
function p35bCaps(player) {                        // p35ApplyPlayer (newPlayer, after p3ApplyPlayer): the run's caps
  const c = p35bCapsFor(p3RunRule(), G.metaOn === false, !!G.p4Lend);
  player.slotCap = c.w; player.pCap = c.p;
  G.p35bTab = 'build';                             // the Build view's tab, remembered for this run (8.2)
}
function p35bLive(p) { return !!p && p === G.player && G.state !== 'menu'; }
function p35bPassives(p) { const sl = (p && p.statLvl) || {}; return Object.keys(sl).filter(k => sl[k] > 0); }
function p35bPassCount(p) { return p35bPassives(p).length; }   // one slot per distinct stat card, however many stacks (7.3)
function p35bPoolLeft(p) {                         // pool weapons a new-weapon card could still bring: not held, not banished
  const B = p35bLive(p) && G.banished ? G.banished : null;
  return P35_WEAPONS.filter(k => p35InPool(k) && !(p && getW(p, k)) && !(B && B.has('wn.' + k))).length;
}
function p35bCapsInfo(p) {                         // NOVA.p35b.caps(p?): the live run's caps, else what the next run starts with
  p = p || (G.state !== 'menu' ? G.player : null);
  const pool = P35_WEAPONS.filter(p35InPool).length;
  if (p && p.pCap) return { w: p.slotCap | 0, p: p.pCap | 0, wHeld: p.weapons.length, pHeld: p35bPassCount(p), pool, poolLeft: p35bPoolLeft(p) };
  const c = p35bCapsFor(p3Rule(save.ship), save.useMeta === false, false);
  return { w: c.w, p: c.p, wHeld: 0, pHeld: 0, pool, poolLeft: pool };
}
function p35bCapLine(live) {                       // A's p35CapLine draws this under Combat Stats (#capLine, 7.6)
  const pl = live && G.player && G.player.pCap ? G.player : null;
  const c = pl ? { w: pl.slotCap, p: pl.pCap } : p35bCapsFor(p3Rule(save.ship), save.useMeta === false, false);
  const pure = live ? G.metaOn === false : save.useMeta === false, a = p35Slots();
  return `${pl ? 'This run' : 'Every run'}: ${c.w} weapons · ${c.p} passives · ${pure ? 'ultimates off' : a + (a === 1 ? ' ultimate' : ' ultimates')}`;
}

// ---- 7.1 / 7.6 the passive gate (cardPool B1), the level-up slot line (B5) and the card tags (B4)
function p35bPassOk(p, key) {                      // a stat card for a passive you don't hold needs a free passive slot
  if (!p || !p.pCap || (p.statLvl[key] | 0) > 0) return true;
  return p35bPassCount(p) < p.pCap;
}
function p35bSlotLine(queued) {                    // #luSub during a run: "Weapons 3/4 · Passives 4/4 · full" (+ " · 2 upgrades queued")
  const p = G.player; if (!p || !p.pCap) return queued > 1 ? queued + ' upgrades queued' : '';
  const chip = (t, n, cap) => n >= cap ? `<b class="p35b-full">${t} ${n}/${cap} · full</b>` : `${t} ${n}/${cap}`;
  return `<span class="p35b-slots">${chip('Weapons', p.weapons.length, p.slotCap)} · ${chip('Passives', p35bPassCount(p), p.pCap)}</span>` +
    (queued > 1 ? ` <span class="p35b-q">· ${queued} upgrades queued</span>` : '');
}
function p35bTag(c, tag) {                         // the slot a card takes: a new passive, or a new weapon into the last free slot
  const p = G.player; if (!c || !p || !p.pCap) return tag;
  if (c.kind === 'stat' && !((p.statLvl[c.key] | 0) > 0)) return 'NEW\u00a0PASSIVE' + (/ · ×/.test(tag) ? tag.slice(tag.indexOf(' · ×')) : '');
  if (c.kind === 'wnew' && WEAPONS[c.key] && !WEAPONS[c.key].unique && p.weapons.length + 1 >= p.slotCap) return 'NEW WEAPON · LAST SLOT';
  return tag;
}

// ---- 7.4 late cards: dealt when the regular pool can't fill the hand (rollCards B2), before the fillers; from wave 31 an
// Ability Tune card can also come in a regular hand (p35bTuneDeal, below).
// Overflow: a held passive at its stack cap, again at P35B_OF_K of its value, up to ceil(max / 2) extra stacks (p.p35of).
// Ability Tune: an equipped ability, +25% damage and −8% cooldown per stack (A's tick, P35_TUNE), max 3 (p.p35tune).
// Neither takes a slot or writes statLvl. They can be locked and skipped, never banished (p2Banishable is unchanged).
const P35B_OF_K = 0.5;                             // Overflow value vs the card (tuning 0.4-0.6, 12.5)
const P35B_LATE_W = 2;                             // weight of each late card in the hand draw
const P35B_OF = {                                  // the full card's increment: add (+v) or mul (×(1 + (v − 1)·K)). Excluded: Multishot,
  dmg:     { v: 0.18 }, fire: { v: 0.14 }, speed: { m: 1.12 }, hp: { v: 30 }, regen: { v: 0.8 },   // Precision, amplifiers, trade-off cards
  range:   { v: 0.20 }, knock: { v: 0.3 }, magnet: { m: 1.45 }, xp: { v: 0.20 }, haste2: { v: 0.08, m: 1.08 }, critdmg: { v: 0.35 },
};
function p35bOfVal(key, p) {                       // { v, m } of one Overflow stack (release 2.5: v × the ship's factor, like the card itself)
  const O = P35B_OF[key] || {}, K = P35B_OF_K, s = STAT_UPS.find(x => x.key === key);
  return { v: (O.v || 0) * K * (s && s.k ? gk(p, s.k) : 1), m: O.m ? 1 + (O.m - 1) * K : 1 };
}
function p35bNum(x) { return String(Math.round(x * 100) / 100); }   // release fix (review F08): 2 decimals when needed (Knockback +0.15, was +0.2)
function p35bOfDesc(key, p) {                      // the card's text at Overflow value
  const o = p35bOfVal(key, p), pc = (x) => p35bNum(x * 100) + '%';
  switch (key) {
    case 'dmg':     return '+' + pc(o.v) + ' damage';
    case 'fire':    return '+' + pc(o.v) + ' fire rate';
    case 'speed':   return '+' + pc(o.m - 1) + ' move speed';
    case 'hp':      return '+' + p35bNum(o.v) + ' max HP & heal';
    case 'regen':   return '+' + p35bNum(o.v) + ' HP/sec regen';
    case 'range':   return '+' + pc(o.v) + ' firing range';
    case 'knock':   return '+' + p35bNum(o.v) + ' knockback force';
    case 'magnet':  return '+' + pc(o.m - 1) + ' pickup range';
    case 'xp':      return '+' + pc(o.v) + ' XP gain';
    case 'haste2':  return '+' + pc(o.v) + ' fire & +' + pc(o.m - 1) + ' speed';
    case 'critdmg': return '+' + pc(o.v) + ' crit damage; non-crit hits −' + pc(0.05 * P35B_OF_K);
  }
  return '';
}
function p35bOfApply(p, key) {                     // one Overflow stack (the card's own apply at P35B_OF_K)
  const o = p35bOfVal(key, p);
  switch (key) {
    case 'dmg':     p.damageMult += o.v; break;
    case 'fire':    p.fireRateMult += o.v; break;
    case 'speed':   p.moveSpeed *= o.m; break;
    case 'hp':      p.maxHp += o.v; p.hp = Math.min(p.maxHp, p.hp + o.v); break;
    case 'regen':   p.regen += o.v; break;
    case 'range':   p.rangeMult += o.v; break;
    case 'knock':   p.knockback += o.v; break;
    case 'magnet':  p.pickupRange *= o.m; break;
    case 'xp':      p.xpMult += o.v; break;
    case 'haste2':  p.fireRateMult += o.v; p.moveSpeed *= o.m; break;
    case 'critdmg': p.critMult += o.v; p.p35lf = (p.p35lf || 0) + P35B_OF_K; break;   // rollDamage: non-crit −5% per Lethal Focus stack
  }
}
function p35bTuneDesc(key) {
  const T = P35_TUNE, cd = '−' + p35bNum(T.cd * 100) + '% cooldown';
  if (key === 'chrono') return '+' + p35bNum(T.chrono) + ' s ' + (G.var && G.var.chrono ? 'haste' : 'slow') + ' per cast, ' + cd;
  if (key === 'goldrush') return '+' + p35bNum(T.goldrush) + ' s rush per cast, ' + cd;
  return '+' + p35bNum(T.dmg * 100) + '% damage, ' + cd;
}
function p35bIsLate(c) { return !!c && (c.kind === 'overflow' || c.kind === 'abtune'); }
function p35bOfOff() { return !!(window.NOVA && NOVA.p35b && NOVA.p35b.ofOff); }   // tests, the bot (--overflow off): no Overflow dealt
function p35bLateFor(p, kind, key) {               // the late card (kind, key) if it can be dealt now, else null
  if (!p || !p.statLvl) return null;
  if (kind === 'overflow') {
    if (p35bOfOff()) return null;
    const s = STAT_UPS.find(x => x.key === key); if (!s || !P35B_OF[key]) return null;
    const n = ((p.p35of || {})[key]) | 0, cap = Math.ceil(s.max / 2);
    if ((p.statLvl[key] | 0) < s.max || n >= cap) return null;
    return { kind, key, weight: P35B_LATE_W, icon: s.icon, title: 'Overflow · ' + s.title, desc: p35bOfDesc(key, p) + ' (half value, past the cap)', chipK: statChip(s, p),
             tag: 'OVERFLOW ' + (n + 1) + '/' + cap };
  }
  if (kind === 'abtune') {
    const d = WEAPONS[key]; if (!d || !(p.abil || []).some(a => a.key === key)) return null;
    const n = p35TuneN(p, key); if (n >= P35_TUNE.max) return null;
    return { kind, key, weight: P35B_LATE_W, icon: wIcon(key), title: d.name + ' Tune', desc: p35bTuneDesc(key), tag: 'ULTIMATE TUNE ' + (n + 1) + '/' + P35_TUNE.max };
  }
  return null;
}
function p35bLateAll(p) {                          // every late card dealable now: Overflow (STAT_UPS order), then Ability Tune (slot order)
  const out = [];
  for (const s of STAT_UPS) { const c = p35bLateFor(p, 'overflow', s.key); if (c) out.push(c); }
  for (const a of (p && p.abil) || []) { const c = p35bLateFor(p, 'abtune', a.key); if (c) out.push(c); }
  return out;
}
function p35bLateCards(p, chosen, exclude) {       // rollCards B2: weighted order, none already in the hand or excluded
  const have = new Set((chosen || []).map(cardId));
  const bag = p35bLateAll(p).filter(c => !have.has(cardId(c)) && !(exclude && exclude.has(cardId(c))));
  const out = []; while (bag.length) out.push(weightedTake(bag));
  return out;
}
function p35bLateValid(c) {                        // a locked late card at the next level-up: still dealable? (fresh text: stacks may have moved)
  const f = p35bLateFor(G.player, c.kind, c.key); if (!f) return false;
  Object.assign(c, f); return true;
}
function p35bApply(c) {                            // applyCardEffect B3: true when c was a late card
  if (!p35bIsLate(c)) return false;
  const p = G.player; if (!p || !p35bLateFor(p, c.kind, c.key)) return true;
  if (!p.p35of) p.p35of = {}; if (!p.p35tune) p.p35tune = {};
  if (c.kind === 'overflow') { p35bOfApply(p, c.key); p.p35of[c.key] = (p.p35of[c.key] | 0) + 1; }
  else p.p35tune[c.key] = Math.min(P35_TUNE.max, (p.p35tune[c.key] | 0) + 1);
  return true;
}
CARD_ABBR.overflow = 'ov'; CARD_ABBR.abtune = 'at';  // B6: cardId ov.dmg / at.meteor (run log, banish and lock ids)
P2_CAT.overflow = 'stat'; P2_CAT.abtune = 'abil';    // B6: p2RealLevelUp categories (late cards are real decisions)

// ---- 7.4 from wave 31 (Phase 3.5 follow-up, 2026-12-20; spec 18.4): Ability Tune also enters the regular hands, so the
// equipped abilities keep scaling in the last sector (12.3 late-run scaling). Every dealt hand (p2DealHand: the hand and each
// reroll) deals each equipped ability with Tune stacks left with chance P35B_TUNE_P, at most one Tune card per hand. The Tune
// card takes the place of the hand's lightest card (the early-weapon guarantee's rule), never the locked card, and it stays a
// choice. Before P35B_TUNE_W0 no random is drawn, so a run deals exactly as before up to wave 31.
const P35B_TUNE_W0 = 31;                           // the first wave whose regular hands may hold an Ability Tune card
const P35B_TUNE_P = 0.2;                           // deal chance per equipped ability with stacks left, per dealt hand (tuned, 18.4)
function p35bSwapIn(hand, c, lk) {                 // c takes the place of the lightest card (the first on ties), never the locked card
  let li = -1;
  for (let i = 0; i < hand.length; i++) { if (lk && hand[i] === lk) continue; if (li < 0 || (hand[i].weight || 0) < (hand[li].weight || 0)) li = i; }
  if (li >= 0) hand[li] = c;
  return li >= 0;
}
function p35bTuneDeal(p, hand, lk) {               // from wave 31: at most one Ability Tune card into a dealt hand
  if ((G.wave | 0) < P35B_TUNE_W0 || hand.some(c => c && c.kind === 'abtune')) return false;
  const have = new Set(hand.map(cardId)), opts = [];
  for (const a of p.abil || []) { const c = p35bLateFor(p, 'abtune', a.key); if (c && !have.has(cardId(c))) opts.push(c); }
  if (!opts.length) return false;
  const i = Math.floor(Math.random() / P35B_TUNE_P);   // one draw per hand: the i-th ability (slot order), P35B_TUNE_P each
  return i < opts.length && p35bSwapIn(hand, opts[i], lk);
}
// ---- 8.1 one-category hands (Phase 3.5 follow-up, 2026-12-20; spec 18.4): a dealt hand whose cards are all of one category
// (the cadence metric's categories, p2RealLevelUp) swaps its lightest card (never the locked one) for a card of another
// category: a regular pool card the draw passed over, else a late card (in practice an Ability Tune for an equipped ability
// with stacks left; Overflow counts as a stat card). A hand that already holds two categories draws no random and is unchanged.
function p35bCat(c) {                              // the card's category in p2RealLevelUp; null for fillers and forks
  if (!c || isFiller(c) || c.kind === 'fork') return null;
  if (c.kind === 'stat') { const s = STAT_UPS.find(x => x.key === c.key); return s && (s.amp || s.key === 'critdmg') ? 'amp' : 'stat'; }
  return P2_CAT[c.kind] || c.kind;
}
function p35bOneCat(p, hand, lk) {                 // true when a card was swapped in
  const cats = new Set(); for (const c of hand) { const k = p35bCat(c); if (k) cats.add(k); }
  if (cats.size !== 1) return false;
  const cat = cats.values().next().value, have = new Set(hand.map(cardId)), other = (c) => p35bCat(c) !== cat && !have.has(cardId(c));
  let opts = cardPool(p).filter(other);
  if (!opts.length) opts = p35bLateAll(p).filter(other);
  return opts.length > 0 && p35bSwapIn(hand, opts.length > 1 ? weightedTake(opts) : opts[0], lk);
}
function p35bHand(hand, lk) {                      // p2DealHand hook (C1): the dealt hand after the late-hand rules (in place)
  const p = G.player; if (!p || !Array.isArray(hand) || !hand.length) return hand;
  p35bTuneDeal(p, hand, lk);
  p35bOneCat(p, hand, lk);
  return hand;
}
function p35bForceLate() {                         // NOVA.p35b.forceLate (tests, shot.js): max everything held and fill the free slots,
  const p = G.player; if (!p || G.state === 'menu') return null;   // so the regular pool is empty and the next hand is late
  for (const k of P35_WEAPONS) if (p.weapons.length < p.slotCap && p35InPool(k) && !getW(p, k)) p.weapons.push({ key: k, level: 1 });
  for (const w of p.weapons) w.level = Math.max(w.level, WEAPONS[w.key].max);
  for (let i = 0; i < 8; i++) { const f = phase2ForkOffers(p); if (!f.length) break; applyForkCard(f.find(c => !c.off)); }
  if (p.weapons.some(w => GUN_KEYS.includes(w.key))) p.projMult = Math.max(p.projMult, 2.5);   // no Overcharge left
  const keys = p35bPassives(p);
  for (const k of ['dmg', 'fire', 'hp', 'regen', 'speed', 'range', 'magnet', 'xp', 'knock', 'haste2']) if (keys.length < p.pCap && !keys.includes(k)) keys.push(k);
  for (const k of keys) {
    const s = STAT_UPS.find(x => x.key === k); if (!s) continue;
    for (let i = p.statLvl[k] | 0; i < s.max; i++) { s.apply(p); p.statLvl[k] = i + 1; }
  }
  return p35bLateAll(p).map(cardId);
}

// ---- 8: the pause strip (B8), the Build view (B10, B11) and the combination guide (Combos). Read-only views of the run:
// what a weapon can become stands here as far as the codex knows it (evoWays, recipeLine).
function p35bEsc(t) { return String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
function p35bChips(p) {                            // "Weapons 3/4 · Passives 4/4 · Abilities 2/2" (a full weapon / passive cap in the accent)
  const c = p35bCapsInfo(p), off = G.metaOn === false && !G.p4Lend, aCap = G.p4Lend ? 1 : p35Slots();
  const chip = (t, n, cap) => `<span class="p35b-chip${n >= cap ? ' full' : ''}">${t} ${n}/${cap}</span>`;
  return chip('Weapons', c.wHeld, c.w) + '<i>·</i>' + chip('Passives', c.pHeld, c.p) + '<i>·</i>' +
    (off ? '<span class="p35b-chip">Ultimates off</span>' : `<span class="p35b-chip">Ultimates ${((p && p.abil) || []).length}/${aCap}</span>`);
}
function p35bRenderPause() {                       // #pauseBuild under #pauseP2: the slot chips and the held weapons (28 px, level badge)
  const el = $('pauseBuild'), p = G.player; if (!el) return;
  if (!p || !p.pCap) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="pb-chips">${p35bChips(p)}</div><div class="pb-wpns">` + p.weapons.slice(0, 7).map(w => {
    const d = WEAPONS[w.key];
    return `<span class="pb-w${w.evolved ? ' evo' : ''}" title="${p35bEsc(d.name)}">${ico(wIcon(w.key, w), 20)}<i>${w.level}${w.evolved ? '★' : ''}</i></span>`;
  }).join('') + '</div>';
}
function p35bRow(icon, name, sub, val, cls) {
  return `<div class="bv-row${cls ? ' ' + cls : ''}"><span class="bv-ic">${ico(icon, 20)}</span><span class="bv-t"><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span>${val ? `<span class="bv-v">${val}</span>` : ''}</div>`;
}
function p35bBuildHtml(p) {                        // the Build tab (8.2)
  const c = p35bCapsInfo(p), h = [`<h3 class="bv-colh">Build</h3><div class="bv-chips">${p35bChips(p)}</div>`];
  h.push('<p class="bv-sec">Weapons</p>');
  for (const w of p.weapons) {
    const d = WEAPONS[w.key], f = phase2Fork(w), V = evoOf(w), notes = [V ? V.desc : f ? f.desc : d.desc];
    h.push(p35bRow(wIcon(w.key, w), V ? V.name : d.name + (f ? ' · ' + f.title : ''), notes[0], V ? '★' : 'Lv ' + w.level + '/' + d.max, V ? 'evo' : ''));
  }
  const free = p.slotCap - p.weapons.length;
  if (free > 0) h.push(`<p class="bv-free">⊕ ${free} free slot${free > 1 ? 's' : ''}</p>`);
  if (p.projMult > 1.001) h.push(p35bRow('power', 'Overcharge', 'guns', '×' + p.projMult.toFixed(2)));
  h.push('<p class="bv-sec">Passives</p>');
  const ks = p35bPassives(p);
  for (const k of ks) {
    const st = STAT_UPS.find(x => x.key === k); if (!st) continue;
    const of = ((p.p35of || {})[k]) | 0, lf = livesLeft(p);
    h.push(p35bRow(st.icon, st.title, k === 'life' ? (lf ? lf + (lf > 1 ? ' lives' : ' life') + ' left' : 'used up') : of ? '+' + of + ' overflow' : '', (p.statLvl[k] | 0) + '/' + st.max));
  }
  if (!ks.length) h.push('<p class="bv-none">None yet</p>');
  h.push('<p class="bv-sec">Modules</p>');
  const mods = p.mods || [];
  h.push(mods.length ? `<div class="p2-mods bv-mods">${mods.map(k => { const m = MODULES[k]; if (!m) return '';
    return `<span class="p2-mod${k === 'phoenix' && p.phoenixUsed ? ' used' : ''}" data-rar="${m.rar}">${ico(m.icon, 14)} ${m.title}${k === 'phoenix' && p.phoenixUsed ? ' · used' : ''}</span>`; }).join('')}</div>`
    : '<p class="bv-none">None yet</p>');
  h.push('<p class="bv-sec">Ultimates</p>');
  if (G.metaOn === false && !G.p4Lend) h.push('<p class="bv-none">Ultimates off (★ PURE run)</p>');
  else if (!(p.abil || []).length) h.push('<p class="bv-none">None equipped</p>');
  else for (const a of p.abil) {
    const d = WEAPONS[a.key], n = p35TuneN(p, a.key), V = P3_VARIANTS[a.key], sub = [P35_KIND_NAME[P35_KIND[a.key]]];
    if (n) sub.push('+' + n + ' tune');
    if (V && G.var && G.var[a.key]) sub.push(V.name);
    sub.push('every ' + p35AbilCd(a, p).toFixed(1) + ' s');
    h.push(p35bRow(wIcon(a.key), d.name, sub.join(' · '), 'Lv ' + (a.abil | 0)));
  }
  return h.join('');
}
function p35bGuide(p) {                            // NOVA.p35b.guide: one entry per weapon. tier 2: its recipe was solved once
  return Object.keys(EVO_RECIPES).map(k => {
    const d = WEAPONS[k], r = EVO_RECIPES[k], st = STAT_UPS.find(x => x.key === r.stat), w = p ? getW(p, k) : null, tier = recipeKnown(k) ? 2 : 0;
    const parts = [{ name: d.name, have: w ? w.level : 0, need: d.max }, { name: tier ? st.title : '???', have: p ? (p.statLvl[r.stat] | 0) : 0, need: r.n }];
    const state = w && w.evolved ? 'evolved' : p && recipeMet(p, k) ? 'ready' : w ? 'held' : p35InPool(k) ? 'notheld' : 'outpool';
    const block = p && state === 'held' && !parts[1].have && p35bPassCount(p) >= (p.pCap || 99) ? ['passives'] : [];     // review F07: the passive is not aboard and every passive slot is taken
    return { k, tier, state, parts, prog: Math.round(parts.reduce((a, x) => a + Math.min(1, x.have / x.need), 0) / 2 * 1000) / 1000, block };
  });
}
function p35bComboRow(g, p) {                      // one weapon as the Combos tab draws it: its two ways, then the recipe as far as it is known
  const d = WEAPONS[g.k], w = p ? getW(p, g.k) : null, full = g.block.length ? ' · passive slots full' : '';
  const line = g.state === 'evolved' ? '' : g.state === 'ready' ? 'Fetch the evolution pod' : recipeLine(g.k, w ? p : null) + (g.tier ? full : '');
  return `<div class="bv-combo s-${g.state}${g.state === 'notheld' || g.block.length ? ' dim' : ''}${g.block.length ? ' blocked' : ''}"><span class="bv-ic">${ico(d.icon, 20)}</span><span class="bv-t"><b>${d.name}</b>${evoWays(g.k, w)}${line ? `<small${g.tier || g.state === 'ready' ? '' : ' class="bv-clue"'}>${line}</small>` : ''}</span></div>`;
}
function p35bCombosHtml(p) {                       // the Combos tab: the weapons aboard, then those whose recipe is known
  const L = p35bGuide(p), rk = { ready: 0, held: 1, evolved: 2 }, on = L.filter(g => rk[g.state] != null).sort((a, b) => rk[a.state] - rk[b.state] || b.prog - a.prog), off = L.filter(g => rk[g.state] == null && g.tier);
  return '<h3 class="bv-colh">Combos</h3><p class="bv-sec">On board</p>' + on.map(g => p35bComboRow(g, p)).join('') + (off.length ? '<p class="bv-sec">Also known</p>' + off.map(g => p35bComboRow(g, p)).join('') : '') +
    `<p class="bv-sec">Evolutions ${save.codex.evos.length}/${EVO_TOTAL}</p>`;
}
function p35bSetTab(t, first) {                    // Build | Combos (≥ 900 px wide: both columns, the tabs hide). first: the view is about to open
  G.p35bTab = t === 'combos' ? 'combos' : 'build';
  document.querySelectorAll('#buildView [data-bvtab]').forEach(b => { const on = b.dataset.bvtab === G.p35bTab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  const B = $('bvBuild'), C = $('bvCombos');
  if (B) B.classList.toggle('bv-off', G.p35bTab !== 'build'); if (C) C.classList.toggle('bv-off', G.p35bTab !== 'combos');
  if (!first) introAt('buildView');
}
function p35bOpenBuild(tab) {                      // #pauseBuildBtn (B11) and NOVA.p35b.openBuild: render, then show('buildView'); the run stays paused
  const p = G.player; if (!p || !p.pCap || G.state === 'menu') return false;
  if (G.state === 'play') pauseGame();
  const e = $('bvEyebrow'); if (e) e.textContent = `Run build · Wave ${G.wave} · Lv ${p.level}`;
  const B = $('bvBuild'), C = $('bvCombos');
  if (B) B.innerHTML = p35bBuildHtml(p);
  if (C) C.innerHTML = p35bCombosHtml(p);
  p35bSetTab(tab || G.p35bTab || 'build', true);
  show('buildView');
  const v = $('buildView'); if (v) v.scrollTop = 0;
  return true;
}
(function p35bWire() {                             // B11: the pause button and the tabs (Back: data-close, wired with the others below)
  const b = $('pauseBuildBtn'); if (b) b.onclick = () => p35bOpenBuild();
  document.querySelectorAll('#buildView [data-bvtab]').forEach(t => t.onclick = () => { p35bSetTab(t.dataset.bvtab); const v = $('buildView'); if (v) v.scrollTop = 0; });
})();

// ---- 11: NOVA.p35b (from novaPhase35Exports)
function p35bExports() {
  NOVA.p35b = {
    caps: (p) => p35bCapsInfo(p),
    passives: (p) => p35bPassives(p || G.player),
    slotLine: () => p35bSlotLine(G.pendingLevels | 0).replace(/<[^>]+>/g, ''),
    late: (p) => p35bLateAll(p || G.player),
    openBuild: (tab) => p35bOpenBuild(tab),
    guide: (p) => p35bGuide(p || (G.state !== 'menu' ? G.player : null)).map(g => ({ k: g.k, tier: g.tier, state: g.state, parts: g.parts, block: g.block })),
    forceLate: p35bForceLate,
    hand: (cards) => { if (G.state !== 'levelup' || !Array.isArray(cards)) return false; G.pendingCards = cards; renderCards(); return true; },   // tests, shot.js
    tables: () => ({ CAP: Object.assign({}, P35B_CAP), CAP_MAX: P35B_CAP_MAX, CAP_WEEKLY: P35B_CAP_WEEKLY, CAP_MIN_W: P35B_CAP_MIN_W, TUNE_W0: P35B_TUNE_W0, TUNE_P: P35B_TUNE_P }),
    dealHand: () => (G.state === 'levelup' ? p2DealHand() : null),   // tests: one hand as the level-up deals it (not shown)
    ofOff: false,                    // tests, the bot (--overflow off): true = no Overflow card is dealt (p35bOfOff, spec 18.4)
    handInfo: (cards) => { const h = Array.isArray(cards) ? cards : G.pendingCards || [];   // tools (soak.js --nofiller): the cadence metric's view of a hand
      return { n: h.length, real: p2RealLevelUp(h, ''), late: h.filter(p35bIsLate).length, filler: h.filter(isFiller).length }; },
  };
}
// ===== end PHASE 3.5 · B =====

// ===== PHASE 4 · A =====
// Launch plumbing, 4.1 (docs/phase4-breadth-and-cadence.md): purchases and the revive ad behind two provider interfaces,
// window.P4Billing and window.P4Ads (simulated by default, 4.1.2; a provider file loaded before game.js replaces them, README
// "Plugging in real billing and ads"), the entitlement ledger save.ent (4.1.4) and the 2.3 migration p4Norm (4.1.10, the last
// line of this region). Hooks outside this region are one line and typeof-guarded. The game grants from its own ledger, never
// from a provider callback directly: buy → p4EntAdd → derive → mirrors → persist → only then finish. Owner rules: no premium
// currency and no coins sold; the revive is the only ad (once per run; Ad-Free and Supporter skip it); ×2 Coins is restorable
// and never sold; billing stays simulated and nothing leaves the device (the simulated store account is a localStorage key).
// 4.2: the analytics plumbing (consent, event schema, a sink that sends nothing), with no provider.

// ---- 4.1.3 the catalog: the source of truth for SKU ids and USD (names, icons and texts stay in PASS_DEFS / P35_BOOSTS)
const P4_CATALOG = [
  { sku: 'nova.adfree',            key: 'adFree',    usd: 3.99 },          // sold while no Ad-Free / Supporter is owned
  { sku: 'nova.supporter',         key: 'supporter', usd: 4.99 },          // sold while neither is owned
  { sku: 'nova.supporter.upgrade', key: 'supporter', usd: 0.99, upg: 1 },  // sold only to a nova.adfree owner (a store can't discount per buyer)
  { sku: 'nova.ffpack',            key: 'ff',        usd: 2.99 },          // sold while 1.67× is not owned
  { sku: 'nova.x2coins',           key: 'x2',        usd: 0, retired: 1, name: '×2 Coins' },   // retired 2026-12-18: restorable, never sold
];
const P4_SKU = {}; for (const c of P4_CATALOG) P4_SKU[c.sku] = c;
const P4_SKUS = P4_CATALOG.map(c => c.sku), P4_SALE_SKUS = P4_CATALOG.filter(c => !c.retired).map(c => c.sku);
const P4_AD_PLACEMENTS = ['revive'];               // the only rewarded-ad placement: p4AdShow refuses any other id (no ad pays coins)
const P4_BACKUP_KEY = 'nova_survivor_save_pre23_backup';   // the raw stored save from before 2.3: written once, never overwritten
const P4_SIM_KEY = 'nova_simstore_v1';             // the simulated store account (not part of the save, like a real store account)
const P4_SIM_PENDING_MS = 5000, P4_SIM_DELAY_MS = 250;   // a simulated pending purchase completes after 5 s; the store sheet takes 0.25 s
const P4_HOW = ['b', 'r', 'g', 'x'];               // ledger tx.how: bought, restored, grandfathered (2.3), arrived in a transfer code
const P4_TXT = {                                   // exact texts (4.1.5, 4.1.7)
  pending: (n) => 'Payment pending. ' + n + ' unlocks when the store confirms it.',
  granted: (n) => n + ' unlocked — thank you!',
  unavailable: "The store isn't available right now. Try again later.",
  error: "The purchase didn't go through. Try again later.",
  restored: (names) => 'Restored: ' + names.join(', ') + '.',
  restoreNone: 'No purchases to restore on this account.',
  restoreFail: "Couldn't reach the store. Try again later.",
  rvkTitle: 'A purchase was refunded',
  rvkBody: (n) => n + ': its benefit is off on this device. Everything you earned in play stays yours.',
  adClosed: 'Ad closed early — no reward.',
  adNone: 'No ad available right now. Try again in a minute.',
  gate: 'Restart NOVA to finish the 2.3 update first',
};
const p4Num = (v) => { const n = +v; return isFinite(n) && n > 0 ? Math.round(n) : 0; };
function p4Call(o, m, a, fb) {                     // a provider call as a Promise that never rejects (4.1.1): fb on any failure
  return new Promise(res => {
    try {
      const f = o && o[m]; if (typeof f !== 'function') { res(fb); return; }
      Promise.resolve(f.apply(o, a || [])).then(v => res(v && typeof v === 'object' ? v : fb), () => res(fb));
    } catch (_) { res(fb); }
  });
}
function p4Rand(n, abc) {                          // n characters of abc from crypto.getRandomValues (Math.random fallback)
  let buf = null, out = '';
  try { if (window.crypto && typeof crypto.getRandomValues === 'function') { buf = new Uint8Array(n); crypto.getRandomValues(buf); } } catch (_) { buf = null; }
  for (let i = 0; i < n; i++) out += abc[(buf ? buf[i] : Math.floor(Math.random() * 256)) % abc.length];
  return out;
}
const P4_B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';  // Crockford base32 (no I, L, O, U)
const p4NewSid = () => 'S' + p4Rand(12, P4_B32);    // save.sid (4.1.8): this save's lineage id
const p4SidOk = (v) => typeof v === 'string' && /^S[0-9A-Z]{12}$/.test(v);

// ---- 4.1.2 the simulated providers. The account is { v:1, owned:{ [sku]: txId }, pend:[ { sku, id, due } ], unack:[ { id, sku, ts } ] }:
// unack holds purchases not yet acknowledged by finish, which init redelivers (as a real store does after a crash).
const P4_SIM_Q = [], P4_SIM_AD_Q = [], P4_SIM_CBS = [], P4_SIM_T = {};   // queued outcomes (NOVA.p4.simNext / simNextAd), listeners, timers
function p4SimRead() {
  let A = null; try { A = JSON.parse(localStorage.getItem(P4_SIM_KEY) || 'null'); } catch (_) {}
  A = p35Obj(A); const o = p35Obj(A.owned), owned = {};
  for (const k in o) if (typeof o[k] === 'string' && o[k]) owned[k] = o[k];
  return { v: 1, owned, pend: (Array.isArray(A.pend) ? A.pend : []).filter(p => p && typeof p.sku === 'string' && typeof p.id === 'string'),
    unack: (Array.isArray(A.unack) ? A.unack : []).filter(u => u && typeof u.id === 'string' && typeof u.sku === 'string') };
}
function p4SimWrite(A) { try { localStorage.setItem(P4_SIM_KEY, JSON.stringify(A)); return true; } catch (_) { return false; } }
function p4SimEmit(u) { setTimeout(() => { for (const cb of P4_SIM_CBS.slice()) { try { cb(u); } catch (_) {} } }, 0); }
const p4Later = (v) => new Promise(res => setTimeout(() => res(v), P4_SIM_DELAY_MS));
const p4TxTs = (id) => { const m = /^sim-([0-9a-z]+)-/.exec(id), t = m ? parseInt(m[1], 36) : 0; return isFinite(t) ? t : 0; };
function p4SimOwn(A, p, ts) { A.owned[p.sku] = p.id; if (!A.unack.some(u => u.id === p.id)) A.unack.push({ id: p.id, sku: p.sku, ts: ts }); }
function p4SimArm(p) {                             // a pending purchase completes when due (or at the next init): owned, then onUpdate('granted')
  if (P4_SIM_T[p.id]) return;
  P4_SIM_T[p.id] = setTimeout(() => {
    delete P4_SIM_T[p.id];
    const A = p4SimRead(), i = A.pend.findIndex(x => x.id === p.id); if (i < 0) return;
    A.pend.splice(i, 1); p4SimOwn(A, p, Date.now()); p4SimWrite(A);
    p4SimEmit({ type: 'granted', sku: p.sku, tx: { id: p.id, sku: p.sku, ts: Date.now() } });
  }, Math.max(0, (+p.due || 0) - Date.now()));
}
const p4SimBilling = {
  id: 'sim',
  init() {
    const A = p4SimRead(), now = Date.now();
    for (const p of A.pend.filter(x => (+x.due || 0) <= now)) { A.pend.splice(A.pend.indexOf(p), 1); p4SimOwn(A, p, now); }
    p4SimWrite(A);
    for (const u of A.unack) p4SimEmit({ type: 'granted', sku: u.sku, tx: { id: u.id, sku: u.sku, ts: u.ts || p4TxTs(u.id) } });   // redelivery
    for (const p of A.pend) p4SimArm(p);
    return Promise.resolve({ ok: true });
  },
  prices(skus) {
    const list = {};
    for (const s of Array.isArray(skus) ? skus : []) { const c = P4_SKU[s]; if (c && c.usd > 0) list[s] = { label: usd(c.usd), micros: Math.round(c.usd * 1e6), cur: 'USD' }; }
    return Promise.resolve({ ok: true, list });
  },
  buy(sku) {
    if (!P4_SKU[sku]) return p4Later({ ok: false, why: 'unavailable' });
    const A = p4SimRead();
    if (A.pend.some(p => p.sku === sku)) return p4Later({ ok: false, why: 'pending' });   // as a real store: still waiting for the payment
    const o = P4_SIM_Q.length ? P4_SIM_Q.shift() : 'ok', ts = Date.now(), id = 'sim-' + ts.toString(36) + '-' + p4Rand(4, '0123456789abcdefghijklmnopqrstuvwxyz');
    if (o === 'ok') { p4SimOwn(A, { sku, id }, ts); p4SimWrite(A); return p4Later({ ok: true, tx: { id, sku, ts } }); }
    if (o === 'pending') { const p = { sku, id, due: ts + P4_SIM_PENDING_MS }; A.pend.push(p); p4SimWrite(A); p4SimArm(p); return p4Later({ ok: false, why: 'pending' }); }
    return p4Later({ ok: false, why: o === 'cancelled' || o === 'unavailable' ? o : 'error' });
  },
  restore() {
    if (P4_SIM_Q[0] === 'error') { P4_SIM_Q.shift(); return p4Later({ ok: false, why: 'error' }); }   // simNext('error') fails one restore
    const A = p4SimRead();
    return p4Later({ ok: true, items: Object.keys(A.owned).map(sku => ({ sku, tx: { id: A.owned[sku], ts: p4TxTs(A.owned[sku]) } })) });
  },
  finish(tx) {
    if (tx && typeof tx.id === 'string') { const A = p4SimRead(), n = A.unack.length; A.unack = A.unack.filter(u => u.id !== tx.id); if (A.unack.length !== n) p4SimWrite(A); }
    return Promise.resolve({ ok: true });
  },
  onUpdate(cb) { if (typeof cb === 'function' && P4_SIM_CBS.indexOf(cb) < 0) P4_SIM_CBS.push(cb); },
};
function p4SimRevoke(sku) {                        // NOVA.p4.simRevoke: a refund in the simulated store → onUpdate('revoked')
  const A = p4SimRead(), id = A.owned[sku]; if (!id) return false;
  delete A.owned[sku]; A.unack = A.unack.filter(u => u.id !== id); p4SimWrite(A);
  p4SimEmit({ type: 'revoked', sku, tx: { id, sku, ts: p4TxTs(id) } });
  return true;
}
function p4SimSeed(list) {                         // the 2.3 migration: grandfathered SKUs join the simulated account, so Restore returns them
  const A = p4SimRead(); let n = 0;
  for (const t of list || []) if (t && P4_SKU[t.sku] && !A.owned[t.sku]) { A.owned[t.sku] = t.id; n++; }
  if (n) p4SimWrite(A);
  return n;
}
const p4Screen = (id, on) => (on ? show : hide)(id);
const p4SimAds = {
  id: 'sim',
  init() { return Promise.resolve({ ok: true }); },
  ready() { return P4_SIM_AD_Q[0] !== 'unavailable'; },
  show(placement) {                                // the fake overlay (#adOverlay) for 2.3 s; simNextAd queues one failure
    const q = P4_SIM_AD_Q.length ? P4_SIM_AD_Q.shift() : null;
    if (q === 'unavailable' || q === 'error') return Promise.resolve({ rewarded: false, why: q });
    return new Promise(res => {
      p4Screen('adOverlay', true);
      const fill = $('adFill');
      if (fill) { fill.style.transition = 'none'; fill.style.width = '0%'; requestAnimationFrame(() => { fill.style.transition = 'width 2.2s linear'; fill.style.width = '100%'; }); }
      setTimeout(() => { p4Screen('adOverlay', false); res(q === 'closed' ? { rewarded: false, why: 'closed' } : { rewarded: true }); }, q === 'closed' ? 900 : 2300);
    });
  },
};
if (!window.P4Billing || typeof window.P4Billing !== 'object') window.P4Billing = p4SimBilling;   // a provider loaded before game.js wins (4.1.9)
if (!window.P4Ads || typeof window.P4Ads !== 'object') window.P4Ads = p4SimAds;
const p4Bill = () => window.P4Billing || p4SimBilling, p4AdsP = () => window.P4Ads || p4SimAds;
function p4XferEntOk() { return p4Bill().id === 'sim'; }   // transferred entitlements count while billing is simulated (owner confirmation 2)

// ---- 4.1.4 the entitlement ledger: save.ent = { v:1, tx:{ [id]: { sku, ts, how, prov, st, rts } }, own (derived), ffBase }
function p4EntShape(e) {                           // unknown keys are kept; an entry without a string sku is dropped
  const E = Object.assign({}, p35Obj(e)), tx0 = p35Obj(E.tx), tx = {}, o = p35Obj(E.own);
  for (const id in tx0) {
    const t = p35Obj(tx0[id]); if (!id || id.length > 80 || typeof t.sku !== 'string' || !t.sku) continue;
    tx[id] = Object.assign({}, t, { sku: t.sku.slice(0, 64), ts: p4Num(t.ts), how: P4_HOW.indexOf(t.how) >= 0 ? t.how : 'b',
      prov: typeof t.prov === 'string' && t.prov ? t.prov.slice(0, 16) : 'sim', st: t.st === 'revoked' ? 'revoked' : 'ok', rts: p4Num(t.rts) });
  }
  E.v = 1; E.tx = tx;
  E.own = { adFree: o.adFree ? 1 : 0, supporter: o.supporter ? 1 : 0, ff: o.ff ? 1 : 0, x2: o.x2 ? 1 : 0 };
  E.ffBase = p35Int(E.ffBase, 0, 2);
  return E;
}
const p4Grandfathered = (t) => t.prov === 'gf';    // 2.2's purchases (4.1.4): never revoked; they count everywhere, from a code too
function p4Counted(t) { return !!t && t.st === 'ok' && (t.how !== 'x' || p4Grandfathered(t) || p4XferEntOk()); }
function p4OwnOf(E) {                              // derive (4.1.4): what the counted entries own
  const has = (sku) => { for (const id in E.tx) { const t = E.tx[id]; if (t.sku === sku && p4Counted(t)) return true; } return false; };
  const af = has('nova.adfree'), sup = has('nova.supporter');
  return { adFree: af || sup ? 1 : 0, supporter: sup || (af && has('nova.supporter.upgrade')) ? 1 : 0,   // the upgrade needs an active Ad-Free
           ff: has('nova.ffpack') ? 1 : 0, x2: has('nova.x2coins') ? 1 : 0 };
}
function p4EntDerive(s) { s = s || save; s.ent.own = p4OwnOf(s.ent); return s.ent.own; }
function p4Mirrors(s) {                            // the 2.2 readers stay unchanged: save.adFree, save.supporter, p2w.coinDoubler / speedPlus
  s = s || save;
  const o = s.ent.own, p = s.p2w = s.p2w && typeof s.p2w === 'object' && !Array.isArray(s.p2w) ? s.p2w : {};
  s.adFree = o.adFree; s.supporter = o.supporter; p.coinDoubler = o.x2 ? 1 : 0;
  p.speedPlus = Math.max(s.ent.ffBase | 0, o.ff ? 2 : 0);
  if (typeof s.speedSel === 'number' && s.speedSel > 2 + p.speedPlus) s.speedSel = 2 + p.speedPlus;   // the speed in use clamps to what is owned
}
function p4EntAdd(tx, how, prov) {                 // → true when the entry is new (idempotent by tx.id)
  const E = save.ent;
  if (!E || !tx || typeof tx.id !== 'string' || !tx.id || tx.id.length > 80 || !P4_SKU[tx.sku] || E.tx[tx.id]) return false;
  E.tx[tx.id] = { sku: tx.sku, ts: p4Num(tx.ts) || Date.now(), how: P4_HOW.indexOf(how) >= 0 ? how : 'b',
    prov: prov || (/^gf-/.test(tx.id) ? 'gf' : String(p4Bill().id || 'sim').slice(0, 16)), st: 'ok', rts: 0 };
  return true;
}
function p4Adopt() {                               // boot: 2.2 ran on this save after 2.3 (a rollback). It sells into its own fields, which 2.3
  const E = save.ent, o = E.own, p = p35Obj(save.p2w), gf = [];   // only writes from the ledger: whatever they hold beyond it was sold there
  const add = (id, sku) => { if (!E.tx[id]) E.tx[id] = { sku, ts: Date.now(), how: 'g', prov: 'gf', st: 'ok', rts: 0 }; gf.push({ id, sku }); };
  if (save.supporter && !o.supporter) { add('gf-supporter', 'nova.supporter'); add('gf-adfree', 'nova.adfree'); }
  else if (save.adFree && !o.adFree) add('gf-adfree', 'nova.adfree');
  if (p.coinDoubler && !o.x2) add('gf-x2', 'nova.x2coins');
  const sp = p35Int(p.speedPlus, 0, 2);
  if (sp > Math.max(E.ffBase | 0, o.ff ? 2 : 0)) E.ffBase = sp;   // a coin tier, or the pack
  if (gf.length) { try { p4SimSeed(gf); } catch (_) {} }
}
let P4_VOLATILE = null;                            // this boot's 2.3 migration failed: the ledger in memory only (retried next boot)
function p4Ok() { return save.p4v === 1 && !!save.ent && typeof save.ent === 'object' && !!save.ent.tx; }
function p4Ent() {
  if (p4Ok()) return save.ent;
  if (!P4_VOLATILE) { try { const v = p4Migrate(save, {}).save; p4EntDerive(v); P4_VOLATILE = v.ent; } catch (_) { P4_VOLATILE = p4EntShape(null); } }
  return P4_VOLATILE;
}
const p4Own = () => p4Ent().own;
function p4Has(sku) { const E = p4Ent(); for (const id in E.tx) { const t = E.tx[id]; if (t.sku === sku && p4Counted(t)) return true; } return false; }
function p4FfBase(t) { if (!p4Ok()) return; save.ent.ffBase = Math.max(save.ent.ffBase | 0, p35Int(t, 0, 2)); p4Mirrors(); }   // p35BuyFF's hook
function p4DropStarlight() {                       // 4.1.7: the Starlight paints leave unlocks.paint; an equipped one reverts to Base
  const U = save.unlocks, L = U && Array.isArray(U.paint) ? U.paint : null; if (!L) return 0;
  let n = 0;
  for (const id of L.slice()) {
    if (typeof id !== 'string' || !/\.sup$/.test(id)) continue;
    L.splice(L.indexOf(id), 1); n++; p3bLog('paint', id, 'revoked');
    const ship = id.slice(0, -4);
    if (save.paintSel && save.paintSel[ship] === id) save.paintSel[ship] = ship + '.base';
  }
  if (n && typeof heroState !== 'undefined') heroState.dirty = true;
  return n;
}
function p4Apply(prev) {                           // after a ledger change: paints, the badge, the speed button, ×2 Coins' Loadout switch
  const o = save.ent.own;
  if (o.supporter) p35GrantSupporterPaints();
  else if (prev && prev.supporter) p4DropStarlight();
  try { updateSupporterBadge(); updateSpeedBtn(); applyCleanRuleText(); refreshWallet(); if (G.state === 'gameover') renderReviveButtons(); } catch (_) {}
}
function p4Kept(id) { try { return (localStorage.getItem(SAVE_KEY) || '').indexOf(JSON.stringify(id)) >= 0; } catch (_) { return false; } }   // persisted?
function p4Finish(tx) { if (p4Kept(tx.id)) p4Call(p4Bill(), 'finish', [{ id: tx.id, sku: tx.sku, ts: tx.ts }], { ok: false }); }   // a failed write: no ack, the store redelivers
function p4Grant(tx, how) {                        // 4.1.1: ledger → derive → mirrors → persist → only then finish; → true when new
  const prev = Object.assign({}, save.ent.own), isNew = p4EntAdd(tx, how);
  if (isNew) {
    p4EntDerive(); p4Mirrors();
    if (how === 'b' && save.ent.own.ff && !prev.ff) save.speedSel = speedTopOwned();   // as in 2.2: a bought pack selects its top speed
    p4Apply(prev);
  }
  persist(); p4Finish(tx);
  return isNew;
}

// ---- 4.1.5 purchases. The Store's rows sell what 4.1.3 says; the outcome toasts are exact.
const P4_BUSY = {}, P4_PEND = {};                  // buys waiting for the store's answer; purchases the store reported pending
let P4_PRICES = {};                                // the provider's labels once prices() answered (until then the catalog USD)
function p4Name(sku) {
  const d = PASS_DEFS.concat(P35_BOOSTS).find(x => x.sku === sku || x.upgSku === sku);
  return d ? d.name : (P4_SKU[sku] && P4_SKU[sku].name) || String(sku);
}
function p4ForSale(sku) {                          // 4.1.3 "Sold"
  const o = p4Own(), sp = (save.p2w && save.p2w.speedPlus) | 0;
  if (sku === 'nova.adfree') return !o.adFree;
  if (sku === 'nova.supporter') return !o.adFree && !o.supporter;
  if (sku === 'nova.supporter.upgrade') return !o.supporter && p4Has('nova.adfree');
  if (sku === 'nova.ffpack') return sp < 2;
  return false;                                    // nova.x2coins: retired, never sold
}
function p4StoreSku(d) { return !d ? null : d.upgSku && p4ForSale(d.upgSku) ? d.upgSku : d.sku || null; }   // the upgrade replaces the pack for a nova.adfree owner
function p4PriceLabel(sku) {                       // the provider's label once prices() answered, else the catalog USD
  const p = P4_PRICES[sku], c = P4_SKU[sku];
  if (p && typeof p.label === 'string' && p.label && p.label.length <= 16) return p3Esc(p.label);
  return c && c.usd > 0 ? usd(c.usd) : '—';
}
function p4StoreRedraw() { const el = $('premiumshop'); if (el && !el.classList.contains('hidden')) p35RenderStore(); }
function p4RenderPasses(pass) {                    // #iapList, p35RenderStore's hook (4.1.5): the passes and the pack
  const defs = PASS_DEFS.concat(P35_BOOSTS), sp = (save.p2w && save.p2w.speedPlus) | 0;
  pass.innerHTML = defs.map(d => {
    const owned = p35StoreOwned(d.key), sku = p4StoreSku(d), upg = !!sku && sku === d.upgSku;
    const half = d.key === 'ffPack' && !owned && sp === 1;   // owns 1.33× only: the pack adds 1.67× (same price)
    const pend = !owned && !!sku && !!P4_PEND[sku], wait = pend || (!owned && !!sku && !!P4_BUSY[sku]);   // the store has not answered yet
    const btn = owned ? '<button class="coincost" disabled>OWNED</button>'
      : wait ? '<button class="coincost p4-wait" disabled aria-label="Waiting for the store">···</button>'
      : `<button class="coincost" data-p35buy="${d.key}">${p4PriceLabel(sku)}</button>`;
    const tag = owned ? ' <span class="lvltag">OWNED</span>' : pend ? ' <span class="lvltag p4-pend">PENDING</span>' : '';
    return `<div class="shop-item"${d.key === 'ffPack' ? ' id="p35pack"' : ''}><div class="ic">${ico(d.icon, 26)}</div><div class="info"><h4>${d.name}${tag}</h4>`
      + `<p>${upg ? d.upgDesc : half ? d.ownDesc : d.desc}</p></div>${btn}</div>`;
  }).join('');
  pass.querySelectorAll('[data-p35buy]').forEach(b => b.onclick = () => { const d = defs.find(x => x.key === b.dataset.p35buy); if (d && !p35StoreOwned(d.key)) p35BuyMoney(d); });
  const sim = $('p4SimNote'); if (sim) sim.hidden = p4Bill().id !== 'sim';   // the disclaimer's first sentence is true only while simulated
  p4RestoreUI();
  return true;
}
function p4Buy(sku) {                              // the purchase flow (4.1.5) → Promise<{ ok, why?, tx? }>, never rejects
  const c = P4_SKU[sku];
  if (!c || c.retired) return Promise.resolve({ ok: false, why: 'notForSale' });   // ×2 Coins is never sold
  if (!p4Ok()) { toast(ico('lock', 14) + ' ' + P4_TXT.gate, 2200); return Promise.resolve({ ok: false, why: 'update' }); }
  if (!p4ForSale(sku)) return Promise.resolve({ ok: false, why: 'notForSale' });
  if (P4_BUSY[sku] || P4_PEND[sku]) return Promise.resolve({ ok: false, why: 'busy' });
  P4_BUSY[sku] = 1; p4StoreRedraw();
  return p4Call(p4Bill(), 'buy', [sku], { ok: false, why: 'error' }).then(r => {
    delete P4_BUSY[sku];
    const t = r.ok && r.tx && typeof r.tx === 'object' && typeof r.tx.id === 'string' && r.tx.id ? r.tx : null;
    const why = t ? 'ok' : ['cancelled', 'pending', 'unavailable', 'error'].indexOf(r.why) >= 0 ? r.why : 'error', name = p4Name(sku);
    let tx = null;
    if (t) {
      tx = { id: t.id, sku, ts: p4Num(t.ts) || Date.now() };
      p4Grant(tx, 'b'); SFX.legend();
      toast(name + ' unlocked' + (p4Bill().id === 'sim' ? ' <span class="p4-sim">(simulated)</span>' : ' — thank you!'), 1800);
    } else if (why === 'pending') { P4_PEND[sku] = 1; toast(P4_TXT.pending(name), 2600); }
    else if (why === 'unavailable') toast(P4_TXT.unavailable, 2200);
    else if (why === 'error') toast(P4_TXT.error, 2200);   // cancelled: no toast, the button returns
    p4StoreRedraw();
    if (typeof p4Track === 'function') p4Track('store_buy', { sku, result: why });   // 4.2.2 (Part A3 implements p4Track)
    return t ? { ok: true, tx } : { ok: false, why };
  });
}
function p4OnUpdate(u) {                           // P4Billing.onUpdate (4.1.1): a pending purchase completed, a redelivery, a refund
  if (!u || typeof u !== 'object' || typeof u.sku !== 'string' || !P4_SKU[u.sku]) return;
  if (!p4Ok()) return;                             // the 2.3 update is unfinished: no grant and no ack (the store redelivers next boot)
  const tx = u.tx && typeof u.tx === 'object' ? u.tx : {};
  if (u.type === 'granted') {
    if (typeof tx.id !== 'string' || !tx.id) return;
    const isNew = p4Grant({ id: tx.id, sku: u.sku, ts: p4Num(tx.ts) || Date.now() }, 'b'), had = !!P4_PEND[u.sku];
    delete P4_PEND[u.sku];
    if (isNew) { SFX.legend(); toast(P4_TXT.granted(p4Name(u.sku)), 2200); }   // once per tx (p4EntAdd is idempotent)
    if (isNew || had) p4StoreRedraw();
  } else if (u.type === 'revoked') p4Revoke(u.sku, tx.id);
}

// ---- 4.1.6 Restore: Store row and Settings → Data & privacy. Restore only adds: a store that no longer lists a purchase
// takes nothing away (only 'revoked' does). A transferred entry (how 'x') the store returns becomes 'r' (it counts for real).
let P4_RESTORING = false;
function p4Active(tx) { return p4Counted(save.ent.tx[tx.id]) && (tx.sku !== 'nova.supporter.upgrade' || !!save.ent.own.supporter); }   // the upgrade alone gives nothing
function p4RestoreUI() {                           // every "Restore purchases ›" button: ··· while the store answers
  document.querySelectorAll('[data-p4restore]').forEach(b => { b.disabled = P4_RESTORING; b.textContent = P4_RESTORING ? '···' : 'Restore purchases ›'; });
}
function p4Restore() {                             // → Promise<{ ok, why?, n?, names? }>, never rejects
  if (P4_RESTORING) return Promise.resolve({ ok: false, why: 'busy' });
  if (!p4Ok()) { toast(ico('lock', 14) + ' ' + P4_TXT.gate, 2200); return Promise.resolve({ ok: false, why: 'update' }); }
  P4_RESTORING = true; p4RestoreUI();
  return p4Call(p4Bill(), 'restore', [], { ok: false, why: 'error' }).then(r => {
    P4_RESTORING = false; p4RestoreUI();
    const items = r.ok && Array.isArray(r.items) ? r.items : null;
    if (!items) {
      toast(P4_TXT.restoreFail, 2200);
      if (typeof p4Track === 'function') p4Track('store_restore', { result: 'error', n: 0 });   // 4.2.2 (Part A3)
      return { ok: false, why: 'error' };
    }
    const prev = Object.assign({}, save.ent.own), names = [], got = [];
    for (const it of items) {
      const t = it && typeof it === 'object' && it.tx && typeof it.tx === 'object' ? it.tx : null;
      if (!t || typeof t.id !== 'string' || !t.id || !P4_SKU[it.sku]) continue;
      const have = save.ent.tx[t.id], tx = { id: t.id, sku: it.sku, ts: p4Num(t.ts) || Date.now() };
      if (have && have.sku === it.sku && have.how === 'x') have.how = 'r';   // the store confirms a transferred purchase (4.1.8)
      else if (!have) p4EntAdd(tx, 'r');
      got.push(tx);
    }
    p4EntDerive(); p4Mirrors(); p4Apply(prev); persist();
    const on = got.filter(p4Active);               // a store that still lists a refunded purchase restores nothing: it is not named
    for (const tx of on) { const nm = p4Name(tx.sku); if (names.indexOf(nm) < 0) names.push(nm); }
    for (const tx of got) p4Finish(tx);            // acknowledged only once persisted (a redelivered purchase too)
    toast(names.length ? P4_TXT.restored(names) : P4_TXT.restoreNone, 2400);
    p4StoreRedraw();
    if (typeof p4Track === 'function') p4Track('store_restore', { result: names.length ? 'ok' : 'none', n: on.length });   // 4.2.2 (Part A3)
    return { ok: true, n: on.length, names };
  });
}

// ---- 4.1.7 refunds: only what that purchase bought switches off (owner confirmation 1); grandfathered entries never revoke.
// One notice per refund on the menu (the 2.2 notice's sheet, after the 2.2 notice itself); the queue is device-local (p4.dev.rvk).
function p4Revoke(sku, id) {                       // → true when an entry was revoked
  const t = typeof id === 'string' && save.ent.tx[id];
  if (!t || t.sku !== sku || t.st !== 'ok' || p4Grandfathered(t)) return false;
  const prev = Object.assign({}, save.ent.own);
  t.st = 'revoked'; t.rts = Date.now();
  p4EntDerive(); p4Mirrors(); p4Apply(prev);
  const q = save.p4.dev.rvk; q.push(sku); if (q.length > 10) q.splice(0, q.length - 10);
  persist(); p4StoreRedraw(); p4RvkSoon();
  return true;
}
let P4_RVK_ON = false, P4_RVK_T = 0;
function p4NoticeFree() {                          // the menu with no other notice or popup up (and the 2.2 notice already seen)
  if (G.state !== 'menu' || $('splash')) return false;
  for (const id of ['p35Notice', 'daily', 'gachaResult', 'adOverlay', 'p4Consent']) { const e = $(id); if (e && !e.classList.contains('hidden')) return false; }
  const n = P35().notice;                          // its sheet is shared: its OK would record the 2.2 notice as seen
  return !(n && typeof n === 'object' && !n.shown);
}
function p4RvkSoon(ms) { if (!P4_RVK_T && !P4_RVK_ON) P4_RVK_T = setTimeout(p4RvkShow, ms || 600); }
function p4RvkShow() {
  P4_RVK_T = 0;
  const q = save.p4 && save.p4.dev && save.p4.dev.rvk; if (!q || !q.length || P4_RVK_ON) return;
  if (!p4NoticeFree()) { p4RvkSoon(2000); return; }
  const el = $('p35Notice'), t = $('p35NoticeTitle'), body = $('p35NoticeBody'), ok = $('p35NoticeOk'); if (!el || !t || !body || !ok) return;
  P4_RVK_ON = true;
  t.textContent = P4_TXT.rvkTitle; body.innerHTML = '<p>' + p3Esc(P4_TXT.rvkBody(p4Name(q[0]))) + '</p>'; ok.textContent = 'OK';
  show('p35Notice'); el.scrollTop = 0;
}
function p4RvkDone() {                             // OK, Escape or back: this refund's notice is seen
  if (!P4_RVK_ON) return;
  P4_RVK_ON = false;
  const ok = $('p35NoticeOk'); if (ok) ok.textContent = 'Got it';
  save.p4.dev.rvk.shift(); persist();
  if (save.p4.dev.rvk.length) p4RvkSoon();
}

// ---- 4.1.7 the revive (#adReviveBtn → p4Revive): Ad-Free / Supporter revive at once; otherwise the revive ad. The cap is used
// only by a revive; a closed or missing ad leaves the button. The run stays on the game-over screen throughout.
let P4_REVIVE_BUSY = false, P4_RUN_N = 0;         // an ad is being asked for; runs started this session (an answer counts for its own run only)
function p4AdReset() {                             // a new run: an ad that never answered no longer blocks the revive or mutes the game
  P4_RUN_N++; P4_REVIVE_BUSY = false; P4_ADS.clear();
  const b = $('adReviveBtn'); if (b) b.disabled = false;
}
function p4Revive() {
  if (P4_REVIVE_BUSY || G.state !== 'gameover' || G.adRevived || adRevivesLeft() <= 0) return false;
  const revive = () => { G.adRevived = true; doRevive(true); toast(ico('ad', 15) + ' Free revive!', 1500); };
  if (p4Own().adFree) { revive(); return true; }
  P4_REVIVE_BUSY = true;
  const b = $('adReviveBtn'), run = P4_RUN_N; if (b) b.disabled = true;
  p4AdShow('revive').then(r => {
    if (run !== P4_RUN_N) return;                  // answered after the next run began: nothing to revive
    P4_REVIVE_BUSY = false; if (b) b.disabled = false;
    if (G.state !== 'gameover' || G.adRevived) return;
    if (r.rewarded) revive();
    else toast(r.why === 'closed' ? P4_TXT.adClosed : P4_TXT.adNone, 2200);
  });
  return true;
}
(function p4Wire() {                               // the Store's (and later Settings') Restore rows; the refund notice's OK
  document.querySelectorAll('[data-p4restore]').forEach(b => { b.onclick = () => { p4Restore(); }; });
  const ok = $('p35NoticeOk'); if (ok) ok.addEventListener('click', p4RvkDone);
})();

// ---- 4.1.7 the rewarded ad: one placement, the revive
const P4_ADS = new Set();                          // ads on screen: audioTick mutes the game meanwhile, on the game-over screen only
function p4AdMuted() { return P4_ADS.size > 0 && G.state === 'gameover'; }
function p4AdShow(placement) {                     // → Promise<{ rewarded:true } | { rewarded:false, why }>, never rejects
  if (P4_AD_PLACEMENTS.indexOf(placement) < 0) return Promise.resolve({ rewarded: false, why: 'unavailable' });   // the provider is not asked
  const ad = {}; P4_ADS.add(ad);
  return p4Call(p4AdsP(), 'show', [placement], { rewarded: false, why: 'error' }).then(r => {
    P4_ADS.delete(ad);
    const out = r.rewarded === true ? { rewarded: true } : { rewarded: false, why: ['unavailable', 'closed', 'error'].indexOf(r.why) >= 0 ? r.why : 'error' };
    if (typeof p4Track === 'function') p4Track('ad_show', { placement, result: out.rewarded ? 'rewarded' : out.why });   // 4.2.2 (Part A3)
    return out;
  });
}

// ---- 4.1.10 / 5: the 2.3 migration (p4v 1), once, on a deep copy with its own backup (the 2.2 pattern); then, every boot,
// the shapes, derive, mirrors and the Starlight grant. save.p4, save.ent, save.sid and save.p4v belong to p4Norm.
function p4Shape(o) {                              // save.p4 (unknown keys kept); dev = the device-local block (never in a transfer code)
  const P = Object.assign({}, p35Obj(o)), d = p35Obj(P.dev);
  P.dev = Object.assign({}, d, { lastExport: p4Num(d.lastExport),
    imports: (Array.isArray(d.imports) ? d.imports : []).filter(x => x && typeof x === 'object' && !Array.isArray(x)).slice(-5),
    rvk: (Array.isArray(d.rvk) ? d.rvk : []).filter(x => typeof x === 'string' && x).slice(-10) });   // refund notices not seen yet (4.1.7)
  P.wk = p4WkShape(P.wk);                          // Phase 4 · B (4.3.8)
  P.fl = p4FlShape(P.fl); P.cos = p4CosShape(P.cos, P.fl);   // 4.5.5
  return P;
}
function p4Migrate(src, ctx) {                     // shape, grandfather, sid, flag on a deep copy; storage is never touched here
  ctx = ctx || {};
  const s = JSON.parse(JSON.stringify(src));
  s.p4 = p4Shape(s.p4); if (ctx.bk) s.p4.bk = 1;  // a backup exists (NOVA.p4.check asks for it)
  s.ent = p4EntShape(s.ent); s.consent = p4ConsentShape(s.consent);
  if (ctx.failAt === 'grandfather') throw new Error('test failure at grandfather');
  const E = s.ent, now = Date.now(), gf = [];       // grandfather (4.1.4): what 2.2 sold stays owned and is never revoked
  const add = (id, sku) => { if (!E.tx[id]) E.tx[id] = { sku, ts: now, how: 'g', prov: 'gf', st: 'ok', rts: 0 }; gf.push({ id, sku }); };
  if (s.supporter) { add('gf-supporter', 'nova.supporter'); add('gf-adfree', 'nova.adfree'); }
  else if (s.adFree) add('gf-adfree', 'nova.adfree');
  if (s.p2w && s.p2w.coinDoubler) add('gf-x2', 'nova.x2coins');
  E.ffBase = Math.max(E.ffBase, p35Int(s.p2w && s.p2w.speedPlus, 0, 2));   // coin tiers, the old ×4 / ×5 speeds, a 2.2 pack
  if (!p4SidOk(s.sid)) s.sid = p4NewSid();
  s.p4v = 1;                                       // the guard, last: no step above can apply twice
  return { save: s, gf };
}
const p4FailFlag = () => { try { const N = window.NOVA; return N && N.p4 && typeof N.p4.__failAt === 'string' ? N.p4.__failAt : null; } catch (_) { return null; } };
const P4_FAIL = p4FailFlag();                      // test hook (4.1.10, 6): set on window.NOVA.p4 before game.js runs, read once here
function p4Norm() {                                // boot, after p35Norm (5)
  if (save.p35v !== 1) {                           // the 2.2 update did not finish this boot: 2.3 waits, nothing is written
    if (save.p4v === 1) { save.p4 = p4Shape(save.p4); save.ent = p4EntShape(save.ent); save.consent = p4ConsentShape(save.consent); p4EntDerive(); p4Mirrors(); }   // in memory only
    else { P4_VOLATILE = null; try { p4Ent(); } catch (_) {} }
    return;
  }
  if (save.p4v !== 1) {
    const failAt = P4_FAIL;
    try {
      if (failAt === 'backup') throw new Error('test failure at backup');
      let bk = 0;                                  // backup: the raw stored string, never overwritten (a new save has none)
      if (localStorage.getItem(P4_BACKUP_KEY) != null) bk = 1;
      else if (P35_BOOT_RAW) { localStorage.setItem(P4_BACKUP_KEY, P35_BOOT_RAW); bk = 1; }
      const r = p4Migrate(save, { failAt, bk });
      if (failAt === 'swap') throw new Error('test failure at swap');
      for (const k of Object.keys(save)) if (!(k in r.save)) delete save[k];   // the swap: the migrated copy becomes the save
      Object.assign(save, r.save);
      try { p4SimSeed(r.gf); } catch (_) {}
    } catch (e) {
      console.warn('NOVA 2.3 save update did not finish; the save is unchanged and the update runs again next boot.', e && e.message);
      P4_VOLATILE = null; try { p4Ent(); } catch (_) {}
      return;
    }
  }
  const prev = save.ent && save.ent.own ? Object.assign({}, save.ent.own) : null;   // what the last session derived
  save.p4 = p4Shape(save.p4); save.ent = p4EntShape(save.ent);
  save.consent = p4ConsentShape(save.consent); p4ConsentSync();   // 4.2.1: a new provider resets an answer given for another
  if (!p4SidOk(save.sid)) save.sid = p4NewSid();
  p4Adopt(); p4EntDerive(); p4Mirrors();
  if (save.ent.own.supporter) p35GrantSupporterPaints();   // idempotent: a restored pack, a ship added later (4.1.3)
  else if (prev && prev.supporter) p4DropStarlight();      // the pack stopped counting here since the last session
  p4LogCredit(); p4LogPaints();                    // Phase 4 · B (4.5): earlier flights count once; the Logbook paints, idempotent
  persist();
}
function p4Backup() { try { const r = localStorage.getItem(P4_BACKUP_KEY); return r ? JSON.parse(r) : null; } catch (_) { return null; } }
function p4Check() {                               // NOVA.p4.check (6) → { ok, problems }
  const pr = [], s = save, E = s.ent;
  if (s.p4v !== 1) pr.push('p4v ' + s.p4v);
  if (!E || typeof E !== 'object' || E.v !== 1 || !E.tx || typeof E.tx !== 'object' || !E.own) { pr.push('no ledger'); return { ok: false, problems: pr }; }
  for (const id in E.tx) {
    const t = E.tx[id];
    if (!t || typeof t.sku !== 'string' || P4_HOW.indexOf(t.how) < 0 || (t.st !== 'ok' && t.st !== 'revoked')) pr.push('tx shape ' + id);
    else if (p4Grandfathered(t) && t.st !== 'ok') pr.push('grandfathered tx revoked: ' + id);
  }
  const o = p4OwnOf(E);
  if (JSON.stringify(o) !== JSON.stringify(E.own)) pr.push('own ' + JSON.stringify(E.own) + ' derives ' + JSON.stringify(o));
  if (!(E.ffBase === 0 || E.ffBase === 1 || E.ffBase === 2)) pr.push('ffBase ' + E.ffBase);
  const p = s.p2w || {}, sp = Math.max(E.ffBase | 0, o.ff ? 2 : 0);
  if (s.adFree !== o.adFree || s.supporter !== o.supporter || p.coinDoubler !== (o.x2 ? 1 : 0) || p.speedPlus !== sp)
    pr.push('mirrors ' + JSON.stringify({ adFree: s.adFree, supporter: s.supporter, coinDoubler: p.coinDoubler, speedPlus: p.speedPlus }));
  if (typeof s.speedSel === 'number' && s.speedSel > 2 + sp) pr.push('speedSel ' + s.speedSel);
  if (!p4SidOk(s.sid)) pr.push('sid ' + s.sid);
  const fl = s.p4 && s.p4.fl, cos = s.p4 && s.p4.cos;   // 4.5.5
  if (!fl || fl.ret === undefined || JSON.stringify(fl) !== JSON.stringify(p4FlShape(fl))) pr.push('flight log ' + JSON.stringify(fl));
  if (JSON.stringify(cos) !== JSON.stringify(p4CosShape(cos, fl))) pr.push('cosmetics ' + JSON.stringify(cos));
  if (JSON.stringify(s.consent) !== JSON.stringify(p4ConsentShape(s.consent))) pr.push('consent ' + JSON.stringify(s.consent));
  if (s.p4 && s.p4.bk) {                           // the backup key must exist, and nothing the old save owned may be missing now
    let raw = null; try { raw = localStorage.getItem(P4_BACKUP_KEY); } catch (_) {}
    const b = p4Backup();
    if (raw == null) pr.push('backup missing');
    else if (b && typeof b === 'object') {
      const sup = (have, had, what) => { if (Array.isArray(had)) for (const x of had) if (!(Array.isArray(have) && have.includes(x))) pr.push(what + ' lost: ' + x); };
      sup(s.ships, b.ships, 'ship'); sup(s.unlockedWeapons, b.unlockedWeapons, 'ability');
      for (const k in p35Obj(b.unlocks)) sup((s.unlocks || {})[k], b.unlocks[k], 'unlocks.' + k);
      const bp = p35Obj(b.p2w);
      if (b.adFree && !s.adFree) pr.push('adFree lost'); if (b.supporter && !s.supporter) pr.push('supporter lost');
      if (bp.coinDoubler && !p.coinDoubler) pr.push('×2 Coins lost'); if ((p.speedPlus | 0) < p35Int(bp.speedPlus, 0, 2)) pr.push('speedPlus lost');
    }
  }
  return { ok: !pr.length, problems: pr };
}

// ---- 4.1.8 the transfer code: NVT1.<rawLen>.<data>.<crc>. data = the payload JSON as UTF-8, LZW-compressed (codes start at 9
// bits and widen to 16 as the dictionary grows; it freezes at 65,536 entries; bits packed most-significant first), then base64url
// without padding; rawLen = the byte length of that JSON (catches truncation before decompressing); crc = CRC-32 (IEEE) of the
// text 'NVT1|<rawLen>|<data>' as 8 lowercase hex digits (copy errors; it is not security). The browser's compression streams
// are not used (Safari 14 lacks them). A code is a copy of a save: an import replaces the save and never merges, and nothing
// leaves the device.
const P4X_PREFIX = 'NVT1', P4X_MAX_CHARS = 200000, P4X_MAX_RAW = 1000000;   // longer codes / larger payloads are refused (E5)
const P4X_RUNS = 30;                               // run-log records in a code with "Include run history"
const P4X_LOCAL = ['settings', 'muted', 'consent'];   // device-local save keys (and save.p4.dev): never exported; on import the device keeps its own
const P4X_ERR = {                                  // exact texts (4.1.8)
  E1: "That isn't a NOVA transfer code.",
  E2: 'The code is incomplete. Copy the whole code and try again.',
  E3: (gv) => 'This code is from a newer version of NOVA (v' + gv + '). Update the game, then import it.',
  E4: 'The code is damaged (checksum mismatch). Copy it again from the other device.',
  E5: "The code can't be read.",
  E6: "This device's storage is full. Free some space, then try again.",
  E7: 'This code holds the same progress as this device.',
  E8: "The imported progress couldn't start, so your previous progress was restored.",
};
const p4xUtf8 = (s) => new TextEncoder().encode(s);
const p4xUtf8Str = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);   // throws on bytes that are not UTF-8
const p4xBits = (n) => 32 - Math.clz32(n);
function p4xLzw(bytes) {                           // bytes → packed codes. A code's width is what the decoder can tell from its own
  const out = [], dict = new Map();                // dictionary: max(9, bits of the largest code that can come next)
  let next = 256, acc = 0, nb = 0;
  const put = (code) => {
    const w = Math.max(9, p4xBits(next - 1));
    acc = (acc << w) | code; nb += w;
    while (nb >= 8) { nb -= 8; out.push((acc >>> nb) & 255); }
    acc &= (1 << nb) - 1;
  };
  if (!bytes.length) return new Uint8Array(0);
  let w = bytes[0];
  for (let i = 1; i < bytes.length; i++) {
    const c = bytes[i], k = w * 256 + c, hit = dict.get(k);
    if (hit !== undefined) { w = hit; continue; }
    put(w);
    if (next < 65536) dict.set(k, next++);         // the dictionary freezes at 65,536 entries
    w = c;
  }
  put(w);
  if (nb) out.push((acc << (8 - nb)) & 255);       // zero bits pad the last byte
  return Uint8Array.from(out);
}
function p4xUnlzw(bytes, max) {                    // → Uint8Array, 'long' (more than max bytes) or null (a code that cannot occur)
  const pre = new Int32Array(65536), last = new Uint8Array(65536), first = new Uint8Array(65536), len = new Int32Array(65536);
  for (let i = 0; i < 256; i++) { pre[i] = -1; last[i] = i; first[i] = i; len[i] = 1; }
  const out = new Uint8Array(max);
  let n = 0, next = 256, prev = -1, acc = 0, nb = 0, i = 0;
  const emit = (code) => {                         // the entry's bytes, written back to front along its prefix chain
    const L = len[code]; if (n + L > max) return false;
    for (let c = code, j = n + L - 1; c >= 0; c = pre[c], j--) out[j] = last[c];
    n += L; return true;
  };
  for (;;) {
    const w = Math.max(9, p4xBits(Math.min(next, 65535)));
    if (nb + (bytes.length - i) * 8 < w) break;    // what is left is the zero padding
    while (nb < w) { acc = (acc << 8) | bytes[i++]; nb += 8; }
    nb -= w; const code = (acc >>> nb) & ((1 << w) - 1); acc &= (1 << nb) - 1;
    if (prev < 0) { if (code > 255) return null; if (!emit(code)) return 'long'; prev = code; continue; }
    if (code > next || (code === next && next >= 65536)) return null;
    const fc = code < next ? first[code] : first[prev];   // code === next: the entry the encoder has just made (prev + its first byte)
    if (next < 65536) { pre[next] = prev; last[next] = fc; first[next] = first[prev]; len[next] = len[prev] + 1; next++; }
    if (!emit(code)) return 'long';
    prev = code;
  }
  return out.subarray(0, n);
}
const P4X_B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const P4X_B64R = (() => { const t = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) t[P4X_B64.charCodeAt(i)] = i; return t; })();
function p4xB64(b) {                               // base64url without padding
  const parts = [];
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((i + 1 < b.length ? b[i + 1] : 0) << 8) | (i + 2 < b.length ? b[i + 2] : 0);
    parts.push(P4X_B64[(n >> 18) & 63] + P4X_B64[(n >> 12) & 63] + (i + 1 < b.length ? P4X_B64[(n >> 6) & 63] : '') + (i + 2 < b.length ? P4X_B64[n & 63] : ''));
  }
  return parts.join('');
}
function p4xUnB64(s) {                             // → Uint8Array, or null for a character outside base64url or a length no encoder makes
  if (s.length % 4 === 1) return null;
  const out = new Uint8Array((s.length * 3) >> 2);
  let o = 0, acc = 0, nb = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), v = c < 128 ? P4X_B64R[c] : -1; if (v < 0) return null;
    acc = ((acc << 6) | v) & 0xffff; nb += 6;
    if (nb >= 8) { nb -= 8; out[o++] = (acc >> nb) & 255; }
  }
  return out.subarray(0, o);
}
const P4X_CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function p4xCrc(text) {                            // CRC-32 (IEEE) of the text's UTF-8 bytes → 8 lowercase hex digits
  const b = p4xUtf8(text); let c = -1;
  for (let i = 0; i < b.length; i++) c = P4X_CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return ((c ^ -1) >>> 0).toString(16).padStart(8, '0');
}
function p4xStrip(s) {                             // the save as it travels: a deep copy without the device-local keys
  const o = JSON.parse(JSON.stringify(s));
  for (const k of P4X_LOCAL) delete o[k];
  if (o.p4 && typeof o.p4 === 'object') delete o.p4.dev;
  return o;
}
function p4xEncode(withRuns, src) {                // → the code. src = { save, runs } encodes that save (NOVA.p4.xferEncode, tests); else this device's
  const s = src && src.save && typeof src.save === 'object' ? src.save : save;
  const P = { k: 'nova-xfer', v: 1, gv: GAME_VERSION, at: Date.now(), sid: p4SidOk(s.sid) ? s.sid : null, save: p4xStrip(s) };
  if (withRuns) P.runs = (src && Array.isArray(src.runs) ? src.runs : rlRead()).slice(-P4X_RUNS);
  const raw = p4xUtf8(JSON.stringify(P)), data = p4xB64(p4xLzw(raw));
  return P4X_PREFIX + '.' + raw.length + '.' + data + '.' + p4xCrc(P4X_PREFIX + '|' + raw.length + '|' + data);
}
function p4xVer(a, b) {                            // compares '2.3' and '2.10' as versions → -1 | 0 | 1
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
}
const P4X_DEPTH = 40, P4X_BADKEYS = ['__proto__', 'constructor', 'prototype'];
function p4xClean(root) {                          // a code can come from anyone: no text or key in it may turn into markup (< > ") or
  const todo = [root], deep = [0];                 // reach a prototype. Real saves hold none of these (tools/bot/xfer.js, chars); a list
  while (todo.length) {                            // instead of recursion: a code cannot overflow the stack
    const v = todo.pop(), d = deep.pop();
    if (typeof v === 'string') { if (/[<>"]/.test(v)) return false; continue; }
    if (!v || typeof v !== 'object') continue;
    if (d > P4X_DEPTH) return false;
    for (const k of Object.keys(v)) {
      if (/[<>"]/.test(k) || P4X_BADKEYS.indexOf(k) >= 0) return false;
      todo.push(v[k]); deep.push(d + 1);
    }
  }
  return true;
}
function p4xDecode(code) {                         // NOVA.p4.xferDecode → { ok:true, payload } | { ok:false, err:'E1'…'E5', text }; never writes
  const fail = (e, gv) => ({ ok: false, err: e, text: e === 'E3' ? P4X_ERR.E3(gv) : P4X_ERR[e] });
  const c = String(code == null ? '' : code).replace(/[\s\u00ad\u200b-\u200f\u2060]+/g, '');   // chat apps wrap long codes, some with invisible characters
  if (c.slice(0, P4X_PREFIX.length + 1) !== P4X_PREFIX + '.') return fail('E1');
  if (c.length > P4X_MAX_CHARS) return fail('E5');
  const f = c.split('.');
  if (f.length !== 4 || f[3].length < 8) return fail('E2');
  if (!/^\d{1,7}$/.test(f[1]) || +f[1] > P4X_MAX_RAW) return fail('E5');
  if (p4xCrc(P4X_PREFIX + '|' + f[1] + '|' + f[2]) !== f[3]) return fail('E4');
  const bin = p4xUnB64(f[2]); if (!bin) return fail('E5');
  const raw = +f[1], u = p4xUnlzw(bin, raw);
  if (u === 'long') return fail('E2'); if (!u) return fail('E5');
  if (u.length !== raw) return fail('E2');
  let P = null; try { P = JSON.parse(p4xUtf8Str(u)); } catch (_) { return fail('E5'); }
  if (!P || typeof P !== 'object' || P.k !== 'nova-xfer' || typeof P.v !== 'number' || !P.save || typeof P.save !== 'object' || Array.isArray(P.save)) return fail('E5');
  if (typeof P.gv !== 'string' || !/^\d{1,4}(\.\d{1,4}){0,3}$/.test(P.gv)) return fail('E5');
  if (P.v > 1 || p4xVer(P.gv, GAME_VERSION) > 0) return fail('E3', P.gv);
  if (!p4xClean(P.save) || !p4xClean(P.runs)) return fail('E5');
  return { ok: true, payload: P };
}

// ---- 4.1.8 import through the boot pipeline: validate → the bundle (the device as it was) → the new save → reload; the boot
// runs as always (load → migrateSave → … → p35Norm → p4Norm), so an imported 2.1 save gets the 2.2 migration exactly as in place.
// The bundle (nova_xfer_backup_v1) and the state (nova_xfer_state) are not part of the save.
const P4X_BUNDLE_KEY = 'nova_xfer_backup_v1', P4X_STATE_KEY = 'nova_xfer_state';   // p4xBootGuard / p4xPutBack spell them out (they run before this line)
const P4X_TXT = {
  copied: (n) => 'Transfer code copied (' + p3bNum(n) + ' characters).',
  filed: (name) => 'Transfer code saved as ' + name,
  select: 'Select the code below to copy it',
  encFail: "Couldn't make a transfer code. Try again.",
  done: 'Transfer complete. Welcome back, pilot.',
  undone: 'Previous progress restored.',
  undoAsk: (d) => 'Restore the progress this device had before the import on ' + d + '? Progress made since then is lost.',
};
const P4X_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p4xDate = (ms) => { const d = new Date(+ms); return +ms > 0 && isFinite(d.getTime()) ? P4X_MON[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear() : 'an unknown date'; };
function p4xHeld() { return p4xHeld.on === true; }   // persist() hook: the storage holds an import or an Undo and the page reloads; nothing may overwrite it
function p4xPutBack(B) {                           // the bundle → storage: the save, the run log and both backups as they were (null removes the key).
  const put = (k, v) => { if (typeof v === 'string') localStorage.setItem(k, v); else localStorage.removeItem(k); };   // literal keys: the boot
  try {                                            // guard calls this before RUNLOG_KEY and the backup keys are defined
    put('nova_survivor_save_v2', B.save); put('nova_runlog_v1', B.runlog);
    put('nova_survivor_save_pre35_backup', B.pre35); put('nova_survivor_save_pre23_backup', B.pre23);
    return true;
  } catch (_) { return false; }
}
function p4xBootGuard() {                          // boot, before the save loads (a one-line hook above P35_BOOT_RAW; no region constant exists yet):
  try {                                            // a boot that starts while an import applies counts; at the second (the imported save
    const S = JSON.parse(localStorage.getItem('nova_xfer_state') || 'null');   // crashed a boot) the bundle goes back and this boot runs
    if (!S || typeof S !== 'object' || S.st !== 'applying') return;           // on it, so its menu shows E8
    S.n = (S.n | 0) + 1;
    if (S.n >= 2) { const B = JSON.parse(localStorage.getItem('nova_xfer_backup_v1') || 'null'); if (B && typeof B === 'object' && p4xPutBack(B)) S.st = 'failed'; }
    localStorage.setItem('nova_xfer_state', JSON.stringify(S));
  } catch (_) {}
}
function p4xState() { try { const S = JSON.parse(localStorage.getItem(P4X_STATE_KEY) || 'null'); return S && typeof S === 'object' ? S : null; } catch (_) { return null; } }
function p4xSetState(S) { try { localStorage.setItem(P4X_STATE_KEY, JSON.stringify(S)); return true; } catch (_) { return false; } }
function p4xBundle() { try { const B = JSON.parse(localStorage.getItem(P4X_BUNDLE_KEY) || 'null'); return B && typeof B === 'object' && typeof B.save === 'string' ? B : null; } catch (_) { return null; } }
const p4xFail = (e) => ({ ok: false, err: e, text: P4X_ERR[e] });
function p4xSummary(P) {                           // the import summary (4.1.8), plus E7 / "older" against this device
  const s = P.save, cs = +s.coins || 0, ps = +s.playSec || 0, same = p4SidOk(s.sid) && s.sid === save.sid;
  const pl = (n, one, many) => p3bNum(n) + ' ' + (n === 1 ? one : many);
  const ships = Array.isArray(s.ships) ? s.ships.length : 1, clears = s.exp && typeof s.exp === 'object' ? Math.max(0, Math.floor(+s.exp.clears || 0)) : 0;
  const played = ps >= 3600 ? p3bNum(Math.floor(ps / 3600)) + ' h played' : Math.floor(Math.max(0, ps) / 60) + ' min played';
  return { at: +P.at || 0, gv: P.gv, coins: Math.max(0, Math.floor(cs)), ships, clears, playSec: ps,
    head: 'Code from ' + p4xDate(P.at) + ' · NOVA v' + P.gv,
    line: [pl(Math.max(0, Math.floor(cs)), 'coin', 'coins'), pl(ships, 'ship', 'ships'), pl(clears, 'clear', 'clears'), played].join(' · '),
    same: same && ps === (+save.playSec || 0) && cs === (+save.coins || 0),   // E7
    older: same && ps < (+save.playSec || 0) };    // "This code is older than this device's progress."
}
function p4xBuild(P, at) {                         // step 3: the code's save + this device's device-local keys + the entitlement union
  const N = JSON.parse(JSON.stringify(P.save)), cur = save;
  for (const k of P4X_LOCAL) { delete N[k]; if (cur[k] !== undefined) N[k] = JSON.parse(JSON.stringify(cur[k])); }
  const dev = p4Shape(cur.p4).dev;
  dev.imports = dev.imports.concat([{ at, gv: P.gv, sid: p4SidOk(N.sid) ? N.sid : null }]).slice(-5);
  N.p4 = Object.assign({}, p35Obj(N.p4), { dev }); delete N.p4.bk;   // the code's backups stayed on its device: the checks look for none here
  if (N.p35 && typeof N.p35 === 'object' && !Array.isArray(N.p35)) delete N.p35.bk;
  // the device keeps its own ledger; the code's entries join as how 'x' (they count while billing is simulated, grandfathered ones
  // everywhere: 4.1.4 derive). ffBase is coin progress: it travels with the save. own = what the code's device derived, so this
  // boot's p4Norm drops the Starlight paints when a Supporter Pack from the code does not count here.
  const mine = p4EntShape(cur.ent), code = p4EntShape(N.ent), tx = Object.assign({}, mine.tx);
  for (const id in code.tx) if (!tx[id]) tx[id] = Object.assign({}, code.tx[id], { how: 'x' });
  N.ent = { v: 1, tx, own: code.own, ffBase: N.p4v === 1 ? code.ffBase : 0 };   // a pre-2.3 save: its 2.3 migration sets ffBase
  if (N.p4v === 1) p4Mirrors(N);                   // the 2.2 fields say what the code's ledger says: p4Adopt finds nothing in a code
  return N;
}
function p4xImport(code, opt) {                    // NOVA.p4.xferImport; the sheet's Check code ({ dry:true }) and Replace my progress
  opt = opt || {};
  const d = p4xDecode(code); if (!d.ok) return d;  // 1. E1-E5
  const P = d.payload, s = P.save, sum = p4xSummary(P);
  if (sum.same) return p4xFail('E7');
  if (opt.dry) return { ok: true, summary: sum };
  if (!p4Ok()) return { ok: false, err: 'gate', text: P4_TXT.gate };   // the device's own 2.3 update finishes first (its ledger joins the union)
  const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const at = Date.now(), B = { at, save: get(SAVE_KEY), runlog: get(RUNLOG_KEY), pre35: get(P35_BACKUP_KEY), pre23: get(P4_BACKUP_KEY) }, B0 = get(P4X_BUNDLE_KEY);
  try { localStorage.setItem(P4X_BUNDLE_KEY, JSON.stringify(B)); } catch (_) { return p4xFail('E6'); }   // 2. nothing else is written yet
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(p4xBuild(P, at)));       // 3.
    localStorage.setItem(RUNLOG_KEY, JSON.stringify(Array.isArray(P.runs) ? P.runs : []));
    if (s.p35v !== 1) localStorage.removeItem(P35_BACKUP_KEY);   // 4. a 2.1 save: its 2.2 migration this boot backs up the imported save
    if (s.p4v !== 1) localStorage.removeItem(P4_BACKUP_KEY);     //    (and a pre-2.3 save its 2.3 migration; the old backups are in the bundle)
    localStorage.setItem(P4X_STATE_KEY, JSON.stringify({ st: 'applying', at, gv: P.gv, n: 0 }));   // 5.
  } catch (_) {                                    // nothing is half-written: the device goes back to the bundle, the last import's Undo stays
    p4xPutBack(B); try { if (B0 == null) localStorage.removeItem(P4X_BUNDLE_KEY); else localStorage.setItem(P4X_BUNDLE_KEY, B0); } catch (_) {}
    return p4xFail('E6');
  }
  p4xHeld.on = true;
  if (opt.reload !== false) setTimeout(() => location.reload(), 60);   // 6. (reload:false is a test handle: the harness boots the storage itself)
  return { ok: true, summary: sum };
}
function p4xUndoBundle(B) {                        // what Undo writes: the device's progress as it was. What is not progress stays as it is now: the
  try {                                            // device-local keys (settings, consent) and the store account's purchases, restores and
    const s = JSON.parse(B.save), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b); let ch = false;   // refunds since the import
    for (const k of P4X_LOCAL) if (save[k] !== undefined && !eq(s[k], save[k])) { s[k] = save[k]; ch = true; }
    if (p4Ok() && s.p4v === 1 && s.ent && s.ent.tx) {
      for (const id in save.ent.tx) {              // the code's own entries (how 'x') go with the import
        const t = save.ent.tx[id], had = s.ent.tx[id];
        if (had ? !eq(had, t) : t.how !== 'x') { s.ent.tx[id] = t; ch = true; }
      }
      const q = save.p4.dev.rvk, d = s.p4 && s.p4.dev;   // refund notices not seen yet
      if (d && !eq(d.rvk, q)) { d.rvk = q; ch = true; }
    }
    return ch ? Object.assign({}, B, { save: JSON.stringify(s) }) : B;   // nothing changed: the raw text, byte for byte
  } catch (_) { return B; }
}
function p4xUndo(opt) {                            // 7. Undo last import: the bundle goes back, then a reload; the boot that shows it drops the bundle
  const B = p4xBundle(); if (!B) return { ok: false, err: 'none' };
  if (!p4xPutBack(p4xUndoBundle(B))) return p4xFail('E6');
  p4xSetState({ st: 'undone', at: B.at });
  p4xHeld.on = true;
  if (!opt || opt.reload !== false) setTimeout(() => location.reload(), 60);
  return { ok: true };
}
function p4xBootStep() {                           // p4BootDone: the transfer state after a boot that finished
  const S = p4xState(); if (!S) return;
  const drop = () => { try { localStorage.removeItem(P4X_BUNDLE_KEY); } catch (_) {} };   // it is on the device now: a second Undo would only lose progress
  const tr = (op, result) => { if (typeof p4Track === 'function') p4Track('xfer', { op, result }); };   // 4.2.2 (Part A3)
  if (S.st === 'applying') {
    if (P4_FAIL === 'boot') return;                // test hook (6): this boot "crashed" before it finished; the next boot counts it
    p4xSetState({ st: 'ok', at: S.at, gv: S.gv });
    toast(P4X_TXT.done, 2600, true); tr('import', 'ok');
  } else if (S.st === 'failed') { p4xSetState({ st: 'idle' }); drop(); toast(P4X_ERR.E8, 4200, true); tr('import', 'failed'); }
  else if (S.st === 'undone') { p4xSetState({ st: 'idle' }); drop(); toast(P4X_TXT.undone, 2400, true); tr('undo', 'ok'); }
}
function p4xNative() { return !!(window.Capacitor && (typeof window.Capacitor.isNativePlatform !== 'function' || window.Capacitor.isNativePlatform())); }   // the Android app
function p4xExport(how) {                          // Copy code / Save as file (4.1.8): the clipboard with exportRunLog's textarea fallback, or a .txt
  let code = '';
  try { code = p4xEncode(!!($('p4xRuns') && $('p4xRuns').checked)); } catch (_) { toast(P4X_TXT.encFail, 1800); return null; }
  const ta = $('p4xOut'), tr = (r) => { if (typeof p4Track === 'function') p4Track('xfer', { op: 'export', result: r }); };
  if (save.p4 && save.p4.dev && p4Ok()) { save.p4.dev.lastExport = Date.now(); persist(); }
  const shown = () => { if (ta) { ta.value = code; ta.classList.remove('hidden'); try { ta.focus(); ta.select(); } catch (_) {} } };
  const legacy = () => {
    shown();
    try { if (ta && document.execCommand && document.execCommand('copy')) { toast(P4X_TXT.copied(code.length), 2000); tr('copy'); return; } } catch (_) {}
    toast(P4X_TXT.select, 2200); tr('shown');
  };
  if (how === 'file') {
    if (!p4xNative() && typeof Blob === 'function' && window.URL && URL.createObjectURL) {
      try {
        const name = 'nova-transfer-' + todayStr() + '.txt', url = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
        const a = document.createElement('a'); a.href = url; a.download = name; a.style.display = 'none';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 5000);
        toast(P4X_TXT.filed(name), 2200); tr('file'); return code;
      } catch (_) {}
    }
  }
  try {                                            // Android WebViews may drop downloads silently: the clipboard (or the text) instead
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => { toast(P4X_TXT.copied(code.length), 2000); tr('copy'); }, legacy);
    else legacy();
  } catch (_) { legacy(); }
  return code;
}
// the sheet: Settings → Data & privacy
function p4xPanel(id, on) { const el = $(id); if (el) el.classList.toggle('hidden', !on); }
function p4xReset() {
  for (const id of ['p4xIn', 'p4xSum', 'p4xErr', 'p4xUndoBox', 'p4xOut', 'p4xOlder']) p4xPanel(id, false);
  const c = $('p4xCode'); if (c) c.value = ''; const g = $('p4xGo'); if (g) g.disabled = false;
  p4xPanel('p4xUndo', !!p4xBundle());              // shown while the bundle exists
  p4xPanel('p4xFile', !p4xNative());               // the app's WebView drops downloads: Copy code is the way out there
}
function p4xSee(id) { const e = $(id); if (e) { try { e.scrollIntoView({ block: 'nearest' }); } catch (_) {} } }   // small screens: the answer is below the fold
function p4xOpen() { p4xReset(); p4RestoreUI(); p4AnRender(); show('p4Data'); }
function p4xErrUI(r) { const e = $('p4xErr'); if (e) e.textContent = r.text || P4X_ERR.E5; p4xPanel('p4xErr', true); p4xPanel('p4xSum', false); p4xSee('p4xErr'); }
function p4xCheckUI() {
  const r = p4xImport($('p4xCode').value, { dry: true });
  if (!r.ok) { p4xErrUI(r); if (typeof p4Track === 'function') p4Track('xfer', { op: 'import', result: String(r.err || 'error').toLowerCase() }); return r; }
  $('p4xSumHead').textContent = r.summary.head;
  $('p4xSumLine').innerHTML = r.summary.line.split(' · ').map(x => '<span>' + p3Esc(x) + '</span>').join(' · ');   // a line breaks between two items only
  p4xPanel('p4xOlder', r.summary.older); p4xPanel('p4xRunEnds', G.state !== 'menu'); p4xPanel('p4xErr', false); p4xPanel('p4xSum', true);
  const g = $('p4xGo'); if (g) g.disabled = false;
  p4xSee('p4xSum');
  return r;
}
function p4xPickFile(input) {                      // Open a file: a code that Save as file wrote, read into the box and checked
  const f = input && input.files && input.files[0]; if (!f) return;
  const fail = () => p4xErrUI(p4xFail('E5'));
  p4xPanel('p4xUndoBox', false); p4xPanel('p4xIn', true); p4xPanel('p4xSum', false); $('p4xCode').value = '';
  try {
    if (f.size > P4X_MAX_CHARS * 2) throw new Error('too long for a code');
    const rd = new FileReader();
    rd.onload = () => { $('p4xCode').value = String(rd.result || '').trim(); p4xCheckUI(); };
    rd.onerror = fail; rd.readAsText(f);
  } catch (_) { fail(); }
  input.value = '';                                // the same file can be chosen again
}
function p4xGoUI() {
  const g = $('p4xGo'); if (g) g.disabled = true;
  const r = p4xImport($('p4xCode').value);
  if (!r.ok) { if (g) g.disabled = false; if (r.err === 'gate') toast(r.text, 2000); else p4xErrUI(r); }
  return r;
}
(function p4xWire() {
  const on = (id, f) => { const el = $(id); if (el) el.addEventListener('click', f); };
  on('setData', p4xOpen);
  on('p4xCopy', () => p4xExport('copy')); on('p4xFile', () => p4xExport('file'));
  on('p4xPaste', () => { p4xPanel('p4xUndoBox', false); p4xPanel('p4xIn', true); const c = $('p4xCode'); if (c) { try { c.focus(); } catch (_) {} } });
  on('p4xOpenFile', () => { const i = $('p4xPick'); if (i) i.click(); });
  const pick = $('p4xPick'); if (pick) pick.addEventListener('change', () => p4xPickFile(pick));
  on('p4xCheck', p4xCheckUI); on('p4xGo', p4xGoUI);
  const ta = $('p4xCode'); if (ta) ta.addEventListener('input', () => { p4xPanel('p4xSum', false); p4xPanel('p4xErr', false); });   // a summary is for the code it checked
  on('p4xCancel', () => { p4xPanel('p4xSum', false); p4xPanel('p4xErr', false); });
  on('p4xUndo', () => {
    const B = p4xBundle(); if (!B) { p4xPanel('p4xUndo', false); return; }
    $('p4xUndoAsk').textContent = P4X_TXT.undoAsk(p4xDate(B.at)) + (G.state !== 'menu' ? ' ' + $('p4xRunEnds').textContent : ''); p4xPanel('p4xIn', false); p4xPanel('p4xUndoBox', true);
    p4xSee('p4xUndoBox');
  });
  on('p4xUndoNo', () => p4xPanel('p4xUndoBox', false));
  on('p4xUndoGo', () => { const r = p4xUndo(); if (!r.ok && r.text) toast(r.text, 2400); });
})();

// ---- 4.2 analytics plumbing with no provider (Part A3): the consent record, the event schema and its validator, a sink that sends
// nothing. While P4_AN_PROVIDER is null the prompt never shows and no event is queued, stored or sent; p4Track still validates every
// event, so a wrong one is found now (NOVA.p4.anStats().dropped). The soft launch puts the provider's name here and loads a file
// with its window.P4AnSink before game.js (README "Plugging in analytics"). Every event goes through p4Track; none carries a name,
// callsign, free text, save id or device id.
const P4_AN_PROVIDER = null;                       // e.g. 'Firebase' at soft launch (at most 40 characters); a new name asks every player again
const P4_AN_ASKS = 3;                              // prompts without an answer (Back, a tap outside) before the answer counts as 'denied'
const P4_AN_GUARD = 700;                           // ms: a tap as the prompt comes up is no answer (on a small phone its buttons lie over PLAY)
const P4_AN_QUEUE = 200, P4_AN_TAP = 100;          // events waiting for the sink (memory only); events NOVA.p4.anTap keeps for tests
const P4_AN_STR = /^[a-z0-9_.:\-]*$/i;             // every string value: these characters, at most 40 of them
const P4_AN_TXT = {                                // exact texts (4.2.1); the prompt's title and buttons are in index.html
  body: (p) => 'Share anonymous gameplay statistics (runs, choices, performance) with ' + p + '. No personal data, no ad profile. '
    + 'You can change this any time in Settings → Data & privacy.',
  off: 'Off. This build has no analytics: nothing leaves your device.',
  sw: 'Share gameplay statistics',
  small: (p) => 'Anonymous, sent to ' + p + '. Off unless you turn it on.',
};
const P4_EVENTS = {                                // 4.2.2: the allowlist, event → its fields
  app_open: ['gv', 'ships', 'clears', 'days'],
  run_start: ['ship', 'rung', 'mut', 'wk', 'meta', 'clean', 'pure', 'speed', 'map'],
  run_end: ['ship', 'wk', 'out', 'ew', 'dur', 'kills', 'coins', 'lvl', 'rung', 'mut', 'map'],
  card_pick: ['lvl', 'kind', 'id', 'offer'],
  cache_pick: ['src', 'kind', 'id', 'wave'],
  charge_use: ['kind', 'n'],
  unlock: ['kind', 'id', 'why'],
  ability_equip: ['id', 'slot', 'lv'],
  hardpoint_buy: ['t', 'n'],
  store_view: ['from'],
  store_buy: ['sku', 'result'],
  store_restore: ['result', 'n'],
  ad_show: ['placement', 'result'],
  weekly_start: ['wk', 'gen', 'ship'],             // 4.3 emits the weekly events, 4.5 log_mark and cos_equip
  weekly_end: ['wk', 'medal', 'score'],
  log_mark: ['vol', 'mark'],
  cos_equip: ['kind', 'id'],
  xfer: ['op', 'result'],
  perf: ['fps10', 'fps50', 'alive', 'wave'],
};
const P4_EVENT_ARR = { card_pick: ['offer'] };     // the only fields that may hold an array (at most 4 strings)
const P4_AN = { test: null, tap: p4AnTapFlag(), ev: [], q: [], sent: 0, dropped: 0, why: '', perf: null };   // test = NOVA.p4.setProvider
function p4AnTapFlag() { try { return window.NOVA.p4.__anTap === true; } catch (_) { return false; } }   // test hook: the tap from the first event on
const p4NoSink = { id: null, send() { return Promise.resolve({ ok: true }); } };   // 4.2.3: takes a batch [{ name, props }], sends nothing
if (!window.P4AnSink || typeof window.P4AnSink !== 'object') window.P4AnSink = p4NoSink;   // a provider file loaded before game.js wins
const p4AnProv = () => P4_AN.test || P4_AN_PROVIDER;

// 4.2.1 consent: save.consent = { an:'unset'|'granted'|'denied', at (when), prov (the provider it was for) }, plus n while an ask has
// no answer yet. Device-local: P4X_LOCAL keeps it out of transfer codes, and Undo keeps this device's latest answer.
function p4ConsentShape(c) {
  const C = p35Obj(c), prov = typeof C.prov === 'string' && C.prov ? C.prov.slice(0, 40) : null, n = p35Int(C.n, 0, P4_AN_ASKS);
  if (prov && (C.an === 'granted' || C.an === 'denied')) return { an: C.an, at: p4Num(C.at), prov };
  return prov && n ? { an: 'unset', at: 0, prov, n } : { an: 'unset', at: 0, prov: null };   // an answer to no provider is no answer
}
function p4ConsentSync() {                         // the record against the provider in use (boot, setProvider); none: it is left alone
  const p = p4AnProv(), c = save.consent; if (p === null || !c) return;
  if (c.prov !== null && c.prov !== p) save.consent = p4ConsentShape(null);            // it was about another provider: asked again
  else if (c.an === 'unset' && (c.n | 0) >= P4_AN_ASKS) p4ConsentSet(false);           // the app was closed on the last ask
}
function p4ConsentSet(on) {                        // the player's answer: the prompt, the Settings switch, or the last ask left unanswered
  save.consent = { an: on ? 'granted' : 'denied', at: Date.now(), prov: p4AnProv() };
  if (!on) { P4_AN.q.length = 0; P4_AN.perf = null; }   // what was waiting is never sent
  persist();
}
function p4AnOn() { const p = p4AnProv(), c = save.consent; return p !== null && !!c && c.an === 'granted' && c.prov === p; }

// 4.2.2 the validator, 4.2.3 the queue
function p4AnEvent(name, props) {                  // → { name, props } (a clean copy), or a string: why the event is dropped
  if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(P4_EVENTS, name)) return 'unknown event';
  if (props !== undefined && (!props || typeof props !== 'object' || Array.isArray(props))) return 'props';
  const str = (v) => typeof v === 'string' && v.length <= 40 && P4_AN_STR.test(v), out = {};
  for (const k of Object.keys(props || {})) {
    if (P4_EVENTS[name].indexOf(k) < 0) return 'field ' + k.slice(0, 40);
    let v = props[k];
    if (Array.isArray(v)) {
      v = Array.from(v);
      if ((P4_EVENT_ARR[name] || []).indexOf(k) < 0 || v.length > 4 || !v.every(str)) return 'array ' + k;
    } else if (!(typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)) || str(v))) return 'value ' + k;
    out[k] = v;
  }
  return { name, props: out };
}
function p4AnPut(name, props, live) {              // validate, tap, queue → true when the event is valid. Never throws.
  let e = 'error', nm = '?';
  try { nm = String(name).slice(0, 40); e = p4AnEvent(name, props); } catch (_) {}
  if (typeof e === 'string') { P4_AN.dropped++; P4_AN.why = nm + ': ' + e; return false; }
  if (P4_AN.tap) { P4_AN.ev.push(e); if (P4_AN.ev.length > P4_AN_TAP) P4_AN.ev.shift(); }
  if (live && p4AnOn()) { P4_AN.q.push(e); p4AnTrim(); }
  return true;
}
function p4AnTrim() {                              // the oldest events go first, counted as dropped
  const n = P4_AN.q.length - P4_AN_QUEUE; if (n > 0) { P4_AN.q.splice(0, n); P4_AN.dropped += n; P4_AN.why = 'queue full'; }
}
function p4Track(name, props) { return p4Track.ready === true && p4AnPut(name, props, true); }   // the only way the game emits an event
p4Track.ready = true;                              // before this line (the unlock log of the 2.1 / 2.2 updates at boot) nothing is tracked
function p4AnFlush() {                             // the queue → the sink: at a run's end and when the app goes to the background
  if (!P4_AN.q.length || !p4AnOn()) return;
  const batch = P4_AN.q; P4_AN.q = [];
  p4Call(P4_AN.test ? p4NoSink : window.P4AnSink, 'send', [batch], { ok: false }).then(r => {   // a test provider never reaches a real sink
    if (r.ok) P4_AN.sent += batch.length;
    else if (p4AnOn()) { P4_AN.q = batch.concat(P4_AN.q); p4AnTrim(); }   // kept for the next flush
  });
}

// 4.2.2 the run's events: run_start from startRun, the rest from the run-log record at the run's end
function p4OnRunStart() {                          // startRun's last line
  p4AdReset();
  if (P4_ASK_ON) p4AskDone(null);                  // the prompt is never up during a run
  P4_AN.perf = null;
  if (G.wk) p4Track('weekly_start', { wk: G.wk.id, gen: G.wk.gen, ship: G.wk.ship });   // Phase 4 · B
  p4Track('run_start', { ship: p4RunShip(), rung: G.rung | 0, mut: G.mut || 'none', wk: G.p4Lend ? 1 : 0,
    meta: G.metaOn === false ? 0 : 1, clean: G.cleanRun ? 1 : 0, pure: G.pure ? 1 : 0, speed: Math.round(curSpeed() * 100) / 100, map: MP().id });
}
const P4_AN_CH = { b: 'banish', l: 'lock', s: 'skip', rc: 'reroll', rcoin: 'coin_reroll' };   // rec.ch → charge_use kinds
function p4PerfTick(rawMs) {                       // novaFrameHooks, every frame: one fps sample per second of play, only while p4AnOn()
  if (G.state !== 'play' || !(rawMs > 0 && rawMs < 1000) || !p4AnOn()) return;   // a frame of 1 s or more: the app was away
  const P = P4_AN.perf || (P4_AN.perf = { n: 0, ms: 0, fps: [], alive: 0 });
  P.n++; P.ms += rawMs; if (P.ms < 1000) return;
  if (P.fps.length < 7200) P.fps.push(Math.round(P.n * 1000 / P.ms));
  P.alive = Math.max(P.alive, G.enemies.length); P.n = 0; P.ms = 0;
}
function p4AnRun(rec) {                            // card ids as in the run log ('wl.nova', 'st.dmg'); kind = the part before the first dot
  const num = (v) => (isFinite(+v) ? +v : 0), kind = (id) => String(id).split('.')[0], P = P4_AN.perf;
  p4AnFlush(); P4_AN.perf = null;                  // what the run itself queued goes first, so the queue holds its record's events whole
  p4Track('run_end', { ship: rec.ship, wk: rec.wk ? 1 : 0, out: rec.out, ew: num(rec.ew), dur: num(rec.dur), kills: num(rec.kills),
    coins: num(rec.coins), lvl: num(rec.lvl), rung: rec.rung | 0, mut: rec.mut || 'none', map: typeof rec.map === 'string' ? rec.map : 'frontier' });
  for (const L of rec.lu || []) {                  // [level, 'id|id|id', the index taken | an id | 'skip', …]
    const offer = String(L[1]).split('|').filter(Boolean), id = typeof L[2] === 'number' ? offer[L[2]] : L[2];
    p4Track('card_pick', { lvl: num(L[0]), kind: kind(id), id, offer });
  }
  for (const c of rec.cache || []) {               // [wave, src, ids, the index taken | 'salvage', …]
    const id = typeof c[3] === 'number' ? c[2][c[3]] : c[3];
    p4Track('cache_pick', { src: c[1], kind: kind(id), id, wave: num(c[0]) });
  }
  for (const k in P4_AN_CH) { const n = num((rec.ch || {})[k]); if (n > 0) p4Track('charge_use', { kind: P4_AN_CH[k], n }); }
  if (P && P.fps.length) {                         // fps10 = the slow tenth of the run's seconds, fps50 = the median; alive = the most enemies at a sample
    const f = P.fps.slice().sort((a, b) => a - b), q = (x) => f[Math.min(f.length - 1, Math.floor(f.length * x))];
    p4Track('perf', { fps10: q(0.1), fps50: q(0.5), alive: P.alive, wave: num(rec.ew) });
  }
  p4AnFlush();
}
function p4OnRunLogged(rec) {                      // rlCommit, once per run (also a run recovered at boot); never throws: the record is stored after it
  let md = null; try { if (rec.wk) md = p4WkOnLogged(rec); } catch (_) {}   // Phase 4 · B: the week's best result and medals
  try { p4LogRun(rec, md); } catch (_) {}          // 4.5: Flight Log points
  try { p4AnRun(rec); } catch (_) {}
  if (P4_BOOTED) p4AskSoon();                      // 4.2.1: a run has just ended; a run recovered at boot asks nothing
}

// 4.2.1 the prompt (#p4Consent) and the Settings switch
let P4_ASK_ON = false, P4_ASK_T = 0, P4_ASK_AT = 0;   // up now, the timer, when it came up
function p4AskDue() { return p4AnProv() !== null && p4Ok() && !!save.consent && save.consent.an === 'unset'; }
function p4AskSoon(ms) { if (!P4_ASK_ON && !P4_ASK_T && p4AskDue()) P4_ASK_T = setTimeout(p4AskShow, ms || 600); }
function p4AskShow() {                             // on the bare menu only: no run, no notice, no open sheet; a toast is read first
  P4_ASK_T = 0; if (P4_ASK_ON || !p4AskDue()) return;
  if (!p4NoticeFree() || document.querySelector('.screen.overlay:not(.hidden)')) { p4AskSoon(2000); return; }
  if (!$('toast').classList.contains('hidden')) { p4AskSoon(700); return; }
  const el = $('p4Consent'), body = $('p4ConsentBody'), p = p4AnProv(); if (!el || !body) return;
  P4_ASK_ON = true; P4_ASK_AT = performance.now();
  save.consent = { an: 'unset', at: 0, prov: p, n: (save.consent.n | 0) + 1 }; persist();   // counted when shown: closing the app on it counts too
  body.textContent = P4_AN_TXT.body(p); show('p4Consent'); el.scrollTop = 0;
  const card = el.querySelector('.modal-card'); if (card) { try { card.focus({ preventScroll: true }); } catch (_) {} }   // the keyboard leaves the menu; no button is preselected
}
function p4AskDone(on) {                           // true / false = the buttons; null = no answer (Escape, Back, a tap outside)
  if (!P4_ASK_ON) return;
  P4_ASK_ON = false; hide('p4Consent');
  if (on !== null || (save.consent.n | 0) >= P4_AN_ASKS) p4ConsentSet(on === true);
}
function p4AnRender() {                            // Settings → Data & privacy → Analytics
  const box = $('p4AnBox'), p = p4AnProv(); if (!box) return;
  if (p === null) { box.innerHTML = '<p class="p4d-txt">' + P4_AN_TXT.off + '</p>'; return; }
  box.innerHTML = '<label class="set-row"><span class="set-txt"><b>' + P4_AN_TXT.sw + '</b><small>' + p3Esc(P4_AN_TXT.small(p)) + '</small></span>'
    + '<input type="checkbox" class="set-switch" id="p4AnSwitch"' + (p4AnOn() ? ' checked' : '') + ' /></label>';
  $('p4AnSwitch').onchange = (e) => {
    if (p4Ok()) { p4ConsentSet(e.target.checked); return; }
    e.target.checked = false; toast(ico('lock', 14) + ' ' + P4_TXT.gate, 2000);   // the 2.3 update is unfinished: nothing is written
  };
}
function p4AnSetProvider(name) {                   // NOVA.p4.setProvider (test only): the prompt path; the sink stays p4NoSink
  P4_AN.test = typeof name === 'string' && name ? name.slice(0, 40) : null; P4_AN.q.length = 0; P4_AN.perf = null;
  if (P4_ASK_ON) { P4_ASK_ON = false; hide('p4Consent'); }
  if (p4Ok()) { p4ConsentSync(); persist(); }
  p4AnRender();
  return p4AnProv();
}
(function p4AnWire() {
  const on = (id, v) => { const el = $(id); if (el) el.addEventListener('click', () => { if (performance.now() - P4_ASK_AT >= P4_AN_GUARD) p4AskDone(v); }); };
  on('p4ConsentNo', false); on('p4ConsentYes', true);
  on('p4ConsentOut', null);                        // the area around the card; Escape and Android back click it too (closeTopSheet)
  document.addEventListener('visibilitychange', () => { if (document.hidden) p4AnFlush(); });
})();

// ---- 5: p4BootDone (the wire-up's last line): provider init after the menu is up (never blocking it), app_open
let P4_BOOTED = false;
function p4AppOpenProps() {                        // app_open (4.2.2): days = since the oldest run in the run log
  let days = 0; try { const r = rlRead()[0]; if (r && r.ts > 0) days = Math.max(0, Math.floor((Date.now() - r.ts) / 864e5)); } catch (_) {}
  return { gv: GAME_VERSION, ships: (save.ships || []).length, clears: (save.exp && save.exp.clears) | 0, days };
}
function p4BootDone() {
  if (P4_BOOTED) return; P4_BOOTED = true;
  const B = p4Bill();
  try { if (typeof B.onUpdate === 'function') B.onUpdate(p4OnUpdate); } catch (_) {}
  setTimeout(() => {
    p4Call(B, 'init', [P4_SKUS.slice()], { ok: false, why: 'error' })
      .then(r => (r.ok ? p4Call(B, 'prices', [P4_SALE_SKUS.slice()], { ok: false }) : null))
      .then(pr => { if (pr && pr.ok && pr.list && typeof pr.list === 'object') { P4_PRICES = pr.list; p4StoreRedraw(); } });
    p4Call(p4AdsP(), 'init', [], { ok: false });
  }, 50);
  const rq = save.p4 && save.p4.dev && save.p4.dev.rvk; if (Array.isArray(rq) && rq.length) p4RvkSoon(2500);   // a refund notice not seen yet (4.1.7)
  p4xBootStep();                                   // the transfer state (4.1.8): an import finished, failed (E8) or was undone
  if (typeof p4Track === 'function') p4Track('app_open', p4AppOpenProps());   // 4.2.2 (Part A3 implements p4Track)
}
function novaPhase4Exports() {                     // NOVA.p4 (4.1.11, 6); __failAt is read before the wire-up (P4_FAIL)
  if (!window.NOVA) return;
  NOVA.p4 = {
    ent: () => JSON.parse(JSON.stringify(p4Ent())),
    catalog: () => P4_CATALOG.map(c => Object.assign({}, c, { name: p4Name(c.sku), forSale: p4ForSale(c.sku), price: p4PriceLabel(c.sku) })),
    buy: (sku) => p4Buy(sku), restore: () => p4Restore(), revive: () => p4Revive(),
    simNext: (o) => { P4_SIM_Q.push(String(o)); return P4_SIM_Q.slice(); },
    simNextAd: (w) => { P4_SIM_AD_Q.push(String(w)); return P4_SIM_AD_Q.slice(); },
    simRevoke: (sku) => p4SimRevoke(sku), simAccount: () => p4SimRead(),
    adShow: (p) => p4AdShow(p), adMuted: p4AdMuted, pending: () => Object.keys(P4_PEND), check: p4Check, backup: p4Backup, xferEntOk: p4XferEntOk,
    xferEncode: (withRuns, src) => p4xEncode(!!withRuns, src), xferDecode: (code) => p4xDecode(code),
    xferImport: (code, opt) => p4xImport(code, opt), xferUndo: (opt) => p4xUndo(opt), xferState: p4xState, xferBundle: p4xBundle,
    track: (name, props) => p4AnPut(name, props, false),   // 4.2.5: validates (and taps) only, never queued or sent
    anTap: (on) => { P4_AN.tap = !!on; if (!on) P4_AN.ev = []; return P4_AN.tap; }, anEvents: () => JSON.parse(JSON.stringify(P4_AN.ev)),
    anStats: () => ({ sent: P4_AN.sent, dropped: P4_AN.dropped, queued: P4_AN.q.length, why: P4_AN.why }), setProvider: p4AnSetProvider,   // why = the last drop
    __failAt: null,
  };
}
// p4Norm() runs at the end of PHASE 4 · B: the 2.4 save blocks need that region's tables
// ===== end PHASE 4 · A =====

// ===== PHASE 4 · B =====
// ================================================================== PHASE 4 · B · CADENCE (release 2.4)
// Spec: docs/phase4-breadth-and-cadence.md 4.3 (the weekly challenge: one fair, fixed loadout per ISO week) and 4.5 (the Flight Log).
// A weekly run is a run with a loan: G.wk (the week's setup), G.p4Lend (guns, ability, coin tracks) and G.p4Ship are set by p4WkArm
// (startRun's first line) and cleared by p4WkDone (Collect). Everything else asks p4Lent() / p4RunShip() / G.wk:
// what the run is flown with: baseStats, relicsActive, coinDoublerActive, newPlayer, p3RunStart, p3ChargeStart, p3bRunStart (variants),
//   p35InPool, p35ApplyPlayer, p35bCaps · what is offered: cardPool → p4CardOk, rollCache → p4ModOk, p2DealHand → p4Deal,
//   openCache → p4DealCache · no revive (adRevivesLeft), no Endless (expContinue)
// what it never touches: records (commitSummary, finalizeRun, expBankPending), daily targets (dailyTargets),
//   mastery (commitSummary, applyCardEffect), expedition and ladder records (expVictory), Board feats (p3bOnRunLogged), the reference
//   income (p35OnRunLogged). It is a real run otherwise: coins, Crate Keys, lifetime totals, quests and dailies count.

// ---- 4.3.2 the week: ISO 8601 (Monday to Sunday) of the device's local date. Day numbers (days since 1970-01-01) know no time
// zone and no daylight saving time. Index 0 = 2026-W01, the week of Monday 2025-12-29.
const P4W_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const p4wDay = (y, m, d) => Math.round(Date.UTC(y, m, d) / 864e5);
const P4W_DAY0 = p4wDay(2025, 11, 29), P4W_MAX = 6600;   // a device clock outside 2026-2152 plays the nearest week
function p4wOfMon(mon) {                           // the week that starts on day number mon (a Monday) → { id, y, w, idx, mon }
  const y = new Date((mon + 3) * 864e5).getUTCFullYear();   // its Thursday decides the ISO year
  const w = Math.floor((mon + 3 - p4wDay(y, 0, 1)) / 7) + 1;
  return { id: y + '-W' + (w < 10 ? '0' : '') + w, y, w, idx: Math.round((mon - P4W_DAY0) / 7), mon };
}
function p4Week(date) {                            // the week of a date (default: now)
  const t = date == null ? new Date() : new Date(date), day = p4wDay(t.getFullYear(), t.getMonth(), t.getDate());
  return p4wOfMon(clamp(day - ((day + 3) % 7 + 7) % 7, P4W_DAY0, P4W_DAY0 + 7 * P4W_MAX));
}
function p4WeekById(id) {                          // '2026-W51' → the week; null when there is no such week
  const m = /^(\d{4})-W(\d\d)$/.exec(String(id)); if (!m) return null;
  const j4 = p4wDay(+m[1], 0, 4), k = p4wOfMon(j4 - ((j4 + 3) % 7 + 7) % 7 + (+m[2] - 1) * 7);   // January 4 is always in week 1
  return k.id === m[0] && k.idx >= 0 && k.idx <= P4W_MAX ? k : null;
}
function p4wSpan(k) {                              // 'DEC 14 – DEC 20'
  const f = (n) => { const d = new Date(n * 864e5); return P4W_MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); };
  return f(k.mon) + ' – ' + f(k.mon + 6);
}

// ---- 4.3.3 generation 1, FROZEN: tools/bot/weekly-gen1.json holds its 261 setups of 2026-2030. New content (ships, weapons, abilities,
// mutators, modules, cards) enters only a later generation (4.3.10), with its own lists and a first week at least 4 weeks after the
// release that ships it; these lists never change.
// A generation begins in the week its release came out: 2 = the weapons of release 4.0, 3 = the weapons after the owner's notes on them, 4 = four slots of each,
// the passives of Orbs and Nova and the revive of release 4.0.2.
// Older weeks keep their setups, results and medals, but cannot be flown any more.
const P4W_FIRST = ['2026-W52', '2026-W53', '2027-W01'];      // the first weeks of generation 2, 3 …
const P4W_GEN = 1 + P4W_FIRST.length;              // the highest generation this build knows
const p4wGen = (id) => 1 + P4W_FIRST.filter(w => id >= w).length;
const P4W_SHIPS = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];
const P4W_ABIL  = ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate'];   // not Midas Protocol: it earns coins, not score
const P4W_MUTS  = ['horde', 'glass', 'elitehunt', 'biggame', 'wilddraft'];
const P4W_TWIST_IDS = ['blitz', 'escort', 'surge', 'drought', 'overstock', 'wide', 'ironclad', 'hair'];
const P4W_GUNS  = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'];   // the lent weapon pool
const P4W_MODS  = ['salvage', 'plating', 'tractor', 'lens', 'dampers', 'capacitor', 'glass', 'feed', 'lattice', 'optics', 'adrenal', 'bounty',
                   'twincore', 'resonance', 'phoenix', 'chain', 'scrapper', 'leech', 'hardpoint', 'gravwell'];
const P4W_CARDS = ['dmg', 'fire', 'speed', 'hp', 'regen', 'proj', 'range', 'knock', 'magnet', 'xp', 'crit', 'haste2',
                   'ampLaser', 'critdmg', 'overdrive', 'heavy', 'salvager', 'life'];
// ---- tuning knobs, in this order (4.3.9): the lent coin tracks, the late ramp, the medal needs, the twists, the ability level, P35B_CAP_WEEKLY.
// They belong to a generation: once released they only change with a new one, or two builds would fly different weeklies.
// Medal bands (bot): generation 1 needed +2% HP and damage a wave after wave 20, or whoever passed wave 30 always cleared. In generation 2
// every foe grows faster by itself (TUNE.hpEarly). With the ramp nobody cleared; without it 15% clear, and 100 / 81 / 29 / 15% win bronze,
// silver, gold and platinum (8 weeks × 6 seeds). One upgrade level more gave silver to 92%. In generation 3 the evolutions of 4.0.1 take the finale
// in half the time, and without the ramp 40% cleared: it is back (figures: ROADMAP.md, D29).
const P4_WK_META = 8;                              // every permanent coin track, lent at this level
const P4_WK_LATE = 0.02;                           // enemies gain this share of HP and damage per wave after wave 20 (generation 1: 0.02, generation 2: none)
const P4_WK_ABIL_LV = 5;                           // the lent ability's level
const P4W_TWISTS = {                               // params: ladderParams keys, merged like a mutator's (p3MergeParams)
  blitz:     { name: 'Blitz',        icon: 'fastforward', desc: 'Waves last 25% less time.',                                  params: { waveTimeK: 0.75 } },
  escort:    { name: 'Escorts',      icon: 'crown',       desc: 'Two elite Brutes escort every sector boss.',                 params: { escorts: 2 } },
  surge:     { name: 'Elite Surge',  icon: 'threat',      desc: 'Waves 18, 28 and 38 are packed with elites.',                params: { surge: true } },
  drought:   { name: 'Drought',      icon: 'ban',         desc: 'Start with 1 fewer of each charge.',                         params: { chargeDelta: -1 } },
  overstock: { name: 'Overstock',    icon: 'chest',       desc: 'Start with 1 more of each charge.',                          params: { chargeDelta: 1 } },
  wide:      { name: 'Wide Draft',   icon: 'plus',        desc: 'Level-ups show 1 more card.',                                params: { handDelta: 1 } },
  ironclad:  { name: 'Ironclad',     icon: 'shield',      desc: 'Sector bosses have 30% more HP and attack 15% more often.',  params: { bossHpK: 1.3, bossCdK: 0.87 } },
  hair:      { name: 'Hair Trigger', icon: 'fire',        desc: 'You and your enemies deal 20% more damage.',                 params: { dmgK: 1.2, playerDmgK: 1.2 } },
};
const P4W_MEDALS = [                               // 4.3.6: a run pays every medal it reaches, each once per week; ge = coins through p35Coins
  { id: 'bronze',   name: 'Bronze',   need: 10000, ge: 25 },
  { id: 'silver',   name: 'Silver',   need: 20000, ge: 25 },
  { id: 'gold',     name: 'Gold',     need: 30000, ge: 40 },
  { id: 'platinum', name: 'Platinum', need: 50000, ge: 60 },   // 50,000 = any clear
];
const P4W_KEEP = 12, P4W_RIVALS = 30;              // weeks of own results and rivals' results kept in the save

function p4WkSetup(week) {                         // a week (or its id; default: this week) → the setup every player gets, or null
  const k = typeof week === 'string' ? p4WeekById(week) : week || p4Week(); if (!k) return null;
  const gen = p4wGen(k.id), seed = hashStr('nova-weekly|' + gen + '|' + k.id), R = seededRng(seed);
  const ship = P4W_SHIPS[(k.idx * 2 + 1) % P4W_SHIPS.length], abil = P4W_ABIL[k.idx % P4W_ABIL.length];   // every ship once in 5 weeks, never twice in a row
  const mut = R() < 0.6 ? P4W_MUTS[Math.floor(R() * P4W_MUTS.length)] : null;
  let twist; do twist = P4W_TWIST_IDS[Math.floor(R() * P4W_TWIST_IDS.length)];
  while (twist === 'wide' && (mut === 'wilddraft' || ship === 'sovereign'));   // the hand is at its maximum of 4 already
  return { id: k.id, y: k.y, w: k.w, idx: k.idx, mon: k.mon, gen, seed, ship, abil, mut, twist, hash: hashStr(JSON.stringify([gen, ship, abil, mut, twist])) & 0xffff };
}
function p4WeekParams(W) {                          // Threat 0 + the week's mutator + its twist + the late ramp
  const L = p3MergeParams(ladderParams(0, W.mut), P4W_TWISTS[W.twist].params); L.lateStep = P4_WK_LATE; return L;
}

// ---- 4.3.4 the fair start: the loan
let P4W_NEXT = null;                               // the setup the next startRun flies (p4WkFly); a normal run finds null
function p4Lent() { return G.p4Lend && G.state !== 'menu' ? G.p4Lend : null; }   // the loan of the weekly run in progress; null on the menu
function p4RunShip() { return G.p4Ship && G.state !== 'menu' ? G.p4Ship : save.ship || 'vanguard'; }   // the ship this run is flown with
function p4WkArm() {                               // startRun's first line, for every run → true when it is a weekly run
  const W = P4W_NEXT; P4W_NEXT = null;
  p4WkDone(); if (!W) return false;
  const meta = {}; for (const k in DEFAULT_SAVE.meta) meta[k] = P4_WK_META;
  G.wk = W; G.p4Ship = W.ship; G.p4Lend = { guns: P4W_GUNS, abil: W.abil, lv: P4_WK_ABIL_LV, meta };
  G.p4DealN = 0; G.p4CacheN = 0;
  return true;
}
function p4WkDone() { G.wk = null; G.p4Lend = null; G.p4Ship = null; }   // Collect: the loan ends with the run
function p4WkFly(id) {                             // FLY THIS WEEK, NOVA.p4.weekly.start(id): a weekly run from the menu
  const W = G.state === 'menu' && p4Wk() ? p4WkSetup(id) : null; if (!W || W.gen !== P4W_GEN) return false;
  hideToast(); P4W_NEXT = W; startRun(); return true;
}
function p4CardOk(s) { return p4Lent() ? P4W_CARDS.includes(s.key) : !s.gated || isUnlocked('card', s.key); }   // cardPool: may this stat card be dealt?
function p4ModOk(k) { return p4Lent() ? P4W_MODS.includes(k) : isUnlocked('module', k); }                        // rollCache: may this module?

// ---- 4.3.5 seeded deals: pilots who make the same choices see the same offers in the same order. Spawns stay random (they depend on
// frame timing); forks are not random at all.
function p4Seeded(key, fn) {                       // fn with Math.random replaced by the week's generator for this key
  const R = Math.random; Math.random = seededRng(hashStr(G.wk.seed + '|' + key));
  try { return fn(); } finally { Math.random = R; }
}
function p4Deal(fn) { return G.wk ? p4Seeded('deal:' + G.p4DealN++, fn) : fn(); }   // a level-up hand, a reroll
function p4DealCache(src, fn) { return G.wk ? p4Seeded('cache:' + src + ':' + G.wave + ':' + G.p4CacheN++, fn) : fn(); }

// ---- 4.3.6 score and medals. A clear always beats a loss (a loss ends at 39,999); game time, so the speed setting never matters.
function p4WkScore(r) {                            // r = { cleared, w: wave reached, t: whole game seconds, k: kills }
  return r.cleared ? 50000 + Math.max(0, 1500 - r.t) * 10 : (r.w - 1) * 1000 + Math.min(999, Math.floor(r.k / 10));
}
function p4WkMedal(score) { return P4W_MEDALS.filter(m => score >= m.need).length; }   // 0 none … 4 Platinum
function p4WkPay(i) { return p35Coins(P4W_MEDALS[i].ge, P4W_MEDALS[i].ge * 10); }   // medal i in coins, as paid and as shown
function p4WkResult() {                            // the weekly run in progress, or just ended, as a result (score, code, results screen)
  const W = G.wk, p = G.player || {};
  const r = { id: W.id, gen: W.gen, setup: W.hash, ship: W.ship, cleared: !!G.cleared, w: clamp(G.bestWave | 0, 1, EXPEDITION_WAVES),
    t: Math.floor(G.time), k: G.kills | 0, cs: p4WkCs(), cc: p4Cc(),
    wpn: (p.weapons || []).map(w => ({ key: w.key, lv: w.level, evo: !!w.evolved, fork: w.fork || null })) };
  r.s = p4WkScore(r); r.m = p4WkMedal(r.s);
  return r;
}
function p4WkRec() {                               // rlRecord → rec.wk (run log v5)
  const W = G.wk, r = p4WkResult();
  return { id: W.id, gen: W.gen, setup: W.hash, ship: W.ship, mut: W.mut, twist: W.twist, score: r.s, medal: r.m, t: r.t, code: p4RcEncode(r) };
}
let P4W_GOT = 0;                                   // medal coins of the run just logged (the toast after a clear recovered at boot)
function p4WkOnLogged(rec) {                       // p4OnRunLogged, once per run (also a clear whose Collect never came): medals, best result → [medals before, now]
  const w = rec.wk, B = p4Wk(); P4W_GOT = 0; if (!B) return null;
  const had = B.paid[w.id] | 0, b = B.best[w.id];
  for (let i = had; i < w.medal; i++) P4W_GOT += p35Grant(P4W_MEDALS[i].ge, 'weekly', P4W_MEDALS[i].ge * 10);
  if (w.medal > had) B.paid[w.id] = w.medal;
  if (!b || w.score > b.s) B.best[w.id] = { s: w.score, m: w.medal, w: rec.ew, t: w.t, k: rec.kills, code: w.code };
  save.p4.wk = p4WkShape(B);                       // keeps the last 12 weeks
  p4Track('weekly_end', { wk: w.id, medal: w.medal, score: w.score });
  return [had, w.medal];
}

// ---- 4.3.7 callsign and result code
const P4W_CS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -_.';   // 6 bits a character; append only
const P4W_B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';          // Crockford base32: no I, L, O, U
const P4_SHIP_IDS = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];                   // 4 bits; append only
const P4_WPN_IDS  = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'];        // 5 bits; append only. A fork is its place in PHASE2_FORKS
function p4Cs(t) {                                 // text → a callsign: upper case, its alphabet only, at most 10 characters, no blanks at the ends
  let o = ''; for (const c of String(t == null ? '' : t).toUpperCase()) if (o.length < 10 && P4W_CS.includes(c)) o += c;
  return o.replace(/ +/g, ' ').trim();
}
function p4WkCs() { const B = p4Wk(); return (B && B.cs) || 'PILOT-' + String(save.sid || 'S000').slice(1, 4); }
function p4RcCheck(b) {                            // 20 bits over the payload's bits, as hex (whole digits)
  let h = ''; for (let i = 0; i < b.length; i += 4) h += parseInt(b.slice(i, i + 4).padEnd(4, '0'), 2).toString(16);
  return hashStr('nova-rc1|' + h) & 0xfffff;
}
function p4RcEncode(r) {                           // a result → 'NW1-XXXXX-…' (4.3.7). The score is not in it: the reader works it out
  const k = p4WeekById(r.id); let b = '', out = '';
  const put = (v, n) => { b += clamp(Math.floor(+v || 0), 0, Math.pow(2, n) - 1).toString(2).padStart(n, '0'); };
  put(1, 4); put(k.y - 2026, 7); put(k.w, 6); put(r.gen, 3); put(r.setup, 16); put(P4_SHIP_IDS.indexOf(r.ship), 4);
  put(r.cleared ? 1 : 0, 2); put(r.w, 6); put(r.t, 12); put(r.k, 16);
  const ws = r.wpn.filter(w => P4_WPN_IDS.includes(w.key)).slice(0, 7); put(ws.length, 3);
  for (const w of ws) {
    put(P4_WPN_IDS.indexOf(w.key), 5); put(w.lv - 1, 3); put(w.evo ? 1 : 0, 1);
    put((PHASE2_FORKS[w.key] || []).findIndex(f => f.id === w.fork) + 1, 2);
  }
  const cs = p4Cs(r.cs); put(cs.length, 4); for (const c of cs) put(P4W_CS.indexOf(c), 6);
  put(r.cc, 2);                                    // the callsign's colour (P4_CC)
  put(p4RcCheck(b), 20);
  while (b.length % 5) b += '0';
  for (let i = 0; i < b.length; i += 5) out += (i % 25 ? '' : '-') + P4W_B32[parseInt(b.slice(i, i + 5), 2)];
  return 'NW1' + out;
}
function p4RcDecode(text) {                        // a code, or a whole message with one in it → { ok:true, r } | { ok:false, err:'none'|'bad'|'new' }
  const no = (err) => ({ ok: false, err }), t = String(text == null ? '' : text).slice(0, 4000).toUpperCase()
    .replace(/[\s\u00ad\u200b-\u200f\u2060\ufeff]+/g, '').replace(/[\u2010-\u2015\u2212]/g, '-');   // chat apps wrap lines and swap dashes
  const f = /NW(\d{1,2})-([0-9A-Z-]+)/.exec(t); if (!f) return no('none');
  if (f[1] !== '1') return no('new');
  const v = []; for (const c of f[2].replace(/-/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')) { const i = P4W_B32.indexOf(c); if (i < 0) break; v.push(i); }
  let b = ''; for (const x of v) b += x.toString(2).padStart(5, '0');
  let at = 0, short = false;                       // the payload says how long it is: text right after the code does no harm
  const get = (n) => { if (at + n > b.length) { short = true; return 0; } const x = parseInt(b.slice(at, at + n), 2); at += n; return x; };
  const ver = get(4), y = 2026 + get(7), w = get(6), gen = get(3), setup = get(16), ship = P4_SHIP_IDS[get(4)], out = get(2), wave = get(6), sec = get(12), k = get(16);
  const wpn = []; for (let i = get(3); i > 0; i--) {
    const key = P4_WPN_IDS[get(5)], lv = get(3) + 1, evo = !!get(1), fk = get(2);
    wpn.push({ key: key || null, lv, evo, fork: fk ? (((PHASE2_FORKS[key] || [])[fk - 1]) || {}).id || '?' : null });
  }
  let cs = ''; for (let i = get(4); i > 0; i--) cs += P4W_CS[get(6)] || '?';
  const cc = get(2), end = at, chk = get(20);
  if (short || chk !== p4RcCheck(b.slice(0, end)) || /1/.test(b.slice(at, Math.ceil(at / 5) * 5))) return no('bad');
  if (ver !== 1 || gen > P4W_GEN) return no('new');   // an intact code of a generation this build does not know
  const id = y + '-W' + (w < 10 ? '0' : '') + w, W = p4WkSetup(id);
  if (W && gen && gen < W.gen) return no('old');      // flown in the week of the change, before it
  if (!W || gen !== W.gen || setup !== W.hash || ship !== W.ship || out > 1 || wave < 1 || wave > EXPEDITION_WAVES || (out && wave !== EXPEDITION_WAVES)
    || wpn.some(x => !x.key || x.lv > WEAPONS[x.key].max || x.fork === '?') || p4Cs(cs) !== cs) return no('bad');
  const r = { id, gen, setup, ship, cleared: out === 1, w: wave, t: sec, k, wpn, cs, cc };
  r.s = p4WkScore(r); r.m = p4WkMedal(r.s);
  return { ok: true, r };
}

// ---- 4.3.8 save.p4.wk: { cs, best: { week: { s, m, w, t, k, code } }, paid: { week: medals paid }, riv: [{ wk, code, at }], seen }
function p4Wk() { return p4Ok() && save.p4 && save.p4.wk ? save.p4.wk : null; }   // null while the 2.3 update is unfinished: no weekly then
function p4WkShape(o) {                            // p4Shape, every boot: damaged entries are dropped, unknown keys kept
  const P = Object.assign({}, p35Obj(o)), isWk = (x) => typeof x === 'string' && /^2[01]\d\d-W[0-5]\d$/.test(x), isCode = (c) => typeof c === 'string' && /^NW1-[0-9A-Z-]{20,120}$/.test(c);
  const last = (m) => Object.keys(p35Obj(m)).filter(isWk).sort().slice(-P4W_KEEP), best = {}, paid = {};
  for (const id of last(P.best)) { const b = p35Obj(P.best[id]);
    if (isCode(b.code) && p4RcDecode(b.code).err === 'old') continue;      // the week of an update, flown before it with other weapons: its medals stay (paid), its score starts anew
    best[id] = { s: p35Int(b.s, 0, 65000), m: p35Int(b.m, 0, 4), w: p35Int(b.w, 1, 40), t: p35Int(b.t, 0, 1e6), k: p35Int(b.k, 0, 1e7), code: isCode(b.code) ? b.code : '' }; }
  for (const id of last(P.paid)) paid[id] = p35Int(P.paid[id], 0, 4);
  P.cs = p4Cs(typeof P.cs === 'string' ? P.cs : ''); P.best = best; P.paid = paid; P.seen = isWk(P.seen) ? P.seen : '';
  P.riv = (Array.isArray(P.riv) ? P.riv : []).filter(x => x && typeof x === 'object' && isWk(x.wk) && isCode(x.code)).slice(0, P4W_RIVALS)
    .map(x => { const d = p4RcDecode(x.code); return { wk: d.ok ? d.r.id : x.wk, code: x.code, at: p4Num(x.at) }; });   // the code knows its week
  return P;
}
// ---- 4.3.1 / 4.3.7 the Weekly tab (Missions), the results card, Share result and the rivals' list
const P4W_TXT = {
  none: "That isn't a NOVA weekly result.",
  bad: 'The result code is damaged. Copy it again.',
  new: 'This result is from a newer weekly. Update the game to compare.',
  old: 'This result was flown with the old rules.',
  own: "That's your own result.",
  copied: 'Result copied.',
};
const P4W_UI = { id: '', box: '', err: '', open: '', out: '' };   // the tab: week shown, open box ('paste' | 'cs'), its error, the rival opened, text to copy by hand
function p4WkOpen() { return !!p4Wk() && ((save.lifeStats && save.lifeStats.bosses) | 0) >= 1; }   // from the first sector boss on
function p4WkDue() { const B = p4WkOpen() ? p4Wk() : null, id = p4Week().id; return !!B && B.seen !== id && !B.best[id]; }   // this week's: not flown, not looked at
function p4WkTitle() { const W = G.wk; return 'Week ' + W.w + (W.mut ? ' · ' + P3_MUTATORS[W.mut].name : '') + ' · ' + P4W_TWISTS[W.twist].name; }
function p4WkBadges(n) {                           // updateBadges / updateTabBadges (n = rewards to claim: a number says more than a dot)
  const open = p4WkOpen(), due = open && p4WkDue(), t = $('weekTab'), d = $('tabBadgeWeek'), g = $('goalsBadge'), sub = $('goalsSub');
  if (t) t.classList.toggle('hidden', !open);
  if (d) d.classList.toggle('hidden', !due);
  if (sub) sub.innerHTML = open ? 'Daily · Weekly<span>&nbsp;· Board</span>' : 'Daily · Board';   // the span is hidden where it does not fit
  if (g) { g.classList.toggle('dot', due && !(n > 0)); if (due && !(n > 0)) { g.textContent = ''; g.classList.remove('hidden'); } }
}
function p4WkTab() {                               // switchGoalTab('week')
  const B = p4Wk(), id = p4Week().id; if (!B) return;
  if (B.seen !== id) { B.seen = id; persist(); updateBadges(); }   // the dot has done its work for this week
  P4W_UI.box = P4W_UI.err = P4W_UI.open = P4W_UI.out = '';
  p4WkRender();
}
function p4WkBack() { if (!p4WkOpen()) return; renderGoals(); show('goals'); switchGoalTab('week'); const g = $('goals'); if (g) g.scrollTop = 0; }
const p4wMd = (m) => (m > 0 ? `<i class="wk-md ${P4W_MEDALS[m - 1].id}">${P4W_MEDALS[m - 1].name}</i>` : '');
function p4WkMedals(paid, m) {                     // the four medals: need, coins; ✓ once paid. m: also lit, not paid yet (the results card)
  return '<div class="wk-medals">' + P4W_MEDALS.map((d, i) => `<div class="wk-medal ${d.id}${i < Math.max(paid, m | 0) ? ' got' : ''}">${ico(i === 3 ? 'trophy' : 'medal', 20)}<b>${d.name}</b>`
    + `<small>${i === 3 ? 'Clear it' : commas(d.need)}</small><span>${i < paid ? '✓' : '+' + fmt(p4WkPay(i)) + ' ' + ico('coin', 11)}</span></div>`).join('') + '</div>';
}
function p4wList(list, week) {                   // rivals of a week + the player's own best, best first → HTML rows
  const B = p4Wk(), b = B.best[week], rows = [];
  for (const x of list) { const d = p4RcDecode(x.code); if (d.ok) rows.push({ r: d.r, code: x.code }); }
  if (b) rows.push({ r: { cs: 'You', cc: p4Cc(), s: b.s, m: b.m }, you: 1 });
  rows.sort((a, c) => c.r.s - a.r.s || (c.you | 0) - (a.you | 0));
  return rows.map((x, i) => {
    const r = x.r, on = !x.you && P4W_UI.open === x.code;
    return `<li class="wk-riv${x.you ? ' you' : ''}"><button type="button" class="wk-riv-b" ${x.you ? 'disabled' : `data-wk="riv" data-c="${x.code}" aria-expanded="${on}"`}><span class="n">${i + 1}</span><span class="cs"${p4CcStyle(r.cc)}>${p3Esc(r.cs)}</span>${p4wMd(r.m)}<b>${commas(r.s)}</b></button>`
      + (x.you ? '<span class="wk-x"></span>' : `<button type="button" class="wk-x" data-wk="del" data-c="${x.code}" aria-label="Remove ${p3Esc(r.cs)}">×</button>`)
      + (on ? `<div class="wk-riv-d"><span>${r.cleared ? 'Expedition cleared in ' + mmss(r.t) : 'Wave ' + r.w + ' · ' + mmss(r.t)} · ${commas(r.k)} kills</span><span class="v-weapons">${r.wpn.map(w => `<span class="v-wpn${w.evo ? ' evo' : ''}" title="${WEAPONS[w.key].name}">${ico(wIcon(w.key, { key: w.key, evolved: w.evo, fork: r.gen > 1 ? w.fork : null }), 16)}<i>${w.evo ? 'EVO' : 'L' + w.lv}</i></span>`).join('')}</span></div>` : '') + '</li>';
  }).join('');
}
function p4WkRender() {
  const el = $('weekPane'), B = p4Wk(); if (!el || !B) return;
  const W = p4WkSetup(), S = SHIPS[W.ship], R = p3Rule(W.ship), cap = p35bCapsFor(R, false, true), M = W.mut ? P3_MUTATORS[W.mut] : null, T = P4W_TWISTS[W.twist];
  const b = B.best[W.id], run = G.state !== 'menu', U = P4W_UI; U.id = W.id;
  const li = (ic, name, txt) => `<li>${ico(ic, 17)}<span><b>${name}</b> ${txt}</span></li>`;
  const past = {}; for (const id in B.best) if (id !== W.id) past[id] = []; for (const x of B.riv) if (x.wk !== W.id) (past[x.wk] = past[x.wk] || []).push(x);
  const pastIds = Object.keys(past).sort().reverse(), riv = B.riv.filter(x => x.wk === W.id);
  el.innerHTML = `<p class="wk-head"><b>Week ${W.w}</b> · ${p4wSpan(W)}</p>
    <section class="wk-card">
      <div class="wk-ship"><canvas class="ship-cv" width="144" height="144" data-wkship="${W.ship}"></canvas>
        <div class="info"><h4>${S.name} <span class="ship-role">Lent</span></h4><p><b>${R.name}</b> · ${R.say}</p></div></div>
      <ul class="wk-set">${li(WEAPONS[W.abil].icon, WEAPONS[W.abil].name, 'Lv ' + P4_WK_ABIL_LV + ' ultimate')}${M ? li(M.icon, M.name + ':', M.desc) : ''}${li(T.icon, T.name + ':', T.desc)}${li('gun', cap.w + ' weapons, ' + cap.p + ' passives', '· no free revive')}</ul>
      ${b ? `<div class="wk-best"><span>Your best</span><b>${commas(b.s)}</b>${p4wMd(b.m)}<button type="button" class="btn small" data-wk="share">Share</button></div>${U.out ? p4wOut(U.out) : ''}` : ''}
      <button type="button" class="btn primary big" data-wk="fly"${run || W.gen !== P4W_GEN ? ' disabled' : ''}>FLY THIS WEEK</button>${run ? '<p class="wk-small">Finish this run first.</p>' : W.gen !== P4W_GEN ? '<p class="wk-small">New rules: it flies again from Monday on.</p>' : ''}
    </section>
    ${p4WkMedals(B.paid[W.id] | 0)}
    <div class="wk-bar"><h3>Rivals this week</h3><button type="button" class="p35-link" data-wk="paste">Paste result</button></div>
    ${U.box === 'paste' ? `<div class="p4d-box"><input id="p4wIn" class="wk-in" type="text" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="Paste a weekly result" placeholder="NW1-…">
      ${U.err ? `<p class="p4d-err" role="alert">${U.err}</p>` : ''}<div class="p4d-btns"><button type="button" class="btn small" data-wk="no">Cancel</button><button type="button" class="btn small primary" data-wk="add">Add</button></div></div>` : ''}
    ${riv.length || b ? `<ol class="wk-list">${p4wList(riv, W.id)}</ol>` : ''}
    ${riv.length || !b ? '' : '<p class="wk-small">Paste a friend\'s result to compare.</p>'}
    <div class="wk-bar"><p>Callsign <b>${p3Esc(p4WkCs())}</b></p><button type="button" class="p35-link" data-wk="cs">Edit</button></div>
    ${U.box === 'cs' ? `<div class="p4d-box"><input id="p4wIn" class="wk-in" type="text" maxlength="10" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="Your callsign, up to 10 characters" value="${p3Esc(B.cs)}" placeholder="${p3Esc(p4WkCs())}">
      <p class="wk-small">Only people you send a result to see it.</p>
      <div class="p4d-btns"><button type="button" class="btn small" data-wk="no">Cancel</button><button type="button" class="btn small primary" data-wk="name">Save</button></div></div>` : ''}
    ${pastIds.length ? `<details class="bv-out wk-past"${U.past ? ' open' : ''}><summary>${pastIds[0] > W.id ? 'Other weeks' : 'Past weeks'}</summary>${pastIds.map(id => { const k = p4WkSetup(id); if (!k) return '';
      return `<p class="wk-pw"><b>Week ${k.w}</b> · ${k.y} · ${SHIPS[k.ship].name}</p><ol class="wk-list">${p4wList(past[id], id)}</ol>`; }).join('')}</details>` : ''}`;
  const cv = el.querySelector('canvas[data-wkship]'); if (cv) p4wShip(cv, W.ship);
}
function p4wShip(cv, ship) {                       // the lent ship, in the player's paint for it (as in the Hangar)
  const c = cv.getContext('2d'), k = p3bShipSprite(ship), x = cv.width / 2, y = cv.height * 0.48, z = cv.width * 0.9;
  if (Sprites.castShadow) Sprites.castShadow(c, k, x, y, z, 0, 0.6);
  if (Sprites.drawThrust) Sprites.drawThrust(c, k, x, y, z, 0, 0.55, 1.3);
  Sprites.draw(c, k, x, y, z, 0);
}
const p4wOut = (t) => `<textarea class="runlog-text wk-out" readonly aria-label="Your result">${p3Esc(t)}</textarea>`;
function p4WkShare(r, fail) {                      // Share result: one line for any chat; the code in it holds the whole result
  const text = 'NOVA SURVIVOR · Week ' + (+r.id.slice(6)) + ' · ' + SHIPS[r.ship].name + (r.m ? ' · ' + P4W_MEDALS[r.m - 1].name.toUpperCase() : '') + ' · ' + commas(r.s) + ' · ' + p4RcEncode(r);
  const ok = () => toast(P4W_TXT.copied, 1800), byHand = () => {   // no clipboard (some WebViews): the old command, then the text itself
    const ta = document.createElement('textarea'); let done = false;
    ta.value = text; ta.className = 'runlog-text'; ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0;'; document.body.appendChild(ta);
    try { ta.select(); ta.setSelectionRange(0, text.length); done = !!document.execCommand && document.execCommand('copy'); } catch (_) {}
    ta.remove(); if (done) ok(); else { fail(text); toast('Select the text to copy it.', 2200); }
  };
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, byHand); else byHand(); } catch (_) { byHand(); }
  return text;
}
function p4WkBestResult(id) {                      // the week's best as a result, under today's callsign
  const b = (p4Wk() || { best: {} }).best[id], d = b ? p4RcDecode(b.code) : null; return d && d.ok ? Object.assign(d.r, { cs: p4WkCs(), cc: p4Cc() }) : null;
}
function p4WkAdd(text) {                           // Paste result → { err } | { msg }
  const d = p4RcDecode(text), B = p4Wk(); if (!d.ok) return { err: P4W_TXT[d.err] };
  const r = d.r, key = (c) => { const x = p4RcDecode(c); return x.ok ? JSON.stringify([x.r.id, x.r.cleared, x.r.w, x.r.t, x.r.k, x.r.wpn]) : ''; };
  const code = p4RcEncode(r), k = key(code), mine = Object.keys(B.best).map(id => B.best[id].code).concat(rlRead().filter(x => x && x.wk).map(x => x.wk.code));
  if (mine.some(c => key(c) === k)) return { err: P4W_TXT.own };
  const cur = p4Week().id, ww = +r.id.slice(6), same = B.riv.find(x => { const o = p4RcDecode(x.code); return x.wk === r.id && o.ok && o.r.cs === r.cs; });
  if (same && p4RcDecode(same.code).r.s >= r.s) return { msg: r.cs + ' is already here with ' + commas(p4RcDecode(same.code).r.s) + '.' };   // one row per callsign and week: the better score
  B.riv = B.riv.filter(x => x !== same); B.riv.push({ wk: r.id, code, at: Date.now() });
  B.riv.sort((a, b) => (b.wk === cur) - (a.wk === cur) || b.at - a.at); B.riv.length = Math.min(B.riv.length, P4W_RIVALS);   // this week's first, then the newest
  persist();
  return { msg: r.id === cur ? r.cs + ' · ' + commas(r.s) + ' added.' : r.id < cur ? 'Saved under Past weeks (Week ' + ww + ').' : 'Saved for Week ' + ww + '.' };
}
function p4WkAct(a, code) {                        // the tab's buttons
  const U = P4W_UI, B = p4Wk(), inp = $('p4wIn'); if (!B) return;
  U.err = ''; if (a !== 'riv') U.out = '';
  if (a === 'fly') {
    if (p4Week().id !== U.id) { p4WkRender(); toast('A new weekly has started.', 2000); return; }   // the tab was open over Sunday midnight
    hide('goals'); if (!p4WkFly(U.id)) show('goals');
    return;
  }
  if (a === 'share') { const r = p4WkBestResult(U.id); if (r) p4WkShare(r, t => { U.out = t; p4WkRender(); }); return; }
  if (a === 'paste' || a === 'cs') U.box = U.box === a ? '' : a;
  else if (a === 'no') U.box = '';
  else if (a === 'name') { B.cs = p4Cs(inp ? inp.value : ''); U.box = ''; persist(); toast('Callsign: ' + p4WkCs(), 1600); }
  else if (a === 'add') { const v = inp ? inp.value : '', x = p4WkAdd(v); if (x.err) U.err = x.err; else { U.box = ''; toast(x.msg, 2200); } p4WkRender(); if (x.err && $('p4wIn')) $('p4wIn').value = v; return; }
  else if (a === 'riv') U.open = U.open === code ? '' : code;
  else if (a === 'del') { B.riv = B.riv.filter(x => x.code !== code); persist(); }
  p4WkRender();
  if ((a === 'paste' || a === 'cs') && $('p4wIn')) $('p4wIn').focus();
}
function p4WkResults() {                           // p3ResultsLine: #goWeek on the results card (empty in every other run)
  const el = $('goWeek'); if (!el) return;
  el.classList.toggle('hidden', !G.wk); el.parentNode.classList.toggle('wk-two', !!G.wk);          // two columns on a phone held sideways
  if (!G.wk) { el.innerHTML = ''; return; }
  const r = p4WkResult(), B = p4Wk() || { best: {}, paid: {} }, b = B.best[r.id], had = B.paid[r.id] | 0, next = P4W_MEDALS[r.m];
  let coins = 0; for (let i = had; i < r.m; i++) coins += p4WkPay(i);
  el.innerHTML = `<div class="wk-score"><span>Score</span><b>${commas(r.s)}</b>${!b || r.s > b.s ? '<i>New best!</i>' : `<small>Your best: ${commas(b.s)}</small>`}</div>${p4WkMedals(had, r.m)}`
    + (coins ? `<p class="wk-won">${r.m - had > 1 ? 'Medals' : 'Medal'}: +${commas(coins)} ${ico('coin', 14)}</p>` : '')
    + (next ? `<p class="wk-small">Next: ${next.name} · ${r.m === 3 ? 'clear the expedition' : 'reach wave ' + (next.need / 1000 + 1)}</p>` : '')
    + '<button type="button" id="goShare" class="btn small">Share result</button>';
  $('goShare').onclick = () => p4WkShare(r, t => { const o = el.querySelector('.wk-out'); if (!o) el.insertAdjacentHTML('beforeend', p4wOut(t)); });
}
function p4WkVictory() {                           // expShowVictory: a weekly run has its own tag and no Endless
  const e = $('vEndless'), t = $('vTags'); if (e) e.style.display = G.wk ? 'none' : '';
  if (G.wk && t) t.insertAdjacentHTML('afterbegin', `<span class="tag bl-rung">WEEKLY · WEEK ${G.wk.w}</span> `);
}
function p4WkRows(rw) {                            // #vRewards of a weekly clear
  const r = p4WkResult(), B = p4Wk() || { best: {}, paid: {} }, b = B.best[r.id];
  rw.push(`<li class="first"><span>Weekly score <small>${!b || r.s > b.s ? 'New best!' : 'Your best: ' + commas(b.s)}</small></span><b>${commas(r.s)}</b></li>`);
  for (let i = B.paid[r.id] | 0; i < r.m; i++) rw.push(`<li><span>${P4W_MEDALS[i].name} medal</span><b class="c">+${commas(p4WkPay(i))} ${ico('coin', 14)}</b></li>`);
  return rw;
}
function p4WkAbilTile() { const l = p4Lent(), d = WEAPONS[l.abil]; const kd = P35_KIND[l.abil]; return `<button type="button" class="abil-tile ab-${kd} eq" disabled><i class="ab-kind">${P35_KIND_NAME[kd]}</i>${ico(d.icon, 24)}<b>${d.name}</b><small>Lv ${l.lv} · lent</small></button>`; }
(function p4WkWire() {
  const el = $('weekPane'); if (!el) return;
  el.addEventListener('click', e => { const t = e.target && e.target.closest ? e.target.closest('[data-wk]') : null; if (t && !t.disabled) p4WkAct(t.dataset.wk, t.dataset.c); });
  el.addEventListener('toggle', e => { if (e.target && e.target.classList && e.target.classList.contains('wk-past')) P4W_UI.past = e.target.open; }, true);
  el.addEventListener('keydown', e => { if (e.key !== 'Enter' || !e.target || e.target.id !== 'p4wIn') return; e.preventDefault(); p4WkAct(P4W_UI.box === 'cs' ? 'name' : 'add'); });
  el.addEventListener('paste', e => { if (P4W_UI.box === 'paste' && e.target && e.target.id === 'p4wIn') setTimeout(() => { if ($('p4wIn') && $('p4wIn').value) p4WkAct('add'); }, 0); });   // a pasted result is added at once
})();
// ================================================================== the Flight Log and cosmetics (4.5)
// Every flight adds log points. Marks follow from the points, so there is no list of rewards to lose, and points never go down.
// All 24 rewards are looks: nothing here touches a run's numbers, clean or PURE.
const P4L_RATE = { wave: 10, boss: 25, clear: 150, feat: 40, medal: [50, 50, 75, 100] };   // a wave flown, a boss, a clear, a Board feat, each new weekly medal
const P4L_RETRO = 15000, P4L_CAP = 1e7;            // the most that flights before 2.4 count for (13 marks); a sane top for the points
const p4LogCost = (n) => Math.min(3000, 400 + 120 * (n - 1));   // mark n: 400 … 3,000 points, 42,520 for a volume
const P4_COS = {                                   // kind → its noun and its rewards: [name, colours…] (frames are drawn in style.css, bursts in fx.js, backdrops in space.js)
  trail: { noun: 'engine trail',  items: { ion: ['Ion Blue', '#4fb4ff'], solar: ['Solar White', '#fff0c8'], emerald: ['Emerald', '#37e39a'], plasma: ['Plasma Pink', '#ff62d0'], aurora: ['Aurora', '#45f0b0', '#a877ff'] } },
  tint:  { noun: 'blaster bolts', items: { lime: ['Lime', '#b8ff4a'], violet: ['Violet', '#d0adff'], ice: ['Ice', '#dcf5ff'], gold: ['Gold', '#ffe066'] } },   // never near red, never dark: enemy fire is
  frame: { noun: 'HUD frame',     items: { brass: ['Brass'], circuit: ['Circuit'], holo: ['Holo'] } },
  kfx:   { noun: 'kill effect',   items: { sparks: ['Sparks', '#ffe08a'], rings: ['Rings', '#8fe9ff'], shards: ['Shards', '#c4b0ff'], halo: ['Halo', '#ffd98a'] } },
  bg:    { noun: 'menu backdrop', items: { ion: ['Ion Belt', '#1c7f86', '#0d2c44'], crimson: ['Crimson Expanse', '#a03a34', '#3a0f20'], void: ['Void Reach', '#5f3da2', '#1c1240'], horizon: ['Event Horizon', '#8c7a5c', '#221d1c'] } },
  csc:   { noun: 'callsign',      items: { gold: ['Gold', '#ffd36a'], cyan: ['Cyan', '#6fe6ff'], rose: ['Rose', '#ff9ac0'] } },
};
const P4L_MARKS = ['trail.ion', 'frame.brass', 'tint.lime', 'kfx.sparks', 'bg.ion', 'trail.solar', 'csc.gold', 'tint.violet', 'frame.circuit', 'kfx.rings', 'trail.emerald', 'bg.crimson',
  'tint.ice', 'csc.cyan', 'kfx.shards', 'trail.plasma', 'frame.holo', 'bg.void', 'tint.gold', 'csc.rose', 'trail.aurora', 'kfx.halo', 'bg.horizon', 'paint.log'];   // volume 1, marks 1-24
const P4_CC = ['', 'gold', 'cyan', 'rose'];        // the callsign colour in a result code (2 bits); append only
const P4L_TXT = {
  how: 'Every flight adds points: +10 a wave, +25 a boss, +150 a clear, +40 a Board feat, and +50 to +100 for each new weekly medal.',
  next: 'Volume 2 arrives with a coming update. Your points keep counting.',
};
let P4C = { trail: null, tint: '', kfx: '' };      // what a run reads of the equipped looks (p4CosApply)
let P4L_NEW = 0, P4L_LAST = 0, P4L_FROM = 0;       // a mark reached and not announced yet; the last flight's points; marks seen before this visit
const p4Reward = (n) => { const a = P4L_MARKS[n - 1].split('.'), K = P4_COS[a[0]], it = K ? K.items[a[1]] : ['Logbook', '#c6ff4a']; return { n, kind: a[0], id: a[1], name: it[0], c: it.slice(1), noun: K ? K.noun : 'paint for every ship' }; };
const p4RewardName = (n) => { const r = p4Reward(n); return r.name + ' ' + r.noun; };
const p4CosMark = (kind, id) => P4L_MARKS.indexOf(kind + '.' + id) + 1;   // 0: no such reward
function p4LogAt(lp) {                             // points → { mark: reached, into, need: points on the way to the next } (need 0: the volume is full)
  let n = 0, left = lp;
  while (n < P4L_MARKS.length && left >= p4LogCost(n + 1)) left -= p4LogCost(++n);
  return { mark: n, into: left, need: n < P4L_MARKS.length ? p4LogCost(n + 1) : 0 };
}
function p4FlShape(o) {                            // save.p4.fl = { lp: points ever, ret: points for flights before 2.4 (missing until given), seen: marks looked at }
  const F = Object.assign({}, p35Obj(o));
  F.lp = p35Int(F.lp, 0, P4L_CAP); F.seen = p35Int(F.seen, 0, p4LogAt(F.lp).mark);
  if ('ret' in F) F.ret = p35Int(F.ret, 0, P4L_RETRO);
  return F;
}
function p4CosShape(o, F) {                        // save.p4.cos = the equipped look per kind (null = the default); only what the marks have earned
  const C = Object.assign({}, p35Obj(o)), top = p4LogAt(F ? F.lp : 0).mark;
  for (const k in P4_COS) { const n = typeof C[k] === 'string' ? p4CosMark(k, C[k]) : 0; C[k] = n && n <= top ? C[k] : null; }
  return C;
}
function p4LogCredit() {                           // once per save (2.3 keeps the block on a rollback, so going back and forth gives it once too)
  const F = save.p4.fl; if (F.ret !== undefined) return;
  const L = save.lifeStats || {}, n = (v) => p35Int(v, 0, 1e6);
  F.ret = Math.min(P4L_RETRO, P4L_RATE.wave * n(L.wavesPlayed) + P4L_RATE.boss * n(L.bosses) + P4L_RATE.clear * n(save.exp && save.exp.clears));
  F.lp = Math.min(P4L_CAP, F.lp + F.ret);
}
function p4LogPaints() {                           // mark 24: the Logbook paint for every ship, also one that a later update adds
  const F = p4Fl(); if (F && p4LogAt(F.lp).mark >= P4L_MARKS.length) for (const k in SHIPS) grantUnlock('paint', k + '.log', 'log');
}
function p4Fl() { const F = p4Ok() && save.p4 ? save.p4.fl : null; return F && F.ret !== undefined ? F : null; }   // null while a save update is unfinished: no log then
function p4Cos() { return p4Fl() && save.p4.cos ? save.p4.cos : null; }
function p4Cc() { const C = p4Cos(); return C ? Math.max(0, P4_CC.indexOf(C.csc || '')) : 0; }
function p4CcStyle(cc) { const id = P4_CC[cc | 0]; return id ? ` style="color:${P4_COS.csc.items[id][1]}"` : ''; }
function p4LogRun(rec, md) {                       // p4OnRunLogged, once per run; md: the weekly medals paid before and now
  const R = P4L_RATE, n = (v) => p35Int(v, 0, 1e5);
  let pts = R.wave * n(rec.wp) + R.boss * n(rec.bosses) + (rec.cleared ? R.clear : 0) + R.feat * (Array.isArray(rec.feats) ? rec.feats.length : 0);
  if (md) for (let i = md[0]; i < md[1]; i++) pts += R.medal[i] || 0;
  if (p4Fl()) { P4L_LAST = pts; p4LogAdd(pts); }
}
function p4LogAdd(pts) {                           // → the marks this reached
  const F = p4Fl(); if (!F || !(pts > 0)) return 0;
  const was = p4LogAt(F.lp).mark; F.lp = Math.min(P4L_CAP, F.lp + Math.floor(pts));
  const now = p4LogAt(F.lp).mark;
  for (let m = was + 1; m <= now; m++) p4Track('log_mark', { vol: 1, mark: m });
  if (now > was) { P4L_NEW = now; p4LogPaints(); }
  return now - was;
}
function p4CosEquip(kind, id) {                    // no id: back to the default. false: not earned
  const C = p4Cos(); if (!C || !Object.prototype.hasOwnProperty.call(P4_COS, kind)) return false;
  if (id) { const n = p4CosMark(kind, id); if (!n || n > p4LogAt(p4Fl().lp).mark) return false; }
  C[kind] = id || null; persist(); p4CosApply(); p4Track('cos_equip', { kind, id: id || 'off' });
  return true;
}
function p4CosApply() {                            // boot and every change: hand the looks to the game, the HUD, the sprites and the backdrop
  const C = p4Cos() || {}, c = (k) => (C[k] ? P4_COS[k].items[C[k]].slice(1) : null), t = c('trail'), hb = document.querySelector('.hud-bars');
  const old = Object.keys(SHIPS).map(k => p3bShipSprite(k)); P4C = { trail: t, tint: C.tint ? c('tint')[0] : '', kfx: C.kfx || '' };
  if (typeof Sprites !== 'undefined' && Sprites.release) old.forEach((k, i) => { if (k.indexOf('@') > 0 && k !== p3bShipSprite(Object.keys(SHIPS)[i])) Sprites.release(k); });
  heroState.dirty = true;
  if (typeof Sprites !== 'undefined' && Sprites.setTrail) Sprites.setTrail(t && t[0], t && t[1]);
  if (typeof Space !== 'undefined' && Space.setMenuTheme) Space.setMenuTheme(C.bg || '');
  if (hb) for (const id in P4_COS.frame.items) hb.classList.toggle('fr-' + id, C.frame === id);
}
// ---- 4.5.4 the Hangar panel, the log sheet, the dot and the toast
function p4LogNew() { const F = p4Fl(); return F ? Math.max(0, p4LogAt(F.lp).mark - F.seen) : 0; }
function p4LogDot() { const el = $('hangarBadge'); if (el) el.classList.toggle('hidden', !p4LogNew()); }
function p4LogToast(ms) {                          // after Collect: waits for a toast that is up; in the next run the dot says it instead
  if (P4L_NEW) setTimeout(() => {
    if (!P4L_NEW || G.state !== 'menu') return;
    if (!$('toast').classList.contains('hidden')) { p4LogToast(400); return; }
    toast(ico('book', 15) + ' Flight Log: mark ' + P4L_NEW + ' — ' + p4RewardName(P4L_NEW), 2600); P4L_NEW = 0;
  }, ms);
}
function p4LogBar(at) {
  const full = !at.need;
  return `<div class="pbar"><div class="pfill" style="width:${full ? 100 : Math.floor(100 * at.into / at.need)}%"></div><span>${full ? 'Volume 1 complete' : commas(at.into) + ' / ' + commas(at.need)}</span></div>`;
}
function p4LogPanel() {                            // renderHangar: above the ships
  const el = $('p4LogPanel'), F = p4Fl(); if (!el) return;
  el.classList.toggle('hidden', !F); if (!F) return;
  const at = p4LogAt(F.lp), nw = p4LogNew();
  el.innerHTML = `<div class="fl-top"><h3>Flight Log</h3><b>Mark ${at.mark} of ${P4L_MARKS.length}</b></div>${p4LogBar(at)}
    <div class="fl-next"><p>${nw ? `<b class="fl-new">${nw > 1 ? nw + ' new rewards' : 'New: ' + p4RewardName(at.mark)}</b>` : at.need ? 'Next: <b>' + p4RewardName(at.mark + 1) + '</b>' : P4L_TXT.next}${P4L_LAST ? ` <span>Last flight: +${commas(P4L_LAST)}</span>` : ''}</p>
    <button type="button" class="btn small" id="p4LogBtn">Open the log</button></div>`;
  $('p4LogBtn').onclick = p4LogOpen;
}
function p4LogOpen() {
  const F = p4Fl(), sheet = $('flightLog'); if (!F || !sheet) return;
  P4L_FROM = F.seen; F.seen = p4LogAt(F.lp).mark; P4L_NEW = 0; persist(); p4LogDot();
  p4LogRender(); show('flightLog'); sheet.scrollTop = 0;
  const row = sheet.querySelector('.fl-row.new') || sheet.querySelector('.fl-row.next');   // a long list: start at what is new, or what is next
  if (row && !sheet.querySelector('.intro')) sheet.scrollTop = Math.max(0, row.getBoundingClientRect().top - sheet.getBoundingClientRect().top - sheet.clientHeight * 0.4);
}
function p4LogRow(n, at) {
  const r = p4Reward(n), got = n <= at.mark, on = got && r.kind !== 'paint' && p4Cos()[r.kind] === r.id, isNew = got && n > P4L_FROM, next = n === at.mark + 1;
  const pv = r.kind === 'kfx' ? ico({ sparks: 'starburst', rings: 'target', shards: 'shard', halo: 'orbit' }[r.id], 24) : r.kind === 'paint' ? ico('brush', 24) : r.kind === 'csc' ? 'Aa' : '<i></i>';
  const note = r.kind === 'kfx' && SET.reducedFx ? ' · off while Reduced effects is on' : r.kind === 'csc' ? ' · in weekly results' : '';
  return `<div class="shop-item fl-row${got ? '' : ' locked'}${on ? ' selected-ship' : ''}${isNew ? ' new' : ''}${next ? ' next' : ''}"><div class="ic fl-pv ${r.kind}${r.kind === 'frame' ? ' fr-' + r.id : ''}" style="--a:${r.c[0] || '#fff'};--b:${r.c[1] || r.c[0] || '#fff'}" aria-hidden="true">${pv}</div>
    <div class="info"><h4>${r.name}${isNew ? ' <span class="lvltag">New</span>' : ''}</h4><p>Mark ${n} · ${r.noun}${note}</p></div>${
    !got ? `<span class="fl-st">${next ? 'Next' : ico('lock', 15)}</span>`
    : r.kind === 'paint' ? '<span class="fl-st ok">In the Hangar</span>'
    : `<button type="button" class="${on ? 'off' : ''}" data-cos="${r.kind}.${r.id}" aria-label="${on ? 'Take off' : 'Equip'}: ${r.name} ${r.noun}">${on ? 'TAKE OFF' : 'EQUIP'}</button>`}</div>`;
}
function p4LogRender() {
  const F = p4Fl(), list = $('flList'), head = $('flHead'); if (!F || !list) return;
  const at = p4LogAt(F.lp);
  head.innerHTML = `<div class="fl-top"><h3>Volume 1</h3><b>Mark ${at.mark} of ${P4L_MARKS.length}</b></div>${p4LogBar(at)}
    <p>${at.need ? 'Next: <b>' + p4RewardName(at.mark + 1) + '</b>' : P4L_TXT.next}</p>`;
  list.innerHTML = P4L_MARKS.map((_, i) => p4LogRow(i + 1, at)).join('');
}
(function p4LogWire() {
  const el = $('flightLog'); if (!el) return;
  el.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest ? ev.target.closest('[data-cos]') : null; if (!b) return;
    const a = b.dataset.cos.split('.'), C = p4Cos(); if (!C || !p4CosEquip(a[0], C[a[0]] === a[1] ? null : a[1])) return;
    SFX.buy(); p4LogRender();
    const again = el.querySelector('[data-cos="' + b.dataset.cos + '"]'); if (again) again.focus({ preventScroll: true });
  });
  el.querySelector('[data-close]').addEventListener('click', () => { if (!$('hangar').classList.contains('hidden')) renderHangar(); });   // the ships show the new trail
})();

function novaPhase4BExports() {                    // NOVA.p4.weekly (4.3.9) and NOVA.p4.log (4.5.6)
  if (!window.NOVA || !NOVA.p4) return;
  NOVA.p4.weekly = {
    setup: (id) => p4WkSetup(id), week: (d) => p4Week(d), byId: p4WeekById, span: p4wSpan, params: (id) => p4WeekParams(p4WkSetup(id)),
    start: (id) => p4WkFly(id), run: () => (G.wk ? { wk: Object.assign({}, G.wk), lend: G.p4Lend, ship: p4RunShip() } : null),
    score: p4WkScore, medal: p4WkMedal, pays: () => P4W_MEDALS.map((m, i) => p4WkPay(i)), result: () => (G.wk ? p4WkResult() : null),
    encode: p4RcEncode, decode: p4RcDecode, callsign: p4WkCs, cs: p4Cs, state: () => JSON.parse(JSON.stringify(p4Wk())), shape: p4WkShape,
    open: p4WkOpen, due: p4WkDue, tab: p4WkBack, add: p4WkAdd, rivals: () => (p4Wk() ? p4Wk().riv.map(x => Object.assign({ at: x.at }, p4RcDecode(x.code).r)) : []), TXT: P4W_TXT,
    TWISTS: P4W_TWISTS, MEDALS: P4W_MEDALS, MODS: P4W_MODS, CARDS: P4W_CARDS, GUNS: P4W_GUNS, META: P4_WK_META, LATE: P4_WK_LATE,
  };
  NOVA.p4.log = {
    state: () => { const F = p4Fl(); return F ? Object.assign({ vol: 1, next: p4LogAt(F.lp).need ? p4RewardName(p4LogAt(F.lp).mark + 1) : null, cos: Object.assign({}, p4Cos()), last: P4L_LAST }, F, p4LogAt(F.lp)) : null; },
    add: (n) => { const k = p4LogAdd(n); persist(); updateBadges(); return k; }, equip: p4CosEquip, marks: () => P4L_MARKS.map((_, i) => Object.assign({ cost: p4LogCost(i + 1) }, p4Reward(i + 1))),
    at: p4LogAt, shape: p4FlShape, cosShape: p4CosShape, open: p4LogOpen, look: () => P4C, RATE: P4L_RATE, RETRO: P4L_RETRO, COS: P4_COS, CC: P4_CC, TXT: P4L_TXT,
  };
}
p4Norm();                                          // the 2.3 / 2.4 save steps, then every boot's shapes (5)
p4CosApply();
// ===== end PHASE 4 · B =====

// ===== MAPS · records, choice, menu row and the Maps sheet (release 3.0, docs/phase5-maps.md 5.4.2) =====
// save.map = the chosen map; save.maps[id] = { w best wave, c clears, t best clear time (s), e best Endless wave, open, nu (new, not looked at) }.
// save.exp and save.lifeStats keep counting across all maps, so every quest, feat, ship record and the ladder read what they always read.
const MAP_OPEN_WAVE = 20;                          // the Veil opens with the Frontier's second sector boss
const P5_FORCE = { map: null };                    // debug / bot override (NOVA.p5.force)
function mapRec(id) { return (save.maps && save.maps[id]) || { w:0, c:0, t:0, e:0, open:0, nu:0 }; }
function mapIsOpen(id) { return id === MAPS[0].id || !!mapRec(id).open; }
function mapSel() { return mapIsOpen(save.map) ? mapById(save.map) : MAPS[0]; }
function mapForRun() { return P5_FORCE.map ? mapById(P5_FORCE.map) : mapSel(); }
// Idempotent, every boot after expNorm. What save.exp / lifeStats hold beyond the maps' own records was flown before maps existed (or in an
// older version after a rollback): it belongs to the Frontier.
function mapNorm() {
  const n = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : 0), old = save.maps && typeof save.maps === 'object' && !Array.isArray(save.maps) ? save.maps : {}, out = {};
  for (const k in old) if (!MAPS.some(m => m.id === k)) out[k] = old[k];                  // a later version's map stays untouched
  for (const m of MAPS) { const r = old[m.id] && typeof old[m.id] === 'object' ? old[m.id] : {}; out[m.id] = { w:Math.floor(n(r.w)), c:Math.floor(n(r.c)), t:n(r.t), e:Math.floor(n(r.e)), open:n(r.open), nu:n(r.nu) ? 1 : 0 }; }
  const F = out[MAPS[0].id], X = save.exp || {}, L = save.lifeStats || {}, rest = MAPS.slice(1), top = (k) => Math.max.apply(null, MAPS.map(m => out[m.id][k]));
  F.c = Math.max(F.c, (X.clears | 0) - rest.reduce((a, m) => a + out[m.id].c, 0));
  if ((L.bestWave | 0) > top('w')) F.w = L.bestWave | 0;
  if ((X.endlessBest | 0) > top('e')) F.e = X.endlessBest | 0;
  if (n(X.bestTime) && MAPS.every(m => !out[m.id].t || X.bestTime < out[m.id].t)) F.t = X.bestTime;
  F.open = 1; F.nu = 0;
  const V = out.veil; if (!V.open && (F.c > 0 || F.w > MAP_OPEN_WAVE)) { V.open = 1; V.nu = 1; }
  const B = out.line; if (!B.open && (V.c > 0 || V.w > LINE_OPEN_WAVE)) { B.open = 1; B.nu = 1; }
  save.maps = out;
  if (typeof save.map !== 'string' || !MAPS.some(m => m.id === save.map) || !mapIsOpen(save.map)) save.map = MAPS[0].id;
}
function mapUnlock(id) {                           // the wave-20 boss of the Frontier is down → true when it was still closed
  const R = save.maps && save.maps[id]; if (!R || R.open) return false;
  R.open = Date.now(); R.nu = 1; persist(); mapWake();
  const M = mapById(id), say = (k) => { if (G.state === 'play') toast(ico('map', 16) + ' NEW MAP: <b>' + M.name + '</b>', 3000, true); else if (k > 0) setTimeout(() => say(k - 1), 700); };
  setTimeout(() => say(40), 1700);
  return true;
}
function mapWake() { if (Sprites.wake && MAPS.some(m => m.ix > 0 && mapIsOpen(m.id))) Sprites.wake('veil'); }   // its hostiles bake in idle time, only for who can fly there
let mapRigT = null;
function mapRigs(ms) { clearTimeout(mapRigT); mapRigT = setTimeout(() => { if (G.state === 'menu') { Anim.only(mapHostiles(mapSel()), QA.anim); armsWant(); } }, ms); }     // the moving parts of the chosen map's hostiles bake while the menu is up, and what the loadout will need
function mapSet(id) {
  if (!mapIsOpen(id) || G.state !== 'menu') return false;
  const M = mapById(id); save.map = M.id; if (save.maps[M.id].nu) save.maps[M.id].nu = 0; mapRigs(900);
  persist(); if (Space.setMap) Space.setMap(mapSky(M));
  renderMapSelect(); if (p3Vis('mapsSheet')) renderMaps();
  return true;
}
function mapStep(d) {
  const i = MAPS.indexOf(mapSel()), M = MAPS[i + d]; if (!M) return;
  if (mapIsOpen(M.id)) { mapSet(M.id); SFX.buy(); } else mapsShow();
}
function mapPrize(M) {                             // the open card of a map that was never cleared: what its first clear pays
  const lk = lookOf(M.id); return 'First clear: <b>' + FIRST_CLEAR.keys + '</b> ' + ico('cratekey', 12) + ' · <b>' + commas(p35Coins(FIRST_CLEAR.ge, FIRST_CLEAR.min)) + '</b> ' + ico('coin', 12) + (lk && !lookOpen(lk) ? ' · the <b>' + LOOK_NAME[lk] + '</b> look' : '');
}
function mapHow(id) { return id === 'line' ? 'Beat the wave ' + LINE_OPEN_WAVE + ' boss of ' + MAPS[1].name : 'Beat the wave ' + MAP_OPEN_WAVE + ' boss of ' + MAPS[0].name; }
function mapLine(M) {                              // the row's second line: the map's record
  const R = mapRec(M.id), pay = M.coinK > 1 ? ' · +' + Math.round((M.coinK - 1) * 100) + '% ' + ico('coin', 11) : '';
  return (R.c ? 'Cleared ' + fmt(R.c) + '× · best ' + mmss(R.t) : R.w > 1 ? 'Best wave ' + R.w : 'Not flown yet') + pay;
}
function renderMapSelect() {                       // menu row #mapSelect, once the first boss is down
  const wrap = $('mapSelect'); if (!wrap) return;
  const M = mapSel(), on = !!(save.fs && save.fs.boss) || MAPS.some(m => m.ix > 0 && mapIsOpen(m.id)), nx = MAPS.find(m => !mapIsOpen(m.id));
  if (wrap.classList.contains('hidden') === on) heroState.dirty = true;
  wrap.classList.toggle('hidden', !on); if (!on) return;
  const solo = !MAPS.some(m => m.ix > 0 && mapIsOpen(m.id)), fresh = MAPS.find(m => mapRec(m.id).nu), set = (id, v) => { const el = $(id); if (el) el.innerHTML = v; };
  set('mapName', '<b>' + M.name + '</b>' + (fresh && fresh !== M ? ' <i class="map-new">NEW MAP</i>' : ''));
  set('mapSub', solo && nx ? ico('lock', 11) + ' ' + nx.name + ' · beat the wave ' + MAP_OPEN_WAVE + ' boss' : mapLine(M));
  wrap.style.setProperty('--map', M.accent);
  const i = MAPS.indexOf(M), a = $('mapPrev'), b = $('mapNext'); if (a) a.disabled = i <= 0; if (b) { b.disabled = i >= MAPS.length - 1; b.classList.toggle('glow', !!fresh && MAPS.indexOf(fresh) > i); }
}
// the Maps sheet: a card per map; the chosen one also shows its records and its hostiles (a silhouette until its wave was reached)
let mapsArtT = null;
function mapsShow() { renderMaps(); show('mapsSheet'); }
function mapFoes(M) {                              // [sprite, name, first wave, boss?]
  if (M.mode) return [];                           // every hostile of the other maps: a line says so
  const w0 = (t) => (M.basics[0] === t ? 1 : 2), o = M.basics.map(t => [t, THREAT_INFO[t] ? THREAT_INFO[t][0] : 'Grunt', w0(t), 0]);
  for (const t in M.intro) o.push([t, THREAT_INFO[t][0], M.intro[t][0], 0]);
  for (const w of [10, 20, 30]) { const d = M.bosses[mapBossN(M, w) % M.bosses.length]; o.push([d.sprite, d.name, w, 1]); }
  for (const d of M.ultras) o.push([d.sprite, d.name, EXPEDITION_WAVES, 1]);
  return o;
}
function renderMaps() {
  const list = $('mapsList'); if (!list) return;
  const cur = mapSel();
  list.innerHTML = MAPS.map(M => {
    const R = mapRec(M.id), open = mapIsOpen(M.id), sel = M === cur, chip = (a, b) => '<span class="mc-rec"><small>' + a + '</small><b>' + b + '</b></span>';
    const recs = !sel ? '' : '<div class="mc-recs">' + chip('Best wave', R.w > 1 ? R.w : '—') + chip('Clears', fmt(R.c)) + chip('Best clear', R.t ? mmss(R.t) : '—') + chip('Endless', R.e ? 'W' + R.e : '—') + '</div>';
    const foes = !sel ? '' : M.mode ? '<p class="mc-note">' + M.note + '</p>' : '<div class="mc-foes">' + mapFoes(M).map(f => { const met = R.w >= f[2]; return '<span class="mc-foe' + (f[3] ? ' boss' : '') + (met ? '' : ' unmet') + '"><canvas data-k="' + f[0] + '" data-met="' + (met ? 1 : 0) + '"></canvas><small>' + (met ? f[1] : 'Wave ' + f[2]) + '</small></span>'; }).join('') + '</div>';
    return '<div class="map-card' + (sel ? ' sel' : '') + (open ? '' : ' locked') + '" data-map="' + M.id + '" style="--map:' + M.accent + '"><button type="button" class="mc-art" aria-label="' + M.name + (open ? '' : ' (locked)') + '"><canvas data-art="' + M.ix + '"></canvas>'
      + '<span class="mc-head"><small>' + (M.mode ? 'BONUS MAP' : 'MAP ' + (M.ix + 1)) + (M.coinK > 1 ? ' · COINS +' + Math.round((M.coinK - 1) * 100) + '%' : '') + '</small><b>' + M.name + '</b><i>' + (open ? M.line : ico('lock', 12) + ' ' + mapHow(M.id)) + '</i></span>'
      + (sel ? '<span class="mc-tag">SELECTED</span>' : open ? '<span class="mc-tag go">FLY HERE</span>' : '') + '</button>' + recs + (sel && !R.c ? '<p class="mc-note prize">' + mapPrize(M) + '</p>' : '') + foes + '</div>';
  }).join('');
  mapsPaint();
}
function foePic(x, k, w, h, met) {                 // a hostile, or the outline of one the pilot has not met
  const s = Math.min(w, h) * 1.06; if (met) { Sprites.draw(x, k, w / 2, h / 2, s, 0); return; }
  Sprites.drawMask(x, k, w / 2, h / 2, s, 0, TH.id ? 1 : 0.13); if (TH.id) { x.globalCompositeOperation = 'source-in'; x.fillStyle = TH.ink.ink; x.fillRect(0, 0, w, h); }
}
function mapsPaint() {                             // backdrops and hostiles, one picture per tick: nothing bakes before the sheet is up
  clearTimeout(mapsArtT);
  const q = Array.from(document.querySelectorAll('#mapsList canvas')), dpr = Math.min(2, window.devicePixelRatio || 1);
  (function step() {
    const c = q.shift(); if (!c) return mapsLive(); if (!p3Vis('mapsSheet') && +c.dataset.wait > 8) return;
    const r = c.getBoundingClientRect(); if (r.width < 4) { c.dataset.wait = String((+c.dataset.wait || 0) + 1); q.unshift(c); mapsArtT = setTimeout(step, 40); return; }
    const w = Math.round(r.width), h = Math.round(r.height), x = c.getContext('2d'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    if (c.dataset.art != null) { const M = MAPS[+c.dataset.art]; try { const im = Space.thumb(mapSky(M), M.mode ? 3 : 0, w, h, dpr); x.drawImage(im, 0, 0, c.width, c.height); if (M.mode) { x.setTransform(dpr, 0, 0, dpr, 0, 0); lineThumb(x, w, h); } } catch (_) {} }
    else { x.setTransform(dpr, 0, 0, dpr, 0, 0); foePic(x, c.dataset.k, w, h, c.dataset.met === '1'); }
    mapsArtT = setTimeout(step, 10);
  })();
}
// the hostiles the pilot has met move in the open card and show their attack (anim.js); the bosses' parts are freed again when the sheet closes
let mapsLiveN = 0;
function mapsLive() {
  const n = ++mapsLiveN, L = SET.reducedFx || QA.anim > 1 ? [] : Array.from(document.querySelectorAll('#mapsList .mc-foe canvas')).filter(c => c.dataset.met === '1').map(c => ({ c, k: c.dataset.k, x: c.getContext('2d'), S: {} }));
  if (!L.length || !p3Vis('mapsSheet')) { if (G.state === 'menu') Anim.boss([]); return; }
  Anim.only(mapHostiles(mapSel()), QA.anim); Anim.boss(L.map(o => o.k).filter(k => k.indexOf('_') === 1)); const dpr = Math.min(2, window.devicePixelRatio || 1); let odd = 0;
  (function tick() {
    if (n !== mapsLiveN) return; if (!p3Vis('mapsSheet') || G.state !== 'menu') { if (G.state === 'menu') Anim.boss([]); return; }
    requestAnimationFrame(tick); if (odd++ & 1) return;                                            // every second picture is enough here
    const t = performance.now() / 1000; for (const o of L) { if (!Sprites.rigReady(o.k)) continue; const w = o.c.width / dpr, h = o.c.height / dpr; o.x.setTransform(dpr, 0, 0, dpr, 0, 0); o.x.clearRect(0, 0, w, h); Anim.show(o.x, o.S, o.k, w / 2, h / 2, Math.min(w, h) * 0.92, t); }
  })();
}
(function mapWire() {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  on('mapPrev', () => mapStep(-1)); on('mapNext', () => mapStep(1)); on('mapOpen', () => mapsShow());
  on('mapsList', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('.mc-art') : null, card = b && b.closest('[data-map]'); if (!card) return;
    const id = card.dataset.map;
    if (!mapIsOpen(id)) { toast(ico('lock', 14) + ' ' + mapHow(id) + ' to open ' + mapById(id).name, 2400); return; }
    if (id !== mapSel().id) { mapSet(id); SFX.buy(); }
  });
})();
function novaPhase5Exports() {
  if (!window.NOVA) return;
  NOVA.p5 = { MAPS, VL, ATK: VEIL_ATK, OPEN: { veil: MAP_OPEN_WAVE, line: LINE_OPEN_WAVE }, run: () => MP().id, sel: () => mapSel().id, set: mapSet, isOpen: mapIsOpen, unlock: mapUnlock, norm: mapNorm, rec: mapRec, foes: (id) => mapFoes(mapById(id)), show: mapsShow,
    force: (id) => { P5_FORCE.map = id || null; }, school: spawnSchool, brood: veilBrood, armour: veilArmour, lanes: veilLanes, LANE, hit: () => RL_HIT, LN, LNQ, SQUAD: LINE_SQUAD, LINE: LINE_ATK, squad: lineSquad, send: lineSend, on: lineOn };
  NOVA.theme = { ids: TH.IDS || [], get: () => TH.id || '', set: (id) => { if (TH.norm && TH.norm(id)) grantUnlock('look', id, 'debug'); return setTheme(id, true); }, turning: () => !!(TH.turning && TH.turning()),   // release 3.2 (a test may wear every look)
    open: lookOpen, how: lookHow, WAY: LOOK_WAY, norm: lookNorm, wear: (id) => setTheme(id, true) };                                                                          // release 3.5
}
mapNorm(); lookNorm(); masteryNorm(); codexNorm(); persist();
// ===== end MAPS =====

// ================================================================== GUIDE (release 4.0, docs/arsenal.md section 8)
// Owner, 2026-12-26: "too much explanation on all the screens and prompts, one onboarding per screen is enough, info to revisit in settings". So a screen
// shows what is there, what it costs and what it does. How it works is said once, by the introduction of the first visit, and stands in Settings → Guide,
// with the numbers behind it and the hostiles met. save.guide = { seen: { key: 1 }, n40: 1 }: the introductions shown, and the note "New in 4.0" read.
const INTRO = {                                    // key: [icon, two short sentences at most, new in 4.0]. levelup, fork and cache are lines in the run (introLine), the others cards
  hangar:   ['rocket',    'Every ship brings a weapon and one rule of its own. The weapons of all your ships can turn up in any run.'],
  upgrades: ['upgrades',  'Coins buy power that stays. Respec gives them back.'],
  loadout:  ['tempest',   'An ultimate fires on its own. One flies with you, and a Hardpoint makes room for a second.'],
  missions: ['quests',    'Goals pay coins. Every lifetime track ends with an ultimate.'],
  board:    ['graph',     'Feats unlock modules, cards, mutators and paints. Three feats open the next tier.'],
  weekly:   ['clock',     'One ship and one set of rules for everyone, new every Monday. Your best score counts.'],
  store:    ['cratekey',  'A key opens a crate with one relic, a small bonus that stays. Keys are earned, never sold.'],
  threat:   ['threat',    'Each Threat level is harder and pays more coins. Clear one to open the next.'],
  maps:     ['map',       'Every map has its own hostiles and bosses. A boss on one map opens the next.'],
  log:      ['book',      'Every flight adds points, and every mark brings a new look. Nothing expires.'],
  combos:   ['starburst', 'A weapon evolves at level 7 with three of the right passive. Its riddle tells you which one.', 1],
  levelup:  ['power',     'Pick one card. At level 4 a weapon takes a form.'],
  fork:     ['swirl',     'Choose its form. It stays for the whole run.', 1],
  cache:    ['chest',     'Pick one module, or salvage the cache for coins.'],
};
const INTRO_AT = { hangar: 'hangar', metashop: 'upgrades', stats: 'loadout', goals: 'missions', premiumshop: 'store', runSetup: 'threat', mapsSheet: 'maps', flightLog: 'log', buildView: 'combos' };
function guideNorm() {                             // every boot. Whoever flew before 4.0 knows the screens: only what is new is told; whoever starts with 4.0 has no news to read
  const g = p35Obj(save.guide), S = g.seen && typeof g.seen === 'object' && !Array.isArray(g.seen) ? g.seen : null, vet = ((save.lifeStats && save.lifeStats.runs) | 0) > 0, seen = {};
  if (S) { for (const k in S) if (S[k] && /^[a-z0-9]{1,16}$/i.test(k)) seen[k] = 1; } else if (vet) for (const k in INTRO) if (!INTRO[k][2]) seen[k] = 1;
  save.guide = { seen, n40: g.n40 || (!S && !vet) ? 1 : 0 };
}
function introNew(key) { const S = save.guide.seen; if (S[key]) return false; S[key] = 1; persist(); return true; }      // → true the first time, and only then
function introLine(key) { return introNew(key) ? INTRO[key][1] : ''; }
function introKey(id) {                            // the introduction of a screen as it stands now
  if (id === 'stats' && G.state !== 'menu') return '';
  if (id === 'goals') { const t = document.querySelector('#goals .tab.active'), k = t ? t.dataset.tab : ''; return k === 'week' ? 'weekly' : k === 'board' ? 'board' : 'missions'; }
  if (id === 'buildView' && G.p35bTab !== 'combos' && window.innerWidth < 900) return '';                                  // wider: both columns are up
  return INTRO_AT[id];
}
function introAt(id) {                             // show() and the tabs: a card under the head of the screen, until "Got it" or until the screen is left
  if (!INTRO_AT[id]) return; const el = $(id); if (!el || el.classList.contains('hidden')) return;
  const key = introKey(id), old = el.querySelector('.intro'); if (old && old.dataset.intro === key) return;
  if (old) { if (performance.now() - old.dataset.t < 400) delete save.guide.seen[old.dataset.intro]; old.remove(); }         // the screen opened on another tab: nobody read that one
  if (!key || !introNew(key)) return;
  const head = el.querySelector('.tabs') || el.querySelector('.shop-head') || el.querySelector('.rs-head'); if (!head) return;
  head.insertAdjacentHTML('afterend', `<section class="intro" data-intro="${key}" data-t="${performance.now()}">${ico(INTRO[key][0], 26)}<p>${INTRO[key][1]}</p><button type="button" class="btn small intro-ok">Got it</button></section>`);
}
function introOff(id) { const c = INTRO_AT[id] ? $(id).querySelector('.intro') : null; if (c) c.remove(); }

// ---- Settings → Guide: a chapter per subject, closed at first. The first line is the introduction, then what the screens no longer say
const FINALE_SAY = { u_overlord: 'calls in escorts without end', u_warden: 'fires in every direction', u_colossus: 'gathers itself, then charges', u_leech: 'repairs itself with every volley',
  v_leviathan: 'rams, then coils around you', v_kraken: 'drags you in and strikes along the marked lanes', v_queen: 'rings, spines and young in turn' };
function guideBook() {                             // [id, icon, title, first line, further lines]
  const c = (v) => '<b>' + commas(v) + '</b> ' + ico('coin', 12), x2 = !!(save.p2w && save.p2w.coinDoubler), R = P4L_RATE, md = P4W_MEDALS.map(m => commas(m.need)), up = P35_WEAPONS.length;
  const ways = MAPS.filter(M => M.ix).map(M => `<b>${M.name}</b>: ${mapHow(M.id).replace(/^B/, 'b')} to open it. It pays ${Math.round((M.coinK - 1) * 100)}% more coins.` + (M.note ? ' ' + M.note : ''));
  const ships = Object.keys(SHIPS).map(k => { const r = p3Rule(k); return `<b>${SHIPS[k].name}</b>, ${r.name}. ${r.desc} ${r.trade}`; });
  return [
    ['fly', 'target', 'Flying', 'Drag anywhere to steer. Your weapons fire on their own.', ['The view button shows your whole attack range. The speed button slows the game down for free, and 1× is real time.',
      'With a keyboard: WASD or the arrow keys steer, Z changes the view, Escape pauses.',
      'Shards are XP. When the bar is full, you pick a card.', `${EXPEDITION_WAVES} waves, and every tenth is a boss. After the last one you bank everything or fly on into Endless.`,
      `Endless grows tougher and tougher, with a finale boss every ${EXPEDITION_WAVES} waves. Your coins stay yours, however it ends.`, 'You can be revived once in every run. The passive Revive adds up to two lives.']],
    ['bosses', 'boss', 'Bosses', 'Every tenth wave is a boss. A sign at the edge shows where it comes in, and it holds its fire until you have seen it.', ['Each attack is announced: a lane, a ring, a marked spot. What a boss left behind goes out when it falls.',
      `A boss that is still up after ${WILD.after} seconds loses control. It strikes faster and faster, and every hit hurts it more.`, 'Settings → Full boss entrances turns the big show off.']],
    ['cards', 'power', 'Level-ups', 'Pick one card. New weapons, more levels and passives share the hand.', [`${P35B_CAP.w} weapons and ${P35B_CAP.p} passives fit on board, ${P35B_CAP_MAX} and ${P35B_CAP_MAX} with the Hardpoints.`,
      '<b>Banish</b> throws a card out of the run instead of a pick. <b>Lock</b> brings one back at your next level-up.', '<b>Skip</b> passes on the cards: it repairs 25% of the hull and pays a few coins. <b>Reroll</b> deals new ones, for a charge or for coins.',
      `Charges come with caches and supply pods. You hold ${CHARGE_CAP} of each at most.`]],
    ['weapons', 'gun', 'Weapons', `All ${up} weapons have seven levels, two forms and two evolutions.`, ['At level 4 you choose a form. It stays for the whole run.',
      'At level 7, with three of the right passive, a pod drops beside you: the evolution of that form.', 'Which passive it is, is a riddle. Pause → Build &amp; Combos shows it, and once solved it stays solved.',
      'Until you have solved it, the right passive turns up more often.', 'Some forms need a second weapon on board. The choice says which.']],
    ['caches', 'chest', 'Caches', INTRO.cache[1], ['Sector bosses drop one with at least a rare module, and one charge of each kind.', 'Supply pods come at waves 15, 25 and 35 with a Reroll on top.',
      'The finale cache opens when you fly on into Endless. It holds at least one epic module.', 'The charges are yours even if you salvage.']],
    ['ults', 'tempest', 'Ultimates', INTRO.loadout[1], ['Every lifetime track in Missions ends with one. Levels cost coins: Upgrades → Ultimates.', `Some are weapons, some are utilities. The second slot costs ${c(P35_SLOT_PRICE[1])}, and then one of each flies with you.`,
      'Your damage bonus counts for them, and a higher fire rate shortens most of the waits.']],
    ['ships', 'rocket', 'Ships', INTRO.hangar[1], ships.concat('The bonuses and penalties of a ship are base stats: all you pick up in a run grows and shrinks with them.')],
    ['upgrades', 'upgrades', 'Upgrades', INTRO.upgrades[1], [`The first Respec is free, later ones keep ${Math.round(RESPEC_FEE * 100)}%. It covers the stat upgrades, not Hardpoints, Charge Rack and ultimates.`,
      'Hardpoints add a fourth weapon, a fourth passive and the second ultimate. The Loadout leaves the fourth slots at home, for a clean run.', 'A slot in the Charge Rack adds one charge of its kind to every start, up to what the ship can hold.']],
    ['maps', 'map', 'Maps', INTRO.maps[1], ways.concat(`The first clear of a map pays <b>${FIRST_CLEAR.keys}</b> ${ico('cratekey', 12)} and ${c(p35Coins(FIRST_CLEAR.ge, FIRST_CLEAR.min))}.`,
      Object.keys(LOOK_WAY).map(k => `${mapById(LOOK_WAY[k]).name} also brings the <b>${LOOK_NAME[k]}</b> look`).join(', ') + '.')],
    ['threat', 'threat', 'Threat, mutators, pure runs', INTRO.threat[1], ['Every ship climbs its own ladder. A level keeps the rules of all levels below it.', 'A mutator bends one run and pays its bonus. The ladder stands still for it. Mutators come from the Board.',
      `<b>★ Pure</b>: no coin upgrades, no ultimates, no relics, no mutator${x2 ? ', ×2 Coins off' : ''}. A clear puts a star on the ladder.`, `<b>Clean</b>: ${cleanOff()}. Every ship and every speed is fine.`]],
    ['missions', 'quests', 'Missions and Board', INTRO.missions[1], ['Daily: three goals, new every day. The daily reward waits for you: a missed day costs nothing.', 'Lifetime: a mission starts to count when you claim the one before it.',
      'Mastery: one-time goals for every weapon, every ship and the far end of the game.', 'Board: ' + INTRO.board[1].replace(/^F/, 'f') + ' Its feats count from then on.']],
    ['weekly', 'clock', 'Weekly', INTRO.weekly[1], [`It flies on ${MAPS[0].name}, without Threat and without the free revive.`, 'Your upgrades, relics and Hardpoints stay in the hangar.',
      `Medals wait at ${md[0]}, ${md[1]} and ${md[2]} points. Platinum is a clear.`, 'Share your result as a code, or paste a friend\'s to see both.']],
    ['log', 'book', 'Flight Log', INTRO.log[1], [`${R.wave} points a wave, ${R.boss} a boss, ${R.clear} a clear, ${R.feat} a feat on the Board, ${R.medal[0]} to ${R.medal[3]} for a new weekly medal.`, 'Points carry over to the next volume.']],
    ['store', 'store', 'Store and crates', INTRO.store[1], [`Keys: ${KEY_SOURCES.boss} from a sector boss, ${KEY_SOURCES.ultra} from a finale boss, ${FIRST_CLEAR.keys} for the first clear of a map, 1 for each new Threat level of a ship, ${KEY_SOURCES.login7} on day 7 of the daily reward, 1 for every second step of a mission track.`,
      'A relic adds a little damage, hull, speed, fire rate, magnet, XP or crit. Loadout → Crate relics leaves them at home.', 'Money buys passes and speeds above real time. It never buys coins, ships, weapons or power.'].concat(x2 ? ['×2 Coins is no longer sold. Yours stays, with its switch in the Loadout.'] : [])],
    ['save', 'lock', 'Your progress', 'Everything stays on this device. There is no account, and nothing is sent.', ['A transfer code moves it to another device: Settings → Data &amp; privacy.']],
  ];
}
function guideFoes(M) {                            // [sprite, name, what it does, first wave, boss?]: the hostiles, all sector bosses and the finale bosses of a map
  const o = M.basics.map((t, i) => [t, THREAT_INFO[t] ? THREAT_INFO[t][0] : 'Grunt', foeSay(M, t), i + 1, 0]), at = {};
  for (const t in M.intro) o.push([t, THREAT_INFO[t][0], foeSay(M, t), M.intro[t][0], 0]);
  for (let w = BOSS_EVERY; w <= 400; w += BOSS_EVERY) if (!isUltraWave(w)) { const i = mapBossN(M, w) % M.bosses.length; if (!at[i]) at[i] = w; }
  return o.concat(M.bosses.map((d, i) => [d.sprite, d.name, d.hint.replace(' - ', ' — '), at[i], 1]).sort((a, b) => a[3] - b[3]), M.ultras.map(d => [d.sprite, d.name, FINALE_SAY[d.sprite], EXPEDITION_WAVES, 1]));
}
function renderGuide() {
  const box = $('guideList'); if (!box) return;
  const part = (id, icon, title, lead, body) => `<details class="gd" data-gd="${id}"><summary>${ico(icon, 22)}<b>${title}</b></summary><div class="gd-in"><p>${lead}</p>${body}</div></details>`, li = (a) => '<ul>' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>';
  const far = Math.max.apply(null, MAPS.map(M => mapRec(M.id).w | 0));
  const foes = MAPS.filter(M => !M.mode && mapIsOpen(M.id)).map(M => { const w = mapRec(M.id).w | 0; return part('foes-' + M.id, 'skull', 'Hostiles: ' + M.name, M.line,
    '<div class="gd-foes">' + guideFoes(M).map(f => { const met = w >= f[3]; return `<div class="gd-foe${f[4] ? ' boss' : ''}${met ? '' : ' unmet'}"><canvas data-k="${f[0]}" data-met="${met ? 1 : 0}"></canvas><span><b>${met ? f[1] : '???'}</b><small>${met ? f[2] : 'Wave ' + f[3]}</small></span></div>`; }).join('') + '</div>'); });
  const marks = part('elites', 'crown', 'Elites', 'Some hostiles carry a mark. They are tougher and always drop coins.', li(AFFIXES.map(a => far >= a.debut ? `<b>${a.title}</b>: ${a.desc}` : `<b>???</b>: from wave ${a.debut} on`)));
  box.innerHTML = guideBook().map(c => part(c[0], c[1], c[2], c[3], li(c[4]))).join('') + foes.join('') + marks;
}
let guideT = null;
function guidePaint() {                            // the pictures of the open chapters, one per tick
  clearTimeout(guideT); const q = Array.from($('guideList').querySelectorAll('.gd[open] canvas')).filter(c => !c.dataset.done), dpr = Math.min(2, window.devicePixelRatio || 1);
  (function step() {
    const c = q.shift(); if (!c || !p3Vis('guide')) return; const w = c.clientWidth, h = c.clientHeight, x = c.getContext('2d'); if (w < 4) return step();
    c.dataset.done = 1; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); x.setTransform(dpr, 0, 0, dpr, 0, 0); foePic(x, c.dataset.k, w, h, c.dataset.met === '1'); guideT = setTimeout(step, 10);
  })();
}
(function guideWire() {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); }, box = $('guideList');
  on('setGuide', () => { renderGuide(); show('guide'); const e = document.querySelector('#guide .gd-card'); if (e) e.scrollTop = 0; $('guide').scrollTop = 0; });
  on('guideAgain', () => { save.guide.seen = {}; persist(); toast('Every screen introduces itself again', 1800); });
  if (box) box.addEventListener('toggle', (e) => { if (e.target.open && e.target.classList.contains('gd')) guidePaint(); }, true);
  document.addEventListener('click', (e) => { const b = e.target && e.target.closest ? e.target.closest('.intro-ok') : null; if (b) b.closest('.intro').remove(); });
})();
guideNorm(); persist();
// ===== end GUIDE =====

// ================================================================== wire up
$('playBtn').onclick    = () => { startRun(); };
$('hangarBtn').onclick  = () => { if (TH.shipOpen) TH.shipOpen(); renderHangar(); show('hangar'); };
$('statsBtn').onclick   = () => { renderStats('base'); show('stats'); };
$('dailyClaim').onclick = () => claimDaily();
$('adReviveBtn').onclick = () => {
  if (typeof p4Revive === 'function') { p4Revive(); return; }   // Phase 4 · A (4.1.7): the revive through P4Ads
  if (G.adRevived || adRevivesLeft() <= 0) return;
  playRewardedAd(() => { G.adRevived = true; doRevive(true); toast(ico('ad',15)+' Free revive!', 1500); });
};
$('goalsBtn').onclick   = () => { renderGoals(); show('goals'); };
$('metaBtn').onclick    = () => { expClearUpgradeDot(); renderMeta(); renderWeaponCodex(); renderEvoCodex(); refreshWallet(); show('metashop'); };
$('relicToggle') && ($('relicToggle').onchange = (e) => { save.useRelics = e.target.checked; persist(); if (G.state === 'menu') renderStats(); });
$('coinDoublerToggle') && ($('coinDoublerToggle').onchange = (e) => { save.useCoinDoubler = e.target.checked; persist(); if (G.state === 'menu') { renderStats(); p3Refresh(); } });   // ×2 Coins decides ★ PURE too
$('slotsToggle') && ($('slotsToggle').onchange = (e) => { save.useSlots = e.target.checked; persist(); if (G.state === 'menu') renderStats(); });      // release 4.0.2
$('premiumBtn').onclick = () => { renderP2W(); renderCrate(); renderIAP(); refreshWallet(); show('premiumshop'); };
$('premiumBtn').addEventListener('click', () => { if (typeof p4Track === 'function') p4Track('store_view', { from: 'menu' }); });   // Phase 4 · A: 4.2.2 (Part A3)
$('pauseBtn').onclick   = () => pauseGame();
$('speedBtn') && ($('speedBtn').onclick = () => cycleGameSpeed());
$('viewBtn') && ($('viewBtn').onclick = () => toggleView());
updateSpeedBtn(); updateViewBtn();
$('resumeBtn').onclick  = () => resumeGame();
$('pauseStatsBtn').onclick = () => { renderStats('live'); show('stats'); };
$('pauseGoalsBtn').onclick = () => { renderGoals(); show('goals'); };
// surrender counts as a DEFEAT (run is banked) instead of a cold quit
$('quitBtn').onclick    = () => { gameOver(); };
// level-up action row + cache screen: wired in PHASE 2 · A (p2Wire)
$('claimBtn').onclick   = () => {
  const wk = !!G.wk, msg = finalizeRun(); G.state='menu'; Anim.clear(); mapRigs(1500); p4WkDone(); hideToast();   // Phase 4 · B: a weekly run's loan ends here
  hide('gameover'); refreshWallet(); show('menu'); expMenuRefresh(); renderMapSelect(); if (Space.setMap) Space.setMap(mapSky(mapSel()));
  p4LogToast(msg && !wk ? 2500 : 0);             // a new Flight Log mark, after the rewards toast
  if (wk) { p4WkBack(); return; }                // Phase 4 · B: back to the Weekly tab (the new best, Share, one more flight); its tab badges say what else is ready
  if (msg) toast(msg, 2400);                     // after show('menu'): the toast sits on the menu, not under the closing results card
};
$('pull1')  && ($('pull1').onclick  = () => doPull(1));
$('pull10') && ($('pull10').onclick = () => doPull(10));
$('gachaAgain').onclick = () => doPull(lastPull.n);
$('gachaClose').onclick = () => closeGachaResult();
document.querySelectorAll('#goals .tab').forEach(t => t.onclick = () => switchGoalTab(t.dataset.tab));
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => hide(b.dataset.close));
['metashop', 'goals'].forEach(id => {              // release fix (review F02): back from Upgrades / Missions opened over the Loadout,
  const b = document.querySelector('[data-close="' + id + '"]');   // the Loadout redraws (a slot bought, an ability unlocked)
  if (b) b.addEventListener('click', () => { if (G.state === 'menu' && !$('stats').classList.contains('hidden')) renderStats('base'); });
});
// Escape / Android back, one rule: the topmost open sheet with a Back / Done / close button closes first (Settings, Run
// Setup, Loadout, Missions, Hangar, Upgrades, Store, Daily, the crate result); then Escape / back pauses or resumes a
// run. Screens that need a choice (level-up, cache, results, victory) never close this way.
const SHEET_CLOSE_BTN = { gachaResult: '#gachaClose' };
function closeTopSheet() {                        // → 'closed' | 'blocked' (the top screen needs a choice) | 'none'
  let top = null, tz = -Infinity;
  document.querySelectorAll('.screen.overlay:not(.hidden)').forEach(el => {
    const z = parseInt(getComputedStyle(el).zIndex, 10) || 0;
    if (z >= tz) { tz = z; top = el; }            // equal z: the later sheet in the page paints on top
  });
  if (!top) return 'none';
  const b = top.querySelector(SHEET_CLOSE_BTN[top.id] || '[data-close="' + top.id + '"]');
  if (!b || b.disabled) return 'blocked';
  b.click(); return 'closed';
}
window.addEventListener('keydown', e => {
  if ((e.key === 'z' || e.key === 'Z') && G.state === 'play' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { toggleView(); return; }   // Wide / Normal view
  if (e.key !== 'Escape') return;
  if (closeTopSheet() === 'closed') return;
  if (G.state==='play') pauseGame(); else if (G.state==='pause') resumeGame();
});
(function wireBackButton() {                      // Android hardware back (Capacitor): needs the @capacitor/app plugin
  if (!(window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.App)) return;
  const App = Capacitor.Plugins.App;
  if (typeof App.addListener !== 'function') return;
  App.addListener('backButton', () => {           // a listener replaces the default (exit the app), so every state is handled
    const r = closeTopSheet();
    if (r === 'closed') return;
    if (G.state === 'play') { pauseGame(); return; }
    if (G.state === 'pause') { resumeGame(); return; }
    if (G.state === 'menu' && r === 'none' && typeof App.minimizeApp === 'function') App.minimizeApp();   // the main menu: background the app
  });
})();
// pause when tab hidden
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state==='play') pauseGame(); });

// boot
hydrateIcons();
if (TH.dress) TH.dress();                        // release 3.2: a printed look adds its own pieces to the screens
ensureDaily();
expBankPending();                                // 1.1 + Phase 3: a clear whose Collect never came (app killed on the victory screen)
refreshWallet();
updateBadges();
updateShipTag();
renderMapSelect(); if (Space.setMap) Space.setMap(mapSky(mapSel())); setTimeout(mapWake, 2500); mapRigs(4000);   // release 3.0
renderRungSelect();
expMenuRefresh();
show('menu');
// fade out the boot splash once the first frames are up
setTimeout(() => { const sp = $('splash'); if (sp) { sp.classList.add('gone'); setTimeout(() => sp.remove(), 700); } }, 1400);
// store pivot: clean-rule texts, supporter badge, one-time "Store update" refund notice (v1 -> v2 migration)
applyCleanRuleText(); updateSupporterBadge();
setTimeout(() => { try { showStoreNotice(); } catch (_) {} }, 1500);
// daily login reward pops right after the splash (once per day), on the bare menu: never over a run or an open sheet
(function dailyPop(ms) {
  setTimeout(() => {
    if (loginDayIndex() === null) return;
    if (G.state !== 'menu' || document.querySelector('.screen.overlay:not(.hidden)')) { dailyPop(1000); return; }
    renderDaily(); show('daily');
  }, ms);
})(1800);

// lightweight debug handle (also useful from the browser console: NOVA.save, NOVA.claimableCount(), …)
window.NOVA = {
  get save(){ return save; }, get G(){ return G; },
  claimQuest, claimChallenge, claimableCount, genDailyChallenges, baseStats,
  runValue, finalizeRun, ensureDaily, persist, rollCards,
  difficultyScale, dmgScale, enemyTypeFor, spawnEnemy, killEnemy, E_DEF,
  hpMult, dmgMult, speedMult, threatRate, aliveCap, eliteChance, rollAffix, sectorOf, waveInSector, sectorName,
  isUltraWave, isBreather, waveDuration, coinValue, xpValue, lootMult, THREAT, AFFIXES, ENEMY_INTRO, TUNE, BOSS_HP_K, ULTRA_HP_K, bossHpK,
  waveIntensity, spawnRange, relocateStragglers, restatEnemy, clearForBoss,
  announceWave, toast, hurtPlayer, updateHazards,
  updateWaves, advanceWave, isBossWave, WAVE_TIME, BOSS_EVERY,
  spawnBossEvent, arrive: arrTest, ultraComboFor, ULTRA_BOSSES, ULTRA_COMBOS,
  projCount, baseProj, applyCard,
  QUEST_FIELDS, CHAL_POOL, WEAPONS, SHIPS, LOGIN_REWARDS,
  MASTERY_DEFS, renderMastery, claimMastery, masteryClaimable,
  loginDayIndex, claimDaily, playRewardedAd, adGemsLeft: () => 0,   // Phase 3.5: gems are gone, and no ad pays coins (2026-12-18); alias kept one version
  // deterministic frame-stepping for headless tests / balance sims
  step: (dt = 0.016, n = 1) => { for (let i = 0; i < n; i++) update(dt); },
  render, bossKeysFor,
};
novaPhase0Exports();
novaPhase1aExports();
novaPhase2AExports();
novaPhase3AExports();
if (typeof novaPhase3BExports === 'function') novaPhase3BExports();
if (typeof novaPhase35Exports === 'function') novaPhase35Exports();
if (typeof novaPhase4Exports === 'function') novaPhase4Exports();   // Phase 4 · A: NOVA.p4 (4.1.11)
novaPhase4BExports();                            // Phase 4 · B: NOVA.p4.weekly (4.3.9)
novaPhase5Exports();                             // release 3.0: NOVA.p5 (maps)
// store-pivot debug/test handles (Phase 0 B) — separate from the NOVA literal on purpose
Object.assign(window.NOVA, {
  migrateSave, SAVE_KEY, SAVE_KEY_V1, SAVE_BACKUP_KEY, SPEEDS, gameSpeedMult, curSpeedIdx, cycleGameSpeed, speedTopOwned, COIN_YIELD,
  toggleView, zoomFor, zoomNormal, zoomWide, viewK, firingRange, inView, shipGrow,   // release 2.5
  guide: { INTRO, at: introAt, key: introKey, book: guideBook, foes: guideFoes, open: () => $('setGuide').click() },   // release 4.0
  PASS_DEFS, doPull, crateOdds, grantCrateKeys, KEY_SOURCES, renderCrate,
  adRevivesLeft, REVIVE_CAP, isCleanLoadout, paidCombatBoostsActive, showStoreNotice, renderP2W, renderIAP,
});
// Phase 1a B handles (sector boss patterns 1.2, music 1.6, auto quality 1.7) - separate from the literal on purpose
Object.assign(window.NOVA, {
  quality: (mode) => {
    if (mode != null) { if (!save.settings) normSettingsSafe(); save.settings.gfx = ['auto','high','medium','low'].indexOf(mode) >= 0 ? mode : 'auto'; persist(); setQualityMode(save.settings.gfx); }
    return qualityInfo();
  },
  qualitySample, QUALITY_LEVELS, SECTOR_BOSSES, sectorBossFor, initBossPattern, bossAtkDmg, audioTick,
});
// Phase 2 B handles (forks, amplifiers, crit card) - separate assignment on purpose
window.NOVA.p2b = { FORKS: PHASE2_FORKS, FORK_LEVEL, FORK0, dmgBy: () => G.dmgBy, killBy: () => G.killBy,
  phase2ForkOffers, applyForkCard, phase2AmpCards, wStats, wNext, wCd, evoOf, formOf, recipeStacks, mateCan, mateSay, mateOpens, MATE_CALL, crackAmp: phase2SunderAmp };
setTimeout(() => { try { FX.prewarm(); } catch (_) {} }, 700);
console.log('%cNOVA SURVIVOR loaded ⭐','color:#3df0ff;font-weight:bold');
if (typeof p4BootDone === 'function') p4BootDone();   // Phase 4 · A (5): the last line of the wire-up (provider init, app_open)

})();

import { Sound } from './audio';
import { autopilot } from './autopilot';
import { BOSS_EVERY, isBoss, STEP } from './config';
import { drawCard, flakes, Hub, type Tab } from './hub';
import { iconSvg, type IconId } from './icons';
import {
  activeGoals, completion, DAILY_WAVE, dailyGlobe, dailyReward, dayOf, finishRun, levelOf, newest, newProfile, PERK_IDS,
  perkCost, startCharge, STANDS, streakToday, withRun, WORLD_COSTS,
} from './meta';
import * as platform from './platform';
import { store } from './platform';
import { Renderer } from './render';
import { Sim, type GameEvent } from './sim';
import { UPGRADES } from './upgrades';
import { WORLDS, type WorldId } from './worlds';

// The keys keep the game's first working title, so existing saves still load.
const PROFILE_KEY = 'shakedown.profile';
/** Used by the first prototype, before there were profiles. */
const OLD_BEST_KEY = 'shakedown.best';
const MUTE_KEY = 'shakedown.muted';
const NO_MUSIC_KEY = 'shakedown.nomusic';
/** Dragging moves the globe a little further than the pointer, so small wrists work too. */
const REACH = 1.25;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $<HTMLCanvasElement>('stage');
const renderer = new Renderer(stage);
const sound = new Sound();

await platform.initPlatform((muted) => sound.setForced(muted), () => void adoptAccount());

const newSeed = () => Math.floor(Math.random() * 2 ** 32);
const today = () => dayOf(Date.now());

const profile = newest(store.all(PROFILE_KEY));
if (!store.get(PROFILE_KEY)) {
  const old = Math.floor(Number(store.get(OLD_BEST_KEY)));
  if (old > 0) profile.best.village = old;
}
/** True while an account is being read, so a guest's progress cannot overwrite it. */
let adopting = false;
const save = () => {
  if (adopting) return;
  profile.savedAt = Date.now();
  store.set(PROFILE_KEY, JSON.stringify(profile));
  platform.reportCompletion(completion(profile));
};

/** After a log-in, the account's own progress wins. A new account keeps what the guest had. */
async function adoptAccount(): Promise<void> {
  adopting = true;
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const saved = store.all(PROFILE_KEY);
  if (saved.length > 0) Object.assign(profile, newest(saved));
  adopting = false;
  save();
  if (screen === 'home' && !hub.open) goHome();
  drawSettings();
}
const playerName = () => platform.playerName() ?? 'Flurry';

/** The menu shows a globe that plays itself. */
let screen: 'home' | 'run' = 'home';
let sim = newRun();
let paused = false;
let slowFor = 0;
/** Goals already announced during this run. */
let announced = new Set<string>();

function newRun(daily?: number): Sim {
  if (daily !== undefined) {
    const globe = dailyGlobe(daily);
    return new Sim(globe.seed, { world: globe.world, daily });
  }
  return new Sim(newSeed(), {
    world: profile.world, perks: profile.perks, lesson: screen === 'run' && profile.runs === 0,
    charge: startCharge(levelOf(profile.xp).level),
  });
}

function showBest(): void {
  const best = sim.daily !== undefined
    ? (profile.daily.day === sim.daily ? profile.daily.best : 0)
    : (profile.best[sim.worldId] ?? 0);
  const label = sim.daily !== undefined ? "Today's best" : 'Best';
  $('best').textContent = best > 0 ? `${label} ${best.toLocaleString('en')}` : '';
}

/** Saves a run that is still going as if it ended here, so closing the page loses nothing. */
function checkpoint(): void {
  if (adopting || screen === 'home' || sim.phase === 'over' || sim.kills === 0) return;
  store.set(PROFILE_KEY, JSON.stringify({ ...withRun(profile, sim.result()), savedAt: Date.now() }));
}

/** Leaving a run early still banks what it earned. */
function bankUnfinished(): void {
  if (screen === 'home' || sim.phase === 'over' || sim.kills === 0) return;
  finishRun(profile, sim.result());
  save();
}

function show(next: 'home' | 'run'): void {
  screen = next;
  document.body.dataset.screen = next;
  renderer.setHome(next === 'home');
}

function reset(next: Sim): void {
  sim = next;
  renderer.clear();
  drag = undefined;
  keys.clear();
  announced = new Set();
  paused = false;
  $('choose').hidden = true;
  $('toast').classList.remove('on');
  hub.close();
  showBest();
}

function start(daily?: number): void {
  show('run');
  reset(newRun(daily));
  platform.setPlaying(true);
}

function goHome(): void {
  if (onBreak) return;
  bankUnfinished();
  platform.setPlaying(false);
  show('home');
  reset(newRun());
  drawHome();
}

function drawHome(): void {
  renderer.stand = STANDS[profile.stand].colors;
  renderer.level = levelOf(profile.xp).level;
  $('purse').replaceChildren(flakes(profile.flakes));
  const affordable: Record<string, boolean> = {
    perks: PERK_IDS.some((id) => (perkCost(profile, id) ?? Infinity) <= profile.flakes),
    globes: WORLD_COSTS.some(([id, cost]) => !profile.owned.includes(id) && cost <= profile.flakes),
  };
  for (const door of document.querySelectorAll<HTMLElement>('[data-open]')) {
    door.querySelector<HTMLElement>('.dot')!.hidden = !affordable[door.dataset.open!];
  }
  const best = profile.best[profile.world];
  $('home-world').textContent = WORLDS[profile.world].name + (best ? `, best ${best.toLocaleString('en')}` : '');
  const day = today();
  const streak = streakToday(profile, day);
  const paid = profile.daily.day === day && profile.daily.paid;
  const note = document.createElement('small');
  note.textContent = paid
    ? `Done today. Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`
    : `Reach wave ${DAILY_WAVE} for ${dailyReward(streak)} snowflakes`;
  $('home-daily').replaceChildren(`Daily globe: ${WORLDS[dailyGlobe(day).world].name}`, note);
}

const hub = new Hub(profile, {
  today,
  play(world: WorldId) {
    if (onBreak) return;
    bankUnfinished();
    profile.world = world;
    save();
    start();
  },
  playDaily() {
    if (onBreak) return;
    bankUnfinished();
    start(today());
  },
  primary: again,
  name: playerName,
  levelUp: () => sound.chime(),
  home: goHome,
  canDouble: platform.canReward,
  double: watchToDouble,
  bought() {
    sound.chime();
    save();
    renderer.stand = STANDS[profile.stand].colors;
  },
  portrait: (canvas, kind, met) => renderer.portrait(canvas, kind, met),
});

/** The big button on the hub: resume a paused run, or repeat the kind just played. */
function again(): void {
  if (screen === 'home') {
    start();
    return;
  }
  if (sim.phase !== 'over') {
    paused = false;
    hub.close();
    platform.setPlaying(sim.phase === 'playing');
  } else void restartAfterBreak();
}

let onBreak = false;
/** Between two runs is the one place a mid-game ad may appear, and never early on. */
async function restartAfterBreak(): Promise<void> {
  if (onBreak) return;
  onBreak = true;
  if (profile.runs >= 3) {
    await platform.showAd('midgame', () => sound.setForced(true, 'ad'));
    sound.setForced(false, 'ad');
  }
  onBreak = false;
  start(sim.daily === undefined ? undefined : today());
}

/** An optional ad on the results screen that pays the run's snowflakes again. */
async function watchToDouble(amount: number): Promise<boolean> {
  if (onBreak) return false;
  onBreak = true;
  const watched = await platform.showAd('rewarded', () => sound.setForced(true, 'ad'));
  sound.setForced(false, 'ad');
  onBreak = false;
  if (watched) {
    profile.flakes += amount;
    save();
    sound.chime();
  }
  return watched;
}

function pause(): void {
  if (screen === 'home' || hub.open || sim.phase === 'over') return;
  paused = true;
  platform.setPlaying(false);
  sim.aim(0, 0);
  hub.showPaused(sim.result());
}

let toastTimer = 0;
function toast(text: string): void {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $('toast').classList.remove('on'), 2200);
}

/** What the coach has shown so far. It only speaks up during a player's first few runs. */
const lessons = { swings: 0, strain: false, storm: false };
let tipLeft = 0;

function say(text: string, seconds: number): void {
  if ($('hint').textContent !== text) $('hint').textContent = text;
  tipLeft = seconds;
}

/** Teaches by showing: a hand swings until the first squash, then one short tip at a time. */
function coach(dt: number): void {
  const learning = sim.lesson && sim.kills === 0 && screen === 'run';
  const held = drag !== undefined || keys.size > 0;
  $('coach').hidden = !learning || held;
  if (screen !== 'run' || paused) return;
  if (learning) {
    if (held) lessons.swings += dt;
    say(lessons.swings > 3 ? 'Harder! Big, fast swings' : 'Grab the globe and swing it!', 0.2);
    return;
  }
  tipLeft -= dt;
  if (tipLeft <= 0) $('hint').textContent = '';
  if (profile.runs > 2) return;
  if (!lessons.strain && sim.strain > 0.5) {
    lessons.strain = true;
    say('Easy! Too much shaking cracks the houses', 3);
  } else if (!lessons.storm && sim.charge >= 1) {
    lessons.storm = true;
    say('Storm ready! Tap it or press Space', 5);
  }
}

function announceGoals(): void {
  for (const goal of activeGoals(profile, sim.result())) {
    if (!goal.done || announced.has(goal.text)) continue;
    announced.add(goal.text);
    toast(`Quest complete: ${goal.name}`);
    sound.chime();
  }
}

function showChoices(): void {
  const wave = sim.wave;
  $('choose-title').textContent = `Wave ${wave} cleared`;
  const cards = sim.choices.map((id, i) => {
    const u = UPGRADES[id];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'card';
    card.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${u.icon}"/></svg><b></b><span></span><em></em>`;
    const have = sim.level(id);
    const once = id === 'carpenter' || id === 'rebuild';
    card.querySelector('em')!.textContent = once ? 'Right now' : have > 0 ? `Level ${have} to ${have + 1}` : 'New';
    card.querySelector('b')!.textContent = u.name;
    card.querySelector('span')!.textContent = u.text;
    card.addEventListener('click', () => pick(i));
    return card;
  });
  $('cards').replaceChildren(...cards);
  $('reroll').hidden = sim.rerolls === 0;
  $('reroll').textContent = `Swap these (${sim.rerolls} left)`;
  if (!$('choose').hidden) return;
  // A short beat first, so a shake in progress is not cut off or turned into a pick.
  setTimeout(() => {
    if (sim.phase === 'choosing' && sim.wave === wave) $('choose').hidden = false;
  }, 550);
}

function pick(index: number): void {
  if ($('choose').hidden || hub.open) return;
  if (!sim.choose(index)) return;
  $('choose').hidden = true;
  platform.setPlaying(true);
}

function showGameOver(): void {
  const result = sim.result();
  const payout = finishRun(profile, result);
  save();
  showBest();
  renderer.level = levelOf(profile.xp).level;
  const finished = sim;
  setTimeout(() => {
    if (sim === finished) hub.showResult(result, payout);
  }, 700);
}

function handle(e: GameEvent): void {
  renderer.onEvent(e);
  sound.play(e);
  if (e.type === 'kill') {
    if (sim.lesson && sim.kills === 1) say('Got one! Save the houses', 3);
    announceGoals();
    if (e.combo >= 3 || e.kind === 'brute') slowFor = 0.07;
    if (isBoss(e.kind)) {
      slowFor = 0.5;
      platform.celebrate();
      sound.tense = false;
    }
  }
  if (e.type === 'blast') slowFor = 0.1;
  if (e.type === 'boss') sound.tense = true;
  if (e.type === 'waveStart') {
    sound.tense = false;
    if (profile.runs === 0 && e.wave === 2) say(`Beat the boss on wave ${BOSS_EVERY}!`, 3.5);
    announceGoals();
  }
  if (e.type === 'waveClear') {
    announceGoals();
    platform.setPlaying(false);
    checkpoint();
    showChoices();
  }
  if (e.type === 'gameOver') {
    sound.tense = false;
    platform.setPlaying(false);
    showGameOver();
  }
}

// Pointer: grab anywhere and drag.
let drag: { id: number; x: number; y: number } | undefined;
const keys = new Set<string>();

stage.addEventListener('pointerdown', (e) => {
  if (drag) return;
  sound.unlock();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  stage.setPointerCapture(e.pointerId);
  stage.classList.add('held');
});
stage.addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag?.id) return;
  const k = REACH / renderer.scale;
  sim.aim((e.clientX - drag.x) * k, (e.clientY - drag.y) * k);
});
const release = (e: PointerEvent) => {
  sound.unlock();
  if (e.pointerId !== drag?.id) return;
  drag = undefined;
  stage.classList.remove('held');
  sim.aim(0, 0);
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);
window.addEventListener('contextmenu', (e) => e.preventDefault());

const DIRECTIONS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
};
function aimByKeys(): void {
  let x = 0;
  let y = 0;
  for (const code of keys) {
    x += DIRECTIONS[code]![0];
    y += DIRECTIONS[code]![1];
  }
  sim.aim(x * 1000, y * 1000);
}
window.addEventListener('keydown', (e) => {
  sound.unlock();
  // Movement goes by where a key sits, so WASD works on any layout. Shortcuts go by the letter printed on it.
  const letter = e.key.toLowerCase();
  if (DIRECTIONS[e.code]) {
    e.preventDefault();
    keys.add(e.code);
    aimByKeys();
  } else if (/^Digit[1-3]$/.test(e.code)) pick(Number(e.code[5]) - 1);
  else if (letter === 'm' && !e.repeat) toggleMute();
  else if (!$('help').hidden) {
    if (letter === 'p') $('help').hidden = true;
  } else if (e.code === 'Space' && screen === 'run' && !hub.open) {
    e.preventDefault();
    sim.storm();
  } else if ((e.code === 'Space' || letter === 'r') && (hub.open || screen === 'home')) {
    if (e.target instanceof HTMLButtonElement && e.code === 'Space') return;
    e.preventDefault();
    again();
  } else if (letter === 'p' && !e.repeat) {
    if (hub.open && screen === 'home') goHome();
    else if (hub.open && sim.phase !== 'over') again();
    else pause();
  }
});
window.addEventListener('keyup', (e) => {
  if (keys.delete(e.code)) aimByKeys();
});
window.addEventListener('blur', () => {
  keys.clear();
  drag = undefined;
  stage.classList.remove('held');
  sim.aim(0, 0);
});

function setMuted(muted: boolean): void {
  sound.setMuted(muted);
  $('mute').setAttribute('aria-pressed', String(muted));
  store.set(MUTE_KEY, muted ? '1' : '');
}
function toggleMute(): void {
  setMuted(!sound.muted);
}
$('mute').addEventListener('click', () => {
  sound.unlock();
  toggleMute();
  $('mute').blur();
});
$('play').addEventListener('click', () => {
  sound.unlock();
  start();
});
$('home-daily').addEventListener('click', () => {
  sound.unlock();
  start(today());
});
for (const door of document.querySelectorAll<HTMLButtonElement>('[data-open]')) {
  door.addEventListener('click', () => {
    sound.unlock();
    hub.browse(door.dataset.open as Tab);
  });
}
$('storm').addEventListener('click', () => {
  sim.storm();
  $('storm').blur();
});

let eraseArmed = false;
function drawSettings(): void {
  $('set-sound').textContent = `Sound: ${sound.muted ? 'off' : 'on'}`;
  $('set-sound').setAttribute('aria-checked', String(!sound.muted));
  $('set-music').textContent = `Music: ${sound.musicOn ? 'on' : 'off'}`;
  $('set-music').setAttribute('aria-checked', String(sound.musicOn));
  const where = platform.savedIn();
  const lost = platform.saveProblem();
  const local = platform.cloudProblem();
  $('saved').textContent = lost
    ? `Progress cannot be saved here (${lost}).`
    : local
    ? `Progress is saved in this browser only (${local}).`
    : where === 'account'
    ? `Progress is saved to your CrazyGames account, ${platform.playerName()}.`
    : where === 'guest'
      ? 'Progress is saved on this device. Log in to CrazyGames to keep it everywhere.'
      : 'Progress is saved in this browser.';
  $('set-sign-in').hidden = where !== 'guest';
  $('set-reset').textContent = eraseArmed ? 'Tap again to erase everything' : 'Erase progress';
}
$('help-open').addEventListener('click', () => {
  sound.unlock();
  eraseArmed = false;
  drawSettings();
  $('help').hidden = false;
});
$('help-close').addEventListener('click', () => ($('help').hidden = true));
$('set-sound').addEventListener('click', () => {
  toggleMute();
  drawSettings();
});
$('set-music').addEventListener('click', () => {
  sound.setMusic(!sound.musicOn);
  store.set(NO_MUSIC_KEY, sound.musicOn ? '' : '1');
  drawSettings();
});
$('set-sign-in').addEventListener('click', () => platform.signIn());
$('set-reset').addEventListener('click', () => {
  if (eraseArmed) {
    Object.assign(profile, newProfile());
    save();
    goHome();
  }
  eraseArmed = !eraseArmed;
  drawSettings();
});
document.addEventListener('visibilitychange', () => {
  sound.sleep(document.hidden);
  if (document.hidden) {
    pause();
    checkpoint();
  }
});
window.addEventListener('pagehide', checkpoint);
$('menu').addEventListener('click', () => {
  sound.unlock();
  $('menu').blur();
  pause();
});
$('reroll').addEventListener('click', () => {
  if (sim.reroll()) showChoices();
});
window.addEventListener('resize', () => renderer.resize());

const homeCard = document.querySelector<HTMLElement>('#home .me')!;
for (const slot of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  slot.innerHTML = iconSvg(slot.dataset.icon as IconId);
}

/** One dot for each wave up to the next boss, who gets a crown. */
const track = Array.from({ length: BOSS_EVERY }, (_, i) => {
  const dot = document.createElement('i');
  if (i === BOSS_EVERY - 1) dot.innerHTML = iconSvg('crown');
  return dot;
});
$('track').append(...track);

// Fixed steps keep the physics identical on 60 Hz and 165 Hz screens.
let last = performance.now();
let owed = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  // Long gaps, such as a hidden tab, are skipped rather than caught up.
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  slowFor = Math.max(0, slowFor - real);
  const dt = slowFor > 0 ? real * 0.15 : real;
  if (!paused) owed += dt;
  while (owed >= STEP) {
    owed -= STEP;
    if (screen === 'home') {
      if (sim.phase === 'over') reset(newRun());
      if (!drag && keys.size === 0) autopilot(sim);
      sim.step();
      for (const e of sim.takeEvents()) if (e.type !== 'waveStart') renderer.onEvent(e);
      continue;
    }
    sim.step();
    for (const e of sim.takeEvents()) handle(e);
  }
  renderer.draw(sim, paused ? 0 : dt);
  hub.animate();
  if (screen === 'home' && !hub.open) drawCard(homeCard, profile.xp, playerName());
  $('score').textContent = sim.score.toLocaleString('en');
  $('wave-text').textContent = sim.daily === undefined ? `Wave ${sim.wave}` : `Daily, wave ${sim.wave}`;
  track.forEach((dot, i) => {
    const at = (sim.wave - 1) % BOSS_EVERY;
    dot.className = i < at ? 'past' : i === at ? 'here' : '';
  });
  $('storm-fill').style.height = `${Math.round(sim.charge * 100)}%`;
  $<HTMLButtonElement>('storm').disabled = sim.charge < 1;
  coach(real);
}

if (store.get(MUTE_KEY)) setMuted(true);
if (store.get(NO_MUSIC_KEY)) sound.setMusic(false);
// A first visit goes straight into the lesson, where nothing bites until the first squash.
const firstVisit = profile.runs === 0 && profile.xp === 0;
if (!firstVisit) goHome();
platform.loaded();
platform.reportCompletion(completion(profile));
if (firstVisit) {
  renderer.stand = STANDS[profile.stand].colors;
  start();
}
requestAnimationFrame(frame);

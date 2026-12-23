import { Sound } from './audio';
import { STEP } from './config';
import { Renderer } from './render';
import { Sim, type GameEvent } from './sim';
import { UPGRADES } from './upgrades';

const BEST_KEY = 'shakedown.best';
const MUTE_KEY = 'shakedown.muted';
/** Dragging moves the globe a little further than the pointer, so small wrists work too. */
const REACH = 1.25;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $<HTMLCanvasElement>('stage');
const renderer = new Renderer(stage);
const sound = new Sound();

/** Storage can be missing or blocked inside an iframe, and the game must still run. */
const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Not saved this time.
    }
  },
};

const newSeed = () => Math.floor(Math.random() * 2 ** 32);
let sim = new Sim(newSeed());
let best = Number(store.get(BEST_KEY)) || 0;
let slowFor = 0;
let everKilled = best > 0;

function showBest(): void {
  $('best').textContent = best > 0 ? `Best ${best.toLocaleString('en')}` : '';
}

function restart(): void {
  sim = new Sim(newSeed());
  renderer.clear();
  drag = undefined;
  keys.clear();
  $('over').hidden = true;
  $('choose').hidden = true;
}

function showChoices(): void {
  const wave = sim.wave;
  $('choose-title').textContent = `Wave ${wave} cleared`;
  const cards = sim.choices.map((id, i) => {
    const u = UPGRADES[id];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'card';
    card.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${u.icon}"/></svg><b></b><span></span>`;
    card.querySelector('b')!.textContent = u.name;
    card.querySelector('span')!.textContent = u.text;
    card.addEventListener('click', () => pick(i));
    return card;
  });
  $('cards').replaceChildren(...cards);
  // A short beat first, so a shake in progress is not cut off or turned into a pick.
  setTimeout(() => {
    if (sim.phase === 'choosing' && sim.wave === wave) $('choose').hidden = false;
  }, 550);
}

function pick(index: number): void {
  if ($('choose').hidden) return;
  if (sim.choose(index)) $('choose').hidden = true;
}

function showGameOver(): void {
  const record = sim.score > best;
  if (record) {
    best = sim.score;
    store.set(BEST_KEY, String(best));
    showBest();
  }
  $('final').textContent = sim.score.toLocaleString('en');
  $('final-best').textContent = record ? 'New best score!' : `Best ${best.toLocaleString('en')}`;
  $('final-stats').textContent = `Wave ${sim.wave}, ${sim.kills} squashed, best combo ×${sim.bestCombo}`;
  const finished = sim;
  setTimeout(() => {
    if (sim === finished) $('over').hidden = false;
  }, 700);
}

function handle(e: GameEvent): void {
  renderer.onEvent(e);
  sound.play(e);
  if (e.type === 'kill') {
    everKilled = true;
    if (e.combo >= 3 || e.kind === 'brute') slowFor = 0.07;
  }
  if (e.type === 'blast') slowFor = 0.1;
  if (e.type === 'waveClear') showChoices();
  if (e.type === 'gameOver') showGameOver();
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
  if (DIRECTIONS[e.code]) {
    e.preventDefault();
    keys.add(e.code);
    aimByKeys();
  } else if (/^Digit[1-3]$/.test(e.code)) pick(Number(e.code[5]) - 1);
  else if (e.code === 'KeyM' && !e.repeat) toggleMute();
  else if ((e.code === 'Space' || e.code === 'KeyR') && !$('over').hidden) {
    e.preventDefault();
    restart();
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
$('again').addEventListener('click', restart);
window.addEventListener('resize', () => renderer.resize());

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
  owed += dt;
  while (owed >= STEP) {
    owed -= STEP;
    sim.step();
    for (const e of sim.takeEvents()) handle(e);
  }
  renderer.draw(sim, dt);
  $('score').textContent = sim.score.toLocaleString('en');
  $('wave').textContent = `Wave ${sim.wave}`;
  $('hint').style.opacity = everKilled ? '0' : '1';
}

if (store.get(MUTE_KEY)) setMuted(true);
showBest();
requestAnimationFrame(frame);

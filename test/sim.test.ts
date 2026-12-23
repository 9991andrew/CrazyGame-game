import { describe, expect, it } from 'vitest';
import { HOUSE_HP, MAX_OFFSET, STEP } from '../src/config';
import { Sim } from '../src/sim';
import { careful, frantic, idle, play } from './bots';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const run = (seed: number, bot = careful, seconds = 900) => {
  const sim = new Sim(seed);
  play(sim, bot, seconds);
  return sim;
};
const steps = (sim: Sim, seconds: number) => {
  for (let i = 0; i < seconds / STEP; i++) sim.step();
};

describe('physics', () => {
  it('keeps every monster inside the globe under constant shaking', () => {
    const sim = new Sim(1);
    for (const kind of ['grub', 'bat', 'limpet', 'brute'] as const) sim.spawn(kind, { x: 0, y: -50 });
    for (let t = 0; t < 8 && sim.phase === 'playing'; t += STEP) {
      frantic(sim, t);
      sim.step();
      for (const m of sim.monsters) {
        expect(Number.isFinite(m.x + m.y + m.vx + m.vy)).toBe(true);
        expect(Math.hypot(m.x, m.y)).toBeLessThan(300);
      }
    }
  });

  it('limits how far the globe can be pulled', () => {
    const sim = new Sim(1);
    sim.aim(900, 900);
    expect(Math.hypot(sim.target.x, sim.target.y)).toBeCloseTo(MAX_OFFSET);
  });

  it('squashes a monster with a few full swings but not with a slow push', () => {
    const jerked = new Sim(1);
    jerked.spawn('grub', { x: 0, y: -100 });
    for (const x of [110, -110, 110, -110, 110, -110, 110, -110]) {
      jerked.aim(x, 0);
      steps(jerked, 0.2);
    }
    expect(jerked.kills).toBeGreaterThan(0);

    const pushed = new Sim(1);
    pushed.spawn('grub', { x: 0, y: -100 });
    for (let i = 0; i < 240; i++) {
      pushed.aim((110 * i) / 240, 0);
      pushed.step();
    }
    expect(pushed.kills).toBe(0);
  });
});

describe('rules', () => {
  it('replays a seed exactly', () => {
    const a = run(7);
    const b = run(7);
    expect([a.score, a.wave, a.time]).toEqual([b.score, b.wave, b.time]);
  });

  it('offers three different upgrades after a wave and starts the next on a pick', () => {
    const sim = new Sim(3);
    for (let t = 0; sim.phase === 'playing' && t < 120; t += STEP) {
      careful(sim, t);
      sim.step();
    }
    expect(sim.phase).toBe('choosing');
    expect(new Set(sim.choices).size).toBe(3);
    expect(sim.choose(5)).toBe(false);
    expect(sim.choose(1)).toBe(true);
    expect(sim.phase).toBe('playing');
    expect(sim.wave).toBe(2);
  });

  it('hurts nearby houses when a bomb goes off', () => {
    const sim = new Sim(1);
    sim.spawn('bomb', { x: 45, y: 20 });
    sim.monsters.at(-1)!.vy = 1600;
    steps(sim, 0.3);
    expect(sim.houses.some((h) => h.hp < HOUSE_HP)).toBe(true);
  });
});

describe('balance', () => {
  it('ends the game if the player does nothing, but not at once', () => {
    for (const seed of SEEDS) {
      const sim = run(seed, idle);
      expect(sim.phase).toBe('over');
      expect(sim.time).toBeGreaterThan(20);
    }
  });

  it('beats mindless shaking with careful shaking', () => {
    for (const seed of SEEDS) {
      const wild = run(seed, frantic);
      expect(wild.phase).toBe('over');
      expect(run(seed, careful).score).toBeGreaterThan(wild.score * 5);
    }
  });

  it('always ends in the end, so runs stay short', () => {
    for (const seed of SEEDS) expect(run(seed).phase).toBe('over');
  });
});

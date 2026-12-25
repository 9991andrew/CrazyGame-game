import { describe, expect, it } from 'vitest';
import { STEP } from '../src/config';
import {
  activeGoals, BOOK, buyPerk, completion, buyWorld, dailyGlobe, dailyReward, finishRun, levelOf, levelPay, loadProfile, newest, newProfile, rankAt,
  startCharge, useStand, withRun, xpNeeded, type RunResult,
} from '../src/meta';
import { Sim } from '../src/sim';
import { WORLD_IDS } from '../src/worlds';
import { careful, idle, play } from './bots';

const result = (over: Partial<RunResult> = {}): RunResult => ({
  world: 'village', score: 100, wave: 3, kills: 8, bestCombo: 2, byKind: {}, flawless: 0, calmWave: 1, ...over,
});

describe('saving', () => {
  it('uses the newest copy, and starts fresh with none', () => {
    const copy = (flakes: number, savedAt: number) => JSON.stringify({ ...newProfile(), flakes, savedAt });
    expect(newest([copy(1, 100), copy(2, 200)]).flakes).toBe(2);
    expect(newest([copy(1, 300), copy(2, 200)]).flakes).toBe(1);
    expect(newest([copy(1, 0), copy(2, 0)]).flakes).toBe(1);
    expect(newest([])).toEqual(newProfile());
  });

  it('banks a run in progress without touching the live profile', () => {
    const p = newProfile();
    const banked = withRun(p, result({ kills: 12 }));
    expect(p).toEqual(newProfile());
    expect(banked.runs).toBe(1);
    expect(banked.xp).toBeGreaterThan(0);
  });
});

describe('completion', () => {
  it('rises from the first globe to 100 when everything is found', () => {
    const p = newProfile();
    expect(completion(p)).toBe(5);
    p.owned = [...WORLD_IDS];
    for (const id of BOOK) p.book[id] = 1;
    expect(completion(p)).toBe(66);
    p.xp = 1e6;
    expect(completion(p)).toBe(100);
  });
});

describe('character level', () => {
  it('climbs with experience and pays once for each new level', () => {
    const p = newProfile();
    p.xp = xpNeeded(1) - 1;
    const pay = finishRun(p, result({ kills: 5, wave: 1 }));
    expect(pay.xp).toBe(10);
    expect(levelOf(p.xp)).toEqual({ level: 2, into: 9, need: xpNeeded(2) });
    expect(pay.levels).toBe(levelPay(2));
    expect(finishRun(p, result({ kills: 1, wave: 1 })).levels).toBe(0);
    expect(rankAt(2).title).toBe('Globe Guard');
  });

  it('survives saving, and older saves get credit for past monsters', () => {
    const p = newProfile();
    p.xp = 777;
    expect(loadProfile(JSON.stringify(p)).xp).toBe(777);
    const { xp: _, ...old } = { ...p, book: { grub: 50 } };
    expect(loadProfile(JSON.stringify(old)).xp).toBe(100);
  });

  it('starts runs with some storm ready, never a full one', () => {
    expect(startCharge(1)).toBe(0);
    expect(startCharge(99)).toBeLessThan(0.5);
    expect(new Sim(1, { charge: 0.3 }).charge).toBe(0.3);
  });
});

describe('goals', () => {
  it('pays a finished goal once and brings in a new one', () => {
    const p = newProfile();
    const before = activeGoals(p).map((g) => g.text);
    const pay = finishRun(p, result({ kills: 12 }));
    expect(pay.goals.filter((g) => g.done).map((g) => g.text)).toEqual(['Squash 10 monsters in one run']);
    expect(p.flakes).toBe(pay.total);
    expect(pay.total).toBe(pay.run + 20);
    const after = activeGoals(p).map((g) => g.text);
    expect(after).toHaveLength(3);
    expect(after).not.toContain(before[0]);
  });

  it('adds up totals over runs but not single-run goals', () => {
    const p = newProfile();
    p.goals = [{ id: 'total', level: 0, progress: 0 }, { id: 'squash', level: 0, progress: 0 }, ...p.goals.slice(6)];
    finishRun(p, result({ kills: 8 }));
    finishRun(p, result({ kills: 8 }));
    expect(activeGoals(p).slice(0, 2).map((g) => g.now)).toEqual([16, 0]);
  });
});

describe('daily globe', () => {
  it('is the same for everyone on a day and rotates through the worlds', () => {
    expect(dailyGlobe(20000)).toEqual(dailyGlobe(20000));
    expect(new Set(WORLD_IDS.map((_, d) => dailyGlobe(20000 + d).world)).size).toBe(WORLD_IDS.length);
    const a = new Sim(dailyGlobe(20000).seed, { world: dailyGlobe(20000).world, daily: 20000 });
    const b = new Sim(dailyGlobe(20000).seed, { world: dailyGlobe(20000).world, daily: 20000 });
    play(a, careful, 60);
    play(b, careful, 60);
    expect(a.score).toBe(b.score);
  });

  it('pays once a day, grows the streak, and starts over after a missed day', () => {
    const p = newProfile();
    const day = (d: number, wave = 3) => finishRun(p, result({ daily: d, wave })).daily;
    expect(day(100, 1)).toBe(0);
    expect(day(100)).toBe(dailyReward(1));
    expect(day(100)).toBe(0);
    expect(day(101)).toBe(dailyReward(2));
    expect(p.daily.streak).toBe(2);
    expect(day(103)).toBe(dailyReward(1));
    expect(p.daily.streak).toBe(1);
    expect(p.best.village).toBeUndefined();
  });
});

describe('spending and saving', () => {
  it('never spends more than the player has', () => {
    const p = newProfile();
    expect(buyPerk(p, 'bricks') || buyWorld(p, 'moon')).toBe(false);
    p.flakes = 130;
    expect(buyWorld(p, 'moon')).toBe(true);
    expect(buyWorld(p, 'moon')).toBe(false);
    expect(p.flakes).toBe(10);
  });

  it('survives a round trip and ignores damaged saves', () => {
    const p = newProfile();
    p.flakes = 500;
    buyWorld(p, 'reef');
    buyPerk(p, 'hands');
    finishRun(p, result({ daily: 5 }));
    expect(loadProfile(JSON.stringify(p))).toEqual(p);
    for (const bad of [null, '', '{', '7', '{"flakes":"lots","goals":[null,{"id":"x"}],"owned":["mars"],"world":"mars"}']) {
      expect(loadProfile(bad)).toEqual(newProfile());
    }
  });
});

describe('collecting', () => {
  it('pays for each new star in the monster book once', () => {
    const p = newProfile();
    expect(finishRun(p, result({ byKind: { grub: 9 } })).stars).toBe(0);
    expect(finishRun(p, result({ byKind: { grub: 1, king: 1 } })).stars).toBe(30);
    expect(finishRun(p, result({ byKind: { grub: 1 } })).stars).toBe(0);
    expect(p.book).toEqual({ grub: 11, king: 1 });
  });

  it('charges for a stand once and lets it be swapped freely', () => {
    const p = newProfile();
    expect(useStand(p, 'pine')).toBe(false);
    p.flakes = 100;
    expect(useStand(p, 'pine') && useStand(p, 'cherry') && useStand(p, 'pine')).toBe(true);
    expect([p.flakes, p.stand]).toEqual([20, 'pine']);
    expect(loadProfile(JSON.stringify(p))).toEqual(p);
  });
});

describe('runs with extras', () => {
  it('ends an idle run in every world, golden monsters included', () => {
    for (const world of WORLD_IDS) {
      const sim = new Sim(5, { world });
      play(sim, idle, 200);
      expect(sim.phase).toBe('over');
      expect(new Sim(5, { world }).worldId).toBe(world);
    }
  });

  it('lets a golden monster escape without holding up the wave', () => {
    const sim = new Sim(1);
    const gold = sim.spawn('gold');
    for (let t = 0; t < 10; t += STEP) sim.step();
    expect(sim.monsters).not.toContain(gold);
    expect(sim.byKind.gold).toBeUndefined();
  });

  it('gives a head start and limited swaps', () => {
    const sim = new Sim(1, { perks: { gift: 1, reroll: 1, bricks: 2 } });
    expect(sim.upgrades.size).toBe(1);
    expect(sim.houses[0]!.hp).toBeCloseTo(120);
    expect(sim.reroll()).toBe(false);
    for (let t = 0; sim.phase === 'playing' && t < 120; t += STEP) {
      careful(sim, t);
      sim.step();
    }
    expect(sim.reroll()).toBe(true);
    expect(sim.choices).toHaveLength(3);
    expect(sim.reroll()).toBe(false);
  });
});

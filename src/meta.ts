import { KINDS, type MonsterKind } from './config';
import type { IconId } from './icons';
import { WORLDS, WORLD_IDS, type WorldId } from './worlds';

/** Everything that outlives a run. Pure data and functions, so storage can change later. */

export type PerkId = 'bricks' | 'hands' | 'calm' | 'luck' | 'reroll' | 'gift';

export interface Perk {
  name: string;
  icon: IconId;
  /** What a level gives, in words. */
  effect: (level: number) => string;
  costs: number[];
}

export const PERKS: Record<PerkId, Perk> = {
  bricks: { name: 'Better bricks', icon: 'house', effect: (n) => `+${n * 10}% house health`, costs: [25, 60, 120, 220, 350] },
  hands: { name: 'Strong hands', icon: 'fist', effect: (n) => `+${n * 6}% slam power`, costs: [30, 70, 140, 250, 400] },
  calm: { name: 'Steady grip', icon: 'balance', effect: (n) => `${n * 6}% less strain`, costs: [30, 70, 140, 250, 400] },
  luck: { name: 'Golden bait', icon: 'coin', effect: (n) => `+${n * 50}% golden visits`, costs: [50, 150, 300] },
  reroll: { name: 'Second look', icon: 'swap', effect: (n) => `${n} power-up ${n === 1 ? 'swap' : 'swaps'} a run`, costs: [60, 180, 360] },
  gift: { name: 'Head start', icon: 'gift', effect: () => 'Start with a power-up', costs: [250] },
};
export const PERK_IDS = Object.keys(PERKS) as PerkId[];

/** Flurry the snowman, the player's character. Each step up brings a title and something to wear. */
export const RANKS = [
  { level: 1, title: 'Snow Rookie', wear: '' },
  { level: 2, title: 'Globe Guard', wear: 'a red scarf' },
  { level: 4, title: 'Monster Masher', wear: 'a woolly hat' },
  { level: 7, title: 'Storm Caller', wear: 'a storm broom' },
  { level: 10, title: 'Village Hero', wear: 'a top hat' },
  { level: 15, title: 'Snow Captain', wear: 'a hero cape' },
  { level: 20, title: 'Globe Legend', wear: 'a golden crown' },
];
export const rankAt = (level: number) => RANKS.filter((r) => r.level <= level).at(-1)!;

/** Experience needed to go from this level to the next. */
export const xpNeeded = (level: number): number => 20 + 20 * level;

export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let into = xp;
  while (into >= xpNeeded(level)) {
    into -= xpNeeded(level);
    level += 1;
  }
  return { level, into, need: xpNeeded(level) };
}

/** How much of the game has been seen, 0 to 100: globes, monsters and hero ranks count a third each. */
export function completion(p: Profile): number {
  const globes = p.owned.length / WORLD_IDS.length;
  const monsters = BOOK.filter((id) => (p.book[id] ?? 0) > 0).length / BOOK.length;
  const hero = (levelOf(p.xp).level - 1) / (RANKS.at(-1)!.level - 1);
  return Math.floor((100 * (globes + monsters + Math.min(1, hero))) / 3);
}

/** Every level also starts runs with a bit more of the snowstorm ready. */
export const startCharge = (level: number): number => Math.min(0.45, (level - 1) * 0.03);
export const levelPay = (level: number): number => Math.min(120, 15 + 5 * level);
export const runXp = (r: RunResult): number =>
  r.kills * 2 + (r.wave - 1) * 6 + ((r.byKind.king ?? 0) + (r.byKind.queen ?? 0)) * 25;

/** Looks only. The three colours are the wood, its shaded edge and the plate. */
export type StandId = 'cherry' | 'pine' | 'mint' | 'royal' | 'gold';
export const STANDS: Record<StandId, { name: string; cost: number; colors: [string, string, string] }> = {
  cherry: { name: 'Cherry wood', cost: 0, colors: ['#6d2a2c', '#4b1a22', '#e9b64a'] },
  pine: { name: 'Honey pine', cost: 80, colors: ['#d08a3e', '#9c5f22', '#fff1cf'] },
  mint: { name: 'Mint enamel', cost: 200, colors: ['#4fbf9f', '#27856c', '#ffffff'] },
  royal: { name: 'Royal velvet', cost: 500, colors: ['#5a3fc0', '#38228a', '#ffd84d'] },
  gold: { name: 'Solid gold', cost: 2500, colors: ['#ffce3d', '#cf9410', '#fff6d0'] },
};
export const STAND_IDS = Object.keys(STANDS) as StandId[];

/** Squash counts that earn a star in the monster book, and what each star pays. */
export const BOOK_STARS = [10, 60, 250];
export const RARE_STARS = [1, 5, 20];
export const STAR_PAY = [15, 40, 100];
export const BOOK = Object.keys(KINDS) as MonsterKind[];
export const starsAt = (kind: MonsterKind): number[] =>
  kind === 'gold' || kind === 'king' || kind === 'queen' ? RARE_STARS : BOOK_STARS;
export const starsFor = (kind: MonsterKind, count: number): number => starsAt(kind).filter((n) => count >= n).length;

export const WORLD_COSTS = WORLD_IDS.map((id) => [id, WORLDS[id].cost] as const);

/** What a finished run reports. */
export interface RunResult {
  world: WorldId;
  score: number;
  wave: number;
  kills: number;
  bestCombo: number;
  byKind: Partial<Record<MonsterKind, number>>;
  /** Highest wave cleared with all four houses standing. */
  flawless: number;
  /** Highest wave reached before the first quake. */
  calmWave: number;
  /** Day number if this was the daily globe. */
  daily?: number;
}

interface GoalKind {
  name: string;
  icon: IconId;
  text: (n: number) => string;
  target: (level: number) => number;
  /** Totals add up over runs. The rest must be done in a single run. */
  total?: boolean;
  value: (r: RunResult) => number;
}

const GOALS = {
  squash: { name: 'Monster Mash', icon: 'fist', text: (n) => `Squash ${n} monsters in one run`, target: (l) => 10 + 15 * l, value: (r) => r.kills },
  combo: { name: 'Chain Reaction', icon: 'link', text: (n) => `Pull off a ×${n} combo`, target: (l) => 3 + l, value: (r) => r.bestCombo },
  wave: { name: 'Hold the Line', icon: 'flag', text: (n) => `Survive to wave ${n}`, target: (l) => 4 + 2 * l, value: (r) => r.wave },
  flawless: { name: 'Everyone Home Safe', icon: 'heart', text: (n) => `Clear wave ${n} without losing a house`, target: (l) => 3 + 2 * l, value: (r) => r.flawless },
  total: { name: 'Pest Control', icon: 'target', text: (n) => `Squash ${n} monsters`, target: (l) => 60 * (l + 1), total: true, value: (r) => r.kills },
  gold: { name: 'Gold Rush', icon: 'coin', text: (n) => (n === 1 ? 'Catch a Goldie before it digs away' : `Catch ${n} Goldies`), target: (l) => 1 + l, total: true, value: (r) => r.byKind.gold ?? 0 },
  calm: { name: 'Steady Hands', icon: 'balance', text: (n) => `Reach wave ${n} without a quake`, target: (l) => 5 + 2 * l, value: (r) => r.calmWave },
  bats: { name: 'Bat Out of Here', icon: 'bat', text: (n) => `Swat ${n} bats`, target: (l) => 15 * (l + 1), total: true, value: (r) => r.byKind.bat ?? 0 },
  bombs: { name: 'Short Fuse', icon: 'bomb', text: (n) => `Blow up ${n} Fuseheads`, target: (l) => 6 * (l + 1), total: true, value: (r) => r.byKind.bomb ?? 0 },
  bosses: { name: 'Crown Collector', icon: 'crown', text: (n) => (n === 1 ? 'Knock out a boss' : `Knock out ${n} bosses`), target: (l) => 1 + 2 * l, total: true, value: (r) => (r.byKind.king ?? 0) + (r.byKind.queen ?? 0) },
  brutes: { name: 'Heavy Lifting', icon: 'weight', text: (n) => `Squash ${n} Brutes`, target: (l) => 3 * (l + 1), total: true, value: (r) => r.byKind.brute ?? 0 },
} satisfies Record<string, GoalKind>;
export type GoalId = keyof typeof GOALS;
const GOAL_IDS = Object.keys(GOALS) as GoalId[];
const goalKind = (id: GoalId): GoalKind => GOALS[id];

export interface Profile {
  version: 1;
  /** When this was saved, to tell the newest copy. */
  savedAt: number;
  flakes: number;
  /** All experience ever earned. The level follows from it. */
  xp: number;
  runs: number;
  world: WorldId;
  owned: WorldId[];
  best: Partial<Record<WorldId, number>>;
  perks: Partial<Record<PerkId, number>>;
  stand: StandId;
  stands: StandId[];
  /** How many of each monster were ever squashed. */
  book: Partial<Record<MonsterKind, number>>;
  /** The first three are active. A finished goal goes to the back, one level harder. */
  goals: { id: GoalId; level: number; progress: number }[];
  daily: { day: number; best: number; paid: boolean; streak: number };
}

export function newProfile(): Profile {
  return {
    version: 1, savedAt: 0, flakes: 0, xp: 0, runs: 0, world: 'village', owned: ['village'], best: {}, perks: {},
    stand: 'cherry', stands: ['cherry'], book: {},
    goals: GOAL_IDS.map((id) => ({ id, level: 0, progress: 0 })),
    daily: { day: 0, best: 0, paid: false, streak: 0 },
  };
}

const whole = (v: unknown, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;

/** Reads a saved profile, keeping whatever is valid and filling in the rest. */
export function loadProfile(text: string | null): Profile {
  const p = newProfile();
  let raw: Partial<Profile> | null = null;
  try {
    raw = JSON.parse(text ?? 'null') as Partial<Profile> | null;
  } catch {
    return p;
  }
  if (!raw || typeof raw !== 'object') return p;
  p.savedAt = whole(raw.savedAt, Number.MAX_SAFE_INTEGER);
  p.flakes = whole(raw.flakes);
  p.runs = whole(raw.runs);
  if (Array.isArray(raw.owned)) p.owned = WORLD_IDS.filter((id) => id === 'village' || raw.owned!.includes(id));
  if (raw.world && p.owned.includes(raw.world)) p.world = raw.world;
  for (const id of WORLD_IDS) if (whole(raw.best?.[id])) p.best[id] = whole(raw.best?.[id]);
  for (const id of PERK_IDS) if (whole(raw.perks?.[id])) p.perks[id] = whole(raw.perks?.[id], PERKS[id].costs.length);
  if (Array.isArray(raw.stands)) p.stands = STAND_IDS.filter((id) => id === 'cherry' || raw.stands!.includes(id));
  if (raw.stand && p.stands.includes(raw.stand)) p.stand = raw.stand;
  for (const id of BOOK) if (whole(raw.book?.[id])) p.book[id] = whole(raw.book?.[id]);
  // Saves from before levels existed get credit for the monsters already in the book.
  p.xp = raw.xp === undefined ? BOOK.reduce((sum, id) => sum + 2 * (p.book[id] ?? 0), 0) : whole(raw.xp, 1e7);
  if (Array.isArray(raw.goals)) {
    const seen = new Set<GoalId>();
    const kept: Profile['goals'] = [];
    for (const g of raw.goals) {
      if (!g || !GOAL_IDS.includes(g.id) || seen.has(g.id)) continue;
      seen.add(g.id);
      kept.push({ id: g.id, level: whole(g.level, 999), progress: whole(g.progress) });
    }
    p.goals = [...kept, ...p.goals.filter((g) => !seen.has(g.id))];
  }
  const d = raw.daily;
  if (d && typeof d === 'object') p.daily = { day: whole(d.day), best: whole(d.best), paid: d.paid === true, streak: whole(d.streak) };
  return p;
}

/** The most recently saved of several copies. The first one wins a tie. */
export const newest = (copies: string[]): Profile =>
  copies.map(loadProfile).reduce((best, p) => (p.savedAt > best.savedAt ? p : best), loadProfile(copies[0] ?? null));

/** The profile as it would be if this run ended now. The original is left alone. */
export function withRun(p: Profile, r: RunResult): Profile {
  const copy = loadProfile(JSON.stringify(p));
  finishRun(copy, r);
  return copy;
}

export interface GoalView { name: string; icon: IconId; text: string; now: number; target: number; reward: number; done: boolean }

/** The three active goals, counting a run that is still going or has just ended. */
export function activeGoals(p: Profile, run?: RunResult): GoalView[] {
  return p.goals.slice(0, 3).map((g) => {
    const kind = goalKind(g.id);
    const target = kind.target(g.level);
    const value = run ? kind.value(run) : 0;
    const now = Math.min(target, kind.total ? g.progress + value : value);
    const name = g.level > 0 ? `${kind.name} ${g.level + 1}` : kind.name;
    return { name, icon: kind.icon, text: kind.text(target), now, target, reward: Math.min(100, 20 + 10 * g.level), done: now >= target };
  });
}

export const dayOf = (ms: number): number => Math.floor(ms / 86_400_000);

/** One globe a day, the same for every player, with no permanent upgrades. */
export function dailyGlobe(day: number): { seed: number; world: WorldId } {
  return { seed: Math.imul(day, 2654435761) >>> 0, world: WORLD_IDS[day % WORLD_IDS.length]! };
}

export const DAILY_WAVE = 3;
export const dailyReward = (streak: number): number => 40 + 10 * Math.min(6, Math.max(0, streak - 1));

/** The streak a player would have after finishing today's globe. */
export function streakToday(p: Profile, day: number): number {
  if (p.daily.day === day && p.daily.paid) return p.daily.streak;
  // Yesterday's streak carries on. An unpaid try today keeps the streak it started with.
  if (p.daily.day === day) return p.daily.streak + 1;
  return p.daily.day === day - 1 && p.daily.paid ? p.daily.streak + 1 : 1;
}

export interface Payout {
  run: number;
  goals: GoalView[];
  daily: number;
  /** Paid for new stars in the monster book. */
  stars: number;
  /** Experience from this run, and the totals either side of it. */
  xp: number;
  xpBefore: number;
  /** Paid for new levels. */
  levels: number;
  total: number;
  record: boolean;
}

/** Banks a finished run: snowflakes, goals, bests and the daily globe. */
export function finishRun(p: Profile, r: RunResult): Payout {
  const goals = activeGoals(p, r);
  const run = Math.round((r.kills * 0.5 + (r.wave - 1) * 2 + (r.byKind.gold ?? 0) * 12) * WORLDS[r.world].pay);

  const still: Profile['goals'] = [];
  const finished: Profile['goals'] = [];
  p.goals.slice(0, 3).forEach((g, i) => {
    if (goals[i]!.done) finished.push({ id: g.id, level: g.level + 1, progress: 0 });
    else still.push({ ...g, progress: goalKind(g.id).total ? goals[i]!.now : 0 });
  });
  const waiting = p.goals.slice(3);
  p.goals = [...still, ...waiting, ...finished];

  let daily = 0;
  let record: boolean;
  if (r.daily !== undefined) {
    const streak = streakToday(p, r.daily);
    if (p.daily.day !== r.daily) p.daily = { day: r.daily, best: 0, paid: false, streak: streak - 1 };
    record = r.score > p.daily.best;
    p.daily.best = Math.max(p.daily.best, r.score);
    if (!p.daily.paid && r.wave >= DAILY_WAVE) {
      p.daily.paid = true;
      p.daily.streak = streak;
      daily = dailyReward(streak);
    }
  } else {
    record = r.score > (p.best[r.world] ?? 0);
    if (record) p.best[r.world] = r.score;
  }

  let stars = 0;
  for (const kind of BOOK) {
    const had = p.book[kind] ?? 0;
    const now = had + (r.byKind[kind] ?? 0);
    if (now === had) continue;
    p.book[kind] = now;
    for (let s = starsFor(kind, had); s < starsFor(kind, now); s++) stars += STAR_PAY[s]!;
  }

  const xp = runXp(r);
  const xpBefore = p.xp;
  p.xp += xp;
  let levels = 0;
  for (let l = levelOf(xpBefore).level + 1; l <= levelOf(p.xp).level; l++) levels += levelPay(l);

  const total = run + daily + stars + levels + goals.reduce((sum, g) => sum + (g.done ? g.reward : 0), 0);
  p.flakes += total;
  p.runs += 1;
  return { run, goals, daily, stars, xp, xpBefore, levels, total, record };
}

export function perkCost(p: Profile, id: PerkId): number | undefined {
  return PERKS[id].costs[p.perks[id] ?? 0];
}

export function buyPerk(p: Profile, id: PerkId): boolean {
  const cost = perkCost(p, id);
  if (cost === undefined || cost > p.flakes) return false;
  p.flakes -= cost;
  p.perks[id] = (p.perks[id] ?? 0) + 1;
  return true;
}

export function buyWorld(p: Profile, id: WorldId): boolean {
  if (p.owned.includes(id) || WORLDS[id].cost > p.flakes) return false;
  p.flakes -= WORLDS[id].cost;
  p.owned.push(id);
  return true;
}

/** Buys a stand, or puts one already owned under the globe. */
export function useStand(p: Profile, id: StandId): boolean {
  if (!p.stands.includes(id)) {
    if (STANDS[id].cost > p.flakes) return false;
    p.flakes -= STANDS[id].cost;
    p.stands.push(id);
  }
  p.stand = id;
  return true;
}

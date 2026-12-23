/** World units: the globe has a radius of 300 and is centred on (0, 0), y down. */
export const STEP = 1 / 120;
export const RADIUS = 300;
export const GROUND_Y = 150;
export const GRAVITY = 900;
export const MAX_SPEED = 1700;

/** Loose monsters are flung this much harder than real inertia, so a shake reaches everyone. */
export const FLING = 1.7;

/** How far the globe can be dragged from its base, and the spring that pulls it. */
export const MAX_OFFSET = 110;
export const SPRING = 620;
export const DAMPING = 36;

/** Slower hits than this do nothing, so gentle nudges are always safe. */
export const HURT_SPEED = 520;
export const HOUSE_HURT_SPEED = 850;

export const HOUSE_W = 52;
export const HOUSE_H = 60;
export const HOUSE_X = [-135, -45, 45, 135];
export const HOUSE_HP = 100;

/** Shake strain on the village. At 1 the ground quakes and every house is hurt. */
export const STRAIN_FREE_ACCEL = 16000;
export const STRAIN_GAIN = 1 / 30000;
export const STRAIN_DECAY = 0.3;
export const QUAKE_DAMAGE = 18;

export const COMBO_TIME = 1.6;

export const GOLD_CHANCE = 0.22;
export const GOLD_STAY = 8;

export type MonsterKind = 'grub' | 'bat' | 'limpet' | 'bomb' | 'brute' | 'slime' | 'blob' | 'ghost' | 'king' | 'queen' | 'gold';

export interface KindStats {
  radius: number;
  hp: number;
  speed: number;
  bite: number;
  score: number;
  /** Globe acceleration needed to tear it off its feet. */
  grip: number;
  /** First wave it can appear in. */
  wave: number;
  /** Share of the wave budget it uses. */
  cost: number;
}

export const KINDS: Record<MonsterKind, KindStats> = {
  grub: { radius: 18, hp: 1, speed: 26, bite: 6, score: 10, grip: 5000, wave: 1, cost: 1 },
  bat: { radius: 16, hp: 1, speed: 42, bite: 5, score: 15, grip: 3000, wave: 2, cost: 1.3 },
  limpet: { radius: 19, hp: 2, speed: 18, bite: 11, score: 25, grip: 17000, wave: 3, cost: 2 },
  bomb: { radius: 18, hp: 1, speed: 30, bite: 45, score: 20, grip: 5000, wave: 4, cost: 2 },
  brute: { radius: 31, hp: 5, speed: 15, bite: 20, score: 60, grip: 9000, wave: 5, cost: 4 },
  slime: { radius: 22, hp: 2, speed: 20, bite: 12, score: 30, grip: 6000, wave: 6, cost: 3 },
  ghost: { radius: 17, hp: 1, speed: 34, bite: 9, score: 35, grip: 4000, wave: 7, cost: 2.5 },
  // The rest are never part of the budget. Blobs come out of slimes, and bosses rule every fifth wave.
  blob: { radius: 12, hp: 0.6, speed: 34, bite: 5, score: 10, grip: 4000, wave: 999, cost: 0 },
  king: { radius: 46, hp: 13, speed: 14, bite: 20, score: 400, grip: 11000, wave: 999, cost: 0 },
  queen: { radius: 34, hp: 11, speed: 34, bite: 14, score: 400, grip: 9000, wave: 999, cost: 0 },
  // A golden monster dashes through on its own and digs itself out again.
  gold: { radius: 17, hp: 1, speed: 95, bite: 0, score: 100, grip: 5000, wave: 999, cost: 0 },
};

export const isBoss = (kind: MonsterKind): boolean => kind === 'king' || kind === 'queen';
export const isFlyer = (kind: MonsterKind): boolean => kind === 'bat' || kind === 'ghost' || kind === 'queen';

export const BOSS_EVERY = 5;
/** Extra boss health for each boss already faced. */
export const BOSS_GROWTH = 9;
export const MINION_TIME = 5;

/** The snowstorm fills up by squashing monsters, then hits everything at once. */
export const STORM_PER_KILL = 0.08;
export const STORM_DAMAGE = 2;

export const NAMES: Record<MonsterKind, { name: string; tip: string }> = {
  grub: { name: 'Grub', tip: 'Slow, hungry and easy to throw.' },
  bat: { name: 'Bat', tip: 'Flies over the trees and bites roofs.' },
  limpet: { name: 'Limpet', tip: 'Holds on tight. Shake hard to loosen it.' },
  bomb: { name: 'Fusehead', tip: 'Explodes when squashed. Keep it off the houses.' },
  brute: { name: 'Brute', tip: 'Heavy. A fine bowling ball.' },
  slime: { name: 'Slime', tip: 'Splits into two blobs.' },
  blob: { name: 'Blob', tip: 'Half a slime, twice the hurry.' },
  ghost: { name: 'Ghost', tip: 'Only solid some of the time. Wait for it.' },
  king: { name: 'Grub King', tip: 'Boss. Calls grubs to his side.' },
  queen: { name: 'Bat Queen', tip: 'Boss. Drops Fuseheads on the village.' },
  gold: { name: 'Goldie', tip: 'Rare, rich and quick to dig away.' },
};

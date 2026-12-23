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

export type MonsterKind = 'grub' | 'bat' | 'limpet' | 'bomb' | 'brute' | 'gold';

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
  // Never part of the budget: it dashes through on its own and digs itself out again.
  gold: { radius: 17, hp: 1, speed: 95, bite: 0, score: 100, grip: 5000, wave: 999, cost: 0 },
};

import type { MonsterKind } from './config';

export type WorldId = 'village' | 'moon' | 'reef' | 'hollow' | 'candy' | 'ember';

export interface World {
  name: string;
  text: string;
  /** Snowflakes to unlock. */
  cost: number;
  gravity: number;
  /** Speed lost to the air or water, per second. */
  drag: number;
  /** Below 1, softer slams already hurt. */
  toughness: number;
  pace: number;
  /** Extra springiness of the glass. */
  bounce: number;
  /** A monster this world has more of, and how often it takes a place in the wave. */
  favourite?: { kind: MonsterKind; share: number };
  /** Multiplies the snowflakes earned. */
  pay: number;
  look: {
    wall: string;
    sprig: string;
    sky: [string, string, string];
    hill: string;
    decor: string;
    ground: string;
    shade: string;
    flake: string;
    orb: string;
  };
}

export const WORLDS: Record<WorldId, World> = {
  village: {
    name: 'Winter Village', text: 'Where it all began.', cost: 0,
    gravity: 1, drag: 0, toughness: 1, pace: 1, bounce: 0, pay: 1,
    look: {
      wall: '#8c2a4a', sprig: '#9b3557', sky: ['#12506b', '#3f9fae', '#bfe6dc'], hill: '#7cc3c6',
      decor: '#2d7f86', ground: '#f4fbff', shade: '#cfe6f0', flake: '#ffffff', orb: '#f7f0cf',
    },
  },
  moon: {
    name: 'Moon Base', text: 'Hardly any gravity. Monsters hang in the air for long combos.', cost: 120,
    gravity: 0.22, drag: 0, toughness: 1, pace: 1.1, bounce: 0, pay: 1.2,
    look: {
      wall: '#c2532f', sprig: '#d0633c', sky: ['#17132e', '#37306a', '#7a6bb0'], hill: '#5d5290',
      decor: '#a59bd0', ground: '#d9d3e6', shade: '#b3abc9', flake: '#fff3c4', orb: '#5fb7e8',
    },
  },
  reef: {
    name: 'Sunken Reef', text: 'Thick water slows every throw, but monsters are softer.', cost: 450,
    gravity: 0.5, drag: 1.1, toughness: 0.74, pace: 0.9, bounce: 0, pay: 1.4,
    look: {
      wall: '#24509c', sprig: '#2f5eae', sky: ['#0a3f73', '#1382a8', '#6fd6c8'], hill: '#2a9fae',
      decor: '#ef6f7f', ground: '#f6dfa6', shade: '#dcbb78', flake: '#d8fbff', orb: '#a8f0e6',
    },
  },
  hollow: {
    name: 'Haunted Hollow', text: 'Swarms of bats and faster monsters.', cost: 1000,
    gravity: 1, drag: 0, toughness: 1, pace: 1.3, bounce: 0, favourite: { kind: 'bat', share: 0.35 }, pay: 1.9,
    look: {
      wall: '#2f5a4c', sprig: '#3a6a5a', sky: ['#2a1238', '#7a2a5c', '#f08a4a'], hill: '#5c2350',
      decor: '#2a1230', ground: '#8f7a9c', shade: '#6d5a7c', flake: '#ffc06a', orb: '#ffd98a',
    },
  },
  candy: {
    name: 'Candy Town', text: 'Jelly glass. Everything bounces, and bounces, and bounces.', cost: 1800,
    gravity: 0.8, drag: 0, toughness: 1.05, pace: 1.15, bounce: 0.36, favourite: { kind: 'slime', share: 0.2 }, pay: 2.3,
    look: {
      wall: '#2a8f8a', sprig: '#38a19b', sky: ['#c43d86', '#f07fae', '#ffd9c2'], hill: '#f7a3c0',
      decor: '#ffffff', ground: '#fff0d9', shade: '#f5cfa8', flake: '#fff27a', orb: '#ffe45c',
    },
  },
  ember: {
    name: 'Ember Peak', text: 'Heavy air and a lot of Fuseheads. Not for beginners.', cost: 3000,
    gravity: 1.7, drag: 0, toughness: 0.95, pace: 1.35, bounce: 0, favourite: { kind: 'bomb', share: 0.25 }, pay: 3,
    look: {
      wall: '#40405c', sprig: '#4d4d6c', sky: ['#2b0f14', '#8f2418', '#ff8a2f'], hill: '#5a1a18',
      decor: '#2e1418', ground: '#6b4a48', shade: '#4d3132', flake: '#ffb03a', orb: '#ff5b2e',
    },
  },
};

export const WORLD_IDS = Object.keys(WORLDS) as WorldId[];

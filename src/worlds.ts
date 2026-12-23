export type WorldId = 'village' | 'moon' | 'reef' | 'hollow';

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
  batShare: number;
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
    gravity: 1, drag: 0, toughness: 1, pace: 1, batShare: 0, pay: 1,
    look: {
      wall: '#8c2a4a', sprig: '#9b3557', sky: ['#12506b', '#3f9fae', '#bfe6dc'], hill: '#7cc3c6',
      decor: '#2d7f86', ground: '#f4fbff', shade: '#cfe6f0', flake: '#ffffff', orb: '#f7f0cf',
    },
  },
  moon: {
    name: 'Moon Base', text: 'Hardly any gravity. Monsters hang in the air for long combos.', cost: 120,
    gravity: 0.22, drag: 0, toughness: 1, pace: 1.1, batShare: 0, pay: 1.2,
    look: {
      wall: '#c2532f', sprig: '#d0633c', sky: ['#17132e', '#37306a', '#7a6bb0'], hill: '#5d5290',
      decor: '#a59bd0', ground: '#d9d3e6', shade: '#b3abc9', flake: '#fff3c4', orb: '#5fb7e8',
    },
  },
  reef: {
    name: 'Sunken Reef', text: 'Thick water slows every throw, but monsters are softer.', cost: 450,
    gravity: 0.5, drag: 1.1, toughness: 0.74, pace: 0.9, batShare: 0, pay: 1.4,
    look: {
      wall: '#24509c', sprig: '#2f5eae', sky: ['#0a3f73', '#1382a8', '#6fd6c8'], hill: '#2a9fae',
      decor: '#ef6f7f', ground: '#f6dfa6', shade: '#dcbb78', flake: '#d8fbff', orb: '#a8f0e6',
    },
  },
  hollow: {
    name: 'Haunted Hollow', text: 'Swarms of bats and faster monsters.', cost: 1000,
    gravity: 1, drag: 0, toughness: 1, pace: 1.3, batShare: 0.35, pay: 1.9,
    look: {
      wall: '#2f5a4c', sprig: '#3a6a5a', sky: ['#2a1238', '#7a2a5c', '#f08a4a'], hill: '#5c2350',
      decor: '#2a1230', ground: '#8f7a9c', shade: '#6d5a7c', flake: '#ffc06a', orb: '#ffd98a',
    },
  },
};

export const WORLD_IDS = Object.keys(WORLDS) as WorldId[];

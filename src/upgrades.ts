export type UpgradeId =
  | 'glass' | 'roots' | 'spikes' | 'bowling' | 'spark' | 'bouncy'
  | 'gale' | 'carpenter' | 'treacle' | 'padding' | 'combo' | 'ice' | 'rebuild';

export interface Upgrade {
  name: string;
  text: string;
  icon: string;
  max: number;
}

export const UPGRADES: Record<UpgradeId, Upgrade> = {
  glass: { name: 'Thick glass', text: 'All slams hurt monsters 40% more.', icon: 'M12 3a9 9 0 1 0 .01 0M7 10a5 5 0 0 1 4-4', max: 3 },
  roots: { name: 'Deep foundations', text: 'Shaking strains the village 25% less.', icon: 'M4 11 12 4l8 7M6 10v5h12v-5M8 15v6M12 15v6M16 15v6', max: 3 },
  spikes: { name: 'Icicle dome', text: 'Slams into the top of the globe hurt twice as much.', icon: 'M3 5h18M5 5l2 9 2-9M10 5l2 14 2-14M15 5l2 9 2-9', max: 2 },
  bowling: { name: 'Bowling night', text: 'Monsters hurt each other twice as much when they collide.', icon: 'M8 21a5 5 0 1 0 0-10 5 5 0 0 0 0 10M16 3c-2 0-2 3-1 5s-2 5-1 9l1 4h4l1-4c1-4-2-7-1-9s-1-5-3-5', max: 2 },
  spark: { name: 'Static snow', text: 'Each squashed monster zaps the nearest one.', icon: 'M13 2 5 14h6l-1 8 9-13h-6z', max: 3 },
  bouncy: { name: 'Rubber glass', text: 'Monsters bounce much harder off the globe.', icon: 'M3 20 8 7l5 13 3-8 5 8M3 21h18', max: 2 },
  gale: { name: 'Gathering storm', text: 'Snowstorms charge 40% faster.', icon: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7a3 3 0 1 1-3 3', max: 2 },
  carpenter: { name: 'Carpenter', text: 'Repairs every standing house by 40%.', icon: 'M14 4l6 6-3 3-6-6zM12 9 4 17l3 3 8-8', max: 99 },
  treacle: { name: 'Treacle snow', text: 'Monsters walk and fly 20% slower.', icon: 'M4 8c3-4 5 4 8 0s5 4 8 0M4 15c3-4 5 4 8 0s5 4 8 0', max: 3 },
  padding: { name: 'Woolly roofs', text: 'Flying monsters hurt houses 40% less.', icon: 'M4 12c0-3 3-3 3-5s4-3 5-1 5 0 5 2 3 1 3 4zM6 12v8h12v-8', max: 3 },
  combo: { name: 'Long echo', text: 'Combos last one second longer.', icon: 'M12 3a9 9 0 1 0 .01 0M12 7v5l4 2', max: 2 },
  ice: { name: 'Frozen ground', text: 'Slams into the ground hurt at full strength.', icon: 'M3 17h18M12 3v14M7 6l5 4 5-4M6 21l2-4M12 21v-4M18 21l-2-4', max: 1 },
  rebuild: { name: 'New neighbours', text: 'Rebuilds one lost house at half health.', icon: 'M4 11 12 4l8 7M6 10v10h12V10M12 12v6M9 15h6', max: 99 },
};

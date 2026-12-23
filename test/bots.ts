import { STEP } from '../src/config';
import type { Sim } from '../src/sim';

export type Bot = (sim: Sim, t: number) => void;

export const idle: Bot = (sim) => sim.aim(0, 0);

/** Shakes flat out, all the time. */
export const frantic: Bot = (sim, t) => sim.aim(Math.sin(t * 26) * 110, Math.cos(t * 21) * 110);

/** Waits for monsters, yanks down to lift them, then slams, then rests. */
export const careful: Bot = (sim, t) => {
  const p = t % 1.7;
  const threat = sim.monsters.some((m) => m.state !== 'emerging');
  if (!threat || sim.strain > 0.75) return sim.aim(0, 0);
  if (p < 0.22) sim.aim(0, 110);
  else if (p < 0.44) sim.aim(0, -110);
  else if (p < 0.66) sim.aim(110, -40);
  else sim.aim(0, 0);
};

export function play(sim: Sim, bot: Bot, maxSeconds: number): void {
  for (let t = 0; t < maxSeconds && sim.phase !== 'over'; t += STEP) {
    if (sim.phase === 'choosing') sim.choose(0);
    bot(sim, t);
    sim.step();
  }
}

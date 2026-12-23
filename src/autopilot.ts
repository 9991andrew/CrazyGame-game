import type { Sim } from './sim';

/** Shakes the globe behind the main menu, slowly and with long rests. */
export function autopilot(sim: Sim): void {
  if (sim.phase === 'choosing') sim.choose(0);
  const beat = sim.time % 3.4;
  const threat = sim.monsters.some((m) => m.state !== 'emerging');
  if (!threat || beat > 1) sim.aim(0, 0);
  else {
    const swing = Math.floor(beat / 0.2) % 2 ? -1 : 1;
    sim.aim(swing * 62, beat < 0.2 ? 60 : -24);
  }
}

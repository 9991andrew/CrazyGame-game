# Shakedown Village (working title)

A browser game for CrazyGames. Monsters invade a tiny village inside a snow globe. Drag to shake the
globe and slam them into the glass, without shaking so hard that the village breaks.

## Run it

```
npm install
npm run dev      # play locally with live reload
npm test         # physics, rules and balance tests
npm run build    # static files in dist/, ready to upload
```

Node.js is only used for these tools. Players download plain static files.

## Controls

- Mouse or touch: drag anywhere
- Keyboard: arrow keys or WASD to shake, 1 to 3 to pick an upgrade, Space or R to restart, M to mute

## Layout

- `src/sim.ts`: the whole game with no drawing or sound, in fixed 120 Hz steps from a seed
- `src/config.ts`, `src/upgrades.ts`: numbers to tune
- `src/render.ts`, `src/audio.ts`: canvas drawing and synthesised sound
- `src/main.ts`: input, menus and the frame loop
- `test/bots.ts`: simple automatic players that the balance tests use

Not built yet: lasting unlocks, daily challenge, CrazyGames SDK.

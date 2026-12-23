# Shakedown Village (working title)

A browser game for CrazyGames. Monsters invade a tiny village inside a snow globe. Drag to shake the
globe and slam them into the glass, without shaking so hard that the village breaks.

## Why players come back

- Every run earns snowflakes for permanent upgrades and five more globes, each with its own rules
- Flurry the snowman levels up with every run, earning titles, outfits and a storm head start
- Three quests are always open, and each one returns harder once finished
- A daily globe, the same for everyone, pays more on a longer streak
- A boss every fifth wave, ten kinds of monster plus a golden one, and a book that rewards collecting them
- Snowflakes also buy new stands for the globe
- Golden monsters turn up now and then and escape if you are slow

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
- Keyboard: arrow keys or WASD to shake, 1 to 3 to pick an upgrade, Space for a
  snowstorm, Space or R to play again, M to mute, P to pause

## Layout

- `src/sim.ts`: the whole game with no drawing or sound, in fixed 120 Hz steps from a seed
- `src/config.ts`, `src/upgrades.ts`: numbers to tune
- `src/meta.ts`, `src/worlds.ts`: snowflakes, quests, character levels, the daily globe, saves and the globes
- `src/hub.ts`: the screen between runs
- `src/autopilot.ts`: plays the globe behind the main menu
- `src/render.ts`, `src/audio.ts`: canvas drawing and synthesised sound
- `src/main.ts`: input, menus and the frame loop
- `test/bots.ts`: simple automatic players that the balance tests use

## CrazyGames

`src/platform.ts` holds everything for their SDK: play events, saves tied to the player's account, and ads.
Ads are written but off, because Basic Launch does not allow them. Set `ADS_ON` to `true` for Full Launch.
Away from CrazyGames the game runs without the SDK and saves in the browser.

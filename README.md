# When the Mountain Calls — The ASCII Roguelike

An original ASCII roguelike in the browser: nine seeded regions climb from
Base Camp (1200 m) to the Summit (4260 m). One `@` adventurer, one quest per
seed — recover the Sunstone Idol, light three braziers to break a curse, or
drive the White Beast from the Summit — a true clue carved in stone in
Region 3, a false rumor to ignore, gear that gates the dangers (rope for the
chasm, crampons for the icefall, torch for wraiths and braziers, cloak for
the return storm, pickaxe for avalanche rubble), and a pass that changes
behind you on the way back down. Death ends the run; coming home alive wins
it.

Play it: serve `game/` (`node serve.ts`, then http://localhost:8080) or open
`game/index.html`. Arrows / WASD / Q U Z C move (one key press is one turn),
`.` waits, `H` uses a herb, `E` eats a ration, `T` throws a stone, `1`–`5`
answer a troll's choice, `P` pauses. `?seed=3` fixes the mountain;
`?shot=start|play|return|end&seed=3` stages the four screenshot scenes.

Source is split one job per file under `game/src/`: `config.js` (all tuning
numbers), `random.js` (seeded RNG), `world.js` (generation and every rule of
a turn, no DOM), `input.js` (keyboard), `render.js` (canvas ASCII drawing),
`shots.js` (the autopilot that stages the screenshots by playing the real
rules), `main.js` (boot and the turn loop). All glyphs are drawn in code; no
external art, no library, no network request. MIT licensed.

[![make.fun competition](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![make.fun rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/0xD4nz/mountain-ascii-roguelike/rank.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![make.fun reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/0xD4nz/mountain-ascii-roguelike/reward.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

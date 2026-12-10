// The mountain itself: seeded generation of nine connected regions, and every
// rule of a turn — movement, terrain, gear, combat, the quest, the cold, and the
// pass changing behind you. Pure logic: no DOM here, so a test harness can play
// whole runs in Node. The renderer only reads `state`.
import { ENEMIES, GEAR, HERB_HEAL, MAP, PLAYER, QUESTS, RATION_HEAL, RATION_WARMTH, REGIONS, SCORE } from './config.js';
import { createRandom } from './random.js';

export const T = {
  WALL: '#', TRAIL: '.', SCREE: ',', SNOW: '*', ICE: '=', STREAM: '~',
  CHASM: ' ', RUBBLE: 'O', UP: '>', DOWN: '<', HOME: 'H', PINE: 'T',
  BRAZIER: '!', BRAZIER_LIT: 't', SHRINE: '$', CLUE: '?',
};

const QUEST_KEYS = ['relic', 'curse', 'beast'];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Tiles an enemy may stand on. */
function tileWalkableForEnemy(tile) {
  return tile === T.TRAIL || tile === T.SCREE || tile === T.SNOW || tile === T.ICE || tile === T.STREAM;
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const questKey = QUEST_KEYS[seed % 3];
  const quest = QUESTS[questKey];
  const state = {
    seed,
    questKey,
    quest: { name: quest.name, goal: quest.goal, done: false, progress: 0, target: questKey === 'curse' ? 3 : 1 },
    clue: quest.clue,
    rumor: quest.rumor,
    region: 0,
    regions: [],
    player: {
      x: 0, y: 0, hp: PLAYER.maxHp, warmth: PLAYER.maxWarmth,
      gear: { rope: false, torch: false, crampons: false, cloak: false, pickaxe: false },
      herbs: PLAYER.startHerbs, rations: PLAYER.startRations, stones: PLAYER.startStones,
      turns: 0, kills: 0, gearFound: 0,
    },
    log: [],
    choice: null,
    aiming: false,
    changed: false,
    storm: false,
    outcome: null,
    visitedClue: false,
    best: 0,
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 40) state.log.shift();
  }

  // ---- generation ---------------------------------------------------------

  function emptyRegion() {
    const tiles = [];
    for (let y = 0; y < MAP.height; y += 1) {
      tiles.push(new Array(MAP.width).fill(T.WALL));
    }
    return tiles;
  }

  function carveRoom(tiles, x, y, w, h) {
    for (let ry = y; ry < y + h; ry += 1) {
      for (let rx = x; rx < x + w; rx += 1) tiles[ry][rx] = T.TRAIL;
    }
    return { x: x + Math.floor(w / 2), y: y + Math.floor(h / 2) };
  }

  function carveCorridor(tiles, ax, ay, bx, by) {
    let x = ax;
    let y = ay;
    while (x !== bx) {
      tiles[y][x] = T.TRAIL;
      x += Math.sign(bx - x);
    }
    while (y !== by) {
      tiles[y][x] = T.TRAIL;
      y += Math.sign(by - y);
    }
    tiles[y][x] = T.TRAIL;
  }

  function randomTrailTile(tiles) {
    for (let tries = 0; tries < 200; tries += 1) {
      const x = 2 + Math.floor(rng() * (MAP.width - 4));
      const y = 2 + Math.floor(rng() * (MAP.height - 4));
      if (tiles[y][x] === T.TRAIL) return { x, y };
    }
    return { x: 3, y: 3 };
  }

  function generateRegion(index) {
    const tiles = emptyRegion();
    const rooms = [];
    for (let tries = 0; tries < 40 && rooms.length < 6; tries += 1) {
      const w = 8 + Math.floor(rng() * 7);
      const h = 5 + Math.floor(rng() * 3);
      const x = 2 + Math.floor(rng() * (MAP.width - w - 4));
      const y = 2 + Math.floor(rng() * (MAP.height - h - 4));
      let overlaps = false;
      for (const room of rooms) {
        if (x < room.x + room.w + 1 && x + w + 1 > room.x && y < room.y + room.h + 1 && y + h + 1 > room.y) overlaps = true;
      }
      if (overlaps) continue;
      rooms.push({ x, y, w, h });
      carveRoom(tiles, x, y, w, h);
    }
    const centres = rooms.map((room) => ({ x: room.x + Math.floor(room.w / 2), y: room.y + Math.floor(room.h / 2) }));
    for (let i = 1; i < centres.length; i += 1) carveCorridor(tiles, centres[i - 1].x, centres[i - 1].y, centres[i].x, centres[i].y);

    // The pass climbs: region 5 is cut by a chasm, region 6 by an icefall,
    // region 3 by a cold stream. Each is the gear gate the briefing names.
    if (index === 4) {
      const bandY = 9 + Math.floor(rng() * 8);
      for (let x = 2; x < MAP.width - 2; x += 1) {
        if (tiles[bandY][x] === T.TRAIL) tiles[bandY][x] = T.CHASM;
      }
    }
    if (index === 5) {
      const bandY = 8 + Math.floor(rng() * 8);
      for (let y = bandY; y < bandY + 3; y += 1) {
        for (let x = 2; x < MAP.width - 2; x += 1) {
          if (tiles[y][x] === T.TRAIL) tiles[y][x] = T.ICE;
        }
      }
    }
    if (index === 2) {
      const bandX = 12 + Math.floor(rng() * 28);
      for (let y = 2; y < MAP.height - 2; y += 1) {
        for (let x = bandX; x < bandX + 2; x += 1) {
          if (tiles[y][x] === T.TRAIL) tiles[y][x] = T.STREAM;
        }
      }
    }

    // Scatter: scree everywhere, snow thickening with altitude, pines low down.
    const snowChance = 0.04 + index * 0.018;
    for (let y = 1; y < MAP.height - 1; y += 1) {
      for (let x = 1; x < MAP.width - 1; x += 1) {
        if (tiles[y][x] !== T.TRAIL) continue;
        const roll = rng();
        if (roll < snowChance) tiles[y][x] = T.SNOW;
        else if (roll < snowChance + 0.09) tiles[y][x] = T.SCREE;
        else if (index < 3 && roll < snowChance + 0.09 + 0.03) tiles[y][x] = T.PINE;
      }
    }

    const region = {
      index, tiles, items: [], enemies: [],
      name: REGIONS[index].name, altitude: REGIONS[index].altitude,
      up: null, down: null, home: null,
    };
    // Gates: the down-gate sits in the first room, the up-gate in the last.
    const first = centres[0];
    const last = centres[centres.length - 1];
    if (index === 0) {
      region.home = { x: first.x, y: first.y };
      tiles[first.y][first.x] = T.HOME;
    } else {
      region.down = { x: first.x, y: first.y };
      tiles[first.y][first.x] = T.DOWN;
    }
    if (index < 8) {
      region.up = { x: last.x, y: last.y };
      tiles[last.y][last.x] = T.UP;
    }
    // A pine can fall on a one-wide corridor and seal a side room — or the
    // trail itself. Flood from the entry over every open tile (chasm and ice
    // count as open: the gear opens them); if any open tile is unreached,
    // clear every pine back to trail.
    const entry = index === 0 ? region.home : region.down;
    const open = floodFrom(tiles, entry);
    let sealed = false;
    for (let y = 0; y < MAP.height && !sealed; y += 1) {
      for (let x = 0; x < MAP.width; x += 1) {
        const tile = tiles[y][x];
        const isOpen = tile === T.TRAIL || tile === T.SNOW || tile === T.SCREE || tile === T.STREAM || tile === T.ICE || tile === T.CHASM || tile === T.UP || tile === T.DOWN || tile === T.HOME;
        if (isOpen && !open.has(`${x},${y}`)) {
          sealed = true;
          break;
        }
      }
    }
    if (sealed) {
      for (let y = 0; y < MAP.height; y += 1) {
        for (let x = 0; x < MAP.width; x += 1) {
          if (tiles[y][x] === T.PINE) tiles[y][x] = T.TRAIL;
        }
      }
    }
    return region;
  }

  /** Every tile reachable from `from`, stepping only on open tiles. Only rock
   * and pine block: chasm and ice count as open, since the gear opens them. */
  function floodFrom(tiles, from) {
    const seen = new Set([`${from.x},${from.y}`]);
    const queue = [from];
    while (queue.length > 0) {
      const current = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = current.x + dx;
        const ny = current.y + dy;
        if (nx < 0 || ny < 0 || nx >= MAP.width || ny >= MAP.height) continue;
        if (seen.has(`${nx},${ny}`)) continue;
        const tile = tiles[ny][nx];
        if (tile === T.WALL || tile === T.PINE) continue;
        seen.add(`${nx},${ny}`);
        queue.push({ x: nx, y: ny });
      }
    }
    return seen;
  }

  function placeItem(region, kind, glyph, x, y) {
    region.items.push({ kind, glyph, x, y });
  }

  function placeEnemy(region, kind, x, y) {
    const def = ENEMIES[kind];
    region.enemies.push({ kind, glyph: def.glyph, name: def.name, x, y, hp: def.hp, maxHp: def.hp, distracted: null, hinted: false, pacified: 0 });
  }

  function scatterEnemy(region, kind) {
    const spot = randomTrailTile(region.tiles);
    placeEnemy(region, kind, spot.x, spot.y);
  }

  function guardSpot(region) {
    // A tile one step from the up-gate: the troll that blocks the trail.
    const gate = region.up;
    if (!gate) return randomTrailTile(region.tiles);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const x = gate.x + dx;
      const y = gate.y + dy;
      if (region.tiles[y] && region.tiles[y][x] === T.TRAIL) return { x, y };
    }
    return { x: gate.x, y: gate.y };
  }

  function build() {
    state.regions = [];
    for (let index = 0; index < 9; index += 1) state.regions.push(generateRegion(index));

    const at = (regionIndex, kind, glyph) => {
      const region = state.regions[regionIndex];
      const spot = randomTrailTile(region.tiles);
      placeItem(region, kind, glyph, spot.x, spot.y);
    };
    // Gear in ascending regions, each before the danger it opens.
    at(1, 'rope', GEAR.rope.glyph);
    at(2, 'torch', GEAR.torch.glyph);
    at(3, 'crampons', GEAR.crampons.glyph);
    at(4, 'cloak', GEAR.cloak.glyph);
    at(5, 'pickaxe', GEAR.pickaxe.glyph);
    // Supplies.
    at(0, 'herb', '+'); at(0, 'ration', '%'); at(0, 'stone', 'o'); at(0, 'stone', 'o');
    at(1, 'herb', '+'); at(1, 'stone', 'o');
    at(2, 'herb', '+');
    at(3, 'stone', 'o'); at(3, 'stone', 'o'); at(3, 'ration', '%');
    at(4, 'herb', '+');
    at(5, 'herb', '+');
    at(6, 'herb', '+'); at(6, 'stone', 'o');
    at(7, 'ration', '%'); at(7, 'herb', '+');
    at(8, 'herb', '+');
    // The true clue, carved in stone in Region 3; the quest furniture.
    const clueSpot = randomTrailTile(state.regions[2].tiles);
    state.regions[2].tiles[clueSpot.y][clueSpot.x] = T.CLUE;
    if (questKey === 'relic') {
      const shrineSpot = randomTrailTile(state.regions[8].tiles);
      state.regions[8].tiles[shrineSpot.y][shrineSpot.x] = T.SHRINE;
    }
    if (questKey === 'curse') {
      for (const regionIndex of [3, 5, 8]) {
        const spot = randomTrailTile(state.regions[regionIndex].tiles);
        state.regions[regionIndex].tiles[spot.y][spot.x] = T.BRAZIER;
      }
    }
    // Enemies, low to high: goats, bats, wraiths, and two trolls on the trail.
    scatterEnemy(state.regions[0], 'goat'); scatterEnemy(state.regions[0], 'goat');
    scatterEnemy(state.regions[1], 'goat'); scatterEnemy(state.regions[1], 'bat'); scatterEnemy(state.regions[1], 'bat');
    const troll2 = guardSpot(state.regions[1]);
    placeEnemy(state.regions[1], 'troll', troll2.x, troll2.y);
    scatterEnemy(state.regions[2], 'bat'); scatterEnemy(state.regions[2], 'bat');
    scatterEnemy(state.regions[3], 'goat'); scatterEnemy(state.regions[3], 'goat');
    scatterEnemy(state.regions[4], 'goat');
    const troll5 = guardSpot(state.regions[4]);
    placeEnemy(state.regions[4], 'troll', troll5.x, troll5.y);
    scatterEnemy(state.regions[5], 'wraith'); scatterEnemy(state.regions[5], 'wraith');
    scatterEnemy(state.regions[6], 'wraith'); scatterEnemy(state.regions[6], 'wraith'); scatterEnemy(state.regions[6], 'bat');
    scatterEnemy(state.regions[7], 'wraith');
    const troll8 = guardSpot(state.regions[7]);
    placeEnemy(state.regions[7], 'troll', troll8.x, troll8.y);
    if (questKey === 'beast') {
      const spot = randomTrailTile(state.regions[8].tiles);
      placeEnemy(state.regions[8], 'beast', spot.x, spot.y);
    } else {
      scatterEnemy(state.regions[8], 'wraith');
    }

    // The adventurer starts at the base camp.
    const home = state.regions[0].home;
    state.player.x = home.x;
    state.player.y = home.y;
    log('You stand at Base Camp, 1200 m. The mountain calls.');
    log(`Quest: ${state.quest.name} — ${state.quest.goal}`);
    log(`Rumor: ${state.rumor}`);
    log('The carved stone in Region 3 tells the truth. Seek it.');
  }

  // ---- pathfinding (autopilot + the avalanche's safe tiles) ----------------

  function passable(regionIndex, x, y, forPlayer) {
    const region = state.regions[regionIndex];
    if (x < 0 || y < 0 || x >= MAP.width || y >= MAP.height) return false;
    const tile = region.tiles[y][x];
    if (forPlayer) {
      if (tile === T.WALL || tile === T.PINE) return false;
      if (tile === T.CHASM) return state.player.gear.rope;
      if (tile === T.RUBBLE) return state.player.gear.pickaxe;
      return true;
    }
    return tileWalkableForEnemy(tile);
  }

  function enemyAt(regionIndex, x, y) {
    return state.regions[regionIndex].enemies.find((e) => e.x === x && e.y === y) ?? null;
  }

  function findPath(regionIndex, from, to) {
    const key = (x, y) => `${x},${y}`;
    const came = new Map([[key(from.x, from.y), null]]);
    const queue = [{ x: from.x, y: from.y }];
    while (queue.length > 0) {
      const current = queue.shift();
      if (current.x === to.x && current.y === to.y) {
        const path = [];
        let node = current;
        while (node) {
          path.unshift(node);
          node = came.get(key(node.x, node.y));
        }
        return path.slice(1);
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = current.x + dx;
        const ny = current.y + dy;
        if (came.has(key(nx, ny))) continue;
        if (!passable(regionIndex, nx, ny, true)) continue;
        // A gate is never a shortcut: the path may step on one only when the
        // gate itself is the destination, or a route to a herb would climb
        // the player out of the region by accident.
        const tile = state.regions[regionIndex].tiles[ny][nx];
        if ((tile === T.UP || tile === T.DOWN) && (nx !== to.x || ny !== to.y)) continue;
        // A pacified or lured foe is docile: the path may cross its tile.
        const foe = enemyAt(regionIndex, nx, ny);
        if (foe && !foe.pacified && !foe.distracted) continue;
        came.set(key(nx, ny), current);
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  /** The kept trail between the two gates: the avalanche never buries it whole. */
  function criticalPathTiles(regionIndex) {
    const region = state.regions[regionIndex];
    if (!region.down || !region.up) return new Set();
    const savedRope = state.player.gear.rope;
    const savedPick = state.player.gear.pickaxe;
    state.player.gear.rope = true;
    state.player.gear.pickaxe = true;
    const path = findPath(regionIndex, region.down, region.up);
    state.player.gear.rope = savedRope;
    state.player.gear.pickaxe = savedPick;
    const kept = new Set();
    if (path) for (const step of path) kept.add(`${step.x},${step.y}`);
    kept.add(`${region.down.x},${region.down.y}`);
    kept.add(`${region.up.x},${region.up.y}`);
    return kept;
  }

  // ---- the pass changes ---------------------------------------------------

  function triggerChange() {
    state.changed = true;
    state.storm = true;
    log('THE MOUNTAIN ANSWERS — an avalanche thunders down the pass!');
    for (let index = 0; index < 9; index += 1) {
      const region = state.regions[index];
      const kept = criticalPathTiles(index);
      let buried = 0;
      for (let tries = 0; tries < 60 && buried < 5; tries += 1) {
        const spot = randomTrailTile(region.tiles);
        const tile = region.tiles[spot.y][spot.x];
        if (tile !== T.TRAIL && tile !== T.SNOW && tile !== T.SCREE) continue;
        if (kept.has(`${spot.x},${spot.y}`)) continue;
        if (region.items.some((item) => item.x === spot.x && item.y === spot.y)) continue;
        if (enemyAt(index, spot.x, spot.y)) continue;
        region.tiles[spot.y][spot.x] = T.RUBBLE;
        buried += 1;
      }
      // Every beast in the pass is driven somewhere new by the slide.
      for (const enemy of region.enemies) {
        const spot = randomTrailTile(region.tiles);
        if (!enemyAt(index, spot.x, spot.y)) {
          enemy.x = spot.x;
          enemy.y = spot.y;
        }
      }
      if (index >= 5 && index <= 7) {
        const spot = randomTrailTile(region.tiles);
        placeEnemy(region, 'wraith', spot.x, spot.y);
      }
    }
    log('The old trail is buried under rubble. A storm closes in. The pass has changed — find your way back down.');
  }

  // ---- scoring ------------------------------------------------------------

  function scoreBreakdown(won) {
    const p = state.player;
    const lines = [];
    let total = 0;
    const add = (label, value) => {
      if (value > 0) {
        lines.push(`${label} +${value}`);
        total += value;
      }
    };
    if (state.quest.done) add('Quest complete', SCORE.quest);
    if (won) add('Returned to Base Camp', SCORE.returned);
    add(`Foes driven off x${p.kills}`, p.kills * SCORE.kill);
    add(`Gear found x${p.gearFound}`, p.gearFound * SCORE.gear);
    add(`Braziers lit x${state.quest.progress}`, state.quest.progress * SCORE.brazier);
    if (won) add(`Health kept x${p.hp}`, p.hp * SCORE.hpEach);
    return { lines, total };
  }

  function endRun(won, cause) {
    const breakdown = scoreBreakdown(won);
    state.outcome = {
      won, cause,
      turns: state.player.turns,
      kills: state.player.kills,
      gearFound: state.player.gearFound,
      score: breakdown.total,
      lines: breakdown.lines,
    };
    if (breakdown.total > state.best) state.best = breakdown.total;
    log(won ? `You made it down. Score ${breakdown.total}.` : `The mountain keeps you. Score ${breakdown.total}.`);
  }

  // ---- combat -------------------------------------------------------------

  function playerAttack(enemy) {
    const p = state.player;
    let damage = PLAYER.attack;
    if (p.gear.torch && (enemy.kind === 'wraith' || enemy.kind === 'beast')) damage += PLAYER.torchBonus;
    enemy.hp -= damage;
    log(`You strike the ${enemy.name} for ${damage}. (${Math.max(enemy.hp, 0)}/${enemy.maxHp})`);
    if (enemy.kind === 'beast' && enemy.hp <= 6 && p.gear.torch) {
      log('The White Beast shrieks at the flame and flees down the far slope!');
      removeEnemy(enemy);
      p.kills += 1;
      if (state.questKey === 'beast') completeQuest();
      return;
    }
    if (enemy.hp <= 0) {
      log(`The ${enemy.name} is driven off.`);
      removeEnemy(enemy);
      p.kills += 1;
    }
  }

  function removeEnemy(enemy) {
    const region = state.regions[state.region];
    const index = region.enemies.indexOf(enemy);
    if (index >= 0) region.enemies.splice(index, 1);
  }

  function enemyAttack(enemy) {
    const p = state.player;
    let damage = ENEMIES[enemy.kind].damage;
    if (enemy.kind === 'beast' && p.gear.torch) damage = 3;
    if (enemy.kind === 'wraith') {
      p.warmth = Math.max(0, p.warmth - 8);
      log(`The ${enemy.name} drinks your warmth (-8).`);
    }
    p.hp -= damage;
    log(`The ${enemy.name} hits you for ${damage}. (${Math.max(p.hp, 0)}/${PLAYER.maxHp} HP)`);
    if (p.hp <= 0) endRun(false, `slain by a ${enemy.name} in ${state.regions[state.region].name}`);
  }

  function stepToward(enemy, tx, ty) {
    const dx = Math.sign(tx - enemy.x);
    const dy = Math.sign(ty - enemy.y);
    const tries = Math.abs(dx) >= Math.abs(dy)
      ? [[dx, 0], [0, dy], [0, -dy], [-dx, 0]]
      : [[0, dy], [dx, 0], [-dx, 0], [0, -dy]];
    for (const [sx, sy] of tries) {
      if (sx === 0 && sy === 0) continue;
      const nx = enemy.x + sx;
      const ny = enemy.y + sy;
      if (nx === state.player.x && ny === state.player.y) continue;
      if (!passable(state.region, nx, ny, false)) continue;
      if (enemyAt(state.region, nx, ny)) continue;
      enemy.x = nx;
      enemy.y = ny;
      return;
    }
  }

  function enemyTurn() {
    if (state.outcome) return;
    const p = state.player;
    const region = state.regions[state.region];
    for (const enemy of [...region.enemies]) {
      if (state.outcome) return;
      if (enemy.pacified > 0) {
        enemy.pacified -= 1;
        continue;
      }
      const dx = p.x - enemy.x;
      const dy = p.y - enemy.y;
      const dist = Math.abs(dx) + Math.abs(dy);
      if (dist === 1) {
        enemyAttack(enemy);
        continue;
      }
      if (enemy.distracted) {
        stepToward(enemy, enemy.distracted.x, enemy.distracted.y);
        enemy.distracted.turns -= 1;
        if (enemy.distracted.turns <= 0) enemy.distracted = null;
        continue;
      }
      if (enemy.kind === 'goat') {
        // Charges in a straight line when lined up; otherwise wanders.
        if ((dx === 0 || dy === 0) && dist <= 5 && hasLineOfSight(enemy, p)) {
          for (let step = 0; step < 2; step += 1) {
            const nx = enemy.x + Math.sign(dx);
            const ny = enemy.y + Math.sign(dy);
            if (nx === p.x && ny === p.y) break;
            if (!passable(state.region, nx, ny, false) || enemyAt(state.region, nx, ny)) break;
            enemy.x = nx;
            enemy.y = ny;
          }
        } else {
          wander(enemy);
        }
      } else if (enemy.kind === 'bat') {
        if (rng() < 0.5) wander(enemy);
        else if (dist <= 4) stepToward(enemy, p.x, p.y);
        else wander(enemy);
      } else if (enemy.kind === 'wraith') {
        // A torch keeps it at bay: it holds four tiles off and never closes
        // in, so the bearer can walk the corridor it haunts. Without a torch
        // it comes for your warmth.
        if (p.gear.torch) {
          if (dist <= 4) {
            stepToward(enemy, enemy.x + Math.sign(enemy.x - p.x), enemy.y + Math.sign(enemy.y - p.y));
          } else {
            wander(enemy);
          }
        } else if (dist <= 6) {
          stepToward(enemy, p.x, p.y);
        } else {
          wander(enemy);
        }
      } else if (enemy.kind === 'troll' || enemy.kind === 'beast') {
        if (dist <= 2) stepToward(enemy, p.x, p.y);
      }
    }
  }

  function wander(enemy) {
    const [dx, dy] = DIRS[Math.floor(rng() * DIRS.length)];
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (nx === state.player.x && ny === state.player.y) return;
    if (!passable(state.region, nx, ny, false)) return;
    if (enemyAt(state.region, nx, ny)) return;
    enemy.x = nx;
    enemy.y = ny;
  }

  function hasLineOfSight(a, b) {
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    let x = a.x + dx;
    let y = a.y + dy;
    while (x !== b.x || y !== b.y) {
      const tile = state.regions[state.region].tiles[y][x];
      if (tile === T.WALL || tile === T.PINE) return false;
      x += dx;
      y += dy;
    }
    return true;
  }

  // ---- the cold -----------------------------------------------------------

  function coldDrain() {
    const p = state.player;
    let drain = 0;
    if (state.region >= 4) drain += 1;
    if (state.storm) drain += 1;
    if (p.gear.torch) drain -= 1;
    if (p.gear.cloak) drain = Math.floor(drain / 2);
    drain = Math.max(0, drain);
    if (drain > 0) p.warmth = Math.max(0, p.warmth - drain);
    if (p.warmth <= 0) {
      p.hp -= 1;
      log('You are freezing! (-1 HP)');
      if (p.hp <= 0) endRun(false, 'frozen on the mountain');
    }
  }

  function completeQuest() {
    state.quest.done = true;
    const p = state.player;
    p.hp = Math.min(PLAYER.maxHp, p.hp + 4);
    log(`QUEST COMPLETE — ${state.quest.name}. The summit air steadies you. (+4 HP) Now get back down to Base Camp alive.`);
    triggerChange();
  }

  // ---- player actions -----------------------------------------------------

  function pickUp() {
    const p = state.player;
    const region = state.regions[state.region];
    const index = region.items.findIndex((item) => item.x === p.x && item.y === p.y);
    if (index < 0) return;
    const item = region.items[index];
    region.items.splice(index, 1);
    if (item.kind === 'herb') {
      p.herbs += 1;
      log('Picked up: healing herbs. (H to use)');
    } else if (item.kind === 'ration') {
      p.rations += 1;
      log('Picked up: rations. (E to eat)');
    } else if (item.kind === 'stone') {
      p.stones += 1;
      log('Picked up: a throwing stone. (T to throw)');
    } else {
      p.gear[item.kind] = true;
      p.gearFound += 1;
      log(`Picked up: ${GEAR[item.kind].name} — it opens ${GEAR[item.kind].gates}.`);
    }
  }

  function finishTurn() {
    const p = state.player;
    p.turns += 1;
    coldDrain();
    if (!state.outcome) enemyTurn();
  }

  function openTrollChoice(troll) {
    const p = state.player;
    state.choice = {
      title: 'THE TROLL BLOCKS THE TRAIL',
      enemy: troll,
      options: [
        { key: '1', label: 'Fight it head-on', detail: `Your strike: ${PLAYER.attack} damage. Its answer: ${ENEMIES.troll.damage}.`, enabled: true },
        { key: '2', label: 'Sneak past', detail: 'A gamble — half the time it catches you.', enabled: true },
        { key: '3', label: 'Climb around with rope', detail: p.gear.rope ? 'You have the rope: safe, costs 2 turns.' : 'You need a rope. (Region 2)', enabled: p.gear.rope },
        { key: '4', label: 'Throw a stone to lure it off', detail: p.stones > 0 ? `You have ${p.stones} stones: it wanders off for 5 turns.` : 'You need a stone.', enabled: p.stones > 0 },
        { key: '5', label: 'Step back', detail: 'No turn spent.', enabled: true },
      ],
    };
    log('A rock troll blocks the narrow trail. Choose: fight, sneak, climb, or lure.');
  }

  /** An outwitted troll lumbers one step aside, opening the trail. */
  function stepAside(enemy) {
    const p = state.player;
    let bestSpot = null;
    let bestDist = -1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (nx === p.x && ny === p.y) continue;
      if (!passable(state.region, nx, ny, false)) continue;
      if (enemyAt(state.region, nx, ny)) continue;
      const dist = Math.abs(nx - p.x) + Math.abs(ny - p.y);
      if (dist > bestDist) {
        bestDist = dist;
        bestSpot = { x: nx, y: ny };
      }
    }
    if (bestSpot) {
      enemy.x = bestSpot.x;
      enemy.y = bestSpot.y;
    }
  }

  function resolveChoice(key) {
    const choice = state.choice;
    if (!choice) return;
    const option = choice.options.find((o) => o.key === key);
    if (!option || !option.enabled) {
      log('That is not open to you.');
      return;
    }
    const troll = choice.enemy;
    const p = state.player;
    state.choice = null;
    if (key === '5') return;
    if (key === '1') {
      // The troll's answer comes on the enemy turn that follows.
      playerAttack(troll);
      finishTurn();
      return;
    }
    if (key === '2') {
      if (rng() < 0.5) {
        const beyond = farSide(troll);
        if (beyond) {
          p.x = beyond.x;
          p.y = beyond.y;
          troll.pacified = 4;
          stepAside(troll);
          log('You slip past the troll, quiet as snowfall.');
          finishTurn();
          return;
        }
      }
      log('The troll catches you sneaking!');
      finishTurn();
      return;
    }
    if (key === '3') {
      const beyond = farSide(troll);
      if (beyond) {
        p.x = beyond.x;
        p.y = beyond.y;
        p.turns += 2;
        troll.pacified = 5;
        stepAside(troll);
        log('You rope around the troll and climb past. (2 turns)');
        coldDrain();
        enemyTurn();
        return;
      }
      log('No room to climb around it here.');
      return;
    }
    if (key === '4') {
      p.stones -= 1;
      const landing = { x: troll.x + (troll.x > p.x ? 5 : -5), y: troll.y };
      troll.distracted = { x: landing.x, y: landing.y, turns: 5 };
      log(`You hurl a stone past the troll. It lumbers after the clatter. (${p.stones} stones left)`);
      finishTurn();
    }
  }

  /** A walkable tile on the far side of the troll, away from the player. Gates
   * and the camp are never a landing spot: stepping on one must climb. */
  function farSide(troll) {
    const p = state.player;
    const dx = Math.sign(troll.x - p.x);
    const dy = Math.sign(troll.y - p.y);
    const candidates = [
      { x: troll.x + dx, y: troll.y + dy },
      { x: troll.x + dx, y: troll.y },
      { x: troll.x, y: troll.y + dy },
      { x: troll.x - dy, y: troll.y + dx },
      { x: troll.x + dy, y: troll.y - dx },
    ];
    for (const spot of candidates) {
      if (!passable(state.region, spot.x, spot.y, true)) continue;
      const tile = state.regions[state.region].tiles[spot.y][spot.x];
      if (tile === T.UP || tile === T.DOWN || tile === T.HOME) continue;
      if (enemyAt(state.region, spot.x, spot.y)) continue;
      return spot;
    }
    return null;
  }

  function move(dx, dy) {
    if (state.outcome || state.choice) return;
    const p = state.player;
    const region = state.regions[state.region];
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (nx < 0 || ny < 0 || nx >= MAP.width || ny >= MAP.height) return;
    const tile = region.tiles[ny][nx];
    const enemy = enemyAt(state.region, nx, ny);
    if (enemy) {
      if (enemy.kind === 'troll' && !enemy.pacified) {
        openTrollChoice(enemy);
        return;
      }
      playerAttack(enemy);
      if (!enemy.hinted && state.regions[state.region].enemies.includes(enemy)) {
        enemy.hinted = true;
        log(`${ENEMIES[enemy.kind].tactic}`);
      }
      finishTurn();
      return;
    }
    if (tile === T.WALL || tile === T.PINE) {
      log(tile === T.PINE ? 'A pine blocks the way.' : 'Solid rock.');
      return;
    }
    if (tile === T.CHASM && !p.gear.rope) {
      log('A chasm gapes below. You need a rope to cross. (Region 2)');
      finishTurn();
      return;
    }
    if (tile === T.RUBBLE && !p.gear.pickaxe) {
      log('Avalanche rubble blocks the trail. You need a pickaxe. (Region 6)');
      finishTurn();
      return;
    }
    if (tile === T.RUBBLE && p.gear.pickaxe) {
      region.tiles[ny][nx] = T.TRAIL;
      log('You clear the rubble with your pickaxe.');
      finishTurn();
      return;
    }
    if (tile === T.BRAZIER) {
      if (p.gear.torch) {
        region.tiles[ny][nx] = T.BRAZIER_LIT;
        state.quest.progress += 1;
        log(`The brazier catches! (${state.quest.progress}/3 lit)`);
        if (state.questKey === 'curse' && state.quest.progress >= 3) completeQuest();
        finishTurn();
        return;
      }
      log('A cold brazier. It needs a flame — a torch. (Region 3)');
      finishTurn();
      return;
    }
    if (tile === T.CLUE) {
      state.visitedClue = true;
      log(`Carved in stone: "${state.clue}" — the rumor was false.`);
      p.x = nx;
      p.y = ny;
      pickUp();
      finishTurn();
      return;
    }
    if (tile === T.SHRINE && state.questKey === 'relic') {
      p.x = nx;
      p.y = ny;
      log('The Sunstone Idol, warm as a held coal. You take it.');
      completeQuest();
      finishTurn();
      return;
    }
    if (tile === T.UP) {
      state.region += 1;
      const next = state.regions[state.region];
      p.x = next.down.x;
      p.y = next.down.y;
      log(`You climb into ${next.name} — ${next.altitude} m. (Region ${state.region + 1} of 9)`);
      finishTurn();
      return;
    }
    if (tile === T.DOWN) {
      state.region -= 1;
      const next = state.regions[state.region];
      p.x = next.up.x;
      p.y = next.up.y;
      log(`You descend into ${next.name} — ${next.altitude} m. (Region ${state.region + 1} of 9)`);
      finishTurn();
      return;
    }
    if (tile === T.HOME) {
      p.x = nx;
      p.y = ny;
      if (state.quest.done) {
        endRun(true, 'quest complete, home safe');
        return;
      }
      log('Base Camp. The summit waits — finish the quest first.');
      finishTurn();
      return;
    }
    // An ordinary step, with the terrain's own price. Ice messages fire once,
    // on stepping onto the sheet, not on every step across it.
    const prevTile = region.tiles[p.y][p.x];
    p.x = nx;
    p.y = ny;
    if (tile === T.STREAM) {
      p.warmth = Math.max(0, p.warmth - 3);
      log('Icy stream water soaks your boots. (-3 warmth)');
    }
    if (tile === T.ICE && !p.gear.crampons) {
      // No grip: slide one more cell the same way, if it is open.
      const sx = nx + dx;
      const sy = ny + dy;
      if (passable(state.region, sx, sy, true) && !enemyAt(state.region, sx, sy)) {
        const slideTile = region.tiles[sy][sx];
        if (slideTile !== T.CHASM && slideTile !== T.RUBBLE && slideTile !== T.UP && slideTile !== T.DOWN && slideTile !== T.HOME) {
          p.x = sx;
          p.y = sy;
          if (prevTile !== T.ICE) log('You slip on the ice and slide!');
        }
      } else if (prevTile !== T.ICE) {
        log('You slip on the ice — no crampons. (Region 4)');
      }
    }
    if (tile === T.ICE && p.gear.crampons && prevTile !== T.ICE) log('Crampons bite the ice. Steady.');
    pickUp();
    finishTurn();
  }

  function useHerb() {
    const p = state.player;
    if (state.outcome || state.choice) return;
    if (p.herbs <= 0) {
      log('No herbs left.');
      return;
    }
    if (p.hp >= PLAYER.maxHp) {
      log('You are already hale.');
      return;
    }
    p.herbs -= 1;
    p.hp = Math.min(PLAYER.maxHp, p.hp + HERB_HEAL);
    log(`You chew the bitter herbs. (+${HERB_HEAL} HP, ${p.hp}/${PLAYER.maxHp})`);
    finishTurn();
  }

  function useRation() {
    const p = state.player;
    if (state.outcome || state.choice) return;
    if (p.rations <= 0) {
      log('No rations left.');
      return;
    }
    p.rations -= 1;
    p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + RATION_WARMTH);
    p.hp = Math.min(PLAYER.maxHp, p.hp + RATION_HEAL);
    log(`You eat by the trail. (+${RATION_WARMTH} warmth, +${RATION_HEAL} HP)`);
    finishTurn();
  }

  function throwStone(dx, dy) {
    const p = state.player;
    if (state.outcome || state.choice) return;
    if (p.stones <= 0) {
      log('No stones to throw.');
      return;
    }
    p.stones -= 1;
    let x = p.x;
    let y = p.y;
    for (let step = 0; step < 3; step += 1) {
      const nx = x + dx;
      const ny = y + dy;
      if (!passable(state.region, nx, ny, true)) break;
      if (enemyAt(state.region, nx, ny)) break;
      x = nx;
      y = ny;
    }
    let lured = 0;
    for (const enemy of state.regions[state.region].enemies) {
      const dist = Math.abs(enemy.x - x) + Math.abs(enemy.y - y);
      if ((enemy.kind === 'troll' || enemy.kind === 'goat') && dist <= 6) {
        enemy.distracted = { x, y, turns: 3 };
        lured += 1;
      }
    }
    log(lured > 0 ? `The stone clatters away — ${lured} beast${lured > 1 ? 's' : ''} turn${lured > 1 ? '' : 's'} toward it.` : 'The stone clatters into the dark. Nothing follows it.');
    finishTurn();
  }

  build();

  return {
    state,
    log,
    findPath,
    passable,
    enemyAt,
    move,
    wait() {
      if (state.outcome || state.choice) return;
      log('You catch your breath.');
      finishTurn();
    },
    useHerb,
    useRation,
    throwStone,
    resolveChoice,
    reset() {
      // A fresh mountain from the same seed: rebuild everything in place.
      const fresh = createWorld(seed);
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, fresh.state);
    },
  };
}

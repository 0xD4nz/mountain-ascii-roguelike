// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot (breadth-
// first search to the next objective, gear first, quest second, home last), so
// every frame is what a real game really looks like and the same seed always
// gives the same frame. No scene is staged by hand: the pilot plays, the game
// answers, and the screenshot is whatever happened.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_LIMIT = 600;
const RETURN_LIMIT = 1200;
const END_LIMIT = 3000;

/** Stall tracking: the distance to the current target, and how many turns it
 * has failed to shrink. A foe shadowing the player makes the path dance
 * without ever closing in; the stall breaker then goes and moves the foe. */
let stall = { targetKey: '', dist: Infinity, turns: 0 };

/** The autopilot's next objective, in priority order. */
function pickTarget(world) {
  const s = world.state;
  const p = s.player;
  const questTarget = findQuestTarget(world);
  // 0. A troll just outwitted is a closing window: take the gate now, unless
  // the quest itself is in this region.
  const hurried = s.regions[s.region].enemies.some((e) => e.kind === 'troll' && (e.distracted || e.pacified));
  if (hurried && !s.quest.done && (!questTarget || questTarget.region !== s.region)) {
    const up = s.regions[s.region].up;
    if (up) return { region: s.region, x: up.x, y: up.y, kind: 'gate' };
  }
  const needed = ['rope', 'torch', 'crampons', 'cloak', 'pickaxe'];
  // 1. Gear anywhere in the pass that the climb ahead needs, nearest first:
  // the rope in Region 2 matters in Region 5, so the search is not local.
  let bestGear = null;
  let bestGearDist = Infinity;
  for (let r = 0; r < 9; r += 1) {
    for (const item of s.regions[r].items) {
      if (needed.includes(item.kind) && !p.gear[item.kind]) {
        const dist = Math.abs(r - s.region);
        if (dist < bestGearDist) {
          bestGearDist = dist;
          bestGear = { region: r, x: item.x, y: item.y, kind: 'gear' };
        }
      }
    }
  }
  if (bestGear) return bestGear;
  for (const item of s.regions[s.region].items) {
    if (item.kind === 'stone' && p.stones < 3) return { region: s.region, x: item.x, y: item.y, kind: 'stone' };
  }
  // 1b. Hurt or cold and short of supplies: detour for the herbs and rations
  // in this region. Stocked already means no detour: the quest comes first.
  if ((p.hp <= 12 && p.herbs < 2) || (p.warmth <= 40 && p.rations < 2)) {
    for (const item of s.regions[s.region].items) {
      if (item.kind === 'herb' && p.hp <= 12 && p.herbs < 2) return { region: s.region, x: item.x, y: item.y, kind: 'herb' };
      if (item.kind === 'ration' && p.warmth <= 40 && p.rations < 2) return { region: s.region, x: item.x, y: item.y, kind: 'ration' };
    }
  }
  // 2. The quest itself.
  if (questTarget) return questTarget;
  // 3. Home, down the pass.
  if (s.quest.done) {
    if (s.region === 0) {
      const home = s.regions[0].home;
      return { region: 0, x: home.x, y: home.y, kind: 'home' };
    }
    const down = s.regions[s.region].down;
    return { region: s.region, x: down.x, y: down.y, kind: 'gate' };
  }
  // 4. Otherwise: climb toward the quest's region.
  const goalRegion = 8;
  if (s.region < goalRegion) {
    const up = s.regions[s.region].up;
    return { region: s.region, x: up.x, y: up.y, kind: 'gate' };
  }
  return null;
}

/** Where the quest is, nearest first across all nine regions. */
function findQuestTarget(world) {
  const s = world.state;
  if (s.quest.done) return null;
  if (s.questKey === 'relic') {
    const region = s.regions[8];
    for (let y = 0; y < region.tiles.length; y += 1) {
      for (let x = 0; x < region.tiles[y].length; x += 1) {
        if (region.tiles[y][x] === '$') return { region: 8, x, y, kind: 'shrine' };
      }
    }
    return null;
  }
  if (s.questKey === 'curse') {
    // A brazier is no target without a torch: the torch comes first.
    if (!s.player.gear.torch) return null;
    let best = null;
    for (let r = 0; r < 9; r += 1) {
      const region = s.regions[r];
      for (let y = 0; y < region.tiles.length; y += 1) {
        for (let x = 0; x < region.tiles[y].length; x += 1) {
          if (region.tiles[y][x] === '!') {
            if (!best || Math.abs(r - s.region) < Math.abs(best.region - s.region)) best = { region: r, x, y, kind: 'brazier' };
          }
        }
      }
    }
    return best;
  }
  if (s.questKey === 'beast') {
    const beast = s.regions[8].enemies.find((e) => e.kind === 'beast');
    if (beast) return { region: 8, x: beast.x, y: beast.y, kind: 'beast' };
  }
  return null;
}

/** One autopilot turn. Returns true when the run has ended. */
function autoStep(world) {
  const s = world.state;
  if (s.outcome) return true;
  if (s.choice) {
    const p = s.player;
    if (p.gear.rope) world.resolveChoice('3');
    else if (p.stones > 0) world.resolveChoice('4');
    else if (p.hp > 10) world.resolveChoice('1');
    else world.resolveChoice('2');
    return Boolean(s.outcome);
  }
  const p = s.player;
  if (p.hp <= 10 && p.herbs > 0) {
    world.useHerb();
    return Boolean(s.outcome);
  }
  if (p.warmth <= 25 && p.rations > 0) {
    world.useRation();
    return Boolean(s.outcome);
  }
  // A wraith beside you is a fight only when you must; with a torch it flees,
  // and any other foe is fought only when it blocks the only way. So the
  // path comes first here: the blocking-foe fallback below does the fighting.
  const target = pickTarget(world);
  if (!target) {
    world.wait();
    return Boolean(s.outcome);
  }
  // Stall breaker: if ten turns pass without closing on the target, a foe is
  // shadowing the path. Go and move the foe instead of dancing around it.
  const targetKey = `${target.region}:${target.x},${target.y}:${target.kind}`;
  const targetDist = Math.abs(target.x - p.x) + Math.abs(target.y - p.y) + (target.region !== s.region ? 100 : 0);
  if (targetKey !== stall.targetKey) {
    stall = { targetKey, dist: targetDist, turns: 0 };
  } else if (targetDist < stall.dist) {
    stall.dist = targetDist;
    stall.turns = 0;
  } else {
    stall.turns += 1;
  }
  if (stall.turns >= 10) {
    stall.turns = 0;
    const foeStep = stepToFoe(world, 12);
    if (foeStep) {
      world.move(foeStep[0], foeStep[1]);
      return Boolean(s.outcome);
    }
  }
  // The Beast is the target itself: strike it when it is on you.
  if (target.kind === 'beast') {
    const beast = s.regions[8].enemies.find((e) => e.kind === 'beast');
    if (beast && Math.abs(beast.x - p.x) + Math.abs(beast.y - p.y) === 1) {
      world.move(Math.sign(beast.x - p.x), Math.sign(beast.y - p.y));
      return Boolean(s.outcome);
    }
  }
  let dest = target;
  if (target.region !== s.region) {
    dest = target.region > s.region ? s.regions[s.region].up : s.regions[s.region].down;
  } else if (target.kind === 'beast') {
    // The beast's own tile is never a path: walk to its best neighbour.
    dest = bestNeighbour(world, target) ?? target;
  }
  const path = world.findPath(s.region, { x: p.x, y: p.y }, dest);
  if (path && path.length > 0) {
    const step = path[0];
    world.move(step.x - p.x, step.y - p.y);
    return Boolean(s.outcome);
  }
  if (path && path.length === 0) {
    // Standing on the destination itself (a gate climbed around, not through):
    // step to a neighbouring walkable tile so the next turn can re-enter it.
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (world.passable(s.region, nx, ny, true) && !world.enemyAt(s.region, nx, ny)) {
        world.move(dx, dy);
        return Boolean(s.outcome);
      }
    }
  }
  // No path: a foe blocks the only way. Walk up to the nearest one and bump it.
  const foeStep = stepToFoe(world);
  if (foeStep) {
    world.move(foeStep[0], foeStep[1]);
    return Boolean(s.outcome);
  }
  world.wait();
  return Boolean(s.outcome);
}

/** Of the walkable tiles beside `target`, the one with the shortest path. */
function bestNeighbour(world, target) {
  const s = world.state;
  const p = s.player;
  let best = null;
  let bestLength = Infinity;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const spot = { x: target.x + dx, y: target.y + dy };
    const path = world.findPath(s.region, { x: p.x, y: p.y }, spot);
    if (path && path.length < bestLength) {
      bestLength = path.length;
      best = spot;
    }
  }
  return best;
}

/** One step toward the nearest reachable foe within `maxDist` (a bump when
 * already beside it), or null. Foes are tried nearest first: the nearest one
 * may sit behind another foe's corridor, and the one that blocks the way is
 * the one worth engaging. */
function stepToFoe(world, maxDist = 40) {
  const s = world.state;
  const p = s.player;
  const foes = [...s.regions[s.region].enemies]
    .filter((e) => !e.pacified && !e.distracted)
    .map((e) => ({ e, dist: Math.abs(e.x - p.x) + Math.abs(e.y - p.y) }))
    .filter(({ dist }) => dist <= maxDist)
    .sort((a, b) => a.dist - b.dist);
  for (const { e, dist } of foes) {
    if (dist === 1) return [Math.sign(e.x - p.x), Math.sign(e.y - p.y)];
    const spot = bestNeighbour(world, e);
    if (!spot) continue;
    const path = world.findPath(s.region, { x: p.x, y: p.y }, spot);
    if (!path || path.length === 0) continue;
    return [path[0].x - p.x, path[0].y - p.y];
  }
  return null;
}

export { autoStep, pickTarget };

/**
 * Set `world` to the named scene (start, play, return or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  stall = { targetKey: '', dist: Infinity, turns: 0 };
  world.reset();
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    // Play until a troll opens its choice, or the limit: the frame is an
    // ordinary encounter with a real decision on screen.
    for (let index = 0; index < PLAY_LIMIT; index += 1) {
      if (world.state.choice) break;
      if (autoStep(world)) break;
    }
    return { screen: world.state.outcome ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'return') {
    // Play until the quest is done and the changed pass has been walked a
    // little: rubble, storm and the changed-pass banner on screen.
    for (let index = 0; index < RETURN_LIMIT; index += 1) {
      if (world.state.outcome) break;
      if (world.state.changed) {
        // Walk the changed pass a good way down (about two regions) so the
        // frame is mid-descent: rubble on the trail, the storm up, the
        // changed-pass banner in the panel — not the summit itself.
        for (let extra = 0; extra < 120 && !world.state.outcome; extra += 1) autoStep(world);
        break;
      }
      if (autoStep(world)) break;
    }
    return { screen: world.state.outcome ? SCREEN_OVER : SCREEN_PLAY };
  }
  // end: play the whole run out, win or lose, and show its outcome.
  for (let index = 0; index < END_LIMIT; index += 1) {
    if (autoStep(world)) break;
  }
  return { screen: SCREEN_OVER };
}

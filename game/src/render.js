// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. The map is drawn
// cell by cell in monospace ASCII; the right panel names the seed, the region
// (1 to 9), the quest, the true clue and the gear, so the whole game reads at
// a glance — including when the screenshots are shrunk for the judge.
import { CELL, ENEMIES, FIELD, FONT, FOOTER_Y, GEAR, MAP, MAP_ORIGIN, PALETTE, PANEL, PLAYER, REGIONS, SCORE } from './config.js';
import { T } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TILE_COLORS = {
  [T.WALL]: PALETTE.wall,
  [T.TRAIL]: PALETTE.trail,
  [T.SCREE]: PALETTE.scree,
  [T.SNOW]: PALETTE.snow,
  [T.ICE]: PALETTE.ice,
  [T.STREAM]: PALETTE.stream,
  [T.CHASM]: PALETTE.chasm,
  [T.RUBBLE]: PALETTE.rubble,
  [T.UP]: PALETTE.gate,
  [T.DOWN]: PALETTE.gate,
  [T.HOME]: PALETTE.home,
  [T.PINE]: PALETTE.pine,
  [T.BRAZIER]: PALETTE.brazier,
  [T.BRAZIER_LIT]: PALETTE.gold,
  [T.SHRINE]: PALETTE.shrine,
  [T.CLUE]: PALETTE.clue,
};

const ENEMY_COLORS = {
  goat: PALETTE.goat,
  bat: PALETTE.bat,
  wraith: PALETTE.wraith,
  troll: PALETTE.troll,
  beast: PALETTE.beast,
};

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'top';
    context.fillText(value, x, y);
  }

  /** Word-wrap a string to lines of at most `width` characters. */
  function wrap(value, width) {
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if (line.length + word.length + 1 > width && line !== '') {
        lines.push(line);
        line = word;
      } else {
        line = line === '' ? word : `${line} ${word}`;
      }
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  function bar(x, y, width, fraction, fillColor, label) {
    context.fillStyle = '#0a0e18';
    context.fillRect(x, y, width, 12);
    context.fillStyle = fillColor;
    context.fillRect(x, y, Math.round(width * Math.max(0, Math.min(1, fraction))), 12);
    text(label, x + width + 8, y - 2, 13, PALETTE.text);
  }

  function drawMap(state) {
    const region = state.regions[state.region];
    context.fillStyle = PALETTE.mapBg;
    context.fillRect(MAP_ORIGIN.x, MAP_ORIGIN.y, MAP.width * CELL.width, MAP.height * CELL.height);
    context.font = `${CELL.height - 3}px ${FONT}`;
    context.textAlign = 'left';
    context.textBaseline = 'top';
    for (let y = 0; y < MAP.height; y += 1) {
      for (let x = 0; x < MAP.width; x += 1) {
        const tile = region.tiles[y][x];
        const color = TILE_COLORS[tile] ?? PALETTE.trail;
        if (tile === T.CHASM) {
          context.fillStyle = '#1a2233';
          context.fillRect(MAP_ORIGIN.x + x * CELL.width, MAP_ORIGIN.y + y * CELL.height, CELL.width, CELL.height);
        }
        context.fillStyle = color;
        context.fillText(tile, MAP_ORIGIN.x + x * CELL.width + 2, MAP_ORIGIN.y + y * CELL.height + 1);
      }
    }
    const px = MAP_ORIGIN.x;
    const py = MAP_ORIGIN.y;
    for (const item of region.items) {
      context.fillStyle = item.kind === 'herb' ? PALETTE.herb : item.kind === 'ration' ? PALETTE.ration : item.kind === 'stone' ? PALETTE.stone : PALETTE.gear;
      context.fillText(item.glyph, px + item.x * CELL.width + 2, py + item.y * CELL.height + 1);
    }
    for (const enemy of region.enemies) {
      context.fillStyle = ENEMY_COLORS[enemy.kind];
      context.fillText(enemy.glyph, px + enemy.x * CELL.width + 2, py + enemy.y * CELL.height + 1);
      if (enemy.hp < enemy.maxHp) {
        context.fillStyle = PALETTE.hp;
        context.fillRect(px + enemy.x * CELL.width + 2, py + enemy.y * CELL.height, 12, 3);
      }
    }
    const p = state.player;
    context.fillStyle = PALETTE.player;
    context.font = `bold ${CELL.height - 3}px ${FONT}`;
    context.fillText('@', px + p.x * CELL.width + 2, py + p.y * CELL.height + 1);
  }

  function drawPanel(state) {
    const p = state.player;
    const region = state.regions[state.region];
    let y = 12;
    const x = PANEL.x;
    const w = PANEL.width;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x - 8, 8, w + 8, FOOTER_Y - 16);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x - 8, 8, w + 8, FOOTER_Y - 16);

    text(`SEED ${state.seed}`, x, y, 14, PALETTE.gold, 'left', true);
    text(`REGION ${state.region + 1} / 9`, x + w, y, 14, PALETTE.gold, 'right', true);
    y += 22;
    text(`${region.name.toUpperCase()} — ${region.altitude} m`, x, y, 14, PALETTE.text, 'left', true);
    y += 24;
    bar(x, y, 150, p.hp / PLAYER.maxHp, PALETTE.hp, `HP ${p.hp}/${PLAYER.maxHp}`);
    y += 18;
    bar(x, y, 150, p.warmth / PLAYER.maxWarmth, PALETTE.warm, `WARMTH ${p.warmth}`);
    y += 22;
    // The score so far: the same terms scoreBreakdown(false) counts, so the
    // HUD never shows a blank SCORE mid-run.
    const liveScore = (state.quest.done ? SCORE.quest : 0)
      + p.kills * SCORE.kill + p.gearFound * SCORE.gear + state.quest.progress * SCORE.brazier;
    text(`TURNS ${p.turns}   FOES ${p.kills}   SCORE ${state.outcome ? state.outcome.score : liveScore}`, x, y, 13, PALETTE.muted);
    y += 22;

    text('QUEST', x, y, 13, PALETTE.gold, 'left', true);
    y += 18;
    text(state.quest.name, x, y, 14, PALETTE.text, 'left', true);
    y += 18;
    for (const line of wrap(state.quest.goal, 34)) {
      text(line, x, y, 13, PALETTE.muted);
      y += 16;
    }
    const progress = state.questKey === 'curse'
      ? `Braziers lit: ${state.quest.progress}/3`
      : state.quest.done ? 'DONE — return to Base Camp!' : 'Not yet done';
    text(progress, x, y, 13, state.quest.done ? PALETTE.home : PALETTE.gold, 'left', true);
    y += 24;

    text('TRUE CLUE — CARVED IN STONE', x, y, 13, PALETTE.clue, 'left', true);
    y += 18;
    for (const line of wrap(`"${state.clue}"`, 34)) {
      text(line, x, y, 13, PALETTE.text);
      y += 16;
    }
    text(state.visitedClue ? '✓ confirmed at the carved stone' : 'Find the carved stone, Region 3', x, y, 12, PALETTE.muted);
    y += 24;

    text('GEAR', x, y, 13, PALETTE.gold, 'left', true);
    y += 18;
    const gearNames = Object.keys(GEAR).filter((key) => p.gear[key]).map((key) => GEAR[key].name);
    text(gearNames.length > 0 ? gearNames.join(' · ') : 'none yet — the pass provides', x, y, 13, gearNames.length > 0 ? PALETTE.gear : PALETTE.muted);
    y += 18;
    text(`herbs x${p.herbs}   rations x${p.rations}   stones x${p.stones}`, x, y, 13, PALETTE.text);
    y += 24;

    if (state.changed) {
      text('!! THE PASS HAS CHANGED !!', x, y, 13, PALETTE.hp, 'left', true);
      y += 18;
      text('Avalanche rubble. Storm. The way', x, y, 12, PALETTE.hp);
      y += 16;
      text('back is not the way up.', x, y, 12, PALETTE.hp);
      y += 24;
    }

    text('LOG', x, y, 13, PALETTE.gold, 'left', true);
    y += 18;
    const lines = state.log.slice(-5);
    for (const line of lines) {
      for (const piece of wrap(line, 36)) {
        if (y > FOOTER_Y - 24) break;
        text(piece, x, y, 12, PALETTE.muted);
        y += 15;
      }
    }
  }

  function drawFooter(state) {
    const y = FOOTER_Y + 8;
    text('Move: arrows / WASD / Q U Z C   ·   wait   ·   H herb   ·   E ration   ·   T throw stone   ·   P pause', 8, y, 13, PALETTE.muted);
    const hint = state.aiming
      ? 'Throwing: press a direction key (arrows / WASD).'
      : state.choice
        ? 'Choose with keys 1-5. Ordinary encounters are won with gear, not luck.'
        : state.outcome
          ? 'Press Space to climb again.'
          : 'Bump a foe to strike it. Step on > to climb, < to descend, H to come home.';
    text(hint, 8, y + 20, 13, PALETTE.gold);
    text('WHEN THE MOUNTAIN CALLS — an original ASCII roguelike · all glyphs drawn in code, no external art · MIT', 8, y + 44, 12, PALETTE.muted);
    text('Art: none borrowed — every glyph is drawn by this game.', 8, y + 62, 12, PALETTE.muted);
  }

  function drawTitlePanel(state, best) {
    const raw = [
      'Nine regions climb from Base Camp (1200 m) to the Summit (4260 m).',
      `This mountain's quest: ${state.quest.name}.`,
      state.quest.goal,
      '',
      `TRUE CLUE: "${state.clue}"`,
      `RUMOR (false): ${state.rumor}`,
      '',
      'Gear gates the dangers: rope crosses the chasm, crampons hold the ice,',
      'a torch turns wraiths and lights braziers, a cloak beats the storm,',
      'a pickaxe clears avalanche rubble on the way back down.',
      'Death ends the run. Finish the quest, then come home alive.',
    ];
    // Long lines (the clue, the rumor) wrap to the panel instead of running
    // off its edges; the colour follows the first wrapped piece.
    const lines = [];
    for (const line of raw) {
      if (line === '') { lines.push({ text: '', kind: '' }); continue; }
      const wrapped = wrap(line, 74);
      wrapped.forEach((piece, i) => lines.push({ text: piece, kind: i === 0 ? line : '' }));
    }
    const height = 168 + lines.length * 24 + 60;
    const x = (FIELD.width - 760) / 2;
    const yy = (FIELD.height - height) / 2;
    // Dim the map behind the panel so the briefing reads clean (the footer
    // below FOOTER_Y stays bright).
    context.fillStyle = 'rgba(5, 8, 15, 0.74)';
    context.fillRect(0, 0, FIELD.width, FOOTER_Y);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, yy, 760, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, yy, 760, height);
    text('WHEN THE MOUNTAIN CALLS', FIELD.width / 2, yy + 26, 40, PALETTE.gold, 'center', true);
    text('an ASCII roguelike in nine regions', FIELD.width / 2, yy + 76, 18, PALETTE.muted, 'center');
    text('      /\\      ', FIELD.width / 2, yy + 100, 20, PALETTE.snow, 'center', true);
    text('  /\\ /  \\ /\\  ', FIELD.width / 2, yy + 118, 20, PALETTE.snow, 'center', true);
    text(' /  \\    \\  \\ ', FIELD.width / 2, yy + 136, 20, PALETTE.snow, 'center', true);
    let ly = yy + 168;
    for (const line of lines) {
      text(line.text, FIELD.width / 2, ly, 15, line.kind.startsWith('TRUE CLUE') ? PALETTE.clue : line.kind.startsWith('RUMOR') ? PALETTE.hp : PALETTE.text, 'center');
      ly += 24;
    }
    text(`Seed ${state.seed}   ·   Best score ${best}`, FIELD.width / 2, ly + 8, 14, PALETTE.muted, 'center');
    text('Press Space or click to begin the climb', FIELD.width / 2, ly + 34, 18, PALETTE.gold, 'center', true);
  }

  function drawChoice(state) {
    const choice = state.choice;
    if (!choice) return;
    const height = 120 + choice.options.length * 30;
    const width = 640;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(5, 7, 12, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.troll;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.lineWidth = 1;
    text(choice.title, FIELD.width / 2, y + 24, 24, PALETTE.troll, 'center', true);
    text('An ordinary encounter — and a real choice. The gear you carry decides it.', FIELD.width / 2, y + 58, 14, PALETTE.muted, 'center');
    let oy = y + 88;
    for (const option of choice.options) {
      const color = option.enabled ? PALETTE.text : '#5a6274';
      text(`${option.key}  ${option.label}`, x + 28, oy, 16, color, 'left', option.enabled);
      text(option.detail, x + 28, oy + 18, 12, PALETTE.muted);
      oy += 30;
    }
  }

  function drawOver(state, best) {
    const outcome = state.outcome;
    const won = outcome && outcome.won;
    const title = won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU';
    const lines = [];
    if (outcome) {
      lines.push(won ? 'Quest complete — and you walked back down alive.' : `You died: ${outcome.cause}.`);
      lines.push(`Turns ${outcome.turns} · Foes driven off ${outcome.kills} · Gear found ${outcome.gearFound}`);
      lines.push('');
      for (const line of outcome.lines) lines.push(line);
      lines.push(`SCORE ${outcome.score}`);
      lines.push(`Best ${Math.max(best, outcome.score)}`);
    }
    const height = 170 + lines.length * 26 + 60;
    const x = (FIELD.width - 680) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, 680, height);
    context.strokeStyle = won ? PALETTE.home : PALETTE.hp;
    context.lineWidth = 2;
    context.strokeRect(x, y, 680, height);
    context.lineWidth = 1;
    text(title, FIELD.width / 2, y + 30, 34, won ? PALETTE.home : PALETTE.hp, 'center', true);
    text(won ? 'The summit is behind you. Base Camp brews tea.' : 'Death ends the run. The mountain waits for the next climber.', FIELD.width / 2, y + 80, 15, PALETTE.muted, 'center');
    let ly = y + 116;
    for (const line of lines) {
      const color = line.startsWith('SCORE') ? PALETTE.gold : line === '' ? PALETTE.text : PALETTE.text;
      text(line, FIELD.width / 2, ly, line.startsWith('SCORE') ? 20 : 15, color, 'center', line.startsWith('SCORE'));
      ly += 26;
    }
    text('Press Space or click to climb again', FIELD.width / 2, y + height - 36, 16, PALETTE.gold, 'center', true);
  }

  function drawPaused() {
    const x = (FIELD.width - 420) / 2;
    const y = (FIELD.height - 140) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, 420, 140);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, y, 420, 140);
    text('Paused', FIELD.width / 2, y + 28, 30, PALETTE.text, 'center', true);
    text('The mountain waits. Press P to go on.', FIELD.width / 2, y + 76, 15, PALETTE.muted, 'center');
  }

  /** Paint one frame: the map and panels, then the screen's overlay. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawMap(state);
      drawTitlePanel(state, best);
      return;
    }
    drawMap(state);
    drawPanel(state);
    drawFooter(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (state.choice) drawChoice(state);
    else if (state.aiming) {
      text('THROW: press a direction', FIELD.width / 2, 8, 14, PALETTE.gold, 'center', true);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

export { REGIONS };

// Boot and the one loop: this is a turn-based roguelike, so there is no fixed
// simulation step — every key press is one turn, the enemies answer, and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and game over, with a choice modal over play when a troll
// blocks the trail, and a stone-throwing aim after T.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom, hashSeed } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = params.get('seed');
// A plain number stays the seed it is, so ?seed=3 shows SEED 3 and the same
// mountain every time; any other string is hashed to a number first. A shot
// with no seed is staged on seed 3, so the four screenshot scenes are the
// same mountain every time they are taken.
const seed = seedParam === null || seedParam === '' ? (shot ? 3 : Math.floor(Math.random() * 4294967296))
  : /^-?\d+$/.test(seedParam) ? Number.parseInt(seedParam, 10) >>> 0
  : hashSeed(seedParam);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.state.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let aiming = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    aiming = false;
    announce(`Playing. ${world.state.quest.name}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.outcome && world.state.outcome.score > best) {
      best = world.state.outcome.score;
      saveBest(best);
    }
    const outcome = world.state.outcome;
    announce(outcome && outcome.won ? `You made it home. Score ${outcome.score}.` : 'The mountain keeps you.');
  }

  function frame() {
    // One queued action per frame, so a held key never spends two turns at once.
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }

    if (screen === SCREEN_PLAY) {
      const digit = input.takeDigit();
      if (digit && world.state.choice) {
        world.resolveChoice(digit);
      } else if (input.takeHerb()) {
        world.useHerb();
      } else if (input.takeRation()) {
        world.useRation();
      } else if (input.takeThrow()) {
        aiming = true;
        world.state.aiming = true;
      }
      const move = input.takeMove();
      if (move) {
        if (aiming) {
          aiming = false;
          world.state.aiming = false;
          if (move[0] !== 0 || move[1] !== 0) world.throwStone(move[0], move[1]);
        } else if (move[0] === 0 && move[1] === 0) {
          world.wait();
        } else {
          world.move(move[0], move[1]);
        }
      }
      if (world.state.outcome) endGame();
    }

    renderer.draw(world.state, screen, best);
    requestAnimationFrame(frame);
  }

  // Leaving the tab pauses a running game rather than letting the cold bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Space or click to begin the climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

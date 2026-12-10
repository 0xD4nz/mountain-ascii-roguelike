// Keyboard input. Held keys are not used: this is a turn-based roguelike, so
// every key press is one turn, queued as an action and taken once by the loop,
// so a press between two frames is never lost and never counted twice.
// Arrows / WASD / vi keys move (Q U Z C and Y B N for diagonals; H and E are
// kept for herbs and rations), . waits, H uses herbs, E eats rations, T throws
// digits answer a choice, Space / Enter confirms, P pauses.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
  KeyQ: [-1, -1], KeyY: [-1, -1],
  KeyU: [1, -1],
  KeyZ: [-1, 1], KeyB: [-1, 1],
  KeyC: [1, 1], KeyN: [1, 1],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const WAIT = new Set(['Period', 'Numpad5']);
const HERB = new Set(['KeyH']);
const RATION = new Set(['KeyR']);
const THROW = new Set(['KeyT']);

export function createInput() {
  let actions = 0;
  const moves = [];
  const digits = [];
  let herb = false;
  let ration = false;
  let throwing = false;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (MOVES[event.code]) {
      moves.push(MOVES[event.code]);
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
    } else if (WAIT.has(event.code)) {
      moves.push([0, 0]);
    } else if (HERB.has(event.code)) {
      herb = true;
    } else if (RATION.has(event.code)) {
      ration = true;
    } else if (THROW.has(event.code)) {
      throwing = true;
    } else if (/^Digit[1-9]$/.test(event.code)) {
      digits.push(event.code.slice(5));
    } else {
      return;
    }
    event.preventDefault();
  });

  return {
    /** One queued move (or [0,0] for wait), or null. */
    takeMove() {
      return moves.shift() ?? null;
    },
    /** One queued choice digit, or null. */
    takeDigit() {
      return digits.shift() ?? null;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeHerb() {
      const taken = herb;
      herb = false;
      return taken;
    },
    takeRation() {
      const taken = ration;
      ration = false;
      return taken;
    },
    takeThrow() {
      const taken = throwing;
      throwing = false;
      return taken;
    },
  };
}

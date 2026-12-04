// Keyboard and mouse, nothing else: WASD/arrows to thrust and turn, E to scan,
// F to dock/harvest/rescue, Tab for the star chart, M mute, P pause, R restart,
// H help. Clicking a world sets the autopilot; clicking empty space clears it.
// The input object is plain state the world reads each step.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_SCAN = 'scan';
export const ACTION_INTERACT = 'interact';
export const ACTION_CHART = 'chart';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';
export const ACTION_HELP = 'help';
export const ACTION_REFUEL = 'refuel';
export const ACTION_REPAIR = 'repair';
export const ACTION_SELL = 'sell';

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  e: ACTION_SCAN,
  E: ACTION_SCAN,
  f: ACTION_INTERACT,
  F: ACTION_INTERACT,
  Tab: ACTION_CHART,
  m: ACTION_MUTE,
  M: ACTION_MUTE,
  r: ACTION_RESTART,
  R: ACTION_RESTART,
  h: ACTION_HELP,
  H: ACTION_HELP,
};

export function createInput(canvas, onAction) {
  const held = {
    up: false, down: false, left: false, right: false, thrust: false,
  };
  let click = null;

  function keyDown(event) {
    const action = KEY_ACTIONS[event.key];
    if (action === ACTION_CHART) { event.preventDefault(); onAction(action); return; }
    if (action) { event.preventDefault(); onAction(action); return; }
    switch (event.key) {
      case 'ArrowUp': case 'w': case 'W': held.up = true; break;
      case 'ArrowDown': case 's': case 'S': held.down = true; break;
      case 'ArrowLeft': case 'a': case 'A': held.left = true; break;
      case 'ArrowRight': case 'd': case 'D': held.right = true; break;
      case 'Shift': held.thrust = true; break;
      default: break;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
  }

  function keyUp(event) {
    switch (event.key) {
      case 'ArrowUp': case 'w': case 'W': held.up = false; break;
      case 'ArrowDown': case 's': case 'S': held.down = false; break;
      case 'ArrowLeft': case 'a': case 'A': held.left = false; break;
      case 'ArrowRight': case 'd': case 'D': held.right = false; break;
      case 'Shift': held.thrust = false; break;
      default: break;
    }
  }

  function mouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function blur() {
    held.up = false; held.down = false; held.left = false; held.right = false; held.thrust = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', blur);
  canvas.addEventListener('mousedown', mouseDown);

  return {
    held,
    /** The last click in logical canvas pixels, cleared when read. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
  };
}

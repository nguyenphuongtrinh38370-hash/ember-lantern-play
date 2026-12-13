// input.js — keyboard and mouse, read as one state. The game polls it once
// per frame: keys become edge-triggered actions, clicks become a point the
// screens test against their buttons and cards.

export const ACTION_CONFIRM = 1;
export const ACTION_END_TURN = 2;
export const ACTION_DECK = 4;
export const ACTION_MUTE = 8;
export const ACTION_ESCAPE = 16;

/** Map a physical key to an action bit (or 0 for none). */
function keyAction(code) {
  if (code === 'Enter' || code === 'Space') return ACTION_CONFIRM;
  if (code === 'KeyE') return ACTION_END_TURN;
  if (code === 'KeyD') return ACTION_DECK;
  if (code === 'KeyM') return ACTION_MUTE;
  if (code === 'Escape') return ACTION_ESCAPE;
  return 0;
}

/** A hand-card hotkey: Digit1..Digit7 play that card. */
export function keyCardIndex(code) {
  if (code.startsWith('Digit')) {
    const n = Number(code.slice(5));
    if (n >= 1 && n <= 7) return n - 1;
  }
  return -1;
}

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let click = null;
  let mouse = { x: -1, y: -1 };

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    pressed.add(event.code);
    // Space scrolls the page; the game owns it.
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  function onMouseDown(event) {
    onMouseMove(event);
    click = { x: mouse.x, y: mouse.y, button: event.button };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** Edge-triggered actions since the last call (clears them). */
    takeActions() {
      let actions = 0;
      for (const code of pressed) actions |= keyAction(code);
      pressed.clear();
      return actions;
    },
    /** The hand-card hotkey pressed since the last call, or -1. */
    takeCardKey() {
      for (const code of pressed) {
        const index = keyCardIndex(code);
        if (index >= 0) {
          pressed.delete(code);
          return index;
        }
      }
      return -1;
    },
    /** The click since the last call, or null. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    mouse() {
      return mouse;
    },
    isHeld(code) {
      return held.has(code);
    },
  };
}

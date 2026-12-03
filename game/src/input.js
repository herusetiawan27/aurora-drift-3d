// input.js — one unified input state fed by the keyboard and by on-screen
// touch buttons (pointer events, multi-touch). The rest of the game only
// ever reads this state, never the devices directly.

export function createInputState() {
  return {
    steer: 0, throttle: 0, brake: 0, drift: false,
    startPressed: false, pausePressed: false, restartPressed: false, mutePressed: false,
    keys: {},
    touch: { left: false, right: false, gas: false, brake: false, drift: false },
  };
}

export function bindKeyboard(input) {
  const down = (event) => {
    input.keys[event.code] = true;
    if (event.code === 'Enter') input.startPressed = true;
    if (event.code === 'KeyP' || event.code === 'Escape') input.pausePressed = true;
    if (event.code === 'KeyR') input.restartPressed = true;
    if (event.code === 'KeyM') input.mutePressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    refreshAxes(input);
  };
  const up = (event) => {
    input.keys[event.code] = false;
    refreshAxes(input);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

function refreshAxes(input) {
  const k = input.keys;
  const t = input.touch;
  const left = k['ArrowLeft'] || k['KeyA'] || t.left;
  const right = k['ArrowRight'] || k['KeyD'] || t.right;
  input.steer = (left ? -1 : 0) + (right ? 1 : 0);
  input.throttle = (k['ArrowUp'] || k['KeyW'] || t.gas) ? 1 : 0;
  input.brake = (k['ArrowDown'] || k['KeyS'] || t.brake) ? 1 : 0;
  input.drift = Boolean(k['Space'] || t.drift);
}

// Wires the DOM touch buttons (present only on touch devices) into the
// same state. Each button tracks its own pointer so gas + steer combine.
export function bindTouchControls(input, root) {
  if (!root) return;
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (!isTouch) {
    root.style.display = 'none';
    return;
  }
  root.style.display = 'block';
  const bind = (selector, on, off) => {
    const el = root.querySelector(selector);
    if (!el) return;
    const start = (event) => {
      event.preventDefault();
      el.setPointerCapture(event.pointerId);
      el.classList.add('active');
      on();
      refreshAxes(input);
    };
    const end = (event) => {
      event.preventDefault();
      el.classList.remove('active');
      off();
      refreshAxes(input);
    };
    el.addEventListener('pointerdown', start);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
  bind('[data-touch="left"]', () => (input.touch.left = true), () => (input.touch.left = false));
  bind('[data-touch="right"]', () => (input.touch.right = true), () => (input.touch.right = false));
  bind('[data-touch="gas"]', () => (input.touch.gas = true), () => (input.touch.gas = false));
  bind('[data-touch="brake"]', () => (input.touch.brake = true), () => (input.touch.brake = false));
  bind('[data-touch="drift"]', () => (input.touch.drift = true), () => (input.touch.drift = false));
  const startButton = root.querySelector('[data-touch="start"]');
  if (startButton) {
    startButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      input.startPressed = true;
    });
  }
}

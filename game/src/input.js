// Keyboard and mouse capture. Held directions form a stack so the most
// recent key wins and releasing it falls back to the one before — the
// keeper never feels stuck between two keys.

import { DIRECTIONS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./config.js";

const KEY_TO_DIRECTION = {
  KeyW: DIRECTIONS.north,
  ArrowUp: DIRECTIONS.north,
  KeyS: DIRECTIONS.south,
  ArrowDown: DIRECTIONS.south,
  KeyA: DIRECTIONS.west,
  ArrowLeft: DIRECTIONS.west,
  KeyD: DIRECTIONS.east,
  ArrowRight: DIRECTIONS.east,
};

const KEY_TO_ACTION = {
  Space: "bell",
  KeyP: "pause",
  KeyH: "help",
  KeyM: "mute",
  Enter: "confirm",
  NumpadEnter: "confirm",
  KeyR: "restart",
};

export function attachInput(canvas, handlers) {
  const heldStack = [];
  let dashHeld = false;

  function pressDirection(direction) {
    const existing = heldStack.indexOf(direction);
    if (existing >= 0) heldStack.splice(existing, 1);
    heldStack.push(direction);
    if (handlers.onDirectionPressed) handlers.onDirectionPressed(direction);
  }

  function releaseDirection(direction) {
    const existing = heldStack.indexOf(direction);
    if (existing >= 0) heldStack.splice(existing, 1);
  }

  function toLogicalPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    };
  }

  window.addEventListener("keydown", (event) => {
    if (handlers.onAnyGesture) handlers.onAnyGesture();
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
      dashHeld = true;
      return;
    }
    const direction = KEY_TO_DIRECTION[event.code];
    if (direction) {
      event.preventDefault();
      if (!event.repeat) pressDirection(direction);
      return;
    }
    const action = KEY_TO_ACTION[event.code];
    if (action) {
      event.preventDefault();
      if (!event.repeat && handlers.onAction) handlers.onAction(action);
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
      dashHeld = false;
      return;
    }
    const direction = KEY_TO_DIRECTION[event.code];
    if (direction) releaseDirection(direction);
  });

  window.addEventListener("blur", () => {
    heldStack.length = 0;
    dashHeld = false;
  });

  canvas.addEventListener("mousemove", (event) => {
    const point = toLogicalPoint(event);
    if (handlers.onHover) handlers.onHover(point.x, point.y);
  });

  canvas.addEventListener("mouseleave", () => {
    if (handlers.onHoverLeave) handlers.onHoverLeave();
  });

  canvas.addEventListener("mousedown", (event) => {
    if (handlers.onAnyGesture) handlers.onAnyGesture();
    const point = toLogicalPoint(event);
    if (handlers.onClick) handlers.onClick(point.x, point.y);
  });

  return {
    heldDirection() {
      return heldStack.length > 0 ? heldStack[heldStack.length - 1] : null;
    },
    isDashHeld() {
      return dashHeld;
    },
    clearHeld() {
      heldStack.length = 0;
      dashHeld = false;
    },
  };
}

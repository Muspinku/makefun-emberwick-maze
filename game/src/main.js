// Emberwick entry point: owns the run state, the update loop, movement,
// wraith patrols, the bell, floor transitions and screen composition.
// Rendering, input, audio and staging live in their own modules.

import {
  BELL_COOLDOWN_SECONDS,
  BELL_POINTER_SECONDS,
  BELL_REVEAL_RADIUS,
  BRAZIER_REFILL,
  BRAZIER_REKINDLE_SECONDS,
  DASH_FLAME_PER_SECOND,
  DASH_SPEED_MULTIPLIER,
  DIRECTION_LIST,
  FLAME_MAX,
  INVULNERABLE_SECONDS,
  LANTERN_REVEAL_RADIUS,
  MEDAL_CATALOG,
  PLAYER_SPEED_CELLS,
  SEALS_PER_FLOOR,
  TILE_SIZE,
  TOTAL_FLOORS,
  VIEWPORT,
  WRAITH_CATCH_RANGE,
  WRAITH_FLAME_PENALTY,
  WRAITH_TIME_PENALTY_SECONDS,
  WRAITH_VISION_HALF_ANGLE,
} from "./config.js";
import { createAudioEngine } from "./audio.js";
import {
  drawFloorClearBanner,
  drawGameOverPanel,
  drawHelpOverlay,
  drawHudBar,
  drawPausedOverlay,
  drawTitleScreen,
  drawVictoryPanel,
} from "./hud.js";
import { attachInput } from "./input.js";
import { canStepBetween } from "./maze-gen.js";
import { drawFogMinimap } from "./minimap.js";
import { cellKey, findPathAStar } from "./pathfind.js";
import { createSeededRandom, dailySeedString, hashSeedString } from "./random.js";
import { drawGameScene, screenToCell } from "./render.js";
import { applyShotStaging } from "./shots.js";
import { createFloorData, createPlayer, exploredPercent } from "./world.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const audio = createAudioEngine();

const params = new URLSearchParams(window.location.search);
const seedStr = params.get("seed") || dailySeedString();
const shotName = params.get("shot");

const state = {
  mode: "title",
  modeBeforeHelp: "title",
  shotMode: false,
  seedStr,
  seedNumber: hashSeedString(seedStr),
  visualTime: 0,
  realSeconds: 0,
  time: 0,
  steps: 0,
  totalSteps: 0,
  flame: FLAME_MAX,
  floorIndex: 0,
  floorName: "",
  flameDrainPerSecond: 1,
  maze: null,
  spawn: { x: 1, y: 1 },
  door: { x: 0, y: 0 },
  gate: { x: 0, y: 0 },
  seals: [],
  braziers: [],
  wraiths: [],
  player: null,
  explored: new Set(),
  exploredPct: 0,
  sealsCollected: 0,
  totalSeals: 0,
  gateOpen: false,
  objective: "",
  camera: { x: 0, y: 0 },
  pathPreview: [],
  autoPath: [],
  hoverCell: null,
  lastPreviewAnchorKey: "",
  bellCooldownSeconds: 0,
  bellRing: { active: false, radius: 0 },
  bellPointerSeconds: 0,
  bellUses: 0,
  invulnerableSeconds: 0,
  wraithHits: 0,
  braziersUsed: 0,
  dashSeconds: 0,
  particles: [],
  floaters: [],
  particleRng: createSeededRandom(hashSeedString(seedStr) ^ 0x51ab3c9d),
  patrolRng: createSeededRandom(hashSeedString(seedStr) ^ 0x27d4eb2d),
  shake: 0,
  damageFlash: 0,
  bannerSeconds: 0,
  bufferedDirection: null,
  bufferedAt: -10,
  lockedHintAt: -10,
  ambientParticleDebt: 0,
  muted: false,
  medals: [],
  grade: "",
};

function refreshDerived() {
  state.exploredPct = exploredPercent(state);
  if (state.sealsCollected < SEALS_PER_FLOOR) {
    state.objective = `Find the Ember Seals ${state.sealsCollected}/${SEALS_PER_FLOOR} — braziers refill your flame`;
  } else {
    state.objective = "The Floodgate is open — reach the Dawn Door";
  }
}

function revealAround(centerX, centerY, radius) {
  const minX = Math.max(0, Math.floor(centerX - radius));
  const maxX = Math.min(state.maze.cols - 1, Math.ceil(centerX + radius));
  const minY = Math.max(0, Math.floor(centerY - radius));
  const maxY = Math.min(state.maze.rows - 1, Math.ceil(centerY + radius));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x - centerX, y - centerY);
      if (distance <= radius) state.explored.add(cellKey(x, y));
    }
  }
  refreshDerived();
}

function clampCameraAxis(desired, mazeSize, viewSize) {
  if (mazeSize <= viewSize) return (mazeSize - viewSize) / 2;
  return Math.max(0, Math.min(mazeSize - viewSize, desired));
}

function cameraTargetFor(gridX, gridY) {
  const viewCols = VIEWPORT.width / TILE_SIZE;
  const viewRows = VIEWPORT.height / TILE_SIZE;
  return {
    x: clampCameraAxis(gridX - viewCols / 2, state.maze.cols, viewCols),
    y: clampCameraAxis(gridY - viewRows / 2, state.maze.rows, viewRows),
  };
}

function snapCameraToPlayer() {
  state.camera = cameraTargetFor(state.player.gx, state.player.gy);
}

function centerCameraOnMaze() {
  state.camera = cameraTargetFor(state.maze.cols / 2, state.maze.rows / 2);
}

function loadFloor(floorIndex) {
  const floor = createFloorData(state.seedNumber, floorIndex);
  state.floorIndex = floor.floorIndex;
  state.floorName = floor.floorName;
  state.flameDrainPerSecond = floor.flameDrainPerSecond;
  state.maze = floor.maze;
  state.spawn = floor.spawn;
  state.door = floor.door;
  state.gate = floor.gate;
  state.seals = floor.seals;
  state.braziers = floor.braziers;
  state.wraiths = floor.wraiths;
  state.patrolRng = floor.patrolRng;
  state.player = createPlayer(floor.spawn);
  state.explored = new Set();
  state.sealsCollected = 0;
  state.gateOpen = false;
  state.steps = 0;
  state.pathPreview = [];
  state.autoPath = [];
  state.hoverCell = null;
  state.lastPreviewAnchorKey = "";
  state.bellCooldownSeconds = 0;
  state.bellRing = { active: false, radius: 0 };
  state.bellPointerSeconds = 0;
  state.invulnerableSeconds = 0;
  revealAround(state.spawn.x, state.spawn.y, LANTERN_REVEAL_RADIUS);
  snapCameraToPlayer();
  refreshDerived();
}

function resetRun() {
  state.time = 0;
  state.totalSteps = 0;
  state.totalSeals = 0;
  state.flame = FLAME_MAX;
  state.wraithHits = 0;
  state.bellUses = 0;
  state.braziersUsed = 0;
  state.dashSeconds = 0;
  state.medals = [];
  state.grade = "";
  state.particles = [];
  state.floaters = [];
  state.shake = 0;
  state.damageFlash = 0;
  loadFloor(0);
  state.mode = "playing";
  addFloater(state.player.gx, state.player.gy - 0.9, state.floorName, "#c9f4f7", 2.2);
}

function addFloater(gridX, gridY, text, color, life = 1.5) {
  state.floaters.push({ x: gridX, y: gridY, text, color, life });
}

function burstParticles(gridX, gridY, color, count, speed = 1.6) {
  const rng = state.particleRng;
  for (let i = 0; i < count; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const velocity = rng.range(0.3, speed);
    state.particles.push({
      x: gridX,
      y: gridY,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.55,
      life: rng.range(0.45, 1.15),
      maxLife: 1.15,
      size: rng.range(1.6, 3.6),
      color,
      alpha: rng.range(0.55, 1),
    });
  }
  if (state.particles.length > 260) {
    state.particles.splice(0, state.particles.length - 260);
  }
}

function lockedCellKeys() {
  const blocked = new Set();
  if (!state.gateOpen) blocked.add(cellKey(state.gate.x, state.gate.y));
  if (state.sealsCollected < SEALS_PER_FLOOR) blocked.add(cellKey(state.door.x, state.door.y));
  return blocked;
}

function playerAnchorCell() {
  return state.player.moving
    ? { x: state.player.tx, y: state.player.ty }
    : { x: state.player.cx, y: state.player.cy };
}

function previewPathTo(cell) {
  if (!cell || cell.x < 0 || cell.y < 0 || cell.x >= state.maze.cols || cell.y >= state.maze.rows) {
    state.pathPreview = [];
    return [];
  }
  const path = findPathAStar(state.maze, playerAnchorCell(), cell, lockedCellKeys());
  state.pathPreview = path;
  state.lastPreviewAnchorKey = cellKey(playerAnchorCell().x, playerAnchorCell().y);
  return path;
}

function directionToward(fromCell, toCell) {
  return DIRECTION_LIST.find(
    (direction) => fromCell.x + direction.x === toCell.x && fromCell.y + direction.y === toCell.y,
  );
}

function tryStartStep(direction) {
  const player = state.player;
  const targetX = player.cx + direction.x;
  const targetY = player.cy + direction.y;
  if (!canStepBetween(state.maze, player.cx, player.cy, direction)) return false;
  const targetKey = cellKey(targetX, targetY);
  if (lockedCellKeys().has(targetKey)) {
    if (state.realSeconds - state.lockedHintAt > 1.6) {
      state.lockedHintAt = state.realSeconds;
      addFloater(player.gx, player.gy - 0.9, "Sealed — gather the Ember Seals", "#ffd166", 1.5);
      audio.playClick();
    }
    return false;
  }
  player.tx = targetX;
  player.ty = targetY;
  player.moving = true;
  player.dirX = direction.x;
  player.dirY = direction.y;
  return true;
}

function decideNextStep(input) {
  const player = state.player;
  const held = input.heldDirection();
  const bufferedFresh =
    state.bufferedDirection && state.realSeconds - state.bufferedAt < 0.45
      ? state.bufferedDirection
      : null;
  const manual = bufferedFresh || held;
  if (manual) {
    state.autoPath = [];
    if (tryStartStep(manual)) {
      if (bufferedFresh) state.bufferedDirection = null;
      return true;
    }
    if (held && held !== manual && tryStartStep(held)) return true;
    return false;
  }
  while (
    state.autoPath.length > 0 &&
    state.autoPath[0].x === player.cx &&
    state.autoPath[0].y === player.cy
  ) {
    state.autoPath.shift();
  }
  if (state.autoPath.length > 0) {
    const direction = directionToward(player, state.autoPath[0]);
    if (direction && tryStartStep(direction)) return true;
    state.autoPath = [];
  }
  return false;
}

function onEnterCell() {
  const player = state.player;
  revealAround(player.cx, player.cy, LANTERN_REVEAL_RADIUS);

  const seal = state.seals.find((item) => !item.taken && item.x === player.cx && item.y === player.cy);
  if (seal) {
    seal.taken = true;
    state.sealsCollected += 1;
    state.totalSeals += 1;
    burstParticles(player.gx, player.gy, "#ffb347", 26, 2.1);
    addFloater(player.gx, player.gy - 0.95, `Ember Seal ${state.sealsCollected}/${SEALS_PER_FLOOR}`, "#ffd166", 1.8);
    audio.playSeal();
    if (state.sealsCollected >= SEALS_PER_FLOOR && !state.gateOpen) {
      state.gateOpen = true;
      revealAround(state.gate.x, state.gate.y, 2);
      revealAround(state.door.x, state.door.y, 2);
      addFloater(player.gx, player.gy - 1.55, "The Floodgate is open!", "#9fe8b0", 2.4);
      audio.playGateOpen();
    }
    refreshDerived();
  }

  const brazier = state.braziers.find((item) => item.x === player.cx && item.y === player.cy);
  if (brazier && state.time >= brazier.readyAt) {
    brazier.readyAt = state.time + BRAZIER_REKINDLE_SECONDS;
    state.flame = Math.min(FLAME_MAX, state.flame + BRAZIER_REFILL);
    state.braziersUsed += 1;
    burstParticles(player.gx, player.gy - 0.2, "#ff7a4d", 20, 1.7);
    addFloater(player.gx, player.gy - 0.95, `+${BRAZIER_REFILL} flame`, "#9fe8b0", 1.6);
    audio.playBrazier();
  }

  if (player.cx === state.door.x && player.cy === state.door.y && state.gateOpen) {
    if (state.floorIndex < TOTAL_FLOORS - 1) {
      state.mode = "floorclear";
      state.bannerSeconds = 1.8;
      state.autoPath = [];
      burstParticles(player.gx, player.gy, "#fff3c4", 40, 2.4);
      audio.playDoorChord();
    } else {
      finishVictory();
    }
  }
}

function updatePlayerMovement(dt, input) {
  const player = state.player;
  const held = input.heldDirection();

  // Instant reversal keeps the keeper feeling responsive mid-corridor.
  if (
    player.moving &&
    held &&
    held.x === -player.dirX &&
    held.y === -player.dirY &&
    (held.x !== 0 || held.y !== 0)
  ) {
    const originX = player.cx;
    const originY = player.cy;
    player.cx = player.tx;
    player.cy = player.ty;
    player.tx = originX;
    player.ty = originY;
    player.dirX = held.x;
    player.dirY = held.y;
    state.autoPath = [];
    state.bufferedDirection = null;
  }

  const dashing = input.isDashHeld() && (player.moving || held || state.autoPath.length > 0);
  if (dashing && player.moving) {
    state.flame -= DASH_FLAME_PER_SECOND * dt;
    state.dashSeconds += dt;
    if (state.particleRng.chance(0.55)) {
      state.particles.push({
        x: player.gx - player.dirX * 0.3,
        y: player.gy - player.dirY * 0.3,
        vx: -player.dirX * 0.7,
        vy: -player.dirY * 0.7 - 0.3,
        life: 0.5,
        maxLife: 0.5,
        size: 2.6,
        color: "#ffb347",
        alpha: 0.8,
      });
    }
  }

  const speed = PLAYER_SPEED_CELLS * (dashing ? DASH_SPEED_MULTIPLIER : 1);
  let distanceLeft = speed * dt;
  let guard = 0;
  while (distanceLeft > 0 && guard < 6) {
    guard += 1;
    if (!player.moving) {
      if (!decideNextStep(input)) break;
    }
    const targetGx = player.tx + 0.5;
    const targetGy = player.ty + 0.5;
    const remaining = Math.hypot(targetGx - player.gx, targetGy - player.gy);
    if (remaining <= distanceLeft) {
      player.gx = targetGx;
      player.gy = targetGy;
      player.cx = player.tx;
      player.cy = player.ty;
      player.moving = false;
      distanceLeft -= remaining;
      state.steps += 1;
      state.totalSteps += 1;
      player.stepParity += 1;
      audio.playFootstep();
      onEnterCell();
      if (state.mode !== "playing") break;
    } else {
      player.gx += ((targetGx - player.gx) / remaining) * distanceLeft;
      player.gy += ((targetGy - player.gy) / remaining) * distanceLeft;
      distanceLeft = 0;
    }
  }
}

function chooseWraithPatrol(wraith) {
  const blocked = new Set([cellKey(state.gate.x, state.gate.y), cellKey(state.door.x, state.door.y)]);
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const target = {
      x: state.patrolRng.nextInt(0, state.maze.cols - 1),
      y: state.patrolRng.nextInt(0, state.maze.rows - 1),
    };
    const path = findPathAStar(state.maze, { x: wraith.cx, y: wraith.cy }, target, blocked);
    if (path.length >= 5 && path.length <= 18) {
      wraith.path = path.slice(1);
      return;
    }
  }
  wraith.waitSeconds = 0.8;
}

function updateWraithPatrol(wraith, dt) {
  if (wraith.waitSeconds > 0) {
    wraith.waitSeconds -= dt;
    return;
  }
  if (wraith.path.length === 0) {
    chooseWraithPatrol(wraith);
    if (wraith.path.length === 0) return;
  }
  const next = wraith.path[0];
  if (Math.abs(next.x - wraith.cx) + Math.abs(next.y - wraith.cy) !== 1) {
    wraith.path = [];
    wraith.moving = false;
    return;
  }
  wraith.tx = next.x;
  wraith.ty = next.y;
  wraith.moving = true;
  wraith.dirX = Math.sign(next.x - wraith.cx) || wraith.dirX;
  wraith.dirY = Math.sign(next.y - wraith.cy);
  if (next.x !== wraith.cx) wraith.dirY = 0;
  if (next.y !== wraith.cy) wraith.dirX = 0;

  const targetGx = next.x + 0.5;
  const targetGy = next.y + 0.5;
  const remaining = Math.hypot(targetGx - wraith.gx, targetGy - wraith.gy);
  const travel = wraith.speed * dt;
  if (remaining <= travel) {
    wraith.gx = targetGx;
    wraith.gy = targetGy;
    wraith.cx = next.x;
    wraith.cy = next.y;
    wraith.moving = false;
    wraith.path.shift();
    if (wraith.path.length === 0) wraith.waitSeconds = state.patrolRng.range(0.2, 1.1);
  } else {
    wraith.gx += ((targetGx - wraith.gx) / remaining) * travel;
    wraith.gy += ((targetGy - wraith.gy) / remaining) * travel;
  }
}

function applyWraithPenalty(wraith) {
  state.flame -= WRAITH_FLAME_PENALTY;
  state.time += WRAITH_TIME_PENALTY_SECONDS;
  state.wraithHits += 1;
  state.invulnerableSeconds = INVULNERABLE_SECONDS;
  state.shake = 1;
  state.damageFlash = 1;
  addFloater(
    state.player.gx,
    state.player.gy - 1.05,
    `-${WRAITH_FLAME_PENALTY} flame · +${WRAITH_TIME_PENALTY_SECONDS}s`,
    "#ff5a4d",
    2,
  );
  burstParticles(state.player.gx, state.player.gy, "#7fe0e8", 22, 2);
  audio.playSting();
  wraith.path = [];
  wraith.moving = false;
  wraith.waitSeconds = 1.3;
  wraith.cx = Math.max(0, Math.min(state.maze.cols - 1, Math.round(wraith.gx - 0.5)));
  wraith.cy = Math.max(0, Math.min(state.maze.rows - 1, Math.round(wraith.gy - 0.5)));
}

// A wraith's gaze cannot pierce stone: sample the sight line and fail it
// when it crosses a standing wall between two neighbouring cells.
function hasClearSightLine(fromX, fromY, toX, toY) {
  const steps = 24;
  let prevCellX = Math.floor(fromX);
  let prevCellY = Math.floor(fromY);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const cellX = Math.floor(fromX + (toX - fromX) * t);
    const cellY = Math.floor(fromY + (toY - fromY) * t);
    if (cellX !== prevCellX || cellY !== prevCellY) {
      const stepEast = cellX > prevCellX;
      const stepSouth = cellY > prevCellY;
      const direction = cellX !== prevCellX
        ? { name: stepEast ? "east" : "west", x: stepEast ? 1 : -1, y: 0 }
        : { name: stepSouth ? "south" : "north", x: 0, y: stepSouth ? 1 : -1 };
      if (!canStepBetween(state.maze, prevCellX, prevCellY, direction)) return false;
      prevCellX = cellX;
      prevCellY = cellY;
    }
  }
  return true;
}

function checkWraithCatch() {
  if (state.invulnerableSeconds > 0) return;
  for (const wraith of state.wraiths) {
    const dx = state.player.gx - wraith.gx;
    const dy = state.player.gy - wraith.gy;
    const distance = Math.hypot(dx, dy);
    const facingAngle = Math.atan2(wraith.dirY, wraith.dirX);
    const toPlayerAngle = Math.atan2(dy, dx);
    let angleGap = Math.abs(toPlayerAngle - facingAngle);
    if (angleGap > Math.PI) angleGap = Math.PI * 2 - angleGap;
    const touched = distance < 0.62;
    const gazed = distance < WRAITH_CATCH_RANGE && angleGap < WRAITH_VISION_HALF_ANGLE
      && hasClearSightLine(wraith.gx, wraith.gy, state.player.gx, state.player.gy);
    if (touched || gazed) {
      applyWraithPenalty(wraith);
      return;
    }
  }
}

function castBellToll() {
  if (state.mode !== "playing" || state.bellCooldownSeconds > 0) return;
  state.bellCooldownSeconds = BELL_COOLDOWN_SECONDS;
  state.bellRing = { active: true, radius: 0.4 };
  state.bellPointerSeconds = BELL_POINTER_SECONDS;
  state.bellUses += 1;
  revealAround(state.player.cx, state.player.cy, 3);
  burstParticles(state.player.gx, state.player.gy, "#7fe0e8", 18, 2.6);
  addFloater(state.player.gx, state.player.gy - 1, "The bell tolls", "#c9f4f7", 1.4);
  audio.playBell();
}

function finishVictory() {
  state.mode = "victory";
  state.autoPath = [];
  const earned = [
    true,
    state.totalSeals >= SEALS_PER_FLOOR * TOTAL_FLOORS,
    state.bellUses >= 3,
    state.time < 300,
    state.flame >= 40,
    state.wraithHits === 0,
    state.exploredPct >= 85,
    state.braziersUsed >= 6,
    state.dashSeconds >= 4,
    state.wraithHits <= 1,
    state.flame >= 20,
    state.time < 240 && state.wraithHits === 0,
  ];
  state.medals = MEDAL_CATALOG.filter((name, index) => earned[index]);
  const score = 100 - state.time / 12 - state.wraithHits * 9 + state.flame * 0.25;
  state.grade = score >= 78 ? "S — Dawn Keeper" : score >= 62 ? "A — Bright Keeper" : score >= 46 ? "B — Steady Wick" : "C — Ember Survivor";
  burstParticles(state.player.gx, state.player.gy, "#fff3c4", 60, 3);
  audio.playDoorChord();
}

function finishGameOver() {
  state.flame = 0;
  state.mode = "gameover";
  state.autoPath = [];
  audio.playGameOver();
}

function advanceToNextFloor() {
  loadFloor(state.floorIndex + 1);
  state.flame = Math.min(FLAME_MAX, state.flame + 30);
  state.mode = "playing";
  addFloater(state.player.gx, state.player.gy - 0.9, state.floorName, "#c9f4f7", 2.2);
}

function updateParticlesAndFloaters(dt) {
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy -= 0.22 * dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
  for (const floater of state.floaters) {
    floater.life -= dt;
    floater.y -= dt * 0.42;
  }
  state.floaters = state.floaters.filter((floater) => floater.life > 0);
  state.damageFlash = Math.max(0, state.damageFlash - dt * 1.7);
  state.shake = Math.max(0, state.shake - dt * 2.4);
}

function spawnAmbientEmbers(dt) {
  state.ambientParticleDebt += dt * 7;
  const rng = state.particleRng;
  while (state.ambientParticleDebt >= 1) {
    state.ambientParticleDebt -= 1;
    state.particles.push({
      x: state.player.gx + rng.range(-6.5, 6.5),
      y: state.player.gy + rng.range(-3.8, 3.8),
      vx: rng.range(-0.1, 0.1),
      vy: rng.range(-0.5, -0.2),
      life: rng.range(1.2, 3),
      maxLife: 3,
      size: rng.range(1.3, 3),
      color: rng.chance(0.75) ? "#ffb347" : "#7fe0e8",
      alpha: rng.range(0.3, 0.8),
    });
  }
}

function updateCamera(dt) {
  const target = cameraTargetFor(state.player.gx, state.player.gy);
  const blend = 1 - Math.exp(-dt * 7);
  state.camera.x += (target.x - state.camera.x) * blend;
  state.camera.y += (target.y - state.camera.y) * blend;
}

function updateGame(dt, input) {
  state.visualTime += dt;
  state.realSeconds += dt;
  updateParticlesAndFloaters(dt);
  if (state.shotMode) return;

  if (state.mode === "title") {
    for (const wraith of state.wraiths) updateWraithPatrol(wraith, dt);
    spawnAmbientEmbers(dt);
    return;
  }

  if (state.mode === "floorclear") {
    state.bannerSeconds -= dt;
    for (const wraith of state.wraiths) updateWraithPatrol(wraith, dt);
    spawnAmbientEmbers(dt);
    if (state.bannerSeconds <= 0) advanceToNextFloor();
    return;
  }

  if (state.mode !== "playing") return;

  state.time += dt;
  state.flame -= state.flameDrainPerSecond * dt;
  state.bellCooldownSeconds = Math.max(0, state.bellCooldownSeconds - dt);
  state.bellPointerSeconds = Math.max(0, state.bellPointerSeconds - dt);
  state.invulnerableSeconds = Math.max(0, state.invulnerableSeconds - dt);

  if (state.bellRing.active) {
    state.bellRing.radius += dt * 6.5;
    revealAround(
      state.player.cx,
      state.player.cy,
      Math.min(state.bellRing.radius, BELL_REVEAL_RADIUS),
    );
    if (state.bellRing.radius > BELL_REVEAL_RADIUS + 0.6) {
      state.bellRing.active = false;
    }
  }

  updatePlayerMovement(dt, input);
  if (state.mode !== "playing") return;
  for (const wraith of state.wraiths) updateWraithPatrol(wraith, dt);
  checkWraithCatch();
  revealAround(state.player.cx, state.player.cy, LANTERN_REVEAL_RADIUS);
  spawnAmbientEmbers(dt);
  updateCamera(dt);

  if (state.hoverCell) {
    const anchorKey = cellKey(playerAnchorCell().x, playerAnchorCell().y);
    if (anchorKey !== state.lastPreviewAnchorKey) previewPathTo(state.hoverCell);
  }

  if (state.flame <= 0) finishGameOver();
}

function renderFrame() {
  ctx.fillStyle = "#04161d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawGameScene(ctx, state);
  if (state.mode === "title") {
    drawTitleScreen(ctx, state);
    return;
  }
  drawHudBar(ctx, state);
  drawFogMinimap(ctx, state);
  if (state.mode === "help") drawHelpOverlay(ctx, state);
  else if (state.mode === "paused") drawPausedOverlay(ctx, state);
  else if (state.mode === "floorclear") drawFloorClearBanner(ctx, state);
  else if (state.mode === "victory") drawVictoryPanel(ctx, state);
  else if (state.mode === "gameover") drawGameOverPanel(ctx, state);
}

const input = attachInput(canvas, {
  onAnyGesture() {
    if (state.shotMode) state.shotMode = false;
    audio.ensureStarted();
    audio.setMuted(state.muted);
  },
  onDirectionPressed(direction) {
    state.bufferedDirection = direction;
    state.bufferedAt = state.realSeconds;
  },
  onAction(action) {
    if (action === "bell") {
      castBellToll();
    } else if (action === "pause") {
      if (state.mode === "playing") state.mode = "paused";
      else if (state.mode === "paused") state.mode = "playing";
    } else if (action === "help") {
      if (state.mode === "help") {
        state.mode = state.modeBeforeHelp;
      } else if (state.mode === "playing" || state.mode === "title" || state.mode === "paused") {
        state.modeBeforeHelp = state.mode;
        state.mode = "help";
      }
    } else if (action === "mute") {
      state.muted = !state.muted;
      if (!state.muted) audio.ensureStarted();
      audio.setMuted(state.muted);
    } else if (action === "confirm") {
      if (state.mode === "title" || state.mode === "victory" || state.mode === "gameover") {
        audio.playClick();
        resetRun();
      } else if (state.mode === "help") {
        state.mode = state.modeBeforeHelp;
      } else if (state.mode === "paused") {
        state.mode = "playing";
      } else if (state.mode === "floorclear") {
        advanceToNextFloor();
      }
    } else if (action === "restart") {
      if (state.mode !== "title") {
        audio.playClick();
        resetRun();
      }
    }
  },
  onHover(screenX, screenY) {
    if (state.mode !== "playing") return;
    const cell = screenToCell(state, screenX, screenY);
    if (!state.hoverCell || state.hoverCell.x !== cell.x || state.hoverCell.y !== cell.y) {
      state.hoverCell = { x: cell.x, y: cell.y };
      previewPathTo(state.hoverCell);
    }
  },
  onHoverLeave() {
    state.hoverCell = null;
    state.pathPreview = [];
  },
  onClick(screenX, screenY) {
    if (state.mode !== "playing") return;
    const cell = screenToCell(state, screenX, screenY);
    const path = previewPathTo({ x: cell.x, y: cell.y });
    if (path.length > 1) {
      state.autoPath = path.slice(1);
      state.bufferedDirection = null;
      audio.playClick();
    } else if (
      (cell.x === state.door.x && cell.y === state.door.y && !state.gateOpen) ||
      (cell.x === state.gate.x && cell.y === state.gate.y && !state.gateOpen)
    ) {
      addFloater(state.player.gx, state.player.gy - 0.9, "Sealed — gather the Ember Seals", "#ffd166", 1.5);
    }
  },
});

loadFloor(0);
state.mode = "title";
revealAround(state.spawn.x, state.spawn.y, 5.5);
centerCameraOnMaze();
refreshDerived();

if (shotName) {
  applyShotStaging(state, shotName, {
    rebuildFloor: (floorIndex) => loadFloor(floorIndex),
    revealAround,
    snapCameraToPlayer,
    centerCameraOnMaze,
    refreshDerived,
    previewPathTo,
  });
}

window.__emberwick = {
  state,
  startGame: resetRun,
  restart: resetRun,
  castBell: castBellToll,
  version: "emberwick-1",
};

let lastTimestamp = performance.now();
function frameLoop(timestamp) {
  const dt = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000));
  lastTimestamp = timestamp;
  updateGame(dt, input);
  renderFrame();
  window.requestAnimationFrame(frameLoop);
}
window.requestAnimationFrame(frameLoop);

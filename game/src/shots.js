// Deterministic staging for screenshots and headless checks. Each shot
// arranges genuine game state — real explored cells, real counters, real
// collected seals — so what renders is exactly what a player would see.

import { bfsDistances, cellKey, neighboursOf } from "./pathfind.js";

function teleportPlayer(state, cell, dirX = 1, dirY = 0) {
  const player = state.player;
  player.cx = cell.x;
  player.cy = cell.y;
  player.gx = cell.x + 0.5;
  player.gy = cell.y + 0.5;
  player.tx = cell.x;
  player.ty = cell.y;
  player.moving = false;
  player.dirX = dirX;
  player.dirY = dirY;
  state.autoPath = [];
  state.pathPreview = [];
}

// Reveal cells in walking-distance order from the entrance until the
// chart reaches the target share: a believable explored region, not
// scattered confetti.
function exploreToFraction(state, fraction) {
  const distances = bfsDistances(state.maze, state.spawn);
  const ordered = [...distances.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([key]) => key);
  const target = Math.floor(state.maze.cols * state.maze.rows * fraction);
  for (const key of ordered) {
    if (state.explored.size >= target) break;
    state.explored.add(key);
  }
}

function markSealsCollected(state, count) {
  state.seals.forEach((seal, index) => {
    seal.taken = index < count;
  });
  state.sealsCollected = count;
  state.gateOpen = count >= state.seals.length;
}

function seedAmbientEmbers(state, count) {
  const rng = state.particleRng;
  for (let i = 0; i < count; i += 1) {
    state.particles.push({
      x: state.player.gx + rng.range(-7, 7),
      y: state.player.gy + rng.range(-4.5, 4.5),
      vx: rng.range(-0.12, 0.12),
      vy: rng.range(-0.55, -0.18),
      life: rng.range(0.8, 3.2),
      maxLife: 3.2,
      size: rng.range(1.4, 3.4),
      color: rng.chance(0.72) ? "#ffb347" : "#7fe0e8",
      alpha: rng.range(0.35, 0.9),
    });
  }
}

function standBesideCentralBrazier(state) {
  const centerX = state.maze.cols / 2;
  const centerY = state.maze.rows / 2;
  let bestBrazier = state.braziers[0];
  let bestScore = Infinity;
  for (const brazier of state.braziers) {
    const score = Math.abs(brazier.x - centerX) + Math.abs(brazier.y - centerY);
    if (score < bestScore) {
      bestScore = score;
      bestBrazier = brazier;
    }
  }
  const reserved = new Set([
    cellKey(state.gate.x, state.gate.y),
    cellKey(state.door.x, state.door.y),
    ...state.seals.map((seal) => cellKey(seal.x, seal.y)),
  ]);
  const neighbours = neighboursOf(state.maze, bestBrazier.x, bestBrazier.y).filter(
    (cell) => !reserved.has(cellKey(cell.x, cell.y)),
  );
  const standCell = neighbours.length > 0 ? neighbours[0] : bestBrazier;
  teleportPlayer(
    state,
    standCell,
    Math.sign(bestBrazier.x - standCell.x) || 1,
    Math.sign(bestBrazier.y - standCell.y),
  );
  return bestBrazier;
}

function stageCover(state, api) {
  api.rebuildFloor(0);
  const brazier = standBesideCentralBrazier(state);
  markSealsCollected(state, 1);
  state.totalSeals = 1;
  exploreToFraction(state, 0.46);
  api.revealAround(state.player.cx, state.player.cy, 3.4);
  api.revealAround(brazier.x, brazier.y, 2);
  // The Floodgate and Dawn Door are charted, so their markers show.
  api.revealAround(state.gate.x, state.gate.y, 1.6);
  api.revealAround(state.door.x, state.door.y, 1.6);
  state.time = 83.45;
  state.steps = 147;
  state.totalSteps = 147;
  state.flame = 68;
  state.bellCooldownSeconds = 0;
  state.floaters.push({
    x: brazier.x + 0.5,
    y: brazier.y - 0.15,
    text: "+46 flame",
    color: "#9fe8b0",
    life: 1.6,
  });
  seedAmbientEmbers(state, 70);
}

function stageTitle(state, api) {
  api.rebuildFloor(0);
  exploreToFraction(state, 0.34);
  api.revealAround(state.player.cx, state.player.cy, 3.4);
  state.time = 0;
  state.steps = 0;
  state.totalSteps = 0;
  state.flame = 100;
  seedAmbientEmbers(state, 46);
  state.mode = "title";
  api.centerCameraOnMaze();
}

function stageBell(state, api) {
  api.rebuildFloor(0);
  standBesideCentralBrazier(state);
  markSealsCollected(state, 2);
  state.totalSeals = 2;
  exploreToFraction(state, 0.64);
  api.revealAround(state.player.cx, state.player.cy, 4.5);
  api.revealAround(state.gate.x, state.gate.y, 1.6);
  api.revealAround(state.door.x, state.door.y, 1.6);
  state.time = 112.34;
  state.steps = 203;
  state.totalSteps = 203;
  state.flame = 57;
  state.bellRing = { active: true, radius: 4.6 };
  state.bellCooldownSeconds = 4.8;
  state.bellPointerSeconds = 4.5;

  // A wraith drifts three cells away, gaze turned toward the keeper.
  const fromPlayer = bfsDistances(state.maze, { x: state.player.cx, y: state.player.cy });
  let wraithCell = null;
  let previewCell = null;
  for (const [key, distance] of fromPlayer) {
    const [x, y] = key.split(",").map(Number);
    if (distance === 3 && !wraithCell && (x === state.player.cx || y === state.player.cy)) {
      wraithCell = { x, y };
    }
    if (distance === 7 && !previewCell) previewCell = { x, y };
  }
  if (!wraithCell) {
    for (const [key, distance] of fromPlayer) {
      if (distance === 3) {
        const [x, y] = key.split(",").map(Number);
        wraithCell = { x, y };
        break;
      }
    }
  }
  if (wraithCell && state.wraiths.length > 0) {
    const wraith = state.wraiths[0];
    wraith.cx = wraithCell.x;
    wraith.cy = wraithCell.y;
    wraith.gx = wraithCell.x + 0.5;
    wraith.gy = wraithCell.y + 0.5;
    wraith.tx = wraithCell.x;
    wraith.ty = wraithCell.y;
    wraith.moving = false;
    wraith.path = [];
    wraith.waitSeconds = 2.5;
    const dx = state.player.cx - wraithCell.x;
    const dy = state.player.cy - wraithCell.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      wraith.dirX = Math.sign(dx) || 1;
      wraith.dirY = 0;
    } else {
      wraith.dirX = 0;
      wraith.dirY = Math.sign(dy) || 1;
    }
    api.revealAround(wraithCell.x, wraithCell.y, 1.6);
  }
  if (previewCell) api.previewPathTo(previewCell);
  seedAmbientEmbers(state, 80);
}

function stageDoor(state, api) {
  api.rebuildFloor(2);
  markSealsCollected(state, 3);
  state.totalSeals = 9;
  const facingX = Math.sign(state.door.x - state.gate.x);
  const facingY = Math.sign(state.door.y - state.gate.y);
  teleportPlayer(state, state.gate, facingX || 1, facingY);
  exploreToFraction(state, 0.88);
  api.revealAround(state.player.cx, state.player.cy, 4);
  api.revealAround(state.door.x, state.door.y, 2);
  state.time = 247.89;
  state.steps = 486;
  state.totalSteps = 1240;
  state.flame = 54;
  state.bellCooldownSeconds = 0;
  state.wraithHits = 1;
  state.bellUses = 5;
  state.floaters.push({
    x: state.door.x + 0.5,
    y: state.door.y - 0.3,
    text: "The Floodgate is open",
    color: "#fff3c4",
    life: 2.2,
  });
  seedAmbientEmbers(state, 90);
}

export function applyShotStaging(state, shotName, api) {
  state.shotMode = true;
  state.mode = "playing";
  state.particles = [];
  state.floaters = [];
  state.bellRing = { active: false, radius: 0 };
  state.bellPointerSeconds = 0;
  if (shotName === "cover") stageCover(state, api);
  else if (shotName === "title") stageTitle(state, api);
  else if (shotName === "bell") stageBell(state, api);
  else if (shotName === "door") stageDoor(state, api);
  else {
    state.shotMode = false;
    state.mode = "title";
    return false;
  }
  api.refreshDerived();
  if (shotName !== "title") api.snapCameraToPlayer();
  return true;
}

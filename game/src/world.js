// Floor construction: maze plus everything placed inside it. Placement
// is distance-driven so seals force real detours, braziers sit on the
// long routes, and the Dawn Door waits at the far end of the archive.

import { FLOORS, SEALS_PER_FLOOR, WRAITH_BASE_SPEED, WRAITH_SPEED_PER_FLOOR } from "./config.js";
import { generateBraidedMaze, carveChamber } from "./maze-gen.js";
import { bfsDistances, cellKey, findPathAStar } from "./pathfind.js";
import { createSeededRandom } from "./random.js";

function farthestCell(distances) {
  let best = { x: 0, y: 0 };
  let bestDistance = -1;
  for (const [key, distance] of distances) {
    if (distance > bestDistance) {
      bestDistance = distance;
      const [x, y] = key.split(",").map(Number);
      best = { x, y };
    }
  }
  return best;
}

// Greedy spaced picking: candidates arrive pre-sorted by desirability and
// each accepted cell must keep its distance from the ones already chosen.
function pickSpacedCells(sortedCandidates, count, minSpacing, excludedKeys) {
  const chosen = [];
  for (const candidate of sortedCandidates) {
    if (chosen.length >= count) break;
    if (excludedKeys.has(cellKey(candidate.x, candidate.y))) continue;
    const tooClose = chosen.some(
      (other) => Math.abs(other.x - candidate.x) + Math.abs(other.y - candidate.y) < minSpacing,
    );
    if (!tooClose) chosen.push(candidate);
  }
  if (chosen.length < count) {
    for (const candidate of sortedCandidates) {
      if (chosen.length >= count) break;
      if (excludedKeys.has(cellKey(candidate.x, candidate.y))) continue;
      if (!chosen.some((other) => other.x === candidate.x && other.y === candidate.y)) {
        chosen.push(candidate);
      }
    }
  }
  return chosen;
}

function createWraith(spawnCell, floorIndex, rng) {
  return {
    cx: spawnCell.x,
    cy: spawnCell.y,
    gx: spawnCell.x + 0.5,
    gy: spawnCell.y + 0.5,
    tx: spawnCell.x,
    ty: spawnCell.y,
    moving: false,
    dirX: rng.chance(0.5) ? 1 : -1,
    dirY: 0,
    path: [],
    waitSeconds: rng.range(0, 1.2),
    speed: WRAITH_BASE_SPEED + floorIndex * WRAITH_SPEED_PER_FLOOR + rng.range(-0.12, 0.12),
    phase: rng.range(0, Math.PI * 2),
  };
}

export function createPlayer(spawn) {
  return {
    cx: spawn.x,
    cy: spawn.y,
    gx: spawn.x + 0.5,
    gy: spawn.y + 0.5,
    tx: spawn.x,
    ty: spawn.y,
    moving: false,
    dirX: 1,
    dirY: 0,
    stepParity: 0,
  };
}

export function createFloorData(seedNumber, floorIndex) {
  const floorSpec = FLOORS[floorIndex];
  const rng = createSeededRandom((seedNumber ^ Math.imul(floorIndex + 1, 0x85ebca6b)) >>> 0);
  const maze = generateBraidedMaze(floorSpec.cols, floorSpec.rows, rng);

  const spawn = { x: 1, y: 1 };
  const fromSpawn = bfsDistances(maze, spawn);
  const door = farthestCell(fromSpawn);

  // The Floodgate guards the final approach: the cell before the door on
  // the shortest route in. Seals and braziers are placed in the region
  // reachable without passing it, so a floor is always completable.
  const routeToDoor = findPathAStar(maze, spawn, door);
  const gate = routeToDoor.length >= 2 ? routeToDoor[routeToDoor.length - 2] : { x: door.x, y: door.y };
  const gateKey = cellKey(gate.x, gate.y);
  const doorKey = cellKey(door.x, door.y);
  const reachableBeforeGate = bfsDistances(maze, spawn, new Set([gateKey, doorKey]));

  const reserved = new Set([cellKey(spawn.x, spawn.y), gateKey, doorKey]);
  const reachableCells = [...reachableBeforeGate.entries()].map(([key, distance]) => {
    const [x, y] = key.split(",").map(Number);
    return { x, y, distance };
  });

  // Seals: far from spawn and far from each other, in shuffled tie order
  // so different seeds scatter them differently.
  const sealCandidates = rng
    .shuffle(reachableCells)
    .sort((a, b) => b.distance - a.distance)
    .filter((cell) => cell.distance >= Math.floor((floorSpec.cols + floorSpec.rows) / 3));
  const sealCells = pickSpacedCells(sealCandidates, SEALS_PER_FLOOR, 7, reserved);
  for (const cell of sealCells) reserved.add(cellKey(cell.x, cell.y));

  // Braziers: mid-to-long route cells, spread out, never on a seal.
  const brazierCount = 4 + floorIndex;
  const brazierCandidates = rng
    .shuffle(reachableCells)
    .filter((cell) => cell.distance >= 6)
    .sort((a, b) => b.distance - a.distance);
  const brazierCells = pickSpacedCells(brazierCandidates, brazierCount, 6, reserved);
  for (const cell of brazierCells) reserved.add(cellKey(cell.x, cell.y));

  // Wraiths start deep in the archive, away from the keeper's entrance.
  const wraithCandidates = rng
    .shuffle(reachableCells)
    .filter((cell) => cell.distance >= 10)
    .sort((a, b) => b.distance - a.distance);
  const wraithCells = pickSpacedCells(wraithCandidates, floorSpec.wraithCount, 8, reserved);

  carveChamber(maze, spawn.x, spawn.y, 1);
  for (const cell of sealCells) carveChamber(maze, cell.x, cell.y, 1);
  for (const cell of brazierCells) carveChamber(maze, cell.x, cell.y, 1);
  carveChamber(maze, gate.x, gate.y, 1);
  carveChamber(maze, door.x, door.y, 1);

  return {
    floorIndex,
    floorName: floorSpec.name,
    flameDrainPerSecond: floorSpec.flameDrainPerSecond,
    maze,
    spawn,
    door,
    gate,
    seals: sealCells.map((cell, index) => ({ x: cell.x, y: cell.y, index, taken: false })),
    braziers: brazierCells.map((cell) => ({ x: cell.x, y: cell.y, readyAt: 0 })),
    wraiths: wraithCells.map((cell) => createWraith(cell, floorIndex, rng)),
    patrolRng: createSeededRandom((seedNumber ^ Math.imul(floorIndex + 11, 0x27d4eb2d)) >>> 0),
  };
}

export function exploredPercent(state) {
  const total = state.maze.cols * state.maze.rows;
  if (total === 0) return 0;
  return Math.min(100, Math.round((state.explored.size / total) * 100));
}

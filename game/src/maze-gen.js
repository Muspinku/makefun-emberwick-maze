// Maze carving: a recursive-backtracker spine, then braiding that knocks
// through a share of dead ends so the archive has loops to flee through
// instead of one perfect solution corridor.

import { DIRECTION_LIST, DIRECTIONS } from "./config.js";

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

export function removeWallBetween(maze, x, y, direction) {
  const cell = cellAt(maze, x, y);
  const neighbour = cellAt(maze, x + direction.x, y + direction.y);
  if (!cell || !neighbour) return false;
  cell.walls[direction.name] = false;
  neighbour.walls[direction.opposite] = false;
  return true;
}

export function countOpenPassages(cell) {
  let open = 0;
  for (const direction of DIRECTION_LIST) {
    if (!cell.walls[direction.name]) open += 1;
  }
  return open;
}

function createSolidGrid(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({
        x,
        y,
        walls: { north: true, east: true, south: true, west: true },
        carved: false,
      });
    }
  }
  return { cols, rows, cells };
}

function carveBacktrackerSpine(maze, rng) {
  const start = cellAt(maze, 0, 0);
  start.carved = true;
  const stack = [start];
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const direction of DIRECTION_LIST) {
      const neighbour = cellAt(maze, current.x + direction.x, current.y + direction.y);
      if (neighbour && !neighbour.carved) options.push({ direction, neighbour });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = rng.pick(options);
    removeWallBetween(maze, current.x, current.y, chosen.direction);
    chosen.neighbour.carved = true;
    stack.push(chosen.neighbour);
  }
}

// Braiding: open extra loops by removing one wall from a fraction of the
// dead ends. Border walls are never touched.
function braidDeadEnds(maze, rng, braidFraction) {
  const deadEnds = maze.cells.filter((cell) => countOpenPassages(cell) === 1);
  for (const cell of rng.shuffle(deadEnds)) {
    if (!rng.chance(braidFraction)) continue;
    const closedInside = DIRECTION_LIST.filter((direction) => {
      if (!cell.walls[direction.name]) return false;
      return cellAt(maze, cell.x + direction.x, cell.y + direction.y) !== null;
    });
    if (closedInside.length > 0) {
      removeWallBetween(maze, cell.x, cell.y, rng.pick(closedInside));
    }
  }
}

export function generateBraidedMaze(cols, rows, rng, braidFraction = 0.42) {
  const maze = createSolidGrid(cols, rows);
  carveBacktrackerSpine(maze, rng);
  braidDeadEnds(maze, rng, braidFraction);
  for (const cell of maze.cells) delete cell.carved;
  return maze;
}

// Open a small room around a point of interest so seals, braziers and the
// door sit in readable chambers rather than pinched corridor ends.
export function carveChamber(maze, centerX, centerY, radius = 1) {
  for (let y = centerY - radius; y <= centerY + radius; y += 1) {
    for (let x = centerX - radius; x <= centerX + radius; x += 1) {
      if (!cellAt(maze, x, y)) continue;
      if (x < centerX + radius) removeWallBetween(maze, x, y, DIRECTIONS.east);
      if (y < centerY + radius) removeWallBetween(maze, x, y, DIRECTIONS.south);
    }
  }
}

export function canStepBetween(maze, x, y, direction) {
  const cell = cellAt(maze, x, y);
  if (!cell || cell.walls[direction.name]) return false;
  return cellAt(maze, x + direction.x, y + direction.y) !== null;
}

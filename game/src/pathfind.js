// Grid navigation: A* for previews, click-to-walk and wraith patrols,
// plus a breadth-first flood for placement distances and staging.

import { DIRECTION_LIST } from "./config.js";
import { cellAt } from "./maze-gen.js";

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function neighboursOf(maze, x, y, blockedKeys = null) {
  const cell = cellAt(maze, x, y);
  if (!cell) return [];
  const result = [];
  for (const direction of DIRECTION_LIST) {
    if (cell.walls[direction.name]) continue;
    const nx = x + direction.x;
    const ny = y + direction.y;
    if (!cellAt(maze, nx, ny)) continue;
    if (blockedKeys && blockedKeys.has(cellKey(nx, ny))) continue;
    result.push({ x: nx, y: ny, direction });
  }
  return result;
}

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// Returns the full cell list from start to goal inclusive, or [] when the
// goal cannot be reached (locked gate, walled-off click, and so on).
export function findPathAStar(maze, start, goal, blockedKeys = null) {
  if (!cellAt(maze, start.x, start.y) || !cellAt(maze, goal.x, goal.y)) return [];
  if (blockedKeys && blockedKeys.has(cellKey(goal.x, goal.y))) return [];

  const open = [{ x: start.x, y: start.y, g: 0, f: manhattan(start, goal) }];
  const cameFrom = new Map();
  const bestG = new Map([[cellKey(start.x, start.y), 0]]);
  const settled = new Set();

  while (open.length > 0) {
    let bestIndex = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (open[i].f < open[bestIndex].f) bestIndex = i;
    }
    const current = open.splice(bestIndex, 1)[0];
    const currentKey = cellKey(current.x, current.y);
    if (settled.has(currentKey)) continue;
    settled.add(currentKey);

    if (current.x === goal.x && current.y === goal.y) {
      const path = [{ x: current.x, y: current.y }];
      let cursorKey = currentKey;
      while (cameFrom.has(cursorKey)) {
        const parent = cameFrom.get(cursorKey);
        path.unshift({ x: parent.x, y: parent.y });
        cursorKey = cellKey(parent.x, parent.y);
      }
      return path;
    }

    for (const neighbour of neighboursOf(maze, current.x, current.y, blockedKeys)) {
      const neighbourKey = cellKey(neighbour.x, neighbour.y);
      const tentativeG = current.g + 1;
      if (bestG.has(neighbourKey) && bestG.get(neighbourKey) <= tentativeG) continue;
      bestG.set(neighbourKey, tentativeG);
      cameFrom.set(neighbourKey, { x: current.x, y: current.y });
      open.push({
        x: neighbour.x,
        y: neighbour.y,
        g: tentativeG,
        f: tentativeG + manhattan(neighbour, goal),
      });
    }
  }
  return [];
}

// Distance from a start cell to every reachable cell, keyed "x,y".
export function bfsDistances(maze, start, blockedKeys = null) {
  const distances = new Map();
  if (!cellAt(maze, start.x, start.y)) return distances;
  const queue = [{ x: start.x, y: start.y }];
  distances.set(cellKey(start.x, start.y), 0);
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    const currentDistance = distances.get(cellKey(current.x, current.y));
    for (const neighbour of neighboursOf(maze, current.x, current.y, blockedKeys)) {
      const key = cellKey(neighbour.x, neighbour.y);
      if (distances.has(key)) continue;
      distances.set(key, currentDistance + 1);
      queue.push({ x: neighbour.x, y: neighbour.y });
    }
  }
  return distances;
}

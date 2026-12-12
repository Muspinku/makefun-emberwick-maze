// The fog-of-war minimap: a framed chart that fills in as lantern light,
// footsteps and bell tolls touch each cell. This filling-in is the game's
// memory made visible, so explored cells glow warm against the dark.

import { COLORS, SEALS_PER_FLOOR } from "./config.js";
import { cellAt } from "./maze-gen.js";
import { cellKey } from "./pathfind.js";

export const MINIMAP_PANEL = { x: 992, y: 86, width: 272, height: 232 };

function minimapGeometry(state) {
  const inner = {
    x: MINIMAP_PANEL.x + 14,
    y: MINIMAP_PANEL.y + 34,
    width: MINIMAP_PANEL.width - 28,
    height: MINIMAP_PANEL.height - 58,
  };
  const cellSize = Math.min(inner.width / state.maze.cols, inner.height / state.maze.rows);
  const drawnWidth = cellSize * state.maze.cols;
  const drawnHeight = cellSize * state.maze.rows;
  return {
    cellSize,
    originX: inner.x + (inner.width - drawnWidth) / 2,
    originY: inner.y + (inner.height - drawnHeight) / 2,
    drawnWidth,
    drawnHeight,
  };
}

function drawPanelFrame(ctx, state) {
  const { x, y, width, height } = MINIMAP_PANEL;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = COLORS.panel;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,179,71,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 5, width - 10, height - 10, 9);
  ctx.stroke();

  ctx.fillStyle = COLORS.amberBright;
  ctx.font = "700 13px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("ARCHIVE CHART", x + 16, y + 19);
  ctx.fillStyle = COLORS.ink;
  ctx.font = "800 15px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${state.exploredPct}% charted`, x + width - 16, y + 19);
  ctx.restore();
}

function drawExploredCells(ctx, state, geometry) {
  const { cellSize, originX, originY } = geometry;
  ctx.save();
  ctx.fillStyle = "rgba(3, 18, 24, 0.9)";
  ctx.fillRect(originX - 3, originY - 3, geometry.drawnWidth + 6, geometry.drawnHeight + 6);

  for (let y = 0; y < state.maze.rows; y += 1) {
    for (let x = 0; x < state.maze.cols; x += 1) {
      if (!state.explored.has(cellKey(x, y))) continue;
      const px = originX + x * cellSize;
      const py = originY + y * cellSize;
      ctx.fillStyle = (x + y) % 2 === 0 ? "#1d5563" : "#174754";
      ctx.fillRect(px, py, cellSize, cellSize);
    }
  }

  // Walls only where the chart is known, so the fog keeps its secrets.
  ctx.strokeStyle = "#8fd0d8";
  ctx.lineWidth = Math.max(1.2, cellSize * 0.16);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let y = 0; y < state.maze.rows; y += 1) {
    for (let x = 0; x < state.maze.cols; x += 1) {
      if (!state.explored.has(cellKey(x, y))) continue;
      const cell = cellAt(state.maze, x, y);
      const px = originX + x * cellSize;
      const py = originY + y * cellSize;
      if (cell.walls.north) {
        ctx.moveTo(px, py);
        ctx.lineTo(px + cellSize, py);
      }
      if (cell.walls.west) {
        ctx.moveTo(px, py);
        ctx.lineTo(px, py + cellSize);
      }
      if (y === state.maze.rows - 1 && cell.walls.south) {
        ctx.moveTo(px, py + cellSize);
        ctx.lineTo(px + cellSize, py + cellSize);
      }
      if (x === state.maze.cols - 1 && cell.walls.east) {
        ctx.moveTo(px + cellSize, py);
        ctx.lineTo(px + cellSize, py + cellSize);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

function markerCenter(geometry, cellX, cellY) {
  return {
    x: geometry.originX + (cellX + 0.5) * geometry.cellSize,
    y: geometry.originY + (cellY + 0.5) * geometry.cellSize,
  };
}

function drawDiamond(ctx, cx, cy, radius, fill) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx + radius, cy);
  ctx.lineTo(cx, cy + radius);
  ctx.lineTo(cx - radius, cy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawMinimapMarkers(ctx, state, geometry) {
  ctx.save();

  for (const brazier of state.braziers) {
    if (!state.explored.has(cellKey(brazier.x, brazier.y))) continue;
    const point = markerCenter(geometry, brazier.x, brazier.y);
    ctx.fillStyle = state.time >= brazier.readyAt ? COLORS.emberRed : "rgba(255,122,77,0.35)";
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.max(2, geometry.cellSize * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }

  if (state.explored.has(cellKey(state.gate.x, state.gate.y))) {
    const point = markerCenter(geometry, state.gate.x, state.gate.y);
    ctx.strokeStyle = state.gateOpen ? COLORS.good : COLORS.amber;
    ctx.lineWidth = 2;
    const half = geometry.cellSize * 0.42;
    ctx.strokeRect(point.x - half, point.y - half, half * 2, half * 2);
  }

  if (state.explored.has(cellKey(state.door.x, state.door.y))) {
    const point = markerCenter(geometry, state.door.x, state.door.y);
    const pulse = 1 + Math.sin(state.visualTime * 3.2) * 0.18;
    ctx.fillStyle = "rgba(255,240,184,0.35)";
    ctx.beginPath();
    ctx.arc(point.x, point.y, geometry.cellSize * 0.75 * pulse, 0, Math.PI * 2);
    ctx.fill();
    drawDiamond(ctx, point.x, point.y, geometry.cellSize * 0.42, COLORS.doorGold);
  }

  for (const seal of state.seals) {
    if (seal.taken || !state.explored.has(cellKey(seal.x, seal.y))) continue;
    const point = markerCenter(geometry, seal.x, seal.y);
    const pulse = 1 + Math.sin(state.visualTime * 4 + seal.index) * 0.15;
    drawDiamond(ctx, point.x, point.y, geometry.cellSize * 0.4 * pulse, COLORS.amberBright);
  }

  // Wraiths only show while a bell echo still hangs in the air.
  if (state.bellPointerSeconds > 0) {
    for (const wraith of state.wraiths) {
      if (!state.explored.has(cellKey(wraith.cx, wraith.cy))) continue;
      const point = markerCenter(geometry, wraith.cx, wraith.cy);
      ctx.fillStyle = COLORS.cyanPale;
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(2, geometry.cellSize * 0.24), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const playerPoint = {
    x: geometry.originX + state.player.gx * geometry.cellSize,
    y: geometry.originY + state.player.gy * geometry.cellSize,
  };
  const halo = geometry.cellSize * (0.85 + Math.sin(state.visualTime * 4.5) * 0.12);
  ctx.fillStyle = "rgba(255,179,71,0.30)";
  ctx.beginPath();
  ctx.arc(playerPoint.x, playerPoint.y, halo, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = COLORS.amber;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(playerPoint.x, playerPoint.y, Math.max(3, geometry.cellSize * 0.32), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMinimapLegend(ctx, state) {
  const { x, y, width, height } = MINIMAP_PANEL;
  ctx.save();
  ctx.font = "600 11px 'Segoe UI', Arial, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const legendY = y + height - 14;
  drawDiamond(ctx, x + 20, legendY, 5, COLORS.amberBright);
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText(`seal ${state.sealsCollected}/${SEALS_PER_FLOOR}`, x + 30, legendY);
  drawDiamond(ctx, x + 104, legendY, 5, COLORS.doorGold);
  ctx.fillText("dawn door", x + 114, legendY);
  ctx.fillStyle = COLORS.emberRed;
  ctx.beginPath();
  ctx.arc(x + 196, legendY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText("brazier", x + 206, legendY);
  ctx.restore();
}

export function drawFogMinimap(ctx, state) {
  const geometry = minimapGeometry(state);
  drawPanelFrame(ctx, state);
  drawExploredCells(ctx, state, geometry);
  drawMinimapMarkers(ctx, state, geometry);
  drawMinimapLegend(ctx, state);
}

// Scene rendering: a 2.5D archive of extruded stone, water sheen and
// lantern light. The maze stays readable everywhere — darkness is a
// mood at the edges, never a blindfold.

import { COLORS, SEALS_PER_FLOOR, TILE_SIZE, VIEWPORT, WRAITH_VISION_RANGE } from "./config.js";
import { cellAt } from "./maze-gen.js";
import { cellKey } from "./pathfind.js";
import { hashCell } from "./random.js";

export function worldToScreen(state, gridX, gridY) {
  return {
    x: VIEWPORT.x + (gridX - state.camera.x) * TILE_SIZE,
    y: VIEWPORT.y + (gridY - state.camera.y) * TILE_SIZE,
  };
}

export function screenToCell(state, screenX, screenY) {
  const gridX = state.camera.x + (screenX - VIEWPORT.x) / TILE_SIZE;
  const gridY = state.camera.y + (screenY - VIEWPORT.y) / TILE_SIZE;
  return { x: Math.floor(gridX), y: Math.floor(gridY), gridX, gridY };
}

function visibleCellRange(state) {
  const viewCols = VIEWPORT.width / TILE_SIZE;
  const viewRows = VIEWPORT.height / TILE_SIZE;
  return {
    minX: Math.max(0, Math.floor(state.camera.x) - 1),
    minY: Math.max(0, Math.floor(state.camera.y) - 1),
    maxX: Math.min(state.maze.cols - 1, Math.ceil(state.camera.x + viewCols) + 1),
    maxY: Math.min(state.maze.rows - 1, Math.ceil(state.camera.y + viewRows) + 1),
  };
}

function drawArchiveBackdrop(ctx, state) {
  ctx.save();
  const gradient = ctx.createLinearGradient(0, VIEWPORT.y, 0, VIEWPORT.y + VIEWPORT.height);
  gradient.addColorStop(0, "#0a2e3a");
  gradient.addColorStop(0.55, "#07222c");
  gradient.addColorStop(1, "#04161d");
  ctx.fillStyle = gradient;
  ctx.fillRect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);

  // Distant drowned arches silhouetted beyond the maze rim.
  ctx.strokeStyle = "rgba(127,224,232,0.07)";
  ctx.lineWidth = 14;
  for (let i = 0; i < 7; i += 1) {
    const archX = 90 + i * 185 + Math.sin(state.visualTime * 0.12 + i) * 4;
    ctx.beginPath();
    ctx.arc(archX, VIEWPORT.y + VIEWPORT.height + 30, 120, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFloorTiles(ctx, state, range) {
  ctx.save();
  for (let y = range.minY; y <= range.maxY; y += 1) {
    for (let x = range.minX; x <= range.maxX; x += 1) {
      const topLeft = worldToScreen(state, x, y);
      const explored = state.explored.has(cellKey(x, y));
      ctx.fillStyle = explored
        ? (x + y) % 2 === 0
          ? COLORS.floorLight
          : COLORS.floorDark
        : COLORS.floorUnexplored;
      ctx.fillRect(topLeft.x, topLeft.y, TILE_SIZE + 1, TILE_SIZE + 1);

      // Stone speckle and a drowned sheen streak, fixed per cell.
      const speckle = hashCell(x, y, 3);
      ctx.fillStyle = "rgba(201,244,247,0.06)";
      ctx.fillRect(
        topLeft.x + 6 + speckle * (TILE_SIZE - 14),
        topLeft.y + 8 + hashCell(x, y, 5) * (TILE_SIZE - 18),
        3,
        2,
      );
      if (hashCell(x, y, 8) > 0.62) {
        ctx.strokeStyle = COLORS.waterSheen;
        ctx.lineWidth = 3;
        ctx.beginPath();
        const sheenY = topLeft.y + 10 + hashCell(x, y, 9) * (TILE_SIZE - 20);
        ctx.moveTo(topLeft.x + 5, sheenY);
        ctx.lineTo(topLeft.x + TILE_SIZE - 8, sheenY - 4);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(0,0,0,0.16)";
      ctx.lineWidth = 1;
      ctx.strokeRect(topLeft.x + 0.5, topLeft.y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    }
  }
  ctx.restore();
}

// One wall segment drawn as a raised block: drop shadow at the base, a
// dark south face, the stone body, and a pale top edge catching light.
function drawWallSegment(ctx, x1, y1, x2, y2) {
  ctx.save();
  ctx.lineCap = "square";
  ctx.strokeStyle = COLORS.wallShadow;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 7);
  ctx.lineTo(x2, y2 + 7);
  ctx.stroke();

  ctx.strokeStyle = COLORS.wallFace;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 3);
  ctx.lineTo(x2, y2 + 3);
  ctx.stroke();

  ctx.strokeStyle = COLORS.wallBody;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(x1, y1 - 2);
  ctx.lineTo(x2, y2 - 2);
  ctx.stroke();

  ctx.strokeStyle = COLORS.wallTop;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x1, y1 - 5.5);
  ctx.lineTo(x2, y2 - 5.5);
  ctx.stroke();
  ctx.restore();
}

function drawCornerPost(ctx, px, py) {
  ctx.save();
  ctx.fillStyle = COLORS.wallShadow;
  ctx.fillRect(px - 7, py - 1, 14, 10);
  ctx.fillStyle = COLORS.wallFace;
  ctx.fillRect(px - 7, py - 6, 14, 11);
  ctx.fillStyle = COLORS.wallTop;
  ctx.beginPath();
  ctx.moveTo(px - 8, py - 6);
  ctx.lineTo(px - 4, py - 11);
  ctx.lineTo(px + 8, py - 11);
  ctx.lineTo(px + 7, py - 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,209,102,0.20)";
  ctx.fillRect(px - 4, py - 11, 12, 2);
  ctx.restore();
}

export function drawExtrudedWalls(ctx, state, range) {
  const posts = new Set();
  for (let y = range.minY; y <= range.maxY; y += 1) {
    for (let x = range.minX; x <= range.maxX; x += 1) {
      const cell = cellAt(state.maze, x, y);
      const topLeft = worldToScreen(state, x, y);
      const right = topLeft.x + TILE_SIZE;
      const bottom = topLeft.y + TILE_SIZE;
      if (cell.walls.north) {
        drawWallSegment(ctx, topLeft.x, topLeft.y, right, topLeft.y);
        posts.add(`${x},${y}`);
        posts.add(`${x + 1},${y}`);
      }
      if (cell.walls.west) {
        drawWallSegment(ctx, topLeft.x, topLeft.y, topLeft.x, bottom);
        posts.add(`${x},${y}`);
        posts.add(`${x},${y + 1}`);
      }
      if (y === state.maze.rows - 1 && cell.walls.south) {
        drawWallSegment(ctx, topLeft.x, bottom, right, bottom);
        posts.add(`${x},${y + 1}`);
        posts.add(`${x + 1},${y + 1}`);
      }
      if (x === state.maze.cols - 1 && cell.walls.east) {
        drawWallSegment(ctx, right, topLeft.y, right, bottom);
        posts.add(`${x + 1},${y}`);
        posts.add(`${x + 1},${y + 1}`);
      }
    }
  }
  for (const key of posts) {
    const [gx, gy] = key.split(",").map(Number);
    const point = worldToScreen(state, gx, gy);
    drawCornerPost(ctx, point.x, point.y);
  }
}

function drawGlow(ctx, cx, cy, radius, innerColor) {
  const gradient = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius);
  gradient.addColorStop(0, innerColor);
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawBrazier(ctx, state, brazier) {
  const center = worldToScreen(state, brazier.x + 0.5, brazier.y + 0.55);
  const lit = state.time >= brazier.readyAt;
  ctx.save();
  if (lit) {
    const flicker = 1 + Math.sin(state.visualTime * 11 + brazier.x * 2.1 + brazier.y) * 0.12;
    ctx.globalCompositeOperation = "lighter";
    drawGlow(ctx, center.x, center.y - 14, 58 * flicker, "rgba(255,150,60,0.30)");
    ctx.globalCompositeOperation = "source-over";
  }
  // Stone bowl on a short stem.
  ctx.fillStyle = "#1a2f36";
  ctx.fillRect(center.x - 3, center.y + 8, 6, 12);
  ctx.fillStyle = "#33565f";
  ctx.beginPath();
  ctx.moveTo(center.x - 17, center.y - 2);
  ctx.lineTo(center.x + 17, center.y - 2);
  ctx.lineTo(center.x + 10, center.y + 11);
  ctx.lineTo(center.x - 10, center.y + 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#4d8694";
  ctx.fillRect(center.x - 18, center.y - 6, 36, 5);
  if (lit) {
    const sway = Math.sin(state.visualTime * 9 + brazier.x) * 2.4;
    const flameHeight = 26 + Math.sin(state.visualTime * 13 + brazier.y * 3) * 4;
    ctx.fillStyle = COLORS.emberRed;
    ctx.beginPath();
    ctx.moveTo(center.x - 9, center.y - 5);
    ctx.quadraticCurveTo(center.x - 8, center.y - flameHeight * 0.6, center.x + sway, center.y - flameHeight);
    ctx.quadraticCurveTo(center.x + 8, center.y - flameHeight * 0.6, center.x + 9, center.y - 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.amberBright;
    ctx.beginPath();
    ctx.moveTo(center.x - 5, center.y - 5);
    ctx.quadraticCurveTo(center.x - 4, center.y - flameHeight * 0.45, center.x + sway * 0.7, center.y - flameHeight * 0.72);
    ctx.quadraticCurveTo(center.x + 5, center.y - flameHeight * 0.45, center.x + 5, center.y - 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.flameCore;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y - 9, 3.2, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = "rgba(201,244,247,0.5)";
    ctx.font = "700 10px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("rekindling", center.x, center.y - 14);
  }
  ctx.restore();
}

function drawSeal(ctx, state, seal) {
  if (seal.taken) return;
  const bob = Math.sin(state.visualTime * 2.6 + seal.index * 2.1) * 4;
  const center = worldToScreen(state, seal.x + 0.5, seal.y + 0.5);
  const cy = center.y + bob;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  drawGlow(ctx, center.x, cy, 46, "rgba(255,179,71,0.34)");
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 17, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = COLORS.amber;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(center.x, cy - 17);
  ctx.lineTo(center.x + 12, cy);
  ctx.lineTo(center.x, cy + 17);
  ctx.lineTo(center.x - 12, cy);
  ctx.closePath();
  const facet = ctx.createLinearGradient(center.x - 12, cy - 17, center.x + 12, cy + 17);
  facet.addColorStop(0, "#ffe9a8");
  facet.addColorStop(0.5, COLORS.amberBright);
  facet.addColorStop(1, "#e07b2a");
  ctx.fillStyle = facet;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fff3c4";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(center.x, cy - 17);
  ctx.lineTo(center.x, cy + 17);
  ctx.moveTo(center.x - 12, cy);
  ctx.lineTo(center.x + 12, cy);
  ctx.strokeStyle = "rgba(255,243,196,0.65)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawFloodgate(ctx, state) {
  const topLeft = worldToScreen(state, state.gate.x, state.gate.y);
  const cx = topLeft.x + TILE_SIZE / 2;
  ctx.save();
  ctx.fillStyle = "rgba(4,20,26,0.55)";
  ctx.fillRect(topLeft.x + 3, topLeft.y + 3, TILE_SIZE - 6, TILE_SIZE - 6);
  // Stone frame.
  ctx.fillStyle = "#33565f";
  ctx.fillRect(topLeft.x + 2, topLeft.y + 2, 7, TILE_SIZE - 4);
  ctx.fillRect(topLeft.x + TILE_SIZE - 9, topLeft.y + 2, 7, TILE_SIZE - 4);
  ctx.fillRect(topLeft.x + 2, topLeft.y + 2, TILE_SIZE - 4, 8);
  ctx.fillStyle = "#4d8694";
  ctx.fillRect(topLeft.x + 2, topLeft.y + 2, TILE_SIZE - 4, 3);
  // Bars rise as the gate opens.
  const lift = state.gateOpen ? TILE_SIZE * 0.62 : 0;
  ctx.fillStyle = state.gateOpen ? "rgba(159,232,176,0.75)" : "#9fc6cc";
  for (let i = 0; i < 4; i += 1) {
    const barX = topLeft.x + 13 + i * 7.5;
    ctx.fillRect(barX, topLeft.y + 9 - lift, 3.6, TILE_SIZE - 14);
  }
  ctx.fillStyle = state.gateOpen ? "rgba(159,232,176,0.5)" : "#6d99a1";
  ctx.fillRect(topLeft.x + 10, topLeft.y + TILE_SIZE - 14 - lift, TILE_SIZE - 20, 4);
  // Three seal sockets across the lintel.
  for (let i = 0; i < SEALS_PER_FLOOR; i += 1) {
    const socketX = cx + (i - 1) * 13;
    const lit = i < state.sealsCollected;
    if (lit) {
      ctx.globalCompositeOperation = "lighter";
      drawGlow(ctx, socketX, topLeft.y + 6, 15, "rgba(255,179,71,0.5)");
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.beginPath();
    ctx.moveTo(socketX, topLeft.y + 1);
    ctx.lineTo(socketX + 5, topLeft.y + 6);
    ctx.lineTo(socketX, topLeft.y + 11);
    ctx.lineTo(socketX - 5, topLeft.y + 6);
    ctx.closePath();
    ctx.fillStyle = lit ? COLORS.amberBright : "rgba(10,34,42,0.9)";
    ctx.fill();
    ctx.strokeStyle = lit ? "#fff3c4" : "#6d99a1";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fillStyle = state.gateOpen ? COLORS.good : COLORS.inkDim;
  ctx.font = "800 9.5px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(state.gateOpen ? "FLOODGATE OPEN" : "FLOODGATE", cx, topLeft.y - 7);
  ctx.restore();
}

function drawDawnDoor(ctx, state) {
  const topLeft = worldToScreen(state, state.door.x, state.door.y);
  const cx = topLeft.x + TILE_SIZE / 2;
  const baseY = topLeft.y + TILE_SIZE - 3;
  const open = state.gateOpen;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const pulse = 1 + Math.sin(state.visualTime * 2.2) * 0.1;
  drawGlow(
    ctx,
    cx,
    topLeft.y + TILE_SIZE / 2,
    (open ? 96 : 58) * pulse,
    open ? "rgba(255,224,150,0.42)" : "rgba(255,224,150,0.20)",
  );
  if (open) {
    ctx.strokeStyle = "rgba(255,240,184,0.30)";
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(cx, topLeft.y + 12);
      ctx.lineTo(cx + i * 34, baseY + 16);
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = "source-over";
  // Arched doorway, always the brightest thing on its floor.
  ctx.beginPath();
  ctx.moveTo(cx - 16, baseY);
  ctx.lineTo(cx - 16, topLeft.y + 18);
  ctx.arc(cx, topLeft.y + 18, 16, Math.PI, 0);
  ctx.lineTo(cx + 16, baseY);
  ctx.closePath();
  const doorGradient = ctx.createLinearGradient(0, topLeft.y, 0, baseY);
  doorGradient.addColorStop(0, "#fffbe8");
  doorGradient.addColorStop(0.55, COLORS.doorGold);
  doorGradient.addColorStop(1, open ? "#ffb347" : "#c99a4a");
  ctx.fillStyle = doorGradient;
  ctx.fill();
  ctx.strokeStyle = "#8a6420";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = "rgba(138,100,32,0.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, topLeft.y + 4);
  ctx.lineTo(cx, baseY);
  ctx.stroke();
  if (!open) {
    ctx.strokeStyle = "rgba(40,60,66,0.85)";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx - 16, topLeft.y + 24);
    ctx.lineTo(cx + 16, topLeft.y + 36);
    ctx.moveTo(cx + 16, topLeft.y + 24);
    ctx.lineTo(cx - 16, topLeft.y + 36);
    ctx.stroke();
  }
  ctx.fillStyle = open ? "#fff3c4" : COLORS.inkDim;
  ctx.font = "800 9.5px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(open ? "DAWN DOOR — GO!" : "DAWN DOOR", cx, baseY + 15);
  ctx.restore();
}

function drawVisionCone(ctx, state, wraith) {
  const center = worldToScreen(state, wraith.gx, wraith.gy);
  const facing = Math.atan2(wraith.dirY, wraith.dirX);
  const radius = WRAITH_VISION_RANGE * TILE_SIZE;
  ctx.save();
  const gradient = ctx.createRadialGradient(center.x, center.y, 8, center.x, center.y, radius);
  gradient.addColorStop(0, "rgba(160,240,248,0.26)");
  gradient.addColorStop(1, "rgba(160,240,248,0.015)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(center.x, center.y);
  ctx.arc(center.x, center.y, radius, facing - 0.62, facing + 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(160,240,248,0.20)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawWraith(ctx, state, wraith) {
  drawVisionCone(ctx, state, wraith);
  const center = worldToScreen(state, wraith.gx, wraith.gy);
  const drift = Math.sin(state.visualTime * 2.1 + wraith.phase) * 3;
  const cy = center.y + drift;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  drawGlow(ctx, center.x, cy, 40, "rgba(140,230,240,0.20)");
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 18, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Translucent hooded shroud with a tattered hem.
  ctx.fillStyle = "rgba(205,242,246,0.78)";
  ctx.beginPath();
  ctx.moveTo(center.x, cy - 22);
  ctx.quadraticCurveTo(center.x + 15, cy - 18, center.x + 14, cy + 4);
  ctx.lineTo(center.x + 11, cy + 18);
  ctx.lineTo(center.x + 5, cy + 12);
  ctx.lineTo(center.x, cy + 19);
  ctx.lineTo(center.x - 6, cy + 12);
  ctx.lineTo(center.x - 12, cy + 18);
  ctx.lineTo(center.x - 14, cy + 2);
  ctx.quadraticCurveTo(center.x - 15, cy - 18, center.x, cy - 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(10,40,50,0.88)";
  ctx.beginPath();
  ctx.ellipse(center.x, cy - 11, 8.5, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const eyeShiftX = wraith.dirX * 2.4;
  const eyeShiftY = wraith.dirY * 2;
  ctx.fillStyle = COLORS.cyanPale;
  ctx.shadowColor = COLORS.cyan;
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.arc(center.x - 3.4 + eyeShiftX, cy - 12 + eyeShiftY, 1.9, 0, Math.PI * 2);
  ctx.arc(center.x + 3.4 + eyeShiftX, cy - 12 + eyeShiftY, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawKeeper(ctx, state) {
  const player = state.player;
  const center = worldToScreen(state, player.gx, player.gy);
  const bob = player.moving ? Math.abs(Math.sin(state.visualTime * 13)) * 2.6 : Math.sin(state.visualTime * 2.4) * 0.8;
  const cy = center.y - bob;
  const blinkOut = state.invulnerableSeconds > 0 && Math.sin(state.visualTime * 26) > 0.35;
  ctx.save();
  if (blinkOut) ctx.globalAlpha = 0.45;
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 18, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(center.x, cy - 24, center.x, cy + 20);
  cloak.addColorStop(0, "#8a4b2a");
  cloak.addColorStop(0.55, "#6e3a20");
  cloak.addColorStop(1, "#4c2714");
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(center.x, cy - 25);
  ctx.quadraticCurveTo(center.x + 15, cy - 19, center.x + 13, cy + 6);
  ctx.lineTo(center.x + 15, cy + 19);
  ctx.quadraticCurveTo(center.x, cy + 23, center.x - 15, cy + 19);
  ctx.lineTo(center.x - 13, cy + 6);
  ctx.quadraticCurveTo(center.x - 15, cy - 19, center.x, cy - 25);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,0.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Hood opening and face in shadow.
  ctx.fillStyle = "#2a160b";
  ctx.beginPath();
  ctx.ellipse(center.x, cy - 14, 8.6, 9.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f0c297";
  ctx.beginPath();
  ctx.ellipse(center.x + player.dirX * 1.6, cy - 12.5 + player.dirY * 1.2, 5.6, 6.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a160b";
  ctx.beginPath();
  ctx.arc(center.x - 2.2 + player.dirX * 1.6, cy - 13.5 + player.dirY * 1.2, 1.15, 0, Math.PI * 2);
  ctx.arc(center.x + 2.2 + player.dirX * 1.6, cy - 13.5 + player.dirY * 1.2, 1.15, 0, Math.PI * 2);
  ctx.fill();
  // Scarf knot.
  ctx.fillStyle = COLORS.amber;
  ctx.beginPath();
  ctx.arc(center.x, cy - 3, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Lantern held toward the facing side.
  const lanternX = center.x + (player.dirX !== 0 ? player.dirX * 17 : 15);
  const lanternY = cy + 6 + player.dirY * 7 + Math.sin(state.visualTime * 5.2) * 1.4;
  ctx.strokeStyle = "#3a2a18";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(center.x + player.dirX * 8, cy + 1);
  ctx.lineTo(lanternX, lanternY - 9);
  ctx.stroke();
  ctx.globalCompositeOperation = "lighter";
  const flicker = 1 + Math.sin(state.visualTime * 12.7) * 0.07 + Math.sin(state.visualTime * 29.3) * 0.04;
  drawGlow(ctx, lanternX, lanternY, 34 * flicker, "rgba(255,190,90,0.55)");
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#2c1e10";
  ctx.fillRect(lanternX - 6, lanternY - 9, 12, 17);
  ctx.fillStyle = COLORS.flameCore;
  ctx.fillRect(lanternX - 4, lanternY - 6, 8, 11);
  ctx.fillStyle = COLORS.amber;
  ctx.beginPath();
  ctx.ellipse(lanternX, lanternY, 2.6, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#57401f";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(lanternX - 6, lanternY - 9, 12, 17);
  ctx.restore();
}

function drawPathPreview(ctx, state) {
  if (!state.pathPreview || state.pathPreview.length < 2) return;
  ctx.save();
  state.pathPreview.forEach((cell, index) => {
    if (index === 0) return;
    const center = worldToScreen(state, cell.x + 0.5, cell.y + 0.5);
    const isGoal = index === state.pathPreview.length - 1;
    const pulse = 1 + Math.sin(state.visualTime * 6 - index * 0.55) * 0.22;
    ctx.fillStyle = isGoal ? "rgba(255,243,196,0.95)" : "rgba(255,179,71,0.78)";
    ctx.shadowColor = COLORS.amber;
    ctx.shadowBlur = isGoal ? 14 : 7;
    ctx.beginPath();
    ctx.arc(center.x, center.y, (isGoal ? 7 : 4.6) * pulse, 0, Math.PI * 2);
    ctx.fill();
    if (isGoal) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,243,196,0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(center.x, center.y, 12 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  ctx.restore();
}

function drawBellRingAndPointer(ctx, state) {
  const playerCenter = worldToScreen(state, state.player.gx, state.player.gy);
  ctx.save();
  if (state.bellRing.active) {
    const radius = state.bellRing.radius * TILE_SIZE;
    const fade = Math.max(0, 1 - state.bellRing.radius / 9);
    ctx.strokeStyle = `rgba(127,224,232,${0.75 * fade})`;
    ctx.lineWidth = 4;
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(playerCenter.x, playerCenter.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(201,244,247,${0.45 * fade})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(playerCenter.x, playerCenter.y, Math.max(4, radius - 20), 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  if (state.bellPointerSeconds > 0) {
    const target = nearestUntakenSeal(state) || state.door;
    const targetCenter = worldToScreen(state, target.x + 0.5, target.y + 0.5);
    const angle = Math.atan2(targetCenter.y - playerCenter.y, targetCenter.x - playerCenter.x);
    const arrowDistance = 64 + Math.sin(state.visualTime * 5) * 5;
    const arrowX = playerCenter.x + Math.cos(angle) * arrowDistance;
    const arrowY = playerCenter.y + Math.sin(angle) * arrowDistance;
    ctx.translate(arrowX, arrowY);
    ctx.rotate(angle);
    ctx.fillStyle = COLORS.amberBright;
    ctx.shadowColor = COLORS.amber;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -10);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function nearestUntakenSeal(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const seal of state.seals) {
    if (seal.taken) continue;
    const distance = Math.abs(seal.x - state.player.cx) + Math.abs(seal.y - state.player.cy);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = seal;
    }
  }
  return best;
}

function drawParticles(ctx, state) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const particle of state.particles) {
    const point = worldToScreen(state, particle.x, particle.y);
    const lifeFraction = Math.max(0, particle.life / particle.maxLife);
    ctx.globalAlpha = Math.min(1, lifeFraction * 1.6) * particle.alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, particle.size * (0.5 + lifeFraction * 0.7), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloaters(ctx, state) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const floater of state.floaters) {
    const point = worldToScreen(state, floater.x, floater.y);
    ctx.globalAlpha = Math.min(1, floater.life / 0.5);
    ctx.font = "900 19px 'Segoe UI', Arial, sans-serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(2,14,19,0.85)";
    ctx.strokeText(floater.text, point.x, point.y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, point.x, point.y);
  }
  ctx.restore();
}

function drawLanternLightAndVignette(ctx, state) {
  const playerCenter = worldToScreen(state, state.player.gx, state.player.gy);
  ctx.save();
  ctx.beginPath();
  ctx.rect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);
  ctx.clip();
  const flicker = 1 + Math.sin(state.visualTime * 11.3) * 0.025 + Math.sin(state.visualTime * 23.7) * 0.015;
  const lightRadius = TILE_SIZE * (4.6 + (state.flame / 100) * 2.4) * flicker;
  ctx.globalCompositeOperation = "lighter";
  drawGlow(ctx, playerCenter.x, playerCenter.y, lightRadius, "rgba(255,176,84,0.20)");
  ctx.globalCompositeOperation = "source-over";
  // Gentle edge darkening; the far maze stays legible.
  const vignette = ctx.createRadialGradient(
    playerCenter.x,
    playerCenter.y,
    lightRadius * 0.9,
    playerCenter.x,
    playerCenter.y,
    Math.max(VIEWPORT.width, VIEWPORT.height) * 0.72,
  );
  vignette.addColorStop(0, "rgba(2,12,17,0)");
  vignette.addColorStop(1, "rgba(2,12,17,0.42)");
  ctx.fillStyle = vignette;
  ctx.fillRect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);
  if (state.damageFlash > 0.01) {
    const flash = ctx.createRadialGradient(640, 440, 240, 640, 440, 760);
    flash.addColorStop(0, "rgba(255,60,40,0)");
    flash.addColorStop(1, `rgba(255,60,40,${0.5 * state.damageFlash})`);
    ctx.fillStyle = flash;
    ctx.fillRect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);
  }
  ctx.restore();
}

export function drawGameScene(ctx, state) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);
  ctx.clip();
  if (state.shake > 0.01) {
    const magnitude = state.shake * 9;
    ctx.translate(
      Math.sin(state.visualTime * 71) * magnitude,
      Math.cos(state.visualTime * 83) * magnitude * 0.7,
    );
  }
  drawArchiveBackdrop(ctx, state);
  const range = visibleCellRange(state);
  drawFloorTiles(ctx, state, range);
  drawPathPreview(ctx, state);
  for (const brazier of state.braziers) drawBrazier(ctx, state, brazier);
  drawFloodgate(ctx, state);
  drawDawnDoor(ctx, state);
  for (const seal of state.seals) drawSeal(ctx, state, seal);
  drawExtrudedWalls(ctx, state, range);
  for (const wraith of state.wraiths) drawWraith(ctx, state, wraith);
  drawKeeper(ctx, state);
  drawBellRingAndPointer(ctx, state);
  drawParticles(ctx, state);
  drawLanternLightAndVignette(ctx, state);
  drawFloaters(ctx, state);
  ctx.restore();
}

// Heads-up display and full-screen panels: the always-on stat bar plus
// title, help, pause, floor-clear, victory and game-over screens.

import {
  BELL_COOLDOWN_SECONDS,
  COLORS,
  FLAME_MAX,
  HUD_HEIGHT,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MEDAL_CATALOG,
  SEALS_PER_FLOOR,
  TOTAL_FLOORS,
} from "./config.js";

export function formatClock(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = Math.floor(safe % 60);
  const centiseconds = Math.floor((safe * 100) % 100);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
}

function drawSealDiamond(ctx, cx, cy, radius, lit) {
  ctx.save();
  if (lit) {
    ctx.shadowColor = COLORS.amber;
    ctx.shadowBlur = 10;
  }
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx + radius, cy);
  ctx.lineTo(cx, cy + radius);
  ctx.lineTo(cx - radius, cy);
  ctx.closePath();
  ctx.fillStyle = lit ? COLORS.amberBright : "rgba(143,184,189,0.22)";
  ctx.fill();
  ctx.strokeStyle = lit ? "#fff3c4" : "rgba(143,184,189,0.55)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawStatBlock(ctx, label, value, x, accent = COLORS.ink) {
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = COLORS.inkFaint;
  ctx.font = "700 10px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(label, x, 15);
  ctx.fillStyle = accent;
  ctx.font = "800 22px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(value, x, 38);
  ctx.restore();
}

function drawFlameBar(ctx, state, x, y, width) {
  const fraction = Math.max(0, Math.min(1, state.flame / FLAME_MAX));
  ctx.save();
  ctx.fillStyle = COLORS.inkFaint;
  ctx.font = "700 10px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("LANTERN FLAME", x, y - 13);

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.roundRect(x, y - 2, width, 15, 7);
  ctx.fill();
  const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
  gradient.addColorStop(0, COLORS.emberRed);
  gradient.addColorStop(0.55, COLORS.amber);
  gradient.addColorStop(1, COLORS.amberBright);
  ctx.fillStyle = state.flame < 22 && Math.sin(state.visualTime * 9) > 0 ? COLORS.danger : gradient;
  if (fraction > 0.01) {
    ctx.beginPath();
    ctx.roundRect(x + 2, y, Math.max(8, (width - 4) * fraction), 11, 5);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(255,209,102,0.65)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y - 2, width, 15, 7);
  ctx.stroke();

  ctx.fillStyle = state.flame < 22 ? COLORS.danger : COLORS.ink;
  ctx.font = "800 17px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`${Math.ceil(state.flame)}%`, x + width + 10, y + 6);
  ctx.restore();
}

function drawBellIndicator(ctx, state, x, y) {
  const ready = state.bellCooldownSeconds <= 0;
  const fraction = ready ? 1 : 1 - state.bellCooldownSeconds / BELL_COOLDOWN_SECONDS;
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = COLORS.inkFaint;
  ctx.font = "700 10px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("BELL [SPACE]", x, y - 13);
  ctx.strokeStyle = "rgba(127,224,232,0.4)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x + 13, y + 6, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = ready ? COLORS.cyan : "rgba(127,224,232,0.75)";
  ctx.beginPath();
  ctx.arc(x + 13, y + 6, 11, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = ready ? COLORS.cyanPale : COLORS.inkDim;
  ctx.font = "800 15px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(ready ? "READY" : `${state.bellCooldownSeconds.toFixed(1)}s`, x + 32, y + 6);
  ctx.restore();
}

export function drawHudBar(ctx, state) {
  ctx.save();
  ctx.fillStyle = COLORS.hudBar;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);
  const sheen = ctx.createLinearGradient(0, 0, LOGICAL_WIDTH, 0);
  sheen.addColorStop(0, "rgba(255,179,71,0.14)");
  sheen.addColorStop(0.4, "rgba(127,224,232,0.05)");
  sheen.addColorStop(1, "rgba(255,179,71,0.10)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);
  ctx.fillStyle = COLORS.hudEdge;
  ctx.fillRect(0, HUD_HEIGHT - 2, LOGICAL_WIDTH, 2);

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.amberBright;
  ctx.font = "900 21px Georgia, 'Times New Roman', serif";
  ctx.fillText("EMBERWICK", 18, 20);
  ctx.fillStyle = COLORS.inkDim;
  ctx.font = "600 11.5px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(state.objective, 18, 47);
  ctx.fillStyle = COLORS.inkFaint;
  ctx.font = "600 10.5px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`seed ${state.seedStr}`, 18, 63);

  drawStatBlock(ctx, `FLOOR ${state.floorIndex + 1}/${TOTAL_FLOORS}`, state.floorName, 330, COLORS.cyanPale);
  drawStatBlock(ctx, "TIME", formatClock(state.time), 548);
  drawStatBlock(ctx, "STEPS", String(state.steps), 668);

  ctx.fillStyle = COLORS.inkFaint;
  ctx.font = "700 10px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("EMBER SEALS", 748, 15);
  for (let i = 0; i < SEALS_PER_FLOOR; i += 1) {
    drawSealDiamond(ctx, 762 + i * 30, 38, 11, i < state.sealsCollected);
  }
  ctx.fillStyle = COLORS.ink;
  ctx.font = "800 20px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`${state.sealsCollected}/${SEALS_PER_FLOOR}`, 848, 38);

  drawFlameBar(ctx, state, 918, 34, 168);
  drawBellIndicator(ctx, state, 1146, 34);

  if (state.muted) {
    ctx.fillStyle = COLORS.inkFaint;
    ctx.font = "700 11px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("MUTED [M]", LOGICAL_WIDTH - 14, 63);
  }
  ctx.restore();
}

function dimScreen(ctx, alpha = 0.62) {
  ctx.save();
  ctx.fillStyle = `rgba(2, 14, 19, ${alpha})`;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.restore();
}

function drawCenteredPanel(ctx, width, height) {
  const x = (LOGICAL_WIDTH - width) / 2;
  const y = (LOGICAL_HEIGHT - height) / 2;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = "rgba(6, 32, 40, 0.96)";
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 18);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,179,71,0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 7, y + 7, width - 14, height - 14, 13);
  ctx.stroke();
  ctx.restore();
  return { x, y, width, height };
}

function centeredText(ctx, text, y, font, color) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, LOGICAL_WIDTH / 2, y);
  ctx.restore();
}

export function drawTitleScreen(ctx, state) {
  dimScreen(ctx, 0.58);
  ctx.save();
  const glow = ctx.createRadialGradient(640, 250, 30, 640, 250, 430);
  glow.addColorStop(0, "rgba(255,179,71,0.22)");
  glow.addColorStop(1, "rgba(255,179,71,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(255,166,66,0.75)";
  ctx.shadowBlur = 34;
  ctx.fillStyle = COLORS.amberBright;
  ctx.font = "900 92px Georgia, 'Times New Roman', serif";
  ctx.fillText("EMBERWICK", LOGICAL_WIDTH / 2, 178);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.ink;
  ctx.font = "italic 600 24px Georgia, 'Times New Roman', serif";
  ctx.fillText("Carry the last flame through the drowned archive.", LOGICAL_WIDTH / 2, 240);
  ctx.fillStyle = COLORS.cyanPale;
  ctx.font = "600 17px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(
    "Gather 3 Ember Seals, open the Floodgate, reach the Dawn Door — before your lantern dies.",
    LOGICAL_WIDTH / 2,
    264,
  );

  const panel = drawCenteredPanel(ctx, 760, 252);
  const lines = [
    ["WASD / Arrow keys", "walk the stacks (turns are buffered)"],
    ["Mouse hover + click", "preview a route, then auto-walk it"],
    ["Shift", "dash — faster, but it burns flame"],
    ["Space", "toll the bell: reveal corridors, point to a seal"],
    ["P  ·  H  ·  M  ·  R", "pause · help · mute · restart the run"],
  ];
  ctx.textBaseline = "middle";
  lines.forEach(([keys, meaning], index) => {
    const lineY = panel.y + 42 + index * 36;
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.amberBright;
    ctx.font = "800 16px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(keys, LOGICAL_WIDTH / 2 - 18, lineY);
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "600 16px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(meaning, LOGICAL_WIDTH / 2 + 18, lineY);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = COLORS.inkDim;
  ctx.font = "600 14.5px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(
    `3 floors · daily seed ${state.seedStr} · ${MEDAL_CATALOG.length} keeper medals to earn · every wrong turn burns flame`,
    LOGICAL_WIDTH / 2,
    panel.y + panel.height - 26,
  );

  const pulse = 0.72 + Math.sin(state.visualTime * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 27px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("Press ENTER to light the lantern", LOGICAL_WIDTH / 2, 660);
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.inkFaint;
  ctx.font = "600 13px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("Tide-wraiths patrol the dark. Their gaze costs flame and time — braziers are your mercy.", LOGICAL_WIDTH / 2, 698);
  ctx.restore();
}

export function drawHelpOverlay(ctx, state) {
  dimScreen(ctx, 0.68);
  const panel = drawCenteredPanel(ctx, 820, 520);
  centeredText(ctx, "THE KEEPER'S CHARGE", panel.y + 52, "900 34px Georgia, serif", COLORS.amberBright);
  const paragraphs = [
    "Your lantern is always dying. Every second and every dash drinks its flame;",
    "braziers refill it, and an empty lantern ends the run where you stand.",
    "",
    "Three Ember Seals sleep on each floor. Collect them all and the Floodgate",
    "opens; step through the Dawn Door to descend. Three floors guard the dawn.",
    "",
    "Tide-wraiths drift the corridors inside pale vision cones. A touch or a",
    "close gaze tears away flame and adds 8 seconds to your clock.",
    "",
    "Toll the bell (Space) to ring the archive: nearby corridors chart themselves",
    "on your map and an arrow leans toward the nearest seal. Hover to preview a",
    "route with dotted amber, click to walk it. Wrong turns are never free.",
  ];
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "600 17px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = COLORS.ink;
  paragraphs.forEach((line, index) => {
    ctx.fillText(line, LOGICAL_WIDTH / 2, panel.y + 104 + index * 27);
  });
  ctx.restore();
  centeredText(
    ctx,
    `Seed ${state.seedStr} · Floor ${state.floorIndex + 1} of ${TOTAL_FLOORS} · Press H or Enter to return`,
    panel.y + panel.height - 38,
    "800 16px 'Segoe UI', Arial, sans-serif",
    COLORS.cyanPale,
  );
}

export function drawPausedOverlay(ctx) {
  dimScreen(ctx, 0.55);
  const panel = drawCenteredPanel(ctx, 460, 210);
  centeredText(ctx, "PAUSED", panel.y + 66, "900 44px Georgia, serif", COLORS.amberBright);
  centeredText(ctx, "The flame holds its breath.", panel.y + 116, "italic 600 18px Georgia, serif", COLORS.ink);
  centeredText(ctx, "Press P or Enter to continue", panel.y + 158, "800 16px 'Segoe UI', Arial, sans-serif", COLORS.cyanPale);
}

export function drawFloorClearBanner(ctx, state) {
  ctx.save();
  const bannerY = 300;
  ctx.fillStyle = "rgba(6, 32, 40, 0.88)";
  ctx.fillRect(0, bannerY, LOGICAL_WIDTH, 128);
  ctx.fillStyle = "rgba(255,209,102,0.8)";
  ctx.fillRect(0, bannerY, LOGICAL_WIDTH, 2);
  ctx.fillRect(0, bannerY + 126, LOGICAL_WIDTH, 2);
  ctx.restore();
  centeredText(
    ctx,
    `FLOOR ${state.floorIndex + 1} CLEARED`,
    bannerY + 44,
    "900 42px Georgia, serif",
    COLORS.amberBright,
  );
  centeredText(
    ctx,
    `${state.floorName} sinks behind you — the lantern drinks deep (+30 flame)`,
    bannerY + 88,
    "600 18px 'Segoe UI', Arial, sans-serif",
    COLORS.ink,
  );
}

function drawResultRows(ctx, rows, startY) {
  ctx.save();
  ctx.textBaseline = "middle";
  rows.forEach(([label, value], index) => {
    const rowY = startY + index * 34;
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.inkFaint;
    ctx.font = "700 14px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(label, LOGICAL_WIDTH / 2 - 16, rowY);
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "800 19px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(value, LOGICAL_WIDTH / 2 + 16, rowY);
  });
  ctx.restore();
}

export function drawVictoryPanel(ctx, state) {
  dimScreen(ctx, 0.6);
  const panel = drawCenteredPanel(ctx, 780, 590);
  centeredText(ctx, "DAWN REACHED", panel.y + 56, "900 48px Georgia, serif", COLORS.doorGold);
  centeredText(
    ctx,
    "The last flame crosses the threshold, and the archive exhales.",
    panel.y + 102,
    "italic 600 18px Georgia, serif",
    COLORS.ink,
  );
  drawResultRows(
    ctx,
    [
      ["TOTAL TIME", formatClock(state.time)],
      ["TOTAL STEPS", String(state.totalSteps)],
      ["EMBER SEALS", `${state.totalSeals} / ${SEALS_PER_FLOOR * TOTAL_FLOORS}`],
      ["FLAME REMAINING", `${Math.ceil(state.flame)}%`],
      ["WRAITH STRIKES", String(state.wraithHits)],
      ["KEEPER GRADE", state.grade],
    ],
    panel.y + 146,
  );
  centeredText(
    ctx,
    `MEDALS EARNED — ${state.medals.length} of ${MEDAL_CATALOG.length}`,
    panel.y + 372,
    "800 15px 'Segoe UI', Arial, sans-serif",
    COLORS.amberBright,
  );
  const medalText = state.medals.length > 0 ? state.medals.join("  ·  ") : "None this run — the dawn is patient.";
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "600 15.5px 'Segoe UI', Arial, sans-serif";
  ctx.fillStyle = COLORS.cyanPale;
  const words = medalText.split(" ");
  let line = "";
  let lineY = panel.y + 404;
  for (const word of words) {
    if ((line + " " + word).length > 78 && line.length > 0) {
      ctx.fillText(line, LOGICAL_WIDTH / 2, lineY);
      line = word;
      lineY += 26;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) ctx.fillText(line, LOGICAL_WIDTH / 2, lineY);
  ctx.restore();
  centeredText(
    ctx,
    "Press ENTER to run the archive again",
    panel.y + panel.height - 36,
    "900 19px 'Segoe UI', Arial, sans-serif",
    "#ffffff",
  );
}

export function drawGameOverPanel(ctx, state) {
  dimScreen(ctx, 0.7);
  const panel = drawCenteredPanel(ctx, 700, 470);
  centeredText(ctx, "THE FLAME IS OUT", panel.y + 62, "900 44px Georgia, serif", COLORS.danger);
  centeredText(
    ctx,
    `Darkness takes ${state.floorName}. The seals keep their counsel.`,
    panel.y + 112,
    "italic 600 18px Georgia, serif",
    COLORS.ink,
  );
  drawResultRows(
    ctx,
    [
      ["SURVIVED", formatClock(state.time)],
      ["FLOOR REACHED", `${state.floorIndex + 1} / ${TOTAL_FLOORS}`],
      ["STEPS TAKEN", String(state.totalSteps)],
      ["SEALS GATHERED", String(state.totalSeals)],
      ["CHARTED", `${state.exploredPct}% of this floor`],
    ],
    panel.y + 162,
  );
  centeredText(
    ctx,
    "Braziers refill the lantern. The bell finds the way. Dash sparingly.",
    panel.y + 356,
    "600 16px 'Segoe UI', Arial, sans-serif",
    COLORS.cyanPale,
  );
  centeredText(
    ctx,
    "Press ENTER to relight and retry",
    panel.y + panel.height - 40,
    "900 20px 'Segoe UI', Arial, sans-serif",
    "#ffffff",
  );
}

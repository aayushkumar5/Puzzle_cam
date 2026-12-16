import { state } from "./state.js";
import { canvas, ctx, videoEl, progressBadge, progressText, modeBadge, modeBadgeText } from "./dom.js";
import { HAND_CONNECTIONS, BRAND_COLORS, LM, TIMED_LIMIT_SEC } from "./constants.js";
import { renderPhotoFilter } from "./filters.js";
import { getScratchCanvas } from "./filterUtils.js";
import { toPixel, mirrorLandmarkX, isPinching } from "./handTracking.js";

export function formatElapsed(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function drawVideoFrame() {
  if (videoEl && videoEl.srcObject && videoEl.readyState >= 2) {
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  } else {
    // Dark studio backdrop when running in upload-only / no-camera mode
    ctx.save();
    ctx.fillStyle = "#111114";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = step; x < canvas.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = step; y < canvas.height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function applyBWInsideBox(box) {
  const x = Math.max(0, Math.round(box.x));
  const y = Math.max(0, Math.round(box.y));
  const w = Math.min(canvas.width - x, Math.round(box.width));
  const h = Math.min(canvas.height - y, Math.round(box.height));
  if (w <= 0 || h <= 0) return;

  const src = getScratchCanvas("live_src", w, h);
  const dst = getScratchCanvas("live_dst", w, h);
  src.ctx.drawImage(canvas, x, y, w, h, 0, 0, w, h);
  renderPhotoFilter(src.canvas, dst.canvas, state.currentFilter, { preview: true, seed: 42 });
  ctx.drawImage(dst.canvas, x, y);
}

export function drawLiveFrameOverlay(box) {
  ctx.save();
  ctx.strokeStyle = "rgba(100, 133, 255, 0.7)";
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.width, box.height);

  const cornerLen = 22;
  ctx.strokeStyle = BRAND_COLORS.mint;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  const corners = [
    [box.x, box.y, 1, 1],
    [box.x + box.width, box.y, -1, 1],
    [box.x, box.y + box.height, 1, -1],
    [box.x + box.width, box.y + box.height, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + cornerLen * dy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + cornerLen * dx, cy);
    ctx.stroke();
  }
  ctx.restore();
}

export function isPointInBoard(px, py, box) {
  if (!box) return false;
  return (
    px >= box.x &&
    px <= box.x + box.width &&
    py >= box.y &&
    py <= box.y + box.height
  );
}

export function drawPinchProgressRing(box, progress) {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const radius = 26;

  ctx.save();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(105, 221, 197, 0.22)";
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = BRAND_COLORS.mint;
  ctx.lineCap = "round";
  ctx.shadowColor = "rgba(105, 221, 197, 0.85)";
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
  ctx.stroke();
  ctx.restore();
}

export function drawHandSkeleton(landmarksPx, pinching = false) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = pinching ? "rgba(105, 221, 197, 0.75)" : "rgba(100, 133, 255, 0.65)";
  ctx.shadowBlur = 10;
  ctx.strokeStyle = pinching ? BRAND_COLORS.mint : BRAND_COLORS.blue;
  ctx.lineWidth = 2.5;

  for (const [iA, iB] of HAND_CONNECTIONS) {
    const a = landmarksPx[iA];
    const b = landmarksPx[iB];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  const tips = new Set([LM.THUMB_TIP, LM.INDEX_TIP, LM.MIDDLE_TIP, LM.RING_TIP, LM.PINKY_TIP]);
  for (let i = 0; i < landmarksPx.length; i++) {
    const p = landmarksPx[i];
    const isTip = tips.has(i);
    ctx.beginPath();
    ctx.fillStyle = isTip ? (pinching ? BRAND_COLORS.yellow : BRAND_COLORS.mint) : "#F5F5F5";
    ctx.arc(p.x, p.y, isTip ? 4.5 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawHandSkeletonsOverBoard(handsLandmarks, box) {
  if (!box || !handsLandmarks || handsLandmarks.length === 0) return;

  handsLandmarks.forEach((lm, idx) => {
    const landmarksPx = lm.map((pt) => toPixel(mirrorLandmarkX(pt)));
    const overBoard = landmarksPx.some((p) => isPointInBoard(p.x, p.y, box));
    if (overBoard) {
      const pinching = isPinching(lm, idx === 0 ? "A" : "B");
      drawHandSkeleton(landmarksPx, pinching);
    }
  });
}

export function triggerCelebration(box) {
  state.puzzle.celebrationStartedAt = performance.now();
  state.puzzle.flashAlpha = 0.85;
  const palette = [BRAND_COLORS.blue, BRAND_COLORS.yellow, BRAND_COLORS.mint, BRAND_COLORS.coral];
  const confetti = [];
  for (let i = 0; i < 42; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 190;
    confetti.push({
      x: box.x + box.width / 2 + (Math.random() - 0.5) * box.width * 0.4,
      y: box.y + box.height / 2 + (Math.random() - 0.5) * box.height * 0.4,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      size: 5 + Math.random() * 6,
      color: palette[i % palette.length],
      rot: Math.random() * Math.PI,
      vRot: (Math.random() - 0.5) * 8,
    });
  }
  state.puzzle.confetti = confetti;
}

export function drawBoardAndPieces() {
  const box = state.puzzle.boardBox;
  if (!box) return;
  const now = performance.now();

  // Board dark surface
  ctx.save();
  ctx.fillStyle = "#0B0B0E";
  ctx.fillRect(box.x, box.y, box.width, box.height);
  ctx.restore();

  // Subtle grid guide (hidden in memory mode after preview)
  const hideGrid = state.gameMode === "memory" && now > state.puzzle.memoryHideAt && !state.puzzle.solved;
  if (!hideGrid) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1;
    for (let i = 1; i < state.GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(box.x + i * state.puzzle.tileW, box.y);
      ctx.lineTo(box.x + i * state.puzzle.tileW, box.y + box.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(box.x, box.y + i * state.puzzle.tileH);
      ctx.lineTo(box.x + box.width, box.y + i * state.puzzle.tileH);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Memory mode initial preview or active Hint photo reveal
  const showFullPreview =
    (state.gameMode === "memory" && now < state.puzzle.memoryHideAt) ||
    now < state.puzzle.hintRevealUntil;

  if (showFullPreview && state.puzzle.fullPhotoboothCanvas) {
    ctx.save();
    ctx.globalAlpha = state.gameMode === "memory" && now < state.puzzle.memoryHideAt ? 0.92 : 0.45;
    ctx.drawImage(state.puzzle.fullPhotoboothCanvas, box.x, box.y, box.width, box.height);
    ctx.restore();
  }

  // Sort: placed pieces underneath, dragging/selected on top
  const sorted = [...state.puzzle.pieces].sort((a, b) => {
    const score = (p) => (p.dragging ? 3 : p.keyboardSelected || p === state.puzzle.swapSelected ? 2 : p.placed ? 0 : 1);
    return score(a) - score(b);
  });

  for (const piece of sorted) {
    const pad = piece.pad || 0;
    const cx = piece.x + piece.w / 2;
    const cy = piece.y + piece.h / 2;

    let scale = 1;
    if (piece.dragging) {
      scale = 1.05;
    } else if (piece.snapBounceUntil && now < piece.snapBounceUntil) {
      const p = 1 - (piece.snapBounceUntil - now) / 220;
      scale = 1 + Math.sin(p * Math.PI) * 0.06;
    }

    ctx.save();
    ctx.translate(cx, cy);
    if (piece.rotation) {
      ctx.rotate((piece.rotation * Math.PI) / 180);
    }
    ctx.scale(scale, scale);

    if (piece.dragging) {
      ctx.shadowColor = "rgba(100, 133, 255, 0.75)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
    } else if (piece.keyboardSelected || piece === state.puzzle.swapSelected) {
      ctx.shadowColor = "rgba(255, 218, 77, 0.85)";
      ctx.shadowBlur = 14;
    }

    ctx.drawImage(
      piece.canvas,
      -piece.w / 2 - pad,
      -piece.h / 2 - pad
    );

    // Stroke contour
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const strokeColor = piece.dragging
      ? BRAND_COLORS.blue
      : piece.keyboardSelected || piece === state.puzzle.swapSelected
      ? BRAND_COLORS.yellow
      : piece.placed
      ? "rgba(105, 221, 197, 0.65)"
      : "rgba(255, 255, 255, 0.28)";
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = piece.dragging || piece.keyboardSelected ? 2.5 : 1.25;

    if (piece.path) {
      ctx.save();
      ctx.translate(-piece.w / 2 - pad, -piece.h / 2 - pad);
      ctx.stroke(piece.path);
      ctx.restore();
    } else {
      ctx.strokeRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
    }

    ctx.restore();
  }

  // Hint target destination highlight
  if (state.puzzle.hintTargetPiece && !state.puzzle.hintTargetPiece.placed) {
    const hp = state.puzzle.hintTargetPiece;
    const tx = box.x + hp.col * state.puzzle.tileW;
    const ty = box.y + hp.row * state.puzzle.tileH;
    ctx.save();
    ctx.strokeStyle = BRAND_COLORS.yellow;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(tx + 2, ty + 2, hp.w - 4, hp.h - 4);
    ctx.restore();
  }

  // Board outer frame
  ctx.save();
  ctx.strokeStyle = state.puzzle.solved
    ? BRAND_COLORS.mint
    : state.puzzle.failed
    ? BRAND_COLORS.coral
    : BRAND_COLORS.blue;
  ctx.lineWidth = 3;
  ctx.strokeRect(box.x, box.y, box.width, box.height);
  ctx.restore();

  // Celebration light sweep & confetti
  if (state.puzzle.solved) {
    const elapsed = now - state.puzzle.celebrationStartedAt;

    if (state.puzzle.flashAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${state.puzzle.flashAlpha})`;
      ctx.fillRect(box.x, box.y, box.width, box.height);
      ctx.restore();
      state.puzzle.flashAlpha *= 0.88;
    }

    if (elapsed < 900) {
      const sweepX = box.x + (elapsed / 900) * (box.width + 120) - 60;
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.width, box.height);
      ctx.clip();
      const grad = ctx.createLinearGradient(sweepX - 50, 0, sweepX + 50, 0);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.5, "rgba(255,255,255,0.28)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(box.x, box.y, box.width, box.height);
      ctx.restore();
    }

    // Confetti particles
    if (state.puzzle.confetti.length > 0 && elapsed < 2200) {
      const dt = 1 / 60;
      const alpha = Math.max(0, 1 - elapsed / 2200);
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const c of state.puzzle.confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy += 260 * dt;
        c.rot += c.vRot * dt;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.65);
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = "rgba(8, 8, 9, 0.55)";
    const bannerH = 44;
    ctx.fillRect(box.x, box.y + box.height / 2 - bannerH / 2, box.width, bannerH);
    ctx.font = `700 ${Math.max(15, Math.min(22, box.width * 0.055))}px 'Space Grotesk', sans-serif`;
    ctx.fillStyle = BRAND_COLORS.mint;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("COMPLETE! — Fist or Save to Print", box.x + box.width / 2, box.y + box.height / 2);
    ctx.restore();
  } else if (state.puzzle.failed) {
    ctx.save();
    ctx.fillStyle = "rgba(8, 8, 9, 0.72)";
    ctx.fillRect(box.x, box.y, box.width, box.height);
    ctx.font = `700 ${Math.max(18, box.width * 0.06)}px 'Space Grotesk', sans-serif`;
    ctx.fillStyle = BRAND_COLORS.coral;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("OUT OF TIME / MOVES — Try Again", box.x + box.width / 2, box.y + box.height / 2);
    ctx.restore();
  }
}

export function updateProgressBadge() {
  if (state.appState !== "puzzle") {
    progressBadge.classList.remove("visible", "solved");
    if (modeBadge) modeBadge.classList.add("hidden");
    return;
  }

  const placedCount = state.puzzle.pieces.filter((p) => p.placed).length;
  const elapsedMs = performance.now() - state.puzzleStats.startedAt;
  state.puzzleStats.elapsedSec = Math.floor(elapsedMs / 1000);
  state.puzzleStats.elapsedLabel = formatElapsed(elapsedMs);

  let extra = `${state.puzzleStats.moveCount} moves · ${state.puzzleStats.elapsedLabel}`;
  if (state.gameMode === "timed") {
    const left = Math.max(0, TIMED_LIMIT_SEC - state.puzzleStats.elapsedSec);
    extra = `${state.puzzleStats.moveCount} moves · ${left}s left`;
  } else if (state.gameMode === "moves") {
    const left = Math.max(0, state.puzzleStats.maxMoves - state.puzzleStats.moveCount);
    extra = `${left} moves left · ${state.puzzleStats.elapsedLabel}`;
  }

  progressText.textContent = `${placedCount} / ${state.puzzle.pieces.length} · ${extra}`;
  progressBadge.classList.add("visible");
  progressBadge.classList.toggle("solved", state.puzzle.solved);

  if (modeBadge && modeBadgeText) {
    modeBadge.classList.remove("hidden");
    modeBadgeText.textContent = state.isDailyChallenge
      ? `Daily · ${state.gameMode}`
      : state.gameMode.charAt(0).toUpperCase() + state.gameMode.slice(1);
  }
}

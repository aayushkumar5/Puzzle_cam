import { state } from "./state.js";
import { canvas, ctx, videoEl, statusText, undoBtn, hintBtn, rotateBtn, saveSolvedBtn } from "./dom.js";
import {
  COUNTDOWN_SECONDS,
  SNAP_DISTANCE_RATIO,
  DISPLACE_ANIM_MS,
  UNDO_STACK_LIMIT,
  DEFAULT_HINTS,
  MEMORY_PREVIEW_MS,
  TIMED_LIMIT_SEC,
  LIMITED_MOVES_MULT,
  BRAND_COLORS,
} from "./constants.js";
import { renderPhotoFilter } from "./filters.js";
import { playShutterSound, playSnapSound, playSolveSound } from "./audio.js";
import {
  applyBWInsideBox,
  updateProgressBadge,
  isPointInBoard,
  formatElapsed,
  triggerCelebration,
} from "./renderer.js";
import {
  updateCaptureButtonAvailability,
  updateUndoAvailability,
  updateGameplayButtons,
} from "./uiState.js";
import { createEdgeMap, getPieceEdges, renderJigsawPieceCanvas } from "./jigsaw.js";
import { recordPuzzleSolve } from "./stats.js";

export function resetPuzzleStats() {
  state.puzzleStats.startedAt = performance.now();
  state.puzzleStats.moveCount = 0;
  state.puzzleStats.maxMoves = state.GRID * state.GRID * LIMITED_MOVES_MULT;
  state.puzzleStats.hintsLeft = state.gameMode === "classic" ? 9 : DEFAULT_HINTS;
  state.puzzleStats.hintsUsed = 0;
  state.puzzleStats.elapsedLabel = "0:00";
  state.puzzleStats.elapsedSec = 0;
}

export function pushUndoSnapshot() {
  if (!state.puzzle.pieces.length) return;
  const snapshot = state.puzzle.pieces.map((p) => ({
    x: p.x,
    y: p.y,
    placed: p.placed,
    rotation: p.rotation || 0,
    curRow: p.curRow,
    curCol: p.curCol,
  }));
  state.undoStack.push({
    pieces: snapshot,
    emptyCell: state.puzzle.emptyCell ? { ...state.puzzle.emptyCell } : null,
  });
  if (state.undoStack.length > UNDO_STACK_LIMIT) state.undoStack.shift();
  updateUndoAvailability();
}

export function undoLastMove() {
  if (state.undoStack.length === 0 || state.appState !== "puzzle" || state.puzzle.failed) return;
  const entry = state.undoStack.pop();
  entry.pieces.forEach((snap, i) => {
    const piece = state.puzzle.pieces[i];
    if (!piece) return;
    piece.x = snap.x;
    piece.y = snap.y;
    piece.placed = snap.placed;
    piece.rotation = snap.rotation;
    piece.curRow = snap.curRow;
    piece.curCol = snap.curCol;
  });
  if (entry.emptyCell) {
    state.puzzle.emptyCell = entry.emptyCell;
  }
  state.puzzle.solved = reconcileSolvedWithSound(state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
  updateProgressBadge();
  updateUndoAvailability();
  updateGameplayButtons();
  statusText.textContent = "move undone";
}

export function initUndoControls() {
  if (undoBtn) undoBtn.addEventListener("click", undoLastMove);
  if (hintBtn) hintBtn.addEventListener("click", triggerHint);
  if (rotateBtn) rotateBtn.addEventListener("click", rotateSelectedPiece);
}

export function resetPuzzleOnly() {
  state.puzzle.boardBox = null;
  state.puzzle.pieces = [];
  state.puzzle.solved = false;
  state.puzzle.failed = false;
  state.puzzle.fullPhotoboothCanvas = null;
  state.puzzle.emptyCell = null;
  state.puzzle.swapSelected = null;
  state.puzzle.hintTargetPiece = null;
  state.puzzle.hintRevealUntil = 0;
  state.puzzle.confetti = [];
  state.appState = "tracking";
  state.countdown.active = false;
  state.drag.activeHand = null;
  state.drag.piece = null;
  state.shatter.active = false;
  state.shatter.fragments = [];
  state.shatter.pendingCanvas = null;
  state.fistHoldCounter = 0;
  state.peaceHoldCounter = 0;
  state.lastSeenFrame.box = null;
  state.lastSeenFrame.at = 0;
  state.undoStack = [];
  updateUndoAvailability();
  updateProgressBadge();
  updateCaptureButtonAvailability();
  updateGameplayButtons();
}

export function startCountdown(frameBox) {
  state.puzzle.boardBox = { ...frameBox };
  state.appState = "countdown";
  state.countdown.active = true;
  state.countdown.startedAt = performance.now();
  updateCaptureButtonAvailability();
  updateGameplayButtons();
}

export function drawCountdownOverlay(box) {
  const elapsed = (performance.now() - state.countdown.startedAt) / 1000;
  const remaining = COUNTDOWN_SECONDS - elapsed;

  if (remaining <= 0) {
    finishCountdownAndCapture(box);
    return;
  }

  applyBWInsideBox(box);

  ctx.save();
  ctx.strokeStyle = BRAND_COLORS.mint;
  ctx.lineWidth = 3;
  ctx.strokeRect(box.x, box.y, box.width, box.height);

  const n = Math.ceil(remaining);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  ctx.fillStyle = "rgba(8, 8, 9, 0.5)";
  ctx.fillRect(box.x, box.y, box.width, box.height);

  ctx.font = `700 ${Math.max(54, Math.min(box.width, box.height) * 0.42)}px 'Space Grotesk', sans-serif`;
  ctx.fillStyle = BRAND_COLORS.yellow;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(n), cx, cy);
  ctx.restore();

  statusText.textContent = `capturing in ${n}…`;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function finishCountdownAndCapture(box) {
  state.countdown.active = false;
  playShutterSound();

  const mirroredFrame = document.createElement("canvas");
  mirroredFrame.width = canvas.width;
  mirroredFrame.height = canvas.height;
  const mirroredCtx = mirroredFrame.getContext("2d");
  mirroredCtx.save();
  mirroredCtx.translate(mirroredFrame.width, 0);
  mirroredCtx.scale(-1, 1);
  mirroredCtx.drawImage(videoEl, 0, 0, mirroredFrame.width, mirroredFrame.height);
  mirroredCtx.restore();

  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = Math.max(1, Math.round(box.width));
  cropCanvas.height = Math.max(1, Math.round(box.height));
  const cropCtx = cropCanvas.getContext("2d");
  cropCtx.drawImage(
    mirroredFrame,
    box.x, box.y, box.width, box.height,
    0, 0, cropCanvas.width, cropCanvas.height
  );

  buildPuzzleFromCanvas(cropCanvas, box);
}

export function startPuzzleFromImage(img) {
  const maxW = Math.round(canvas.width * 0.72);
  const maxH = Math.round(canvas.height * 0.78);
  const imgAspect = img.naturalWidth / img.naturalHeight;
  let w = maxW;
  let h = Math.round(w / imgAspect);
  if (h > maxH) {
    h = maxH;
    w = Math.round(h * imgAspect);
  }
  w = Math.max(180, w);
  h = Math.max(180, h);

  const box = {
    x: Math.round((canvas.width - w) / 2),
    y: Math.round((canvas.height - h) / 2),
    width: w,
    height: h,
  };

  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = w;
  cropCanvas.height = h;
  cropCanvas.getContext("2d").drawImage(img, 0, 0, w, h);

  playShutterSound();
  buildPuzzleFromCanvas(cropCanvas, box);
}

function buildPuzzleFromCanvas(sourceCanvas, box) {
  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = sourceCanvas.width;
  cropCanvas.height = sourceCanvas.height;
  renderPhotoFilter(sourceCanvas, cropCanvas, state.currentFilter, { preview: false, seed: 42 });

  state.puzzle.fullPhotoboothCanvas = cropCanvas;
  state.puzzle.solved = false;
  state.puzzle.failed = false;
  state.puzzle.swapSelected = null;
  state.puzzle.hintTargetPiece = null;
  state.puzzle.hintRevealUntil = 0;
  state.puzzle.memoryHideAt = state.gameMode === "memory" ? performance.now() + MEMORY_PREVIEW_MS : 0;

  const GRID = state.GRID;
  const tileW = Math.floor(cropCanvas.width / GRID);
  const tileH = Math.floor(cropCanvas.height / GRID);
  const isJigsaw = state.gameMode !== "sliding" && state.gameMode !== "swap";
  const tabSize = isJigsaw ? Math.max(8, Math.round(Math.min(tileW, tileH) * 0.22)) : 0;
  const edgeMap = isJigsaw ? createEdgeMap(GRID) : null;

  const pieces = [];
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      if (state.gameMode === "sliding" && row === GRID - 1 && col === GRID - 1) {
        continue; // leave bottom-right cell empty
      }

      const sx = col * tileW;
      const sy = row * tileH;
      const w = col === GRID - 1 ? cropCanvas.width - sx : tileW;
      const h = row === GRID - 1 ? cropCanvas.height - sy : tileH;

      let pieceCanvas, path = null, pad = 0;
      if (isJigsaw) {
        const edges = getPieceEdges(row, col, edgeMap);
        const rendered = renderJigsawPieceCanvas(cropCanvas, sx, sy, w, h, edges, tabSize);
        pieceCanvas = rendered.pieceCanvas;
        path = rendered.path;
        pad = rendered.pad;
      } else {
        pieceCanvas = document.createElement("canvas");
        pieceCanvas.width = w;
        pieceCanvas.height = h;
        pieceCanvas.getContext("2d").drawImage(cropCanvas, sx, sy, w, h, 0, 0, w, h);
      }

      pieces.push({
        row,
        col,
        curRow: row,
        curCol: col,
        canvas: pieceCanvas,
        path,
        pad,
        w,
        h,
        x: 0,
        y: 0,
        rotation: state.gameMode === "rotation" ? [0, 90, 180, 270][Math.floor(Math.random() * 4)] : 0,
        placed: false,
        dragging: false,
        snapBounceUntil: 0,
      });
    }
  }

  if (state.gameMode === "sliding") {
    // Perform random legal slides from solved state to guarantee 100% solvability
    let empty = { row: GRID - 1, col: GRID - 1 };
    let prev = null;
    const steps = GRID * GRID * 15;
    for (let s = 0; s < steps; s++) {
      const neighbors = [
        { row: empty.row - 1, col: empty.col },
        { row: empty.row + 1, col: empty.col },
        { row: empty.row, col: empty.col - 1 },
        { row: empty.row, col: empty.col + 1 },
      ].filter(
        (n) =>
          n.row >= 0 &&
          n.row < GRID &&
          n.col >= 0 &&
          n.col < GRID &&
          (!prev || n.row !== prev.row || n.col !== prev.col)
      );
      const next = neighbors[Math.floor(Math.random() * neighbors.length)];
      const mover = pieces.find((p) => p.curRow === next.row && p.curCol === next.col);
      if (mover) {
        mover.curRow = empty.row;
        mover.curCol = empty.col;
      }
      prev = empty;
      empty = next;
    }
    state.puzzle.emptyCell = empty;
    pieces.forEach((p) => {
      p.x = box.x + p.curCol * tileW;
      p.y = box.y + p.curRow * tileH;
      p.placed = p.curRow === p.row && p.curCol === p.col;
    });
  } else {
    state.puzzle.emptyCell = null;
    const slots = [];
    for (let row = 0; row < GRID; row++) {
      for (let col = 0; col < GRID; col++) {
        slots.push({ row, col, x: box.x + col * tileW, y: box.y + row * tileH });
      }
    }
    shuffle(slots);

    pieces.forEach((piece, i) => {
      piece.curRow = slots[i].row;
      piece.curCol = slots[i].col;
      piece.x = slots[i].x;
      piece.y = slots[i].y;
      if (state.gameMode !== "swap" && isNearOwnCell(piece, box, tileW, tileH)) {
        snapPieceToCell(piece, box, tileW, tileH);
      } else if (state.gameMode === "swap") {
        piece.placed = piece.curRow === piece.row && piece.curCol === piece.col;
      }
    });
  }

  state.puzzle.boardBox = box;
  state.puzzle.pieces = pieces;
  state.puzzle.tileW = tileW;
  state.puzzle.tileH = tileH;
  state.puzzle.tabSize = tabSize;
  state.puzzle.solved = pieces.every((p) => p.placed);
  state.appState = "puzzle";
  state.fistHoldCounter = 0;
  state.peaceHoldCounter = 0;
  resetPuzzleStats();
  state.undoStack = [];
  updateUndoAvailability();
  updateProgressBadge();
  updateCaptureButtonAvailability();
  updateGameplayButtons();
}

export function isNearOwnCell(piece, box, tileW, tileH) {
  if ((piece.rotation || 0) % 360 !== 0) return false;
  const correctX = box.x + piece.col * tileW;
  const correctY = box.y + piece.row * tileH;
  const dx = piece.x - correctX;
  const dy = piece.y - correctY;
  const tolerance = Math.min(tileW, tileH) * SNAP_DISTANCE_RATIO;
  return Math.hypot(dx, dy) < tolerance;
}

export function checkModeFailure() {
  if (state.appState !== "puzzle" || state.puzzle.solved || state.puzzle.failed) return false;
  if (state.gameMode === "timed") {
    const elapsedSec = Math.floor((performance.now() - state.puzzleStats.startedAt) / 1000);
    if (elapsedSec >= TIMED_LIMIT_SEC) {
      state.puzzle.failed = true;
      updateGameplayButtons();
      return true;
    }
  } else if (state.gameMode === "moves") {
    if (state.puzzleStats.moveCount >= state.puzzleStats.maxMoves) {
      state.puzzle.failed = true;
      updateGameplayButtons();
      return true;
    }
  }
  return false;
}

export function reconcilePlacedState(box, tileW, tileH) {
  if (!box || !state.puzzle.pieces.length) return false;
  for (const piece of state.puzzle.pieces) {
    if (piece.displacing || piece.dragging) continue;
    if (state.gameMode === "sliding" || state.gameMode === "swap") {
      piece.placed = piece.curRow === piece.row && piece.curCol === piece.col;
    } else {
      piece.placed = isNearOwnCell(piece, box, tileW, tileH);
    }
  }
  return state.puzzle.pieces.every((p) => p.placed);
}

export function reconcileSolvedWithSound(box, tileW, tileH) {
  const wasSolved = state.puzzle.solved;
  const nowSolved = reconcilePlacedState(box, tileW, tileH);
  if (nowSolved && !wasSolved) {
    playSolveSound();
    triggerCelebration(box);
    recordPuzzleSolve({
      elapsedSec: Math.floor((performance.now() - state.puzzleStats.startedAt) / 1000),
      moveCount: state.puzzleStats.moveCount,
      grid: state.GRID,
      hintsUsed: state.puzzleStats.hintsUsed,
      isDaily: state.isDailyChallenge,
    });
    state.isDailyChallenge = false;
    updateGameplayButtons();
  }
  return nowSolved;
}

export function snapPieceToCell(piece, box, tileW, tileH) {
  displaceCellOccupant(piece, piece.row, piece.col, box, tileW, tileH);
  piece.x = box.x + piece.col * tileW;
  piece.y = box.y + piece.row * tileH;
  piece.rotation = 0;
  const wasPlaced = piece.placed;
  piece.placed = true;
  if (!wasPlaced) {
    piece.snapBounceUntil = performance.now() + 220;
    playSnapSound();
  }
}

export function displaceCellOccupant(piece, targetRow, targetCol, box, tileW, tileH) {
  const GRID = state.GRID;
  const cellX = box.x + targetCol * tileW;
  const cellY = box.y + targetRow * tileH;

  const occupant = state.puzzle.pieces.find((p) => {
    if (p === piece || p.displacing) return false;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    return cx >= cellX && cx < cellX + tileW && cy >= cellY && cy < cellY + tileH;
  });
  if (!occupant) return;
  if (occupant.row === targetRow && occupant.col === targetCol && occupant.placed) return;

  occupant.placed = false;

  const freeCells = [];
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      if (row === targetRow && col === targetCol) continue;
      const cx0 = box.x + col * tileW;
      const cy0 = box.y + row * tileH;
      const taken = state.puzzle.pieces.some((p) => {
        if (p === occupant || p === piece || p.displacing) return false;
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        return cx >= cx0 && cx < cx0 + tileW && cy >= cy0 && cy < cy0 + tileH;
      });
      if (!taken) freeCells.push({ row, col });
    }
  }

  const targetSlot = freeCells.length > 0
    ? freeCells[Math.floor(Math.random() * freeCells.length)]
    : { row: occupant.row, col: occupant.col };

  const jitterX = (Math.random() - 0.5) * tileW * 0.4;
  const jitterY = (Math.random() - 0.5) * tileH * 0.4;
  animateDisplacement(
    occupant,
    box.x + targetSlot.col * tileW + jitterX,
    box.y + targetSlot.row * tileH + jitterY
  );
}

function animateDisplacement(piece, targetX, targetY) {
  const startX = piece.x;
  const startY = piece.y;
  const startedAt = performance.now();
  piece.displacing = true;

  function step() {
    const t = Math.min(1, (performance.now() - startedAt) / DISPLACE_ANIM_MS);
    const eased = 1 - Math.pow(1 - t, 3);
    piece.x = startX + (targetX - startX) * eased;
    piece.y = startY + (targetY - startY) * eased;
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      piece.x = targetX;
      piece.y = targetY;
      piece.displacing = false;
      clampPieceToBoard(piece);
    }
  }
  requestAnimationFrame(step);
}

function findNearestPiece(px, py) {
  let best = null;
  let bestDist = Infinity;
  for (const piece of state.puzzle.pieces) {
    if (piece.displacing) continue;
    const cx = piece.x + piece.w / 2;
    const cy = piece.y + piece.h / 2;
    const d = Math.hypot(px - cx, py - cy);
    if (d < Math.max(piece.w, piece.h) * 0.75 && d < bestDist) {
      best = piece;
      bestDist = d;
    }
  }
  return best;
}

export function triggerHint() {
  if (state.appState !== "puzzle" || state.puzzle.solved || state.puzzle.failed) return;
  if (state.puzzleStats.hintsLeft <= 0) return;

  const unplaced = state.puzzle.pieces.filter((p) => !p.placed);
  if (unplaced.length === 0) return;

  state.puzzleStats.hintsLeft -= 1;
  state.puzzleStats.hintsUsed += 1;
  state.puzzle.hintTargetPiece = unplaced[Math.floor(Math.random() * unplaced.length)];
  state.puzzle.hintRevealUntil = performance.now() + 1800;
  statusText.textContent = "hint active — target highlighted";
  updateGameplayButtons();
}

export function rotateSelectedPiece() {
  if (state.appState !== "puzzle" || state.gameMode !== "rotation" || state.puzzle.solved) return;
  const piece =
    state.drag.piece ||
    state.puzzle.pieces.find((p) => p.keyboardSelected) ||
    state.puzzle.pieces.find((p) => !p.placed);
  if (!piece) return;

  pushUndoSnapshot();
  piece.rotation = ((piece.rotation || 0) + 90) % 360;
  if (isNearOwnCell(piece, state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH)) {
    snapPieceToCell(piece, state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
  }
  state.puzzle.solved = reconcileSolvedWithSound(state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
  state.puzzleStats.moveCount++;
  updateProgressBadge();
  updateUndoAvailability();
}

function handleDiscreteClickModes(point) {
  const clicked = findNearestPiece(point.x, point.y);
  if (!clicked) return;

  if (state.gameMode === "sliding" && state.puzzle.emptyCell) {
    const empty = state.puzzle.emptyCell;
    const manhattan = Math.abs(clicked.curRow - empty.row) + Math.abs(clicked.curCol - empty.col);
    if (manhattan === 1) {
      pushUndoSnapshot();
      const oldRow = clicked.curRow;
      const oldCol = clicked.curCol;
      clicked.curRow = empty.row;
      clicked.curCol = empty.col;
      clicked.x = state.puzzle.boardBox.x + clicked.curCol * state.puzzle.tileW;
      clicked.y = state.puzzle.boardBox.y + clicked.curRow * state.puzzle.tileH;
      state.puzzle.emptyCell = { row: oldRow, col: oldCol };
      playSnapSound();
      state.puzzleStats.moveCount++;
      state.puzzle.solved = reconcileSolvedWithSound(state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
      checkModeFailure();
      updateProgressBadge();
      updateUndoAvailability();
    }
    return;
  }

  if (state.gameMode === "swap") {
    if (!state.puzzle.swapSelected) {
      state.puzzle.swapSelected = clicked;
      statusText.textContent = "select second tile to swap";
    } else if (state.puzzle.swapSelected === clicked) {
      state.puzzle.swapSelected = null;
    } else {
      pushUndoSnapshot();
      const a = state.puzzle.swapSelected;
      const b = clicked;
      [a.curRow, b.curRow] = [b.curRow, a.curRow];
      [a.curCol, b.curCol] = [b.curCol, a.curCol];
      [a.x, b.x] = [b.x, a.x];
      [a.y, b.y] = [b.y, a.y];
      state.puzzle.swapSelected = null;
      playSnapSound();
      state.puzzleStats.moveCount++;
      state.puzzle.solved = reconcileSolvedWithSound(state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
      checkModeFailure();
      updateProgressBadge();
      updateUndoAvailability();
    }
  }
}

export function handleDragForHand(handLabel, pinching, indexPx) {
  if (state.puzzle.failed || state.puzzle.solved) return;
  if (state.gameMode === "sliding" || state.gameMode === "swap") {
    if (pinching && state.drag.activeHand === null) {
      state.drag.activeHand = handLabel;
      handleDiscreteClickModes(indexPx);
    } else if (!pinching && state.drag.activeHand === handLabel) {
      state.drag.activeHand = null;
    }
    return;
  }

  const drag = state.drag;
  if (pinching) {
    if (drag.activeHand === null) {
      const candidate = findNearestPiece(indexPx.x, indexPx.y);
      if (candidate) {
        pushUndoSnapshot();
        drag.activeHand = handLabel;
        drag.piece = candidate;
        drag.offsetX = indexPx.x - candidate.x;
        drag.offsetY = indexPx.y - candidate.y;
        candidate.dragging = true;
        candidate.placed = false;
      }
    } else if (drag.activeHand === handLabel && drag.piece) {
      drag.piece.x = indexPx.x - drag.offsetX;
      drag.piece.y = indexPx.y - drag.offsetY;
    }
  } else {
    if (drag.activeHand === handLabel && drag.piece) {
      const piece = drag.piece;
      piece.dragging = false;
      if (isNearOwnCell(piece, state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH)) {
        snapPieceToCell(piece, state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
      } else {
        clampPieceToBoard(piece);
        const box = state.puzzle.boardBox;
        const cx = piece.x + piece.w / 2;
        const cy = piece.y + piece.h / 2;
        const dropCol = Math.min(state.GRID - 1, Math.max(0, Math.floor((cx - box.x) / state.puzzle.tileW)));
        const dropRow = Math.min(state.GRID - 1, Math.max(0, Math.floor((cy - box.y) / state.puzzle.tileH)));
        displaceCellOccupant(piece, dropRow, dropCol, box, state.puzzle.tileW, state.puzzle.tileH);
      }
      drag.activeHand = null;
      drag.piece = null;
      state.puzzleStats.moveCount++;
      state.puzzle.solved = reconcileSolvedWithSound(state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
      checkModeFailure();
      updateProgressBadge();
      updateUndoAvailability();
    }
  }
}

export function clampPieceToBoard(piece) {
  const box = state.puzzle.boardBox;
  if (!box) return;
  piece.x = Math.min(Math.max(piece.x, box.x), box.x + box.width - piece.w);
  piece.y = Math.min(Math.max(piece.y, box.y), box.y + box.height - piece.h);
}

function canvasPointFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function finishPointerDrag(point) {
  if (state.drag.activeHand !== "pointer" || !state.drag.piece) return;
  handleDragForHand("pointer", false, point);
}

export function initPointerAndKeyboardControls() {
  canvas.addEventListener("pointerdown", (event) => {
    if (state.appState !== "puzzle" || state.drag.activeHand !== null || state.puzzle.failed) return;

    const point = canvasPointFromEvent(event);
    if (!isPointInBoard(point.x, point.y, state.puzzle.boardBox)) return;

    if (state.gameMode === "sliding" || state.gameMode === "swap") {
      handleDiscreteClickModes(point);
      canvas.focus({ preventScroll: true });
      return;
    }

    canvas.setPointerCapture(event.pointerId);
    handleDragForHand("pointer", true, point);
    if (state.drag.piece) {
      state.puzzle.pieces.forEach((piece) => {
        piece.keyboardSelected = piece === state.drag.piece;
      });
    }
    canvas.focus({ preventScroll: true });
  });

  canvas.addEventListener("pointermove", (event) => {
    if (state.drag.activeHand !== "pointer") return;
    handleDragForHand("pointer", true, canvasPointFromEvent(event));
  });

  canvas.addEventListener("pointerup", (event) => {
    finishPointerDrag(canvasPointFromEvent(event));
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  });

  canvas.addEventListener("pointercancel", (event) => {
    finishPointerDrag(canvasPointFromEvent(event));
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  });

  canvas.addEventListener("keydown", (event) => {
    if (state.appState !== "puzzle" || state.drag.activeHand !== null || state.puzzle.failed) return;

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undoLastMove();
      return;
    }

    if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      rotateSelectedPiece();
      return;
    }

    if (event.key === "h" || event.key === "H") {
      event.preventDefault();
      triggerHint();
      return;
    }

    const pieceNumber = Number(event.key);
    if (pieceNumber >= 1 && pieceNumber <= state.puzzle.pieces.length) {
      state.puzzle.pieces.forEach((candidate, index) => {
        candidate.keyboardSelected = index === pieceNumber - 1;
      });
      statusText.textContent = `piece ${pieceNumber} selected`;
      event.preventDefault();
      return;
    }

    const piece = state.puzzle.pieces.find((candidate) => candidate.keyboardSelected);
    if (!piece) return;

    const step = Math.max(8, Math.round(Math.min(state.puzzle.tileW, state.puzzle.tileH) * 0.12));
    const movement = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    }[event.key];

    if (movement) {
      event.preventDefault();
      pushUndoSnapshot();
      piece.x += movement.x;
      piece.y += movement.y;
      clampPieceToBoard(piece);
      state.puzzleStats.moveCount++;
      state.puzzle.solved = reconcileSolvedWithSound(state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
      checkModeFailure();
      updateProgressBadge();
      updateUndoAvailability();
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pushUndoSnapshot();
      snapPieceToCell(piece, state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
      state.puzzleStats.moveCount++;
      state.puzzle.solved = reconcileSolvedWithSound(state.puzzle.boardBox, state.puzzle.tileW, state.puzzle.tileH);
      checkModeFailure();
      updateProgressBadge();
      updateUndoAvailability();
    }
  });
}

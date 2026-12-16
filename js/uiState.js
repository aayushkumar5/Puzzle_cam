import { state } from "./state.js";
import { captureBtn, undoBtn, hintBtn, hintCountBadge, rotateBtn, saveSolvedBtn } from "./dom.js";

export function isStripFull() {
  return state.galleryEntries.length >= state.STRIP_MAX_PHOTOS;
}

export function updateCaptureButtonAvailability() {
  if (!captureBtn) return;
  captureBtn.disabled = state.appState !== "tracking" || isStripFull() || !state.cameraReady;
}

export function updateUndoAvailability() {
  if (!undoBtn) return;
  undoBtn.disabled = state.undoStack.length === 0 || state.appState !== "puzzle" || state.puzzle.failed;
}

export function updateGameplayButtons() {
  const inPuzzle = state.appState === "puzzle" && !state.puzzle.failed;
  if (hintBtn) {
    hintBtn.disabled = !inPuzzle || state.puzzle.solved || state.puzzleStats.hintsLeft <= 0;
  }
  if (hintCountBadge) {
    hintCountBadge.textContent = String(state.puzzleStats.hintsLeft);
  }
  if (rotateBtn) {
    const isRot = state.gameMode === "rotation";
    rotateBtn.classList.toggle("hidden", !isRot);
    rotateBtn.disabled = !inPuzzle || state.puzzle.solved;
  }
  if (saveSolvedBtn) {
    saveSolvedBtn.classList.toggle("hidden", !(state.appState === "puzzle" && state.puzzle.solved));
  }
}

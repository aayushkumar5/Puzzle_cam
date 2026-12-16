import { state } from "./state.js";
import {
  canvas,
  captureBtn,
  difficultySelect,
  difficultyPills,
  filterSelect,
  filterPills,
  gameModeSelect,
  photoUploadInput,
  saveSolvedBtn,
  onboardingOverlay,
  onboardingDismissBtn,
  calibrateBtn,
  calStepHand,
  calStepPinch,
  calStepRelease,
  calibrationStatus,
  dailyBtn,
  statsBtn,
  statsOverlay,
  statsCloseBtn,
  statusText,
} from "./dom.js";
import { ONBOARDING_KEY } from "./constants.js";
import { startCountdown, resetPuzzleOnly, startPuzzleFromImage } from "./puzzleEngine.js";
import { handleFistReset } from "./shatterEngine.js";
import { isStripFull, updateCaptureButtonAvailability, updateGameplayButtons } from "./uiState.js";
import { getDailyConfig, isDailyCompletedToday, renderStatsModal } from "./stats.js";

function triggerManualCapture() {
  if (state.appState !== "tracking" || isStripFull() || !state.cameraReady) return;

  const DEFAULT_BOX_RATIO = 0.6;
  let box = state.lastSeenFrame.box;
  if (!box) {
    const w = canvas.width * DEFAULT_BOX_RATIO;
    const h = canvas.height * DEFAULT_BOX_RATIO;
    box = {
      x: (canvas.width - w) / 2,
      y: (canvas.height - h) / 2,
      width: w,
      height: h,
    };
  }
  startCountdown(box);
}

function wireSegmentedPills(container, selectEl, onChange) {
  if (!container) return;
  const buttons = Array.from(container.querySelectorAll(".seg-btn"));
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.value;
      if (selectEl) {
        selectEl.value = val;
        selectEl.dispatchEvent(new Event("change"));
      }
      if (onChange) onChange(val, buttons, btn);
    });
  });
}

function syncSegmentedActive(container, value) {
  if (!container) return;
  container.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.value === String(value));
  });
}

function initDifficultyControl() {
  if (difficultyPills) {
    wireSegmentedPills(difficultyPills, difficultySelect);
  }
  if (!difficultySelect) return;
  difficultySelect.addEventListener("change", () => {
    const newGrid = Number(difficultySelect.value);
    if (state.appState === "puzzle" || state.appState === "countdown" || state.appState === "shattering") {
      if (!window.confirm("Changing grid size will discard the puzzle in progress. Continue?")) {
        difficultySelect.value = String(state.GRID);
        syncSegmentedActive(difficultyPills, state.GRID);
        return;
      }
      resetPuzzleOnly();
    }
    state.GRID = newGrid;
    syncSegmentedActive(difficultyPills, newGrid);
  });
}

function initFilterPills() {
  if (filterPills) {
    wireSegmentedPills(filterPills, filterSelect, (val) => {
      state.currentFilter = val;
      syncSegmentedActive(filterPills, val);
    });
  }
}

function initGameModeControl() {
  if (!gameModeSelect) return;
  gameModeSelect.addEventListener("change", () => {
    const newMode = gameModeSelect.value;
    if (state.appState === "puzzle" || state.appState === "countdown" || state.appState === "shattering") {
      if (!window.confirm("Changing mode will discard the puzzle in progress. Continue?")) {
        gameModeSelect.value = state.gameMode;
        return;
      }
      resetPuzzleOnly();
    }
    state.gameMode = newMode;
    state.isDailyChallenge = false;
    if (dailyBtn) dailyBtn.classList.remove("active");
    updateGameplayButtons();
  });
}

function initPhotoUpload() {
  if (!photoUploadInput) return;
  photoUploadInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    photoUploadInput.value = "";
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      statusText.textContent = "unsupported image format (use JPEG/PNG/WebP)";
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      statusText.textContent = "image too large (max 15 MB)";
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (state.appState === "puzzle") resetPuzzleOnly();
      startPuzzleFromImage(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      statusText.textContent = "could not load image";
    };
    img.src = url;
  });
}

function initDailyAndStats() {
  if (dailyBtn) {
    dailyBtn.addEventListener("click", () => {
      const cfg = getDailyConfig();
      if (state.appState === "puzzle") resetPuzzleOnly();
      state.GRID = cfg.grid;
      state.currentFilter = cfg.filter;
      state.gameMode = cfg.mode;
      state.isDailyChallenge = true;

      if (difficultySelect) difficultySelect.value = String(cfg.grid);
      syncSegmentedActive(difficultyPills, cfg.grid);
      if (filterSelect) filterSelect.value = cfg.filter;
      syncSegmentedActive(filterPills, cfg.filter);
      if (gameModeSelect) gameModeSelect.value = cfg.mode;
      dailyBtn.classList.add("active");

      const done = isDailyCompletedToday();
      statusText.textContent = done
        ? `daily (${cfg.dateKey}) already solved — replay ready!`
        : `daily challenge: ${cfg.grid}×${cfg.grid} ${cfg.mode}`;
      updateGameplayButtons();
    });
  }

  if (statsBtn && statsOverlay) {
    statsBtn.addEventListener("click", () => {
      renderStatsModal();
      statsOverlay.classList.remove("hidden");
    });
  }
  if (statsCloseBtn && statsOverlay) {
    statsCloseBtn.addEventListener("click", () => statsOverlay.classList.add("hidden"));
  }
}

export function updateCalibrationUI(handsSeen, anyPinching) {
  if (!onboardingOverlay || onboardingOverlay.classList.contains("hidden")) return;
  if (handsSeen) {
    state.calibration.handSeen = true;
    if (calStepHand) calStepHand.classList.add("done");
  }
  if (state.calibration.handSeen && anyPinching) {
    state.calibration.pinched = true;
    if (calStepPinch) calStepPinch.classList.add("done");
  }
  if (state.calibration.pinched && !anyPinching) {
    state.calibration.released = true;
    if (calStepRelease) calStepRelease.classList.add("done");
    if (calibrationStatus) calibrationStatus.textContent = "Tracking calibrated ✓";
  }
}

export function maybeShowOnboarding() {
  if (!onboardingOverlay) return;
  let seen = false;
  try {
    seen = localStorage.getItem(ONBOARDING_KEY) === "1";
  } catch {
    seen = false;
  }
  if (!seen) {
    onboardingOverlay.classList.remove("hidden");
  }
}

function dismissOnboarding() {
  if (onboardingOverlay) onboardingOverlay.classList.add("hidden");
  try {
    localStorage.setItem(ONBOARDING_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function initFallbackAndMiscControls() {
  if (captureBtn) captureBtn.addEventListener("click", triggerManualCapture);
  if (saveSolvedBtn) saveSolvedBtn.addEventListener("click", handleFistReset);
  initDifficultyControl();
  initFilterPills();
  initGameModeControl();
  initPhotoUpload();
  initDailyAndStats();

  if (calibrateBtn && onboardingOverlay) {
    calibrateBtn.addEventListener("click", () => onboardingOverlay.classList.remove("hidden"));
  }
  if (onboardingDismissBtn) {
    onboardingDismissBtn.addEventListener("click", dismissOnboarding);
  }
  updateCaptureButtonAvailability();
  updateGameplayButtons();
}

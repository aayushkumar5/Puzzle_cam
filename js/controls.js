import { state } from "./state.js";
import {
  canvas,
  captureBtn,
  difficultySelect,
  gridTriggerBtn,
  gridMenu,
  gridValueLabel,
  filterSelect,
  filterTriggerBtn,
  filterMenu,
  filterValueLabel,
  gameModeSelect,
  modeTriggerBtn,
  modeMenu,
  modeValueLabel,
  stripLengthSelect,
  lengthTriggerBtn,
  lengthMenu,
  lengthValueLabel,
  stripFrameSelect,
  frameTriggerBtn,
  frameMenu,
  frameValueLabel,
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
import { syncFilterUI } from "./filters.js";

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

const MODE_LABELS = {
  classic: "Classic",
  timed: "Timed",
  moves: "Moves",
  memory: "Memory",
  rotation: "Rotation",
  sliding: "Sliding",
  swap: "Swap",
};

const LENGTH_LABELS = {
  1: "1 photo",
  3: "3 photos",
  4: "4 photos",
  6: "6 photos",
};

const FRAME_LABELS = {
  "minimal-black": "Minimal Black",
  "classic-film": "Classic Film",
  polaroid: "Polaroid",
  colorful: "Colorful",
  retro: "Retro Cream",
};

const allPickers = [];

function closeAllPickers(exceptMenu = null) {
  for (const { trigger, menu } of allPickers) {
    if (menu === exceptMenu) continue;
    menu.classList.add("hidden");
    trigger.setAttribute("aria-expanded", "false");
  }
}

function syncPickerUI(menu, valueLabelEl, value, labelMap) {
  if (!menu) return;
  menu.querySelectorAll(".picker-option").forEach((opt) => {
    const active = opt.dataset.value === String(value);
    opt.classList.toggle("active", active);
    opt.setAttribute("aria-selected", String(active));
  });
  if (valueLabelEl) {
    valueLabelEl.textContent = labelMap ? (labelMap[value] || value) : `${value}×${value}`;
  }
}

function wirePickerPopover(trigger, menu, valueLabelEl, selectEl, labelMap, onPick) {
  if (!trigger || !menu) return;
  allPickers.push({ trigger, menu });

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !menu.classList.contains("hidden");
    closeAllPickers();
    if (!isOpen) {
      menu.classList.remove("hidden");
      trigger.setAttribute("aria-expanded", "true");
    }
  });

  menu.querySelectorAll(".picker-option").forEach((opt) => {
    opt.addEventListener("click", (e) => {
      e.stopPropagation();
      const val = opt.dataset.value;
      closeAllPickers();
      if (selectEl) {
        selectEl.value = val;
        selectEl.dispatchEvent(new Event("change"));
      }
      if (onPick) onPick(val);
    });
  });
}

document.addEventListener("click", () => closeAllPickers());
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeAllPickers();
});

function initDifficultyControl() {
  wirePickerPopover(gridTriggerBtn, gridMenu, gridValueLabel, difficultySelect, null);
  if (!difficultySelect) return;
  difficultySelect.addEventListener("change", () => {
    const newGrid = Number(difficultySelect.value);
    if (state.appState === "puzzle" || state.appState === "countdown" || state.appState === "shattering") {
      if (!window.confirm("Changing grid size will discard the puzzle in progress. Continue?")) {
        difficultySelect.value = String(state.GRID);
        syncPickerUI(gridMenu, gridValueLabel, state.GRID, null);
        return;
      }
      resetPuzzleOnly();
    }
    state.GRID = newGrid;
    syncPickerUI(gridMenu, gridValueLabel, newGrid, null);
  });
}

function initFilterPicker() {
  if (!filterTriggerBtn || !filterMenu) return;
  allPickers.push({ trigger: filterTriggerBtn, menu: filterMenu });
  filterTriggerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !filterMenu.classList.contains("hidden");
    closeAllPickers();
    if (!isOpen) {
      filterMenu.classList.remove("hidden");
      filterTriggerBtn.setAttribute("aria-expanded", "true");
    }
  });
}

function initGalleryPickers() {
  wirePickerPopover(lengthTriggerBtn, lengthMenu, lengthValueLabel, stripLengthSelect, LENGTH_LABELS);
  if (stripLengthSelect) {
    stripLengthSelect.addEventListener("change", () => {
      syncPickerUI(lengthMenu, lengthValueLabel, stripLengthSelect.value, LENGTH_LABELS);
    });
  }

  wirePickerPopover(frameTriggerBtn, frameMenu, frameValueLabel, stripFrameSelect, FRAME_LABELS);
  if (stripFrameSelect) {
    stripFrameSelect.addEventListener("change", () => {
      syncPickerUI(frameMenu, frameValueLabel, stripFrameSelect.value, FRAME_LABELS);
    });
  }
}

function initGameModeControl() {
  wirePickerPopover(modeTriggerBtn, modeMenu, modeValueLabel, gameModeSelect, MODE_LABELS);
  if (!gameModeSelect) return;
  gameModeSelect.addEventListener("change", () => {
    const newMode = gameModeSelect.value;
    if (state.appState === "puzzle" || state.appState === "countdown" || state.appState === "shattering") {
      if (!window.confirm("Changing mode will discard the puzzle in progress. Continue?")) {
        gameModeSelect.value = state.gameMode;
        syncPickerUI(modeMenu, modeValueLabel, state.gameMode, MODE_LABELS);
        return;
      }
      resetPuzzleOnly();
    }
    state.gameMode = newMode;
    state.isDailyChallenge = false;
    if (dailyBtn) dailyBtn.classList.remove("active");
    syncPickerUI(modeMenu, modeValueLabel, newMode, MODE_LABELS);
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
      syncPickerUI(gridMenu, gridValueLabel, cfg.grid, null);
      if (filterSelect) filterSelect.value = cfg.filter;
      syncFilterUI(cfg.filter);
      if (gameModeSelect) gameModeSelect.value = cfg.mode;
      syncPickerUI(modeMenu, modeValueLabel, cfg.mode, MODE_LABELS);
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
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || state.appState !== "tracking") return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON") return;
    e.preventDefault();
    triggerManualCapture();
  });
  if (saveSolvedBtn) saveSolvedBtn.addEventListener("click", handleFistReset);
  initDifficultyControl();
  initFilterPicker();
  initGameModeControl();
  initGalleryPickers();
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

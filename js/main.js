import { state } from "./state.js";
import {
  videoEl,
  canvas,
  statusDot,
  statusText,
  loadingOverlay,
  loaderText,
  loaderRetry,
  loaderUploadFallback,
  stepCamera,
  stepModel,
  stepReady,
  errorBanner,
  photoUploadInput,
} from "./dom.js";
import {
  LM,
  FIST_HOLD_FRAMES,
  PEACE_HOLD_FRAMES,
  FRAME_GRACE_MS,
  LOAD_TIMEOUT_MS,
  FREEZE_HOLD_MS,
} from "./constants.js";
import {
  initWebcam,
  stopWebcam,
  initHandLandmarker,
  smoothHandLandmarks,
  fitCanvasToWindow,
  isPinching,
  isFist,
  isPeaceSign,
  mirrorLandmarkX,
  toPixel,
  computeHandFrame,
} from "./handTracking.js";
import {
  drawVideoFrame,
  applyBWInsideBox,
  drawLiveFrameOverlay,
  drawPinchProgressRing,
  drawBoardAndPieces,
  drawHandSkeletonsOverBoard,
  updateProgressBadge,
} from "./renderer.js";
import {
  startCountdown,
  drawCountdownOverlay,
  handleDragForHand,
  reconcileSolvedWithSound,
  checkModeFailure,
  triggerHint,
  initPointerAndKeyboardControls,
  initUndoControls,
} from "./puzzleEngine.js";
import { updateAndDrawShatter, handleFistReset } from "./shatterEngine.js";
import { isStripFull, initGalleryControls, restoreGalleryFromStorage } from "./gallery.js";
import { initAudioControls } from "./audio.js";
import { initFilterControls } from "./filters.js";
import { initFallbackAndMiscControls, maybeShowOnboarding, updateCalibrationUI } from "./controls.js";
import { updateCaptureButtonAvailability, updateGameplayButtons } from "./uiState.js";

function processResults(result, nowMs) {
  if (state.appState === "shattering") {
    updateAndDrawShatter();
    statusText.textContent = "saving…";
    return;
  }

  const rawLandmarks = result?.landmarks || [];
  const handsLandmarks = rawLandmarks.map((lm, i) =>
    smoothHandLandmarks(i === 0 ? "A" : "B", lm, nowMs)
  );
  const noHands = handsLandmarks.length === 0;

  if (handsLandmarks.length > 0) {
    const anyPinch = handsLandmarks.some((lm, i) => isPinching(lm, i === 0 ? "A" : "B"));
    updateCalibrationUI(true, anyPinch);
  } else {
    updateCalibrationUI(false, false);
  }

  if (noHands) {
    statusDot.className = state.puzzle.solved
      ? "status-dot solved"
      : state.cameraReady
      ? "status-dot"
      : "status-dot live";
    state.fistHoldCounter = 0;
    state.peaceHoldCounter = 0;
    state.freezeGate.holding = false;

    if (state.drag.activeHand && state.drag.activeHand !== "pointer" && state.drag.piece) {
      handleDragForHand(state.drag.activeHand, false, { x: state.drag.piece.x, y: state.drag.piece.y });
    }

    if (state.appState === "tracking") {
      const sinceLastSeen = nowMs - state.lastSeenFrame.at;
      if (state.lastSeenFrame.box && sinceLastSeen < FRAME_GRACE_MS) {
        applyBWInsideBox(state.lastSeenFrame.box);
        drawLiveFrameOverlay(state.lastSeenFrame.box);
      }
      statusText.textContent = isStripFull()
        ? "strip complete — download or reset"
        : state.cameraReady
        ? "looking for hands…"
        : "upload a photo to play";
      return;
    }

    if (state.appState === "countdown") {
      drawCountdownOverlay(state.puzzle.boardBox);
      return;
    }

    if (state.appState === "puzzle") {
      checkModeFailure();
      state.puzzle.solved = reconcileSolvedWithSound(
        state.puzzle.boardBox,
        state.puzzle.tileW,
        state.puzzle.tileH
      );
      updateProgressBadge();
      drawBoardAndPieces();
      statusText.textContent = state.puzzle.failed
        ? "challenge failed — reset to try again"
        : state.puzzle.solved
        ? "puzzle complete! fist or Save to print"
        : "solve with pinch, mouse, or touch";
      return;
    }

    return;
  }

  statusDot.className = state.puzzle.solved ? "status-dot solved" : "status-dot live";

  const anyFist = handsLandmarks.some((lm) => isFist(lm));
  const draggingNow = state.drag.activeHand !== null && state.drag.piece !== null;
  if (anyFist && !draggingNow && state.appState !== "tracking") {
    state.fistHoldCounter++;
    if (state.fistHoldCounter >= FIST_HOLD_FRAMES) {
      state.fistHoldCounter = 0;
      handleFistReset();
      return;
    }
  } else {
    state.fistHoldCounter = 0;
  }

  // Peace sign hint gesture in puzzle mode
  const anyPeace = handsLandmarks.some((lm) => isPeaceSign(lm));
  if (anyPeace && !draggingNow && state.appState === "puzzle" && !state.puzzle.solved) {
    state.peaceHoldCounter++;
    if (state.peaceHoldCounter === PEACE_HOLD_FRAMES) {
      triggerHint();
    }
  } else {
    state.peaceHoldCounter = 0;
  }

  if (state.appState === "tracking") {
    if (isStripFull()) {
      statusText.textContent = "strip complete — download or reset";
      return;
    }
    if (handsLandmarks.length === 2) {
      const [handA, handB] = handsLandmarks;
      const indexA = mirrorLandmarkX(handA[LM.INDEX_TIP]);
      const indexB = mirrorLandmarkX(handB[LM.INDEX_TIP]);
      const frameBox = computeHandFrame(indexA, indexB);

      if (frameBox.width > 4 && frameBox.height > 4) {
        applyBWInsideBox(frameBox);
        drawLiveFrameOverlay(frameBox);
        state.lastSeenFrame.box = frameBox;
        state.lastSeenFrame.at = nowMs;
      }

      const bothPinching = isPinching(handA, "A") && isPinching(handB, "B");
      if (bothPinching && frameBox.width > 40 && frameBox.height > 40) {
        if (!state.freezeGate.holding) {
          state.freezeGate.holding = true;
          state.freezeGate.since = nowMs;
        }
        statusDot.className = "status-dot armed";
        statusText.textContent = "hold pinch to capture…";

        const heldMs = nowMs - state.freezeGate.since;
        drawPinchProgressRing(frameBox, Math.min(1, heldMs / FREEZE_HOLD_MS));

        if (heldMs > FREEZE_HOLD_MS) {
          state.freezeGate.holding = false;
          startCountdown(frameBox);
        }
      } else {
        state.freezeGate.holding = false;
        statusText.textContent = "tracking hands";
      }
    } else {
      state.freezeGate.holding = false;
      const sinceLastSeen = nowMs - state.lastSeenFrame.at;
      if (state.lastSeenFrame.box && sinceLastSeen < FRAME_GRACE_MS) {
        applyBWInsideBox(state.lastSeenFrame.box);
        drawLiveFrameOverlay(state.lastSeenFrame.box);
      }
      statusText.textContent = "show both hands to frame";
    }
    return;
  }

  if (state.appState === "countdown") {
    drawCountdownOverlay(state.puzzle.boardBox);
    return;
  }

  if (state.appState === "puzzle") {
    checkModeFailure();
    const labelsPresent = new Set();
    handsLandmarks.forEach((lm, i) => {
      const label = i === 0 ? "A" : "B";
      labelsPresent.add(label);
      const pinching = isPinching(lm, label);
      const indexPx = toPixel(mirrorLandmarkX(lm[LM.INDEX_TIP]));
      handleDragForHand(label, pinching, indexPx);
    });

    if (
      state.drag.activeHand &&
      state.drag.activeHand !== "pointer" &&
      !labelsPresent.has(state.drag.activeHand) &&
      state.drag.piece
    ) {
      handleDragForHand(state.drag.activeHand, false, { x: state.drag.piece.x, y: state.drag.piece.y });
    }

    if (!state.drag.piece) {
      state.puzzle.solved = reconcileSolvedWithSound(
        state.puzzle.boardBox,
        state.puzzle.tileW,
        state.puzzle.tileH
      );
      updateProgressBadge();
    }

    drawBoardAndPieces();
    drawHandSkeletonsOverBoard(handsLandmarks, state.puzzle.boardBox);

    statusText.textContent = state.puzzle.failed
      ? "challenge failed — reset to try again"
      : state.puzzle.solved
      ? state.fistHoldCounter > 0
        ? `saving… hold fist (${state.fistHoldCounter}/${FIST_HOLD_FRAMES})`
        : "puzzle complete! fist or Save to print"
      : "solve the puzzle with pinch";
  }
}

let lastVideoTime = -1;
let lastResult = { landmarks: [] };
let usingRVFC = false;

function scheduleVideoInference() {
  if (!("requestVideoFrameCallback" in HTMLVideoElement.prototype)) return;
  usingRVFC = true;
  const onVideoFrame = (nowMs) => {
    if (!document.hidden && state.cameraReady && videoEl.readyState >= 2 && state.handLandmarker) {
      if (videoEl.currentTime !== lastVideoTime) {
        lastVideoTime = videoEl.currentTime;
        lastResult = state.handLandmarker.detectForVideo(videoEl, nowMs);
      }
    }
    videoEl.requestVideoFrameCallback(onVideoFrame);
  };
  videoEl.requestVideoFrameCallback(onVideoFrame);
}

function renderLoop() {
  if (!document.hidden) {
    const nowMs = performance.now();
    drawVideoFrame();

    if (state.cameraReady && videoEl.readyState >= 2 && state.handLandmarker) {
      if (!usingRVFC && videoEl.currentTime !== lastVideoTime) {
        lastVideoTime = videoEl.currentTime;
        lastResult = state.handLandmarker.detectForVideo(videoEl, nowMs);
      }
      processResults(lastResult, nowMs);
    } else {
      processResults({ landmarks: [] }, nowMs);
    }
  }
  requestAnimationFrame(renderLoop);
}

function showLoaderError(message) {
  loaderText.textContent = message;
  loaderText.style.color = "#FF5964";
  loaderRetry.classList.remove("hidden");
  if (loaderUploadFallback) loaderUploadFallback.classList.remove("hidden");
}

function resetLoaderUI() {
  loadingOverlay.classList.remove("hidden");
  loaderText.style.color = "";
  loaderText.textContent = "Requesting camera access…";
  loaderRetry.classList.add("hidden");
  if (loaderUploadFallback) loaderUploadFallback.classList.add("hidden");
  if (stepCamera) stepCamera.className = "loader-step active";
  if (stepModel) stepModel.className = "loader-step";
  if (stepReady) stepReady.className = "loader-step";
  errorBanner.style.display = "none";
}

function enterUploadOnlyMode() {
  state.cameraReady = false;
  canvas.width = 1280;
  canvas.height = 720;
  fitCanvasToWindow();
  loadingOverlay.classList.add("hidden");
  statusDot.className = "status-dot live";
  statusText.textContent = "upload a photo to play";
  updateCaptureButtonAvailability();
  updateGameplayButtons();
  requestAnimationFrame(renderLoop);
  if (photoUploadInput) photoUploadInput.click();
}

async function boot() {
  resetLoaderUI();

  let settled = false;
  const watchdogMs = LOAD_TIMEOUT_MS * 2 + 5000;
  const watchdog = setTimeout(() => {
    if (!settled) {
      showLoaderError("Loading timed out. Retry camera or play with an uploaded photo.");
    }
  }, watchdogMs);

  try {
    if (!videoEl.srcObject) {
      await initWebcam();
    }
    state.cameraReady = true;
    if (stepCamera) stepCamera.className = "loader-step done";
    if (stepModel) stepModel.className = "loader-step active";
    loaderText.textContent = "Loading MediaPipe HandLandmarker model…";

    state.handLandmarker = await initHandLandmarker();
    state.modelReady = true;
    if (stepModel) stepModel.className = "loader-step done";
    if (stepReady) stepReady.className = "loader-step done";

    settled = true;
    clearTimeout(watchdog);
    loadingOverlay.classList.add("hidden");
    statusText.textContent = "ready";
    scheduleVideoInference();
    requestAnimationFrame(renderLoop);
    updateCaptureButtonAvailability();
    updateGameplayButtons();
    maybeShowOnboarding();
  } catch (err) {
    settled = true;
    clearTimeout(watchdog);
    if (err && err.name === "NotAllowedError") {
      showLoaderError("Camera permission denied. Enable it in browser settings, or upload a photo to play.");
    } else if (err && err.name === "NotFoundError") {
      showLoaderError("No webcam found. You can still play by uploading a photo.");
    } else {
      showLoaderError((err && err.message) || "Error starting camera or hand model.");
    }
  }
}

loaderRetry.addEventListener("click", () => {
  boot();
});

if (loaderUploadFallback) {
  loaderUploadFallback.addEventListener("click", enterUploadOnlyMode);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (videoEl.srcObject) videoEl.pause();
    return;
  }
  if (videoEl.srcObject) {
    videoEl.play().catch(() => {
      statusText.textContent = "resume camera to continue";
    });
  }
});

window.addEventListener("pagehide", stopWebcam);

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

// Wire up all UI controls before booting
initAudioControls();
initFilterControls();
initGalleryControls();
initUndoControls();
initPointerAndKeyboardControls();
initFallbackAndMiscControls();

restoreGalleryFromStorage();
boot();

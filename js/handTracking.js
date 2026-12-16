import {
  FilesetResolver,
  HandLandmarker,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

import { videoEl, canvas, stageEl } from "./dom.js";
import {
  LM,
  PINCH_START_RATIO,
  PINCH_RELEASE_RATIO,
  PINCH_CONFIRM_FRAMES,
  FRAME_PADDING,
  LOAD_TIMEOUT_MS,
} from "./constants.js";

// --- One Euro Filter for low-latency landmark smoothing ------------------
class OneEuroFilter {
  constructor(minCutoff = 1.6, beta = 0.04, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  alpha(cutoff, dt) {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  filter(x, tSec) {
    if (this.tPrev === null || this.xPrev === null) {
      this.xPrev = x;
      this.tPrev = tSec;
      return x;
    }
    const dt = Math.max(1 / 120, Math.min(0.2, tSec - this.tPrev));
    const dx = (x - this.xPrev) / dt;
    const aD = this.alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this.alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;

    this.xPrev = xHat;
    this.dxPrev = dxHat;
    this.tPrev = tSec;
    return xHat;
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }
}

const handFilters = new Map();

export function smoothHandLandmarks(handKey, landmarks, nowMs) {
  if (!landmarks || landmarks.length === 0) return landmarks;
  let filters = handFilters.get(handKey);
  if (!filters || filters.length !== landmarks.length) {
    filters = landmarks.map(() => ({
      x: new OneEuroFilter(1.8, 0.05),
      y: new OneEuroFilter(1.8, 0.05),
    }));
    handFilters.set(handKey, filters);
  }
  const tSec = nowMs / 1000;
  return landmarks.map((pt, idx) => ({
    x: filters[idx].x.filter(pt.x, tSec),
    y: filters[idx].y.filter(pt.y, tSec),
    z: pt.z ?? 0,
  }));
}

export function resetHandFilters() {
  handFilters.clear();
  pinchStateByHand.clear();
}

// --- Canvas & Webcam lifecycle -------------------------------------------
export function fitCanvasToWindow() {
  if (!stageEl || !canvas) return;
  const vw = stageEl.clientWidth;
  const vh = stageEl.clientHeight;
  if (!vw || !vh || !canvas.width || !canvas.height) return;

  const videoAspect = canvas.width / canvas.height;
  const containerAspect = vw / vh;

  let cssWidth, cssHeight;
  if (containerAspect > videoAspect) {
    cssWidth = vw;
    cssHeight = vw / videoAspect;
  } else {
    cssHeight = vh;
    cssWidth = vh * videoAspect;
  }

  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
}

window.addEventListener("resize", fitCanvasToWindow);

export async function initWebcam() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("This browser does not support getUserMedia.");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
    audio: false,
  });
  videoEl.srcObject = stream;

  await new Promise((resolve) => {
    videoEl.onloadedmetadata = () => {
      videoEl.play();
      resolve();
    };
  });

  canvas.width = videoEl.videoWidth || 1280;
  canvas.height = videoEl.videoHeight || 720;
  fitCanvasToWindow();
}

export function stopWebcam() {
  const stream = videoEl.srcObject;
  if (!stream) return;

  stream.getTracks().forEach((track) => track.stop());
  videoEl.srcObject = null;
}

function withTimeout(promise, ms, timeoutMessage) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function initHandLandmarker() {
  const vision = await withTimeout(
    FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    ),
    LOAD_TIMEOUT_MS,
    "Timed out loading the MediaPipe runtime (WASM). Check your connection or cdn.jsdelivr.net."
  );

  try {
    return await withTimeout(
      HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "video",
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      }),
      LOAD_TIMEOUT_MS,
      "Timed out downloading the HandLandmarker model (~10MB) with GPU."
    );
  } catch (gpuErr) {
    console.warn("[PuzzleCam] GPU delegate failed, retrying with CPU…", gpuErr);
  }

  return await withTimeout(
    HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "CPU",
      },
      runningMode: "video",
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    }),
    LOAD_TIMEOUT_MS,
    "Timed out downloading the HandLandmarker model (~10MB) with CPU too."
  );
}

// --- Geometry & Gesture Recognition --------------------------------------
export function dist2D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function getPalmSize(landmarks) {
  const wrist = landmarks[LM.WRIST];
  const middleMcp = landmarks[LM.MIDDLE_MCP];
  return Math.max(0.04, dist2D(wrist, middleMcp));
}

const pinchStateByHand = new Map();

export function isPinching(landmarks, handKey = "default") {
  const palm = getPalmSize(landmarks);
  const ratio = dist2D(landmarks[LM.THUMB_TIP], landmarks[LM.INDEX_TIP]) / palm;

  let entry = pinchStateByHand.get(handKey);
  if (!entry) {
    entry = { active: false, frames: 0 };
    pinchStateByHand.set(handKey, entry);
  }

  if (!entry.active) {
    if (ratio < PINCH_START_RATIO) {
      entry.frames++;
      if (entry.frames >= PINCH_CONFIRM_FRAMES) {
        entry.active = true;
        entry.frames = 0;
      }
    } else {
      entry.frames = 0;
    }
  } else {
    if (ratio > PINCH_RELEASE_RATIO) {
      entry.frames++;
      if (entry.frames >= PINCH_CONFIRM_FRAMES) {
        entry.active = false;
        entry.frames = 0;
      }
    } else {
      entry.frames = 0;
    }
  }

  return entry.active;
}

export function isFist(landmarks) {
  const wrist = landmarks[LM.WRIST];
  const pairs = [
    [LM.INDEX_TIP, LM.INDEX_MCP],
    [LM.MIDDLE_TIP, LM.MIDDLE_MCP],
    [LM.RING_TIP, LM.RING_MCP],
    [LM.PINKY_TIP, LM.PINKY_MCP],
  ];
  let curled = 0;
  for (const [tipIdx, mcpIdx] of pairs) {
    if (dist2D(landmarks[tipIdx], wrist) < dist2D(landmarks[mcpIdx], wrist)) curled++;
  }
  return curled >= 4;
}

export function isPeaceSign(landmarks) {
  const wrist = landmarks[LM.WRIST];
  const indexUp = dist2D(landmarks[LM.INDEX_TIP], wrist) > dist2D(landmarks[LM.INDEX_PIP], wrist) * 1.1;
  const middleUp = dist2D(landmarks[LM.MIDDLE_TIP], wrist) > dist2D(landmarks[LM.MIDDLE_PIP], wrist) * 1.1;
  const ringDown = dist2D(landmarks[LM.RING_TIP], wrist) < dist2D(landmarks[LM.RING_MCP], wrist) * 1.15;
  const pinkyDown = dist2D(landmarks[LM.PINKY_TIP], wrist) < dist2D(landmarks[LM.PINKY_MCP], wrist) * 1.15;
  const spread = dist2D(landmarks[LM.INDEX_TIP], landmarks[LM.MIDDLE_TIP]) > getPalmSize(landmarks) * 0.25;
  return indexUp && middleUp && ringDown && pinkyDown && spread;
}

export function toPixel(landmarkNorm) {
  return { x: landmarkNorm.x * canvas.width, y: landmarkNorm.y * canvas.height };
}

export function mirrorLandmarkX(landmark) {
  return { x: 1 - landmark.x, y: landmark.y };
}

export function computeHandFrame(indexTipA, indexTipB) {
  const a = toPixel(indexTipA);
  const b = toPixel(indexTipB);

  const minX = Math.min(a.x, b.x) - FRAME_PADDING;
  const maxX = Math.max(a.x, b.x) + FRAME_PADDING;
  const minY = Math.min(a.y, b.y) - FRAME_PADDING;
  const maxY = Math.max(a.y, b.y) + FRAME_PADDING;

  const x = Math.max(0, minX);
  const y = Math.max(0, minY);
  const width = Math.min(canvas.width, maxX) - x;
  const height = Math.min(canvas.height, maxY) - y;

  return { x, y, width, height };
}

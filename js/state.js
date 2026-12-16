import {
  DEFAULT_STRIP_MAX_PHOTOS,
  DEFAULT_GRID,
  DEFAULT_FILTER,
  DEFAULT_GAME_MODE,
  DEFAULT_HINTS,
} from "./constants.js";

export const state = {
  appState: "tracking", // "tracking" | "countdown" | "puzzle" | "shattering"
  cameraReady: false,
  modelReady: false,

  GRID: DEFAULT_GRID,
  currentFilter: DEFAULT_FILTER,
  gameMode: DEFAULT_GAME_MODE,
  isDailyChallenge: false,

  handLandmarker: null,
  fistHoldCounter: 0,
  peaceHoldCounter: 0,

  puzzle: {
    boardBox: null,
    pieces: [],
    solved: false,
    failed: false,
    tileW: 0,
    tileH: 0,
    tabSize: 0,
    fullPhotoboothCanvas: null,
    emptyCell: null, // for sliding mode { row, col }
    swapSelected: null, // for swap mode
    hintTargetPiece: null,
    hintRevealUntil: 0,
    memoryHideAt: 0,
    celebrationStartedAt: 0,
    flashAlpha: 0,
    confetti: [],
  },

  puzzleStats: {
    startedAt: 0,
    moveCount: 0,
    maxMoves: 0,
    hintsLeft: DEFAULT_HINTS,
    hintsUsed: 0,
    elapsedLabel: "0:00",
    elapsedSec: 0,
  },

  undoStack: [],

  drag: {
    activeHand: null,
    piece: null,
    offsetX: 0,
    offsetY: 0,
  },

  shatter: {
    active: false,
    startedAt: 0,
    fragments: [],
    pendingCanvas: null,
  },

  freezeGate: { holding: false, since: 0 },
  lastSeenFrame: { box: null, at: 0 },
  countdown: { active: false, startedAt: 0 },

  STRIP_MAX_PHOTOS: DEFAULT_STRIP_MAX_PHOTOS,
  stripFrameStyle: "minimal-black",
  stripCaption: "",
  galleryEntries: [],

  calibration: {
    handSeen: false,
    pinched: false,
    released: false,
  },

  sfx: {
    enabled: true,
    ctx: null,
  },
};

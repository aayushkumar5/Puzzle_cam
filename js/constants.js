// Hand landmark indices used by MediaPipe HandLandmarker
export const LM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_TIP: 20,
};

// Palm-relative pinch hysteresis ratios (pinch distance / palm length)
export const PINCH_START_RATIO = 0.28;
export const PINCH_RELEASE_RATIO = 0.42;
export const PINCH_CONFIRM_FRAMES = 2;

export const FRAME_PADDING = 28;
export const FREEZE_HOLD_MS = 280;
export const COUNTDOWN_SECONDS = 3;
export const FIST_HOLD_FRAMES = 12;
export const PEACE_HOLD_FRAMES = 10;
export const SNAP_DISTANCE_RATIO = 0.45;
export const LOAD_TIMEOUT_MS = 20000;

export const PHOTOBOOTH_CONTRAST_ALPHA = 1.3;
export const PHOTOBOOTH_BRIGHTNESS_BETA = 10;
export const PHOTOBOOTH_NOISE_STD = 15;

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export const SHATTER_COLS = 6;
export const SHATTER_ROWS = 6;
export const SHATTER_DURATION_MS = 900;

export const DEFAULT_STRIP_MAX_PHOTOS = 3;
export const STRIP_FILE_BORDER = 28;
export const STRIP_FILE_GAP = 18;
export const STRIP_FILE_BG = "#111114";

export const FRAME_GRACE_MS = 450;
export const DISPLACE_ANIM_MS = 220;
export const UNDO_STACK_LIMIT = 30;
export const DEFAULT_HINTS = 3;
export const MEMORY_PREVIEW_MS = 3000;
export const TIMED_LIMIT_SEC = 90;
export const LIMITED_MOVES_MULT = 4; // max moves = GRID * GRID * 4

export const STORAGE_KEY = "puzzlecam_gallery_v1";
export const ONBOARDING_KEY = "puzzlecam_onboarding_seen_v2";
export const STATS_KEY = "puzzlecam_stats_v1";
export const DAILY_KEY = "puzzlecam_daily_v1";

export const DEFAULT_GRID = 3;
export const DEFAULT_FILTER = "bw";
export const DEFAULT_GAME_MODE = "classic";

export const BRAND_COLORS = {
  blue: "#6485FF",
  yellow: "#FFDA4D",
  mint: "#69DDC5",
  coral: "#FF5964",
};

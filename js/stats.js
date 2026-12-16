import { STATS_KEY, DAILY_KEY } from "./constants.js";
import { statsGrid, achievementsList } from "./dom.js";

const DEFAULT_STATS = {
  completed: 0,
  bestTimeSec: null,
  totalMoves: 0,
  streak: 0,
  lastDailyDate: null,
  hardCompleted: 0,
  noHintSolves: 0,
};

const ACHIEVEMENTS = [
  { id: "first", label: "First Snap — Complete 1 puzzle", check: (s) => s.completed >= 1 },
  { id: "five", label: "Photobooth Pro — Complete 5 puzzles", check: (s) => s.completed >= 5 },
  { id: "fast", label: "Speed Demon — Solve in under 30s", check: (s) => s.bestTimeSec !== null && s.bestTimeSec <= 30 },
  { id: "hard", label: "Master Grid — Complete a 5×5 puzzle", check: (s) => s.hardCompleted >= 1 },
  { id: "nohint", label: "Pure Instinct — Solve without hints", check: (s) => s.noHintSolves >= 1 },
];

export function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    return raw ? { ...DEFAULT_STATS, ...JSON.parse(raw) } : { ...DEFAULT_STATS };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    /* ignore quota */
  }
}

export function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getDailyConfig() {
  const key = getTodayKey();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const grids = [3, 4, 4, 5];
  const filters = ["bw", "sepia", "vintage", "color"];
  const modes = ["classic", "timed", "rotation", "memory"];
  return {
    dateKey: key,
    grid: grids[hash % grids.length],
    filter: filters[(hash >> 2) % filters.length],
    mode: modes[(hash >> 4) % modes.length],
  };
}

export function isDailyCompletedToday() {
  try {
    return localStorage.getItem(DAILY_KEY) === getTodayKey();
  } catch {
    return false;
  }
}

export function recordPuzzleSolve({ elapsedSec, moveCount, grid, hintsUsed, isDaily }) {
  const stats = loadStats();
  stats.completed += 1;
  stats.totalMoves += moveCount;
  if (stats.bestTimeSec === null || elapsedSec < stats.bestTimeSec) {
    stats.bestTimeSec = elapsedSec;
  }
  if (grid >= 5) stats.hardCompleted += 1;
  if (hintsUsed === 0) stats.noHintSolves += 1;

  if (isDaily) {
    const today = getTodayKey();
    if (stats.lastDailyDate !== today) {
      stats.streak += 1;
      stats.lastDailyDate = today;
    }
    try {
      localStorage.setItem(DAILY_KEY, today);
    } catch {
      /* ignore */
    }
  }

  saveStats(stats);
}

export function renderStatsModal() {
  if (!statsGrid || !achievementsList) return;
  const s = loadStats();

  const cards = [
    { value: String(s.completed), label: "Solved" },
    { value: s.bestTimeSec !== null ? `${s.bestTimeSec}s` : "—", label: "Best Time" },
    { value: String(s.streak), label: "Daily Streak" },
    { value: String(s.totalMoves), label: "Total Moves" },
    { value: String(s.hardCompleted), label: "5×5 Solves" },
    { value: String(s.noHintSolves), label: "No-Hint" },
  ];

  statsGrid.innerHTML = cards
    .map(
      (c) => `<div class="stat-card"><span class="stat-value">${c.value}</span><span class="stat-label">${c.label}</span></div>`
    )
    .join("");

  achievementsList.innerHTML = ACHIEVEMENTS.map((a) => {
    const unlocked = a.check(s);
    return `<div class="achievement-row ${unlocked ? "unlocked" : ""}">
      <span>${a.label}</span>
      <span>${unlocked ? "✓ Unlocked" : "Locked"}</span>
    </div>`;
  }).join("");
}

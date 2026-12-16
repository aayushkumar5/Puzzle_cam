// Deterministic PRNG, pixel helpers, reusable scratch canvases, and sample thumbnail generator.

const scratchPool = new Map();

export function getScratchCanvas(key, width, height) {
  let entry = scratchPool.get(key);
  if (!entry) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    entry = { canvas, ctx };
    scratchPool.set(key, entry);
  }
  if (entry.canvas.width !== width || entry.canvas.height !== height) {
    entry.canvas.width = Math.max(1, width);
    entry.canvas.height = Math.max(1, height);
  }
  return entry;
}

export function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast deterministic signed noise in [-1, 1] for pixel coordinates (x, y) and seed
export function hashNoise(x, y, seed = 42) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = n ^ (n >>> 16);
  return ((n & 0x7fffffff) / 0x3fffffff) - 1.0;
}

export function applyVignetteFactor(x, y, w, h, strength = 0.45) {
  const nx = (x / w) * 2 - 1;
  const ny = (y / h) * 2 - 1;
  const dist2 = nx * nx + ny * ny;
  return Math.max(0.25, 1 - dist2 * strength);
}

// Programmatic sample image for filter preview thumbnails (no external stock images)
export function createFilterSampleCanvas(w = 96, h = 72) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Warm-to-cool studio backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#1E2238");
  bg.addColorStop(0.55, "#2C2038");
  bg.addColorStop(1, "#162A2C");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Glowing sun/highlight orb
  const orb = ctx.createRadialGradient(w * 0.74, h * 0.28, 2, w * 0.74, h * 0.28, w * 0.32);
  orb.addColorStop(0, "#FFDA4D");
  orb.addColorStop(0.5, "rgba(255, 89, 100, 0.75)");
  orb.addColorStop(1, "rgba(255, 89, 100, 0)");
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, w, h);

  // Stylized portrait/subject silhouette with rich skin & accent tones
  ctx.fillStyle = "#6485FF";
  ctx.beginPath();
  ctx.arc(w * 0.36, h * 0.92, w * 0.28, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = "#E8B89A";
  ctx.beginPath();
  ctx.arc(w * 0.36, h * 0.45, w * 0.16, 0, Math.PI * 2);
  ctx.fill();

  // Mint geometric accent
  ctx.fillStyle = "#69DDC5";
  ctx.beginPath();
  ctx.roundRect(w * 0.62, h * 0.56, w * 0.22, h * 0.28, 6);
  ctx.fill();

  return c;
}

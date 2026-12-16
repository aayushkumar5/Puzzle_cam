import { clamp255, hashNoise, applyVignetteFactor, getScratchCanvas } from "./filterUtils.js";

// --- CATEGORY A: CLASSIC -------------------------------------------------

export function effectOriginal(srcCanvas, dstCtx) {
  dstCtx.drawImage(srcCanvas, 0, 0);
}

export function effectBW(srcCanvas, dstCtx, opts) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const seed = opts.seed ?? 42;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      let v = (gray - 128) * 1.24 + 132 + hashNoise(x, y, seed) * 10;
      v = clamp255(v);
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }
  dstCtx.putImageData(img, 0, 0);
}

export function effectSepia(srcCanvas, dstCtx, opts) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const seed = opts.seed ?? 42;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const n = hashNoise(x, y, seed) * 6;
      d[i] = clamp255(0.393 * r + 0.769 * g + 0.189 * b + n);
      d[i + 1] = clamp255(0.349 * r + 0.686 * g + 0.168 * b + n);
      d[i + 2] = clamp255(0.272 * r + 0.534 * g + 0.131 * b + n);
    }
  }
  dstCtx.putImageData(img, 0, 0);
}

export function effectColorPop(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const sat = 1.32;

  for (let i = 0; i < d.length; i += 4) {
    let r = (d[i] - 128) * 1.12 + 130;
    let g = (d[i + 1] - 128) * 1.12 + 130;
    let b = (d[i + 2] - 128) * 1.12 + 130;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = clamp255(lum + (r - lum) * sat);
    d[i + 1] = clamp255(lum + (g - lum) * sat);
    d[i + 2] = clamp255(lum + (b - lum) * sat);
  }
  dstCtx.putImageData(img, 0, 0);
}

export function effectNoir(srcCanvas, dstCtx, opts) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const seed = opts.seed ?? 42;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const gray = 0.25 * d[i] + 0.62 * d[i + 1] + 0.13 * d[i + 2];
      // S-curve contrast for deep blacks & bright highlights
      const norm = gray / 255;
      const curved = norm < 0.5 ? 2 * norm * norm : 1 - 2 * (1 - norm) * (1 - norm);
      const vig = applyVignetteFactor(x, y, w, h, 0.5);
      const v = clamp255(curved * 255 * vig + hashNoise(x, y, seed) * 9);
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }
  dstCtx.putImageData(img, 0, 0);
}

// --- CATEGORY B: RETRO & FILM --------------------------------------------

export function effectDisposable(srcCanvas, dstCtx, opts) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const seed = opts.seed ?? 42;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const vig = applyVignetteFactor(x, y, w, h, 0.35);
      const n = hashNoise(x, y, seed) * 10;
      const r = (d[i] * 1.04 + 14) * vig + n;
      const g = (d[i + 1] * 1.01 + 10) * vig + n;
      const b = (d[i + 2] * 0.88 + 16) * vig + n;
      d[i] = clamp255(r);
      d[i + 1] = clamp255(g);
      d[i + 2] = clamp255(b);
    }
  }
  dstCtx.putImageData(img, 0, 0);
}

export function effectVHS(srcCanvas, dstCtx, opts) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const srcImg = dstCtx.getImageData(0, 0, w, h);
  const s = srcImg.data;
  const outImg = dstCtx.createImageData(w, h);
  const d = outImg.data;
  const seed = opts.seed ?? 42;
  const shift = Math.max(2, Math.round(w * 0.008));

  for (let y = 0; y < h; y++) {
    const band = Math.sin(y * 0.06 + seed) > 0.94 ? Math.round(hashNoise(1, y, seed) * 5) : 0;
    const scanline = y % 3 === 0 ? 0.82 : 1.0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const rx = Math.min(w - 1, Math.max(0, x + shift + band));
      const bx = Math.min(w - 1, Math.max(0, x - shift + band));
      const mx = Math.min(w - 1, Math.max(0, x + band));
      const ri = (y * w + rx) * 4;
      const gi = (y * w + mx) * 4;
      const bi = (y * w + bx) * 4;
      const n = hashNoise(x, y, seed) * 11;

      d[i] = clamp255(s[ri] * scanline + n);
      d[i + 1] = clamp255(s[gi + 1] * scanline + n);
      d[i + 2] = clamp255(s[bi + 2] * scanline + 12 + n);
      d[i + 3] = 255;
    }
  }
  dstCtx.putImageData(outImg, 0, 0);
}

export function effectY2K(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Cool cyan shadows + bright direct flash highlights
    const flash = lum > 165 ? 24 : 0;
    r = (r - 128) * 1.18 + 122 + flash;
    g = (g - 128) * 1.18 + 132 + flash;
    b = (b - 128) * 1.2 + 144 + flash;
    d[i] = clamp255(r);
    d[i + 1] = clamp255(g);
    d[i + 2] = clamp255(b);
  }
  dstCtx.putImageData(img, 0, 0);
}

export function effectPolaroid(srcCanvas, dstCtx, opts) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const seed = opts.seed ?? 42;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = hashNoise(x, y, seed) * 6;
      // Lifted milky shadows + warm midtones + gentle highlight roll-off
      d[i] = clamp255(d[i] * 0.92 + 22 + n);
      d[i + 1] = clamp255(d[i + 1] * 0.9 + 18 + n);
      d[i + 2] = clamp255(d[i + 2] * 0.82 + 26 + n);
    }
  }
  dstCtx.putImageData(img, 0, 0);
}

export function effectRetro70s(srcCanvas, dstCtx, opts) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const seed = opts.seed ?? 42;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const vig = applyVignetteFactor(x, y, w, h, 0.42);
      const n = hashNoise(x, y, seed) * 8;
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Muted saturation + warm amber/orange fade
      const r = (lum + (d[i] - lum) * 0.72) * 1.12 + 24;
      const g = (lum + (d[i + 1] - lum) * 0.72) * 0.98 + 14;
      const b = (lum + (d[i + 2] - lum) * 0.72) * 0.74 + 12;
      d[i] = clamp255(r * vig + n);
      d[i + 1] = clamp255(g * vig + n);
      d[i + 2] = clamp255(b * vig + n);
    }
  }
  dstCtx.putImageData(img, 0, 0);
}

// --- CATEGORY C: ARTISTIC ------------------------------------------------

export function effectDreamy(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;

  // Blurred highlight bloom layer on reusable scratch canvas
  const bloom = getScratchCanvas("dreamy_bloom", w, h);
  bloom.ctx.clearRect(0, 0, w, h);
  bloom.ctx.filter = "blur(8px) brightness(1.25)";
  bloom.ctx.drawImage(srcCanvas, 0, 0, w, h);
  bloom.ctx.filter = "none";

  dstCtx.drawImage(srcCanvas, 0, 0);
  dstCtx.save();
  dstCtx.globalAlpha = 0.36;
  dstCtx.globalCompositeOperation = "screen";
  dstCtx.drawImage(bloom.canvas, 0, 0, w, h);
  dstCtx.restore();

  // Pastel lift
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = clamp255(d[i] * 0.94 + 18);
    d[i + 1] = clamp255(d[i + 1] * 0.92 + 14);
    d[i + 2] = clamp255(d[i + 2] * 0.96 + 22);
  }
  dstCtx.putImageData(img, 0, 0);
}

export function effectComic(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const srcImg = dstCtx.getImageData(0, 0, w, h);
  const s = srcImg.data;
  const outImg = dstCtx.createImageData(w, h);
  const d = outImg.data;

  const levels = 5;
  const step = 255 / (levels - 1);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // Edge detection against right & bottom neighbors
      const rx = Math.min(w - 1, x + 1);
      const by = Math.min(h - 1, y + 1);
      const ri = (y * w + rx) * 4;
      const bi = (by * w + x) * 4;
      const lumC = 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2];
      const lumR = 0.299 * s[ri] + 0.587 * s[ri + 1] + 0.114 * s[ri + 2];
      const lumB = 0.299 * s[bi] + 0.587 * s[bi + 1] + 0.114 * s[bi + 2];
      const edge = Math.abs(lumC - lumR) + Math.abs(lumC - lumB);

      if (edge > 34) {
        d[i] = d[i + 1] = d[i + 2] = 18;
      } else {
        // Posterize + subtle halftone dot modulation
        const dot = ((x % 4 === 0 && y % 4 === 0) ? -14 : 0);
        d[i] = clamp255(Math.round(s[i] / step) * step + dot);
        d[i + 1] = clamp255(Math.round(s[i + 1] / step) * step + dot);
        d[i + 2] = clamp255(Math.round(s[i + 2] / step) * step + dot);
      }
      d[i + 3] = 255;
    }
  }
  dstCtx.putImageData(outImg, 0, 0);
}

export function effectManga(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const srcImg = dstCtx.getImageData(0, 0, w, h);
  const s = srcImg.data;
  const outImg = dstCtx.createImageData(w, h);
  const d = outImg.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const rx = Math.min(w - 1, x + 1);
      const by = Math.min(h - 1, y + 1);
      const ri = (y * w + rx) * 4;
      const bi = (by * w + x) * 4;
      const lumC = 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2];
      const lumR = 0.299 * s[ri] + 0.587 * s[ri + 1] + 0.114 * s[ri + 2];
      const lumB = 0.299 * s[bi] + 0.587 * s[bi + 1] + 0.114 * s[bi + 2];
      const edge = Math.abs(lumC - lumR) + Math.abs(lumC - lumB);

      let v;
      if (edge > 28) {
        v = 12; // ink outline
      } else if (lumC > 175) {
        v = 248;
      } else if (lumC > 110) {
        // Screentone dot pattern for midtones
        v = (x + y) % 4 === 0 ? 70 : 235;
      } else if (lumC > 60) {
        v = (x % 3 === 0 || y % 3 === 0) ? 25 : 150;
      } else {
        v = 16;
      }
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  dstCtx.putImageData(outImg, 0, 0);
}

export function effectPrism(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const srcImg = dstCtx.getImageData(0, 0, w, h);
  const s = srcImg.data;
  const outImg = dstCtx.createImageData(w, h);
  const d = outImg.data;
  const shift = Math.max(2, Math.round(w * 0.009));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const rx = Math.min(w - 1, x + shift);
      const bx = Math.max(0, x - shift);
      const ri = (y * w + rx) * 4;
      const bi = (y * w + bx) * 4;
      d[i] = s[ri];
      d[i + 1] = s[i + 1];
      d[i + 2] = s[bi + 2];
      d[i + 3] = 255;
    }
  }
  dstCtx.putImageData(outImg, 0, 0);

  // Diagonal spectral light leak kept translucent so faces stay clear
  dstCtx.save();
  const grad = dstCtx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "rgba(255, 89, 100, 0.22)");
  grad.addColorStop(0.32, "rgba(255, 218, 77, 0.14)");
  grad.addColorStop(0.55, "rgba(105, 221, 197, 0.10)");
  grad.addColorStop(0.8, "rgba(100, 133, 255, 0.22)");
  grad.addColorStop(1, "rgba(200, 90, 255, 0.18)");
  dstCtx.globalCompositeOperation = "screen";
  dstCtx.fillStyle = grad;
  dstCtx.fillRect(0, 0, w, h);
  dstCtx.restore();
}

// --- CATEGORY D: FUN & DISTORTION ----------------------------------------

export function effectPixel(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const blockSize = Math.max(6, Math.round(Math.min(w, h) / 48));
  const sw = Math.max(8, Math.floor(w / blockSize));
  const sh = Math.max(8, Math.floor(h / blockSize));

  const small = getScratchCanvas("pixel_small", sw, sh);
  small.ctx.imageSmoothingEnabled = true;
  small.ctx.drawImage(srcCanvas, 0, 0, sw, sh);

  // Reduce color palette on small canvas
  const img = small.ctx.getImageData(0, 0, sw, sh);
  const d = img.data;
  const q = 51; // 6 levels per channel
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.round(d[i] / q) * q;
    d[i + 1] = Math.round(d[i + 1] / q) * q;
    d[i + 2] = Math.round(d[i + 2] / q) * q;
  }
  small.ctx.putImageData(img, 0, 0);

  dstCtx.save();
  dstCtx.imageSmoothingEnabled = false;
  dstCtx.drawImage(small.canvas, 0, 0, w, h);
  dstCtx.restore();
}

const THERMAL_STOPS = [
  [24, 8, 56],
  [52, 42, 168],
  [24, 168, 220],
  [240, 62, 48],
  [255, 164, 24],
  [255, 248, 210],
];

export function effectThermal(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const maxIdx = THERMAL_STOPS.length - 1;

  for (let i = 0; i < d.length; i += 4) {
    const t = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    const scaled = t * maxIdx;
    const idx = Math.min(maxIdx - 1, Math.floor(scaled));
    const frac = scaled - idx;
    const a = THERMAL_STOPS[idx];
    const b = THERMAL_STOPS[idx + 1];
    d[i] = clamp255(a[0] + (b[0] - a[0]) * frac);
    d[i + 1] = clamp255(a[1] + (b[1] - a[1]) * frac);
    d[i + 2] = clamp255(a[2] + (b[2] - a[2]) * frac);
  }
  dstCtx.putImageData(img, 0, 0);
}

export function effectKaleidoscope(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const srcImg = dstCtx.getImageData(0, 0, w, h);
  const s = srcImg.data;
  const outImg = dstCtx.createImageData(w, h);
  const d = outImg.data;

  const cx = w / 2;
  const cy = h / 2;
  const segments = 8;
  const sector = (Math.PI * 2) / segments;
  const maxR = Math.hypot(cx, cy);

  for (let y = 0; y < h; y++) {
    const dy = y - cy;
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const r = Math.hypot(dx, dy);
      let angle = Math.atan2(dy, dx);
      if (angle < 0) angle += Math.PI * 2;
      let segIdx = Math.floor(angle / sector);
      let localA = angle - segIdx * sector;
      if (segIdx % 2 === 1) localA = sector - localA;

      // Map back inside source bounds without leaving black gaps
      const sx = Math.min(w - 1, Math.max(0, Math.round(cx + Math.cos(localA) * (r * (Math.min(cx, cy) / maxR) * 1.35))));
      const sy = Math.min(h - 1, Math.max(0, Math.round(cy + Math.sin(localA) * (r * (Math.min(cx, cy) / maxR) * 1.35))));
      const si = (sy * w + sx) * 4;
      const di = (y * w + x) * 4;
      d[di] = s[si];
      d[di + 1] = s[si + 1];
      d[di + 2] = s[si + 2];
      d[di + 3] = 255;
    }
  }
  dstCtx.putImageData(outImg, 0, 0);
}

export function effectFisheye(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const srcImg = dstCtx.getImageData(0, 0, w, h);
  const s = srcImg.data;
  const outImg = dstCtx.createImageData(w, h);
  const d = outImg.data;

  const cx = w / 2;
  const cy = h / 2;
  const strength = 0.55;

  for (let y = 0; y < h; y++) {
    const ny = (y - cy) / cy;
    for (let x = 0; x < w; x++) {
      const nx = (x - cx) / cx;
      const r2 = nx * nx + ny * ny;
      const r = Math.sqrt(r2);
      const factor = r === 0 ? 1 : Math.pow(r, strength) / (r * 1.05);
      const sx = Math.min(w - 1, Math.max(0, Math.round(cx + nx * factor * cx)));
      const sy = Math.min(h - 1, Math.max(0, Math.round(cy + ny * factor * cy)));
      const si = (sy * w + sx) * 4;
      const di = (y * w + x) * 4;
      d[di] = s[si];
      d[di + 1] = s[si + 1];
      d[di + 2] = s[si + 2];
      d[di + 3] = 255;
    }
  }
  dstCtx.putImageData(outImg, 0, 0);
}

// --- CATEGORY E: FUTURISTIC ----------------------------------------------

export function effectGlitch(srcCanvas, dstCtx, opts) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const srcImg = dstCtx.getImageData(0, 0, w, h);
  const s = srcImg.data;
  const outImg = dstCtx.createImageData(w, h);
  const d = outImg.data;
  const seed = opts.seed ?? 42;
  const rgbOffset = Math.max(3, Math.round(w * 0.015));

  for (let y = 0; y < h; y++) {
    const slice = Math.floor(y / 14);
    const bandShift = Math.abs(hashNoise(slice, 3, seed)) > 0.72
      ? Math.round(hashNoise(slice, 9, seed) * w * 0.05)
      : 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const rx = Math.min(w - 1, Math.max(0, x + rgbOffset + bandShift));
      const gx = Math.min(w - 1, Math.max(0, x + bandShift));
      const bx = Math.min(w - 1, Math.max(0, x - rgbOffset + bandShift));
      const n = hashNoise(x, y, seed) * 10;
      d[i] = clamp255(s[(y * w + rx) * 4] + n);
      d[i + 1] = clamp255(s[(y * w + gx) * 4 + 1] + n);
      d[i + 2] = clamp255(s[(y * w + bx) * 4 + 2] + n);
      d[i + 3] = 255;
    }
  }
  dstCtx.putImageData(outImg, 0, 0);
}

export function effectCyberpunk(srcCanvas, dstCtx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCtx.drawImage(srcCanvas, 0, 0);
  const img = dstCtx.getImageData(0, 0, w, h);
  const d = img.data;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    // Shadows -> purple/magenta, highlights -> cyan/electric blue
    const nr = (r - 128) * 1.25 + 128 + (1 - lum) * 46 - lum * 18;
    const ng = (g - 128) * 1.15 + 116 + lum * 32;
    const nb = (b - 128) * 1.25 + 146 + 28;
    d[i] = clamp255(nr);
    d[i + 1] = clamp255(ng);
    d[i + 2] = clamp255(nb);
  }
  dstCtx.putImageData(img, 0, 0);
}

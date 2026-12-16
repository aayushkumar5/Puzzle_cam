import { state } from "./state.js";
import {
  filterSelect,
  filterTriggerBtn,
  filterMenu,
  filterValueLabel,
  statusText,
} from "./dom.js";
import { getScratchCanvas, createFilterSampleCanvas } from "./filterUtils.js";
import {
  effectOriginal,
  effectBW,
  effectSepia,
  effectColorPop,
  effectNoir,
  effectDisposable,
  effectVHS,
  effectY2K,
  effectPolaroid,
  effectRetro70s,
  effectDreamy,
  effectComic,
  effectManga,
  effectPrism,
  effectPixel,
  effectThermal,
  effectKaleidoscope,
  effectFisheye,
  effectGlitch,
  effectCyberpunk,
} from "./filterEffects.js";

export const FILTER_CATEGORIES = [
  { id: "classic", label: "Classic" },
  { id: "retro", label: "Retro" },
  { id: "artistic", label: "Artistic" },
  { id: "fun", label: "Fun" },
  { id: "futuristic", label: "Futuristic" },
];

export const FILTER_CATALOG = [
  { id: "original", name: "Original", category: "classic", fn: effectOriginal, heavy: false },
  { id: "bw", name: "B&W", category: "classic", fn: effectBW, heavy: false },
  { id: "sepia", name: "Sepia", category: "classic", fn: effectSepia, heavy: false },
  { id: "color", name: "Color Pop", category: "classic", fn: effectColorPop, heavy: false },
  { id: "noir", name: "Noir Cinema", category: "classic", fn: effectNoir, heavy: false },

  { id: "disposable", name: "Disposable", category: "retro", fn: effectDisposable, heavy: false },
  { id: "vhs", name: "VHS 90s", category: "retro", fn: effectVHS, heavy: true },
  { id: "y2k", name: "Y2K Flash", category: "retro", fn: effectY2K, heavy: false },
  { id: "polaroid", name: "Polaroid", category: "retro", fn: effectPolaroid, heavy: false },
  { id: "retro70s", name: "70s Retro", category: "retro", fn: effectRetro70s, heavy: false },

  { id: "dreamy", name: "Dreamy Glow", category: "artistic", fn: effectDreamy, heavy: true },
  { id: "comic", name: "Comic Book", category: "artistic", fn: effectComic, heavy: true },
  { id: "manga", name: "Manga", category: "artistic", fn: effectManga, heavy: true },
  { id: "prism", name: "Prism Dream", category: "artistic", fn: effectPrism, heavy: true },

  { id: "pixel", name: "8-Bit Pixel", category: "fun", fn: effectPixel, heavy: false },
  { id: "thermal", name: "Thermal", category: "fun", fn: effectThermal, heavy: true },
  { id: "kaleidoscope", name: "Kaleidoscope", category: "fun", fn: effectKaleidoscope, heavy: true },
  { id: "fisheye", name: "Fish-Eye", category: "fun", fn: effectFisheye, heavy: true },

  { id: "glitch", name: "RGB Glitch", category: "futuristic", fn: effectGlitch, heavy: true },
  { id: "cyberpunk", name: "Cyberpunk", category: "futuristic", fn: effectCyberpunk, heavy: false },
];

const FILTER_MAP = new Map(FILTER_CATALOG.map((f) => [f.id, f]));
// Backward-compatible alias for legacy "vintage" filter ID
FILTER_MAP.set("vintage", FILTER_MAP.get("retro70s"));

export function getFilterMeta(filterId) {
  return FILTER_MAP.get(filterId) || FILTER_MAP.get("original");
}

/**
 * Unified filter rendering pipeline used by live preview, final capture, and thumbnails.
 * Never mutates sourceCanvas.
 */
export function renderPhotoFilter(sourceCanvas, destinationCanvas, filterId, options = {}) {
  if (!sourceCanvas || !destinationCanvas || sourceCanvas.width <= 0 || sourceCanvas.height <= 0) {
    return false;
  }

  const meta = getFilterMeta(filterId);
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (destinationCanvas.width !== w) destinationCanvas.width = w;
  if (destinationCanvas.height !== h) destinationCanvas.height = h;

  const dstCtx = destinationCanvas.getContext("2d", { willReadFrequently: true });
  const opts = { seed: options.seed ?? 42, preview: Boolean(options.preview) };

  try {
    // Downscale heavy filters during live preview for smooth 60fps hand tracking
    if (opts.preview && meta.heavy && Math.max(w, h) > 320) {
      const scale = 320 / Math.max(w, h);
      const pw = Math.max(32, Math.round(w * scale));
      const ph = Math.max(32, Math.round(h * scale));
      const pSrc = getScratchCanvas("preview_src", pw, ph);
      const pDst = getScratchCanvas("preview_dst", pw, ph);
      pSrc.ctx.drawImage(sourceCanvas, 0, 0, pw, ph);
      meta.fn(pSrc.canvas, pDst.ctx, opts);
      dstCtx.imageSmoothingEnabled = meta.id !== "pixel";
      dstCtx.drawImage(pDst.canvas, 0, 0, w, h);
    } else {
      meta.fn(sourceCanvas, dstCtx, opts);
    }
    return true;
  } catch (err) {
    console.warn(`[PuzzleCam] Filter "${filterId}" failed, falling back to original:`, err);
    try {
      dstCtx.drawImage(sourceCanvas, 0, 0, w, h);
    } catch {
      /* ignore */
    }
    if (statusText) statusText.textContent = "filter fallback applied";
    return false;
  }
}

// Legacy ImageData helper preserved for compatibility
export function applyPhotoboothEffect(imageData) {
  const src = getScratchCanvas("legacy_src", imageData.width, imageData.height);
  const dst = getScratchCanvas("legacy_dst", imageData.width, imageData.height);
  src.ctx.putImageData(imageData, 0, 0);
  renderPhotoFilter(src.canvas, dst.canvas, state.currentFilter, { preview: false, seed: 42 });
  const out = dst.ctx.getImageData(0, 0, imageData.width, imageData.height);
  imageData.data.set(out.data);
  return imageData;
}

// --- Filter Browser UI (inside #filterMenu popover) ----------------------

let activeCategory = "classic";
const thumbCache = new Map();
let sampleCanvas = null;

function getFilterThumbnail(filterId) {
  if (thumbCache.has(filterId)) return thumbCache.get(filterId);
  if (!sampleCanvas) sampleCanvas = createFilterSampleCanvas(96, 68);
  const out = document.createElement("canvas");
  out.width = 96;
  out.height = 68;
  renderPhotoFilter(sampleCanvas, out, filterId, { preview: false, seed: 42 });
  thumbCache.set(filterId, out);
  return out;
}

export function syncFilterUI(filterId = state.currentFilter) {
  const meta = getFilterMeta(filterId);
  activeCategory = meta.category;
  if (filterValueLabel) filterValueLabel.textContent = meta.name;
  if (filterSelect) filterSelect.value = meta.id;
  if (filterMenu) renderFilterBrowser();
}

function selectFilter(filterId) {
  const meta = getFilterMeta(filterId);
  state.currentFilter = meta.id;
  syncFilterUI(meta.id);
}

function runSurpriseMe(surpriseBtn) {
  const pool = FILTER_CATALOG.filter((f) => f.id !== "original" && f.id !== state.currentFilter);
  const chosen = pool[Math.floor(Math.random() * pool.length)] || FILTER_CATALOG[1];
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  if (reducedMotion) {
    selectFilter(chosen.id);
    if (statusText) statusText.textContent = `filter: ${chosen.name}`;
    return;
  }

  surpriseBtn.disabled = true;
  let ticks = 0;
  const maxTicks = 7;
  const timer = setInterval(() => {
    ticks++;
    if (ticks < maxTicks) {
      const previewPick = pool[Math.floor(Math.random() * pool.length)];
      if (filterValueLabel) filterValueLabel.textContent = previewPick.name;
    } else {
      clearInterval(timer);
      surpriseBtn.disabled = false;
      selectFilter(chosen.id);
      if (statusText) statusText.textContent = `surprise filter: ${chosen.name}`;
    }
  }, 55);
}

function renderFilterBrowser() {
  if (!filterMenu) return;
  filterMenu.innerHTML = "";

  // Top bar: Category tabs + Surprise Me button
  const header = document.createElement("div");
  header.className = "fb-header";

  const tabs = document.createElement("div");
  tabs.className = "fb-tabs";
  tabs.setAttribute("role", "tablist");

  for (const cat of FILTER_CATEGORIES) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = `fb-tab ${cat.id === activeCategory ? "active" : ""}`;
    tab.textContent = cat.label;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(cat.id === activeCategory));
    tab.addEventListener("click", (e) => {
      e.stopPropagation();
      activeCategory = cat.id;
      renderFilterBrowser();
    });
    tabs.appendChild(tab);
  }

  const surpriseBtn = document.createElement("button");
  surpriseBtn.type = "button";
  surpriseBtn.className = "fb-surprise";
  surpriseBtn.title = "Pick a random creative filter";
  surpriseBtn.textContent = "Surprise Me";
  surpriseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    runSurpriseMe(surpriseBtn);
  });

  header.append(tabs, surpriseBtn);

  // Horizontal scrollable cards row
  const strip = document.createElement("div");
  strip.className = "fb-cards";
  strip.setAttribute("role", "listbox");

  const items = FILTER_CATALOG.filter((f) => f.category === activeCategory);
  for (const item of items) {
    const isSelected = getFilterMeta(state.currentFilter).id === item.id;
    const card = document.createElement("button");
    card.type = "button";
    card.className = `fb-card ${isSelected ? "active" : ""}`;
    card.setAttribute("role", "option");
    card.setAttribute("aria-selected", String(isSelected));
    card.title = item.name;

    const thumb = getFilterThumbnail(item.id);
    const thumbView = document.createElement("canvas");
    thumbView.width = thumb.width;
    thumbView.height = thumb.height;
    thumbView.getContext("2d").drawImage(thumb, 0, 0);

    const name = document.createElement("span");
    name.className = "fb-card-name";
    name.textContent = item.name;

    card.append(thumbView, name);
    card.addEventListener("click", (e) => {
      e.stopPropagation();
      selectFilter(item.id);
      if (filterMenu) filterMenu.classList.add("hidden");
      if (filterTriggerBtn) filterTriggerBtn.setAttribute("aria-expanded", "false");
    });

    strip.appendChild(card);
  }

  filterMenu.append(header, strip);
}

export function initFilterControls() {
  if (filterSelect) {
    filterSelect.addEventListener("change", () => {
      selectFilter(filterSelect.value);
    });
  }
  syncFilterUI(state.currentFilter);
}

import { state } from "./state.js";
import {
  galleryStrip,
  galleryEmpty,
  galleryCount,
  downloadStripBtn,
  shareStripBtn,
  recordReplayBtn,
  resetAllBtn,
  stripCompleteMsg,
  stripLengthSelect,
  stripFrameSelect,
  stripCaptionInput,
  statusText,
  shareOverlay,
  shareCloseBtn,
  shareCardCanvas,
  shareNativeBtn,
  shareCopyBtn,
  shareDownloadBtn,
  shareFeedback,
} from "./dom.js";
import {
  STRIP_FILE_BORDER,
  STRIP_FILE_GAP,
  STORAGE_KEY,
  BRAND_COLORS,
} from "./constants.js";
import { playSaveSound } from "./audio.js";
import { isStripFull, updateCaptureButtonAvailability } from "./uiState.js";
import { resetPuzzleOnly } from "./puzzleEngine.js";

export { isStripFull };

const IDB_NAME = "puzzlecam_db";
const IDB_STORE = "gallery_entries";
const IDB_META_KEY = "puzzlecam_meta_v1";

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function canvasToBlob(c, type = "image/png", quality = 0.92) {
  return new Promise((resolve) => c.toBlob(resolve, type, quality));
}

async function saveAllToIDB() {
  try {
    const db = await openDB();
    const blobs = await Promise.all(
      state.galleryEntries.map(async (e) => ({
        id: e.id,
        blob: await canvasToBlob(e.canvas, "image/png"),
        time: e.time,
        stats: e.stats,
        favorite: Boolean(e.favorite),
      }))
    );
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      blobs.forEach((item) => store.put(item));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    localStorage.setItem(
      IDB_META_KEY,
      JSON.stringify({
        maxPhotos: state.STRIP_MAX_PHOTOS,
        frameStyle: state.stripFrameStyle,
        caption: state.stripCaption,
      })
    );
  } catch (err) {
    console.warn("[PuzzleCam] IndexedDB save skipped:", err);
  }
}

async function clearIDB() {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

function loadCanvasFromBlobOrUrl(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const isBlob = source instanceof Blob;
    const url = isBlob ? URL.createObjectURL(source) : source;
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      if (isBlob) URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = (err) => {
      if (isBlob) URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function addToGallery(snapshotCanvas, stats, skipPersist = false, opts = {}) {
  if (state.galleryEntries.length >= state.STRIP_MAX_PHOTOS) return;

  const entry = {
    id: opts.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    canvas: snapshotCanvas,
    time: opts.time || Date.now(),
    stats: stats || null,
    favorite: Boolean(opts.favorite),
  };

  state.galleryEntries.push(entry);
  renderGalleryList();
  if (!skipPersist) {
    playSaveSound();
    saveAllToIDB();
  }

  if (state.galleryEntries.length >= state.STRIP_MAX_PHOTOS) {
    showStripComplete();
  }
  updateStripDownloadAvailability();
  updateCaptureButtonAvailability();
}

export function setStripMaxPhotos(newMax) {
  state.STRIP_MAX_PHOTOS = newMax;
  galleryCount.textContent = `${state.galleryEntries.length} / ${state.STRIP_MAX_PHOTOS}`;
  if (state.galleryEntries.length >= state.STRIP_MAX_PHOTOS) {
    showStripComplete();
  } else {
    hideStripComplete();
  }
  updateStripDownloadAvailability();
  updateCaptureButtonAvailability();
}

export function showStripComplete() {
  if (stripCompleteMsg) stripCompleteMsg.classList.add("visible");
  updateStripDownloadAvailability();
  updateCaptureButtonAvailability();
}

export function hideStripComplete() {
  if (stripCompleteMsg) stripCompleteMsg.classList.remove("visible");
}

export function updateStripDownloadAvailability() {
  const hasEntries = state.galleryEntries.length > 0;
  if (downloadStripBtn) downloadStripBtn.disabled = !hasEntries;
  if (shareStripBtn) shareStripBtn.disabled = !hasEntries;
  if (recordReplayBtn) recordReplayBtn.disabled = !hasEntries;
}

const FRAME_THEMES = {
  "minimal-black": { bg: "#111114", border: "#303036", text: "#F5F5F5", muted: "#71717A" },
  "classic-film": { bg: "#080809", border: "#27272C", text: "#FFDA4D", muted: "#A1A1AA", sprocket: true },
  "polaroid": { bg: "#F5F5F5", border: "#E4E4E7", text: "#18181B", muted: "#71717A" },
  "colorful": { bg: "#1D1D21", border: "#6485FF", text: "#FFFFFF", muted: "#69DDC5", colorful: true },
  "retro": { bg: "#EAE5D6", border: "#D6CFC0", text: "#1C1A16", muted: "#6B665C" },
};

function drawBrandMarkOnCanvas(cCtx, x, y, size) {
  const half = size / 2 - 2;
  cCtx.fillStyle = BRAND_COLORS.blue;
  cCtx.fillRect(x, y, half, half);
  cCtx.fillStyle = BRAND_COLORS.yellow;
  cCtx.fillRect(x + half + 4, y, half, half);
  cCtx.fillStyle = BRAND_COLORS.mint;
  cCtx.fillRect(x, y + half + 4, half, half);
  cCtx.fillStyle = BRAND_COLORS.coral;
  cCtx.fillRect(x + half + 4, y + half + 4, half, half);
}

export function buildStyledStripCanvas() {
  const entries = state.galleryEntries;
  if (entries.length === 0) return null;

  const theme = FRAME_THEMES[state.stripFrameStyle] || FRAME_THEMES["minimal-black"];
  const targetW = entries[0].canvas.width;
  const scaledHeights = entries.map((entry) =>
    Math.round(entry.canvas.height * (targetW / entry.canvas.width))
  );

  const footerH = 74;
  const sidePad = theme.sprocket ? STRIP_FILE_BORDER + 18 : STRIP_FILE_BORDER;
  const totalH =
    STRIP_FILE_BORDER +
    scaledHeights.reduce((sum, h) => sum + h, 0) +
    STRIP_FILE_GAP * (entries.length - 1) +
    footerH;
  const totalW = targetW + sidePad * 2;

  const stripCanvas = document.createElement("canvas");
  stripCanvas.width = totalW;
  stripCanvas.height = totalH;
  const sCtx = stripCanvas.getContext("2d");

  sCtx.fillStyle = theme.bg;
  sCtx.fillRect(0, 0, totalW, totalH);

  if (theme.colorful) {
    const grad = sCtx.createLinearGradient(0, 0, totalW, totalH);
    grad.addColorStop(0, "rgba(100,133,255,0.22)");
    grad.addColorStop(0.5, "rgba(105,221,197,0.14)");
    grad.addColorStop(1, "rgba(255,89,100,0.22)");
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, totalW, totalH);
  }

  if (theme.sprocket) {
    sCtx.fillStyle = "#1D1D21";
    for (let y = 20; y < totalH - 20; y += 28) {
      sCtx.fillRect(10, y, 10, 16);
      sCtx.fillRect(totalW - 20, y, 10, 16);
    }
  }

  let cursorY = STRIP_FILE_BORDER;
  entries.forEach((entry, i) => {
    const h = scaledHeights[i];
    sCtx.drawImage(entry.canvas, sidePad, cursorY, targetW, h);
    sCtx.strokeStyle = theme.border;
    sCtx.lineWidth = 2;
    sCtx.strokeRect(sidePad, cursorY, targetW, h);
    cursorY += h + STRIP_FILE_GAP;
  });

  // Footer with PuzzleCam logo, caption, and date stamp
  const footerY = totalH - footerH + 14;
  drawBrandMarkOnCanvas(sCtx, sidePad, footerY, 26);

  sCtx.fillStyle = theme.text;
  sCtx.font = "700 18px 'Space Grotesk', sans-serif";
  sCtx.textBaseline = "top";
  sCtx.fillText(state.stripCaption.trim() || "PUZZLECAM", sidePad + 36, footerY + 2);

  sCtx.fillStyle = theme.muted;
  sCtx.font = "500 12px 'Inter', sans-serif";
  const dateStr = new Date().toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  sCtx.fillText(`${dateStr} · ${entries.length} ${entries.length === 1 ? "print" : "prints"}`, sidePad + 36, footerY + 24);

  return stripCanvas;
}

export function downloadPhotoStrip() {
  const stripCanvas = buildStyledStripCanvas();
  if (!stripCanvas) return;

  stripCanvas.toBlob((blob) => {
    if (!blob) return;
    triggerBlobDownload(blob, `puzzlecam_strip_${Date.now()}.png`);
  }, "image/png");
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function openShareModal() {
  const latest = state.galleryEntries[state.galleryEntries.length - 1];
  if (!latest || !shareOverlay || !shareCardCanvas) return;

  const W = 720;
  const H = 840;
  shareCardCanvas.width = W;
  shareCardCanvas.height = H;
  const cCtx = shareCardCanvas.getContext("2d");

  cCtx.fillStyle = "#080809";
  cCtx.fillRect(0, 0, W, H);
  cCtx.fillStyle = "#1D1D21";
  cCtx.fillRect(28, 28, W - 56, H - 56);
  cCtx.strokeStyle = "#303036";
  cCtx.lineWidth = 2;
  cCtx.strokeRect(28, 28, W - 56, H - 56);

  // Header
  drawBrandMarkOnCanvas(cCtx, 56, 56, 36);
  cCtx.fillStyle = "#F5F5F5";
  cCtx.font = "700 24px 'Space Grotesk', sans-serif";
  cCtx.fillText("PUZZLECAM", 106, 82);

  // Photo
  const photoW = W - 112;
  const photoH = Math.round(latest.canvas.height * (photoW / latest.canvas.width));
  const clampedH = Math.min(500, photoH);
  cCtx.drawImage(latest.canvas, 56, 118, photoW, clampedH);

  // Stats footer
  const statsY = 140 + clampedH + 34;
  cCtx.fillStyle = "#F5F5F5";
  cCtx.font = "600 20px 'Space Grotesk', sans-serif";
  cCtx.fillText(state.stripCaption.trim() || "Photobooth Puzzle Complete", 56, statsY);

  cCtx.fillStyle = "#69DDC5";
  cCtx.font = "500 16px 'Inter', sans-serif";
  const statsLine = latest.stats
    ? `${latest.stats.moveCount} moves · ${latest.stats.elapsedLabel} · ${state.GRID}×${state.GRID}`
    : `${state.GRID}×${state.GRID} Photobooth Print`;
  cCtx.fillText(statsLine, 56, statsY + 34);

  if (shareFeedback) shareFeedback.textContent = "";
  shareOverlay.classList.remove("hidden");
}

export async function exportCompletionClip() {
  if (state.galleryEntries.length === 0) return;
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
    statusText.textContent = "video export not supported in this browser";
    return;
  }

  const clipCanvas = document.createElement("canvas");
  clipCanvas.width = 640;
  clipCanvas.height = 480;
  const cCtx = clipCanvas.getContext("2d");

  const stream = clipCanvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: "video/webm" });
    triggerBlobDownload(blob, `puzzlecam_reel_${Date.now()}.webm`);
    statusText.textContent = "exported WebM reel!";
  };

  recorder.start();
  statusText.textContent = "recording WebM reel…";

  const entries = state.galleryEntries;
  let frame = 0;
  const totalFrames = entries.length * 36;

  function step() {
    const idx = Math.min(entries.length - 1, Math.floor(frame / 36));
    const entry = entries[idx];
    cCtx.fillStyle = "#080809";
    cCtx.fillRect(0, 0, clipCanvas.width, clipCanvas.height);

    const scale = Math.min(
      (clipCanvas.width - 80) / entry.canvas.width,
      (clipCanvas.height - 100) / entry.canvas.height
    );
    const dw = entry.canvas.width * scale;
    const dh = entry.canvas.height * scale;
    cCtx.drawImage(entry.canvas, (clipCanvas.width - dw) / 2, 36, dw, dh);

    drawBrandMarkOnCanvas(cCtx, 28, clipCanvas.height - 46, 22);
    cCtx.fillStyle = "#F5F5F5";
    cCtx.font = "700 15px 'Space Grotesk', sans-serif";
    cCtx.fillText(`PUZZLECAM · #${idx + 1}`, 60, clipCanvas.height - 30);

    frame++;
    if (frame < totalFrames) {
      requestAnimationFrame(step);
    } else {
      recorder.stop();
    }
  }
  requestAnimationFrame(step);
}

export function resetEverything() {
  state.galleryEntries.length = 0;
  renderGalleryList();
  hideStripComplete();
  updateStripDownloadAvailability();
  resetPuzzleOnly();
  clearIDB();
  statusText.textContent = "everything reset";
}

function renderGalleryList() {
  if (!galleryStrip) return;
  galleryStrip.innerHTML = "";
  galleryCount.textContent = `${state.galleryEntries.length} / ${state.STRIP_MAX_PHOTOS}`;

  if (state.galleryEntries.length === 0) {
    if (galleryEmpty) {
      galleryEmpty.style.display = "flex";
      galleryStrip.appendChild(galleryEmpty);
    }
    return;
  }

  for (let i = state.galleryEntries.length - 1; i >= 0; i--) {
    const entry = state.galleryEntries[i];
    const print = document.createElement("div");
    print.className = "print";

    const thumbCanvas = document.createElement("canvas");
    const THUMB_W = 240;
    const scale = THUMB_W / entry.canvas.width;
    thumbCanvas.width = THUMB_W;
    thumbCanvas.height = Math.round(entry.canvas.height * scale);
    thumbCanvas.getContext("2d").drawImage(entry.canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);

    const footer = document.createElement("div");
    footer.className = "print-footer";

    const label = document.createElement("div");
    label.className = "print-label";
    const statsSuffix = entry.stats ? ` · ${entry.stats.moveCount}m · ${entry.stats.elapsedLabel}` : "";
    label.textContent = `#${String(i + 1).padStart(2, "0")}${statsSuffix}`;

    const actions = document.createElement("div");
    actions.className = "print-actions";

    const favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.className = `print-icon-btn ${entry.favorite ? "favorited" : ""}`;
    favBtn.title = "Favorite";
    favBtn.textContent = entry.favorite ? "♥" : "♡";
    favBtn.addEventListener("click", () => {
      entry.favorite = !entry.favorite;
      renderGalleryList();
      saveAllToIDB();
    });

    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "print-icon-btn";
    dlBtn.title = "Download photo";
    dlBtn.textContent = "↓";
    dlBtn.addEventListener("click", async () => {
      const blob = await canvasToBlob(entry.canvas, "image/png");
      if (blob) triggerBlobDownload(blob, `puzzlecam_photo_${i + 1}.png`);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "print-icon-btn";
    delBtn.title = "Delete photo";
    delBtn.textContent = "✕";
    delBtn.addEventListener("click", () => {
      const idx = state.galleryEntries.indexOf(entry);
      if (idx !== -1) {
        state.galleryEntries.splice(idx, 1);
        renderGalleryList();
        hideStripComplete();
        updateStripDownloadAvailability();
        updateCaptureButtonAvailability();
        saveAllToIDB();
      }
    });

    actions.append(favBtn, dlBtn, delBtn);
    footer.append(label, actions);
    print.append(thumbCanvas, footer);
    galleryStrip.appendChild(print);
  }
}

export async function restoreGalleryFromStorage() {
  // Restore metadata
  try {
    const metaRaw = localStorage.getItem(IDB_META_KEY);
    if (metaRaw) {
      const meta = JSON.parse(metaRaw);
      if (meta.maxPhotos && stripLengthSelect) {
        stripLengthSelect.value = String(meta.maxPhotos);
        setStripMaxPhotos(meta.maxPhotos);
      }
      if (meta.frameStyle && stripFrameSelect) {
        state.stripFrameStyle = meta.frameStyle;
        stripFrameSelect.value = meta.frameStyle;
      }
      if (typeof meta.caption === "string" && stripCaptionInput) {
        state.stripCaption = meta.caption;
        stripCaptionInput.value = meta.caption;
      }
    }
  } catch {
    /* ignore */
  }

  // Try IndexedDB first
  try {
    const db = await openDB();
    const items = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    if (items.length > 0) {
      items.sort((a, b) => (a.time || 0) - (b.time || 0));
      for (const item of items) {
        try {
          const c = await loadCanvasFromBlobOrUrl(item.blob);
          addToGallery(c, item.stats, true, { id: item.id, time: item.time, favorite: item.favorite });
        } catch {
          /* skip corrupted */
        }
      }
      return;
    }
  } catch {
    /* fallback to legacy localStorage migration */
  }

  // Non-destructive migration from legacy localStorage v1
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.entries) || parsed.entries.length === 0) return;
    if (parsed.maxPhotos && stripLengthSelect) {
      stripLengthSelect.value = String(parsed.maxPhotos);
      setStripMaxPhotos(parsed.maxPhotos);
    }
    for (const entry of parsed.entries) {
      try {
        const c = await loadCanvasFromBlobOrUrl(entry.dataUrl);
        addToGallery(c, entry.stats, true, { time: entry.time });
      } catch {
        /* skip */
      }
    }
    await saveAllToIDB();
  } catch {
    /* ignore */
  }
}

export function initGalleryControls() {
  if (stripLengthSelect) {
    stripLengthSelect.addEventListener("change", () => {
      const newMax = Number(stripLengthSelect.value);
      if (state.galleryEntries.length > 0 && newMax < state.galleryEntries.length) {
        const confirmed = window.confirm("Shortening the strip will reset the current strip. Continue?");
        if (!confirmed) {
          stripLengthSelect.value = String(state.STRIP_MAX_PHOTOS);
          return;
        }
        resetEverything();
      }
      setStripMaxPhotos(newMax);
      saveAllToIDB();
    });
  }

  if (stripFrameSelect) {
    stripFrameSelect.addEventListener("change", () => {
      state.stripFrameStyle = stripFrameSelect.value;
      saveAllToIDB();
    });
  }

  if (stripCaptionInput) {
    stripCaptionInput.addEventListener("input", () => {
      state.stripCaption = stripCaptionInput.value;
      saveAllToIDB();
    });
  }

  if (downloadStripBtn) {
    downloadStripBtn.addEventListener("click", downloadPhotoStrip);
  }
  if (shareStripBtn) {
    shareStripBtn.addEventListener("click", openShareModal);
  }
  if (recordReplayBtn) {
    recordReplayBtn.addEventListener("click", exportCompletionClip);
  }
  if (shareCloseBtn && shareOverlay) {
    shareCloseBtn.addEventListener("click", () => shareOverlay.classList.add("hidden"));
  }
  if (shareDownloadBtn && shareCardCanvas) {
    shareDownloadBtn.addEventListener("click", async () => {
      const blob = await canvasToBlob(shareCardCanvas, "image/png");
      if (blob) triggerBlobDownload(blob, `puzzlecam_card_${Date.now()}.png`);
    });
  }
  if (shareCopyBtn && shareCardCanvas) {
    shareCopyBtn.addEventListener("click", async () => {
      try {
        const blob = await canvasToBlob(shareCardCanvas, "image/png");
        if (blob && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          if (shareFeedback) shareFeedback.textContent = "Copied image to clipboard!";
        } else {
          if (shareFeedback) shareFeedback.textContent = "Clipboard not supported — use Download PNG.";
        }
      } catch {
        if (shareFeedback) shareFeedback.textContent = "Could not copy — use Download PNG.";
      }
    });
  }
  if (shareNativeBtn && shareCardCanvas) {
    shareNativeBtn.addEventListener("click", async () => {
      try {
        const blob = await canvasToBlob(shareCardCanvas, "image/png");
        const file = new File([blob], "puzzlecam-card.png", { type: "image/png" });
        if (navigator.share && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: "PuzzleCam Print", files: [file] });
        } else {
          const fallbackBlob = await canvasToBlob(shareCardCanvas, "image/png");
          if (fallbackBlob) triggerBlobDownload(fallbackBlob, `puzzlecam_card_${Date.now()}.png`);
          if (shareFeedback) shareFeedback.textContent = "Web Share unavailable — downloaded PNG instead.";
        }
      } catch {
        /* user cancelled share */
      }
    });
  }

  if (resetAllBtn) {
    resetAllBtn.addEventListener("click", () => {
      if (window.confirm("Delete the entire photo strip and start over?")) {
        resetEverything();
      }
    });
  }

  updateStripDownloadAvailability();
}

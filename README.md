# PuzzleCam — Interactive Photobooth Puzzle

**PuzzleCam** is a browser-based interactive photobooth puzzle application powered by **MediaPipe HandLandmarker**, HTML5 Canvas, and Web Audio. Frame live photos with two hands (or upload your own image), shatter them into interlocking Bézier jigsaw pieces, solve them via hand gestures, mouse, touch, or keyboard, and export custom photobooth strips.

---

## Visual Identity & Design

- **Neo-minimal Playful Photobooth** dark-mode UI (`#080809` / `#111114` / `#1D1D21`) with strategic geometric accents:
  - **Blue** (`#6485FF`), **Yellow** (`#FFDA4D`), **Mint** (`#69DDC5`), and **Coral** (`#FF5964`)
- Custom 4-shape geometric **PuzzleCam** SVG brand mark & favicon (`favicon.svg`)
- `Space Grotesk` display headings + `Inter` UI typography
- Responsive desktop, tablet, and mobile layouts

---

## Features

### Hand Tracking & Gestures
- **Two-Hand Pinch**: Frame your shot and hold to trigger a 3-second photobooth countdown.
- **One-Hand Pinch & Drag**: Pick up and snap puzzle pieces into place.
- **Peace Sign (`✌️`)**: Trigger a hint (highlights a target cell and briefly reveals the reference photo).
- **Fist Hold**: Celebrate, shatter, and save a completed puzzle to your photo strip (or reset an in-progress board).
- **One Euro Filter Smoothing**: Reduces MediaPipe landmark jitter while preserving fast hand movements.
- **Palm-Relative Pinch Hysteresis**: Adapts pinch threshold to hand distance from the camera with multi-frame confirmation.
- **Live Gesture Calibration**: Interactive 3-step check (`Show Hand` → `Pinch` → `Release`) inside the Guide modal.

### Puzzle Engine & Game Modes
- **Interlocking Bézier Jigsaw Pieces**: Smooth tab-and-blank contours with magnetic snapping, lift shadow, and bounce feedback.
- **7 Game Modes**:
  - `Classic Jigsaw` — Relaxed interlocking puzzle (3×3, 4×4, 5×5)
  - `Timed Challenge` — 90-second countdown
  - `Limited Moves` — Move budget based on grid size
  - `Memory Mode` — 3-second photo preview before grid guides hide
  - `Rotation Jigsaw` — Pieces start rotated; press `R` or click **Rotate** to orient
  - `Sliding Puzzle` — Classic N²−1 sliding tile board
  - `Swap Tiles` — Click/pinch two tiles to swap positions
- **Upload Your Own Photo**: Supports JPEG, PNG, and WebP (works even without a webcam).
- **20 Photobooth Filters & Unified Pipeline** (`renderPhotoFilter` with deterministic seeded PRNG and Canvas thumbnail previews):
  - **Classic**: `Original`, `B&W`, `Sepia`, `Color Pop`, `Noir Cinema`
  - **Retro**: `Disposable`, `VHS 90s`, `Y2K Flash`, `Polaroid`, `70s Retro`
  - **Artistic**: `Dreamy Glow`, `Comic Book`, `Manga`, `Prism Dream`
  - **Fun**: `8-Bit Pixel`, `Thermal`, `Kaleidoscope`, `Fish-Eye`
  - **Futuristic**: `RGB Glitch`, `Cyberpunk`
  - **Surprise Me**: One-click random creative filter roulette.
- **Daily Challenge & Local Stats**: Deterministic daily puzzle configuration, streak tracking, and 5 local achievements.
- **Full Fallback Controls**: Mouse/touch dragging, keyboard (`1–9` select, `Arrows` move, `R` rotate, `H` hint, `Enter`/`Space` snap), and on-screen buttons.

### Photobooth Strip, Persistence & Sharing
- **IndexedDB Blob Storage** (`puzzlecam_db`) with automatic non-destructive migration from legacy `localStorage`.
- **5 Strip Frame Styles**: `Minimal Black`, `Classic Film`, `Polaroid`, `Colorful`, `Retro Cream` with custom caption and date stamp.
- **Per-Print Controls**: Favorite (`♥`), download individual photo (`↓`), or delete (`✕`).
- **One-Tap Sharing & Result Card**: Branded PNG result card with Web Share API, Copy to Clipboard, and Download fallbacks.
- **Completion Reel Export**: Records a short WebM reel using `MediaRecorder` where supported.
- **PWA Support**: Includes `manifest.json` and `sw.js` for static asset caching.

---

## Project Structure

```text
Puzzle_cam/
├── index.html          # Main app shell, modals, control dock, and gallery sidebar
├── favicon.svg         # 4-shape geometric PuzzleCam icon
├── manifest.json       # PWA web app manifest
├── sw.js               # Service worker for local static asset caching
├── css/
│   └── styles.css      # Design tokens, dark UI, responsive breakpoints
└── js/
    ├── main.js         # Boot sequence, MediaPipe loop, gesture orchestration
    ├── handTracking.js # Webcam, HandLandmarker (GPU/CPU fallback), One Euro filter, gestures
    ├── jigsaw.js       # Bézier jigsaw edge maps, Path2D contours, padded piece canvases
    ├── puzzleEngine.js # 7 game modes, snapping, displacement, hints, undo, pointer/keyboard
    ├── renderer.js     # Canvas stage rendering, hand skeletons, celebration & confetti
    ├── shatterEngine.js# Shatter particle animation and save-to-strip trigger
    ├── gallery.js      # IndexedDB persistence, styled PNG strips, share card, WebM export
    ├── filters.js      # Unified renderPhotoFilter pipeline, 20-filter registry & browser UI
    ├── filterEffects.js# 20 Canvas/pixel filter implementations
    ├── filterUtils.js  # Seeded PRNG, scratch canvas pool, sample thumbnail generator
    ├── controls.js     # Segmented pills, photo upload, daily challenge, calibration
    ├── stats.js        # Local player stats, daily challenge config, achievements
    ├── audio.js        # Web Audio API synthesized shutter, snap, solve, and save SFX
    ├── state.js        # Shared mutable application state
    ├── uiState.js      # Button availability helpers
    ├── constants.js    # Landmarks, thresholds, brand colors, storage keys
    └── dom.js          # Centralized DOM element references
```

---

## Running Locally

Because PuzzleCam uses ES modules (`type="module"`), camera access (`getUserMedia`), and a service worker, serve the directory over a local HTTP server (or HTTPS):

```bash
# Using Python
python -m http.server 8080

# Or using Node.js
npx serve .
```

Then open `http://localhost:8080` in a modern browser (Chrome, Edge, Firefox, or Safari).

> **Privacy**: All webcam frames, hand landmarks, and captured/uploaded photos stay 100% on your device. No backend, analytics, or cloud uploads are used.

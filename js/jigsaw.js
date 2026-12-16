// Generates interlocking Bézier jigsaw edge maps, Path2D contours, and padded piece canvases.

export function createEdgeMap(grid) {
  const hEdges = Array.from({ length: grid + 1 }, (_, r) =>
    Array.from({ length: grid }, () => (r === 0 || r === grid ? 0 : Math.random() < 0.5 ? 1 : -1))
  );
  const vEdges = Array.from({ length: grid }, () =>
    Array.from({ length: grid + 1 }, (_, c) => (c === 0 || c === grid ? 0 : Math.random() < 0.5 ? 1 : -1))
  );
  return { hEdges, vEdges };
}

export function getPieceEdges(row, col, edgeMap) {
  return {
    top: -edgeMap.hEdges[row][col],
    right: edgeMap.vEdges[row][col + 1],
    bottom: edgeMap.hEdges[row + 1][col],
    left: -edgeMap.vEdges[row][col],
  };
}

function drawEdgeSegment(path, x1, y1, x2, y2, sign, tabSize) {
  if (sign === 0) {
    path.lineTo(x2, y2);
    return;
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  // Outward normal (clockwise winding: left-hand normal of (ux, uy) is (uy, -ux))
  const nx = uy * sign;
  const ny = -ux * sign;

  const p = (along, normal) => [
    x1 + ux * (len * along) + nx * (tabSize * normal),
    y1 + uy * (len * along) + ny * (tabSize * normal),
  ];

  const [s1x, s1y] = p(0.36, 0);
  path.lineTo(s1x, s1y);

  // Smooth classic jigsaw knob using 3 cubic Bézier segments
  const [c1x, c1y] = p(0.42, 0.05);
  const [c2x, c2y] = p(0.34, 0.55);
  const [m1x, m1y] = p(0.37, 0.72);
  path.bezierCurveTo(c1x, c1y, c2x, c2y, m1x, m1y);

  const [c3x, c3y] = p(0.40, 1.05);
  const [c4x, c4y] = p(0.60, 1.05);
  const [m2x, m2y] = p(0.63, 0.72);
  path.bezierCurveTo(c3x, c3y, c4x, c4y, m2x, m2y);

  const [c5x, c5y] = p(0.66, 0.55);
  const [c6x, c6y] = p(0.58, 0.05);
  const [s2x, s2y] = p(0.64, 0);
  path.bezierCurveTo(c5x, c5y, c6x, c6y, s2x, s2y);

  path.lineTo(x2, y2);
}

export function buildJigsawPath(w, h, edges, tabSize, ox = 0, oy = 0) {
  const path = new Path2D();
  path.moveTo(ox, oy);
  drawEdgeSegment(path, ox, oy, ox + w, oy, edges.top, tabSize);
  drawEdgeSegment(path, ox + w, oy, ox + w, oy + h, edges.right, tabSize);
  drawEdgeSegment(path, ox + w, oy + h, ox, oy + h, edges.bottom, tabSize);
  drawEdgeSegment(path, ox, oy + h, ox, oy, edges.left, tabSize);
  path.closePath();
  return path;
}

export function renderJigsawPieceCanvas(sourceCanvas, sx, sy, w, h, edges, tabSize) {
  const pad = tabSize;
  const pieceCanvas = document.createElement("canvas");
  pieceCanvas.width = w + pad * 2;
  pieceCanvas.height = h + pad * 2;
  const pCtx = pieceCanvas.getContext("2d");

  const path = buildJigsawPath(w, h, edges, tabSize, pad, pad);
  pCtx.save();
  pCtx.clip(path);

  // Sample from sourceCanvas including the tab overhang region, clamping at source bounds
  const srcX = sx - pad;
  const srcY = sy - pad;
  const srcW = w + pad * 2;
  const srcH = h + pad * 2;

  const clampX = Math.max(0, srcX);
  const clampY = Math.max(0, srcY);
  const clampRight = Math.min(sourceCanvas.width, srcX + srcW);
  const clampBottom = Math.min(sourceCanvas.height, srcY + srcH);
  const drawW = clampRight - clampX;
  const drawH = clampBottom - clampY;

  if (drawW > 0 && drawH > 0) {
    pCtx.drawImage(
      sourceCanvas,
      clampX, clampY, drawW, drawH,
      clampX - srcX, clampY - srcY, drawW, drawH
    );
  }
  pCtx.restore();

  return { pieceCanvas, path, pad };
}

'use strict';
// ---------------------------------------------------------------------------
// Samudrapur — drawing: baked ground chunks, buildings, signs and sprites
// ---------------------------------------------------------------------------
const FONT = "'Baloo 2','Noto Sans Devanagari','Noto Sans Kannada',system-ui,sans-serif";
const CH = 16, CHPX = CH * T;
const chunkCache = new Map();
function clearChunks() { chunkCache.clear(); }

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}
function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function drawTile(g, t, x, y) {
  const px = x * T, py = y * T, h = hash2(x, y);
  switch (t) {
    case WATER: {
      const deep = x < 6 || y > coastY(x) + 3;
      g.fillStyle = deep ? '#17607a' : '#1f7a8c'; g.fillRect(px, py, T, T);
      if (y === coastY(x) && x >= 13) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(px, py, T, 4 + h * 4); }
      break;
    }
    case SAND: g.fillStyle = '#e9d3a1'; g.fillRect(px, py, T, T);
      g.fillStyle = 'rgba(160,120,60,.25)'; for (let i = 0; i < 4; i++) g.fillRect(px + hash2(x + i, y) * T, py + hash2(x, y + i) * T, 2, 2); break;
    case GRASS: g.fillStyle = h < 0.5 ? '#6a9f4a' : '#649a45'; g.fillRect(px, py, T, T);
      g.fillStyle = 'rgba(40,80,20,.35)'; for (let i = 0; i < 3; i++) g.fillRect(px + hash2(x + i * 3, y) * 28, py + hash2(x, y + i * 5) * 28, 2, 4); break;
    case ROAD: g.fillStyle = h < 0.5 ? '#4b4b52' : '#47474e'; g.fillRect(px, py, T, T);
      if (h > 0.92) { g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(px + 16, py + 16, 7, 4, h * 6, 0, 7); g.fill(); } break;
    case LANE: g.fillStyle = '#7a6d60'; g.fillRect(px, py, T, T);
      g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 1;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.strokeRect(px + i * 8 + (j % 2) * 4, py + j * 8, 8, 8);
      break;
    case FLY: g.fillStyle = '#3c3c44'; g.fillRect(px, py, T, T); break;
    case WALK: g.fillStyle = '#bdb6aa'; g.fillRect(px, py, T, T);
      g.strokeStyle = 'rgba(80,70,60,.25)'; g.lineWidth = 1; g.strokeRect(px + .5, py + .5, 16, 16); g.strokeRect(px + 16.5, py + 16.5, 15, 15); break;
    case DOCK: g.fillStyle = '#8a6a43'; g.fillRect(px, py, T, T);
      g.fillStyle = 'rgba(40,25,10,.35)'; for (let i = 0; i < 4; i++) g.fillRect(px, py + i * 8 + 7, T, 1);
      if (h > 0.85) { g.fillStyle = '#3d2b1a'; g.fillRect(px + h * 20, py + 3, 3, 3); } break;
    case PROM: g.fillStyle = (x + y) % 2 ? '#dccfb6' : '#d2c3a6'; g.fillRect(px, py, T, T);
      if (y === 123) { g.fillStyle = '#9c8f7a'; g.fillRect(px, py + 26, T, 6); } break;
    case YARD: g.fillStyle = h < 0.5 ? '#a19c91' : '#9b968a'; g.fillRect(px, py, T, T);
      if (h > 0.9) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(px + 6, py + 10, 12, 6); } break;
    case BLD: g.fillStyle = '#5a5650'; g.fillRect(px, py, T, T); break;
  }
}

function drawRoadMarks(g, cx0, cy0, cx1, cy1) {
  for (const l of LINES) {
    const minX = l.v ? l.c : l.a0, maxX = l.v ? l.c + l.w : l.a1 + 1, minY = l.v ? l.a0 : l.c, maxY = l.v ? l.a1 + 1 : l.c + l.w;
    if (maxX < cx0 || minX > cx1 || maxY < cy0 || maxY < cy0 || minY > cy1) continue;
    const mid = (l.c + l.w / 2) * T;
    if (l.type === LANE) continue;
    g.save();
    if (l.type === FLY) {
      g.fillStyle = '#9a9a9a';
      if (l.v) { g.fillRect(l.c * T, l.a0 * T, 4, (l.a1 - l.a0 + 1) * T); g.fillRect((l.c + l.w) * T - 4, l.a0 * T, 4, (l.a1 - l.a0 + 1) * T); }
      else { g.fillRect(l.a0 * T, l.c * T, (l.a1 - l.a0 + 1) * T, 4); g.fillRect(l.a0 * T, (l.c + l.w) * T - 4, (l.a1 - l.a0 + 1) * T, 4); }
      g.fillStyle = 'rgba(0,0,0,.22)';
      if (l.v) g.fillRect((l.c + l.w) * T, l.a0 * T, 10, (l.a1 - l.a0 + 1) * T); else g.fillRect(l.a0 * T, (l.c + l.w) * T, (l.a1 - l.a0 + 1) * T, 10);
    }
    g.strokeStyle = l.type === FLY ? '#f2c14e' : 'rgba(240,240,230,.75)'; g.lineWidth = 2; g.setLineDash(l.type === FLY ? [] : [14, 12]);
    g.beginPath();
    if (l.v) { g.moveTo(mid, l.a0 * T); g.lineTo(mid, (l.a1 + 1) * T); } else { g.moveTo(l.a0 * T, mid); g.lineTo((l.a1 + 1) * T, mid); }
    g.stroke(); g.restore();
  }
  for (const it of inters) {
    if (it.x1 < cx0 || it.x0 > cx1 || it.y1 < cy0 || it.y0 > cy1) continue;
    const [a, b] = it.ab;
    const top = a.type === FLY ? a : b.type === FLY ? b : null;
    if (top && !(a.type === FLY && b.type === FLY)) {
      // road passes under the flyover: redraw flyover on top
      const l = top;
      g.fillStyle = '#3c3c44';
      if (l.v) g.fillRect(l.c * T, it.y0 * T - 4, l.w * T, (it.y1 - it.y0) * T + 8); else g.fillRect(it.x0 * T - 4, l.c * T, (it.x1 - it.x0) * T + 8, l.w * T);
      g.fillStyle = '#9a9a9a';
      if (l.v) { g.fillRect(l.c * T, it.y0 * T - 4, 4, (it.y1 - it.y0) * T + 8); g.fillRect((l.c + l.w) * T - 4, it.y0 * T - 4, 4, (it.y1 - it.y0) * T + 8); }
      else { g.fillRect(it.x0 * T - 4, l.c * T, (it.x1 - it.x0) * T + 8, 4); g.fillRect(it.x0 * T - 4, (l.c + l.w) * T - 4, (it.x1 - it.x0) * T + 8, 4); }
      g.strokeStyle = '#f2c14e'; g.lineWidth = 2; g.beginPath();
      const mid = (l.c + l.w / 2) * T;
      if (l.v) { g.moveTo(mid, it.y0 * T - 4); g.lineTo(mid, it.y1 * T + 4); } else { g.moveTo(it.x0 * T - 4, mid); g.lineTo(it.x1 * T + 4, mid); }
      g.stroke();
      continue;
    }
    g.fillStyle = it.type === LANE ? '#7a6d60' : it.type === FLY ? '#3c3c44' : '#4a4a51';
    g.fillRect(it.x0 * T, it.y0 * T, (it.x1 - it.x0) * T, (it.y1 - it.y0) * T);
    if (it.type === ROAD) {
      g.fillStyle = 'rgba(245,245,240,.8)';
      for (let i = 0; i < (it.x1 - it.x0) * 4; i++) { g.fillRect(it.x0 * T + i * 8 + 1, it.y0 * T - 12, 5, 10); g.fillRect(it.x0 * T + i * 8 + 1, it.y1 * T + 2, 5, 10); }
      for (let i = 0; i < (it.y1 - it.y0) * 4; i++) { g.fillRect(it.x0 * T - 12, it.y0 * T + i * 8 + 1, 10, 5); g.fillRect(it.x1 * T + 2, it.y0 * T + i * 8 + 1, 10, 5); }
    }
  }
}

function drawSign(g, s, cx, by, maxW) {
  const w = Math.min(maxW, 170), h = Math.max(30, Math.min(44, w * 0.3));
  const x = cx - w / 2, y = by - h - 4;
  g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 3, y + 3, w, h);
  g.fillStyle = s.col; rrect(g, x, y, w, h, 4); g.fill();
  g.strokeStyle = '#f8f0dc'; g.lineWidth = 1.5; rrect(g, x + 2.5, y + 2.5, w - 5, h - 5, 3); g.stroke();
  g.fillStyle = '#fff8e7'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fs = Math.max(8, Math.min(12, w / 11));
  g.font = `700 ${fs + 1}px ${FONT}`; g.fillText(s.en, cx, y + h * 0.25, w - 8);
  g.font = `600 ${fs}px ${FONT}`; g.fillText(s.hi, cx, y + h * 0.53, w - 8);
  g.fillText(s.kn, cx, y + h * 0.8, w - 8);
}

function getChunk(cx, cy) {
  const key = cx + ',' + cy;
  let c = chunkCache.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = CHPX; c.height = CHPX;
  const g = c.getContext('2d');
  g.translate(-cx * CHPX, -cy * CHPX);
  const x0 = cx * CH, y0 = cy * CH;
  for (let y = y0 - 1; y < y0 + CH + 1; y++) for (let x = x0 - 1; x < x0 + CH + 1; x++) drawTile(g, tget(x, y), x, y);
  drawRoadMarks(g, x0 - 2, y0 - 2, x0 + CH + 2, y0 + CH + 2);
  for (const bn of benches) if (bn.x > x0 * T - 40 && bn.x < (x0 + CH) * T + 40 && bn.y > y0 * T - 40 && bn.y < (y0 + CH) * T + 40) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(bn.x - 12, bn.y - 2, 28, 8); }
  if (chunkCache.size > 60) chunkCache.delete(chunkCache.keys().next().value);
  chunkCache.set(key, c);
  return c;
}

// ---------------------------------------------------------------- minimap
let miniCanvas = null;
function buildMinimap() {
  const s = 3;
  miniCanvas = document.createElement('canvas'); miniCanvas.width = MW * s; miniCanvas.height = MH * s;
  const g = miniCanvas.getContext('2d');
  const col = { [WATER]: '#1b5e75', [SAND]: '#d9c08a', [GRASS]: '#4c7a3a', [ROAD]: '#cfcfcf', [WALK]: '#8c877d', [BLD]: '#3b3a40', [DOCK]: '#7a5c3a', [PROM]: '#c9b994', [LANE]: '#a89580', [FLY]: '#f2c14e', [YARD]: '#6f6b63' };
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { g.fillStyle = col[tget(x, y)]; g.fillRect(x * s, y * s, s, s); }
  for (const b of blds) if (b.special) { g.fillStyle = b.sign ? b.sign.col : '#fff'; g.fillRect(b.x * s, b.y * s, b.w * s, b.h * s); }
}

function drawPortrait(g, ch, x, y, r, outfit) {
  const lk = charLook(ch, outfit);
  g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
  g.fillStyle = ch.color; g.fillRect(x - r, y - r, r * 2, r * 2);
  g.fillStyle = shade(ch.color, -0.3); g.beginPath(); g.arc(x, y + r * 1.25, r * 0.95, 0, 7); g.fill();
  // shoulders
  g.fillStyle = lk.kurta || lk.body; g.beginPath(); g.ellipse(x, y + r * 0.98, r * (ch.id === 'vikram' ? 0.85 : 0.68), r * 0.45, 0, 0, 7); g.fill();
  if (lk.scarf) { g.fillStyle = lk.scarf; g.beginPath(); g.ellipse(x, y + r * 0.58, r * 0.32, r * 0.13, 0, 0, 7); g.fill(); g.fillRect(x + r * 0.08, y + r * 0.58, r * 0.12, r * 0.4); }
  if (lk.accent && ch.id === 'arjun') { g.fillStyle = lk.accent; g.beginPath(); g.moveTo(x - r * 0.15, y + r * 0.55); g.lineTo(x + r * 0.15, y + r * 0.55); g.lineTo(x, y + r * 0.95); g.fill(); }
  if (lk.antenna) { g.strokeStyle = '#ddd'; g.lineWidth = r * 0.04; g.beginPath(); g.moveTo(x - r * 0.55, y + r * 0.6); g.lineTo(x - r * 0.75, y - r * 0.2); g.moveTo(x + r * 0.55, y + r * 0.6); g.lineTo(x + r * 0.78, y - r * 0.1); g.stroke(); g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(x - r * 0.75, y - r * 0.2, r * 0.05, 0, 7); g.arc(x + r * 0.78, y - r * 0.1, r * 0.05, 0, 7); g.fill(); }
  // neck & head
  g.fillStyle = shade(lk.skin, -0.1); g.fillRect(x - r * 0.1, y + r * 0.2, r * 0.2, r * 0.35);
  if (lk.hood) { g.fillStyle = lk.body; g.beginPath(); g.ellipse(x, y, r * 0.43, r * 0.5, 0, 0, 7); g.fill(); }
  g.fillStyle = lk.skin; g.beginPath(); g.ellipse(x, y, r * 0.3, r * 0.38, 0, 0, 7); g.fill();
  g.fillStyle = lk.hair;
  if (ch.id === 'meera') { g.beginPath(); g.ellipse(x, y - r * 0.18, r * 0.36, r * 0.27, 0, Math.PI, 0); g.fill(); g.fillRect(x - r * 0.36, y - r * 0.2, r * 0.12, r * 0.38); g.fillRect(x + r * 0.24, y - r * 0.2, r * 0.12, r * 0.38); }
  else if (ch.id === 'anjali') { g.beginPath(); g.ellipse(x, y - r * 0.16, r * 0.34, r * 0.28, 0, Math.PI, 0); g.fill(); g.beginPath(); g.arc(x, y - r * 0.42, r * 0.12, 0, 7); g.fill(); }
  else if (ch.id === 'vikram') { g.beginPath(); g.ellipse(x, y - r * 0.24, r * 0.32, r * 0.18, 0, Math.PI, 0); g.fill(); g.beginPath(); g.moveTo(x - r * 0.3, y); g.quadraticCurveTo(x, y + r * 0.62, x + r * 0.3, y); g.lineTo(x + r * 0.22, y + r * 0.1); g.quadraticCurveTo(x, y + r * 0.2, x - r * 0.22, y + r * 0.1); g.fill(); }
  else { g.beginPath(); g.ellipse(x, y - r * 0.22, r * 0.33, r * 0.22, 0, Math.PI, 0); g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = r * 0.03; g.beginPath(); g.arc(x, y - r * 0.12, r * 0.24, 3.6, 5.6); g.stroke(); }
  // eyes / eyewear
  if (lk.aviators) { g.fillStyle = '#1a1a1a'; g.beginPath(); g.ellipse(x - r * 0.13, y - r * 0.02, r * 0.11, r * 0.08, 0, 0, 7); g.ellipse(x + r * 0.13, y - r * 0.02, r * 0.11, r * 0.08, 0, 0, 7); g.fill(); g.fillRect(x - r * 0.05, y - r * 0.05, r * 0.1, r * 0.02); }
  else {
    g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(x - r * 0.12, y - r * 0.02, r * 0.035, 0, 7); g.arc(x + r * 0.12, y - r * 0.02, r * 0.035, 0, 7); g.fill();
    if (lk.glasses) { g.strokeStyle = '#1a1a1a'; g.lineWidth = r * 0.03; g.beginPath(); g.arc(x - r * 0.12, y - r * 0.02, r * 0.09, 0, 7); g.stroke(); g.beginPath(); g.arc(x + r * 0.12, y - r * 0.02, r * 0.09, 0, 7); g.stroke(); }
  }
  g.strokeStyle = shade(lk.skin, -0.4); g.lineWidth = r * 0.03; g.beginPath(); g.arc(x, y + r * 0.12, r * 0.08, 0.3, 2.8); g.stroke();
  g.restore();
}

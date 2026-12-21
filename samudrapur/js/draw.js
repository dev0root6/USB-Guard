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

function drawBuilding(g, b) {
  const x = b.x * T, y = b.y * T, w = b.w * T, h = b.h * T, sv = b.sv;
  const sh = 5 + b.ht * 3;
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + sh, y + sh, w, h);
  g.fillStyle = b.color; g.fillRect(x, y, w, h);
  const dark = shade(b.color, -0.25), light = shade(b.color, 0.25);
  if (b.kind === 'tower') {
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, light); gr.addColorStop(0.5, b.color); gr.addColorStop(1, dark);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1;
    for (let i = x + 8; i < x + w; i += 12) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke(); }
    for (let j = y + 8; j < y + h; j += 12) { g.beginPath(); g.moveTo(x, j); g.lineTo(x + w, j); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.4, y); g.lineTo(x, y + h * 0.6); g.fill();
    g.fillStyle = '#d9dde2'; g.fillRect(x + 10, y + 10, Math.min(60, w - 20), Math.min(40, h - 20));
    g.fillStyle = '#9aa3ad'; for (let i = 0; i < 3; i++) g.fillRect(x + 14 + i * 16, y + 16, 10, 10);
    if (sv > 0.6 && w > 120 && h > 120) {
      const hx = x + w - 50, hy = y + h - 50;
      g.fillStyle = '#2b2d42'; g.beginPath(); g.arc(hx, hy, 26, 0, 7); g.fill();
      g.strokeStyle = '#f2c14e'; g.lineWidth = 3; g.beginPath(); g.arc(hx, hy, 20, 0, 7); g.stroke();
      g.fillStyle = '#f2c14e'; g.font = `800 22px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', hx, hy + 1);
    }
  } else if (b.kind === 'warehouse') {
    g.strokeStyle = dark; g.lineWidth = 2;
    const horiz = w > h;
    for (let i = 0; i < (horiz ? h : w); i += 6) { g.beginPath(); if (horiz) { g.moveTo(x, y + i); g.lineTo(x + w, y + i); } else { g.moveTo(x + i, y); g.lineTo(x + i, y + h); } g.stroke(); }
    g.fillStyle = light; if (horiz) g.fillRect(x, y + h / 2 - 3, w, 6); else g.fillRect(x + w / 2 - 3, y, 6, h);
    g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 3; i++) g.fillRect(x + (horiz ? w * (0.2 + i * 0.3) : 6), y + (horiz ? 6 : h * (0.2 + i * 0.3)), horiz ? 24 : w - 12, horiz ? h - 12 : 24);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + h - 6, w, 6);
  } else if (b.kind === 'container') {
    g.strokeStyle = dark; g.lineWidth = 1.5;
    for (let i = x + 4; i < x + w; i += 5) { g.beginPath(); g.moveTo(i, y + 2); g.lineTo(i, y + h - 2); g.stroke(); }
    g.strokeStyle = light; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  } else {
    // shops, apartments, houses: flat roofs with Indian rooftop clutter
    g.fillStyle = dark; g.fillRect(x, y, w, 3); g.fillRect(x, y, 3, h); g.fillRect(x + w - 3, y, 3, h); g.fillRect(x, y + h - 3, w, 3);
    if (b.kind === 'apt') { g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 1; for (let i = x + 10; i < x + w; i += 10) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke(); } }
    if (b.kind === 'house' && sv > 0.5) {
      g.fillStyle = '#b5523b'; g.fillRect(x + 3, y + 3, w - 6, h - 6);
      g.strokeStyle = '#8c3b29'; g.lineWidth = 1; for (let j = y + 6; j < y + h - 3; j += 5) { g.beginPath(); g.moveTo(x + 3, j); g.lineTo(x + w - 3, j); g.stroke(); }
      g.fillStyle = '#d06a4e'; g.fillRect(x + 3, y + h / 2 - 2, w - 6, 4);
    } else {
      const tx = x + 10 + sv * (w - 30), ty = y + 10 + ((sv * 7) % 1) * (h - 30);
      g.fillStyle = '#222'; g.beginPath(); g.arc(tx + 6, ty + 6, 7, 0, 7); g.fill();
      g.fillStyle = '#444'; g.beginPath(); g.arc(tx + 6, ty + 6, 4, 0, 7); g.fill();
      if (w > 64) { g.fillStyle = '#e5e5e5'; g.fillRect(x + w - 22, y + h - 22, 12, 9); g.fillStyle = '#999'; g.fillRect(x + w - 20, y + h - 20, 8, 5); }
      if (sv > 0.35 && w > 60) { g.fillStyle = sv > 0.7 ? '#1d4e89' : '#2a9d8f'; g.globalAlpha = 0.85; g.fillRect(x + 8, y + h * 0.5, w * 0.35, h * 0.3); g.globalAlpha = 1; }
      if (sv < 0.4 && h > 60) {
        g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 6, y + 14); g.lineTo(x + w - 6, y + 18); g.stroke();
        const cols = ['#e63946', '#ffb703', '#2a9d8f', '#f1faee', '#8338ec'];
        for (let i = 0; i < 5; i++) { g.fillStyle = cols[(i + Math.floor(sv * 9)) % 5]; g.fillRect(x + 12 + i * (w - 24) / 5, y + 15 + i * 0.8, 7, 9); }
      }
      if (b.kind === 'shop' && sv > 0.5) { g.strokeStyle = '#888'; g.lineWidth = 1.5; g.beginPath(); g.arc(x + w - 14, y + 14, 6, 3.6, 5.8); g.stroke(); g.beginPath(); g.moveTo(x + w - 14, y + 14); g.lineTo(x + w - 14, y + 22); g.stroke(); }
    }
  }
  if (b.special === 'police') {
    g.fillStyle = '#1d3557'; g.beginPath(); g.arc(x + w / 2, y + h / 2 - 12, 16, 0, 7); g.fill();
    drawBadge(g, x + w / 2, y + h / 2 - 12, 12);
  }
  if (b.special === 'hospital') { g.fillStyle = '#d00000'; g.fillRect(x + w / 2 - 6, y + h / 2 - 26, 12, 36); g.fillRect(x + w / 2 - 18, y + h / 2 - 14, 36, 12); }
  if (b.special && b.special.startsWith('safe_')) {
    const c = CHAR_DEFS.find(c => 'safe_' + c.id === b.special);
    g.fillStyle = c.color; g.beginPath(); g.arc(x + w / 2, y + h / 2 - 14, 13, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + w / 2, y + h / 2 - 22); g.lineTo(x + w / 2 + 8, y + h / 2 - 14); g.lineTo(x + w / 2 + 5, y + h / 2 - 14); g.lineTo(x + w / 2 + 5, y + h / 2 - 7); g.lineTo(x + w / 2 - 5, y + h / 2 - 7); g.lineTo(x + w / 2 - 5, y + h / 2 - 14); g.lineTo(x + w / 2 - 8, y + h / 2 - 14); g.fill();
  }
  if (b.sign) drawSign(g, b.sign, x + w / 2, y + h, w - 6);
}

// Original Samudrapur Police badge: a seven-pointed star on a blue shield, wave motif
function drawBadge(g, x, y, r) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#e9c46a'; g.beginPath();
  for (let i = 0; i < 14; i++) { const a = -Math.PI / 2 + i * Math.PI / 7, rr = i % 2 ? r * 0.5 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fill();
  g.fillStyle = '#1d3557'; g.beginPath(); g.arc(0, 0, r * 0.42, 0, 7); g.fill();
  g.strokeStyle = '#8ecae6'; g.lineWidth = Math.max(1, r * 0.1); g.beginPath(); g.moveTo(-r * 0.3, r * 0.05); g.quadraticCurveTo(-r * 0.15, -r * 0.15, 0, r * 0.05); g.quadraticCurveTo(r * 0.15, r * 0.25, r * 0.3, r * 0.05); g.stroke();
  g.restore();
}

function drawTree(g, t) {
  if (t.palm) {
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(t.x + 8, t.y + 8, 14, 8, 0, 0, 7); g.fill();
    g.strokeStyle = '#2d6a4f'; g.lineWidth = 4; g.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + t.x; g.beginPath(); g.moveTo(t.x, t.y); g.quadraticCurveTo(t.x + Math.cos(a) * 10, t.y + Math.sin(a) * 10 - 4, t.x + Math.cos(a) * 17, t.y + Math.sin(a) * 17); g.stroke(); }
    g.fillStyle = '#7f5539'; g.beginPath(); g.arc(t.x, t.y, 3, 0, 7); g.fill();
    g.lineCap = 'butt'; return;
  }
  g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.arc(t.x + 6, t.y + 6, t.r, 0, 7); g.fill();
  const base = t.c < 0.33 ? '#3a7d44' : t.c < 0.66 ? '#4f8f3a' : '#2f6f4f';
  g.fillStyle = base; g.beginPath(); g.arc(t.x, t.y, t.r, 0, 7); g.fill();
  g.fillStyle = shade(base, 0.18); g.beginPath(); g.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, 7); g.fill();
  if (t.c > 0.85) { g.fillStyle = '#e76f51'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(t.x + Math.cos(i * 2) * t.r * 0.6, t.y + Math.sin(i * 2) * t.r * 0.6, 2, 0, 7); g.fill(); } }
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
  const bx0 = x0 * T - 200, by0 = y0 * T - 200, bx1 = (x0 + CH) * T + 200, by1 = (y0 + CH) * T + 200;
  for (const b of blds) if (b.x * T < bx1 && (b.x + b.w) * T > bx0 && b.y * T < by1 && (b.y + b.h) * T + 60 > by0) drawBuilding(g, b);
  for (const t of trees) if (t.x > bx0 && t.x < bx1 && t.y > by0 && t.y < by1) drawTree(g, t);
  for (const bn of benches) if (bn.x > bx0 && bn.x < bx1 && bn.y > by0 && bn.y < by1) { g.fillStyle = '#6b4226'; g.fillRect(bn.x - 14, bn.y - 4, 28, 8); g.fillStyle = '#8b5a2b'; g.fillRect(bn.x - 14, bn.y - 4, 28, 3); }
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

// ---------------------------------------------------------------- characters & peds
function drawPerson(g, p, t) {
  // p: {x,y,a, look:{body, legs, skin, hair, kind, ...}, walk, punch, down, scale}
  const lk = p.look, sc = p.scale || 1;
  g.save(); g.translate(p.x, p.y);
  if (p.down) {
    g.rotate(p.a + Math.PI / 2);
    g.fillStyle = 'rgba(120,0,0,.25)'; if (p.blood) { g.beginPath(); g.ellipse(4, 2, 10, 7, 0, 0, 7); g.fill(); }
    g.fillStyle = lk.legs; g.fillRect(-3, 4, 6, 10 * sc);
    g.fillStyle = lk.body; g.beginPath(); g.ellipse(0, 0, 6 * sc, 8 * sc, 0, 0, 7); g.fill();
    g.fillStyle = lk.skin; g.beginPath(); g.arc(0, -10 * sc, 5 * sc, 0, 7); g.fill();
    g.fillStyle = lk.hair; g.beginPath(); g.arc(0, -11 * sc, 4.5 * sc, 0, 7); g.fill();
    g.restore(); return;
  }
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(3, 4, 9 * sc, 7 * sc, 0, 0, 7); g.fill();
  if (p.umbrella) { /* drawn after */ }
  g.rotate(p.a); g.scale(sc, sc);
  const sw = Math.sin(p.walk || 0) * 5;
  const bw = lk.wide || 1;
  // legs
  g.fillStyle = lk.legs;
  g.fillRect(-2 + sw, 2.5 * bw, 7, 3.5); g.fillRect(-2 - sw, -6 * bw, 7, 3.5);
  if (lk.saree) { g.fillStyle = lk.body; g.beginPath(); g.ellipse(0, 0, 7, 8, 0, 0, 7); g.fill(); }
  // backpack / bags behind
  if (lk.backpack) { g.fillStyle = lk.backpack; rrect(g, -10, -5, 6, 10, 2); g.fill();
    if (lk.antenna) { g.strokeStyle = '#ccc'; g.lineWidth = 1; g.beginPath(); g.moveTo(-9, -4); g.lineTo(-17, -9); g.moveTo(-9, 4); g.lineTo(-16, 10); g.stroke(); g.fillStyle = (t * 3 | 0) % 2 ? '#ff3b30' : '#ff9f1c'; g.fillRect(-18, -10, 2.5, 2.5); g.fillRect(-17, 9, 2.5, 2.5); } }
  // body
  g.fillStyle = lk.body; g.beginPath(); g.ellipse(0, 0, 6 * bw, 9 * bw, 0, 0, 7); g.fill();
  if (lk.accent) { g.fillStyle = lk.accent; g.beginPath(); g.moveTo(5 * bw, -3); g.lineTo(1, 0); g.lineTo(5 * bw, 3); g.fill(); }
  if (lk.kurta) { g.fillStyle = lk.kurta; g.beginPath(); g.ellipse(-0.5, 0, 7 * bw, 9.6 * bw, 0, 0, 7); g.fill(); g.fillStyle = shade(lk.kurta, -0.2); g.fillRect(1, -1, 5 * bw, 2); }
  if (lk.saree) { g.fillStyle = lk.pallu; g.beginPath(); g.moveTo(-6, 6); g.lineTo(4, -7); g.lineTo(7, -4); g.lineTo(-3, 8); g.fill(); }
  if (lk.tie) { g.fillStyle = lk.tie; g.fillRect(2, -1, 5, 2); }
  if (lk.vest) { g.fillStyle = lk.vest; g.fillRect(-4, -6, 8, 12); }
  // arms
  const pr = p.punch > 0 ? Math.sin((1 - p.punch / 0.25) * Math.PI) * 9 : 0;
  g.fillStyle = lk.arms || lk.body;
  g.beginPath(); g.arc(2 + pr, 8 * bw, 3 * bw, 0, 7); g.fill();
  g.beginPath(); g.arc(2 - sw * 0.3, -8 * bw, 3 * bw, 0, 7); g.fill();
  g.fillStyle = lk.skin; g.beginPath(); g.arc(4.5 + pr, 8 * bw, 2.2, 0, 7); g.fill();
  if (lk.bags) { g.fillStyle = lk.bags; g.fillRect(-2, -12 * bw, 7, 4); g.fillStyle = shade(lk.bags, 0.3); g.fillRect(-1, 9 * bw, 6, 4); }
  // scarf
  if (lk.scarf) { g.fillStyle = lk.scarf; g.fillRect(-2, -5, 5, 10); g.beginPath(); g.moveTo(-2, 2); g.quadraticCurveTo(-10, 4 + Math.sin(t * 9) * 3, -15, 1 + Math.sin(t * 9 + 1) * 4); g.lineTo(-14, 5 + Math.sin(t * 9 + 1) * 4); g.quadraticCurveTo(-9, 7, -2, 5); g.fill(); }
  // head
  g.fillStyle = lk.skin; g.beginPath(); g.arc(1, 0, 5, 0, 7); g.fill();
  if (lk.hood) { g.fillStyle = lk.body; g.beginPath(); g.arc(-3, 0, 5.5, 1.4, 4.9); g.fill(); }
  if (lk.beard) { g.fillStyle = lk.hair; g.beginPath(); g.arc(2.5, 0, 4.2, -1.2, 1.2); g.lineTo(2.5, 0); g.fill(); g.fillStyle = lk.skin; g.beginPath(); g.arc(1.5, 0, 3, -1, 1); g.fill(); }
  g.fillStyle = lk.hair; g.beginPath(); g.arc(0, 0, 4.8, lk.short ? 1.9 : 1.6, lk.short ? 4.4 : 4.7); g.fill();
  g.beginPath(); g.arc(-0.5, 0, 4.2, 0, 7); g.fill();
  if (lk.slick) { g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1; g.beginPath(); g.arc(-0.5, 0, 3, 3.6, 5.2); g.stroke(); }
  if (lk.bun) { g.beginPath(); g.arc(-5, 0, 2.6, 0, 7); g.fill(); }
  if (lk.cap) { g.fillStyle = lk.cap; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); g.fillRect(2, -3.5, 5, 7); if (lk.capBadge) drawBadge(g, 0, 0, 2.6); }
  if (lk.basket) { g.fillStyle = '#b08850'; g.beginPath(); g.arc(0, 0, 6.5, 0, 7); g.fill(); g.fillStyle = lk.basket; g.beginPath(); g.arc(0, 0, 4.5, 0, 7); g.fill(); }
  if (lk.glasses) { g.strokeStyle = '#111'; g.lineWidth = 1; g.beginPath(); g.arc(5, -2, 1.6, 0, 7); g.stroke(); g.beginPath(); g.arc(5, 2, 1.6, 0, 7); g.stroke(); }
  if (lk.aviators) { g.fillStyle = '#111'; g.beginPath(); g.ellipse(5, -2, 1.3, 2, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(5, 2, 1.3, 2, 0, 0, 7); g.fill(); }
  // held items
  if (p.action === 'phone') { g.fillStyle = '#111'; g.fillRect(4, 4, 3, 5); }
  if (p.action === 'chai') { g.fillStyle = '#f1faee'; g.fillRect(5, 6, 3, 3); g.fillStyle = '#9c6644'; g.fillRect(5.5, 6.5, 2, 2); }
  if (lk.bat) { g.fillStyle = '#e9c46a'; g.fillRect(4, 8, 12, 3); }
  g.restore();
  if (p.umbrella) { g.fillStyle = p.umbrella; g.globalAlpha = 0.9; g.beginPath(); g.arc(p.x, p.y, 13, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(i * 1.57 + .4) * 13, p.y + Math.sin(i * 1.57 + .4) * 13); g.stroke(); } g.globalAlpha = 1; }
}

// ---------------------------------------------------------------- vehicles
function drawVehicle(g, v, t, night) {
  const s = VTYPES[v.type];
  const L = s.len, W = s.wid;
  g.save(); g.translate(v.x, v.y);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.save(); g.translate(4, 5); g.rotate(v.a); rrect(g, -L / 2, -W / 2, L, W, 4); g.fill(); g.restore();
  g.rotate(v.a);
  const col = v.wrecked ? '#3a3a3a' : v.color;
  const k = s.kind;
  if (k === 'auto') {
    g.fillStyle = '#111'; g.beginPath(); g.arc(L / 2 - 3, 0, 3, 0, 7); g.fill(); g.fillRect(-L / 2 + 2, -W / 2 - 1, 5, 3); g.fillRect(-L / 2 + 2, W / 2 - 2, 5, 3);
    g.fillStyle = '#1b1b1b'; g.beginPath(); g.moveTo(L / 2 - 1, -3); g.lineTo(L / 2 - 1, 3); g.lineTo(0, W / 2 - 1); g.lineTo(-L / 2 + 1, W / 2 - 1); g.lineTo(-L / 2 + 1, -W / 2 + 1); g.lineTo(0, -W / 2 + 1); g.closePath(); g.fill();
    g.fillStyle = v.wrecked ? '#444' : (v.color2 || '#f2c14e'); rrect(g, -L / 2 + 1, -W / 2 + 1, L * 0.72, W - 2, 5); g.fill();
    g.fillStyle = shade(v.color2 || '#f2c14e', -0.15); g.fillRect(-L / 2 + 3, -1, L * 0.62, 2);
    g.fillStyle = 'rgba(160,220,255,.6)'; g.fillRect(L * 0.22 - 2, -W / 2 + 3, 3, W - 6);
    if (v.taxiOn) { g.fillStyle = '#fff'; g.font = `700 6px ${FONT}`; g.textAlign = 'center'; g.fillText('TAXI', -2, 2); }
  } else if (k === 'bike') {
    g.fillStyle = '#111'; g.fillRect(L / 2 - 6, -1.5, 6, 3); g.fillRect(-L / 2, -1.5, 6, 3);
    g.fillStyle = col; rrect(g, -L / 2 + 3, -W / 2 + 1, L - 6, W - 2, 3); g.fill();
    if (v.type === 'scooter') { g.fillStyle = shade(col, 0.3); g.fillRect(L / 2 - 8, -W / 2 + 1, 4, W - 2); g.fillStyle = '#222'; g.fillRect(-3, -2, 8, 4); }
    else { g.fillStyle = shade(col, -0.3); g.beginPath(); g.moveTo(L / 2 - 2, 0); g.lineTo(L / 2 - 9, -W / 2 + 1); g.lineTo(L / 2 - 9, W / 2 - 1); g.fill(); g.fillStyle = '#222'; g.fillRect(-6, -2, 8, 4); }
    g.strokeStyle = '#bbb'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L / 2 - 7, -W / 2 - 3); g.lineTo(L / 2 - 7, W / 2 + 3); g.stroke();
  } else {
    // cars, jeeps, vans, trucks, buses
    g.fillStyle = '#111'; const wx = L / 2 - 9;
    g.fillRect(wx - 3, -W / 2 - 1.5, 8, 3); g.fillRect(wx - 3, W / 2 - 1.5, 8, 3); g.fillRect(-wx - 5, -W / 2 - 1.5, 8, 3); g.fillRect(-wx - 5, W / 2 - 1.5, 8, 3);
    g.fillStyle = col; rrect(g, -L / 2, -W / 2, L, W, k === 'bus' || k === 'truck' ? 3 : 6); g.fill();
    g.fillStyle = shade(col, 0.22); rrect(g, -L / 2 + 2, -W / 2 + 2, L - 4, 3, 2); g.fill();
    if (k === 'truck') {
      g.fillStyle = shade(col, -0.2); g.fillRect(L / 2 - 16, -W / 2, 16, W);
      g.fillStyle = 'rgba(150,210,240,.7)'; g.fillRect(L / 2 - 5, -W / 2 + 3, 3, W - 6);
      const stripes = ['#e63946', '#ffb703', '#2a9d8f', '#8338ec', '#fb5607'];
      for (let i = 0; i < 5; i++) { g.fillStyle = stripes[i]; g.fillRect(-L / 2 + 2 + i * ((L - 22) / 5), -W / 2 + 2, (L - 22) / 5 - 1, W - 4); }
      g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(-L / 2 + 4, -2, L - 26, 4);
    } else if (k === 'bus') {
      g.fillStyle = v.color2 || '#f1e3c6'; g.fillRect(-L / 2 + 3, -W / 2 + 3, L - 6, W - 6);
      g.fillStyle = 'rgba(150,210,240,.8)'; g.fillRect(L / 2 - 4, -W / 2 + 2, 3, W - 4);
      g.fillStyle = '#bbb'; for (let i = 0; i < 3; i++) g.fillRect(-L / 2 + 10 + i * 18, -5, 12, 10);
    } else {
      const wsx = k === 'van' ? L / 2 - 8 : L * 0.18;
      g.fillStyle = 'rgba(40,60,80,.85)';
      g.beginPath(); g.moveTo(wsx, -W / 2 + 3); g.lineTo(wsx + 6, -W / 2 + 5); g.lineTo(wsx + 6, W / 2 - 5); g.lineTo(wsx, W / 2 - 3); g.fill();
      if (k !== 'van') { g.beginPath(); g.moveTo(-L * 0.28, -W / 2 + 3); g.lineTo(-L * 0.28 - 4, -W / 2 + 5); g.lineTo(-L * 0.28 - 4, W / 2 - 5); g.lineTo(-L * 0.28, W / 2 - 3); g.fill(); }
      g.fillStyle = shade(col, k === 'sports' ? -0.25 : 0.12); g.fillRect(-L * 0.28, -W / 2 + 4, wsx + L * 0.28, W - 8);
      if (k === 'sports') { g.fillStyle = v.color2 || '#fff'; g.fillRect(-L / 2, -2, L, 4); }
      if (k === 'suv' || k === 'jeep') { g.strokeStyle = shade(col, -0.35); g.lineWidth = 1.5; g.beginPath(); g.moveTo(-L * 0.25, -W / 2 + 5); g.lineTo(wsx - 2, -W / 2 + 5); g.moveTo(-L * 0.25, W / 2 - 5); g.lineTo(wsx - 2, W / 2 - 5); g.stroke(); g.fillStyle = '#222'; g.beginPath(); g.arc(-L / 2 - 1, 0, 4, 0, 7); g.fill(); }
      if (v.type === 'police') {
        g.fillStyle = '#1d4e89'; g.fillRect(-L / 2, W / 2 - 4, L, 3); g.fillRect(-L / 2, -W / 2 + 1, L, 3);
        const fl = (t * 6 | 0) % 2;
        g.fillStyle = fl && v.siren ? '#ff2d2d' : '#7a1f1f'; g.fillRect(-2, -W / 2 + 4, 5, W / 2 - 4);
        g.fillStyle = !fl && v.siren ? '#2d7dff' : '#1f2f7a'; g.fillRect(-2, 0, 5, W / 2 - 4);
        g.save(); g.rotate(Math.PI / 2); g.fillStyle = '#1d3557'; g.font = `800 6px ${FONT}`; g.textAlign = 'center'; g.fillText('POLICE', 0, L * 0.3); g.restore();
      }
      if (v.type === 'van') { g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(-L / 2 + 4, -1, L - 16, 2); }
    }
    g.fillStyle = night ? '#fff8c4' : '#f5f0dc'; g.fillRect(L / 2 - 2, -W / 2 + 2, 2, 4); g.fillRect(L / 2 - 2, W / 2 - 6, 2, 4);
    g.fillStyle = v.braking ? '#ff3030' : '#8b1e1e'; g.fillRect(-L / 2, -W / 2 + 2, 2, 4); g.fillRect(-L / 2, W / 2 - 6, 2, 4);
  }
  g.restore();
  if (v.hp < s.hp * 0.3 && !v.wrecked && Math.random() < 0.3) particles.push({ x: v.x, y: v.y, vx: (Math.random() - 0.5) * 10, vy: -15, life: 1.2, max: 1.2, r: 4, c: 'smoke' });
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

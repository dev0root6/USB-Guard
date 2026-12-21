'use strict';
// ---------------------------------------------------------------------------
// Samudrapur — world generation: tiles, districts, roads, buildings, graph
// ---------------------------------------------------------------------------
const T = 32, MW = 200, MH = 150;
const WATER = 0, SAND = 1, GRASS = 2, ROAD = 3, WALK = 4, BLD = 5, DOCK = 6, PROM = 7, LANE = 8, FLY = 9, YARD = 10;
const map = new Uint8Array(MW * MH);
const tget = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? WATER : map[y * MW + x];
const tset = (x, y, v) => { if (x >= 0 && y >= 0 && x < MW && y < MH) map[y * MW + x] = v; };
const SOLID = t => t === WATER || t === BLD;
const PEDOK = t => t === WALK || t === PROM || t === LANE || t === DOCK || t === YARD || t === SAND;
const ROADLIKE = t => t === ROAD || t === LANE || t === FLY;
const tileAt = (px, py) => tget(Math.floor(px / T), Math.floor(py / T));
const solidAt = (px, py) => SOLID(tileAt(px, py));

let gseed = 1;
function grnd() {
  gseed = (gseed + 0x6D2B79F5) | 0;
  let t = Math.imul(gseed ^ (gseed >>> 15), 1 | gseed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const gpick = a => a[Math.floor(grnd() * a.length)];
const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const DISTRICTS = [
  { id: 'docks', en: 'Koliwada Docks', hi: 'कोलीवाड़ा डॉक', kn: 'ಕೋಳಿವಾಡ ಡಾಕ್', x0: 0, y0: 0, x1: 49, y1: 120 },
  { id: 'bazaar', en: 'Old Bazaar', hi: 'पुराना बाज़ार', kn: 'ಹಳೆಯ ಬಜಾರ್', x0: 50, y0: 0, x1: 117, y1: 76 },
  { id: 'it', en: 'Samudra Tech Park', hi: 'समुद्र टेक पार्क', kn: 'ಸಮುದ್ರ ಟೆಕ್ ಪಾರ್ಕ್', x0: 118, y0: 0, x1: 199, y1: 76 },
  { id: 'south', en: 'Navapeth', hi: 'नवापेठ', kn: 'ನವಪೇಟೆ', x0: 50, y0: 77, x1: 199, y1: 117 },
  { id: 'sea', en: 'Ratnakar Promenade', hi: 'रत्नाकर समुद्र तट', kn: 'ರತ್ನಾಕರ ಕಡಲತೀರ', x0: 0, y0: 118, x1: 199, y1: 149 },
];
function districtAt(tx, ty) {
  for (const d of DISTRICTS) if (tx >= d.x0 && tx <= d.x1 && ty >= d.y0 && ty <= d.y1) return d;
  return DISTRICTS[4];
}
const coastY = x => Math.floor(129 + 2.5 * Math.sin(x / 9) + 1.5 * Math.sin(x / 23 + 1));

// Road lines: v = vertical, c = first tile column/row, a0..a1 = extent, w = width
const LINES = [];
function L(v, c, a0, a1, w, type) { LINES.push({ v, c, a0, a1, w, type }); }
// flyover loop (top, left, right) + seafront drive closes it at the bottom
L(false, 4, 13, 196, 3, FLY);
L(true, 13, 4, 120, 3, FLY);
L(true, 194, 4, 120, 3, FLY);
L(false, 118, 13, 196, 3, ROAD);
// arterials
L(true, 50, 4, 120, 3, ROAD);
L(true, 116, 4, 120, 3, ROAD);
L(false, 40, 13, 196, 3, ROAD);
L(false, 75, 13, 196, 3, ROAD);
// docks
L(true, 31, 4, 120, 3, ROAD);
L(false, 22, 13, 52, 3, ROAD);
L(false, 58, 13, 52, 3, ROAD);
L(false, 97, 13, 52, 3, ROAD);
// IT park + Navapeth
L(true, 140, 4, 120, 3, ROAD);
L(true, 167, 4, 120, 3, ROAD);
L(false, 22, 116, 196, 3, ROAD);
L(false, 57, 116, 196, 3, ROAD);
L(true, 72, 75, 120, 3, ROAD);
L(true, 94, 75, 120, 3, ROAD);
L(false, 96, 50, 196, 3, ROAD);
// Old Bazaar lanes (narrow, 2 wide)
for (const x of [59, 67, 75, 83, 91, 99, 107]) L(true, x, 4, 77, 2, LANE);
for (const y of [12, 19, 26, 33, 48, 55, 62, 69]) L(false, y, 50, 118, 2, LANE);

const blds = [], trees = [], lamps = [], festLines = [], chaiSpots = [], cricketSpots = [], benches = [], cctvs = [];
const nodes = [], inters = [];
const SPECIAL = {};

function paintLine(l) {
  for (let i = l.a0; i <= l.a1; i++) for (let j = 0; j < l.w; j++) {
    const x = l.v ? l.c + j : i, y = l.v ? i : l.c + j;
    const cur = tget(x, y);
    if (cur === FLY && l.type !== FLY) continue;
    if (cur === ROAD && l.type === LANE) continue;
    tset(x, y, l.type);
  }
}

function addBld(x, y, w, h, kind, color, extra) {
  const b = Object.assign({ x, y, w, h, kind, color, id: blds.length, sign: null, sv: grnd(), ht: 1 }, extra || {});
  blds.push(b);
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) tset(i, j, BLD);
  return b;
}
const PAL_BAZAAR = ['#e8a87c', '#f6d186', '#c38d9e', '#85cdca', '#e27d60', '#f2b5d4', '#ffd166', '#a0c4ff', '#d4a373', '#b5838d', '#90be6d', '#f4a261'];
const PAL_IT = ['#5aa9e6', '#7fc8f8', '#3d5a80', '#98c1d9', '#6c8ead', '#4ea8de', '#48bfe3'];
const PAL_DOCK = ['#8d99ae', '#6c757d', '#a26769', '#5c677d', '#7d8597', '#9a8c98'];
const PAL_SOUTH = ['#f1e3c6', '#e9c46a', '#f4a261', '#cdb4db', '#ffc8dd', '#bde0fe', '#e5989b', '#ccd5ae', '#faedcd', '#d8e2dc'];
const PAL_CONT = ['#c1121f', '#1d3557', '#2a9d8f', '#e76f51', '#f4a261', '#457b9d', '#6a994e'];

function splitLen(total, mn, mx) {
  const out = []; let left = total;
  while (left > 0) {
    let s = Math.min(left, mn + Math.floor(grnd() * (mx - mn + 1)));
    if (left - s > 0 && left - s < mn) s = left;
    out.push(s); left -= s;
  }
  return out;
}

function fillBlock(bx, by, bw, bh, did) {
  if (did === 'bazaar') {
    if (bw < 3 || bh < 3) { for (let j = by; j < by + bh; j++) for (let i = bx; i < bx + bw; i++) tset(i, j, YARD); return; }
    const alongX = bw >= bh;
    const len = alongX ? bw : bh, dep = alongX ? bh : bw;
    const deps = dep >= 7 ? [Math.floor(dep / 2), dep - Math.floor(dep / 2)] : [dep];
    let off = 0;
    for (const d of deps) {
      let p = 0;
      for (const s of splitLen(len, 2, 4)) {
        const x = alongX ? bx + p : bx + off, y = alongX ? by + off : by + p;
        const w = alongX ? s : d, h = alongX ? d : s;
        if (grnd() < 0.08) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) tset(i, j, YARD); }
        else addBld(x, y, w, h, 'shop', gpick(PAL_BAZAAR), { ht: 1 + Math.floor(grnd() * 3) });
        p += s;
      }
      off += d;
    }
  } else if (did === 'it') {
    const m = Math.min(bw, bh) >= 12 ? 2 : 1;
    const ix = bx + m, iy = by + m, iw = bw - 2 * m, ih = bh - 2 * m;
    if (iw < 3 || ih < 3) return;
    for (let j = iy; j < iy + ih; j++) for (let i = ix; i < ix + iw; i++) tset(i, j, YARD);
    const long = Math.max(iw, ih);
    if (long >= 14) {
      const gap = 3, a = Math.floor((long - gap) / 2);
      if (iw >= ih) { addBld(ix, iy, a, ih, 'tower', gpick(PAL_IT), { ht: 4 + Math.floor(grnd() * 4) }); addBld(ix + a + gap, iy, iw - a - gap, ih, 'tower', gpick(PAL_IT), { ht: 4 + Math.floor(grnd() * 4) }); }
      else { addBld(ix, iy, iw, a, 'tower', gpick(PAL_IT), { ht: 4 + Math.floor(grnd() * 4) }); addBld(ix, iy + a + gap, iw, ih - a - gap, 'tower', gpick(PAL_IT), { ht: 4 + Math.floor(grnd() * 4) }); }
    } else addBld(ix + 1, iy + 1, Math.max(2, iw - 2), Math.max(2, ih - 2), 'tower', gpick(PAL_IT), { ht: 4 + Math.floor(grnd() * 4) });
    for (let k = 0; k < (bw + bh) * 0.6; k++) {
      const tx = bx + Math.floor(grnd() * bw), ty = by + Math.floor(grnd() * bh);
      if (tget(tx, ty) === GRASS) trees.push({ x: (tx + 0.5) * T, y: (ty + 0.5) * T, r: 10 + grnd() * 6, c: grnd() });
    }
  } else if (did === 'docks') {
    for (let j = by; j < by + bh; j++) for (let i = bx; i < bx + bw; i++) tset(i, j, YARD);
    const ix = bx + 1, iy = by + 1, iw = bw - 2, ih = bh - 2;
    if (iw < 3 || ih < 3) return;
    if (ih >= 12) {
      const a = Math.floor(ih * 0.55);
      addBld(ix, iy, iw, a, 'warehouse', gpick(PAL_DOCK));
      containers(ix, iy + a + 2, iw, ih - a - 2);
    } else if (iw >= 10 && grnd() < 0.5) {
      const a = Math.floor(iw * 0.55);
      addBld(ix, iy, a, ih, 'warehouse', gpick(PAL_DOCK));
      containers(ix + a + 2, iy, iw - a - 2, ih);
    } else addBld(ix, iy, iw, ih, 'warehouse', gpick(PAL_DOCK));
  } else {
    // Navapeth: grid of lots with alleys and pocket parks
    const xs = splitLen(bw, 4, 7), ys = splitLen(bh, 4, 7);
    let py = by;
    for (const sh of ys) {
      let px = bx;
      for (const sw of xs) {
        const w = sw - 1, h = sh - 1;
        for (let j = py; j < py + sh; j++) for (let i = px; i < px + sw; i++) tset(i, j, YARD);
        if (w >= 2 && h >= 2) {
          if (grnd() < 0.13) {
            for (let j = py; j < py + h; j++) for (let i = px; i < px + w; i++) tset(i, j, GRASS);
            for (let k = 0; k < 3; k++) trees.push({ x: (px + grnd() * w) * T, y: (py + grnd() * h) * T, r: 9 + grnd() * 7, c: grnd() });
          } else addBld(px, py, w, h, grnd() < 0.5 ? 'apt' : 'house', gpick(PAL_SOUTH), { ht: 1 + Math.floor(grnd() * 4) });
        }
        px += sw;
      }
      py += sh;
    }
  }
}
function containers(x, y, w, h) {
  for (let j = y; j + 1 <= y + h - 1; j += 3) for (let i = x; i + 2 <= x + w; i += 3) {
    if (grnd() < 0.25) continue;
    addBld(i, j, 2, 1, 'container', gpick(PAL_CONT));
  }
}

function genWorld() {
  gseed = 20261221;
  map.fill(GRASS);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (x < 13 || y >= coastY(x)) tset(x, y, WATER);
    else if (y >= 124) tset(x, y, SAND);
    else if (y >= 121) tset(x, y, PROM);
  }
  for (const py of [9, 27, 45, 64, 84, 104]) for (let x = 2; x < 13; x++) for (let y = py; y < py + 3; y++) tset(x, y, DOCK);
  for (let x = 13; x < 50; x++) for (let y = 121; y < 124; y++) tset(x, y, DOCK);
  const order = [LANE, ROAD, FLY];
  for (const ty of order) for (const l of LINES) if (l.type === ty) paintLine(l);
  // sidewalks
  const walk = [];
  for (let y = 4; y <= 120; y++) for (let x = 13; x <= 196; x++) {
    if (tget(x, y) !== GRASS) continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (ROADLIKE(tget(x + dx, y + dy))) { near = true; break; }
    if (near) walk.push(x, y);
  }
  for (let i = 0; i < walk.length; i += 2) tset(walk[i], walk[i + 1], WALK);
  // blocks via flood fill
  const seen = new Uint8Array(MW * MH);
  for (let y = 4; y <= 120; y++) for (let x = 13; x <= 196; x++) {
    if (seen[y * MW + x] || tget(x, y) !== GRASS) continue;
    const st = [x, y]; seen[y * MW + x] = 1; let n = 0, x0 = x, x1 = x, y0 = y, y1 = y;
    while (st.length) {
      const cy = st.pop(), cx = st.pop(); n++;
      x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 13 || nx > 196 || ny < 4 || ny > 120) continue;
        const k = ny * MW + nx;
        if (!seen[k] && tget(nx, ny) === GRASS) { seen[k] = 1; st.push(nx, ny); }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (n !== bw * bh) continue;
    fillBlock(x0, y0, bw, bh, districtAt(x0 + bw / 2, y0 + bh / 2).id);
  }
  // border trees
  for (let x = 0; x < MW; x += 1) for (let y = 0; y < 4; y++) if (tget(x, y) === GRASS && grnd() < 0.55) trees.push({ x: (x + grnd()) * T, y: (y + grnd()) * T, r: 12 + grnd() * 8, c: grnd() });
  for (let y = 0; y < 124; y++) for (let x = 197; x < MW; x++) if (tget(x, y) === GRASS && grnd() < 0.5) trees.push({ x: (x + grnd()) * T, y: (y + grnd()) * T, r: 12 + grnd() * 8, c: grnd() });
  // palms on the beach
  for (let x = 16; x < 196; x += 5) if (grnd() < 0.6) trees.push({ x: (x + grnd() * 2) * T, y: 125.2 * T, r: 13, c: 0.5, palm: true });
  buildGraph();
  decorate();
  specials();
}

// ---------------------------------------------------------------- road graph
function getNode(x, y) {
  for (const n of nodes) if (Math.abs(n.x - x) < 2 && Math.abs(n.y - y) < 2) return n;
  const n = { id: nodes.length, x, y, edges: [], light: false, cctv: false, deg: 0 };
  nodes.push(n); return n;
}
function buildGraph() {
  const per = LINES.map(() => []);
  LINES.forEach((a, ia) => {
    LINES.forEach((b, ib) => {
      if (!a.v || b.v) return;
      const ax = a.c + a.w / 2, by = b.c + b.w / 2;
      if (ax >= b.a0 && ax <= b.a1 + 1 && by >= a.a0 && by <= a.a1 + 1) {
        const n = getNode(ax * T, by * T);
        if (a.w >= 3 && b.w >= 3 && a.type === ROAD && b.type === ROAD) n.light = true;
        per[ia].push(n); per[ib].push(n);
        inters.push({ x0: a.c, y0: b.c, x1: a.c + a.w, y1: b.c + b.w, type: a.w >= 3 && b.w >= 3 ? Math.max(a.type === FLY ? FLY : ROAD, b.type === FLY ? FLY : ROAD) : LANE, ab: [a, b] });
      }
    });
  });
  LINES.forEach((l, i) => {
    const list = per[i];
    const axis = n => l.v ? n.y : n.x;
    const ends = [(l.a0 + 0.5) * T, (l.a1 + 0.5) * T];
    for (const e of ends) if (!list.some(n => Math.abs(axis(n) - e) < 2.5 * T)) list.push(getNode(l.v ? (l.c + l.w / 2) * T : e, l.v ? e : (l.c + l.w / 2) * T));
    list.sort((p, q) => axis(p) - axis(q));
    for (let k = 0; k + 1 < list.length; k++) {
      const a = list[k], b = list[k + 1];
      if (a === b) continue;
      a.edges.push({ to: b, line: l }); b.edges.push({ to: a, line: l });
    }
  });
  let c = 0;
  for (const n of nodes) { n.deg = n.edges.length; if (n.light && (c++ % 2 === 0)) { n.cctv = true; cctvs.push({ x: n.x + 44, y: n.y - 44, node: n }); } }
}
function nearestNode(x, y, filter) {
  let best = null, bd = Infinity;
  for (const n of nodes) { if (filter && !filter(n)) continue; const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}
function findPath(a, b) {
  if (!a || !b) return [];
  const dist = new Float64Array(nodes.length).fill(Infinity), prev = new Int32Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length);
  dist[a.id] = 0;
  const open = [a];
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist[open[i].id] + Math.hypot(open[i].x - b.x, open[i].y - b.y) < dist[open[bi].id] + Math.hypot(open[bi].x - b.x, open[bi].y - b.y)) bi = i;
    const n = open.splice(bi, 1)[0];
    if (done[n.id]) continue; done[n.id] = 1;
    if (n === b) break;
    for (const e of n.edges) {
      const nd = dist[n.id] + Math.hypot(e.to.x - n.x, e.to.y - n.y) * (e.line.type === LANE ? 1.6 : e.line.type === FLY ? 0.7 : 1);
      if (nd < dist[e.to.id]) { dist[e.to.id] = nd; prev[e.to.id] = n.id; open.push(e.to); }
    }
  }
  const out = []; let k = b.id;
  if (prev[k] === -1 && a !== b) return [];
  while (k !== -1) { out.push(nodes[k]); k = prev[k]; }
  return out.reverse();
}

// ---------------------------------------------------------------- decoration
function decorate() {
  for (const l of LINES) {
    if (l.type === ROAD && l.w >= 3) {
      for (let i = l.a0 + 3; i < l.a1; i += 7) for (const side of [-1, l.w]) {
        const x = l.v ? l.c + side : i, y = l.v ? i : l.c + side;
        const t = tget(x, y);
        if (t === WALK || t === PROM) lamps.push({ x: (x + 0.5) * T, y: (y + 0.5) * T });
      }
    }
    if (l.type === LANE) {
      for (let i = l.a0 + 2; i < l.a1; i += 3) {
        const x = l.v ? l.c : i, y = l.v ? i : l.c;
        if (tget(x, y) !== LANE || grnd() < 0.55) continue;
        const d = districtAt(x, y);
        if (d.id !== 'bazaar') continue;
        if (l.v) festLines.push({ x1: (l.c - 0.5) * T, y1: (i + 0.5) * T, x2: (l.c + l.w + 0.5) * T, y2: (i + 0.5) * T, s: grnd() });
        else festLines.push({ x1: (i + 0.5) * T, y1: (l.c - 0.5) * T, x2: (i + 0.5) * T, y2: (l.c + l.w + 0.5) * T, s: grnd() });
      }
    }
  }
  for (let x = 14; x < 196; x += 4) { lamps.push({ x: (x + 0.5) * T, y: 123.6 * T, sea: true }); if (x % 8 === 2) benches.push({ x: (x + 2) * T, y: 122.6 * T }); }
  // chai stalls
  const want = { bazaar: 14, docks: 6, it: 5, south: 6, sea: 6 };
  const got = { bazaar: 0, docks: 0, it: 0, south: 0, sea: 0 };
  for (let tries = 0; tries < 6000; tries++) {
    const x = 14 + Math.floor(grnd() * 182), y = 5 + Math.floor(grnd() * 119);
    const t = tget(x, y);
    if (!(t === WALK || t === PROM)) continue;
    const d = districtAt(x, y).id;
    if (got[d] >= want[d]) continue;
    if (chaiSpots.some(c => Math.abs(c.tx - x) + Math.abs(c.ty - y) < 9)) continue;
    if (lamps.some(l => Math.abs(l.x - (x + 0.5) * T) < T && Math.abs(l.y - (y + 0.5) * T) < T)) continue;
    chaiSpots.push({ tx: x, ty: y, x: (x + 0.5) * T, y: (y + 0.5) * T, d, name: gpick(CHAI_NAMES) });
    got[d]++;
  }
  // cricket in lanes: horizontal lane segments in the bazaar
  for (const n of nodes) for (const e of n.edges) {
    if (e.line.type !== LANE || e.line.v || e.to.x <= n.x) continue;
    if (e.to.x - n.x < 6 * T) continue;
    if (grnd() < 0.35) cricketSpots.push({ x1: n.x + 1.6 * T, x2: e.to.x - 1.6 * T, y: n.y, v: false });
  }
}
const CHAI_NAMES = [
  { en: 'Kadak Chai', hi: 'कड़क चाय', kn: 'ಕಡಕ್ ಚಹಾ' },
  { en: 'Cutting Chai', hi: 'कटिंग चाय', kn: 'ಕಟಿಂಗ್ ಚಹಾ' },
  { en: 'Masala Chai', hi: 'मसाला चाय', kn: 'ಮಸಾಲಾ ಚಹಾ' },
  { en: 'Adrak Chai', hi: 'अदरक चाय', kn: 'ಶುಂಠಿ ಚಹಾ' },
];
const SHOP_SIGNS = [
  { en: 'Lucky Tailors', hi: 'लकी टेलर्स', kn: 'ಲಕ್ಕಿ ಟೈಲರ್ಸ್' },
  { en: 'Annapurna Meals', hi: 'अन्नपूर्णा भोजनालय', kn: 'ಅನ್ನಪೂರ್ಣ ಊಟ' },
  { en: 'Sagar Medicals', hi: 'सागर मेडिकल', kn: 'ಸಾಗರ್ ಮೆಡಿಕಲ್ಸ್' },
  { en: 'Ratna Sweets', hi: 'रत्ना मिठाई', kn: 'ರತ್ನ ಸಿಹಿ' },
  { en: 'Mobile Repair', hi: 'मोबाइल रिपेयर', kn: 'ಮೊಬೈಲ್ ರಿಪೇರಿ' },
  { en: 'Shree Hardware', hi: 'श्री हार्डवेयर', kn: 'ಶ್ರೀ ಹಾರ್ಡ್‌ವೇರ್' },
  { en: 'Kirana Stores', hi: 'किराना स्टोर', kn: 'ಕಿರಾಣಿ ಅಂಗಡಿ' },
  { en: 'Cyber Cafe', hi: 'साइबर कैफ़े', kn: 'ಸೈಬರ್ ಕೆಫೆ' },
  { en: 'Saree Palace', hi: 'साड़ी महल', kn: 'ಸೀರೆ ಮಹಲ್' },
  { en: 'Bangle Bazaar', hi: 'चूड़ी बाज़ार', kn: 'ಬಳೆ ಬಜಾರ್' },
  { en: 'Masala Mills', hi: 'मसाला मिल', kn: 'ಮಸಾಲೆ ಗಿರಣಿ' },
  { en: 'Photo Studio', hi: 'फ़ोटो स्टूडियो', kn: 'ಫೋಟೋ ಸ್ಟುಡಿಯೋ' },
  { en: 'Vada Pav Centre', hi: 'वड़ा पाव सेंटर', kn: 'ವಡಾ ಪಾವ್ ಕೇಂದ್ರ' },
  { en: 'Gold Loan', hi: 'गोल्ड लोन', kn: 'ಚಿನ್ನದ ಸಾಲ' },
  { en: 'Coconut Depot', hi: 'नारियल डिपो', kn: 'ತೆಂಗಿನಕಾಯಿ ಡಿಪೋ' },
];

function findDoor(b) {
  const cands = [];
  for (let i = b.x - 1; i <= b.x + b.w; i++) for (const j of [b.y - 1, b.y + b.h]) cands.push([i, j]);
  for (let j = b.y; j < b.y + b.h; j++) for (const i of [b.x - 1, b.x + b.w]) cands.push([i, j]);
  const cx = b.x + b.w / 2, cy = b.y + b.h;
  let best = null, bd = Infinity;
  for (const [i, j] of cands) {
    const t = tget(i, j);
    if (!(t === WALK || t === YARD || t === PROM)) continue;
    const d = (i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 * 0.6;
    if (d < bd) { bd = d; best = { x: (i + 0.5) * T, y: (j + 0.5) * T }; }
  }
  return best || { x: (b.x + b.w / 2) * T, y: (b.y + b.h + 0.5) * T };
}
function pickBld(tx, ty, kinds, minW, used) {
  let best = null, bd = Infinity;
  for (const b of blds) {
    if (!kinds.includes(b.kind) || b.w < minW || b.h < 2 || b.special || used.has(b)) continue;
    const d = (b.x + b.w / 2 - tx) ** 2 + (b.y + b.h / 2 - ty) ** 2;
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function specials() {
  const used = new Set();
  const mk = (key, tx, ty, kinds, minW, sign, color) => {
    const b = pickBld(tx, ty, kinds, minW, used); if (!b) return;
    used.add(b); b.special = key; b.sign = sign; if (color) b.color = color;
    SPECIAL[key] = { b, door: findDoor(b) };
  };
  mk('safe_meera', 40, 68, ['warehouse'], 3, { en: "Mirchi's Garage", hi: 'मिर्ची गैराज', kn: 'ಮಿರ್ಚಿ ಗ್ಯಾರೇಜ್', col: '#d62828' }, '#7a3b3b');
  mk('safe_anjali', 150, 30, ['tower'], 3, { en: 'Lotus Residency', hi: 'लोटस रेज़िडेंसी', kn: 'ಲೋಟಸ್ ರೆಸಿಡೆನ್ಸಿ', col: '#7b2cbf' });
  mk('safe_vikram', 72, 30, ['shop'], 2, { en: 'Shetty Gym', hi: 'शेट्टी जिम', kn: 'ಶೆಟ್ಟಿ ಜಿಮ್', col: '#e85d04' }, '#c97b4a');
  mk('safe_arjun', 125, 112, ['apt', 'house'], 3, { en: 'Sea Breeze Apts', hi: 'सी ब्रीज़ अपार्टमेंट', kn: 'ಸೀ ಬ್ರೀಜ್ ಅಪಾರ್ಟ್‌ಮೆಂಟ್', col: '#14213d' }, '#e0d6c2');
  mk('dealer', 82, 88, ['apt', 'house'], 3, { en: 'Malhotra Motors', hi: 'मल्होत्रा मोटर्स', kn: 'ಮಲ್ಹೋತ್ರಾ ಮೋಟಾರ್ಸ್', col: '#003566' }, '#dfe7ef');
  mk('glasshouse', 182, 64, ['tower'], 3, { en: 'Glasshouse Autos', hi: 'ग्लासहाउस ऑटोज़', kn: 'ಗ್ಲಾಸ್‌ಹೌಸ್ ಆಟೋಸ್', col: '#0077b6' });
  mk('police', 152, 86, ['apt', 'house'], 3, { en: 'Samudrapur Police', hi: 'समुद्रपुर पुलिस', kn: 'ಸಮುದ್ರಪುರ ಪೊಲೀಸ್', col: '#7f5539' }, '#c9b48a');
  mk('hospital', 106, 106, ['apt', 'house'], 3, { en: 'General Hospital', hi: 'सरकारी अस्पताल', kn: 'ಸರ್ಕಾರಿ ಆಸ್ಪತ್ರೆ', col: '#d00000' }, '#f8f9fa');
  mk('fishmkt', 22, 36, ['warehouse'], 3, { en: 'Fish Market', hi: 'मछली बाज़ार', kn: 'ಮೀನು ಮಾರುಕಟ್ಟೆ', col: '#0077b6' }, '#5e8c9a');
  mk('godown', 40, 104, ['warehouse'], 4, { en: 'Godown No. 9', hi: 'गोदाम नं. ९', kn: 'ಗೋದಾಮು ೯', col: '#495057' }, '#6b705c');
  mk('koli_garage', 22, 76, ['warehouse'], 3, { en: 'Koliwada Auto Works', hi: 'कोलीवाड़ा ऑटो वर्क्स', kn: 'ಕೋಳಿವಾಡ ಆಟೋ ವರ್ಕ್ಸ್', col: '#2a9d8f' });
  mk('ice', 40, 30, ['warehouse'], 3, { en: 'Koliwada Ice Factory', hi: 'कोलीवाड़ा बर्फ़ कारख़ाना', kn: 'ಕೋಳಿವಾಡ ಐಸ್ ಕಾರ್ಖಾನೆ', col: '#48cae4' });
  mk('hotel', 175, 112, ['apt'], 3, { en: 'Hotel Sea View', hi: 'होटल सी व्यू', kn: 'ಹೋಟೆಲ್ ಸೀ ವ್ಯೂ', col: '#9d0208' });
  mk('tower7', 128, 48, ['tower'], 3, { en: 'Tech Tower 7', hi: 'टेक टावर ७', kn: 'ಟೆಕ್ ಟವರ್ ೭', col: '#023e8a' });
  mk('infobay', 180, 30, ['tower'], 3, { en: 'InfoBay Campus', hi: 'इन्फ़ोबे कैंपस', kn: 'ಇನ್ಫೋಬೇ ಕ್ಯಾಂಪಸ್', col: '#3a0ca3' });
  // shop signs across the bazaar and Navapeth
  let k = 0;
  for (const b of blds) {
    if (b.special || b.sign) continue;
    if ((b.kind === 'shop' && b.w >= 2 && grnd() < 0.45) || ((b.kind === 'apt' || b.kind === 'house') && b.w >= 3 && grnd() < 0.18)) {
      b.sign = Object.assign({ col: gpick(['#9d0208', '#003566', '#2d6a4f', '#5a189a', '#bc6c25', '#d00000', '#1d3557']) }, SHOP_SIGNS[k++ % SHOP_SIGNS.length]);
    }
  }
}

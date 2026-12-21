'use strict';
// ---------------------------------------------------------------------------
// Samudrapur — 3D renderer (Three.js). The simulation stays on a 2D plane:
// world (x, y) maps to Three (x, 0, z=y); heading a maps to rotation.y = -a.
// Local model axes: +x forward, +y up, +z right.
// ---------------------------------------------------------------------------
const R3 = (() => {
  const glc = document.getElementById('gl');
  const lowEnd = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: !lowEnd, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowEnd ? 1.25 : 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 2, 4200);
  const SKY = new THREE.Color(0x9cc9e0);
  scene.background = SKY.clone(); scene.fog = new THREE.Fog(0x9cc9e0, 800, 2100);
  const hemi = new THREE.HemisphereLight(0xeaf4ff, 0x6b5a45, 0.72);
  const sun = new THREE.DirectionalLight(0xfff0d0, 0.85);
  sun.castShadow = true;
  const smap = lowEnd ? 1024 : 2048; sun.shadow.mapSize.set(smap, smap);
  Object.assign(sun.shadow.camera, { left: -520, right: 520, top: 520, bottom: -520, near: 50, far: 2400 });
  sun.shadow.bias = -0.0008;
  const fill = new THREE.PointLight(0xffe2b0, 0, 300, 1.4);
  const head = new THREE.SpotLight(0xfff4cc, 0, 560, 0.5, 0.6, 1.1);
  scene.add(hemi, sun, sun.target, fill, head, head.target);

  // ------------------------------------------------------------ helpers
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 12);
  const SPH = new THREE.SphereGeometry(1, 10, 7), BULB = new THREE.IcosahedronGeometry(1, 0);
  const CONE = new THREE.ConeGeometry(1, 1, 14);
  const PYR = new THREE.ConeGeometry(1, 1, 4); PYR.rotateY(Math.PI / 4);
  const WHEEL = new THREE.CylinderGeometry(1, 1, 1, 14); WHEEL.rotateX(Math.PI / 2);
  const TORUS = new THREE.TorusGeometry(1, 0.08, 8, 40); TORUS.rotateX(Math.PI / 2);
  const PLANE = new THREE.PlaneGeometry(1, 1);
  const GPLANE = new THREE.PlaneGeometry(1, 1); GPLANE.rotateX(-Math.PI / 2);
  const mats = new Map();
  const lam = c => { let m = mats.get('l' + c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); mats.set('l' + c, m); } return m; };
  const bas = c => { let m = mats.get('b' + c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c }); mats.set('b' + c, m); } return m; };
  function mk(geo, m, sx, sy, sz, x, y, z, parent, shadow) {
    const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z);
    if (shadow) o.castShadow = true; if (parent) parent.add(o); return o;
  }
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  const rep = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), Pv = new THREE.Vector3();
  function inst(geo, m, list, fn, shadow) {
    const im = new THREE.InstancedMesh(geo, m, Math.max(1, list.length));
    list.forEach((it, i) => { const r = fn(it, i); E.set(r.rx || 0, r.ry || 0, r.rz || 0); Q.setFromEuler(E); Pv.set(r.x, r.y, r.z); S.set(r.sx, r.sy, r.sz); M4.compose(Pv, Q, S); im.setMatrixAt(i, M4); if (r.c) im.setColorAt(i, new THREE.Color(r.c)); });
    im.count = list.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    if (shadow) im.castShadow = true;
    scene.add(im); return im;
  }

  // ------------------------------------------------------------ ground (baked 2D tiles as textures)
  const chunks = new Map();
  function updateChunks(fx, fz) {
    const R = 2000, n = Math.ceil(MW / CH), m = Math.ceil(MH / CH);
    for (let cy = 0; cy < m; cy++) for (let cx = 0; cx < n; cx++) {
      const key = cx + ',' + cy, d = Math.hypot((cx + 0.5) * CHPX - fx, (cy + 0.5) * CHPX - fz);
      const have = chunks.get(key);
      if (d < R && !have) {
        const tex = new THREE.CanvasTexture(getChunk(cx, cy)); tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        const mesh = new THREE.Mesh(GPLANE, new THREE.MeshLambertMaterial({ map: tex }));
        mesh.scale.set(CHPX, 1, CHPX); mesh.position.set((cx + 0.5) * CHPX, 0, (cy + 0.5) * CHPX); mesh.receiveShadow = true;
        scene.add(mesh); chunks.set(key, mesh);
      } else if (have && d > R + 700) { scene.remove(have); have.material.map.dispose(); have.material.dispose(); chunks.delete(key); }
    }
  }
  function resetChunks() { for (const [k, m] of chunks) { scene.remove(m); m.material.map.dispose(); m.material.dispose(); } chunks.clear(); }
  const sea = new THREE.Mesh(GPLANE, new THREE.MeshPhongMaterial({ color: 0x17607a, shininess: 90, specular: 0x335566 }));
  sea.scale.set(40000, 1, 40000); sea.position.set(MW * T / 2, -0.6, MH * T / 2); sea.receiveShadow = true; scene.add(sea);

  // ------------------------------------------------------------ facades
  const FAC = {};
  function makeFacades() {
    FAC.tower = { map: rep(canvasTex(128, 128, (g) => { g.fillStyle = '#e8f0f6'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = '#8ea6bb'; g.fillRect(i * 32 + 3, j * 32 + 4, 26, 24); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(i * 32 + 3, j * 32 + 4, 8, 24); } })),
      emis: rep(canvasTex(128, 128, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (Math.random() < 0.55) { g.fillStyle = Math.random() < 0.7 ? '#cfe8ff' : '#ffe6a8'; g.fillRect(i * 32 + 3, j * 32 + 4, 26, 24); } })), unit: 60 };
    FAC.wall = { map: rep(canvasTex(256, 256, (g) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = '#d7cfc0'; g.fillRect(i * 64 + 14, j * 64 + 12, 36, 40); g.fillStyle = '#3a4250'; g.fillRect(i * 64 + 17, j * 64 + 15, 30, 34); g.fillStyle = '#c9c1b2'; g.fillRect(i * 64 + 31, j * 64 + 15, 2, 34); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(i * 64, j * 64 + 60, 64, 4); } })),
      emis: rep(canvasTex(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (Math.random() < 0.4) { g.fillStyle = Math.random() < 0.8 ? '#ffcf73' : '#b4f0ff'; g.fillRect(i * 64 + 17, j * 64 + 15, 30, 34); } })), unit: 96 };
    FAC.corr = { map: rep(canvasTex(64, 64, (g) => { g.fillStyle = '#eeeeee'; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 64; i += 8) { g.fillStyle = '#b5b5b5'; g.fillRect(i, 0, 3, 64); } })), emis: null, unit: 40 };
  }
  const facadeMats = [];
  function bHeight(b) {
    switch (b.kind) {
      case 'tower': return 90 + b.ht * 52;
      case 'shop': return 30 + b.ht * 20;
      case 'apt': return 32 + b.ht * 26;
      case 'house': return 26 + b.ht * 12;
      case 'warehouse': return 50;
      case 'container': return b.sv > 0.6 ? 48 : 24;
    }
    return 40;
  }
  function faceOf(b) {
    const cx = b.x + Math.floor(b.w / 2), cy = b.y + Math.floor(b.h / 2);
    const c = [['s', cx, b.y + b.h, 0, 1], ['n', cx, b.y - 1, 0, -1], ['e', b.x + b.w, cy, 1, 0], ['w', b.x - 1, cy, -1, 0]];
    let best = c[0], bs = -1;
    for (const f of c) {
      const t = tget(f[1], f[2]); let s = (t === WALK || t === PROM || t === YARD) ? 1 : 0;
      if (ROADLIKE(tget(f[1] + f[3], f[2] + f[4])) || ROADLIKE(tget(f[1] + 2 * f[3], f[2] + 2 * f[4]))) s += 2;
      if (f[0] === 's') s += 0.5;
      if (s > bs) { bs = s; best = f; }
    }
    return best[0];
  }
  // place something on a building face: returns {x, z, ry, len}
  function facePos(b, face, out) {
    const x0 = b.x * T, z0 = b.y * T, w = b.w * T, d = b.h * T;
    if (face === 's') return { x: x0 + w / 2, z: z0 + d + out, ry: 0, len: w };
    if (face === 'n') return { x: x0 + w / 2, z: z0 - out, ry: Math.PI, len: w };
    if (face === 'e') return { x: x0 + w + out, z: z0 + d / 2, ry: Math.PI / 2, len: d };
    return { x: x0 - out, z: z0 + d / 2, ry: -Math.PI / 2, len: d };
  }
  const signs = [];
  function drawSignCanvas(item) {
    const g = item.c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, item.c.width, item.c.height);
    g.scale(2, 2); drawSign(g, item.s, 90, 48, 170); item.tex.needsUpdate = true;
  }
  function addSign(b, h) {
    const face = faceOf(b), sw = Math.min((face === 's' || face === 'n' ? b.w : b.h) * T - 8, b.special ? 150 : 112);
    if (sw < 40) return;
    const sh = sw * 50 / 180;
    const c = document.createElement('canvas'); c.width = 360; c.height = 100;
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
    const item = { c, tex, s: b.sign }; drawSignCanvas(item); signs.push(item);
    const p = facePos(b, face, 0.8);
    const y = b.kind === 'tower' ? 44 : Math.min(h - sh / 2 - 3, 34);
    const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    m.scale.set(sw, sh, 1); m.position.set(p.x, y, p.z); m.rotation.y = p.ry; scene.add(m);
    if (b.kind === 'shop' && b.sv > 0.35) { // striped awning over the shop front
      const ap = facePos(b, face, 6), aw = new THREE.Mesh(BOX, lam(['#e63946', '#2a9d8f', '#ffb703', '#3a86ff', '#f4a261'][Math.floor(b.sv * 50) % 5]));
      aw.scale.set(Math.min(p.len - 6, sw + 20), 1.5, 12); aw.position.set(ap.x, y - sh / 2 - 6, ap.z); aw.rotation.set(0, p.ry, 0); aw.rotateX(0.35); aw.castShadow = true; scene.add(aw);
    }
  }
  function buildBuildings() {
    for (const b of blds) {
      const h = bHeight(b), w = b.w * T, d = b.h * T; b.h3 = h;
      const kind = b.kind === 'tower' ? 'tower' : (b.kind === 'warehouse' || b.kind === 'container') ? 'corr' : 'wall';
      const base = FAC[kind];
      const face = len => {
        const t = base.map.clone(); t.needsUpdate = true; t.repeat.set(len / base.unit, h / base.unit);
        let e = null;
        if (base.emis) { e = base.emis.clone(); e.needsUpdate = true; e.repeat.copy(t.repeat); e.offset.set(b.sv, (b.sv * 7) % 1); t.offset.copy(e.offset); }
        const m = new THREE.MeshLambertMaterial({ color: b.color, map: t, emissive: e ? 0xffffff : 0x000000, emissiveMap: e, emissiveIntensity: 0 });
        if (e) facadeMats.push(m); return m;
      };
      const mx = face(d), mz = face(w), roof = lam(shade(b.color, b.kind === 'tower' ? -0.3 : -0.12));
      const mesh = new THREE.Mesh(BOX, [mx, mx, roof, roof, mz, mz]);
      mesh.scale.set(w, h, d); mesh.position.set(b.x * T + w / 2, h / 2, b.y * T + d / 2); mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
      const cx = b.x * T + w / 2, cz = b.y * T + d / 2;
      if (b.kind === 'house' && b.sv > 0.5) mk(PYR, lam('#b5523b'), w * 0.72, 16, d * 0.72, cx, h + 8, cz, scene, true);
      else if (b.kind === 'shop' || b.kind === 'apt' || b.kind === 'house') {
        mk(BOX, lam(shade(b.color, -0.25)), w, 4, 2, cx, h + 2, b.y * T + 1, scene); mk(BOX, lam(shade(b.color, -0.25)), w, 4, 2, cx, h + 2, b.y * T + d - 1, scene);
        if (b.sv > 0.3) mk(CYL, lam('#1e1e1e'), 6, 10, 6, b.x * T + 10 + b.sv * (w - 20), h + 5, b.y * T + 10 + ((b.sv * 7) % 1) * (d - 20), scene, true);
        if (b.sv > 0.55 && w > 60) mk(BOX, lam('#e5e5e5'), 10, 7, 8, b.x * T + w - 16, h + 3.5, b.y * T + d - 16, scene);
      } else if (b.kind === 'tower') {
        mk(BOX, lam('#c9ced4'), Math.min(70, w * 0.4), 14, Math.min(50, d * 0.4), cx - w * 0.15, h + 7, cz - d * 0.15, scene, true);
        if (b.sv > 0.6 && w > 120 && d > 120) { mk(CYL, lam('#2b2d42'), 30, 1.5, 30, cx + w * 0.2, h + 0.8, cz + d * 0.2, scene); mk(TORUS, bas('#f2c14e'), 22, 22, 22, cx + w * 0.2, h + 1.7, cz + d * 0.2, scene); }
      }
      if (b.special === 'hospital') { mk(BOX, bas('#d00000'), 36, 2, 10, cx, h + 1, cz, scene); mk(BOX, bas('#d00000'), 10, 2, 36, cx, h + 1, cz, scene); }
      if (b.special && b.special.startsWith('safe_')) { const c = CHAR_DEFS.find(c => 'safe_' + c.id === b.special); mk(CYL, bas(c.color), 3, 30, 3, cx, h + 15, cz, scene); mk(BOX, bas(c.color), 20, 12, 1, cx + 10, h + 24, cz, scene); }
      if (b.sign) addSign(b, h);
    }
  }

  // ------------------------------------------------------------ static decor
  let lampBulbs, lampGlows, festIM, festStr, festList = [], sigMats = {}, cctvLed;
  const glowTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,215,140,1)'); gr.addColorStop(1, 'rgba(255,215,140,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
  function buildDecor() {
    // trees and palms
    const tr = trees.filter(t => !t.palm), palms = trees.filter(t => t.palm);
    inst(CYL, lam('#6b4a2f'), tr, t => ({ x: t.x, y: 9, z: t.y, sx: 2.6, sy: 18, sz: 2.6 }), true);
    inst(SPH, new THREE.MeshLambertMaterial({ color: 0xffffff }), tr, t => ({ x: t.x, y: 16 + t.r * 1.1, z: t.y, sx: t.r * 1.5, sy: t.r * 1.3, sz: t.r * 1.5, c: t.c < 0.33 ? '#3a7d44' : t.c < 0.66 ? '#4f8f3a' : '#2f6f4f' }), true);
    inst(CYL, lam('#8a6a43'), palms, t => ({ x: t.x + 4, y: 24, z: t.y, sx: 1.8, sy: 48, sz: 1.8, rz: -0.15 }), true);
    const leaves = []; palms.forEach(t => { for (let i = 0; i < 7; i++) leaves.push({ t, a: i / 7 * Math.PI * 2 + t.x }); });
    inst(BOX, lam('#2d6a4f'), leaves, l => ({ x: l.t.x + 7 + Math.cos(l.a) * 11, y: 46, z: l.t.y + Math.sin(l.a) * 11, sx: 24, sy: 1, sz: 6, ry: -l.a, rz: -0.35 }), true);
    // lamps
    inst(CYL, lam('#4a4a4a'), lamps, l => ({ x: l.x, y: 22, z: l.y, sx: 1.2, sy: 44, sz: 1.2 }));
    lampBulbs = inst(SPH, new THREE.MeshBasicMaterial({ color: 0xbbbbbb }), lamps, l => ({ x: l.x, y: 44, z: l.y, sx: 3, sy: 2.2, sz: 3 }));
    lampGlows = inst(GPLANE, glowMat, lamps, l => ({ x: l.x, y: 0.7, z: l.y, sx: 170, sy: 1, sz: 170 }));
    // benches
    inst(BOX, lam('#7a4b2a'), benches, b => ({ x: b.x, y: 4, z: b.y, sx: 28, sy: 2, sz: 8 }));
    // festival lights strung across bazaar lanes
    const pts = [], lines = [];
    for (const f of festLines) {
      const n = Math.max(5, Math.round(Math.hypot(f.x2 - f.x1, f.y2 - f.y1) / 6));
      for (let i = 0; i <= n; i++) {
        const u = i / n, x = f.x1 + (f.x2 - f.x1) * u, z = f.y1 + (f.y2 - f.y1) * u, y = 50 - Math.sin(u * Math.PI) * 6;
        pts.push({ x, y, z, f, i });
        if (i) { const p0 = pts[pts.length - 2]; lines.push(p0.x, p0.y, p0.z, x, y, z); }
      }
    }
    festList = pts;
    festIM = inst(BULB, new THREE.MeshBasicMaterial({ color: 0xffffff }), pts, p => ({ x: p.x, y: p.y, z: p.z, sx: 1.4, sy: 1.4, sz: 1.4, c: '#ffffff' }));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    festStr = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x333333 })); scene.add(festStr);
    // flyover crash barriers + seawall
    const bars = [];
    for (const l of LINES) {
      if (l.type !== FLY) continue;
      for (const side of [-1, l.w]) {
        let run = null;
        const flush = () => { if (run) { bars.push(run); run = null; } };
        for (let i = l.a0; i <= l.a1; i++) {
          const tx = l.v ? l.c + side : i, ty = l.v ? i : l.c + side;
          if (!ROADLIKE(tget(tx, ty))) { if (!run) run = { l, side, a: i, b: i }; else run.b = i; } else flush();
        }
        flush();
      }
    }
    inst(BOX, lam('#bdb7aa'), bars, r => { const len = (r.b - r.a + 1) * T, mid = (r.a + r.b + 1) / 2 * T, off = (r.side < 0 ? r.l.c : r.l.c + r.l.w) * T + (r.side < 0 ? 2 : -2); return r.l.v ? { x: off, y: 4, z: mid, sx: 4, sy: 8, sz: len } : { x: mid, y: 4, z: off, sx: len, sy: 8, sz: 4 }; }, true);
    mk(BOX, lam('#9c8f7a'), 183 * T, 7, 4, (13 + 183 / 2) * T, 3.5, 124 * T - 2, scene, true);
    // traffic signals: four poles per junction, lamps share four materials
    const heads = [];
    for (const n of nodes) if (n.light) for (const [dx, dy, vert] of [[-58, -58, true], [58, 58, true], [58, -58, false], [-58, 58, false]]) heads.push({ x: n.x + dx, z: n.y + dy, vert });
    inst(CYL, lam('#2b2b2b'), heads, h => ({ x: h.x, y: 15, z: h.z, sx: 1, sy: 30, sz: 1 }));
    inst(BOX, lam('#1a1a1a'), heads, h => ({ x: h.x, y: 32, z: h.z, sx: 4.5, sy: 12, sz: 4.5 }));
    for (const k of ['rv', 'gv', 'rh', 'gh']) sigMats[k] = new THREE.MeshBasicMaterial({ color: 0x330000 });
    for (const [k, vert, y] of [['rv', true, 35], ['gv', true, 29], ['rh', false, 35], ['gh', false, 29]]) inst(SPH, sigMats[k], heads.filter(h => h.vert === vert), h => ({ x: h.x, y, z: h.z, sx: 2.6, sy: 2.6, sz: 2.6 }));
    // CCTV
    inst(CYL, lam('#555'), cctvs, c => ({ x: c.x, y: 18, z: c.y, sx: 1, sy: 36, sz: 1 }));
    inst(BOX, lam('#e0e0e0'), cctvs, c => ({ x: c.x + 3, y: 36, z: c.y, sx: 8, sy: 4, sz: 4, ry: c.x }));
    cctvLed = new THREE.MeshBasicMaterial({ color: 0xff3030 });
    inst(SPH, cctvLed, cctvs, c => ({ x: c.x, y: 39, z: c.y, sx: 1.2, sy: 1.2, sz: 1.2 }));
    // chai stalls with floating trilingual labels
    for (const c of chaiSpots) {
      const g = new THREE.Group(); g.position.set(c.x, 0, c.y); g.rotation.y = c.x % 6;
      mk(BOX, lam('#6b4226'), 26, 10, 14, 0, 9, 0, g, true);
      mk(BOX, lam('#8b5a2b'), 26, 1, 14, 0, 14.5, 0, g);
      for (const [px, pz] of [[-12, -6], [12, -6], [-12, 6], [12, 6]]) mk(CYL, lam('#ddd'), 0.6, 14, 0.6, px, 21, pz, g);
      const canopy = new THREE.Mesh(BOX, [lam('#fff'), lam('#fff'), new THREE.MeshLambertMaterial({ map: stripeTex(c.d === 'sea' ? '#3a86ff' : '#e63946') }), lam('#fff'), lam(c.d === 'sea' ? '#3a86ff' : '#e63946'), lam(c.d === 'sea' ? '#3a86ff' : '#e63946')]);
      canopy.scale.set(32, 1.5, 20); canopy.position.y = 28; canopy.castShadow = true; g.add(canopy);
      mk(CYL, lam('#adb5bd'), 3.5, 6, 3.5, 5, 18, 0, g);
      for (let i = 0; i < 4; i++) mk(CYL, lam('#f1faee'), 1, 2.5, 1, -8 + i * 3, 16, 4, g);
      scene.add(g);
      const lt = canvasTex(256, 64, (x) => { x.fillStyle = 'rgba(30,20,10,.8)'; rrect(x, 2, 2, 252, 60, 12); x.fill(); x.fillStyle = '#ffe8a3'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 22px ${FONT}`; x.fillText(c.name.en + ' · ' + c.name.hi, 128, 22, 240); x.font = `600 18px ${FONT}`; x.fillText(c.name.kn + ' · ₹10', 128, 46, 240); });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lt, depthWrite: false })); sp.scale.set(44, 11, 1); sp.position.set(c.x, 40, c.y); scene.add(sp);
      c.sprite = { sp, c };
    }
    // fishing boats at the piers
    boats.length = 0;
    const bc = ['#1d3557', '#e63946', '#2a9d8f', '#ffb703', '#6a4c93', '#f77f00'];
    for (const py of [9, 27, 45, 64, 84, 104]) {
      const g = new THREE.Group(); g.position.set(6 * T, 0, (py - 1.4) * T);
      mk(BOX, lam(bc[py % 6]), 130, 10, 26, 0, 4, 0, g, true);
      mk(CONE, lam(bc[py % 6]), 13, 26, 13, 70, 4, 0, g).rotation.z = -Math.PI / 2;
      mk(BOX, lam('#f1e3c6'), 40, 14, 18, -10, 15, 0, g, true);
      mk(BOX, lam(bc[(py + 2) % 6]), 132, 2, 27, 0, 9, 0, g);
      mk(CYL, lam('#6b4226'), 1, 46, 1, 30, 30, 0, g);
      ['#e63946', '#ffb703', '#2a9d8f', '#f1faee'].forEach((f, i) => mk(BOX, lam(f), 8, 4, 0.5, 35, 50 - i * 5, 0, g));
      scene.add(g); boats.push({ g, py });
    }
  }
  const boats = [];
  function stripeTex(col) { return rep(canvasTex(64, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f8f3e3' : col; g.fillRect(i * 8, 0, 8, 64); } })); }

  // ------------------------------------------------------------ people, vehicles, dogs
  function buildPerson(lk, scale) {
    const g = new THREE.Group(), wide = lk.wide || 1;
    const legM = lam(lk.legs), bodyM = lam(lk.body), skinM = lam(lk.skin), hairM = lam(lk.hair);
    const pivot = (x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); g.add(p); return p; };
    const legL = pivot(0, 8.5, -1.6 * wide), legR = pivot(0, 8.5, 1.6 * wide);
    mk(BOX, legM, 2.6, 8.5, 2.4, 0, -4.2, 0, legL); mk(BOX, legM, 2.6, 8.5, 2.4, 0, -4.2, 0, legR);
    mk(BOX, lam('#222'), 3.6, 1.2, 2.6, 0.6, -8.2, 0, legL); mk(BOX, lam('#222'), 3.6, 1.2, 2.6, 0.6, -8.2, 0, legR);
    if (lk.saree) { mk(CYL, bodyM, 3.6, 9, 3.6, 0, 5, 0, g).scale.set(3.4, 9.5, 3.8); mk(BOX, lam(lk.pallu), 4.8, 1.2, 7.4, 0.2, 13.5, 0, g).rotation.x = 0.6; }
    mk(BOX, bodyM, 4.2, 7.5, 6.4 * wide, 0, 12.5, 0, g, true);
    if (lk.kurta) mk(BOX, lam(lk.kurta), 4.6, 8, 6.8 * wide, 0, 8, 0, g);
    if (lk.accent) mk(BOX, lam(lk.accent), 0.4, 5, 2, 2.2, 13, 0, g);
    if (lk.vest) mk(BOX, lam(lk.vest), 4.4, 6, 5.6, 0, 12.8, 0, g);
    if (lk.tie) mk(BOX, lam(lk.tie), 0.4, 5, 1, 2.2, 12.5, 0, g);
    const armL = pivot(0, 15.6, -(3.2 * wide + 1.2)), armR = pivot(0, 15.6, 3.2 * wide + 1.2);
    for (const a of [armL, armR]) { mk(BOX, lam(lk.arms || lk.body), 2, 6.5, 2, 0, -3.2, 0, a); mk(SPH, skinM, 1.2, 1.2, 1.2, 0, -7, 0, a); }
    if (lk.bat) mk(BOX, lam('#e9c46a'), 1.2, 1.2, 12, 0, -7, 6, armR);
    mk(BOX, skinM, 1.6, 1.6, 1.6, 0, 16.8, 0, g);
    mk(SPH, skinM, 2.7, 2.9, 2.6, 0.2, 19.4, 0, g);
    if (lk.hood) mk(SPH, bodyM, 3.1, 3.2, 3.0, -0.8, 19.6, 0, g);
    mk(SPH, hairM, 2.85, lk.short ? 1.9 : 2.4, 2.75, -0.4, 20.6, 0, g);
    if (!lk.short) mk(BOX, hairM, 2, 4, 5, -1.8, 19, 0, g);
    if (lk.bun) mk(SPH, hairM, 1.3, 1.3, 1.3, -2.8, 20, 0, g);
    if (lk.beard) mk(BOX, hairM, 1.6, 2.4, 4.4, 1.8, 18, 0, g);
    if (lk.slick) mk(BOX, lam('#3a2a1e'), 3.6, 0.4, 3, -0.2, 22.2, 0, g);
    if (lk.glasses) { mk(BOX, lam('#111'), 0.4, 1.2, 1.4, 2.8, 19.8, -1.1, g); mk(BOX, lam('#111'), 0.4, 1.2, 1.4, 2.8, 19.8, 1.1, g); }
    if (lk.aviators) mk(BOX, lam('#0a0a0a'), 0.5, 1.4, 4.4, 2.7, 19.8, 0, g);
    if (lk.cap) { mk(CYL, lam(lk.cap), 2.9, 1.6, 2.9, 0, 22, 0, g); mk(BOX, lam(lk.cap), 3, 0.5, 4.2, 2.8, 21.4, 0, g); if (lk.capBadge) mk(BOX, bas('#e9c46a'), 0.3, 1, 1, 2.95, 22, 0, g); }
    if (lk.scarf) { mk(BOX, lam(lk.scarf), 4.6, 1.6, 6.6 * wide, 0, 16.4, 0, g); g.userData.tail = mk(BOX, lam(lk.scarf), 7, 1.2, 1.6, -5, 15.8, 1.8, g); }
    if (lk.backpack) { mk(BOX, lam(lk.backpack), 2.6, 6, 5.4, -3.4, 13, 0, g, true); if (lk.antenna) for (const z of [-1.8, 1.8]) { mk(CYL, lam('#ccc'), 0.25, 10, 0.25, -4, 20, z, g); mk(SPH, bas('#ff3b30'), 0.6, 0.6, 0.6, -4, 25, z, g); } }
    if (lk.bags) { mk(BOX, lam(lk.bags), 3, 4, 1.2, 0.5, 6, -5.2, g); mk(BOX, lam(shade(lk.bags, 0.3)), 3, 4, 1.2, 0.5, 6, 5.2, g); }
    if (lk.basket) { mk(CYL, lam('#b08850'), 3.6, 2, 3.6, 0, 23.4, 0, g); mk(SPH, lam(lk.basket), 2.6, 1.2, 2.6, 0, 24.6, 0, g); }
    const umb = new THREE.Group(); umb.position.y = 27; mk(CONE, lam('#111'), 10, 3, 10, 0, 0, 0, umb); mk(CYL, lam('#333'), 0.3, 8, 0.3, 0, -4, 0, umb); umb.visible = false; g.add(umb);
    const phone = mk(BOX, lam('#111'), 0.6, 2, 1.2, 1.8, 19.5, 2.4, g); phone.visible = false;
    const cup = mk(CYL, lam('#f1faee'), 0.8, 1.4, 0.8, 2.5, 9, 4.8, g); cup.visible = false;
    g.scale.setScalar(scale || 1);
    return { g, legL, legR, armL, armR, umb, phone, cup };
  }
  function posePerson(e, x, z, a, walk, punch, down, t, opt) {
    e.g.position.set(x, down ? 3 : (opt && opt.h) || 0, z);
    e.g.rotation.set(0, -a, down ? Math.PI / 2 : 0);
    if (opt && opt.seated) { e.legL.rotation.z = e.legR.rotation.z = 1.35; e.armL.rotation.z = e.armR.rotation.z = 1.1; return; }
    const s = Math.sin(walk || 0) * 0.65;
    e.legL.rotation.z = s; e.legR.rotation.z = -s; e.armL.rotation.z = -s * 0.8;
    e.armR.rotation.z = punch > 0 ? Math.sin((1 - punch / 0.25) * Math.PI) * 1.65 : s * 0.8;
    if (e.g.userData.tail) e.g.userData.tail.rotation.y = Math.sin(t * 9) * 0.35;
  }
  function buildVehicle(v) {
    const s = VTYPES[v.type], L = s.len, Wd = s.wid, g = new THREE.Group(), k = s.kind;
    const body = lam(v.color), glass = lam('#25384d'), tyre = lam('#151515');
    const e = { g, tail: [], bar: [], body: [], type: v.type };
    const part = (geo, m, sx, sy, sz, x, y, z, isBody) => { const o = mk(geo, m, sx, sy, sz, x, y, z, g, true); if (isBody) e.body.push(o); return o; };
    if (k === 'auto') {
      for (const [x, z] of [[L / 2 - 4, 0], [-L / 2 + 6, -Wd / 2 + 1], [-L / 2 + 6, Wd / 2 - 1]]) part(WHEEL, tyre, 3.2, 3.2, 2, x, 3.2, z);
      part(BOX, lam('#1b1b1b'), L * 0.9, 6, Wd - 2, -1, 7, 0, true);
      part(BOX, lam('#1b1b1b'), L * 0.3, 8, 8, L * 0.32, 8, 0, true);
      part(BOX, lam(v.color2 || '#f2c14e'), L * 0.72, 11, Wd, -L * 0.1, 16, 0, true);
      part(BOX, lam(v.color2 || '#f2c14e'), L * 0.74, 1.5, Wd + 1, -L * 0.1, 22, 0, true);
      part(BOX, glass, 1, 7, Wd - 4, L * 0.27, 15, 0);
      e.head = part(BOX, bas('#fff8c4'), 1, 2, 2.5, L / 2, 8, 0);
    } else if (k === 'bike') {
      part(WHEEL, tyre, 4, 4, 1.6, L / 2 - 4, 4, 0); part(WHEEL, tyre, 4, 4, 1.6, -L / 2 + 4, 4, 0);
      part(BOX, body, L - 8, 5, 4, 0, 8, 0, true);
      if (v.type === 'scooter') part(BOX, body, 4, 9, 6, L / 2 - 7, 9, 0, true); else part(BOX, body, 7, 4, 5, L / 2 - 6, 11, 0, true);
      part(BOX, lam('#222'), 8, 2, 4.2, -3, 11, 0);
      part(BOX, lam('#bbb'), 1, 1, 12, L / 2 - 6, 14, 0);
      e.head = part(BOX, bas('#fff8c4'), 1, 2, 2, L / 2 - 2, 10, 0);
    } else {
      const wr = k === 'bus' || k === 'truck' ? 5.5 : 4.2;
      for (const sx of [1, -1]) for (const sz of [1, -1]) part(WHEEL, tyre, wr, wr, 3, sx * (L / 2 - 9), wr, sz * (Wd / 2 - 1));
      if (k === 'bus') {
        part(BOX, body, L, 18, Wd, 0, 14, 0, true);
        part(BOX, lam(v.color2 || '#f1e3c6'), L + 0.2, 6, Wd + 0.2, 0, 18, 0);
        part(BOX, glass, L - 8, 4, Wd + 0.4, -2, 18, 0);
        part(BOX, glass, 1, 8, Wd - 4, L / 2, 17, 0);
        part(BOX, lam('#ccc'), 16, 3, 10, -10, 24.5, 0);
      } else if (k === 'truck') {
        part(BOX, body, 18, 16, Wd, L / 2 - 9, 13, 0, true);
        part(BOX, glass, 1, 6, Wd - 4, L / 2, 16, 0);
        const cols = ['#e63946', '#ffb703', '#2a9d8f', '#8338ec', '#fb5607'];
        part(BOX, lam(cols[Math.floor(Math.random() * 5)]), L - 20, 20, Wd, -10, 15, 0);
        for (let i = 0; i < 4; i++) part(BOX, lam(cols[i]), L - 21, 2, Wd + 0.4, -10, 8 + i * 4, 0);
      } else {
        const H = k === 'sports' ? 5 : k === 'suv' || k === 'jeep' ? 9 : k === 'van' ? 18 : 7;
        const cabH = k === 'sports' ? 5 : k === 'van' ? 0 : 7;
        part(BOX, body, L, H, Wd, 0, wr + H / 2, 0, true);
        if (k === 'van') { part(BOX, glass, 1, 7, Wd - 4, L / 2, wr + H - 5, 0); part(BOX, glass, 6, 6, Wd + 0.3, L / 2 - 6, wr + H - 5, 0); }
        else {
          const cl = k === 'sports' ? L * 0.42 : L * 0.5;
          part(BOX, glass, cl, cabH, Wd - 2.5, -L * 0.06, wr + H + cabH / 2, 0);
          part(BOX, body, cl - 4, 1.2, Wd - 3, -L * 0.08, wr + H + cabH + 0.6, 0, true);
          if (k === 'sports') part(BOX, lam(v.color2 || '#fff'), L + 0.2, 0.6, 3, 0, wr + H + 0.2, 0);
          if (k === 'suv' || k === 'jeep') { part(BOX, lam('#333'), cl - 4, 1, 1, -L * 0.08, wr + H + cabH + 1.6, -Wd / 2 + 3); part(BOX, lam('#333'), cl - 4, 1, 1, -L * 0.08, wr + H + cabH + 1.6, Wd / 2 - 3); }
          if (v.type === 'police') {
            part(BOX, lam('#1d4e89'), L + 0.3, 2, Wd + 0.3, 0, wr + H / 2, 0);
            e.bar = [part(BOX, bas('#ff2d2d'), 4, 2, Wd / 2 - 2, -L * 0.08, wr + H + cabH + 2.2, -Wd / 4), part(BOX, bas('#2d7dff'), 4, 2, Wd / 2 - 2, -L * 0.08, wr + H + cabH + 2.2, Wd / 4)];
          }
        }
      }
      e.head = part(BOX, bas('#fff8c4'), 1, 2, 3.5, L / 2 + 0.1, wr + 4, -Wd / 2 + 3.5); part(BOX, bas('#fff8c4'), 1, 2, 3.5, L / 2 + 0.1, wr + 4, Wd / 2 - 3.5);
      e.tail = [part(BOX, new THREE.MeshBasicMaterial({ color: 0x7a1010 }), 1, 2, 3.5, -L / 2 - 0.1, wr + 4, -Wd / 2 + 3.5)];
      e.tail.push(part(BOX, e.tail[0].material, 1, 2, 3.5, -L / 2 - 0.1, wr + 4, Wd / 2 - 3.5));
    }
    return e;
  }
  function buildDog(d) {
    const g = new THREE.Group(), m = lam(d.col), dm = lam(shade(d.col, -0.25));
    mk(BOX, m, 11, 5, 5, 0, 7, 0, g, true); mk(BOX, m, 5, 5, 4.4, 7, 9.5, 0, g); mk(BOX, dm, 3, 2, 2.4, 10, 8.5, 0, g);
    mk(BOX, dm, 1.4, 2, 1, 6.5, 12.5, -1.8, g); mk(BOX, dm, 1.4, 2, 1, 6.5, 12.5, 1.8, g);
    if (d.spot) mk(BOX, dm, 4, 0.6, 3, -1, 9.6, 0, g);
    const legs = []; for (const [x, z] of [[4, -1.8], [4, 1.8], [-4, -1.8], [-4, 1.8]]) { const p = new THREE.Group(); p.position.set(x, 5, z); mk(BOX, dm, 1.4, 5, 1.4, 0, -2.5, 0, p); g.add(p); legs.push(p); }
    const tail = new THREE.Group(); tail.position.set(-5.5, 9, 0); mk(BOX, m, 5, 1.2, 1.2, -2.5, 1, 0, tail); g.add(tail);
    return { g, legs, tail };
  }

  // ------------------------------------------------------------ dynamic markers
  const beacons = new Map();
  function beacon(col) {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 120, 24, 1, true), m); cyl.position.y = 60; g.add(cyl);
    mk(TORUS, bas(col), 22, 22, 22, 0, 1.5, 0, g);
    scene.add(g); return g;
  }
  function letterSprite(txt, col) {
    const t = canvasTex(64, 64, (g) => { g.fillStyle = col; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `800 36px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 32, 34); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(16, 16, 1); return s;
  }
  const chevron = mk(CONE, bas('#ffd60a'), 7, 14, 7, 0, 0, 0, scene); chevron.rotation.z = Math.PI;
  const ring = mk(TORUS, bas('#ffd60a'), 60, 60, 60, 0, 2, 0, scene);
  const taxiRing = mk(TORUS, bas('#06d6a0'), 30, 30, 30, 0, 2, 0, scene);
  const doorRing = mk(TORUS, bas('#ffffff'), 12, 12, 12, 0, 1.5, 0, scene);
  const dealRing = mk(TORUS, bas('#2a9d8f'), 12, 12, 12, 0, 1.5, 0, scene);
  const jboxes = [0, 1, 2].map(() => { const g = new THREE.Group(); mk(BOX, lam('#495057'), 8, 16, 6, 0, 8, 0, g, true); g.userData.led = mk(BOX, bas('#06d6a0'), 1, 2, 2, 4.2, 12, 0, g); scene.add(g); return g; });
  const balls = new Map(), stumps = new Map();

  // ------------------------------------------------------------ weather & particles
  const RN = lowEnd ? 700 : 1600;
  const rainPos = new Float32Array(RN * 6);
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xbfd4ea, transparent: true, opacity: 0 });
  const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; scene.add(rain);
  const rainSeed = Array.from({ length: RN }, () => [Math.random() * 900 - 450, Math.random() * 500, Math.random() * 900 - 450]);
  const PN = 700, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 7, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })); pts.frustumCulled = false; scene.add(pts);
  const PCOL = { smoke: [0.35, 0.35, 0.35], steam: [0.95, 0.95, 0.95], fire: [1, 0.55, 0.1], tyre: [0.1, 0.1, 0.1], spark: [0.5, 0.95, 1], hit: [1, 0.3, 0.3] };

  // ------------------------------------------------------------ camera
  const cam = { yaw: 0, pitch: 0.32, x: 0, z: 0, ready: false };
  function placeCamera(rdt) {
    if (!G.started) {
      const t = attractT * 0.05;
      const fx = G.cam.x, fz = G.cam.y - 220;
      camera.position.set(fx + Math.cos(t) * 420, 230, fz + 520 + Math.sin(t) * 60);
      camera.lookAt(fx, 40, fz);
      return;
    }
    const v = P.vehicle;
    const tx = P.x, tz = P.y;
    if (G.switchFx) {
      const s = G.switchFx, u = s.t;
      const hy = 950;
      let x, z, y;
      if (u < 0.45) { const k = u / 0.45; x = s.fx; z = s.fy; y = 60 + (hy - 60) * k * k; }
      else if (u < 1.1) { const k = (u - 0.45) / 0.65, e2 = k * k * (3 - 2 * k); x = s.fx + (tx - s.fx) * e2; z = s.fy + (tz - s.fy) * e2; y = hy; }
      else { const k = Math.min(1, (u - 1.1) / 0.4); x = tx; z = tz; y = hy + (60 - hy) * k * (2 - k); }
      camera.position.set(x - Math.cos(cam.yaw) * 30, y, z - Math.sin(cam.yaw) * 30); camera.lookAt(x, 0, z);
      cam.x = tx; cam.z = tz; return;
    }
    if (v) cam.yaw += angDiff(cam.yaw, v.fwd < -20 ? v.a : v.a) * Math.min(1, rdt * (v.speed > 40 ? 3 : 1.2));
    else if (P.moving) cam.yaw += angDiff(cam.yaw, P.a) * Math.min(1, rdt * 1.1);
    const spd = v ? v.speed : 0;
    let d = v ? 95 + spd * 0.12 + (VTYPES[v.type].len - 40) : 62;
    const hgt = v ? 34 + d * 0.2 : 26;
    const ty = v ? 14 : 16;
    cam.x += (tx - cam.x) * Math.min(1, rdt * 12); cam.z += (tz - cam.z) * Math.min(1, rdt * 12);
    if (!cam.ready) { cam.x = tx; cam.z = tz; cam.yaw = P.a; cam.ready = true; }
    const pitchH = hgt + cam.pitch * 40 - 13;
    // keep the camera out of buildings
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    for (let k = 8; k <= d; k += 6) {
      const px = cam.x - cy * k, pz = cam.z - sy * k;
      const t2 = tileAt(px, pz);
      if (t2 === BLD) { const b = bldAt(px, pz); if (!b || b.h3 > pitchH * (k / d) + 4) { d = Math.max(16, k - 8); break; } }
    }
    // side clearance: if a wall hugs one side of the camera, slide it toward open space
    let bx = cam.x - cy * d, bz = cam.z - sy * d, want = 0;
    const blocked = (x, z) => tileAt(x, z) === BLD;
    for (const sd of [-1, 1]) for (const r of [10, 20]) if (blocked(bx - sy * sd * r, bz + cy * sd * r)) { want -= sd * (r === 10 ? 12 : 6); break; }
    if (blocked(bx, bz)) want *= 1.5;
    cam.side = (cam.side || 0) + (want - (cam.side || 0)) * Math.min(1, rdt * 4);
    bx -= sy * cam.side; bz += cy * cam.side;
    camera.position.set(bx, ty + pitchH * (d / (v ? 95 : 62)) * 0.9 + 6, bz);
    camera.lookAt(cam.x + cy * 24 - sy * cam.side * 0.3, ty, cam.z + sy * 24 + cy * cam.side * 0.3);
  }
  let bldGrid = null;
  function bldAt(x, z) { if (!bldGrid) { bldGrid = new Map(); for (const b of blds) for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) bldGrid.set(j * MW + i, b); } return bldGrid.get(Math.floor(z / T) * MW + Math.floor(x / T)); }

  // ------------------------------------------------------------ per-frame sync
  const pool = new Map(); let stamp = 0;
  function use(key, build, sig) {
    let e = pool.get(key);
    if (e && sig !== undefined && e.sig !== sig) { scene.remove(e.g); pool.delete(key); e = null; }
    if (!e) { e = build(); e.sig = sig; scene.add(e.g); pool.set(key, e); }
    e.s = stamp; return e;
  }
  const cLerp = (a, b, t) => a.clone().lerp(new THREE.Color(b), t);
  let blinkT = 0;
  function frame(rdt) {
    stamp++;
    const t = G.time, dk = darkness(), night = clamp(dk / 0.62, 0, 1), rn = G.rain;
    placeCamera(rdt);
    const fx = G.started ? cam.x : G.cam.x, fz = G.started ? cam.z : G.cam.y;
    updateChunks(fx, fz);
    // sky & light
    const day = new THREE.Color(0x9cc9e0), dusk = new THREE.Color(0xf0a070), nightC = new THREE.Color(0x0b1430);
    let sky = day.clone().lerp(dusk, Math.max(0, 1 - Math.abs(night - 0.45) / 0.3) * 0.7).lerp(nightC, Math.max(0, night - 0.35) / 0.65);
    sky.lerp(new THREE.Color(0x6f7f8c), rn * 0.55 * (1 - night * 0.6));
    if (G.lightning > 0) sky = sky.lerp(new THREE.Color(0xe8f0ff), Math.min(1, G.lightning * 3));
    scene.background.copy(sky); scene.fog.color.copy(sky);
    scene.fog.near = 700 - rn * 350; scene.fog.far = 2100 - rn * 900 - night * 300;
    hemi.intensity = 0.32 + 0.45 * (1 - night) + (G.lightning > 0 ? 0.8 : 0);
    hemi.color.setHex(night > 0.5 ? 0x8fa4d8 : 0xeaf4ff);
    sun.intensity = 0.9 * (1 - night) * (1 - 0.6 * rn);
    sun.color.copy(cLerp(new THREE.Color(0xfff0d0), 0xffa060, Math.max(0, 1 - Math.abs(night - 0.4) / 0.3)));
    sun.position.set(fx + 380, 700, fz + 240); sun.target.position.set(fx, 0, fz);
    for (const m of facadeMats) m.emissiveIntensity = night * 1.1;
    glowMat.opacity = night * 0.75;
    lampBulbs.material.color.setHex(night > 0.3 ? 0xffe3a0 : 0xbbbbbb);
    fill.intensity = night * 0.9; fill.position.set(G.started ? P.x : fx, 40, G.started ? P.y : fz);
    const pv = G.started && P.vehicle;
    head.intensity = pv && night > 0.25 ? 2.2 * night : 0;
    if (pv) { head.position.set(pv.x, 14, pv.y); head.target.position.set(pv.x + Math.cos(pv.a) * 200, 0, pv.y + Math.sin(pv.a) * 200); }
    // signals, cctv, festival blinking
    const ph = Math.floor(t / 9) % 2, inPh = (t % 9) > 1.2, jam = G.jamLights > 0, jb = (t * 4 | 0) % 2;
    const vG = !jam && inPh && ph === 0, hG = !jam && inPh && ph === 1;
    sigMats.rv.color.setHex(!vG ? (jam && jb ? 0x550000 : 0xff3030) : 0x330a0a); sigMats.gv.color.setHex(vG ? 0x30ff60 : 0x0a2a12);
    sigMats.rh.color.setHex(!hG ? (jam && jb ? 0x550000 : 0xff3030) : 0x330a0a); sigMats.gh.color.setHex(hG ? 0x30ff60 : 0x0a2a12);
    cctvLed.color.setHex(G.signalJam > 0 ? 0x444444 : ((t * 2 | 0) % 2 ? 0xff3030 : 0x550000));
    blinkT -= rdt;
    if (festIM) festIM.visible = night > 0.12;
    if (blinkT <= 0 && festIM && festIM.visible) {
      blinkT = 0.25;
      const cols = [0xff006e, 0xffbe0b, 0x3a86ff, 0x06d6a0, 0xfb5607, 0x8338ec], c = new THREE.Color(), b = 0.45 + night * 0.55;
      festList.forEach((p, i) => { const on = ((p.i + Math.floor(t * 4 + p.f.s * 10)) % 3) !== 0; c.setHex(cols[(p.i + Math.floor(p.f.s * 6)) % 6]); c.multiplyScalar(on ? b : 0.15); festIM.setColorAt(i, c); });
      festIM.instanceColor.needsUpdate = true;
    }
    for (const bt of boats) { bt.g.position.y = Math.sin(t * 0.8 + bt.py) * 1.5; bt.g.rotation.x = Math.sin(t * 0.6 + bt.py) * 0.03; }
    const near = (x, y, r) => Math.abs(x - fx) < r && Math.abs(y - fz) < r;
    const R = 1300;
    // people
    for (const p of peds) if (near(p.x, p.y, R)) {
      const e = use(p, () => buildPerson(p.look, p.scale));
      posePerson(e, p.x, p.y, p.a, p.walk, p.punch, p.down, t);
      e.umb.visible = !!p.umbrella; if (p.umbrella) e.umb.children[0].material = lam(p.umbrella);
      e.phone.visible = p.action === 'phone'; e.cup.visible = p.action === 'chai';
    }
    for (const k of crickets) if (near(k.x1, k.y, R)) {
      for (const p of k.kids) { const e = use(p, () => buildPerson(p.look, 0.72)); posePerson(e, p.x, p.y, p.a, p.walk, p.punch, false, t); }
      const bl = use(k, () => ({ g: mk(SPH, lam('#e63946'), 1.3, 1.3, 1.3, 0, 0, 0) }));
      bl.g.position.set(k.ball.x, 1.5 + (k.ball.z || 0) * 1.6, k.ball.y);
      use(k.spot, () => { const g = new THREE.Group(); for (const sx of [k.x1 - 4, k.x2 + 12]) for (let i = -1; i <= 1; i++) mk(CYL, lam('#f1e3c6'), 0.4, 8, 0.4, sx, 4, k.y + i * 1.6, g); return { g }; });
    }
    if (G.started) for (const c of chars) {
      if (!near(c.x, c.y, R)) continue;
      const onBike = c.vehicle && VTYPES[c.vehicle.type].kind === 'bike';
      if (c.vehicle && !onBike) continue;
      const e = use(c, () => buildPerson(charLook(c.def, c.outfit), 1), c.outfit);
      if (onBike) posePerson(e, c.vehicle.x - Math.cos(c.vehicle.a) * 2, c.vehicle.y - Math.sin(c.vehicle.a) * 2, c.vehicle.a, 0, 0, false, t, { seated: true, h: 3 });
      else posePerson(e, c.x, c.y, c.a, c.walk, c.punch, c === P && G.deadT > 0, t);
      if (c === P && P.id === 'vikram' && P.ab.t > 0) e.g.children.forEach(o => { if (o.material && o.material.emissive) { } });
    }
    for (const v of vehicles) if (near(v.x, v.y, R)) {
      const e = use(v, () => buildVehicle(v), v.color + v.type);
      e.g.position.set(v.x, 0, v.y); e.g.rotation.set(0, -v.a, 0);
      if (VTYPES[v.type].kind === 'bike') e.g.rotation.x = clamp(angDiff(v.lastA || v.a, v.a) * -20, -0.35, 0.35);
      v.lastA = v.a;
      if (v.wrecked && !e.wrecked) { e.wrecked = true; e.g.traverse(o => { if (o.isMesh) o.material = lam('#2a2a2a'); }); }
      if (e.tail.length) e.tail[0].material.color.setHex(v.braking ? 0xff2020 : (night > 0.3 ? 0xaa1010 : 0x5a0d0d));
      if (e.bar.length) { const fl = (t * 6 | 0) % 2; e.bar[0].material = bas(v.siren && fl ? '#ff2d2d' : '#5a1f1f'); e.bar[1].material = bas(v.siren && !fl ? '#2d7dff' : '#1f2f5a'); }
      if (VTYPES[v.type].kind === 'bike' && v.driver && v.driver !== 'P') {
        const dr = v.driver, pe = use(dr, () => buildPerson(dr.look, 1));
        posePerson(pe, v.x - Math.cos(v.a) * 2, v.y - Math.sin(v.a) * 2, v.a, 0, 0, false, t, { seated: true, h: 3 });
      }
      if (v.hp < VTYPES[v.type].hp * 0.3 && !v.wrecked && Math.random() < 0.3) particles.push({ x: v.x, y: v.y, vx: rand(-8, 8), vy: rand(-8, 8), life: 1.4, max: 1.4, r: 4, c: 'smoke' });
      if (v.wrecked && Math.random() < 0.15) particles.push({ x: v.x, y: v.y, vx: rand(-5, 5), vy: rand(-5, 5), life: 2, max: 2, r: 6, c: 'smoke' });
    }
    for (const d of dogs) if (near(d.x, d.y, R)) {
      const e = use(d, () => buildDog(d));
      e.g.position.set(d.x, 0, d.y); e.g.rotation.set(0, -d.a, 0);
      const sl = d.state === 'sleep';
      e.g.scale.set(1, sl ? 0.45 : 1, 1);
      e.legs.forEach((l, i) => { l.rotation.z = sl ? 0 : Math.sin(d.walk + (i % 2) * Math.PI) * 0.6; });
      e.tail.rotation.y = Math.sin(d.tail) * 0.6;
    }
    // chai steam
    for (const c of chaiSpots) if (near(c.x, c.y, 600) && Math.random() < 0.06) particles.push({ x: c.x + 4, y: c.y, vx: rand(-3, 3), vy: rand(-3, 3), life: 1.6, max: 1.6, r: 3, c: 'steam' });
    for (const [k, e] of pool) if (e.s !== stamp) { scene.remove(e.g); pool.delete(k); }
    // markers
    for (const [, b] of beacons) b.visible = false;
    chevron.visible = ring.visible = taxiRing.visible = doorRing.visible = dealRing.visible = false;
    jboxes.forEach(j => j.visible = false);
    if (G.started) {
      if (!G.mission) for (const m of MISSIONS) {
        if (!missionAvailable(m, SAVE)) continue;
        let b = beacons.get(m.id);
        if (!b) { const col = m.who === 'any' ? '#ffd60a' : CHAR_DEFS.find(c => c.id === m.who).color; b = beacon(col); const s = letterSprite(m.who === 'any' ? '★' : m.who[0].toUpperCase(), col); s.position.y = 40; b.add(s); b.userData.s = s; beacons.set(m.id, b); }
        const p = m.start(); b.visible = true; b.position.set(p.x, 0, p.y);
        b.userData.s.position.y = 38 + Math.sin(t * 3) * 3;
        const cd = Math.hypot(p.x - camera.position.x, p.y - camera.position.z), fade = Math.min(1, Math.max(0.15, (cd - 50) / 160));
        b.children[0].material.opacity = ((m.who === 'any' || m.who === P.id) ? 0.3 : 0.1) * fade;
        b.userData.s.material.opacity = Math.min(1, Math.max(0.25, (cd - 40) / 120));
      }
      const tg = missionTarget() || G.wp;
      if (tg) { chevron.visible = true; chevron.position.set(tg.x, (tg.box ? 34 : 46) + Math.sin(t * 5) * 4, tg.y); chevron.rotation.y = t * 2; }
      const M = G.mission;
      if (M && tg && (M.def.id === 'sprint' || M.def.id === 'heist' || M.def.id === 'testdrive')) { ring.visible = true; ring.position.set(tg.x, 2, tg.y); ring.scale.setScalar(60 + Math.sin(t * 4) * 5); }
      const boxes = M ? (M.boxes ? M.boxes.slice(M.bi) : (M.box && M.si === 0 ? [M.box] : [])) : [];
      boxes.forEach((b, i) => { if (jboxes[i]) { jboxes[i].visible = true; jboxes[i].position.set(b.x, 0, b.y); jboxes[i].userData.led.material = bas((t * 3 | 0) % 2 ? '#06d6a0' : '#004d33'); } });
      if (G.taxi) { const tt = G.taxi.state === 'seek' ? G.taxi.fare : G.taxi.dest; if (tt) { taxiRing.visible = true; taxiRing.position.set(tt.x, 2, tt.y); } }
      const sd = SPECIAL['safe_' + P.id].door; doorRing.visible = true; doorRing.position.set(sd.x, 1.5, sd.y); doorRing.material = bas(P.def.color); doorRing.scale.setScalar(12 + Math.sin(t * 3) * 2);
      const dd = SPECIAL.dealer.door; dealRing.visible = true; dealRing.position.set(dd.x, 1.5, dd.y);
    }
    // rain
    rain.visible = rn > 0.03; rainMat.opacity = 0.55 * rn;
    if (rain.visible) {
      const n = Math.floor(RN * rn), cx = camera.position.x, cz = camera.position.z;
      for (let i = 0; i < RN; i++) {
        const s = rainSeed[i]; s[1] -= rdt * 650; if (s[1] < 0) { s[1] += 500; s[0] = Math.random() * 900 - 450; s[2] = Math.random() * 900 - 450; }
        const o = i * 6;
        if (i >= n) { rainPos[o + 1] = rainPos[o + 4] = -999; continue; }
        const x = cx + s[0], z = cz + s[2];
        rainPos[o] = x; rainPos[o + 1] = s[1]; rainPos[o + 2] = z; rainPos[o + 3] = x - 3; rainPos[o + 4] = s[1] + 16; rainPos[o + 5] = z - 2;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    // particles
    let k = 0;
    for (const p of particles) {
      if (k >= PN) break;
      const u = p.life / p.max, h = p.c === 'smoke' || p.c === 'steam' ? 12 + (1 - u) * 40 : p.c === 'fire' ? 8 + (1 - u) * 20 : p.c === 'tyre' ? 1 : 10;
      const col = PCOL[p.c] || [1, 1, 1];
      pPos[k * 3] = p.x; pPos[k * 3 + 1] = h; pPos[k * 3 + 2] = p.y;
      pCol[k * 3] = col[0]; pCol[k * 3 + 1] = col[1]; pCol[k * 3 + 2] = col[2]; k++;
    }
    pGeo.setDrawRange(0, k); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    renderer.render(scene, camera);
    // adaptive quality: slow device -> drop shadows, then resolution
    const now = performance.now(); if (lastT) { const ft = now - lastT; ftAvg = ftAvg * 0.95 + ft * 0.05; } lastT = now;
    if (++qN > 45 && ftAvg > 34 && qLvl < 2) {
      qLvl++; qN = 0; ftAvg = 20;
      if (qLvl === 1) { renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); }); }
      else { renderer.setPixelRatio(Math.min(1, renderer.getPixelRatio())); renderer.setSize(innerWidth, innerHeight, false); }
    }
  }
  let lastT = 0, ftAvg = 16, qN = 0, qLvl = 0;

  // ------------------------------------------------------------ public
  const V = new THREE.Vector3();
  return { renderer, scene,
    get camYaw() { return cam.yaw; }, set camYaw(v) { cam.yaw = v; },
    get camPitch() { return cam.pitch; }, set camPitch(v) { cam.pitch = clamp(v, 0, 1); },
    init() { makeFacades(); buildBuildings(); buildDecor(); },
    resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    frame,
    resetChunks() { resetChunks(); for (const s of signs) drawSignCanvas(s); },
    snapCam() { cam.ready = false; },
    project(x, y, h) {
      V.set(x, h || 0, y).project(camera);
      return { x: (V.x + 1) / 2 * W, y: (1 - V.y) / 2 * H, front: V.z < 1 && V.z > -1 };
    },
    onScreen(x, y, m) {
      const p = this.project(x, y, 10);
      return p.front && p.x > -m && p.x < W + m && p.y > -m && p.y < H + m && Math.hypot(x - camera.position.x, y - camera.position.z) < scene.fog.far;
    },
  };
})();

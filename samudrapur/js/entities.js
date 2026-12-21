'use strict';
// ---------------------------------------------------------------------------
// Samudrapur — protagonists, vehicles, pedestrians, dogs, ambient life
// ---------------------------------------------------------------------------
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const CHAR_DEFS = [
  { id: 'meera', name: 'Meera Rao', nick: 'Mirchi', age: 26, color: '#d62828', hp: 100, cash: 6000, ride: 'sportsbike',
    bio: 'Ex-street racer from the Koliwada docks.', ability: 'Focus Drive', abilityText: 'Slows time while driving (hold Q).',
    outfits: [{ n: 'Leather jacket', body: '#3b2a20', legs: '#22223b' }, { n: 'Denim jacket', body: '#3d5a80', legs: '#1b1b1b' }, { n: 'Racing suit', body: '#1b1b1b', legs: '#1b1b1b', accent: '#d62828' }] },
  { id: 'anjali', name: 'Anjali Sen', nick: 'Anjali', age: 29, color: '#7b2cbf', hp: 100, cash: 12000, ride: 'scooter',
    bio: 'Hacker and fixer working out of the IT park.', ability: 'Signal Jam', abilityText: 'Hacks lights & CCTV, wanted -1 star (Q).',
    outfits: [{ n: 'Purple hoodie', body: '#6b4fa0', legs: '#2b2d42' }, { n: 'Teal hoodie', body: '#2a9d8f', legs: '#264653' }, { n: 'Black hoodie', body: '#222', legs: '#3d405b' }] },
  { id: 'vikram', name: 'Vikram Shetty', nick: 'Vicky', age: 34, color: '#e85d04', hp: 140, cash: 3000, ride: 'hatchback',
    bio: 'Ex-nightclub bouncer from Old Bazaar.', ability: 'Rage', abilityText: 'Extra melee damage, takes less damage (Q).',
    outfits: [{ n: 'White kurta', body: '#f0e6d0', kurta: '#f0e6d0', legs: '#2d4a7a' }, { n: 'Saffron kurta', body: '#e8913a', kurta: '#e8913a', legs: '#2d4a7a' }, { n: 'Maroon kurta', body: '#7d1d3f', kurta: '#7d1d3f', legs: '#1d2d50' }] },
  { id: 'arjun', name: 'Arjun Malhotra', nick: 'Arjun', age: 31, color: '#1d3557', hp: 100, cash: 25000, ride: 'suv',
    bio: 'Smooth-talking con man and car dealer.', ability: 'Smooth Talk', abilityText: 'Bribe police at 1-2 stars (Q). Dealer discount.',
    outfits: [{ n: 'Navy blazer', body: '#1f2a44', legs: '#2b2b2b', accent: '#e9ecef' }, { n: 'Cream blazer', body: '#e9dcc4', legs: '#6b5e4a', accent: '#457b9d' }, { n: 'Maroon blazer', body: '#6d1a36', legs: '#111', accent: '#f1faee' }] },
];
function charLook(ch, oi) {
  const o = ch.outfits[oi || 0];
  const base = { body: o.body, legs: o.legs, accent: o.accent, skin: '#b07a52', hair: '#161210' };
  if (ch.id === 'meera') return Object.assign(base, { scarf: '#d62828', short: true, skin: '#a8714a' });
  if (ch.id === 'anjali') return Object.assign(base, { hood: true, glasses: true, backpack: '#2f3e46', antenna: true, bun: true, skin: '#c08a60' });
  if (ch.id === 'vikram') return Object.assign(base, { kurta: o.kurta, beard: true, wide: 1.25, short: true, skin: '#8d5a3b', arms: o.kurta });
  return Object.assign(base, { slick: true, aviators: true, short: true, skin: '#c48b62', hair: '#2b1d14' });
}

// vehicle specs: len/wid px, max speed px/s, accel, grip, hp, mass
const VTYPES = {
  auto: { name: 'Auto-rickshaw', kind: 'auto', len: 30, wid: 18, max: 150, acc: 140, turn: 3.0, grip: 6, hp: 70, mass: 0.7, price: 15000 },
  scooter: { name: 'Scooter', kind: 'bike', len: 22, wid: 9, max: 175, acc: 190, turn: 3.6, grip: 8, hp: 40, mass: 0.35, price: 8000 },
  sportsbike: { name: 'Sports bike', kind: 'bike', len: 26, wid: 10, max: 330, acc: 330, turn: 3.4, grip: 7.5, hp: 50, mass: 0.4, price: 45000 },
  hatchback: { name: 'Hatchback', kind: 'car', len: 34, wid: 18, max: 230, acc: 200, turn: 2.8, grip: 6.5, hp: 110, mass: 1, price: 30000 },
  sedan: { name: 'Sedan', kind: 'car', len: 40, wid: 19, max: 250, acc: 210, turn: 2.6, grip: 6.5, hp: 120, mass: 1.1, price: 42000 },
  sports: { name: 'Sports coupe', kind: 'sports', len: 40, wid: 20, max: 330, acc: 320, turn: 2.9, grip: 7, hp: 110, mass: 1, price: 120000 },
  suv: { name: 'SUV', kind: 'suv', len: 44, wid: 22, max: 240, acc: 210, turn: 2.4, grip: 6, hp: 170, mass: 1.5, price: 70000 },
  police: { name: 'Police jeep', kind: 'jeep', len: 40, wid: 21, max: 270, acc: 260, turn: 2.7, grip: 6.5, hp: 170, mass: 1.4, price: 0 },
  van: { name: 'Delivery van', kind: 'van', len: 46, wid: 22, max: 190, acc: 150, turn: 2.2, grip: 5.5, hp: 150, mass: 1.6, price: 36000 },
  truck: { name: 'Truck', kind: 'truck', len: 62, wid: 24, max: 160, acc: 110, turn: 1.8, grip: 5, hp: 260, mass: 3, price: 0 },
  bus: { name: 'City bus', kind: 'bus', len: 76, wid: 24, max: 150, acc: 100, turn: 1.6, grip: 5, hp: 300, mass: 3.5, price: 0 },
};
const CAR_COLS = ['#e9ecef', '#adb5bd', '#c1121f', '#1d3557', '#2a9d8f', '#e76f51', '#f4a261', '#6c757d', '#212529', '#8d99ae', '#ffb703', '#457b9d', '#9d0208'];

const vehicles = [], peds = [], dogs = [], particles = [], floaters = [], crickets = [];

class Vehicle {
  constructor(type, x, y, a, opts) {
    const s = VTYPES[type];
    this.type = type; this.x = x; this.y = y; this.a = a || 0; this.vx = 0; this.vy = 0;
    this.hp = s.hp; this.driver = null; this.ai = null; this.color = pick(CAR_COLS); this.color2 = null;
    this.siren = false; this.braking = false; this.stuck = 0; this.rev = 0; this.persist = false; this.wrecked = false;
    if (type === 'auto') { this.color = '#1b1b1b'; this.color2 = Math.random() < 0.7 ? '#f2c14e' : '#7cb518'; }
    if (type === 'police') this.color = '#f1f1ec';
    if (type === 'bus') { this.color = '#b5332e'; this.color2 = '#f1e3c6'; }
    if (type === 'van') this.color = '#f1f1f1';
    if (type === 'sports') this.color2 = '#fff';
    Object.assign(this, opts || {});
  }
  get spec() { return VTYPES[this.type]; }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get fwd() { return this.vx * Math.cos(this.a) + this.vy * Math.sin(this.a); }
  radius() { const s = this.spec; return (s.len + s.wid) / 4; }
  control(throttle, steer, hand, dt, grip) {
    const s = this.spec, ca = Math.cos(this.a), sa = Math.sin(this.a);
    let f = this.vx * ca + this.vy * sa, lat = -this.vx * sa + this.vy * ca;
    if (this.wrecked) throttle = 0;
    this.braking = false;
    if (throttle > 0) { if (f < s.max) f += s.acc * throttle * dt * (f < 0 ? 2.5 : 1); }
    else if (throttle < 0) { if (f > 5) { f -= s.acc * 2.2 * -throttle * dt; this.braking = true; } else if (f > -s.max * 0.35) f -= s.acc * 0.6 * -throttle * dt; }
    else f -= Math.sign(f) * Math.min(Math.abs(f), 55 * dt);
    if (hand) { f -= Math.sign(f) * Math.min(Math.abs(f), 160 * dt); this.braking = true; }
    f *= 1 - 0.15 * dt;
    const sf = clamp(f / 90, -1, 1);
    this.a += steer * s.turn * dt * sf * (hand ? 1.35 : 1);
    lat *= Math.exp(-s.grip * grip * (hand ? 0.18 : 1) * dt);
    const ca2 = Math.cos(this.a), sa2 = Math.sin(this.a);
    this.vx = f * ca2 - lat * sa2; this.vy = f * sa2 + lat * ca2;
    if (hand && Math.abs(lat) > 60 && Math.random() < 0.5) particles.push({ x: this.x - ca2 * this.spec.len / 2, y: this.y - sa2 * this.spec.len / 2, vx: 0, vy: 0, life: 0.6, max: 0.6, r: 5, c: 'tyre' });
  }
  collides(x, y, a) {
    const s = this.spec, ca = Math.cos(a), sa = Math.sin(a), hl = s.len / 2 - 1, hw = s.wid / 2 - 1;
    for (const [u, v] of [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw], [hl, 0], [-hl, 0], [0, hw], [0, -hw]]) {
      if (solidAt(x + ca * u - sa * v, y + sa * u + ca * v)) return true;
    }
    return false;
  }
  move(dt) {
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    let hit = 0;
    if (!this.collides(nx, this.y, this.a)) this.x = nx; else { hit = Math.abs(this.vx); this.vx *= -0.3; }
    if (!this.collides(this.x, ny, this.a)) this.y = ny; else { hit = Math.max(hit, Math.abs(this.vy)); this.vy *= -0.3; }
    if (this.collides(this.x, this.y, this.a)) { // rotated into a wall: nudge out
      for (let r = 2; r < 20; r += 2) { let ok = false; for (let k = 0; k < 8; k++) { const ax = this.x + Math.cos(k * 0.785) * r, ay = this.y + Math.sin(k * 0.785) * r; if (!this.collides(ax, ay, this.a)) { this.x = ax; this.y = ay; ok = true; break; } } if (ok) break; }
    }
    if (hit > 90) this.damage((hit - 90) * 0.18, true);
    return hit;
  }
  damage(d, crash) {
    if (this.wrecked) return;
    this.hp -= d;
    if (crash && this === (P && P.vehicle)) { G.shake = Math.min(12, G.shake + d * 0.4); sfx('crash'); }
    if (this.hp <= 0) { this.hp = 0; this.wreck(); }
  }
  wreck() {
    this.wrecked = true; this.vx *= 0.3; this.vy *= 0.3; this.siren = false;
    for (let i = 0; i < 24; i++) particles.push({ x: this.x, y: this.y, vx: rand(-90, 90), vy: rand(-90, 90), life: rand(0.5, 1.2), max: 1.2, r: rand(4, 10), c: 'fire' });
    for (let i = 0; i < 10; i++) particles.push({ x: this.x, y: this.y, vx: rand(-20, 20), vy: rand(-30, 0), life: 3, max: 3, r: 8, c: 'smoke' });
    sfx('boom'); G.shake = 14;
    if (this.driver === 'P') { exitVehicle(true); hurtPlayer(25); }
    else if (this.driver) { const p = this.driver; this.driver = null; if (p.kind) { p.x = this.x + 20; p.y = this.y; peds.push(p); p.state = 'flee'; p.fleeFrom = { x: this.x, y: this.y }; p.timer = 5; } }
    for (const q of peds) if (!q.down && dist(q, this) < 60) hurtPed(q, 40, 'explosion');
    if (P && !P.vehicle && dist(P, this) < 60) hurtPlayer(30);
  }
}

function spawnVehicle(type, x, y, a, opts) { const v = new Vehicle(type, x, y, a, opts); vehicles.push(v); return v; }

// ---- traffic AI ----------------------------------------------------------------
function laneTarget(v) {
  const ai = v.ai, A = ai.from, B = ai.to;
  const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const off = ai.line.w >= 3 ? 24 : 15; // drive on the left
  const lx = uy * off, ly = -ux * off;
  const proj = clamp((v.x - A.x) * ux + (v.y - A.y) * uy + 55, 0, len);
  return { x: A.x + ux * proj + lx, y: A.y + uy * proj + ly, ux, uy, len, remain: len - ((v.x - A.x) * ux + (v.y - A.y) * uy) };
}
function nextEdge(v) {
  const B = v.ai.to, back = v.ai.from;
  let opts = B.edges.filter(e => e.to !== back);
  if (v.type === 'bus' || v.type === 'truck') { const o2 = opts.filter(e => e.line.type !== LANE); if (o2.length) opts = o2; }
  if (!opts.length) opts = B.edges;
  const e = pick(opts);
  v.ai.from = B; v.ai.to = e.to; v.ai.line = e.line;
}
function lightGreenFor(node, ux, uy) {
  if (!node.light) return true;
  if (G.jamLights > 0) return false;
  const ph = Math.floor(G.time / 9) % 2, inPhase = (G.time % 9) > 1.2;
  const vertical = Math.abs(uy) > Math.abs(ux);
  return inPhase && (vertical ? ph === 0 : ph === 1);
}
function aiDrive(v, dt, grip) {
  const ai = v.ai;
  if (ai.mode === 'chase') return copDrive(v, dt, grip);
  if (ai.mode === 'park' || ai.mode === 'idle') { v.control(0, 0, true, dt, grip); return; }
  const tg = laneTarget(v);
  if (tg.remain < 20) { nextEdge(v); return; }
  const want = Math.atan2(tg.y - v.y, tg.x - v.x);
  const steer = clamp(angDiff(v.a, want) * 2.2, -1, 1);
  let desired = v.spec.max * (ai.line.type === LANE ? 0.28 : ai.line.type === FLY ? 0.55 : 0.4) * (G.rain > 0.5 ? 0.8 : 1);
  if (ai.panic > 0) { ai.panic -= dt; desired *= 1.6; }
  if (tg.remain < 90) desired = Math.min(desired, 70);
  // traffic light
  if (tg.remain < 80 && tg.remain > 34 && !lightGreenFor(ai.to, tg.ux, tg.uy) && !ai.panic) desired = 0;
  // obstacles ahead
  const fx = Math.cos(v.a), fy = Math.sin(v.a), look = 42 + v.spec.len / 2 + Math.max(0, v.fwd) * 0.35;
  let block = false;
  if (ai.impatient > 0) ai.impatient -= dt;
  else {
    const test = (o, r) => { const dx = o.x - v.x, dy = o.y - v.y, f = dx * fx + dy * fy, l = Math.abs(-dx * fy + dy * fx); return f > 0 && f < look && l < r; };
    for (const o of vehicles) if (o !== v && test(o, 14 + VTYPES[o.type].wid / 2)) { block = true; break; }
    if (!block) for (const p of peds) if (!p.down && !p.inCar && test(p, 16)) { block = true; break; }
    if (!block && P && !P.vehicle && test(P, 16)) block = true;
    if (!block) for (const k of crickets) for (const p of k.kids) if (test(p, 16)) { block = true; break; }
  }
  if (block) { desired = 0; ai.wait = (ai.wait || 0) + dt; if (ai.wait > 3 && Math.random() < dt) { honk(v); } if (ai.wait > 7) { ai.impatient = 1.5; ai.wait = 0; } }
  else ai.wait = 0;
  const f = v.fwd;
  const th = f < desired - 5 ? 1 : f > desired + 15 ? -0.6 : 0;
  v.control(th, steer, desired === 0 && f < 25, dt, grip);
}
function honk(v) { if (P && dist(v, P) < 400) { sfx('horn'); floaters.push({ x: v.x, y: v.y - 20, t: 1, txt: pick(['Peep peep!', 'Horn OK!', 'Arre hato!', 'ಹೋಗಿ!']) }); } }

function copDrive(v, dt, grip) {
  const ai = v.ai, tgt = P;
  ai.repath = (ai.repath || 0) - dt;
  const d = dist(v, tgt);
  let tx, ty;
  const los = d < 260 && clearLine(v.x, v.y, tgt.x, tgt.y);
  if (los) { tx = tgt.x; ty = tgt.y; }
  else {
    if (ai.repath <= 0 || !ai.path || !ai.path.length) { ai.path = findPath(nearestNode(v.x, v.y), nearestNode(tgt.x, tgt.y)); ai.repath = 1.2; }
    while (ai.path.length && Math.hypot(ai.path[0].x - v.x, ai.path[0].y - v.y) < 50) ai.path.shift();
    const n = ai.path[0] || tgt; tx = n.x; ty = n.y;
  }
  const want = Math.atan2(ty - v.y, tx - v.x);
  let df = angDiff(v.a, want);
  let th = 1, steer = clamp(df * 2.5, -1, 1);
  if (Math.abs(df) > 1.6 && v.speed < 60) { th = -1; steer = -steer; }
  if (los && d < 70 && (!P.vehicle)) th = -0.6;
  let maxf = G.signalJam > 0 ? 0.55 : 1;
  if (v.fwd > v.spec.max * maxf) th = 0;
  if (ai.rev > 0) { ai.rev -= dt; th = -1; steer = -ai.revSteer; }
  else if (v.speed < 15 && th > 0) { ai.stuck = (ai.stuck || 0) + dt; if (ai.stuck > 1.2) { ai.rev = 0.9; ai.revSteer = Math.sign(df) || 1; ai.stuck = 0; } }
  else ai.stuck = 0;
  v.control(th, steer, false, dt, grip);
  if (P && !P.vehicle && d < 110 && v.speed < 60 && !ai.dropped) { ai.dropped = true; dropCops(v); }
}
function clearLine(x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 16);
  for (let i = 1; i < n; i++) { const t = tileAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); if (t === BLD) return false; }
  return true;
}
function dropCops(v) {
  for (let i = 0; i < 2; i++) {
    const p = makePed('cop', v.x + rand(-20, 20), v.y + rand(-20, 20));
    p.state = 'fight'; p.hostile = true; p.copCar = v; peds.push(p);
  }
  v.ai.mode = 'idle';
}

// ---- pedestrians -------------------------------------------------------------
const SKINS = ['#8d5a3b', '#a8714a', '#c08a60', '#6f4a2f', '#b07a52', '#9a6440'];
const HAIRS = ['#161210', '#2b1d14', '#3b2a20', '#6b6b6b', '#ddd'];
const SAREE = ['#d00000', '#ffba08', '#3f88c5', '#9d4edd', '#2a9d8f', '#f72585', '#fb8500'];
function makePed(kind, x, y) {
  const p = { kind, x, y, a: rand(0, 6.28), walk: 0, hp: 40, state: 'walk', tx: x, ty: y, timer: 0, action: null, bubble: null, punch: 0, atk: 0, hostile: false, faction: 'civ', look: {} };
  const skin = pick(SKINS), hair = pick(HAIRS);
  const lk = p.look; lk.skin = skin; lk.hair = hair; lk.legs = '#3d405b'; lk.body = pick(['#e9ecef', '#8ecae6', '#ffb703', '#90be6d', '#f28482', '#adb5bd', '#cdb4db']);
  switch (kind) {
    case 'vendor': lk.body = '#f1faee'; lk.vest = pick(['#264653', '#6c584c', '#386641']); lk.legs = pick(['#2a9d8f', '#e9c46a', '#264653']); if (Math.random() < 0.5) lk.basket = pick(['#ffbe0b', '#90be6d', '#e63946', '#8ecae6']); break;
    case 'office': lk.body = pick(['#a2d2ff', '#f1faee', '#bde0fe', '#e9ecef']); lk.tie = pick(['#9d0208', '#1d3557', '#2b2d42']); lk.legs = '#2b2d42'; lk.backpack = '#343a40'; break;
    case 'student': lk.body = pick(['#ffffff', '#e9ecef', '#caf0f8']); lk.legs = pick(['#1d3557', '#495057']); lk.backpack = pick(['#e63946', '#ffb703', '#2a9d8f', '#8338ec', '#fb5607']); break;
    case 'autodriver': lk.body = '#c2a878'; lk.legs = '#5c4d3c'; break;
    case 'aunty': lk.saree = true; lk.body = pick(SAREE); lk.pallu = pick(SAREE); lk.legs = lk.body; lk.bags = pick(['#ffb703', '#e63946', '#2a9d8f', '#f1faee']); lk.bun = true; lk.hair = Math.random() < 0.3 ? '#777' : '#161210'; break;
    case 'jogger': lk.body = pick(['#ff006e', '#3a86ff', '#ffbe0b']); lk.legs = '#111'; break;
    case 'fisher': lk.body = pick(['#2a9d8f', '#e76f51', '#457b9d']); lk.legs = pick(['#1d3557', '#9d0208']); lk.basket = '#8ecae6'; break;
    case 'cop': p.faction = 'cop'; p.hp = 60; lk.body = '#c2a878'; lk.legs = '#a68a5b'; lk.cap = '#c2a878'; lk.capBadge = true; lk.hair = '#161210'; break;
    case 'laal': p.faction = 'laal'; p.hp = 55; lk.body = pick(['#111', '#2b2d42', '#333']); lk.cap = '#d00000'; lk.legs = '#3d405b'; break;
    case 'koli': p.faction = 'koli'; p.hp = 55; lk.body = '#1e6fd9'; lk.cap = '#0b3d91'; lk.legs = pick(['#1d3557', '#6c757d']); break;
    case 'kid': lk.body = pick(['#ffbe0b', '#fb5607', '#3a86ff', '#8338ec', '#06d6a0', '#ef476f']); lk.legs = '#3d405b'; p.scale = 0.75; break;
    case 'chaiwala': lk.body = '#f1faee'; lk.vest = '#9c6644'; lk.legs = '#e9c46a'; break;
  }
  return p;
}
const PED_KINDS = {
  docks: ['fisher', 'fisher', 'vendor', 'autodriver', 'aunty', 'fisher'],
  bazaar: ['vendor', 'vendor', 'aunty', 'aunty', 'student', 'autodriver', 'office'],
  it: ['office', 'office', 'office', 'student', 'student', 'aunty'],
  south: ['aunty', 'office', 'student', 'vendor', 'autodriver', 'jogger'],
  sea: ['jogger', 'aunty', 'student', 'vendor', 'office', 'jogger'],
};
const BUBBLES = {
  bargain: ['Kitna?', 'Bhaiya, kam karo!', '₹50 final!', 'ಎಷ್ಟು?', 'Itna mehenga?', 'Do kilo dena'],
  phone: ['Haan, bolo...', 'Meeting mein hoon', 'ಹಲೋ?', 'Network nahi hai!', 'Traffic mein hoon', 'Call back karta hoon'],
  chai: ['Ek cutting!', 'Aur ek chai', 'ಒಂದು ಚಹಾ', 'Garam hai!'],
  gang_laal: ['Hafta do!', 'Laal Topi ka area hai', 'Kya dekh raha hai?'],
  gang_koli: ['Docks hamare hain', 'Maal kahan hai?', 'Neeli line cross mat kar'],
};
function pedPassable(x, y) { const t = tileAt(x, y); return t !== WATER && t !== BLD; }
function pedChooseTarget(p) {
  const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const cur = p.dir || pick(dirs);
  const order = Math.random() < 0.75 ? [cur, ...dirs] : [...dirs].sort(() => Math.random() - 0.5);
  for (const d of order) {
    const t = tget(tx + d[0], ty + d[1]);
    if (PEDOK(t) && !(d[0] === -cur[0] && d[1] === -cur[1] && Math.random() < 0.85)) {
      p.dir = d; p.tx = (tx + d[0] + 0.5) * T + rand(-8, 8); p.ty = (ty + d[1] + 0.5) * T + rand(-8, 8); return;
    }
  }
  p.dir = [-cur[0], -cur[1]]; p.tx = (tx + 0.5) * T; p.ty = (ty + 0.5) * T;
}
function movePed(p, dx, dy) {
  const r = 5;
  if (pedPassable(p.x + dx + Math.sign(dx) * r, p.y)) p.x += dx;
  if (pedPassable(p.x, p.y + dy + Math.sign(dy) * r)) p.y += dy;
}
function hurtPed(p, dmg, src) {
  if (p.down || p.immune) return;
  p.hp -= dmg; p.hit = 0.2;
  for (let i = 0; i < 4; i++) particles.push({ x: p.x, y: p.y, vx: rand(-40, 40), vy: rand(-40, 40), life: 0.3, max: 0.3, r: 2, c: 'hit' });
  if (p.hp <= 0) { p.down = true; p.state = 'down'; p.timer = 25; p.blood = src !== 'punch' || Math.random() < 0.3; if (p.onDown) p.onDown(p); }
  else if (p.faction === 'civ' && p.kind !== 'chaiwala') { p.state = 'flee'; p.fleeFrom = { x: P.x, y: P.y }; p.timer = 6; }
  else if (p.faction !== 'civ') { p.hostile = true; p.state = 'fight'; }
}
function panicAround(x, y, r) {
  for (const p of peds) if (!p.down && p.faction === 'civ' && p.kind !== 'chaiwala' && !p.fixed && Math.hypot(p.x - x, p.y - y) < r) { p.state = 'flee'; p.fleeFrom = { x, y }; p.timer = rand(3, 6); p.action = null; }
  for (const d of dogs) if (Math.hypot(d.x - x, d.y - y) < r) { d.state = 'flee'; d.timer = 3; }
}

function updatePed(p, dt) {
  if (p.hit > 0) p.hit -= dt;
  if (p.punch > 0) p.punch -= dt;
  if (p.down) { p.timer -= dt; return; }
  if (p.bubble) { p.bubble.t -= dt; if (p.bubble.t <= 0) p.bubble = null; }
  p.umbrella = G.rain > 0.5 && p.faction === 'civ' && p.state !== 'flee' && !p.fixed ? (p.umbr || (p.umbr = pick(['#111', '#1d3557', '#9d0208', '#2a9d8f', '#ffb703']))) : null;
  if (p.state === 'fight' && p.hostile) return pedFight(p, dt);
  if (p.fixed) { // stationary vendors, gang loiterers
    p.timer -= dt;
    if (p.face) p.a = p.face;
    if (p.timer <= 0) { p.timer = rand(5, 12); if (p.talk && Math.random() < 0.6) p.bubble = { txt: pick(p.talk), t: 2.5 }; }
    return;
  }
  if (p.state === 'flee') {
    p.timer -= dt;
    const a = Math.atan2(p.y - p.fleeFrom.y, p.x - p.fleeFrom.x) + Math.sin(G.time * 3 + p.x) * 0.4;
    p.a = a; movePed(p, Math.cos(a) * 120 * dt, Math.sin(a) * 120 * dt); p.walk += dt * 18;
    if (p.timer <= 0) { p.state = 'walk'; pedChooseTarget(p); }
    return;
  }
  if (p.state === 'idle') {
    p.timer -= dt;
    if (p.timer <= 0) { p.state = 'walk'; p.action = null; pedChooseTarget(p); }
    return;
  }
  // walk
  const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
  const sp = (p.kind === 'jogger' ? 85 : 42) * (G.rain > 0.5 ? 1.25 : 1) * (p.scale ? 1.2 : 1);
  if (d < 4) {
    pedChooseTarget(p);
    if (Math.random() < 0.06 && p.kind !== 'jogger' && G.rain < 0.6) {
      p.state = 'idle'; p.timer = rand(3, 8);
      const act = p.kind === 'office' ? pick(['phone', 'phone', 'chai']) : p.kind === 'aunty' || p.kind === 'vendor' ? pick(['bargain', 'bargain', 'phone']) : p.kind === 'autodriver' ? pick(['chai', 'phone']) : pick(['phone', 'chai', 'bargain']);
      p.action = act; if (Math.random() < 0.65) p.bubble = { txt: pick(BUBBLES[act]), t: 3 };
    }
  } else { p.a = Math.atan2(dy, dx); movePed(p, dx / d * sp * dt, dy / d * sp * dt); p.walk += dt * 10; }
}
function pedFight(p, dt) {
  const tgt = P; const d = dist(p, tgt);
  p.atk -= dt;
  if (P.dead) { p.state = 'walk'; p.hostile = false; return; }
  if (tgt.vehicle) {
    if (d < 260) { p.a = Math.atan2(tgt.y - p.y, tgt.x - p.x); if (d > 40) { movePed(p, Math.cos(p.a) * 90 * dt, Math.sin(p.a) * 90 * dt); p.walk += dt * 14; } }
    if (p.faction === 'cop' && d < 45 && tgt.vehicle.speed < 25 && G.wanted <= 2) G.bustT += dt;
    return;
  }
  if (d > 900 && p.faction !== 'cop') { p.state = 'walk'; p.hostile = false; return; }
  p.a = Math.atan2(tgt.y - p.y, tgt.x - p.x);
  if (d > 20) { const sp = p.faction === 'cop' ? 125 : 105; movePed(p, Math.cos(p.a) * sp * dt, Math.sin(p.a) * sp * dt); p.walk += dt * 16; }
  else if (p.faction === 'cop' && G.wanted <= 2) { G.bustT += dt; }
  else if (p.atk <= 0) {
    p.atk = rand(0.7, 1.1); p.punch = 0.25;
    hurtPlayer((p.boss ? 12 : p.faction === 'cop' ? 7 : 6) * (Math.random() < 0.8 ? 1 : 0));
  }
}

// ---- dogs ----------------------------------------------------------------------
function makeDog(x, y) { return { x, y, a: rand(0, 6.28), state: pick(['wander', 'wander', 'sleep']), timer: rand(3, 10), col: pick(['#c8a26b', '#a47148', '#e6ccb2', '#5c4033', '#d9c4a5']), spot: Math.random() < 0.4, walk: 0, tail: 0 }; }
function updateDog(d, dt) {
  d.timer -= dt; d.tail += dt * (d.state === 'follow' ? 18 : 6);
  const pd = dist(d, P);
  if (d.state !== 'flee' && d.state !== 'sleep' && pd < 70 && !P.vehicle && Math.random() < dt * 0.5) { d.state = Math.random() < 0.5 ? 'bark' : 'follow'; d.timer = rand(3, 8); }
  if (d.state === 'sleep') { if (d.timer <= 0) { d.state = 'wander'; d.timer = rand(4, 10); } return; }
  if (d.state === 'bark') { d.a = Math.atan2(P.y - d.y, P.x - d.x); if (Math.random() < dt * 1.5) floaters.push({ x: d.x, y: d.y - 14, t: 0.8, txt: 'Bhow!' }); if (d.timer <= 0) d.state = 'wander'; return; }
  let sp = 30, ta = d.a;
  if (d.state === 'follow') { if (pd > 40) { ta = Math.atan2(P.y - d.y, P.x - d.x); sp = Math.min(130, pd * 1.5); } else sp = 0; if (d.timer <= 0 || pd > 500) d.state = 'wander'; }
  else if (d.state === 'flee') { sp = 140; if (d.timer <= 0) d.state = 'wander'; }
  else { if (Math.random() < dt * 0.4) d.a += rand(-1.5, 1.5); ta = d.a; if (d.timer <= 0) { d.state = Math.random() < 0.3 ? 'sleep' : 'wander'; d.timer = rand(5, 14); } }
  for (const v of vehicles) if (v.speed > 60 && dist(v, d) < 70) { d.state = 'flee'; d.timer = 1.5; ta = Math.atan2(d.y - v.y, d.x - v.x); sp = 150; }
  d.a += angDiff(d.a, ta) * Math.min(1, dt * 6);
  const nx = d.x + Math.cos(d.a) * sp * dt, ny = d.y + Math.sin(d.a) * sp * dt;
  if (pedPassable(nx, ny)) { d.x = nx; d.y = ny; } else d.a += Math.PI * 0.7;
  d.walk += dt * sp * 0.25;
}
function drawDog(g, d) {
  g.save(); g.translate(d.x, d.y);
  g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(2, 3, 9, 5, 0, 0, 7); g.fill();
  g.rotate(d.a);
  if (d.state === 'sleep') {
    g.fillStyle = d.col; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); g.fillStyle = shade(d.col, -0.25); g.beginPath(); g.arc(3, 2, 3.4, 0, 7); g.fill();
    g.restore(); return;
  }
  const lg = Math.sin(d.walk) * 2.5;
  g.fillStyle = shade(d.col, -0.2); g.fillRect(3 + lg, -5, 2, 3); g.fillRect(3 - lg, 2, 2, 3); g.fillRect(-5 - lg, -5, 2, 3); g.fillRect(-5 + lg, 2, 2, 3);
  g.fillStyle = d.col; g.beginPath(); g.ellipse(0, 0, 8, 4, 0, 0, 7); g.fill();
  if (d.spot) { g.fillStyle = shade(d.col, -0.35); g.beginPath(); g.arc(-2, -1, 2.2, 0, 7); g.fill(); }
  g.beginPath(); g.fillStyle = d.col; g.arc(8, 0, 3.6, 0, 7); g.fill();
  g.fillStyle = shade(d.col, -0.3); g.fillRect(7, -4, 2, 2); g.fillRect(7, 2, 2, 2); g.fillRect(11, -1, 1.5, 2);
  g.strokeStyle = d.col; g.lineWidth = 2; g.beginPath(); g.moveTo(-7, 0); g.lineTo(-12, Math.sin(d.tail) * 3); g.stroke();
  g.restore();
}

// ---- cricket in the lanes --------------------------------------------------------
function makeCricket(spot) {
  const len = Math.min(spot.x2 - spot.x1, 7 * T), y = spot.y + 6;
  const x1 = spot.x1 + 10, x2 = x1 + len - 20;
  const k = { spot, x1, x2, y, t: rand(0, 3), ball: { x: x2, y }, phase: 0, kids: [], score: 0, paused: 0 };
  const bat = makePed('kid', x1 + 6, y); bat.a = 0; bat.look.bat = true;
  const bowl = makePed('kid', x2 + 8, y); bowl.a = Math.PI;
  const keeper = makePed('kid', x1 - 14, y); keeper.a = 0;
  const f1 = makePed('kid', (x1 + x2) / 2, y - 22), f2 = makePed('kid', (x1 + x2) / 2 + 20, y + 22);
  for (const p of [bat, bowl, keeper, f1, f2]) { p.immune = true; p.home = { x: p.x, y: p.y }; k.kids.push(p); }
  k.bat = bat; k.bowl = bowl; k.f = [f1, f2];
  return k;
}
function updateCricket(k, dt) {
  // pause when traffic or the player comes through
  let danger = false;
  for (const v of vehicles) if (v.speed > 10 && v.x > k.x1 - 70 && v.x < k.x2 + 70 && Math.abs(v.y - k.y) < 40) { danger = true; break; }
  if (P && !P.vehicle && P.x > k.x1 - 10 && P.x < k.x2 + 10 && Math.abs(P.y - k.y) < 24) danger = true;
  for (const p of k.kids) {
    const side = p.home.y <= k.y ? -1 : 1;
    const hx = p.home.x, hy = danger ? k.y + side * 26 : p.home.y;
    const dx = hx - p.x, dy = hy - p.y, d = Math.hypot(dx, dy);
    if (d > 2) { const s = Math.min(d, 110 * dt); p.x += dx / d * s; p.y += dy / d * s; p.walk += dt * 12; }
    if (p.bubble) { p.bubble.t -= dt; if (p.bubble.t <= 0) p.bubble = null; }
  }
  if (danger) { if (!k.paused) k.kids[1].bubble = { txt: pick(['Gaadi aayi!', 'Side, side!', 'Car! Ruko!']), t: 2 }; k.paused = 1; k.ball.x = k.x2; k.ball.y = k.y; k.t = 0; return; }
  if (k.paused) { k.paused = 0; k.kids[0].bubble = { txt: pick(['Chalo, chalo!', 'Out nahi tha!']), t: 2 }; }
  k.t += dt;
  const T1 = 1.0, T2 = 1.9, T3 = 3.4;
  if (k.t < T1) { k.ball.x = k.x2 + 4; k.ball.y = k.y; k.ball.z = 6; }
  else if (k.t < T2) { const u = (k.t - T1) / (T2 - T1); k.ball.x = k.x2 + (k.x1 + 8 - k.x2) * u; k.ball.y = k.y; k.ball.z = Math.abs(Math.sin(u * Math.PI * 1.5)) * 6; if (!k.dir) k.dir = rand(-0.8, 0.8); }
  else if (k.t < T3) { if (k.bat.punch <= 0 && k.t < T2 + 0.1) k.bat.punch = 0.25; const u = (k.t - T2) / (T3 - T2); const f = k.f[k.dir > 0 ? 1 : 0]; k.ball.x = k.x1 + 8 + (f.x - k.x1 - 8) * u; k.ball.y = k.y + (f.y - k.y) * u; k.ball.z = Math.sin(u * Math.PI) * 16; }
  else { k.t = 0; k.dir = 0; k.score += pick([0, 1, 1, 2, 4, 6]); if (Math.random() < 0.25) pick(k.kids).bubble = { txt: pick(['Four!', 'Six!', 'Howzat!', 'Out!', 'Ek run!', 'ಸಿಕ್ಸ್!']), t: 2 }; }
  if (k.bat.punch > 0) k.bat.punch -= dt;
}
function drawCricket(g, k) {
  g.fillStyle = '#f1e3c6'; for (const sx of [k.x1 - 4, k.x2 + 12]) for (let i = -1; i <= 1; i++) g.fillRect(sx, k.y + i * 3 - 1, 2, 2);
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.strokeRect(k.x1 - 6, k.y - 6, k.x2 - k.x1 + 22, 12);
  for (const p of k.kids) drawPerson(g, p, G.time);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(k.ball.x + 2, k.ball.y + 2, 2, 0, 7); g.fill();
  g.fillStyle = '#e63946'; g.beginPath(); g.arc(k.ball.x, k.ball.y - (k.ball.z || 0), 2.4, 0, 7); g.fill();
}

// ---- chai stalls -----------------------------------------------------------------
function drawChai(g, c, t) {
  const x = c.x, y = c.y;
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 13, y - 7, 30, 18);
  g.fillStyle = '#6b4226'; g.fillRect(x - 15, y - 9, 28, 16);
  g.fillStyle = '#8b5a2b'; g.fillRect(x - 15, y - 9, 28, 3);
  g.fillStyle = c.d === 'sea' ? '#3a86ff' : '#e63946'; g.fillRect(x - 17, y - 13, 32, 6);
  g.fillStyle = '#f1faee'; for (let i = 0; i < 4; i++) g.fillRect(x - 15 + i * 8, y - 13, 4, 6);
  g.fillStyle = '#adb5bd'; g.beginPath(); g.arc(x + 4, y - 1, 4.5, 0, 7); g.fill(); g.fillStyle = '#495057'; g.beginPath(); g.arc(x + 4, y - 1, 2, 0, 7); g.fill();
  g.fillStyle = '#f1faee'; for (let i = 0; i < 4; i++) g.fillRect(x - 11 + i * 3.5, y + 1, 2.5, 3);
  if (Math.random() < 0.08) particles.push({ x: x + 4, y: y - 4, vx: rand(-3, 3), vy: -14, life: 1.6, max: 1.6, r: 3, c: 'steam' });
  g.fillStyle = 'rgba(30,20,10,.75)'; rrect(g, x - 26, y + 9, 52, 13, 3); g.fill();
  g.fillStyle = '#ffe8a3'; g.font = `700 7px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(c.name.en + ' · ' + c.name.hi, x, y + 13); g.font = `600 6px ${FONT}`; g.fillText(c.name.kn + ' · ₹10', x, y + 19);
}

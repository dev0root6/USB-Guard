'use strict';
// ---------------------------------------------------------------------------
// Samudrapur — game loop, player, police, weather, HUD, menus, input
// ---------------------------------------------------------------------------
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
const lightC = document.createElement('canvas'), lctx = lightC.getContext('2d');
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  lightC.width = Math.ceil(W / 2); lightC.height = Math.ceil(H / 2);
}
window.addEventListener('resize', resize); resize();

const G = {
  time: 0, clock: 16 * 60, weather: 'clear', rain: 0, rainTarget: 0, weatherT: 160, wanted: 0, evade: 0, bustT: 0, shake: 0,
  jamLights: 0, signalJam: 0, mission: null, prompt: null, timerText: null, counter: null, notes: [], subs: [], wheel: null,
  mapOpen: false, paused: false, started: false, focus: false, taxi: null, deadT: 0, deadMsg: '', wp: null, route: [], routeT: 0,
  cam: { x: 0, y: 0, z: 1 }, switchFx: null, spawnT: 0, copT: 0, gangT: 0, flash: 0, hurt: 0, lightning: 0, menu: false, sound: true,
};
let SAVE = { v: 1, done: [], active: 'meera', clock: 16 * 60, chars: {} };
let chars = [], P = null;
const keys = {}, touch = { jx: 0, jy: 0 };

// ------------------------------------------------------------------ audio
let AC = null, engine = null;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
    o.type = 'sawtooth'; o.frequency.value = 50; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0;
    o.connect(f); f.connect(g); g.connect(AC.destination); o.start();
    engine = { o, g };
  } catch (e) { AC = null; }
}
function tone(freq, dur, type, vol, slide, delay) {
  if (!AC || !G.sound) return;
  const t0 = AC.currentTime + (delay || 0);
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(vol || 0.06, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol) {
  if (!AC || !G.sound) return;
  const b = AC.createBuffer(1, Math.floor(AC.sampleRate * dur), AC.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = AC.createBufferSource(), g = AC.createGain(); g.gain.value = vol; s.buffer = b; s.connect(g); g.connect(AC.destination); s.start();
}
function sfx(n) {
  switch (n) {
    case 'punch': noise(0.08, 0.15); tone(120, 0.08, 'sine', 0.12, 60); break;
    case 'horn': tone(392, 0.22, 'square', 0.035); tone(494, 0.22, 'square', 0.03); break;
    case 'crash': noise(0.25, 0.18); break;
    case 'boom': noise(0.8, 0.3); tone(80, 0.6, 'sine', 0.2, 30); break;
    case 'cp': tone(880, 0.12, 'triangle', 0.08); tone(1320, 0.18, 'triangle', 0.06, null, 0.08); break;
    case 'pass': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, null, i * 0.12)); break;
    case 'fail': [392, 330, 262].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.05, null, i * 0.15)); break;
    case 'cash': tone(1200, 0.08, 'square', 0.04); tone(1600, 0.12, 'square', 0.04, null, 0.07); break;
    case 'jam': tone(200, 0.5, 'sawtooth', 0.05, 1800); break;
    case 'switch': tone(300, 0.5, 'sine', 0.08, 900); break;
  }
}

// ------------------------------------------------------------------ messages
function note(txt, kind) { G.notes.push({ txt, kind: kind || 'info', t: kind === 'title' || kind === 'pass' || kind === 'fail' ? 4 : 2.6 }); if (G.notes.length > 4) G.notes.shift(); }
function say(who, txt) { G.subs.push({ who, txt, t: Math.max(2.6, txt.length * 0.06) }); while (G.subs.length > 3) G.subs.shift(); }
const rupees = n => '₹' + Math.round(n).toLocaleString('en-IN');

// ------------------------------------------------------------------ characters
function buildChars() {
  chars = CHAR_DEFS.map(d => {
    const s = SAVE.chars[d.id] || {};
    const door = SPECIAL['safe_' + d.id].door;
    return { id: d.id, def: d, x: s.x || door.x, y: s.y || door.y + 4, a: Math.PI / 2, hp: d.hp, maxHp: d.hp, cash: s.cash != null ? s.cash : d.cash,
      outfit: s.outfit || 0, ride: s.ride || d.ride, vehicle: null, walk: 0, punch: 0, ab: { meter: 100, cd: 0, t: 0 }, rideV: null };
  });
  P = chars.find(c => c.id === SAVE.active) || chars[0];
}
function charById(id) { return chars.find(c => c.id === id); }
function placeChar(id, x, y) { const c = charById(id); if (c.vehicle) { c.vehicle.driver = null; c.vehicle = null; } c.x = x; c.y = y; }
function ensureRide(c) {
  if (c.rideV && !c.rideV.wrecked && vehicles.includes(c.rideV) && dist(c.rideV, c) < 900) return;
  if (c.rideV) c.rideV.persist = false;
  const r = nearestRoadPt(c.x, c.y);
  c.rideV = spawnVehicle(c.ride, r.x + Math.cos(r.a) * 30, r.y + Math.sin(r.a) * 30, r.a, { persist: true, owner: c.id });
  if (c.id === 'meera') c.rideV.color = '#d62828';
  if (c.id === 'arjun') c.rideV.color = '#111';
  if (c.id === 'anjali') c.rideV.color = '#7b2cbf';
  if (c.id === 'vikram') c.rideV.color = '#e85d04';
}
function canSwitch() {
  if (G.mission) return 'Finish or fail the mission first';
  if (G.wanted > 0) return 'Lose the cops before switching';
  if (G.deadT > 0) return 'Not now';
  return null;
}
function switchTo(id, force) {
  if (P.id === id) return;
  if (!force) { const why = canSwitch(); if (why) { note(why, 'bad'); return; } }
  const old = P;
  if (old.vehicle) { const v = old.vehicle; v.driver = null; old.x = v.x + Math.cos(v.a + Math.PI / 2) * 22; old.y = v.y + Math.sin(v.a + Math.PI / 2) * 22; if (!pedPassable(old.x, old.y)) { old.x = v.x; old.y = v.y; } old.vehicle = null; }
  P = charById(id);
  G.switchFx = { t: 0, fx: G.cam.x, fy: G.cam.y, z: G.cam.z };
  G.taxi = null; G.wp = null;
  ensureRide(P);
  sfx('switch');
  note(P.def.name + (P.def.nick !== P.def.name.split(' ')[0] ? ' "' + P.def.nick + '"' : ''), 'info');
  SAVE.active = P.id;
}

// ------------------------------------------------------------------ crime & police
function copsNear(x, y, r) {
  for (const p of peds) if (p.faction === 'cop' && !p.down && Math.hypot(p.x - x, p.y - y) < r) return true;
  for (const v of vehicles) if (v.type === 'police' && v.driver && !v.wrecked && Math.hypot(v.x - x, v.y - y) < r) return true;
  return false;
}
function witnessed(x, y) {
  if (copsNear(x, y, 460)) return true;
  if (G.signalJam <= 0) for (const c of cctvs) if (Math.hypot(c.x - x, c.y - y) < 300) return true;
  return false;
}
function crime(sev, copCrime) {
  if (!witnessed(P.x, P.y)) return;
  let w = Math.max(G.wanted, sev);
  if (copCrime && G.wanted > 0) w = Math.max(w, G.wanted + 1);
  setWanted(Math.min(5, w));
}
function setWanted(n, silent) {
  n = clamp(Math.round(n), 0, 5);
  if (n > G.wanted && !silent) sfx('cp');
  if (n === 0 && G.wanted > 0) recallCops();
  if (n > 0) G.evade = 0;
  G.wanted = n;
}
function recallCops() {
  for (const v of vehicles) if (v.ai && v.ai.mode === 'chase' || (v.type === 'police' && v.ai && v.ai.mode === 'idle')) { v.siren = false; v.ai = trafficAI(v); }
  for (const p of peds) if (p.faction === 'cop') { p.hostile = false; p.state = 'walk'; }
  G.bustT = 0;
}
function trafficAI(v) {
  const n = nearestNode(v.x, v.y); const e = pick(n.edges);
  return { mode: 'traffic', from: n, to: e.to, line: e.line };
}
function updateWanted(dt) {
  if (G.wanted === 0) { G.bustT = 0; return; }
  let seen = false;
  for (const v of vehicles) if (v.type === 'police' && v.driver && !v.wrecked && dist(v, P) < 520 && clearLine(v.x, v.y, P.x, P.y)) { seen = true; break; }
  if (!seen) for (const p of peds) if (p.faction === 'cop' && !p.down && dist(p, P) < 380) { seen = true; break; }
  G.seen = seen;
  if (seen) G.evade = Math.max(0, G.evade - dt * 2);
  else G.evade += dt * (G.signalJam > 0 ? 1.7 : 1);
  if (G.evade > 7 + G.wanted * 3) { setWanted(0); note('You lost the cops', 'good'); }
  // patrol cars nearby join the chase
  for (const v of vehicles) if (v.type === 'police' && v.driver && !v.wrecked && v.ai && v.ai.mode === 'traffic' && dist(v, P) < 700) { v.ai = { mode: 'chase' }; v.siren = true; }
  G.copT -= dt;
  const want = [0, 1, 2, 3, 4, 6][G.wanted];
  const have = vehicles.filter(v => v.type === 'police' && v.ai && (v.ai.mode === 'chase') && dist(v, P) < 2000).length;
  if (have < want && G.copT <= 0) { G.copT = 2.5; spawnCop(); }
  // busted
  if (G.bustT > 0) G.bustT -= dt * 0.35;
  if (G.bustT > 1.6) arrested();
}
function spawnCop() {
  const cands = nodes.filter(n => { const d = Math.hypot(n.x - P.x, n.y - P.y); return d > 650 && d < 1100 && !onScreen(n.x, n.y, 60); });
  if (!cands.length) return;
  const n = pick(cands);
  const v = spawnVehicle('police', n.x, n.y, Math.atan2(P.y - n.y, P.x - n.x), { siren: true });
  v.driver = makePed('cop', 0, 0); v.ai = { mode: 'chase' };
}
function arrested() {
  if (G.deadT > 0) return;
  G.deadT = 3.2; G.deadMsg = 'ARRESTED'; G.deadKind = 'police';
  if (G.mission) failMission('You were arrested');
  sfx('fail');
}
function hurtPlayer(d) {
  if (G.deadT > 0 || d <= 0) return;
  if (P.ab.t > 0 && P.id === 'vikram') d *= 0.4;
  P.hp -= d; G.hurt = 0.4; sfx('punch');
  if (P.hp <= 0) { P.hp = 0; G.deadT = 3.2; G.deadMsg = 'HOSPITALISED'; G.deadKind = 'hospital'; if (G.mission) failMission('You were knocked out'); sfx('fail'); }
}
function respawn() {
  const where = G.deadKind === 'police' ? SPECIAL.police.door : SPECIAL.hospital.door;
  if (P.vehicle) exitVehicle(true);
  P.x = where.x; P.y = where.y + 6; P.hp = P.maxHp;
  const fee = Math.min(5000, Math.round(P.cash * 0.1));
  P.cash -= fee; setWanted(0);
  note((G.deadKind === 'police' ? 'Released on bail' : 'Hospital bill') + '  -' + rupees(fee), 'bad');
  for (const p of peds) if (p.hostile && !p.mission) { p.hostile = false; p.state = 'walk'; }
  G.cam.x = P.x; G.cam.y = P.y;
}

// ------------------------------------------------------------------ vehicles: enter / exit
function enterVehicle() {
  let best = null, bd = Infinity;
  for (const v of vehicles) { if (v.wrecked) continue; const d = dist(v, P); if (d < v.radius() + 28 && d < bd) { bd = d; best = v; } }
  if (!best) return false;
  const v = best;
  if (v.driver && v.driver !== 'P') {
    const dr = v.driver;
    if (dr.kind) {
      dr.x = v.x + Math.cos(v.a - Math.PI / 2) * 24; dr.y = v.y + Math.sin(v.a - Math.PI / 2) * 24;
      if (!pedPassable(dr.x, dr.y)) { dr.x = v.x; dr.y = v.y; }
      dr.state = dr.faction === 'cop' ? 'fight' : 'flee'; dr.hostile = dr.faction === 'cop'; dr.fleeFrom = { x: P.x, y: P.y }; dr.timer = 6;
      dr.bubble = { txt: pick(['Arre! Meri gaadi!', 'Chor! Chor!', 'ಕಳ್ಳ!', 'Police ko bulao!']), t: 2.5 };
      peds.push(dr);
    }
    crime(v.type === 'police' ? 2 : 1, v.type === 'police');
  } else if (v.type === 'police') crime(2, true);
  v.driver = 'P'; v.ai = null; v.siren = false; P.vehicle = v;
  if (v.type === 'auto' && !G.mission) note('Auto-rickshaw: press E to start taxi duty', 'info');
  return true;
}
function exitVehicle(force) {
  const v = P.vehicle; if (!v) return;
  if (!force && v.speed > 70) return;
  for (const s of [-1, 1]) {
    const x = v.x + Math.cos(v.a + s * Math.PI / 2) * (VTYPES[v.type].wid / 2 + 10), y = v.y + Math.sin(v.a + s * Math.PI / 2) * (VTYPES[v.type].wid / 2 + 10);
    if (pedPassable(x, y)) { P.x = x; P.y = y; break; }
  }
  v.driver = null; P.vehicle = null; G.focus = false;
  if (G.taxi) { if (G.taxi.pax) { const p = G.taxi.pax; p.x = P.x + 10; p.y = P.y; p.state = 'walk'; p.bubble = { txt: 'Paisa nahi milega!', t: 2.5 }; peds.push(p); } G.taxi = null; note('Taxi duty ended', 'info'); }
}

// ------------------------------------------------------------------ abilities
function abilityPress() {
  const a = P.ab;
  if (P.id === 'meera') { if (!P.vehicle) note('Focus Drive works while driving', 'info'); return; }
  if (a.cd > 0) { note(P.def.ability + ' recharging (' + Math.ceil(a.cd) + 's)', 'info'); return; }
  if (P.id === 'anjali') {
    a.cd = 45; G.signalJam = Math.max(G.signalJam, 20); G.jamLights = Math.max(G.jamLights, 12); sfx('jam');
    if (G.wanted > 0) { setWanted(G.wanted - 1); note('Signal Jam: wanted level -1, CCTV blind', 'good'); } else note('Signal Jam: lights and CCTV hacked', 'good');
    G.flash = 0.35;
  } else if (P.id === 'vikram') {
    a.cd = 40; a.t = 12; note('RAGE', 'good'); sfx('boom');
  } else if (P.id === 'arjun') {
    if (G.wanted === 0) { note('Nothing to talk your way out of', 'info'); return; }
    if (G.wanted > 2) { note('Too hot for Smooth Talk (needs 1-2 stars)', 'bad'); return; }
    if (!copsNear(P.x, P.y, 170)) { note('Get close to a cop to talk', 'info'); return; }
    const cost = 750 * G.wanted;
    if (P.cash < cost) { note('Need ' + rupees(cost) + ' for chai-paani', 'bad'); return; }
    P.cash -= cost; setWanted(0); a.cd = 10; sfx('cash');
    say('Arjun', pick(['Sir, chhoti si galatfehmi thi. Chai-paani?', 'Officer, aap toh family ho.', 'Sir, mere uncle commissioner ke dost hain.']));
    say('Constable', pick(['Theek hai, theek hai. Jao.', 'Agli baar nahi chhodunga.', 'Hmm... chalo nikal.']));
    note('Smooth Talk: bribed ' + rupees(cost), 'good');
  }
}
function updateAbilities(rdt) {
  for (const c of chars) { c.ab.cd = Math.max(0, c.ab.cd - rdt); c.ab.t = Math.max(0, c.ab.t - rdt); if (c.id === 'meera' && !(c === P && G.focus)) c.ab.meter = Math.min(100, c.ab.meter + rdt * 7); }
  if (G.focus) { P.ab.meter -= rdt * 22; if (P.ab.meter <= 0) { P.ab.meter = 0; G.focus = false; } }
  if (G.signalJam > 0) G.signalJam -= rdt;
  if (G.jamLights > 0) G.jamLights -= rdt;
}

// ------------------------------------------------------------------ interactions
function interactables() {
  const out = [];
  if (G.mission) return out;
  for (const m of MISSIONS) if (missionAvailable(m, SAVE)) out.push({ kind: 'mission', m, pos: m.start(), r: 50 });
  const sd = SPECIAL['safe_' + P.id]; out.push({ kind: 'safe', pos: sd.door, r: 40 });
  out.push({ kind: 'dealer', pos: SPECIAL.dealer.door, r: 40 });
  for (const c of chaiSpots) out.push({ kind: 'chai', c, pos: c, r: 36 });
  return out;
}
function nearestInteract() {
  if (P.vehicle) {
    if (P.vehicle.type === 'auto' && !G.mission) return { kind: 'taxi' };
    const near = interactables().filter(i => i.kind === 'mission' && dist(P, i.pos) < 90);
    return near[0] || null;
  }
  let best = null, bd = Infinity;
  for (const i of interactables()) { const d = dist(P, i.pos); if (d < i.r && d < bd) { bd = d; best = i; } }
  return best;
}
function promptFor(i) {
  if (!i) return null;
  switch (i.kind) {
    case 'mission': return i.m.who === 'any' || i.m.who === P.id ? 'E: start "' + i.m.title + '"' : 'This is ' + charById(i.m.who).def.name + "'s mission — switch to them";
    case 'safe': return 'E: safehouse (wardrobe, sleep, save)';
    case 'dealer': return 'E: Malhotra Motors' + (P.id === 'arjun' ? ' (dealer discount)' : '');
    case 'chai': return 'E: buy chai ₹10 (+health)';
    case 'taxi': return G.taxi ? 'E: end taxi duty' : 'E: start taxi duty';
  }
}
function doInteract() {
  const i = nearestInteract(); if (!i) return;
  if (i.kind === 'mission') {
    if (!(i.m.who === 'any' || i.m.who === P.id)) { note('Switch to ' + charById(i.m.who).def.name + ' (hold Tab)', 'info'); return; }
    if (G.wanted > 0) { note('Lose the cops first', 'bad'); return; }
    openMissionCard(i.m);
  } else if (i.kind === 'safe') openSafehouse();
  else if (i.kind === 'dealer') openDealer();
  else if (i.kind === 'chai') {
    const free = P.id === 'vikram' && SAVE.done.includes('redcaps');
    if (!free && P.cash < 10) { note('Not enough cash', 'bad'); return; }
    if (!free) P.cash -= 10;
    P.hp = Math.min(P.maxHp, P.hp + 20); sfx('cash');
    floaters.push({ x: i.c.x, y: i.c.y - 24, t: 1.4, txt: free ? 'Vicky bhai, free!' : pick(['Ek cutting!', 'Garam chai!', 'ಚಹಾ ತಗೊಳ್ಳಿ!']) });
  } else if (i.kind === 'taxi') {
    if (G.taxi) { G.taxi = null; P.vehicle.taxiOn = false; note('Taxi duty ended', 'info'); }
    else { G.taxi = { state: 'seek', t: 0 }; P.vehicle.taxiOn = true; note('Taxi duty: pick up the waving passenger', 'good'); }
  }
}

// ------------------------------------------------------------------ taxi side-missions
const FARE_LINES = ['Bhaiya, meter se chalo!', 'Jaldi, train chhoot jayegi!', 'ಸ್ವಲ್ಪ ಬೇಗ ಹೋಗಿ!', 'Left lena, shortcut hai.', 'AC nahi hai kya?', 'Seafront chalo, please.', 'Gaana band karo bhaiya.'];
function updateTaxi(dt) {
  const tx = G.taxi; if (!tx) return;
  const v = P.vehicle; if (!v || v.type !== 'auto') { G.taxi = null; return; }
  if (tx.state === 'seek') {
    if (!tx.fare || tx.fare.down || !peds.includes(tx.fare)) {
      for (let k = 0; k < 60; k++) {
        const a = rand(0, 6.28), r = rand(380, 800), x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r;
        const t = tileAt(x, y);
        if (t === WALK || t === PROM) { const p = makePed(pick(['office', 'aunty', 'student']), x, y); p.fixed = true; p.talk = ['Auto!', 'Auto! Ruko!', 'ಆಟೋ!']; p.timer = 0; p.fare = true; peds.push(p); tx.fare = p; break; }
      }
    }
    if (tx.fare && dist(v, tx.fare) < 60 && v.speed < 45) {
      peds.splice(peds.indexOf(tx.fare), 1); tx.pax = tx.fare; tx.fare = null;
      const cands = nodes.filter(n => { const d = Math.hypot(n.x - v.x, n.y - v.y); return d > 900 && d < 2400; });
      const n = pick(cands.length ? cands : nodes);
      const dp = nearestRoadPt(n.x + 60, n.y + 60, [WALK, PROM]);
      tx.dest = { x: dp.x, y: dp.y }; tx.d0 = dist(v, tx.dest); tx.timer = tx.d0 / 120 + 18; tx.state = 'ride';
      say('Passenger', pick(FARE_LINES));
    }
  } else if (tx.state === 'ride') {
    tx.timer -= dt;
    if (dist(v, tx.dest) < 80 && v.speed < 45) {
      const pay = Math.round(tx.d0 / 14) + (tx.timer > 0 ? Math.round(rand(40, 160)) : 0);
      P.cash += pay; sfx('cash'); note('Fare ' + rupees(pay) + (tx.timer > 0 ? ' (with tip)' : ''), 'good');
      const p = tx.pax; p.fixed = false; p.fare = false; p.x = tx.dest.x; p.y = tx.dest.y; p.state = 'walk'; p.talk = null; peds.push(p);
      tx.pax = null; tx.state = 'seek';
    }
  }
}

// ------------------------------------------------------------------ world population
function onScreen(x, y, m) {
  const z = G.cam.z, hw = W / 2 / z + (m || 0), hh = H / 2 / z + (m || 0);
  return Math.abs(x - G.cam.x) < hw && Math.abs(y - G.cam.y) < hh;
}
const TRAFFIC_BY = {
  bazaar: ['auto', 'auto', 'scooter', 'scooter', 'sportsbike', 'hatchback', 'auto'],
  docks: ['truck', 'van', 'auto', 'hatchback', 'scooter', 'truck'],
  it: ['hatchback', 'sedan', 'suv', 'sedan', 'scooter', 'sports', 'auto'],
  south: ['auto', 'hatchback', 'sedan', 'scooter', 'suv', 'bus', 'van'],
  sea: ['sedan', 'sports', 'hatchback', 'auto', 'bus', 'suv'],
};
function spawnWorld() {
  const C = G.cam;
  const night = darkness() > 0.4;
  // despawn
  for (let i = vehicles.length - 1; i >= 0; i--) { const v = vehicles[i]; if (!v.persist && !v.mission && v.driver !== 'P' && Math.hypot(v.x - C.x, v.y - C.y) > 2000) vehicles.splice(i, 1); }
  for (let i = peds.length - 1; i >= 0; i--) { const p = peds[i]; if ((!p.mission && !p.fare && Math.hypot(p.x - C.x, p.y - C.y) > 1600) || (p.down && p.timer < 0 && !p.mission)) peds.splice(i, 1); }
  for (let i = dogs.length - 1; i >= 0; i--) if (Math.hypot(dogs[i].x - C.x, dogs[i].y - C.y) > 1600) dogs.splice(i, 1);
  for (let i = crickets.length - 1; i >= 0; i--) if (Math.hypot(crickets[i].x1 - C.x, crickets[i].y - C.y) > 1500) crickets.splice(i, 1);
  // traffic
  const tTarget = (night ? 12 : 22) * (G.rain > 0.5 ? 0.8 : 1);
  const tCount = vehicles.filter(v => v.ai && v.ai.mode === 'traffic' && Math.hypot(v.x - C.x, v.y - C.y) < 1700).length;
  for (let k = 0; k < 3 && tCount + k < tTarget; k++) {
    const n = pick(nodes); if (!n.edges.length) continue;
    const e = pick(n.edges);
    const u = rand(0.2, 0.8), x = n.x + (e.to.x - n.x) * u, y = n.y + (e.to.y - n.y) * u;
    const d = Math.hypot(x - C.x, y - C.y);
    if (d < 650 || d > 1500 || onScreen(x, y, 80)) continue;
    const len = Math.hypot(e.to.x - n.x, e.to.y - n.y), ux = (e.to.x - n.x) / len, uy = (e.to.y - n.y) / len;
    const off = e.line.w >= 3 ? 24 : 15, sx = x + uy * off, sy = y - ux * off;
    if (vehicles.some(o => Math.hypot(o.x - sx, o.y - sy) < 70)) continue;
    const dist_ = districtAt(Math.floor(x / T), Math.floor(y / T)).id;
    let type = e.line.type === LANE ? pick(['auto', 'auto', 'scooter', 'scooter', 'sportsbike']) : e.line.type === FLY ? pick(['sedan', 'hatchback', 'suv', 'bus', 'truck', 'sports', 'van']) : pick(TRAFFIC_BY[dist_]);
    if (Math.random() < 0.07) type = 'police';
    const v = spawnVehicle(type, sx, sy, Math.atan2(uy, ux));
    v.ai = { mode: 'traffic', from: n, to: e.to, line: e.line };
    v.driver = makePed(type === 'police' ? 'cop' : type === 'auto' ? 'autodriver' : pick(['office', 'student', 'vendor', 'autodriver']), 0, 0);
    const sp = v.spec.max * 0.3; v.vx = ux * sp; v.vy = uy * sp;
  }
  // pedestrians
  const pTarget = (night ? 22 : 42) * (G.rain > 0.5 ? 0.7 : 1);
  const pCount = peds.filter(p => !p.down && Math.hypot(p.x - C.x, p.y - C.y) < 1300).length;
  for (let k = 0; k < 6 && pCount + k < pTarget; k++) {
    const a = rand(0, 6.28), r = rand(550, 1100), x = C.x + Math.cos(a) * r, y = C.y + Math.sin(a) * r;
    const t = tileAt(x, y);
    if (!(t === WALK || t === PROM || t === LANE || t === DOCK || t === YARD) || onScreen(x, y, 40)) continue;
    const did = districtAt(Math.floor(x / T), Math.floor(y / T)).id;
    const p = makePed(pick(PED_KINDS[did]), x, y); pedChooseTarget(p); peds.push(p);
  }
  // street dogs
  if (dogs.length < 7) for (let k = 0; k < 2; k++) {
    const a = rand(0, 6.28), r = rand(500, 1000), x = C.x + Math.cos(a) * r, y = C.y + Math.sin(a) * r;
    const t = tileAt(x, y);
    if ((t === WALK || t === LANE || t === DOCK || t === YARD || t === SAND) && !onScreen(x, y, 30)) dogs.push(makeDog(x, y));
  }
  // cricket in lanes (daytime, no rain)
  if (!night && G.rain < 0.4) for (const s of cricketSpots) {
    if (crickets.some(k => k.spot === s)) continue;
    const d = Math.hypot((s.x1 + s.x2) / 2 - C.x, s.y - C.y);
    if (d < 1100 && d > 500) crickets.push(makeCricket(s));
  }
  if ((night || G.rain > 0.5)) for (let i = crickets.length - 1; i >= 0; i--) { const k = crickets[i]; if (!onScreen(k.x1, k.y, 100)) crickets.splice(i, 1); }
  // gang loiterers
  G.gangT -= 1;
  if (G.gangT <= 0 && G.started) {
    G.gangT = 4;
    const did = districtAt(Math.floor(C.x / T), Math.floor(C.y / T)).id;
    if (did === 'bazaar' || did === 'docks') {
      const kind = did === 'bazaar' ? 'laal' : 'koli';
      const n = peds.filter(p => p.faction === kind && !p.down && Math.hypot(p.x - C.x, p.y - C.y) < 1300).length;
      if (n < 4) for (let k = 0; k < 30; k++) {
        const a = rand(0, 6.28), r = rand(500, 900), x = C.x + Math.cos(a) * r, y = C.y + Math.sin(a) * r;
        if (tileAt(x, y) !== WALK || onScreen(x, y, 30)) continue;
        for (let i = 0; i < 3; i++) {
          const p = makePed(kind, x + rand(-14, 14), y + rand(-14, 14));
          p.fixed = true; p.face = Math.atan2(y - p.y, x - p.x) || rand(0, 6); p.talk = BUBBLES[kind === 'laal' ? 'gang_laal' : 'gang_koli']; p.timer = rand(1, 6);
          if (pedPassable(p.x, p.y)) peds.push(p);
        }
        break;
      }
    }
  }
}

// ------------------------------------------------------------------ physics interactions
function collisions(dt) {
  for (let i = 0; i < vehicles.length; i++) {
    const a = vehicles[i];
    for (let j = i + 1; j < vehicles.length; j++) {
      const b = vehicles[j];
      const ra = a.radius(), rb = b.radius(), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= ra + rb || d === 0) continue;
      const nx = dx / d, ny = dy / d, ov = ra + rb - d, ma = a.spec.mass, mb = b.spec.mass;
      a.x -= nx * ov * mb / (ma + mb); a.y -= ny * ov * mb / (ma + mb); b.x += nx * ov * ma / (ma + mb); b.y += ny * ov * ma / (ma + mb);
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) {
        const imp = -1.3 * rv / (1 / ma + 1 / mb);
        a.vx -= imp / ma * nx; a.vy -= imp / ma * ny; b.vx += imp / mb * nx; b.vy += imp / mb * ny;
        const hit = -rv;
        if (hit > 70) { a.damage(hit * 0.12 * mb / ma, true); b.damage(hit * 0.12 * ma / mb, true); }
        if (hit > 40 && (a.driver === 'P' || b.driver === 'P')) {
          const o = a.driver === 'P' ? b : a;
          if (o.type === 'police' && o.driver) crime(1, true);
          if (o.ai && o.ai.mode === 'traffic') { o.ai.panic = 3; if (Math.random() < 0.6) honk(o); }
          for (let k = 0; k < 5; k++) particles.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: rand(-80, 80), vy: rand(-80, 80), life: 0.3, max: 0.3, r: 2, c: 'spark' });
        }
      }
    }
  }
  // player car vs pedestrians and dogs
  const v = P.vehicle;
  if (v && v.speed > 35) {
    const r = v.radius() + 5;
    for (const p of peds) {
      if (p.down || dist(p, v) > r) continue;
      const dmg = v.speed * 0.4;
      const a = Math.atan2(p.y - v.y, p.x - v.x);
      p.x += Math.cos(a) * 18; p.y += Math.sin(a) * 18;
      const wasCop = p.faction === 'cop';
      if (p.faction !== 'civ' && !p.hostile) { p.hostile = true; aggroFaction(p); }
      hurtPed(p, dmg, 'car'); v.damage(3); sfx('crash');
      if (p.faction === 'civ') { crime(1); panicAround(p.x, p.y, 260); }
      if (wasCop) crime(2, true);
    }
    for (const d of dogs) if (dist(d, v) < r + 4) { d.state = 'flee'; d.timer = 2; d.x += Math.cos(v.a + 1.5) * 20; d.y += Math.sin(v.a + 1.5) * 20; }
  }
  // any vehicle vs player on foot
  if (!P.vehicle && G.deadT <= 0) for (const o of vehicles) {
    if (o.speed < 70) continue;
    if (dist(o, P) < o.radius() + 5) { hurtPlayer(o.speed * 0.08); const a = Math.atan2(P.y - o.y, P.x - o.x); const nx = P.x + Math.cos(a) * 24, ny = P.y + Math.sin(a) * 24; if (pedPassable(nx, ny)) { P.x = nx; P.y = ny; } }
  }
  // NPC cars gently push peds out of the way
  for (const o of vehicles) { if (o.driver === 'P' || o.speed < 5) continue; for (const p of peds) { if (p.down) continue; const d = dist(o, p); if (d < o.radius()) { const a = Math.atan2(p.y - o.y, p.x - o.x); movePed(p, Math.cos(a) * 60 * dt, Math.sin(a) * 60 * dt); } } }
}
function aggroFaction(p) {
  if (p.faction === 'civ') return;
  for (const q of peds) if (q.faction === p.faction && !q.down && dist(q, p) < 320 && q.faction !== 'cop') { q.hostile = true; q.state = 'fight'; q.fixed = false; }
}

// ------------------------------------------------------------------ player update
function inputVec() {
  let x = 0, y = 0;
  if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) y -= 1; if (keys.KeyS || keys.ArrowDown) y += 1;
  if (Math.abs(touch.jx) > 0.15 || Math.abs(touch.jy) > 0.15) { x = touch.jx; y = touch.jy; }
  return { x, y };
}
function punch() {
  if (P.vehicle || P.punch > 0 || G.deadT > 0) return;
  P.punch = 0.25; sfx('punch');
  const rage = P.id === 'vikram' && P.ab.t > 0;
  let best = null, bd = 34;
  for (const p of peds) {
    if (p.down || p.immune) continue;
    const d = dist(p, P); if (d > bd) continue;
    const a = Math.atan2(p.y - P.y, p.x - P.x); if (Math.abs(angDiff(P.a, a)) > 1.2) continue;
    best = p; bd = d;
  }
  if (!best) return;
  const p = best, dmg = (P.id === 'vikram' ? 16 : 11) * (rage ? 2.6 : 1);
  const a = Math.atan2(p.y - P.y, p.x - P.x); movePed(p, Math.cos(a) * (rage ? 26 : 10), Math.sin(a) * (rage ? 26 : 10));
  const cop = p.faction === 'cop';
  if (p.faction !== 'civ' && !cop) aggroFaction(p);
  hurtPed(p, dmg, 'punch');
  G.shake = Math.max(G.shake, rage ? 5 : 2);
  if (p.faction === 'civ') { crime(1); panicAround(p.x, p.y, 200); }
  if (cop) { crime(p.down ? 3 : 2, true); p.hostile = true; p.state = 'fight'; }
}
function updatePlayer(rdt, dt) {
  P.punch = Math.max(0, P.punch - dt);
  if (G.deadT > 0) return;
  const iv = inputVec();
  const grip = 1 - 0.38 * G.rain;
  if (P.vehicle) {
    const v = P.vehicle;
    let th = -iv.y, st = iv.x;
    if (touch.jy || touch.jx) { th = clamp(-touch.jy * 1.4, -1, 1); st = clamp(touch.jx * 1.3, -1, 1); }
    const hand = keys.Space || touch.b;
    const pdt = G.focus ? rdt * 0.85 : dt;
    v.control(th, st, hand, pdt, grip);
    v.move(pdt);
    P.x = v.x; P.y = v.y; P.a = v.a;
    if (engine && G.sound) { engine.g.gain.value = 0.025; engine.o.frequency.value = 40 + Math.abs(v.fwd) * 0.35; }
  } else {
    if (engine) engine.g.gain.value = 0;
    const m = Math.hypot(iv.x, iv.y);
    if (m > 0.1) {
      const run = keys.ShiftLeft || keys.ShiftRight || m > 0.85 && (touch.jx || touch.jy);
      const sp = (run ? 150 : 92) * (P.ab.t > 0 && P.id === 'vikram' ? 1.1 : 1);
      P.a = Math.atan2(iv.y, iv.x);
      const dx = iv.x / Math.max(1, m) * sp * dt, dy = iv.y / Math.max(1, m) * sp * dt;
      const r = 6;
      if (pedPassable(P.x + dx + Math.sign(dx) * r, P.y)) P.x += dx;
      if (pedPassable(P.x, P.y + dy + Math.sign(dy) * r)) P.y += dy;
      P.walk += dt * (run ? 16 : 11);
    }
  }
  if (P.hp < P.maxHp && !G.mission && G.wanted === 0) P.hp = Math.min(P.maxHp, P.hp + rdt * 0.8);
}

// ------------------------------------------------------------------ time & weather
function darkness() {
  const c = G.clock;
  let d;
  if (c < 5 * 60) d = 1; else if (c < 7 * 60) d = 1 - (c - 300) / 120; else if (c < 17.5 * 60) d = 0; else if (c < 20 * 60) d = (c - 1050) / 150; else d = 1;
  return clamp(d, 0, 1) * 0.62 + G.rain * 0.1;
}
function updateWeather(dt) {
  G.weatherT -= dt;
  if (G.weatherT <= 0) {
    const nxt = { clear: 'cloudy', cloudy: G.lastW === 'rain' ? 'clear' : 'rain', rain: 'cloudy' }[G.weather];
    G.lastW = G.weather; G.weather = nxt;
    G.weatherT = { clear: rand(150, 240), cloudy: rand(30, 50), rain: rand(100, 170) }[nxt];
    G.rainTarget = { clear: 0, cloudy: 0.15, rain: 1 }[nxt];
    if (nxt === 'rain') note('Monsoon rain rolling in', 'info');
  }
  G.rain += clamp(G.rainTarget - G.rain, -dt * 0.08, dt * 0.08);
  if (G.rain > 0.85 && Math.random() < dt * 0.04) { G.lightning = 0.25; setTimeout(() => tone(60, 1.2, 'sawtooth', 0.04, 30), 400); }
  if (G.lightning > 0) G.lightning -= dt;
}

// ------------------------------------------------------------------ main update
let last = performance.now(), attractT = 0;
function update(rdt) {
  G.focus = !!(P.id === 'meera' && P.vehicle && (keys.KeyQ || touch.q) && P.ab.meter > 0 && G.deadT <= 0);
  const ts = G.wheel ? 0.15 : G.focus ? 0.4 : 1;
  const dt = rdt * ts;
  G.time += dt; G.clock = (G.clock + dt * 2) % 1440;
  updateWeather(dt); updateAbilities(rdt);
  updatePlayer(rdt, dt);
  const grip = 1 - 0.38 * G.rain;
  for (const v of vehicles) {
    if (v.driver === 'P') continue;
    if (v.ai && v.driver && !v.wrecked) aiDrive(v, dt, grip); else v.control(0, 0, true, dt, grip);
    v.move(dt);
  }
  collisions(dt);
  for (const p of peds) updatePed(p, dt);
  for (const d of dogs) updateDog(d, dt);
  for (const k of crickets) updateCricket(k, dt);
  updateWanted(dt);
  updateMission(dt);
  updateTaxi(dt);
  G.spawnT -= rdt; if (G.spawnT <= 0) { G.spawnT = 1; spawnWorld(); }
  if (G.deadT > 0) { G.deadT -= rdt; if (G.deadT <= 0) respawn(); }
  if (G.hurt > 0) G.hurt -= rdt;
  if (G.flash > 0) G.flash -= rdt;
  G.shake *= Math.pow(0.02, rdt);
  updateCam(rdt);
  G.routeT -= rdt; if (G.routeT <= 0) { G.routeT = 1; const tg = missionTarget() || G.wp; G.route = tg ? findPath(nearestNode(P.x, P.y), nearestNode(tg.x, tg.y)) : []; }
  if (!G.prompt) G.prompt = promptFor(nearestInteract());
  SAVE.clock = G.clock;
}
function stepCommon(rdt) {
  for (const p of particles) { p.x += p.vx * rdt; p.y += p.vy * rdt; p.life -= rdt; }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
  if (particles.length > 500) particles.splice(0, particles.length - 500);
  for (const f of floaters) { f.t -= rdt; f.y -= rdt * 14; }
  for (let i = floaters.length - 1; i >= 0; i--) if (floaters[i].t <= 0) floaters.splice(i, 1);
  for (const n of G.notes) n.t -= rdt; G.notes = G.notes.filter(n => n.t > 0);
  if (G.subs.length) { G.subs[0].t -= rdt; if (G.subs[0].t <= 0) G.subs.shift(); }
}
function baseZoom() { return clamp(Math.min(W, H) / 980, 0.5, 0.95); }
function updateCam(rdt) {
  const v = P.vehicle;
  let tx = P.x, ty = P.y, tz = baseZoom();
  if (v) { tx += v.vx * 0.45; ty += v.vy * 0.45; tz *= 1 - Math.min(0.32, v.speed / 900); }
  if (G.switchFx) {
    const s = G.switchFx; s.t += rdt;
    const u = s.t;
    if (u < 0.45) { G.cam.z = s.z + (0.3 - s.z) * (u / 0.45); }
    else if (u < 1.1) { const k = (u - 0.45) / 0.65, e = k * k * (3 - 2 * k); G.cam.x = s.fx + (tx - s.fx) * e; G.cam.y = s.fy + (ty - s.fy) * e; G.cam.z = 0.3; }
    else if (u < 1.5) { G.cam.x = tx; G.cam.y = ty; G.cam.z = 0.3 + (tz - 0.3) * ((u - 1.1) / 0.4); }
    else G.switchFx = null;
    return;
  }
  const k = 1 - Math.pow(0.004, rdt);
  G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k; G.cam.z += (tz - G.cam.z) * (1 - Math.pow(0.1, rdt));
}
function attract(rdt) {
  attractT += rdt;
  G.time += rdt; G.clock = (G.clock + rdt * 4) % 1440;
  updateWeather(rdt);
  const grip = 1 - 0.38 * G.rain;
  for (const v of vehicles) { if (v.ai && v.driver && !v.wrecked) aiDrive(v, rdt, grip); else v.control(0, 0, true, rdt, grip); v.move(rdt); }
  collisions(rdt);
  for (const p of peds) updatePed(p, rdt);
  for (const d of dogs) updateDog(d, rdt);
  for (const k of crickets) updateCricket(k, rdt);
  const path = [[60, 119.5], [190, 119.5]];
  const u = (Math.sin(attractT * 0.02 - 1.2) + 1) / 2;
  G.cam.x = (path[0][0] + (path[1][0] - path[0][0]) * u) * T; G.cam.y = 117 * T; G.cam.z = baseZoom() * 0.85;
  G.spawnT -= rdt; if (G.spawnT <= 0) { G.spawnT = 1; spawnWorld(); }
}

// ------------------------------------------------------------------ rendering
const RAIN = Array.from({ length: 320 }, () => ({ x: Math.random(), y: Math.random(), s: rand(0.6, 1) }));
function render() {
  const z = G.cam.z, sx = (Math.random() - 0.5) * G.shake, sy = (Math.random() - 0.5) * G.shake;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#17607a'; ctx.fillRect(0, 0, W, H);
  const camX = G.cam.x + sx, camY = G.cam.y + sy;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - camX * z), DPR * (H / 2 - camY * z));
  const vx0 = camX - W / 2 / z, vy0 = camY - H / 2 / z, vx1 = camX + W / 2 / z, vy1 = camY + H / 2 / z;
  const view = { x0: vx0, y0: vy0, x1: vx1, y1: vy1 };
  const inV = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
  // ground chunks
  for (let cy = Math.max(0, Math.floor(vy0 / CHPX)); cy <= Math.min(Math.ceil(MH / CH) - 1, Math.floor(vy1 / CHPX)); cy++)
    for (let cx = Math.max(0, Math.floor(vx0 / CHPX)); cx <= Math.min(Math.ceil(MW / CH) - 1, Math.floor(vx1 / CHPX)); cx++)
      ctx.drawImage(getChunk(cx, cy), cx * CHPX, cy * CHPX);
  // water glints
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5;
  for (let ty = Math.max(0, Math.floor(vy0 / T)); ty <= Math.min(MH - 1, Math.floor(vy1 / T)); ty++)
    for (let tx = Math.max(0, Math.floor(vx0 / T)); tx <= Math.min(MW - 1, Math.floor(vx1 / T)); tx++) {
      if (tget(tx, ty) !== WATER) continue; const h = hash2(tx, ty); if (h < 0.55) continue;
      const ox = Math.sin(G.time * 1.2 + h * 20) * 6;
      ctx.beginPath(); ctx.moveTo(tx * T + 6 + ox, ty * T + h * 24 + 4); ctx.lineTo(tx * T + 16 + ox, ty * T + h * 24 + 4); ctx.stroke();
    }
  // boats at the docks
  for (const py of [9, 27, 45, 64, 84, 104]) { const bx = 6 * T + Math.sin(G.time * 0.6 + py) * 3, by = (py - 1.3) * T; if (inV(bx, by, 80)) drawBoat(bx, by, py); }
  // wet sheen
  if (G.rain > 0.3) { ctx.fillStyle = `rgba(70,90,120,${0.12 * G.rain})`; ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0); }
  // traffic lights & CCTV
  for (const n of nodes) if (n.light && inV(n.x, n.y, 80)) drawSignal(n);
  for (const c of cctvs) if (inV(c.x, c.y, 40)) drawCCTV(c);
  // chai stalls
  for (const c of chaiSpots) if (inV(c.x, c.y, 40)) drawChai(ctx, c, G.time);
  // markers
  drawMarkers(inV);
  for (const d of dogs) if (inV(d.x, d.y, 20)) drawDog(ctx, d);
  for (const p of peds) if (p.down && inV(p.x, p.y, 20)) drawPerson(ctx, p, G.time);
  for (const k of crickets) if (inV(k.x1, k.y, 300)) drawCricket(ctx, k);
  for (const p of peds) if (!p.down && inV(p.x, p.y, 20)) { drawPerson(ctx, p, G.time); if (p.hit > 0) { ctx.fillStyle = 'rgba(255,60,60,.5)'; ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 7); ctx.fill(); } }
  for (const c of chars) if (!c.vehicle && inV(c.x, c.y, 20) && (c === P ? G.deadT <= 0 || true : true)) drawPerson(ctx, { x: c.x, y: c.y, a: c.a, look: charLook(c.def, c.outfit), walk: c.walk, punch: c.punch, down: c === P && G.deadT > 0 }, G.time);
  if (P.id === 'vikram' && P.ab.t > 0 && !P.vehicle) { ctx.strokeStyle = `rgba(255,80,0,${0.5 + Math.sin(G.time * 12) * 0.3})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(P.x, P.y, 15, 0, 7); ctx.stroke(); }
  const night = darkness() > 0.35;
  for (const v of vehicles) if (inV(v.x, v.y, 60)) {
    drawVehicle(ctx, v, G.time, night);
    if (VTYPES[v.type].kind === 'bike' && v.driver) {
      const lk = v.driver === 'P' ? charLook(P.def, P.outfit) : v.driver.look;
      drawPerson(ctx, { x: v.x - Math.cos(v.a) * 2, y: v.y - Math.sin(v.a) * 2, a: v.a, look: Object.assign({}, lk, { backpack: lk.backpack }), walk: 0 }, G.time);
      if (v.driver !== 'P' || P.id !== 'meera') { ctx.fillStyle = v.driver === 'P' ? '#222' : '#333'; ctx.beginPath(); ctx.arc(v.x - Math.cos(v.a) * 1, v.y - Math.sin(v.a) * 1, 5, 0, 7); ctx.fill(); }
    }
  }
  // lamp posts and festival strings (unlit)
  for (const l of lamps) if (inV(l.x, l.y, 20)) { ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(l.x, l.y, 3, 0, 7); ctx.fill(); ctx.fillStyle = l.sea ? '#f8f3e3' : '#ddd'; ctx.beginPath(); ctx.arc(l.x, l.y, 1.8, 0, 7); ctx.fill(); }
  ctx.lineWidth = 1;
  for (const f of festLines) if (inV(f.x1, f.y1, 60)) drawFest(f, false);
  // particles
  for (const p of particles) {
    if (!inV(p.x, p.y, 20)) continue;
    const u = p.life / p.max;
    if (p.c === 'smoke') { ctx.fillStyle = `rgba(80,80,80,${0.35 * u})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (2 - u), 0, 7); ctx.fill(); }
    else if (p.c === 'steam') { ctx.fillStyle = `rgba(255,255,255,${0.4 * u})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (2 - u), 0, 7); ctx.fill(); }
    else if (p.c === 'fire') { ctx.fillStyle = `rgba(255,${120 + 100 * u | 0},30,${u})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * u, 0, 7); ctx.fill(); }
    else if (p.c === 'tyre') { ctx.fillStyle = `rgba(20,20,20,${0.4 * u})`; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
    else if (p.c === 'spark') { ctx.fillStyle = `rgba(120,240,255,${u})`; ctx.fillRect(p.x - 1, p.y - 1, 3, 3); }
    else if (p.c === 'splash') { ctx.strokeStyle = `rgba(200,220,255,${0.6 * u})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x, p.y, (1 - u) * 6 + 1, 0, 7); ctx.stroke(); }
    else { ctx.fillStyle = `rgba(255,255,255,${u})`; ctx.fillRect(p.x - 1, p.y - 1, 2, 2); }
  }
  // rain splashes on the ground
  if (G.rain > 0.3) for (let i = 0; i < 6 * G.rain; i++) particles.push({ x: rand(vx0, vx1), y: rand(vy0, vy1), vx: 0, vy: 0, life: 0.35, max: 0.35, r: 1, c: 'splash' });
  // speech bubbles & floaters
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of peds) if (p.bubble && !p.down && inV(p.x, p.y, 60)) bubble(p.x, p.y - 18, p.bubble.txt);
  for (const k of crickets) for (const p of k.kids) if (p.bubble) bubble(p.x, p.y - 16, p.bubble.txt);
  for (const f of floaters) if (inV(f.x, f.y, 60)) { ctx.globalAlpha = Math.min(1, f.t); bubble(f.x, f.y, f.txt); ctx.globalAlpha = 1; }
  // night lighting
  const dk = darkness();
  if (dk > 0.02) renderNight(dk, view, inV);
  // world-space target chevron
  const tg = missionTarget() || G.wp;
  if (tg && G.started && inV(tg.x, tg.y, 0)) {
    const b = Math.sin(G.time * 5) * 4;
    ctx.fillStyle = '#ffd60a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tg.x, tg.y - 22 + b); ctx.lineTo(tg.x - 10, tg.y - 36 + b); ctx.lineTo(tg.x + 10, tg.y - 36 + b); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // screen-space effects
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (G.rain > 0.05) {
    ctx.strokeStyle = `rgba(190,210,235,${0.45 * G.rain})`; ctx.lineWidth = 1;
    ctx.beginPath();
    const n = Math.floor(RAIN.length * G.rain);
    for (let i = 0; i < n; i++) { const r = RAIN[i]; r.y += 0.03 * r.s; r.x += 0.006 * r.s; if (r.y > 1) { r.y -= 1; r.x = Math.random(); } if (r.x > 1) r.x -= 1; const x = r.x * W, y = r.y * H; ctx.moveTo(x, y); ctx.lineTo(x - 5 * r.s, y - 16 * r.s); }
    ctx.stroke();
    ctx.fillStyle = `rgba(40,60,85,${0.14 * G.rain})`; ctx.fillRect(0, 0, W, H);
  }
  if (G.lightning > 0) { ctx.fillStyle = `rgba(230,240,255,${G.lightning * 2})`; ctx.fillRect(0, 0, W, H); }
  if (G.focus) { ctx.fillStyle = 'rgba(214,40,40,.12)'; ctx.fillRect(0, 0, W, H); vignette('rgba(120,0,0,.55)'); }
  if (P.ab.t > 0 && P.id === 'vikram') vignette('rgba(255,70,0,.35)');
  if (G.hurt > 0) vignette(`rgba(200,0,0,${G.hurt})`);
  if (G.flash > 0) { ctx.fillStyle = `rgba(150,80,255,${G.flash})`; ctx.fillRect(0, 0, W, H); }
  if (G.signalJam > 0 && G.started) { ctx.fillStyle = 'rgba(123,44,191,.08)'; for (let i = 0; i < 6; i++) ctx.fillRect(0, (G.time * 300 + i * 137) % H, W, 2); }
  if (G.started) drawHUD();
}
function vignette(col) {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, col); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function bubble(x, y, txt) {
  ctx.font = `600 10px ${FONT}`;
  const w = ctx.measureText(txt).width + 10;
  ctx.fillStyle = 'rgba(255,255,255,.92)'; rrect(ctx, x - w / 2, y - 8, w, 15, 6); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 3, y + 6); ctx.lineTo(x, y + 11); ctx.lineTo(x + 3, y + 6); ctx.fill();
  ctx.fillStyle = '#222'; ctx.fillText(txt, x, y);
}
function drawBoat(x, y, py) {
  const cols = ['#1d3557', '#e63946', '#2a9d8f', '#ffb703', '#6a4c93', '#f77f00'];
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(4, 4, 70, 14, 0, 0, 7); ctx.fill();
  ctx.fillStyle = cols[py % 6]; ctx.beginPath(); ctx.moveTo(-70, 0); ctx.quadraticCurveTo(-40, -15, 60, -12); ctx.lineTo(76, 0); ctx.lineTo(60, 12); ctx.quadraticCurveTo(-40, 15, -70, 0); ctx.fill();
  ctx.fillStyle = '#f1e3c6'; ctx.fillRect(-20, -8, 40, 16);
  ctx.fillStyle = cols[(py + 2) % 6]; ctx.fillRect(-60, -2, 120, 3);
  ctx.strokeStyle = '#6b4226'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(30, -20); ctx.stroke();
  const fl = ['#e63946', '#ffb703', '#2a9d8f', '#f1faee'];
  for (let i = 0; i < 4; i++) { ctx.fillStyle = fl[i]; ctx.beginPath(); ctx.moveTo(30, -20 + i * 3); ctx.lineTo(38 + Math.sin(G.time * 5 + i) * 2, -19 + i * 3); ctx.lineTo(30, -18 + i * 3); ctx.fill(); }
  ctx.restore();
}
function drawSignal(n) {
  const ph = Math.floor(G.time / 9) % 2, inPhase = (G.time % 9) > 1.2, jam = G.jamLights > 0;
  const vG = !jam && inPhase && ph === 0, hG = !jam && inPhase && ph === 1;
  for (const [dx, dy, vert] of [[-58, -58, true], [58, 58, true], [58, -58, false], [-58, 58, false]]) {
    const x = n.x + dx, y = n.y + dy; const g = vert ? vG : hG;
    ctx.fillStyle = '#222'; rrect(ctx, x - 4, y - 9, 8, 18, 2); ctx.fill();
    ctx.fillStyle = !g ? (jam && (G.time * 4 | 0) % 2 ? '#550000' : '#ff3b30') : '#3b0d0d'; ctx.beginPath(); ctx.arc(x, y - 4, 2.6, 0, 7); ctx.fill();
    ctx.fillStyle = g ? '#30d158' : '#0d2b14'; ctx.beginPath(); ctx.arc(x, y + 4, 2.6, 0, 7); ctx.fill();
  }
}
function drawCCTV(c) {
  ctx.fillStyle = '#444'; ctx.fillRect(c.x - 1.5, c.y - 1.5, 3, 3);
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(G.time * 0.4 + c.x);
  ctx.fillStyle = '#ddd'; ctx.fillRect(-3, -3, 11, 6); ctx.fillStyle = '#333'; ctx.fillRect(7, -2, 3, 4);
  if (G.signalJam <= 0 && G.wanted > 0 && G.started) { ctx.fillStyle = 'rgba(255,40,40,.08)'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.arc(8, 0, 120, -0.4, 0.4); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = G.signalJam > 0 ? '#555' : ((G.time * 2 | 0) % 2 ? '#ff3b30' : '#600'); ctx.beginPath(); ctx.arc(c.x, c.y, 1.6, 0, 7); ctx.fill();
}
function drawFest(f, lit) {
  const n = Math.max(4, Math.round(Math.hypot(f.x2 - f.x1, f.y2 - f.y1) / 7));
  const cols = ['#ff006e', '#ffbe0b', '#3a86ff', '#06d6a0', '#fb5607', '#8338ec'];
  if (!lit) { ctx.strokeStyle = 'rgba(40,40,40,.35)'; ctx.lineWidth = 0.8; ctx.beginPath(); }
  for (let i = 0; i <= n; i++) {
    const u = i / n, sag = Math.sin(u * Math.PI) * 8;
    const x = f.x1 + (f.x2 - f.x1) * u + (f.y1 === f.y2 ? 0 : sag), y = f.y1 + (f.y2 - f.y1) * u + (f.y1 === f.y2 ? sag : 0);
    if (!lit) { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); continue; }
    const on = ((i + Math.floor(G.time * 4 + f.s * 10)) % 3) !== 0;
    if (!on) continue;
    const c = cols[(i + Math.floor(f.s * 6)) % cols.length];
    ctx.fillStyle = c; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill();
  }
  if (!lit) ctx.stroke();
}
function renderNight(dk, view, inV) {
  const lw = lightC.width, lh = lightC.height, z = G.cam.z;
  const toL = (x, y) => [((x - view.x0) / (view.x1 - view.x0)) * lw, ((y - view.y0) / (view.y1 - view.y0)) * lh];
  const sc = lw / (view.x1 - view.x0);
  lctx.globalCompositeOperation = 'source-over'; lctx.clearRect(0, 0, lw, lh);
  lctx.fillStyle = `rgba(8,12,38,${dk})`; lctx.fillRect(0, 0, lw, lh);
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => { const [lx, ly] = toL(x, y), rr = r * sc; const g = lctx.createRadialGradient(lx, ly, 0, lx, ly, rr); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); lctx.fillStyle = g; lctx.fillRect(lx - rr, ly - rr, rr * 2, rr * 2); };
  for (const l of lamps) if (inV(l.x, l.y, 120)) hole(l.x, l.y, l.sea ? 80 : 95, 0.85);
  for (const c of chaiSpots) if (inV(c.x, c.y, 80)) hole(c.x, c.y, 55, 0.8);
  for (const f of festLines) if (inV(f.x1, f.y1, 60)) hole((f.x1 + f.x2) / 2, (f.y1 + f.y2) / 2, 40, 0.5);
  for (const n of nodes) if (n.light && inV(n.x, n.y, 100)) hole(n.x, n.y, 70, 0.4);
  for (const v of vehicles) if (inV(v.x, v.y, 220) && v.driver && !v.wrecked) {
    const L = VTYPES[v.type].len;
    for (let k = 1; k <= 3; k++) hole(v.x + Math.cos(v.a) * (L / 2 + 30 * k), v.y + Math.sin(v.a) * (L / 2 + 30 * k), 26 + k * 10, 0.55);
    if (v.siren) hole(v.x, v.y, 70, 0.5);
  }
  if (!P.vehicle) hole(P.x, P.y, 60, 0.45);
  ctx.save(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(lightC, 0, 0, W, H); ctx.restore();
  // lit windows and glows on top
  ctx.globalCompositeOperation = 'lighter';
  for (const b of blds) {
    const x = b.x * T, y = b.y * T, w = b.w * T, h = b.h * T;
    if (x > view.x1 || x + w < view.x0 || y > view.y1 || y + h < view.y0) continue;
    if (b.kind === 'container') continue;
    ctx.fillStyle = b.kind === 'tower' ? `rgba(140,200,255,${dk * 0.5})` : `rgba(255,200,90,${dk * 0.55})`;
    const step = b.kind === 'tower' ? 12 : 16;
    for (let i = x + 4; i < x + w - 6; i += step) for (let j = y + 4; j < y + h - 6; j += step) {
      if (hash2(i * 7 + b.id, j * 3) > (b.kind === 'tower' ? 0.55 : 0.78)) ctx.fillRect(i, j, 6, 4);
    }
  }
  for (const l of lamps) if (inV(l.x, l.y, 30)) { ctx.fillStyle = `rgba(255,220,150,${dk * 0.8})`; ctx.beginPath(); ctx.arc(l.x, l.y, 6, 0, 7); ctx.fill(); }
  for (const f of festLines) if (inV(f.x1, f.y1, 60)) drawFest(f, true);
  for (const v of vehicles) if (v.siren && inV(v.x, v.y, 80)) { const fl = (G.time * 6 | 0) % 2; ctx.fillStyle = fl ? 'rgba(255,40,40,.35)' : 'rgba(40,90,255,.35)'; ctx.beginPath(); ctx.arc(v.x, v.y, 34, 0, 7); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
}
function drawMarkers(inV) {
  if (!G.started) return;
  const t = G.time;
  if (!G.mission) for (const m of MISSIONS) {
    if (!missionAvailable(m, SAVE)) continue;
    const p = m.start(); if (!inV(p.x, p.y, 60)) continue;
    const mine = m.who === 'any' || m.who === P.id;
    const col = m.who === 'any' ? '#ffd60a' : charById(m.who).def.color;
    ctx.globalAlpha = mine ? 1 : 0.45;
    ctx.fillStyle = col; ctx.globalAlpha *= 0.25; ctx.beginPath(); ctx.arc(p.x, p.y, 26 + Math.sin(t * 3) * 4, 0, 7); ctx.fill();
    ctx.globalAlpha = mine ? 1 : 0.45; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, 7); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y - 30 + Math.sin(t * 4) * 3, 11, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(m.who === 'any' ? '★' : m.who[0].toUpperCase(), p.x, p.y - 29 + Math.sin(t * 4) * 3);
    ctx.globalAlpha = 1;
  }
  const M = G.mission;
  if (M) {
    const tg = missionTarget();
    if (tg && (M.def.id === 'sprint' || M.def.id === 'heist' || M.def.id === 'testdrive' || tg.box)) {
      ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 4; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.box ? 22 : 60 + Math.sin(t * 4) * 6, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (M.def.id === 'sprint' && M.cps) { const n = M.cps[M.ci + 1]; if (n) { ctx.strokeStyle = 'rgba(255,214,10,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(n.x, n.y, 50, 0, 7); ctx.stroke(); } }
    if (M.boxes) for (const b of M.boxes.slice(M.bi)) drawBox(b);
    if (M.box && M.si === 0) drawBox(M.box);
  }
  // safehouse door + dealer
  const sd = SPECIAL['safe_' + P.id].door;
  if (inV(sd.x, sd.y, 30)) { ctx.fillStyle = P.def.color; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(sd.x, sd.y, 10 + Math.sin(t * 3) * 2, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  const dd = SPECIAL.dealer.door;
  if (inV(dd.x, dd.y, 30)) { ctx.fillStyle = '#2a9d8f'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(dd.x, dd.y, 10 + Math.sin(t * 3) * 2, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.font = `800 11px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('₹', dd.x, dd.y + 1); }
  // taxi
  if (G.taxi) {
    const tg = G.taxi.state === 'seek' ? G.taxi.fare : G.taxi.dest;
    if (tg) { ctx.strokeStyle = '#06d6a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(tg.x, tg.y, 30 + Math.sin(t * 4) * 4, 0, 7); ctx.stroke(); }
  }
}
function drawBox(b) {
  ctx.fillStyle = '#495057'; ctx.fillRect(b.x - 7, b.y - 9, 14, 18); ctx.fillStyle = '#adb5bd'; ctx.fillRect(b.x - 5, b.y - 7, 10, 6);
  ctx.fillStyle = (G.time * 3 | 0) % 2 ? '#06d6a0' : '#0a3'; ctx.fillRect(b.x - 4, b.y + 2, 3, 3);
}

// ------------------------------------------------------------------ HUD
function drawHUD() {
  const small = W < 620;
  ctx.textBaseline = 'middle';
  // portrait cluster
  const px = 46, py = 46, pr = small ? 30 : 34;
  ctx.fillStyle = 'rgba(10,12,20,.55)'; rrect(ctx, 6, 6, small ? 205 : 250, pr * 2 + 14, 14); ctx.fill();
  drawPortrait(ctx, P.def, px, py, pr, P.outfit);
  ctx.strokeStyle = P.def.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.stroke();
  if (!canSwitch()) { ctx.fillStyle = '#fff'; ctx.font = `700 9px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('hold', px, py + pr + 1); }
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = `800 ${small ? 14 : 16}px ${FONT}`;
  ctx.fillText(P.def.nick === P.def.name.split(' ')[0] ? P.def.name : P.def.name.split(' ')[0] + ' "' + P.def.nick + '"', px + pr + 10, 20);
  ctx.fillStyle = '#9ef01a'; ctx.font = `800 ${small ? 14 : 16}px ${FONT}`; ctx.fillText(rupees(P.cash), px + pr + 10, 39);
  const bx = px + pr + 10, bw = small ? 110 : 150;
  ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(bx, 52, bw, 6); ctx.fillStyle = P.hp / P.maxHp < 0.3 ? '#ff3b30' : '#30d158'; ctx.fillRect(bx, 52, bw * P.hp / P.maxHp, 6);
  const a = P.ab; let ab = P.id === 'meera' ? a.meter / 100 : 1 - a.cd / (P.id === 'anjali' ? 45 : P.id === 'vikram' ? 40 : 10);
  if (P.id === 'vikram' && a.t > 0) ab = a.t / 12;
  ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(bx, 64, bw, 6); ctx.fillStyle = P.def.color === '#1d3557' ? '#4cc9f0' : shade(P.def.color, 0.2); ctx.fillRect(bx, 64, bw * clamp(ab, 0, 1), 6);
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = `600 10px ${FONT}`; ctx.fillText('Q · ' + P.def.ability, bx, 78);
  // wanted + clock
  const rx = W - 12;
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(10,12,20,.55)'; rrect(ctx, W - 186, 6, 180, 64, 14); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const on = i < G.wanted, x = rx - 14 - i * 32, y = 26;
    const blink = on && G.seen && (G.time * 4 | 0) % 2;
    star(x, y, 12, on ? (blink ? '#fff' : '#ffd60a') : 'rgba(255,255,255,.18)');
  }
  const hh = Math.floor(G.clock / 60), mm = Math.floor(G.clock % 60);
  const wx = G.rain > 0.5 ? 'Monsoon rain' : G.rain > 0.08 ? 'Cloudy' : 'Clear';
  ctx.fillStyle = '#fff'; ctx.font = `700 13px ${FONT}`; ctx.fillText(String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + '  ·  ' + wx, rx - 4, 54);
  let ry = 84;
  if (G.timerText != null) { ctx.fillStyle = G.timerText < 15 ? '#ff6b6b' : '#fff'; ctx.font = `800 22px ${FONT}`; const s = Math.max(0, G.timerText); ctx.fillText(Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'), rx, ry); ry += 24; }
  if (G.counter) { ctx.fillStyle = '#fff'; ctx.font = `700 14px ${FONT}`; ctx.fillText(G.counter, rx, ry); ry += 20; }
  if (G.taxi) { ctx.fillStyle = '#06d6a0'; ctx.font = `700 14px ${FONT}`; ctx.fillText(G.taxi.state === 'seek' ? 'TAXI · find a fare' : 'TAXI · ' + Math.max(0, Math.ceil(G.taxi.timer)) + 's tip', rx, ry); ry += 20; }
  if (G.signalJam > 0 && G.signalJam < 1000) { ctx.fillStyle = '#c77dff'; ctx.font = `700 13px ${FONT}`; ctx.fillText('SIGNAL JAM ' + Math.ceil(G.signalJam) + 's', rx, ry); ry += 18; }
  // district
  const d = districtAt(Math.floor(P.x / T), Math.floor(P.y / T));
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `800 14px ${FONT}`; ctx.fillText(d.en, 14, small ? 98 : 104);
  ctx.font = `600 11px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText(d.hi + ' · ' + d.kn, 14, small ? 114 : 120);
  // minimap
  drawMinimap(small);
  // vehicle
  if (P.vehicle) {
    const v = P.vehicle, kmh = Math.round(Math.abs(v.fwd) * 0.36);
    const vy = touchMode && small ? 134 + 116 + 62 : H - (touchMode ? 200 : 20);
    ctx.fillStyle = 'rgba(10,12,20,.55)'; rrect(ctx, 10, vy - 50, 150, 48, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 24px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(kmh + '', 20, vy - 30);
    ctx.font = `600 11px ${FONT}`; ctx.fillText('km/h · ' + VTYPES[v.type].name, 20 + ctx.measureText(kmh + '').width * 2.2 + 4, vy - 30);
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(20, vy - 14, 130, 5); ctx.fillStyle = v.hp / VTYPES[v.type].hp < 0.3 ? '#ff3b30' : '#ffd60a'; ctx.fillRect(20, vy - 14, 130 * v.hp / VTYPES[v.type].hp, 5);
  }
  // objective & prompt
  ctx.textAlign = 'center';
  let oy = H - (touchMode ? 210 : 34);
  if (G.subs.length) {
    const s = G.subs[0];
    ctx.font = `700 ${small ? 14 : 16}px ${FONT}`;
    const txt = s.who + ': ' + s.txt, w = Math.min(W - 20, ctx.measureText(txt).width + 30);
    ctx.fillStyle = 'rgba(0,0,0,.6)'; rrect(ctx, W / 2 - w / 2, oy - 16, w, 32, 10); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.fillText(txt, W / 2, oy, W - 30); oy -= 40;
  }
  if (G.mission) {
    const st = G.mission.def.stages[G.mission.si];
    if (st) {
      let txt = st.text;
      if (st.char && P.id !== st.char) txt = 'Switch to ' + charById(st.char).def.name;
      if (G.mission.def.id === 'sprint' && G.mission.cps && G.mission.si === 1) txt += ' (' + G.mission.ci + '/' + G.mission.cps.length + ')';
      ctx.font = `800 ${small ? 14 : 17}px ${FONT}`;
      const w = Math.min(W - 20, ctx.measureText(txt).width + 36);
      ctx.fillStyle = 'rgba(255,214,10,.95)'; rrect(ctx, W / 2 - w / 2, oy - 17, w, 34, 17); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillText(txt, W / 2, oy, W - 34); oy -= 42;
    }
  }
  if (G.prompt && G.deadT <= 0) {
    ctx.font = `700 14px ${FONT}`;
    const w = ctx.measureText(G.prompt).width + 26;
    ctx.fillStyle = 'rgba(255,255,255,.92)'; rrect(ctx, W / 2 - w / 2, oy - 14, w, 28, 14); ctx.fill();
    ctx.fillStyle = '#111'; ctx.fillText(G.prompt, W / 2, oy);
  }
  G.prompt = null;
  // notes
  let ny = small ? 150 : 110;
  for (const n of G.notes) {
    const big = n.kind === 'title' || n.kind === 'pass' || n.kind === 'fail';
    ctx.globalAlpha = Math.min(1, n.t * 2);
    ctx.font = `800 ${big ? (small ? 22 : 30) : 14}px ${FONT}`;
    const w = ctx.measureText(n.txt).width + 30;
    ctx.fillStyle = n.kind === 'pass' ? 'rgba(255,214,10,.95)' : n.kind === 'fail' || n.kind === 'bad' ? 'rgba(200,30,40,.9)' : n.kind === 'good' ? 'rgba(6,140,110,.92)' : n.kind === 'title' ? 'rgba(10,12,20,.8)' : 'rgba(10,12,20,.7)';
    rrect(ctx, W / 2 - w / 2, ny - (big ? 22 : 15), w, big ? 44 : 30, 12); ctx.fill();
    ctx.fillStyle = n.kind === 'pass' ? '#111' : '#fff'; ctx.fillText(n.txt, W / 2, ny, W - 20);
    ny += big ? 52 : 36; ctx.globalAlpha = 1;
  }
  // off-screen waypoint arrow
  const tg = missionTarget() || G.wp || (G.taxi && (G.taxi.state === 'seek' ? G.taxi.fare : G.taxi.dest));
  if (tg) {
    const z = G.cam.z, sx = W / 2 + (tg.x - G.cam.x) * z, sy = H / 2 + (tg.y - G.cam.y) * z;
    if (sx < 20 || sy < 20 || sx > W - 20 || sy > H - 20) {
      const ang = Math.atan2(sy - H / 2, sx - W / 2), m = 46;
      const k = Math.min((W / 2 - m) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(ang) || 1e-6));
      const ax = W / 2 + Math.cos(ang) * k, ay = H / 2 + Math.sin(ang) * k;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.fillStyle = '#ffd60a'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = `700 11px ${FONT}`; ctx.fillText(Math.round(dist(P, tg) / T * 4) + ' m', ax - Math.cos(ang) * 26, ay - Math.sin(ang) * 26);
    }
  }
  if (G.wheel) drawWheel();
  if (G.mapOpen) drawBigMap();
  if (G.deadT > 0) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.6, (3.2 - G.deadT) * 0.4)})`; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = G.deadKind === 'police' ? '#4cc9f0' : '#ff3b30'; ctx.font = `800 ${small ? 40 : 64}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(G.deadMsg, W / 2, H / 2);
  }
}
function star(x, y, r, col) {
  ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function drawMinimap(small) {
  const r = small ? 58 : 80, side = touchMode && small, cx = side ? r + 12 : W - r - 14, cy = side ? 134 + r : H - r - (touchMode ? 210 : 14), s = 3 / T, zoom = 0.55;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = '#17607a'; ctx.fill(); ctx.clip();
  ctx.translate(cx, cy); ctx.scale(zoom, zoom); ctx.translate(-P.x * s, -P.y * s);
  ctx.drawImage(miniCanvas, 0, 0);
  if (G.route.length > 1) { ctx.strokeStyle = '#c77dff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(P.x * s, P.y * s); for (const n of G.route) ctx.lineTo(n.x * s, n.y * s); const tg = missionTarget() || G.wp; if (tg) ctx.lineTo(tg.x * s, tg.y * s); ctx.stroke(); }
  const blip = (x, y, col, rr, txt) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x * s, y * s, rr / zoom * 0.6, 0, 7); ctx.fill(); if (txt) { ctx.fillStyle = '#fff'; ctx.font = `800 ${10 / zoom * 0.6}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x * s, y * s + 0.5); } };
  for (const c of chars) { const d = SPECIAL['safe_' + c.id].door; blip(d.x, d.y, c.def.color, 6, '⌂'); }
  blip(SPECIAL.dealer.door.x, SPECIAL.dealer.door.y, '#2a9d8f', 6, '₹');
  if (!G.mission) for (const m of MISSIONS) if (missionAvailable(m, SAVE)) { const p = m.start(); blip(p.x, p.y, m.who === 'any' ? '#ffd60a' : charById(m.who).def.color, 7, m.who === 'any' ? '★' : m.who[0].toUpperCase()); }
  for (const v of vehicles) if (v.type === 'police' && v.siren) blip(v.x, v.y, (G.time * 4 | 0) % 2 ? '#ff3b30' : '#3a86ff', 4);
  for (const p of peds) if (p.hostile && !p.down) blip(p.x, p.y, '#ff3b30', 3);
  for (const c of chars) if (c !== P) blip(c.x, c.y, c.def.color, 4);
  const tg = missionTarget() || G.wp || (G.taxi && (G.taxi.state === 'seek' ? G.taxi.fare : G.taxi.dest));
  if (tg) blip(tg.x, tg.y, '#ffd60a', 6);
  ctx.restore();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(P.a + Math.PI / 2);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `800 10px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('N', cx, cy - r + 9);
}
function bigMapRect() {
  const s = Math.min((W - 40) / (MW * 3), (H - 90) / (MH * 3));
  const w = MW * 3 * s, h = MH * 3 * s;
  return { x: (W - w) / 2, y: (H - h) / 2 + 20, w, h, s: s * 3 / T };
}
function drawBigMap() {
  ctx.fillStyle = 'rgba(5,8,18,.88)'; ctx.fillRect(0, 0, W, H);
  const m = bigMapRect();
  ctx.drawImage(miniCanvas, m.x, m.y, m.w, m.h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const d of DISTRICTS) {
    const x = m.x + (d.x0 + d.x1) / 2 * T * m.s, y = m.y + ((d.id === 'sea' ? 126 : (d.y0 + d.y1) / 2)) * T * m.s;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; rrect(ctx, x - 70, y - 18, 140, 36, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 13px ${FONT}`; ctx.fillText(d.en, x, y - 7);
    ctx.font = `600 10px ${FONT}`; ctx.fillStyle = '#ffd166'; ctx.fillText(d.hi + ' · ' + d.kn, x, y + 9);
  }
  const blip = (p, col, txt) => { const x = m.x + p.x * m.s, y = m.y + p.y * m.s; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `800 10px ${FONT}`; ctx.fillText(txt, x, y + 1); };
  for (const c of chars) blip(SPECIAL['safe_' + c.id].door, c.def.color, '⌂');
  blip(SPECIAL.dealer.door, '#2a9d8f', '₹');
  blip(SPECIAL.hospital.door, '#d00000', '+');
  blip(SPECIAL.police.door, '#1d3557', 'P');
  for (const mi of MISSIONS) if (missionAvailable(mi, SAVE)) blip(mi.start(), mi.who === 'any' ? '#ffd60a' : charById(mi.who).def.color, mi.who === 'any' ? '★' : mi.who[0].toUpperCase());
  for (const c of chars) blip(c, c.def.color, c === P ? '●' : c.def.nick[0]);
  if (G.wp) blip(G.wp, '#ffd60a', '◆');
  ctx.fillStyle = '#fff'; ctx.font = `800 20px ${FONT}`; ctx.fillText('Samudrapur  ·  समुद्रपुर  ·  ಸಮುದ್ರಪುರ', W / 2, 26);
  ctx.font = `600 12px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText('Click to set a waypoint · M to close · ⌂ safehouses · ₹ dealer · + hospital · P police', W / 2, 48);
}
const WHEEL_POS = { meera: -Math.PI / 2, anjali: 0, vikram: Math.PI / 2, arjun: Math.PI };
function drawWheel() {
  ctx.fillStyle = 'rgba(5,8,18,.6)'; ctx.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.24, r = Math.min(56, R * 0.42);
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
  for (const c of chars) {
    const a = WHEEL_POS[c.id], x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, sel = G.wheel.sel === c.id;
    if (sel) { ctx.fillStyle = c.def.color; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(x, y, r + 12, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    drawPortrait(ctx, c.def, x, y, r, c.outfit);
    ctx.strokeStyle = sel ? '#fff' : c.def.color; ctx.lineWidth = sel ? 4 : 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `800 14px ${FONT}`; ctx.fillText(c.def.name, x, y + r + 16);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = '#9ef01a'; ctx.fillText(rupees(c.cash) + ' · ' + c.def.ability, x, y + r + 32);
    if (c === P) { ctx.fillStyle = '#ffd60a'; ctx.fillText('current', x, y - r - 10); }
  }
  ctx.fillStyle = '#fff'; ctx.font = `800 16px ${FONT}`; ctx.textAlign = 'center';
  const why = canSwitch();
  ctx.fillText(why || 'Pick with mouse, arrows or 1-4 · release to switch', cx, cy);
}

// ------------------------------------------------------------------ DOM menus
const $ = id => document.getElementById(id);
function openMenu(title, sub, buttons) {
  G.menu = true;
  $('menuTitle').textContent = title; $('menuSub').textContent = sub || '';
  const box = $('menuBtns'); box.innerHTML = '';
  for (const b of buttons) {
    const el = document.createElement('button');
    el.className = b.cls || ''; el.disabled = !!b.disabled;
    const t = document.createElement('span'); t.textContent = b.label; el.appendChild(t);
    if (b.note) { const n = document.createElement('small'); n.textContent = b.note; el.appendChild(n); }
    el.addEventListener('click', () => { audioInit(); b.fn && b.fn(); });
    box.appendChild(el);
  }
  $('menu').hidden = false;
  const f = box.querySelector('button:not(:disabled)'); if (f) f.focus();
}
function closeMenu() { $('menu').hidden = true; G.menu = false; G.paused = false; }
function openSafehouse() {
  const c = P, btns = c.def.outfits.map((o, i) => ({ label: (i === c.outfit ? '✓ ' : '') + o.n, note: 'Wardrobe', fn: () => { c.outfit = i; saveGame(); openSafehouse(); } }));
  btns.push({ label: 'Sleep 6 hours', note: 'Heal and save', fn: () => { G.clock = (G.clock + 360) % 1440; c.hp = c.maxHp; saveGame(); closeMenu(); note('Slept and saved', 'good'); } });
  btns.push({ label: 'Save game', fn: () => { saveGame(); closeMenu(); note('Game saved', 'good'); } });
  btns.push({ label: 'Close', cls: 'ghost', fn: closeMenu });
  openMenu(SPECIAL['safe_' + c.id].b.sign.en, c.def.name + "'s safehouse · cash " + rupees(c.cash), btns);
}
function openDealer() {
  const disc = P.id === 'arjun' ? 0.65 : 1;
  const list = ['auto', 'scooter', 'sportsbike', 'hatchback', 'sedan', 'van', 'suv', 'sports'];
  const btns = list.map(t => {
    const price = Math.round(VTYPES[t].price * disc);
    return { label: VTYPES[t].name + ' — ' + rupees(price), note: P.ride === t ? 'Your current ride' : (P.cash < price ? 'Not enough cash' : 'Buy & set as your ride'), disabled: P.cash < price, fn: () => {
      P.cash -= price; P.ride = t; if (P.rideV) P.rideV.persist = false; P.rideV = null;
      const r = nearestRoadPt(SPECIAL.dealer.door.x, SPECIAL.dealer.door.y);
      P.rideV = spawnVehicle(t, r.x, r.y, r.a, { persist: true, owner: P.id, color: pick(CAR_COLS) });
      sfx('cash'); saveGame(); closeMenu(); note('Bought: ' + VTYPES[t].name, 'good');
    } };
  });
  btns.push({ label: 'Close', cls: 'ghost', fn: closeMenu });
  openMenu('Malhotra Motors', (P.id === 'arjun' ? 'Family discount: 35% off. ' : '') + 'Cash ' + rupees(P.cash), btns);
}
function openMissionCard(m) {
  openMenu(m.title, m.blurb + '  Reward ' + rupees(m.reward) + (m.finale ? ' each' : '') + '.', [
    { label: 'Start mission', fn: () => { closeMenu(); startMission(m); } },
    { label: 'Not now', cls: 'ghost', fn: closeMenu },
  ]);
}
function openPause() {
  G.paused = true;
  openMenu('Paused', 'Samudrapur · ' + SAVE.done.length + '/5 story missions done', [
    { label: 'Resume', fn: closeMenu },
    { label: 'Controls', fn: () => openMenu('Controls', '', [
      { label: 'WASD / arrows', note: 'Walk · drive (W gas, S brake/reverse)' },
      { label: 'Shift', note: 'Sprint' }, { label: 'Space', note: 'Punch · handbrake' },
      { label: 'F / Enter', note: 'Enter or exit a vehicle (steal one too)' },
      { label: 'E', note: 'Interact · missions · chai · taxi duty' },
      { label: 'Q', note: 'Ability: Focus Drive · Signal Jam · Rage · Smooth Talk' },
      { label: 'Tab (hold) / hold portrait', note: 'Character switch wheel' },
      { label: 'M · H · Esc', note: 'Map · horn · pause' },
      { label: 'Back', cls: 'ghost', fn: openPause }]) },
    { label: 'Sound: ' + (G.sound ? 'on' : 'off'), fn: () => { G.sound = !G.sound; if (engine) engine.g.gain.value = 0; openPause(); } },
    { label: 'Save game', fn: () => { saveGame(); note('Game saved', 'good'); closeMenu(); } },
    { label: 'New game', cls: 'ghost', fn: () => openMenu('Start over?', 'This wipes your story progress and cash.', [
      { label: 'Yes, start over', fn: () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} location.reload(); } },
      { label: 'Cancel', cls: 'ghost', fn: openPause }]) },
  ]);
}
function showCredits() {
  openMenu('Samudrapur is yours', 'All five story missions done. Meera, Anjali, Vikram and Arjun split the monsoon gold. The city keeps going: taxi fares, chai, cricket in the lanes. Free roam continues.', [{ label: 'Keep playing', fn: closeMenu }]);
}

// ------------------------------------------------------------------ save / load
const SAVE_KEY = 'samudrapur-save-v1';
function saveGame() {
  for (const c of chars) SAVE.chars[c.id] = { x: Math.round(c.x), y: Math.round(c.y), cash: Math.round(c.cash), outfit: c.outfit, ride: c.ride };
  SAVE.active = P.id; SAVE.clock = G.clock;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) {}
}
function loadSave(hot) {
  let s = hot && hot.v ? hot : null;
  if (!s) try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { s = null; }
  if (s && s.v === 1) SAVE = Object.assign(SAVE, s);
  G.clock = SAVE.clock || 16 * 60;
}

// ------------------------------------------------------------------ input
const touchMode = matchMedia('(pointer: coarse)').matches;
function wheelOpen() { if (!G.started || G.menu || G.mapOpen || G.deadT > 0) return; G.wheel = { sel: P.id }; }
function wheelCommit() { if (!G.wheel) return; const s = G.wheel.sel; G.wheel = null; if (s && s !== P.id) switchTo(s); }
function wheelPick(mx, my) {
  const dx = mx - W / 2, dy = my - H / 2; if (Math.hypot(dx, dy) < 30) return;
  const a = Math.atan2(dy, dx); let best = null, bd = 9;
  for (const id in WHEEL_POS) { const d = Math.abs(angDiff(a, WHEEL_POS[id])); if (d < bd) { bd = d; best = id; } }
  G.wheel.sel = best;
}
window.addEventListener('keydown', e => {
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!G.started) return;
  if (G.menu) { if (e.code === 'Escape') { closeMenu(); } return; }
  const first = !keys[e.code]; keys[e.code] = true;
  if (!first) return;
  audioInit();
  if (G.wheel) {
    const m = { Digit1: 'meera', Digit2: 'anjali', Digit3: 'vikram', Digit4: 'arjun', ArrowUp: 'meera', ArrowRight: 'anjali', ArrowDown: 'vikram', ArrowLeft: 'arjun' }[e.code];
    if (m) G.wheel.sel = m;
    return;
  }
  if (G.mapOpen) { if (e.code === 'KeyM' || e.code === 'Escape') G.mapOpen = false; return; }
  switch (e.code) {
    case 'KeyF': case 'Enter': if (G.deadT > 0) break; if (P.vehicle) exitVehicle(); else enterVehicle(); break;
    case 'KeyE': doInteract(); break;
    case 'KeyQ': abilityPress(); break;
    case 'Space': punch(); break;
    case 'Tab': wheelOpen(); break;
    case 'KeyM': G.mapOpen = true; break;
    case 'KeyH': if (P.vehicle) { sfx('horn'); panicAround(P.x, P.y, 120); } break;
    case 'Escape': case 'KeyP': openPause(); break;
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Tab') wheelCommit(); });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; wheelCommit(); });
let holdPortrait = null;
cv.addEventListener('pointerdown', e => {
  audioInit();
  if (!G.started || G.menu) return;
  if (G.mapOpen) {
    const m = bigMapRect();
    if (e.clientX > m.x && e.clientX < m.x + m.w && e.clientY > m.y && e.clientY < m.y + m.h) { const wx = (e.clientX - m.x) / m.s, wy = (e.clientY - m.y) / m.s; const r = nearestRoadPt(wx, wy, [ROAD, LANE, FLY]); G.wp = { x: r.x, y: r.y }; G.routeT = 0; note('Waypoint set', 'info'); }
    G.mapOpen = false; return;
  }
  if (Math.hypot(e.clientX - 46, e.clientY - 46) < 40) { holdPortrait = setTimeout(() => { wheelOpen(); }, 280); cv.setPointerCapture(e.pointerId); }
});
cv.addEventListener('pointermove', e => { if (G.wheel) wheelPick(e.clientX, e.clientY); });
cv.addEventListener('pointerup', () => { clearTimeout(holdPortrait); holdPortrait = null; if (G.wheel) wheelCommit(); });
window.addEventListener('mousemove', e => { if (G.wheel) wheelPick(e.clientX, e.clientY); });

// touch controls
function setupTouch() {
  if (!touchMode) return;
  const stick = $('stick'), knob = $('knob'); let sid = null, sx = 0, sy = 0;
  stick.addEventListener('pointerdown', e => { audioInit(); sid = e.pointerId; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; stick.setPointerCapture(sid); mv(e); });
  const mv = e => { if (e.pointerId !== sid) return; let dx = (e.clientX - sx) / 50, dy = (e.clientY - sy) / 50; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } touch.jx = dx; touch.jy = dy; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; };
  stick.addEventListener('pointermove', mv);
  const end = () => { sid = null; touch.jx = touch.jy = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const btn = (id, down, up) => { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); down(); }); el.addEventListener('pointerup', () => up && up()); el.addEventListener('pointercancel', () => up && up()); el.addEventListener('pointerleave', () => up && up()); };
  btn('tF', () => { if (G.deadT > 0 || G.menu) return; if (P.vehicle) exitVehicle(); else enterVehicle(); });
  btn('tB', () => { touch.b = true; punch(); }, () => { touch.b = false; });
  btn('tQ', () => { touch.q = true; abilityPress(); }, () => { touch.q = false; });
  btn('tE', () => { touch.e = true; doInteract(); }, () => { touch.e = false; });
  btn('tM', () => { G.mapOpen = !G.mapOpen; });
  btn('tP', () => openPause());
}

// ------------------------------------------------------------------ title screen
function setupTitle() {
  const box = $('cards');
  for (const c of CHAR_DEFS) {
    const el = document.createElement('div'); el.className = 'card'; el.style.setProperty('--c', c.id === 'arjun' ? '#5b8bd6' : c.color);
    const can = document.createElement('canvas'); can.width = 120; can.height = 120; drawPortrait(can.getContext('2d'), c, 60, 60, 58, 0);
    const h = document.createElement('b'); h.textContent = c.nick !== c.name.split(' ')[0] ? `${c.name.split(' ')[0]} "${c.nick}" ${c.name.split(' ')[1]}` : c.name;
    const p = document.createElement('p'); p.textContent = c.bio;
    const a = document.createElement('em'); a.textContent = c.ability + ': ' + c.abilityText;
    el.append(can, h, p, a); box.appendChild(el);
  }
  const has = (() => { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } })() || SAVE.done.length > 0;
  $('play').textContent = has ? 'Continue' : 'Play';
  $('play').addEventListener('click', startGame);
  $('ctrlHint').textContent = touchMode ? 'Left stick to move/drive · buttons for enter, punch/brake, ability, interact · hold your portrait to switch characters' : 'WASD drive/walk · F enter/exit · Space punch/handbrake · Q ability · E interact · hold Tab to switch · M map';
}
function startGame() {
  audioInit();
  $('title').hidden = true; G.started = true; if (touchMode) $('touch').hidden = false;
  for (const c of chars) { const sv = c; ensureRide(sv); }
  G.cam.x = P.x; G.cam.y = P.y; G.cam.z = baseZoom();
  peds.length = 0; dogs.length = 0; crickets.length = 0;
  for (let i = vehicles.length - 1; i >= 0; i--) if (!vehicles[i].persist) vehicles.splice(i, 1);
  G.spawnT = 0;
  note('Samudrapur', 'title');
  say(P.def.nick, SAVE.done.length ? 'Wapas aa gaye. Chalo, kaam pe.' : 'Monsoon season in Samudrapur. Somebody always needs a fixer.');
  if (!SAVE.done.length) { say('Tip', 'Walk to a glowing letter marker and press E to start a story mission.'); say('Tip', 'Hold Tab (or your portrait) to switch between the four of you.'); }
}

// ------------------------------------------------------------------ boot
function boot(hot) {
  genWorld();
  buildMinimap();
  loadSave(hot);
  buildChars();
  setupTitle(); setupTouch();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { clearChunks(); });
  setTimeout(clearChunks, 2500);
  G.cam.x = 120 * T; G.cam.y = 117 * T; G.cam.z = baseZoom() * 0.85;
  $('menuClose').addEventListener('click', closeMenu);
  setInterval(() => { if (G.started && !G.mission) saveGame(); }, 30000);
  window.claude?.hot?.snapshot?.(() => { if (G.started) saveGame(); return SAVE; });
  requestAnimationFrame(function loop(now) {
    const rdt = Math.min(0.05, (now - last) / 1000); last = now;
    if (G.started && !G.paused && !G.menu && !G.mapOpen) update(rdt);
    else if (!G.started) attract(rdt);
    stepCommon(rdt);
    render();
    requestAnimationFrame(loop);
  });
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? null);

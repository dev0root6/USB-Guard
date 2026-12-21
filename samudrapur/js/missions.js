'use strict';
// ---------------------------------------------------------------------------
// Samudrapur — story missions (one per protagonist + a four-hander finale)
// ---------------------------------------------------------------------------
function nearestRoadPt(x, y, types) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  types = types || [ROAD, LANE];
  for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const t = tget(tx + dx, ty + dy);
    if (types.includes(t)) {
      const horiz = ROADLIKE(tget(tx + dx + 1, ty + dy)) && ROADLIKE(tget(tx + dx - 1, ty + dy));
      return { x: (tx + dx + 0.5) * T, y: (ty + dy + 0.5) * T, a: horiz ? 0 : Math.PI / 2 };
    }
  }
  return { x, y, a: 0 };
}
const tp = (x, y) => ({ x: x * T, y: y * T });
function lightNodeNear(x, y) { return nearestNode(x, y, n => n.light); }
function spawnGang(kind, x, y, n, hostile) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let px = x + rand(-50, 50), py = y + rand(-50, 50);
    for (let k = 0; k < 10 && !pedPassable(px, py); k++) { px = x + rand(-50, 50); py = y + rand(-50, 50); }
    if (!pedPassable(px, py)) { px = x; py = y; }
    const p = makePed(kind, px, py); p.mission = true; p.hostile = hostile; p.state = hostile ? 'fight' : 'walk';
    peds.push(p); out.push(p);
  }
  return out;
}

const MISSIONS = [
  {
    id: 'sprint', who: 'meera', title: 'Koliwada Sprint', reward: 15000,
    blurb: 'An old rival says Mirchi has gone soft. Run the full flyover loop on the sports bike before the clock dies.',
    start: () => { const d = SPECIAL.safe_meera.door; return { x: d.x + 40, y: d.y }; },
    stages: [
      { text: 'Get on your sports bike', target: M => M.bike,
        begin(M) { const r = nearestRoadPt(M.startPos.x, M.startPos.y); M.bike = spawnVehicle('sportsbike', r.x, r.y, r.a, { color: '#d62828', mission: true, persist: true }); say('Meera', 'Ek round. Flyover se seafront tak. Timer chalu.'); },
        update(M) { if (M.bike.wrecked) return 'fail:The bike was wrecked'; if (P.vehicle === M.bike) return 'next'; } },
      { text: 'Hit every checkpoint', target: M => M.cps[M.ci],
        begin(M) {
          M.cps = [[32.5, 50], [32.5, 23.5], [14.5, 23.5], [14.5, 5.5], [70, 5.5], [130, 5.5], [195.5, 5.5], [195.5, 60], [195.5, 119.5], [150, 119.5], [100, 119.5], [70, 119.5]].map(([x, y]) => tp(x, y));
          M.ci = 0; M.timer = 115; say('Meera', 'Focus Drive ready — hold Q when the corners get tight.');
        },
        update(M, dt) {
          M.timer -= dt; G.timerText = M.timer;
          if (M.bike.wrecked) return 'fail:The bike was wrecked';
          if (M.timer <= 0) return 'fail:Out of time';
          if (P.vehicle !== M.bike) { M.off = (M.off || 0) + dt; if (M.off > 20) return 'fail:You left the bike'; } else M.off = 0;
          if (dist(P, M.cps[M.ci]) < 80) { M.ci++; sfx('cp'); if (M.ci >= M.cps.length) return 'next'; }
        } },
    ],
    done: () => say('Meera', 'Soft? Koliwada abhi bhi meri hai.'),
  },
  {
    id: 'ghost', who: 'anjali', title: 'Ghost in the Grid', reward: 20000,
    blurb: 'A client wants the tech park camera grid blind for one night. Patch three junction boxes, then vanish.',
    start: () => { const d = SPECIAL.safe_anjali.door; return { x: d.x, y: d.y + 30 }; },
    stages: [
      { text: 'Hack junction box', target: M => M.boxes[M.bi],
        begin(M) {
          M.boxes = [[128, 24], [156, 58], [184, 24]].map(([x, y]) => { const n = lightNodeNear(x * T, y * T); return { x: n.x + 62, y: n.y + 62, box: true }; });
          M.bi = 0; M.hack = 0; say('Anjali', 'Three boxes. Hold E at each one. Cameras will flag me — that\'s fine.');
        },
        update(M, dt) {
          const b = M.boxes[M.bi];
          if (!P.vehicle && dist(P, b) < 40) {
            G.prompt = 'Hold E to hack (' + Math.round(M.hack / 3 * 100) + '%)';
            if (keys.KeyE || touch.e) { M.hack += dt; if (Math.random() < dt * 8) particles.push({ x: b.x, y: b.y, vx: rand(-30, 30), vy: rand(-30, 30), life: .4, max: .4, r: 2, c: 'spark' }); }
            if (M.hack >= 3) { M.hack = 0; M.bi++; sfx('cp'); setWanted(Math.max(G.wanted, M.bi), true); note('CCTV flagged you', 'bad'); if (M.bi >= 3) return 'next'; }
          } else M.hack = Math.max(0, M.hack - dt);
        } },
      { text: 'Lose the cops (Q: Signal Jam)', target: () => null,
        begin() { say('Anjali', 'Grid is mine. Now the cops — Signal Jam knocks a star off. Q.'); },
        update() { if (G.wanted === 0) return 'next'; } },
    ],
    done: () => say('Anjali', 'Clean. The camera grid will remember nothing tonight.'),
  },
  {
    id: 'redcaps', who: 'vikram', title: 'Red Caps Off', reward: 18000,
    blurb: 'The Laal Topi gang is squeezing a chai stall owner Vicky has known since school. Time to say no, loudly.',
    start: () => { const d = SPECIAL.safe_vikram.door; return { x: d.x, y: d.y + 26 }; },
    stages: [
      { text: 'Go to the chai stall in Old Bazaar', target: M => M.stall,
        begin(M) {
          const home = SPECIAL.safe_vikram.door;
          const list = chaiSpots.filter(c => c.d === 'bazaar').sort((a, b) => Math.abs(dist(a, home) - 900) - Math.abs(dist(b, home) - 900));
          M.stall = list[0] || chaiSpots[0];
          say('Vikram', 'Ramu ki tapri pe Laal Topi wale phir aaye hain. Chalo.');
        },
        update(M) { if (dist(P, M.stall) < 130) return 'next'; } },
      { text: 'Beat the Laal Topi gang', target: M => M.gang.find(p => !p.down) || null,
        begin(M) { M.gang = spawnGang('laal', M.stall.x, M.stall.y + 30, 5, true); say('Laal Topi', 'Hafta nahi diya toh tapri band!'); },
        update(M) { G.counter = M.gang.filter(p => !p.down).length + ' left'; if (M.gang.every(p => p.down)) return 'next'; } },
      { text: 'Take down Topi Bhai', target: M => M.boss,
        begin(M) {
          const g2 = spawnGang('laal', M.stall.x + 80, M.stall.y - 40, 2, true);
          M.boss = makePed('laal', M.stall.x + 90, M.stall.y - 30); M.boss.hp = 220; M.boss.boss = true; M.boss.mission = true; M.boss.hostile = true; M.boss.state = 'fight'; M.boss.scale = 1.25; M.boss.look.body = '#7f0000';
          peds.push(M.boss); M.gang = g2.concat([M.boss]);
          say('Topi Bhai', 'Bouncer sahab... yeh club nahi hai.');
        },
        update(M) { G.counter = M.gang.filter(p => !p.down).length + ' left'; if (M.gang.every(p => p.down)) return 'next'; } },
    ],
    done: () => say('Ramu', 'Vicky bhai, aaj se chai hamesha free!'),
  },
  {
    id: 'testdrive', who: 'arjun', title: 'The Test Drive', reward: 30000,
    blurb: 'Glasshouse Autos has a gold SUV a buyer in Koliwada already paid for. Arjun just needs to borrow it. For a test drive.',
    start: () => { const d = SPECIAL.dealer.door; return { x: d.x + 30, y: d.y }; },
    stages: [
      { text: 'Go to Glasshouse Autos', target: () => SPECIAL.glasshouse.door,
        begin() { say('Arjun', 'Glasshouse wale naye hain. Naye log sabse zyada trust karte hain.'); },
        update() { if (dist(P, SPECIAL.glasshouse.door) < 60 && !P.vehicle) return 'next'; } },
      { text: 'Take the gold SUV for a "test drive"', target: M => M.suv,
        begin(M) { const r = nearestRoadPt(SPECIAL.glasshouse.door.x, SPECIAL.glasshouse.door.y); M.suv = spawnVehicle('suv', r.x, r.y, r.a, { color: '#d4a017', mission: true, persist: true }); say('Dealer', 'Bas ek round, sir. Fuel aadha hai.'); say('Arjun', 'Aadha hi chahiye.'); },
        update(M) { if (M.suv.wrecked) return 'fail:The SUV was wrecked'; if (P.vehicle === M.suv) return 'next'; } },
      { text: 'Deliver the SUV to Koliwada Auto Works', target: () => SPECIAL.koli_garage.door,
        begin(M) { M.timer = 150; M.tt = 0; },
        update(M, dt) {
          M.timer -= dt; M.tt += dt; G.timerText = M.timer;
          if (M.suv.wrecked) return 'fail:The SUV was wrecked';
          if (M.timer <= 0) return 'fail:The buyer walked';
          if (M.tt > 12 && !M.reported) { M.reported = true; setWanted(2, true); say('Radio', 'Gold SUV stolen from Glasshouse Autos — all units.'); say('Arjun', 'Hmm. Faster than I thought. Q near a cop to talk it out.'); }
          if (M.suv.hp < VTYPES.suv.hp * 0.4) G.counter = 'Damage: high!'; else G.counter = 'Condition ' + Math.round(M.suv.hp / VTYPES.suv.hp * 100) + '%';
          if (dist(M.suv, SPECIAL.koli_garage.door) < 120 || dist(M.suv, M.gate || (M.gate = nearestRoadPt(SPECIAL.koli_garage.door.x, SPECIAL.koli_garage.door.y))) < 100) {
            if (G.wanted > 0) G.prompt = 'Lose the cops before the handover';
            else if (M.suv.hp < VTYPES.suv.hp * 0.4) return 'fail:Buyer refused a damaged SUV';
            else return 'next';
          }
        } },
    ],
    done: () => say('Arjun', 'Test drive successful. Very smooth handling.'),
  },
  {
    id: 'heist', who: 'any', title: 'Monsoon Heist', reward: 50000, finale: true,
    blurb: 'Koliwada Crew are moving a container of contraband gold out of Godown No. 9 tonight. All four of you. One storm. One shot.',
    start: () => { const d = SPECIAL.godown.door; return { x: d.x, y: d.y - 10 }; },
    stages: [
      { text: 'ANJALI: hack the city traffic grid', target: M => M.box, char: 'anjali',
        begin(M) {
          G.weather = 'rain'; G.rainTarget = 1; G.weatherT = 400; G.clock = 22 * 60;
          const n = lightNodeNear(SPECIAL.tower7.door.x, SPECIAL.tower7.door.y);
          M.box = { x: n.x + 62, y: n.y + 62, box: true };
          placeChar('anjali', M.box.x + 120, M.box.y + 20);
          const ar = SPECIAL.dealer.door; placeChar('arjun', ar.x + 30, ar.y + 10);
          const vd = SPECIAL.godown.door; placeChar('vikram', vd.x - 300, vd.y - 200);
          placeChar('meera', vd.x - 260, vd.y - 230);
          switchTo('anjali', true);
          M.hack = 0; say('Anjali', 'Storm\'s here. Lights go red city-wide in four seconds. Hold E.');
        },
        update(M, dt) {
          if (!P.vehicle && dist(P, M.box) < 40) {
            G.prompt = 'Hold E to hack the grid (' + Math.round(M.hack / 4 * 100) + '%)';
            if (keys.KeyE || touch.e) M.hack += dt;
            if (M.hack >= 4) return 'next';
          }
        } },
      { text: 'ARJUN: drive the van to Godown No. 9', target: M => M.gate, char: 'arjun',
        begin(M) {
          G.jamLights = 9999; G.signalJam = 9999; note('Traffic grid jammed. All signals red.', 'good');
          switchTo('arjun', true);
          const r = nearestRoadPt(P.x, P.y); M.van = spawnVehicle('van', r.x, r.y, r.a, { color: '#f1f1f1', mission: true, persist: true });
          M.gate = nearestRoadPt(SPECIAL.godown.door.x, SPECIAL.godown.door.y);
          M.timer = 120; say('Arjun', 'Cold-storage van, fake papers, real smile. Godown gate in two minutes.');
        },
        update(M, dt) { M.timer -= dt; G.timerText = M.timer; if (M.van.wrecked) return 'fail:The van was wrecked'; if (M.timer <= 0) return 'fail:The crew moved the container'; if (P.vehicle === M.van && dist(M.van, M.gate) < 110) return 'next'; } },
      { text: 'VIKRAM: clear the Koliwada Crew from the yard', target: M => M.crew.find(p => !p.down) || null, char: 'vikram',
        begin(M) {
          if (P.vehicle) { P.vehicle.vx = P.vehicle.vy = 0; }
          switchTo('vikram', true);
          const d = SPECIAL.godown.door; placeChar('vikram', d.x - 120, d.y - 60); P.x = d.x - 120; P.y = d.y - 60;
          M.crew = spawnGang('koli', d.x, d.y + 30, 7, true);
          say('Vikram', 'Gate khula hai. Mera kaam shuru.');
          say('Koliwada Crew', 'Kaun hai? Pakdo usko!');
        },
        update(M) { G.counter = M.crew.filter(p => !p.down).length + ' left'; if (M.crew.every(p => p.down)) return 'next'; } },
      { text: 'MEERA: escape with the gold to Ratnakar Point', target: () => tp(186, 122), char: 'meera',
        begin(M) {
          switchTo('meera', true);
          const d = SPECIAL.godown.door; placeChar('meera', d.x + 30, d.y + 20); P.x = d.x + 30; P.y = d.y + 20;
          const r = nearestRoadPt(d.x, d.y); if (M.van) { M.van.x = r.x - Math.cos(r.a) * 90; M.van.y = r.y - Math.sin(r.a) * 90; M.van.a = r.a; } M.car = spawnVehicle('sports', r.x + Math.cos(r.a) * 40, r.y + Math.sin(r.a) * 40, r.a, { color: '#ffb703', color2: '#111', mission: true, persist: true });
          G.signalJam = 0;
          say('Meera', 'Gold in the boot. Hold on to something.');
          M.armed = false;
        },
        update(M) {
          if (M.car.wrecked) return 'fail:The getaway car was wrecked';
          if (P.vehicle === M.car && !M.armed) { M.armed = true; setWanted(3, true); say('Radio', 'Yellow coupe leaving Koliwada, all units respond!'); }
          if (M.armed && P.vehicle === M.car && dist(P, tp(186, 122)) < 150) {
            if (G.wanted > 0) G.prompt = 'Lose the cops to finish the drop';
            else return 'next';
          }
        } },
    ],
    done: () => { G.jamLights = 0; G.signalJam = 0; say('Arjun', 'Fifty each. Samudrapur is ours... for tonight.'); say('Meera', 'Same time next monsoon?'); },
  },
];

function missionAvailable(m, save) {
  if (save.done.includes(m.id)) return false;
  if (m.finale) return ['sprint', 'ghost', 'redcaps', 'testdrive'].every(id => save.done.includes(id));
  return true;
}
function startMission(m) {
  const M = { def: m, si: -1, startPos: m.start() };
  G.mission = M; note(m.title, 'title'); sfx('cp');
  nextStage(M);
}
function nextStage(M) {
  M.si++;
  const st = M.def.stages[M.si];
  if (!st) return completeMission(M);
  st.begin(M);
}
function completeMission(M) {
  const m = M.def;
  if (!SAVE.done.includes(m.id)) SAVE.done.push(m.id);
  if (m.finale) for (const c of chars) c.cash += m.reward; else P.cash += m.reward;
  m.done && m.done();
  note('Mission passed  +₹' + m.reward.toLocaleString('en-IN') + (m.finale ? ' each' : ''), 'pass');
  sfx('pass');
  cleanupMission();
  saveGame();
  if (m.finale) setTimeout(() => showCredits(), 3500);
}
function failMission(reason) {
  if (!G.mission) return;
  note('Mission failed: ' + reason, 'fail'); sfx('fail');
  if (G.mission.def.finale) { G.jamLights = 0; G.signalJam = 0; }
  cleanupMission();
}
function cleanupMission() {
  G.mission = null; G.timerText = null; G.counter = null;
  for (const v of vehicles) if (v.mission && v.driver !== 'P') v.persist = false, v.mission = false;
  for (const v of vehicles) if (v.mission) v.mission = false;
  for (const p of peds) if (p.mission) { p.mission = false; if (!p.down) { p.hostile = false; p.state = 'walk'; } }
}
function updateMission(dt) {
  G.timerText = null; G.counter = null;
  const M = G.mission; if (!M) return;
  const st = M.def.stages[M.si];
  if (st.char && P.id !== st.char) return;
  const r = st.update(M, dt);
  if (r === 'next') nextStage(M);
  else if (r && r.startsWith('fail:')) failMission(r.slice(5));
}
function missionTarget() {
  const M = G.mission; if (!M) return null;
  const st = M.def.stages[M.si]; if (!st) return null;
  return st.target ? st.target(M) : null;
}

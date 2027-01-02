// How a floatie moves. Used for your own racer and, on the host, for the bots.
'use strict';
const GRAV = 24, AIR_GRAV = 18, HOP_EVERY = 4, STEER = 22, AIR_TURN = 1.7;   // floatier in the air than on the slide, so shortcuts are reachable

function launch(T, car, kick) {
  const F = T.at(car.s), a = car.a, p = T.surface(car.s, a, .3);
  // Speed along the slide, plus the sideways swing you had on the wall, plus the hop.
  const side = F.right.clone().multiplyScalar(Math.cos(a)).addScaledVector(F.up, Math.sin(a));
  const vel = F.fwd.clone().multiplyScalar(car.v).addScaledVector(side, car.va * HALF);
  vel.y += kick;
  car.air = { p, vel, from: car.s, t: 0, wings: car.wings };
  car.wings = false;
}

// Flight is always worked out in slices this long, so the landing circle and the real thing agree.
const AIR_DT = 1 / 180;

// One slice of flight. Returns 'fly', 'splash' or the spot landed on.
function airStep(T, air, input, dt) {
  const v = air.vel, flat = Math.hypot(v.x, v.z) || 1;
  // Steering in the air swings your whole flight round, and slides you sideways as on the slide.
  const w = input.steer * AIR_TURN * (input.turn || 1) * dt, x = v.x;
  v.x = x * Math.cos(w) - v.z * Math.sin(w);
  v.z = x * Math.sin(w) + v.z * Math.cos(w);
  air.lat = ((air.lat || 0) + input.steer * STEER * HALF * dt) * Math.pow(.12, dt);
  air.p.x += -v.z / flat * air.lat * dt;
  air.p.z += v.x / flat * air.lat * dt;
  if (input.dive && !air.dived) { air.dived = true; v.y = Math.min(v.y, -9); }
  v.y -= AIR_GRAV * (input.dive ? 2.8 : air.wings ? .6 : 1) * dt;
  const drag = 1 - (input.dive ? .35 : .06) * dt;
  v.x *= drag; v.z *= drag;
  air.p.addScaledVector(v, dt);
  air.t += dt;
  // Just after take-off, only slide you are actually sinking into counts: a dive, or the slide levelling out under you.
  const early = air.t <= .25;
  if (air.t > .05 && (early || v.y < 0)) {
    const hit = T.landing(air.p, early && v) || (!early && inPool(T, air.p));
    if (hit) return hit;
  }
  return air.p.y < T.minY - 12 ? 'splash' : 'fly';    // a miss only once you're under the whole world
}

// Where the splash pool sits. A slide that ends steeply must not drop it below where a fall counts as a miss.
function poolSpot(T) {
  const end = T.at(T.length), p = end.p.clone().addScaledVector(end.fwd, 27);
  p.y = end.p.y + Math.max(end.fwd.y, -.23) * 27;
  return { p, h: Math.atan2(end.fwd.x, end.fwd.z), end };
}

// Dropping into the pool counts too, but only into the water you can see (scenery.js: 28 across).
function inPool(T, at) {
  const { p } = poolSpot(T);
  return at.y <= p.y - 1.4 && Math.hypot(at.x - p.x, at.z - p.z) < 28 ? { s: T.length, a: 0, pool: true } : null;
}

// Where you would come down if you carried on like this.
function predict(T, air, input, dt = AIR_DT) {
  const ghost = { p: air.p.clone(), vel: air.vel.clone(), from: air.from, t: air.t, lat: air.lat, dived: air.dived, wings: air.wings };
  for (let i = 0; i < 20 / dt; i++) {
    const r = airStep(T, ghost, input, dt);
    if (r !== 'fly') return r === 'splash' ? null : { ...r, p: ghost.p };
  }
  return null;
}

// Bigger riders are slower but shove harder and are easier to run into; small ones are quick but get thrown about.
const massOf = car => car.mass || 1;
const paceOf = car => 1 + (1 - massOf(car)) * .2;
// Who is driving into whom: each side's speed towards the other, times its size. Positive means `car` loses.
function clash(car, o, ds, da) {
  const dir = Math.sign(da) || (car.id < o.id ? 1 : -1);          // from o across to car
  const along = Math.abs(ds) / 2.4, across = Math.abs(da) / .48, n = Math.hypot(along, across) || 1;
  const closing = Math.max(0, ds < 0 ? (o.v || car.v) - car.v : car.v - (o.v || car.v)) * along / n;
  const side = v => Math.max(0, v) * HALF * across / n;
  const theirs = 2 + (ds < 0 ? closing + .5 : 0) + side((o.va || 0) * dir);   // level: the one behind does the shoving
  const mine = 2 + (ds > 0 ? closing + .5 : 0) + side(-(car.va || 0) * dir);
  return theirs * massOf(o) - mine * massOf(car);
}

function step(T, car, input, dt, others, skill = 1) {
  car.boost = Math.max(0, car.boost - dt);
  car.cool = Math.max(0, car.cool - dt);
  car.stun = Math.max(0, car.stun - dt);
  car.shield = Math.max(0, (car.shield || 0) - dt);
  car.safe = Math.max(0, (car.safe || 0) - dt);
  car.soap = Math.max(0, (car.soap || 0) - dt);
  car.event = car.took = null;
  skill *= paceOf(car);
  if (T.river) return riverStep(T, car, input, dt, others, skill);
  if (car.air) {
    car.air.owed = (car.air.owed || 0) + dt;
    while (car.air && car.air.owed > AIR_DT - 1e-9) {
      car.air.owed -= AIR_DT;
      const r = airStep(T, car.air, input, AIR_DT);
      if (r === 'fly') continue;
      const from = car.air.from, vel = car.air.vel, flat = Math.hypot(vel.x, vel.z) || 1;
      const vx = vel.x;
      vel.x += -vel.z / flat * car.air.lat; vel.z += vx / flat * car.air.lat;
      if (r === 'splash') {                          // missed: back to where you left, slowly
        Object.assign(car, { air: null, s: from, a: 0, va: 0, v: 7, stun: .6, event: 'splash' });
      } else {
        const F = T.at(r.s);
        const along = vel.dot(F.fwd), hard = Math.max(0, -vel.dot(F.up) - 26);
        car.s = r.s; car.a = r.a;
        car.v = Math.max(10, Math.min(55, along - hard * .5));      // land facing downhill to keep speed
        car.va = Math.max(-2.5, Math.min(2.5, vel.dot(F.right) / HALF * .4));
        car.air = null;
        car.event = r.s - from > 60 ? 'snipe' : 'land';
        if (car.event === 'snipe') { car.boost = 1.8; car.gained = Math.round(r.s - from); }
      }
    }
    return;
  }
  const F = T.at(car.s), rim = F.tube ? TUBE_RIM : RIM;
  // Downhill pull against water drag; a tucked line down the middle is quickest.
  let push = GRAV * F.slope * 1.35 + 3 - car.v * car.v * .0068 * (1 + Math.abs(car.a) * .12) / (skill * skill);
  if (car.boost) push += 22;
  // Soaped: you lose your grip, fishtail from side to side and slow right down.
  if (car.soap) { push -= 24; car.va += Math.sin(car.soap * 7) * 11 * dt; }
  for (const o of others) {
    if (o === car || o.air || o.flying) continue;
    const ds = o.s - car.s, da = car.a - o.a;
    if (ds > 1.6 && ds < 14 && Math.abs(da) < .3) push += 2.5;                 // slipstream
    const reach = (massOf(car) + massOf(o)) / 2;                // big floaties take up more slide
    if (!car.shield && !car.safe && Math.abs(ds) < 2.4 * reach && Math.abs(da) < .48 * reach) {               // bump
      const shove = Math.max(.6, Math.min(1.6, massOf(o) / massOf(car)));
      const away = Math.sign(da) || (car.id < o.id ? 1 : -1), level = T.bump || 0;
      // Each phone works out its own side of it.
      const beaten = clash(car, o, ds / reach, da / reach) > 0;
      car.va += away * 20 * dt * shove;
      push += (ds > 0 ? -1 : 1) * 18 * shove;
      if (!car.stun) { car.va += away * 1.4 * shove; car.stun = .3; car.event = 'bump'; }
      if (level && beaten && !(car.team != null && o.team === car.team)) {
        const grip = (car.perk === 'anchor' ? .6 : 1) * (o.perk === 'bruiser' ? 1.3 : 1);
        car.va = away * (level > 1 ? 5.5 : 3.2) * grip * shove;
        car.v *= level > 1 ? .78 : .9;
        car.safe = 1.8; car.stun = .6; car.event = 'swept';
        // Right off the slide: in the air, with a chance to steer back on.
        if (level > 1 && grip * shove >= 1 && !F.tube && car.s < T.length - 60) return launch(T, car, 9);
      }
    }
  }
  car.v = Math.max(5, Math.min(58, car.v + push * dt));
  // Bends throw you up the wall, gravity swings you back.
  car.va += (input.steer * STEER * (car.soap ? .35 : 1) - F.curve * car.v * car.v * .17 * Math.cos(car.a) - 9 * Math.sin(car.a)) * dt;
  car.va *= Math.pow(.12, dt);
  car.a += car.va * dt;
  const was = car.s;
  car.s += car.v * dt;

  if (input.jump && !car.cool && !F.tube && car.s < T.length - 50) {
    car.cool = HOP_EVERY; car.event = 'hop';
    return launch(T, car, 12);
  }
  if (Math.abs(car.a) > rim) {
    if (!F.tube && car.va * Math.sign(car.a) > 1.7 && car.s < T.length - 60) { car.event = 'hop'; return launch(T, car, 7); }
    car.a = Math.sign(car.a) * rim; car.va *= -.35;
  }
  T.ramps.forEach(s => { if (!car.air && was <= s && car.s > s) { car.event = 'hop'; launch(T, car, 14); car.air.p.addScaledVector(T.at(s).up, T.kick(s)); } });
  T.boosts.forEach((b, i) => {
    if (!car.hit.has(i) && !T.taken.has(i) && was <= b.s && car.s > b.s && Math.abs(car.a - b.a) < .42) {
      car.hit.add(i); T.taken.add(i); car.took = i; car.boost = 1.5; car.cool = 0; car.event = 'boost';
    }
  });
  T.items.forEach((b, i) => {
    if (!car.hit.has('i' + i) && !T.taken.has('i' + i) && was <= b.s && car.s > b.s && Math.abs(car.a - b.a) < .42) { car.hit.add('i' + i); T.taken.add('i' + i); car.took = 'i' + i; car.event = 'item'; }
  });
  T.buoys.forEach(b => {
    if (!car.shield && was <= b.s && car.s > b.s && Math.abs(car.a - b.a) < .27) {
      car.v *= .6; car.va += (Math.sign(car.a - b.a) || 1) * 2.2; car.stun = .4; car.event = 'bump';
    }
  });
}

// On the river: flat water between two banks. Tap to hop (over buoys and other floaties); hold it while
// steering to drift, and let go for a burst of speed.
function riverStep(T, car, input, dt, others, skill) {
  const thin = T.thin, F = T.at(car.s), soap = car.soap > 0;
  car.hopT = Math.max(0, (car.hopT || 0) - dt);
  if (input.jump && !car.cool) { car.cool = .9; car.hopT = .45; car.event = 'hop'; }
  if (input.held) { if (Math.abs(input.steer) > .2) car.drift = (car.drift || 0) + dt; }
  else if (car.drift) {
    if (car.drift > .6) { car.boost = Math.max(car.boost, car.drift > 1.5 ? 1.5 : .8); car.event = 'boost'; }
    car.drift = 0;
  }
  let top = (car.boost ? 43 : 30) * skill;
  if (!car.boost && Math.abs(car.a) > RIM * .82) top -= 7;                  // slack water by the bank
  if (soap) { top -= 12; car.va += Math.sin(car.soap * 7) * 5 * dt; }
  for (const o of others) {
    if (o === car) continue;
    const ds = o.s - car.s, da = car.a - o.a;
    if (ds > 1.6 && ds < 14 && Math.abs(da) < .3 * thin) top += 3;           // slipstream
    const reach = (massOf(car) + massOf(o)) / 2;
    if (car.hopT || car.shield || car.safe || Math.abs(ds) >= 2.4 * reach || Math.abs(da) >= .48 * thin * reach) continue;
    const shove = Math.max(.6, Math.min(1.6, massOf(o) / massOf(car))), edge = clash(car, o, ds / reach, da / reach / thin);
    const away = Math.sign(da) || (car.id < o.id ? 1 : -1), level = T.bump || 0;
    car.va += away * 9 * dt * shove;
    car.v += (ds > 0 ? -1 : 1) * 10 * dt * shove;
    if (!car.stun) { car.va += away * .8 * shove; car.stun = .3; car.event = 'bump'; }
    if (level && edge > 1 && !(car.team != null && o.team === car.team)) {
      const grip = (car.perk === 'anchor' ? .6 : 1) * (o.perk === 'bruiser' ? 1.3 : 1);
      car.va = away * (level > 1 ? 3.6 : 2.2) * grip * shove;
      car.v *= level > 1 ? .7 : .85;
      car.safe = 1.8; car.stun = .6; car.event = 'swept';
    }
  }
  car.v = Math.max(5, car.v + (top - car.v) * Math.min(1, dt * (top > car.v ? 1.1 : .9)));
  car.va += (input.steer * (soap ? 3 : input.held ? 11 : 8) - F.curve * car.v * car.v * .14) * dt;
  car.va *= Math.pow(.03, dt);
  car.a += car.va * dt;
  const was = car.s;
  car.s += car.v * dt;
  if (Math.abs(car.a) > RIM) { car.a = Math.sign(car.a) * RIM; car.va *= -.5; car.v *= 1 - Math.min(.5, dt * 2); }
  const hit = (b, reach) => was <= b.s && car.s > b.s && Math.abs(car.a - b.a) < reach * thin;
  T.boosts.forEach((b, i) => {
    if (!car.hit.has(i) && !T.taken.has(i) && hit(b, .42)) { car.hit.add(i); T.taken.add(i); car.took = i; car.boost = 1.3; car.event = 'boost'; }
  });
  T.items.forEach((b, i) => {
    if (!car.hit.has('i' + i) && !T.taken.has('i' + i) && hit(b, .42)) { car.hit.add('i' + i); T.taken.add('i' + i); car.took = 'i' + i; car.event = 'item'; }
  });
  if (!car.shield && !car.hopT) T.buoys.forEach(b => {
    if (hit(b, .3)) { car.v *= .6; car.va += (Math.sign(car.a - b.a) || 1) * 1.5; car.stun = .4; car.event = 'bump'; }
  });
}

// What comes out of a mystery box. Soaping is pointless from the front, so the leader gets a bubble.
const ITEMS = { rocket: ['ROCKET!', '#ffe95c'], bubble: ['BUBBLE SHIELD', '#9fe8ff'], wings: ['WINGS! Your next hop flies far', '#ffffff'], soap: ['SOAP! Everyone ahead slips', '#ff8fd0'] };
function useItem(car, leading, river) {
  const names = Object.keys(ITEMS).filter(k => !(leading && k === 'soap') && !(river && k === 'wings'));
  const got = names[Math.random() * names.length | 0];
  if (got === 'rocket') car.boost = 3.5;
  if (got === 'bubble') car.shield = 7;
  if (got === 'wings') { car.wings = true; car.cool = 0; }
  return got;
}

function botDrive(T, car, bot, dt, others = []) {
  const input = { steer: 0, jump: false, dive: false };
  const clamp = x => Math.max(-1, Math.min(1, x));
  bot.t -= dt;
  if (car.air) {
    // Dive once diving would still come down somewhere further on.
    const p = predict(T, car.air, { steer: 0, dive: true }, 1 / 30);     // rough is fine for bots
    input.dive = !!p && p.s > car.air.from + 40;
    // If flying on like this misses, or another line goes further, turn that way.
    let best = predict(T, car.air, { steer: 0, dive: false }, 1 / 30)?.s || 0;
    for (const steer of [-.5, .5, -1, 1]) {
      const q = predict(T, car.air, { steer, dive: false }, 1 / 30);
      if (q && q.s > best + 12) { best = q.s; input.steer = steer; input.dive = false; }
    }
    return input;
  }
  if (bot.t <= 0) {
    const ring = T.boosts.find((b, i) => !T.taken.has(i) && b.s > car.s + 4 && b.s < car.s + 35);
    bot.aim = ring && Math.random() < bot.skill - .25 ? ring.a : (Math.random() - .5) * 1.1;
    bot.t = .4 + Math.random();
    // Floaties like to barge: often head for whoever is alongside.
    const near = [...others].find(o => o !== car && !o.air && !o.flying && Math.abs(o.s - car.s) < 8);
    if (near && Math.random() < .55) bot.aim = near.a;
    // Now and then a bot spots a shortcut and goes for it.
    if (!T.river && !car.cool && Math.random() < .35) {
      const F = T.at(car.s);
      const vel = F.fwd.clone().multiplyScalar(car.v);
      vel.y += 12;
      const p = !F.tube && predict(T, { p: T.surface(car.s, car.a, .3), vel, from: car.s, t: 0 }, { steer: 0, dive: false }, 1 / 30);
      input.jump = !!p && p.s - car.s > 70;
    }
  }
  const buoy = T.buoys.find(b => b.s > car.s && b.s < car.s + 18 && Math.abs(b.a - bot.aim) < .35);
  if (buoy && bot.skill > .85) bot.aim = buoy.a > 0 ? buoy.a - .6 : buoy.a + .6;
  input.steer = clamp((bot.aim - car.a) * 3 - car.va * .5);
  // On the river the better bots drift the bends.
  if (T.river) input.held = bot.skill > .85 && Math.abs(T.at(car.s + 8).curve) > .02;
  return input;
}

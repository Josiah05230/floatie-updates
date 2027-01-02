// The arcade: which game the room is playing, and the rules they share for "last one standing".
// The slide race lives in game.js; Bumper Pool and Splash Beat each have their own file.
'use strict';
const GAMES = {
  slide: { name: 'Slide Race', art: '<path d="M14 2c0 8-9 9-9 15 0 4 4 5 4 5M21 2c0 10-9 10-9 15 0 3 4 5 4 5"/>' },
  river: { name: 'River Rally', art: '<path d="M12 4c5 0 9 2 9 5s-4 3-4 6 3 5-3 5-11-2-11-8 4-8 9-8zM6 4v7M6 4h5l-2 2 2 2H6"/>' },
  last: { name: 'Last Splash', art: '<path d="M2 15c3-9 9-10 12-6-4 0-4 6 1 6 2 0 4-1 5-3 1 5-3 9-8 9H2zM17 5h.01M21 8h.01"/>' },
  pool: { name: 'Bumper Pool', art: '<circle cx="7.5" cy="14" r="4.5"/><circle cx="17" cy="10" r="4.5"/><path d="M11.5 11.5l1 .8M3 5l3 2M21 19l-3-2"/>' },
  paddle: { name: 'Paddle Splash', art: '<path d="M4 20h10M10 4h10"/><circle cx="12" cy="12" r="2.5"/>' },
  wake: { name: 'Wake Riders', art: '<path d="M3 20c0-8 10-2 10-9"/><circle cx="15" cy="7" r="3"/>' },
  bombs: { name: 'Splash Bombs', art: '<circle cx="11" cy="14" r="7"/><path d="M15 8l3-3M19 2v2M22 5h-2"/>' },
  tiles: { name: 'Sinking Tiles', art: '<path d="M3 5h7v7H3zM14 5h7v7h-7zM3 15h7v5H3zM14 18l3 3 4-4"/>' },
  hop: { name: 'Lily Hop', art: '<path d="M5 19c2-14 12-14 14 0M15 16l4 3 2-5"/>' },
  golf: { name: 'Floatie Golf', art: '<path d="M7 21V3l10 4-10 4M4 21h14"/>' },
  tide: { name: 'Tide Stacker', art: '<path d="M4 4h5v5H4zM9 9h5v5H9zM14 9h5v5h-5zM2 19c3-3 5 3 10 0s7 3 10 0"/>' },
  beat: { name: 'Splash Beat', art: '<path d="M3 19h18M5 19c0-9 7-12 10-6M13 13h4v-4M19 3v8M19 3l3 2"/>' },
};
const MINI = {};                       // games with their own scene: { start, tick, msg, host, hostTick }
const BEATS = ['Level 1', 'Level 2', 'Level 3', 'Endless'];
let beatLevel = store.get('beat', 'Level 1');
const RIVERS = ['Any', ...Object.keys(COURSES)];
let course = store.get('course', 'Any');
const PADDLES = { Auto: 0, 'Vs bot': 2, '4-way': 4 };
let paddleMode = store.get('paddle', 'Auto');
const RACING = g => g === 'slide' || g === 'river';      // races with finishers, cups and teams

// Built once and then only restyled: a lobby update must not swap a button out from under a finger.
function drawArcade() {
  const games = $('games'), levels = $('levels'), rivers = $('rivers'), modes = $('modes');
  if (!games.children.length) {
    for (const [id, g] of Object.entries(GAMES)) {
      const el = document.createElement('button');
      el.className = 'game';
      el.dataset.game = id;
      el.innerHTML = `<svg viewBox="0 0 24 24">${g.art}</svg><span>${g.name}</span>`;
      el.onclick = () => { H.game = id; store.set('game', id); sendLobby(); drawArcade(); };
      games.append(el);
    }
    for (const l of BEATS) {
      const el = Object.assign(document.createElement('button'), { textContent: l });
      el.onclick = () => { beatLevel = l; store.set('beat', l); sendLobby(); drawArcade(); };
      levels.append(el);
    }
    for (const c of RIVERS) {
      const el = Object.assign(document.createElement('button'), { textContent: c });
      el.onclick = () => { course = c; store.set('course', c); sendLobby(); drawArcade(); };
      rivers.append(el);
    }
    for (const p in PADDLES) {
      const el = Object.assign(document.createElement('button'), { textContent: p });
      el.onclick = () => { paddleMode = p; store.set('paddle', p); sendLobby(); drawArcade(); };
      modes.append(el);
    }
  }
  const now = HOST ? H.game : lobby.game || 'slide', level = HOST ? beatLevel : lobby.level;
  const format = HOST ? H.format : lobby.format || 'race', round = HOST ? H.cup?.round || 0 : lobby.round || 0;
  rivers.hidden = now !== 'river';
  const seats = HOST ? paddleMode : lobby.paddle || 'Auto';
  modes.hidden = now !== 'paddle';
  for (const el of modes.children) { el.classList.toggle('sel', el.textContent === seats); el.disabled = !HOST; }
  const picked = HOST ? course : lobby.course;
  for (const el of rivers.children) { el.classList.toggle('sel', el.textContent === picked); el.disabled = !HOST; }
  // Two switches, Cup and Teams, in any mix.
  const on = { cup: format.endsWith('cup'), teams: format.startsWith('team') };
  for (const el of $('format').children) {
    const f = el.dataset.f;
    el.classList.toggle('sel', on[f]);
    el.disabled = !HOST;
    el.textContent = f === 'teams' ? 'Teams' : on.cup && round ? `Cup ${round + 1}/${CUP_RACES}` : 'Cup';
    el.onclick = () => {
      const next = { ...on, [f]: !on[f] };
      H.format = next.teams ? next.cup ? 'teamcup' : 'teams' : next.cup ? 'cup' : 'race';
      H.cup = null; store.set('format', H.format); sendLobby(); drawArcade(); drawLobby();
    };
  }
  // The main screen only says what is picked; the choosing happens on its own page.
  const extra = [now === 'river' ? picked : now === 'beat' ? level : now === 'paddle' ? seats : '', on.teams ? 'Teams' : '', on.cup ? round ? `Cup ${round + 1}/${CUP_RACES}` : 'Cup' : ''].filter(Boolean).join(', ');
  const chosen = GAMES[now] || GAMES.slide, card = $('game-btn');
  card.innerHTML = `<svg viewBox="0 0 24 24">${chosen.art}</svg><span><b>${chosen.name}</b><small>${extra || (HOST ? 'Tap to change' : 'Host picks')}</small></span>`;
  card.disabled = !HOST;
  for (const el of games.children) { el.classList.toggle('sel', el.dataset.game === now); el.disabled = !HOST; }
  levels.hidden = now !== 'beat';
  for (const el of levels.children) { el.classList.toggle('sel', el.textContent === level); el.disabled = !HOST; }
}

// ---------- host: last one standing ----------
function knockOut(R, e) {
  if (!e || e.done || e.out) return;
  e.out = true;
  e.time = Math.max(0, (performance.now() - R.t0) / 1000);
  R.fallen.push(e.id);
  standing(R);
}
const outList = R => [...R.ents.values()].filter(e => e.out).map(e => e.id);
// Over when one floatie is left, nobody alive is a person, or someone has reached the end.
function standing(R, force) {
  if (R !== H.race) return;
  const all = [...R.ents.values()], alive = all.filter(e => !e.out && !e.done), level = R.game === 'beat' && R.level !== 'Endless';
  const oneSide = R.format.startsWith('team') && alive.length && alive.every(e => e.team === alive[0].team);     // the other team is all out
  const over = force || oneSide || (level ? alive.every(e => e.bot)
    : all.some(e => e.done) || alive.every(e => e.bot) || (alive.length <= 1 && R.start > 1));
  if (!over) return;
  const now = (performance.now() - R.t0) / 1000;
  for (const e of alive) e.time = now;
  let order;
  if (level) {                                   // a level is scored on bumps, fewest first
    const bumps = e => e.bot ? e.fails.length : e.hits ?? 999;
    order = all.sort((a, b) => bumps(a) - bumps(b));
    for (const e of all) e.score = e.done || e.bot ? `${bumps(e)} bump${bumps(e) === 1 ? '' : 's'}` : 'DNF';
  } else {
    const done = R.order.map(id => R.ents.get(id)).filter(Boolean);
    alive.sort((a, b) => (b.state?.[0] || 0) - (a.state?.[0] || 0));
    order = [...done, ...(R.game === 'last' || R.game === 'hop' ? alive : alive.sort((a, b) => !!a.bot - !!b.bot)), ...R.fallen.map(id => R.ents.get(id)).filter(Boolean).reverse()];
  }
  conclude(R, order);
}

// ---------- Last Splash: the slide, with a wall of water coming down behind everyone ----------
const waveAt = t => t < 4 ? -40 : -40 + 17 * (t - 4) + .11 * (t - 4) ** 2;
function lastTick(R, now) {
  const wave = waveAt((now - R.t0) / 1000);
  for (const e of R.ents.values()) {
    if (e.done || e.out) continue;
    const car = e.bot && race?.cars.get(e.id);
    if ((car && car.event === 'splash') || (e.state && e.state[0] < wave)) knockOut(R, e);
    if (R !== H.race) return;
  }
}
function waveMesh() {
  const all = new THREE.Group();
  const water = new THREE.MeshBasicMaterial({ color: 0x35c8ff, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false });
  const foamy = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const wall = new THREE.Mesh(new THREE.CircleGeometry(HALF * 1.5, 28), water);
  wall.position.y = HALF * .7;
  all.add(wall);
  const ball = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(ball, foamy), a = i / 40 * Math.PI * 2;
    m.position.set(Math.cos(a) * HALF * 1.45, HALF * .7 + Math.sin(a) * HALF * 1.45, (i % 3) * .4);
    m.scale.setScalar(.6 + (i % 5) * .18);
    all.add(m);
  }
  return all;
}

// ---------- games with their own scene ----------
// Everything the two of them share: the scene, the floaties, reporting and being out.
function miniStart(m, group) {
  race = { mini: MINI[m.game], game: m.game, seed: m.seed, offline: 0, heard: 0, group, cars: new Map(), t0: performance.now() + (m.in ?? 3500), steer: 0, jump: false, dive: false, sent: 0, done: false, over: false, out: false, camReady: false, beat: 4, popUntil: 0 };
  scene.add(group);
  for (const e of m.ents) {
    const car = newCar(e);
    car.shadow.visible = false;
    race.cars.set(e.id, car);
    group.add(car.mesh);
  }
  $('bar').innerHTML = '';
  $('soap').classList.remove('on');
  $('ends').textContent = '';
  show(null);
  $('bar').style.display = 'none';
  $('place').textContent = $('speed').textContent = '';
}
// Countdown, banners and the lost-signal sign. Returns seconds since the start.
function miniClock(now) {
  const left = (race.t0 - now) / 1000;
  race.live = left <= 0;
  const beat = Math.max(0, Math.ceil(Math.min(3, left)));
  if (left <= 3.5 && beat !== race.beat) { race.beat = beat; SOUND.play(beat ? 'count' : 'go'); }
  $('big').textContent = left > 3.5 ? '...' : left > 0 ? beat : left > -.8 ? 'GO!' : '';
  $('nosignal').style.display = !HOST && (race.offline || (!race.over && left < -1.5 && now - race.heard > 1500)) ? 'block' : 'none';
  if (now > race.popUntil) $('pop').textContent = '';
  return -left;
}
function iAmOut() {
  if (race.out || race.over) return;
  race.out = true;
  pop('Out!', '#ff8a8a');
  SOUND.play('splash');
  toHost({ t: 'out' });
}
function miniEnd() { $('duck').style.display = 'none'; }

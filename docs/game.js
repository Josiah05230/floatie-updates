// Floatie Frenzy. Every phone drives its own racer; the host phone runs the
// lobby, the bots and the finishing order. The server only passes messages on.
'use strict';
const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
// On a web address (https) there is no game server: phones connect to each other, by room code.
const ONLINE = location.protocol === 'https:' || Q.has('online');
const HOST = Q.has('host') || (ONLINE && !Q.has('room'));
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), n => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[n % 31]).join('');
let ROOM = (Q.get('room') || '').toUpperCase();
// The app's host takes friends two ways at once: over its hotspot, and over the internet by room code.
const BOTH = HOST && !ONLINE && !!(window.Android || Q.has('net'));
const WEB = 'https://josiah05230.github.io/floatie-updates/';
if (ONLINE && HOST || BOTH) {                       // your own code stays the same, so a saved link keeps working
  try { ROOM = localStorage.getItem('ff.room') || newCode(); localStorage.setItem('ff.room', ROOM); } catch { ROOM = newCode(); }
}
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('ff.' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('ff.' + k, JSON.stringify(v)); } catch {} },
};

// Coins are kept as two totals that only go up, so two phones can be merged by taking the larger.
const record = () => store.get('record', {});
const purse = () => (record().got || 0) - (record().spent || 0);
const owns = key => !!record().owned?.includes(key);
const earnCoins = n => store.set('record', { ...record(), got: (record().got || 0) + n });
const price = x => x.cost || (x.plays ? 40 + x.plays * 20 : Math.min(2000, 80 + x.wins * 40));
const has = (kind, x) => RACERS.earned(x, myWins, myPlays, record()) || owns(kind + ':' + x.id);
// One perk at a time, bought with coins.
const PERKS = [{ id: 'boost', name: 'Head Start', icon: 'flash', cost: 150 }, { id: 'magnet', name: 'Coin Magnet', icon: 'magnet', cost: 200 },
  { id: 'anchor', name: 'Heavy', icon: 'anchor', cost: 250 }, { id: 'bruiser', name: 'Bruiser', icon: 'bruiser', cost: 300 }];
const CAPSULE = 60, REFUND = 25;

// A short diary on each phone, sent to the game's database so a problem someone had can be looked up.
function LOG(text) {
  store.set('log', [...store.get('log', []), new Date().toISOString().slice(5, 19) + ' ' + text].slice(-150));
  clearTimeout(LOG.later);
  LOG.later = setTimeout(() => FRIENDS.log(store.get('log', []).join('\n')), 4000);
}
addEventListener('error', e => LOG(`error ${e.message} ${(e.filename || '').split('/').pop()}:${e.lineno}`));
addEventListener('unhandledrejection', e => LOG('reject ' + (e.reason?.message || e.reason)));
document.addEventListener('visibilitychange', () => LOG(document.hidden ? 'hidden' : 'shown'));

// ---------- settings ----------
const DEFAULTS = { turn: 100, air: 100, hop: 96, side: 'Right', dist: 100, height: 100, vol: 100, gfx: 'Sharp', cam: 'Calm', items: 'On', ring: null, field: 6, bump: 'Medium', skill: 'Normal', len: 'Normal', track: 'Surprise' };
const TURN = .9, AIR = 1.2;   // what 100% turn speed means, on the slide and in the air
const cfg = { ...DEFAULTS, vol: store.get('sound', 1) ? 100 : 0, ...store.get('cfg', {}) };
if (!('air' in store.get('cfg', {}))) cfg.air = cfg.turn;     // keeps what they had before the two were split
const SKILL = { Easy: [.7, .12], Normal: [.84, .14], Hard: [.98, .08] };      // slowest bot, spread
const LEN = { Short: 380, Normal: 620, Long: 900 };

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
const sharpest = () => cfg.gfx === 'Smooth' ? 1 : Math.min(devicePixelRatio, 2);
let sharp = sharpest();
renderer.setPixelRatio(sharp);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x8fd8ff, 220, 1500);
const camera = new THREE.PerspectiveCamera(70, 1, .3, 1800);
const clock = { value: 0 };
const spray = makeSpray(scene);
// Where you will come down while airborne: green is further on, red is a swim.
const marker = new THREE.Mesh(new THREE.TorusGeometry(1.6, .22, 8, 28), new THREE.MeshBasicMaterial({ color: 0x4cc38a, depthTest: false, transparent: true }));
marker.rotation.x = Math.PI / 2;
marker.renderOrder = 10;
marker.visible = false;
scene.add(marker);
const hemi = new THREE.HemisphereLight(0xffffff, 0x4488aa, .95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4dd, 1.9);
sun.position.set(1, 2, 1);
scene.add(sun);
const skyDome = makeSky(scene, hemi, sun, renderer);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- racer pictures for the menu ----------
// Drawn when first asked for, in whatever ring colour that player picked.
const thumb = (() => {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setSize(160, 160);
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(35, 1, .1, 20), made = {};
  c.position.set(1.6, 2.3, -4);
  c.lookAt(0, .9, 0);
  s.add(new THREE.HemisphereLight(0xffffff, 0x667788, 2.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 3, -3);
  s.add(key);
  return (id, ring = null, face = null, ride = 'tube', head = null) => made[id + ring + face + ride + head] || (() => {
    const m = RACERS.make(id, ring, face, ride, head);
    // The giant ones need the camera further back.
    const size = RACERS.byId[id]?.size, k = size ? Math.max(1, .82 * Math.max(...size)) : 1, mid = .9 * Math.sqrt(k);
    c.position.set(1.6 * k, mid + 1.4 * k, -4 * k);
    c.lookAt(0, mid, 0);
    s.add(m);
    r.render(s, c);
    s.remove(m);
    const url = r.domElement.toDataURL();
    // A face still loading is not kept; the menu is drawn again when it is ready.
    // (A picture that will not load must not redraw for ever.)
    if (face && !RACERS.face(face).ok) RACERS.face(face).ready.then(() => { if (RACERS.face(face).ok) { drawGrid(); drawLobby(); } });
    else made[id + ring + face + ride + head] = url;
    return url;
  })();
})();

// ---------- state ----------
let myId = null, lobby = { players: [], bots: true, racing: false }, myWins = 0, myPlays = 0;
// Slides and skies open with wins, or with three races played for each win they ask for.
const lookScore = () => Math.max(myWins, myPlays / 3 | 0);
let skin = store.get('skin', 'duck');
$('name').value = store.get('name', '');
let race = null;

// ---------- network ----------
let ws = null, net = null;
const send = m => { for (const s of [ws, net]) if (s && s.readyState === 1) s.send(JSON.stringify(m)); };
// The host's clock as this phone reads it, so every position can say when it was true.
let hostClock = { ahead: 0, rtt: 1e9 };
const hostNow = () => performance.now() + (HOST ? 0 : hostClock.ahead);
// The clock is read all the time, not just mid-race, so it is ready before the start.
setInterval(() => { if (!HOST && answered && !document.hidden) send({ t: 'ping', c: performance.now() }); }, 2000);
const toHost = m => HOST ? hostGot('host', m) : send(m);
const toAll = m => { if (HOST) { send({ to: null, m }); clientGot(m); } };
const toOne = (id, m) => id === 'host' ? clientGot(m) : send({ to: id, m });

function connect() {
  ws = ONLINE ? onlineSocket(HOST, ROOM) : new WebSocket(`ws://${location.host}/ws${HOST ? '?host=1' : ''}`);
  ws.onopen = () => { $('msg').textContent = ''; if (!HOST) { answered = false; hostClock = { ahead: 0, rtt: 1e9 }; heardAny = performance.now(); greet(ws); } };
  opened = performance.now();
  ws.onclose = () => {
    if (kicked) return;
    $('msg').textContent = ONLINE ? 'Cannot reach your friend. Is their game open? Trying again...' : 'Lost the host. Trying again...';
    // Mid-race, keep sliding on this phone and reconnect underneath it.
    if (!HOST) {
      answered = false;
      if (race) race.offline = race.offline || performance.now();
      else { lobby = { players: [], bots: true, racing: false }; drawLobby(); }
    }
    setTimeout(connect, 1500);
  };
  ws.onmessage = e => {
    heardAny = performance.now();
    const d = JSON.parse(e.data);
    if (!HOST) return clientGot(d);
    if (d.gone) hostGone(d.gone); else hostGot(d.from, d.m);
  };
  if (HOST) hello();
}
// A connection can die without saying so, which left people sitting alone. Pings are answered every 2 s, so silence means start over.
let heardAny = 0, opened = 0, watched = performance.now();
function redial(why) {
  const old = ws, closed = old.onclose;
  LOG('redial: ' + why);
  old.onopen = old.onmessage = old.onclose = null;
  old.close();
  closed();
}
setInterval(() => {
  const now = performance.now(), slept = now - watched > 5000;
  watched = now;
  if (HOST || kicked || !ws) return;
  if (slept || document.hidden) { heardAny = opened = now; return; }
  if (ws.readyState === 1 && now - heardAny > 12000) redial('silent');
  else if (ws.readyState === 0 && now - opened > 20000) redial('never opened');
}, 2000);
// myConn is what the host calls this connection; myId is our floatie, which outlives a dropped one.
let answered = false, myConn = null, kicked = false;
// The host may still be loading (it reloads to update), so say hello until it answers.
function greet(sock) {
  if (kicked || sock !== ws || sock.readyState !== 1 || answered) return;
  hello();
  setTimeout(() => greet(sock), 2000);
}
if (BOTH) {
  net = onlineSocket(true, ROOM);
  net.onmessage = e => { const d = JSON.parse(e.data); if (d.gone) hostGone(d.gone); else hostGot(d.from, d.m); };
}
// A key kept on each phone, so wins follow the player even if the name changes.
const key = store.get('key', null) || Math.random().toString(36).slice(2, 12);
store.set('key', key);
// Friends needs the internet, so it runs on our own page, not on a hotspot host's address.
// Automated tests stay off the real Firebase (it limits new accounts per hour) unless they ask for it.
const SOCIAL = (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')
  && (!navigator.webdriver || !!localStorage.getItem('ff.testfriends'));
const myFriendCode = () => store.get('account', null)?.code || (window.Android && Android.friendCode ? Android.friendCode() : '');
// Each phone also remembers its own record, so unlocks follow a player to another host.
const hello = () => toHost({ t: 'hello', key, fc: myFriendCode(), name: $('name').value.trim() || 'Player', skin, head: store.get('head', null), ring: cfg.ring, ride: looks.ride, banner: store.get('banner', 'plain'), art: store.get('banner') === 'draw' ? store.get('art', null) : null, perk: store.get('perk', null), face: skin === 'selfie' ? store.get('face', null) : null, ...store.get('record', {}) });

// Closing or switching apps does not always drop the connection, so a phone on screen says it is here.
const sayHere = () => { if (!HOST && answered && !kicked && !document.hidden) send({ t: 'here' }); };
setInterval(sayHere, 3000);
document.addEventListener('visibilitychange', sayHere);

// Personal bests: kept in the record (so they follow a Google account) and shown to people you play with.
const statRow = s => [['Fastest', s?.best ? clockTime(s.best) : '-'], ['Longest snipe', s?.far ? s.far + ' m' : '-'], ['Snipes', s?.snipes || 0]]
  .map(([label, v]) => `<div><b>${v}</b><small>${label}</small></div>`).join('');
const cleanStats = m => ({ best: Math.min(3600, Math.max(0, +m.best || 0)), far: Math.min(99999, Math.max(0, m.far | 0)), snipes: Math.max(0, m.snipes | 0) });

// ---------- host ----------
const H = { players: new Map(), bots: store.get('bots', true), race: null, out: new Set(), game: store.get('game', 'slide'), format: store.get('format', 'race'), cup: null, picks: {} };
const POINTS = [10, 7, 5, 4, 3, 2, 1], CUP_RACES = 3, TEAM_RING = [0xff3b30, 0x0a84ff], TEAM_NAME = ['Red', 'Blue'];
const winsOf = k => store.get('wins', {})[k] || 0;
const playsOf = k => store.get('plays', {})[k] || 0;
// A phone forgets its key when the hotspot's address changes, so the same name gets its wins back.
function claimWins(k, name) {
  if (name === 'player') return;
  const names = store.get('names', {}), wins = store.get('wins', {}), old = names[name];
  if (old && old !== k && (wins[old] || playsOf(old)) && ![...H.players.values()].some(p => p.key === old)) {
    wins[k] = (wins[k] || 0) + (wins[old] || 0);
    delete wins[old];
    store.set('wins', wins);
    const plays = store.get('plays', {});
    plays[k] = (plays[k] || 0) + (plays[old] || 0);
    delete plays[old];
    store.set('plays', plays);
  }
  names[name] = k;
  store.set('names', names);
}

// Lost progress given back, looked up by a hash of the player's name so the name is not published.
const GIVEN = { 1521185997: 3 };
const nameHash = n => [...String(n).toLowerCase().replace(/[^a-z]/g, '')].reduce((h, c) => (h * 33 + c.charCodeAt()) >>> 0, 5381);
// Put someone out of the room. 'moved' means the same person came back on a new connection.
function kick(id, why) {
  H.out.add(id);
  toOne(id, { t: 'kicked', why });
  H.players.delete(id);
  const e = racerOf(id);
  if (e && why !== 'moved') dropRacer(e.id);
  sendLobby();
}
// A new arrival with the same account or name pushes out the older one.
function dedupe(id, k, name) {
  const was = H.players.get(id);
  if (id === 'host' || (was && was.name.toLowerCase() === name)) return;
  for (const p of [...H.players.values()]) {
    if (p.id === id || p.id === 'host' || !(p.key === k || (name !== 'player' && p.name.toLowerCase() === name))) continue;
    const e = racerOf(p.id);
    if (e) e.key = k;              // the newcomer takes over their floatie
    kick(p.id, 'moved');
  }
}
const isFace = f => typeof f === 'string' && f.length < 120000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f);
function hostGot(id, m) {
  if (H.out.has(id)) return;
  const p = H.players.get(id);
  if (p) p.seen = performance.now();
  if (m.t === 'here') {
    if (p) p.beats = true; else toOne(id, { t: 'who' });
    return;
  }
  if (m.t === 'hello') {
    const k = String(m.key).slice(0, 20);
    dedupe(id, k, String(m.name).slice(0, 12).toLowerCase());
    claimWins(k, String(m.name).slice(0, 12).toLowerCase());
    for (const [book, n] of [['wins', Math.max(m.wins | 0, GIVEN[nameHash(m.name)] | 0)], ['plays', m.plays | 0]]) {
      const all = store.get(book, {});
      if (n > (all[k] || 0)) { all[k] = n; store.set(book, all); }
    }
    const w = winsOf(k);
    const bought = key => Array.isArray(m.owned) && m.owned.includes(key);
    const ok = RACERS.byId[m.skin] && (RACERS.earned(RACERS.byId[m.skin], w, playsOf(k), m) || bought('skin:' + m.skin));
    if (!H.players.has(id)) toOne(id, { t: 'chatlog', list: CHAT.history() });
    H.players.set(id, { id, key: k, name: String(m.name).slice(0, 12), skin: ok ? m.skin : 'duck', head: String(m.head || '').split('.').slice(0, 2).map(x => RACERS.canMix(x) && (RACERS.earned(RACERS.byId[x], w, playsOf(k), m) || bought('skin:' + x)) ? x : '').join('.') || null, ring: RACERS.colours.includes(m.ring) ? m.ring : null, ride: RACERS.rideById[m.ride] && (RACERS.earned(RACERS.rideById[m.ride], w, playsOf(k)) || bought('ride:' + m.ride)) ? m.ride : 'tube', face: ok && m.skin === 'selfie' && isFace(m.face) ? m.face : null, banner: BANNER.byId[m.banner] && BANNER.earned(BANNER.byId[m.banner], w, playsOf(k)) ? m.banner : 'plain', art: m.banner === 'draw' && isFace(m.art) && m.art.length < 30000 ? m.art : null, fc: /^[A-Z0-9]{6}$/.test(m.fc) ? m.fc : '', perk: PERKS.some(p => p.id === m.perk) && bought('perk:' + m.perk) ? m.perk : null, stats: { wins: w, plays: playsOf(k), ...cleanStats(m) } });
    toOne(id, { t: 'you', id, wins: w, plays: playsOf(k) });
    rejoin(id, k);
    return sendLobby();
  }
  if (m.t === 'side') {
    const p = H.players.get(id === 'host' && m.who ? m.who : id);
    if (!p) return;
    if (m.side === 0 || m.side === 1) H.picks[p.key] = m.side; else delete H.picks[p.key];
    if (H.cup) delete H.cup.side[p.key];                    // a change mid-cup takes effect next race
    sendLobby();
    return drawLobby();
  }
  if (m.t === 'chat') { const msg = CHAT.host(id, H.players.get(id), m); if (msg) toAll(msg); return; }
  // Answered in the lobby too: silence makes a guest think the line is dead and reconnect.
  if (m.t === 'ping') return toOne(id, { t: 'pong', c: m.c, h: performance.now() });
  const e = racerOf(id);
  if (m.t === 'pool') return toAll({ t: 'pool', id: e ? e.id : id, p: m.p });
  if (m.t === 'leave' && !e) return toAll({ t: 'left', id });
  if (!e) return;
  if (m.t === 'leave') return dropRacer(e.id);
  if (m.t === 'out') return knockOut(H.race, e);
  if (m.t === 'mini') { e.state = m.s; e.at = performance.now(); return; }
  if (m.t === 'take') return take(m.k);
  if (m.t === 'ready') {
    const R = H.race;
    if (R?.need && m.seed === R.seed && R.need.delete(id)) { LOG(`ready ${H.players.get(id)?.name} built in ${m.ms} ms, ping ${m.rtt}`); if (!R.need.size) startGun(R); }
    return;
  }
  if (m.t === 'soap') return toAll({ t: 'soap', from: e.id, s: +m.s || 0 });
  if (m.t === 'soaped') return toAll({ t: 'foam', id: e.id, by: m.by });
  if (m.t === 'pos' && !e.done) { e.state = m.s; e.v = +m.v || 0; e.at = +m.at || performance.now(); e.n = (e.n || 0) + 1; }
  if (m.t === 'done' && !e.done) { e.hits = m.hits; finish(e); }
}
function hostGone(id) {
  const was = H.players.get(id);
  if (was) LOG('lost ' + was.name + (H.race ? ' mid-race' : ''));
  // Someone redialling just as the race starts still gets a floatie.
  if (was && !H.race) (H.recent ||= new Map()).set(was.key, { ...was, at: Date.now() });
  H.players.delete(id);
  const e = racerOf(id);
  if (!H.race) toAll({ t: 'left', id });
  // A lost signal is not a goodbye: hold their floatie for a while so they can drop back in.
  if (e) e.away = setTimeout(() => dropRacer(e.id), HOLD);
  sendLobby();
}
const HOLD = 30000, AWAY = 15000;
let swept = performance.now();
setInterval(() => {
  const now = performance.now(), slept = now - swept > 8000;   // our own screen was off: start counting again
  swept = now;
  for (const p of [...H.players.values()]) {
    if (slept) p.seen = now;
    else if (p.beats && now - p.seen > AWAY && !racerOf(p.id)) hostGone(p.id);
  }
}, 3000);
// A hoop (number) or mystery box ('i' + number) someone got: gone for everyone.
function take(k) {
  (H.race.taken ||= new Set()).add(k);
  toAll({ t: 'took', k });
}
// Which floatie a connection is steering: after a rejoin it is no longer the connection's own id.
const racerOf = conn => H.race && [...H.race.ents.values()].find(e => e.conn === conn);
const entsMsg = ents => [...ents.values()].map(({ id, name, skin, head, ring, ride, face, banner, art, lane, perk, team, bot }) => ({ id, name, skin, head, ring, ride, face, banner, art, lane, perk, team, skill: bot?.skill }));
const raceMsg = R => ({ t: 'race', taken: R.taken && [...R.taken], game: R.game, course: R.course, level: R.level, seed: R.seed, len: R.len, kind: R.kind, items: R.items, bump: R.bump, ents: entsMsg(R.ents) });
function rejoin(conn, k) {
  const R = H.race, e = R && [...R.ents.values()].find(x => !x.bot && !x.done && x.key === k && x.conn !== conn);
  if (!e) return;
  clearTimeout(e.away);
  H.players.delete(e.conn);
  e.conn = conn;
  toOne(conn, { ...raceMsg(R), you: e.id, at: e.state, in: R.t0 - performance.now() });
}
// Someone left mid-race: take their floatie off every screen. With no people left, the race is scrapped.
function dropRacer(id) {
  const R = H.race;
  if (!R || !R.ents.delete(id)) return;
  LOG('floatie removed ' + id);
  toAll({ t: 'left', id });
  if ([...R.ents.values()].some(e => !e.bot)) return checkOver();
  H.race = null;
  toAll({ t: 'scrapped' });
  sendLobby();
}
function sendLobby() {
  toAll({ t: 'lobby', v: VERSION, game: H.game, level: beatLevel, course, paddle: paddleMode, format: H.format, round: H.cup?.round || 0, bots: H.bots, racing: !!H.race, players: [...H.players.values()].map(({ id, key, name, skin, ring, ride, face, fc, stats }) => ({ id, name, skin, ring, ride, face, fc, stats, side: H.picks[key] ?? null })) });
}
const HOLD_START = 5000;
function startGun(R) {
  if (R !== H.race || R.went) return;
  R.went = true;
  clearTimeout(R.hold);
  if (R.need.size) LOG('start without ' + R.need.size + ' phone(s)');
  R.t0 = performance.now() + 3500;
  toAll({ t: 'go', seed: R.seed, at: R.t0, in: 3500 });
}
function hostStart() {
  if (H.race || !H.players.size) return;
  const ents = new Map();
  for (const p of H.players.values()) ents.set(p.id, { id: p.id, conn: p.id, key: p.key, name: p.name, skin: p.skin, head: p.head, ring: p.ring, ride: p.ride, face: p.face, perk: p.perk, banner: p.banner, art: p.art });
  for (const p of H.recent?.values() || []) {
    if (Date.now() - p.at > 10000 || [...ents.values()].some(e => e.key === p.key)) continue;
    const e = { id: p.id, conn: p.id, key: p.key, name: p.name, skin: p.skin, head: p.head, ring: p.ring, ride: p.ride, face: p.face, perk: p.perk, banner: p.banner, art: p.art };
    e.away = setTimeout(() => dropRacer(e.id), HOLD);
    ents.set(e.id, e);
    LOG(p.name + ' away at the start, floatie held');
  }
  H.recent?.clear();
  const format = H.format;                     // cups and teams work in every game, and a cup can mix them
  const isCup = format.endsWith('cup'), isTeams = format.startsWith('team');
  if (!isCup) H.cup = null;
  else H.cup ||= { round: 0, points: {}, names: {}, bots: null, side: {}, sum: [0, 0] };
  // How many the bots fill it up to. Paddle Splash goes by its own setting. A cup keeps the same bots to the end.
  const field = H.game === 'paddle' ? PADDLES[paddleMode] || 0 : H.bots ? cfg.field : ['wake', 'bombs', 'tiles', 'hop', 'golf', 'tide'].includes(H.game) ? 2 : 0;
  for (const b of H.cup?.bots || []) if (ents.size < field) ents.set(b.id, { ...b });
  if (ents.size < field) {
    const [low, spread] = SKILL[cfg.skill], used = new Set([...ents.values()].map(e => e.bot && e.skin));
    const names = RACERS.list.filter(r => !r.secret && !r.cost && r.id !== 'selfie' && !used.has(r.id)).sort(() => Math.random() - .5);
    for (let i = 0, n = 0; ents.size < field; i++) {
      if (ents.has('bot' + i)) continue;
      const d = names[n++];
      ents.set('bot' + i, { id: 'bot' + i, name: d.name, skin: d.id, bot: { aim: 0, t: 0, skill: low + Math.random() * spread } });
    }
  }
  // Teams: people are dealt out first, so each side gets its share.
  // In a team cup everyone stays on their side; newcomers fill the smaller one.
  if (isTeams) {
    const side = H.cup?.side || {}, who = e => e.bot ? e.id : e.key, count = [0, 0], fresh = [];
    for (const e of ents.values()) {
      const had = !e.bot && H.picks[e.key] !== undefined ? H.picks[e.key] : side[who(e)];
      if (had !== undefined) count[e.team = side[who(e)] = had]++;
      else fresh.push(e);
    }
    const people = fresh.filter(e => !e.bot).sort(() => Math.random() - .5);
    for (const e of [...people, ...fresh.filter(e => e.bot)]) count[side[who(e)] = e.team = count[1] < count[0] ? 1 : 0]++;
    // Everybody on one side is no contest: one of them crosses over for this race.
    const full = count[0] ? count[1] ? -1 : 0 : 1;
    if (full >= 0 && count[full] > 1) { const all = [...ents.values()]; all[Math.random() * all.length | 0].team = 1 - full; }
  }
  if (H.cup && [...ents.values()].filter(e => e.bot).length >= (H.cup.bots?.length || 0)) H.cup.bots = [...ents.values()].filter(e => e.bot).map(e => ({ ...e, bot: { ...e.bot } }));
  let lane = 0;
  const n = ents.size;
  for (const e of ents.values()) e.lane = n > 1 ? (lane++ / (n - 1) - .5) * 1.8 : 0;
  const kinds = Object.keys(TRACKS), kind = TRACKS[cfg.track] ? cfg.track : kinds[Math.random() * kinds.length | 0];
  const game = GAMES[H.game] ? H.game : 'slide';
  // Last Splash needs far more slide than anyone can outlast.
  H.race = { format, game, course, level: beatLevel, kind, ents, order: [], fallen: [], start: ents.size, seed: Math.random() * 1e9 | 0, len: game === 'last' ? 1500 : LEN[cfg.len], items: cfg.items === 'On', bump: ['Low', 'Medium', 'High'].indexOf(cfg.bump), t0: performance.now() + 3500, last: 0, deadline: 0 };
  MINI[game]?.host(H.race);
  // Nobody's countdown starts until every phone has built the slide (a slow or laggy one gets a few seconds).
  const R = H.race;
  R.t0 = performance.now() + HOLD_START + 3500;
  R.need = new Set([...ents.values()].filter(e => !e.bot && e.conn !== 'host').map(e => e.conn));
  toAll({ ...raceMsg(R), in: HOLD_START + 3500 });
  if (R.need.size) R.hold = setTimeout(() => startGun(R), HOLD_START); else startGun(R);
  sendLobby();
}
function finish(e) {
  const R = H.race;
  e.done = true;
  e.time = (performance.now() - R.t0) / 1000;
  R.order.push(e.id);
  if (!RACING(R.game)) return standing(R);
  // 45 s after the first person is in; 15 s once only one person is still sliding.
  if (!e.bot) {
    const now = performance.now(), left = [...R.ents.values()].filter(x => !x.bot && !x.done).length;
    R.deadline = Math.min(R.deadline || now + 45000, left === 1 ? now + 15000 : Infinity);
  }
  checkOver();
}
function checkOver(force) {
  const R = H.race;
  if (!R) return;
  if (!RACING(R.game)) return standing(R, force);
  const humans = [...R.ents.values()].filter(e => !e.bot);
  if (!force && humans.some(e => !e.done)) return;
  // Bots still on the slide are run on to the end, so they get a real time too.
  const now = (performance.now() - R.t0) / 1000;
  for (const e of R.ents.values()) {
    const car = e.bot && !e.done && race?.cars.get(e.id);
    if (!car) continue;
    let t = now;
    for (; car.s < race.track.length && t < now + 120; t += 1 / 30) step(race.track, car, botDrive(race.track, car, e.bot, 1 / 30), 1 / 30, [], e.bot.skill);
    if (car.s >= race.track.length) e.time = t;
  }
  const rest = [...R.ents.values()].filter(e => !e.done).sort((a, b) => (a.time || 1e9) - (b.time || 1e9) || (b.state?.[0] || 0) - (a.state?.[0] || 0));
  conclude(R, [...R.order.filter(id => R.ents.has(id)).map(id => R.ents.get(id)), ...rest]);
}
function conclude(R, order) {
  const winner = order[0], humans = [...R.ents.values()].filter(e => !e.bot);
  const wins = store.get('wins', {});
  if (winner && !winner.bot && R.ents.size > 1) { wins[winner.key] = (wins[winner.key] || 0) + 1; store.set('wins', wins); }
  const plays = store.get('plays', {});
  for (const e of humans) plays[e.key] = (plays[e.key] || 0) + 1;
  store.set('plays', plays);
  H.race = null;
  // What the host actually heard from each person, for when someone was not seen sliding.
  LOG('over: ' + [...R.ents.values()].filter(e => !e.bot).map(e => `${e.name} ${e.id === 'host' ? 'host' : e.n || 0} at ${Math.round(e.state?.[0] || 0)}`).join(', '));
  const msg = { t: 'over', order: order.map(({ id, name, time, score, team }) => ({ id, name, time, score, team })) };
  if (R.format.startsWith('team')) {
    // A team cup adds up every race so far.
    const sum = R.format === 'teamcup' && H.cup ? H.cup.sum : [0, 0];
    order.forEach((e, i) => { sum[e.team] += POINTS[i] || 0; });
    msg.teams = { sum: [...sum], won: sum[0] === sum[1] ? order[0].team : sum[1] > sum[0] ? 1 : 0 };
  }
  if (R.format.endsWith('cup') && H.cup) {
    const cup = H.cup, who = e => e.bot ? e.id : e.key;
    order.forEach((e, i) => { cup.points[who(e)] = (cup.points[who(e)] || 0) + (POINTS[i] || 0); cup.names[who(e)] = { id: e.id, name: e.name, team: e.team }; });
    cup.round++;
    // Level on points: whoever did better just now.
    const now = order.map(who), place = k => now.includes(k) ? now.indexOf(k) : 99;
    msg.cup = { round: cup.round, of: CUP_RACES, table: Object.keys(cup.points).sort((a, b) => cup.points[b] - cup.points[a] || place(a) - place(b)).map(k => ({ ...cup.names[k], pts: cup.points[k] })) };
    if (cup.round >= CUP_RACES) H.cup = null;
  }
  toAll(msg);
  for (const p of H.players.values()) toOne(p.id, { t: 'you', id: p.id, wins: wins[p.key] || 0, plays: plays[p.key] || 0 });
  sendLobby();
}
function hostTick(now, dt) {
  const R = H.race;
  if (!R) return;
  if (MINI[R.game]) return miniHostTick(R, now, dt);
  if (!race) return;
  if (now > R.t0) for (const e of R.ents.values()) {
    if (!e.bot || e.done || e.out) continue;
    const car = race.cars.get(e.id);
    if (!car) continue;
    step(race.track, car, botDrive(race.track, car, e.bot, dt, race.cars.values()), dt, race.cars.values(), e.bot.skill);
    if (car.took !== null) { gotTaken(car.took); take(car.took); }
    if (car.event === 'item' && useItem(car, ![...race.cars.values()].some(c => c !== car && progress(c) > progress(car))) === 'soap') toAll({ t: 'soap', from: car.id, s: progress(car) });
    e.state = pack(car);
    e.v = car.v;
    e.at = now;
    if (car.s >= race.track.length) finish(e);
    if (!H.race) return;
  }
  if (R.game === 'last') { lastTick(R, now); if (!H.race) return; }
  if (R.deadline && now > R.deadline) return checkOver(true);
  // A floatie always slides on its own, so one that stops reporting has left or put the phone away.
  if (now > R.t0) {
    let waiting = false;
    for (const e of R.ents.values()) {
      if (e.bot || e.done || e.out) continue;
      const at = String(e.state);
      if (at !== e.was || !e.moved) { e.was = at; e.moved = now; }
      if (now - e.moved < (R.deadline ? 12000 : 45000)) waiting = true;
    }
    if (!waiting) return checkOver(true);
  }
  if (now - R.last > 66) {
    R.last = now;
    const all = {}, moving = {};
    for (const e of R.ents.values()) if (e.state) { all[e.id] = e.state; moving[e.id] = [e.done ? 0 : r1(e.v || 0), Math.round(e.at || now)]; }
    toAll({ t: 'world', all, moving, out: outList(R), wave: R.game === 'last' ? waveAt((now - R.t0) / 1000) : null, ends: R.deadline ? Math.ceil((R.deadline - now) / 1000) : 0 });
  }
}
// The other games: people who stop reporting are out, and positions go round.
function miniHostTick(R, now, dt) {
  MINI[R.game].hostTick(R, now, dt);
  if (R !== H.race) return;
  if (now > R.t0) for (const e of R.ents.values()) {
    if (e.bot || e.out || e.done) continue;
    if (now - Math.max(e.at || 0, R.t0) > 10000) knockOut(R, e);
    if (R !== H.race) return;
  }
  if (now - R.last > 66) {
    R.last = now;
    const all = {};
    for (const e of R.ents.values()) if (e.state) all[e.id] = e.state;
    toAll({ t: 'mini', all, out: outList(R), x: R.extra });
  }
}
// ---------- client ----------
function clientGot(m) {
  if (kicked) return;
  if (m.t === 'kicked') {
    kicked = true;
    store.set('last', null);
    if (race) endRace();
    lobby = { players: [], bots: true, racing: false };
    show('menu');
    drawLobby();
    $('rejoin').hidden = false;
    return;
  }
  if (m.t === 'you') {
    answered = true; myConn = m.id; if (!race) myId = m.id; myWins = m.wins; myPlays = m.plays || 0; setTimeout(party, 300);
    if (!HOST) send({ t: 'ping', c: performance.now() });      // know the host's clock before the first start
    const r = store.get('record', {});
    store.set('record', { ...r, wins: Math.max(myWins, r.wins || 0), plays: Math.max(myPlays, r.plays || 0) });
    drawGrid(); drawLooks();
  }
  if (m.t === 'who') hello();
  if (m.t === 'chat') CHAT.add(m);
  if (m.t === 'chatlog') CHAT.reset(m.list);
  if (m.t === 'lobby') {
    CHAT.company(m.players.length);
    for (const p of m.players) if (p.id !== myId) CHAT.remember(p.face);
    // Back from a dropped signal to find the race went on without us.
    if (!HOST && answered && race && race.offline) {
      if (race.over || (race.done && m.racing)) race.offline = 0;
      else { endRace(); show('menu'); }
    }
    if (!m.racing && !race) myId = myConn;
    lobby = m; drawLobby(); drawArcade(); if (!HOST && VERSION && m.v > VERSION) outdated(m.v); }
  if (m.t === 'reload' && !HOST) { $('msg').textContent = 'The host is updating the game...'; setTimeout(() => reloadFresh(), 3000); }
  if (m.t === 'race') {
    if (m.you && race && race.seed === m.seed && m.you === myId) {   // same race, new connection
      race.offline = 0;
      race.heard = performance.now();
      if (race.done) send({ t: 'done' });
      return;
    }
    myId = m.you || myConn;
    const building = performance.now();
    LOG(`race ${m.game} as ${HOST ? 'host' : 'guest'}, v${VERSION}`);
    if (MINI[m.game]) { endRace(); dropDemo(); MINI[m.game].start(m); }
    else {
      startRace(m);
      const me = race.cars.get(myId);
      if (m.in !== undefined) race.t0 = performance.now() + m.in;
      if (me && m.at) { me.s = m.at[0]; me.a = m.at[1]; }
    }
    if (!HOST && race) send({ t: 'ready', seed: m.seed, ms: Math.round(performance.now() - building), rtt: hostClock.rtt < 1e9 ? Math.round(hostClock.rtt) : null });
  }
  // The start, on the host's clock, so a message that arrives late only shortens this phone's countdown.
  if (m.t === 'go' && race && race.seed === m.seed) {
    const at = m.at - hostClock.ahead, left = at - performance.now();
    race.t0 = !HOST && hostClock.rtt < 1e9 && left > -1000 && left <= m.in + 500 ? at : performance.now() + m.in;
    if (!HOST) LOG(`go with ${Math.round(race.t0 - performance.now())} ms left`);
    return;
  }
  if (m.t === 'pong') {
    const now = performance.now(), rtt = now - m.c;
    hostClock.rtt += 20;                                   // let an old best reading age out
    const ahead = m.h + rtt / 2 - now;
    // A clock that moved by more than the trip takes is a new clock (the host page reloaded).
    if (rtt < hostClock.rtt || Math.abs(ahead - hostClock.ahead) > rtt + hostClock.rtt + 500) { hostClock.rtt = rtt; hostClock.ahead = ahead; }
    return;
  }
  if ((m.t === 'world' || m.t === 'mini') && race) for (const id of m.out) { const c = race.cars.get(id); if (c) c.gone = true; }
  if (m.t === 'mini' && race?.mini) { race.heard = performance.now(); race.mini.msg(m); }
  if (m.t === 'world' && race) race.wave = m.wave;
  if (m.t === 'world' && race) { race.heard = performance.now(); race.ends = m.ends ? `Race ends in ${m.ends}` : ''; if (m.wave === null && !race.track.river) $('ends').textContent = race.ends; }
  if (m.t === 'world' && race) for (const id in m.all) {
    const c = race.cars.get(id);
    if (c && id !== myId && !(HOST && c.bot)) { c.net = m.all[id]; c.moving = m.moving?.[id]; }
  }
  if (m.t === 'pool' && race && m.id !== myId) {
    const c = race.cars.get(m.id);
    if (c) { if (!c.pool) enterPool(c); c.pool.net = m.p; }
  }
  if (m.t === 'took' && race?.track) gotTaken(m.k);
  if (m.t === 'soap' && race) for (const c of race.cars.values()) {
    if (c.id === m.from || c.pool || c.shield > 0 || !(c.id === myId || (HOST && c.bot)) || progress(c) <= m.s) continue;
    c.soap = 4;
    if (c.id === myId) { pop('Soaped!', '#ff8fd0'); toHost({ t: 'soaped', by: m.from }); }
    else toAll({ t: 'foam', id: c.id, by: m.from });
  }
  if (m.t === 'foam' && race) {
    const c = race.cars.get(m.id);
    if (!c) return;
    if (!c.foam) c.mesh.add(c.foam = foam());
    c.foam.userData.left = 4;
    if (m.by === myId) { race.got = performance.now() - (race.gotAt || 0) < 600 ? [...race.got, c.name] : [c.name]; race.gotAt = performance.now(); pop(`You soaped ${race.got.join(', ')}!`, '#ff8fd0'); }
  }
  if (m.t === 'over') showResults(m.order, m);
  if (m.t === 'left' && race && m.id !== myId) {
    const c = race.cars.get(m.id);
    if (!c) return;
    race.group.remove(c.mesh);
    c.trail?.dispose?.();
    race.cars.delete(m.id);
    $('bar').querySelector(`[data-id="${m.id}"]`)?.remove();
  }
  if (m.t === 'scrapped' && race && !race.over) { endRace(); show('menu'); }
}
// The host keeps running the race for everyone else after leaving it; it is just no longer shown.
function leaveRace() {
  $('leaving').classList.remove('on');
  if (!race) return;
  if (HOST) {
    race.away = true;
    SOUND.wind(0);
    marker.visible = false;
    $('speedfx').style.opacity = 0;
    $('big').textContent = $('pop').textContent = '';
    show('menu');
    dropRacer(myId);
  } else {
    send({ t: 'leave' });
    endRace();
    show('menu');
  }
  drawLobby();
}
$('quit').onclick = () => race && race.over ? leavePool() : $('leaving').classList.add('on');
$('stay').onclick = () => $('leaving').classList.remove('on');
$('leave').onclick = leaveRace;

// ---------- splash pool ----------
// Past the finish you keep sliding: turn by dragging, dash with the button, bump your friends.
const POOL_R = 25.5;
function poolOf(T) {
  const { p, h } = poolSpot(T);
  p.y -= 1.4;                                 // on top of the water
  return { p, h };
}
function enterPool(car) {
  const { p, h } = race.pool, at = car.mesh.position;
  let dx = at.x - p.x, dz = at.z - p.z;
  const far = Math.hypot(dx, dz);
  if (far > POOL_R - 2) { dx *= (POOL_R - 2) / far; dz *= (POOL_R - 2) / far; }
  car.pool = { x: p.x + dx, z: p.z + dz, vx: Math.sin(h) * 14, vz: Math.cos(h) * 14, h, cool: 0, turn: Math.random() * 6, net: null };
  car.air = car.flying = car.net = null;
  car.s = race.track.length;
  car.stun = car.boost = 0;
}
function swim(car, steer, dash, dt) {
  const o = car.pool, c = race.pool.p;
  o.h -= steer * 2.8 * TURN * cfg.turn / 100 * dt;
  o.cool = Math.max(0, o.cool - dt);
  if (dash && !o.cool) {
    o.vx += Math.sin(o.h) * 18; o.vz += Math.cos(o.h) * 18;
    o.cool = 1.2;
    spray.burst(car.mesh.position, 40, 0xe8fbff, 9);
    if (car.id === myId) SOUND.play('boost');
  }
  const ease = Math.min(1, dt * 1.8);
  o.vx += (Math.sin(o.h) * 10 - o.vx) * ease;
  o.vz += (Math.cos(o.h) * 10 - o.vz) * ease;
  for (const b of race.cars.values()) {
    if (b === car || !b.pool) continue;
    const dx = o.x - b.pool.x, dz = o.z - b.pool.z, d = Math.hypot(dx, dz) || 1;
    if (d > 2.6) continue;
    o.vx += dx / d * 9; o.vz += dz / d * 9;
    o.x += dx / d * (2.6 - d); o.z += dz / d * (2.6 - d);
    spray.burst(car.mesh.position, 8, 0xe8fbff, 6);
    if (car.id === myId) SOUND.play('bump');
  }
  o.x += o.vx * dt; o.z += o.vz * dt;
  const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz);
  if (d > POOL_R) {                           // bounce off the rim
    const nx = dx / d, nz = dz / d, out = o.vx * nx + o.vz * nz;
    o.x = c.x + nx * POOL_R; o.z = c.z + nz * POOL_R;
    if (out > 0) { o.vx -= 2 * out * nx; o.vz -= 2 * out * nz; o.h = Math.atan2(o.vx, o.vz); }
  }
}
const leaveFoam = (car, dt, on) => (car.trail ||= TRAIL(scene)).update(dt, on, car.mesh.position, car.mesh.quaternion,
  car.boost ? 1.1 : .8, car.boost ? 0xffe95c : 0xf2fcff);
const side = new THREE.Vector3(), nose = new THREE.Vector3();
function placeInPool(car, dt) {
  const o = car.pool, n = o.net;
  if (n) {
    const k = Math.min(1, dt * 10);
    o.x += (n[0] - o.x) * k; o.z += (n[1] - o.z) * k;
    o.h += Math.atan2(Math.sin(n[2] - o.h), Math.cos(n[2] - o.h)) * k;
  } else if (car.id !== myId) {               // bots paddle about on each phone by themselves
    o.turn += dt;
    swim(car, Math.sin(o.turn * 1.3) * .6, Math.random() < dt * .25, dt);
  }
  car.mesh.position.set(o.x, race.pool.p.y, o.z);
  basis.makeBasis(side.set(-Math.cos(o.h), 0, Math.sin(o.h)), UP, nose.set(-Math.sin(o.h), 0, -Math.cos(o.h)));
  car.mesh.quaternion.setFromRotationMatrix(basis);
  car.body.rotation.set(0, 0, 0);
  car.body.position.y = Math.sin(clock.value * 5 + o.turn) * .08;
  car.shadow.visible = false;
  leaveFoam(car, dt, race.wet && Math.hypot(o.vx, o.vz) > 3);
  if (Math.random() < dt * 12) spray.burst(car.mesh.position, 1, 0xe8fbff, 3);
}
function leavePool() {
  if (HOST) toAll({ t: 'left', id: myId }); else send({ t: 'leave' });
  endRace();
  show('menu');
  drawLobby();
}

// ---------- race ----------
function newCar(e) {
  const car = { mass: RACERS.mass(e.skin), team: e.team, perk: e.perk, id: e.id, name: e.name, bot: e.id.startsWith('bot'), s: 4, a: e.lane * RIM * .8, va: 0, v: 8, boost: e.perk === 'boost' ? 1.6 : 0, cool: 0, stun: 0, air: null, hit: new Set(), net: null, mesh: new THREE.Group() };
  car.body = RACERS.make(e.skin, TEAM_RING[e.team] ?? e.ring, e.face, e.ride, e.head);
  car.body.scale.setScalar(1.3);                    // big, easy-to-read floaties
  car.shadow = FX_MESH.shadow();
  car.mesh.add(car.body, car.shadow);
  if (e.id !== myId && e.name) {
    const tag = BANNER.sprite(e.banner, e.name, e.art);
    tag.position.y = 3.3;
    car.mesh.add(tag);
  }
  return car;
}
const r1 = x => Math.round(x * 100) / 100;
// How far down the slide someone is, flying or not: `s` stands still until they land.
const progress = c => c.air ? c.air.from + c.v * c.air.t * .9 : c.flying && c.net ? c.net[0] : c.s;
const pack = c => c.air ? [r1(progress(c)), 0, r1(c.air.p.x), r1(c.air.p.y), r1(c.air.p.z)] : [r1(c.s), r1(c.a)];

function gotTaken(k) {
  race.track.taken.add(k);
  if (typeof k === 'number') race.group.userData.takeRing(k);
}

// The selfies that decorate a course: only people in this race, each shown once.
const partyFaces = ents => [...new Set(ents.map(e => e.face).filter(Boolean))].sort(() => Math.random() - .5).slice(0, 2);
function startRace(m) {
  endRace();
  dropDemo();
  const river = m.game === 'river', world = river ? WORLDS[0] : myWorld(m.seed), track = river ? makeRiver(m.seed, m.len, m.course) : makeTrack(m.seed, m.len, m.kind), sky = river ? SKIES.find(k => k.id === track.colors.sky) : placeSky(world), bump = track.bump = m.bump || 0, group = track.mesh(clock, placeSlide(world), sky, world, partyFaces(m.ents), styleOf('hoop'));
  skyDome.set(sky);
  scene.add(group);
  race = { held: false, wet: !world.floor, game: m.game, seed: m.seed, offline: 0, heard: 0, track, group, cars: new Map(), t0: performance.now() + 3500, steer: 0, jump: false, dive: false, sent: 0, done: false, over: false, pool: poolOf(track), splashUntil: 0, camReady: false, beat: 4, shake: 0, popUntil: 0, aim: 0, coins: new Set() };
  $('got').textContent = '';
  for (const e of m.ents) {
    const car = newCar(e);
    race.cars.set(e.id, car);
    group.add(car.mesh);
  }
  $('bar').innerHTML = m.ents.map(e => `<i data-id="${e.id}" style="background:#${(TEAM_RING[e.team] ?? e.ring ?? RACERS.byId[e.skin].ring).toString(16).padStart(6, '0')};${e.id === myId ? 'width:22px;height:22px;left:-7px;z-index:2' : ''}"></i>`).join('');
  if (!m.items) track.items = [];
  for (const k of m.taken || []) gotTaken(k);
  race.boxes = track.items.map(b => {
    const mesh = boxMesh(styleOf('box'), b.gold);
    mesh.position.copy(track.surface(b.s, b.a, 1));
    group.add(mesh);
    return mesh;
  });
  race.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: .25, depthWrite: false }));
  race.bubble.position.y = .9;
  $('soap').classList.remove('on');
  $('ends').textContent = '';
  if (m.game === 'last') group.add(race.waveMesh = waveMesh());
  show(null);
  $('jump').textContent = river ? 'DRIFT' : 'HOP';
  $('ends').classList.remove('lap');
  pop(river ? track.name + ', ' + track.laps + ' laps' : m.game === 'last' ? 'Stay ahead of the wave!' : m.kind + ' track', '#ffffff');
}
function endRace() {
  SOUND.wind(0);
  marker.visible = false;
  $('nosignal').style.display = $('nowhy').style.display = 'none';
  if (!race) return;
  scene.remove(race.group);
  for (const c of race.cars.values()) c.trail?.dispose?.();
  race.group.userData.dispose();
  if (race.mini) miniEnd();
  race = null;
  $('quit').textContent = 'Leave';
  $('bar').style.visibility = '';
  $('speedfx').style.opacity = 0;
  $('big').textContent = $('pop').textContent = $('ends').textContent = '';
}

// Drag to steer: the floatie follows your finger across the slide. The round button hops, and dives while you are in the air.
const clamp = (x, m) => Math.max(-m, Math.min(m, x));
const clamp01 = x => Math.max(0, Math.min(1, x));
// Called each frame: how hard to push to get to where the finger has asked for.
function dragSteer(me) {
  if (drag && me.air) drag.a = null;        // on landing, steer from where you come down
  if (!drag || me.air) return race.steer;
  if (drag.a === null) drag.a = me.a;
  return clamp((drag.a - me.a) * 6 - me.va * .8, 1);
}
let drag = null, keys = 0;
addEventListener('pointerdown', e => { SOUND.start(); if (race && !e.target.closest('button, .screen') && !drag) drag = { id: e.pointerId, x: e.clientX, last: e.clientX, a: null }; });
addEventListener('pointermove', e => {
  if (!drag || !race || e.pointerId !== drag.id) return;
  const width = Math.min(innerWidth, 500), k = (race.cars.get(myId)?.air ? AIR * cfg.air : TURN * cfg.turn) / 100, reach = width * .15 / k;
  // On the slide, dragging 40% of the screen at 100% takes you from one wall to the other.
  if (drag.a !== null) drag.a = clamp(drag.a + (e.clientX - drag.last) * 2.5 / (width * .4) * k, RIM + .4);
  drag.last = e.clientX;
  let d = (e.clientX - drag.x) / reach;
  if (Math.abs(d) > 1) { drag.x = e.clientX - Math.sign(d) * reach; d = Math.sign(d); }
  race.steer = d;
});
const up = e => { if (drag && e.pointerId === drag.id) { drag = null; if (race) race.steer = 0; } };
addEventListener('pointerup', up);
addEventListener('pointercancel', up);
const press = on => {
  SOUND.start();
  const me = race && race.cars.get(myId);
  if (race) race.held = on && !!me;
  if (!on || !me) return;
  if (!me.air) { race.jump = !race.over; return; }
  if (race.dive) return;
  race.dive = true;
  pop('DIVE!', '#aee8ff');
  SOUND.play('boost');
  spray.burst(me.air.p, 30, 0xffffff, 8);
};
$('jump').addEventListener('pointerdown', e => { e.preventDefault(); $('jump').setPointerCapture(e.pointerId); press(true); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('jump').addEventListener(type, () => press(false));
addEventListener('keydown', e => { if (e.key === 'ArrowLeft') keys = -1; if (e.key === 'ArrowRight') keys = 1; if (e.key === ' ' && race && !e.repeat) press(true); });
addEventListener('keyup', e => { if (e.key === ' ') press(false); if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') keys = 0; });

const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
function pop(text, color = '#fff') {
  $('pop').textContent = text;
  $('pop').style.color = color;
  race.popUntil = performance.now() + 1500;
}

const T_river = () => race.track.river;
const basis = new THREE.Matrix4(), tmp = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function place(car, dt) {
  const T = race.track;
  if (!T.river && !car.pool && car.id !== myId && car.s >= T.length - .5) enterPool(car);
  if (car.pool) {
    const was = car.mesh.position.clone();
    placeInPool(car, dt);
    return { pos: car.mesh.position, F: null, speed: was.distanceTo(car.mesh.position) };
  }
  if (car.net && car.id !== myId) {
    const n = car.net, k = Math.min(1, dt * 10);
    if (n.length > 2) {
      car.flying = car.flying || T.surface(car.s, car.a);
      car.flying.lerp(tmp.set(n[2], n[3], n[4]), k);
    } else {
      car.flying = null;
      car.va = Math.max(-6, Math.min(6, (n[1] - car.a) * 10));      // how fast they are swerving, for bumps
      car.a += (n[1] - car.a) * k;
      // Where they are by now, not where they were when they said it (plus the .1 s the easing trails by).
      const [v, at] = car.moving || [0, 0], ahead = v * (Math.max(0, Math.min(.6, (hostNow() - at) / 1000)) + (v ? .1 : 0)),
        s = Math.max(n[0], Math.min(T.length - 1, n[0] + ahead));      // never guessed past the end
      car.v = v || car.v;
      car.s = Math.abs(s - car.s) > 30 ? s : car.s + (s - car.s) * k;   // shortcuts snap
    }
  }
  const F = T.at(car.s), air = car.air ? car.air.p : car.flying;
  const was = car.mesh.position.clone();
  car.mesh.position.copy(air || T.surface(car.s, car.a, .1).addScaledVector(T.at(car.s).up, T.kick(car.s)));
  basis.makeBasis(F.right, F.up, F.fwd.clone().negate());
  car.mesh.quaternion.setFromRotationMatrix(basis);
  if (!air && !T.river) car.mesh.rotateZ(car.a);
  // Lean into turns, wobble when hit, flip a little in the air.
  car.body.rotation.z += ((car.va || 0) * -.16 - car.body.rotation.z) * Math.min(1, dt * 8);
  car.body.rotation.x += ((car.air ? Math.max(-.5, Math.min(.7, car.air.vel.y * .025)) : 0) - car.body.rotation.x) * Math.min(1, dt * 6);
  car.body.rotation.y = car.stun ? Math.sin(car.stun * 40) * .6 : 0;
  car.body.position.y = air ? 0 : Math.sin(clock.value * 11 + car.s) * .05 + (car.hopT ? Math.sin(car.hopT / .45 * Math.PI) * 1.5 : 0);     // bobbing on the water
  car.shadow.visible = !air;
  leaveFoam(car, dt, !air && race.live && race.wet);
  if (!air && race.live) {
    // Thrown out both sides, harder when turning or boosting.
    const fast = Math.min(1, (car.v || 20) / 40), carve = Math.abs(car.va || 0);
    if (Math.random() < dt * (28 + carve * 40)) {
      const out = Math.random() < .5 ? -1 : 1;
      tmp.set(out * .9, 0, .3).applyQuaternion(car.mesh.quaternion);
      spray.burst(tmp.multiplyScalar(1.1).add(car.mesh.position), car.boost ? 4 : 2, car.boost ? 0xffe95c : 0xe8fbff, 2.5 + fast * 3 + carve * 2);
    }
  }
  if (car.foam) {
    const f = car.foam.userData;
    f.left -= dt;
    car.foam.visible = f.left > 0;
    f.bubbles.rotation.y += dt * 2;
  }
  return { pos: car.mesh.position, F, speed: was.distanceTo(car.mesh.position) };
}

// Bubbles and a sign over a floatie that has just been soaped.
let foamSign;
function foam() {
  if (!foamSign) {
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 72 }), g = c.getContext('2d');
    g.font = '900 52px system-ui,sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 10;
    g.strokeStyle = '#fff';
    g.strokeText('SOAPED', 128, 38);
    g.fillStyle = '#ff3fa8';
    g.fillText('SOAPED', 128, 38);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    foamSign = { sign: new THREE.SpriteMaterial({ map, depthTest: false }), ball: new THREE.SphereGeometry(1, 10, 8), suds: [0xffffff, 0xffc4e8].map(color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8 })) };
  }
  const all = new THREE.Group(), bubbles = new THREE.Group(), sign = new THREE.Sprite(foamSign.sign);
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(foamSign.ball, foamSign.suds[i % 2]), a = i * 2.4, r = 1 + (i % 3) * .2;
    m.position.set(Math.cos(a) * r, .2 + (i % 5) * .32, Math.sin(a) * r);
    m.scale.setScalar(.18 + (i % 4) * .07);
    bubbles.add(m);
  }
  sign.position.y = 3;
  sign.scale.set(2.6, .73, 1);
  sign.renderOrder = 11;
  all.add(bubbles, sign);
  all.userData = { bubbles, left: 0 };
  return all;
}

function raceTick(now, dt) {
  if (race.mini) return race.mini.tick(now, dt);
  const T = race.track, me = race.cars.get(myId);
  const left = (race.t0 - now) / 1000;
  race.live = left <= 0;
  const beat = Math.max(0, Math.ceil(Math.min(3, left)));
  if (left <= 3.5 && beat !== race.beat) { race.beat = beat; SOUND.play(beat ? 'count' : 'go'); }
  $('big').textContent = left > 3.5 ? '...' : left > 0 ? beat : left > -.8 ? 'GO!' : now < race.splashUntil ? 'Splash!' : '';
  const input = { steer: keys || dragSteer(me), jump: race.jump, held: race.held, dive: race.dive, turn: AIR * cfg.air / 100 };
  if (me && me.gone && !race.out) { race.out = true; pop('Out!', '#ff8a8a'); SOUND.play('splash'); }
  if (me && left <= 0 && !race.done && !race.out) {
    const was = me.s;
    step(T, me, input, dt, race.cars.values());
    if (!me.air && me.s - was < 12) T.coins?.forEach((c, i) => {
      if (was <= c.s && me.s > c.s && Math.abs(me.a - c.a) < (me.perk === 'magnet' ? .8 : .3) && !race.coins.has(i)) {
        race.coins.add(i); earnCoins(1); race.group.userData.takeCoin(i); SOUND.play('coin');
        $('got').textContent = race.coins.size;
      }
    });
    if (me.took !== null) { gotTaken(me.took); toHost({ t: 'take', k: me.took }); }
    race.jump = false;
    if (!me.air) race.dive = false;
    const at = me.air ? me.air.p : T.surface(me.s, me.a);
    if (me.event) SOUND.play(me.event);
    if (me.event === 'snipe') { const r = record(); store.set('record', { ...r, far: Math.max(r.far || 0, me.gained), snipes: (r.snipes || 0) + 1 }); }
    if (me.event === 'snipe') { pop('SNIPED! +' + me.gained + ' m', '#ffe95c'); spray.burst(at, 120, 'party', 14); race.shake = .5; }
    if (me.event === 'splash' && race.game === 'last') toHost({ t: 'out' });
    if (!race) return;
    if (me.event === 'splash') { pop('Missed!', '#ff8a8a'); spray.burst(at, 60, 0xe8fbff, 12); race.shake = .5; }
    if (me.event === 'land') { spray.burst(at, 35, 0xe8fbff, 8); if (race.wet) spray.ring(at, me.mesh.quaternion); }
    if (me.event === 'bump') race.shake = .3;
    if (me.event === 'swept') { pop('SWEPT OFF!', '#ff8a8a'); spray.burst(at, 40, 0xe8fbff, 10); race.shake = .5; }
    if (me.event === 'item') {
      const got = useItem(me, ![...race.cars.values()].some(c => c !== me && progress(c) > progress(me)), T.river);
      // The golden box also drops coins and always fires the rocket too.
      const gold = T.items[+String(me.took).slice(1)]?.gold;
      if (gold) { earnCoins(15); me.boost = Math.max(me.boost, 3.5); SOUND.play('coin'); }
      pop(...gold ? ['GOLDEN BOX! +15', '#ffd23f'] : ITEMS[got]);
      spray.burst(at, gold ? 120 : 40, 'party', gold ? 14 : 8);
      if (got === 'soap') toHost({ t: 'soap', s: progress(me) });
    }
    if (me.s >= T.length) {
      race.done = true;
      race.splashUntil = now + 1500;
      spray.burst(at, 200, 'party', 18);
      if (T.river) { race.out = true; pop('Finished!', '#ffe95c'); } else enterPool(me);     // on the river you then watch the rest
      toHost({ t: 'done' });
      if (!race) return;          // the host's race ends here if it was last
    }
    if (!HOST && now - race.sent > 66) { race.sent = now; send({ t: 'pos', s: pack(me), v: r1(me.v), at: Math.round(hostNow()) }); }
    if (HOST && H.race) { const e = H.race.ents.get(myId); if (e) { e.state = pack(me); e.v = me.v; e.at = now; } }
  }
  if (me && me.pool) {
    swim(me, keys || race.steer, race.jump, dt);
    race.jump = false;
    if (now - race.sent > 66) {
      race.sent = now;
      const p = [r1(me.pool.x), r1(me.pool.z), r1(me.pool.h)];
      if (HOST) toAll({ t: 'pool', id: myId, p }); else send({ t: 'pool', p });
    }
  }
  // Once you are out, watch whoever is in front.
  const view = me && !race.out ? me : [...race.cars.values()].filter(c => !c.gone && c !== me && !(T.river && progress(c) >= T.length - 1)).sort((a, b) => progress(b) - progress(a))[0] || me;
  let mine = null;
  for (const c of race.cars.values()) {
    const p = place(c, dt);
    c.mesh.visible = !(c.gone || (c === me && race.out) || (T.river && progress(c) >= T.length - 1));
    if (c === view) mine = p;
  }
  if (race.waveMesh && race.wave !== undefined && race.wave !== null) {
    race.waveShown = race.waveShown === undefined ? race.wave : race.waveShown + (race.wave - race.waveShown) * Math.min(1, dt * 6);
    const at = T.at(Math.max(0, race.waveShown));
    race.waveMesh.visible = race.waveShown > 0;
    race.waveMesh.position.copy(at.p);
    race.waveMesh.lookAt(tmp.copy(at.p).add(at.fwd));
    const gap = me && !race.out ? progress(me) - race.waveShown : 999;
    $('ends').textContent = race.waveShown > 0 && gap < 90 ? `Wave ${Math.max(0, Math.round(gap))} m behind!` : `${[...race.cars.values()].filter(c => !c.gone).length} left`;
  }
  if (T.river && view) {
    const s = progress(view);
    race.group.userData.update(s);
    $('ends').classList.add('lap');
    const lap = `Lap ${Math.max(1, Math.min(T.laps, Math.floor(s / T.lap) + 1))}/${T.laps}` + (race.ends ? ' · ' + race.ends : '');
    if ($('ends').textContent !== lap) $('ends').textContent = lap;
    // Drifting throws coloured spray: white, then yellow, then pink as the burst builds.
    if (me === view && me.drift > .2 && Math.random() < dt * 40) spray.burst(me.mesh.position, 4, me.drift > 1.5 ? 0xff5c8a : me.drift > .6 ? 0xffe95c : 0xffffff, 5);
  }
  // The host talks many times a second during a race, so silence means the signal is gone.
  const lost = !HOST && (race.offline || (!race.over && left < -1.5 && now - race.heard > 1500));
  $('nosignal').style.display = $('nowhy').style.display = lost ? 'block' : 'none';
  if (lost) $('nowhy').textContent = race.offline ? 'Reconnecting' : 'Waiting for host';
  if (race.offline && now - race.offline > 45000) { endRace(); return show('menu'); }
  race.boxes.forEach((b, i) => { b.visible = !T.taken.has('i' + i) && (!T.river || !view || T.near(T.items[i].s, progress(view))); b.rotation.y = now / 700 + i; b.scale.setScalar(1 + Math.sin(now / 250 + i) * .06); });
  if (me) {
    if (race.bubble.parent !== me.mesh) me.mesh.add(race.bubble);
    race.bubble.visible = me.shield > 0;
  }
  $('soap').classList.toggle('on', !!(me && me.soap > 0 && !me.pool));
  // Landing marker.
  marker.visible = !!(me && me.air);
  if (marker.visible) {
    if (now - race.aim > 60) {
      race.aim = now;
      const p = predict(T, me.air, input);
      race.spot = p;
    }
    const p = race.spot;
    const good = p && p.s > me.air.from + 60;
    marker.visible = !!p;                     // no circle means no slide under you
    if (p) marker.position.copy(p.pool ? p.p : T.surface(p.s, p.a, .6));
    marker.material.color.set(good ? 0x4cc38a : 0xffffff);
    marker.scale.setScalar(good ? 1.4 + Math.sin(now / 80) * .2 : 1);
  }
  if (mine) {
    const { pos, F } = mine, calm = cfg.cam === 'Calm';
    let want, look;
    if (me && me.pool) {
      nose.set(Math.sin(me.pool.h), 0, Math.cos(me.pool.h));
      want = pos.clone().addScaledVector(nose, -9 * cfg.dist / 100).addScaledVector(UP, 5.4 * cfg.height / 100);
      look = pos.clone().addScaledVector(nose, 6);
    } else if (view === me && me && me.air) {           // pull up and look down so you can pick a target
      let d = tmp.set(me.air.vel.x, 0, me.air.vel.z).normalize();
      if (calm) d = (race.camDir || (race.camDir = d.clone())).lerp(d, Math.min(1, dt * 3)).normalize();
      want = pos.clone().addScaledVector(d, -11 * cfg.dist / 100).addScaledVector(UP, 9 * cfg.height / 100);
      look = pos.clone().addScaledVector(d, 13).addScaledVector(UP, -7);
    } else if (calm && me) {             // stays near the middle of the slide, level, so the view hardly sways
      race.camDir = null;
      const mid = pos.clone().lerp(F.p, T_river() ? .25 : .6);
      want = mid.clone().addScaledVector(F.fwd, -9 * cfg.dist / 100).addScaledVector(UP, (F.tube ? 2.6 : 4.6) * cfg.height / 100);
      look = mid.clone().addScaledVector(F.fwd, 10).addScaledVector(UP, .6);
    } else {
      want = pos.clone().addScaledVector(F.fwd, -8.5 * cfg.dist / 100).addScaledVector(F.up, (F.tube ? 2.6 : 4.4) * cfg.height / 100);
      look = pos.clone().addScaledVector(F.fwd, 8).addScaledVector(F.up, .6);
    }
    if (!race.camReady) { camera.position.copy(want); race.look = look.clone(); race.camReady = true; }
    camera.position.lerp(want, Math.min(1, dt * 8));
    race.look.lerp(look, Math.min(1, dt * (calm ? 8 : 9)));   // calm: same rate as the camera, so no nodding
    if (race.shake > 0 && !calm) {
      race.shake -= dt;
      camera.position.x += (Math.random() - .5) * race.shake;
      camera.position.y += (Math.random() - .5) * race.shake;
    }
    camera.lookAt(race.look);
    skyDome.follow(camera.position, clock.value);
    const fov = 68 + (me && !me.pool && !calm ? Math.max(0, me.v - 20) * .5 + (me.boost ? 10 : 0) : 0);
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
  $('bar').style.visibility = me && me.pool ? 'hidden' : '';
  if (me && me.pool) {
    $('place').textContent = $('speed').textContent = '';
    SOUND.wind(0);
    $('jump').textContent = 'DASH';
    $('jump').style.setProperty('--full', 100 * (1 - me.pool.cool / 1.2) + '%');
    $('speedfx').style.opacity = 0;
  } else if (me) {
    const ahead = [...race.cars.values()].filter(c => progress(c) > progress(me)).length;
    $('place').innerHTML = `${ahead + 1}<sup>${ordinal(ahead + 1).slice(String(ahead + 1).length).toUpperCase()}</sup>`;
    $('speed').textContent = left > 0 ? '' : Math.round(me.v * 2.2) + ' mph';
    SOUND.wind(left > 0 || race.done ? 0 : me.v);
    const b = $('jump');
    b.textContent = me.air ? (race.dive ? 'DIVING' : 'DIVE') : race.track.river ? 'DRIFT' : 'HOP';
    b.style.setProperty('--full', me.air ? '100%' : 100 * (1 - me.cool / HOP_EVERY) + '%');
    $('speedfx').style.opacity = left > 0 || cfg.cam === 'Calm' ? 0 : clamp01((me.v - 24) / 18) + (me.boost ? .6 : 0);
  }
  if (now > race.popUntil) $('pop').textContent = '';
  for (const i of $('bar').children) i.style.top = 100 * Math.min(1, progress(race.cars.get(i.dataset.id)) / T.length) + '%';
}

// ---------- screens ----------
function show(id) {
  CHAT.place(id);
  for (const s of ['menu', 'results']) $(s).classList.toggle('on', s === id);
  $('hud').style.display = id ? 'none' : 'flex';
  $('quit').style.display = id ? 'none' : 'block';
  $('leaving').classList.remove('on');
  if (id !== 'menu') {                      // a race starting closes whatever was open on top
    $('settings').classList.remove('on');
    $('invite').classList.remove('on');
    $('friends').classList.remove('on');
    $('outfit').classList.remove('on');
    $('picker').classList.remove('on');
    $('joiner').classList.remove('on');
    SELFIE.close();
    if (document.activeElement) document.activeElement.blur();
  }
  $('bar').style.display = id ? 'none' : 'block';
  $('jump').style.display = id ? 'none' : 'block';
}
const clockTime = t => t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : 'DNF';
function showResults(order, { teams, cup } = {}) {
  if (!race) return;
  if (race.away) { endRace(); return drawLobby(); }
  race.over = race.done = true;
  if (!race.mini && !race.track.river) for (const c of race.cars.values()) if (!c.pool) { c.gone = false; c.mesh.visible = true; enterPool(c); }
  $('splash').hidden = !!race.mini;
  miniEnd();
  $('quit').textContent = 'Done';
  $('rlist').textContent = '';
  const ROWS = 18;
  // A cup lists the standings so far instead of this race.
  const rows = cup ? cup.table : order, mine = rows.findIndex(o => o.id === myId), top = rows.length > ROWS ? ROWS - 1 : ROWS;
  rows.forEach((o, i) => {
    // A big room shows the top places and yours.
    if (rows.length > ROWS && (mine >= top ? i >= top - 1 && i !== mine : i >= top)) return;
    const li = document.createElement('li');
    li.className = o.id === myId ? 'me' : '';
    li.append(Object.assign(document.createElement('span'), { textContent: `${ordinal(i + 1)}  ${o.name}` }), Object.assign(document.createElement('span'), { textContent: cup ? o.pts + ' pts' : o.score || clockTime(o.time) }));
    if (teams) li.style.borderLeft = `5px solid #${(TEAM_RING[o.team] ?? 0).toString(16).padStart(6, '0')}`;
    li.firstChild.style.whiteSpace = 'pre';
    $('rlist').append(li);
  });
  if (rows.length > ROWS) $('rlist').append(Object.assign(document.createElement('li'), { textContent: `+${rows.length - top} more` }));
  $('rlist').classList.toggle('two', rows.length > 6);
  $('rlist').style.gridTemplateRows = rows.length > 12 ? `repeat(${Math.ceil(Math.min(ROWS, rows.length) / 2)},auto)` : '';
  const last = cup && cup.round >= cup.of;
  const score = teams && `${teams.sum[teams.won]} - ${teams.sum[1 - teams.won]}`;
  $('rtitle').textContent = teams ? !cup ? `${TEAM_NAME[teams.won]} wins ${score}` : last ? `${TEAM_NAME[teams.won]} wins the cup ${score}` : `Race ${cup.round}/${cup.of}: ${TEAM_NAME[teams.won]} leads ${score}`
    : cup ? last ? (cup.table[0].id === myId ? 'You win the cup!' : `${cup.table[0].name} wins the cup`) : `Cup: race ${cup.round} of ${cup.of}`
    : order.length === 1 && order[0].score ? `${order[0].score}!` : order[0]?.id === myId ? 'You win!' : 'Results';
  show('results');
  // Wins arrive right after the results.
  const unlocked = () => [...RACERS.list.filter(r => RACERS.earned(r, myWins, myPlays, record())), ...WORLDS.filter(x => x.wins <= lookScore()), ...RACERS.rides.filter(r => RACERS.earned(r, myWins, myPlays))];
  const before = unlocked(), place = order.findIndex(o => o.id === myId);
  const cupPlace = last ? cup.table.findIndex(o => o.id === myId) : -1;
  const mySide = teams && (!cup || last) && order[place]?.team === teams.won;
  const bonus = place < 0 || race.paid ? 0 : ([50, 35, 25][place] || 15) + ([100, 60, 40][cupPlace] || 0) + (mySide ? 20 : 0);
  if (bonus) { race.paid = true; earnCoins(bonus); }
  const total = bonus + (race.coins?.size || 0);
  const time = !race.mini && order[place]?.time, rec = record();
  if (time && !race?.track.river && (!rec.best || time < rec.best)) store.set('record', { ...rec, best: Math.round(time * 10) / 10 });
  setTimeout(() => { if (!kicked) hello(); }, 1500);   // so others see the new stats
  setTimeout(() => {
    const got = unlocked().filter(r => !before.includes(r));
    $('rnew').replaceChildren(...(total ? [coinText('+' + total), ' '] : []), got.length ? 'Unlocked: ' + got.map(r => r.name).join(', ') : '');
    party();
  }, 400);
}
// A new character is a big deal: confetti, a fanfare and the new friend front and centre, one at a time.
const NEWEST = ['ghost', 'alien', 'taco', 'narwhal', 'shark', 'sloth'];
function party() {
  if (!$('party').hidden || race && !$('results').classList.contains('on')) return;
  const mine = RACERS.list.filter(r => RACERS.earned(r, myWins, myPlays, record()));
  // The first time, what you already had is old news.
  const seen = store.get('partied', null) || mine.filter(r => !NEWEST.includes(r.id)).map(r => r.id);
  const r = mine.find(x => !seen.includes(x.id));
  store.set('partied', r ? [...seen, r.id] : seen);
  if (!r) return;
  reveal(r, r.secret ? 'SECRET FOUND!' : 'NEW FRIEND!', r.secret, () => setTimeout(party, 200));
}
function reveal(r, title, big, after) {
  $('party-title').textContent = title;
  $('party').classList.toggle('secret', !!big);
  $('party-img').src = thumb(r.id, cfg.ring, r.id === 'selfie' ? store.get('face', null) : null);
  $('party-name').textContent = r.name;
  const bits = $('confetti');
  bits.replaceChildren(...Array.from({ length: big ? 160 : 80 }, (_, i) => {
    const b = document.createElement('i');
    b.style.cssText = `left:${Math.random() * 100}%;background:hsl(${i * 47 % 360} 95% 60%);animation-delay:${Math.random() * 1.6}s;animation-duration:${2 + Math.random() * 2}s;--drift:${Math.random() * 160 - 80}px`;
    return b;
  }));
  $('party').hidden = false;
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => SOUND.note(f, i * .13, i === 5 ? .7 : .16, 'triangle', .16));
  const done = () => { $('party').hidden = true; bits.replaceChildren(); after?.(); };
  $('party-later').onclick = done;
  $('party-wear').onclick = () => {
    if (r.id !== 'selfie') { skin = r.id; store.set('skin', skin); store.set('head', null); drawGrid(); drawLooks(); hello(); }
    done();
  };
}
const STYLES = { box: BOX_STYLES, hoop: HOOP_STYLES };
const styleOf = kind => (STYLES[kind].find(x => x.id === store.get(kind, null)) || STYLES[kind][0]).id;
// One button a kind: tap to see the next look, and again to buy it if it is not yours yet.
let peek = {};
function drawStyles() {
  $('styles').textContent = '';
  for (const [kind, list] of Object.entries(STYLES)) {
    const at = list.findIndex(x => x.id === styleOf(kind)), x = list[peek[kind] ?? at], locked = x.cost && !owns(kind + ':' + x.id);
    const b = document.createElement('button');
    b.className = 'tile perk' + (locked ? ' lock' : ' sel');
    b.innerHTML = iconSvg(kind === 'box' ? 'gift' : 'tire') + `<span>${x.name}</span>`;
    if (locked) b.append(coinText(x.cost));
    b.onclick = () => { peek[kind] = ((peek[kind] ?? at) + 1) % list.length; const n = list[peek[kind]]; if (!n.cost || owns(kind + ':' + n.id)) store.set(kind, n.id); say(); drawStyles(); };
    const wrap = document.createElement('div');
    wrap.append(b);
    if (locked) wrap.append(Object.assign(document.createElement('button'), { className: 'buy', textContent: 'Buy', disabled: purse() < x.cost, onclick: () => {
      const r = record();
      store.set('record', { ...r, spent: (r.spent || 0) + x.cost, owned: [...(r.owned || []), kind + ':' + x.id] });
      store.set(kind, x.id); say(coinText(purse())); drawShop();
    } }));
    $('styles').append(wrap);
  }
}
// A capsule is luck: usually someone new, sometimes a double that pays some coins back.
function capsule() {
  if (purse() < CAPSULE || !$('party').hidden) return;
  const pool = RACERS.list.filter(r => r.cap);
  let roll = Math.random() * pool.reduce((n, r) => n + r.odds, 0);
  const r = pool.find(x => (roll -= x.odds) < 0) || pool[0], key = 'skin:' + r.id, dup = owns(key), was = record();
  store.set('record', { ...was, spent: (was.spent || 0) + CAPSULE - (dup ? REFUND : 0), owned: dup ? was.owned : [...(was.owned || []), key] });
  reveal(r, dup ? `DOUBLE! +${REFUND} coins` : r.odds <= 2 ? 'LEGENDARY!' : r.odds <= 6 ? 'RARE!' : 'NEW FRIEND!', !dup && r.odds <= 6);
  say(); drawGrid(); drawShop(); hello();
}
function drawShop() {
  const got = RACERS.list.filter(r => r.cap && owns('skin:' + r.id)).length, all = RACERS.list.filter(r => r.cap).length;
  $('capsule').replaceChildren(Object.assign(document.createElement('span'), { innerHTML: iconSvg('gift') }), `Capsule ${got}/${all}`, coinText(CAPSULE));
  $('capsule').disabled = purse() < CAPSULE;
  $('capsule').onclick = capsule;
  drawStyles();
  $('perks').textContent = '';
  const on = store.get('perk', null);
  for (const p of PERKS) {
    const b = document.createElement('button'), locked = !owns('perk:' + p.id);
    b.className = 'tile perk' + (on === p.id ? ' sel' : '') + (locked ? ' lock' : '');
    b.innerHTML = iconSvg(p.icon) + `<span>${p.name}</span>`;
    if (locked) b.append(coinText(p.cost));
    b.onclick = () => {
      if (locked) {
        const r = record();
        if (purse() < p.cost) return say(`${PERK_TEXT[p.id]} Costs ${p.cost}. `, coinText(purse()));
        store.set('record', { ...r, spent: (r.spent || 0) + p.cost, owned: [...(r.owned || []), 'perk:' + p.id] });
      }
      store.set('perk', !locked && on === p.id ? null : p.id);
      say(PERK_TEXT[p.id] + ' ', coinText(purse())); drawShop(); hello();
    };
    $('perks').append(b);
  }
}
const PERK_TEXT = { boost: 'Start every race with a burst of speed.', magnet: 'Grab coins from much further away.', anchor: 'Much harder to sweep off.', bruiser: 'You sweep others much harder.' };
// Shows one page of a box's children, with arrows under it when there are more.
function paged(box, per) {
  const items = [...box.children], pages = Math.ceil(items.length / per);
  let nav = box.nextElementSibling?.className === 'pager' ? box.nextElementSibling : null;
  if (!nav) { nav = document.createElement('div'); nav.className = 'pager'; box.after(nav); }
  const page = box.page = Math.max(0, Math.min(pages - 1, box.page || 0));
  items.forEach((c, i) => { c.hidden = i < page * per || i >= (page + 1) * per; });
  nav.hidden = pages < 2;
  nav.textContent = '';
  const arrow = (text, by) => Object.assign(document.createElement('button'), { textContent: text, disabled: page + by < 0 || page + by >= pages, onclick: () => { box.page = page + by; paged(box, per); } });
  nav.append(arrow('‹', -1), `${page + 1} / ${pages}`, arrow('›', 1));
}
// The line under the pickers: your coins, or the price of the locked thing you just tapped.
const coinText = n => Object.assign(document.createElement('span'), { className: 'coins', textContent: n });
function say(...parts) { $('o-msg').replaceChildren(...(parts.length ? parts : [coinText(purse())])); }
function offer(kind, x, how, redraw) {
  const cost = price(x), buy = Object.assign(document.createElement('button'), { className: 'buy', disabled: purse() < cost, ariaLabel: `Buy ${x.name} for ${cost} coins` });
  buy.append(coinText(cost));
  buy.onclick = () => {
    const r = record();
    store.set('record', { ...r, spent: (r.spent || 0) + cost, owned: [...(r.owned || []), kind + ':' + x.id] });
    // Put it on straight away (the selfie still needs its picture first).
    if (kind === 'skin' && x.id !== 'selfie') { skin = x.id; store.set('skin', skin); store.set('head', null); }
    else if (kind !== 'skin') { looks[kind] = x.id; store.set(kind, x.id); }
    say(); redraw(); drawLooks(); hello();
  };
  say(x.cost ? `${how} ` : `${how} or `, buy, ' ', coinText(purse()));
}
// The Rider tab picks a ready-made rider, or builds your own out of a hat, a head, a body and a float.
let mode = 'riders', part = 'hat';
for (const b of $('rmode').children) b.onclick = () => { mode = b.dataset.mode; say(); drawGrid(); };
for (const b of $('mix').querySelectorAll('button')) b.onclick = () => { part = b.dataset.part; say(); drawGrid(); };
// What each section is made of now, and putting one rider's section on.
function wearing() { const [h, t] = RACERS.mix(skin, store.get('head', null)); return { body: skin, head: h, hat: t }; }
function dress(now) {
  skin = now.body; store.set('skin', skin);
  store.set('head', RACERS.canMix(skin) && (now.head !== skin || now.hat !== skin) ? `${now.head === skin ? '' : now.head}.${now.hat === skin ? '' : now.hat}` : null);
}
// Three places to keep riders of your own; the second and third are earned.
const SLOTS = [0, 5, 15];
const customs = () => store.get('customs', []);
const slotNow = () => Math.min(store.get('slot', 0), SLOTS.filter(n => myPlays >= n).length - 1);
function keep(name) {
  const all = customs(), i = slotNow();
  all[i] = { name: name ?? all[i]?.name ?? '', skin, head: store.get('head', null), ride: looks.ride };
  store.set('customs', all);
}
function drawSlots() {
  const all = customs(), now = slotNow();
  $('slots').replaceChildren(...SLOTS.map((plays, i) => {
    const b = document.createElement('button'), c = all[i], locked = myPlays < plays;
    b.className = i === now ? 'sel' : '';
    if (c) b.innerHTML = `<img src="${thumb(c.skin, cfg.ring, null, c.ride, c.head)}" alt="">`;
    b.append(locked ? `${plays} races` : c?.name || `Rider ${i + 1}`);
    b.onclick = () => {
      if (locked) return say(`Play ${plays - myPlays} more to open this one `);
      store.set('slot', i);
      if (c) { skin = c.skin; store.set('skin', skin); store.set('head', c.head); looks.ride = c.ride; store.set('ride', c.ride); } else keep();
      say(); drawGrid(); drawLooks(); hello();
    };
    return b;
  }));
  $('rider-name').value = all[now]?.name || '';
}
$('rider-name').oninput = () => keep($('rider-name').value.trim());
$('rider-name').onchange = () => drawSlots();
function drawGrid() {
  const g = $('grid'), now = wearing(), swap = mode === 'custom';
  g.textContent = '';
  $('custom').hidden = !swap;
  for (const b of $('rmode').children) b.classList.toggle('sel', b.dataset.mode === mode);
  for (const b of $('mix').querySelectorAll('button')) b.classList.toggle('sel', b.dataset.part === part);
  if (swap) {
    drawSlots();
    $('wearing').src = thumb(skin, cfg.ring, skin === 'selfie' ? store.get('face', null) : null, looks.ride, store.get('head', null));
  }
  const float = swap && part === 'float';
  for (const r of float ? [] : RACERS.list) {
    if (swap && !RACERS.canMix(r.id)) continue;
    const b = document.createElement('button'), locked = !has('skin', r);
    const need = r.cap ? 'Capsule' : r.cost ? `${r.cost} coins` : r.plays ? `${r.plays} race${r.plays > 1 ? 's' : ''}` : `${r.wins} win${r.wins > 1 ? 's' : ''}`;
    if (locked && r.secret) continue;
    b.className = 'tile' + (locked ? ' lock' : '') + (r.id === (swap ? now[part] : skin) ? ' sel' : '');
    b.dataset.id = r.id;
    const face = r.id === 'selfie' && !locked ? store.get('face', null) : null;
    b.innerHTML = `<img src="${thumb(r.id, cfg.ring, face)}" alt=""><span>${locked ? need : r.name}</span>`;
    b.onclick = () => {
      if (locked && r.cap) return say('Found in the capsule machine, in the Shop tab ', coinText(purse()));
      if (locked) return offer('skin', r, r.cost ? 'Coins only:' : r.plays ? `Play ${r.plays - myPlays} more` : `Win ${r.wins - myWins} more`, drawGrid);
      say();
      if (swap) {
        // A one-off shape cannot be mixed into: take the whole of the new one first.
        dress({ ...(RACERS.canMix(skin) ? now : { body: r.id, head: r.id, hat: r.id }), [part]: r.id }); keep(); drawGrid(); drawLooks(); return hello();
      }
      const wear = () => { skin = r.id; store.set('skin', skin); store.set('head', null); drawGrid(); drawLooks(); hello(); };
      // The selfie rider takes a picture the first time, and again if tapped while already on.
      if (r.id === 'selfie' && (!face || skin === r.id)) return SELFIE.open(url => { store.set('face', url); wear(); });
      wear();
    };
    g.append(b);
  }
  for (const x of float ? RACERS.rides : []) {
    const b = document.createElement('button'), locked = !has('ride', x);
    const need = x.plays ? `${x.plays} races` : `${x.wins} win${x.wins > 1 ? 's' : ''}`;
    b.className = 'tile' + (locked ? ' lock' : '') + (looks.ride === x.id ? ' sel' : '');
    b.innerHTML = `<img src="${thumb(skin, cfg.ring, null, x.id, store.get('head', null))}" alt=""><span>${locked ? need : x.name}</span>`;
    b.onclick = () => {
      if (locked) return offer('ride', x, x.plays ? `Play ${x.plays - myPlays} more` : `Win ${x.wins - myWins} more`, drawGrid);
      say(); looks.ride = x.id; store.set('ride', x.id); keep(); drawGrid(); drawLooks(); hello();
    };
    g.append(b);
  }
  paged(g, swap ? 4 : 8);
}
function drawBanners() {
  const box = $('banners'), on = store.get('banner', 'plain'), name = $('name').value.trim() || 'Player';
  box.textContent = '';
  for (const x of BANNER.list) {
    const b = document.createElement('button'), locked = !BANNER.earned(x, myWins, myPlays);
    b.className = (on === x.id ? 'sel' : '') + (locked ? ' lock' : '');
    b.append(BANNER.canvas(locked && x.secret ? 'plain' : x.id, locked && x.secret ? '???' : name, store.get('art', null)), locked ? (x.secret ? 'Secret' : BANNER.need(x)) : x.name);
    b.onclick = () => {
      if (locked) return say(x.secret ? 'Keep playing to find out ' : `Opens at ${BANNER.need(x)} `);
      const use = () => { store.set('banner', x.id); say(); drawBanners(); hello(); };
      // Tapping Draw it again opens the pad so it can be changed.
      if (x.id === 'draw' && (!store.get('art', null) || on === 'draw')) return BANNER.open(store.get('art', null), url => { store.set('art', url); use(); });
      use();
    };
    box.append(b);
  }
  paged(box, 8);
}
const looks = { world: store.get('world', 'water'), ride: store.get('ride', 'tube') };
// Someone who had picked a slide paint keeps it: it is a place now.
if (looks.world === 'water' && store.get('slide', 'park') !== 'park') looks.world = WORLDS.find(w => w.slide === store.get('slide', 'park'))?.id || 'water';
// "Surprise me" takes any open place, a new one each race.
const myWorld = seed => {
  const open = WORLDS.filter(w => placeOpen(w, lookScore()));
  if (looks.world === 'random') return seed == null ? WORLDS[0] : open[Math.abs(Math.floor(seed)) % open.length];
  return open.find(w => w.id === looks.world) || WORLDS[0];
};
function drawLooks() {
  const picked = (kind, id) => { looks[kind] = id; store.set(kind, id); drawLooks(); };
  const rides = $('rides');
  rides.textContent = '';
  for (const x of RACERS.rides) {
    const b = document.createElement('button'), locked = !has('ride', x);
    const need = x.plays ? `${x.plays} races` : `${x.wins} win${x.wins > 1 ? 's' : ''}`;
    b.className = 'look ride' + (looks.ride === x.id ? ' sel' : '') + (locked ? ' lock' : '');
    b.innerHTML = `<img src="${thumb(skin, cfg.ring, skin === 'selfie' ? store.get('face', null) : null, x.id, store.get('head', null))}" alt=""><span>${locked ? need : x.name}</span>`;
    b.onclick = () => {
      if (locked) return offer('ride', x, x.plays ? `Play ${x.plays - myPlays} more` : `Win ${x.wins - myWins} more`, drawLooks);
      say();
      picked('ride', x.id);
      hello();
    };
    rides.append(b);
  }
  paged(rides, 8);
  const row = $('worlds');
  row.textContent = '';
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  for (const x of [{ id: 'random', name: 'Surprise me', wins: 0 }, ...WORLDS]) {
    const b = document.createElement('button'), locked = x.id !== 'random' && !placeOpen(x, lookScore());
    b.className = 'look' + (looks.world === x.id ? ' sel' : '') + (locked ? ' lock' : '');
    const colors = x.id === 'random' ? [0xff3d9a, 0xffd23f, 0x4cc38a, 0x2f8fe0] : x.floor ? [x.floor.colors[0], x.ground] : placeSlide(x).colors;
    b.style.background = `linear-gradient(135deg, ${colors.map(hex).join(', ')})`;
    b.textContent = locked ? `${x.wins} win${x.wins > 1 ? 's' : ''}` : x.name;
    b.onclick = () => {
      if (locked) return offer('world', x, `Win ${x.wins - myWins} more`, drawLooks);
      say();
      picked('world', x.id);
    };
    row.append(b);
  }
  paged(row, 12);
  drawTabs();
}
let tab = 'Rider';
function drawTabs() {
  $('tabs').textContent = '';
  const ICON = { Rider: 'account', Ride: 'tire', Name: 'tag', Place: 'map', Shop: 'gift' };
  for (const t in ICON) $('tabs').append(Object.assign(document.createElement('button'), { innerHTML: iconSvg(ICON[t]), ariaLabel: t, className: t === tab ? 'sel' : '', onclick: () => { tab = t; say(); drawShop(); drawBanners(); drawTabs(); } }));
  for (const p of document.querySelectorAll('[data-tab]')) p.hidden = p.dataset.tab !== tab;
}
$('outfit-btn').onclick = () => { drawSettings(); drawBanners(); drawGrid(); drawLooks(); drawShop(); $('outfit').classList.add('on'); };
$('outfit-close').onclick = () => $('outfit').classList.remove('on');
$('game-btn').onclick = () => { drawArcade(); $('picker').classList.add('on'); };
$('picker-close').onclick = () => $('picker').classList.remove('on');
// A friend's profile is what they showed the last time you were in a room together.
function remember(o) {
  if (!o.fc || !o.stats) return;
  const seen = store.get('profiles', {});
  seen[o.fc] = { name: o.name, skin: o.skin === 'selfie' ? 'duck' : o.skin, head: o.head, ring: o.ring, ride: o.ride, stats: o.stats, fc: o.fc };
  store.set('profiles', Object.fromEntries(Object.entries(seen).slice(-40)));
}
// Whoever ends up alone (app closed, page lost) gets one tap back to the room they were just in.
function drawBack() {
  const last = store.get('last', null);
  $('back').hidden = !(HOST && last && lobby.players.length < 2 && last.room !== ROOM && Date.now() - last.at < 1800000);
  if (last) $('back').textContent = 'Back to room ' + last.room;
  $('back').onclick = () => join(last.room);
}
setInterval(() => { if (ONLINE && !HOST && answered && !kicked && !document.hidden) store.set('last', { room: ROOM, at: Date.now() }); }, 5000);
function drawLobby() {
  if (SOCIAL) drawFriends();
  drawBack();
  const p = $('players');
  p.textContent = '';
  for (const o of lobby.players) {
    const c = document.createElement('div');
    c.className = 'chip';
    c.innerHTML = `<img src="${thumb(o.skin, o.ring, o.face, o.ride, o.head)}" alt="">`;
    c.append(o.name);
    if (teaming() && o.side != null) c.style.border = `2px solid ${teamCss(o.side)}`;
    if (o.id !== myId) { remember(o); c.onclick = () => showWho(o); }
    p.append(c);
  }
  drawSides($('sides'), lobby.players.find(o => o.id === myId), side => toHost({ t: 'side', side }));
  $('menu').classList.toggle('crowd', lobby.players.length > 1);
  p.classList.toggle('many', lobby.players.length > 9);
  p.classList.toggle('faces', lobby.players.length > 12);
  fitMenu();
  // The app must not reload for an update while friends are here.
  if (HOST && window.Android && Android.busy) Android.busy(lobby.players.length > 1);
  $('bots').ariaPressed = lobby.bots;
  $('bots').classList.toggle('on', lobby.bots);
  if (!HOST) $('msg').textContent = kicked ? 'You were removed from the room' : lobby.racing ? 'Race running, you are in the next one' : `In ${lobby.players[0]?.name || 'the host'}'s room, waiting for the start`;
  $('start').disabled = lobby.racing;
  $('start').textContent = lobby.racing ? 'Friends are still racing...' : 'Race!';
}
// A filling room must never push Race off the screen: give up what matters least, a step at a time.
function fitMenu() {
  const m = $('menu'), steps = ['t1', 't2', 't3'];
  m.classList.remove(...steps);
  for (const c of steps) if (m.scrollHeight > m.clientHeight) m.classList.add(c);
}
addEventListener('resize', fitMenu);
// Tapping someone in the room: ask to be friends, or (host) put them out.
const teaming = () => (HOST ? H.format : lobby.format || 'race').startsWith('team');
const teamCss = side => '#' + TEAM_RING[side].toString(16).padStart(6, '0');
// Red, Blue, or leave it to chance.
function drawSides(row, o, pick) {
  row.hidden = !teaming() || !o;
  if (row.hidden) return;
  if (!row.children.length) for (const v of [0, null, 1]) row.append(Object.assign(document.createElement('button'), { textContent: v === null ? 'Random' : TEAM_NAME[v] }));
  [0, null, 1].forEach((v, i) => {
    const b = row.children[i];
    b.classList.toggle('sel', (o.side ?? null) === v);
    if (v !== null) b.style.color = teamCss(v);
    b.onclick = () => { o.side = v; drawSides(row, o, pick); pick(v); };
  });
}
function showWho(o) {
  $('who-face').src = thumb(o.skin, o.ring, o.face, o.ride, o.head);
  $('who-name').textContent = o.name;
  $('who-stats').innerHTML = statRow(o.stats);
  $('who-stats').insertAdjacentHTML('afterbegin', `<div><b>${o.stats?.wins || 0}</b><small>Wins</small></div><div><b>${o.stats?.plays || 0}</b><small>Races</small></div>`);
  $('who-stats').hidden = !o.stats;
  const { code, friends, live } = FRIENDS.state();
  const uid = Object.keys(friends).find(u => friends[u].code === o.fc);
  const canAsk = !!o.fc && o.fc !== (code || myFriendCode()) && !uid && (SOCIAL || !!(window.Android && Android.askLater));
  $('who-add').hidden = !canAsk;
  $('who-msg').textContent = uid ? (live[uid]?.mutual ? 'You are friends' : 'Request sent') : o.fc ? '' : 'Friends needs the app or the web game, with internet once.';
  $('who-add').onclick = () => {
    $('who-add').hidden = true;
    if (!SOCIAL) { Android.askLater(o.fc); $('who-msg').textContent = 'Request goes out when you are back online.'; return; }
    $('who-msg').textContent = 'Sending...';
    FRIENDS.ask(o.fc, o.name).then(() => { $('who-msg').textContent = 'Request sent'; })
      .catch(() => { $('who-msg').textContent = 'No connection. It will send later.'; });
  };
  $('who-kick').hidden = !HOST || !o.id || o.id === 'host';
  drawSides($('who-side'), HOST && o.id ? o : null, side => toHost({ t: 'side', side, who: o.id }));
  $('who-kick').textContent = 'Remove from room';
  $('who-kick').onclick = () => {
    if ($('who-kick').textContent !== 'Sure?') { $('who-kick').textContent = 'Sure?'; return; }
    $('who').classList.remove('on');
    kick(o.id, 'host');
  };
  $('who').classList.add('on');
}
$('who-close').onclick = () => $('who').classList.remove('on');
$('rejoin').onclick = () => location.reload();
$('name').addEventListener('change', () => { store.set('name', $('name').value.trim()); hello(); });

function applyCfg() {
  SOUND.volume(cfg.vol / 100);
  $('jump').style.setProperty('--hop', cfg.hop + 'px');
  $('jump').classList.toggle('left', cfg.side === 'Left');
  if (sharp !== sharpest()) { sharp = sharpest(); renderer.setPixelRatio(sharp); resize(); }
}
function drawSettings() {
  for (const k of ['turn', 'air', 'hop', 'dist', 'height', 'vol', 'field']) {
    const i = $(k);
    i.value = cfg[k];
    i.style.setProperty('--at', 100 * (cfg[k] - i.min) / (i.max - i.min) + '%');
    $('o-' + k).textContent = cfg[k] + (k === 'field' ? '' : k === 'hop' ? ' px' : '%');
  }
  for (const [k, options] of [['side', ['Left', 'Right']], ['gfx', ['Sharp', 'Smooth']], ['cam', ['Calm', 'Lively']], ['items', ['On', 'Off']], ['bump', ['Low', 'Medium', 'High']], ['skill', Object.keys(SKILL)], ['len', Object.keys(LEN)], ['track', ['Surprise', ...Object.keys(TRACKS)]]]) {
    $(k).textContent = '';
    for (const o of options) {
      const b = Object.assign(document.createElement('button'), { textContent: o, className: cfg[k] === o ? 'sel' : '' });
      b.onclick = () => setCfg(k, o);
      $(k).append(b);
    }
  }
  $('rings').textContent = '';
  for (const c of [null, ...RACERS.colours]) {
    const b = Object.assign(document.createElement('button'), { textContent: c === null ? 'Own' : '', className: cfg.ring === c ? 'sel' : '' });
    if (c !== null) b.style.background = '#' + c.toString(16).padStart(6, '0');
    b.onclick = () => { setCfg('ring', c); drawGrid(); drawLooks(); hello(); };
    $('rings').append(b);
  }
  const can = { races: HOST, app: !!(window.Android && Android.check), alerts: !!(window.Android && Android.alerts) };
  for (const b of $('stabs').children) b.hidden = can[b.dataset.to] === false;
  drawAlerts();
  if (window.Android && Android.version) $('ver').textContent = 'App ' + Android.version();
}
function setCfg(k, v) {
  cfg[k] = v;
  store.set('cfg', cfg);
  applyCfg();
  drawSettings();
}
for (const k of ['turn', 'air', 'hop', 'dist', 'height', 'vol', 'field']) {
  const i = $(k);
  let was;
  i.oninput = () => setCfg(k, +i.value);
  i.onpointerdown = () => { was = cfg[k]; };
  i.onpointercancel = () => { if (was !== undefined) setCfg(k, was); };   // the page took the drag to scroll
}
$('vol').onchange = () => { SOUND.start(); SOUND.play('boost'); };
// Settings are tabs along the top, one tap each and none long enough to scroll.
const PAGE_NAMES = { controls: 'Controls', camera: 'Camera', sound: 'Sound and graphics', alerts: 'Alerts', 'who-alerts': 'Friend alerts', races: 'Your races', app: 'Updates' };
function showPage(name) {
  $('set-title').textContent = PAGE_NAMES[name];
  for (const p of document.querySelectorAll('[data-page]')) p.hidden = p.dataset.page !== name;
  for (const b of $('stabs').children) b.classList.toggle('sel', b.dataset.to === (name === 'who-alerts' ? 'alerts' : name));
}
for (const b of $('stabs').children) b.onclick = () => showPage(b.dataset.to);
function openSettings(name) { showPage(name); drawSettings(); $('settings').classList.add('on'); }
$('gear').onclick = () => openSettings('controls');
$('set-close').onclick = () => $('settings').classList.remove('on');
const ALERTS = { invite: 'On', playing: 'On', night: 'Off', every: '1 hour', mute: [] };
const alertPrefs = () => ({ ...ALERTS, ...store.get('alerts', {}) });
function setAlert(k, v) {
  store.set('alerts', { ...alertPrefs(), [k]: v });
  if (SOCIAL) FRIENDS.watch();                              // the app reads these while the game is closed
  drawAlerts();
}
function drawAlerts() {
  if (!(window.Android && Android.alerts)) return;
  const prefs = alertPrefs();
  const seg = (id, options, now, pick) => {
    $(id).textContent = '';
    for (const o of options) $(id).append(Object.assign(document.createElement('button'), { textContent: o, className: now === o ? 'sel' : '', onclick: () => pick(o) }));
  };
  const on = Android.alertsOn();
  seg('al-on', ['On', 'Off'], on ? 'On' : 'Off', o => { Android.alerts(o === 'On'); setTimeout(drawAlerts, 500); });
  // The finer choices are read by app 1.7 and later.
  $('al-more').hidden = !on || !(parseFloat(Android.version?.()) >= 1.7);
  for (const [k, options] of [['invite', ['On', 'Off']], ['playing', ['On', 'Off']], ['night', ['On', 'Off']], ['every', ['1 hour', '4 hours', '1 day']]]) seg('al-' + k, options, prefs[k], o => setAlert(k, o));
  const list = $('al-list'), friends = Object.entries(SOCIAL ? FRIENDS.state().friends : {});
  list.textContent = friends.length ? '' : 'No friends yet.';
  for (const [uid, f] of friends) {
    const muted = prefs.mute.includes(uid);
    list.append(Object.assign(document.createElement('button'), { textContent: f.name + (muted ? ': off' : ': on'), className: muted ? '' : 'sel', onclick: () => setAlert('mute', muted ? prefs.mute.filter(u => u !== uid) : [...prefs.mute, uid]) }));
  }
  if (friends.length) paged(list, 5);
}
$('al-friends').onclick = () => showPage('who-alerts');
$('defaults').onclick = () => { Object.assign(cfg, DEFAULTS); setCfg('turn', cfg.turn); drawGrid(); hello(); };
// The app answers a check with what happened to the game files, and whether there is a newer app.
$('check').onclick = () => { $('upd').textContent = 'Checking...'; $('get').hidden = true; Android.check(); };
window.onUpdate = u => {
  appNew = u.app;
  $('upd').textContent = u.game === 'offline' ? 'No internet, could not check.'
    : u.game === 'waiting' ? (APP_FILES ? 'Game update ready. It installs between races.' : 'Game update ready. It starts next time you open the app.')
    : u.app ? 'A new app version is out.' : 'You are up to date.';
  $('get').hidden = !u.app;
};
$('get').onclick = () => Android.download();
// The app checks itself shortly after opening and asks once if there is a newer one.
let appNew = false, asked = false;
if (window.Android && Android.check) setTimeout(() => Android.check(), 6000);
$('nv-yes').onclick = () => { $('newver').classList.remove('on'); Android.download(); };
$('nv-no').onclick = () => $('newver').classList.remove('on');
const askedAlerts = on => { store.set('askedAlerts', true); $('askal').classList.remove('on'); LOG('alerts asked ' + (on ? 'yes' : 'no')); if (on) Android.alerts(true); };
$('al-yes').onclick = () => askedAlerts(true);
$('al-no').onclick = () => askedAlerts(false);
// Nothing scrolls, so a screen with more on it than this phone can hold is drawn smaller.
const fit = () => document.querySelectorAll('.screen.on').forEach(el => {
  const kids = [...el.children].filter(c => getComputedStyle(c).position === 'static' || getComputedStyle(c).position === 'relative');
  for (const c of kids) c.style.zoom = '';
  const shown = kids.filter(c => c.offsetParent);
  if (!shown.length) return;
  const pad = parseFloat(getComputedStyle(el).paddingBottom), top = shown[0].getBoundingClientRect().top;
  const used = shown[shown.length - 1].getBoundingClientRect().bottom - top, room = el.getBoundingClientRect().bottom - pad - Math.max(top, 0);
  if (used > room + 1) for (const c of kids) c.style.zoom = Math.max(.6, room / used);
});
let fitting = 0;
const refit = () => { fitting ||= requestAnimationFrame(() => { fitting = 0; fit(); }); };
new MutationObserver(refit).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
addEventListener('resize', refit);
applyCfg();
$('again').onclick = () => race ? leavePool() : show('menu');
$('splash').onclick = () => show(null);
$('hostRow').hidden = $('start').hidden = !HOST;
$('start').onclick = hostStart;
$('bots').onclick = () => { H.bots = !H.bots; store.set('bots', H.bots); sendLobby(); };

// Invite: two codes, one to join the hotspot, one to open the game.
const qr = text => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return `<div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div>`; };
const wifiEsc = s => s.replace(/([\\;,:"])/g, '\\$1');
window.onInvite = info => {                 // called by the app
  const box = $('inv');
  box.textContent = '';
  box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px';
  const line = (html, text) => {
    if (html) box.insertAdjacentHTML('beforeend', html);
    if (text) box.append(Object.assign(document.createElement('div'), { className: 'small', textContent: text }));
  };
  if (info.error) line('', info.error);
  if (info.ssid) {
    line('<h2>1. Join WiFi</h2>' + qr(`WIFI:T:WPA;S:${wifiEsc(info.ssid)};P:${wifiEsc(info.password)};;`), `${info.ssid}  /  ${info.password}`);
  }
  if (info.code) line(`<h2>Room code ${info.code}</h2>`, 'Send your friend the link, or they can type the code. Keep this game open while they play.');
  if (info.url) line(`<h2>${info.ssid ? '2. ' : ''}Open the game</h2>` + qr(info.url));
  if (info.ssid) {
    line('', 'Have the app? Join the WiFi, then tap Join. In a browser, if the page will not load, turn mobile data off.');
    const first = [...box.children].findIndex((c, i) => i && c.tagName === 'H2');
    const steps = [[...box.children].slice(0, first), [...box.children].slice(first)];
    const next = document.createElement('button');
    const step = n => { steps.forEach((els, i) => els.forEach(el => { el.hidden = i !== n; })); next.textContent = n ? 'Back to WiFi' : 'Next: open the game'; next.onclick = () => step(1 - n); };
    box.append(next);
    step(0);
  }
};
$('invite-btn').onclick = () => {
  $('invite').classList.add('on');
  if (ONLINE) {
    const url = location.origin + location.pathname + '?room=' + ROOM;
    window.onInvite({ url, code: ROOM, error: ws.online ? '' : 'Not connected to the join server yet. Check your internet.' });
    return sendLink(url);
  }
  if (BOTH) return chooseInvite();
  hotspot();
};
function hotspot() {
  $('inv').textContent = 'Starting the hotspot...';
  if (window.Android) Android.invite();
  else window.onInvite({ url: location.origin + '/' });
}
// Asked first, because starting the hotspot can drop the WiFi an internet game would use.
function chooseInvite() {
  const box = $('inv');
  box.textContent = '';
  box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px';
  const button = (text, go) => box.append(Object.assign(document.createElement('button'), { className: 'go', textContent: text, onclick: go }));
  button('Over the internet', () => {
    const url = WEB + '?room=' + ROOM;
    window.onInvite({ url, code: ROOM, error: net.online ? '' : 'Not connected to the join server. Check your internet.' });
    sendLink(url);
  });
  button('Hotspot, no internet', hotspot);
}
function sendLink(url) {
  const text = 'Race me in Floatie Frenzy: ' + url;
  const go = window.Android && Android.share ? () => Android.share(text)
    : navigator.share ? () => navigator.share({ text }).catch(() => {})
    : navigator.clipboard ? e => navigator.clipboard.writeText(url).then(() => { e.target.textContent = 'Link copied'; })
    : null;
  if (go) $('inv').append(Object.assign(document.createElement('button'), { className: 'go', textContent: 'Send the link', onclick: go }));
}
$('join').hidden = !(window.Android && Android.join);
$('join').onclick = () => { $('joiner').classList.remove('on'); $('msg').textContent = 'Looking for the game...'; Android.join(); };
window.onJoinFail = () => { $('msg').textContent = "No game found. Join the host's hotspot in WiFi settings first, then try again."; };
// Online: type a friend's code instead of opening their link.
$('codeRow').hidden = !(HOST && (ONLINE || window.Android));
// Hosting and joining are two separate views of the front screen, for anyone who can do both.
$('mode').hidden = $('codeRow').hidden;
$('hot').hidden = $('join').hidden || $('mode').hidden;
$('hot').onclick = () => $('join').onclick();
for (const b of $('mode').children) b.onclick = () => {
  for (const o of $('mode').children) o.classList.toggle('sel', o === b);
  $('menu').classList.toggle('joining', b.dataset.mode === 'join');
};
$('join-close').onclick = () => $('joiner').classList.remove('on');
// Typing a code: shown in capitals, spaces and dashes dropped, and it goes on the last character.
function codeInput(el, length, go) {
  el.oninput = () => {
    const clean = el.value.replace(/[^a-z0-9]/gi, '').slice(0, length);
    // Rewriting only when something must go: rewriting every letter upsets some phone keyboards.
    if (clean !== el.value) el.value = clean;
    if (clean.length === length) { el.blur(); go(); }
  };
  el.onkeydown = e => { if (e.key === 'Enter') go(); };
}
codeInput($('code'), 5, () => $('code-go').click());
$('code-go').onclick = () => {
  const code = $('code').value.trim().toUpperCase();
  // On a web address the page is already online; in the app it has to be told.
  if (code && code !== ROOM) join(code);
};
$('own').hidden = !(ONLINE && !HOST);
$('own').onclick = () => go(location.protocol === 'https:' ? '' : Q.has('online') && !window.Android ? 'online=1' : 'host=1');
$('inv-close').onclick = () => $('invite').classList.remove('on');

// A friend's link opened in the browser of a phone that has the app: one tap moves over to it.
$('in-app').hidden = !(!window.Android && !HOST && ROOM && location.protocol === 'https:' && /Android/.test(navigator.userAgent));
$('in-app').onclick = () => {
  location.href = `intent://join?room=${encodeURIComponent(ROOM)}#Intent;scheme=floatie;package=com.gwt.floatie;S.browser_fallback_url=${encodeURIComponent(WEB + 'get.html')};end`;
};

// ---------- friends ----------
function join(code) { LOG('join ' + code); go((location.protocol === 'https:' ? '' : 'online=1&') + 'room=' + encodeURIComponent(code)); }
// App 1.5 hands a page change to the browser, but not a reload: change the address first, then reload.
function go(query) { history.replaceState(null, '', location.pathname + (query && '?' + query)); location.reload(); }
const askedAgain = new Set();
const invitedNow = new Map(); // when each friend was last invited, so a double tap sends once
// An invite waits until the race is over, then asks.
function showInvite(v) {
  if (race && race.live) return $('invited').classList.remove('on');
  if (!v) return askPopup();
  $('inv-name').textContent = v.name + ' invites you';
  $('inv-yes').textContent = 'Join';
  $('inv-yes').onclick = () => FRIENDS.answer(v.uid).finally(() => join(v.room));
  $('inv-no').onclick = () => { $('invited').classList.remove('on'); FRIENDS.answer(v.uid).catch(() => {}); };
  $('invited').classList.add('on');
}
function askPopup() {
  const { requests, friends } = FRIENDS.state(), later = store.get('laterAsks', []);
  const uid = Object.keys(requests).find(u => !friends[u] && !later.includes(u));
  if (!uid) return $('invited').classList.remove('on');
  const done = () => { $('invited').classList.remove('on'); };
  $('inv-name').textContent = requests[uid].name + ' wants to be friends';
  $('inv-yes').textContent = 'Add';
  $('inv-yes').onclick = () => { done(); FRIENDS.accept(uid).catch(() => {}); };
  $('inv-no').onclick = () => { done(); store.set('laterAsks', [...later, uid].slice(-30)); };   // still in Friends
  $('invited').classList.add('on');
}
function drawFriends() {
  const { code, friends, requests, live, offline } = FRIENDS.state();
  // Friends with a game open right now: one tap on the front screen puts you in it.
  // Not offered once someone is in your room: hosting a group, you do not want to wander off to another.
  const open = HOST && lobby.players.length < 2 ? Object.entries(friends).filter(([uid]) => live[uid]?.playing && live[uid].room && live[uid].room !== ROOM).slice(0, 2) : [];
  $('mode').lastElementChild.textContent = open.length ? `Join a game (${open.length})` : 'Join a game';
  $('joinable').replaceChildren(...open.map(([uid, f]) => Object.assign(document.createElement('button'), { textContent: 'Join ' + f.name, onclick: () => join(live[uid].room) })));
  const list = $('f-list');
  $('f-code').textContent = code || '......';
  list.textContent = '';
  const row = (name, note, buttons, playing) => {
    const el = Object.assign(document.createElement('div'), { className: 'friend' + (playing ? ' playing' : '') });
    const label = document.createElement('span');
    label.append(name, Object.assign(document.createElement('small'), { textContent: note }));
    el.append(label, ...buttons);
    list.append(el);
    return label;
  };
  const button = (text, go, cls = '') => Object.assign(document.createElement('button'), { textContent: text, className: cls, onclick: () => Promise.resolve(go()).catch(() => { $('f-msg').textContent = 'No connection. Try again.'; }) });
  for (const [uid, q] of Object.entries(requests)) if (!friends[uid]) row(q.name, 'wants to be friends', [button('Add', () => FRIENDS.accept(uid), 'go'), button('No', () => FRIENDS.ignore(uid))]);
  const order = Object.entries(friends).sort(([a], [b]) => !!live[b]?.playing - !!live[a]?.playing);
  for (const [uid, f] of order) {
    const l = live[uid] || {};
    const here = lobby.players.some(p => p.fc && p.fc === f.code);   // who is really here, not what they last reported
    const elsewhere = l.playing && l.room !== ROOM;
    const remove = button('Remove', () => {
      if (remove.textContent === 'Remove') { remove.textContent = 'Sure?'; return; }
      return FRIENDS.remove(uid);
    });
    const ask = button('Invite', () => FRIENDS.invite(uid).then(() => { invitedNow.set(uid, Date.now()); LOG('invite ' + f.name); if (!live[uid]?.playing) $('f-msg').textContent = f.name + ' is not in the game. A notice reaches them only if theirs are on.'; drawFriends(); setTimeout(drawFriends, 15500); }));
    if (Date.now() - invitedNow.get(uid) < 15000) { ask.textContent = 'Invited'; ask.disabled = true; }
    const buttons = [];
    if (elsewhere && !here) buttons.push(button('Join', () => join(l.room), 'go'));
    if (l.mutual && !here && FRIENDS.room()) buttons.push(ask);
    if (l.mutual === false) {
      const re = button(askedAgain.has(uid) ? 'Sent' : 'Ask again', () => FRIENDS.again(uid).then(() => { askedAgain.add(uid); drawFriends(); }), 'go');
      re.disabled = askedAgain.has(uid);
      buttons.push(re);
    }
    if (!(elsewhere && !here)) buttons.push(remove);
    const label = row(f.name, here ? 'In your room' : elsewhere ? 'Playing now' : l.mutual ? 'Not in your room' : 'Waiting for them to add you', buttons, l.playing);
    label.onclick = () => {
      const o = lobby.players.find(p => p.fc === f.code) || (l.profile && { ...l.profile, fc: f.code }) || store.get('profiles', {})[f.code] || { name: f.name, skin: 'duck', fc: f.code };
      showWho(o);
      if (!o.stats) $('who-msg').textContent = 'Their stats show once they have added you and opened the game.';
    };
  }
  list.hidden = !list.children.length;
  const playing = Object.values(live).filter(l => l.playing && l.room !== ROOM).length;
  const asking = Object.keys(requests).filter(u => !friends[u]).length;
  if (playing || asking) $('friends-btn').dataset.badge = playing || asking;
  else delete $('friends-btn').dataset.badge;
  $('friends-btn').classList.toggle('on', playing + asking > 0);
  if (offline) $('f-msg').textContent = 'No connection. Friends need the internet.';
  else if ($('f-msg').textContent.startsWith('No connection')) $('f-msg').textContent = '';
  paged(list, Math.max(2, Math.floor((innerHeight - 500) / 60)));
  const web = SOCIAL && !window.Android && location.protocol === 'https:';
  $('f-alert').hidden = !(web || (window.Android && Android.alerts));
  $('f-alert').classList.toggle('go', web && window.Notification?.permission === 'granted');
  $('f-google').hidden = !(SOCIAL && window.Android && Android.google);
  webGoogle();
  $('f-google').textContent = FRIENDS.signedIn() ? 'Google \u2713' : 'Google';
  $('f-google').disabled = FRIENDS.signedIn();
  $('f-alerts').hidden = $('f-alert').hidden && $('f-google').hidden && $('g-web').hidden;
}
// The web version has no app to sign in with, so Google's own button is used (only on the published address).
const WEB_CLIENT = '751243369933-s3qc3235961t5tq6rg79sen0c4nafq26.apps.googleusercontent.com';
let gsi = false;
function webGoogle() {
  const show = SOCIAL && !window.Android && location.href.startsWith(WEB) && !FRIENDS.signedIn();
  $('g-web').hidden = !show;
  if (!show || gsi) return;
  gsi = true;
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client',
    onload: () => {
      google.accounts.id.initialize({ client_id: WEB_CLIENT, callback: r => window.onGoogle(r.credential) });
      google.accounts.id.renderButton($('g-web'), { theme: 'filled_black', shape: 'pill', size: 'large' });
    },
    onerror: () => { gsi = false; $('f-msg').textContent = 'Could not load Google sign in.'; } }));
}
$('friends-btn').onclick = () => {
  const mine = store.get('record', {});
  $('face').src = thumb(skin, cfg.ring, skin === 'selfie' ? store.get('face', null) : null, looks.ride, store.get('head', null));
  $('me-name').textContent = $('name').value.trim() || 'Player';
  $('me-coins').textContent = purse();
  $('me-wins').textContent = Math.max(myWins, mine.wins || 0);
  $('me-plays').textContent = Math.max(myPlays, mine.plays || 0);
  $('me-stats').innerHTML = statRow(mine);
  for (const id of ['f-mine', 'f-row']) $(id).hidden = !SOCIAL;
  $('friends').classList.add('on');
  $('f-msg').textContent = SOCIAL ? '' : 'Friends are in the app or web game, not on a hotspot page.';
  if (SOCIAL) { drawFriends(); FRIENDS.tick(); }
};
$('f-close').onclick = () => $('friends').classList.remove('on');
if (SOCIAL) {
  let told = '';
  $('f-go').onclick = () => {
    $('f-msg').textContent = 'Adding...';
    FRIENDS.add($('f-add').value).then(m => { $('f-msg').textContent = m; $('f-add').value = ''; })
      .catch(() => { $('f-msg').textContent = 'No connection. Try again.'; });
  };
  codeInput($('f-add'), 6, () => $('f-go').click());
  $('f-alert').onclick = () => {
    if (window.Android) return openSettings('alerts');
    // An iPhone only allows notices to a game saved on the home screen.
    if (!window.PushManager) { $('f-msg').textContent = /iPhone|iPad/.test(navigator.userAgent) ? 'Tap Share, Add to Home Screen, then open it and tap the bell.' : 'This browser cannot show notices.'; return; }
    FRIENDS.push().then(ok => { $('f-msg').textContent = ok ? 'Invites will notify you.' : 'Notifications are blocked for this site.'; drawFriends(); })
      .catch(e => { LOG('push ' + e.message); $('f-msg').textContent = 'Could not turn on. Try again.'; });
  };
  // Refreshed each visit: a browser can change its push address.
  if (!window.Android && window.PushManager && window.Notification?.permission === 'granted') setTimeout(() => FRIENDS.push().catch(e => LOG('push ' + e.message)), 5000);
$('f-google').onclick = () => { $('f-msg').textContent = ''; Android.google(); };
window.onGoogle = (idToken, why) => {
  if (!idToken) { $('f-msg').textContent = why; return; }
  $('f-msg').textContent = 'Signing in...';
  FRIENDS.google(idToken).then(moved => {
    if (moved) return location.reload();          // another phone's save: start again with it
    $('f-msg').textContent = 'Signed in. Your progress is saved.';
    drawFriends();
  }).catch(e => { console.warn('google', e.message); $('f-msg').textContent = 'Could not sign in. Try again.'; });
};
  window.onAlerts = drawAlerts;
  // A room can be joined over the internet when we host on the app or the web, or are a guest in it.
  FRIENDS.start({ invited: showInvite, room: () => HOST ? (ONLINE || window.Android ? ROOM : null) : ONLINE && answered && !kicked ? ROOM : null, changed: () => {
    drawFriends();
    // The first code arrives after we have already said hello.
    const c = FRIENDS.state().code;
    if (c && c !== told) { told = c; if (window.Android && Android.saveFriendCode) Android.saveFriendCode(c); if (answered) hello(); }
  } });
}

// ---------- installing the web version as an app (needs https, so not on the hotspot) ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('no offline copy', e));
let installer = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; $('pwa').hidden = false; });
window.addEventListener('appinstalled', () => { $('pwa').hidden = true; });
$('pwa').onclick = () => { if (installer) installer.prompt(); installer = null; $('pwa').hidden = true; };

// ---------- updates between races ----------
// A newer game is picked up in the menu, between races, without closing it. Friends reload and rejoin.
const FILES = ['./', 'index.html', 'game.js', 'arcade.js', 'icons.js', 'selfie.js', 'pool.js', 'beat.js', 'boot.js', 'net.js', 'fx.js', 'physics.js', 'models.js', 'racers.js', 'scenery.js', 'themes.js', 'worlds.js', 'chat.js', 'friends.js', 'track.js', 'qrcode.js', 'three.min.js', 'peerjs.min.js'];
const latestVersion = () => fetch('version.txt?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(Number);
// The app downloads new files itself; a web page only has to load them again.
const APP_FILES = !!(window.Android && Android.install) && location.hostname === '127.0.0.1';
let VERSION = 0, staged = false;
latestVersion().then(v => { VERSION = v || 0; if (HOST && VERSION) sendLobby(); }).catch(() => {});
async function reloadFresh() {
  await Promise.all(FILES.map(f => fetch(f, { cache: 'reload' }).catch(() => {})));
  location.reload();
}
function outdated(v) {                      // a friend's host runs a newer game than this page
  if (APP_FILES) return Android.refresh();
  if (Date.now() - (+sessionStorage.getItem('ff.tried') || 0) < 60000) return;
  sessionStorage.setItem('ff.tried', Date.now());
  reloadFresh();
}
window.onStaged = () => { staged = true; };
function lookForUpdate() {
  if (race) return;
  if (APP_FILES) return Android.refresh();
  if (HOST && ONLINE) latestVersion().then(v => { if (VERSION && v > VERSION) staged = true; }).catch(() => {});
}
setInterval(lookForUpdate, 120000);
setInterval(() => {
  const idle = !race && !(HOST && H.race) && $('menu').classList.contains('on') && !$('settings').classList.contains('on') && !$('outfit').classList.contains('on') && !$('joiner').classList.contains('on') && !$('invite').classList.contains('on') && document.activeElement.tagName !== 'INPUT';
  if (appNew && !asked && idle) { asked = true; $('newver').classList.add('on'); }
  // Invites only reach a closed app with notifications on, and they start off, so ask once.
  else if (idle && SOCIAL && window.Android?.alerts && !Android.alertsOn() && !store.get('askedAlerts', false) && Object.keys(FRIENDS.state().friends).length && !$('newver').classList.contains('on')) $('askal').classList.add('on');
  if (!staged || !idle) return;
  staged = false;
  if (HOST) toAll({ t: 'reload' });
  if (APP_FILES) setTimeout(() => Android.install(), 500);
  else setTimeout(reloadFresh, 500);
}, 3000);

// ---------- menu backdrop ----------
// A slow ride down a slide in your colours, with your floatie, behind the menu.
let demo = null;
function demoTick(dt) {
  const world = myWorld(), theme = placeSlide(world), sky = placeSky(world), want = world.id + looks.ride + skin + store.get('head', null) + cfg.ring;
  if (!demo || demo.want !== want) {
    const s = demo ? demo.s : 40;
    dropDemo();
    const track = makeTrack(7), group = track.mesh(clock, theme, sky, world), car = newCar({ id: 'demo', skin, head: store.get('head', null), ring: cfg.ring, ride: looks.ride, lane: 0 });
    group.add(car.mesh);
    skyDome.set(sky);
    scene.add(group);
    demo = { want, track, group, car, s };
  }
  const { track: T, car } = demo;
  demo.s = (demo.s + dt * 13) % (T.length - 60);
  const F = T.at(demo.s);
  car.mesh.position.copy(T.surface(demo.s, Math.sin(demo.s / 17) * .35, .1));
  basis.makeBasis(F.right, F.up, F.fwd.clone().negate());
  car.mesh.quaternion.setFromRotationMatrix(basis);
  car.mesh.rotateZ(Math.sin(demo.s / 17) * .35);
  car.body.rotation.y = Math.sin(clock.value * .8) * .35;                    // facing you: the camera is downhill
  camera.position.copy(car.mesh.position).addScaledVector(F.fwd, 7.5).addScaledVector(F.up, 3.2).addScaledVector(F.right, 1.2);
  camera.lookAt(tmp.copy(car.mesh.position).addScaledVector(F.up, .4));
  if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
  skyDome.follow(camera.position, clock.value);
}
function dropDemo() {
  if (!demo) return;
  scene.remove(demo.group);
  demo.group.userData.dispose();
  demo = null;
}

// Slower phones trade a little sharpness for smoothness.
let slow = 0;
function keepSmooth(dt) {
  slow = dt > .028 ? slow + dt : Math.max(0, slow - dt);
  if (slow > 3 && sharp > 1.4) { sharp = Math.max(1.4, sharp - .3); renderer.setPixelRatio(sharp); resize(); slow = 0; }
}

// ---------- loop ----------
let prev = performance.now(), badFrame = '', ticked = 0;
// A hidden page draws nothing, but the host still has bots to run and everyone else to keep posted.
setInterval(() => {
  const now = performance.now();
  if (HOST && H.race && now - prev > 500) for (let t = Math.max(prev, ticked, now - 1500); t < now; t += 50) hostTick(Math.min(now, t + 50), .05);
  ticked = now;
}, 250);
function frame() {
  requestAnimationFrame(frame);     // asked for first: one bad frame must not freeze the screen for good
  const now = performance.now(), dt = Math.min(.05, (now - prev) / 1000);
  prev = now;
  clock.value = now / 1000 % 1000;
  try {
    spray.tick(dt);
    if (race && !race.away) { dropDemo(); raceTick(now, dt); }
    if (HOST) hostTick(now, dt);
    if (!race || race.away) demoTick(dt);
  } catch (e) { if (e.message !== badFrame) LOG(`error frame ${badFrame = e.message} ${(e.stack || '').split('\n')[1] || ''}`); }
  renderer.render(scene, camera);
  keepSmooth(dt);
}


// Splash Beat: paddle a river in time with the music. HOP the logs, DUCK the arches.
// The course comes from the seed, so every phone has the same one; only jumps are sent.
'use strict';
(() => {
  const UNIT = 6.5, GAP = 2.4, LANES = 7, AIR = .95;          // metres per beat, lane width, beats per hop
  const SONGS = {
    'Level 1': { beats: 64, bpm: 96, every: [2, 4], arch: .2, root: 262, sky: 0x9fdcff },
    'Level 2': { beats: 96, bpm: 116, every: [2, 3], arch: .35, root: 294, sky: 0xffc9a8 },
    'Level 3': { beats: 128, bpm: 136, every: [1, 3], arch: .45, root: 220, sky: 0x8b6fd6 },
    Endless: { beats: 900, bpm: 100, grow: .3, top: 184, every: [2, 3], arch: .35, root: 247, sky: 0x7fd0e8 },
  };
  function course(seed, level) {
    const song = SONGS[level], rand = rng(seed), blocks = [], times = [0];
    for (let b = 1; b <= song.beats + 8; b++) times.push(times[b - 1] + 60 / Math.min(song.top || 999, song.bpm + (song.grow || 0) * b));
    for (let b = 8; b < song.beats;) {
      blocks.push({ b, arch: rand() < song.arch });
      // Endless and level 3 crowd up as they go; two in a row are always the same kind.
      const [lo, hi] = song.every, gap = lo + (rand() * (hi - lo + 1) | 0);
      b += song.grow && b > 120 && rand() < .25 ? 1 : gap;
    }
    for (let i = 1; i < blocks.length; i++) if (blocks[i].b - blocks[i - 1].b === 1) blocks[i].arch = blocks[i - 1].arch;
    // Eight-beat tune made from a five-note scale, new each race.
    const scale = [0, 2, 4, 7, 9, 12, 14, 16], tune = [...Array(32)].map(() => rand() < .25 ? null : song.root * 2 ** (scale[rand() * scale.length | 0] / 12));
    return { song, blocks, times, tune };
  }
  const beatAt = (C, t) => {
    if (t <= 0) return t * C.song.bpm / 60;
    let lo = 0, hi = C.times.length - 2;
    while (lo < hi) { const mid = lo + hi + 1 >> 1; if (C.times[mid] <= t) lo = mid; else hi = mid - 1; }
    return lo + (t - C.times[lo]) / (C.times[lo + 1] - C.times[lo]);
  };
  // Bots are worked out from the seed too: which blocks each one fluffs.
  const fails = (C, seed, i, skill) => { const rand = rng(seed + 7919 * (i + 1)); return C.blocks.flatMap((k, n) => rand() < (1 - skill) * .3 + (C.song.grow ? k.b / 12000 : 0) ? [n] : []); };
  const hopY = (b, from) => from !== null && b >= from && b - from < AIR ? Math.sin(Math.PI * (b - from) / AIR) * 2.6 : 0;
  const clears = (block, y, duck) => block.arch ? duck : y > .8;

  function river(C, lanes) {
    const g = new THREE.Group(), wide = lanes * GAP + 2;
    const box = (w, h, d, color, x, y, z, parent = g) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    box(wide, .2, 400, 0x2fb7c9, 0, -.2, 150);
    for (const s of [-1, 1]) box(1.4, 1.2, 400, 0xffd23f, s * (wide / 2 + .7), 0, 150);
    const stripes = [...Array(24)].map((_, i) => box(wide, .02, .35, 0x8fe4ee, 0, -.08, i * 5));
    const blocks = C.blocks.map(k => {
      const o = new THREE.Group();
      if (k.arch) {
        box(wide, .9, .9, 0xff3d9a, 0, 2.5, 0, o);
        for (const s of [-1, 1]) box(.7, 3, .9, 0xff3d9a, s * wide / 2, 1.2, 0, o);
      } else {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, wide, 14), new THREE.MeshLambertMaterial({ color: 0x9a5b2e }));
        log.rotation.z = Math.PI / 2;
        log.position.y = .35;
        o.add(log);
      }
      o.visible = false;
      g.add(o);
      return o;
    });
    const finish = box(wide, .05, 1.5, 0xffffff, 0, 0, 0);
    g.userData = { stripes, blocks, finish, dispose() {} };
    return g;
  }

  let played = 0;                                   // next half beat to schedule
  function music(C, t, b) {
    while (played / 2 < b + .6) {
      const n = played++, at = n / 2, i = Math.floor(at);
      if (at < 0 || at >= C.times.length - 2) continue;
      const when = C.times[i] + (at - i) * (C.times[i + 1] - C.times[i]) - t;
      if (when < -.05) continue;
      if (!(n % 2)) SOUND.note(130, when, .12, 'sine', .35, 45);                  // kick
      else SOUND.note(5000, when, .04, 'square', .025);                           // tick
      if (!(n % 4)) SOUND.note(C.song.root / 2 * [1, 1.5, 1.33, 1.5][(n / 4 | 0) % 4], when, .35, 'triangle', .16);
      const f = C.tune[n % 32];
      if (f) SOUND.note(f, when, .16, 'square', .045);
    }
  }

  const duckBtn = () => $('duck');
  function hop(b) {
    const me = race.me;
    me.duck = -9;
    if (me.from === null || b - me.from >= AIR) { me.from = b; me.jumps++; SOUND.play('hop'); }
    else me.queued = b - me.from > AIR - .35;
  }
  function duck(b) {
    const me = race.me;
    me.from = null; me.queued = false; me.duck = b;
    me.jumps++;
  }
  addEventListener('keydown', e => { if (e.key === 'ArrowDown' && race?.game === 'beat' && !e.repeat) race.down = true; });
  $('duck').addEventListener('pointerdown', e => { e.preventDefault(); SOUND.start(); if (race?.game === 'beat') race.down = true; });

  MINI.beat = {
    start(m) {
      const C = course(m.seed, m.level), n = m.ents.length;
      miniStart(m, river(C, Math.min(n, LANES)));
      race.C = C;
      race.level = m.level;
      race.me = { from: null, duck: -9, queued: false, next: 0, hits: 0, hurt: -9, jumps: 0 };
      race.down = false;
      played = 0;
      // Your own floatie in the middle lane, the others alongside.
      const order = m.ents.map(e => e.id).sort((a, b) => (b === myId) - (a === myId));
      race.queue = order.map(id => race.cars.get(id));
      race.queue.forEach((c, i) => { c.lane = i < LANES ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * GAP : null; });
      m.ents.forEach((e, i) => { if (e.id.startsWith('bot')) race.cars.get(e.id).fails = fails(C, m.seed, i, e.skill); });
      if (m.in < 0) while (race.me.next < C.blocks.length && C.blocks[race.me.next].b < beatAt(C, -m.in / 1000)) race.me.next++;
      skyDome.set(SKIES[0]);
      scene.fog.color.set(C.song.sky);
      $('jump').textContent = 'HOP';
      duckBtn().style.display = 'block';
      pop(m.level === 'Endless' ? 'One bump and out!' : m.level, '#ffffff');
    },
    tick(now, dt) {
      const t = miniClock(now), C = race.C, b = beatAt(C, t), me = race.me, car = race.cars.get(myId);
      if (!race.over) music(C, t, b);
      if (race.live && !race.out && !race.done && !race.over) {
        if (race.jump) hop(b);
        if (race.down) duck(b);
        if (me.queued && me.from !== null && b - me.from >= AIR) { me.queued = false; me.from = b; SOUND.play('hop'); }
        const k = C.blocks[me.next];
        if (k && b >= k.b) {
          me.next++;
          if (!clears(k, hopY(b, me.from), b - me.duck < AIR)) {
            me.hits++; me.hurt = b;
            SOUND.play('bump');
            if (car) spray.burst(car.mesh.position, 50, 0xffffff, 9);
            if (race.level === 'Endless') iAmOut(); else pop('Bonk!', '#ff8a8a');
          }
        }
        if (race.level !== 'Endless' && b >= C.song.beats) { race.done = true; toHost({ t: 'done', hits: me.hits }); if (!race) return; pop('Finished!', '#ffe95c'); }
        if (now - race.sent > 80) { race.sent = now; toHost({ t: 'mini', s: [r1(me.from ?? -9), r1(me.duck), r1(me.hurt)] }); }
      }
      race.jump = race.down = false;
      const u = race.group.userData, scroll = b * UNIT;
      u.stripes.forEach((s, i) => { s.position.z = ((i * 5 - scroll) % 120 + 120) % 120 - 15; });
      u.blocks.forEach((o, i) => { const z = (C.blocks[i].b - b) * UNIT; o.visible = z > -8 && z < 110; o.position.z = z; });
      u.finish.position.z = (C.song.beats - b) * UNIT;
      // A big room shows seven at a time: when one drops out, the next takes the lane.
      for (const c of race.queue) {
        if (c.lane === null || !(c.gone || (c.id === myId && race.out))) continue;
        const next = race.queue.find(o => o.lane === null && !o.gone);
        if (next) { next.lane = c.lane; c.lane = null; }
      }
      for (const c of race.cars.values()) {
        let from = null, ducked = -9, hurt = -9;
        if (c.id === myId) ({ from, duck: ducked, hurt } = me);
        else if (c.fails) {
          const i = C.blocks.findIndex(k => k.b > b - .5), k = C.blocks[i];
          if (k && !c.fails.includes(i)) { if (k.arch) { if (k.b - b < .45) ducked = k.b - .45; } else if (k.b - b < AIR / 2) from = k.b - AIR / 2; }
          if (c.fails.includes(i - 1) || c.fails.includes(i)) { const h = C.blocks[c.fails.includes(i) ? i : i - 1]; if (b >= h.b) hurt = h.b; }
        } else if (c.net) [from, ducked, hurt = -9] = c.net;
        const out = c.gone || (c.id === myId && race.out);
        const low = b - ducked < AIR && b - ducked > -.5;
        // News of another player's hop arrives late, part way up: ease to it instead of jumping there.
        c.y = c.id === myId ? hopY(b, from) : (c.y || 0) + (hopY(b, from) - (c.y || 0)) * Math.min(1, dt * 18);
        const y = c.y;
        c.mesh.visible = !out && c.lane !== null;
        c.mesh.position.set(c.lane, y + Math.sin(clock.value * 9 + c.lane) * .05, 0);
        c.mesh.rotation.set(0, Math.PI, 0);
        c.mesh.scale.set(low ? 1.15 : 1, low ? .45 : 1, 1);
        c.body.rotation.z = b - hurt < 1 ? Math.sin((b - hurt) * 25) * .5 : 0;
      }
      $('jump').style.setProperty('--full', '100%');
      $('speed').textContent = race.level === 'Endless' ? `${Math.max(0, Math.floor(b - 8))} beats` : `${me.hits} bumps`;
      const far = Math.max(13, (Math.max(...[...race.cars.values()].map(c => Math.abs(c.lane)), 0) + 1.5) / (.57 * camera.aspect));
      camera.position.set(0, far * .5, -far * .85);
      camera.lookAt(0, 0, far * .35);
      if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
      skyDome.follow(camera.position, clock.value);
    },
    msg(m) {
      for (const id in m.all) { const c = race.cars.get(id); if (c && id !== myId && !c.fails) c.net = m.all[id]; }
    },
    host(R) {
      const C = course(R.seed, R.level);
      R.C = C;
      let i = 0;
      for (const e of R.ents.values()) { if (e.bot) e.fails = fails(C, R.seed, i, e.bot.skill); i++; }
    },
    hostTick(R, now) {
      const b = beatAt(R.C, (now - R.t0) / 1000);
      for (const e of R.ents.values()) {
        if (!e.bot || e.out || e.done) continue;
        if (R.level === 'Endless' && e.fails.length && b >= R.C.blocks[e.fails[0]].b) knockOut(R, e);
        else if (R.level !== 'Endless' && b >= R.C.song.beats) e.done = true;
        if (R !== H.race) return;
      }
    },
  };
})();

// Paddle Splash: one player breaks blocks, two play across the pool, three or more each guard a side.
// Every phone moves its own paddle; the host owns the ball, the blocks and the lives.
'use strict';
(() => {
  const W = 9, L = 14, R = .6, LIVES = 3, COLS = 6, ROWS = 5;
  const lim = (x, a, b) => Math.max(a, Math.min(b, x));
  const HUES = [0xff3d9a, 0xffd23f, 0x5fe08a, 0xff8a3d, 0x9b6bff];

  // Every edge of the court: its direction from the middle, distance, half length and owner.
  function court(ids) {
    const n = ids.length;
    if (n < 3) return [
      { th: 0, a: L, half: W, id: ids[0] }, { th: Math.PI, a: L, half: W, id: ids[1] ?? null },
      { th: Math.PI / 2, a: W, half: L, id: null }, { th: -Math.PI / 2, a: W, half: L, id: null },
    ];
    const a = n <= 4 ? 10 : 14;
    return ids.map((id, i) => ({ th: i / n * Math.PI * 2, a, half: a * Math.tan(Math.PI / n), id }));
  }
  const out = s => [Math.sin(s.th), Math.cos(s.th)], along = s => [Math.cos(s.th), -Math.sin(s.th)];
  const width = s => Math.min(2.3, s.half * .42);
  const centre = (s, u) => u * (s.half - width(s));
  const brick = k => ({ x: (k % COLS - (COLS - 1) / 2) * 2.8, z: -L + 4 + (k / COLS | 0) * 1.7, hx: 1.25, hz: .65 });

  function serve(P, b) {
    const live = P.lines.filter(s => s.id != null && P.lives[s.id] > 0);
    const s = live[Math.random() * live.length | 0] || P.lines[0];
    const th = (P.solo ? 0 : s.th) + (Math.random() - .5) * .8, v = P.speed;
    Object.assign(b, { x: 0, z: P.solo ? 3 : 0, vx: Math.sin(th) * v, vz: Math.cos(th) * v, wait: 1.2 });
  }
  function move(P, b, dt) {
    b.x += b.vx * dt; b.z += b.vz * dt;
    for (const s of P.lines) {
      const [ox, oz] = out(s), [tx, tz] = along(s);
      const toward = b.vx * ox + b.vz * oz, gap = s.a - (b.x * ox + b.z * oz);
      if (toward <= 0) continue;
      const guarded = s.id != null && P.lives[s.id] > 0;
      const at = b.x * tx + b.z * tz;
      if (guarded) {
        const off = at - centre(s, P.pos[s.id] || 0), w = width(s);
        if (gap < R + 1 && gap > .2 && Math.abs(off) < w + R) {
          const v = Math.min(P.speed * 1.9, Math.hypot(b.vx, b.vz) * 1.04), lean = lim(off / w, -1, 1) * .9;
          b.vx = (-ox * Math.cos(lean) + tx * Math.sin(lean)) * v;
          b.vz = (-oz * Math.cos(lean) + tz * Math.sin(lean)) * v;
          P.pings++;
        } else if (gap < -R) {
          P.lives[s.id]--;
          P.lost = s.id;
          serve(P, b);
          return;
        }
      } else if (gap < R) {
        b.vx -= 2 * toward * ox; b.vz -= 2 * toward * oz;
        b.x -= (R - gap) * ox; b.z -= (R - gap) * oz;
      }
    }
    if (!P.solo) return;
    for (let k = 0; k < P.bricks.length; k++) {
      if (!P.bricks[k]) continue;
      const q = brick(k), dx = b.x - q.x, dz = b.z - q.z, ix = q.hx + R - Math.abs(dx), iz = q.hz + R - Math.abs(dz);
      if (ix <= 0 || iz <= 0) continue;
      if (ix < iz) b.vx = Math.abs(b.vx) * Math.sign(dx); else b.vz = Math.abs(b.vz) * Math.sign(dz);
      P.bricks[k] = 0;
      P.broken++;
      P.pings++;
      if (!P.bricks.some(Boolean)) { P.bricks.fill(1); P.speed *= 1.15; serve(P, b); }     // a fresh, faster wall
      return;
    }
  }

  function arena(lines, solo) {
    const g = new THREE.Group();
    const flat = (geo, color, y) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      g.add(m);
      return m;
    };
    flat(new THREE.CircleGeometry(400, 32), 0x1f86b8, -2);
    const shape = new THREE.Shape();
    if (lines.length === 4 && lines[2].id == null) {
      shape.moveTo(-W, -L); shape.lineTo(W, -L); shape.lineTo(W, L); shape.lineTo(-W, L);
    } else lines.forEach((s, i) => {
      const r = s.a / Math.cos(Math.PI / lines.length), th = s.th - Math.PI / lines.length;
      shape[i ? 'lineTo' : 'moveTo'](Math.sin(th) * r, -Math.cos(th) * r);
    });
    flat(new THREE.ShapeGeometry(shape), 0x39c6e8, 0);
    const walls = lines.map(s => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.half * 2, .6, .5), new THREE.MeshLambertMaterial({ color: 0xffffff }));
      const [ox, oz] = out(s);
      m.position.set(ox * (s.a + .25), .3, oz * (s.a + .25));
      m.rotation.y = s.th;
      g.add(m);
      return m;
    });
    const bricks = solo ? Array.from({ length: COLS * ROWS }, (_, k) => {
      const q = brick(k), m = new THREE.Mesh(new THREE.BoxGeometry(q.hx * 2, 1, q.hz * 2), new THREE.MeshLambertMaterial({ color: HUES[k / COLS | 0] }));
      m.position.set(q.x, .5, q.z);
      g.add(m);
      return m;
    }) : [];
    g.userData = { walls, bricks, dispose() {} };
    return g;
  }
  const beachBall = () => {
    const g = new THREE.SphereGeometry(R, 18, 12), c = [], p = g.attributes.position, cols = [0xff4d4d, 0xffffff, 0x3f8cff, 0xffffff, 0xffd23f, 0xffffff].map(h => new THREE.Color(h));
    for (let i = 0; i < p.count; i++) { const k = cols[Math.floor((Math.atan2(p.getZ(i), p.getX(i)) + Math.PI) / (Math.PI / 3)) % 6]; c.push(k.r, k.g, k.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  };

  let drag = null, want = 0;
  addEventListener('pointerdown', e => { if (race?.game === 'paddle' && !e.target.closest('button, .screen')) drag = { id: e.pointerId, x: e.clientX }; });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    want = lim(want + (e.clientX - drag.x) / (innerWidth * .32), -1, 1);
    drag.x = e.clientX;
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (drag && e.pointerId === drag.id) drag = null; });
  const arrows = new Set();
  addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) arrows.add(e.key); });
  addEventListener('keyup', e => arrows.delete(e.key));

  MINI.paddle = {
    start(m) {
      drag = null; want = 0;
      const lines = court(m.ents.map(e => e.id)), solo = m.ents.length === 1;
      miniStart(m, arena(lines, solo));
      race.lines = lines;
      race.solo = solo;
      race.mine = lines.find(s => s.id === myId);
      race.group.rotation.y = -(race.mine?.th || 0);            // your own side is always at the bottom
      race.balls = [];
      race.lives = {};
      for (const e of m.ents) {
        const s = lines.find(l => l.id === e.id), car = race.cars.get(e.id);
        car.bar = new THREE.Mesh(new THREE.BoxGeometry(width(s) * 2, .7, .6), new THREE.MeshLambertMaterial({ color: e.team != null ? TEAM_RING[e.team] : e.ring || RACERS.colours[lines.indexOf(s) % RACERS.colours.length] }));
        car.bar.rotation.y = s.th;
        race.group.add(car.bar);
        car.mesh.scale.setScalar(.9);
        car.u = 0;
      }
      skyDome.set(placeSky(myWorld()));
      $('jump').style.display = 'none';
      pop('Paddle Splash', '#ffffff');
    },
    tick(now, dt) {
      miniClock(now);
      const me = race.cars.get(myId);
      want = lim(want + ((arrows.has('ArrowRight') | 0) - (arrows.has('ArrowLeft') | 0)) * dt * 2.5, -1, 1);
      if (me && !race.out && !race.over) {
        me.u = want;
        if (now - race.sent > 50) { race.sent = now; toHost({ t: 'mini', s: [r1(want)] }); }
      }
      for (const [id, c] of race.cars) {
        const s = race.lines.find(l => l.id === id), dead = c.gone;
        if (c !== me && c.net) c.u += (c.net[0] - c.u) * Math.min(1, dt * 14);
        c.bar.visible = c.mesh.visible = !dead;
        const [ox, oz] = out(s), [tx, tz] = along(s), at = centre(s, c.u);
        c.bar.position.set(ox * (s.a - .7) + tx * at, .4, oz * (s.a - .7) + tz * at);
        c.mesh.position.set(ox * (s.a + 1.5) + tx * at, .1 + Math.sin(clock.value * 5 + at) * .08, oz * (s.a + 1.5) + tz * at);
        c.mesh.rotation.set(0, s.th, 0);
        race.group.userData.walls[race.lines.indexOf(s)].visible = dead;
        if (c === me && dead && !race.out) { race.out = true; pop('Out!', '#ff8a8a'); SOUND.play('splash'); }
      }
      race.balls.forEach(b => {
        b.x += b.vx * dt * (b.wait ? 0 : 1); b.z += b.vz * dt * (b.wait ? 0 : 1);
        b.mesh.position.set(b.x, R, b.z);
        b.mesh.rotation.x += dt * b.vz; b.mesh.rotation.z -= dt * b.vx;
      });
      const hearts = n => '♥'.repeat(Math.max(0, n));
      $('speed').textContent = race.live && me ? `${hearts(race.lives[myId] ?? LIVES)}${race.solo ? `  ${race.broken || 0}` : ''}` : '';
      // Straight down on the whole court.
      const n = race.lines.length, flat = n === 4 && race.lines[2].id == null;
      const wide = flat ? W + 2.4 : race.lines[0].a / Math.cos(Math.PI / n) + 1, tall = flat ? L + 4 : wide + 2;
      const t = Math.tan(55 / 2 * Math.PI / 180);
      const far = Math.max(wide / (t * camera.aspect), tall / t);
      camera.position.set(0, far * .95, far * .3);
      camera.lookAt(0, 0, 0);
      if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
      skyDome.follow(camera.position, clock.value);
    },
    msg(m) {
      for (const id in m.all) { const c = race.cars.get(id); if (c && id !== myId) c.net = m.all[id]; }
      const x = m.x;
      if (!x) return;
      race.lives = x.lives;
      race.broken = x.broken;
      if (x.pings !== race.pings) { if (race.pings !== undefined) SOUND.play('bump'); race.pings = x.pings; }
      x.balls.forEach(([bx, bz, vx, vz, wait], i) => {
        let b = race.balls[i];
        if (!b) { b = race.balls[i] = { mesh: beachBall() }; race.group.add(b.mesh); }
        Object.assign(b, { x: bx, z: bz, vx, vz, wait });
      });
      race.group.userData.bricks.forEach((mesh, k) => { mesh.visible = x.b[k] === '1'; });
    },
    host(R2) {
      const ids = [...R2.ents.keys()];
      const P = R2.paddle = { lines: court(ids), solo: ids.length === 1, lives: {}, pos: {}, speed: ids.length > 2 ? 10 : 12, broken: 0, pings: 0, balls: [], bricks: Array(COLS * ROWS).fill(1) };
      for (const e of R2.ents.values()) { P.lives[e.id] = LIVES; e.state = [0]; }
      for (let i = 0; i < (ids.length > 4 ? 2 : 1); i++) { const b = {}; serve(P, b); b.wait += i * 2; P.balls.push(b); }
    },
    hostTick(R2, now, dt) {
      const P = R2.paddle, t = (now - R2.t0) / 1000;
      for (const e of R2.ents.values()) {
        const s = P.lines.find(l => l.id === e.id);
        if (e.bot && !e.out) {
          // Chase the ball that is coming our way, no faster than this bot can.
          const [ox, oz] = out(s), [tx, tz] = along(s);
          const b = P.balls.filter(q => q.vx * ox + q.vz * oz > 0).sort((p, q) => (q.x * ox + q.z * oz) - (p.x * ox + p.z * oz))[0];
          const to = b ? lim((b.x * tx + b.z * tz) / (s.half - width(s)), -1, 1) : 0;
          const step = dt * 1.1 * e.bot.skill * e.bot.skill;
          e.state = [e.state[0] + lim(to - e.state[0], -step, step)];
        }
        P.pos[e.id] = e.state?.[0] || 0;
      }
      if (t > 0) for (const b of P.balls) {
        if (b.wait > 0) { b.wait = Math.max(0, b.wait - dt); continue; }
        const steps = Math.ceil(dt * 40);
        for (let i = 0; i < steps && !b.wait; i++) move(P, b, dt / steps);
      }
      if (P.solo) for (const e of R2.ents.values()) e.score = `${P.broken} block${P.broken === 1 ? '' : 's'}`;
      R2.extra = { lives: P.lives, broken: P.broken, pings: P.pings, b: P.bricks.join(''), balls: P.balls.map(b => [r1(b.x), r1(b.z), r1(b.vx), r1(b.vz), b.wait > 0 ? 1 : 0]) };
      for (const e of [...R2.ents.values()]) {
        if (!e.out && P.lives[e.id] <= 0) knockOut(R2, e);
        if (R2 !== H.race) return;
      }
    },
  };
})();

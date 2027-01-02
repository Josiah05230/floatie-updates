// Sinking Tiles: every tile you touch sinks a moment later. Last one dry wins.
// Each phone walks its own floatie and knows when it fell; the host sinks the tiles.
'use strict';
(() => {
  const S = 2, SPEED = 3.6, SINK = .9, GRACE = 2.5;
  const size = n => n > 8 ? 15 : n > 4 ? 13 : 11;
  const spot = (i, n, N) => { const a = i / n * Math.PI * 2, r = (N - 1) * .36; return { x: Math.round((N - 1) / 2 + Math.sin(a) * r), z: Math.round((N - 1) / 2 + Math.cos(a) * r), h: a + Math.PI }; };
  function walk(o, way, dt) {
    if (!way) return;
    o.x += way[0] * SPEED * dt; o.z += way[1] * SPEED * dt;
    o.h = KIT.face(way[0], way[1]);
  }

  function arena(N) {
    const g = KIT.group();
    KIT.sea(g, -3);
    const [a, b, cracking] = [0x8be9f5, 0x5fd0ea, 0xffb03a].map(c => KIT.prop('tile', c));
    const tiles = Array.from({ length: N * N }, (_, k) => { const m = ((k % N + (k / N | 0)) % 2 ? a : b).clone(); m.scale.set(S, 2, S); m.position.set((k % N - (N - 1) / 2) * S, -.08, ((k / N | 0) - (N - 1) / 2) * S); g.add(m); return m; });
    const own = tiles.map(m => m.geometry);
    Object.assign(g.userData, { tiles, own, cracking });
    return g;
  }

  MINI.tiles = {
    start(m) {
      const N = size(m.ents.length);
      miniStart(m, arena(N));
      race.N = N;
      race.state = '1'.repeat(N * N);
      m.ents.forEach((e, i) => { const car = race.cars.get(e.id); car.o = spot(i, m.ents.length, N); car.mesh.scale.setScalar(.8); });
      if (m.at) Object.assign(race.cars.get(myId).o, { x: m.at[0], z: m.at[1] });
      const mark = race.mark = new THREE.Mesh(new THREE.RingGeometry(1, 1.25, 32), KIT.plain(0xff3d9a));
      mark.rotation.x = -Math.PI / 2;
      race.group.add(mark);
      skyDome.set(placeSky(myWorld()));
      $('jump').style.display = 'none';
      pop('Sinking Tiles', '#ffffff');
    },
    tick(now, dt) {
      const t = miniClock(now), me = race.cars.get(myId), N = race.N, u = race.group.userData;
      const where = v => (v - (N - 1) / 2) * S;
      const under = o => { const i = Math.round(o.x), j = Math.round(o.z); return i < 0 || j < 0 || i >= N || j >= N ? '0' : race.state[j * N + i]; };
      if (me && race.live && !race.out && !race.over) {
        walk(me.o, KIT.stick(), dt);
        if (under(me.o) === '0') iAmOut();
        if (now - race.sent > 66) { race.sent = now; toHost({ t: 'mini', s: [r1(me.o.x), r1(me.o.z), r1(me.o.h)] }); }
      }
      for (const [id, c] of race.cars) {
        const o = c.o, n = c.net;
        if (c !== me && n) { const k = Math.min(1, dt * 12); o.x += (n[0] - o.x) * k; o.z += (n[1] - o.z) * k; o.h = n[2]; }
        c.fall = KIT.dropped(id) ? (c.fall || 0) + dt : 0;
        c.mesh.visible = c.fall < .8;
        KIT.stand(c, where(o.x), .05 - c.fall * 5, where(o.z), o.h);
      }
      u.tiles.forEach((m, k) => {
        const s = race.state[k];
        m.geometry = s === '2' ? u.cracking.geometry : u.own[k];
        const y = s === '0' ? -4 : -.35 + (s === '2' ? Math.sin(clock.value * 30 + k) * .06 : 0);
        m.position.y += (y - m.position.y) * Math.min(1, dt * 10);
        m.visible = m.position.y > -3.5;
      });
      race.mark.visible = !!me && !race.out;
      if (me) race.mark.position.set(where(me.o.x), .06, where(me.o.z));
      $('speed').textContent = race.live ? `${KIT.left()} left · ${Math.floor(Math.max(0, t))}s` : '';
      KIT.over(N * S / 2 * 1.14, N * S / 2 + 4);
    },
    msg(m) {
      for (const id in m.all) { const c = race.cars.get(id); if (c && id !== myId) c.net = m.all[id]; }
      if (m.x) race.state = m.x.g;
    },
    host(R) {
      const N = size(R.ents.size), P = R.tiles = { N, grid: Array(N * N).fill('1'), timer: new Map() };
      let i = 0;
      for (const e of R.ents.values()) { e.o = spot(i++, R.ents.size, N); e.state = [e.o.x, e.o.z, r1(e.o.h)]; }
    },
    hostTick(R, now, dt) {
      const P = R.tiles, N = P.N, t = (now - R.t0) / 1000, all = [...R.ents.values()];
      const at = (i, j) => i < 0 || j < 0 || i >= N || j >= N ? '0' : P.grid[j * N + i];
      const sink = (i, j) => { if (at(i, j) === '1') { P.grid[j * N + i] = '2'; P.timer.set(j * N + i, SINK); } };
      for (const [k, left] of P.timer) {
        if (left - dt > 0) P.timer.set(k, left - dt); else { P.timer.delete(k); P.grid[k] = '0'; }
      }
      // After a while the sea starts taking tiles on its own.
      if (t > 25 && Math.random() < dt * (t - 25) / 6) sink(Math.random() * N | 0, Math.random() * N | 0);
      for (const e of all) {
        if (e.out || t < 0 || !e.state) continue;
        if (e.bot) {
          const o = e.o;
          if (!e.bot.goal || Math.hypot(e.bot.goal[0] - o.x, e.bot.goal[1] - o.z) < .15) {
            // Step to the neighbour with the most dry floor around it.
            const i = Math.round(o.x), j = Math.round(o.z);
            let best = -1;
            for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              if (at(i + dx, j + dz) === '0') continue;
              let room = at(i + dx, j + dz) === '1' ? 6 : 0;
              for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (at(i + dx + a, j + dz + b) === '1') room += .3;
              room += Math.random() * (7 - 6 * e.bot.skill);
              if (room > best) { best = room; e.bot.goal = [i + dx, j + dz]; }
            }
          }
          if (e.bot.goal) {
            const dx = e.bot.goal[0] - o.x, dz = e.bot.goal[1] - o.z;
            walk(o, Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)], dt * (.55 + .35 * e.bot.skill));
          }
          e.state = [r1(o.x), r1(o.z), r1(o.h)];
        }
        if (t > GRACE) sink(Math.round(e.state[0]), Math.round(e.state[1]));
        if (e.bot && at(Math.round(e.state[0]), Math.round(e.state[1])) === '0') knockOut(R, e);
        if (R !== H.race) return;
      }
      for (const e of all) if (!e.out) e.score = `${Math.floor(Math.max(0, t))} s`; else e.score ||= `${Math.floor(e.time)} s`;
      R.extra = { g: P.grid.join('') };
    },
  };
  KIT.touch.tiles = {};
})();

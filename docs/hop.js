// Lily Hop: tap to hop forward, swipe to hop sideways or back. Mind the boats, ride the logs, first across wins.
// The lanes come from the seed and the clock, so every phone sees the same traffic; each moves its own floatie.
'use strict';
(() => {
  const S = 2, ROWS = 30, HALF = 5, SPAN = 26, HOP = .16;
  function lanes(seed) {
    let n = seed >>> 0 || 1;
    const rnd = () => ((n = Math.imul(n ^ n >>> 15, 2246822519) + 374761393 >>> 0) / 4294967296);
    return Array.from({ length: ROWS + 1 }, (_, row) => {
      if (row === 0 || row === ROWS || row % 7 === 0) return { kind: 'bank', items: [] };
      const kind = rnd() < .55 ? 'boat' : 'log', dir = rnd() < .5 ? -1 : 1;
      const speed = dir * (kind === 'boat' ? 2 + rnd() * 2.4 + row * .04 : 1.1 + rnd() * 1.3);
      const count = kind === 'boat' ? 2 + (rnd() * 1.6 | 0) : 4, len = kind === 'boat' ? 2.2 : 2.6 + rnd() * 1.4, off = rnd() * SPAN;
      return { kind, speed, len, items: Array.from({ length: count }, (_, i) => off + i * SPAN / count) };
    });
  }
  // Where a lane's boats or logs are now, in cells from the middle.
  const xs = (lane, t) => lane.items.map(p => (((p + lane.speed * t) % SPAN) + SPAN) % SPAN - SPAN / 2);
  const under = (lane, x, t, pad) => xs(lane, t).some(c => Math.abs(c - x) < lane.len / 2 + pad);

  function arena(all) {
    const g = KIT.group();
    KIT.sea(g);
    const strip = new THREE.BoxGeometry(SPAN * S, .6, S), grass = KIT.lit(0x6ed06a), water = KIT.lit(0xc4f5e4), shallow = KIT.lit(0xb2ecdb), deep = KIT.lit(0x123f86), sand = KIT.lit(0xffe1a0);
    const foam = new THREE.BoxGeometry(SPAN * S, .06, .14), white = KIT.plain(0xdff3ff), pebble = new THREE.CylinderGeometry(.22, .26, .08, 10), stone = KIT.lit(0xe6d3a3);
    const hull = [0xff3d9a, 0xffd23f, 0x58c7f5, 0xff8a3d];
    const movers = all.map((lane, row) => {
      KIT.add(g, strip, lane.kind === 'bank' ? row === ROWS ? sand : grass : lane.kind === 'log' ? deep : row % 2 ? water : shallow, 0, -.45, -row * S);
      // Pale shallows with pebbles can be waded (mind the boats); dark water with foam edges drowns you: ride a log.
      if (lane.kind === 'log') for (const edge of [-.43, .43]) KIT.add(g, foam, white, 0, -.13, -(row + edge) * S);
      if (lane.kind === 'boat') for (let x = -HALF - 2; x <= HALF + 2; x++) KIT.add(g, pebble, stone, (x + (row % 3 - 1) * .25) * S, -.14, -(row + (x % 2) * .18) * S);
      return lane.items.map((_, i) => {
        if (lane.kind === 'log') {
          const m = KIT.prop('log', 0xffffff, lane.len * S, 1.4, 1.4);
          m.position.set(0, -.35, -row * S);
          g.add(m);
          return m;
        }
        const boat = new THREE.Group();
        const hullMesh = KIT.prop('boat', hull[(row + i) % hull.length], lane.len * S / 2.05, S * .75, S * .8);
        if (lane.speed < 0) hullMesh.rotation.y = Math.PI;
        boat.add(hullMesh);
        boat.position.z = -row * S;
        g.add(boat);
        return boat;
      });
    });
    g.userData.movers = movers;
    return g;
  }

  function hop(dx, drow) {
    const me = race.cars.get(myId);
    if (!me || !race.live || race.over || race.done || me.o.wait > 0 || me.o.hop > 0) return;
    const o = me.o, row = Math.max(0, Math.min(ROWS, o.row + drow));
    o.from = { x: o.x, row: o.row };
    o.x = Math.max(-HALF, Math.min(HALF, (race.lanes[row].kind === 'log' ? o.x : Math.round(o.x)) + dx));
    o.row = row;
    o.hop = HOP;
    o.h = KIT.face(dx, -drow);
    SOUND.play('count');
  }
  KIT.touch.hop = {
    up(p) {
      if (Math.hypot(p.dx, p.dy) < 24) hop(0, 1);
      else if (Math.abs(p.dx) > Math.abs(p.dy)) hop(Math.sign(p.dx), 0);
      else hop(0, p.dy < 0 ? 1 : -1);
    },
    key(k) { if (k === 'ArrowUp') hop(0, 1); else if (k === 'ArrowDown') hop(0, -1); else if (k === 'ArrowLeft') hop(-1, 0); else if (k === 'ArrowRight') hop(1, 0); },
  };

  MINI.hop = {
    start(m) {
      const all = lanes(m.seed);
      miniStart(m, arena(all));
      race.lanes = all;
      const n = m.ents.length;
      m.ents.forEach((e, i) => {
        const car = race.cars.get(e.id), x = Math.round(n > 1 ? (i / (n - 1) - .5) * Math.min(2 * HALF, n * 2) : 0);
        car.o = { x, row: 0, h: Math.PI, hop: 0, wait: 0, safe: 0, from: { x, row: 0 } };
        car.mesh.scale.setScalar(.9);
      });
      const mark = race.mark = new THREE.Mesh(new THREE.RingGeometry(1, 1.25, 32), KIT.plain(0xffffff));
      mark.rotation.x = -Math.PI / 2;
      race.group.add(mark);
      skyDome.set(placeSky(myWorld()));
      $('jump').style.display = 'none';
      pop('Pale water: wade. Dark water: ride a log!', '#ffffff');
    },
    tick(now, dt) {
      const t = miniClock(now), me = race.cars.get(myId), time = Math.max(0, t);
      race.lanes.forEach((lane, row) => xs(lane, time).forEach((x, i) => { race.group.userData.movers[row][i].position.x = x * S; }));
      if (me && !race.over) {
        const o = me.o, lane = race.lanes[o.row];
        o.hop = Math.max(0, o.hop - dt);
        if (o.wait > 0) o.wait -= dt;
        else if (race.live && !o.hop && !race.done) {
          // Logs carry you; open water and boats send you back to the last bank.
          let wet = false;
          if (lane.kind === 'log') { o.x += lane.speed * dt; wet = !under(lane, o.x, time, .25) || Math.abs(o.x) > HALF + 1; }
          else if (lane.kind === 'boat') wet = under(lane, o.x, time, .35);
          else o.safe = Math.max(o.safe, o.row);
          if (wet) {
            spray.burst(me.mesh.position, 40, 0xe8fbff, 9);
            SOUND.play('splash');
            pop(lane.kind === 'log' ? 'Deep water! Stay on the logs' : 'Bonk! A boat got you', '#bfefff');
            Object.assign(o, { x: Math.max(-HALF, Math.min(HALF, Math.round(o.x))), row: o.safe, wait: .9 });
            o.from = { x: o.x, row: o.row };
          }
          if (o.row === ROWS) { race.done = true; pop('You made it!', '#ffd23f'); }
        }
        if (now - race.sent > 66) { race.sent = now; toHost({ t: 'mini', s: [o.row, r1(o.x), r1(o.h)] }); }
      }
      for (const [id, c] of race.cars) {
        const o = c.o, n = c.net;
        if (c !== me && n) { const k = Math.min(1, dt * 14); o.row += (n[0] - o.row) * k; o.x += (n[1] - o.x) * k; o.h = n[2]; }
        const part = c === me && o.hop ? o.hop / HOP : 0;
        c.mesh.visible = !c.gone && !(c === me && o.wait > 0 && Math.sin(clock.value * 25) > 0);
        KIT.stand(c, (o.x + (o.from.x - o.x) * part) * S, Math.sin(part * Math.PI) * 1.2, -(o.row + (o.from.row - o.row) * part) * S, o.h);
      }
      const o = me?.o || { x: 0, row: 0 };
      race.view = race.view === undefined ? o.row : race.view + (o.row - race.view) * Math.min(1, dt * 5);
      if (me) race.mark.position.set(me.mesh.position.x, .06, me.mesh.position.z);
      $('speed').textContent = race.live ? `${Math.round(o.row)} / ${ROWS}` : '';
      // Close enough to see who's who: follow your own floatie across the river.
      KIT.over(8, 12, Math.max(-HALF + 2.5, Math.min(HALF - 2.5, o.x)) * S, -(race.view + 3) * S, .6);
    },
    msg(m) {
      for (const id in m.all) { const c = race.cars.get(id); if (c && id !== myId) c.net = m.all[id]; }
    },
    host(R) { for (const e of R.ents.values()) { e.state = [0, 0, 0]; if (e.bot) e.o = { row: 0, safe: 0, x: 0, wait: Math.random() }; } },
    hostTick(R, now) {
      const t = (now - R.t0) / 1000;
      if (t < 0) return;
      for (const e of R.ents.values()) {
        if (e.done) continue;
        if (e.bot && (e.o.wait -= .016) <= 0) {
          // Bots skip the traffic: a hop at their own pace, with the odd splash.
          e.o.wait = .35 + Math.random() * (1.5 - e.bot.skill);
          if (Math.random() < .07 * (1.4 - e.bot.skill)) { e.o.row = e.o.safe; e.o.wait += 1; }
          else if (++e.o.row % 7 === 0) e.o.safe = e.o.row;
          e.o.x = Math.max(-HALF, Math.min(HALF, e.o.x + (Math.random() * 3 | 0) - 1));
          e.state = [Math.min(ROWS, e.o.row), e.o.x, Math.PI];
        }
        const row = Math.round(e.state?.[0] || 0);
        e.score = `${row} / ${ROWS}`;
        if (row >= ROWS) {
          e.done = true;
          e.time = t;
          e.score = `${t.toFixed(1)} s`;
          R.order.push(e.id);
          standing(R);
          if (R !== H.race) return;
        }
      }
    },
  };
})();

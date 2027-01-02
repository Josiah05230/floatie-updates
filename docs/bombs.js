// Splash Bombs: drop water balloons among the crates and soak everyone else.
// Each phone walks its own floatie; the host owns the crates, balloons and splashes.
'use strict';
(() => {
  const S = 2, SPEED = 4.2, FUSE = 2.2, WET = .45;
  const size = n => n > 8 ? [15, 19] : [11, 15];
  const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // Starting cells, as far from each other as the board allows.
  function spots(W, H, n) {
    const free = [];
    for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) free.push([i, j]);
    const out = [[0, 0]];
    while (out.length < n) {
      let best, far = -1;
      for (const c of free) {
        const d = Math.min(...out.map(o => Math.hypot(o[0] - c[0], o[1] - c[1])));
        if (d > far) { far = d; best = c; }
      }
      out.push(best);
    }
    return out;
  }
  // Walk, stopped by anything solid, and slide into line with the lane.
  function walk(o, way, dt, solid) {
    if (!way) return;
    const [wx, wz] = way, k = wx ? 0 : 1, other = 1 - k;
    const at = [o.x, o.z], dir = wx || wz, lane = Math.round(at[other]), off = lane - at[other];
    let step = SPEED * dt;
    if (Math.abs(off) > .02) {
      const side = Math.min(step, Math.abs(off));
      at[other] += Math.sign(off) * side;
      step -= side;
    }
    if (Math.abs(lane - at[other]) < .3 && step > 0) {
      const next = at[k] + dir * step, cell = Math.round(at[k]), edge = Math.round(next + dir * .45);
      const c = k ? [lane, edge] : [edge, lane];
      at[k] = edge !== cell && solid(c[0], c[1]) ? cell : next;
    }
    [o.x, o.z] = at;
    o.h = KIT.face(wx, wz);
  }
  const cells = (P, i, j, range) => {                // what a balloon here would soak
    const out = [[i, j]];
    for (const [dx, dz] of WAYS) for (let d = 1; d <= range; d++) {
      const x = i + dx * d, z = j + dz * d, c = P.at(x, z);
      if (c === '#') break;
      out.push([x, z]);
      if (c === 'c') break;
    }
    return out;
  };

  function arena(W, H) {
    const g = KIT.group();
    KIT.sea(g);
    KIT.add(g, new THREE.BoxGeometry(W * S, 1, H * S), KIT.lit(0x7fdcef), 0, -.55);
    // Each piece is a Blender prop sat in a holder, centred where the game puts it.
    const piece = (name, colour, size, y = 0) => () => { const holder = new THREE.Group(), m = KIT.prop(name, colour, size); m.position.y = y; holder.add(m); g.add(holder); return holder; };
    const make = { c: piece('crate', 0xffffff, S * .86, -S * .4), '#': piece('post', 0xff3d9a, S * .42, -S * .4), b: piece('ball', 0xffffff, S * .38), r: piece('gift', 0xffd23f, S * .55), n: piece('gift', 0x5fe08a, S * .55) };
    const puddle = new THREE.BoxGeometry(S * .9, .3, S * .9);
    const mats = { w: KIT.plain(0xffffff, .75) };
    const where = (i, j) => [(i - (W - 1) / 2) * S, (j - (H - 1) / 2) * S];
    const pool = {};
    const show = (kind, i, j, y) => {
      const list = pool[kind] || (pool[kind] = { used: 0, all: [] });
      let m = list.all[list.used];
      if (!m) m = list.all[list.used] = kind === 'w' ? KIT.add(g, puddle, mats.w) : make[kind]();
      list.used++;
      const [x, z] = where(i, j);
      m.visible = true;
      m.position.set(x, y, z);
      return m;
    };
    const clear = () => { for (const k in pool) { for (const m of pool[k].all) m.visible = false; pool[k].used = 0; } };
    return Object.assign(g.userData, { g, where, show, clear }), g;
  }

  MINI.bombs = {
    start(m) {
      const [W, H] = size(m.ents.length), g = arena(W, H);
      miniStart(m, g);
      race.W = W; race.H = H;
      race.grid = '';
      race.balloons = []; race.wet = []; race.gear = {};
      race.drops = 0;
      const at = spots(W, H, m.ents.length);
      m.ents.forEach((e, i) => {
        const car = race.cars.get(e.id);
        car.o = { x: at[i][0], z: at[i][1], h: 0 };
        car.mesh.scale.setScalar(.8);
      });
      if (m.at) Object.assign(race.cars.get(myId).o, { x: m.at[0], z: m.at[1] });
      const mark = race.mark = new THREE.Mesh(new THREE.RingGeometry(1, 1.25, 32), KIT.plain(0xffffff));
      mark.rotation.x = -Math.PI / 2;
      g.add(mark);
      skyDome.set(placeSky(myWorld()));
      $('jump').textContent = 'DROP';
      $('jump').style.setProperty('--full', '100%');
      pop('Splash Bombs', '#ffffff');
    },
    tick(now, dt) {
      miniClock(now);
      const me = race.cars.get(myId), u = race.g || race.group.userData, W = race.W;
      const solid = (i, j) => i < 0 || j < 0 || i >= W || j >= race.H || '#c'.includes(race.grid[j * W + i] || '#')
        || race.balloons.some(b => b[0] === i && b[1] === j);
      if (me && race.live && !race.out && !race.over) {
        walk(me.o, KIT.stick(), dt, solid);
        const dropped = race.jump;
        if (dropped) race.drops++;
        if (dropped || now - race.sent > 66) { race.sent = now; toHost({ t: 'mini', s: [r1(me.o.x), r1(me.o.z), r1(me.o.h), race.drops] }); }
      }
      race.jump = false;
      for (const [id, c] of race.cars) {
        const o = c.o, n = c.net;
        if (c !== me && n) { const k = Math.min(1, dt * 12); o.x += (n[0] - o.x) * k; o.z += (n[1] - o.z) * k; o.h = n[2]; }
        const [x, z] = u.where(o.x, o.z);
        c.mesh.visible = !KIT.dropped(id);
        KIT.stand(c, x, .05 + Math.sin(clock.value * 5 + x) * .05, z, o.h);
      }
      u.clear();
      for (let k = 0; k < race.grid.length; k++) {
        const ch = race.grid[k], i = k % W, j = k / W | 0;
        if (ch === '.') continue;
        const mesh = u.show(ch, i, j, ch === 'r' || ch === 'n' ? .9 : .75);
        if (ch === 'r' || ch === 'n') mesh.rotation.y = clock.value * 3;
      }
      for (const [i, j] of race.balloons) u.show('b', i, j, .75).scale.setScalar(1 + Math.sin(clock.value * 9) * .1);
      for (const [i, j] of race.wet) u.show('w', i, j, .25);
      race.mark.visible = !!me && !race.out;
      if (me) { const [x, z] = u.where(me.o.x, me.o.z); race.mark.position.set(x, .06, z); }
      const gear = race.gear[myId];
      $('speed').textContent = race.live ? `${gear ? `💧 ${gear[0]}  ✚ ${gear[1]}  ·  ` : ''}${KIT.left()} left` : '';
      KIT.over(W * S / 2 * 1.14, race.H * S / 2 + 5);
    },
    msg(m) {
      for (const id in m.all) { const c = race.cars.get(id); if (c && id !== myId) c.net = m.all[id]; }
      const x = m.x;
      if (!x) return;
      if (x.bangs > (race.bangs || 0)) SOUND.play('splash');
      race.bangs = x.bangs;
      Object.assign(race, { grid: x.g, balloons: x.b, wet: x.s, gear: x.p });
    },
    host(R) {
      const [W, H] = size(R.ents.size), at = spots(W, H, R.ents.size), grid = [];
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const near = at.some(([a, b]) => Math.abs(a - i) + Math.abs(b - j) <= 1);
        grid.push(i % 2 && j % 2 ? '#' : !near && Math.random() < .68 ? 'c' : '.');
      }
      const P = R.bombs = { W, H, grid, balloons: [], wet: [], gear: {}, bangs: 0, rain: 0 };
      P.at = (i, j) => i < 0 || j < 0 || i >= W || j >= H ? '#' : grid[j * W + i];
      let n = 0;
      for (const e of R.ents.values()) {
        const [x, z] = at[n++];
        e.o = { x, z, h: 0, drops: 0 };
        e.state = [x, z, 0, 0];
        P.gear[e.id] = [1, 2];                      // balloons at once, reach
      }
    },
    hostTick(R, now, dt) {
      const P = R.bombs, t = (now - R.t0) / 1000, all = [...R.ents.values()], W = P.W;
      const balloonAt = (i, j) => P.balloons.find(b => b.i === i && b.j === j);
      const solid = (i, j) => '#c'.includes(P.at(i, j)) || !!balloonAt(i, j);
      function drop(e) {
        const i = Math.round(e.state[0]), j = Math.round(e.state[1]);
        if (balloonAt(i, j) || P.balloons.filter(b => b.by === e.id).length >= P.gear[e.id][0]) return;
        P.balloons.push({ i, j, by: e.id, team: e.team, range: P.gear[e.id][1], t: FUSE });
      }
      if (t > 0) {
        // Balloons burst, setting off any they reach.
        for (const b of P.balloons) b.t -= dt;
        for (let b; (b = P.balloons.find(q => q.t <= 0));) {
          P.balloons.splice(P.balloons.indexOf(b), 1);
          P.bangs++;
          for (const [i, j] of cells(P, b.i, b.j, b.range)) {
            P.wet.push({ i, j, by: b.by, team: b.team, t: WET });
            const other = balloonAt(i, j);
            if (other) other.t = 0;
            const k = j * W + i;
            if (P.grid[k] === 'c') { const roll = Math.random(); P.grid[k] = roll < .13 ? 'r' : roll < .25 ? 'n' : '.'; }
          }
        }
        P.wet = P.wet.filter(w => (w.t -= dt) > 0);
        // Taking too long: balloons rain from the sky.
        if (t > 60 && (P.rain -= dt) <= 0) {
          P.rain = Math.max(.25, 1.2 - (t - 60) / 40);
          const i = Math.random() * W | 0, j = Math.random() * P.H | 0;
          if (P.at(i, j) === '.' && !balloonAt(i, j)) P.balloons.push({ i, j, by: null, range: 3, t: 1.4 });
        }
      }
      for (const e of all) {
        if (e.out || t < 0 || !e.state) continue;
        if (e.bot) bot(e, dt);
        else if (e.state[3] > e.o.drops) { e.o.drops = e.state[3]; drop(e); }
        const i = Math.round(e.state[0]), j = Math.round(e.state[1]), k = j * W + i, got = P.grid[k], gear = P.gear[e.id];
        if (got === 'r' || got === 'n') {
          if (got === 'r') gear[1] = Math.min(6, gear[1] + 1); else gear[0] = Math.min(5, gear[0] + 1);
          P.grid[k] = '.';
        }
        // Your own splash and your team's can't soak you.
        if (P.wet.some(w => w.i === i && w.j === j && w.by !== e.id && (e.team == null || w.team !== e.team))) knockOut(R, e);
        if (R !== H.race) return;
      }
      R.extra = { g: P.grid.join(''), b: P.balloons.map(b => [b.i, b.j]), s: P.wet.map(w => [w.i, w.j]), p: P.gear, bangs: P.bangs };

      // Bots run from splashes, then go looking for someone or something to soak.
      function bot(e, dt) {
        const o = e.o;
        const danger = new Set();
        for (const b of P.balloons) for (const [i, j] of cells(P, b.i, b.j, b.range)) danger.add(j * W + i);
        for (const w of P.wet) danger.add(w.j * W + w.i);
        const from = Math.round(o.z) * W + Math.round(o.x);
        // The nearest cell that will do, and the first step towards it.
        const search = (good, through) => {
          const first = new Map([[from, null]]), queue = [from];
          for (const k of queue) {
            if (good(k)) return { k, step: first.get(k) ?? k };
            for (const [dx, dz] of WAYS) {
              const i = k % W + dx, j = (k / W | 0) + dz, n = j * W + i;
              if (first.has(n) || solid(i, j) || !through(n)) continue;
              first.set(n, first.get(k) ?? n);
              queue.push(n);
            }
          }
          return null;
        };
        let plan;
        if (danger.has(from)) plan = search(k => !danger.has(k), () => true);
        else {
          const foes = all.filter(x => x !== e && !x.out && x.state && (e.team == null || x.team !== e.team)).map(x => Math.round(x.state[1]) * W + Math.round(x.state[0]));
          const range = P.gear[e.id][1];
          const worth = k => cells(P, k % W, k / W | 0, range).some(([i, j]) => P.at(i, j) === 'c' || foes.includes(j * W + i));
          plan = search(k => !danger.has(k) && (P.grid[k] === 'r' || P.grid[k] === 'n' || worth(k)), n => !danger.has(n))
            || search(k => foes.includes(k), n => !danger.has(n));
          if (plan && plan.k === from && P.grid[from] === '.' && Math.random() < dt * 5 * e.bot.skill) {
            // Only drop one you can get away from.
            const blast = new Set(cells(P, from % W, from / W | 0, range).map(([i, j]) => j * W + i));
            if (search(k => !blast.has(k) && !danger.has(k), n => !danger.has(n))) drop(e);
          }
        }
        if (plan && plan.step !== undefined) {
          const dx = plan.step % W - o.x, dz = (plan.step / W | 0) - o.z;
          if (Math.hypot(dx, dz) > .08) walk(o, Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)], dt * (.45 + .45 * e.bot.skill), solid);
        }
        e.state = [r1(o.x), r1(o.z), r1(o.h), 0];
      }
    },
  };
  KIT.touch.bombs = {};
})();

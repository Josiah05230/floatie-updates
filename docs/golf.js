// Floatie Golf: drag back and let go to fling your tube at the drain. Three ponds, fewest tries wins.
// The ponds come from the seed; each phone rolls its own tube.
'use strict';
(() => {
  const W = 6, L = 11, HOLES = 3, R = .6, CUP = .8, MAX = 8, POWER = .16, TOP = 22;
  function course(seed) {
    let n = seed >>> 0 || 1;
    const rnd = () => ((n = Math.imul(n ^ n >>> 15, 2246822519) + 374761393 >>> 0) / 4294967296);
    return Array.from({ length: HOLES }, (_, h) => {
      const tee = { x: (rnd() - .5) * 6, z: L - 2 }, cup = { x: (rnd() - .5) * 8, z: -L + 2 + rnd() * 2 };
      const pegs = [];
      while (pegs.length < 3 + h * 3) {
        const p = { x: (rnd() - .5) * 2 * (W - 1), z: (rnd() - .5) * 2 * (L - 4), r: .6 + rnd() * .8 };
        if (pegs.some(q => Math.hypot(p.x - q.x, p.z - q.z) < p.r + q.r + R * 2)) continue;
        pegs.push(p);
      }
      return { tee, cup, pegs };
    });
  }
  // Roll one floatie for a moment; returns true if it dropped in.
  function roll(o, hole, dt) {
    for (let i = 0; i < 4; i++) {
      const t = dt / 4, speed = Math.hypot(o.vx, o.vz);
      if (!speed) return false;
      o.x += o.vx * t; o.z += o.vz * t;
      const slow = Math.max(0, speed - (3 + speed * .7) * t) / speed;
      o.vx *= slow; o.vz *= slow;
      if (Math.abs(o.x) > W - R) { o.x = Math.sign(o.x) * (W - R); o.vx *= -.85; }
      if (Math.abs(o.z) > L - R) { o.z = Math.sign(o.z) * (L - R); o.vz *= -.85; }
      for (const p of hole.pegs) {
        const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), min = p.r + R;
        if (d >= min || !d) continue;
        const nx = dx / d, nz = dz / d, into = o.vx * nx + o.vz * nz;
        o.x = p.x + nx * min; o.z = p.z + nz * min;
        if (into < 0) { o.vx -= 1.9 * into * nx; o.vz -= 1.9 * into * nz; SOUND.play('count'); }
      }
      if (Math.hypot(o.x - hole.cup.x, o.z - hole.cup.z) < CUP && Math.hypot(o.vx, o.vz) < 11) return true;
    }
    if (Math.hypot(o.vx, o.vz) < .15) o.vx = o.vz = 0;
    return false;
  }

  function arena() {
    const g = KIT.group();
    KIT.sea(g);
    KIT.add(g, new THREE.BoxGeometry(W * 2, 1, L * 2), KIT.lit(0x4fd0ea), 0, -.55);
    const rim = KIT.lit(0xff3d9a);
    for (const s of [-1, 1]) {
      KIT.add(g, new THREE.BoxGeometry(.6, .9, L * 2 + 1.2), rim, s * (W + .3), 0);
      KIT.add(g, new THREE.BoxGeometry(W * 2, .9, .6), rim, 0, 0, s * (L + .3));
    }
    const drain = KIT.add(g, new THREE.CircleGeometry(CUP, 24), KIT.plain(0x0b3550), 0, .02);
    drain.rotation.x = -Math.PI / 2;
    const flag = new THREE.Group();
    KIT.add(flag, new THREE.CylinderGeometry(.06, .06, 2.4, 6), KIT.lit(0xffffff), 0, 1.2);
    KIT.add(flag, new THREE.BoxGeometry(1, .6, .05), KIT.lit(0xffd23f), .5, 2.1);
    g.add(flag);
    const pegs = new THREE.Group();
    g.add(pegs);
    const aim = Array.from({ length: 7 }, () => KIT.add(g, new THREE.SphereGeometry(.16, 8, 6), KIT.plain(0xffffff), 0, .3));
    Object.assign(g.userData, { drain, flag, pegs, aim });
    return g;
  }
  function lay(h) {
    const u = race.group.userData, hole = race.course[h];
    u.drain.position.set(hole.cup.x, .02, hole.cup.z);
    u.flag.position.set(hole.cup.x, 0, hole.cup.z);
    u.pegs.clear();
    const mat = KIT.lit(0x5fe08a);
    for (const p of hole.pegs) KIT.add(u.pegs, new THREE.CylinderGeometry(p.r, p.r * 1.1, 1, 20), mat, p.x, .3, p.z);
    race.laid = h;
  }
  // The shot a drag asks for: away from the finger, harder the further back.
  function shot(p) {
    const len = Math.hypot(p.dx, p.dy), speed = Math.min(TOP, len * POWER);
    return len < 20 ? null : { vx: -p.dx / len * speed, vz: -p.dy / len * speed };
  }
  const still = () => { const o = race?.cars.get(myId)?.o; return o && race.live && !race.over && !race.done && !o.vx && !o.vz && o.wait <= 0 && o; };
  KIT.touch.golf = {
    up(p) {
      const o = still(), v = shot(p);
      if (!o || !v) return;
      Object.assign(o, v);
      o.tries++;
      SOUND.play('go');
    },
  };

  MINI.golf = {
    start(m) {
      miniStart(m, arena());
      race.course = course(m.seed);
      for (const c of race.cars.values()) { c.o = { ...race.course[0].tee, vx: 0, vz: 0, hole: 0, tries: 0, wait: 0, h: Math.PI }; c.mesh.scale.setScalar(.6); }
      lay(0);
      const mark = race.mark = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 32), KIT.plain(0xffffff));
      mark.rotation.x = -Math.PI / 2;
      race.group.add(mark);
      skyDome.set(placeSky(myWorld()));
      $('jump').style.display = 'none';
      pop('Drag back, let go', '#ffffff');
    },
    tick(now, dt) {
      miniClock(now);
      const me = race.cars.get(myId), u = race.group.userData;
      if (me && !race.over) {
        const o = me.o, hole = race.course[o.hole];
        if (o.wait > 0) {
          if ((o.wait -= dt) <= 0) {
            if (o.hole + 1 < HOLES) { o.hole++; Object.assign(o, race.course[o.hole].tee, { vx: 0, vz: 0, shots: 0 }); o.from = o.tries; lay(o.hole); }
            else race.done = true;
          }
        } else if (race.live && !race.done) {
          const sunk = roll(o, hole, dt), out = !sunk && !o.vx && !o.vz && o.tries - (o.from || 0) >= MAX;
          if (sunk || out) {
            Object.assign(o, { vx: 0, vz: 0, wait: 1, x: hole.cup.x, z: hole.cup.z });
            if (o.hole + 1 === HOLES) o.finished = true;
            pop(out ? 'Picked up' : o.tries - (o.from || 0) === 1 ? 'Hole in one!' : 'In!', '#ffd23f');
            spray.burst(me.mesh.position, 30, 0xe8fbff, 8);
            SOUND.play('splash');
          }
        }
        if (now - race.sent > 66) { race.sent = now; toHost({ t: 'mini', s: [o.finished ? HOLES : o.hole, r1(o.x), r1(o.z), o.tries] }); }
      }
      const mine = me?.o.hole || 0;
      for (const [id, c] of race.cars) {
        const o = c.o, n = c.net;
        if (c !== me && n) { const k = Math.min(1, dt * 12); o.hole = n[0]; o.x += (n[1] - o.x) * k; o.z += (n[2] - o.z) * k; }
        c.mesh.visible = !c.gone && o.hole === mine && !(c === me && (o.wait > 0 && o.wait < .6 || race.done));
        KIT.stand(c, o.x, .05, o.z, o.h);
        if (o.vx || o.vz) o.h = KIT.face(o.vx, o.vz);
      }
      // The dotted line shows which way and how hard.
      const o = still(), v = o && KIT.drag() && shot(KIT.drag());
      u.aim.forEach((dot, i) => {
        dot.visible = !!v;
        if (v) dot.position.set(o.x + v.vx * (i + 1) * .045, .3, o.z + v.vz * (i + 1) * .045);
      });
      race.mark.visible = !!me && me.mesh.visible;
      if (me) race.mark.position.set(me.o.x, .06, me.o.z);
      $('speed').textContent = race.live && me ? `⛳ ${Math.min(HOLES, mine + 1)}/${HOLES} · ${me.o.tries} tries` : '';
      KIT.over((W + .6) * 1.14, L + 3);
    },
    msg(m) {
      for (const id in m.all) { const c = race.cars.get(id); if (c && id !== myId) c.net = m.all[id]; }
    },
    host(R2) {
      for (const e of R2.ents.values()) {
        e.state = [0, 0, L - 2, 0];
        if (e.bot) e.o = { wait: 3 + Math.random() * 3, holes: 0, tries: 0 };
      }
    },
    hostTick(R2, now, dt) {
      const t = (now - R2.t0) / 1000, all = [...R2.ents.values()];
      if (t < 0) return;
      for (const e of all) {
        if (e.bot && e.o.holes < HOLES && (e.o.wait -= dt) <= 0) {
          // A bot takes a few shots at each pond.
          const tries = 2 + (Math.random() * (5 - 2.5 * e.bot.skill) | 0);
          e.o.tries += tries; e.o.holes++; e.o.wait = tries * 2.4;
          e.state = [e.o.holes, 0, -L, e.o.tries];
        }
        const holes = e.state?.[0] || 0;
        if (holes >= HOLES && e.time === undefined) e.time = t;
        e.score = holes >= HOLES ? `${e.state[3]} tries` : `pond ${holes + 1}`;
      }
      // Done when every person is in (or has had long enough).
      const people = all.filter(e => !e.bot), last = people.every(e => e.state?.[0] >= HOLES);
      R2.deadline ||= people.some(e => e.state?.[0] >= HOLES) ? now + 60000 : 0;
      if (!(last || R2.deadline && now > R2.deadline || t > 240)) return;
      for (const e of all) {
        if (e.bot) while (e.o.holes < HOLES) { e.o.holes++; e.o.tries += 3; e.state = [e.o.holes, 0, -L, e.o.tries]; e.score = `${e.o.tries} tries`; }
        e.done = true;
        e.time ??= t;
      }
      const rank = e => (HOLES - Math.min(HOLES, e.state?.[0] || 0)) * 1000 + (e.state?.[3] || 0);
      R2.order = all.sort((a, b) => rank(a) - rank(b) || a.time - b.time).map(e => e.id);
      standing(R2, true);
    },
  };
})();

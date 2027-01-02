// Wake Riders: never stop moving, leave a wall of foam, and don't hit anyone else's. Rubber ducks make yours longer.
// Each phone steers its own floatie and decides when it crashed; the host steers the bots and owns the ducks.
'use strict';
(() => {
  const SPEED = 9, TURN = 3.2, GAP = .7, HIT = 1.5, START = 12, PER_DUCK = 3.5, DOTS = 600;
  const arenaSize = n => Math.max(24, n * 3.2);
  const radius = (R0, t) => Math.max(11, R0 - Math.max(0, t - 40) * .3);
  const spot = (i, n, r) => { const a = i / n * Math.PI * 2; return { x: Math.sin(a) * r * .7, z: Math.cos(a) * r * .7, h: a + Math.PI * .6 }; };
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  function drive(o, want, dt) {
    if (want != null) o.h = angle(o.h + Math.max(-TURN * dt, Math.min(TURN * dt, angle(want - o.h))));
    o.x += Math.sin(o.h) * SPEED * dt; o.z += Math.cos(o.h) * SPEED * dt;
  }
  // The foam behind someone: points a step apart, no longer than they have earned.
  function lay(trail, x, z, ducks) {
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(x - last[0], z - last[1]) >= GAP) trail.push([x, z]);
    const most = Math.min(DOTS, Math.round((START + ducks * PER_DUCK) / GAP));
    while (trail.length > most) trail.shift();
  }
  const touches = (trail, x, z, reach) => trail.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < reach * reach);

  function arena() {
    const g = new THREE.Group();
    const flat = (geo, color, y) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      g.add(m);
      return m;
    };
    flat(new THREE.CircleGeometry(400, 32), 0x1f86b8, -2);
    const water = flat(new THREE.CircleGeometry(1, 80), 0x39c6e8, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, .02, 10, 100), new THREE.MeshLambertMaterial({ color: 0xff3d9a }));
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    g.userData = { water, rim, dispose() {} };
    return g;
  }
  function duck() {
    const g = new THREE.Group();
    const part = (geo, color, x, y, z) => {
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    part(new THREE.SphereGeometry(.65, 14, 10), 0xffd60a, 0, .45, 0).scale.set(1, .75, 1.2);
    part(new THREE.SphereGeometry(.4, 14, 10), 0xffd60a, 0, 1.15, .4);
    part(new THREE.ConeGeometry(.17, .4, 8), 0xff8a3d, 0, 1.08, .88).rotation.x = Math.PI / 2;
    return g;
  }
  function foam(color) {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(.55, 10, 7), new THREE.MeshLambertMaterial({ color }), DOTS);
    m.frustumCulled = false;
    m.count = 0;
    return m;
  }
  const at = new THREE.Matrix4();
  function draw(mesh, trail) {
    mesh.count = Math.max(0, trail.length - 2);           // the newest bit is under the floatie
    for (let i = 0; i < mesh.count; i++) {
      const s = .7 + .3 * Math.sin(i * 1.7 + clock.value * 4) ** 2;
      at.makeScale(s, s * .8, s).setPosition(trail[i][0], .3, trail[i][1]);
      mesh.setMatrixAt(i, at);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  let pull = null;                                 // where the finger went down
  addEventListener('pointerdown', e => { if (race?.game === 'wake' && !e.target.closest('button, .screen')) pull = { id: e.pointerId, x0: e.clientX, y0: e.clientY, want: null }; });
  addEventListener('pointermove', e => {
    if (!pull || e.pointerId !== pull.id) return;
    let dx = e.clientX - pull.x0, dz = e.clientY - pull.y0;
    const l = Math.hypot(dx, dz);
    if (l < 8) return;
    if (l > 45) { pull.x0 = e.clientX - dx / l * 45; pull.y0 = e.clientY - dz / l * 45; }
    pull.want = Math.atan2(dx, dz);                // head the way the thumb points
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (pull && e.pointerId === pull.id) pull = null; });
  const arrows = new Set();
  addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) arrows.add(e.key); });
  addEventListener('keyup', e => arrows.delete(e.key));

  const friends = (a, b) => a.team != null && a.team === b.team;

  MINI.wake = {
    start(m) {
      pull = null;
      miniStart(m, arena());
      race.size = arenaSize(m.ents.length);
      race.ducks = [];
      race.got = {};
      m.ents.forEach((e, i) => {
        const car = race.cars.get(e.id);
        car.o = spot(i, m.ents.length, race.size);
        car.trail = [];
        car.foam = foam(e.team != null ? TEAM_RING[e.team] : e.ring || RACERS.colours[i % RACERS.colours.length]);
        race.group.add(car.foam);
        car.mesh.scale.setScalar(.75);
      });
      if (m.at) Object.assign(race.cars.get(myId).o, { x: m.at[0], z: m.at[1] });
      const mark = race.mark = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.85, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      mark.rotation.x = -Math.PI / 2;
      race.group.add(mark);
      skyDome.set(placeSky(myWorld()));
      $('jump').style.display = 'none';
      pop('Wake Riders', '#ffffff');
    },
    tick(now, dt) {
      const t = miniClock(now), me = race.cars.get(myId), r = radius(race.size, t);
      race.group.userData.water.scale.setScalar(r);
      race.group.userData.rim.scale.setScalar(r);
      if (me && race.live && !race.out && !race.over) {
        const o = me.o, turn = (arrows.has('ArrowLeft') | 0) - (arrows.has('ArrowRight') | 0);
        drive(o, turn ? o.h + turn : pull?.want, dt);
        const hit = Math.hypot(o.x, o.z) > r - .4
          || [...race.cars.values()].some(c => c !== me && !c.gone && !friends(c, me) && touches(c.trail, o.x, o.z, HIT));
        if (hit && t > 1) { spray.burst(me.mesh.position, 60, 0xe8fbff, 10); iAmOut(); }
        if (now - race.sent > 66) { race.sent = now; toHost({ t: 'mini', s: [r1(o.x), r1(o.z), r1(o.h)] }); }
      }
      for (const [id, c] of race.cars) {
        const o = c.o, n = c.net, out = c.gone || (c === me && race.out);
        if (c !== me && n && !out) {
          drive(n, null, dt);                       // carry the last report forward
          const k = Math.min(1, dt * 10);
          o.x += Math.sin(n.h) * SPEED * dt; o.z += Math.cos(n.h) * SPEED * dt;
          o.x += (n.x - o.x) * k; o.z += (n.z - o.z) * k; o.h = n.h;
        }
        if (out) c.trail.length = 0;
        else if (race.live && !race.over) lay(c.trail, o.x, o.z, race.got[id] || 0);
        draw(c.foam, c.trail);
        c.mesh.visible = !out;
        c.mesh.position.set(o.x, .1 + Math.sin(clock.value * 5 + o.x) * .08, o.z);
        c.mesh.rotation.set(0, o.h + Math.PI, 0);
      }
      for (const d of race.ducks) { d.position.y = Math.sin(clock.value * 3 + d.position.x) * .12; d.rotation.y += dt; }
      race.mark.visible = !!me && !race.out;
      if (me) race.mark.position.set(me.o.x, .08, me.o.z);
      $('speed').textContent = race.live ? `🦆 ${race.got[myId] || 0}  ·  ${[...race.cars.values()].filter(c => !(c.gone || (c === me && race.out))).length} left` : '';
      // Follow your floatie; the whole pool once you're out.
      const mine = me && !race.out ? me.o : null;
      const half = mine ? 13 : r + 2;
      const far = half / (Math.tan(55 / 2 * Math.PI / 180) * Math.min(1, camera.aspect));
      const look = race.look || (race.look = new THREE.Vector3());
      const ease = race.camReady ? Math.min(1, dt * 4) : 1;
      look.lerp(tmp.set(mine?.x || 0, 0, mine?.z || 0), ease);
      camera.position.lerp(tmp.set(look.x, far * .9, look.z + far * .42), ease);
      race.camReady = true;
      camera.lookAt(look);
      if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
      skyDome.follow(camera.position, clock.value);
    },
    msg(m) {
      for (const id in m.all) {
        const c = race.cars.get(id), s = m.all[id];
        if (c && id !== myId) c.net = { x: s[0], z: s[1], h: s[2] };
      }
      const x = m.x;
      if (!x) return;
      if ((x.got[myId] || 0) > (race.got[myId] || 0)) SOUND.play('boost');
      race.got = x.got;
      x.ducks.forEach(([dx, dz], i) => {
        let d = race.ducks[i];
        if (!d) { d = race.ducks[i] = duck(); race.group.add(d); }
        d.visible = true;
        d.position.x = dx; d.position.z = dz;
      });
      for (let i = x.ducks.length; i < race.ducks.length; i++) race.ducks[i].visible = false;
    },
    host(R) {
      const n = R.ents.size, size = arenaSize(n);
      const P = R.wake = { size, got: {}, ducks: [], dropped: new Set() };
      let i = 0;
      for (const e of R.ents.values()) { e.o = spot(i++, n, size); e.state = [r1(e.o.x), r1(e.o.z), r1(e.o.h)]; e.trail = []; }
    },
    hostTick(R, now, dt) {
      const P = R.wake, t = (now - R.t0) / 1000, r = radius(P.size, t), all = [...R.ents.values()];
      // Keep the pool stocked.
      while (P.ducks.length < Math.max(8, all.length * 2)) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (r - 2);
        P.ducks.push([r1(Math.sin(a) * d), r1(Math.cos(a) * d)]);
      }
      P.ducks = P.ducks.filter(d => Math.hypot(d[0], d[1]) < r - .5);
      for (const e of all) {
        if (e.out) {
          // A crash spills ducks where it happened.
          if (!P.dropped.has(e.id)) {
            P.dropped.add(e.id);
            if (e.state) for (let i = 0; i < 3 + (P.got[e.id] || 0) / 2; i++) P.ducks.push([r1(e.state[0] * .93 + (Math.random() - .5) * 6), r1(e.state[1] * .93 + (Math.random() - .5) * 6)]);
            e.trail.length = 0;
          }
          continue;
        }
        if (t < 0 || !e.state) continue;
        if (e.bot) {
          const o = e.o;
          if ((e.bot.t -= dt) <= 0) {
            e.bot.t = .35 - e.bot.skill * .2;
            const foes = all.filter(x => x !== e && !x.out && !friends(x, e));
            const prey = P.ducks.reduce((a, b) => !a || Math.hypot(b[0] - o.x, b[1] - o.z) < Math.hypot(a[0] - o.x, a[1] - o.z) ? b : a, null);
            const to = prey ? Math.atan2(prey[0] - o.x, prey[1] - o.z) : o.h;
            let best = -1e9;
            for (const turn of [0, -.5, .5, -1.1, 1.1, -2, 2]) {
              const h = o.h + turn;
              let free = 0;
              for (const d of [2, 4, 6, 8]) {
                const x = o.x + Math.sin(h) * d, z = o.z + Math.cos(h) * d;
                if (Math.hypot(x, z) > r - 1.5 || foes.some(f => touches(f.trail, x, z, HIT + .4))) break;
                free++;
              }
              const score = free * 10 - Math.abs(angle(to - h));
              if (score > best) { best = score; e.bot.aim = h; }
            }
          }
          drive(o, e.bot.aim, dt);
          e.state = [r1(o.x), r1(o.z), r1(o.h)];
        }
        const [x, z] = e.state;
        lay(e.trail, x, z, P.got[e.id] || 0);
        const k = P.ducks.findIndex(d => Math.hypot(d[0] - x, d[1] - z) < 2);
        if (k >= 0) { P.ducks.splice(k, 1); P.got[e.id] = (P.got[e.id] || 0) + 1; }
      }
      for (const e of all) e.score = `${P.got[e.id] || 0} duck${P.got[e.id] === 1 ? '' : 's'}`;
      R.extra = { ducks: P.ducks, got: P.got };
      for (const e of all) {
        if (!e.bot || e.out || t < 1) continue;
        const [x, z] = e.state;
        if (Math.hypot(x, z) > r - .4 || all.some(f => f !== e && !f.out && !friends(f, e) && touches(f.trail, x, z, HIT))) knockOut(R, e);
        if (R !== H.race) return;
      }
    },
  };
})();

// Bumper Pool: knock everyone else off a shrinking pool. Drag anywhere to paddle, DASH to ram.
// Each phone moves its own floatie; the host moves the bots.
'use strict';
(() => {
  const REACH = 2.9;
  let START = 21;                                 // set for each game by how many are in it
  const grow = n => { START = Math.max(21, n * .8); };
  const radius = t => Math.max(3.5, START - Math.max(0, t - 8) * .22 * START / 21);
  const spot = (i, n) => { const a = i / n * Math.PI * 2; return { x: Math.sin(a) * START * .65, z: Math.cos(a) * START * .65, vx: 0, vz: 0, h: a + Math.PI, cool: 0 }; };

  function paddle(o, ix, iz, dash, dt) {
    o.cool = Math.max(0, o.cool - dt);
    const ease = Math.min(1, dt * 1.7);
    o.vx += (ix * 11 - o.vx) * ease;
    o.vz += (iz * 11 - o.vz) * ease;
    if (dash && !o.cool) {
      const l = Math.hypot(ix, iz);
      o.vx += (l > .2 ? ix / l : Math.sin(o.h)) * 21;
      o.vz += (l > .2 ? iz / l : Math.cos(o.h)) * 21;
      o.cool = 1.6;
    }
    if (Math.hypot(o.vx, o.vz) > 1) o.h = Math.atan2(o.vx, o.vz);
    o.x += o.vx * dt; o.z += o.vz * dt;
  }
  // Bounce off another floatie: swap the speed we were closing at. The other phone does its half.
  function bump(o, p, mate, shove = 1) {    // teammates only nudge apart; shove is their size against mine
    shove = Math.max(.6, Math.min(1.6, shove));
    const dx = o.x - p[0], dz = o.z - p[1], d = Math.hypot(dx, dz) || 1;
    if (d > REACH) return false;
    const nx = dx / d, nz = dz / d, closing = (o.vx - p[2]) * nx + (o.vz - p[3]) * nz;
    o.x += nx * (REACH - d) * .5; o.z += nz * (REACH - d) * .5;
    if (closing >= 0 || mate) return false;
    o.vx += nx * (4 - closing * 1.05) * shove; o.vz += nz * (4 - closing * 1.05) * shove;
    return true;
  }
  const report = o => [r1(o.x), r1(o.z), r1(o.vx), r1(o.vz), r1(o.h)];

  function arena() {
    const g = new THREE.Group();
    const disc = (r, color, y, opacity = 1) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      g.add(m);
      return m;
    };
    disc(400, 0x1f86b8, -4);
    const floor = new THREE.Group();
    g.add(floor);
    const water = disc(1, 0x39c6e8, 0), rim = new THREE.Mesh(new THREE.TorusGeometry(1, .04, 10, 80), new THREE.MeshLambertMaterial({ color: 0xff3d9a }));
    rim.rotation.x = Math.PI / 2;
    const inner = disc(1, 0x6fd8f0, .02, .5);
    floor.add(water, inner, rim);
    g.userData = { water, inner, rim, dispose() {} };
    return g;
  }
  function size(r) {
    const u = race.group.userData;
    u.water.scale.setScalar(r);
    u.inner.scale.setScalar(r * .55);
    u.rim.scale.setScalar(r);
  }

  let pull = null;                                 // where the finger went down
  addEventListener('pointerdown', e => { if (race?.game === 'pool' && !e.target.closest('button, .screen')) pull = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, z: 0 }; });
  addEventListener('pointermove', e => {
    if (!pull || e.pointerId !== pull.id) return;
    let dx = (e.clientX - pull.x0) / 50, dz = (e.clientY - pull.y0) / 50;
    const l = Math.hypot(dx, dz);
    if (l > 1) { pull.x0 = e.clientX - dx / l * 50; pull.y0 = e.clientY - dz / l * 50; dx /= l; dz /= l; }
    pull.x = dx; pull.z = dz;
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (pull && e.pointerId === pull.id) pull = null; });
  const arrows = new Set();
  addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) arrows.add(e.key); });
  addEventListener('keyup', e => arrows.delete(e.key));

  MINI.pool = {
    start(m) {
      pull = null;
      miniStart(m, arena());
      grow(m.ents.length);
      m.ents.forEach((e, i) => { race.cars.get(e.id).o = spot(i, m.ents.length); });
      if (m.at) Object.assign(race.cars.get(myId).o, { x: m.at[0], z: m.at[1] });
      // A ring on the water so you can find yourself.
      const mark = race.mark = new THREE.Mesh(new THREE.RingGeometry(2, 2.4, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      mark.rotation.x = -Math.PI / 2;
      race.group.add(mark);
      skyDome.set(placeSky(myWorld()));
      size(START);
      $('jump').textContent = 'DASH';
      pop('Bumper Pool', '#ffffff');
    },
    tick(now, dt) {
      const t = miniClock(now), me = race.cars.get(myId), r = radius(t);
      size(r);
      const ix = pull ? pull.x : (arrows.has('ArrowRight') | 0) - (arrows.has('ArrowLeft') | 0);
      const iz = pull ? pull.z : (arrows.has('ArrowDown') | 0) - (arrows.has('ArrowUp') | 0);
      if (me && race.live && !race.out && !race.over) {
        const o = me.o, was = o.cool;
        paddle(o, ix, iz, race.jump, dt);
        if (o.cool > was) { SOUND.play('boost'); spray.burst(me.mesh.position, 40, 0xe8fbff, 9); }
        for (const c of race.cars.values()) if (c !== me && !c.gone && c.net && bump(o, c.net, me.team != null && c.team === me.team, (c.mass || 1) / (me.mass || 1))) { SOUND.play('bump'); spray.burst(me.mesh.position, 20, 0xe8fbff, 8); }
        if (Math.hypot(o.x, o.z) > r + .7) iAmOut();
        if (now - race.sent > 66) { race.sent = now; toHost({ t: 'mini', s: report(o) }); }
      }
      race.jump = false;
      for (const c of race.cars.values()) {
        const o = c.o, n = c.net;
        if (c !== me && n) {
          o.x += n[2] * dt; o.z += n[3] * dt;
          const k = Math.min(1, dt * 9);
          o.x += (n[0] - o.x) * k; o.z += (n[1] - o.z) * k; o.h = n[4];
        }
        const out = c.gone || (c === me && race.out);
        c.fall = out ? (c.fall || 0) + dt : 0;
        c.mesh.visible = c.fall < 1;
        c.mesh.position.set(o.x, .1 - (c.fall || 0) * 5 + Math.sin(clock.value * 5 + o.x) * .08, o.z);
        c.mesh.rotation.set(0, o.h + Math.PI, 0);
        c.body.rotation.z = c.fall * 2;
      }
      race.mark.visible = !!me && !race.out;
      if (me) race.mark.position.set(me.o.x, .08, me.o.z);
      if (me) $('jump').style.setProperty('--full', 100 * (1 - me.o.cool / 1.6) + '%');
      $('speed').textContent = race.live ? `${[...race.cars.values()].filter(c => !(c.gone || (c === me && race.out))).length} left` : '';
      // Close enough to see your floatie, following it; the whole pool once you're out.
      const mine = me && !race.out ? me.o : null;
      const half = mine ? Math.min(r + 2, 12) : r + 2;
      const far = half / (Math.tan(55 / 2 * Math.PI / 180) * Math.min(1, camera.aspect));
      const at = race.look || (race.look = new THREE.Vector3());
      const ease = race.camReady ? Math.min(1, dt * 3) : 1;
      at.lerp(tmp.set(mine ? mine.x * .8 : 0, 0, mine ? mine.z * .8 : 0), ease);
      camera.position.lerp(tmp.set(at.x, far * .86, at.z + far * .51), ease);
      race.camReady = true;
      camera.lookAt(at);
      if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
      skyDome.follow(camera.position, clock.value);
    },
    msg(m) {
      for (const id in m.all) { const c = race.cars.get(id); if (c && id !== myId) c.net = m.all[id]; }
    },
    host(R) { grow(R.ents.size); let i = 0; for (const e of R.ents.values()) { e.o = spot(i++, R.ents.size); e.state = report(e.o); } },
    hostTick(R, now, dt) {
      const t = (now - R.t0) / 1000, r = radius(t);
      for (const e of R.ents.values()) {
        if (!e.bot || e.out || t < 0) continue;
        const o = e.o, others = [...R.ents.values()].filter(x => x !== e && !x.out && x.state);
        const target = others.filter(x => e.team == null || x.team !== e.team).sort((a, b) => Math.hypot(a.state[0] - o.x, a.state[1] - o.z) - Math.hypot(b.state[0] - o.x, b.state[1] - o.z))[0];
        const mine = Math.hypot(o.x, o.z) || 1;
        let ix = -o.x / mine, iz = -o.z / mine, dash = false;
        if (target && mine < r - 3.5) {
          const dx = target.state[0] - o.x, dz = target.state[1] - o.z, d = Math.hypot(dx, dz) || 1;
          ix = dx / d; iz = dz / d;
          dash = d < 8 && Math.hypot(target.state[0], target.state[1]) > mine && Math.random() < dt * 2 * e.bot.skill;
        }
        paddle(o, ix * .75 * e.bot.skill, iz * .75 * e.bot.skill, dash, dt);
        for (const x of others) bump(o, x.state, e.team != null && x.team === e.team, RACERS.mass(x.skin) / RACERS.mass(e.skin));
        e.state = report(o);
        if (Math.hypot(o.x, o.z) > r + .7) knockOut(R, e);
        if (R !== H.race) return;
      }
    },
  };
})();

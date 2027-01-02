// Bits the small board games share: flat shapes, a camera over the board, and touches.
'use strict';
const KIT = (() => {
  const add = (g, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const lit = color => new THREE.MeshLambertMaterial({ color });
  const plain = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
  const group = () => { const g = new THREE.Group(); g.userData.dispose = () => {}; return g; };
  // A Blender piece (tools/models.py) in a given colour and size.
  const prop = (name, colour = 0xffffff, x = 1, y = x, z = x) => { const m = RACERS.model('prop_' + name, colour); m.scale.set(x, y, z); return m; };
  function sea(g, y = -2) {
    const m = add(g, new THREE.CircleGeometry(400, 32), plain(0x1f86b8), 0, y);
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  // Look down on a board this wide and deep (half sizes), with room for the buttons.
  // Something to look at round the board: islands, rocks, buoys and ducks bobbing in the sea.
  function decor(g, halfW, halfH, x, z) {
    let n = 7;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const ring = new THREE.Group();
    const put = (name, colour, size, px, pz, y) => {
      const m = prop(name, colour, size);
      m.position.set(x + px, y, z + pz);
      m.rotation.y = rnd() * 7;
      ring.add(m);
    };
    // Above and below the board, where a tall screen has room to spare.
    for (const s of [-1, 1]) {
      const far = halfH * 1.08;
      put('isle', 0xffffff, halfW * .2, s * halfW * .55, s * (far + halfW * .35), -2);
      put('palm', 0xffffff, halfW * .14, s * halfW * .6, s * (far + halfW * .32), -1.2);
      put('cloud', 0xffffff, halfW * .07, -s * halfW * .7, s * (far + halfW * .8), -1);
      for (let i = 0; i < 7; i++)
        put(['rock', 'buoy', 'duck'][i % 3], [0xbfc6d2, 0xff3d9a, 0xffd42a][i % 3], halfW * (.045 + rnd() * .04), (rnd() * 2 - 1) * halfW, s * (far + rnd() * halfW * .9), -1.9);
    }
    // And a few down the sides for wide screens.
    for (let i = 0; i < 12; i++)
      put(['rock', 'buoy', 'duck'][i % 3], [0xbfc6d2, 0xff3d9a, 0xffd42a][i % 3], halfW * .07, (i % 2 ? 1 : -1) * halfW * (1.2 + rnd()), (rnd() * 2 - 1) * halfH, -1.9);
    g.add(ring);
    g.userData.decor = ring;
  }
  function over(halfW, halfH, x = 0, z = 0, tilt = .36) {
    if (race?.group && !race.group.userData.decor) decor(race.group, halfW, halfH, x, z);
    else if (race?.group) race.group.userData.decor.position.y = Math.sin(clock.value * 1.5) * .08;
    const t = Math.tan(55 / 2 * Math.PI / 180), far = Math.max(halfW / (t * camera.aspect), halfH / t);
    camera.position.set(x, far * .93, z + far * tilt);
    camera.lookAt(x, 0, z);
    if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
    skyDome.follow(camera.position, clock.value);
  }

  // Each game may give down / move / up; `p` remembers where the finger started.
  const touch = {};
  let p = null;
  addEventListener('pointerdown', e => {
    const h = touch[race?.game];
    if (!h || p || e.target.closest('button, .screen')) return;
    p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
    h.down?.(p, e);
  });
  addEventListener('pointermove', e => {
    if (!p || e.pointerId !== p.id) return;
    p.dx = e.clientX - p.x0; p.dy = e.clientY - p.y0;
    touch[race?.game]?.move?.(p, e);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => {
    if (!p || e.pointerId !== p.id) return;
    if (type === 'pointerup') touch[race?.game]?.up?.(p, e);
    p = null;
  });
  const keys = new Set();
  addEventListener('keydown', e => { keys.add(e.key); touch[race?.game]?.key?.(e.key); });
  addEventListener('keyup', e => keys.delete(e.key));

  // A thumb stick: one of the four ways, or nothing. The middle follows a thumb that wanders.
  function stick() {
    if (p) {
      const l = Math.hypot(p.dx, p.dy);
      if (l > 40) { p.x0 += p.dx * (1 - 40 / l); p.y0 += p.dy * (1 - 40 / l); p.dx *= 40 / l; p.dy *= 40 / l; }
      if (l > 10) return Math.abs(p.dx) > Math.abs(p.dy) ? [Math.sign(p.dx), 0] : [0, Math.sign(p.dy)];
    }
    const x = (keys.has('ArrowRight') | 0) - (keys.has('ArrowLeft') | 0), z = (keys.has('ArrowDown') | 0) - (keys.has('ArrowUp') | 0);
    return x ? [x, 0] : z ? [0, z] : null;
  }
  // Facing for a way of travel.
  const face = (x, z) => Math.atan2(x, z);
  function stand(car, x, y, z, h) {
    car.mesh.position.set(x, y, z);
    car.mesh.rotation.set(0, h + Math.PI, 0);
  }
  const dropped = (id) => { const c = race.cars.get(id); return c.gone || (id === myId && race.out); };
  const left = () => [...race.cars.keys()].filter(id => !dropped(id)).length;
  const drag = () => p;
  return { drag, add, lit, plain, group, prop, sea, over, touch, stick, keys, face, stand, dropped, left };
})();

// River Rally: laps of a closed river course. Returns the same shape of track as makeTrack, so racers,
// bots, the host and the camera all work on it. `s` keeps counting up through the laps.
'use strict';
const RIVER_HALF = 9;                        // metres from the middle to a bank; `a` runs -RIM..RIM as on the slide
const RIVER_LAPS = { Short: 2, Normal: 3, Long: 4 };
// Hand-drawn loops: [x, z, height] in metres, driven in order.
const COURSES = {
  'Duck Loop': { sky: 'day', water: 0x1ea7d8, sand: 0xf3d99a, grass: 0x57c25a, props: ['oak', 'balloons', 'tent', 'rubber'],
    pts: [[0, 60, 0], [0, -60, 0], [25, -120, 0], [90, -130, 2], [130, -85, 3], [120, -20, 3], [70, 10, 1], [85, 60, 0], [140, 100, 0], [110, 160, 0], [35, 150, 0]] },
  'Canyon Run': { sky: 'sunset', water: 0x2a8fa8, sand: 0xd98a52, grass: 0xb5603a, props: ['rocks', 'snag', 'rocks', 'volcano'],
    pts: [[0, 50, 2], [0, -70, 4], [-45, -125, 7], [-110, -100, 9], [-100, -40, 9], [-150, 0, 6], [-190, 60, 3], [-140, 120, 1], [-85, 80, 1], [-45, 130, 0], [0, 110, 0]] },
  'Lagoon Bend': { sky: 'cotton', water: 0x22c1bd, sand: 0xfbe6b2, grass: 0x35b56a, props: ['palm', 'fern', 'palm', 'rubber'],
    pts: [[0, 60, 0], [0, -50, 0], [35, -105, 0], [10, -160, 0], [60, -205, 0], [125, -170, 0], [105, -105, 0], [160, -60, 0], [175, 25, 0], [120, 55, 0], [135, 125, 0], [70, 165, 0], [10, 125, 0]] },
  'Frosty Falls': { sky: 'night', water: 0x2f7fd0, sand: 0xdfeefa, grass: 0xf7fbff, props: ['pine', 'snowman', 'pine', 'igloo'],
    pts: [[0, 60, 5], [0, -40, 5], [-20, -110, 11], [40, -160, 13], [105, -135, 11], [90, -70, 5], [45, -45, 1], [60, 10, 0], [135, 25, 0], [165, 95, 1], [120, 150, 3], [40, 145, 5]] },
};

function makeRiver(seed, len, course) {
  const rand = rng(seed), names = Object.keys(COURSES);
  const name = COURSES[course] ? course : names[seed % names.length], C = COURSES[name];
  const curve3 = new THREE.CatmullRomCurve3(C.pts.map(([x, z, y]) => new THREE.Vector3(x, 100 + y, z)), true, 'centripetal');
  const n = Math.round(curve3.getLength() / STEP), lap = n * STEP, laps = RIVER_LAPS[len] || 3, length = lap * laps;
  const pts = curve3.getSpacedPoints(n).slice(0, n), up = new THREE.Vector3(0, 1, 0);
  const dirs = pts.map((p, i) => pts[(i + 1) % n].clone().sub(pts[(i + n - 1) % n]).normalize());
  const head = dirs.map(d => Math.atan2(d.x, -d.z));
  const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
  const bend = head.map((h, i) => wrap(head[(i + 2) % n] - head[(i + n - 2) % n]) / (4 * STEP));
  const T = { river: true, name, colors: C, length, lap, laps, minY: 100, taken: new Set(), ramps: [], pieces: [], thin: 4.4 * RIM / RIVER_HALF };
  T.kick = () => 0;
  T.landing = () => null;
  T.at = s => {
    const u = ((s % lap) + lap) % lap / STEP, i = Math.floor(u) % n, j = (i + 1) % n, t = u - Math.floor(u);
    const fwd = dirs[i].clone().lerp(dirs[j], t).normalize(), right = new THREE.Vector3().crossVectors(fwd, up).normalize();
    return { p: pts[i].clone().lerp(pts[j], t), fwd, right, up: new THREE.Vector3().crossVectors(right, fwd), curve: bend[i] + (bend[j] - bend[i]) * t, slope: -fwd.y, tube: false };
  };
  const wide = RIVER_HALF / RIM;
  T.surface = (s, a, lift = 0) => { const F = T.at(s); return F.p.addScaledVector(F.right, a * wide).addScaledVector(F.up, lift); };

  // One lap's worth of things, repeated each lap so everyone gets a fresh one every time round.
  const one = { boosts: [], items: [], coins: [], buoys: [] };
  const across = () => (rand() * 1.7 - .85);
  for (let s = 45; s < lap - 20; s += 55 + rand() * 30) one.boosts.push({ s, a: across() });
  for (const f of [.28, .72]) for (const a of [-.65, 0, .65]) one.items.push({ s: lap * f, a });
  for (let s = 30; s < lap - 30; s += 60 + rand() * 40) { const a = across(); for (let k = 0; k < 5; k++) one.coins.push({ s: s + k * 4, a }); }
  for (let s = 70; s < lap - 30; s += 70 + rand() * 50) one.buoys.push({ s, a: across() });
  for (const key of Object.keys(one)) T[key] = Array.from({ length: laps }, (_, k) => one[key].map(o => ({ ...o, s: o.s + k * lap }))).flat();
  T.items[T.items.length * (rand() * .8 + .1) | 0].gold = true;

  T.mesh = (time, theme, sky, world, faces, hoop) => riverScene(T, time, pts, rand, hoop);
  return T;
}

function riverScene(T, time, pts, rand, hoop) {
  const C = T.colors, n = pts.length, group = new THREE.Group(), owned = [];
  const own = x => { owned.push(x); return x; };
  group.userData.dispose = () => owned.forEach(x => x.dispose());
  const matte = o => own(new THREE.MeshLambertMaterial(o));
  const shiny = o => own(new THREE.MeshStandardMaterial({ roughness: .32, metalness: .05, envMapIntensity: .55, ...o }));
  const add = (geo, mat) => { own(geo); const m = new THREE.Mesh(geo, mat); group.add(m); return m; };

  // A strip right round the loop. cols: [lateral metres, height, colour or (i) => colour].
  function strip(cols, mat) {
    const pos = [], col = [], sa = [], idx = [], w = cols.length;
    for (let i = 0; i <= n; i++) {
      const F = T.at(i * STEP);
      for (const [x, y, c] of cols) {
        const v = F.p.clone().addScaledVector(F.right, x).addScaledVector(F.up, y);
        pos.push(v.x, v.y, v.z);
        const k = new THREE.Color(typeof c === 'function' ? c(i) : c ?? 0xffffff);
        col.push(k.r, k.g, k.b);
        sa.push(i * STEP, x);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j++) {
      const a = i * w + j, b = a + 1, c = a + w, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('sa', new THREE.Float32BufferAttribute(sa, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return add(g, mat);
  }
  const H = RIVER_HALF, water = own(new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { base: { value: new THREE.Color(C.water) } }]),
    vertexShader: `attribute vec2 sa; varying vec2 vSa;
      #include <fog_pars_vertex>
      void main() { vSa = sa; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 base; varying vec2 vSa;
      #include <fog_pars_fragment>
      ${NOISE_GLSL}
      void main() {
        vec2 p = vec2(vSa.y * .35, vSa.x * .12 - uTime * 1.6);
        float a = noise(p), b = noise(p * 2.7 + 4.);
        vec3 c = base * (.82 + .36 * a);
        c += smoothstep(.62, .85, b * a + .25) * .35;
        float edge = smoothstep(${(H - 2).toFixed(1)}, ${H.toFixed(1)}, abs(vSa.y));
        c = mix(c, vec3(1.), edge * step(.45, noise(vec2(vSa.x * .5 - uTime * 3., vSa.y * 1.3))) * .85);
        gl_FragColor = vec4(c, 1.);
        #include <fog_fragment>
      }`,
  }));
  water.uniforms.uTime = time;
  strip([-H - .6, -H / 2, 0, H / 2, H + .6].map(x => [x, 0]), water);
  // Kart-track kerbs, a sandy shelf, then grass falling away to the ground.
  const bank = matte({ vertexColors: true, side: THREE.DoubleSide }), kerb = i => (i >> 1) % 2 ? 0xffffff : 0xe8384f;
  for (const side of [-1, 1]) {
    strip([[side * H, -.3, kerb], [side * (H + .5), .75, kerb], [side * (H + 1.3), .75, kerb], [side * (H + 1.8), .35, kerb]], bank);
    strip([[side * (H + 1.7), .38, C.sand], [side * (H + 5), .5, C.sand], [side * (H + 5.1), .5, C.grass], [side * (H + 11), .2, C.grass], [side * (H + 17), -5, C.grass]], bank);
  }

  const ground = T.minY - 4, shadeOf = (hex, k) => new THREE.Color(hex).offsetHSL(0, 0, k);
  const painted = matte({ vertexColors: true });
  const floor = add(landGeo(60, 96, () => 0, () => 900, (k, y, x, z) => shadeOf(C.grass, rough(x / 40, z / 40) > .55 ? -.1 : -.04)), painted);
  const mid = pts.reduce((m, p) => m.add(p), new THREE.Vector3()).divideScalar(n);
  floor.position.set(mid.x, ground, mid.z);

  const gone = new THREE.Matrix4().makeScale(0, 0, 0), dummy = new THREE.Object3D();
  const many = (geo, mat, list, setup) => {
    own(geo);
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length), set = [];
    list.forEach((o, i) => {
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      setup(dummy, o, i);
      dummy.updateMatrix();
      set.push(dummy.matrix.clone());
      m.setMatrixAt(i, dummy.matrix);
    });
    m.frustumCulled = false;
    m.userData = { set, list };
    group.add(m);
    return m;
  };

  // Scenery along the banks: the course's own things, never on the water.
  const clear = (p, d) => !pts.some(o => (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < d * d);
  const spots = [[], [], [], []];
  for (let i = 0, k = 0; i < n; i += 4) for (const side of [-1, 1]) {
    const F = T.at(i * STEP), off = H + 9 + rand() * 30, p = F.p.clone().addScaledVector(F.right, side * off), r = 2 + rand() * 2.6;
    if (rand() < .35 || !clear(p, H + 5 + r * 1.4)) continue;
    p.y = off < H + 12 ? F.p.y : ground + .2;
    spots[k++ % 4].push({ p, r, turn: rand() * 7 });
  }
  const shapes = {
    ball: () => new THREE.SphereGeometry(1, 14, 10), dome: () => new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2),
    box: () => new THREE.BoxGeometry(1, 1, 1), rod: () => new THREE.CylinderGeometry(1, 1, 1, 10), cone: () => new THREE.ConeGeometry(1, 1, 12),
    loop: () => new THREE.TorusGeometry(1, .14, 8, 24),
  };
  const mats = {}, colour = c => mats[c] || (mats[c] = matte({ color: c }));
  C.props.forEach((name, k) => {
    for (const [shape, c, at, size, turn = [0, 0, 0]] of PROPS[name]) {
      const [sx, sy, sz] = Array.isArray(size) ? size : [size, size, size];
      many(shapes[shape](), colour(c), spots[k], (d, o) => {
        const cos = Math.cos(o.turn), sin = Math.sin(o.turn);
        d.position.set(o.p.x + (at[0] * cos + at[2] * sin) * o.r, o.p.y + at[1] * o.r, o.p.z + (at[2] * cos - at[0] * sin) * o.r);
        d.rotation.set(turn[0], turn[1] + o.turn, turn[2], 'YXZ');
        d.scale.set(sx * o.r, sy * o.r, sz * o.r);
      });
    }
  });
  // Hills on the horizon.
  const far = Array.from({ length: 30 }, (_, i) => ({ a: i / 30 * Math.PI * 2 + rand() * .2, d: 430 + rand() * 200, r: 8 + rand() * 16 }));
  for (let v = 0; v < 3; v++) many(peakGeo(v * 13 + 1, shadeOf(C.grass, -.12), shadeOf(C.grass, -.02), shadeOf(C.sand, .12)), painted, far.filter((o, i) => i % 3 === v && clear(new THREE.Vector3(mid.x + Math.cos(o.a) * o.d, 0, mid.z + Math.sin(o.a) * o.d), o.r * 12 + H + 4)),
    (d, o) => { d.position.set(mid.x + Math.cos(o.a) * o.d, ground - 2, mid.z + Math.sin(o.a) * o.d); d.scale.set(o.r * 9, o.r * 5, o.r * 9); d.rotation.y = o.a; });

  // Start and finish: a chequered banner on two posts.
  const start = T.at(8), gate = new THREE.Group();
  const flag = canvasTexture(512, 64, g => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#14161c' : '#fff'; g.fillRect(x * 32, y * 32, 32, 32); }
  });
  own(flag);
  const banner = new THREE.Mesh(own(new THREE.BoxGeometry(H * 2 + 3, 2.4, .3)), own(new THREE.MeshBasicMaterial({ map: flag })));
  banner.position.y = 8;
  gate.add(banner);
  for (const x of [-H - 1.2, H + 1.2]) {
    const post = RACERS.model('prop_post', 0xffd23f);
    post.scale.set(.6, 10, .6);
    post.position.set(x, -1, 0);
    gate.add(post);
  }
  gate.position.copy(start.p);
  gate.lookAt(start.p.clone().add(start.fwd));
  group.add(gate);

  // Hoops, buoys and coins: only the lap you are on is shown, and what has been taken stays gone.
  const facing = lift => (d, o) => { d.position.copy(T.surface(o.s, o.a, lift)); d.lookAt(d.position.clone().add(T.at(o.s).fwd)); };
  const nearFade = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n  if (vFogDepth < 10.) discard;'); }; return own(m); };
  const rings = hoopParts(hoop).map(([geo, mat]) => many(geo, nearFade(mat), T.boosts, facing(1.3)));
  const blender = (name, list, place) => { const m = RACERS.model('prop_' + name, 0xffffff); return many(m.geometry, m.material, list, place); };
  const buoys = [blender('buoy', T.buoys, (d, o) => { facing(0)(d, o); d.scale.setScalar(1.5); })];
  const coins = blender('coin', T.coins, (d, o) => { facing(.9)(d, o); d.scale.setScalar(1.15); });
  const hoopsGone = new Set(), coinsGone = new Set();
  group.userData.takeRing = i => hoopsGone.add(i);
  group.userData.takeCoin = i => coinsGone.add(i);
  group.userData.update = view => {
    for (const [meshes, out] of [[rings, hoopsGone], [buoys, null], [[coins], coinsGone]]) for (const m of meshes) {
      if (!m) continue;
      m.userData.list.forEach((o, i) => m.setMatrixAt(i, T.near(o.s, view) && !out?.has(i) ? m.userData.set[i] : gone));
      m.instanceMatrix.needsUpdate = true;
    }
  };
  T.near = (s, view) => s - view > -25 && s - view < T.lap - 25;
  group.userData.update(0);
  return group;
}

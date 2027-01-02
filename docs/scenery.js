// Everything you see of a race course: slide, water, and the world round it. Nothing here changes the physics.
'use strict';

// Soft round shadow under every floatie.
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const FX_MESH = (() => {
  let shadow;
  const flat = (geo, map, opacity) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    return m;
  };
  return {
    shadow() {
      shadow ||= canvasTexture(64, 64, g => {
        const f = g.createRadialGradient(32, 32, 6, 32, 32, 32);
        f.addColorStop(0, 'rgba(0,30,60,.75)'); f.addColorStop(1, 'rgba(0,30,60,0)');
        g.fillStyle = f; g.fillRect(0, 0, 64, 64);
      });
      const m = flat(new THREE.PlaneGeometry(2.3, 2.3), shadow, .8);
      m.position.y = .22;
      return m;
    },
  };
})();

// The slide paint job, drawn once: across is wall to wall, down is 24 m of slide.
function slideTexture(theme) {
  const W = 256, H = 512, hex = c => '#' + c.toString(16).padStart(6, '0');
  const [c1, c2, c3] = theme.colors.map(hex);
  const t = canvasTexture(W, H, g => {
    const rect = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    rect(c1, 0, 0, W, H);
    if (theme.pattern === 'park') {
      // Bright lanes down the floor, candy stripes up both walls.
      const wall = 46, lanes = ['#2f7fd6', '#2fb7c9', '#43c97a', '#2fb7c9', '#2f7fd6'], lane = (W - wall * 2) / lanes.length;
      lanes.forEach((c, i) => rect(c, wall + i * lane, 0, lane + 1, H));
      for (const x of [0, W - wall]) {
        g.save(); g.beginPath(); g.rect(x, 0, wall, H); g.clip();
        rect(c3, x, 0, wall, H);
        g.fillStyle = c1;
        for (let y = -64; y < H + 64; y += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + wall, y + 32); g.lineTo(x + wall, y + 64); g.lineTo(x, y + 32); g.fill(); }
        g.restore();
        rect('#ffffff', x ? x : wall - 5, 0, 5, H);
      }
    } else if (theme.pattern === 'rainbow') for (let y = 0; y < H; y += 4) rect(`hsl(${y / H * 360},88%,60%)`, 0, y, W, 5);
    else if (theme.pattern === 'swirl') for (let y = -H; y < H * 2; y += 128) {
      g.fillStyle = c2; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 128); g.lineTo(W, y + 192); g.lineTo(0, y + 64); g.fill();
    } else if (theme.pattern === 'dots') {
      for (let y = 32; y < H; y += 64) for (let x = (y % 128 ? 32 : 64); x < W; x += 64) { g.fillStyle = c2; g.beginPath(); g.ellipse(x, y, 7, 11, .3, 0, 7); g.fill(); }
      rect(c3, 0, 0, 34, H); rect(c3, W - 34, 0, 34, H); rect('#f4fff0', 34, 0, 8, H); rect('#f4fff0', W - 42, 0, 8, H);
    } else if (theme.pattern === 'planks') {
      for (let y = 0; y < H; y += 32) { rect(y / 32 % 2 ? c2 : c1, 0, y, W, 32); rect(c3, 0, y, W, 3); for (const x of [20, W - 26]) rect(c3, x, y + 13, 6, 6); }
    } else if (theme.pattern === 'ice') {
      for (let i = 0; i < 90; i++) rect(i % 3 ? c3 : c2, (i * 97) % W, (i * 211) % H, 2 + i % 5, 20 + (i * 13) % 70);
    } else if (theme.pattern === 'checker') for (let y = 0; y < 16; y++) for (let x = y % 2; x < 8; x += 2) rect(c2, x * 32, y * 32, 32, 32);
    else {
      for (let y = 0; y < H; y += 128) { rect(c2, 0, y, W, 64); rect('rgba(255,255,255,.55)', 0, y + 64, W, 4); }
      rect(c3, 30, 0, 14, H); rect(c3, W - 44, 0, 14, H);
    }
    // Moulded panel seams and a darker, wetter middle.
    for (let y = 0; y < (theme.pattern === 'park' ? 0 : H); y += 128) { rect('rgba(0,0,0,.22)', 0, y, W, 3); rect('rgba(255,255,255,.35)', 0, y + 3, W, 3); }
    const shade = g.createLinearGradient(0, 0, W, 0);
    shade.addColorStop(0, 'rgba(255,255,255,.28)'); shade.addColorStop(.5, theme.pattern === 'park' ? 'rgba(0,30,70,0)' : 'rgba(0,30,70,.22)'); shade.addColorStop(1, 'rgba(255,255,255,.28)');
    g.fillStyle = shade; g.fillRect(0, 0, W, H);
  });
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const NOISE_GLSL = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

// ---- land: lumpy hills, mountains and islands, coloured by height
const hash2 = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
function bumps(x, z) {                                   // smooth value noise, 0..1
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const rough = (x, z) => bumps(x, z) * .6 + bumps(x * 2.3 + 5, z * 2.3) * .28 + bumps(x * 5.1, z * 5.1 + 9) * .12;
// A disc with shape: height(k, a, x, z) and reach(a) round the rim, painted by colour(k, y, x, z); k runs 0 centre to 1 rim.
function landGeo(rings, sides, height, reach, colour) {
  const pos = [], col = [], idx = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) {
    const k = i / rings, a = j % sides / sides * Math.PI * 2, r = k * reach(a), x = Math.cos(a) * r, z = Math.sin(a) * r, y = height(k, a, x, z);
    pos.push(x, y, z);
    const c = colour(k, y, x, z);
    col.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + 1, c = a + sides + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const shade = (hex, k) => new THREE.Color(hex).offsetHSL(0, 0, k);
// A mountain one unit across and one high, with ridges down its sides.
function peakGeo(seed, low, rock, cap) {
  const ridge = a => 1 + (rough(Math.cos(a) * 2.6 + seed, Math.sin(a) * 2.6) - .5) * .9;
  const L = new THREE.Color(low), R = new THREE.Color(rock), C = new THREE.Color(cap);
  return landGeo(16, 40, (k, a, x, z) => Math.max(0, Math.pow(1 - k, 1.45) + (rough(x * 5 + seed, z * 5) - .5) * .3 * Math.min(1, k * 4) * (1 - k * .6)), a => ridge(a),
    (k, y, x, z) => {
      const h = y + (rough(x * 9, z * 9 + seed) - .5) * .18;
      return (h > .56 ? C : h > .24 ? R : L).clone().offsetHSL(0, 0, (rough(x * 14, z * 14) - .5) * .1);
    });
}
// A low island one unit across: beach, then grass rising to a knoll, with an uneven shore.
function isleGeo(seed, sand, grass, dark) {
  const S = new THREE.Color(sand), G = new THREE.Color(grass), D = new THREE.Color(dark);
  return landGeo(12, 32, (k, a, x, z) => k > .97 ? -.08 : k > .74 ? .07 * (1 - k) / .26 + .01 : .07 + (1 - (k / .74) ** 2) * (.25 + rough(x * 3 + seed, z * 3) * .45),
    a => .75 + rough(Math.cos(a) * 2 + seed, Math.sin(a) * 2) * .6,
    (k, y, x, z) => (k > .72 ? S : rough(x * 6 + seed, z * 6) > .55 ? D : G).clone().offsetHSL(0, 0, (rough(x * 11, z * 11) - .5) * .09));
}

function buildScene(T, time, theme, sky, world = WORLDS[0]) {
  const { N, pts, length, coins, kick, ramps, boosts, buoys, at, surface, rand, minY } = T;
  if (world.floor) theme = world.floor;                 // a place of its own paints its own run
  const group = new THREE.Group(), owned = [];
  const own = x => { owned.push(x); return x; };
  group.userData.dispose = () => owned.forEach(x => x.dispose());
  const linear = (hex, k = 1) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace).multiplyScalar(k);
  const white = new THREE.Color(0xffffff), accent = new THREE.Color(theme.colors[2] === 0xffffff ? theme.colors[0] : theme.colors[2]);
  const shiny = (opts = {}) => own(new THREE.MeshStandardMaterial({ roughness: .32, metalness: .05, envMapIntensity: .55, ...opts }));
  const matte = c => own(new THREE.MeshLambertMaterial({ color: c }));
  const add = (geo, mat) => { own(geo); const m = new THREE.Mesh(geo, mat); group.add(m); return m; };

  // A sheet swept down the slide: radius(a) sets its shape round the pipe.
  function sheet(from, to, a0, a1, seg, lift, { uv, color, sa } = {}) {
    const pos = [], uvs = [], col = [], extra = [], idx = [];
    for (let i = from; i <= to; i++) for (let j = 0; j <= seg; j++) {
      const a = a0 + (a1 - a0) * j / seg, v = surface(i * STEP, a, lift);
      pos.push(v.x, v.y, v.z);
      if (uv) uvs.push(j / seg, i * STEP / 24);
      if (color) { const c = color(i, j); col.push(c.r, c.g, c.b); }
      if (sa) extra.push(i * STEP, a);
    }
    for (let i = 0; i < to - from; i++) for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (sa) g.setAttribute('sa', new THREE.Float32BufferAttribute(extra, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // The fat rounded lip along the top of each wall.
  function lip(from, to, side) {
    const round = 8, pos = [], col = [], idx = [];
    for (let i = from; i <= to; i++) {
      const F = at(i * STEP), centre = surface(i * STEP, side * RIM, -.5);
      const c = (i >> 1) % 2 ? white : accent;
      for (let j = 0; j <= round; j++) {
        const t = j / round * Math.PI * 2, v = centre.clone().addScaledVector(F.right, Math.cos(t) * .6).addScaledVector(F.up, Math.sin(t) * .6);
        pos.push(v.x, v.y, v.z);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < to - from; i++) for (let j = 0; j < round; j++) {
      const a = i * (round + 1) + j, b = a + 1, c = a + round + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function cap(from, to, side) {
    const pos = [], idx = [];
    for (let i = from; i <= to; i++) for (const lift of [0, -1]) { const v = surface(i * STEP, side * RIM, lift); pos.push(v.x, v.y, v.z); }
    for (let i = 0; i < to - from; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // Water: a see-through sheet with ripples, foam running downhill and the sun glinting off it.
  const water = own(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tint: { value: new THREE.Color() }, skyc: { value: new THREE.Color() }, thick: { value: 1 } }]),
    vertexShader: `attribute vec2 sa; uniform float uTime; varying vec2 vSA; varying vec3 vW;
      #include <fog_pars_vertex>
      void main() {
        vSA = sa;
        vec3 p = position;
        p.y += sin(sa.x * 1.3 - uTime * 9. + sa.y * 5.) * .09 + sin(sa.x * .6 - uTime * 6. - sa.y * 9.) * .07
             + sin(sa.x * 3.1 - uTime * 17. + sa.y * 13.) * .03;
        vW = (modelMatrix * vec4(p, 1.)).xyz;
        vec4 mvPosition = viewMatrix * vec4(vW, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime, thick; uniform vec3 tint, skyc; varying vec2 vSA; varying vec3 vW;
      #include <fog_pars_fragment>
      ${NOISE_GLSL}
      void main() {
        vec2 q = vec2(vSA.x * .55 - uTime * 7., vSA.y * 5.);
        float n = noise(q), m = noise(q * 2.7 + vec2(-uTime * 5., 3.)), fine = noise(q * 6.5 + vec2(-uTime * 11., 9.));
        vec3 nor = normalize(vec3((n - .5) * .8 + (fine - .5) * .6, 1., (m - .5) * .8 + (fine - .5) * .5)), eye = normalize(cameraPosition - vW);
        float fres = pow(1. - clamp(dot(nor, eye), 0., 1.), 3.);
        float spec = max(dot(reflect(-normalize(vec3(.35, .65, -.4)), nor), eye), 0.);
        float glint = pow(spec, 90.) * 1.6 + pow(spec, 16.) * .18;
        // long foam streaks, broken into bubbles, and froth along both walls
        float streak = smoothstep(.6, .86, noise(vec2(vSA.x * .22 - uTime * 5., vSA.y * 14.)) * .65 + m * .5) * (.55 + fine * .8);
        float edge = smoothstep(.5, .68, abs(vSA.y) + (n - .5) * .18 + (fine - .5) * .1) * (.65 + fine * .6);
        // bright net of light dancing on the bed under the water
        vec2 w = vec2(vSA.x * .9 - uTime * 4.5, vSA.y * 7.) + vec2(m, n) * 1.4;
        float net = pow(1. - abs(noise(w) - noise(w * 1.7 + 4.2)), 9.);
        vec3 c = mix(tint * .62, tint * 1.3, smoothstep(.15, .85, n * .7 + m * .3));
        c = mix(c, skyc, fres * .65) + net * .22;
        c = mix(c, vec3(1.), clamp(streak * .38 + edge * .65, 0., 1.)) + glint * .6;
        gl_FragColor = vec4(c, clamp(.4 + fres * .25 + streak * .2 + edge * .25 + glint * .6, 0., .9) * thick);
        #include <fog_fragment>
      }`,
  }));
  water.uniforms.uTime = time;
  water.uniforms.thick.value = theme.clear || 1;      // thinner where the floor is the show
  water.uniforms.tint.value.copy(linear(theme.water || 0x2fc0ff));
  water.uniforms.skyc.value.copy(linear(sky.low));

  const paint = shiny({ map: own(slideTexture(theme)), side: THREE.DoubleSide });
  const shell = shiny({ color: new THREE.Color(theme.colors[0]).multiplyScalar(.6), side: THREE.DoubleSide, roughness: .5 });
  const trim = shiny({ vertexColors: true, roughness: .25 });
  const glass = own(new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.colors[0]).lerp(white, .45), transparent: true, opacity: .3, roughness: .05, side: THREE.DoubleSide, depthWrite: false }));
  const hoops = [];
  const steel = own(new THREE.MeshStandardMaterial({ color: 0xcdd3dc, roughness: .25, metalness: .7, side: THREE.DoubleSide }));
  for (let i = 0; i < N;) {
    let j = i + 1;
    while (j < N && pts[j].tube === pts[i].tube && j - i < 40) j++;
    add(sheet(i, j, -RIM, RIM, 20, 0, { uv: true }), paint);
    add(sheet(i, j, -RIM, RIM, 20, -1), shell);
    add(lip(i, j, -1), trim);
    add(lip(i, j, 1), trim);
    add(cap(i, j, -1), shell);
    add(cap(i, j, 1), shell);
    if (pts[i].tube) {
      add(sheet(i, j, RIM, Math.PI * 2 - RIM, 20, 0), glass).renderOrder = 3;
      for (let k = i; k <= j; k += 3) hoops.push(k * STEP);
    }
    if (!world.floor) add(sheet(i, j, -.68, .68, 12, .22, { sa: true }), water).renderOrder = 1;
    if (world.rails) for (const a of [-.55, .55]) add(sheet(i, j, a - .035, a + .035, 2, .3), steel);
    i = j;
  }

  // Joints bolted round the outside every 24 m.
  const joints = [];
  for (let i = 4; i < N; i += 8) joints.push(i);
  const dummy = new THREE.Object3D();
  const many = (geo, mat, list, setup, colorOf) => {
    if (!list.length) return null;
    own(geo);
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    const c = new THREE.Color();
    list.forEach((item, i) => {
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      setup(dummy, item, i);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (colorOf) m.setColorAt(i, c.set(colorOf(item, i)));
    });
    m.frustumCulled = false;
    own(m);
    group.add(m);
    return m;
  };
  const PARTY = [0xff5c8a, 0xffd23f, 0x4cc38a, 0x4cc3e0, 0x9b6bff, 0xff8a3d];
  const forward = s => at(s).fwd;
  const facing = lift => (d, item) => { d.position.copy(surface(item.s, item.a, lift)); d.lookAt(d.position.clone().add(forward(item.s))); };

  const rib = new THREE.TorusGeometry(HALF + 1.05, .38, 8, 32, RIM * 2);
  rib.rotateZ(-Math.PI / 2 - RIM);
  many(rib, shiny({ color: 0xf4f7fb }), joints, (d, i) => { d.position.copy(surface(i * STEP, Math.PI, HALF)); d.lookAt(d.position.clone().add(forward(i * STEP))); });

  // A ring you have just swum through would fill the screen, so rings vanish when they get that near the camera.
  const nearFade = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n  if (vFogDepth < 10.) discard;'); }; return own(m); };

  // Tube ribs, boost rings, buoys, ramps.
  many(new THREE.TorusGeometry(HALF + .05, .22, 8, 40), shiny({ color: accent }), hoops, (d, s) => { d.position.copy(surface(s, Math.PI, HALF)); d.lookAt(d.position.clone().add(forward(s))); });
  const rings = [
  many(new THREE.TorusGeometry(1.25, .22, 12, 32), nearFade(new THREE.MeshBasicMaterial({ color: 0xffe95c })), boosts, facing(1.3)),
  many(new THREE.TorusGeometry(1.25, .55, 8, 32), nearFade(new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: .3, depthWrite: false })), boosts, facing(1.3))];
  const gone = new THREE.Matrix4().makeScale(0, 0, 0);
  // A hoop someone has swum through is gone for everybody.
  group.userData.takeRing = i => rings.forEach(m => { if (m) { m.setMatrixAt(i, gone); m.instanceMatrix.needsUpdate = true; } });
  many(new THREE.SphereGeometry(.8, 20, 14), shiny({ color: 0xff4040 }), buoys, (d, b) => d.position.copy(surface(b.s, b.a, .7)));
  many(new THREE.TorusGeometry(.8, .24, 10, 24), shiny(), buoys, (d, b) => { d.position.copy(surface(b.s, b.a, .7)); d.rotation.x = Math.PI / 2; });
  many(new THREE.ConeGeometry(.25, .7, 10), shiny({ color: 0xffd23f }), buoys, (d, b) => d.position.copy(surface(b.s, b.a, 1.7)));
  const gold = many(new THREE.CylinderGeometry(.55, .55, .14, 20).rotateX(Math.PI / 2), shiny({ color: 0xffc81e, metalness: .6, roughness: .25, emissive: 0x6b4a00 }), coins, (d, c) => {
    d.position.copy(surface(c.s, c.a, .9));
    d.lookAt(d.position.clone().add(at(c.s).fwd));
  });
  group.userData.takeCoin = i => { gold.setMatrixAt(i, gone); gold.instanceMatrix.needsUpdate = true; };
  // Each ramp is one smooth sheet from wall to wall that curls up to a bright lip.
  for (const s of ramps) {
    const rows = 10, cols = 28, pos = [], col = [], idx = [], lip = [];
    const point = (u, j) => {
      const d = s - KICK_LONG * (1 - u), a = -RIM + 2 * RIM * j / cols;
      return surface(d, a, .12).addScaledVector(at(d).up, kick(d));
    };
    const blue = new THREE.Color(0x1f8fe0), white = new THREE.Color(0xf4fbff), gold = new THREE.Color(0xffd23f);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      // Arrows pointing up the ramp; flat colour per tile so the edges stay crisp.
      const c = i === rows - 1 ? gold : (i + Math.abs(j - (cols - 1) / 2) * .5 | 0) % 4 < 2 ? blue : white;
      const quad = [point(i / rows, j), point(i / rows, j + 1), point((i + 1) / rows, j), point((i + 1) / rows, j + 1)];
      const n = pos.length / 3;
      for (const v of quad) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, shiny({ vertexColors: true, side: THREE.DoubleSide })));
    for (let j = 0; j <= cols; j++) lip.push(point(1, j));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip), 60, .28, 10), shiny({ color: 0xffd23f })));
  }

  const ground = minY - 30;                 // the sea

  // Toys and islands floating beside the course, never in the way of it.
  const spotsBy = [[], [], [], []];
  for (let i = 9, n = 0; i < N; i += 9) {
    const q = pts[i], side = rand() < .5 ? -1 : 1, off = 17 + rand() * 26;
    const p = q.p.clone().addScaledVector(q.right, side * off);
    p.y += rand() * 18 - 12;
    if (pts.some(o => o.p.distanceToSquared(p) < 190)) continue;
    spotsBy[n++ % 4].push({ p, r: 2.6 + rand() * 2.4, turn: rand() * 7 });
  }
  // Another place: its own things, on islands beside the course and dotted over the ground far below.
  const shapes = {
    ball: () => new THREE.SphereGeometry(1, 16, 12), dome: () => new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    box: () => new THREE.BoxGeometry(1, 1, 1), rod: () => new THREE.CylinderGeometry(1, 1, 1, 10), cone: () => new THREE.ConeGeometry(1, 1, 14),
    loop: () => new THREE.TorusGeometry(1, .14, 8, 28),
  };
  const mats = {}, mat = c => mats[c] || (mats[c] = matte(c));
  const prop = (name, list) => {
    for (const [shape, colour, at_, size, turn = [0, 0, 0]] of PROPS[name]) {
      const [sx, sy, sz] = Array.isArray(size) ? size : [size, size, size];
      many(shapes[shape](), mat(colour), list, (d, o) => {
        const cos = Math.cos(o.turn), sin = Math.sin(o.turn);
        d.position.set(o.p.x + (at_[0] * cos + at_[2] * sin) * o.r, o.p.y + at_[1] * o.r, o.p.z + (at_[2] * cos - at_[0] * sin) * o.r);
        d.rotation.set(turn[0], turn[1] + o.turn, turn[2], 'YXZ');
        d.scale.set(sx * o.r, sy * o.r, sz * o.r);
      });
    }
  };
  const spread = (n, r0, r1) => Array.from({ length: n }, () => {
    const a = rand() * Math.PI * 2, d = r0 + rand() * (r1 - r0);
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 8 + rand() * 22, y: rand() };
  });
  if (world.floor) {
    const spots = spotsBy.flat(), painted = own(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const top = shade(world.ground, 0), patch = shade(world.ground, -.07), dirt = new THREE.Color(world.ground).multiplyScalar(.75).offsetHSL(0, 0, .02);
    for (let v = 0; v < 3; v++) {
      const some = spots.filter((_, i) => i % 3 === v);
      // the top stays flat in the middle for the things standing on it
      many(landGeo(8, 28, (k, a, x, z) => k > .97 ? -.22 : -(k ** 4) * .06, a => 1.25 + rough(Math.cos(a) * 2 + v * 7, Math.sin(a) * 2) * .55,
        (k, y, x, z) => (k > .9 ? dirt : rough(x * 3 + v, z * 3) > .55 ? patch : top)), painted, some, (d, o) => { d.position.copy(o.p); d.scale.setScalar(o.r); });
      many(landGeo(10, 28, (k, a, x, z) => -.14 - (1 - k) ** 1.3 * (1.5 + rough(x * 4 + v, z * 4) * .9), a => 1.2 + rough(Math.cos(a) * 2 + v * 7, Math.sin(a) * 2) * .5,
        (k, y, x, z) => dirt.clone().offsetHSL(0, 0, (rough(y * 4, x * 5) - .6) * .22)),
        own(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })), some, (d, o) => { d.position.copy(o.p); d.scale.setScalar(o.r); });
    }
    spotsBy.forEach((list, k) => prop(world.props[k], list));
    const swell = (x, z) => (rough(x / 110 + 3, z / 110) - .45) * 34 * Math.min(1, Math.hypot(x, z) / 120);
    const floor = add(landGeo(110, 128, (k, a, x, z) => swell(x, z), () => 1700, (k, y, x, z) => {
      const n = rough(x / 45, z / 45 + 8);
      return (n > .58 ? patch : n < .4 ? shade(world.ground, .05) : top).clone().offsetHSL(0, 0, y * .0025);
    }), painted);
    floor.position.y = ground;
    const below = spread(90, 40, 620).map((o, k) => ({ p: new THREE.Vector3(o.x, ground + swell(o.x, o.z), o.z), r: 7 + o.y * 12, turn: o.y * 40, k: k % 4 }));
    world.props.forEach((name, k) => prop(name, below.filter(o => o.k === k)));
    const far = spread(40, 800, 1150);
    for (let v = 0; v < 3; v++) many(peakGeo(v * 13 + 1, shade(world.hills, -.07), world.hills, shade(world.hills, .2)), painted, far.filter((_, i) => i % 3 === v),
      (d, o) => { d.position.set(o.x, ground - 4, o.z); d.scale.set(o.r * 10, o.r * 7, o.r * 10); d.rotation.y = o.y * 7; });
  } else {
  const [isles, airships, ducks, balls] = spotsBy;
  const put = (dy, sx, sy = sx, sz = sx) => (d, o) => { d.position.copy(o.p); d.position.y += dy * o.r; d.scale.set(sx * o.r, sy * o.r, sz * o.r); };
  const sandy = shiny({ color: 0xf6d98f, roughness: .9 }), leaf = matte(0x2fbf62), trunk = matte(0xa6713d);
  const painted = own(new THREE.MeshLambertMaterial({ vertexColors: true }));
  many(isleGeo(2, 0xf6d98f, 0x52c463, 0x35a552), painted, isles, put(.05, 1.5, .8, 1.5));
  many(landGeo(10, 28, (k, a, x, z) => -((1 - k) ** 1.3) * (1.6 + rough(x * 4, z * 4)), a => .75 + rough(Math.cos(a) * 2 + 2, Math.sin(a) * 2) * .6,
    (k, y, x, z) => new THREE.Color(0x9b7653).offsetHSL(0, 0, (rough(y * 4, x * 5) - .6) * .25)),
    own(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })), isles, put(-.02, 1.5));
  many(new THREE.CylinderGeometry(.08, .15, 1.6, 8), trunk, isles, put(.9, 1.2));
  const frond = new THREE.SphereGeometry(1, 12, 6);
  frond.scale(1, .1, .3); frond.translate(.8, 0, 0);
  for (let k = 0; k < 5; k++) many(frond.clone(), leaf, isles, (d, o) => { put(1.9, .95)(d, o); d.rotation.set(0, o.turn + k * 1.26, -.3, 'YXZ'); });
  many(new THREE.SphereGeometry(1, 24, 18), shiny(), airships, put(1.2, 1, 1.15, 1), (o, i) => PARTY[i % 6]);
  many(new THREE.TorusGeometry(1, .09, 8, 32), shiny(), airships, (d, o) => { put(1.2, 1.01)(d, o); d.rotation.x = Math.PI / 2; });
  for (const a of [0, Math.PI / 2]) many(new THREE.TorusGeometry(1, .07, 8, 40), shiny(), airships, (d, o) => { put(1.2, 1, 1.15, 1)(d, o); d.rotation.y = a + o.turn; });
  many(new THREE.BoxGeometry(.45, .35, .45), trunk, airships, put(-.35, 1));
  const yellow = shiny({ color: 0xffd42a, roughness: .25 });
  many(new THREE.SphereGeometry(1, 24, 18), yellow, ducks, put(0, 1.2, .8, 1.4));
  many(new THREE.SphereGeometry(1, 24, 18), yellow, ducks, (d, o) => { put(1, .65)(d, o); d.position.x += Math.sin(o.turn) * o.r * .8; d.position.z += Math.cos(o.turn) * o.r * .8; });
  many(new THREE.ConeGeometry(.35, .7, 12), shiny({ color: 0xff7b1c }), ducks, (d, o) => {
    put(.95, 1)(d, o); d.position.x += Math.sin(o.turn) * o.r * 1.6; d.position.z += Math.cos(o.turn) * o.r * 1.6; d.rotation.set(Math.PI / 2, o.turn, 0, 'YXZ');
  });
  const ball = new THREE.SphereGeometry(1, 30, 20).toNonIndexed(), bc = [];
  for (let i = 0; i < ball.attributes.position.count; i += 3) {
    const x = [0, 1, 2].reduce((s, k) => s + ball.attributes.position.getX(i + k), 0), z = [0, 1, 2].reduce((s, k) => s + ball.attributes.position.getZ(i + k), 0);
    const c = new THREE.Color([0xff4040, 0xffffff, 0x2f8fe0, 0xffffff, 0xffd23f, 0xffffff][(Math.atan2(z, x) / (Math.PI * 2) + .5) * 6 % 6 | 0]);
    for (let k = 0; k < 3; k++) bc.push(c.r, c.g, c.b);
  }
  ball.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  many(ball, trim, balls, put(0, .8));

  // The sea far below, with ripples and sparkle.
  const seaMat = own(new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { sea: { value: new THREE.Color() }, skyc: { value: new THREE.Color() } }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main() { vW = (modelMatrix * vec4(position, 1.)).xyz; vec4 mvPosition = viewMatrix * vec4(vW, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 sea, skyc; varying vec3 vW;
      #include <fog_pars_fragment>
      ${NOISE_GLSL}
      void main() {
        vec2 p = vW.xz * .045;
        float a = noise(p + uTime * .25), b = noise(p * 3.1 - uTime * .4);
        vec3 c = mix(sea * .8, sea * 1.25, a);
        c = mix(c, skyc, smoothstep(.55, .95, b) * .35);
        c += smoothstep(.78, .95, noise(p * 9. + uTime) * b + .2) * .5;
        gl_FragColor = vec4(c, 1.);
        #include <fog_fragment>
      }`,
  }));
  seaMat.uniforms.uTime = time;
  seaMat.uniforms.sea.value.copy(linear(sky.sea));
  seaMat.uniforms.skyc.value.copy(linear(sky.low));
  const sea = add(new THREE.CircleGeometry(1700, 48), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = ground;

  const land = spread(60, 60, 600);
  const at0 = (dy, sx, sy = sx, sz = sx, away = 0) => (d, o) => {
    d.position.set(o.x + Math.cos(o.y * 9) * away * o.r, ground + dy * o.r, o.z + Math.sin(o.y * 9) * away * o.r); d.scale.set(sx * o.r, sy * o.r, sz * o.r);
  };
  for (let v = 0; v < 4; v++) many(isleGeo(v * 11 + 3, 0xf3d68c, 0x48b85a, 0x2f9a4c), painted, land.filter((_, i) => i % 4 === v),
    (d, o) => { at0(.02, 1.35, 1.1)(d, o); d.rotation.y = o.y * 20; });
  // palms and boulders on them
  const palm = new THREE.SphereGeometry(1, 10, 6);
  palm.scale(1, .09, .28); palm.translate(.85, 0, 0);
  for (const away of [.18, -.3]) {
    many(new THREE.CylinderGeometry(.035, .065, .8, 7), trunk, land, at0(.85, 1, 1, 1, away));
    for (let k = 0; k < 6; k++) many(palm.clone(), leaf, land, (d, o) => { at0(1.25, .42, .42, .42, away)(d, o); d.rotation.set(0, k * 1.047 + o.y * 5, -.32, 'YXZ'); });
  }
  palm.dispose();
  many(new THREE.IcosahedronGeometry(1, 0), own(new THREE.MeshLambertMaterial({ color: 0x8d8f99, flatShading: true })), land, at0(.16, .17, .13, .2, .6));
  const peaks = spread(40, 800, 1150), far = new THREE.Color(sky.sea).lerp(new THREE.Color(sky.top), .55);
  for (let v = 0; v < 3; v++) many(peakGeo(v * 13 + 1, far.clone().offsetHSL(0, 0, -.08), far, far.clone().lerp(new THREE.Color(0xffffff), .7)), painted, peaks.filter((_, i) => i % 3 === v),
    (d, o) => { d.position.set(o.x, ground - 3, o.z); d.scale.set(o.r * 10, o.r * 8, o.r * 10); d.rotation.y = o.y * 7; });

  }

  // Puffy clouds at many heights.
  const puffs = [];
  for (const o of spread(55, 90, 900)) for (let k = 0; k < 5; k++)
    puffs.push({ x: o.x + (k - 2) * o.r * .65, y: ground + 45 + o.y * (pts[0].p.y - ground) + (k === 2 ? o.r * .22 : 0), z: o.z + rand() * 6, r: o.r * (k === 2 ? .7 : .45 + rand() * .15) });
  many(new THREE.SphereGeometry(1, 14, 10), own(new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: new THREE.Color(sky.low).multiplyScalar(.45), transparent: true, opacity: .93 })),
    puffs, (d, o) => { d.position.set(o.x, o.y, o.z); d.scale.set(o.r, o.r * .62, o.r * .8); });

  // Splash pool, and gates at the start and finish.
  const end = at(length), pool = poolSpot(T).p;
  pool.y -= 2.5;
  add(new THREE.CylinderGeometry(28, 28, 2, 48), shiny({ color: world.pool || 0x35c8ff, roughness: world.floor ? .7 : .05 })).position.copy(pool);
  add(new THREE.TorusGeometry(28.5, 2, 12, 64), shiny({ color: accent })).position.copy(pool).y += 1;
  group.children.at(-1).rotation.x = Math.PI / 2;
  for (const [s, color, text] of [[14, 0x4cc38a, 'FLOATIE FRENZY'], [length - 6, 0xff5c8a, 'FINISH']]) {
    const F = at(s), arch = add(new THREE.TorusGeometry(HALF + .8, .55, 12, 48, Math.PI), shiny({ color }));
    arch.position.copy(surface(s, 0, -.2)).addScaledVector(F.up, 1);
    arch.lookAt(arch.position.clone().add(F.fwd));
    const sign = add(new THREE.PlaneGeometry(9, 1.7), own(new THREE.MeshBasicMaterial({
      map: own(canvasTexture(640, 120, (g, w, h) => {
        g.fillStyle = '#15161a'; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 20) for (const y of [0, h - 20]) { g.fillStyle = (x / 20 + (y ? 1 : 0)) % 2 ? '#fff' : '#111'; g.fillRect(x, y, 20, 20); }
        g.fillStyle = '#fff'; g.font = '900 56px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, w / 2, h / 2 + 2);
      })),
    })));
    sign.position.copy(arch.position).addScaledVector(F.up, HALF + 2.2);
    sign.lookAt(sign.position.clone().sub(F.fwd));
    const back = sign.clone();
    back.rotateY(Math.PI);
    group.add(back);
  }
  if (T.faces?.length) showOff(T.faces);
  // Their faces everywhere: billboards by the run, giant balloon heads and a face on every buoy.
  function showOff(urls) {
    const maps = urls.map(u => RACERS.face(u).tag.map);
    const clear = (p, gap) => !pts.some(o => o.p.distanceToSquared(p) < gap * gap);
    const beside = (s, side, off, up) => { const F = at(s); return F.p.clone().addScaledVector(F.right, side * off).addScaledVector(F.up, up); };
    const head = (k, size, pos) => {
      const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: maps[k % maps.length], alphaTest: .5 })));
      s.position.copy(pos);
      s.scale.set(size, size, 1);
      group.add(s);
      return s;
    };
    for (let s = 55, n = 0; s < length - 30; s += 75, n++) {
      const pos = beside(s, n % 2 ? 1 : -1, 10, 4);
      if (!clear(pos, 7)) continue;
      const board = add(new THREE.CircleGeometry(3.3, 32), own(new THREE.MeshBasicMaterial({ map: maps[n % maps.length], alphaTest: .5, side: THREE.DoubleSide })));
      board.position.copy(pos);
      board.lookAt(pos.clone().sub(at(s).fwd));
      add(new THREE.TorusGeometry(3.3, .3, 8, 40), shiny({ color: 0xffd23f })).position.copy(pos);
      group.children.at(-1).quaternion.copy(board.quaternion);
      add(new THREE.CylinderGeometry(.22, .22, 9, 8), shiny({ color: 0xf4f7fb })).position.copy(pos).y -= 7.6;
    }
    for (let s = 130, n = 0; s < length; s += 190, n++) {
      const pos = beside(s, n % 2 ? -1 : 1, 30, 8);
      if (!clear(pos, 14)) continue;
      const balloon = head(n + 1, 16, pos), y = pos.y;
      balloon.onBeforeRender = () => { balloon.position.y = y + Math.sin(performance.now() / 900 + n) * 1.2; };
      add(new THREE.CylinderGeometry(.08, .08, 14, 6), matte(0x333740)).position.copy(pos).y -= 14.6;
    }
    buoys.forEach((b, n) => head(n, 1.7, surface(b.s, b.a, 2.4)));
  }
  return group;
}

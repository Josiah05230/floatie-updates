// Spray, confetti and made-on-the-spot sounds.
'use strict';
// Droplets that stretch into mist, confetti, and rings where something hits the water.
function makeSpray(scene) {
  const N = 1600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), info = new Float32Array(N * 3); // size, alpha, mist
  const vel = [], life = new Float32Array(N), span = new Float32Array(N), grav = new Float32Array(N), base = new Float32Array(N);
  for (let i = 0; i < N; i++) { vel.push(new THREE.Vector3()); pos[i * 3 + 1] = -1e5; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('info', new THREE.BufferAttribute(info, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexColors: true, uniforms: { scale: { value: 600 } },
    vertexShader: `attribute vec3 info; uniform float scale; varying vec3 vC; varying vec2 vI;
      void main() {
        vC = color; vI = info.yz;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(info.x * scale / max(1., -mv.z), 48.);
      }`,
    fragmentShader: `varying vec3 vC; varying vec2 vI;
      void main() {
        vec2 q = gl_PointCoord * 2. - 1.;
        float d = length(q);
        if (d > 1.) discard;
        float drop = smoothstep(1., .55, d), mist = (1. - d) * (1. - d);
        vec3 c = vC + (1. - vI.y) * smoothstep(.45, .0, length(q + vec2(.3, .35))) * .8;   // a glint on each drop
        gl_FragColor = vec4(c, mix(drop, mist, vI.y) * vI.x);
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  const size = new THREE.Vector2();
  pts.onBeforeRender = (r, sc, cam) => { mat.uniforms.scale.value = r.getDrawingBufferSize(size).y * .5 * cam.projectionMatrix.elements[5]; };
  scene.add(pts);

  const rings = [], ringGeo = new THREE.RingGeometry(.72, 1, 40);
  ringGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 3;
    rings.push({ m, t: 1 });
    scene.add(m);
  }
  let next = 0, ring = 0;
  const c = new THREE.Color();
  function one(p, color, power, push, mist) {
    const i = next++ % N;
    c.set(color);
    pos.set([p.x + (Math.random() - .5) * .8, p.y + .35, p.z + (Math.random() - .5) * .8], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
    vel[i].set(Math.random() - .5, mist ? Math.random() * .35 : .15 + Math.random(), Math.random() - .5).multiplyScalar(mist ? power * .5 : power);
    if (push) vel[i].add(push);
    life[i] = span[i] = (mist ? .55 : .4) + Math.random() * .55;
    grav[i] = mist ? 3 : 16;
    base[i] = mist ? .9 + Math.random() * .9 : .08 + Math.random() ** 2 * .2;
    info[i * 3 + 2] = mist ? 1 : 0;
  }
  return {
    burst(p, n, color = 0xe8fbff, power = 6, push) {
      const party = color === 'party';
      for (let k = 0; k < Math.ceil(n * 1.6); k++) one(p, party ? [0xff5c8a, 0xffd23f, 0x4cc38a, 0x4cc3e0][k % 4] : color, power, push, false);
      if (!party) for (let k = 0; k < n / 4; k++) one(p, color, power, push, true);
    },
    ring(p, quaternion) {
      const r = rings[ring++ % rings.length];
      r.t = 0; r.m.visible = true;
      r.m.position.copy(p).y += .35;
      r.m.quaternion.copy(quaternion);
    },
    tick(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        vel[i].y -= grav[i] * dt;
        vel[i].multiplyScalar(1 - dt * (grav[i] < 5 ? 2.2 : .5));
        pos[i * 3] += vel[i].x * dt; pos[i * 3 + 1] += vel[i].y * dt; pos[i * 3 + 2] += vel[i].z * dt;
        const k = Math.max(0, life[i] / span[i]), mist = info[i * 3 + 2];
        info[i * 3] = base[i] * (mist ? 2 - k : .4 + .6 * k);
        info[i * 3 + 1] = mist ? k * .4 : Math.min(1, k * 2.5);
        if (life[i] <= 0) pos[i * 3 + 1] = -1e5;
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.info.needsUpdate = true;
      for (const r of rings) {
        if (!r.m.visible) continue;
        r.t += dt * 1.8;
        r.m.scale.setScalar(1 + r.t * 5);
        r.m.material.opacity = Math.max(0, 1 - r.t) * .8;
        r.m.visible = r.t < 1;
      }
    },
  };
}

// The foam trail a floatie leaves: a ribbon laid down where it has actually been, spreading and breaking up.
const TRAIL = (() => {
  const N = 48, LIFE = .9;
  let mat = null;
  const material = () => mat ||= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 uva; attribute vec3 tint; varying vec3 vU, vC; varying vec3 vW;
      void main() {
        vU = uva; vC = tint; vW = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying vec3 vU, vC, vW;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float x = abs(vU.x), age = vU.y;                      // across from the middle, and how old
        float n = noise(vW.xz * 2.3 + vW.y) * .65 + noise(vW.xz * 6.) * .35;
        float lines = smoothstep(.42, .72, x) * smoothstep(1., .82, x);   // the two bow waves
        float churn = (1. - smoothstep(.1, .6, x)) * (1. - age * 1.6);
        float foam = smoothstep(age * .75, age * .75 + .22, n) * clamp(lines + churn * .45, 0., 1.);
        float a = (foam * .85 + lines * .2) * (1. - age) * vU.z;
        if (a < .01) discard;
        gl_FragColor = vec4(vC, min(a, .8));
        #include <colorspace_fragment>
      }`,
  });
  return function (scene) {
    const pos = new Float32Array(N * 9), uva = new Float32Array(N * 9), tint = new Float32Array(N * 9), idx = [];
    for (let i = 0; i < N - 1; i++) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uva', new THREE.BufferAttribute(uva, 3));
    geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, material());
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
    const list = [], c = new THREE.Color(), right = new THREE.Vector3(), up = new THREE.Vector3();
    let broken = true;
    return {
      // on: leaving foam this frame. q: which way the floatie sits. width: half width at the floatie.
      update(dt, on, p, q, width, color) {
        for (const s of list) s.age += dt / LIFE;
        while (list.length && list[list.length - 1].age >= 1) list.pop();
        if (!on) broken = true;
        else {
          right.set(1, 0, 0).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q);
          if (list[0] && list[0].p.distanceTo(p) > 12) list.length = 0;           // a shortcut, not a swim
          const head = { p: p.clone(), r: right.clone(), u: up.clone(), age: 0, w: width, a: 1, color };
          if (broken) { if (list[0]) list[0].a = 0; head.a = 0; list.unshift(head); broken = false; }
          else if (!list[1] || list[1].p.distanceTo(p) > .8 || list[0].a === 0) list.unshift(head);
          else list[0] = head;                                                   // the head stays with the floatie
          if (list.length > N) list.length = N;
        }
        for (let i = 0; i < N; i++) {
          const s = list[Math.min(i, list.length - 1)];
          if (!s || i >= list.length) { uva.fill(0, i * 9, i * 9 + 9); if (s) for (let k = 0; k < 3; k++) s.p.toArray(pos, i * 9 + k * 3); continue; }
          const w = s.w * (1 + s.age * 1.7);
          c.set(s.color);
          for (let k = 0; k < 3; k++) {
            const x = k - 1, lift = .34 + x * x * w * w * .085, o = i * 9 + k * 3;   // edges ride up the curve of the slide
            pos[o] = s.p.x + s.r.x * x * w + s.u.x * lift;
            pos[o + 1] = s.p.y + s.r.y * x * w + s.u.y * lift;
            pos[o + 2] = s.p.z + s.r.z * x * w + s.u.z * lift;
            uva[o] = x; uva[o + 1] = s.age; uva[o + 2] = s.a;
            tint[o] = c.r; tint[o + 1] = c.g; tint[o + 2] = c.b;
          }
        }
        geo.attributes.position.needsUpdate = geo.attributes.uva.needsUpdate = geo.attributes.tint.needsUpdate = true;
      },
      dispose() { scene.remove(mesh); geo.dispose(); },
    };
  };
})();

const SOUND = (() => {
  let ctx = null, rush = null, level = 1;        // volume 0..1, set from the settings
  function start() {
    if (ctx) return ctx.resume();
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buf; src.loop = true;
    filter.type = 'lowpass'; gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    rush = { filter, gain };
  }
  function tone(from, to, time, type = 'sine', vol = .18) {
    if (!ctx || !level) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(vol * level, t);
    g.gain.exponentialRampToValueAtTime(.001, t + time);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + time);
  }
  return {
    start,
    // A note at a set moment from now, for music that has to stay on the beat.
    note(freq, wait, time, type = 'sine', vol = .1, to = freq) {
      if (!ctx || !level) return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + Math.max(0, wait);
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(to, t + time);
      g.gain.setValueAtTime(vol * level, t);
      g.gain.exponentialRampToValueAtTime(.001, t + time);
      o.connect(g).connect(ctx.destination);
      o.start(t); o.stop(t + time);
    },
    volume(v) { level = v; if (!v) this.wind(0); },
    wind(speed) {
      if (!rush) return;
      rush.gain.gain.value = level * Math.min(.16, speed * speed / 14000);
      rush.filter.frequency.value = 250 + speed * 30;
    },
    play(e) {
      if (e === 'boost') tone(420, 1300, .3, 'triangle');
      if (e === 'hop') tone(240, 620, .18, 'square', .08);
      if (e === 'land') tone(200, 70, .15);
      if (e === 'bump') tone(140, 50, .2, 'sawtooth', .12);
      if (e === 'swept') tone(320, 60, .45, 'sawtooth', .16);
      if (e === 'splash') tone(500, 60, .6, 'sawtooth', .12);
      if (e === 'snipe') [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, .2, 'triangle'), i * 80));
      if (e === 'coin') tone(1320, 1760, .09, 'square', .05);
      if (e === 'item') [660, 990].forEach((f, i) => setTimeout(() => tone(f, f, .12, 'triangle'), i * 70));
      if (e === 'count') tone(440, 440, .15, 'square', .08);
      if (e === 'go') tone(880, 880, .4, 'square', .1);
    },
  };
})();

// Spray, confetti and made-on-the-spot sounds.
'use strict';
function makeSpray(scene) {
  const N = 500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = [], life = new Float32Array(N);
  for (let i = 0; i < N; i++) { vel.push(new THREE.Vector3()); pos[i * 3 + 1] = -1e5; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const d = dot.getContext('2d'), fade = d.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, '#fff'); fade.addColorStop(.6, 'rgba(255,255,255,.8)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  d.fillStyle = fade; d.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), size: .38, vertexColors: true, transparent: true, opacity: .9, depthWrite: false }));
  pts.frustumCulled = false;
  scene.add(pts);
  let next = 0;
  const c = new THREE.Color();
  return {
    burst(p, n, color = 0xe8fbff, power = 6, base) {
      for (let k = 0; k < n; k++) {
        const i = next++ % N;
        c.set(color === 'party' ? [0xff5c8a, 0xffd23f, 0x4cc38a, 0x4cc3e0][k % 4] : color);
        pos.set([p.x, p.y + .3, p.z], i * 3);
        col.set([c.r, c.g, c.b], i * 3);
        vel[i].set(Math.random() - .5, Math.random() * .9, Math.random() - .5).multiplyScalar(power);
        if (base) vel[i].add(base);
        life[i] = .45 + Math.random() * .5;
      }
    },
    tick(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        vel[i].y -= 14 * dt;
        pos[i * 3] += vel[i].x * dt; pos[i * 3 + 1] += vel[i].y * dt; pos[i * 3 + 2] += vel[i].z * dt;
        if (life[i] <= 0) pos[i * 3 + 1] = -1e5;
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    },
  };
}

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
      if (e === 'splash') tone(500, 60, .6, 'sawtooth', .12);
      if (e === 'snipe') [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, .2, 'triangle'), i * 80));
      if (e === 'item') [660, 990].forEach((f, i) => setTimeout(() => tone(f, f, .12, 'triangle'), i * 70));
      if (e === 'count') tone(440, 440, .15, 'square', .08);
      if (e === 'go') tone(880, 880, .4, 'square', .1);
    },
  };
})();

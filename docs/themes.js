// Slide and sky looks, unlocked by wins. Each phone shows the one its player picked.
'use strict';
const SLIDES = [
  { id: 'park', name: 'Water Park', wins: 0, pattern: 'park', colors: [0xff3d9a, 0x2fb7c9, 0xffd23f], clear: .45 },
  { id: 'lagoon', name: 'Lagoon', wins: 0, pattern: 'stripes', colors: [0x12a7c4, 0x7fe3e8, 0xffd23f] },
  { id: 'candy', name: 'Candy Cane', wins: 0, pattern: 'swirl', colors: [0xff4f6d, 0xffffff, 0xff9db5] },
  { id: 'rainbow', name: 'Rainbow', wins: 2, pattern: 'rainbow', colors: [0xff5c5c, 0xffd23f, 0x9b6bff] },
  { id: 'melon', name: 'Melon', wins: 4, pattern: 'dots', colors: [0xff5a6e, 0x1e1e22, 0x3fae5a] },
  { id: 'checker', name: 'Picnic', wins: 6, pattern: 'checker', colors: [0xd0262e, 0xffffff, 0x2b2f3a] },
  { id: 'lava', name: 'Lava', wins: 9, pattern: 'swirl', colors: [0x2a1010, 0xff6a00, 0xffd23f], water: 0xff7a1a },
  { id: 'gold', name: 'Solid Gold', wins: 18, pattern: 'stripes', colors: [0xd9a520, 0xffe27a, 0xffffff] },
];
const SKIES = [
  { id: 'park', name: 'Golden Hour', wins: 0, top: 0x6db6ee, low: 0xffcfae, sea: 0x35b3d6, light: 1.05 },
  { id: 'day', name: 'Sunny', wins: 0, top: 0x2f8fe0, low: 0xbfeaff, sea: 0x1687c9, light: 1 },
  { id: 'sunset', name: 'Sunset', wins: 1, top: 0x4a2d6e, low: 0xffa45c, sea: 0x7a4a78, light: .85 },
  { id: 'night', name: 'Starry', wins: 3, top: 0x050716, low: 0x1c2a55, sea: 0x0c1c3c, light: .65, stars: true },
  { id: 'cotton', name: 'Cotton Candy', wins: 7, top: 0xff9fd0, low: 0xfff0c9, sea: 0x8fd8e8, light: 1 },
  { id: 'space', name: 'Outer Space', wins: 13, top: 0x000004, low: 0x2a0b45, sea: 0x140828, light: .75, stars: true },
];
const pickLook = (list, id, wins = Infinity) => list.find(x => x.id === id && (x.wins <= wins || owns(x.key))) || list[0];
for (const [kind, list] of [['slide', SLIDES], ['sky', SKIES]]) list.forEach(x => { x.key = kind + ':' + x.id; });

function makeSky(scene, hemi, sun, renderer) {
  const uniforms = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunc: { value: new THREE.Color() }, clouds: { value: 1 }, uTime: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, low, sunc; uniform float clouds, uTime; varying vec3 d;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 v = normalize(d);
        vec3 c = mix(low, top, smoothstep(-.04, .55, v.y));
        float s = max(dot(v, normalize(vec3(.35, .32, -.88))), 0.);
        c += sunc * (smoothstep(.9975, .9985, s) + pow(s, 60.) * .35 + pow(s, 6.) * .12);
        vec2 p = v.xz / (v.y + .22) * 2.2 + uTime * .01;
        float n = noise(p) * .55 + noise(p * 2.3) * .3 + noise(p * 5.1) * .15;
        c = mix(c, mix(low, vec3(1.), .75), smoothstep(.52, .78, n) * smoothstep(0., .18, v.y) * clouds);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  const star = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const v = new THREE.Vector3(Math.random() - .5, Math.random() * .5, Math.random() - .5).normalize().multiplyScalar(1400);
    star.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(star, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.5, sizeAttenuation: false, color: 0xffffff, fog: false }));
  dome.frustumCulled = stars.frustumCulled = false;
  dome.renderOrder = -2; stars.renderOrder = -1;
  scene.add(dome, stars);

  // What the shiny things reflect: this sky with a bright sun in it.
  const pmrem = new THREE.PMREMGenerator(renderer), room = new THREE.Scene(), envs = {};
  const mirror = new THREE.Mesh(dome.geometry, dome.material);
  mirror.scale.setScalar(.01);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  lamp.position.set(4, 9, -8);
  room.add(mirror, lamp);
  return {
    set(sky) {
      // The shader writes colours as they are, so give it the screen values.
      uniforms.top.value.setHex(sky.top, THREE.LinearSRGBColorSpace);
      uniforms.low.value.setHex(sky.low, THREE.LinearSRGBColorSpace);
      uniforms.sunc.value.setHex(sky.stars ? 0xb8c4ff : 0xfff2b0, THREE.LinearSRGBColorSpace);
      uniforms.clouds.value = sky.stars ? 0 : .9;
      stars.visible = !!sky.stars;
      scene.fog.color.setHex(sky.low);
      hemi.intensity = 1.35 * sky.light;
      sun.intensity = 1.9 * sky.light;
      envs[sky.id] ||= pmrem.fromScene(room).texture;
      scene.environment = envs[sky.id];
    },
    follow(p, t = 0) { uniforms.uTime.value = t; dome.position.copy(p); stars.position.copy(p); },
  };
}

// Looks for the mystery boxes and speed hoops. Cosmetic: each phone shows the ones its player picked.
'use strict';

const BOX_STYLES = [
  { id: 'present', name: 'Present', cost: 0 }, { id: 'bubble', name: 'Star Bubble', cost: 120 }, { id: 'gem', name: 'Gem', cost: 180 },
  { id: 'cupcake', name: 'Cupcake', cost: 240 }, { id: 'chest', name: 'Treasure', cost: 400 },
];
const HOOP_STYLES = [
  { id: 'stars', name: 'Star Ring', cost: 0 }, { id: 'donut', name: 'Donut', cost: 150 }, { id: 'rainbow', name: 'Rainbow', cost: 220 },
  { id: 'fire', name: 'Ring of Fire', cost: 320 },
];

// One geometry from many, so a whole style can be drawn instanced.
function weld(list) {
  const pos = [], nor = [], uv = [];
  for (const g of list) {
    const n = g.index ? g.toNonIndexed() : g;
    pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); uv.push(...n.attributes.uv.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}
const roundRing = (count, radius, make) => weld(Array.from({ length: count }, (_, i) => {
  const a = i / count * Math.PI * 2;
  return make(i).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * radius, Math.sin(a) * radius, 0);
}));
function star(r, depth) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + Math.PI / 2, d = i % 2 ? r * .45 : r;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
  }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}
const glossy = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: .25, metalness: .15, emissive: color, emissiveIntensity: .22, ...more });

// A mystery box, about 1.4 across, standing on its own middle. A golden one is the rare find.
function boxMesh(id, gold) {
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const main = gold ? 0xffc81e : 0, trim = gold ? 0xfff3b0 : 0;
  if (id === 'bubble') {
    add(new THREE.SphereGeometry(.85, 24, 16), new THREE.MeshStandardMaterial({ color: main || 0x8fe6ff, roughness: .05, metalness: .3, transparent: true, opacity: .42, depthWrite: false }));
    add(star(.5, .18), glossy(trim || 0xffe14d));
    add(new THREE.SphereGeometry(.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), -.35, .45, .5);
  } else if (id === 'gem') {
    const geo = new THREE.OctahedronGeometry(.85);
    add(geo, glossy(main || 0xa05cff, { flatShading: true, metalness: .5 })).add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffffff })));
    add(new THREE.TorusGeometry(1.05, .06, 8, 32), glossy(trim || 0x6ff0ff)).rotation.x = Math.PI / 2;
  } else if (id === 'cupcake') {
    add(new THREE.CylinderGeometry(.68, .48, .7, 14), glossy(main || 0x8a5a34, { flatShading: true }), 0, -.38);
    [[.62, .05], [.46, .33], [.28, .56]].forEach(([r, y]) => add(new THREE.TorusGeometry(r * .65, r * .42, 10, 20).rotateX(Math.PI / 2), glossy(trim || 0xff8fc4), 0, y));
    add(new THREE.SphereGeometry(.2, 12, 10), glossy(0xe8213b), 0, .86);
  } else if (id === 'chest') {
    const wood = glossy(main || 0x9a5b28), band = glossy(trim || 0xffd23f, { metalness: .6 });
    add(new THREE.BoxGeometry(1.4, .65, .95), wood, 0, -.22);
    add(new THREE.CylinderGeometry(.475, .475, 1.4, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood, 0, .1);
    for (const x of [-.48, .48]) { add(new THREE.BoxGeometry(.16, .68, 1), band, x, -.22); add(new THREE.CylinderGeometry(.5, .5, .16, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), band, x, .1); }
    add(new THREE.BoxGeometry(.26, .32, .1), band, 0, .06, .5);
  } else {
    const paper = glossy(main || 0x8f45ff), ribbon = glossy(trim || 0xffd23f);
    add(new THREE.BoxGeometry(1.1, .95, 1.1), paper, 0, -.12);
    add(new THREE.BoxGeometry(1.24, .26, 1.24), paper, 0, .43);
    add(new THREE.BoxGeometry(.24, 1.24, 1.27), ribbon, 0, .03);
    add(new THREE.BoxGeometry(1.27, 1.24, .24), ribbon, 0, .03);
    for (const s of [-1, 1]) add(new THREE.TorusGeometry(.22, .09, 8, 18), ribbon, s * .22, .76).rotation.z = s * -.6;
  }
  // A soft glow so it reads from far off.
  add(new THREE.SphereGeometry(1.2, 16, 12), new THREE.MeshBasicMaterial({ color: gold ? 0xffd23f : 0xc89bff, transparent: true, opacity: gold ? .35 : .16, side: THREE.BackSide, depthWrite: false }));
  return g;
}

// The layers of a speed hoop as [geometry, material], facing down the slide.
function hoopParts(id) {
  const flat = (color, more) => new THREE.MeshBasicMaterial({ color, ...more });
  const halo = color => [new THREE.TorusGeometry(1.35, .5, 8, 32), flat(color, { transparent: true, opacity: .24, depthWrite: false })];
  if (id === 'donut') {
    const sprinkle = turn => weld([-.4, .4].map(z => roundRing(9, 1.3, i => new THREE.BoxGeometry(.1, .3, .1).rotateZ(i * 1.9 + turn).translate(Math.sin(i * 2.6 + turn) * .17, Math.cos(i * 2.6 + turn) * .14, z))));
    return [[new THREE.TorusGeometry(1.3, .34, 14, 32), flat(0xd99a4e)], [weld([-.12, .12].map(z => new THREE.TorusGeometry(1.3, .29, 14, 32).translate(0, 0, z))), flat(0xff7fbf)],
      [sprinkle(0), flat(0xffffff)], [sprinkle(1), flat(0x5fe0ff)], [sprinkle(2.3), flat(0xffe14d)]];
  }
  if (id === 'rainbow') return [...[0xff4d5e, 0xffa53a, 0xffe14d, 0x52d273, 0x47b8ff, 0xa06bff].map((c, i) => [new THREE.TorusGeometry(1.6 - i * .13, .075, 8, 40), flat(c)]), halo(0xffffff)];
  if (id === 'fire') {
    const flames = (n, r, h, turn) => roundRing(n, r, i => new THREE.ConeGeometry(.22, h * (i % 2 ? .65 : 1), 8).translate(0, h * .35, 0)).rotateZ(turn);
    return [[new THREE.TorusGeometry(1.3, .18, 10, 32), flat(0xff4a1c)], [flames(18, 1.35, .85, 0), flat(0xff7a1a)], [flames(18, 1.3, .5, .17), flat(0xffe14d)], halo(0xff7a1a)];
  }
  return [[new THREE.TorusGeometry(1.3, .17, 12, 40), flat(0x47e0ff)], [new THREE.TorusGeometry(1.02, .07, 8, 40), flat(0xffffff)],
    [roundRing(8, 1.55, () => star(.34, .14)), flat(0xffe14d)], halo(0x47e0ff)];
}

// Original racers, built from simple shapes. wins = races you must win to unlock.
'use strict';
const RACERS = (() => {
  const mats = {};
  const mat = c => mats[c] || (mats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: .34, envMapIntensity: .6 }));
  const geo = {
    ball: new THREE.SphereGeometry(1, 28, 20),
    cone: new THREE.ConeGeometry(1, 1, 20),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 28),
    box: new THREE.BoxGeometry(1, 1, 1),
    ring: new THREE.TorusGeometry(1, .36, 16, 40),
  };
  // The inflatable: eight panels, every other one white.
  const rings = {};
  const striped = mat('#fff').clone();
  striped.vertexColors = true; striped.roughness = .18;
  function floatRing(color) {
    if (rings[color]) return rings[color];
    const g = new THREE.TorusGeometry(1, .4, 20, 64).toNonIndexed(), p = g.attributes.position, col = [];
    const a = new THREE.Color(color), b = new THREE.Color(0xffffff);
    for (let i = 0; i < p.count; i += 3) {
      const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2), y = p.getY(i) + p.getY(i + 1) + p.getY(i + 2);
      const c = ((Math.atan2(y, x) / (Math.PI * 2) + 1) * 8 | 0) % 2 ? b : a;
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return rings[color] = g;
  }
  function add(g, shape, color, pos, scale, rot) {
    const m = new THREE.Mesh(geo[shape], mat(color));
    m.position.set(...pos);
    m.scale.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
    if (rot) m.rotation.set(...rot);
    g.add(m);
    return m;
  }
  // Models face -z (down the slide); the camera sits at +z behind them.
  const eyes = (g, y, z, gap, r = .09) => [-1, 1].forEach(s => {
    add(g, 'ball', 0xffffff, [s * gap, y, z], r * 1.25);
    add(g, 'ball', 0x14161c, [s * gap, y, z - r * .9], r * .75);
    add(g, 'ball', 0xffffff, [s * gap + r * .25, y + r * .3, z - r * 1.6], r * .22);
    add(g, 'ball', 0xff8fa8, [s * (gap + r * 1.5), y - r * 1.5, z + .04], [r * .65, r * .4, r * .3]);
  });
  const critter = (g, body, head = body) => {
    add(g, 'ball', body, [0, .55, 0], [.45, .5, .4]);
    add(g, 'ball', head, [0, 1.2, -.05], .42);
    [-1, 1].forEach(s => add(g, 'ball', body, [s * .52, .7, 0], [.12, .28, .12], [0, 0, s * .8]));
    [-1, 1].forEach(s => add(g, 'ball', head, [s * .24, .55, -.68], [.14, .13, .2]));
  };
  const build = {
    duck(g) { critter(g, 0xffd42a); add(g, 'cone', 0xff7b1c, [0, 1.12, -.52], [.18, .32, .1], [-1.57, 0, 0]); eyes(g, 1.35, -.38, .16); },
    frog(g) { critter(g, 0x52c24a); [-1, 1].forEach(s => add(g, 'ball', 0x52c24a, [s * .22, 1.57, -.12], .18)); eyes(g, 1.61, -.28, .22, .11); add(g, 'box', 0x1d5b22, [0, 1.12, -.45], [.38, .05, .05]); },
    penguin(g) { critter(g, 0x2b2f3a); add(g, 'ball', 0xffffff, [0, .55, -.14], [.33, .4, .3]); eyes(g, 1.3, -.4, .15); add(g, 'cone', 0xffa01c, [0, 1.13, -.52], [.11, .26, .11], [-1.57, 0, 0]); },
    pig(g) { critter(g, 0xff9db5); add(g, 'cyl', 0xf4708f, [0, 1.13, -.46], [.17, .14, .17], [1.57, 0, 0]); [-1, 1].forEach(s => add(g, 'cone', 0xf4708f, [s * .27, 1.6, -.05], [.14, .25, .1], [0, 0, -s * .4])); eyes(g, 1.32, -.37, .17); },
    corgi(g) { critter(g, 0xe08a35); add(g, 'ball', 0xfff3dd, [0, 1.1, -.35], [.24, .2, .22]); add(g, 'ball', 0x111111, [0, 1.17, -.57], .07); [-1, 1].forEach(s => add(g, 'cone', 0xe08a35, [s * .29, 1.63, 0], [.17, .45, .12], [0, 0, -s * .35])); eyes(g, 1.34, -.37, .16); },
    toast(g) { add(g, 'box', 0xb9742e, [0, .9, 0], [1, 1, .28]); add(g, 'cyl', 0xb9742e, [0, 1.4, 0], [.55, .28, .3], [1.57, 0, 0]); add(g, 'box', 0xf6d698, [0, .92, -.02], [.84, .86, .28]); eyes(g, 1.08, -.17, .18); add(g, 'box', 0xffe95c, [0, 1.42, -.17], [.3, .2, .08], [0, 0, .25]); add(g, 'box', 0x6b3a12, [0, .82, -.17], [.22, .05, .02]); },
    banana(g) { for (let i = -3; i <= 3; i++) add(g, 'ball', 0xffe135, [i * i * .035, 1 + i * .22, 0], .3 - Math.abs(i) * .03); add(g, 'ball', 0x5b3b12, [.3, 1.7, 0], .1); eyes(g, 1.2, -.27, .13); add(g, 'box', 0x111111, [0, 1.2, -.36], [.5, .07, .02]); },
    octopus(g) { add(g, 'ball', 0xa462d8, [0, 1.05, 0], .6); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(g, 'ball', 0x8a48c0, [Math.cos(a) * .55, .42, Math.sin(a) * .55], [.17, .3, .17], [Math.sin(a) * .7, 0, -Math.cos(a) * .7]); } eyes(g, 1.15, -.52, .22, .15); },
    unicorn(g) { critter(g, 0xf7f4ff); add(g, 'cone', 0xffcf3f, [0, 1.78, -.18], [.09, .5, .09], [-.25, 0, 0]); [0xff5c8a, 0xffb13d, 0x4cc3e0, 0x9b6bff].forEach((c, i) => add(g, 'ball', c, [0, 1.55 - i * .2, .3 + i * .05], .17)); eyes(g, 1.28, -.4, .16); },
    teacat(g) { add(g, 'cyl', 0x7fd4e8, [0, .55, 0], [.6, .65, .6]); add(g, 'ring', 0x7fd4e8, [.68, .58, 0], [.2, .2, .35]); add(g, 'ball', 0x8d8f99, [0, 1.2, 0], .45); [-1, 1].forEach(s => add(g, 'cone', 0x8d8f99, [s * .27, 1.66, 0], [.16, .32, .14], [0, 0, -s * .25])); eyes(g, 1.28, -.4, .17, .11); add(g, 'ball', 0xff8fa8, [0, 1.12, -.45], .06); },
    pickle(g) { add(g, 'ball', 0x6f9a2f, [0, 1.05, 0], [.4, .85, .4]); [[.25, 1.5], [-.3, .9], [.28, .7], [-.15, 1.7]].forEach(p => add(g, 'ball', 0x8fba45, [p[0], p[1], -.25], .08)); eyes(g, 1.35, -.38, .15, .11); add(g, 'cyl', 0x222222, [0, 1.9, 0], [.25, .3, .25]); add(g, 'cyl', 0x222222, [0, 1.76, 0], [.42, .05, .42]); },
    cloud(g) { [[0, 1, 0, .5], [.42, .85, 0, .36], [-.42, .85, 0, .36], [.2, 1.35, 0, .34], [-.22, 1.3, 0, .36]].forEach(p => add(g, 'ball', 0xeaf6ff, [p[0], p[1], p[2]], p[3])); eyes(g, 1.1, -.47, .17); [0xff5c5c, 0xffd23f, 0x4cc38a].forEach((c, i) => add(g, 'ring', c, [0, .8, .25], [.85 - i * .11, .85 - i * .11, .2])); },
    // Earned just by playing.
    crab(g) { add(g, 'ball', 0xef4b34, [0, .9, 0], [.6, .45, .45]); [-1, 1].forEach(s => { add(g, 'cyl', 0xef4b34, [s * .18, 1.4, -.1], [.05, .35, .05]); add(g, 'ball', 0xef4b34, [s * .75, 1.15, -.1], [.24, .28, .16]); add(g, 'cone', 0xff7b63, [s * .75, 1.48, -.1], [.09, .25, .09], [0, 0, -s * .3]); }); eyes(g, 1.6, -.12, .18, .11); add(g, 'box', 0x7a1d12, [0, .92, -.45], [.22, .035, .03]); },
    cactus(g) { add(g, 'ball', 0x3f9e55, [0, 1.05, 0], [.38, .8, .38]); [-1, 1].forEach(s => { add(g, 'ball', 0x3f9e55, [s * .48, 1.0, 0], [.22, .12, .14]); add(g, 'ball', 0x3f9e55, [s * .62, 1.22, 0], [.13, .3, .13]); }); add(g, 'ball', 0xff77a8, [0, 1.88, 0], [.17, .11, .17]); eyes(g, 1.32, -.35, .14); },
    burger(g) { add(g, 'ball', 0xd9953f, [0, .68, 0], [.6, .24, .6]); add(g, 'cyl', 0x6b3a1c, [0, .9, 0], [.62, .18, .62]); add(g, 'box', 0xffd23f, [0, 1.0, 0], [.92, .05, .92]); add(g, 'cyl', 0x5fc24a, [0, 1.07, 0], [.66, .07, .66]); add(g, 'ball', 0xe8a750, [0, 1.35, 0], [.6, .36, .6]); eyes(g, 1.42, -.57, .19); },
    robot(g) { add(g, 'box', 0x9fb2c4, [0, .65, 0], [.75, .6, .55]); add(g, 'box', 0xc7d6e3, [0, 1.3, 0], [.85, .62, .6]); add(g, 'cyl', 0x5d6b7a, [0, 1.75, 0], [.04, .3, .04]); add(g, 'ball', 0xff3b30, [0, 1.93, 0], .11); [-1, 1].forEach(s => add(g, 'cyl', 0x5d6b7a, [s * .47, 1.3, 0], [.12, .1, .12], [0, 0, 1.57])); eyes(g, 1.38, -.32, .2, .11); add(g, 'box', 0x2b3440, [0, 1.12, -.31], [.4, .08, .03]); },
    // You: a little swimmer whose head is your selfie (added in make).
    selfie(g) { add(g, 'ball', 0x2f7de1, [0, .62, 0], [.4, .48, .34]); [-1, 1].forEach(s => add(g, 'ball', 0xf0c3a0, [s * .58, .95, 0], [.1, .34, .1], [0, 0, -s * .7])); [-1, 1].forEach(s => add(g, 'ball', 0xf0c3a0, [s * .22, .55, -.66], [.13, .12, .2])); },
    // Secret ones, for a lot of wins.
    goldie(g) { critter(g, 0xffbf1f); add(g, 'cone', 0xff7b1c, [0, 1.12, -.52], [.18, .32, .1], [-1.57, 0, 0]); eyes(g, 1.35, -.38, .16); add(g, 'cyl', 0xffe36b, [0, 1.68, 0], [.25, .16, .25]); for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4; add(g, 'cone', 0xffe36b, [Math.cos(a) * .2, 1.86, Math.sin(a) * .2], [.07, .22, .07]); add(g, 'ball', 0xff3b6b, [Math.cos(a) * .24, 1.68, Math.sin(a) * .24], .045); } },
    axolotl(g) { critter(g, 0xffa8c5); [-1, 1].forEach(s => [0, 1, 2].forEach(i => { add(g, 'ball', 0xe8487f, [s * (.48 + (i === 1 ? .08 : 0)), 1.5 - i * .25, 0], [.24, .065, .065], [0, 0, s * (.6 - i * .6)]); add(g, 'ball', 0xff77a8, [s * (.68 + (i === 1 ? .08 : 0)), 1.64 - i * .39, 0], .09); })); eyes(g, 1.3, -.4, .2, .08); add(g, 'box', 0x8a2b4e, [0, 1.08, -.46], [.22, .035, .03]); },
    dragon(g) { critter(g, 0x1fa88a); add(g, 'ball', 0xffe9a8, [0, .55, -.14], [.32, .4, .3]); [-1, 1].forEach(s => { add(g, 'cone', 0xffe9a8, [s * .2, 1.7, .05], [.09, .4, .09], [.3, 0, -s * .25]); add(g, 'cone', 0x7b4fd6, [s * .72, 1.05, .25], [.4, .8, .06], [0, 0, -s * 1.1]); add(g, 'ball', 0x14161c, [s * .09, 1.15, -.49], .035); }); [0, 1, 2].forEach(i => add(g, 'cone', 0x7b4fd6, [0, 1.62 - i * .3, .28 + i * .1], [.08, .2, .08], [.9, 0, 0])); eyes(g, 1.33, -.4, .17); },
    whale(g) { add(g, 'ball', 0x3f7be0, [0, 1, .05], [.68, .55, .62]); add(g, 'ball', 0xdcecff, [0, .82, -.14], [.55, .34, .52]); [-1, 1].forEach(s => add(g, 'ball', 0x3f7be0, [s * .26, 1.4, .68], [.3, .08, .16], [0, s * .5, s * .35])); eyes(g, 1.18, -.54, .27, .1); [0xff3b30, 0xff9500, 0xffd60a, 0x34c759, 0x0a84ff, 0x5e5ce6].forEach((c, i) => add(g, 'ring', c, [0, 1.4, .15], [.54 - i * .056, .54 - i * .056, .18])); },
  };
  const list = [
    ['duck', 'Quackers', 0, 0xff5c8a], ['frog', 'Ribbit', 0, 0xffb13d], ['penguin', 'Waddles', 0, 0x4cc3e0],
    ['pig', 'Truffle', 1, 0x9b6bff], ['corgi', 'Biscuit', 2, 0x4cc38a], ['toast', 'Toasty', 3, 0xff5c5c],
    ['banana', 'Cool Nana', 5, 0x4c8be0], ['octopus', 'Inky', 7, 0xffd23f], ['unicorn', 'Sparkle', 10, 0xff8fd0],
    ['teacat', 'Teacup Cat', 12, 0xff7b1c], ['pickle', 'Sir Pickle', 15, 0xd0262e], ['cloud', 'Puff', 20, 0x7fd4e8],
    ['crab', 'Pinchy', 0, 0xffd60a, false, 1], ['cactus', 'Spike', 0, 0xff2d92, false, 5],
    ['selfie', 'Selfie', 0, 0x0a84ff, false, 3], ['burger', 'Patty', 0, 0x34c759, false, 15], ['robot', 'Bolts', 0, 0xff9500, false, 30],
    ['goldie', 'King Goldie', 50, 0xffbf1f, true], ['axolotl', 'Axel', 100, 0x00c7be, true],
    ['dragon', 'Sir Dragon', 200, 0x7b4fd6, true], ['whale', 'Rainbow Whale', 500, 0xff2d92, true],
  ].map(([id, name, wins, ring, secret, plays]) => ({ id, name, wins, ring, secret, plays }));
  const byId = Object.fromEntries(list.map(r => [r.id, r]));
  // A face arrives as a small picture; it is rounded off once it has loaded.
  const faces = {};
  function face(url) {
    if (faces[url]) return faces[url];
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    const tex = new THREE.CanvasTexture(c), img = new Image();
    tex.colorSpace = THREE.SRGBColorSpace;
    const f = faces[url] = { ok: false, tag: new THREE.SpriteMaterial({ map: tex, alphaTest: .5 }) };
    f.ready = new Promise(done => {
      img.onload = () => {
        const x = c.getContext('2d');
        x.arc(160, 160, 155, 0, 7); x.save(); x.clip(); x.drawImage(img, 0, 0, 320, 320); x.restore();
        x.lineWidth = 12; x.strokeStyle = '#fff'; x.stroke();
        tex.needsUpdate = true;
        f.ok = true;
        done();
      };
      img.onerror = done;
    });
    img.src = url;
    return f;
  }
  // What they ride. Same size and handling, whatever the shape.
  function ring(g, geometry, material, flat = .8) {
    const m = new THREE.Mesh(geometry, material);
    m.position.y = .36; m.scale.set(.72, .72, flat); m.rotation.x = Math.PI / 2;
    g.add(m);
    return m;
  }
  const valve = g => add(g, 'cyl', 0xffffff, [.5, .62, .52], [.05, .12, .05], [.5, 0, -.5]);
  let torus;
  const rides = [
    { id: 'tube', name: 'Tube', wins: 0, build(g, c) { ring(g, floatRing(c), striped); valve(g); } },
    { id: 'donut', name: 'Donut', wins: 0, plays: 3, build(g, c) {
      torus ||= new THREE.TorusGeometry(1, .4, 16, 48);
      ring(g, torus, mat(0xd99a55));
      ring(g, torus, mat(c), .55).position.y = .47;
      for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; add(g, 'box', [0xffffff, 0xffd23f, 0x4cc3e0, 0x4cc38a][i % 4], [Math.cos(a) * .72, .7, Math.sin(a) * .72], [.17, .05, .05], [0, -a * 3, 0]); }
    } },
    { id: 'duck', name: 'Duck', wins: 1, build(g, c) {
      ring(g, floatRing(0xffd23f), striped);
      add(g, 'ball', 0xffd23f, [0, .78, -.86], .3); add(g, 'cone', 0xff7b1c, [0, .74, -1.2], [.14, .3, .1], [-Math.PI / 2, 0, 0]);
      [-1, 1].forEach(s => add(g, 'ball', 0x14161c, [s * .14, .88, -1.1], .05));
      add(g, 'cone', c, [0, .72, .92], [.2, .4, .2], [.7, 0, 0]);
    } },
    { id: 'sled', name: 'Sled', wins: 3, build(g, c) {
      add(g, 'box', c, [0, .38, .05], [1.25, .14, 1.7]);
      add(g, 'cyl', c, [0, .5, -.8], [.22, 1.25, .22], [0, 0, Math.PI / 2]);
      [-1, 1].forEach(s => { add(g, 'box', 0xcdd3dc, [s * .5, .12, .05], [.09, .09, 1.9]); add(g, 'box', 0x8a5a30, [s * .5, .25, .05], [.07, .2, 1.2]); });
    } },
    { id: 'box', name: 'Cardboard', wins: 0, plays: 8, build(g, c) {
      add(g, 'box', 0xb98a55, [0, .22, 0], [1.4, .12, 1.4]);
      [-1, 1].forEach(s => { add(g, 'box', 0xc99a62, [s * .7, .45, 0], [.08, .45, 1.4]); add(g, 'box', 0xc99a62, [0, .45, s * .7], [1.4, .45, .08]); });
      add(g, 'box', c, [0, .45, .75], [.5, .22, .02]);
    } },
    { id: 'cart', name: 'Coaster Car', wins: 5, build(g, c) {
      add(g, 'box', c, [0, .42, .1], [1.3, .42, 1.45]);
      add(g, 'cyl', c, [0, .42, -.62], [.21, 1.3, .36], [0, 0, Math.PI / 2]);
      add(g, 'box', 0xffd23f, [0, .66, .1], [1.34, .07, 1.47]);
      add(g, 'box', c, [0, .86, .78], [1.1, .55, .14]);
      [-1, 1].forEach(s => [-.5, .6].forEach(z => add(g, 'cyl', 0x222428, [s * .68, .2, z], [.2, .14, .2], [0, 0, Math.PI / 2])));
    } },
    { id: 'saucer', name: 'Saucer', wins: 10, build(g, c) {
      add(g, 'ball', 0xbfc6d2, [0, .36, 0], [1.15, .22, 1.15]);
      add(g, 'ball', c, [0, .25, 0], [.75, .2, .75]);
      for (let i = 0; i < 8; i++) add(g, 'ball', i % 2 ? 0xffd23f : 0x4cc38a, [Math.cos(i * .785) * 1.05, .42, Math.sin(i * .785) * 1.05], .09);
    } },
  ];
  const rideById = Object.fromEntries(rides.map(r => [r.id, r]));
  function make(id, colour, url, ride) {
    const r = byId[id] || list[0];
    const g = new THREE.Group();
    build[r.id](g);
    if (r.id === 'selfie') {
      if (url) {
        // A huge flat head, facing whoever is looking, wobbling like a bobblehead.
        const f = face(url), head = new THREE.Sprite(f.tag);
        head.center.set(.5, .12);                // turns about its chin
        head.position.set(0, .95, 0);
        head.scale.set(1.7, 1.7, 1);
        head.onBeforeRender = () => { f.tag.rotation = Math.sin(performance.now() / 170) * .16; };
        g.add(head);
      } else { add(g, 'ball', 0xf0c3a0, [0, 1.35, 0], .42); eyes(g, 1.4, -.37, .15); }
    }
    (rideById[ride] || rides[0]).build(g, colour ?? r.ring);
    return g;
  }
  // Ring colours a player can pick instead of the racer's own.
  const colours = [0xff3b30, 0xff9500, 0xffd60a, 0x34c759, 0x00c7be, 0x0a84ff, 0x5e5ce6, 0xff2d92, 0x222428];
  // Some racers want wins, some just want you to have played.
  const earned = (r, wins, plays) => r.plays ? plays >= r.plays : wins >= r.wins;
  return { list, byId, make, face, colours, earned, rides, rideById };
})();

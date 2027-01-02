// Original racers and floaties. wins = races you must win to unlock.
'use strict';
const RACERS = (() => {
  // The shapes are built in Blender (tools/models.py) and shipped as packed numbers in models.js.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, envMapIntensity: .6 });
  const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer;
  const linear = Float32Array.from({ length: 256 }, (_, i) => new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r);
  const shapes = {}, tinted = {};
  function shape(name) {
    if (shapes[name]) return shapes[name];
    const m = MODEL_DATA[name], g = new THREE.BufferGeometry(), c = new Uint8Array(bytes(m.c));
    const p = Float32Array.from(new Int16Array(bytes(m.p)), v => v / 4000);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(m.n)), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(c, v => linear[v]), 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(m.i)), 1));
    // Vertices in this one odd colour take the player's colour.
    const own = [];
    for (let i = 0; i < c.length; i += 3) if (c[i] === 255 && c[i + 1] === 0 && c[i + 2] === 254) own.push(i / 3);
    return shapes[name] = { g, own };
  }
  function model(name, colour) {
    const { g, own } = shape(name);
    if (!own.length) return new THREE.Mesh(g, material);
    const key = name + colour;
    if (!tinted[key]) {
      const copy = tinted[key] = g.clone(), c = copy.attributes.color, col = new THREE.Color(colour);
      for (const i of own) c.setXYZ(i, col.r, col.g, col.b);
    }
    return new THREE.Mesh(tinted[key], material);
  }
  // Mix and match: every model is marked body (0), head (1) and hat (2), so each can come from a different rider.
  const pieces = {};
  function piece(name, colour, part) {
    const key = name + colour + part;
    if (!pieces[key]) {
      const g = model(name, colour).geometry, of = new Uint8Array(bytes(MODEL_DATA[name].s)), index = [];
      for (let i = 0, a = g.index.array; i < a.length; i += 3) if (of[a[i]] === part) index.push(a[i], a[i + 1], a[i + 2]);
      const own = pieces[key] = g.clone();
      own.setIndex(index);
    }
    return new THREE.Mesh(pieces[key], material);
  }
  const list = [
    ['duck', 'Quackers', 0, 0xff5c8a], ['frog', 'Ribbit', 0, 0xffb13d], ['penguin', 'Waddles', 0, 0x4cc3e0],
    ['pig', 'Truffle', 1, 0x9b6bff], ['corgi', 'Biscuit', 2, 0x4cc38a], ['toast', 'Toasty', 3, 0xff5c5c],
    ['banana', 'Cool Nana', 5, 0x4c8be0], ['octopus', 'Inky', 7, 0xffd23f], ['unicorn', 'Sparkle', 10, 0xff8fd0],
    ['teacat', 'Teacup Cat', 12, 0xff7b1c], ['pickle', 'Sir Pickle', 15, 0xd0262e], ['cloud', 'Puff', 20, 0x7fd4e8],
    ['crab', 'Pinchy', 0, 0xffd60a, false, 1], ['cactus', 'Spike', 0, 0xff2d92, false, 5],
    ['selfie', 'Selfie', 0, 0x0a84ff, false, 3], ['burger', 'Patty', 0, 0x34c759, false, 15], ['robot', 'Bolts', 0, 0xff9500, false, 30],
    ['goldie', 'King Goldie', 50, 0xffbf1f, true], ['axolotl', 'Axel', 100, 0x00c7be, true],
    ['dragon', 'Sir Dragon', 200, 0x7b4fd6, true], ['whale', 'Rainbow Whale', 500, 0xff2d92, true],
    // Hidden until found. The last entry names the record that finds them.
    ['ghost', 'Boo', 0, 0x8e5cf0, true, 0, ['snipes', 5]], ['alien', 'Zorp', 0, 0x8cf04a, true, 0, ['far', 2000]],
    ['taco', 'Taco Tony', 0, 0xd0262e, true, 0, ['got', 2500]], ['narwhal', 'Nibbles', 35, 0xff8fd0, true],
    ['shark', 'Chompers', 0, 0xffd60a, true, 75], ['sloth', 'Snoozy', 0, 0x4cc38a, true, 150],
  ].map(([id, name, wins, ring, secret, plays, need]) => ({ id, name, wins, ring, secret, plays, need }));
  // Only out of the capsule machine. `odds` is how often each turns up against the others.
  for (const [id, name, ring, odds] of [['chicken', 'Cluck Norris', 0xe8372c, 12], ['potato', 'Spud', 0x9b6bff, 12], ['hotdog', 'Frank', 0x0a84ff, 12],
    ['cow', 'Moo-na', 0xff2d92, 12], ['bee', 'Buzz', 0x00c7be, 10], ['mushroom', 'Fun Guy', 0x34c759, 10], ['swirl', 'Sundae', 0x5e5ce6, 10],
    ['jelly', 'Wobbles', 0xff9500, 6], ['llama', 'Dolly', 0x4cc38a, 6], ['trex', 'Rex', 0xffd60a, 5], ['goldspud', 'GOLDEN SPUD', 0xffbf1f, 2]])
    list.push({ id, name, wins: 0, ring, odds, cap: true });
  // Big coin buys: an old friend at a silly size. Only the look changes.
  for (const [id, name, ring, base, size, cost] of [['tiny', 'Pocket Frog', 0x34c759, 'frog', [.55, .55, .55], 1500],
    ['tall', 'Long Biscuit', 0xff9500, 'corgi', [.85, 1.9, .85], 2000], ['flat', 'Flat Toasty', 0xff5c5c, 'toast', [1.7, .5, 1.5], 2500],
    ['mega', 'MEGA Quackers', 0x0a84ff, 'duck', [1.8, 1.8, 1.8], 3500], ['titan', 'TITAN REX', 0xffbf1f, 'trex', [2, 2, 2], 6000]])
    list.push({ id, name, wins: 0, ring, base, size, cost });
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
  const rides = [
    ['tube', 'Tube', 0], ['donut', 'Donut', 0, 3], ['duck', 'Duck', 1], ['sled', 'Sled', 3], ['box', 'Cardboard', 0, 8], ['cart', 'Coaster Car', 5], ['saucer', 'Saucer', 10], ['banana', 'Banana', 0, 2], ['pizza', 'Pizza', 0, 5], ['toilet', 'Toilet', 1], ['bathtub', 'Bathtub', 2], ['shark', 'Shark', 4], ['rocket', 'Rocket', 7],
  ].map(([id, name, wins, plays]) => ({ id, name, wins, plays }));
  const rideById = Object.fromEntries(rides.map(r => [r.id, r]));
  // Only these are modelled in sections that sit well on each other; the rest are one shape.
  const MIXABLE = ['duck', 'frog', 'penguin', 'pig', 'corgi', 'unicorn', 'axolotl', 'dragon', 'alien', 'shark', 'taco', 'sloth', 'chicken', 'cow', 'bee', 'mushroom', 'trex', 'goldie', 'robot'];
  const canMix = id => MIXABLE.includes(id);
  // `head` travels as "headId.hatId", either empty for the rider's own (a plain id is both).
  const mix = (id, head) => { const [h, t = h] = String(head || '').split('.'); return [canMix(h) ? h : id, canMix(t) ? t : id]; };
  function make(id, colour, url, ride, head) {
    const r = byId[id] || list[0];
    const g = new THREE.Group();
    const ring = colour ?? r.ring;
    const [h, t] = mix(r.id, head);
    if (canMix(r.id) && (h !== r.id || t !== r.id)) g.add(piece(r.id, ring, 0), piece(h, ring, 1), piece(t, ring, 2));
    else {
      const body = model(r.base || r.id, ring);
      if (r.size) { body.scale.set(...r.size); body.position.y = .5 * (1 - r.size[1]); }   // stays sat in the ride
      g.add(body);
    }
    if (r.id === 'selfie') {
      if (url) {
        // A huge flat head, facing whoever is looking, wobbling like a bobblehead.
        const f = face(url), head = new THREE.Sprite(f.tag);
        head.center.set(.5, .12);                // turns about its chin
        head.position.set(0, .95, 0);
        head.scale.set(1.7, 1.7, 1);
        head.onBeforeRender = () => { f.tag.rotation = Math.sin(performance.now() / 170) * .16; };
        g.add(head);
      } else {
        const head = new THREE.Mesh(new THREE.SphereGeometry(.42, 24, 16), new THREE.MeshStandardMaterial({ color: 0xf0c3a0 }));
        head.position.y = 1.35;
        g.add(head);
      }
    }
    g.add(model('ride_' + (rideById[ride] || rides[0]).id, ring));
    return g;
  }
  // Ring colours a player can pick instead of the racer's own.
  const colours = [0xff3b30, 0xff9500, 0xffd60a, 0x34c759, 0x00c7be, 0x0a84ff, 0x5e5ce6, 0xff2d92, 0x222428];
  // Some racers want wins, some just want you to have played.
  const earned = (r, wins, plays, record) => r.cap || r.cost ? false : r.need ? (record?.[r.need[0]] || 0) >= r.need[1] : r.plays ? plays >= r.plays : wins >= r.wins;
  // How heavy a floatie bumps, from how big it is.
  const mass = id => { const s = byId[id]?.size; return !s ? 1 : Math.max(.75, Math.min(1.45, .3 + .7 * Math.cbrt(s[0] * s[1] * s[2]) * (s[0] < 1 && s[1] > 1 ? 1.2 : 1))); };
  return { model, list, byId, canMix, mix, mass, make, face, colours, earned, rides, rideById };
})();

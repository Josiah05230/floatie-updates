// Name banners: the sign over your floatie. Styles open up as you play, a couple are secrets, and one you draw yourself.
'use strict';
const BANNER = (() => {
  const W = 256, H = 64;
  const fill = (x, c) => { x.fillStyle = c; x.fillRect(0, 0, W, H); };
  const grad = (x, ...stops) => { const g = x.createLinearGradient(0, 0, W, 0); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); fill(x, g); };
  const dot = (x, px, py, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
  const list = [
    { id: 'plain', name: 'Plain', paint: x => fill(x, '#1F2125') },
    { id: 'sunset', name: 'Sunset', plays: 1, paint: x => grad(x, '#ff5f6d', '#ffc371') },
    { id: 'waves', name: 'Waves', plays: 3, paint: x => { fill(x, '#1577c9'); for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) dot(x, i * 24 + r * 12, 30 + r * 18, 13, ['#2a92de', '#48aceb', '#7fcdf5'][r]); } },
    { id: 'checks', name: 'Checkers', plays: 8, paint: x => { fill(x, '#eee'); x.fillStyle = '#222'; for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) if ((i + j) & 1) x.fillRect(i * 16, j * 16, 16, 16); } },
    { id: 'draw', name: 'Draw it', plays: 10, paint: x => fill(x, '#fff') },
    { id: 'flames', name: 'Flames', wins: 1, paint: x => { fill(x, '#3a0d0d'); for (const [h, c] of [[52, '#d0262e'], [38, '#ff8c1a'], [22, '#ffd60a']]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= 16; i++) x.lineTo(i * 16, H - (i % 2 ? h : h * .45)); x.lineTo(W, H); x.fill(); } } },
    { id: 'candy', name: 'Candy', plays: 20, paint: x => { fill(x, '#ff7ab8'); x.strokeStyle = '#fff'; x.lineWidth = 14; for (let i = -64; i < W + 64; i += 36) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + 64, 0); x.stroke(); } } },
    { id: 'rainbow', name: 'Rainbow', wins: 10, paint: x => grad(x, '#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#af52de') },
    { id: 'gold', name: 'Solid gold', wins: 25, secret: true, paint: x => { grad(x, '#8a6414', '#ffe27a', '#b98b1f', '#fff3b0', '#9a7218'); for (let i = 0; i < 9; i++) dot(x, 14 + i * 29, i % 2 ? 10 : 54, 3, '#fff'); } },
    { id: 'galaxy', name: 'Galaxy', plays: 50, secret: true, paint: x => { grad(x, '#150b3d', '#4b1d7a', '#0b2a55'); for (let i = 0; i < 60; i++) dot(x, i * 97 % W, i * 53 % H, i % 7 ? 1 : 2.4, '#fff'); } },
  ];
  const byId = Object.fromEntries(list.map(b => [b.id, b]));
  const earned = (b, wins, plays) => (b.wins || 0) <= wins && (b.plays || 0) <= plays;
  const need = b => b.wins ? `${b.wins} win${b.wins > 1 ? 's' : ''}` : `${b.plays} race${b.plays > 1 ? 's' : ''}`;
  const art = url => new Promise(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = url; });

  // The banner with a name on it. `own` is the drawn picture, which arrives a moment later.
  function canvas(id, name, own, changed) {
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d');
    const words = () => {
      x.font = '900 34px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      x.lineWidth = 7; x.strokeStyle = '#000'; x.strokeText(name, W / 2, H / 2 + 2, W - 20);
      x.fillStyle = '#fff'; x.fillText(name, W / 2, H / 2 + 2, W - 20);
    };
    const paint = img => {
      x.save(); x.beginPath(); x.roundRect(0, 0, W, H, 18); x.clip();
      (byId[id] || list[0]).paint(x);
      if (img) x.drawImage(img, 0, 0, W, H);
      x.restore(); words(); changed?.();
    };
    paint();
    if (id === 'draw' && own) art(own).then(img => img && paint(img));
    return c;
  }
  function sprite(id, name, own) {
    let map = null;
    const c = canvas(id, name, own, () => { if (map) map.needsUpdate = true; });
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
    s.scale.set(2.6, .65, 1);
    return s;
  }

  // Draw your own, by finger.
  const el = i => document.getElementById(i), pad = el('ban-pad'), ink = pad.getContext('2d');
  let colour = '#222428', last = null, done = null;
  const blank = () => { ink.fillStyle = '#fff'; ink.fillRect(0, 0, W, H); };
  const spot = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  const line = (a, b) => { ink.strokeStyle = colour; ink.lineWidth = 7; ink.lineCap = 'round'; ink.beginPath(); ink.moveTo(...a); ink.lineTo(...b); ink.stroke(); };
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); last = spot(e); line(last, last); };
  pad.onpointermove = e => { if (!last) return; const to = spot(e); line(last, to); last = to; };
  pad.onpointerup = pad.onpointercancel = () => { last = null; };
  for (const c of ['#222428', '#ffffff', '#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#ff2d92']) {
    const b = Object.assign(document.createElement('button'), { ariaLabel: 'Colour ' + c });
    b.style.background = c;
    b.classList.toggle('sel', c === colour);
    b.onclick = () => { colour = c; for (const o of el('ban-inks').children) o.classList.toggle('sel', o === b); };
    el('ban-inks').append(b);
  }
  const close = () => el('drawer').classList.remove('on');
  el('ban-clear').onclick = blank;
  el('ban-cancel').onclick = close;
  el('ban-use').onclick = () => { close(); done(pad.toDataURL('image/jpeg', .8)); };
  function open(had, use) {
    done = use; blank(); el('drawer').classList.add('on');
    if (had) art(had).then(img => img && ink.drawImage(img, 0, 0, W, H));
  }
  return { list, byId, earned, need, canvas, sprite, open };
})();

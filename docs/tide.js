// Tide Stacker: fit the falling floats together. A full row drains away and raises a rival's water.
// Each phone plays its own board; the host passes the water along.
'use strict';
(() => {
  const W = 9, ROWS = 16;
  const SHAPES = [
    [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]],
    [[0, 0], [1, 0], [2, 0], [0, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]],
  ];
  const COLORS = [0x4fd8ff, 0xffd23f, 0xc06bff, 0xff8a3d, 0x2f7bff, 0x5fe08a, 0xff3d9a, 0x8aa3b5];
  const blocked = (b, cells, x, y) => cells.some(([i, j]) => x + i < 0 || x + i >= W || y + j >= ROWS || y + j >= 0 && b[y + j][x + i] !== null);
  const turn = cells => { const out = cells.map(([i, j]) => [-j, i]), a = Math.min(...out.map(c => c[0])), b = Math.min(...out.map(c => c[1])); return out.map(([i, j]) => [i - a, j - b]); };

  function next(T) {
    const k = Math.random() * SHAPES.length | 0;
    T.piece = { cells: SHAPES[k], color: k, x: 3, y: 0 };
    if (blocked(T.board, T.piece.cells, 3, 0)) { T.piece = null; iAmOut(); }
  }
  function move(dx) {
    const T = race.T, p = T.piece;
    if (p && !blocked(T.board, p.cells, p.x + dx, p.y)) p.x += dx;
  }
  function spin() {
    const T = race.T, p = T.piece;
    if (!p) return;
    const cells = turn(p.cells);
    for (const nudge of [0, -1, 1, -2, 2]) if (!blocked(T.board, cells, p.x + nudge, p.y)) { p.cells = cells; p.x += nudge; return; }
  }
  function settle() {
    const T = race.T, p = T.piece;
    for (const [i, j] of p.cells) T.board[p.y + j][p.x + i] = p.color;
    const kept = T.board.filter(row => row.some(c => c === null || c === 7));
    const full = ROWS - kept.length;
    while (kept.length < ROWS) kept.unshift(Array(W).fill(null));
    T.board = kept;
    if (full) { T.sent += full; SOUND.play('splash'); pop(full > 1 ? `${full} rows!` : 'Splash!', '#bfefff'); }
    next(T);
  }
  // The tide: a row of water pushes the whole stack up.
  function rise() {
    const T = race.T;
    if (T.board[0].some(c => c !== null)) return iAmOut();
    const gap = Math.random() * W | 0;
    T.board.shift();
    T.board.push(Array.from({ length: W }, (_, i) => i === gap ? null : 7));
    if (T.piece && blocked(T.board, T.piece.cells, T.piece.x, T.piece.y)) T.piece.y--;
  }
  const fall = () => {
    const T = race.T, p = T.piece;
    if (!blocked(T.board, p.cells, p.x, p.y + 1)) { p.y++; return true; }
    settle();
    return false;
  };
  const drop = () => { if (race.T.piece) while (fall()); race.T.wait = 0; };
  const playing = () => race && race.live && !race.over && !race.out && race.T?.piece;

  // Slide sideways to move, tap to turn, flick down to drop.
  KIT.touch.tide = {
    down(p) { p.steps = 0; p.t = performance.now(); },
    move(p) {
      if (!playing() || Math.abs(p.dy) > Math.abs(p.dx)) return;
      const want = Math.round(p.dx / 30);
      while (p.steps < want) { move(1); p.steps++; }
      while (p.steps > want) { move(-1); p.steps--; }
    },
    up(p) {
      if (!playing()) return;
      if (p.dy > 60 && p.dy > Math.abs(p.dx)) drop();
      else if (!p.steps && Math.hypot(p.dx, p.dy) < 16) spin();
    },
    key(k) { if (!playing()) return; if (k === 'ArrowLeft') move(-1); else if (k === 'ArrowRight') move(1); else if (k === 'ArrowUp') spin(); else if (k === 'ArrowDown') drop(); },
  };

  function arena() {
    const g = KIT.group();
    KIT.sea(g);
    KIT.add(g, new THREE.BoxGeometry(W, .6, ROWS), KIT.lit(0x0f4d70), 0, -.5);
    const rim = KIT.lit(0xffffff);
    for (const s of [-1, 1]) KIT.add(g, new THREE.BoxGeometry(.3, .8, ROWS), rim, s * (W / 2 + .15), 0);
    KIT.add(g, new THREE.BoxGeometry(W + .6, .8, .3), rim, 0, 0, ROWS / 2 + .15);
    const block = COLORS.map(c => KIT.prop('block', c));
    const blocks = Array.from({ length: W * ROWS + 4 }, () => { const b = block[0].clone(); b.rotation.x = -Math.PI / 2; b.scale.setScalar(.94); g.add(b); return b; });
    Object.assign(g.userData, { blocks, block });
    return g;
  }

  MINI.tide = {
    start(m) {
      miniStart(m, arena());
      race.T = { board: Array.from({ length: ROWS }, () => Array(W).fill(null)), sent: 0, got: 0, wait: 0, age: 0, piece: null };
      next(race.T);
      for (const c of race.cars.values()) c.mesh.scale.setScalar(.5);
      skyDome.set(placeSky(myWorld()));
      $('jump').style.display = 'none';
      pop('Tap turns, flick drops', '#ffffff');
    },
    tick(now, dt) {
      const t = miniClock(now), T = race.T, u = race.group.userData;
      if (playing()) {
        // Pieces fall faster as time goes on, and after a while the tide comes in by itself.
        if ((T.wait += dt) >= Math.max(.16, .75 - t * .004)) { T.wait = 0; fall(); }
        if (t > 40 && (T.age += dt) > Math.max(3, 14 - (t - 40) / 10)) { T.age = 0; rise(); }
        while (T.got < (race.water?.[myId] || 0) && !race.out) { T.got++; rise(); }
      }
      const top = T.board.findIndex(row => row.some(c => c !== null));
      const height = top < 0 ? 0 : ROWS - top;
      if (race.cars.has(myId) && now - race.sent > 150) { race.sent = now; toHost({ t: 'mini', s: [height, T.sent] }); }
      let n = 0;
      const show = (i, j, color) => { const b = u.blocks[n++]; b.visible = true; b.geometry = u.block[color].geometry; b.position.set(i - (W - 1) / 2, 0, j - (ROWS - 1) / 2); };
      T.board.forEach((row, j) => row.forEach((c, i) => { if (c !== null) show(i, j, c); }));
      if (T.piece && !race.out) for (const [i, j] of T.piece.cells) show(T.piece.x + i, T.piece.y + j, T.piece.color);
      while (n < u.blocks.length) u.blocks[n++].visible = false;
      // Everyone's floatie sits along the top, higher up the board the drier they are.
      let k = 0;
      const count = race.cars.size;
      for (const [id, c] of race.cars) {
        const h = id === myId ? height : c.net?.[0] || 0;
        c.mesh.visible = !KIT.dropped(id);
        KIT.stand(c, (k++ - (count - 1) / 2) * Math.min(1.4, W / count), .1, -ROWS / 2 - 2.4 + h / ROWS * 1.4, 0);
      }
      $('speed').textContent = race.live ? `${KIT.left()} left · ${T.sent} sent` : '';
      KIT.over(W / 2 * 1.14 + .3, ROWS / 2 + 5.5, 0, -2.8, .2);
    },
    msg(m) {
      for (const id in m.all) { const c = race.cars.get(id); if (c && id !== myId) c.net = m.all[id]; }
      if (m.x) race.water = m.x.w;
    },
    host(R) {
      R.tide = {};
      for (const e of R.ents.values()) { e.state = [0, 0]; e.sent = 0; R.tide[e.id] = 0; if (e.bot) e.o = { h: 0, wait: 4, taken: 0, sent: 0 }; }
    },
    hostTick(R, now, dt) {
      const t = (now - R.t0) / 1000, all = [...R.ents.values()], water = R.tide;
      for (const e of all) {
        if (e.out || t < 0) continue;
        if (e.bot) {
          const o = e.o;
          while (o.taken < water[e.id]) { o.taken++; o.h++; }
          if ((o.wait -= dt) <= 0) {
            // Piles up as it goes; a good bot clears rows more often.
            o.wait = 2.4 - e.bot.skill;
            o.h += .55 + t / 150;
            if (o.h > 2 && Math.random() < .18 + .14 * e.bot.skill) { o.h -= 2; o.sent++; }
          }
          e.state = [Math.round(o.h), o.sent];
          if (o.h > ROWS) { knockOut(R, e); if (R !== H.race) return; continue; }
        }
        // New rows cleared pour onto someone on another side.
        while (e.sent < (e.state?.[1] || 0)) {
          e.sent++;
          const foes = all.filter(x => x !== e && !x.out && (e.team == null || x.team !== e.team));
          if (foes.length) water[foes[Math.random() * foes.length | 0].id]++;
        }
        e.score = `${e.sent} row${e.sent === 1 ? '' : 's'}`;
      }
      R.extra = { w: water };
    },
  };
})();

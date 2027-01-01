// A selfie, turned into a cartoon face on this phone. It goes to nobody but the friends in your game.
'use strict';
const SELFIE = (() => {
  const N = 128;
  const canvas = () => Object.assign(document.createElement('canvas'), { width: N, height: N });
  // Smooth, brighten, flatten into a few shades, then ink the edges.
  function cartoon(shot) {
    const c = canvas(), x = c.getContext('2d');
    x.filter = 'blur(1.1px) saturate(1.5) brightness(1.08) contrast(1.12)';
    x.drawImage(shot, 0, 0);
    const img = x.getImageData(0, 0, N, N), d = img.data;
    const lum = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) lum[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    const at = (i, j) => lum[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const gx = at(i + 1, j - 1) + 2 * at(i + 1, j) + at(i + 1, j + 1) - at(i - 1, j - 1) - 2 * at(i - 1, j) - at(i - 1, j + 1);
      const gy = at(i - 1, j + 1) + 2 * at(i, j + 1) + at(i + 1, j + 1) - at(i - 1, j - 1) - 2 * at(i, j - 1) - at(i + 1, j - 1);
      const ink = Math.hypot(gx, gy) > 120 ? .3 : 1, p = (j * N + i) * 4;
      for (let k = 0; k < 3; k++) d[p + k] = Math.min(255, Math.round(d[p + k] / 51) * 51) * ink;
    }
    x.putImageData(img, 0, 0);
    return c.toDataURL('image/jpeg', .8);
  }
  // The middle square of a picture, the part inside the circle on screen.
  function square(source, w, h, part, mirror) {
    const c = canvas(), x = c.getContext('2d'), s = Math.min(w, h) * part;
    if (mirror) { x.translate(N, 0); x.scale(-1, 1); }
    x.drawImage(source, (w - s) / 2, (h - s) / 2, s, s, 0, 0, N, N);
    return c;
  }

  const el = id => document.getElementById(id);
  let stream = null, made = null, done = null, turn = 0;
  function stop() {
    turn++;
    if (stream) for (const t of stream.getTracks()) t.stop();
    stream = null;
    el('cam-video').srcObject = null;
  }
  function state(s) {                       // 'live', 'shot' or 'file'
    el('cam-box').hidden = s !== 'live';
    el('cam-shot').hidden = s !== 'shot';
    el('cam-take').hidden = s !== 'live';
    el('cam-use').hidden = el('cam-retake').hidden = s !== 'shot';
    el('cam-open').hidden = s !== 'file';
    el('cam-open').textContent = window.Android ? 'Choose a photo' : 'Open camera';
  }
  function close() { stop(); el('selfie').classList.remove('on'); }
  async function live() {
    stop();
    const mine = turn;
    made = null;
    el('cam-msg').textContent = '';
    state('live');
    try {
      const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      if (mine !== turn) { for (const t of got.getTracks()) t.stop(); return; }
      stream = got;
      el('cam-video').srcObject = got;
      await el('cam-video').play();
    } catch (e) {
      if (mine !== turn) return;
      // No live camera here (a hotspot page, or permission said no): use the camera app or a saved photo.
      const old = window.Android && parseFloat(Android.version()) < 1.4;     // 1.3 cannot open either
      state(old ? 'none' : 'file');
      el('cam-msg').textContent = old ? 'Update the app to take a selfie.' : '';
    }
  }
  function preview(shot) {
    made = cartoon(shot);
    el('cam-shot').src = made;
    stop();
    state('shot');
  }
  el('cam-take').onclick = () => { const v = el('cam-video'); if (v.videoWidth) preview(square(v, v.videoWidth, v.videoHeight, .8, true)); };
  el('cam-retake').onclick = live;
  el('cam-cancel').onclick = close;
  el('cam-use').onclick = () => { const url = made; close(); done(url); };
  el('cam-open').onclick = () => el('cam-file').click();
  el('cam-file').onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => { preview(square(img, img.width, img.height, .75, false)); URL.revokeObjectURL(img.src); };
    img.onerror = () => { el('cam-msg').textContent = 'That picture could not be opened.'; };
    img.src = URL.createObjectURL(file);
    e.target.value = '';
  };
  return { open: use => { done = use; el('selfie').classList.add('on'); live(); }, close };
})();

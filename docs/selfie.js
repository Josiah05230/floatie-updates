// A selfie, used just as taken, as your face. It goes to nobody but the friends in your game.
'use strict';
const SELFIE = (() => {
  const N = 320;
  const canvas = () => Object.assign(document.createElement('canvas'), { width: N, height: N });
  // The middle square of a picture, the part inside the circle on screen.
  function square(source, w, h, part, mirror) {
    const c = canvas(), x = c.getContext('2d'), s = Math.min(w, h) * part;
    if (mirror) { x.translate(N, 0); x.scale(-1, 1); }
    x.drawImage(source, (w - s) / 2, (h - s) / 2, s, s, 0, 0, N, N);
    return c;
  }

  const el = id => document.getElementById(id);
  let stream = null, made = null, done = null, turn = 0, facing = 'user';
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
    el('cam-flip').hidden = s !== 'live';
    // The app's picker only offers saved pictures; a browser can also open the camera app.
    el('cam-open').hidden = s !== 'file' || !!window.Android;
    el('cam-pick').hidden = s === 'shot' || s === 'none';
  }
  function close() { stop(); el('selfie').classList.remove('on'); }
  async function live() {
    stop();
    const mine = turn;
    made = null;
    el('cam-msg').textContent = '';
    state('live');
    try {
      const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (mine !== turn) { for (const t of got.getTracks()) t.stop(); return; }
      stream = got;
      el('cam-video').srcObject = got;
      el('cam-video').style.transform = `scale(${facing === 'user' ? -1.25 : 1.25},1.25)`;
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
    made = shot.toDataURL('image/jpeg', .9);
    el('cam-shot').src = made;
    stop();
    state('shot');
  }
  el('cam-take').onclick = () => { const v = el('cam-video'); if (v.videoWidth) preview(square(v, v.videoWidth, v.videoHeight, .8, facing === 'user')); };
  el('cam-retake').onclick = live;
  el('cam-cancel').onclick = close;
  el('cam-use').onclick = () => { const url = made; close(); done(url); };
  el('cam-flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; live(); };
  el('cam-open').onclick = () => el('cam-file').click();
  el('cam-pick').onclick = () => el('cam-any').click();
  el('cam-file').onchange = el('cam-any').onchange = e => {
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

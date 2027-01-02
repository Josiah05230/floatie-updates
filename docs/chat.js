// Between games: typed messages in the chat, and one-tap reactions (emoji, your racers, selfies) that float up.
'use strict';

const CHAT = (() => {
  const EMOJI = ['😂', '🔥', '😭', '😡', '👍', '🎉', '💦', '👑'];
  const isFace = f => typeof f === 'string' && f.length < 120000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f);
  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const panel = el('div', { className: 'panel', id: 'chat', hidden: true });
  const log = el('div', { id: 'chat-log' }), quick = el('div', { id: 'chat-quick' }), tray = el('div', { id: 'chat-tray' }), drawer = el('div', { id: 'chat-drawer', hidden: true });
  const line = el('div', { id: 'chat-line' }), input = el('input', { id: 'chat-text', maxLength: 80, placeholder: 'Say something', autocomplete: 'off' });
  const say = m => toHost({ t: 'chat', ...m });
  const typed = () => { const text = input.value.trim(); if (text) say({ text }); input.value = ''; };
  line.append(input, el('button', { id: 'chat-send', textContent: 'Send', onclick: typed }));
  input.onkeydown = e => { if (e.key === 'Enter') typed(); };
  const more = el('button', { id: 'chat-more', textContent: 'Chat', onclick: () => { drawer.hidden = !drawer.hidden; if (!drawer.hidden) fill(); } });
  quick.append(...EMOJI.slice(0, 5).map(e => el('button', { textContent: e, onclick: () => say({ emoji: e }) })), more);
  drawer.append(tray, line);
  panel.append(log, quick, drawer);

  document.getElementById('lobby').after(panel);
  // Everyone's selfies you have played with stay on this phone.
  // 'seen' once held these and friends' profiles both, so on some phones it is no longer a list.
  const faces = () => store.get('faces', Object.values(store.get('seen', {})).filter(isFace));
  function remember(face) {
    if (!isFace(face) || face === store.get('face', null)) return;
    const seen = faces();
    if (seen[0] !== face) store.set('faces', [face, ...seen.filter(f => f !== face)].slice(0, 12));
  }
  function fill() {
    tray.textContent = '';
    const pic = (src, m, round) => {
      const b = el('button', { onclick: () => { say(m); drawer.hidden = true; } });
      b.append(el('img', { src, alt: '', className: round ? 'face' : '' }));
      tray.append(b);
    };
    for (const e of EMOJI.slice(5)) tray.append(el('button', { textContent: e, onclick: () => { say({ emoji: e }); drawer.hidden = true; } }));
    const mine = store.get('face', null);
    for (const f of [mine, ...faces()]) if (isFace(f)) pic(f, { face: f }, true);
    for (const r of RACERS.list) if (r.id !== 'selfie' && RACERS.earned(r, myWins, myPlays)) pic(thumb(r.id), { racer: r.id });
    paged(tray, 12);
  }
  // A reaction is not a message: it drifts up the screen and is gone.
  function float(m) {
    const box = el('div', { className: 'float' });
    if (isFace(m.face)) { remember(m.face); box.append(el('img', { src: m.face, alt: '', className: 'face' })); }
    else if (m.racer && RACERS.byId[m.racer]) box.append(el('img', { src: thumb(m.racer), alt: RACERS.byId[m.racer].name }));
    else box.append(el('span', { textContent: m.emoji }));
    box.append(el('small', { textContent: m.name }));
    box.style.left = 8 + Math.random() * 70 + '%';
    box.onanimationend = () => box.remove();
    if (document.querySelector('#menu.on, #results.on')) document.body.append(box);
  }
  function add(m) {
    if (m.emoji || m.face || m.racer) return float(m);
    const row = el('div', { className: 'msg' });
    row.append(el('b', { textContent: m.name }), el('span', { textContent: String(m.text || '') }));
    log.append(row);
    while (log.children.length > 30) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }
  // Host side: what is allowed through, at most a couple a second from each person.
  const last = new Map(), kept = [];
  function host(id, player, m) {
    const now = performance.now();
    if (!player || now - (last.get(id) || -1e9) < 500) return null;
    const out = EMOJI.includes(m.emoji) ? { emoji: m.emoji } : isFace(m.face) ? { face: m.face }
      : RACERS.byId[m.racer] ? { racer: m.racer } : typeof m.text === 'string' && m.text.trim() ? { text: m.text.trim().slice(0, 80) } : null;
    if (!out) return null;
    last.set(id, now);
    const msg = { t: 'chat', name: player.name, ...out };
    if (out.text) kept.push(msg);
    if (kept.length > 12) kept.shift();
    return msg;
  }
  return {
    EMOJI, add, host, remember,
    history: () => kept,
    reset: list => { log.textContent = ''; for (const m of list) add(m); },
    // Alone there is nobody to talk to.
    company: n => { panel.hidden = n < 2; },
    place: screen => {
      if (screen === 'menu') document.getElementById('lobby').after(panel);
      else if (screen === 'results') document.getElementById('rlist').closest('.panel').after(panel);
      else return;
      drawer.hidden = true;
      log.scrollTop = log.scrollHeight;
    },
  };
})();

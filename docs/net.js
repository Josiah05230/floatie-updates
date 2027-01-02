// Online play (the web version): phones connect straight to the host's browser with WebRTC.
// PeerJS's free public server only introduces them. Looks like a WebSocket to game.js.
'use strict';
const PEER_PREFIX = 'floatiefrenzy-';

function onlineSocket(host, code) {
  const sock = { readyState: 0 };
  const open = () => { sock.readyState = 1; sock.onopen && sock.onopen(); };
  const guests = new Map();
  let peer = null, conn = null, dead = false, next = 1;

  const fail = () => {
    if (dead) return;
    dead = true;
    sock.readyState = 3;
    if (peer) peer.destroy();
    sock.onclose && sock.onclose();
  };
  // A dropped phone does not always close its channel, so watch the connection itself.
  const watch = (c, gone) => {
    c.on('close', gone);
    c.on('error', gone);
    let lost = 0;                   // 'disconnected' is often a blip that mends itself
    c.on('iceStateChanged', s => {
      clearTimeout(lost);
      if (s === 'failed' || s === 'closed') gone();
      else if (s === 'disconnected') lost = setTimeout(gone, 10000);
    });
  };

  if (host) {
    sock.send = text => {
      const { to, m } = JSON.parse(text), s = JSON.stringify(m);
      // A phone that has fallen behind skips old positions, so it catches up instead of lagging ever further.
      const fresh = m.t === 'world' || m.t === 'mini' || m.t === 'pool';
      for (const [id, c] of guests) if ((to === null || to === id) && c.open && !(fresh && (c.dataChannel?.bufferedAmount || 0) > 16000)) c.send(s);
    };
    const listen = () => {
      peer = new Peer(PEER_PREFIX + code);
      peer.on('open', () => { sock.online = true; });
      peer.on('connection', c => {
        const id = 'p' + next++;      // the app's own server uses g1, g2...
        const gone = () => { if (guests.delete(id)) sock.onmessage({ data: JSON.stringify({ gone: id }) }); };
        c.on('open', () => guests.set(id, c));
        c.on('data', d => { if (guests.has(id)) sock.onmessage({ data: JSON.stringify({ from: id, m: JSON.parse(d) }) }); });
        watch(c, gone);
      });
      // Friends cannot join without the introduction server, but you can still race the bots.
      peer.on('error', () => { sock.online = false; });
      peer.on('disconnected', () => { sock.online = false; setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 3000); });
      peer.on('close', () => { sock.online = false; setTimeout(listen, 3000); });
    };
    setTimeout(() => { open(); listen(); });
  } else {
    sock.send = text => conn && conn.open && conn.send(text);
    peer = new Peer();
    const giveUp = setTimeout(fail, 15000);
    peer.on('error', fail);
    peer.on('open', () => {
      conn = peer.connect(PEER_PREFIX + code, { reliable: true });
      conn.on('open', () => { clearTimeout(giveUp); open(); });
      conn.on('data', d => sock.onmessage({ data: d }));
      watch(conn, fail);
    });
  }
  sock.close = () => { if (dead) return; dead = true; sock.readyState = 3; if (peer) peer.destroy(); };
  addEventListener('pagehide', () => { if (peer) peer.destroy(); });
  return sock;
}

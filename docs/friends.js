// Friends: add by code, see who is playing, tap to join. Each phone gets a hidden account (no sign-up).
// The key below only names the project; what anyone may read or write is set by firebase/database.rules.json.
'use strict';

const FRIENDS = (() => {
  const KEY = 'AIzaSyB3UbmcVLL4XfWN0bGI6VxlHjvaSnLAM38';
  const DB = 'https://floatie-frenzy-game-default-rtdb.firebaseio.com';
  const FRESH = 75000;                                    // a beat every 30 s, so this allows one to be lost
  const INVITE = 600000;                                  // an invite is good for ten minutes
  let account = null, token = '', until = 0, signing = null;
  let friends = {}, requests = {}, live = {}, room = () => null, changed = () => {}, invited = () => {}, clock = 0, mail = 0;

  const post = async (url, body, form) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' }, body: form ? new URLSearchParams(body) : JSON.stringify(body) });
    if (!r.ok) throw new Error('sign in ' + r.status);
    return r.json();
  };
  async function signIn() {
    if (token && Date.now() < until) return token;
    return signing || (signing = (async () => {
      let got;
      if (account?.refresh) {
        got = await post(`https://securetoken.googleapis.com/v1/token?key=${KEY}`, { grant_type: 'refresh_token', refresh_token: account.refresh }, true);
        token = got.id_token; account.refresh = got.refresh_token;
      } else {
        got = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, { returnSecureToken: true });
        token = got.idToken; account = { uid: got.localId, refresh: got.refreshToken, code: '' };
      }
      until = Date.now() + 3000000;
      store.set('account', account);
      return token;
    })().finally(() => { signing = null; }));
  }
  // Database calls. A refusal (401) is thrown with its status so the caller can say what it means.
  async function db(method, path, body) {
    const t = await signIn();
    const r = await fetch(`${DB}/${path}.json?auth=${t}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error(`${method} ${path}: ${r.status}`), { status: r.status });
    return r.json();
  }
  const myName = () => (document.getElementById('name').value.trim() || 'Player').slice(0, 12);

  async function myCode() {
    await signIn();
    if (account.code) return account.code;
    for (let i = 0; i < 5; i++) {
      const code = newCode() + newCode()[0];
      try { await db('PUT', 'codes/' + code, account.uid); }
      catch (e) { if (e.status === 401) continue; throw e; }   // taken
      account.code = code;
      store.set('account', account);
      return code;
    }
    throw new Error('no free code');
  }
  async function add(typed, theirName) {
    const code = String(typed).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) return 'A friend code is 6 letters and numbers.';
    if (code === await myCode()) return 'That is your own code.';
    const uid = await db('GET', 'codes/' + code);
    if (!uid) return 'No one has that code.';
    await db('PUT', `friends/${account.uid}/${uid}`, { name: requests[uid]?.name || friends[uid]?.name || (theirName || '').slice(0, 12) || code, code });
    await db('PUT', `requests/${uid}/${account.uid}`, { name: myName(), code: account.code });
    if (requests[uid]) await db('DELETE', `requests/${account.uid}/${uid}`);
    await refresh();
    return 'Added. They need to add you back.';
  }
  // A tap on a player asks them. It is kept and sent again later if there is no internet now.
  function ask(code, name) {
    const asks = store.get('asks', {});
    asks[code] = name || '';
    store.set('asks', asks);
    return flush();
  }
  async function flush() {
    for (const code of (window.Android && Android.takeAsks ? JSON.parse(Android.takeAsks()) : [])) {
      const asks = store.get('asks', {}); asks[code] = asks[code] || ''; store.set('asks', asks);
    }
    let said = '';
    for (const [code, name] of Object.entries(store.get('asks', {}))) {
      said = await add(code, name);
      const asks = store.get('asks', {}); delete asks[code]; store.set('asks', asks);
    }
    return said;
  }
  async function accept(uid) {
    const q = requests[uid];
    await db('PUT', `friends/${account.uid}/${uid}`, { name: q.name, code: q.code });
    await db('DELETE', `requests/${account.uid}/${uid}`);
    await refresh();
  }
  async function ignore(uid) { await db('DELETE', `requests/${account.uid}/${uid}`); await refresh(); }
  async function remove(uid) {
    await db('DELETE', `friends/${uid}/${account.uid}`);      // both sides, so neither is left waiting
    await db('DELETE', `friends/${account.uid}/${uid}`);
    await refresh();
  }
  const again = uid => db('PUT', `requests/${uid}/${account.uid}`, { name: myName(), code: account.code });

  async function invite(uid) {
    const r = room();
    if (!r) throw new Error('no room');
    await beat();
    await db('PUT', `invites/${uid}/${account.uid}`, { name: myName(), room: r, at: { '.sv': 'timestamp' } });
  }
  // Looked at every few seconds so an invite shows almost at once while the game is open.
  async function inbox() {
    if (document.hidden || !account?.code || !Object.keys(friends).length) return;
    const all = await db('GET', 'invites/' + account.uid) || {};
    for (const [uid, v] of Object.entries(all)) {
      if (!friends[uid] || Date.now() - v.at > INVITE || v.room === room()) { await answer(uid); continue; }
      invited({ uid, name: friends[uid].name, room: v.room });
      return;
    }
    invited(null);
  }
  const answer = uid => db('DELETE', `invites/${account.uid}/${uid}`);
  // Google sign-in is optional. It keeps wins, unlocks, friend code and friends when the phone changes.
  async function google(idToken) {
    await refresh();
    const idp = async link => post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${KEY}`, {
      ...(link ? { idToken: await signIn() } : {}), postBody: `id_token=${encodeURIComponent(idToken)}&providerId=google.com`,
      requestUri: 'http://localhost', returnSecureToken: true, returnIdpCredential: true });
    let got = await idp(true), old = [];
    if (got.errorMessage === 'FEDERATED_USER_ID_ALREADY_LINKED') {
      old = Object.values(friends).map(f => [f.code, f.name]);   // bring this phone's friends along
      got = await idp(false);
    }
    if (got.errorMessage || !got.idToken) throw new Error(got.errorMessage || 'no token');
    const same = got.localId === account.uid;
    token = got.idToken; until = Date.now() + 3000000;
    account = { uid: got.localId, refresh: got.refreshToken, code: same ? account.code : '', google: true };
    store.set('account', account);
    const saved = await db('GET', 'saves/' + account.uid);
    if (!same && saved?.code) { account.code = saved.code; store.set('account', account); }
    if (!same && saved) { for (const k of ['skin', 'name', ...LOOKS]) if (saved[k]) store.set(k, saved[k]); if (saved.name) document.getElementById('name').value = saved.name; }
    await sync(saved);
    for (const [code, name] of old) await add(code, name).catch(e => console.warn('friend not carried over', e.message));
    await refresh();
    return !same && !!saved;
  }
  // Wins and races only ever go up, so the larger of phone and cloud is right.
  const LOOKS = ['slide', 'sky', 'world', 'ride'];
  let sent = '';
  async function sync(saved) {
    if (!account?.google) return;
    const here = () => JSON.stringify([store.get('record', {}), account.code, myName(), store.get('skin', 'duck'), ...LOOKS.map(k => store.get(k, null))]);
    if (saved === undefined) {
      if (here() === sent) return;
      saved = await db('GET', 'saves/' + account.uid);   // another phone may be ahead
    }
    const mine = store.get('record', {});
    const record = { owned: [...new Set([...(mine.owned || []), ...(saved?.record?.owned || [])])] };
    for (const k of ['wins', 'plays', 'got', 'spent', 'far', 'snipes']) record[k] = Math.max(mine[k] || 0, saved?.record?.[k] || 0);
    record.best = Math.min(mine.best || Infinity, saved?.record?.best || Infinity);
    if (record.best === Infinity) delete record.best;
    store.set('record', record);
    const next = { record, code: account.code, name: myName(), skin: store.get('skin', 'duck'), ...Object.fromEntries(LOOKS.map(k => [k, store.get(k, null)])) };
    await db('PUT', 'saves/' + account.uid, next);
    sent = here();
  }
  // What friends see on your profile: they can read it once you have added them.
  let shown = '';
  async function publish() {
    const r = store.get('record', {}), face = store.get('skin', 'duck'), ring = cfg.ring;
    const next = { name: myName(), skin: face === 'selfie' ? 'duck' : face, ...(ring ? { ring } : {}), ride: looks.ride,
      stats: Object.fromEntries(['wins', 'plays', 'best', 'far', 'snipes'].map(k => [k, +r[k] || 0])) };
    if (JSON.stringify(next) === shown) return;
    await db('PUT', 'profiles/' + account.uid, next);
    shown = JSON.stringify(next);
  }
  // The app watches for these friends while it is closed, and is pushed invites at its push address.
  let pushed = '';
  function watch() {
    const token = window.Android?.pushToken?.() || '', at = account?.uid + token;
    if (token && account?.uid && at !== pushed) {
      pushed = at;
      db('PUT', 'fcm/' + account.uid, { token }).catch(e => { pushed = ''; LOG('push address ' + e.message); });
    }
    if (window.Android && Android.watch && account?.uid) Android.watch(JSON.stringify({ opts: store.get('alerts', {}), key: KEY, db: DB, uid: account.uid, refresh: account.refresh, friends: Object.keys(friends) }));
  }
  async function refresh() {
    await myCode();
    friends = await db('GET', 'friends/' + account.uid) || {};
    requests = await db('GET', 'requests/' + account.uid) || {};
    const next = {};
    await Promise.all(Object.keys(friends).map(async uid => {
      try {
        const p = await db('GET', 'presence/' + uid);
        next[uid] = { mutual: true, playing: !!p && Date.now() - p.at < FRESH, room: p?.room, name: p?.name };
        next[uid].profile = await db('GET', 'profiles/' + uid).catch(() => live[uid]?.profile);
      } catch (e) {
        if (e.status !== 401) throw e;
        next[uid] = { mutual: false };                          // they have not added us yet
      }
      const name = next[uid].name;
      if (name && name !== friends[uid].name) { friends[uid].name = name; await db('PATCH', `friends/${account.uid}/${uid}`, { name }); }
    }));
    live = next;
    watch();
    changed();
  }
  async function beat() {
    const r = room();
    if (document.hidden || !r) return;
    await signIn();
    await db('PUT', 'presence/' + account.uid, { name: myName(), room: r, at: { '.sv': 'timestamp' } });
  }
  // The web version's notices: this browser's push address, kept where only the sender can read it.
  const PUSH_KEY = 'BIaca9u4Exf8yBHbUILfsPdN9VNqLS4cS74A8PCYIYfoFa56vTHFCz8tLSyKejYfFWo913OnlD6t-6t2c0xpLLQ';
  async function push() {
    if (await Notification.requestPermission() !== 'granted') return false;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true,
      applicationServerKey: Uint8Array.from(atob(PUSH_KEY.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) });
    const { endpoint, keys } = sub.toJSON();
    await myCode();
    await db('PUT', 'push/' + account.uid, { endpoint, p256dh: keys.p256dh, auth: keys.auth });
    return true;
  }
  let offline = false;
  async function tick() {
    try { await beat(); await refresh(); await flush(); await sync(); await publish().catch(e => console.warn('profile not shared', e.message)); offline = false; }
    catch (e) { if (!offline) console.warn('friends offline', e.message); offline = true; changed(); }
  }
  return {
    log(text) { if (account?.uid) db('PUT', 'logs/' + account.uid, { name: myName(), ver: navigator.userAgent.slice(0, 200), log: text.slice(-18000), at: { '.sv': 'timestamp' } }).catch(() => {}); },
    watch, google, push,
    signedIn: () => !!account?.google,
    start(opts) {
      account = store.get('account', null);   // here, not above: store comes with game.js, which loads after this file
      room = opts.room; changed = opts.changed; invited = opts.invited;
      const look = () => inbox().catch(e => console.warn('invites', e.message));
      const go = () => {
        clearInterval(clock); clearInterval(mail);
        if (!document.hidden) { tick().then(look); clock = setInterval(tick, 30000); mail = setInterval(look, 5000); }
      };
      document.addEventListener('visibilitychange', go);
      go();
    },
    tick, add, ask, again, accept, ignore, remove, myCode, invite, answer, inbox,
    room: () => room(),
    state: () => ({ code: account?.code || '', friends, requests, live, offline }),
  };
})();

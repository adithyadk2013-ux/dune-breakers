// Online play for the installed apps. Gives net.js the same lobby and rooms it uses on claude.ai,
// carried by a Firebase Realtime Database. Data lives under /dune and is removed when a player leaves.
if (window.Account) {
  const clean = v => v === null || v === undefined ? null : JSON.stringify(v);
  let id = ''; // the account, plus a few random letters so one player can have two devices open
  let dbP = null;
  const connect = () => dbP || (dbP = new Promise((ok, no) => {
    const db = Account.db, on = db.ref('.info/connected');
    // Already connected means the callback runs at once, so everything it uses is set up first
    let t = 0; const f = s => { if (s.val()) { clearTimeout(t); on.off('value', f); ok(db); } };
    t = setTimeout(() => { on.off('value', f); dbP = null; no(new Error('offline')); }, 12000); on.on('value', f);
  }));
  async function channel(db, path, id) {
    const ref = db.ref(path), mine = ref.child(id), info = db.ref('.info/connected'), cache = new Map(), subs = new Set();
    let me = {}, sent = {}, dirty = false, timer = 0, last = 0, left = false, list = [], queued = false;
    const peer = (k, presence) => ({ peer: k, by: null, isMe: k === id, sameTab: k === id, kind: 'viewer', guest: false, presence, updatedAt: Date.now() });
    const tell = () => { if (queued || left) return; queued = true; setTimeout(() => { queued = false; if (!left) for (const f of subs) f({ peers: list, joined: [], left: [], updated: [] }); }, 0); };
    const rebuild = () => { list = [peer(id, me), ...[...cache].map(([k, c]) => c.peer || (c.peer = peer(k, c.data)))]; };
    const read = s => { // unchanged fields keep the same object, so the game can tell what is new
      const k = s.key; if (k === id) return; const raw = s.val(), old = cache.get(k) || { raw: {}, data: {} }, data = {}; if (!raw || typeof raw !== 'object') return;
      for (const f in raw) { if (raw[f] === old.raw[f]) data[f] = old.data[f]; else try { data[f] = JSON.parse(raw[f]); } catch (e) {} }
      cache.set(k, { raw, data }); rebuild(); tell();
    };
    const flush = () => { timer = 0; if (!dirty || left) return; dirty = false; last = Date.now(); const up = {}; let any = false; for (const f of new Set([...Object.keys(me), ...Object.keys(sent)])) { const v = clean(me[f]); if (v !== (sent[f] === undefined ? null : sent[f])) { up[f] = v; any = true; if (v === null) delete sent[f]; else sent[f] = v; } } if (any) mine.update(up).catch(() => {}); };
    const push = () => { dirty = true; if (!timer) timer = setTimeout(flush, Math.max(0, 90 - (Date.now() - last))); };
    const q = path.endsWith('lobby') ? ref.limitToLast(100) : ref;
    await new Promise((ok, no) => { const t = setTimeout(() => no({ code: 'upstream_error' }), 10000); q.once('value').then(s => { clearTimeout(t); s.forEach(c => { read(c); }); ok(); }, () => { clearTimeout(t); no({ code: 'not_permitted' }); }); });
    q.on('child_added', read); q.on('child_changed', read); q.on('child_removed', s => { if (cache.delete(s.key)) { rebuild(); tell(); } });
    // On every reconnect: ask the server to clear us if we vanish, then send everything again
    const live = info.on('value', s => { if (s.val() && !left) { mine.onDisconnect().remove(); sent = {}; push(); } }); rebuild();
    return {
      name: path.split('/').pop(),
      presence: async o => { me = { ...me, ...o }; for (const k in me) if (me[k] === null) delete me[k]; rebuild(); push(); tell(); },
      peers: () => list, onPeers: f => { subs.add(f); tell(); return () => subs.delete(f); }, connected: () => true,
      leave: async () => { left = true; clearTimeout(timer); subs.clear(); q.off(); info.off('value', live); await mine.onDisconnect().cancel().catch(() => {}); await mine.remove().catch(() => {}); }
    };
  }
  window.claude = { use: async n => { if (n !== 'room') return null; if (!Account.user) return null; await Account.ready(); const db = await connect(); id = Account.user.uid + '-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join(''); const my = id, lobby = await channel(db, 'dune/lobby', my); lobby.join = name => channel(db, 'dune/rooms/' + name, my); return lobby; } };
}

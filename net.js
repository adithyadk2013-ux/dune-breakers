// Live multiplayer. Everyone with the page open shares a lobby; each race is a named room.
// Every player drives their own car and shares its position. The host also drives the computer rivals.
window.makeNet = function (changed) {
  let lobby = null, room = null, status = 'off', me = {}, order = 0, busy = false;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const text = (v, n = 16) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, n) : '';
  const int = (v, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo;
  const code = v => typeof v === 'string' && /^race-[a-z0-9]{5}$/.test(v) ? v : '';
  const ignore = () => {};
  const lost = () => { room = null; lobby = null; status = 'none'; changed(); };
  const api = {
    get status() { return status; }, get busy() { return busy; }, get code() { return room ? room.name : ''; },
    async open() {
      if (status === 'connecting' || lobby) return;
      status = 'connecting'; changed();
      try { lobby = window.claude && window.claude.use ? await Promise.race([window.claude.use('room'), wait(20000)]) : null; } catch (e) { lobby = null; }
      if (!lobby) { status = 'none'; changed(); return; }
      status = 'lobby'; lobby.onPeers(() => changed(), lost); lobby.presence({ name: me.name || '' }).catch(ignore); changed();
    },
    // Open races, worked out from what everyone in the lobby says they are in
    races() {
      const m = new Map(); if (!lobby) return [];
      for (const p of lobby.peers()) { const c = code(p.presence.race); if (!c || p.kind !== 'viewer') continue; const r = m.get(c) || { code: c, count: 0, t: 1e9, host: '' }; r.count++; const t = int(p.presence.t, 1, 1e6); if (t < r.t) { r.t = t; r.host = text(p.presence.name) || 'Racer'; } m.set(c, r); }
      return [...m.values()].slice(0, 8);
    },
    here() { return lobby ? lobby.peers().filter(p => p.kind === 'viewer').length : 0; },
    // Log out of online play, for a change of account
    close() { const l = lobby; api.leave(); lobby = null; status = 'off'; if (l && l.leave) l.leave().catch(ignore); changed(); },
    async enter(name) {
      if (!lobby || busy) return; busy = true; changed(); name = code(name) || 'race-' + Array.from({ length: 5 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
      try {
        const r = await lobby.join(name); room = r; r.onPeers(() => changed(), () => { if (room === r) { room = null; status = lobby ? 'lobby' : 'none'; changed(); } });
        await wait(1100); if (room !== r) return; // let the others already here introduce themselves
        order = r.peers().reduce((m, p) => p.sameTab ? m : Math.max(m, int(p.presence.t, 0, 1e6)), 0) + 1; status = 'room';
        await r.presence({ ...me, t: order }); lobby.presence({ name: me.name || '', race: name, t: order }).catch(ignore);
      } catch (e) { room = null; status = lobby ? 'lobby' : 'none'; api.error = e && e.code === 'limit_reached' ? 'No room for another race right now. Try again shortly.' : 'Could not join that race. Try again.'; } finally { busy = false; changed(); }
    },
    leave() { const r = room; room = null; if (r) r.leave().catch(ignore); if (lobby) { status = 'lobby'; lobby.presence({ race: null, t: null }).catch(ignore); } changed(); },
    // Everyone in this race, longest-standing first. The first one is the host.
    members() { return room ? room.peers().filter(p => p.kind === 'viewer' && p.presence.t > 0).sort((a, b) => a.presence.t - b.presence.t || (a.peer < b.peer ? -1 : 1)).map(p => ({ peer: p.peer, me: p.sameTab, name: text(p.presence.name) || 'Racer', model: int(p.presence.model, 0, 3), paint: int(p.presence.paint, 0, 5), raw: p.presence })) : []; },
    get host() { const m = api.members(); return !!m.length && m[0].me; },
    get(peer) { const p = room && room.peers().find(q => q.peer === peer); return p ? p.presence : null; },
    set(o) { Object.assign(me, o); if (room && status === 'room') room.presence(o).catch(ignore); if (lobby && 'name' in o) lobby.presence({ name: o.name }).catch(ignore); },
    send(o) { if (room && status === 'room') room.presence(o).catch(ignore); },
    start(stage, level) { const grid = api.members().slice(0, 6).map(m => m.peer); api.send({ go: { id: 1 + Math.floor(Math.random() * 1e9), grid, stage, level } }); },
    // The race the host has called, checked before use
    called() { const m = api.members()[0], g = m && m.raw.go; if (!g || !Number.isInteger(g.id) || !Array.isArray(g.grid)) return null; return { id: g.id, grid: g.grid.filter(p => typeof p === 'string').slice(0, 6), stage: int(g.stage, 0, 2), level: int(g.level, 0, 2) }; },
    error: ''
  };
  return api;
};

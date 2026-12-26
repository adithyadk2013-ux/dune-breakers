// Player accounts and the leaderboard, for the apps and the website (Firebase).
// Players only pick a username and password. Firebase needs an email shape, so the username is put in
// front of a reserved address that can never receive mail; Firebase then guarantees it is used once.
if (window.DUNE_DB && window.DUNE_KEY && window.firebase) {
  const app = firebase.initializeApp({ apiKey: window.DUNE_KEY, databaseURL: window.DUNE_DB, projectId: window.DUNE_PROJECT || undefined });
  const auth = firebase.auth(app), db = firebase.database(app); if (window.DUNE_AUTH_EMULATOR) auth.useEmulator(window.DUNE_AUTH_EMULATOR);
  const mail = n => n.toLowerCase() + '@players.example.com', STAGES = ['canyon', 'salt', 'night'], subs = new Set();
  const words = e => ({
    'auth/email-already-in-use': 'That username is taken. Try another, or log in if it is yours.', 'auth/weak-password': 'Use a password of at least 6 characters.',
    'auth/invalid-credential': 'Wrong username or password.', 'auth/invalid-login-credentials': 'Wrong username or password.', 'auth/wrong-password': 'Wrong username or password.', 'auth/user-not-found': 'Wrong username or password.', 'auth/user-disabled': 'This account has been switched off.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.', 'auth/network-request-failed': 'No connection. Check your internet and try again.', 'auth/operation-not-allowed': 'Accounts are not switched on for this game yet.', 'auth/configuration-not-found': 'Accounts are not switched on for this game yet.'
  }[e && e.code] || (e && e.plain) || 'That did not work. Try again.');
  const check = (n, p) => { if (!/^[A-Za-z0-9_]{3,16}$/.test(n)) throw { plain: 'Usernames are 3 to 16 letters, numbers or underscores.' }; if (p.length < 6) throw { plain: 'Use a password of at least 6 characters.' }; };
  let user = null, making = false;
  const set = u => { user = u ? { uid: u.uid, name: /^[A-Za-z0-9_]{3,16}$/.test(u.displayName || '') ? u.displayName : (u.email || '').split('@')[0] } : null; for (const f of subs) f(user); };
  // The name record is what the database rules check every other write against
  const record = async u => { const r = db.ref('dune/users/' + u.uid + '/name'), s = await r.once('value'); if (s.exists()) { if (u.displayName !== s.val()) await u.updateProfile({ displayName: s.val() }); } else await r.set(u.displayName && u.displayName.toLowerCase() === u.email.split('@')[0] ? u.displayName : u.email.split('@')[0]); };
  let named = Promise.resolve();
  auth.onAuthStateChanged(u => { if (making) return; named = u ? record(u).then(() => { if (auth.currentUser === u) set(u); }, () => {}) : Promise.resolve(); set(u); });
  window.Account = {
    db, get user() { return user; }, ready: () => named, words,
    onChange(f) { subs.add(f); f(user); },
    async create(n, p) { check(n, p); making = true; try { const c = await auth.createUserWithEmailAndPassword(mail(n), p); await c.user.updateProfile({ displayName: n }); named = record(c.user); await named; } finally { making = false; if (auth.currentUser) set(auth.currentUser); } },
    async login(n, p) { check(n, p); await auth.signInWithEmailAndPassword(mail(n), p); await named; },
    logout: () => auth.signOut(),
    // Sends a lap if it beats the one on the board; gives back the best of the two, in seconds
    async lap(stage, sec, car) {
      if (!user) return sec; const u = user; await named; const r = db.ref('dune/board/' + stage + '/' + u.uid), old = (await r.once('value')).val(), t = Math.round(sec * 1000);
      if (sec && (!old || t < old.t) && user === u) { await r.set({ name: u.name, t, car, at: firebase.database.ServerValue.TIMESTAMP }); return sec; } return old ? old.t / 1000 : sec;
    },
    async top(stage) { const s = await Promise.race([db.ref('dune/board/' + stage).orderByChild('t').limitToFirst(50).once('value'), new Promise((_, no) => setTimeout(() => no({ code: 'auth/network-request-failed' }), 12000))]), out = []; s.forEach(c => { const v = c.val(); out.push({ uid: c.key, name: String(v.name).slice(0, 16), sec: +v.t / 1000, car: v.car | 0 }); }); return out; },
    stages: STAGES
  };
}

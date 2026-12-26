"""Prepare the game for a target. Usage: pack.py <app|web> <out dir>
Env: THREE, FONTS, FIREBASE (library locations); DUNE_DB, DUNE_KEY, DUNE_PROJECT (public Firebase settings)."""
import glob, hashlib, json, os, re, shutil, sys
kind, out = sys.argv[1:3]; G = os.path.dirname(os.path.abspath(__file__)); E = os.environ; os.makedirs(out, exist_ok=True)
files = [G + f'/{n}.js' for n in ('accounts', 'online', 'net', 'look', 'game')] + [E['THREE']] + glob.glob(E['FONTS'] + '/*.woff2') + [E['FIREBASE'] + f'/firebase-{n}-compat.js' for n in ('app', 'auth', 'database')]
for f in files: shutil.copy(f, out)
s = open(G + '/index.html').read()
def sub(a, b):
    global s; s, n = re.subn(a, lambda m: b, s); assert n == 1, a
sub(r'<link rel="stylesheet" href="https://fonts[^>]*>', '<style>' + ''.join(f'@font-face{{font-family:"{f}";font-weight:{w};font-style:{t};src:url({u}.woff2);font-display:swap}}' for f, w, t, u in [("Barlow", 500, "normal", "b5"), ("Barlow", 600, "normal", "b6"), ("Barlow Condensed", 600, "normal", "c6"), ("Barlow Condensed", 700, "normal", "c7"), ("Barlow Condensed", 800, "italic", "c8")]) + '</style>')
sub(r'https://cdn.jsdelivr[^"]*', 'three.min.js')
conf = ''.join(f'window.{k}={json.dumps(E[k])};' for k in ('DUNE_DB', 'DUNE_KEY', 'DUNE_PROJECT'))
sub(r'<script src="net.js">', f'<script>{conf}</script>\n' + ''.join(f'<script src="{n}"></script>\n' for n in ('firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-database-compat.js', 'accounts.js', 'online.js')) + '<script src="net.js">')
css = 'claude-share{display:none!important}'
if kind == 'web':
    css += '''
html{-webkit-text-size-adjust:100%}*{-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
#hud{inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
#touch{padding:16px calc(14px + env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) calc(14px + env(safe-area-inset-left))}
.tag{left:calc(-1 * env(safe-area-inset-left))!important;top:calc(-1 * env(safe-area-inset-top))!important}
#menu{border-left:env(safe-area-inset-left) solid var(--dark);border-bottom:env(safe-area-inset-bottom) solid var(--dark)}'''
    sub(r'<meta name="viewport"[^>]*>', '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Dune Breakers"><meta name="theme-color" content="#35121c">\n<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">')
    sub(r'</body>', "<script>if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{})</script>\n</body>")
    from PIL import Image
    i = Image.open(G + '/icon.png').convert('RGB')
    for n in (180, 192, 512): i.resize((n, n), 3).save(f'{out}/icon-{n}.png')
    json.dump({'name': 'Dune Breakers', 'short_name': 'Dune Breakers', 'start_url': './', 'scope': './', 'display': 'fullscreen', 'background_color': '#35121c', 'theme_color': '#35121c', 'icons': [{'src': f'icon-{n}.png', 'sizes': f'{n}x{n}', 'type': 'image/png'} for n in (192, 512)]}, open(out + '/manifest.webmanifest', 'w'), indent=1)
sub(r'</style>\n</head>', css + '\n</style>\n</head>')
open(out + '/index.html', 'w').write(s)
if kind == 'web':
    names = sorted(n for n in os.listdir(out) if n not in ('sw.js', '.nojekyll')); h = hashlib.sha256(b''.join(open(out + '/' + n, 'rb').read() for n in names)).hexdigest()[:12]
    open(out + '/sw.js', 'w').write(f"""// Keeps a copy of the game so it opens offline. A new build gets a new cache name.
const C = 'dune-{h}', F = {json.dumps(['./'] + names)};
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => new Request(f, {{ cache: 'reload' }})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('dune-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {{ if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(C).then(c => c.match(e.request, {{ ignoreSearch: true }})).then(r => r || fetch(e.request))); }});
""")
    open(out + '/.nojekyll', 'w').close()

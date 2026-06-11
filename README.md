# Stellplatz-Router — Deploy-Bundle (Netlify)

Statische Site + Netlify-Function als API-Proxy. Kein Build nötig.

## Struktur
- public/index.html      → lädt die App (React/Babel via CDN)
- public/app.jsx         → die komplette App (PROXY_URL = /.netlify/functions/claude)
- netlify/functions/claude.mjs → Proxy zur Anthropic-API (hält den API-Key serverseitig)
- netlify.toml           → publish=public, functions=netlify/functions

## Online bringen — Variante A: Drag & Drop (am schnellsten)
1. https://app.netlify.com/drop öffnen.
2. Den ENTPACKTEN Ordner (dieses Verzeichnis) hineinziehen.
3. Danach: Site settings → Environment variables → ANTHROPIC_API_KEY = sk-ant-... setzen.
4. "Trigger deploy" → fertig. Die App lädt jetzt Routen.

## Online bringen — Variante B: Netlify CLI
    npm i -g netlify-cli
    cd <dieser-ordner>
    netlify deploy --build --prod
    netlify env:set ANTHROPIC_API_KEY "sk-ant-..."
    netlify deploy --prod   # erneut, damit die Function den Key sieht

## Wichtig
- Den ANTHROPIC_API_KEY NUR in Netlify als Env-Var setzen, niemals im Code.
- Die Function steht auf CORS "*". Für Dauerbetrieb in claude.mjs ALLOWED_ORIGIN einschränken.

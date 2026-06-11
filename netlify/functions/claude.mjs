// netlify/functions/claude.mjs
// Proxy für die Anthropic-API. Hält den API-Key serverseitig (nie im Browser!).
// Aufruf-URL nach dem Deploy:  https://DEIN-PROJEKT.netlify.app/.netlify/functions/claude
//
// Vorbereitung:
//   1. Diese Datei unter  netlify/functions/claude.mjs  ins Projekt legen.
//   2. In Netlify  Site settings → Environment variables  setzen:
//         ANTHROPIC_API_KEY = sk-ant-...   (dein echter Key)
//   3. Deployen.
//
// Sicherheits-/Kostenhinweis: Mit "Access-Control-Allow-Origin: *" kann jede
// Website diese Function (und damit deinen Key) aufrufen. Für den privaten
// Gebrauch okay; für dauerhaften Betrieb ALLOWED_ORIGIN auf deine Domain bzw.
// die Artifact-Herkunft einschränken oder ein geheimes Token prüfen.

const ALLOWED_ORIGIN = "*" // z. B. "https://claude.ai" zum Einschränken

const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("", { status: 204, headers: cors })
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: { message: "Method not allowed" } }), {
      status: 405, headers: { ...cors, "Content-Type": "application/json" },
    })
  }

  const key = process.env.ANTHROPIC_API_KEY
  if (!key) {
    return new Response(JSON.stringify({ error: { message: "ANTHROPIC_API_KEY ist nicht gesetzt." } }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    })
  }

  let body
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: { message: "Ungültiger Request-Body." } }), {
      status: 400, headers: { ...cors, "Content-Type": "application/json" },
    })
  }

  try {
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: body.model || "claude-sonnet-4-20250514",
        max_tokens: body.max_tokens || 1200,
        messages: body.messages || [],
      }),
    })

    const text = await upstream.text()
    return new Response(text, {
      status: upstream.status,
      headers: { ...cors, "Content-Type": "application/json" },
    })
  } catch (e) {
    return new Response(JSON.stringify({ error: { message: "Upstream-Fehler: " + String(e) } }), {
      status: 502, headers: { ...cors, "Content-Type": "application/json" },
    })
  }
}

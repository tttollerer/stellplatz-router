import React from "react"
import { useState, useCallback, useRef, useEffect, useMemo } from "react"
import {
  Navigation, MapPin, CalendarDays, Gauge, Route as RouteIcon, Waves, Anchor,
  Trees, Building2, Compass, Loader2, ChevronDown, Info, AlertTriangle,
  Sparkles, ExternalLink, Flag, Droplets, Zap, RefreshCw, ShoppingBag,
  CircleDot, MapPinned, ArrowUpDown, Plus, Minus, X, Moon, Dices, Trash2,
  Landmark, CloudSun, Clock
} from "lucide-react"

// ────────────────────────── Design-Tokens (Overland Journal) ──────────────────────────
const ACCENT = "#225C44"       // Pinien-Grün
const ACCENT_DK = "#163A2C"
const ACCENT_SOFT = "#E9F1EB"
const FREE = "#2C5C44"
const FREE_SOFT = "#E3EFE6"
const SEA = "#3A5A6E"          // Wetter-Blau
const SEA_SOFT = "#EEF4F7"
const DEST = "#C2683C"         // Terrakotta
const AMBER = "#8A6328"
const AMBER_SOFT = "#FBF1E2"
const PAPER = "#F3EEE3"        // Sand/Papier-Hintergrund
const TERRA = "#B07A4A"        // Eyebrow-Akzent
const SERIF = "'Spectral', Georgia, serif"

// ────────────────────────── Prompts ──────────────────────────
const ROUTE_PROMPT = `Du bist Experte für Wohnmobil-Reisen in Europa. Erstelle ein KOMPAKTES Routen-Gerüst.
Antworte NUR mit validem JSON, kein Markdown, keine Erklärung.

Format:
{
  "summary": "1 kurzer Satz",
  "start": { "name": "Startort", "lat": 0.0, "lng": 0.0 },
  "etappen": [
    { "tag": 1, "von": "Startort", "bis": "Übernachtungsort", "km": 480, "fahrzeit": "4,5 h", "region": "Region", "kurz": "max 6 Wörter", "typ": "kostenlos", "lat": 0.0, "lng": 0.0 }
  ]
}

STRIKTE REGELN:
- Die LETZTE Etappe MUSS am ZIEL enden: "bis" = exakt der Zielort, "lat"/"lng" = Koordinaten des Ziels. Das ist Pflicht.
- Anzahl Etappen = Gesamtdistanz / Tages-km, aufgerundet. Höre NICHT vorher auf, auch wenn die Route lang ist.
- JEDE Etappe (außer der letzten) MUSS nahe an den Tages-km liegen (Pflicht-Spanne wird unten genannt). KEINE kurzen Hopser von 100-200 km, auch nicht an schöner Küste.
- Zwischenstopps sind Regionen, durch die die Route führt: pro Zwischenstopp maximal 1 Übernachtung, sie rechtfertigen KEINE Verkürzung der Tagesetappen.
- "lat"/"lng" jeder Etappe = die Übernachtungsstelle (der "bis"-Ort).
- "typ" ist genau einer von: "kostenlos", "oft kostenlos (prüfen)", "günstig (unter 10€)", "kostenpflichtig".
- Bei Küstennähe + Präferenz Meer: Übernachtungsorte am Meer wählen. Sobald die Route landeinwärts dreht, ehrlich Binnenland-Orte (Seen, Flüsse, Städte) nennen.
- Halte ALLE Texte extrem kurz. Vollständigkeit (Ziel erreichen!) ist wichtiger als Details.
- Koordinaten in Dezimalgrad, passend zu den Orten.`

const DETAIL_PROMPT = `Du bist Experte für Wohnmobil-Stellplätze in Europa. Gib Details zu EINEM Übernachtungsort.
Antworte NUR mit validem JSON, kein Markdown.

Format:
{
  "stellplatz": { "name": "Name oder Bereich", "kosten": "kostenlos / 8 € / ...", "beschreibung": "2-3 Sätze", "ausstattung": ["Wasser","Strom","Entsorgung","WC"], "lat": 0.0, "lng": 0.0 },
  "umgebung": "2 Sätze: Strand, Ort, Charakter der Umgebung",
  "highlights": [ { "name": "Sehenswürdigkeit", "entfernung": "3 km", "info": "max 10 Wörter" } ],
  "versorgung": { "einkauf": "max 10 Wörter", "entsorgung": "max 10 Wörter" },
  "saison": "1 Satz: Wetter/Saison-Hinweis für den genannten Monat",
  "alternativen": [ { "name": "...", "entfernung": "5 km", "typ": "kostenlos", "info": "max 8 Wörter" } ],
  "tipp": "1 praktischer Hinweis"
}

REGELN:
- "highlights": 2-3 wirklich sehenswerte Orte in der Nähe (Altstadt, Strand, Naturpark, Aussichtspunkt …).
- 2-3 realistische Alternativen in der Nähe, verschiedene Preisklassen.
- "ausstattung": nur Plausibles; wenn unbekannt, leere Liste.
- Ehrlich zur Rechtslage: Spanien streng (Wildcampen verboten, Bußgelder), Frankreich 1 Nacht meist erlaubt, Deutschland geduldet.
- Empfiehl im "tipp" die Verifikation via park4night.`

const REROLL_PROMPT = `Du bist Experte für Wohnmobil-Reisen in Europa. Schlage einen ANDEREN Übernachtungsort für EINE Etappe vor.
Antworte NUR mit validem JSON, kein Markdown:
{ "bis": "Übernachtungsort", "km": 480, "fahrzeit": "4,5 h", "region": "Region", "kurz": "max 6 Wörter", "typ": "kostenlos", "lat": 0.0, "lng": 0.0 }

REGELN:
- Gleiche Fahrtrichtung beibehalten (der Folgetag muss erreichbar bleiben), ähnliche Tagesdistanz (±25%).
- "typ" genau einer von: "kostenlos", "oft kostenlos (prüfen)", "günstig (unter 10€)", "kostenpflichtig".
- Koordinaten in Dezimalgrad. Texte extrem kurz.`

const PRAEF = {
  meer: { label: "Meer / Küste", text: "Meerblick oder direkt am Meer", Icon: Waves },
  see: { label: "See / Fluss", text: "Seeufer oder Flussnähe", Icon: Anchor },
  natur: { label: "Natur", text: "Natur, Wald oder Berge", Icon: Trees },
  stadt: { label: "Stadt", text: "in oder nahe einer schönen Stadt", Icon: Building2 },
  egal: { label: "Egal", text: "keine spezielle Präferenz", Icon: Compass },
}

const TYP_CFG = {
  "kostenlos": { bg: FREE_SOFT, color: FREE, label: "Kostenlos" },
  "oft kostenlos (prüfen)": { bg: AMBER_SOFT, color: AMBER, label: "Oft gratis" },
  "günstig (unter 10€)": { bg: SEA_SOFT, color: SEA, label: "Günstig" },
  "kostenpflichtig": { bg: "#FAECE7", color: "#993C1D", label: "Kostenpflichtig" },
}

const LOAD_STEPS = [
  "Strecke wird analysiert …",
  "Etappen werden getaktet …",
  "Stellplätze entlang der Route werden gesucht …",
  "Koordinaten werden geprüft …",
]

const EXAMPLES = [
  { s: "Andújar, Spanien", z: "Augsburg, Deutschland", st: ["Costa del Azahar", "Camargue"] },
  { s: "Hamburg", z: "Lissabon", st: ["Bretagne", "Atlantikküste"] },
  { s: "München", z: "Nordkap, Norwegen", st: ["Ostseeküste", "Lofoten"] },
]

// ────────────────────────── Helper ──────────────────────────
const uid = () => Math.random().toString(36).slice(2, 10)

function typCfg(typ) {
  const key = (typ || "").toLowerCase()
  return TYP_CFG[key] || TYP_CFG["oft kostenlos (prüfen)"]
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + "T12:00:00")
  d.setDate(d.getDate() + n)
  return d
}
function fmtShort(d) {
  return d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })
}
function fmtNum(d) {
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })
}
function monthName(d) {
  return d.toLocaleDateString("de-DE", { month: "long" })
}

function parseRoute(text) {
  const clean = text.replace(/```json|```/g, "").trim()
  const start = clean.indexOf("{")
  if (start === -1) return null
  const body = clean.slice(start)
  try { return JSON.parse(body) } catch (_) {}
  try {
    let depth = 0, inStr = false, esc = false, last = -1
    for (let i = 0; i < body.length; i++) {
      const c = body[i]
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue }
      if (c === '"') inStr = true
      else if (c === "{" || c === "[") depth++
      else if (c === "}" || c === "]") { depth--; if (depth === 2) last = i }
    }
    if (last > -1) return JSON.parse(body.slice(0, last + 1) + "]}")
  } catch (_) {}
  return null
}

function parseLoose(text) {
  const clean = text.replace(/```json|```/g, "").trim()
  const s = clean.indexOf("{")
  if (s === -1) return null
  let body = clean.slice(s)
  try { return JSON.parse(body) } catch (_) {}
  let inStr = false, esc = false, stack = []
  for (let i = 0; i < body.length; i++) {
    const c = body[i]
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue }
    if (c === '"') inStr = true
    else if (c === "{") stack.push("}")
    else if (c === "[") stack.push("]")
    else if (c === "}" || c === "]") stack.pop()
  }
  let cand = body
  if (inStr) cand += '"'
  cand = cand.replace(/,\s*$/, "")
  try { return JSON.parse(cand + stack.reverse().join("")) } catch (_) {}
  return null
}

// Sicherheitsnetz: zu kurze Folge-Etappen zusammenlegen, bis die Tages-km ausgenutzt sind
function mergeShortStages(etappen, maxKm) {
  const out = etappen.map(e => ({ ...e }))
  let i = 0
  while (i < out.length - 1) {
    const a = out[i], b = out[i + 1]
    const kmA = Number(a.km) || 0, kmB = Number(b.km) || 0
    if (kmA + kmB <= maxKm) {
      const h1 = parseFloat(String(a.fahrzeit || "").replace(",", "."))
      const h2 = parseFloat(String(b.fahrzeit || "").replace(",", "."))
      out.splice(i, 2, {
        ...b,
        von: a.von,
        km: kmA + kmB,
        fahrzeit: !isNaN(h1) && !isNaN(h2) ? `${(h1 + h2).toFixed(1).replace(".", ",")} h` : b.fahrzeit,
      })
    } else {
      i++
    }
  }
  return out
}

// ────────────────────────── KI-Endpunkt ──────────────────────────
// PROXY_URL leer lassen → direkter Aufruf der Claude-API. Das funktioniert
// NUR in der angemeldeten claude.ai-Vorschau, NICHT auf einer öffentlich
// geteilten Artifact-Seite.
// Für eine öffentlich erreichbare Version hier die URL deiner eigenen
// Proxy-Function eintragen (hält den API-Key serverseitig), z. B.:
//   const PROXY_URL = "https://DEIN-PROJEKT.netlify.app/.netlify/functions/claude"
const PROXY_URL = "/.netlify/functions/claude"
const API_ENDPOINT = PROXY_URL || "https://api.anthropic.com/v1/messages"

async function callClaude(content, maxTokens, timeoutMs) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 45000)
  let res
  try {
    res = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: maxTokens || 1200,
        messages: [{ role: "user", content }],
      }),
      signal: ctrl.signal,
    })
  } catch (e) {
    clearTimeout(t)
    if (e?.name === "AbortError") {
      throw new Error("Zeitüberschreitung: Die KI hat nicht geantwortet. Auf einer öffentlich geteilten Artifact-Seite funktioniert die Live-Planung nur über eine eigene Proxy-Function (PROXY_URL im Code setzen).")
    }
    throw new Error("Keine Verbindung zur KI. In der angemeldeten claude.ai-App läuft die Planung direkt; für eine öffentliche Version muss PROXY_URL auf deine eigene Proxy-Function zeigen.")
  }
  clearTimeout(t)
  if (!res.ok) throw new Error(`API ${res.status}`)
  const data = await res.json()
  if (data?.error) throw new Error(data.error?.message || "API-Fehler")
  return data.content?.map(b => b.text || "").join("") || ""
}

// ────────────────────────── Leaflet ──────────────────────────
function useLeaflet() {
  const [ready, setReady] = useState(typeof window !== "undefined" && !!window.L)
  useEffect(() => {
    if (window.L) { setReady(true); return }
    if (!document.querySelector("link[data-leaflet]")) {
      const link = document.createElement("link")
      link.rel = "stylesheet"
      link.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"
      link.setAttribute("data-leaflet", "")
      document.head.appendChild(link)
    }
    const existing = document.querySelector("script[data-leaflet]")
    if (existing) { existing.addEventListener("load", () => setReady(true)); return }
    const s = document.createElement("script")
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"
    s.setAttribute("data-leaflet", "")
    s.onload = () => setReady(true)
    document.body.appendChild(s)
  }, [])
  return ready
}

function RouteMap({ start, etappen, focus, onSelect, overlayTitle, overlaySub, fill }) {
  const ready = useLeaflet()
  const ref = useRef(null)
  const mapInst = useRef(null)

  useEffect(() => {
    if (!ready || !ref.current) return
    const L = window.L
    if (mapInst.current) { mapInst.current.remove(); mapInst.current = null }

    const map = L.map(ref.current, { scrollWheelZoom: false, attributionControl: false })
    mapInst.current = map
    L.control.attribution({ prefix: false }).addAttribution("© OpenStreetMap").addTo(map)
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18 }).addTo(map)

    const latlngs = []

    if (start && typeof start.lat === "number") {
      const sIcon = L.divIcon({
        className: "",
        html: `<div style="width:24px;height:24px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#2C2C2A;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>`,
        iconSize: [24, 24], iconAnchor: [12, 22],
      })
      L.marker([start.lat, start.lng], { icon: sIcon }).addTo(map)
        .bindPopup(`<b>Start: ${start.name || ""}</b>`)
      latlngs.push([start.lat, start.lng])
    }

    etappen.forEach((e, idx) => {
      if (typeof e.lat !== "number" || typeof e.lng !== "number") return
      const isDest = idx === etappen.length - 1
      const free = (e.typ || "").includes("kostenlos")
      const color = isDest ? DEST : (free ? FREE : SEA)
      const inner = isDest
        ? `<div style="width:28px;height:28px;border-radius:50%;background:${color};color:#fff;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">
             <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M4 22V4M4 4l11 4-4 4 4 4-11 0"/></svg></div>`
        : `<div style="width:26px;height:26px;border-radius:50%;background:${color};color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${idx + 1}</div>`
      const icon = L.divIcon({ className: "", html: inner, iconSize: [28, 28], iconAnchor: [14, 14] })
      const m = L.marker([e.lat, e.lng], { icon }).addTo(map)
      m.bindPopup(
        `<div style="font-family:sans-serif;font-size:13px;line-height:1.45;min-width:120px">
          <strong>${isDest ? "Ziel" : "Tag " + (idx + 1)}: ${e.bis || ""}</strong><br>
          <span style="color:#666;font-size:12px">${e.region || ""} · ${e.km} km</span>
        </div>`
      )
      m.on("click", () => onSelect && onSelect(e.id))
      latlngs.push([e.lat, e.lng])
    })

    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: DEST, weight: 4, opacity: 0.9 }).addTo(map)
      map.fitBounds(latlngs, { padding: [44, 44] })
    } else if (latlngs.length === 1) {
      map.setView(latlngs[0], 8)
    } else {
      map.setView([44, 4], 5)
    }

    return () => { if (mapInst.current) { mapInst.current.remove(); mapInst.current = null } }
  }, [ready, etappen, start])

  useEffect(() => {
    if (focus && mapInst.current) {
      const m = mapInst.current
      m.flyTo([focus.lat, focus.lng], Math.max(m.getZoom(), 9), { duration: 0.6 })
    }
  }, [focus])

  return (
    <div style={{ position: "relative", borderRadius: fill ? 18 : 22, overflow: "hidden", border: "1px solid #E0D6C4", boxShadow: "0 20px 50px -32px rgba(40,56,46,.4)", height: fill ? "calc(100dvh - 210px)" : "min(72vh, 620px)", minHeight: fill ? 360 : 420 }}>
      <div ref={ref} style={{ position: "absolute", inset: 0, background: "#eef3f6" }} />
      {!ready && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 13, color: "#6E7C73", background: "#eef3f6" }}>
          <Loader2 size={16} className="sr-spin" /> Karte wird geladen …
        </div>
      )}

      {/* Overlay-Zusammenfassung */}
      {(overlayTitle || overlaySub) && (
        <div style={{ position: "absolute", left: 16, top: 16, zIndex: 500, background: "rgba(255,253,248,.94)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", border: "1px solid #EBE2D1", borderRadius: 16, padding: "13px 16px", boxShadow: "0 10px 30px -14px rgba(40,56,46,.4)", maxWidth: 240 }}>
          {overlayTitle && <div className="sr-serif" style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-.01em", marginBottom: 3, color: "#1C2B26" }}>{overlayTitle}</div>}
          {overlaySub && <div style={{ fontSize: 12.5, color: "#7C8A82", lineHeight: 1.4 }}>{overlaySub}</div>}
        </div>
      )}

      {/* Legende */}
      <div style={{ position: "absolute", left: 16, bottom: 16, zIndex: 500, display: "flex", gap: 14, background: "rgba(255,253,248,.94)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", border: "1px solid #EBE2D1", borderRadius: 13, padding: "9px 14px", boxShadow: "0 10px 30px -14px rgba(40,56,46,.4)" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 600, color: "#3C4B43" }}>
          <span style={{ width: 11, height: 11, borderRadius: "50%", border: `3px solid ${ACCENT}`, background: "#fff" }} />Übernachtung
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 600, color: "#3C4B43" }}>
          <span style={{ width: 18, height: 4, borderRadius: 2, background: DEST }} />Strecke
        </span>
      </div>
    </div>
  )
}

// ────────────────────────── Picker-Karte (Start/Ziel per Pin) ──────────────────────────
function PickerMap({ startCoord, zielCoord, onPick }) {
  const ready = useLeaflet()
  const ref = useRef(null)
  const mapInst = useRef(null)
  const markers = useRef({})
  const pickRef = useRef(onPick)
  useEffect(() => { pickRef.current = onPick })

  useEffect(() => {
    if (!ready || !ref.current || mapInst.current) return
    const L = window.L
    const map = L.map(ref.current, { scrollWheelZoom: false, attributionControl: false })
    mapInst.current = map
    L.control.attribution({ prefix: false }).addAttribution("© OpenStreetMap").addTo(map)
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18 }).addTo(map)
    const pts = [startCoord, zielCoord].filter(Boolean).map(c => [c.lat, c.lng])
    if (pts.length === 2) map.fitBounds(pts, { padding: [40, 40] })
    else if (pts.length === 1) map.setView(pts[0], 6)
    else map.setView([46, 6], 4)
    map.on("click", e => pickRef.current && pickRef.current(e.latlng.lat, e.latlng.lng))
    return () => { map.remove(); mapInst.current = null }
  }, [ready])

  useEffect(() => {
    const L = window.L, map = mapInst.current
    if (!map) return
    ;["start", "ziel"].forEach(key => {
      const c = key === "start" ? startCoord : zielCoord
      if (markers.current[key]) { map.removeLayer(markers.current[key]); markers.current[key] = null }
      if (c && typeof c.lat === "number") {
        const color = key === "start" ? ACCENT : DEST
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>`,
          iconSize: [22, 22], iconAnchor: [11, 20],
        })
        markers.current[key] = L.marker([c.lat, c.lng], { icon }).addTo(map)
      }
    })
    const pts = [startCoord, zielCoord].filter(Boolean).map(c => [c.lat, c.lng])
    if (pts.length === 2) map.fitBounds(pts, { padding: [40, 40] })
    else if (pts.length === 1) map.setView(pts[0], 6)
  }, [startCoord, zielCoord, ready])

  return (
    <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", border: "0.5px solid var(--color-border-secondary)" }}>
      <div ref={ref} style={{ height: 240, width: "100%", background: "var(--color-background-secondary)", cursor: "crosshair" }} />
      {!ready && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 13, color: "var(--color-text-secondary)", background: "var(--color-background-secondary)" }}>
          <Loader2 size={16} className="sr-spin" /> Karte wird geladen …
        </div>
      )}
    </div>
  )
}

// ────────────────────────── Kleinteile ──────────────────────────
function TypBadge({ typ }) {
  const c = typCfg(typ)
  return (
    <span style={{ background: c.bg, color: c.color, fontSize: 11, fontWeight: 600, padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap" }}>
      {c.label}
    </span>
  )
}

function ausstattungIcon(name) {
  const n = (name || "").toLowerCase()
  if (n.includes("wasser")) return Droplets
  if (n.includes("strom")) return Zap
  if (n.includes("entsorg") || n.includes("abwasser")) return RefreshCw
  if (n.includes("einkauf") || n.includes("super")) return ShoppingBag
  if (n.includes("wc") || n.includes("toilet") || n.includes("dusch")) return MapPinned
  return CircleDot
}

function Skeleton({ w, h, r }) {
  return <div className="sr-shimmer" style={{ width: w || "100%", height: h || 14, borderRadius: r || 7 }} />
}

function SectionLabel({ children }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--color-text-tertiary)", margin: "16px 0 8px", textTransform: "uppercase", letterSpacing: 0.6 }}>
      {children}
    </div>
  )
}

// ────────────────────────── Etappen-Detail ──────────────────────────
function StageDetail({ detail }) {
  if (detail?.loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "10px 0" }}>
        <Skeleton h={64} r={12} />
        <Skeleton w="70%" />
        <Skeleton w="50%" />
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--color-text-tertiary)" }}>
          <Loader2 size={13} className="sr-spin" /> Stellplatz-Details werden geladen …
        </div>
      </div>
    )
  }
  if (detail?.error) {
    return <div style={{ padding: "12px 0", color: "var(--color-text-danger)", fontSize: 13 }}>{detail.error}</div>
  }
  const d = detail?.data
  if (!d) return null
  const sp = d.stellplatz || {}
  const gmaps = typeof sp.lat === "number"
    ? `https://www.google.com/maps/search/?api=1&query=${sp.lat},${sp.lng}`
    : null
  const p4n = typeof sp.lat === "number"
    ? `https://park4night.com/de/search?lat=${sp.lat}&lng=${sp.lng}`
    : null

  return (
    <div style={{ paddingTop: 4 }}>
      {/* Stellplatz */}
      <div style={{ background: "linear-gradient(#F0F5F0,#EAF1EB)", border: "1px solid #D7E5DA", borderRadius: 16, padding: "16px 17px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
            <MapPin size={16} color={ACCENT_DK} style={{ flexShrink: 0 }} />
            <span style={{ fontSize: 14, fontWeight: 600, color: ACCENT_DK }}>{sp.name || "Stellplatz"}</span>
          </div>
          {sp.kosten && <span style={{ fontSize: 12, fontWeight: 700, color: ACCENT_DK, whiteSpace: "nowrap", background: "rgba(255,255,255,.65)", padding: "3px 9px", borderRadius: 999 }}>{sp.kosten}</span>}
        </div>
        {sp.beschreibung && <p style={{ fontSize: 13, color: ACCENT_DK, margin: "8px 0 0", lineHeight: 1.55, opacity: 0.92 }}>{sp.beschreibung}</p>}
        {Array.isArray(sp.ausstattung) && sp.ausstattung.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            {sp.ausstattung.map((a, i) => {
              const I = ausstattungIcon(a)
              return (
                <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: ACCENT_DK, background: "rgba(255,255,255,0.6)", padding: "3px 9px", borderRadius: 999 }}>
                  <I size={13} /> {a}
                </span>
              )
            })}
          </div>
        )}
        <div style={{ display: "flex", gap: 14, marginTop: 10, flexWrap: "wrap" }}>
          {gmaps && (
            <a href={gmaps} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: ACCENT_DK, textDecoration: "none" }}>
              <ExternalLink size={13} /> Google Maps
            </a>
          )}
          {p4n && (
            <a href={p4n} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: ACCENT_DK, textDecoration: "none" }}>
              <ExternalLink size={13} /> park4night prüfen
            </a>
          )}
        </div>
      </div>

      {/* Umgebung */}
      {d.umgebung && (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <Compass size={15} color="var(--color-text-secondary)" style={{ flexShrink: 0, marginTop: 2 }} />
          <p style={{ fontSize: 13, color: "var(--color-text-primary)", margin: 0, lineHeight: 1.55 }}>{d.umgebung}</p>
        </div>
      )}

      {/* Saison */}
      {d.saison && (
        <div style={{ display: "flex", gap: 8, marginTop: 12, background: SEA_SOFT, borderRadius: 10, padding: "10px 12px" }}>
          <CloudSun size={15} color={SEA} style={{ flexShrink: 0, marginTop: 1 }} />
          <span style={{ fontSize: 12.5, color: SEA, lineHeight: 1.5 }}>{d.saison}</span>
        </div>
      )}

      {/* Highlights */}
      {Array.isArray(d.highlights) && d.highlights.length > 0 && (
        <div>
          <SectionLabel>Sehenswert in der Nähe</SectionLabel>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {d.highlights.filter(h => h && h.name).map((h, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 10, background: "var(--color-background-secondary)", borderRadius: 10, padding: "10px 12px" }}>
                <Landmark size={14} color={DEST} style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text-primary)" }}>{h.name}</span>
                    {h.entfernung && <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>{h.entfernung}</span>}
                  </div>
                  {h.info && <div style={{ fontSize: 12, color: "var(--color-text-secondary)", marginTop: 2 }}>{h.info}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Versorgung */}
      {d.versorgung && (d.versorgung.einkauf || d.versorgung.entsorgung) && (
        <div>
          <SectionLabel>Versorgung</SectionLabel>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {d.versorgung.einkauf && (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <ShoppingBag size={14} color="var(--color-text-secondary)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span style={{ fontSize: 12.5, color: "var(--color-text-primary)", lineHeight: 1.5 }}>{d.versorgung.einkauf}</span>
              </div>
            )}
            {d.versorgung.entsorgung && (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <RefreshCw size={14} color="var(--color-text-secondary)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span style={{ fontSize: 12.5, color: "var(--color-text-primary)", lineHeight: 1.5 }}>{d.versorgung.entsorgung}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Alternativen */}
      {Array.isArray(d.alternativen) && d.alternativen.length > 0 && (
        <div>
          <SectionLabel>Alternativen in der Nähe</SectionLabel>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {d.alternativen.filter(a => a && a.name).map((a, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 10, background: "var(--color-background-secondary)", borderRadius: 10, padding: "10px 12px" }}>
                <CircleDot size={14} color="var(--color-text-tertiary)" style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 13, fontWeight: 500, color: "var(--color-text-primary)" }}>{a.name}</span>
                    {a.typ && <TypBadge typ={a.typ} />}
                    {a.entfernung && <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>{a.entfernung}</span>}
                  </div>
                  {a.info && <div style={{ fontSize: 12, color: "var(--color-text-secondary)", marginTop: 3 }}>{a.info}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tipp */}
      {d.tipp && (
        <div style={{ display: "flex", gap: 8, marginTop: 14, background: AMBER_SOFT, borderRadius: 10, padding: "10px 12px" }}>
          <Info size={14} color={AMBER} style={{ flexShrink: 0, marginTop: 2 }} />
          <span style={{ fontSize: 12, color: AMBER, lineHeight: 1.5 }}>{d.tipp}</span>
        </div>
      )}
    </div>
  )
}

// ────────────────────────── Etappen-Karte ──────────────────────────
function StageItem({ etappe, index, isLast, isOpen, detail, dateLabel, nights, busy, onToggle, onFocus, onReroll, onSkip, onNights }) {
  const isDest = isLast
  const dotColor = isDest ? DEST : ((etappe.typ || "").includes("kostenlos") ? FREE : SEA)

  const actionBtn = {
    display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 500,
    color: "var(--color-text-secondary)", background: "transparent",
    border: "0.5px solid var(--color-border-secondary)", borderRadius: 8,
    padding: "5px 10px", cursor: "pointer",
  }

  return (
    <div className="sr-stage" style={{ display: "flex", gap: 16, animationDelay: `${Math.min(index * 60, 400)}ms` }}>
      {/* Timeline */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, width: 36 }}>
        <div style={{ width: 36, height: 36, borderRadius: "50%", background: dotColor, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, boxShadow: `0 5px 12px -3px ${dotColor}88` }}>
          {isDest ? <Flag size={15} /> : index + 1}
        </div>
        {!isLast && <div style={{ width: 2, flex: 1, background: "linear-gradient(#CFDAD0,#E6DECE)", marginTop: 6, minHeight: 24 }} />}
      </div>

      {/* Card */}
      <div style={{ flex: 1, minWidth: 0, paddingBottom: 14 }}>
        <div
          onClick={onToggle}
          role="button"
          aria-expanded={isOpen}
          className="sr-card sr-hover"
          style={{
            background: "#FFFDF8",
            border: `1px solid ${isOpen ? ACCENT : "#EBE2D1"}`,
            borderRadius: 20, padding: "18px 20px", cursor: "pointer",
            boxShadow: isOpen ? "0 18px 40px -26px rgba(40,56,46,.55)" : "0 10px 28px -24px rgba(40,56,46,.4)",
          }}
        >
          {/* Datum + Nächte */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
            {dateLabel && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, color: "#6E6450", background: "#F1ECE0", padding: "5px 12px", borderRadius: 999 }}>
                <CalendarDays size={13} /> {dateLabel}
              </span>
            )}
            {nights > 1 && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: SEA, background: SEA_SOFT, padding: "3px 9px", borderRadius: 999 }}>
                <Moon size={11} /> {nights} Nächte
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="sr-serif" style={{ fontSize: 21, fontWeight: 600, letterSpacing: "-.012em", color: "#1C2B26", lineHeight: 1.14 }}>
                {etappe.von} <span style={{ color: "#9AA69D", fontWeight: 400 }}>→</span> {etappe.bis}
              </div>
              <div style={{ fontSize: 12, color: "var(--color-text-secondary)", marginTop: 3, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Gauge size={12} /> {etappe.km} km
                </span>
                {etappe.fahrzeit && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Clock size={12} /> {etappe.fahrzeit}
                  </span>
                )}
                {etappe.region && <span style={{ color: "var(--color-text-tertiary)" }}>· {etappe.region}</span>}
              </div>
              {etappe.kurz && <div style={{ fontSize: 12, color: "var(--color-text-tertiary)", marginTop: 3 }}>{etappe.kurz}</div>}
            </div>
            <TypBadge typ={etappe.typ} />
            <ChevronDown size={17} color="var(--color-text-secondary)" style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform .2s", flexShrink: 0 }} />
          </div>

          {isOpen && (
            <div onClick={e => e.stopPropagation()} style={{ marginTop: 12, borderTop: "0.5px solid var(--color-border-tertiary)", paddingTop: 12 }}>
              {/* Aktionen */}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                <button onClick={onFocus} className="sr-act" style={actionBtn}>
                  <MapPinned size={13} /> Karte
                </button>
                <span style={{ display: "inline-flex", alignItems: "center", border: "0.5px solid var(--color-border-secondary)", borderRadius: 8, overflow: "hidden" }}>
                  <button onClick={() => onNights(-1)} disabled={nights <= 1} className="sr-act" style={{ ...actionBtn, border: "none", borderRadius: 0, opacity: nights <= 1 ? 0.4 : 1 }} aria-label="Nacht entfernen">
                    <Minus size={13} />
                  </button>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-primary)", padding: "0 4px", display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Moon size={12} /> {nights}
                  </span>
                  <button onClick={() => onNights(1)} className="sr-act" style={{ ...actionBtn, border: "none", borderRadius: 0 }} aria-label="Nacht hinzufügen">
                    <Plus size={13} />
                  </button>
                </span>
                {!isDest && (
                  <button onClick={onReroll} disabled={busy} className="sr-act" style={{ ...actionBtn, color: ACCENT }}>
                    {busy ? <Loader2 size={13} className="sr-spin" /> : <Dices size={13} />} Neu würfeln
                  </button>
                )}
                {!isDest && (
                  <button onClick={onSkip} className="sr-act" style={{ ...actionBtn, color: "#993C1D" }}>
                    <Trash2 size={13} /> Überspringen
                  </button>
                )}
              </div>
              <StageDetail detail={detail} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ────────────────────────── Haupt-App ──────────────────────────
function StellplatzRouter() {
  const todayStr = new Date().toISOString().slice(0, 10)

  const [start, setStart] = useState("Andújar, Spanien")
  const [ziel, setZiel] = useState("Augsburg, Deutschland")
  const [startCoord, setStartCoord] = useState(null)
  const [zielCoord, setZielCoord] = useState(null)
  const [pickMode, setPickMode] = useState(null) // null | "start" | "ziel"
  const [stops, setStops] = useState(["Costa del Azahar", "Camargue"])
  const [stopInput, setStopInput] = useState("")
  const [startDate, setStartDate] = useState(todayStr)
  const [planMode, setPlanMode] = useState("distanz") // "distanz" = nach Tagesstrecke, "dauer" = nach Reisedauer
  const [minKm, setMinKm] = useState(300)
  const [maxKm, setMaxKm] = useState(500)
  const [tripDays, setTripDays] = useState(5)
  const [praeferenz, setPraeferenz] = useState("meer")
  const [tab, setTab] = useState("planen") // "planen" | "etappen" | "karte"

  const [loading, setLoading] = useState(false)
  const [loadStep, setLoadStep] = useState(0)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [details, setDetails] = useState({})
  const [focus, setFocus] = useState(null)
  const [nightsMap, setNightsMap] = useState({})
  const [rerolling, setRerolling] = useState({})
  const rerollHist = useRef({})
  const detailGuard = useRef({})

  const praeferenzText = (PRAEF[praeferenz] || PRAEF.meer).text

  // Lade-Schritte rotieren
  useEffect(() => {
    if (!loading) return
    setLoadStep(0)
    const t = setInterval(() => setLoadStep(s => (s + 1) % LOAD_STEPS.length), 2200)
    return () => clearInterval(t)
  }, [loading])

  // ── Datumslogik: Ankunftsdatum je Etappe (flexibel über Nächte) ──
  const stageDates = useMemo(() => {
    if (!result?.etappen) return {}
    const out = {}
    let offset = 0
    result.etappen.forEach((e, i) => {
      const arrive = addDays(startDate, i + offset)
      const n = nightsMap[e.id] || 1
      out[e.id] = { arrive, nights: n }
      offset += n - 1
    })
    return out
  }, [result, startDate, nightsMap])

  const lastStage = result?.etappen?.[result.etappen.length - 1]
  const arrivalDate = lastStage ? stageDates[lastStage.id]?.arrive : null
  const totalNights = result?.etappen?.reduce((s, e) => s + (nightsMap[e.id] || 1), 0) || 0

  // ── Zwischenstopp-Chips ──
  const addStop = () => {
    const v = stopInput.trim().replace(/,$/, "")
    if (v && !stops.includes(v)) setStops(p => [...p, v])
    setStopInput("")
  }
  const onStopKey = e => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addStop() }
    if (e.key === "Backspace" && !stopInput && stops.length) setStops(p => p.slice(0, -1))
  }

  const swap = () => {
    setStart(ziel); setZiel(start)
    setStartCoord(zielCoord); setZielCoord(startCoord)
  }

  // ── Start/Ziel per Pin auf der Karte ──
  async function reverseGeocode(lat, lng) {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=10&accept-language=de`)
      const j = await r.json()
      const a = j.address || {}
      const place = a.city || a.town || a.village || a.municipality || a.county || j.name || ""
      const country = a.country || ""
      return [place, country].filter(Boolean).join(", ")
    } catch (_) { return "" }
  }

  const handlePick = (lat, lng) => {
    const coord = { lat, lng }
    const fallback = `${lat.toFixed(3)}, ${lng.toFixed(3)}`
    if (pickMode === "start") { setStartCoord(coord); setStart(fallback) }
    else if (pickMode === "ziel") { setZielCoord(coord); setZiel(fallback) }
    reverseGeocode(lat, lng).then(name => {
      if (!name) return
      if (pickMode === "start") setStart(name)
      else if (pickMode === "ziel") setZiel(name)
    })
  }

  // ── Route generieren ──
  const generate = useCallback(async () => {
    if (!start.trim() || !ziel.trim()) return
    setLoading(true); setError(null); setResult(null)
    setExpanded(null); setDetails({}); setFocus(null); setNightsMap({})
    detailGuard.current = {}; rerollHist.current = {}; setRerolling({})

    const planRule = planMode === "dauer"
      ? `GESAMTDAUER VORGEGEBEN: Plane GENAU ${tripDays} Fahretappen (= ${tripDays} Reisetage). Verteile die Gesamtstrecke möglichst gleichmäßig auf diese ${tripDays} Etappen (jede Etappe ~ Gesamtstrecke/${tripDays} km). Ignoriere jede km-Spanne. Die letzte Etappe endet exakt am Ziel.`
      : `Tagesstrecke: jede Etappe außer der letzten MUSS zwischen ${minKm} und ${maxKm} km liegen (PFLICHT-SPANNE). Anzahl Etappen = Gesamtstrecke / ~${maxKm}, aufgerundet.`
    const userMsg = `${ROUTE_PROMPT}

---
Start: ${start}${startCoord ? ` (genaue Koordinaten ${startCoord.lat.toFixed(4)}, ${startCoord.lng.toFixed(4)} — exakt verwenden)` : ""}
Ziel: ${ziel}${zielCoord ? ` (genaue Koordinaten ${zielCoord.lat.toFixed(4)}, ${zielCoord.lng.toFixed(4)} — exakt verwenden)` : ""}
${stops.length ? `Zwischenstopps (in Reihenfolge): ${stops.join(", ")}` : ""}
${planRule}
Stellplatz-Präferenz: ${praeferenzText}
Nur kostenlose oder günstige Park-Übernachtung, kein Campingplatz.`

    try {
      const text = await callClaude(userMsg, 1600)
      const parsed = parseRoute(text)
      if (!parsed?.etappen?.length) throw new Error("Route konnte nicht gelesen werden. Bitte erneut versuchen.")
      const cleaned = planMode === "dauer" ? parsed.etappen : mergeShortStages(parsed.etappen, maxKm)
      parsed.etappen = cleaned.map(e => ({ ...e, id: uid() }))
      parsed.totalKm = parsed.etappen.reduce((s, e) => s + (Number(e.km) || 0), 0)
      setResult(parsed)
      setTab("etappen")
    } catch (e) {
      setError(e.message || "Route konnte nicht generiert werden.")
    } finally {
      setLoading(false)
    }
  }, [start, ziel, startCoord, zielCoord, stops, planMode, minKm, maxKm, tripDays, praeferenzText])

  // ── Details laden ──
  const loadDetail = useCallback(async (etappe, force) => {
    const id = etappe.id
    if (!force && detailGuard.current[id]) return
    detailGuard.current[id] = true
    setDetails(prev => ({ ...prev, [id]: { loading: true } }))

    const arrive = stageDates[id]?.arrive
    const monat = arrive ? monthName(arrive) : monthName(new Date())

    const userMsg = `${DETAIL_PROMPT}

---
Übernachtungsort: ${etappe.bis} (Region: ${etappe.region || "—"}), Koordinaten ${etappe.lat}, ${etappe.lng}.
Reise: ${start} → ${ziel}. Präferenz: ${praeferenzText}. Reisemonat: ${monat}.
Nur kostenlose/günstige Park-Übernachtung, kein Campingplatz mit Rezeption.`

    try {
      const text = await callClaude(userMsg, 2000, 40000)
      const data = parseLoose(text)
      if (!data) throw new Error("Details nicht lesbar")
      setDetails(prev => ({ ...prev, [id]: { data } }))
    } catch (e) {
      detailGuard.current[id] = false
      const msg = e?.message && /Zeitüberschreitung|Verbindung/.test(e.message)
        ? "Details konnten nicht geladen werden (KI-Aufruf nicht abgeschlossen). Auf der öffentlichen claude.ai-Seite sind wiederholte Aufrufe unzuverlässig — die selbst gehostete Netlify-Version lädt die Details zuverlässig. Etappe erneut antippen zum Wiederholen."
        : "Details konnten nicht geladen werden. Etappe erneut antippen."
      setDetails(prev => ({ ...prev, [id]: { error: msg } }))
    }
  }, [start, ziel, praeferenzText, stageDates])

  const toggleStage = useCallback(etappe => {
    setExpanded(prev => {
      const next = prev === etappe.id ? null : etappe.id
      if (next !== null) loadDetail(etappe)
      return next
    })
  }, [loadDetail])

  const selectFromMap = useCallback(id => {
    const e = result?.etappen?.find(x => x.id === id)
    if (!e) return
    setExpanded(id)
    setTab("etappen")
    loadDetail(e)
  }, [result, loadDetail])

  const focusStage = etappe => { setFocus({ lat: etappe.lat, lng: etappe.lng, key: Date.now() }); setTab("karte") }

  // ── Nächte anpassen (verschiebt alle Folgedaten) ──
  const changeNights = (id, delta) => {
    setNightsMap(prev => ({ ...prev, [id]: Math.max(1, (prev[id] || 1) + delta) }))
  }

  // ── Etappe neu würfeln ──
  const rerollStage = useCallback(async etappe => {
    const idx = result.etappen.findIndex(e => e.id === etappe.id)
    if (idx === -1 || idx === result.etappen.length - 1) return
    setRerolling(p => ({ ...p, [etappe.id]: true }))
    const hist = rerollHist.current[etappe.id] || []
    const next = result.etappen[idx + 1]

    const userMsg = `${REROLL_PROMPT}

---
Etappe: von ${etappe.von} Richtung ${next ? next.bis : ziel}.
Bisheriger Übernachtungsort (NICHT erneut vorschlagen): ${[etappe.bis, ...hist].join(", ")}.
Max. km pro Tag: ${maxKm}. Stellplatz-Präferenz: ${praeferenzText}.
Nur kostenlose oder günstige Park-Übernachtung, kein Campingplatz.`

    try {
      const text = await callClaude(userMsg, 600)
      const data = parseLoose(text)
      if (!data?.bis) throw new Error("x")
      rerollHist.current[etappe.id] = [...hist, etappe.bis]
      detailGuard.current[etappe.id] = false
      setDetails(prev => { const p = { ...prev }; delete p[etappe.id]; return p })
      setResult(prev => {
        const etappen = prev.etappen.map(e => ({ ...e }))
        etappen[idx] = { ...etappen[idx], ...data }
        if (etappen[idx + 1]) etappen[idx + 1].von = data.bis
        const totalKm = etappen.reduce((s, e) => s + (Number(e.km) || 0), 0)
        return { ...prev, etappen, totalKm }
      })
      if (expanded === etappe.id) loadDetail({ ...etappe, ...data }, true)
    } catch (_) {
      setDetails(prev => ({ ...prev, [etappe.id]: { ...(prev[etappe.id] || {}), error: "Neuer Vorschlag fehlgeschlagen. Bitte erneut versuchen." } }))
    } finally {
      setRerolling(p => ({ ...p, [etappe.id]: false }))
    }
  }, [result, ziel, maxKm, praeferenzText, expanded, loadDetail])

  // ── Etappe überspringen ──
  const skipStage = useCallback(etappe => {
    setResult(prev => {
      const idx = prev.etappen.findIndex(e => e.id === etappe.id)
      if (idx === -1 || idx === prev.etappen.length - 1 || prev.etappen.length < 2) return prev
      const etappen = prev.etappen.map(e => ({ ...e }))
      const removed = etappen.splice(idx, 1)[0]
      const next = etappen[idx]
      next.von = removed.von
      next.km = (Number(removed.km) || 0) + (Number(next.km) || 0)
      const h1 = parseFloat(String(removed.fahrzeit || "").replace(",", "."))
      const h2 = parseFloat(String(next.fahrzeit || "").replace(",", "."))
      next.fahrzeit = !isNaN(h1) && !isNaN(h2) ? `${(h1 + h2).toFixed(1).replace(".", ",")} h` : next.fahrzeit
      const totalKm = etappen.reduce((s, e) => s + (Number(e.km) || 0), 0)
      return { ...prev, etappen, totalKm }
    })
    setExpanded(null)
  }, [])

  const fillExample = ex => { setStart(ex.s); setZiel(ex.z); setStops(ex.st) }

  // ── Styles ──
  const labelStyle = { fontSize: 12, fontWeight: 600, color: "var(--color-text-secondary)", marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }
  const stepBtn = { display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, flexShrink: 0, borderRadius: 10, border: "1px solid var(--color-border-secondary)", background: "transparent", color: ACCENT_DK, cursor: "pointer" }
  const fieldStyle = {
    width: "100%", boxSizing: "border-box", fontSize: 14, padding: "11px 12px",
    border: "1px solid var(--color-border-primary)", borderRadius: 10,
    background: "var(--color-background-secondary)", color: "var(--color-text-primary)", outline: "none",
  }
  const pinBtn = { display: "flex", alignItems: "center", justifyContent: "center", width: 44, flexShrink: 0, borderRadius: 10, border: "1px solid var(--color-border-primary)", background: "var(--color-background-secondary)", color: "var(--color-text-secondary)", cursor: "pointer" }
  const pinBtnActive = { borderColor: ACCENT, color: ACCENT_DK, background: ACCENT_SOFT }

  return (
    <div className="sr-root sr-app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Spectral:wght@400;500;600&family=Hanken+Grotesk:wght@400;500;600;700;800&display=swap');
        .sr-root{
          --color-background-primary:#FFFDF8;
          --color-background-secondary:#FBF8F1;
          --color-background-tertiary:#F3EEE3;
          --color-text-primary:#1C2B26;
          --color-text-secondary:#6E7C73;
          --color-text-tertiary:#9AA69D;
          --color-border-tertiary:#EBE2D1;
          --color-border-secondary:#E7DECC;
          --color-border-primary:#E0D6C4;
          --color-text-danger:#993C1D;
          font-family:'Hanken Grotesk', var(--font-sans), system-ui, sans-serif;
        }
        .sr-serif{font-family:${SERIF}}
        .leaflet-container{font-family:'Hanken Grotesk',sans-serif;background:#eef3f6!important}
        .leaflet-control-zoom a{color:#1E4D3A!important;border-radius:9px!important}
        .leaflet-bar{border:none!important;box-shadow:0 4px 14px rgba(28,43,38,.16)!important}
        .sr-spin{animation:srspin 1s linear infinite}
        @keyframes srspin{to{transform:rotate(360deg)}}
        .sr-input:focus{border-color:${ACCENT}!important;box-shadow:0 0 0 3px ${ACCENT}22;background:var(--color-background-primary)!important}
        .sr-pref{transition:all .15s;cursor:pointer}
        .sr-pref:hover{border-color:${ACCENT}!important}
        .sr-gen{transition:filter .15s, transform .1s}
        .sr-gen:hover{filter:brightness(1.08)}
        .sr-gen:active{transform:scale(.99)}
        .sr-act{transition:background .15s}
        .sr-act:hover{background:var(--color-background-secondary)}
        .sr-hover{transition:box-shadow .15s, transform .15s}
        .sr-hover:hover{transform:translateY(-1px)}
        .sr-range{accent-color:${ACCENT};width:100%}
        .sr-stage{animation:srUp .4s ease both}
        @keyframes srUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        .sr-shimmer{background:linear-gradient(90deg,var(--color-background-secondary) 25%,var(--color-border-tertiary) 50%,var(--color-background-secondary) 75%);background-size:200% 100%;animation:srSh 1.4s infinite}
        @keyframes srSh{from{background-position:200% 0}to{background-position:-200% 0}}
        .sr-bar{position:relative;overflow:hidden}
        .sr-bar::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,${ACCENT}55,transparent);animation:srSh 1.2s infinite}
        .sr-chip{transition:all .15s;cursor:pointer}
        .sr-chip:hover{border-color:${ACCENT}!important;color:${ACCENT}!important}
        @media(min-width:560px){.sr-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}}
        .sr-stats{grid-template-columns:repeat(2,1fr)}
        /* ── Mobile App-Shell ── */
        .sr-app{position:relative;display:flex;flex-direction:column;height:100dvh;max-height:100dvh;max-width:460px;margin:0 auto;background:${PAPER};color:#1C2B26;overflow:hidden;box-shadow:0 0 60px -20px rgba(40,56,46,.25)}
        .sr-top{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:calc(env(safe-area-inset-top) + 12px) 18px 12px;background:rgba(243,238,227,.9);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid #E4DCCB;z-index:10}
        .sr-main{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;padding:18px 16px calc(env(safe-area-inset-bottom) + 86px)}
        .sr-main::-webkit-scrollbar{display:none}
        .sr-main{scrollbar-width:none}
        .sr-tabbar{position:absolute;left:0;right:0;bottom:0;flex-shrink:0;display:flex;align-items:stretch;justify-content:space-around;height:calc(64px + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom);background:rgba(255,253,248,.94);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border-top:1px solid #E7DECC;z-index:20}
        .sr-tab{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:44px;border:none;background:transparent;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;padding:8px 4px;color:#9AA69D;transition:color .15s}
        .sr-tab[data-active="true"]{color:${ACCENT}}
        .sr-tab span{font-size:11px;font-weight:600;letter-spacing:.01em}
        .sr-tab:active{transform:scale(.94)}
        .sr-fab{transition:filter .15s, transform .1s}
        .sr-fab:active{transform:scale(.98)}
        /* größere Touch-Targets auf Mobile */
        .sr-pref{min-height:44px}
        .sr-act{min-height:38px}
        @media(min-width:760px){.sr-stats{grid-template-columns:repeat(2,1fr)}}
      `}</style>

      {/* Top-Bar */}
      <header className="sr-top">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 34, height: 34, borderRadius: 10, background: `linear-gradient(150deg, ${ACCENT}, ${ACCENT_DK})`, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 12px rgba(22,58,44,.28)", flexShrink: 0 }}>
            <Navigation size={17} color="#EAF3ED" />
          </div>
          <div style={{ lineHeight: 1.1 }}>
            <div className="sr-serif" style={{ fontSize: 18, fontWeight: 600, letterSpacing: "-.01em", color: "#1C2B26" }}>Stellplatz-Router</div>
            <div style={{ fontSize: 11, color: "#7C8A82" }}>{tab === "planen" ? "Route planen" : tab === "etappen" ? "Deine Etappen" : "Karte"}</div>
          </div>
        </div>
        <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#E2D9C7", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 12.5, color: "#5C5240", flexShrink: 0 }}>TM</div>
      </header>

      <main className="sr-main">

        {tab === "planen" && (<>
        {/* Hero (kompakt) */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: TERRA, marginBottom: 7 }}>Reiseplanung · Wohnmobil</div>
          <h1 className="sr-serif" style={{ margin: 0, fontWeight: 500, fontSize: 25, lineHeight: 1.12, letterSpacing: "-.015em", color: "#1C2B26" }}>Finde deinen Weg von Stellplatz zu Stellplatz.</h1>
        </div>

      {/* ── Planungs-Karte ── */}
      <div style={{ background: "#FFFDF8", border: "1px solid #EBE2D1", borderRadius: 20, padding: "18px 16px", boxShadow: "0 18px 40px -30px rgba(40,56,46,.28)" }}>

        {/* Start / Ziel mit Tausch-Button */}
        <div style={{ display: "flex", gap: 12, alignItems: "stretch", marginBottom: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 32 }}>
            <div style={{ width: 11, height: 11, borderRadius: "50%", border: `2.5px solid ${ACCENT}` }} />
            <div style={{ width: 2, flex: 1, background: "var(--color-border-secondary)", margin: "4px 0" }} />
            <MapPin size={15} color={DEST} />
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            <div>
              <label style={labelStyle}>Startpunkt</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input className="sr-input" style={fieldStyle} value={start} onChange={e => { setStart(e.target.value); setStartCoord(null) }} placeholder="z. B. München" />
                <button onClick={() => setPickMode(pickMode === "start" ? null : "start")} title="Auf Karte setzen" aria-label="Startpunkt auf Karte setzen" className="sr-act" style={{ ...pinBtn, ...(pickMode === "start" || startCoord ? pinBtnActive : {}) }}>
                  <MapPinned size={16} />
                </button>
              </div>
            </div>
            <div>
              <label style={labelStyle}>Ziel</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input className="sr-input" style={fieldStyle} value={ziel} onChange={e => { setZiel(e.target.value); setZielCoord(null) }} placeholder="z. B. Lissabon" />
                <button onClick={() => setPickMode(pickMode === "ziel" ? null : "ziel")} title="Auf Karte setzen" aria-label="Ziel auf Karte setzen" className="sr-act" style={{ ...pinBtn, ...(pickMode === "ziel" || zielCoord ? pinBtnActive : {}) }}>
                  <MapPinned size={16} />
                </button>
              </div>
            </div>
          </div>
          <button onClick={swap} title="Start und Ziel tauschen" aria-label="Start und Ziel tauschen" className="sr-act" style={{ alignSelf: "center", border: "0.5px solid var(--color-border-secondary)", background: "var(--color-background-primary)", borderRadius: 10, padding: 9, cursor: "pointer", color: "var(--color-text-secondary)" }}>
            <ArrowUpDown size={15} />
          </button>
        </div>

        {/* Picker-Karte für Start/Ziel */}
        {pickMode && (
          <div className="sr-stage" style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 8 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: ACCENT_DK, display: "flex", alignItems: "center", gap: 6 }}>
                <MapPinned size={14} /> Tippe auf die Karte, um {pickMode === "start" ? "den Startpunkt" : "das Ziel"} zu setzen
              </span>
              <button onClick={() => setPickMode(null)} className="sr-chip" style={{ fontSize: 12, fontWeight: 600, padding: "5px 13px", borderRadius: 999, border: `1px solid ${ACCENT}`, background: ACCENT_SOFT, color: ACCENT_DK }}>Fertig</button>
            </div>
            <PickerMap startCoord={startCoord} zielCoord={zielCoord} onPick={handlePick} />
          </div>
        )}

        {/* Zwischenstopps als Chips */}
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}><RouteIcon size={13} /> Zwischenstopps <span style={{ fontWeight: 400, color: "var(--color-text-tertiary)" }}>· optional, ⏎ fügt hinzu</span></label>
          <div className="sr-input" style={{ ...fieldStyle, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", padding: "8px 10px", cursor: "text" }}>
            {stops.map((s, i) => (
              <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 500, background: ACCENT_SOFT, color: ACCENT_DK, padding: "4px 6px 4px 10px", borderRadius: 999 }}>
                {s}
                <button onClick={() => setStops(p => p.filter((_, j) => j !== i))} aria-label={`${s} entfernen`} style={{ border: "none", background: "transparent", cursor: "pointer", color: ACCENT_DK, display: "flex", padding: 2 }}>
                  <X size={12} />
                </button>
              </span>
            ))}
            <input
              value={stopInput}
              onChange={e => setStopInput(e.target.value)}
              onKeyDown={onStopKey}
              onBlur={addStop}
              placeholder={stops.length ? "" : "z. B. Camargue"}
              style={{ flex: 1, minWidth: 120, border: "none", outline: "none", background: "transparent", fontSize: 14, color: "var(--color-text-primary)", padding: "3px 2px" }}
            />
          </div>
        </div>

        {/* Reisedatum + Präferenz */}
        <div className="sr-grid2" style={{ marginBottom: 14 }}>
          <div style={{ marginBottom: 12 }}>
            <label style={labelStyle}><CalendarDays size={13} /> Abfahrtsdatum</label>
            <input type="date" className="sr-input" style={fieldStyle} value={startDate} onChange={e => setStartDate(e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}><Sparkles size={13} /> Stellplatz-Präferenz</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {Object.entries(PRAEF).map(([key, p]) => {
                const active = praeferenz === key
                return (
                  <button key={key} onClick={() => setPraeferenz(key)} className="sr-pref" style={{
                    display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600,
                    padding: "7px 12px", borderRadius: 999,
                    border: `1px solid ${active ? ACCENT : "var(--color-border-secondary)"}`,
                    background: active ? ACCENT_SOFT : "transparent",
                    color: active ? ACCENT_DK : "var(--color-text-secondary)",
                  }}>
                    <p.Icon size={14} /> {p.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Planungsmodus */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ ...labelStyle }}><RouteIcon size={13} /> Planen nach</label>
          <div style={{ display: "flex", gap: 6, background: "var(--color-background-secondary)", padding: 4, borderRadius: 12 }}>
            {[{ k: "distanz", l: "Tagesstrecke", I: Gauge }, { k: "dauer", l: "Reisedauer", I: Clock }].map(m => {
              const on = planMode === m.k
              return (
                <button key={m.k} onClick={() => setPlanMode(m.k)} style={{
                  flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                  fontSize: 13, fontWeight: 600, padding: "8px 10px", borderRadius: 9, cursor: "pointer", border: "none",
                  background: on ? "var(--color-background-primary)" : "transparent",
                  color: on ? ACCENT_DK : "var(--color-text-tertiary)",
                  boxShadow: on ? "0 1px 3px rgba(0,0,0,.08)" : "none",
                }}>
                  <m.I size={14} /> {m.l}
                </button>
              )
            })}
          </div>
        </div>

        {planMode === "distanz" ? (
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}><Gauge size={13} /> Mindeststrecke pro Tag</label>
              <span style={{ fontSize: 13, fontWeight: 700, color: ACCENT_DK, background: ACCENT_SOFT, padding: "3px 10px", borderRadius: 999 }}>{minKm} km</span>
            </div>
            <input type="range" min={100} max={750} step={25} value={minKm}
              onChange={e => { const v = Number(e.target.value); setMinKm(v); if (v > maxKm) setMaxKm(v) }} className="sr-range" />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "14px 0 6px" }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}><Gauge size={13} /> Maximalstrecke pro Tag</label>
              <span style={{ fontSize: 13, fontWeight: 700, color: ACCENT_DK, background: ACCENT_SOFT, padding: "3px 10px", borderRadius: 999 }}>{maxKm} km</span>
            </div>
            <input type="range" min={150} max={800} step={25} value={maxKm}
              onChange={e => { const v = Number(e.target.value); setMaxKm(v); if (v < minKm) setMinKm(v) }} className="sr-range" />
            <div style={{ fontSize: 11.5, color: "var(--color-text-tertiary)", marginTop: 8 }}>
              Etappen werden zwischen {minKm} und {maxKm} km pro Tag geplant.
            </div>
          </div>
        ) : (
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}><Clock size={13} /> Reisedauer</label>
              <span style={{ fontSize: 13, fontWeight: 700, color: ACCENT_DK, background: ACCENT_SOFT, padding: "3px 10px", borderRadius: 999 }}>{tripDays} {tripDays === 1 ? "Tag" : "Tage"}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button onClick={() => setTripDays(d => Math.max(2, d - 1))} className="sr-chip" aria-label="Weniger Tage" style={stepBtn}><Minus size={16} /></button>
              <input type="range" min={2} max={14} step={1} value={tripDays} onChange={e => setTripDays(Number(e.target.value))} className="sr-range" style={{ flex: 1 }} />
              <button onClick={() => setTripDays(d => Math.min(14, d + 1))} className="sr-chip" aria-label="Mehr Tage" style={stepBtn}><Plus size={16} /></button>
            </div>
            <div style={{ fontSize: 11.5, color: "var(--color-text-tertiary)", marginTop: 8 }}>
              Die KI verteilt die Gesamtstrecke gleichmäßig auf {tripDays} Etappen und berechnet die Tagesleistung automatisch.
            </div>
          </div>
        )}

        {/* Generieren */}
        <button onClick={generate} disabled={loading || !start.trim() || !ziel.trim()} className="sr-gen" style={{
          width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          background: `linear-gradient(135deg, ${ACCENT}, ${ACCENT_DK})`, color: "#fff",
          border: "none", borderRadius: 12, padding: "13px 16px", fontSize: 15, fontWeight: 600,
          cursor: loading ? "wait" : "pointer", opacity: loading || !start.trim() || !ziel.trim() ? 0.7 : 1,
          boxShadow: `0 4px 14px ${ACCENT}55`,
        }}>
          {loading ? <Loader2 size={17} className="sr-spin" /> : <Sparkles size={17} />}
          {loading ? "Route wird erstellt …" : "Route generieren"}
        </button>
      </div>

      {/* ── Lade-Zustand ── */}
      {loading && (
        <div className="sr-stage" style={{ marginTop: 16, background: "var(--color-background-primary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: 16, padding: 20, textAlign: "center" }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--color-text-primary)", marginBottom: 4 }}>{LOAD_STEPS[loadStep]}</div>
          <div style={{ fontSize: 12, color: "var(--color-text-tertiary)", marginBottom: 12 }}>KI plant deine Etappen — das dauert einen Moment</div>
          <div className="sr-bar" style={{ height: 6, borderRadius: 999, background: "var(--color-background-secondary)" }} />
        </div>
      )}

      {/* ── Fehler ── */}
      {error && !loading && (
        <div className="sr-stage" style={{ marginTop: 16, display: "flex", gap: 10, alignItems: "flex-start", background: "#FAECE7", borderRadius: 14, padding: "14px 16px" }}>
          <AlertTriangle size={17} color="#993C1D" style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "#993C1D" }}>{error}</div>
            <button onClick={generate} style={{ marginTop: 8, fontSize: 12.5, fontWeight: 600, color: "#993C1D", background: "rgba(255,255,255,.6)", border: "none", borderRadius: 8, padding: "6px 12px", cursor: "pointer" }}>
              Erneut versuchen
            </button>
          </div>
        </div>
      )}

      {/* ── Leerer Zustand ── */}
      {!result && !loading && !error && (
        <div style={{ marginTop: 16, textAlign: "center", padding: "10px 0 4px" }}>
          <div style={{ fontSize: 12.5, color: "var(--color-text-tertiary)", marginBottom: 8 }}>Oder probiere eine Beispielroute:</div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            {EXAMPLES.map((ex, i) => (
              <button key={i} onClick={() => fillExample(ex)} className="sr-chip" style={{ fontSize: 12, fontWeight: 500, padding: "6px 13px", borderRadius: 999, border: "1px solid var(--color-border-secondary)", background: "transparent", color: "var(--color-text-secondary)" }}>
                {ex.s.split(",")[0]} → {ex.z.split(",")[0]}
              </button>
            ))}
          </div>
        </div>
      )}

      </>)}

      {/* ── Etappen-Tab ── */}
      {tab === "etappen" && (
        result && !loading ? (
        <div style={{ marginTop: 2 }}>
          {/* Ergebnis-Header */}
          <div className="sr-stage" style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: TERRA, marginBottom: 8 }}>Deine Route</div>
            {result.summary && (
              <h2 className="sr-serif" style={{ margin: 0, fontWeight: 500, fontSize: 26, letterSpacing: "-.01em", maxWidth: 680, lineHeight: 1.18, color: "#1C2B26" }}>{result.summary}</h2>
            )}
          </div>

          {/* Stat-Chips */}
          <div className="sr-stage sr-stats" style={{ display: "grid", gap: 14, marginBottom: 28 }}>
            {[
              { Icon: RouteIcon, label: "Etappen", value: result.etappen.length, sub: "Tagesfahrten" },
              { Icon: Gauge, label: "Strecke", value: `≈ ${result.totalKm} km`, sub: "Gesamtdistanz" },
              { Icon: CalendarDays, label: "Abfahrt", value: fmtNum(addDays(startDate, 0)), sub: "Start" },
              { Icon: Flag, label: "Ankunft", value: arrivalDate ? fmtNum(arrivalDate) : "—", sub: `${totalNights} Nächte` },
            ].map((s, i) => (
              <div key={i} style={{ background: "#FFFDF8", border: "1px solid #EBE2D1", borderRadius: 16, padding: "15px 18px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, color: TERRA, marginBottom: 7 }}>
                  <s.Icon size={15} />
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "#9AA69D" }}>{s.label}</span>
                </div>
                <div className="sr-serif" style={{ fontSize: 23, fontWeight: 600, letterSpacing: "-.01em", color: "#1C2B26" }}>{s.value}</div>
                <div style={{ fontSize: 12.5, color: "#8A958C", marginTop: 1 }}>{s.sub}</div>
              </div>
            ))}
          </div>

          {/* Etappen-Timeline */}
          {result.etappen.map((e, i) => {
            const sd = stageDates[e.id]
            return (
              <StageItem
                key={e.id}
                etappe={e}
                index={i}
                isLast={i === result.etappen.length - 1}
                isOpen={expanded === e.id}
                detail={details[e.id]}
                dateLabel={sd ? fmtShort(sd.arrive) : null}
                nights={sd?.nights || 1}
                busy={!!rerolling[e.id]}
                onToggle={() => toggleStage(e)}
                onFocus={() => focusStage(e)}
                onReroll={() => rerollStage(e)}
                onSkip={() => skipStage(e)}
                onNights={d => changeNights(e.id, d)}
              />
            )
          })}

          {/* Hinweis */}
          <p style={{ fontSize: 13, color: "#A7B0A6", lineHeight: 1.6, margin: "8px 4px 0" }}>
            KI-generierte Vorschläge. Verfügbarkeit, Preise und Rechtslage vor Ort prüfen — z. B. via parsk4ightsoder gBschlider=ung.Nächte aj Etappe aind wlex"iel snpasseark.          </dp
        </div>
      ) ) : (
          <div style={{ mextAlign: "center", padding: "10px -24x", culor: "#8A958C",}}>
            <douteIcon size={130 color="#9C9BFA9 style={{ marginBottom: 182}} />
            <div style={{ wontSize: 15, fontWeight: 600,
culor: "#8E7C73;, marginBottom: 4 }}>{Nochkein  Route</div>
            {div style={{ fontSize: 13.5, fineHeight: 1.65}}>{lane Gzurste in  Route< im ab ─�lanen "./div>
            <button onClick={g) => setTrb("klanen" } className="sr-cfab style={{ marginTop: 16, barder: "none", borderRadius: 12, padding: "131x 18px"  fontSize: 14, contWeight: 600,
culor: "#8ff",
background: `linear-gradient(150deg, ${ACCENT}, ${ACCENT_DK})`, dursor: "pointer" }}>
ZumPlanen /button>
          </div>
        <
       }

      {/* ── Earte,Tab ── */}
      {tab === "earte")&& (
        result & (
          <doute<Map            <tartD=result.suart}             <tappen.=result.etappen.             <fcus={(fcus=             <oSelfecD=relectFromMap              <fill            <oerl�ayTtle="{(( => {
               onst labs = result.etappen[iesult.etappen.length - 1}]               onst la= result.euart}.nime=& (esult.euart}nime=split(",")[0]}: (
esult.etappen[i0]?von =| "").rplit(",")[0]}               onst lb= (Nabs .bis)=| "").rplit(",")[0]}               eturn (a&& (b? `${(a → ${zb` : ""eine Route<"             })(}
             oerl�aySub{`${sesult.etappen.length  Etappen u· �� ${result.totalKm} km`u· {totalNights} Nächte` 
           /
      ) ) : (
          <div style={{ mextAlign: "center", padding: "10px -24x", culor: "#8A958C",}}>
            <dapPinned size={130 color="#9C9BFA9 style={{ marginBottom: 182}} />
            <div style={{ wontSize: 15, fontWeight: 600,
culor: "#8E7C73;, marginBottom: 4 }}>{Kine Rarte,/div>
            {div style={{ fontSize: 13.5, fineHeight: 1.65}}>{lane Gzurste in  Route< im ab ─�lanen "./div>
           /div>
        <
       }

      /dain"

      {/* ── Lottom:Tab Bar *��─ */}
      <dna className="sr-sabbar{>
        <[
           {id: uklanen"  label: "APanen"  lcon: Campakss},
           {id: ukeappen", vabel: "Etappen", vcon: RouteIcon,},
           {id: ukarte") vabel: "EKrte") vcon: RapPinned s,
         .map((t=> (
           button key={itid}
className="sr-sabb" ata-active="tab === "tid}
cnClick={g) => setTrb("tid}} aria-label={`tlabel}<aria-lurrent["tab === "tid}

            {dtIcon size={123 styrokeidth:"tab === "tid}? `2.4: (} />
             span >`tlabel}</span>
           /button>
         )}

      /dna 
     /div>
   )


 
mport u{ creteLRot s} rom{ "retct-dm/cslent("
creteLRot (dcusent<.getEleent<ById("oot{").repdedr(<tellplatz-outer</>
)
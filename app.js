"use strict";
/* FullTrak: lista di tracciamenti. Per ora un solo tipo: "animanga" (tier list di anime e manga).
   Dati: localStorage "fulltrak-dati" + file fulltrak.json in un repo GitHub privato (sincronizzazione). */

const FT_VERSION = "1.3.1"; // la scrive "Pubblica FullTrak.ps1": non cambiarla a mano
const KEY = "fulltrak-dati", KCFG = "fulltrak-github", KVIEW = "fulltrak-vista", FILE = "fulltrak.json";
const DEFAULT_TYPES = [["A", "Anime"], ["M", "Manga"], ["W", "Manhwa"], ["H", "Manhua"], ["S", "Sequel"], ["O", "SpinOff"]];
// Elenchi di cose "da una volta" (film, volumi unici): ognuna con nome, date, riviste/riletture e collegamento (solo per le date).
const ONE = {
  filmList: { count: "films", label: "Film", add: "+ Film", t: "ANIME", again: "Rivisto", agains: "Riviste", box: "frw" },
  volList: { count: "volumes", label: "Volume", add: "+ Volume unico", t: "MANGA", again: "Riletto", agains: "Riletture", box: "vrr" },
};
// Sotto-serie (sequel, spin-off, prequel…) stanno tutte in it.sequels; kind = id del tipo con sub = true (crea una zona nei dettagli).
const seqKind = (t, x) => typeName(t, x.kind);
// Ordini dentro una fascia (tier.sort); "…d" = decrescente.
const SORTS = { manual: "Preferenza", order: "Cronologico ↑", orderd: "Cronologico ↓", alpha: "Alfabetico A→Z", alphad: "Alfabetico Z→A" };
const DEFAULT_TIERS = [
  ["AMALA", "#ff00ff"], ["A-DO-VO♥", "#ff80ab"], ["ADORO", "#00e000"], ["M'È GARBATO", "#2e9e3e"],
  ["MEH GARBATO", "#06b8b8"], ["POTEVO ANCHE FARE ALTRO EH", "#4f86e0"], ["NON MI HA PRESO", "#ff4040"],
  ["MILAN", "#a0602a"], ["DROPPATO", "#a64dff"], ["BOH/IN SOSPESO/IMPOSSIBILE DA VALUTARE/ABORTITO", "#ffe000"],
];

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const col = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#888888");
const httpsUrl = (u) => (/^https:\/\//.test(u || "") ? u : "");
const sum = (a) => a.reduce((x, y) => x + (+y || 0), 0);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString("it-IT");

function blank() {
  return { app: "fulltrak", v: 1, trackers: [{ id: "animanga", type: "animanga", name: "Anime & Manga",
    tiers: DEFAULT_TIERS.map(([name, color], i) => ({ id: "t" + i, name, color })), tiersU: 0, items: [], deleted: {} }] }; // tipi e ordinamenti: normalize
}

/* Completa i dati vecchi o importati; deve dare lo stesso risultato su ogni dispositivo (niente date nuove tranne che per le serie corrette). */
function normalize(d) {
  for (const t of d.trackers) {
    if (!t.types) { t.types = DEFAULT_TYPES.map(([id, name]) => ({ id, name })); t.typesU = 0; }
    if (!t.types.some((x) => "sub" in x)) { // 1.3: Sequel e SpinOff diventano tipi con la loro zona nei dettagli (una volta sola)
      if (!t.types.some((x) => x.id === "O")) t.types.push({ id: "O", name: "SpinOff" });
      for (const x of t.types) x.sub = x.id === "S" || x.id === "O";
    }
    t.tiers.forEach((x, i) => { x.sort ||= i < 2 ? "manual" : "order"; }); // regola del foglio: prime due fasce per preferenza, le altre cronologiche
    for (const it of t.items) {
      if (!it.chapters && it.rereads?.length) { it.chapters = sum(it.rereads); it.rereads = []; it.u = Date.now(); } // solo riletture = erano letture
      for (const x of it.sequels || []) if (!x.kind) { x.kind = x.spin ? "O" : "S"; delete x.spin; }
      // 1.3: film e volumi unici sono elenchi come le stagioni (filmList, volList); films/volumes restano il numero, per le versioni
      // vecchie. Se una versione vecchia ha cambiato il numero, l'elenco si allunga o si accorcia in fondo.
      for (const p of [it, ...(it.sequels || [])]) for (const [key, { count }] of Object.entries(ONE)) {
        p[key] ??= [];
        while (p[key].length < (+p[count] || 0)) p[key].push({ name: "", rw: [] });
        if (p[key].length > (+p[count] || 0)) p[key].length = +p[count] || 0;
      }
      for (const p of [it, ...(it.sequels || [])]) if (p.links.some((l) => l.alt)) { // 1.3: nomi alternativi in un campo solo della serie
        addNames(p, p.links.flatMap((l) => [l.name, ...(l.alt || [])]));
        for (const l of p.links) delete l.alt;
      }
    }
  }
  return d;
}

let db;
try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
if (!db?.trackers) db = blank();
localStorage.setItem(KEY, JSON.stringify(normalize(db)));
let cfg = null;
try { cfg = JSON.parse(localStorage.getItem(KCFG)); } catch { cfg = null; }
// Vista scelta su questo dispositivo: sort = tiers | order | alpha (desc = al contrario), heads = testate delle fasce, compact = senza immagini.
let pref = { sort: "tiers", desc: false, heads: false, compact: false, details: true, tiers: [], types: [], move: false };
try { Object.assign(pref, JSON.parse(localStorage.getItem(KVIEW))); } catch { /* resta quella di base */ }
if (pref.v !== 2) { Object.assign(pref, { heads: false, v: 2 }); localStorage.setItem(KVIEW, JSON.stringify(pref)); } // 1.3: di base senza testate anche dove era già salvata la vista
const savePref = () => localStorage.setItem(KVIEW, JSON.stringify(pref));

/* ---------- Aspetto (come "🎨 Stile e colori" di Frugames): db.look = {stile, scuro, colore, u}, uguale su tutti i dispositivi ---------- */
const LOOK_STILI = [["material", "▢ Material"], ["classico", "✨ Classico"], ["quaderno", "📘 Quaderno"], ["nuvola", "☁️ Nuvola"], ["w7", "🪟 Windows 7"], ["w95", "💾 Windows 95"]];
const LOOK_DUE = ["material", "quaderno", "nuvola", "w7", "w95"]; // stili con chiaro e scuro
const LOOK_SWATCHES = [["", "Originale"], ["#2a5fb0", "Blu"], ["#1f8fa8", "Azzurro"], ["#1f8a55", "Verde"], ["#a8323a", "Rosso"],
  ["#b8611f", "Arancione"], ["#a8327a", "Rosa"], ["#5a5f6b", "Grigio"]];
const LOOK_VARS = ["--bg", "--m1", "--m2", "--m3", "--m4", "--mp", "--mon", "--msec", "--monsec", "--mout", "--moutv", "--pc", "--onpc", "--muted", "--text"];
const appLook = () => ({ stile: "material", scuro: true, colore: "", ...(db.look || {}) });
// Dentro un tracciamento con un aspetto suo (t.look.own) vale quello, altrimenti quello dell'app.
const lookOf = () => { const t = view.screen === "tracker" && tr(); return t?.look?.own ? { ...appLook(), ...t.look } : appLook(); };
// Stile, chiaro/scuro e colore: scope "t" = del tracciamento aperto, altrimenti dell'app.
function lookControls(L, scope = "") {
  const sc = scope ? ` data-scope="${scope}"` : "";
  const segBtn = (v, label, on) => `<button type="button" class="${on ? "on" : ""}" aria-pressed="${on}" data-act="look" data-k="scuro" data-v="${v}"${sc}>${label}</button>`;
  return `<div class="fchips" role="group" aria-label="Stile">${LOOK_STILI.map(([v, s]) => `<button type="button" class="fchip ${L.stile === v ? "on" : ""}"
      aria-pressed="${L.stile === v}" data-act="look" data-k="stile" data-v="${v}"${sc}>${s}</button>`).join("")}</div>
    ${LOOK_DUE.includes(L.stile) ? `<div class="seg" role="group" aria-label="Chiaro o scuro">${segBtn("", "☀️ Chiaro", !L.scuro)}${segBtn("1", "🌙 Scuro", L.scuro)}</div>` : ""}
    <div class="swatches">${LOOK_SWATCHES.map(([c, n]) => `<button type="button" class="sw ${L.colore === c ? "on" : ""}" data-act="look" data-k="colore" data-v="${c}"${sc}
        style="background:${c || "conic-gradient(#d0bcff, #8fb3d6, #008080, #d0bcff)"}" title="${n}" aria-label="${n}"></button>`).join("")}
      <label class="pill small" style="display:inline-flex;align-items:center;gap:6px">Altro… <input type="color" id="look-color"${sc} value="${L.colore || "#7e57c2"}"></label></div>`;
}
function renderTrackLook() {
  const t = tr(), own = !!t.look?.own;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Aspetto di "${esc(t.name)}"</h2>
    <label class="tier-edit"><input type="checkbox" data-act="look-own" ${own ? "checked" : ""}><span>Aspetto suo (se no usa quello dell'app, da ⚙)</span></label>
    ${own ? lookControls(lookOf(), "t") : ""}
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Chiudi</button></div></form>`;
}
// Cambia l'aspetto dell'app o del tracciamento aperto (scope "t").
function setLook(scope, k, v) {
  if (scope === "t") { const t = tr(); t.look = { ...lookOf(), own: true, [k]: v, u: Date.now() }; }
  else db.look = { ...appLook(), [k]: v, u: Date.now() };
}
function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d / (1 - Math.abs(2 * l - 1)), l];
}
function rgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255));
}
const lum = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
// Il colore scelto dà la tinta a tutti i colori non grigi dello stile; ognuno tiene la sua luminanza, così le scritte restano leggibili.
function tint(hex, h, s) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), [, os] = hsl(...c);
  if (os < 0.08) return hex;
  const ns = s < 0.08 ? 0.06 : os, want = lum(c);
  let lo = 0, hi = 1;
  for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (lum(rgb(h, ns, mid)) < want) lo = mid; else hi = mid; }
  return "#" + rgb(h, ns, (lo + hi) / 2).map((v) => v.toString(16).padStart(2, "0")).join("");
}
function applyLook() {
  const L = lookOf(), root = document.documentElement;
  root.dataset.stile = LOOK_STILI.some(([v]) => v === L.stile) ? L.stile : "material";
  root.classList.toggle("chiaro", LOOK_DUE.includes(L.stile) && !L.scuro);
  for (const v of LOOK_VARS) root.style.removeProperty(v);
  const cs = getComputedStyle(root);
  if (/^#[0-9a-f]{6}$/i.test(L.colore)) {
    const [h, s] = hsl(...[1, 3, 5].map((i) => parseInt(L.colore.slice(i, i + 2), 16)));
    for (const v of LOOK_VARS) { const x = cs.getPropertyValue(v).trim(); if (/^#[0-9a-f]{6}$/i.test(x)) root.style.setProperty(v, tint(x, h, s)); }
  }
  $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--bg").trim();
}

let view = { screen: "home" }, q = "";
const tr = () => db.trackers.find((t) => t.id === view.id);
const app = $("#app"), dlg = $("#dlg");

function persist() {
  localStorage.setItem(KEY, JSON.stringify(db));
  scheduleSync();
}

/* ---------- Calcoli ---------- */
const byAlpha = (a, b) => a.title.localeCompare(b.title, "it");
const byOrder = (a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || byAlpha(a, b);
const SORT_FN = { manual: (a, b) => a.pos - b.pos, order: byOrder, orderd: (a, b) => byOrder(b, a), alpha: byAlpha, alphad: (a, b) => byAlpha(b, a) };
// una serie con una fascia sparita finisce nell'ultima
const tierOf = (t, it) => (t.tiers.some((x) => x.id === it.tier) ? it.tier : t.tiers[t.tiers.length - 1]?.id);
const typeName = (t, k) => t.types.find((x) => x.id === k)?.name || k;
const parts = (it) => [it, ...(it.sequels || [])]; // la serie e i suoi sequel
const tot = (it, k) => sum(parts(it).map((p) => p[k]));
function nums(it) {
  const ss = parts(it).flatMap((p) => p.seasons);
  return { ep: sum(ss.map((s) => s.eps)), rw: sum(ss.flatMap((s) => s.rw)), rr: sum(parts(it).flatMap((p) => p.rereads)),
    frw: sum(parts(it).flatMap((p) => (p.filmList || []).map((f) => f.rw.length))), vrr: sum(parts(it).flatMap((p) => (p.volList || []).map((f) => f.rw.length))) };
}
function line(it) {
  const { ep, rw, rr, frw, vrr } = nums(it), p = [];
  if (ep || rw) p.push(`${ep} ep` + (rw ? ` (+${rw} rivisti)` : ""));
  const films = tot(it, "films"), ch = tot(it, "chapters"), vol = tot(it, "volumes");
  if (films) p.push(`${films} film` + (frw ? ` (+${frw} rivisti)` : ""));
  if (ch || rr) p.push(`${ch} cap` + (rr ? ` (+${rr} riletti)` : ""));
  if (vol) p.push(`${vol} vol` + (vrr ? ` (+${vrr} riletti)` : ""));
  const an = [it.animeFrom && `da ${it.animeFrom}`, it.animeUntil && `fino a ${it.animeUntil}`].filter(Boolean).join(" ");
  const mg = [it.mangaFrom && `dal ${it.mangaFrom}`, it.mangaUntil && `fino al ${it.mangaUntil}`].filter(Boolean).join(" ");
  if (an || mg) p.push([an && `anime ${an}`, mg && `manga ${mg}`].filter(Boolean).join(" → "));
  return p.join(" · ");
}
const alUrl = (l) => `https://anilist.co/${l.t === "MANGA" ? "manga" : "anime"}/${+l.al}`;
const malUrl = (l) => `https://myanimelist.net/${l.t === "MANGA" ? "manga" : "anime"}/${+l.mal}`;
const siteOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
// Ogni collegamento può avere AniList (al), MyAnimeList (mal) o un altro sito (url): anche uno solo dei tre.
function linkEntries(it) {
  const seen = new Set(), out = [];
  for (const p of parts(it)) for (const l of p.links) {
    const u = httpsUrl(l.url), host = siteOf(u);
    for (const e of [l.al && { k: "al", label: "AL", site: "AniList", href: alUrl(l), cls: "" },
      l.mal && { k: "mal", label: "MAL", site: "MyAnimeList", href: malUrl(l), cls: " mal" },
      u && { k: "s:" + host, label: host.split(".")[0], site: host, href: u, cls: " other" }])
      if (e && !seen.has(e.href) && seen.add(e.href)) out.push({ ...e, l, p });
  }
  const rank = (k) => (k === "al" ? 0 : k === "mal" ? 1 : 2);
  return out.sort((a, b) => rank(a.k) - rank(b.k));
}
// Un pulsante per sito (sequel compresi): con un solo indirizzo apre la pagina, con più apre la finestra di scelta.
function linksHtml(it, id) {
  const groups = Map.groupBy(linkEntries(it), (e) => e.k);
  return [...groups.values()].map((all) => {
    const e = all[0];
    if (all.length === 1) return `<a class="lk${e.cls}" href="${esc(e.href)}" target="_blank" rel="noopener" title="${esc(e.site)}">${esc(e.label)}</a>`;
    return `<button type="button" class="lk${e.cls}" data-act="links" data-id="${esc(id)}" data-k="${esc(e.k)}" title="${esc(e.site)}: ${all.length} collegamenti">${esc(e.label)} ▾</button>`;
  }).join("");
}
// Indirizzo incollato a mano: pagina AniList o MyAnimeList → solo quel sito; qualsiasi altro https → altro sito.
function linkFromUrl(u) {
  const m = /^https:\/\/(?:www\.)?(anilist\.co|myanimelist\.net)\/(anime|manga)\/(\d+)/.exec(u);
  if (m) return { t: m[2].toUpperCase(), [m[1] === "anilist.co" ? "al" : "mal"]: +m[3], name: "" };
  return httpsUrl(u) && siteOf(u) ? { url: u, name: siteOf(u) } : null;
}
// Nomi alternativi della serie (uno solo campo): si aggiungono quelli nuovi, senza doppioni né il titolo.
function addNames(p, names) {
  const title = (p.title || "").trim().toLowerCase();
  p.alt = [...new Set([...(p.alt || []), ...names.map((n) => (n || "").trim())])].filter((n) => n && n.toLowerCase() !== title);
}

/* ---------- Schermate ---------- */
function syncHtml() {
  const s = { off: "Non sincronizzato", pending: "Da salvare…", busy: "Sincronizzo…", ok: "Sincronizzato ✓", err: "Errore di sincronizzazione" }[syncState];
  return `<button class="sync ${syncState === "err" ? "err" : ""}" data-act="settings" title="${esc(syncErr)}">${s}</button>`;
}

// Copertine delle prime serie (in ordine di fascia) per la scheda della home.
const homeCovers = (t) => t.tiers.flatMap((x) => t.items.filter((i) => tierOf(t, i) === x.id).sort(SORT_FN.manual))
  .map((i) => httpsUrl(i.links.find((l) => l.cover)?.cover)).filter(Boolean).slice(0, 6);
function render() {
  if (drag) return;
  if (view.screen === "tracker" && tr()) return renderTracker();
  view = { screen: "home" };
  app.innerHTML = `<header class="bar"><h1>FullTrak</h1>${syncHtml()}
      <button class="icon-btn" data-act="settings" aria-label="Impostazioni">⚙</button></header>
    <main class="wrap"><div class="home">${db.trackers.filter((t) => t.home !== false).map((t) => `
      <button class="card" data-act="open" data-id="${esc(t.id)}">
        ${homeCovers(t).length ? `<span class="card-covers">${homeCovers(t).map((c) => `<img src="${esc(c)}" alt="" loading="lazy">`).join("")}</span>` : ""}
        <span class="card-name">${esc(t.name)}</span>
        <span class="card-sub">${t.items.length} serie · ${t.tiers.length} fasce</span>
      </button>`).join("") || `<p class="sub">Nessun tracciamento in home: sceglili da ⚙.</p>`}</div>
      ${isApp() ? "" : `<div><button class="tonal" data-act="install">📲 Installa l'app</button></div>`}
      <footer class="foot">FullTrak versione ${FT_VERSION} · <button class="text small" data-act="news">📜 Novità delle versioni</button></footer></main>`;
}

function renderTracker() {
  const t = tr();
  if (!$("#list")) {
    app.innerHTML = `<header class="bar"><button class="pill" data-act="home">← FullTrak</button>
        <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span></header>
      <main class="wrap"><div class="tools">
        <input class="search" id="q" type="search" placeholder="Cerca una serie…" aria-label="Cerca" value="${esc(q)}">
        <button class="tonal" data-act="stats">Statistiche</button><button class="tonal" data-act="tiers">Fasce</button>
        <button class="tonal" data-act="types">Tipi</button><button class="tonal" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button>
        <button class="tonal" data-act="track-all" title="Prende episodi, capitoli e date da AniList/MyAnimeList per tutte le serie">↻ Tracciamenti</button>
      </div><div id="filters"></div><div id="list"></div></main>
      <button class="fab" data-act="add">+ Aggiungi</button>`;
  }
  $("#sync").innerHTML = syncHtml();
  pref.tiers = pref.tiers.filter((id) => t.tiers.some((x) => x.id === id));
  pref.types = pref.types.filter((id) => t.types.some((x) => x.id === id));
  const byTiers = pref.sort === "tiers", moving = byTiers && pref.move;
  const tog = (k, on, label) => `<button class="fchip ${on ? "on" : ""}" aria-pressed="${on}" data-act="${k}">${label}</button>`;
  $("#filters").innerHTML = `<div class="tools">
      <div class="seg" role="group" aria-label="Ordina">${Object.entries({ tiers: "Per fasce", order: "Cronologico", alpha: "Alfabetico" }).map(([k, s]) =>
        `<button class="${pref.sort === k ? "on" : ""}" aria-pressed="${pref.sort === k}" data-act="sort" data-v="${k}">${s}</button>`).join("")}</div>
      ${moving ? "" : `<button class="fchip" data-act="desc" aria-label="${pref.desc ? "Decrescente" : "Crescente"}">${pref.desc ? "↓ Decrescente" : "↑ Crescente"}</button>`}
      ${byTiers ? tog("heads", pref.heads, "▤ Testate fasce") : ""}${tog("compact", pref.compact, "☰ Compatta")}
      ${tog("details", pref.details, "ℹ Dettagli")}${byTiers ? tog("move", moving, "⠿ Sposta") : ""}</div>
    <div class="fchips">${t.tiers.map((x) => `<button class="fchip ${pref.tiers.includes(x.id) ? "on" : ""}" aria-pressed="${pref.tiers.includes(x.id)}"
        data-act="f-tier" data-v="${esc(x.id)}" style="--c:${col(x.color)}"><span class="dot"></span>${esc(x.name)}</button>`).join("")}</div>
    <div class="fchips">${t.types.map((x) => `<button class="fchip ${pref.types.includes(x.id) ? "on" : ""}" aria-pressed="${pref.types.includes(x.id)}"
        data-act="f-type" data-v="${esc(x.id)}">${esc(x.name)}</button>`).join("")}
      ${pref.tiers.length || pref.types.length ? `<button class="text small" data-act="f-clear">Togli i filtri</button>` : ""}</div>`;
  const ql = q.trim().toLowerCase();
  const show = (it) => (!ql || parts(it).some((p) => [p.title, ...(p.alt || []), ...p.links.map((l) => l.name)].some((n) => (n || "").toLowerCase().includes(ql))))
    && (!pref.tiers.length || pref.tiers.includes(tierOf(t, it)))
    && (!pref.types.length || parts(it).some((p) => p.types.some((k) => pref.types.includes(k)))
      || (it.sequels || []).some((x) => pref.types.includes(x.kind)));
  const filtered = ql || pref.tiers.length || pref.types.length;
  const list = $("#list");
  list.classList.toggle("moving", moving);
  list.classList.toggle("compact", pref.compact);
  list.classList.toggle("nodetails", !pref.details);
  list.classList.toggle("noheads", byTiers && !pref.heads);
  if (!byTiers) {
    const color = Object.fromEntries(t.tiers.map((x) => [x.id, col(x.color)]));
    const its = t.items.filter(show).sort(SORT_FN[pref.sort + (pref.desc ? "d" : "")]);
    list.innerHTML = its.length ? `<section class="tier flat"><h2 class="tier-head">${its.length} serie</h2>
      <ol class="rows">${its.map((it) => rowHtml(t, it, color[tierOf(t, it)])).join("")}</ol></section>` : `<p class="sub">Nessuna serie trovata.</p>`;
    return;
  }
  const rev = pref.desc && !moving; // decrescente: fasce dall'ultima e ogni fascia al contrario (mentre si sposta resta crescente)
  list.innerHTML = (rev ? [...t.tiers].reverse() : t.tiers).map((x) => {
    const its = t.items.filter((i) => tierOf(t, i) === x.id), shown = its.filter(show).sort(SORT_FN[x.sort] || SORT_FN.manual);
    if (rev) shown.reverse();
    if ((filtered || !pref.heads) && !shown.length) return "";
    return `<section class="tier" data-tier="${esc(x.id)}" style="--c:${col(x.color)}">
      <h2 class="tier-head"><span class="dot"></span>${esc(x.name)}<small>${SORTS[x.sort] || ""} · ${its.length}</small></h2>
      <ol class="rows">${shown.map((it) => rowHtml(t, it)).join("")}</ol></section>`;
  }).join("") || `<p class="sub">Nessuna serie trovata.</p>`;
}

function chipsHtml(t, it) {
  const names = [...new Set([...it.types.map((k) => typeName(t, k)), ...(it.sequels || []).map((x) => seqKind(t, x))])];
  return names.length ? `<span class="chips">${names.map((n) => `<b class="chip">${esc(n)}</b>`).join("")}</span>` : "";
}
function rowHtml(t, it, color) {
  const c = httpsUrl(it.links.find((l) => l.cover)?.cover);
  return `<li class="row" data-id="${esc(it.id)}"${color ? ` style="--c:${color}"` : ""}>
    <span class="handle" title="Trascina per spostare" aria-hidden="true">⠿</span>
    <span class="rank" title="Ordine di visione">${it.order ?? "–"}</span>
    ${pref.compact ? "" : c ? `<img class="cover" src="${esc(c)}" alt="" loading="lazy">` : `<span class="cover"></span>`}
    <button class="row-main" data-act="edit" data-id="${esc(it.id)}">
      <span class="title">${esc(it.title)}</span>
      ${chipsHtml(t, it)}
      <span class="sub">${esc(line(it))}</span>
    </button>
    <span class="links">${linksHtml(it, it.id)}</span></li>`;
}

/* ---------- Finestre: modifica serie ---------- */
let draft = null, isNew = false, alResults = [], alMsg = "";
let openBox = new Set(); // riquadri aperti (collegamenti, riviste, riletture): restano com'erano mentre la finestra si ridisegna
let parent = null; // mentre si modifica un sequel: la serie a cui appartiene (draft = il sequel, dentro parent.sequels)

// Aprendosi, una finestra mette il fuoco sul primo campo e sul telefono apre la tastiera: il fuoco va invece alla finestra stessa.
const showModal0 = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () { showModal0.call(this); this.focus(); };
function openEdit(id) {
  const t = tr();
  const it = t.items.find((i) => i.id === id);
  isNew = !it;
  const maxOrder = Math.max(0, ...t.items.map((i) => +i.order || 0));
  draft = it ? structuredClone(it) : { id: uid(), title: "", types: [], tier: t.tiers[Math.min(3, t.tiers.length - 1)].id, pos: 0,
    order: Math.floor(maxOrder) + 1, seasons: [], films: 0, filmList: [], chapters: 0, rereads: [], volumes: 0, volList: [], animeFrom: "", animeUntil: "", mangaFrom: "", mangaUntil: "", links: [], note: "", u: 0 };
  draft.sequels ??= [];
  alResults = []; alMsg = ""; parent = null; openBox = new Set();
  renderEdit();
  dlg.showModal();
}

function renderEdit() {
  const t = tr(), d = draft, top = dlg.scrollTop;
  // A quale collegamento (AniList/MAL) corrisponde una stagione o il manga: da lì si prendono episodi/capitoli e date.
  const box = (k, title, inner) => `<details class="rw-box" data-box="${k}" ${openBox.has(k) ? "open" : ""}><summary>${title}</summary>${inner}</details>`;
  const srcSel = (k, cur, type) => {
    const ls = d.links.filter((l) => l.t === type && (l.al || l.mal));
    return ls.length ? `<div class="rwline"><div class="f src"><span>Prendi da</span><select data-k="${k}" data-src="1" aria-label="Prendi da"><option value="">— non collegata</option>
      ${ls.map((l) => `<option value="${esc(lkKey(l))}" ${lkKey(l) === cur ? "selected" : ""}>${esc([l.name || d.title, l.format, l.year].filter(Boolean).join(" · "))} (${[l.al && "AL", l.mal && "MAL"].filter(Boolean).join("+")})</option>`).join("")}</select></div></div>` : "";
  };
  // Date "dal / al" (AAAA-MM-GG) di una stagione, di una rivista o di una lettura: k = percorso dentro la serie.
  const dates = (k, d) => `<label class="f date"><span>Iniziato il</span><input type="date" data-k="${k}.0" value="${esc(d?.[0] || "")}"></label>
    <label class="f date"><span>Finito il</span><input type="date" data-k="${k}.1" value="${esc(d?.[1] || "")}"></label>`;
  const rwLine = (label, k, v, dk, d, del, i, j) => `<div class="rwline"><span class="rw-label">↻ ${label}</span>
    <label class="f"><span>Quanti</span><input type="number" min="0" inputmode="numeric" data-k="${k}" value="${v || ""}"></label>${dates(dk, d)}
    <button type="button" class="x" data-act="${del}" data-i="${i}" data-j="${j}" aria-label="Togli">×</button></div>`;
  // Film o volumi unici (ONE): una riga ciascuno con nome e date, "Prendi da" e il riquadro delle riviste/riletture.
  const oneList = (key) => { const o = ONE[key]; return `${d[key].map((f, i) => `<div class="season">
      <div class="rwline"><label class="f"><span>${o.label}</span><input data-k="${key}.${i}.name" value="${esc(f.name)}" placeholder="${o.label} ${i + 1}"></label>
        ${dates(`${key}.${i}.d`, f.d)}
        <button type="button" class="x" data-act="one-del" data-key="${key}" data-i="${i}" aria-label="Togli: ${o.label} ${i + 1}">×</button></div>
      ${srcSel(`${key}.${i}.lk`, f.lk, o.t)}
      ${box(`${o.box}${i}`, `↻ ${o.agains} (${f.rw.length})`, `${f.rw.map((r, j) => `<div class="rwline"><span class="rw-label">↻ ${o.again}</span>${dates(`${key}.${i}.rwd.${j}`, f.rwd?.[j])}
          <button type="button" class="x" data-act="one-rw-del" data-key="${key}" data-i="${i}" data-j="${j}" aria-label="Togli">×</button></div>`).join("")}
        <div><button type="button" class="pill small" data-act="one-rw-add" data-key="${key}" data-i="${i}">+ ${o.again === "Rivisto" ? "Rivista" : "Rilettura"}</button></div>`)}
    </div>`).join("")}
    <div><button type="button" class="tonal small" data-act="one-add" data-key="${key}">${o.add}</button></div>`; };
  // Zona Anime solo con il tipo Anime, zona Manga solo con un tipo di fumetto (o se ci sono già dati, per non nasconderli).
  const showA = d.types.includes("A") || d.seasons.length || d.filmList.length || d.animeFrom || d.animeUntil;
  const showM = d.types.some((k) => ["M", "W", "H"].includes(k)) || d.chapters || d.rereads.length || d.volList.length || d.mangaFrom || d.mangaUntil || d.mangaLk;
  dlg.innerHTML = `<form class="sheet" method="dialog">
    <h2>${parent ? `${esc(seqKind(t, d))} di "${esc(parent.title)}"` : isNew ? "Nuova serie" : "Modifica serie"}</h2>
    ${parent ? `<div><button type="button" class="pill small" data-act="seq-back">← Torna alla serie</button></div>` : ""}
    <label class="f"><span>${parent ? `Nome (${esc(seqKind(t, d))})` : "Titolo"}</span><input data-k="title" value="${esc(d.title)}" autocomplete="off"></label>
    ${parent ? "" : `<div class="grid2">
      <label class="f"><span>Fascia</span><select data-k="tier">${t.tiers.map((x) =>
        `<option value="${esc(x.id)}" ${x.id === tierOf(t, d) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      <label class="f"><span>Ordine di visione</span><input data-k="order" type="number" step="any" inputmode="decimal" value="${d.order ?? ""}"></label>
    </div>`}
    <div class="fchips" role="group" aria-label="Tipo">${t.types.filter((x) => !(parent && x.sub)).map((x) =>
      `<button type="button" class="fchip ${d.types.includes(x.id) ? "on" : ""}" aria-pressed="${d.types.includes(x.id)}" data-act="type" data-v="${esc(x.id)}">${esc(x.name)}</button>`).join("")}</div>

    ${showA ? `<h3>Anime</h3>
    ${d.seasons.map((s, i) => `<div class="season">
      <div class="rwline"><label class="f sn"><span>Stagione</span><input data-k="seasons.${i}.name" value="${esc(s.name)}" placeholder="S${i + 1}"></label>
        <label class="f"><span>Episodi visti</span><input type="number" min="0" inputmode="numeric" data-k="seasons.${i}.eps" value="${s.eps || ""}"></label>
        ${dates(`seasons.${i}.d`, s.d)}
        <button type="button" class="x" data-act="season-del" data-i="${i}" aria-label="Togli la stagione ${i + 1}">×</button></div>
      ${srcSel(`seasons.${i}.lk`, s.lk, "ANIME")}
      ${box(`rw${i}`, `↻ Riviste (${s.rw.length})`, `${s.rw.map((r, j) => rwLine("Rivista", `seasons.${i}.rw.${j}`, r, `seasons.${i}.rwd.${j}`, s.rwd?.[j], "rw-del", i, j)).join("")}
        <div><button type="button" class="pill small" data-act="rw-add" data-i="${i}">+ Rivista</button></div>`)}
    </div>`).join("")}
    <div><button type="button" class="tonal small" data-act="season-add">+ Stagione</button></div>
    ${d.seasons.length || d.animeFrom || d.animeUntil ? `<div class="grid2">
      <label class="f"><span>Anime visto da</span><input data-k="animeFrom" value="${esc(d.animeFrom)}" placeholder="es. S2 o 135"></label>
      <label class="f"><span>Anime visto fino a</span><input data-k="animeUntil" value="${esc(d.animeUntil)}" placeholder="es. S4 o 980"></label>
    </div>` : ""}
    <h3>Film</h3>
    ${oneList("filmList")}` : ""}

    ${showM ? `<h3>Manga</h3>
    <div class="season">
      <div class="rwline"><label class="f"><span>Capitoli letti</span><input type="number" min="0" inputmode="numeric" data-k="chapters" value="${d.chapters || ""}"></label>
        ${dates("readD", d.readD)}</div>
      ${srcSel("mangaLk", d.mangaLk, "MANGA")}
      ${box("rr", `↻ Riletture (${d.rereads.length})`, `${d.rereads.map((r, j) => rwLine("Rilettura", `rereads.${j}`, r, `rereadsD.${j}`, d.rereadsD?.[j], "rr-del", 0, j)).join("")}
        <div><button type="button" class="pill small" data-act="rr-add">+ Rilettura</button></div>`)}
    </div>
    ${d.chapters || d.mangaFrom || d.mangaUntil ? `<div class="grid2">
      <label class="f"><span>Manga letto dal capitolo</span><input data-k="mangaFrom" value="${esc(d.mangaFrom)}" placeholder="es. 292"></label>
      <label class="f"><span>Manga letto fino al capitolo</span><input data-k="mangaUntil" value="${esc(d.mangaUntil)}" placeholder="es. 400"></label>
    </div>` : ""}
    <h3>Volumi unici</h3>
    ${oneList("volList")}` : ""}
    ${showA || showM ? "" : `<p class="sub">Scegli Anime o un tipo di fumetto (Manga, Manhwa, Manhua) qui sopra per segnare stagioni, film, capitoli e volumi.</p>`}

    <details class="links-box" data-box="links" ${openBox.has("links") ? "open" : ""}><summary>Collegamenti (${d.links.length}): AniList, MyAnimeList e altri siti</summary>
    <p class="sub">In ogni stagione e nel manga scegli "Prendi da": episodi/capitoli e date arrivano dal tuo account.
      <button type="button" class="tonal small" data-act="track-one">↻ Aggiorna dai tracciamenti</button></p>
    ${d.links.map((l, j) => `<div class="link-row">
      ${httpsUrl(l.cover) ? `<img class="cover" src="${esc(l.cover)}" alt="">` : `<span class="cover"></span>`}
      <span><b>${esc(l.name || d.title)}</b><small>${esc([l.t && (l.t === "MANGA" ? "Manga" : "Anime"), l.format, l.year].filter(Boolean).join(" · "))}</small></span>
      <span class="links">${linksHtml({ links: [l] })}</span>
      <button type="button" class="x" data-act="link-del" data-j="${j}" aria-label="Togli il collegamento">×</button></div>`).join("")}
    <div class="tools" style="margin:0"><input class="search" id="lkurl" type="url" placeholder="Incolla un indirizzo (AniList, MyAnimeList o altro sito)">
      <button type="button" class="tonal" data-act="link-url">Aggiungi</button></div>
    <div class="tools" style="margin:0"><input class="search" id="alq" type="search" placeholder="Cerca su AniList" value="${esc(d.title)}">
      <button type="button" class="tonal" data-act="al-search">Cerca</button></div>
    ${alMsg ? `<p>${esc(alMsg)}</p>` : ""}
    <div class="alres">${alResults.map((m, j) => `<div class="link-row">
      ${httpsUrl(m.coverImage?.medium) ? `<img class="cover" src="${esc(m.coverImage.medium)}" alt="" loading="lazy">` : `<span class="cover"></span>`}
      <span><b>${esc(m.title?.romaji)}</b><small>${esc(m.title?.english || "")} ${m.type === "MANGA" ? "Manga" : "Anime"} · ${esc(m.format || "")} · ${+(m.startDate?.year) || "?"}</small></span>
      <span class="pick"><button type="button" class="tonal small" data-act="al-pick" data-j="${j}" data-v="both">Collega</button>
        <button type="button" class="text small" data-act="al-pick" data-j="${j}" data-v="al">Solo AL</button>
        ${m.idMal ? `<button type="button" class="text small" data-act="al-pick" data-j="${j}" data-v="mal">Solo MAL</button>` : ""}</span></div>`).join("")}</div>
    </details>
    <details class="alt-names"><summary>Nomi alternativi (${(d.alt || []).length})</summary>
      <label class="f"><span>Uno per riga: servono per la ricerca. Collegando AniList si aggiungono da soli.</span><textarea data-k="alt" rows="4">${esc((d.alt || []).join("\n"))}</textarea></label></details>

    <label class="f"><span>Note</span><textarea data-k="note" rows="2">${esc(d.note)}</textarea></label>
    ${parent ? "" : [...new Set([...t.types.filter((x) => x.sub && d.types.includes(x.id)).map((x) => x.id), ...d.sequels.map((x) => x.kind)])].map((kind) => `<h3>${esc(typeName(t, kind))}</h3>
    ${d.sequels.map((x, j) => [x, j]).filter(([x]) => x.kind === kind).map(([x, j]) => `<div class="link-row"><span><b>${esc(x.title || "(senza nome)")}</b><small>${esc([...x.types.map((k) => typeName(t, k)), line(x)].filter(Boolean).join(" · "))}</small></span>
      <button type="button" class="tonal small" data-act="seq-edit" data-j="${j}">Modifica</button></div>`).join("")}
    <div><button type="button" class="tonal small" data-act="seq-add" data-kind="${esc(kind)}">+ ${esc(typeName(t, kind))}</button></div>`).join("")}
    <div class="actions">${parent ? `<button type="button" class="text danger" data-act="seq-del">Togli: ${esc(seqKind(t, d))}</button>`
      : isNew ? "" : `<button type="button" class="text danger" data-act="del">Elimina</button>`}
      <span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="save">Salva</button></div>
  </form>`;
  dlg.scrollTop = top;
}

// data-k = percorso dentro la serie (es. "seasons.0.rwd.1.0"); gli elenchi mancanti si creano.
function setK(k, el) {
  const p = k.split("."), last = p.pop();
  let o = draft;
  p.forEach((key, i) => { o[key] ??= /^\d+$/.test(p[i + 1] ?? last) ? [] : {}; o = o[key]; });
  const v = el.value;
  if (last === "alt") return void (o.alt = v.split("\n").map((n) => n.trim()).filter(Boolean));
  o[last] = k === "order" ? (v === "" ? null : +v) : el.type === "number" ? Math.max(0, +v || 0) : v;
}
dlg.addEventListener("input", (e) => { const k = e.target.dataset.k; if (k && draft) setK(k, e.target); });
dlg.addEventListener("toggle", (e) => { const k = e.target.dataset?.box; if (k) e.target.open ? openBox.add(k) : openBox.delete(k); }, true);
dlg.addEventListener("change", (e) => { if (e.target.dataset.src && e.target.value && draft) trackRun([draft], draftTracked); });
dlg.addEventListener("change", (e) => { if (e.target.dataset.k === "chapters" && draft) renderEdit(); }); // con dei capitoli compaiono "letto dal/fino al" // collegata ora: aggiorna subito
dlg.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "alq") { e.preventDefault(); act["al-search"](); }
  else if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault();
});

const AL_FIELDS = "id idMal type format startDate{year} title{romaji english native} synonyms coverImage{medium}";
const ANILIST_Q = `query($s:String){Page(perPage:15){media(search:$s,sort:SEARCH_MATCH){${AL_FIELDS}}}}`;
// Nomi alternativi (inglese, giapponese, sinonimi: sono anche quelli di MyAnimeList) salvati per la ricerca.
const altNames = (m) => [...new Set([m.title?.english, m.title?.native, ...(m.synonyms || [])].filter((n) => n && n !== m.title?.romaji))];
async function anilist(query, variables) {
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.errors?.[0]?.message || "errore " + r.status);
  return j.data.Page.media;
}
/* Collegamenti fatti prima della 1.2 senza nomi alternativi: si completano una volta, 50 alla volta. */
let altFilling = false;
async function fillAltNames(t) {
  if (altFilling) return;
  altFilling = true;
  try {
    const todo = t.items.flatMap((it) => parts(it).filter((p) => !p.alt && p.links.some((l) => l.al)).map((p) => [it, p]));
    const ids = [...new Set(todo.flatMap(([, p]) => p.links.filter((l) => l.al).map((l) => l.al)))];
    for (let i = 0; i < ids.length; i += 50) {
      const got = new Map((await anilist(`query($ids:[Int]){Page(perPage:50){media(id_in:$ids){${AL_FIELDS}}}}`, { ids: ids.slice(i, i + 50) })).map((m) => [m.id, m]));
      for (const [it, p] of todo) for (const l of p.links) {
        const m = got.get(l.al);
        if (m) { addNames(p, [m.title.romaji, ...altNames(m)]); it.u = Date.now(); }
      }
      persist();
    }
  } catch (err) { console.warn("Nomi alternativi non scaricati:", err); }
  altFilling = false;
}

// Dopo un aggiornamento dai tracciamenti la serie già salvata si salva subito (i siti sono già aggiornati); la finestra resta aperta.
function draftTracked() {
  const t = tr(), d = parent || draft, old = t.items.find((i) => i.id === d.id);
  if (old && d.title.trim()) {
    if (tierOf(t, old) !== d.tier) d.pos = Math.max(0, ...t.items.filter((i) => tierOf(t, i) === d.tier).map((i) => i.pos)) + 1;
    const c = structuredClone(d);
    c.title = c.title.trim(); c.u = Date.now();
    t.items = t.items.map((i) => (i.id === d.id ? c : i));
    persist(); render();
  }
  renderEdit();
}
// Salva la serie (con le sue sotto-serie) e resta dove sei, con un messaggio di conferma.
function saveDraft() {
  const t = tr(), d = parent || draft;
  d.title = d.title.trim();
  if (parent) draft.title = draft.title.trim();
  if (!d.title) return ask(parent ? "Scrivi il titolo della serie principale." : "Scrivi il titolo.", { cancel: null });
  const old = t.items.find((i) => i.id === d.id);
  if (!old || tierOf(t, old) !== d.tier) d.pos = Math.max(0, ...t.items.filter((i) => tierOf(t, i) === d.tier).map((i) => i.pos)) + 1;
  d.u = Date.now();
  t.items = t.items.filter((i) => i.id !== d.id).concat(structuredClone(d)); // una copia: le modifiche dopo restano nella finestra finché non salvi
  isNew = false;
  persist(); render(); renderEdit();
  toast("Salvato ✓");
}
// Messaggio breve in basso (anche sopra le finestre aperte).
function toast(text) {
  const el = Object.assign(document.createElement("div"), { className: "toast", role: "status", textContent: text });
  ([...document.querySelectorAll("dialog[open]")].pop() ?? document.body).append(el);
  setTimeout(() => el.remove(), 1800);
}

/* ---------- Tracciamenti: date ed episodi/capitoli dal tuo account AniList (ovunque) e MyAnimeList (solo nel programma del PC) ---------- */
// Token solo su questo dispositivo (mai nei dati sincronizzati). MAL passa da server.ps1 (/__mal/…), perché blocca le pagine web.
const KAL = "fulltrak-anilist", KMAL = "fulltrak-mal", MAL_REDIRECT = "http://localhost:8741/";
let alAcc = null, malAcc = null;
try { alAcc = JSON.parse(localStorage.getItem(KAL)); malAcc = JSON.parse(localStorage.getItem(KMAL)); } catch { /* nessun account */ }
const saveAcc = () => { localStorage.setItem(KAL, JSON.stringify(alAcc)); localStorage.setItem(KMAL, JSON.stringify(malAcc)); };
const malHere = () => location.host === "localhost:8741"; // il programma del PC
const malOn = () => malHere() && !!malAcc?.access;
// Siti esterni: nel programma del PC li apre il browser predefinito di Windows (server.ps1 /__open), altrove una scheda nuova.
function openWeb(url) {
  if (!httpsUrl(url)) return;
  if (malHere()) fetch("/__open", { method: "POST", headers: { "X-FullTrak": "1" }, body: url }).then((r) => { if (!r.ok) throw 0; })
    .catch(() => open(url, "_blank", "noopener")); // server vecchio (FullTrak non riavviato): come prima
  else open(url, "_blank", "noopener");
}
async function alAuth(query, variables) {
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json",
    Authorization: "Bearer " + alAcc.token }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error("AniList: " + (j.errors?.[0]?.message || r.status));
  return j.data;
}
async function malToken(params) {
  const r = await fetch("/__mal/token", { method: "POST", headers: { "X-FullTrak": "1", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: malAcc.clientId, ...params }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("MyAnimeList: " + (j.message || j.error || r.status));
  malAcc = { ...malAcc, access: j.access_token, refresh: j.refresh_token }; saveAcc();
}
async function malApi(path, opt = {}) {
  const go = () => fetch("/__mal/v2/" + path, { ...opt, headers: { "X-FullTrak": "1", Authorization: "Bearer " + malAcc.access,
    ...(opt.body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) } });
  let r = await go();
  if (r.status === 401 && malAcc.refresh) { await malToken({ grant_type: "refresh_token", refresh_token: malAcc.refresh }); r = await go(); }
  if (!r.ok) throw new Error("MyAnimeList: errore " + r.status);
  return r.json();
}
const pad2 = (n) => String(n).padStart(2, "0");
const fromFuzzy = (f) => (f?.year && f.month && f.day ? `${f.year}-${pad2(f.month)}-${pad2(f.day)}` : ""); // date a metà (solo anno) = vuote
const toFuzzy = (v) => { const [year, month, day] = v ? v.split("-").map(Number) : [null, null, null]; return { year, month, day }; };
const malDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "");
const showDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("/") : v);

// Tutta la lista di AniList e di MAL in poche richieste: per ogni id → {n, d0, d1} (episodi o capitoli, iniziato, finito).
async function loadLists(step = () => {}) {
  const out = { al: null, mal: null, warn: [] };
  if (alAcc?.token) try {
    out.al = {};
    for (const type of ["ANIME", "MANGA"]) {
      step(`Leggo la lista ${type === "MANGA" ? "manga" : "anime"} di AniList…`);
      const d = await alAuth(`query($u:Int,$t:MediaType){MediaListCollection(userId:$u,type:$t){lists{entries{mediaId progress
        startedAt{year month day} completedAt{year month day} media{episodes chapters}}}}}`, { u: alAcc.userId, t: type });
      out.al[type] = new Map(d.MediaListCollection.lists.flatMap((l) => l.entries)
        .map((e) => [e.mediaId, { n: e.progress || 0, max: e.media?.episodes || e.media?.chapters || 0, d0: fromFuzzy(e.startedAt), d1: fromFuzzy(e.completedAt) }]));
    }
  } catch (err) { out.al = null; out.warn.push("Non riesco a leggere AniList: " + err.message); }
  if (malOn()) try {
    out.mal = {};
    for (const [type, list, nk, mk] of [["ANIME", "animelist", "num_episodes_watched", "num_episodes"], ["MANGA", "mangalist", "num_chapters_read", "num_chapters"]]) {
      const m = new Map();
      let path = `users/@me/${list}?fields=${mk},list_status{${nk},start_date,finish_date}&limit=1000&nsfw=true`;
      while (path) {
        step(`Leggo la lista ${type === "MANGA" ? "manga" : "anime"} di MyAnimeList… (${m.size})`);
        const j = await malApi(path);
        for (const x of j.data) m.set(x.node.id, { n: x.list_status[nk] || 0, max: x.node[mk] || 0, d0: malDate(x.list_status.start_date), d1: malDate(x.list_status.finish_date) });
        path = (j.paging?.next || "").replace(/^https:\/\/api\.myanimelist\.net\/v2\//, "");
      }
      out.mal[type] = m;
    }
  } catch (err) { out.mal = null; out.warn.push("Non riesco a leggere MyAnimeList: " + err.message); }
  if (!out.al && !out.mal) throw new Error(out.warn.join(" "));
  return out;
}

// Parti collegate di una serie: ogni stagione (lk) e il manga (mangaLk); lk = "idAniList/idMAL" del collegamento scelto.
const lkKey = (l) => `${l.al || ""}/${l.mal || ""}`;
function sections(p) {
  // Siti e FullTrak segnano quanti episodi/capitoli hai visto/letto. "Anime visto da" (prima stagione) e "Manga letto dal/fino al" servono
  // solo quando un sito è al totale (serie segnata completata): lì conta il totale meno da dove sei partito (Haikyuu 407 dal 292 = 115).
  const from = (v) => (/^\d+$/.test(String(v ?? "").trim()) ? +v : 0);
  const out = p.seasons.flatMap((s, i) => (s.lk ? [{ t: "ANIME", lk: s.lk, o: s, nk: "eps", dk: "d", off: i ? 0 : from(p.animeFrom), name: `${p.title} · ${s.name || "S" + (i + 1)}` }] : []));
  for (const [key, o] of Object.entries(ONE)) // film e volumi unici: dai siti solo le date (nk = null)
    (p[key] || []).forEach((f, i) => { if (f.lk) out.push({ t: o.t, lk: f.lk, o: f, nk: null, dk: "d", off: 0, name: `${p.title} · ${f.name || `${o.label} ${i + 1}`}` }); });
  if (p.mangaLk) out.push({ t: "MANGA", lk: p.mangaLk, o: p, nk: "chapters", dk: "readD", off: from(p.mangaFrom), until: from(p.mangaUntil), name: `${p.title} · manga` });
  return out;
}
const FIELDS = { n: (t) => (t === "MANGA" ? "capitoli letti" : "episodi visti"), d0: () => "iniziato il", d1: () => "finito il" };
const ftVal = (sec, f) => (f === "n" ? +sec.o[sec.nk] || 0 : sec.o[sec.dk]?.[f === "d0" ? 0 : 1] || "");

/* Confronto: date uguali su AniList e MAL → si prendono da sole; numeri diversi da FullTrak o siti in disaccordo → si sceglie.
   Il valore finale va poi in FullTrak e nei siti (dove la serie è in lista) che hanno un valore diverso. */
function trackPlan(items, lists) {
  const out = [];
  for (const it of items) for (const p of parts(it)) for (const sec of sections(p)) {
    const [al, mal] = sec.lk.split("/").map((x) => +x || 0);
    const end = (v) => (sec.until ? Math.min(v, sec.until) : v), off = sec.off || 0;
    const shift = (e) => (e && (off || sec.until) && e.max && e.n === e.max ? { ...e, n: Math.max(0, end(e.max) - off), max: Math.max(0, end(e.max) - off) } : e);
    const src = { al: shift(al ? lists.al?.[sec.t]?.get(al) : null), mal: shift(mal ? lists.mal?.[sec.t]?.get(mal) : null) };
    if (!src.al && !src.mal) continue;
    for (const f of sec.nk ? ["n", "d0", "d1"] : ["d0", "d1"]) {
      const vals = { ft: ftVal(sec, f), al: src.al?.[f], mal: src.mal?.[f] };
      const full = (v) => v !== undefined && v !== "" && v !== 0;
      // Un sito fermo al suo massimo (es. AniList 170 su 170) non è in disaccordo con un numero più alto: lì resta al massimo.
      const hi = f === "n" ? Math.max(0, ...[vals.ft, vals.al, vals.mal].filter(full)) : 0;
      const capped = (k) => f === "n" && src[k]?.max && vals[k] === src[k].max && src[k].max < hi;
      const fromSites = [...new Set(["al", "mal"].filter((k) => !capped(k)).map((k) => vals[k]).filter(full))];
      const all = [...new Set([vals.ft, ...fromSites].filter(full))];
      let final;
      if (!all.length) continue;
      if (f !== "n" && fromSites.length === 1) final = fromSites[0];
      else if (f !== "n" && !fromSites.length) final = vals.ft;
      else if (all.length === 1) final = all[0];
      // FullTrak al massimo di un sito (es. 170) e l'altro sito più avanti (171): si va al massimo disponibile.
      else if (fromSites.length === 1 && ["al", "mal"].some((k) => capped(k) && vals.ft >= vals[k]) && vals.ft <= fromSites[0]) final = fromSites[0];
      const c = { it, sec, f, vals, src, al, mal, final, label: `${sec.name} · ${FIELDS[f](sec.t)}` };
      if (final === undefined || vals.ft !== final || ["al", "mal"].some((k) => src[k] && vals[k] !== siteVal(c, k))) out.push(c);
    }
  }
  return out;
}

// Valore da scrivere su un sito: il numero non supera il massimo di episodi/capitoli che il sito conosce.
const siteVal = (c, k) => (c.f === "n" && c.src[k]?.max ? Math.min(c.final, c.src[k].max) : c.final);

// Finestra per scegliere i valori in disaccordo: risolve con true (Applica), false (Annulla) o {edit: id} (Modifica la serie).
function choose(list) {
  const box = $("#pick"), src = { ft: "FullTrak", al: "AniList", mal: "MyAnimeList" };
  box.innerHTML = `<form class="sheet" method="dialog"><h2>Scegli i valori giusti</h2>
    <p>Quello che scegli va in FullTrak e anche su AniList${malOn() ? " e MyAnimeList" : ""}.</p>
    ${list.map((c, i) => {
      const opts = [...new Set(["ft", "al", "mal"].map((k) => c.vals[k]).filter((v) => v !== undefined && v !== "" && v !== 0))];
      const t = c.sec.t.toLowerCase();
      return `<fieldset class="choice"><legend>${esc(c.label)}</legend>
        <div class="choice-go">${c.al ? `<a class="lk al" href="https://anilist.co/${t}/${c.al}" target="_blank" rel="noopener">AL</a>` : ""}
          ${c.mal ? `<a class="lk mal" href="https://myanimelist.net/${t}/${c.mal}" target="_blank" rel="noopener">MAL</a>` : ""}
          <button type="button" class="text small" data-edit="${esc(c.it.id)}">✎ Modifica la serie</button></div>
        ${opts.map((v, j) => `<label><input type="radio" name="c${i}" value="${j}" ${j ? "" : "checked"}>
        <b>${esc(showDate(String(v)))}</b> <small>${["ft", "al", "mal"].filter((k) => c.vals[k] === v).map((k) => src[k]).join(", ")}</small></label>`).join("")}
        <label class="skip"><input type="radio" name="c${i}" value="skip"> <small>Salta: lascio tutto com'è</small></label></fieldset>`;
    }).join("")}
    <div class="actions"><span class="grow"></span><button class="text" value="no">Annulla</button><button class="filled" value="ok">Applica</button></div></form>`;
  box.returnValue = "";
  box.onclick = (e) => { const b = e.target.closest("[data-edit]"); if (b) box.close("edit:" + b.dataset.edit); };
  box.showModal();
  return new Promise((res) => box.addEventListener("close", () => {
    if (box.returnValue.startsWith("edit:")) return res({ edit: box.returnValue.slice(5) });
    if (box.returnValue !== "ok") return res(false);
    list.forEach((c, i) => {
      const opts = [...new Set(["ft", "al", "mal"].map((k) => c.vals[k]).filter((v) => v !== undefined && v !== "" && v !== 0))];
      const v = box.querySelector(`input[name=c${i}]:checked`).value;
      if (v === "skip") c.skip = true; else c.final = opts[+v];
    });
    res(true);
  }, { once: true }));
}

// Applica: scrive in FullTrak (oggetti delle serie) e poi sui siti. Restituisce gli errori dei siti.
async function trackApply(list, step = () => {}) {
  const writes = new Map();
  for (const c of list) {
    const { sec, f, final } = c;
    if (c.vals.ft !== final) {
      if (f === "n") sec.o[sec.nk] = final;
      else { sec.o[sec.dk] = [...(sec.o[sec.dk] || ["", ""])]; sec.o[sec.dk][f === "d0" ? 0 : 1] = final; }
      c.it.u = Date.now();
    }
    for (const k of ["al", "mal"]) if (c.src[k] && c.vals[k] !== siteVal(c, k)) {
      const key = `${k}:${sec.t}:${c[k]}`;
      if (!writes.has(key)) writes.set(key, { k, t: sec.t, id: c[k], name: sec.name, v: {} });
      writes.get(key).v[f] = siteVal(c, k);
    }
  }
  const errs = [];
  let done = 0;
  for (const w of writes.values()) {
    step(`Scrivo sui siti: ${++done} di ${writes.size}`, done / writes.size);
    try {
      if (w.k === "al") {
        await alAuth(`mutation($m:Int,$p:Int,$s:FuzzyDateInput,$c:FuzzyDateInput){SaveMediaListEntry(mediaId:$m,progress:$p,startedAt:$s,completedAt:$c){id}}`,
          { m: w.id, ...("n" in w.v ? { p: w.v.n } : {}), ...("d0" in w.v ? { s: toFuzzy(w.v.d0) } : {}), ...("d1" in w.v ? { c: toFuzzy(w.v.d1) } : {}) });
        await new Promise((r) => setTimeout(r, 700)); // AniList accetta circa 90 richieste al minuto
      } else {
        const body = new URLSearchParams();
        if ("n" in w.v) body.set(w.t === "MANGA" ? "num_chapters_read" : "num_watched_episodes", w.v.n);
        if ("d0" in w.v) body.set("start_date", w.v.d0);
        if ("d1" in w.v) body.set("finish_date", w.v.d1);
        await malApi(`${w.t === "MANGA" ? "manga" : "anime"}/${w.id}/my_list_status`, { method: "PATCH", body });
      }
    } catch (err) { errs.push(`${w.name} (${w.k === "al" ? "AniList" : "MyAnimeList"}): ${err.message}`); }
  }
  return errs;
}

// Finestra con la barra di avanzamento: progress(testo, 0…1) la apre o aggiorna (senza numero = barra che scorre), progress(null) la chiude.
let progBox = null;
function progress(text, frac) {
  if (text === null) return progBox?.open && progBox.close();
  if (!progBox) {
    progBox = document.createElement("dialog"); progBox.className = "prog"; progBox.tabIndex = -1;
    progBox.addEventListener("cancel", (e) => e.preventDefault()); // non si chiude con Esc mentre lavora
    document.body.append(progBox);
  }
  progBox.innerHTML = `<div class="sheet"><p>${esc(text)}</p><progress max="1"${frac === undefined ? "" : ` value="${frac}"`}></progress></div>`;
  if (!progBox.open) progBox.showModal();
}
// Resoconto finale: quanti valori, errori (con la serie e il sito) e l'elenco di cosa è cambiato.
function trackReport(todo, skipped, errs) {
  const box = $("#pick"), v = (x) => esc(showDate(String(x || "–")));
  box.innerHTML = `<form class="sheet" method="dialog"><h2>Tracciamenti</h2>
    <p>${todo.length ? `Aggiornati ${todo.length} valori.` : "Niente da aggiornare."}${skipped ? ` Saltati ${skipped}: restano come sono.` : ""}</p>
    ${errs.length ? `<h3>Errori (${errs.length})</h3><ul class="report">${errs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>Nessun errore.</p>`}
    ${todo.length ? `<details class="rw-box"><summary>Cosa è cambiato (${todo.length})</summary><ul class="report">
      ${todo.map((c) => `<li>${esc(c.label)}: ${v(c.vals.ft)} → <b>${v(c.final)}</b></li>`).join("")}</ul></details>` : ""}
    <div class="actions"><span class="grow"></span><button class="filled" value="ok">OK</button></div></form>`;
  box.showModal();
}

// Aggiorna dai tracciamenti le serie date (nella finestra: la bozza). done() ridisegna.
let trackBusy = false;
async function trackRun(items, done, lists = null) {
  if (!alAcc?.token && !malOn()) return ask(`Collega prima il tuo account AniList${malHere() ? " o MyAnimeList" : ""} da ⚙ → Account dei tracciamenti.`, { cancel: null });
  if (trackBusy) return;
  trackBusy = true;
  try {
    if (!lists) { progress("Leggo le liste dei tracciamenti…"); lists = await loadLists(progress); }
    const list = trackPlan(typeof items === "function" ? items() : items, lists);
    progress(null);
    const open = list.filter((c) => c.final === undefined);
    if (!list.length && !lists.warn.length) return ask("Già tutto uguale: niente da aggiornare. (Contano solo le stagioni e i manga collegati, e le serie che hai in lista.)", { cancel: null });
    const ok = open.length ? await choose(open) : true;
    if (ok?.edit) { // dalla scelta alla finestra della serie; chiusa quella, si ricomincia con le stesse liste
      if (!dlg.open) { openEdit(ok.edit); dlg.addEventListener("close", () => setTimeout(() => trackRun(items, done, lists)), { once: true }); }
      return;
    }
    if (!ok) return;
    const todo = list.filter((c) => !c.skip);
    const errs = [...lists.warn, ...(await trackApply(todo, progress))];
    progress(null);
    done();
    trackReport(todo, list.length - todo.length, errs);
  } catch (err) {
    progress(null);
    ask("Non riesco a leggere le liste dei tracciamenti: " + err.message, { cancel: null });
  } finally { trackBusy = false; }
}

/* ---------- Finestre: fasce, statistiche, impostazioni ---------- */
let tdraft = null;
function renderTiers() {
  const t = tr();
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Fasce</h2>
    <p>Dalla migliore alla peggiore. Per ogni fascia scegli l'ordine: <b>Preferenza</b> (lo decidi tu col pulsante "Sposta"),
      <b>Cronologico</b> (ordine di visione) o <b>Alfabetico</b>. Una fascia si può togliere solo se è vuota.</p>
    ${tdraft.map((x, i) => {
      const n = t.items.filter((it) => tierOf(t, it) === x.id).length;
      return `<div class="tier-edit"><input type="color" value="${col(x.color)}" data-t="${i}.color" aria-label="Colore">
        <input class="num" type="text" value="${esc(x.name)}" data-t="${i}.name" aria-label="Nome">
        <select class="num tier-sort" data-t="${i}.sort" aria-label="Ordine dentro la fascia">${Object.entries(SORTS).map(([k, s]) =>
          `<option value="${k}" ${x.sort === k ? "selected" : ""}>${s}</option>`).join("")}</select>
        <button type="button" class="x" data-act="tier-up" data-i="${i}" aria-label="Su" ${i ? "" : "disabled"}>↑</button>
        <button type="button" class="x" data-act="tier-down" data-i="${i}" aria-label="Giù" ${i < tdraft.length - 1 ? "" : "disabled"}>↓</button>
        <button type="button" class="x" data-act="tier-del" data-i="${i}" aria-label="Togli" ${n ? `disabled title="Ha ${n} serie"` : ""}>×</button></div>`;
    }).join("")}
    <div><button type="button" class="tonal small" data-act="tier-add">+ Nuova fascia</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="tiers-save">Salva</button></div></form>`;
}
function renderTypes() {
  const t = tr();
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Tipi</h2>
    <p>I tipi che puoi segnare su ogni serie e usare nei filtri. Con "Sotto-serie" il tipo, scelto su una serie, le aggiunge una parte
      (come Sequel e SpinOff) dove inserisci le sue sotto-serie (es. Prequel). Un tipo si può togliere solo se nessuna serie lo usa.</p>
    ${tdraft.map((x, i) => {
      const n = t.items.filter((it) => it.types.includes(x.id) || (it.sequels || []).some((s) => s.kind === x.id)).length;
      return `<div class="tier-edit type-edit"><input class="num" type="text" value="${esc(x.name)}" data-t="${i}.name" aria-label="Nome" placeholder="es. Light novel">
        <label class="type-sub"><input type="checkbox" data-t="${i}.sub" ${x.sub ? "checked" : ""}> Sotto-serie</label>
        <span class="sub">${n} serie</span>
        <button type="button" class="x" data-act="type-del" data-i="${i}" aria-label="Togli" ${n ? "disabled" : ""}>×</button></div>`;
    }).join("")}
    <div><button type="button" class="tonal small" data-act="type-add">+ Nuovo tipo</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="types-save">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => {
  const k = e.target.dataset.t;
  if (k && tdraft) { const [i, f] = k.split("."); tdraft[i][f] = e.target.type === "checkbox" ? e.target.checked : e.target.value; }
});

let statType = ""; // "" = tutti i tipi
function renderStats() {
  const t = tr(), items = statType ? t.items.filter((i) => i.types.includes(statType)) : t.items, all = items.map(nums);
  const rows = t.tiers.map((x) => {
    const its = items.filter((i) => tierOf(t, i) === x.id);
    const ord = its.filter((i) => i.order != null && !String(i.order).startsWith("0.")).map((i) => +i.order); // regola del foglio: gli ordini 0,x non contano nella media (in tutto il resto sì)
    return `<tr><td><span class="dot" style="background:${col(x.color)}"></span>${esc(x.name)}</td><td class="n">${its.length}</td>
      <td class="n">${ord.length ? fmt(sum(ord) / ord.length) : "–"}</td></tr>`;
  }).join("");
  const comic = ["M", "W", "H"].includes(statType), anime = statType === "A"; // fumetti: solo capitoli e volumi; anime: solo episodi e film
  const kpi = (n, s) => `<div class="kpi"><b>${n.toLocaleString("it-IT")}</b><span>${s}</span></div>`;
  const pick = [["", "Tutti"], ...t.types.map((x) => [x.id, x.name])];
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Statistiche</h2>
    <div class="fchips" role="group" aria-label="Tipo">${pick.map(([id, n]) => `<button type="button" class="fchip ${statType === id ? "on" : ""}"
      aria-pressed="${statType === id}" data-act="stats-type" data-v="${esc(id)}">${esc(n)}</button>`).join("")}</div>
    <div class="kpis">${kpi(items.length, "serie")}
      ${comic ? "" : kpi(sum(all.map((a) => a.ep + a.rw)), `episodi (di cui ${sum(all.map((a) => a.rw)).toLocaleString("it-IT")} rivisti)`)}
      ${comic ? "" : kpi(sum(items.map((i) => tot(i, "films"))) + sum(all.map((a) => a.frw)), `film (di cui ${sum(all.map((a) => a.frw)).toLocaleString("it-IT")} rivisti)`)}
      ${anime ? "" : kpi(sum(items.map((i) => tot(i, "chapters"))) + sum(all.map((a) => a.rr)), `capitoli (di cui ${sum(all.map((a) => a.rr)).toLocaleString("it-IT")} riletti)`)}
      ${anime ? "" : kpi(sum(items.map((i) => tot(i, "volumes"))) + sum(all.map((a) => a.vrr)), `volumi unici (di cui ${sum(all.map((a) => a.vrr)).toLocaleString("it-IT")} riletti)`)}</div>
    <table><thead><tr><th>Fascia</th><th class="n">Serie</th><th class="n">Media ordine di visione<br><small>(senza gli 0,x)</small></th></tr></thead><tbody>${rows}</tbody></table>
    <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
}

function renderSettings() {
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Impostazioni</h2>
    <h3>Aspetto</h3>
    ${lookControls(appLook())}
    <p>Lo stile e il colore valgono su tutti i tuoi dispositivi (arrivano con la sincronizzazione). Ogni tracciamento può averne uno suo (pulsante 🎨 dentro il tracciamento).</p>
    <h3>Tracciamenti in home</h3>
    ${db.trackers.map((t) => `<label class="tier-edit"><input type="checkbox" data-act="home-tog" data-id="${esc(t.id)}" ${t.home !== false ? "checked" : ""}>
      <span>${esc(t.name)}</span></label>`).join("")}
    <h3>Sincronizzazione con GitHub</h3>
    <p>I dati vanno nel file <b>${FILE}</b> di un tuo repo GitHub <b>privato</b>, così PC e telefono vedono le stesse cose.
      Serve un token "fine-grained" (GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens)
      con accesso solo a quel repo e permesso <b>Contents: Read and write</b>. Il token resta solo su questo dispositivo.</p>
    <label class="f"><span>Repo (utente/nome)</span><input id="cfg-repo" value="${esc(cfg?.repo || "")}" placeholder="utente/FullTrak-dati" autocomplete="off"></label>
    <label class="f"><span>Token</span><input id="cfg-token" type="password" value="${esc(cfg?.token || "")}" autocomplete="off"></label>
    <p>${{ off: "Non collegato.", pending: "Modifiche da salvare…", busy: "Sincronizzazione in corso…", ok: "Ultima sincronizzazione riuscita.", err: "Errore: " + esc(syncErr) }[syncState]}</p>
    <div class="actions">${cfg ? `<button type="button" class="text danger" data-act="cfg-off">Scollega</button>` : ""}<span class="grow"></span>
      <button type="button" class="filled" data-act="cfg-save">Collega e sincronizza</button></div>
    <h3>Account dei tracciamenti</h3>
    <p>Per prendere episodi, capitoli e date dalle tue liste (e aggiornarle). Il collegamento resta solo su questo dispositivo.</p>
    ${alAcc?.token ? `<p>AniList collegato: <b>${esc(alAcc.name)}</b> <button type="button" class="text small" data-act="al-off">Scollega</button></p>` : `
      <p><b>AniList</b> (la prima volta): su <b>anilist.co/settings/developer</b> → "Create New Client", nome FullTrak,
        Redirect URL <b>https://anilist.co/api/v2/oauth/pin</b>. Copia qui il suo "ID", premi 1, autorizza e incolla in 2 il codice che ti mostra.</p>
      <label class="f"><span>AniList: ID del client</span><input id="al-client" inputmode="numeric" value="${esc(alAcc?.clientId || "")}" autocomplete="off"></label>
      <div><button type="button" class="tonal small" data-act="al-auth">1. Apri AniList e autorizza</button></div>
      <label class="f"><span>2. Codice (token) di AniList</span><input id="al-token" type="password" autocomplete="off"></label>
      <div><button type="button" class="filled" data-act="al-save">Collega AniList</button></div>`}
    ${!malHere() ? `<p><b>MyAnimeList</b> si collega solo nel programma FullTrak del PC (MAL blocca le pagine web).</p>`
      : malAcc?.access ? `<p>MyAnimeList collegato${malAcc.name ? `: <b>${esc(malAcc.name)}</b>` : ""} <button type="button" class="text small" data-act="mal-off">Scollega</button></p>` : `
      <p><b>MyAnimeList</b> (la prima volta): su <b>myanimelist.net/apiconfig</b> → "Create ID", App Type <b>other</b>,
        App Redirect URL <b>${MAL_REDIRECT}</b> (gli altri campi come vuoi). Copia qui il "Client ID" e premi Collega.</p>
      <label class="f"><span>MyAnimeList: Client ID</span><input id="mal-client" value="${esc(malAcc?.clientId || "")}" autocomplete="off"></label>
      <div><button type="button" class="filled" data-act="mal-auth">Collega MyAnimeList</button></div>`}
    <h3>Copia di sicurezza</h3>
    <p>Esporta scarica tutti i dati in un file. Importa unisce un file esportato (o quello creato dal tuo Excel) ai dati di adesso.</p>
    <div class="actions"><button type="button" class="tonal" data-act="export">Esporta</button>
      <label class="tonal" style="display:inline-flex;align-items:center;cursor:pointer">Importa<input type="file" id="imp" accept=".json,application/json" hidden></label>
      <span class="grow"></span><button type="button" class="text" data-act="close">Chiudi</button></div></form>`;
}

let lookTimer = 0;
dlg.addEventListener("input", (e) => {
  if (e.target.id !== "look-color") return;
  setLook(e.target.dataset.scope, "colore", e.target.value);
  applyLook();
  clearTimeout(lookTimer); lookTimer = setTimeout(persist, 400); // mentre si trascina nel selettore, si salva alla fine
});
dlg.addEventListener("change", async (e) => {
  if (e.target.id !== "imp" || !e.target.files[0]) return;
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (data?.app !== "fulltrak" || !Array.isArray(data.trackers)) throw new Error("non è un file di FullTrak");
    db = merge(db, normalize(data)); persist(); dlg.close(); applyLook(); render();
    ask(`Importato: ${data.trackers.map((t) => `${t.items.length} serie in "${t.name}"`).join(", ")}.`, { cancel: null });
  } catch (err) { ask("Non riesco a importare il file: " + err.message, { cancel: null }); }
});

/* Conferma e avvisi (seconda finestra, sta sopra quella aperta) */
function ask(text, { ok = "OK", cancel = "Annulla" } = {}) {
  const box = $("#ask");
  box.innerHTML = `<form class="sheet" method="dialog"><p style="color:var(--text)">${esc(text)}</p><div class="actions"><span class="grow"></span>
    ${cancel ? `<button class="text" value="no">${esc(cancel)}</button>` : ""}<button class="filled" value="ok">${esc(ok)}</button></div></form>`;
  box.returnValue = "";
  box.showModal();
  return new Promise((res) => box.addEventListener("close", () => res(box.returnValue === "ok"), { once: true }));
}

/* ---------- Azioni (pulsanti con data-act) ---------- */
const act = {
  home() { view = { screen: "home" }; q = ""; applyLook(); render(); scrollTo(0, 0); },
  open(b) { view = { screen: "tracker", id: b.dataset.id }; app.innerHTML = ""; applyLook(); render(); scrollTo(0, 0); fillAltNames(tr()); },
  add() { openEdit(null); },
  edit(b) { openEdit(b.dataset.id); },
  close() { dlg.close(); },
  "track-one"() { trackRun([draft], draftTracked); },
  "track-all"() { trackRun(() => tr().items, () => { persist(); render(); }); },
  "al-auth"() {
    const id = $("#al-client").value.trim();
    if (!/^\d+$/.test(id)) return ask("Scrivi l'ID del client di AniList (un numero).", { cancel: null });
    alAcc = { ...alAcc, clientId: id }; saveAcc();
    openWeb(`https://anilist.co/api/v2/oauth/authorize?client_id=${id}&response_type=token`);
  },
  async "al-save"() {
    const token = $("#al-token").value.trim();
    if (!token) return ask("Incolla il codice che ti ha mostrato AniList.", { cancel: null });
    alAcc = { ...alAcc, token };
    try { const v = (await alAuth("{Viewer{id name}}")).Viewer; alAcc = { ...alAcc, userId: v.id, name: v.name }; saveAcc(); renderSettings(); }
    catch (err) { alAcc = { ...alAcc, token: null }; ask("AniList non accetta il codice: " + err.message, { cancel: null }); }
  },
  "al-off"() { alAcc = { clientId: alAcc?.clientId }; saveAcc(); renderSettings(); },
  "mal-auth"() {
    const id = $("#mal-client").value.trim();
    if (!/^[0-9a-f]{20,}$/i.test(id)) return ask("Incolla il Client ID di MyAnimeList.", { cancel: null });
    const v = [...crypto.getRandomValues(new Uint8Array(48))].map((b) => b.toString(16).padStart(2, "0")).join(""), state = uid();
    sessionStorage.setItem("fulltrak-mal-pkce", JSON.stringify({ v, state }));
    malAcc = { clientId: id }; saveAcc();
    location.href = `https://myanimelist.net/v1/oauth2/authorize?response_type=code&client_id=${encodeURIComponent(id)}&code_challenge=${v}`
      + `&code_challenge_method=plain&state=${state}&redirect_uri=${encodeURIComponent(MAL_REDIRECT)}`;
  },
  "mal-off"() { malAcc = { clientId: malAcc?.clientId }; saveAcc(); renderSettings(); },
  links(b) {
    const it = tr().items.find((i) => i.id === b.dataset.id), all = linkEntries(it).filter((e) => e.k === b.dataset.k);
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${esc(all[0].site)}</h2><p>${esc(it.title)}: scegli cosa aprire.</p>
      ${all.map(({ l, p, href, cls }) => `<div class="link-row">
        ${httpsUrl(l.cover) ? `<img class="cover" src="${esc(l.cover)}" alt="">` : `<span class="cover"></span>`}
        <span><b>${esc(l.name || p.title)}</b><small>${[l.t && (l.t === "MANGA" ? "Manga" : "Anime"), l.format, l.year, p !== it ? seqKind(tr(), p).toLowerCase() + ": " + p.title : ""].filter(Boolean).map(esc).join(" · ")}</small></span>
        <a class="lk${cls}" href="${esc(href)}" target="_blank" rel="noopener">Apri</a></div>`).join("")}
      <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
    dlg.showModal();
  },
  install() {
    if (installEvt) { installEvt.prompt(); installEvt = null; return; }
    ask("Per averla come app: sul telefono Android menù ⋮ del browser → \"Installa app\" (o \"Aggiungi a schermata Home\"). "
      + "Sul PC fai doppio clic su \"Installa FullTrak per PC.bat\" nella cartella di FullTrak (o in Edge/Chrome l'icona ⊕ nella barra dell'indirizzo).", { cancel: null });
  },
  type(b) { const k = b.dataset.v; draft.types = draft.types.includes(k) ? draft.types.filter((x) => x !== k) : [...draft.types, k]; renderEdit(); },
  "season-add"() { draft.seasons.push({ eps: 0, rw: [] }); renderEdit(); },
  "one-add"(b) { const k = b.dataset.key; draft[k].push({ name: "", rw: [] }); draft[ONE[k].count] = draft[k].length; renderEdit(); },
  async "one-del"(b) {
    const k = b.dataset.key, f = draft[k][b.dataset.i];
    if ((f.name || f.lk || f.rw.length) && !(await ask(`Togliere "${f.name || `${ONE[k].label} ${+b.dataset.i + 1}`}"?`, { ok: "Togli" }))) return;
    draft[k].splice(b.dataset.i, 1); draft[ONE[k].count] = draft[k].length; renderEdit();
  },
  "one-rw-add"(b) { const k = b.dataset.key; draft[k][b.dataset.i].rw.push(1); openBox.add(ONE[k].box + b.dataset.i); renderEdit(); },
  "one-rw-del"(b) { const f = draft[b.dataset.key][b.dataset.i]; f.rw.splice(b.dataset.j, 1); f.rwd?.splice(b.dataset.j, 1); renderEdit(); },
  async "season-del"(b) {
    const s = draft.seasons[b.dataset.i];
    if ((s.eps || s.rw.length) && !(await ask(`Togliere la stagione ${+b.dataset.i + 1}?`, { ok: "Togli" }))) return;
    draft.seasons.splice(b.dataset.i, 1); renderEdit();
  },
  "rw-add"(b) { const s = draft.seasons[b.dataset.i]; s.rw.push(s.eps || 0); renderEdit(); },
  "rw-del"(b) { const s = draft.seasons[b.dataset.i]; s.rw.splice(b.dataset.j, 1); s.rwd?.splice(b.dataset.j, 1); renderEdit(); },
  "rr-add"() { draft.rereads.push(draft.chapters || 0); renderEdit(); },
  "rr-del"(b) { draft.rereads.splice(b.dataset.j, 1); draft.rereadsD?.splice(b.dataset.j, 1); renderEdit(); },
  "link-del"(b) { draft.links.splice(b.dataset.j, 1); renderEdit(); },
  "link-url"() {
    const l = linkFromUrl($("#lkurl").value.trim());
    if (!l) return ask("Incolla l'indirizzo completo della pagina, che inizia con https://", { cancel: null });
    draft.links.push(l); renderEdit();
  },
  async "al-search"() {
    const s = $("#alq").value.trim();
    if (!s) return;
    alMsg = "Cerco…"; alResults = []; renderEdit();
    try {
      alResults = await anilist(ANILIST_Q, { s }); alMsg = alResults.length ? "" : "Nessun risultato.";
    } catch (err) { alMsg = "Ricerca non riuscita (sei collegato a internet?) " + err.message; }
    if (dlg.open && draft) { renderEdit(); $("#alq").value = s; }
  },
  "al-pick"(b) {
    const m = alResults[b.dataset.j];
    const v = b.dataset.v, al = v === "mal" ? null : m.id, mal = v === "al" ? null : m.idMal || null;
    if (!draft.links.some((l) => (l.al || null) === al && (l.mal || null) === mal)) draft.links.push({ t: m.type, al, mal, name: m.title.romaji,
      cover: m.coverImage?.medium || "", format: m.format || "", year: m.startDate?.year || null });
    addNames(draft, [m.title.romaji, ...altNames(m)]);
    if (!draft.title) draft.title = m.title.romaji;
    alResults = []; renderEdit();
  },
  save() { saveDraft(); },
  "seq-add"(b) {
    draft.sequels.push({ id: uid(), title: "", types: [], seasons: [], films: 0, filmList: [], chapters: 0, rereads: [], volumes: 0, volList: [], links: [], note: "", kind: b.dataset.kind });
    act["seq-edit"]({ dataset: { j: draft.sequels.length - 1 } });
  },
  "seq-edit"(b) { parent = draft; draft = parent.sequels[b.dataset.j]; alResults = []; alMsg = ""; openBox = new Set(); renderEdit(); dlg.scrollTop = 0; },
  "seq-back"() { draft.title = draft.title.trim(); draft = parent; parent = null; alResults = []; alMsg = ""; openBox = new Set(); renderEdit(); },
  async "seq-del"() {
    if (!(await ask(`Togliere "${draft.title || "senza nome"}" (${seqKind(tr(), draft)})?`, { ok: "Togli" }))) return;
    parent.sequels = parent.sequels.filter((x) => x !== draft); draft = parent; parent = null; renderEdit();
  },
  async del() {
    if (!(await ask(`Eliminare "${draft.title}"?`, { ok: "Elimina" }))) return;
    const t = tr();
    t.items = t.items.filter((i) => i.id !== draft.id);
    t.deleted[draft.id] = Date.now();
    persist(); dlg.close(); render();
  },
  stats() { statType = ""; renderStats(); dlg.showModal(); },
  "stats-type"(b) { statType = b.dataset.v; renderStats(); },
  desc() { pref.desc = !pref.desc; savePref(); renderTracker(); },
  heads() { pref.heads = !pref.heads; savePref(); renderTracker(); },
  compact() { pref.compact = !pref.compact; savePref(); renderTracker(); },
  details() { pref.details = !pref.details; savePref(); renderTracker(); },
  "home-tog"(b) {
    const t = db.trackers.find((x) => x.id === b.dataset.id);
    t.home = t.home === false; t.homeU = Date.now(); persist(); renderSettings();
  },
  look(b) {
    const k = b.dataset.k, v = b.dataset.v;
    setLook(b.dataset.scope, k, k === "scuro" ? v === "1" : v);
    persist(); applyLook(); b.dataset.scope ? renderTrackLook() : renderSettings();
  },
  "track-look"() { renderTrackLook(); dlg.showModal(); },
  "look-own"() { const t = tr(); t.look = { ...lookOf(), own: !t.look?.own, u: Date.now() }; persist(); applyLook(); renderTrackLook(); },
  tiers() { tdraft = structuredClone(tr().tiers); renderTiers(); dlg.showModal(); },
  "tier-up"(b) { const i = +b.dataset.i; [tdraft[i - 1], tdraft[i]] = [tdraft[i], tdraft[i - 1]]; renderTiers(); },
  "tier-down"(b) { const i = +b.dataset.i; [tdraft[i + 1], tdraft[i]] = [tdraft[i], tdraft[i + 1]]; renderTiers(); },
  "tier-del"(b) { tdraft.splice(b.dataset.i, 1); renderTiers(); },
  "tier-add"() { tdraft.push({ id: uid(), name: "NUOVA FASCIA", color: "#938f99", sort: "order" }); renderTiers(); },
  types() { tdraft = structuredClone(tr().types); renderTypes(); dlg.showModal(); },
  "type-del"(b) { tdraft.splice(b.dataset.i, 1); renderTypes(); },
  "type-add"() { tdraft.push({ id: uid(), name: "", sub: false }); renderTypes(); },
  "types-save"() {
    const t = tr();
    t.types = tdraft.filter((x) => x.name.trim()).map((x) => ({ id: x.id, name: x.name.trim(), sub: !!x.sub }));
    t.typesU = Date.now(); persist(); dlg.close(); render();
  },
  sort(b) { pref.sort = b.dataset.v; savePref(); renderTracker(); },
  move() { pref.move = !pref.move; savePref(); renderTracker(); },
  "f-tier"(b) { const v = b.dataset.v; pref.tiers = pref.tiers.includes(v) ? pref.tiers.filter((x) => x !== v) : [...pref.tiers, v]; savePref(); renderTracker(); },
  "f-type"(b) { const v = b.dataset.v; pref.types = pref.types.includes(v) ? pref.types.filter((x) => x !== v) : [...pref.types, v]; savePref(); renderTracker(); },
  "f-clear"() { pref.tiers = []; pref.types = []; savePref(); renderTracker(); },
  "tiers-save"() { const t = tr(); t.tiers = tdraft; t.tiersU = Date.now(); persist(); dlg.close(); render(); },
  settings() { renderSettings(); dlg.showModal(); },
  async news() {
    let text;
    try { const r = await fetch("VERSIONI.txt", { cache: "no-store" }); if (!r.ok) throw 0; text = (await r.text()).replace(/^\uFEFF/, ""); }
    catch { text = "Non riesco a leggere le novità (serve internet)."; }
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Novità delle versioni</h2><pre class="news">${esc(text)}</pre>
      <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
    dlg.showModal();
  },
  "cfg-save"() {
    const repo = $("#cfg-repo").value.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, ""), token = $("#cfg-token").value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) return ask("Scrivi il repo come utente/nome e incolla il token.", { cancel: null });
    cfg = { repo, token }; localStorage.setItem(KCFG, JSON.stringify(cfg));
    sync().then(() => { if (dlg.open) renderSettings(); });
    renderSettings();
  },
  async "cfg-off"() {
    if (!(await ask("Scollegare GitHub da questo dispositivo? I dati restano qui e nel repo.", { ok: "Scollega" }))) return;
    cfg = null; localStorage.removeItem(KCFG); setSync("off"); renderSettings();
  },
  export() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: "application/json" }));
    a.download = `fulltrak-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[target="_blank"]');
  if (a && malHere()) { e.preventDefault(); return openWeb(a.href); }
  const b = e.target.closest("[data-act]");
  if (b && act[b.dataset.act]) { e.preventDefault(); act[b.dataset.act](b, e); }
});
document.addEventListener("auxclick", (e) => { const a = e.target.closest('a[target="_blank"]'); if (a && malHere() && e.button === 1) { e.preventDefault(); openWeb(a.href); } });
// Tasto destro: sui collegamenti un menù nello stile dell'app; nel programma del PC niente menù di Edge (tranne nei campi e sul testo scelto).
const ctx = Object.assign(document.createElement("div"), { className: "ctxmenu", popover: "auto" });
document.addEventListener("contextmenu", (e) => {
  const a = e.target.closest('a[href^="https://"]');
  if (!a) { if (malHere() && !e.target.closest("input, textarea") && !getSelection().toString()) e.preventDefault(); return; }
  e.preventDefault();
  ctx.dataset.url = a.href;
  ctx.innerHTML = `<button type="button" data-ctx="open">↗ Apri nel browser</button><button type="button" data-ctx="copy">⧉ Copia indirizzo</button>`;
  ([...document.querySelectorAll("dialog[open]")].pop() ?? document.body).append(ctx); // dentro la finestra aperta, se no non si può toccare
  ctx.showPopover();
  ctx.style.left = Math.max(8, Math.min(e.clientX, innerWidth - ctx.offsetWidth - 8)) + "px";
  ctx.style.top = Math.max(8, Math.min(e.clientY, innerHeight - ctx.offsetHeight - 8)) + "px";
});
ctx.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ctx]");
  if (!b) return;
  ctx.hidePopover();
  if (b.dataset.ctx === "open") openWeb(ctx.dataset.url); else navigator.clipboard?.writeText(ctx.dataset.url);
});
app.addEventListener("input", (e) => { if (e.target.id === "q") { q = e.target.value; renderTracker(); } });
dlg.addEventListener("close", () => { draft = null; tdraft = null; });

/* ---------- Trascinare le serie (mouse e dito, dalla maniglia ⠿) ---------- */
let drag = null;
app.addEventListener("pointerdown", (e) => {
  const h = e.target.closest(".handle");
  if (!h) return;
  e.preventDefault();
  h.setPointerCapture(e.pointerId);
  const li = h.closest(".row");
  drag = { li, prev: li.previousElementSibling, tier: li.closest(".tier") };
  li.classList.add("dragging");
  if (!calm()) li.animate([{ scale: "1" }, { scale: "1.03" }], { duration: 150, easing: "ease-out" });
});
app.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const y = e.clientY;
  if (y < 80) scrollBy(0, -14); else if (y > innerHeight - 80) scrollBy(0, 14);
  const over = document.elementFromPoint(e.clientX, y)?.closest(".row, .tier");
  if (!over || over === drag.li) return;
  flip(() => {
    if (over.classList.contains("row")) {
      const r = over.getBoundingClientRect();
      over.before(drag.li);
      if (y > r.top + r.height / 2) over.after(drag.li);
    } else {
      const ol = over.querySelector(".rows"), onHead = y < over.querySelector(".tier-head").getBoundingClientRect().bottom;
      if (onHead && ol.contains(drag.li)) over.previousElementSibling?.querySelector(".rows").append(drag.li); // su dalla testa → fine fascia sopra
      else if (onHead) ol.prepend(drag.li);
      else if (!ol.children.length || !ol.contains(drag.li)) ol.append(drag.li);
    }
  });
  drag.li.style.setProperty("--c", getComputedStyle(drag.li.closest(".tier")).getPropertyValue("--c"));
});
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/* Le righe vicine scivolano al loro nuovo posto invece di saltare (si misura prima e dopo lo spostamento). */
function flip(move) {
  const rows = calm() ? [] : [...document.querySelectorAll("#list .row")];
  const before = new Map(rows.map((r) => [r, r.getBoundingClientRect().top]));
  move();
  for (const r of rows) {
    const d = before.get(r) - r.getBoundingClientRect().top;
    if (d) r.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" });
  }
}
function endDrag() {
  if (!drag) return;
  const { li } = drag, moved = li.previousElementSibling !== drag.prev || li.closest(".tier") !== drag.tier;
  drag = null;
  if (moved) {
    const t = tr(), get = (el) => t.items.find((i) => i.id === el?.dataset.id), it = get(li);
    const a = get(li.previousElementSibling), b = get(li.nextElementSibling);
    // shortcut: posizioni a metà tra i vicini; dopo ~50 spostamenti nello stesso punto i decimali finiscono, allora andrebbero rinumerate
    it.pos = a && b ? (a.pos + b.pos) / 2 : a ? a.pos + 1 : b ? b.pos - 1 : 0;
    it.tier = li.closest(".tier").dataset.tier;
    it.u = Date.now();
    persist();
  }
  render();
  // Piccolo "atterraggio" della serie spostata.
  if (moved && !calm()) document.querySelector(`#list .row[data-id="${CSS.escape(li.dataset.id)}"]`)
    ?.animate([{ transform: "scale(1.03)", background: "var(--m4)" }, { transform: "none", background: "transparent" }], { duration: 450, easing: "ease-out" });
}
app.addEventListener("pointerup", endDrag);
app.addEventListener("pointercancel", endDrag);

/* ---------- Sincronizzazione con GitHub ---------- */
let syncState = cfg ? "pending" : "off", syncErr = "", syncTimer = 0, syncing = null, again = false;
function setSync(s, err = "") {
  syncState = s; syncErr = err;
  document.querySelectorAll("button.sync").forEach((b) => (b.outerHTML = syncHtml()));
}
function scheduleSync() {
  if (!cfg) return;
  setSync("pending");
  clearTimeout(syncTimer); syncTimer = setTimeout(sync, 1500);
}
const b64enc = (s) => {
  const b = new TextEncoder().encode(s); let r = "";
  for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(r);
};
const b64dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
// shortcut: l'API "contents" restituisce il file solo fino a 1 MB (~4000 serie); oltre, passare alla API git blobs
const gh = (method, body) => fetch(`https://api.github.com/repos/${cfg.repo}/contents/${FILE}`, { method, cache: "no-store",
  headers: { Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json" }, body: body && JSON.stringify(body) });

/* Unione: per ogni serie vince la modifica più recente (u); le cancellate restano cancellate; le fasce come blocco unico. */
function merge(a, b) {
  const ids = [...new Set([...a.trackers, ...b.trackers].map((t) => t.id))];
  const look = ((a.look?.u || 0) >= (b.look?.u || 0) ? a.look : b.look) || undefined;
  return { app: "fulltrak", v: 1, look, trackers: ids.map((id) => {
    const x = a.trackers.find((t) => t.id === id), y = b.trackers.find((t) => t.id === id);
    if (!x || !y) return x || y;
    const deleted = { ...y.deleted };
    for (const [k, v] of Object.entries(x.deleted || {})) deleted[k] = Math.max(v, deleted[k] || 0);
    const m = new Map();
    for (const it of [...y.items, ...x.items]) { const o = m.get(it.id); if (!o || it.u > o.u) m.set(it.id, it); }
    const tw = x.tiersU >= y.tiersU ? x : y, yw = (x.typesU || 0) >= (y.typesU || 0) ? x : y;
    const hw = (x.homeU || 0) >= (y.homeU || 0) ? x : y, lw = (x.look?.u || 0) >= (y.look?.u || 0) ? x : y;
    return { ...x, tiers: tw.tiers, tiersU: tw.tiersU, types: yw.types, typesU: yw.typesU, home: hw.home, homeU: hw.homeU, look: lw.look, deleted,
      items: [...m.values()].filter((it) => !(deleted[it.id] >= it.u)).sort((p, r) => (p.id < r.id ? -1 : 1)) };
  }) };
}

function sync() {
  if (!cfg) { setSync("off"); return Promise.resolve(); }
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    setSync("busy");
    try {
      for (let tries = 0; ; tries++) {
        const r = await gh("GET");
        let remote = null, sha;
        if (r.ok) { const j = await r.json(); sha = j.sha; remote = JSON.parse(b64dec(j.content)); }
        else if (r.status !== 404) throw new Error(r.status === 401 ? "token non valido" : r.status === 404 ? "repo non trovato" : "GitHub " + r.status);
        const merged = remote ? merge(db, normalize(remote)) : db;
        if (JSON.stringify(merged) !== JSON.stringify(db)) { db = merged; localStorage.setItem(KEY, JSON.stringify(db)); applyLook(); render(); }
        if (remote && JSON.stringify(remote) === JSON.stringify(merged)) break;
        const p = await gh("PUT", { message: "FullTrak " + new Date().toISOString().slice(0, 16).replace("T", " "), content: b64enc(JSON.stringify(merged, null, 1)), sha });
        if (p.ok) break;
        if ((p.status === 409 || p.status === 422) && tries < 3) continue; // qualcun altro ha salvato nel frattempo: riprendo e riunisco
        throw new Error(p.status === 404 ? "repo non trovato o token senza permesso di scrittura" : "GitHub " + p.status);
      }
      setSync("ok");
    } catch (err) { console.error(err); setSync("err", err.message); }
    syncing = null;
    if (again) { again = false; sync(); }
  })();
  return syncing;
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });

/* Prova da console: FT_SELFTEST() */
window.FT_SELFTEST = () => {
  const mk = (items, deleted = {}, tiersU = 0) => ({ app: "fulltrak", trackers: [{ id: "a", tiers: [{ id: "t", name: String(tiersU) }], tiersU, items, deleted }] });
  const m = merge(mk([{ id: "1", u: 5, title: "nuovo" }, { id: "2", u: 1 }], {}, 2), mk([{ id: "1", u: 3, title: "vecchio" }, { id: "3", u: 1 }], { 2: 4 }, 1)).trackers[0];
  console.assert(m.items.length === 2 && m.items[0].title === "nuovo" && m.items[1].id === "3", "unione serie");
  console.assert(m.tiers[0].name === "2" && m.deleted[2] === 4, "unione fasce/cancellate");
  console.assert(b64dec(b64enc("AMALA ♥ è")) === "AMALA ♥ è", "base64");
  const lk = linkFromUrl("https://myanimelist.net/manga/23751/Nanatsu"), ok = linkFromUrl("https://mangadex.org/title/x");
  console.assert(lk.mal === 23751 && lk.t === "MANGA" && !lk.al && ok.url && !linkFromUrl("javascript:alert(1)"), "collegamenti a mano");
  const n = normalize({ trackers: [{ tiers: [], items: [{ title: "A", rereads: [], chapters: 1, links: [{ name: "B", alt: ["a", "C", "C"] }] }] }] }).trackers[0].items[0];
  const it = { title: "X", links: [], seasons: [{ eps: 10, lk: "5/7", d: ["", "2020-01-02"] }], chapters: 0, rereads: [] };
  const plan = trackPlan([it], { al: { ANIME: new Map([[5, { n: 12, d0: "2019-12-01", d1: "2020-01-02" }]]) },
    mal: { ANIME: new Map([[7, { n: 12, d0: "2019-12-01", d1: "" }]]) } });
  const by = Object.fromEntries(plan.map((c) => [c.f, c]));
  console.assert(by.n.final === undefined && by.d0.final === "2019-12-01" && by.d1.final === "2020-01-02" && plan.length === 3, "confronto tracciamenti");
  const capIt = { title: "C", seasons: [], chapters: 171, mangaLk: "8/9", readD: ["", ""], sequels: [] };
  const cap = trackPlan([capIt], { al: { MANGA: new Map([[8, { n: 170, max: 170, d0: "", d1: "" }]]) }, mal: { MANGA: new Map([[9, { n: 171, max: 171, d0: "", d1: "" }]]) } });
  console.assert(!cap.length, "sito fermo al suo massimo = d'accordo");
  const L = (a, m) => ({ al: { MANGA: new Map([[8, { ...a, d0: "", d1: "" }]]) }, mal: { MANGA: new Map([[9, { ...m, d0: "", d1: "" }]]) } });
  console.assert(!trackPlan([{ ...capIt, chapters: 115, mangaFrom: "292" }], L({ n: 407, max: 407 }, { n: 115, max: 407 })).length, "completato sul sito: 407 dal 292 = 115 letti");
  console.assert(!trackPlan([{ ...capIt, chapters: 240, mangaFrom: "192" }], L({ n: 240, max: 430 }, { n: 240, max: 0 })).length, "capitoli letti uguali ovunque");
  const film = trackPlan([{ title: "F", seasons: [], chapters: 0, sequels: [], filmList: [{ name: "Film", lk: "3/4", d: ["", ""], rw: [] }] }],
    { al: { ANIME: new Map([[3, { n: 1, max: 1, d0: "2021-01-02", d1: "2021-01-02" }]]) }, mal: { ANIME: new Map() } });
  console.assert(film.length === 2 && film.every((c) => c.final === "2021-01-02"), "film collegato: date prese dal sito");
  console.assert(!trackPlan([{ ...capIt, chapters: 124, mangaFrom: "64", mangaUntil: "188" }], L({ n: 271, max: 271 }, { n: 124, max: 271 })).length, "completato: dal 64 al 188 = 124");
  console.assert(n.alt.join() === "B,C" && !("alt" in n.links[0]) && JSON.stringify(normalize(structuredClone({ trackers: [{ tiers: [], items: [n] }] })).trackers[0].items[0]) === JSON.stringify(n), "nomi alternativi");
  return "ok";
};

// "📲 Installa l'app": il browser la offre solo sul sito (https), non nella versione del PC (localhost) né se è già installata.
let installEvt = null;
const isApp = () => matchMedia("(display-mode: standalone)").matches || location.hostname === "localhost";
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
addEventListener("appinstalled", () => { installEvt = null; render(); });
// Ritorno dall'autorizzazione di MyAnimeList: scambia il codice col token (tramite server.ps1).
const malBack = new URLSearchParams(location.search);
if (malBack.get("code") && malHere()) {
  let pk = null;
  try { pk = JSON.parse(sessionStorage.getItem("fulltrak-mal-pkce")); } catch { /* niente */ }
  sessionStorage.removeItem("fulltrak-mal-pkce");
  history.replaceState(null, "", location.pathname);
  if (pk?.state === malBack.get("state")) malToken({ grant_type: "authorization_code", code: malBack.get("code"), code_verifier: pk.v, redirect_uri: MAL_REDIRECT })
    .then(async () => { malAcc.name = (await malApi("users/@me")).name; saveAcc(); ask("MyAnimeList collegato.", { cancel: null }); })
    .catch((err) => ask("MyAnimeList non collegato: " + err.message, { cancel: null }));
}
applyLook();
render();
sync();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");

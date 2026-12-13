"use strict";
/* FullTrak: lista di tracciamenti. Per ora un solo tipo: "animanga" (tier list di anime e manga).
   Dati: localStorage "fulltrak-dati" + file fulltrak.json in un repo GitHub privato (sincronizzazione). */

const KEY = "fulltrak-dati", KCFG = "fulltrak-github", KVIEW = "fulltrak-vista", FILE = "fulltrak.json";
const DEFAULT_TYPES = [["A", "Anime"], ["M", "Manga"], ["W", "Manhwa"], ["H", "Manhua"], ["S", "Sequel"]];
const SORTS = { manual: "Preferenza", order: "Cronologico", alpha: "Alfabetico" };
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
    t.tiers.forEach((x, i) => { x.sort ||= i < 2 ? "manual" : "order"; }); // regola del foglio: prime due fasce per preferenza, le altre cronologiche
    for (const it of t.items) {
      if (!it.chapters && it.rereads?.length) { it.chapters = sum(it.rereads); it.rereads = []; it.u = Date.now(); } // solo riletture = erano letture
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
let pref = { sort: "tiers", tiers: [], types: [], move: false }; // vista scelta su questo dispositivo
try { Object.assign(pref, JSON.parse(localStorage.getItem(KVIEW))); } catch { /* resta quella di base */ }
const savePref = () => localStorage.setItem(KVIEW, JSON.stringify(pref));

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
const SORT_FN = { manual: (a, b) => a.pos - b.pos, order: byOrder, alpha: byAlpha };
// una serie con una fascia sparita finisce nell'ultima
const tierOf = (t, it) => (t.tiers.some((x) => x.id === it.tier) ? it.tier : t.tiers[t.tiers.length - 1]?.id);
const typeName = (t, k) => t.types.find((x) => x.id === k)?.name || k;
function nums(it) {
  return { ep: sum(it.seasons.map((s) => s.eps)), rw: sum(it.seasons.flatMap((s) => s.rw)), rr: sum(it.rereads) };
}
function line(it) {
  const { ep, rw, rr } = nums(it), p = [];
  if (ep || rw) p.push(`${ep} ep` + (rw ? ` (+${rw} rivisti)` : ""));
  if (it.films) p.push(`${it.films} film`);
  if (it.chapters || rr) p.push(`${it.chapters} cap` + (rr ? ` (+${rr} riletti)` : ""));
  if (it.volumes) p.push(`${it.volumes} vol`);
  if (it.animeUntil || it.mangaFrom) p.push(`anime fino a ${it.animeUntil || "?"} → manga dal ${it.mangaFrom || "?"}`);
  return p.join(" · ");
}
const alUrl = (l) => `https://anilist.co/${l.t === "MANGA" ? "manga" : "anime"}/${+l.al}`;
const malUrl = (l) => `https://myanimelist.net/${l.t === "MANGA" ? "manga" : "anime"}/${+l.mal}`;
function linksHtml(it) {
  const many = it.links.length > 1;
  return it.links.map((l) => {
    const k = many ? " " + (l.t === "MANGA" ? "M" : "A") : "", what = l.t === "MANGA" ? "Manga" : "Anime";
    return `<a class="lk" href="${alUrl(l)}" target="_blank" rel="noopener" title="AniList · ${what}">AL${k}</a>` +
      (l.mal ? `<a class="lk mal" href="${malUrl(l)}" target="_blank" rel="noopener" title="MyAnimeList · ${what}">MAL${k}</a>` : "");
  }).join("");
}

/* ---------- Schermate ---------- */
function syncHtml() {
  const s = { off: "Non sincronizzato", pending: "Da salvare…", busy: "Sincronizzo…", ok: "Sincronizzato ✓", err: "Errore di sincronizzazione" }[syncState];
  return `<button class="sync ${syncState === "err" ? "err" : ""}" data-act="settings" title="${esc(syncErr)}">${s}</button>`;
}

function render() {
  if (drag) return;
  if (view.screen === "tracker" && tr()) return renderTracker();
  view = { screen: "home" };
  app.innerHTML = `<header class="bar"><h1>FullTrak</h1>${syncHtml()}
      <button class="icon-btn" data-act="settings" aria-label="Impostazioni">⚙</button></header>
    <main class="wrap"><div class="home">${db.trackers.map((t) => `
      <button class="card" data-act="open" data-id="${esc(t.id)}">
        <span class="card-name">${esc(t.name)}</span>
        <span class="card-sub">${t.items.length} serie</span>
        <span class="dist">${t.tiers.map((x) => {
          const n = t.items.filter((i) => tierOf(t, i) === x.id).length;
          return n ? `<i style="flex:${n};background:${col(x.color)}"></i>` : "";
        }).join("")}</span>
      </button>`).join("")}</div></main>`;
}

function renderTracker() {
  const t = tr();
  if (!$("#list")) {
    app.innerHTML = `<header class="bar"><button class="pill" data-act="home">← FullTrak</button>
        <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span></header>
      <main class="wrap"><div class="tools">
        <input class="search" id="q" type="search" placeholder="Cerca una serie…" aria-label="Cerca" value="${esc(q)}">
        <button class="tonal" data-act="stats">Statistiche</button><button class="tonal" data-act="tiers">Fasce</button>
        <button class="tonal" data-act="types">Tipi</button>
      </div><div id="filters"></div><div id="list"></div></main>
      <button class="fab" data-act="add">+ Aggiungi</button>`;
  }
  $("#sync").innerHTML = syncHtml();
  pref.tiers = pref.tiers.filter((id) => t.tiers.some((x) => x.id === id));
  pref.types = pref.types.filter((id) => t.types.some((x) => x.id === id));
  const byTiers = pref.sort === "tiers", moving = byTiers && pref.move;
  $("#filters").innerHTML = `<div class="tools">
      <div class="seg" role="group" aria-label="Ordina">${Object.entries({ tiers: "Per fasce", order: "Cronologico", alpha: "Alfabetico" }).map(([k, s]) =>
        `<button class="${pref.sort === k ? "on" : ""}" aria-pressed="${pref.sort === k}" data-act="sort" data-v="${k}">${s}</button>`).join("")}</div>
      ${byTiers ? `<button class="fchip ${moving ? "on" : ""}" aria-pressed="${moving}" data-act="move">⠿ Sposta</button>` : ""}</div>
    <div class="fchips">${t.tiers.map((x) => `<button class="fchip ${pref.tiers.includes(x.id) ? "on" : ""}" aria-pressed="${pref.tiers.includes(x.id)}"
        data-act="f-tier" data-v="${esc(x.id)}" style="--c:${col(x.color)}"><span class="dot"></span>${esc(x.name)}</button>`).join("")}</div>
    <div class="fchips">${t.types.map((x) => `<button class="fchip ${pref.types.includes(x.id) ? "on" : ""}" aria-pressed="${pref.types.includes(x.id)}"
        data-act="f-type" data-v="${esc(x.id)}">${esc(x.name)}</button>`).join("")}
      ${pref.tiers.length || pref.types.length ? `<button class="text small" data-act="f-clear">Togli i filtri</button>` : ""}</div>`;
  const ql = q.trim().toLowerCase();
  const show = (it) => (!ql || it.title.toLowerCase().includes(ql) || it.links.some((l) => (l.name || "").toLowerCase().includes(ql)))
    && (!pref.tiers.length || pref.tiers.includes(tierOf(t, it)))
    && (!pref.types.length || it.types.some((k) => pref.types.includes(k)));
  const filtered = ql || pref.tiers.length || pref.types.length;
  const list = $("#list");
  list.classList.toggle("moving", moving);
  if (!byTiers) {
    const color = Object.fromEntries(t.tiers.map((x) => [x.id, col(x.color)]));
    const its = t.items.filter(show).sort(SORT_FN[pref.sort]);
    list.innerHTML = its.length ? `<section class="tier flat"><h2 class="tier-head">${its.length} serie</h2>
      <ol class="rows">${its.map((it) => rowHtml(t, it, color[tierOf(t, it)])).join("")}</ol></section>` : `<p class="sub">Nessuna serie trovata.</p>`;
    return;
  }
  list.innerHTML = t.tiers.map((x) => {
    const its = t.items.filter((i) => tierOf(t, i) === x.id), shown = its.filter(show).sort(SORT_FN[x.sort] || SORT_FN.manual);
    if (filtered && !shown.length) return "";
    return `<section class="tier" data-tier="${esc(x.id)}" style="--c:${col(x.color)}">
      <h2 class="tier-head"><span class="dot"></span>${esc(x.name)}<small>${SORTS[x.sort] || ""} · ${its.length}</small></h2>
      <ol class="rows">${shown.map((it) => rowHtml(t, it)).join("")}</ol></section>`;
  }).join("") || `<p class="sub">Nessuna serie trovata.</p>`;
}

function rowHtml(t, it, color) {
  const c = httpsUrl(it.links.find((l) => l.cover)?.cover);
  return `<li class="row" data-id="${esc(it.id)}"${color ? ` style="--c:${color}"` : ""}>
    <span class="handle" title="Trascina per spostare" aria-hidden="true">⠿</span>
    <span class="rank" title="Ordine di visione">${it.order ?? "–"}</span>
    ${c ? `<img class="cover" src="${esc(c)}" alt="" loading="lazy">` : `<span class="cover"></span>`}
    <button class="row-main" data-act="edit" data-id="${esc(it.id)}">
      <span class="title">${esc(it.title)}</span>
      ${it.types.length ? `<span class="chips">${it.types.map((k) => `<b class="chip">${esc(typeName(t, k))}</b>`).join("")}</span>` : ""}
      <span class="sub">${esc(line(it))}</span>
    </button>
    <span class="links">${linksHtml(it)}</span></li>`;
}

/* ---------- Finestre: modifica serie ---------- */
let draft = null, isNew = false, alResults = [], alMsg = "";

function openEdit(id) {
  const t = tr();
  const it = t.items.find((i) => i.id === id);
  isNew = !it;
  const maxOrder = Math.max(0, ...t.items.map((i) => +i.order || 0));
  draft = it ? structuredClone(it) : { id: uid(), title: "", types: [], tier: t.tiers[Math.min(3, t.tiers.length - 1)].id, pos: 0,
    order: Math.floor(maxOrder) + 1, seasons: [], films: 0, chapters: 0, rereads: [], volumes: 0, animeUntil: "", mangaFrom: "", links: [], note: "", u: 0 };
  alResults = []; alMsg = "";
  renderEdit();
  dlg.showModal();
}

function renderEdit() {
  const t = tr(), d = draft, top = dlg.scrollTop;
  const rwChip = (k, v, del, i, j) => `<span class="rw"><span class="rw-label">↻</span>
    <input class="num" type="number" min="0" inputmode="numeric" data-k="${k}" value="${v || ""}" aria-label="Quante volte / quanti">
    <button type="button" class="x" data-act="${del}" data-i="${i}" data-j="${j}" aria-label="Togli">×</button></span>`;
  dlg.innerHTML = `<form class="sheet" method="dialog">
    <h2>${isNew ? "Nuova serie" : "Modifica serie"}</h2>
    <label class="f"><span>Titolo</span><input data-k="title" value="${esc(d.title)}" autocomplete="off"></label>
    <div class="grid2">
      <label class="f"><span>Fascia</span><select data-k="tier">${t.tiers.map((x) =>
        `<option value="${esc(x.id)}" ${x.id === tierOf(t, d) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      <label class="f"><span>Ordine di visione</span><input data-k="order" type="number" step="any" inputmode="decimal" value="${d.order ?? ""}"></label>
    </div>
    <div class="fchips" role="group" aria-label="Tipo">${t.types.map((x) =>
      `<button type="button" class="fchip ${d.types.includes(x.id) ? "on" : ""}" aria-pressed="${d.types.includes(x.id)}" data-act="type" data-v="${esc(x.id)}">${esc(x.name)}</button>`).join("")}</div>

    <h3>Anime</h3>
    ${d.seasons.map((s, i) => `<div class="season">
      <span class="sn">S${i + 1}</span>
      <label class="f"><span>Episodi visti</span><input type="number" min="0" inputmode="numeric" data-k="s.${i}.eps" value="${s.eps || ""}"></label>
      <div class="rws">${s.rw.map((r, j) => rwChip(`s.${i}.rw.${j}`, r, "rw-del", i, j)).join("")}
        <button type="button" class="pill small" data-act="rw-add" data-i="${i}">+ Rivista</button></div>
      <button type="button" class="x" data-act="season-del" data-i="${i}" aria-label="Togli la stagione ${i + 1}">×</button>
    </div>`).join("")}
    <div><button type="button" class="tonal small" data-act="season-add">+ Stagione</button></div>
    <div class="grid2">
      <label class="f"><span>Film</span><input type="number" min="0" inputmode="numeric" data-k="films" value="${d.films || ""}"></label>
      <label class="f"><span>Anime visto fino a</span><input data-k="animeUntil" value="${esc(d.animeUntil)}" placeholder="es. S4 o 980"></label>
    </div>

    <h3>Manga</h3>
    <div class="grid2">
      <label class="f"><span>Capitoli letti</span><input type="number" min="0" inputmode="numeric" data-k="chapters" value="${d.chapters || ""}"></label>
      <label class="f"><span>Manga letto dal capitolo</span><input data-k="mangaFrom" value="${esc(d.mangaFrom)}" placeholder="es. 292"></label>
    </div>
    <div class="rws flat"><span class="sub">Riletture (capitoli):</span>${d.rereads.map((r, j) => rwChip(`rr.${j}`, r, "rr-del", 0, j)).join("")}
      <button type="button" class="pill small" data-act="rr-add">+ Rilettura</button></div>
    <label class="f"><span>Volumi unici</span><input type="number" min="0" inputmode="numeric" data-k="volumes" value="${d.volumes || ""}"></label>

    <h3>MyAnimeList e AniList</h3>
    ${d.links.map((l, j) => `<div class="link-row">
      ${httpsUrl(l.cover) ? `<img class="cover" src="${esc(l.cover)}" alt="">` : `<span class="cover"></span>`}
      <span><b>${esc(l.name)}</b><small>${l.t === "MANGA" ? "Manga" : "Anime"}${l.format ? " · " + esc(l.format) : ""}${l.year ? " · " + +l.year : ""}</small></span>
      <span class="links">${linksHtml({ links: [l] })}</span>
      <button type="button" class="x" data-act="link-del" data-j="${j}" aria-label="Togli il collegamento">×</button></div>`).join("")}
    <div class="tools" style="margin:0"><input class="search" id="alq" type="search" placeholder="Cerca su AniList" value="${esc(d.title)}">
      <button type="button" class="tonal" data-act="al-search">Cerca</button></div>
    ${alMsg ? `<p>${esc(alMsg)}</p>` : ""}
    <div class="alres">${alResults.map((m, j) => `<div class="link-row">
      ${httpsUrl(m.coverImage?.medium) ? `<img class="cover" src="${esc(m.coverImage.medium)}" alt="" loading="lazy">` : `<span class="cover"></span>`}
      <span><b>${esc(m.title?.romaji)}</b><small>${esc(m.title?.english || "")} ${m.type === "MANGA" ? "Manga" : "Anime"} · ${esc(m.format || "")} · ${+(m.startDate?.year) || "?"}</small></span>
      <button type="button" class="tonal small" data-act="al-pick" data-j="${j}">Collega</button></div>`).join("")}</div>

    <label class="f"><span>Note</span><textarea data-k="note" rows="2">${esc(d.note)}</textarea></label>
    <div class="actions">${isNew ? "" : `<button type="button" class="text danger" data-act="del">Elimina</button>`}
      <span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="save">Salva</button></div>
  </form>`;
  dlg.scrollTop = top;
}

function setK(k, v) {
  const p = k.split(".");
  if (["title", "note", "animeUntil", "mangaFrom", "tier"].includes(p[0])) draft[p[0]] = v;
  else if (p[0] === "order") draft.order = v === "" ? null : +v;
  else {
    const n = Math.max(0, +v || 0);
    if (p[0] === "s") { if (p[2] === "eps") draft.seasons[p[1]].eps = n; else draft.seasons[p[1]].rw[p[3]] = n; }
    else if (p[0] === "rr") draft.rereads[p[1]] = n;
    else draft[p[0]] = n;
  }
}
dlg.addEventListener("input", (e) => { const k = e.target.dataset.k; if (k && draft) setK(k, e.target.value); });
dlg.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "alq") { e.preventDefault(); act["al-search"](); }
  else if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault();
});

const ANILIST_Q = `query($s:String){Page(perPage:15){media(search:$s,sort:SEARCH_MATCH){id idMal type format startDate{year} title{romaji english} coverImage{medium}}}}`;

function saveDraft() {
  const t = tr(), d = draft;
  d.title = d.title.trim();
  if (!d.title) return ask("Scrivi il titolo.", { cancel: null });
  const old = t.items.find((i) => i.id === d.id);
  if (!old || tierOf(t, old) !== d.tier) d.pos = Math.max(0, ...t.items.filter((i) => tierOf(t, i) === d.tier).map((i) => i.pos)) + 1;
  d.u = Date.now();
  t.items = t.items.filter((i) => i.id !== d.id).concat(d);
  persist(); dlg.close(); render();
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
    <p>I tipi che puoi segnare su ogni serie e usare nei filtri. Un tipo si può togliere solo se nessuna serie lo usa.</p>
    ${tdraft.map((x, i) => {
      const n = t.items.filter((it) => it.types.includes(x.id)).length;
      return `<div class="tier-edit type-edit"><input class="num" type="text" value="${esc(x.name)}" data-t="${i}.name" aria-label="Nome" placeholder="es. Light novel">
        <span class="sub">${n} serie</span>
        <button type="button" class="x" data-act="type-del" data-i="${i}" aria-label="Togli" ${n ? "disabled" : ""}>×</button></div>`;
    }).join("")}
    <div><button type="button" class="tonal small" data-act="type-add">+ Nuovo tipo</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="types-save">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => {
  const k = e.target.dataset.t;
  if (k && tdraft) { const [i, f] = k.split("."); tdraft[i][f] = e.target.value; }
});

function renderStats() {
  const t = tr(), all = t.items.map(nums);
  const rows = t.tiers.map((x) => {
    const its = t.items.filter((i) => tierOf(t, i) === x.id);
    const ord = its.map((i) => +i.order).filter((o) => o >= 1); // come nel foglio: conta solo gli ordini da 1 in su
    return `<tr><td><span class="dot" style="background:${col(x.color)}"></span>${esc(x.name)}</td><td class="n">${its.length}</td>
      <td class="n">${ord.length ? fmt(sum(ord) / ord.length) : "–"}</td></tr>`;
  }).join("");
  const kpi = (n, s) => `<div class="kpi"><b>${n.toLocaleString("it-IT")}</b><span>${s}</span></div>`;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Statistiche</h2>
    <div class="kpis">${kpi(t.items.length, "serie")}
      ${kpi(sum(all.map((a) => a.ep + a.rw)), `episodi (di cui ${sum(all.map((a) => a.rw)).toLocaleString("it-IT")} rivisti)`)}
      ${kpi(sum(t.items.map((i) => i.films)), "film")}
      ${kpi(sum(t.items.map((i) => i.chapters)) + sum(all.map((a) => a.rr)), `capitoli (di cui ${sum(all.map((a) => a.rr)).toLocaleString("it-IT")} riletti)`)}
      ${kpi(sum(t.items.map((i) => i.volumes)), "volumi unici")}</div>
    <table><thead><tr><th>Fascia</th><th class="n">Serie</th><th class="n">Media ordine di visione</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
}

function renderSettings() {
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Impostazioni</h2>
    <h3>Sincronizzazione con GitHub</h3>
    <p>I dati vanno nel file <b>${FILE}</b> di un tuo repo GitHub <b>privato</b>, così PC e telefono vedono le stesse cose.
      Serve un token "fine-grained" (GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens)
      con accesso solo a quel repo e permesso <b>Contents: Read and write</b>. Il token resta solo su questo dispositivo.</p>
    <label class="f"><span>Repo (utente/nome)</span><input id="cfg-repo" value="${esc(cfg?.repo || "")}" placeholder="utente/FullTrak-dati" autocomplete="off"></label>
    <label class="f"><span>Token</span><input id="cfg-token" type="password" value="${esc(cfg?.token || "")}" autocomplete="off"></label>
    <p>${{ off: "Non collegato.", pending: "Modifiche da salvare…", busy: "Sincronizzazione in corso…", ok: "Ultima sincronizzazione riuscita.", err: "Errore: " + esc(syncErr) }[syncState]}</p>
    <div class="actions">${cfg ? `<button type="button" class="text danger" data-act="cfg-off">Scollega</button>` : ""}<span class="grow"></span>
      <button type="button" class="filled" data-act="cfg-save">Collega e sincronizza</button></div>
    <h3>Copia di sicurezza</h3>
    <p>Esporta scarica tutti i dati in un file. Importa unisce un file esportato (o quello creato dal tuo Excel) ai dati di adesso.</p>
    <div class="actions"><button type="button" class="tonal" data-act="export">Esporta</button>
      <label class="tonal" style="display:inline-flex;align-items:center;cursor:pointer">Importa<input type="file" id="imp" accept=".json,application/json" hidden></label>
      <span class="grow"></span><button type="button" class="text" data-act="close">Chiudi</button></div></form>`;
}

dlg.addEventListener("change", async (e) => {
  if (e.target.id !== "imp" || !e.target.files[0]) return;
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (data?.app !== "fulltrak" || !Array.isArray(data.trackers)) throw new Error("non è un file di FullTrak");
    db = merge(db, normalize(data)); persist(); dlg.close(); render();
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
  home() { view = { screen: "home" }; q = ""; render(); scrollTo(0, 0); },
  open(b) { view = { screen: "tracker", id: b.dataset.id }; app.innerHTML = ""; render(); scrollTo(0, 0); },
  add() { openEdit(null); },
  edit(b) { openEdit(b.dataset.id); },
  close() { dlg.close(); },
  type(b) { const k = b.dataset.v; draft.types = draft.types.includes(k) ? draft.types.filter((x) => x !== k) : [...draft.types, k]; renderEdit(); },
  "season-add"() { draft.seasons.push({ eps: 0, rw: [] }); renderEdit(); },
  async "season-del"(b) {
    const s = draft.seasons[b.dataset.i];
    if ((s.eps || s.rw.length) && !(await ask(`Togliere la stagione ${+b.dataset.i + 1}?`, { ok: "Togli" }))) return;
    draft.seasons.splice(b.dataset.i, 1); renderEdit();
  },
  "rw-add"(b) { const s = draft.seasons[b.dataset.i]; s.rw.push(s.eps || 0); renderEdit(); },
  "rw-del"(b) { draft.seasons[b.dataset.i].rw.splice(b.dataset.j, 1); renderEdit(); },
  "rr-add"() { draft.rereads.push(draft.chapters || 0); renderEdit(); },
  "rr-del"(b) { draft.rereads.splice(b.dataset.j, 1); renderEdit(); },
  "link-del"(b) { draft.links.splice(b.dataset.j, 1); renderEdit(); },
  async "al-search"() {
    const s = $("#alq").value.trim();
    if (!s) return;
    alMsg = "Cerco…"; alResults = []; renderEdit();
    try {
      const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: ANILIST_Q, variables: { s } }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.errors?.[0]?.message || "errore " + r.status);
      alResults = j.data.Page.media; alMsg = alResults.length ? "" : "Nessun risultato.";
    } catch (err) { alMsg = "Ricerca non riuscita (sei collegato a internet?) " + err.message; }
    if (dlg.open && draft) { renderEdit(); $("#alq").value = s; }
  },
  "al-pick"(b) {
    const m = alResults[b.dataset.j];
    if (!draft.links.some((l) => l.al === m.id)) draft.links.push({ t: m.type, al: m.id, mal: m.idMal || null, name: m.title.romaji,
      cover: m.coverImage?.medium || "", format: m.format || "", year: m.startDate?.year || null });
    if (!draft.title) draft.title = m.title.romaji;
    alResults = []; renderEdit();
  },
  save() { saveDraft(); },
  async del() {
    if (!(await ask(`Eliminare "${draft.title}"?`, { ok: "Elimina" }))) return;
    const t = tr();
    t.items = t.items.filter((i) => i.id !== draft.id);
    t.deleted[draft.id] = Date.now();
    persist(); dlg.close(); render();
  },
  stats() { renderStats(); dlg.showModal(); },
  tiers() { tdraft = structuredClone(tr().tiers); renderTiers(); dlg.showModal(); },
  "tier-up"(b) { const i = +b.dataset.i; [tdraft[i - 1], tdraft[i]] = [tdraft[i], tdraft[i - 1]]; renderTiers(); },
  "tier-down"(b) { const i = +b.dataset.i; [tdraft[i + 1], tdraft[i]] = [tdraft[i], tdraft[i + 1]]; renderTiers(); },
  "tier-del"(b) { tdraft.splice(b.dataset.i, 1); renderTiers(); },
  "tier-add"() { tdraft.push({ id: uid(), name: "NUOVA FASCIA", color: "#938f99", sort: "order" }); renderTiers(); },
  types() { tdraft = structuredClone(tr().types); renderTypes(); dlg.showModal(); },
  "type-del"(b) { tdraft.splice(b.dataset.i, 1); renderTypes(); },
  "type-add"() { tdraft.push({ id: uid(), name: "" }); renderTypes(); dlg.querySelector(".tier-edit:last-of-type input")?.focus(); },
  "types-save"() {
    const t = tr();
    t.types = tdraft.filter((x) => x.name.trim()).map((x) => ({ id: x.id, name: x.name.trim() }));
    t.typesU = Date.now(); persist(); dlg.close(); render();
  },
  sort(b) { pref.sort = b.dataset.v; savePref(); renderTracker(); },
  move() { pref.move = !pref.move; savePref(); renderTracker(); },
  "f-tier"(b) { const v = b.dataset.v; pref.tiers = pref.tiers.includes(v) ? pref.tiers.filter((x) => x !== v) : [...pref.tiers, v]; savePref(); renderTracker(); },
  "f-type"(b) { const v = b.dataset.v; pref.types = pref.types.includes(v) ? pref.types.filter((x) => x !== v) : [...pref.types, v]; savePref(); renderTracker(); },
  "f-clear"() { pref.tiers = []; pref.types = []; savePref(); renderTracker(); },
  "tiers-save"() { const t = tr(); t.tiers = tdraft; t.tiersU = Date.now(); persist(); dlg.close(); render(); },
  settings() { renderSettings(); dlg.showModal(); },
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
  const b = e.target.closest("[data-act]");
  if (b && act[b.dataset.act]) { e.preventDefault(); act[b.dataset.act](b, e); }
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
});
app.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const y = e.clientY;
  if (y < 80) scrollBy(0, -14); else if (y > innerHeight - 80) scrollBy(0, 14);
  const over = document.elementFromPoint(e.clientX, y)?.closest(".row, .tier");
  if (!over || over === drag.li) return;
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
  drag.li.style.setProperty("--c", getComputedStyle(drag.li.closest(".tier")).getPropertyValue("--c"));
});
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
  return { app: "fulltrak", v: 1, trackers: ids.map((id) => {
    const x = a.trackers.find((t) => t.id === id), y = b.trackers.find((t) => t.id === id);
    if (!x || !y) return x || y;
    const deleted = { ...y.deleted };
    for (const [k, v] of Object.entries(x.deleted || {})) deleted[k] = Math.max(v, deleted[k] || 0);
    const m = new Map();
    for (const it of [...y.items, ...x.items]) { const o = m.get(it.id); if (!o || it.u > o.u) m.set(it.id, it); }
    const tw = x.tiersU >= y.tiersU ? x : y, yw = (x.typesU || 0) >= (y.typesU || 0) ? x : y;
    return { ...x, tiers: tw.tiers, tiersU: tw.tiersU, types: yw.types, typesU: yw.typesU, deleted,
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
        if (JSON.stringify(merged) !== JSON.stringify(db)) { db = merged; localStorage.setItem(KEY, JSON.stringify(db)); render(); }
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
  return "ok";
};

render();
sync();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");

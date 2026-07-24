import type { Snapshot } from './snapshot';
import { exportFileName } from './snapshot';

/**
 * ------------------------------------------------------------------
 * Export HTML autonome
 * ------------------------------------------------------------------
 * Produit un fichier .html unique qui contient a la fois les donnees
 * (JSON inline) et le lecteur qui les affiche. Aucune ressource
 * externe : ni police, ni CDN, ni appel reseau. Le fichier reste
 * lisible hors ligne, indefiniment, independamment du site qui l'a
 * genere. C'est ce fichier qu'on lie depuis une presentation.
 */

/** Neutralise toute sequence pouvant fermer la balise script. */
function embedJson(snapshot: Snapshot): string {
  return JSON.stringify(snapshot)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const STYLES = `
:root {
  --paper: #f5f6f8;
  --card: #ffffff;
  --ink: #16191d;
  --muted: #5f6874;
  --rule: #e2e6ea;
  --rail: #ccd3da;
  --journal: #2563a8;
  --meldung: #b45309;
  --changed: #fdf3d3;
  --sans: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--sans);
  font-size: 15px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.wrap { max-width: 1120px; margin: 0 auto; padding: 0 24px 80px; }

/* ---------------------------------------------------------- en-tete */

.masthead { padding: 40px 0 24px; border-bottom: 2px solid var(--ink); }
.eyebrow {
  font-size: 11px; font-weight: 700; letter-spacing: .14em;
  text-transform: uppercase; color: var(--muted); margin: 0 0 8px;
}
.masthead h1 { margin: 0; font-size: 34px; line-height: 1.15; letter-spacing: -.02em; }
.tally { margin: 14px 0 0; display: flex; flex-wrap: wrap; gap: 22px; }
.tally div { display: flex; flex-direction: column; }
.tally dt { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.tally dd { margin: 2px 0 0; font-family: var(--mono); font-size: 17px; font-variant-numeric: tabular-nums; }

.criteria {
  margin: 20px 0 0; padding: 14px 16px; background: var(--card);
  border: 1px solid var(--rule); border-radius: 6px;
  display: grid; grid-template-columns: 92px 1fr; gap: 4px 14px; font-size: 13px;
}
.criteria dt { color: var(--muted); }
.criteria dd { margin: 0; font-family: var(--mono); word-break: break-word; }

/* --------------------------------------------------------- controles */

.toolbar {
  position: sticky; top: 0; z-index: 10; margin: 0 0 28px;
  padding: 12px 0; background: var(--paper);
  border-bottom: 1px solid var(--rule);
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
}
.toolbar input[type="search"] {
  flex: 1 1 260px; min-width: 180px; padding: 8px 12px;
  font: inherit; font-size: 14px; color: var(--ink);
  background: var(--card); border: 1px solid var(--rule); border-radius: 5px;
}
button, select {
  padding: 8px 12px; font: inherit; font-size: 13px; color: var(--ink);
  background: var(--card); border: 1px solid var(--rule);
  border-radius: 5px; cursor: pointer;
}
button:hover, select:hover { border-color: var(--muted); }
:focus-visible { outline: 2px solid var(--journal); outline-offset: 2px; }
.count { margin-left: auto; font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }

/* ---------------------------------------------------------- groupes */

.group { margin: 0 0 20px; background: var(--card); border: 1px solid var(--rule); border-radius: 8px; overflow: hidden; }
.group-head {
  display: flex; align-items: flex-start; gap: 14px; width: 100%;
  padding: 16px 18px; text-align: left; background: none; border: 0; border-radius: 0;
}
.group-head:hover { background: #fafbfc; }
.group-head h2 { margin: 0; font-size: 18px; letter-spacing: -.01em; }
.group-meta { margin: 5px 0 0; font-size: 13px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 16px; }
.group-meta span { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.chev { margin-left: auto; flex-shrink: 0; color: var(--muted); transition: transform .18s ease; }
.group.collapsed .chev { transform: rotate(-90deg); }
.group.collapsed .group-body { display: none; }
.group-body { padding: 4px 18px 20px; border-top: 1px solid var(--rule); }
.legend { margin: 12px 0 4px; font-size: 11px; color: var(--muted); font-family: var(--mono); }

/* ------------------------------------------------------- evenements */

.event {
  display: grid; grid-template-columns: 76px 22px 1fr;
  padding: 14px 0 0; position: relative;
}
.event + .event { border-top: 1px dashed var(--rule); }

.when { padding-top: 2px; font-family: var(--mono); font-variant-numeric: tabular-nums; line-height: 1.35; }
.when b { display: block; font-size: 14px; font-weight: 600; }
.when span { display: block; font-size: 11px; color: var(--muted); }
.delta { display: block; margin-top: 5px; font-size: 10px; color: var(--muted); }

.rail { position: relative; }
.rail::before {
  content: ""; position: absolute; left: 50%; top: 14px; bottom: -14px;
  width: 2px; margin-left: -1px; background: var(--rail);
}
.event:last-child .rail::before { display: none; }
.dot {
  position: absolute; left: 50%; top: 6px; width: 11px; height: 11px;
  margin-left: -5.5px; border-radius: 50%; border: 2px solid var(--card);
}
.journal .dot { background: var(--journal); }
.meldung .dot { background: var(--meldung); }

.body { padding: 0 0 14px 8px; min-width: 0; }
.summary-head { display: flex; align-items: baseline; gap: 10px; cursor: pointer; }
.summary-head h3 { margin: 0; font-size: 15px; font-weight: 600; word-break: break-word; }
.tag {
  flex-shrink: 0; padding: 1px 7px; border-radius: 3px;
  font-size: 10px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase;
}
.journal .tag { background: #e5eefa; color: var(--journal); }
.meldung .tag { background: #fbeedc; color: var(--meldung); }
.who { margin: 3px 0 0; font-size: 13px; color: var(--muted); }
.source { font-family: var(--mono); font-size: 10px; color: var(--muted); }

.fields { margin: 8px 0 0; display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; font-size: 13px; }
.fields dt { color: var(--muted); }
.fields dd { margin: 0; word-break: break-word; }

.details { margin: 10px 0 0; }
.details[hidden] { display: none; }
.details table { width: 100%; border-collapse: collapse; font-size: 12px; }
.details th {
  width: 32%; padding: 4px 10px 4px 0; text-align: left; vertical-align: top;
  font-weight: 400; color: var(--muted);
}
.details td { padding: 4px 0; vertical-align: top; font-family: var(--mono); word-break: break-word; }
.details tr.changed th, .details tr.changed td { background: var(--changed); }
.details td del { color: var(--muted); margin-right: 8px; }

.toggle {
  margin: 8px 0 0; padding: 3px 9px; font-size: 11px;
  color: var(--muted); background: none; border: 1px solid var(--rule);
}

mark { background: #fde68a; color: inherit; border-radius: 2px; padding: 0 1px; }

.empty { padding: 60px 20px; text-align: center; color: var(--muted); }

footer {
  margin: 40px 0 0; padding: 20px 0; border-top: 1px solid var(--rule);
  font-size: 12px; color: var(--muted);
}

/* ------------------------------------------------------------ ecrans */

@media (max-width: 640px) {
  .wrap { padding: 0 14px 60px; }
  .masthead h1 { font-size: 26px; }
  .event { grid-template-columns: 60px 18px 1fr; }
  .criteria { grid-template-columns: 1fr; }
}

@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; }
}

/* ----------------------------------------------------------- impression */

@media print {
  :root { --paper: #fff; }
  .toolbar, .toggle, .chev { display: none !important; }
  body { font-size: 10pt; }
  .wrap { max-width: none; padding: 0; }
  .group { break-inside: auto; border: 0; border-radius: 0; }
  .group-body { display: block !important; padding: 0; }
  .event { break-inside: avoid; }
  .details { display: block !important; }
  .details[hidden] { display: block !important; }
  footer { break-before: avoid; }
}
`;

const RUNTIME = `
const DATA = JSON.parse(document.getElementById("timeline-data").textContent);

const esc = (value) => String(value ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const highlight = (value, term) => {
  const safe = esc(value);
  if (!term) return safe;
  const pattern = term.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&");
  return safe.replace(new RegExp("(" + pattern + ")", "gi"), "<mark>$1</mark>");
};

const state = { search: "", type: "all", open: new Set() };

function matches(event, term) {
  if (!term) return true;
  const haystack = [event.title, event.personName, event.timestamp]
    .concat(event.summary.map(f => f.key + " " + f.value))
    .concat(event.details.map(f => f.key + " " + f.value + " " + (f.from ?? "")))
    .join(" ").toLowerCase();
  return haystack.includes(term);
}

function renderEvent(event, term) {
  const badge = event.fileIndex
    ? '<span class="source">' + (event.type === "journal" ? "J" : "M") + event.fileIndex + "</span>"
    : "";

  const fields = event.summary.length
    ? '<dl class="fields">' + event.summary.map(f =>
        "<dt>" + esc(f.key) + "</dt><dd>" + highlight(f.value, term) + "</dd>").join("") + "</dl>"
    : "";

  const rows = event.details.map(f =>
    '<tr class="' + (f.from !== undefined ? "changed" : "") + '"><th>' + esc(f.key) + "</th><td>" +
    (f.from !== undefined ? "<del>" + highlight(f.from || "—", term) + "</del>" : "") +
    highlight(f.value || "—", term) + "</td></tr>").join("");

  const isOpen = state.open.has(event.key);

  return '<article class="event ' + event.type + '">' +
    '<div class="when"><b>' + esc(event.timestamp.split(" ")[1]) + "</b><span>" +
      esc(event.timestamp.split(" ")[0]) + "</span>" +
      (event.delta ? '<span class="delta">+' + esc(event.delta) + "</span>" : "") +
    "</div>" +
    '<div class="rail"><span class="dot"></span></div>' +
    '<div class="body">' +
      '<div class="summary-head" data-toggle="' + esc(event.key) + '">' +
        '<span class="tag">' + (event.type === "journal" ? "Journal" : "Meldung") + "</span>" +
        "<h3>" + highlight(event.title, term) + "</h3>" + badge +
      "</div>" +
      (event.personName
        ? '<p class="who">' + esc(event.personLabel) + ": " + highlight(event.personName, term) + "</p>"
        : "") +
      fields +
      (rows
        ? '<button class="toggle" data-toggle="' + esc(event.key) + '">' +
            (isOpen ? "Masquer les details" : "Voir les details (" + event.details.length + ")") +
          "</button>" +
          '<div class="details"' + (isOpen ? "" : " hidden") + "><table>" + rows + "</table></div>"
        : "") +
    "</div></article>";
}

function render() {
  const term = state.search.trim().toLowerCase();
  let shown = 0;

  const html = DATA.groups.map(group => {
    const events = group.events
      .filter(e => state.type === "all" || e.type === state.type)
      .filter(e => matches(e, term));
    if (!events.length) return "";
    shown += events.length;

    const legend = [].concat(
      group.journalFiles.map(f => "J" + f.index + " = " + f.name),
      group.meldungFiles.map(f => "M" + f.index + " = " + f.name)
    );

    return '<section class="group" data-group="' + esc(group.groupId) + '">' +
      '<button class="group-head" data-group-toggle="' + esc(group.groupId) + '">' +
        "<div><h2>" + esc(group.groupName) + "</h2>" +
        '<p class="group-meta">' +
          "<span>Journal " + group.journalCount + "</span>" +
          "<span>Meldung " + group.meldungCount + "</span>" +
          "<span>Duree " + esc(group.duration) + "</span>" +
          "<span>" + esc(group.firstTimestamp) + " → " + esc(group.lastTimestamp) + "</span>" +
        "</p></div>" +
        '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" ' +
          'stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>' +
      "</button>" +
      '<div class="group-body">' +
        (legend.length ? '<p class="legend">Fichiers : ' + esc(legend.join("   ")) + "</p>" : "") +
        events.map(e => renderEvent(e, term)).join("") +
      "</div></section>";
  }).join("");

  document.getElementById("timeline").innerHTML =
    html || '<p class="empty">Aucun evenement ne correspond aux criteres.</p>';
  document.getElementById("count").textContent =
    shown + " / " + DATA.totalEvents + " evenements";
}

document.addEventListener("click", (clickEvent) => {
  const groupButton = clickEvent.target.closest("[data-group-toggle]");
  if (groupButton) {
    groupButton.closest(".group").classList.toggle("collapsed");
    return;
  }
  const toggle = clickEvent.target.closest("[data-toggle]");
  if (toggle) {
    const key = toggle.getAttribute("data-toggle");
    state.open.has(key) ? state.open.delete(key) : state.open.add(key);
    render();
  }
});

document.getElementById("search").addEventListener("input", (inputEvent) => {
  state.search = inputEvent.target.value;
  render();
});

document.getElementById("type").addEventListener("change", (changeEvent) => {
  state.type = changeEvent.target.value;
  render();
});

document.getElementById("expand").addEventListener("click", () => {
  DATA.groups.forEach(g => g.events.forEach(e => {
    if (e.details.length) state.open.add(e.key);
  }));
  document.querySelectorAll(".group").forEach(g => g.classList.remove("collapsed"));
  render();
});

document.getElementById("collapse").addEventListener("click", () => {
  state.open.clear();
  render();
});

document.getElementById("print").addEventListener("click", () => window.print());

render();
`;

/** Fonction pure : rend le document complet sous forme de chaine. */
export function renderStandaloneHtml(snapshot: Snapshot): string {
  const f = snapshot.filters;
  const escape = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(snapshot.title)} — ${escape(snapshot.generatedAt)}</title>
<meta name="generator" content="Offline Timeline">
<style>${STYLES}</style>
</head>
<body>
<div class="wrap">

  <header class="masthead">
    <p class="eyebrow">Timeline exportee</p>
    <h1>${escape(snapshot.title)}</h1>
    <dl class="tally">
      <div><dt>Evenements</dt><dd>${snapshot.totalEvents}</dd></div>
      <div><dt>Journal</dt><dd>${snapshot.totalJournal}</dd></div>
      <div><dt>Meldung</dt><dd>${snapshot.totalMeldung}</dd></div>
      <div><dt>Groupes</dt><dd>${snapshot.groups.length}</dd></div>
      <div><dt>Genere le</dt><dd>${escape(snapshot.generatedAt)}</dd></div>
    </dl>
    <dl class="criteria">
      <dt>Types</dt><dd>${escape(f.types)}</dd>
      <dt>Recherche</dt><dd>${escape(f.search)}</dd>
      <dt>Periode</dt><dd>${escape(f.period)}</dd>
      <dt>Tri</dt><dd>${escape(f.sort)}</dd>
      <dt>Groupes</dt><dd>${escape(f.groups)}</dd>
    </dl>
  </header>

  <div class="toolbar">
    <input type="search" id="search" placeholder="Rechercher dans la timeline…" aria-label="Rechercher">
    <select id="type" aria-label="Type d'evenement">
      <option value="all">Tous les types</option>
      <option value="journal">Journal seulement</option>
      <option value="meldung">Meldung seulement</option>
    </select>
    <button id="expand" type="button">Tout deplier</button>
    <button id="collapse" type="button">Tout replier</button>
    <button id="print" type="button">Imprimer</button>
    <span class="count" id="count"></span>
  </div>

  <main id="timeline"></main>

  <footer>
    Fichier autonome : donnees et lecteur sont contenus dans ce seul document.
    Aucune connexion reseau n'est necessaire pour le consulter.
  </footer>

</div>

<script type="application/json" id="timeline-data">${embedJson(snapshot)}</script>
<script>${RUNTIME}</script>
</body>
</html>`;
}

export function exportStandaloneHtml(snapshot: Snapshot): void {
  const blob = new Blob([renderStandaloneHtml(snapshot)], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = exportFileName('html');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

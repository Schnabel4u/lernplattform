/* Gesamtsuche über Skripte, Karten, Fälle, Notizen und Markierungen + Stichwortverzeichnis je Rechtsgebiet. */
(function (LP) {
  const A = LP.app, S = A.S, esc = LP.esc;
  const $ = s => document.querySelector(s);
  // Umlaute vereinheitlichen, damit „Gueterrecht“ und „Güterrecht“ gleich gefunden werden
  const norm = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/\s+/g, ' ');
  const plain = s => String(s || '').replace(/[*_`#>|]/g, '').replace(/\s+/g, ' ');
  const stripNum = t => t.replace(/^[\dIVX]+(\.[\dIVX]+)*\.?\s+/, '').replace(/^[A-Za-z]\)\s+/, '').trim();

  let idx = null, idxFor = null;
  function index() {
    const c = A.cache();
    if (idx && idxFor === c) return idx;
    const items = [];
    const pathOf = t => { const out = []; let x = t; while (x) { out.unshift(x.title); x = x.parent ? LP.db.get(x.parent) : null; } return out; };
    for (const t of c.topics) items.push({ type: 'skript', rec: t, title: t.title, body: plain(t.text), path: pathOf(t) });
    for (const k of c.cards) items.push({ type: 'karte', rec: k, title: k.front, body: plain(k.back), path: [(LP.db.get(k.source) || {}).name].concat(k.path) });
    for (const f of c.cases) items.push({ type: 'fall', rec: f, title: f.title, body: plain(f.sv + ' ' + f.loesung), path: [(LP.db.get(f.source) || {}).name] });
    items.forEach(i => { i.nt = norm(i.title); i.nb = norm(i.body); });
    idx = items; idxFor = c;
    return idx;
  }
  function liveItems() { // Notizen und Markierungen ändern sich oft, daher nicht zwischengespeichert
    const out = [];
    for (const n of LP.db.all('note')) out.push({ type: 'notiz', rec: n, title: n.text.split('\n')[0], body: n.text, path: ['Notiz'] });
    for (const m of LP.db.all('mark')) out.push({ type: 'markierung', rec: m, title: m.text, body: m.note || '', path: ['Markierung', ((LP.db.get(m.topic) || {}).title || '')] });
    out.forEach(i => { i.nt = norm(i.title); i.nb = norm(i.body); });
    return out;
  }

  function snippet(body, terms) {
    const nb = norm(body);
    let pos = -1;
    for (const t of terms) { pos = nb.indexOf(t); if (pos >= 0) break; }
    if (pos < 0) return esc(body.slice(0, 160)) + (body.length > 160 ? ' …' : '');
    // norm() verlängert Umlaute; Position grob zurückrechnen reicht für den Ausschnitt
    const approx = Math.max(0, pos - (nb.slice(0, pos).length - body.slice(0, pos).length));
    const a = Math.max(0, approx - 90), b = Math.min(body.length, approx + 150);
    let s = esc((a > 0 ? '… ' : '') + body.slice(a, b) + (b < body.length ? ' …' : ''));
    for (const t of terms) { if (t.length < 2) continue; const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ae/g, '(?:ae|ä)').replace(/oe/g, '(?:oe|ö)').replace(/ue/g, '(?:ue|ü)').replace(/ss/g, '(?:ss|ß)') + ')', 'gi'); s = s.replace(re, '<b>$1</b>'); }
    return s;
  }

  function search(q, filter) {
    const terms = norm(q).trim().split(' ').filter(Boolean);
    if (!terms.length) return [];
    const pool = index().concat(liveItems()).filter(i => A.inFach(i.rec) || !i.rec.fach);
    const res = [];
    for (const i of pool) {
      if (filter !== 'alle' && i.type !== filter && !(filter === 'eigenes' && (i.type === 'notiz' || i.type === 'markierung'))) continue;
      let score = 0, ok = true;
      for (const t of terms) {
        const inT = i.nt.includes(t), inB = i.nb.includes(t);
        if (!inT && !inB) { ok = false; break; }
        score += (inT ? 20 : 0) + (inB ? Math.min(10, i.nb.split(t).length - 1) : 0);
      }
      if (ok) {
        // Überschrift, die genau dem Suchbegriff entspricht (z. B. „0.11 Vorfrage“), und höhere Gliederungsebenen zuerst
        if (i.type === 'skript') score += 2 + (norm(stripNum(i.title)) === terms.join(' ') ? 40 : 0) + Math.max(0, 5 - (i.rec.level || 0));
        res.push({ i, score });
      }
    }
    return res.sort((a, b) => b.score - a.score);
  }

  const TYPE = { skript: 'Skript', karte: 'Karte', fall: 'Fall', notiz: 'Notiz', markierung: 'Markierung' };
  function link(i) {
    const r = i.rec;
    if (i.type === 'skript') { const ch = A.cache().chapterOf.get(r.id); return { href: '#/thema/' + (ch || r.id), jump: r.id }; }
    if (i.type === 'karte') return { href: '#/deck/' + r.source };
    if (i.type === 'fall') return { href: '#/fall/' + r.id };
    if (i.type === 'markierung') { const ch = A.cache().chapterOf.get(r.topic); return { href: '#/thema/' + (ch || r.topic), jump: r.topic }; }
    return { href: r.topic ? '#/thema/' + r.topic : '#/inbox' };
  }

  function resultsHtml() {
    const q = S.q || '', filter = S.qf || 'alle';
    if (norm(q).trim().length < 2) return '<p class="muted">Mindestens zwei Buchstaben eingeben. Mehrere Wörter: alle müssen vorkommen (z. B. „Vorfrage Ehe“).</p>';
    const res = search(q, filter);
    if (!res.length) return '<p class="muted">Nichts gefunden.</p>';
    const terms = norm(q).trim().split(' ');
    const shown = res.slice(0, S.qmore ? 300 : 60);
    let h = `<p class="muted small">${res.length} Treffer${res.length > shown.length ? `, die besten ${shown.length}` : ''}</p>`;
    for (const { i } of shown) {
      const l = link(i);
      h += `<a class="hit" href="${l.href}" data-act="hit" data-jump="${l.jump || ''}"><span class="tag">${TYPE[i.type]}</span> <span class="hit-path">${esc(i.path.filter(Boolean).slice(0, -1).join(' › '))}</span>
        <div class="hit-title">${snippet(i.title, terms)}</div><div class="hit-body">${i.body ? snippet(i.body, terms) : ''}</div></a>`;
    }
    if (res.length > shown.length) h += `<button class="btn" data-act="qmore">Mehr Treffer zeigen</button>`;
    return h;
  }

  A.views.suche = () => {
    const f = S.qf || 'alle';
    const F = { alle: 'Alles', skript: 'Skripte', karte: 'Karten', fall: 'Fälle', eigenes: 'Notizen & Markierungen' };
    return `<div class="tabs top"><a class="on" href="#/suche">Suche</a><a href="#/stichwort">Stichwortverzeichnis</a></div>
      <h1>Suche</h1>
      <input id="q" class="search" type="search" placeholder="Begriff, Norm oder Thema, z. B. „Art. 13“, „Vorfrage“, „Rom I“ …" value="${esc(S.q || '')}" autocomplete="off">
      <div class="tabs">${Object.keys(F).map(k => `<button class="${f === k ? 'on' : ''}" data-act="qf" data-f="${k}">${F[k]}</button>`).join('')}</div>
      <div id="qres">${resultsHtml()}</div>`;
  };

  // Stichwortverzeichnis: Überschriften und fett gedruckte Begriffe aus den Skripten, alphabetisch je Rechtsgebiet
  let kwCache = null, kwFor = null;
  function keywords(gebiet) {
    const c = A.cache();
    if (kwFor !== c) { kwCache = {}; kwFor = c; }
    if (kwCache[gebiet]) return kwCache[gebiet];
    const map = new Map();
    const add = (word, t) => {
      const w = word.replace(/[:,;.]+$/, '').trim();
      if (w.length < 3 || w.length > 70 || /^[\d§(]/.test(w) && !/^§/.test(w)) return;
      const key = norm(w);
      if (!map.has(key)) map.set(key, { word: w, topics: new Map() });
      map.get(key).topics.set(t.id, t);
    };
    for (const t of c.topics) {
      if (t.gebiet !== gebiet || t.parent === null) continue;
      add(stripNum(t.title), t);
      const re = /\*\*([^*]{3,70})\*\*/g; let m;
      while ((m = re.exec(t.text))) { const w = m[1].trim(); if (w.split(/\s+/).length <= 6 && /^[A-ZÄÖÜ§]/.test(w) && !/^(Beachte|Beispiel|Def|Merke|Achtung|Hinweis|Ergebnis|Lösung)/i.test(w)) add(w, t); }
    }
    const list = [...map.values()].sort((a, b) => a.word.localeCompare(b.word, 'de', { sensitivity: 'base' }));
    kwCache[gebiet] = list;
    return list;
  }

  A.views.stichwort = () => {
    const gebiete = A.faecher().flatMap(f => f.gebiete.map(g => ({ f, g })));
    const sel = S.kwGebiet && gebiete.some(x => x.g.id === S.kwGebiet) ? S.kwGebiet : (gebiete.find(x => A.cache().topics.some(t => t.gebiet === x.g.id)) || gebiete[0] || { g: {} }).g.id;
    const list = sel ? keywords(sel) : [];
    const filt = norm(S.kwFilter || '');
    const shown = filt ? list.filter(k => norm(k.word).includes(filt)) : list;
    const letters = [...new Set(shown.map(k => norm(k.word)[0].toUpperCase()))].filter(l => /[A-Z§]/.test(l));
    let h = `<div class="tabs top"><a href="#/suche">Suche</a><a class="on" href="#/stichwort">Stichwortverzeichnis</a></div>
      <h1>Stichwortverzeichnis</h1>
      <p class="muted">Alle Überschriften und fett gedruckten Begriffe aus deinen Skripten, alphabetisch. Ein Klick führt direkt zur Stelle; mehrere Fundstellen stehen nebeneinander.</p>
      <div class="filters"><select data-change="kwgebiet">${gebiete.map(x => `<option value="${x.g.id}" ${x.g.id === sel ? 'selected' : ''}>${esc(x.f.name)} – ${esc(x.g.name)}</option>`).join('')}</select>
      <input id="kwfilter" type="search" placeholder="Eingrenzen …" value="${esc(S.kwFilter || '')}"></div>
      <p class="letters">${letters.map(l => `<a href="#" data-act="kwletter" data-l="${l}">${l}</a>`).join(' ')}</p>
      <p class="muted small">${shown.length} Stichwörter</p><div class="kw">`;
    let cur = '';
    for (const k of shown) {
      const l = norm(k.word)[0].toUpperCase();
      if (l !== cur && /[A-Z§]/.test(l)) { h += `<h3 id="kw-${l}">${l}</h3>`; cur = l; }
      const tops = [...k.topics.values()];
      h += `<div class="kw-row"><span>${esc(k.word)}</span> ${tops.slice(0, 6).map((t, n) => { const ch = A.cache().chapterOf.get(t.id) || t.id; return `<a href="#/thema/${ch}" data-act="hit" data-jump="${t.id}" title="${esc(t.title)}">${n === 0 && tops.length === 1 ? esc(shortSrc(t)) : (n + 1) + ' ' + esc(shortSrc(t))}</a>`; }).join(' ')}</div>`;
    }
    return h + '</div>';
  };
  function shortSrc(t) { const s = LP.db.get(t.source); return s ? s.name.replace(/^Skript\s*/, 'Skr. ').replace(/^Kurzskript\s*/, 'KS ') : ''; }

  // Aktionen
  A.A.qf = el => { S.qf = el.dataset.f; S.qmore = false; A.rerender(); };
  A.A.qmore = () => { S.qmore = true; $('#qres').innerHTML = resultsHtml(); };
  A.A.hit = el => { if (el.dataset.jump) { S.jumpTo = el.dataset.jump; S.searchHl = S.q || null; } };
  A.A.kwletter = (el, ev) => { ev.preventDefault(); const t = document.getElementById('kw-' + el.dataset.l); if (t) t.scrollIntoView(); };
  A.CH.kwgebiet = el => { S.kwGebiet = el.value; A.rerender(); };

  let timer = null;
  document.addEventListener('input', ev => {
    if (ev.target.id === 'q') { S.q = ev.target.value; S.qmore = false; clearTimeout(timer); timer = setTimeout(() => { const r = $('#qres'); if (r) r.innerHTML = resultsHtml(); }, 220); }
    if (ev.target.id === 'kwfilter') { S.kwFilter = ev.target.value; clearTimeout(timer); timer = setTimeout(() => { const pos = ev.target.selectionStart; A.rerender(); const i = $('#kwfilter'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }, 300); }
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { ev.preventDefault(); location.hash = '#/suche'; }
  });

  // Nach dem Sprung ins Skript: Suchbegriff im Zielabschnitt hervorheben
  A.after.push((name) => {
    if (name === 'suche') { const i = $('#q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    if (name !== 'thema' || !S.searchHl) return;
    const terms = S.searchHl.trim().split(/\s+/).filter(t => t.length >= 2); S.searchHl = null;
    document.querySelectorAll('article.skript section').forEach(sec => {
      const walker = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT); const nodes = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
      for (const n of nodes) {
        const low = n.data.toLowerCase(); let hit = -1, len = 0;
        for (const t of terms) { const p = low.indexOf(t.toLowerCase()); if (p >= 0) { hit = p; len = t.length; break; } }
        if (hit < 0) continue;
        const part = hit > 0 ? n.splitText(hit) : n; part.splitText(len);
        const mk = document.createElement('mark'); mk.className = 'hl-search'; part.parentNode.replaceChild(mk, part); mk.appendChild(part);
      }
    });
  });
})(window.LP);

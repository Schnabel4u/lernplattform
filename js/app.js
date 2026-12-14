/* Oberfläche: Heute, Themenbaum, Skript, Mindmap, Fälle, Karten, Inbox, Statistik, Daten. */
(function (LP) {
  const $ = s => document.querySelector(s);
  const esc = LP.esc, md = LP.md, srs = LP.srs;
  const app = $('#app');
  LP.ui = { fach: localStorage.getItem('lp.fach') || 'alle' };
  const S = {}; // flüchtiger Zustand der Ansichten

  // ---------- Grundfunktionen
  function settings() { return Object.assign({ newPerDay: 20, examDate: '2027-03-03' }, LP.db.get('settings') || {}); }
  function saveSettings(patch) { LP.db.put(Object.assign({}, settings(), patch, { id: 'settings', kind: 'settings' })); }
  const inFach = r => LP.ui.fach === 'alle' || r.fach === LP.ui.fach;
  const faecher = () => LP.FAECHER.filter(f => LP.ui.fach === 'alle' || f.id === LP.ui.fach);
  const st = (type, id) => LP.db.get('st:' + type + ':' + id);
  function setSt(type, id, patch) {
    const old = st(type, id) || { id: 'st:' + type + ':' + id, kind: 'state', type, item: id };
    return LP.db.put(Object.assign({}, old, patch));
  }
  function log(type, item, grade, extra) {
    const rec = LP.db.get(item) || {};
    LP.db.put(Object.assign({ id: 'L:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: 'log', t: Date.now(), type, item, grade,
      fach: rec.fach, gebiet: rec.gebiet }, extra || {}));
  }
  const now = () => Date.now();
  const fmtDate = t => new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const gName = id => (LP.gebiet(id) || { name: '–' }).name;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3200); }
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  function bar(a, b, cls) { return `<div class="bar ${cls || ''}" title="${a} von ${b}"><span style="width:${pct(a, b)}%"></span></div>`; }

  let C = null;
  function invalidate() { C = null; }
  LP.db.onChange(r => { if (['topic', 'source', 'card', 'case'].includes(r.kind)) C = null; });
  function cache() {
    if (C) return C;
    const fIdx = id => LP.FAECHER.findIndex(f => f.id === id);
    const gIdx = id => { const f = LP.fach(LP.gebietFach(id)); return f ? f.gebiete.findIndex(g => g.id === id) : 99; };
    const srcs = LP.db.all('source').sort((a, b) => fIdx(a.fach) - fIdx(b.fach) || gIdx(a.gebiet) - gIdx(b.gebiet) || a.key.localeCompare(b.key));
    const rank = new Map(srcs.map((s, i) => [s.id, i]));
    const topics = LP.db.all('topic').sort((a, b) => (rank.get(a.source) || 0) - (rank.get(b.source) || 0) || a.order - b.order);
    const kids = new Map();
    topics.forEach(t => { if (!kids.has(t.parent)) kids.set(t.parent, []); kids.get(t.parent).push(t); });
    const chapters = topics.filter(t => t.chapter);
    const chapterOf = new Map();
    chapters.forEach(ch => { (function w(t) { chapterOf.set(t.id, ch.id); (kids.get(t.id) || []).forEach(w); })(ch); });
    const cards = LP.db.all('card').sort((a, b) => (rank.get(a.source) || 0) - (rank.get(b.source) || 0) || a.order - b.order);
    const cases = LP.db.all('case').sort((a, b) => (rank.get(a.source) || 0) - (rank.get(b.source) || 0) || a.order - b.order);
    C = { srcs, rank, topics, kids, chapters, chapterOf, cards, cases };
    return C;
  }

  // ---------- Lernlogik
  const isRead = chId => !!(st('read', chId) || {}).readAt;
  const mmState = key => st('mm', key);
  // Eigene Mindmaps: Datensatz kind 'mmlink' (id 'mm:<key>') mit mapId (Werkstatt), title, chapters (Kapitel-IDs)
  // und gebiete (ganze Gebiete, auch künftige Kapitel). Ältere Schlüssel 'G:<gebiet>' gelten für das ganze Gebiet.
  const mmLink = key => LP.db.get('mm:' + key);
  const allLinks = () => LP.db.all('mmlink').filter(l => inFach(l));
  const WERK = LP.MINDMAP_WERKSTATT;
  const mmOpenUrl = mapId => WERK + '#m-' + mapId;
  const hex = str => [...new TextEncoder().encode(str)].map(b => b.toString(16).padStart(2, '0')).join('');
  const mmNewUrl = l => WERK + '#n-' + l.mapId + '-' + hex('Schwerpunkt ' + ((LP.fach(l.fach) || {}).name || '') + '\n' + l.title);
  const linkGebiete = l => (l.gebiete || []).concat(String(l.key).startsWith('G:') ? [l.key.slice(2)] : []);
  function linkChapters(l) { const gs = linkGebiete(l); return [...new Set((l.chapters || []).concat(cache().chapters.filter(ch => gs.includes(ch.gebiet)).map(ch => ch.id)))]; }
  const mmsOf = chId => LP.db.all('mmlink').filter(l => linkChapters(l).includes(chId));
  const gradeF = s => !s || !s.lastGrade ? 0 : s.lastGrade >= 3 ? 1 : s.lastGrade === 2 ? 0.5 : 0;
  function cardDue(c, end) { const s = st('card', c.id); return s && s.reps !== undefined && s.last && !s.suspended && s.due <= end; }
  // Importierte Decks „ruhen“: ihre Karten werden erst fällig, wenn du sie aktivierst (z. B. nach einer schwachen Mindmap oder einem Fall).
  // Eigene Karten aus der Kartenschmiede sind sofort aktiv.
  const isOwnSrc = s => s && String(s.id).startsWith('S:eigene');
  const srcDormant = s => s && s.art === 'karten' && !isOwnSrc(s) && s.dormant !== false;
  function cardDormant(c) { const s = st('card', c.id); return srcDormant(LP.db.get(c.source)) && !(s && (s.activated || s.last)); }
  function cardNew(c) { const s = st('card', c.id); return (!s || (!s.last && !s.suspended)) && !cardDormant(c); }
  function newToday() { const a = srs.startOfDay(now()); return LP.db.all('log').filter(l => l.type === 'card' && l.neu && l.t >= a).length; }
  function cardPool(scope) { return cache().cards.filter(c => (scope && scope !== 'alle') ? c.source === scope : inFach(c)); }
  function dueCards(scope) { const e = srs.endOfDay(now()); return cardPool(scope).filter(c => cardDue(c, e)).sort((a, b) => st('card', a.id).due - st('card', b.id).due); }
  function newCards(scope) { const left = Math.max(0, settings().newPerDay - newToday()); return cardPool(scope).filter(cardNew).slice(0, left); }
  function mmDue() { const e = srs.endOfDay(now()); return allLinks().filter(l => { const s = mmState(l.key); return s && s.due <= e; }); }
  const readGebiete = () => new Set(cache().chapters.filter(c => isRead(c.id)).map(c => c.gebiet));
  function caseList(gebiet, onlyRead) {
    const rg = onlyRead ? readGebiete() : null;
    return cache().cases.filter(c => inFach(c) && (!gebiet || gebiet === 'alle' || c.gebiet === gebiet) && (!rg || rg.has(c.gebiet)));
  }
  function pickCase(gebiet, onlyRead) {
    const list = caseList(gebiet, onlyRead);
    if (!list.length) return null;
    const t = srs.endOfDay(now());
    const due = list.filter(c => { const s = st('case', c.id); return s && s.due <= t; });
    const fresh = list.filter(c => !st('case', c.id));
    const pool = due.length ? due : fresh.length ? fresh : list;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ---------- Ansichten
  const views = {};

  views.heute = () => {
    const s = settings();
    const days = Math.ceil((new Date(s.examDate + 'T00:00:00') - srs.startOfDay(now())) / srs.DAY);
    if (!LP.db.count('source')) {
      // Neues Gerät (z. B. Uni-Rechner): Inhalte liegen in Dropbox, nicht in diesem Browser
      if (!LP.sync.connected()) return `
      <section class="hero"><h1>Willkommen</h1>
      <p>Dieser Browser kennt deine Karten und Skripte noch nicht. Sie liegen in deiner Dropbox und sind mit einem Klick da:</p>
      <div class="actions"><button class="btn primary big" data-act="sync-connect">Mit Dropbox verbinden und Daten laden</button></div>
      <p class="muted small">Falls Dropbox nach Mail und Passwort fragt: einmal anmelden, danach geht es von selbst weiter. An fremden Rechnern am Ende über <b>Daten ⇒ Trennen</b> abmelden.</p>
      <details><summary>Stattdessen Unterlagen vom PC einlesen</summary>
      <ol><li>Unten auf <b>Daten</b> tippen.</li><li>Den Ordner <b>Schwerpunkt-IPR</b> oder <b>Schwerpunkt-Arbeitsrecht</b> auswählen (oder einzelne .md-Dateien).</li>
      <li>Auf <b>Einlesen</b> tippen. Deine Originale bleiben unverändert.</li></ol>
      <a class="btn" href="#/daten">Zu „Daten“</a></details></section>`;
      const sc = LP.sync.cfg();
      return `<section class="hero"><h1>Daten werden geladen …</h1>
      <p>Karten, Skripte und Lernstand kommen gerade aus deiner Dropbox. Das dauert ein paar Sekunden.</p>
      ${sc.error ? `<p class="warn">Fehler: ${esc(sc.error)}</p>` : ''}
      <div class="actions"><button class="btn" data-act="sync">Erneut versuchen</button></div></section>`;
    }
    const due = dueCards().length, nw = newCards().length;
    const mms = mmDue();
    const nextRead = faecher().map(f => ({ f, ch: cache().chapters.find(c => c.fach === f.id && !isRead(c.id)) })).filter(x => x.ch);
    const openNotes = LP.db.all('note').filter(n => n.status === 'offen' && inFach(n)).length;
    const fall = pickCase('alle', true);
    return `
      <section class="countdown"><b>${days > 0 ? days : 0}</b> Tage bis zur ersten Schwerpunktklausur (${fmtDate(new Date(s.examDate + 'T00:00:00'))})</section>
      <div class="grid">
        <article class="tile"><h3>1 · Skript lesen</h3>
          ${nextRead.length ? nextRead.map(x => `<p><span class="tag">${esc(x.f.name)}</span> <a href="#/thema/${x.ch.id}">${esc(x.ch.title)}</a></p>`).join('') : '<p class="muted">Alles einmal gelesen.</p>'}
        </article>
        <article class="tile"><h3>2 · Mindmaps wiederholen</h3>
          ${mms.length ? '<ul class="plain">' + mms.slice(0, 6).map(l => `<li><a href="#/mindmap/${l.key}">${esc(l.title)}</a></li>`).join('') + '</ul>' + (mms.length > 6 ? `<p class="muted">… und ${mms.length - 6} weitere</p>` : '') : `<p class="muted">Heute keine fällig.${allLinks().length ? '' : ' Leg im Themenbaum mit „+ Mindmap“ deine erste eigene Mindmap an, an einem Kapitel oder am ganzen Gebiet.'}</p>`}
        </article>
        <article class="tile"><h3>3 · Fall lösen</h3>
          ${fall ? `<p>Ein Fall aus den Gebieten, die du schon gelesen hast.</p><a class="btn" href="#/fall/${fall.id}">Fall ziehen</a>` : '<p class="muted">Fälle erscheinen hier, sobald du ein Kapitel gelesen und eine Fallsammlung eingelesen hast.</p><a href="#/faelle">Alle Fälle</a>'}
        </article>
        <article class="tile"><h3>4 · Karten</h3>
          <p><b>${due}</b> fällig, <b>${nw}</b> neu</p>
          ${due + nw ? '<a class="btn primary" href="#/lernen/alle">Jetzt lernen</a>' : '<p class="muted">Für heute erledigt.</p>'}
        </article>
        <article class="tile"><h3>Inbox</h3>
          <p>${openNotes ? `<b>${openNotes}</b> Notiz${openNotes > 1 ? 'en' : ''} noch nicht zugeordnet` : 'Leer'}</p><a href="#/inbox">Zur Inbox</a>
        </article>
      </div>`;
  };

  function gebietSummary(g) {
    const c = cache();
    const chs = c.chapters.filter(x => x.gebiet === g.id);
    const read = chs.filter(x => isRead(x.id)).length;
    const chIdSet = new Set(chs.map(x => x.id));
    const links = LP.db.all('mmlink').filter(l => linkChapters(l).some(id => chIdSet.has(id))), mm = links.filter(l => (mmState(l.key) || {}).reps > 0).length;
    const cases = c.cases.filter(x => x.gebiet === g.id), cs = cases.filter(x => st('case', x.id)).length;
    const cards = c.cards.filter(x => x.gebiet === g.id && !cardDormant(x)), cl = cards.filter(x => (st('card', x.id) || {}).last).length;
    const cover = new Map(); links.forEach(l => { const f = gradeF(mmState(l.key)); linkChapters(l).forEach(id => cover.set(id, Math.max(cover.get(id) || 0, f))); });
    let mmKnown = 0; chs.forEach(ch => { mmKnown += cover.get(ch.id) || 0; });
    const mmTotal = chs.length;
    const grades = [0, 0, 0, 0]; cases.forEach(x => { const s = st('case', x.id); if (s && s.lastGrade) grades[s.lastGrade]++; });
    return { chs: chs.length, read, mm, nLinks: links.length, cases: cases.length, cs, cards: cards.length, cl, mmPct: pct(mmKnown, mmTotal), caseGrades: grades };
  }
  function chain(s) {
    return `<div class="chain">
      <span title="Skript gelesen">Skript ${s.read}/${s.chs}</span>
      <span title="Anteil der Kapitel, die in deinen Mindmaps sitzen (Gut/Sicher voll, Lückenhaft halb)">Mindmap ${s.mmPct} %</span>
      <span title="Fälle bearbeitet">Fälle ${s.cs}/${s.cases}</span>
      <span title="Karten gelernt">Karten ${s.cl}/${s.cards}</span></div>`;
  }

  views.themen = () => {
    const c = cache();
    if (!c.srcs.length) return views.heute();
    let h = '<h1>Themenbaum</h1><p class="muted">Lernkette je Kapitel: ① Skript lesen ⇒ ② Mindmap ⇒ ③ Fälle ⇒ ④ Karten als Ergänzung.</p>';
    for (const f of faecher()) {
      h += `<h2>${esc(f.name)}</h2>`;
      for (const g of f.gebiete) {
        const sk = c.srcs.filter(s => s.gebiet === g.id && s.art === 'skript');
        const decks = c.srcs.filter(s => s.gebiet === g.id && s.art === 'karten');
        const nCases = c.cases.filter(x => x.gebiet === g.id).length;
        const sum = gebietSummary(g);
        const openKey = 'lp.open.' + g.id;
        // Jede Mindmap nur einmal zeigen: am Gebiet, wenn sie das ganze Gebiet abdeckt, am Skript, wenn sie das
        // ganze Skript abdeckt, sonst beim ersten Kapitel einer Folge; die weiteren Kapitel bekommen nur einen Strich.
        const gChs = c.chapters.filter(x => x.gebiet === g.id);
        const covers = (l, chs) => { const set = new Set(linkChapters(l)); return chs.length && chs.every(x => set.has(x.id)); };
        const gFull = allLinks().filter(l => linkGebiete(l).includes(g.id) || covers(l, gChs));
        const shown = new Set(gFull.map(l => l.key));
        h += `<details class="gebiet" data-key="${openKey}" ${localStorage.getItem(openKey) === '0' ? '' : 'open'}><summary><span>${esc(g.name)}</span>${chain(sum)}</summary>
          <p class="gebietmm"><span class="small muted">Mindmaps:</span> ${gFull.map(l => mmChip(l) + ' <span class="small muted">gilt für das ganze Gebiet</span>').join(' ')} ${mmPlus(f.id, 'G:' + g.id, '+ Neue Mindmap')}</p>`;
        if (!sk.length) h += '<p class="muted">Noch kein Skript eingelesen.</p>';
        for (const s of sk) {
          const root = c.topics.find(t => t.source === s.id && t.parent === null);
          const chs = c.chapters.filter(t => t.source === s.id);
          const sFull = allLinks().filter(l => !shown.has(l.key) && covers(l, chs));
          sFull.forEach(l => shown.add(l.key));
          h += `<h4 class="skripthead"><a href="#/thema/${root ? root.id : ''}">${esc(s.name)}</a>${sFull.map(l => ' ' + mmChip(l) + ' <span class="small muted">gilt für alle Kapitel</span>').join('')}</h4>
            <ul class="chapters${sFull.length ? ' mmgroup' : ''}">`;
          let prev = new Set();
          for (const ch of chs) {
            const r = isRead(ch.id), ms = mmsOf(ch.id), m = ms.length ? ms.map(x => mmState(x.key) || {}).sort((a, b) => (a.due || 0) - (b.due || 0))[0] : null;
            const mmDueNow = m && m.due <= srs.endOfDay(now());
            const own = ms.filter(l => !shown.has(l.key)), fresh = own.filter(l => !prev.has(l.key)), cont = own.filter(l => prev.has(l.key));
            prev = new Set(own.map(l => l.key));
            const mmCell = !ms.length ? mmPlus(f.id, ch.id, '+')
              : fresh.map(mmChip).join(' ') + cont.map(l => `<a class="mmcont" href="#/mindmap/${l.key}" title="Gleiche Mindmap wie oben: ${esc(l.title)}">┃</a>`).join('');
            h += `<li><span class="dots"><i class="${r ? 'on' : ''}" title="gelesen"></i><i class="${m && m.reps ? 'on' : ''} ${mmDueNow ? 'due' : ''}" title="Mindmap wiederholt"></i></span>
              <a href="#/thema/${ch.id}">${esc(ch.title)}</a>
              ${mmCell}</li>`;
          }
          h += '</ul>';
        }
        if (decks.length || nCases) h += `<p class="side">${decks.length ? `Karten: ${decks.map(d => `<a href="#/deck/${d.id}">${esc(d.name)}</a>`).join(', ')}` : ''}${decks.length && nCases ? ' · ' : ''}${nCases ? `<a href="#/faelle" data-act="setcasegebiet" data-g="${g.id}">${nCases} Fälle</a>` : ''}</p>`;
        h += '</details>';
      }
    }
    return h;
  };

  function crumbs(t) {
    const c = cache(); const chain = []; let x = t;
    while (x) { chain.unshift(x); x = x.parent ? LP.db.get(x.parent) : null; }
    const f = LP.fach(t.fach);
    return `<nav class="crumbs"><a href="#/themen">${esc(f ? f.name : '')}</a> › ${esc(gName(t.gebiet))} › ` +
      chain.slice(0, -1).map(n => `<a href="#/thema/${n.id}">${esc(n.title)}</a>`).join(' › ') + '</nav>';
  }

  views.thema = (id) => {
    const t = LP.db.get(id);
    if (!t) return '<p>Thema nicht gefunden.</p>';
    const c = cache();
    const chId = c.chapterOf.get(id);
    const ch = chId && LP.db.get(chId);
    const kids = c.kids.get(id) || [];
    const ids = [];
    let body = '';
    (function w(n, d) {
      ids.push(n.id);
      body += `<section data-tid="${n.id}">`;
      if (d > 0) body += `<h${Math.min(6, d + 1)} id="h-${n.id}">${LP.mdInline(n.title)}</h${Math.min(6, d + 1)}>`;
      body += md(n.text) + '</section>';
      (c.kids.get(n.id) || []).forEach(k => w(k, d + 1));
    })(t, 0);
    const idSet = new Set(ids);
    const notes = LP.db.all('note').filter(n => n.topic && idSet.has(n.topic));
    const r = ch && isRead(ch.id);
    return `${crumbs(t)}<h1>${LP.mdInline(t.title)}</h1>
      <div class="actions">
        ${ch ? `<button class="btn ${r ? '' : 'primary'}" data-act="read" data-id="${ch.id}">${r ? '✓ Gelesen' : 'Als gelesen markieren'}</button>
        ${mmsOf(ch.id).map(l => `<a class="btn mmfull" href="#/mindmap/${l.key}">Mindmap: ${esc(short(l.title, 30))}</a>`).join('') || `<a class="btn" href="#/mmwahl/neu/${ch.fach}/${ch.id}">+ Mindmap</a>`}` : ''}
        <button class="btn" data-act="notiz-hier" data-id="${id}">Notiz hinzufügen</button>
      </div>
      ${ch && ch.id !== id ? `<p class="muted">Teil des Kapitels <a href="#/thema/${ch.id}">${esc(ch.title)}</a>.</p>` : ''}
      <div id="notizform"></div>
      ${notes.length ? `<aside class="notes"><h3>Deine Notizen</h3>${notes.map(n => `<div class="note">${md(n.text)}<small>${fmtDate(n.createdAt)}</small></div>`).join('')}</aside>` : ''}
      <div id="markmodes" class="markmodes"></div>
      <p class="muted small hint">Stift wählen und Text markieren: Gelb = wichtig (Standard), Rot = sehr wichtig, problematisch oder besonders merkenswert, Grün = Definition, Lila = Prüfungspunkt (steht auf der Mindmap-Seite zum Übertragen), Blau = Nachfrage. „🃏 Karte“ macht aus der Auswahl eine eigene Karteikarte. Mit „Auswählen“ markierst du erst und entscheidest danach. Antippen einer Markierung entfernt sie.</p>
      ${kids.length > 1 ? `<details class="toc"><summary>Inhalt (${kids.length})</summary><ul>${kids.map(k => `<li><a href="#" data-act="jump" data-id="${k.id}">${esc(k.title)}</a></li>`).join('')}</ul></details>` : ''}
      <article class="skript">${body || '<p class="muted">Kein Text unter dieser Überschrift.</p>'}</article>`;
  };

  // ---------- Mindmaps (nur eigene aus der Mindmap-Werkstatt)
  const short = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  const mmChip = l => `<a class="mmbtn on" href="#/mindmap/${l.key}" title="Deine Mindmap: ${esc(l.title)}">◉ ${esc(short(l.title, 28))}</a>`;
  const mmPlus = (fach, pre, label) => `<a class="mmbtn" href="#/mmwahl/neu/${fach}/${pre}" title="Neue Mindmap anlegen">${label || '+ Mindmap'}</a>`;

  // Auswahl, für welche Kapitel eine Mindmap gilt (neu oder ändern)
  views.mmwahl = arg => {
    const [mode, a1, a2] = arg.split('/');
    const l = mode === 'edit' ? mmLink(a1) : null;
    const fach = l ? l.fach : a1, f = LP.fach(fach); if (!f) return '<p>Fach nicht gefunden.</p>';
    const c = cache();
    let pre = new Set(), preG = new Set(), title = '';
    if (l) { (l.chapters || []).forEach(x => pre.add(x)); linkGebiete(l).forEach(x => preG.add(x)); title = l.title; }
    else if (a2 && a2.startsWith('G:')) { preG.add(a2.slice(2)); title = (LP.gebiet(a2.slice(2)) || {}).name || ''; }
    else if (a2) { const t = LP.db.get(a2); if (t) pre.add(a2); }
    const openG = new Set([...preG, ...[...pre].map(id => (LP.db.get(id) || {}).gebiet)]);
    let h = `<nav class="crumbs"><a href="#/themen">${esc(f.name)}</a> › Mindmap</nav><h1>${l ? 'Mindmap: Themen ändern' : 'Neue Mindmap'}</h1>
      <p class="muted">Leg selbst fest, welche Themen diese Mindmap abdeckt: ein ganzes Gebiet, ein ganzes Skript oder beliebige einzelne Kapitel, auch aus verschiedenen Skripten.</p>
      <div class="form"><label>Name der Mindmap <input type="text" id="mmtitle" value="${esc(title)}" placeholder="wie in der Werkstatt, z. B. Kündigungsschutzklage"></label></div>
      <div class="mmpick">`;
    for (const g of f.gebiete) {
      const sk = c.srcs.filter(s => s.gebiet === g.id && s.art === 'skript');
      h += `<details class="gebiet" ${openG.has(g.id) ? 'open' : ''}><summary><label class="chk"><input type="checkbox" data-change="mmsel" data-lvl="g" data-g="${g.id}" ${preG.has(g.id) ? 'checked' : ''}> <b>${esc(g.name)}</b> <span class="muted small">(ganzes Gebiet, auch später eingelesene Kapitel)</span></label></summary>`;
      for (const s of sk) {
        const chs = c.chapters.filter(t => t.source === s.id);
        h += `<div class="mmsk"><label class="chk"><input type="checkbox" data-change="mmsel" data-lvl="s" data-s="${s.id}" data-g="${g.id}" ${chs.length && chs.every(x => pre.has(x.id) || preG.has(g.id)) ? 'checked' : ''}> <b>${esc(s.name)}</b> <span class="muted small">(ganzes Skript)</span></label><ul class="plain mmchs">`;
        for (const ch of chs) {
          const other = mmsOf(ch.id).filter(x => !l || x.key !== l.key);
          h += `<li><label class="chk"><input type="checkbox" name="mmch" value="${ch.id}" data-change="mmsel" data-lvl="c" data-s="${s.id}" data-g="${g.id}" ${pre.has(ch.id) || preG.has(g.id) ? 'checked' : ''}> ${esc(ch.title)}</label>${other.length ? ` <span class="small muted">schon in: ${other.map(x => esc(short(x.title, 24))).join(', ')}</span>` : ''}</li>`;
        }
        h += '</ul></div>';
      }
      h += '</details>';
    }
    h += `</div>${l ? '' : `<details class="box"><summary>Schon in der Werkstatt angelegt? Adresse einfügen statt neu anlegen</summary>
        <p class="small">In der Werkstatt die Mindmap öffnen und die Adresse aus der Adresszeile kopieren (endet auf <code>#m-…</code>).</p>
        <input type="url" id="mmlinkurl" placeholder="https://claude.ai/artifact/…#m-…"></details>`}
      <div class="actions"><button class="btn primary" data-act="mm-save" data-fach="${fach}" ${l ? `data-key="${l.key}"` : ''}>${l ? 'Speichern' : 'Anlegen und in der Werkstatt öffnen ↗'}</button>
      <a class="btn ghost" href="${l ? '#/mindmap/' + l.key : '#/themen'}">Abbrechen</a></div>`;
    return h;
  };

  views.mindmap = key => {
    const l = mmLink(key);
    if (!l) return '<h1>Mindmap</h1><p>Diese Mindmap gibt es nicht (mehr). <a href="#/themen">Zum Themenbaum</a></p>';
    const c = cache(), s = mmState(key) || {};
    const chIds = linkChapters(l), chSet = new Set(chIds), gs = linkGebiete(l);
    const f = LP.fach(l.fach) || { gebiete: [] };
    let scope = '';
    for (const g of f.gebiete) {
      if (gs.includes(g.id)) { scope += `<li><b>${esc(g.name)}</b> (ganzes Gebiet)</li>`; continue; }
      const chs = c.chapters.filter(ch => ch.gebiet === g.id && chSet.has(ch.id));
      if (chs.length) scope += `<li><b>${esc(g.name)}</b>: ${chs.map(ch => `<a href="#/thema/${ch.id}">${esc(ch.title)}</a>`).join(' · ')}</li>`;
    }
    const marks = LP.db.all('mark').filter(m => m.type === 'mindmap' && !m.done && chSet.has(c.chapterOf.get(m.topic)));
    const markList = marks.length ? `<section class="box"><h2>◆ Für die Mindmap markiert (${marks.length})</h2><p class="muted small">Diese Stellen hast du im Skript markiert. Übertrag sie in deine Mindmap und hak sie hier ab.</p>
      <ul class="plain marks">${marks.map(m => `<li><button class="btn small ghost" data-act="mm-markdone" data-id="${m.id}" title="Übertragen">✓</button> ${esc(short(m.text, 220))} <a class="small" href="#/thema/${m.topic}">Stelle</a></li>`).join('')}</ul></section>` : '';
    const preview = [1, 2, 3, 4].map(g => srs.label(srs.next(s, g, 'mm').interval));
    const due = s.due && s.due <= srs.endOfDay(now());
    return `<nav class="crumbs"><a href="#/themen">${esc(f.name || '')}</a> › Mindmap</nav><h1>Mindmap: ${esc(l.title)}</h1>
      <section class="box"><h2>Deckt ab</h2><ul class="plain">${scope || '<li class="muted">Noch keine Themen gewählt.</li>'}</ul>
      <a class="btn small" href="#/mmwahl/edit/${key}">Themen ändern</a></section>
      <p class="muted">${due ? '<b>Heute zur Wiederholung fällig.</b> ' : s.due ? `Nächste Wiederholung: ${fmtDate(s.due)}. ` : ''}Öffne deine Mindmap, frag sie dort ab („Abfragen“) und bewerte dich danach hier. Daraus plant die App die nächste Wiederholung.</p>
      <div class="actions"><a class="btn primary big" href="${mmNewUrl(l)}" target="_blank" rel="noopener">Mindmap öffnen ↗</a>
      <button class="btn" data-act="mm-copy" data-key="${key}">Skripttext für den KI-Check kopieren</button></div>
      <div class="rate"><p>Wie gut konntest du die Mindmap aus dem Kopf nachbauen?</p>
        <button class="g1" data-act="mm-rate" data-key="${key}" data-g="1">Kaum<small>${preview[0]}</small></button>
        <button class="g2" data-act="mm-rate" data-key="${key}" data-g="2">Lückenhaft<small>${preview[1]}</small></button>
        <button class="g3" data-act="mm-rate" data-key="${key}" data-g="3">Gut<small>${preview[2]}</small></button>
        <button class="g4" data-act="mm-rate" data-key="${key}" data-g="4">Sicher<small>${preview[3]}</small></button></div>
      ${markList}
      <details class="box"><summary>Andere Werkstatt-Mindmap verknüpfen</summary>
        <p class="small">Hast du die Mindmap in der Werkstatt selbst angelegt? Dann öffne sie dort, kopier die Adresse aus der Adresszeile (endet auf <code>#m-…</code>) und füg sie hier ein.</p>
        <div class="filters"><input type="url" id="mmrelink" placeholder="https://claude.ai/artifact/…#m-…"><button class="btn" data-act="mm-relink" data-key="${key}">Verknüpfen</button></div></details>
      <p class="muted small">Verknüpft mit der Werkstatt-Mindmap <code>${esc(l.mapId)}</code>. <a href="#" data-act="mm-unlink" data-key="${key}">Aus der App entfernen</a> (löscht nichts in der Werkstatt).</p>`;
  };

  // Fälle
  views.faelle = () => {
    const g = S.caseGebiet || 'alle', only = !!S.onlyRead;
    const list = caseList(g, only);
    const opts = faecher().map(f => `<optgroup label="${esc(f.name)}">${f.gebiete.map(x => `<option value="${x.id}" ${g === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('');
    const t = srs.endOfDay(now());
    const rows = list.map(c => {
      const s = st('case', c.id);
      const stat = !s ? '<span class="tag">neu</span>' : s.due <= t ? '<span class="tag due">fällig</span>' : `<span class="tag ok">${['', 'nicht gelöst', 'teilweise', 'gelöst'][s.lastGrade] || ''}</span>`;
      return `<tr><td><a href="#/fall/${c.id}">${esc(c.title)}</a></td><td class="muted">${esc(gName(c.gebiet))}</td><td>${stat}</td></tr>`;
    }).join('');
    return `<h1>Falltraining</h1>
      <p class="muted">Ziel wie in der Klausur: Den fremden Sachverhalt erst selbst dem richtigen Gebiet zuordnen, dann eine Skizze machen, dann die Lösung vergleichen.</p>
      <div class="filters"><select data-change="casegebiet"><option value="alle">Alle Gebiete</option>${opts}</select>
      <label><input type="checkbox" data-change="onlyread" ${only ? 'checked' : ''}> nur Gebiete, die ich schon gelesen habe</label>
      <button class="btn primary" data-act="randomcase">Zufälligen Fall ziehen</button></div>
      ${list.length ? `<div class="tbl"><table class="cases"><thead><tr><th>Fall</th><th>Gebiet</th><th>Stand</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Keine Fälle für diese Auswahl. Fallsammlungen liest du unter „Daten“ ein.</p>'}`;
  };

  views.fall = (id) => {
    const c = LP.db.get(id);
    if (!c) return '<p>Fall nicht gefunden.</p>';
    if (!S.fall || S.fall.id !== id) S.fall = { id, phase: 'sv', guess: null };
    const f = LP.fach(c.fach);
    let h = `<nav class="crumbs"><a href="#/faelle">Falltraining</a></nav><h1>${esc(c.title)}</h1><article class="skript">${md(c.sv)}</article>`;
    if (S.fall.phase === 'sv') {
      h += `<div class="box"><p><b>Welchem Gebiet ordnest du den Fall zu?</b></p><div class="choices">
        ${f.gebiete.map(g => `<button class="btn" data-act="case-guess" data-g="${g.id}">${esc(g.name)}</button>`).join('')}
        <button class="btn ghost" data-act="case-guess" data-g="">Weiß nicht</button></div></div>`;
      return h;
    }
    const alle = c.gebieteAlle || [c.gebiet];
    const right = alle.includes(S.fall.guess);
    h += `<div class="box ${S.fall.guess ? (right ? 'good' : 'bad') : ''}">${S.fall.guess ? (right ? '✓ Richtig zugeordnet: ' : '✗ Laut deiner Sammlung gehört der Fall zu: ') : 'Der Fall gehört zu: '}<b>${alle.map(g => esc(gName(g))).join(' + ')}</b></div>`;
    if (S.fall.phase === 'zugeordnet') {
      h += `<p>Jetzt eine kurze Lösungsskizze machen (Aufbau, Problem, Ergebnis). Dann vergleichen.</p><button class="btn primary" data-act="case-solution">Lösung anzeigen</button>`;
      return h;
    }
    const src = LP.db.get(c.source);
    const m = c.meta || {};
    h += `<h2>Lösung</h2>
      <p class="muted">Aus: ${esc(src ? src.file : '')}${m.quelle ? ' · Quelle: ' + LP.mdInline(m.quelle) : ''}${m.verortung ? '<br>Verortung: ' + LP.mdInline(m.verortung) : ''}</p>
      <article class="skript">${c.loesung ? md(c.loesung) : '<p class="muted">In deinen Unterlagen gibt es zu diesem Fall keine Lösung.</p>'}</article>
      <div class="rate three"><p>Wie lief es?</p>
        <button class="g1" data-act="case-rate" data-g="1">Nicht gelöst</button>
        <button class="g2" data-act="case-rate" data-g="2">Teilweise</button>
        <button class="g3" data-act="case-rate" data-g="3">Gelöst</button></div>`;
    return h;
  };

  // Karten
  views.karten = () => {
    const c = cache();
    const decks = c.srcs.filter(s => s.art === 'karten' && inFach(s));
    const e = srs.endOfDay(now());
    const due = dueCards().length, nw = newCards().length;
    let h = `<h1>Karteikarten</h1><p class="muted">Karten sind die gezielte Ergänzung. Deine eigenen Karten (Kartenschmiede: im Skript Text markieren ⇒ „Karte“) lernst du ganz normal. Eingelesene Decks <b>ruhen</b>: Ihre Karten kommen erst in den Stapel, wenn du sie aktivierst, etwa nach einer schwachen Mindmap oder einem Fall.</p>
      <div class="box"><b>${due}</b> fällig · <b>${nw}</b> neue heute (Grenze ${settings().newPerDay} pro Tag) ${due + nw ? '<a class="btn primary" href="#/lernen/alle">Lernen</a>' : ''}</div>`;
    if (!decks.length) return h + '<p class="muted">Noch keine Karten. Markiere im Skript eine Textstelle und wähle „🃏 Karte“.</p>';
    h += '<div class="tbl"><table><thead><tr><th>Deck</th><th>Gebiet</th><th>Karten</th><th>aktiv</th><th>neu</th><th>fällig</th><th></th></tr></thead><tbody>';
    for (const d of decks) {
      const cs = c.cards.filter(x => x.source === d.id);
      const n = cs.filter(cardNew).length, du = cs.filter(x => cardDue(x, e)).length, act = cs.filter(x => !cardDormant(x)).length;
      h += `<tr><td><a href="#/deck/${d.id}">${esc(d.name)}</a>${srcDormant(d) ? ' <span class="tag">ruht</span>' : ''}</td><td class="muted">${esc(gName(d.gebiet))}</td><td>${cs.length}</td><td>${act}</td><td>${n}</td><td>${du}</td>
        <td>${n + du ? `<a class="btn small" href="#/lernen/${d.id}">Lernen</a>` : ''}</td></tr>`;
    }
    return h + '</tbody></table></div>';
  };

  views.deck = (id) => {
    const d = LP.db.get(id);
    if (!d) return '<p>Deck nicht gefunden.</p>';
    const cs = cache().cards.filter(x => x.source === id);
    const dormant = srcDormant(d);
    let last = '', h = `<nav class="crumbs"><a href="#/karten">Karten</a></nav><h1>${esc(d.name)}</h1><p class="muted">${cs.length} Karten · ${esc(gName(d.gebiet))}</p>
      ${isOwnSrc(d) ? '' : `<div class="box">${dormant ? 'Dieses Deck <b>ruht</b>: Karten kommen nur in den Lernstapel, wenn du sie einzeln aktivierst (oder die App sie dir nach einer schwachen Mindmap bzw. einem Fall vorschlägt).' : 'Dieses Deck ist <b>komplett aktiv</b>: alle Karten kommen nach und nach als neue Karten.'}
        <button class="btn small" data-act="deck-dormant" data-id="${d.id}">${dormant ? 'Ganzes Deck aktivieren' : 'Deck wieder ruhen lassen'}</button></div>`}`;
    for (const c of cs) {
      const p = c.path.join(' › ');
      if (p !== last) { h += `<h3 class="path">${esc(p)}</h3>`; last = p; }
      const s = st('card', c.id);
      const dm = cardDormant(c);
      h += `<details class="card" id="card-${c.id}" ${S.openCard === c.id ? 'open' : ''}><summary>${LP.mdInline(c.front)} ${s && s.suspended ? '<span class="tag">ausgesetzt</span>' : s && s.last ? `<span class="tag ok">Kasten ${srs.box(s)}</span>` : dm ? '<span class="tag">ruht</span>' : '<span class="tag due">im Stapel</span>'}</summary>
        <div class="back">${md(c.back) || '<p class="muted">(leere Rückseite)</p>'}</div>
        <div class="actions"><button class="btn small" data-act="card-edit" data-id="${c.id}">Bearbeiten</button>
        ${dm ? `<button class="btn small" data-act="card-activate" data-id="${c.id}">In den Lernstapel</button>` : ''}
        <button class="btn small ghost" data-act="suspend" data-id="${c.id}">${s && s.suspended ? 'Wieder aufnehmen' : 'Aussetzen'}</button></div></details>`;
    }
    if (S.openCard) { const id = S.openCard; S.openCard = null; setTimeout(() => { const el = document.getElementById('card-' + id); if (el) el.scrollIntoView({ block: 'center' }); }, 60); }
    return h;
  };

  views.lernen = (scope) => {
    if (!S.learn || S.learn.scope !== scope || S.learn.stale) {
      const q = dueCards(scope).map(c => c.id).concat(newCards(scope).map(c => c.id));
      S.learn = { scope, queue: q, idx: 0, shown: false, done: 0, again: 0 };
    }
    const L = S.learn;
    if (L.idx >= L.queue.length) {
      S.learn.stale = true;
      return `<h1>Geschafft</h1><p>${L.done} Karten wiederholt${L.again ? `, ${L.again}× „Nochmal“` : ''}.</p><a class="btn" href="#/heute">Zu „Heute“</a> <a class="btn" href="#/karten">Karten</a>`;
    }
    const c = LP.db.get(L.queue[L.idx]);
    if (!c) { L.idx++; return views.lernen(scope); }
    const s = st('card', c.id) || {};
    const left = L.queue.length - L.idx;
    let h = `<div class="learn"><p class="muted">noch ${left} · ${esc(c.path.join(' › '))}</p>
      <div class="front">${LP.mdInline(c.front)}</div>`;
    if (!L.shown) h += `<button class="btn primary big" data-act="show">Antwort zeigen</button><p class="muted small">Taste: Leertaste</p>`;
    else {
      const pv = [1, 2, 3, 4].map(g => srs.label(srs.next(s, g, 'card').interval));
      h += `<div class="back">${md(c.back) || '<p class="muted">(leere Rückseite – Karte in der Datei prüfen)</p>'}</div>
        <div class="rate"><button class="g1" data-act="grade" data-g="1">Nochmal<small>${pv[0]}</small></button>
        <button class="g2" data-act="grade" data-g="2">Schwer<small>${pv[1]}</small></button>
        <button class="g3" data-act="grade" data-g="3">Gut<small>${pv[2]}</small></button>
        <button class="g4" data-act="grade" data-g="4">Leicht<small>${pv[3]}</small></button></div><p class="muted small">Tasten 1–4</p>`;
    }
    return h + '</div>';
  };

  // Inbox
  function topicOptions(fach, selected) {
    const c = cache();
    let h = '<option value="">Thema wählen …</option>';
    for (const s of c.srcs.filter(x => x.art === 'skript' && (!fach || x.fach === fach))) {
      h += `<optgroup label="${esc(s.name)}">`;
      for (const t of c.topics.filter(t => t.source === s.id && (t.chapter || (t.parent && (LP.db.get(t.parent) || {}).chapter)))) {
        h += `<option value="${t.id}" ${selected === t.id ? 'selected' : ''}>${t.chapter ? '' : '— '}${esc(t.title.slice(0, 80))}</option>`;
      }
      h += '</optgroup>';
    }
    return h;
  }
  function gebietOptions(sel, fach) {
    return LP.FAECHER.filter(f => !fach || f.id === fach).map(f => `<optgroup label="${esc(f.name)}">${f.gebiete.map(g => `<option value="${g.id}" ${sel === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</optgroup>`).join('');
  }
  views.inbox = () => {
    const tab = S.inboxTab || 'offen';
    const notes = LP.db.all('note').filter(n => n.status === tab && inFach(n)).sort((a, b) => b.createdAt - a.createdAt);
    const counts = ['offen', 'zugeordnet', 'erledigt'].map(k => LP.db.all('note').filter(n => n.status === k && inFach(n)).length);
    let h = `${inboxSwitch('inbox')}<h1>Inbox</h1><p class="muted">Für deine abgetippten Mitschriften. Erst sammeln, später in Ruhe einem Thema zuordnen oder zur Karte machen. Mehrere Notizen auf einmal: mit einer Zeile <code>---</code> trennen.</p>
      <div class="box"><textarea id="notetext" rows="6" placeholder="Mitschrift abtippen …"></textarea>
      <div class="filters"><select id="notegebiet"><option value="">Gebiet (optional)</option>${gebietOptions(S.lastGebiet, LP.ui.fach === 'alle' ? null : LP.ui.fach)}</select>
      <button class="btn primary" data-act="note-add">Speichern</button><span class="muted small">Strg + Enter</span></div></div>
      <div class="tabs">${['offen', 'zugeordnet', 'erledigt'].map((k, i) => `<button class="${tab === k ? 'on' : ''}" data-act="inboxtab" data-tab="${k}">${k[0].toUpperCase() + k.slice(1)} (${counts[i]})</button>`).join('')}</div>`;
    if (!notes.length) return h + '<p class="muted">Keine Notizen.</p>';
    for (const n of notes) {
      const t = n.topic && LP.db.get(n.topic);
      h += `<div class="note" data-id="${n.id}">${md(n.text)}
        <small>${fmtDate(n.createdAt)}${n.gebiet ? ' · ' + esc(gName(n.gebiet)) : ''}${t ? ` · bei <a href="#/thema/${t.id}">${esc(t.title)}</a>` : ''}</small>
        <div class="actions">
          <select data-change="note-topic" data-id="${n.id}">${topicOptions(n.fach, n.topic)}</select>
          <button class="btn small" data-act="note-card" data-id="${n.id}">Als Karte</button>
          ${n.status !== 'erledigt' ? `<button class="btn small" data-act="note-status" data-s="erledigt" data-id="${n.id}">Erledigt</button>` : `<button class="btn small" data-act="note-status" data-s="offen" data-id="${n.id}">Wieder öffnen</button>`}
          <button class="btn small ghost" data-act="note-del" data-id="${n.id}">Löschen</button>
        </div><div class="cardform" id="cf-${n.id}"></div></div>`;
    }
    return h;
  };

  function inboxSwitch(on) {
    const n = LP.db.all('mark').filter(m => inFach(m) && !m.done).length;
    return `<div class="tabs top"><a class="${on === 'inbox' ? 'on' : ''}" href="#/inbox">Notizen</a><a class="${on === 'marks' ? 'on' : ''}" href="#/markierungen">Markierungen (${n})</a></div>`;
  }

  // Markierungen aus den Skripten, gesammelt
  views.markierungen = () => {
    const T = LP.marks.TYPES;
    const type = S.markType || 'alle', showDone = !!S.markDone;
    const all = LP.db.all('mark').filter(inFach);
    const list = all.filter(m => (type === 'alle' || m.type === type) && (showDone || !m.done))
      .sort((a, b) => (cache().rank.get((LP.db.get(a.topic) || {}).source) || 0) - (cache().rank.get((LP.db.get(b.topic) || {}).source) || 0) || b.createdAt - a.createdAt);
    let h = `${inboxSwitch('marks')}<h1>Markierungen</h1>
      <p class="muted">Alles, was du im Skript markiert hast. „Nachfrage“ kannst du mit einer Frage versehen und als geklärt abhaken. Lila „Prüfungspunkt“ steht auf der Seite deiner Mindmap zum Übertragen. Aus jeder Markierung kannst du eine Karte machen.</p>
      <div class="tabs">${['alle', ...Object.keys(T)].map(k => `<button class="${type === k ? 'on' : ''}" data-act="marktype" data-t="${k}">${k === 'alle' ? 'Alle' : T[k].icon + ' ' + T[k].label} (${all.filter(m => (k === 'alle' || m.type === k) && !m.done).length})</button>`).join('')}</div>
      <label class="small"><input type="checkbox" data-change="markdone" ${showDone ? 'checked' : ''}> erledigte zeigen</label>`;
    if (!list.length) return h + '<p class="muted">Keine Markierungen. Markiere im Skript eine Textstelle, dann erscheint sie hier.</p>';
    let lastSrc = '';
    for (const m of list) {
      const t = LP.db.get(m.topic); const src = t && LP.db.get(t.source);
      const chId = t && cache().chapterOf.get(t.id);
      if (src && src.id !== lastSrc) { h += `<h3 class="path">${esc(src.name)}</h3>`; lastSrc = src.id; }
      h += `<div class="note mk ${m.done ? 'done' : ''}"><div class="mk-text hl-${m.type}">${T[m.type].icon} ${esc(m.text)}</div>
        <small>${t ? `<a href="#/thema/${chId && chId !== t.id ? chId : t.id}" data-act="goto-mark" data-tid="${t.id}">${esc(t.title)}</a>` : '(Abschnitt nicht mehr vorhanden)'} · ${fmtDate(m.createdAt)}</small>
        ${m.type === 'frage' ? `<textarea rows="2" placeholder="Deine Frage dazu …" data-change="mark-note" data-id="${m.id}">${esc(m.note || '')}</textarea>` : (m.note ? `<p>${esc(m.note)}</p>` : '')}
        <div class="actions">
          <select data-change="mark-type" data-id="${m.id}">${Object.keys(T).map(k => `<option value="${k}" ${m.type === k ? 'selected' : ''}>${T[k].label}</option>`).join('')}</select>
          <button class="btn small" data-act="mark-card" data-id="${m.id}">🃏 Karte daraus</button>
          <button class="btn small" data-act="mark-done" data-id="${m.id}">${m.done ? 'Wieder öffnen' : (m.type === 'frage' ? 'Geklärt' : 'Erledigt')}</button>
          <button class="btn small ghost" data-act="mark-del" data-id="${m.id}">Löschen</button></div></div>`;
    }
    return h;
  };

  // Statistik
  views.statistik = () => {
    const c = cache();
    const logs = LP.db.all('log').filter(inFach);
    const day0 = srs.startOfDay(now());
    let h = '<h1>Statistik</h1>';
    // Aktivität 30 Tage
    const days = [];
    for (let i = 29; i >= 0; i--) days.push({ t: day0 - i * srs.DAY, card: 0, mm: 0, case: 0 });
    logs.forEach(l => { const i = Math.floor((srs.startOfDay(l.t) - days[0].t) / srs.DAY); if (i >= 0 && i < 30 && days[i][l.type] !== undefined) days[i][l.type]++; });
    let streak = 0; for (let i = 29; i >= 0; i--) { const d = days[i]; if (d.card + d.mm + d.case) streak++; else if (i < 29) break; }
    const max = Math.max(1, ...days.map(d => d.card + d.mm + d.case));
    const cardLogs = logs.filter(l => l.type === 'card' && l.t >= day0 - 29 * srs.DAY);
    const hit = cardLogs.length ? pct(cardLogs.filter(l => l.grade >= 2).length, cardLogs.length) : null;
    h += `<div class="grid"><article class="tile"><h3>Serie</h3><p class="big">${streak} Tag${streak === 1 ? '' : 'e'}</p></article>
      <article class="tile"><h3>Trefferquote Karten (30 Tage)</h3><p class="big">${hit === null ? '–' : hit + ' %'}</p></article>
      <article class="tile"><h3>Wiederholungen heute</h3><p class="big">${days[29].card + days[29].mm + days[29].case}</p></article></div>`;
    h += `<h2>Aktivität der letzten 30 Tage</h2><div class="chart">${days.map(d => {
      const tot = d.card + d.mm + d.case;
      return `<div class="col" title="${fmtDate(d.t)}: ${d.card} Karten, ${d.mm} Mindmaps, ${d.case} Fälle"><span class="s-case" style="height:${100 * d.case / max}%"></span><span class="s-mm" style="height:${100 * d.mm / max}%"></span><span class="s-card" style="height:${100 * d.card / max}%"></span>${tot ? '' : ''}</div>`;
    }).join('')}</div><p class="legend"><i class="s-card"></i>Karten <i class="s-mm"></i>Mindmaps <i class="s-case"></i>Fälle</p>`;
    // Vorschau fällige Karten
    const fc = []; for (let i = 0; i < 14; i++) fc.push(0);
    c.cards.filter(inFach).forEach(x => { const s = st('card', x.id); if (s && s.last && !s.suspended) { const i = Math.max(0, Math.floor((srs.startOfDay(s.due) - day0) / srs.DAY)); if (i < 14) fc[i]++; } });
    const fmax = Math.max(1, ...fc);
    h += `<h2>Fällige Karten in den nächsten 14 Tagen</h2><div class="chart short">${fc.map((n, i) => `<div class="col" title="${fmtDate(day0 + i * srs.DAY)}: ${n}"><span class="s-card" style="height:${100 * n / fmax}%"></span><b>${n || ''}</b></div>`).join('')}</div>`;
    // je Rechtsgebiet
    h += '<h2>Fortschritt je Rechtsgebiet</h2>';
    for (const f of faecher()) {
      h += `<h3>${esc(f.name)}</h3><div class="tbl"><table class="stats"><thead><tr><th>Gebiet</th><th>Skript gelesen</th><th>Mindmap</th><th>Fälle</th><th>Karten gelernt</th><th>Kasten 1–5</th></tr></thead><tbody>`;
      for (const g of f.gebiete) {
        const s = gebietSummary(g);
        const cards = c.cards.filter(x => x.gebiet === g.id);
        const boxes = [0, 0, 0, 0, 0, 0]; cards.forEach(x => boxes[srs.box(st('card', x.id))]++);
        const cg = s.caseGrades;
        h += `<tr><td>${esc(g.name)}</td>
          <td>${bar(s.read, s.chs)}<small>${s.read}/${s.chs}</small></td>
          <td>${bar(s.mmPct, 100, 'mm')}<small>${s.mmPct} % beherrscht · ${s.nLinks} Mindmap${s.nLinks === 1 ? '' : 's'}, ${s.mm} wiederholt</small></td>
          <td>${bar(s.cs, s.cases, 'case')}<small>${s.cs}/${s.cases} bearbeitet: ${cg[3]} gelöst, ${cg[2]} teilweise, ${cg[1]} nicht</small></td>
          <td>${bar(s.cl, s.cards, 'card')}<small>${s.cl}/${s.cards}</small></td>
          <td><div class="boxes">${[1, 2, 3, 4, 5].map(b => `<span title="Kasten ${b}: ${boxes[b]}" style="flex:${boxes[b] || 0.0001}" class="b${b}"></span>`).join('')}</div><small>${boxes.slice(1).join(' · ')}</small></td></tr>`;
      }
      h += '</tbody></table></div>';
    }
    return h;
  };

  // Daten
  views.daten = () => {
    const c = cache();
    const sc = LP.sync.cfg();
    let h = `<h1>Daten</h1>
      <section class="box"><h2>Unterlagen einlesen</h2>
      <p>Wähle deinen Schwerpunkt-Ordner (z. B. <code>Ablage\\10_Studium\\Schwerpunkt-IPR</code>) oder einzelne .md-Dateien. Die App liest Skripte, Karteikarten und Fallsammlungen. <b>Deine Originale werden nicht verändert, nichts wird hochgeladen.</b> Eine neuere Fassung derselben Datei ersetzt die alte, dein Lernstand bleibt.</p>
      <div class="actions"><label class="btn primary">Ordner wählen<input type="file" id="pickdir" webkitdirectory multiple hidden data-change="pick"></label>
      <label class="btn">Dateien wählen<input type="file" id="pickfiles" accept=".md,text/markdown" multiple hidden data-change="pick"></label></div>
      <div id="importlist">${importTable()}</div></section>`;
    h += `<section class="box"><h2>Eingelesene Unterlagen (${c.srcs.length})</h2>`;
    if (c.srcs.length) {
      h += '<div class="tbl"><table><thead><tr><th>Datei</th><th>Art</th><th>Gebiet</th><th>Einträge</th><th></th></tr></thead><tbody>';
      for (const s of c.srcs) h += `<tr><td>${esc(s.name)}${s.warnings ? `<br><small class="warn">${s.warnings} Karte(n) mit leerer Rückseite</small>` : ''}</td><td>${esc(s.art)}</td>
        <td><select data-change="src-gebiet" data-id="${s.id}">${gebietOptions(s.gebiet, s.fach)}</select></td><td>${s.count || 0}</td>
        <td><button class="btn small ghost" data-act="src-del" data-id="${s.id}">Entfernen</button></td></tr>`;
      h += '</tbody></table></div>';
    } else h += '<p class="muted">Noch nichts.</p>';
    h += '</section>';
    h += `<section class="box"><h2>Handy und PC abgleichen</h2>
      ${LP.sync.connected() ? `<p>Verbunden mit deiner Dropbox. Letzter Abgleich: ${sc.last ? new Date(sc.last).toLocaleString('de-DE') : 'noch nie'}${sc.error ? `<br><span class="warn">Fehler: ${esc(sc.error)}</span>` : ''}</p>
        <div class="actions"><button class="btn primary" data-act="sync">Jetzt abgleichen</button><button class="btn ghost" data-act="sync-off">Trennen</button>
        <button class="btn ghost" data-act="leave">Fremder Rechner: abmelden und hier löschen</button></div>
        <p class="muted small">An einem anderen Rechner (z. B. in der Uni) einfach <a href="${LP.sync.redirectUri()}#/verbinden">${esc(LP.sync.redirectUri())}#/verbinden</a> öffnen: Die App verbindet sich dann sofort mit Dropbox und lädt alles. „Trennen“ meldet nur diesen Browser ab, deine Daten bleiben in Dropbox.</p>`
      : `<p>Der Abgleich läuft über deine eigene Dropbox. Die App bekommt dort nur einen eigenen Ordner <code>Apps/Lernplattform-Schwerpunkt</code> und sieht den Rest deiner Dropbox nicht. Einmal pro Gerät verbinden (PC und Handy).</p>
        <div class="actions"><button class="btn primary" data-act="sync-connect">Mit Dropbox verbinden</button></div>
        ${location.protocol === 'file:' ? '<p class="muted small">Geht nur über die Internetadresse der App, nicht über die lokal geöffnete Datei.</p>' : ''}`}
      <div class="actions"><button class="btn" data-act="backup">Sicherung herunterladen</button>
      <label class="btn">Sicherung einspielen<input type="file" accept=".json" hidden data-change="restore"></label></div></section>`;
    const s = settings();
    h += `<section class="box"><h2>Einstellungen</h2><div class="form">
      <label>Neue Karten pro Tag <input type="number" min="0" max="200" value="${s.newPerDay}" data-change="set-new"></label>
      <label>Datum der ersten Klausur <input type="date" value="${s.examDate}" data-change="set-exam"></label></div></section>
      <section class="box danger"><h2>Zurücksetzen</h2><p>Löscht alles, was in <b>diesem Browser</b> gespeichert ist (nicht deine Originaldateien).</p><button class="btn ghost" data-act="reset">Alles in diesem Browser löschen</button></section>`;
    return h;
  };

  function importTable() {
    const L = S.importList;
    if (!L || !L.length) return '';
    const artSel = (i, a) => `<select data-change="imp-art" data-i="${i}">${['skript', 'karten', 'faelle'].map(x => `<option value="${x}" ${a === x ? 'selected' : ''}>${{ skript: 'Skript', karten: 'Karten', faelle: 'Fälle' }[x]}</option>`).join('')}</select>`;
    const fachSel = (i, f) => `<select data-change="imp-fach" data-i="${i}">${LP.FAECHER.map(x => `<option value="${x.id}" ${f === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select>`;
    return `<div class="tbl"><table><thead><tr><th></th><th>Datei</th><th>Art</th><th>Fach</th><th>Gebiet</th></tr></thead><tbody>${L.map((f, i) => `<tr class="${f.include ? '' : 'off'}">
      <td><input type="checkbox" data-change="imp-inc" data-i="${i}" ${f.include ? 'checked' : ''}></td><td>${esc(f.name)}<br><small class="muted">${esc(f.path || '')}</small></td>
      <td>${artSel(i, f.art)}</td><td>${fachSel(i, f.fach)}</td><td><select data-change="imp-gebiet" data-i="${i}">${gebietOptions(f.gebiet, f.fach)}</select></td></tr>`).join('')}</tbody></table></div>
      <div class="actions"><button class="btn primary" data-act="import">${L.filter(f => f.include).length} Datei(en) einlesen</button><button class="btn ghost" data-act="import-cancel">Abbrechen</button></div>`;
  }

  // ---------- Router
  function route() {
    const parts = (location.hash || '#/heute').slice(2).split('/');
    const name = views[parts[0]] ? parts[0] : 'heute';
    const arg = parts.slice(1).join('/');
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === name ||
      (name === 'thema' || name === 'mindmap' || name === 'mmwahl') && a.dataset.nav === 'themen' || (name === 'markierungen' && a.dataset.nav === 'inbox') || ((name === 'suche' || name === 'stichwort') && a.dataset.nav === 'themen') || (name === 'fall' && a.dataset.nav === 'faelle') || ((name === 'deck' || name === 'lernen') && a.dataset.nav === 'karten')));
    document.querySelectorAll('[data-fach]').forEach(b => b.classList.toggle('on', b.dataset.fach === LP.ui.fach));
    app.innerHTML = views[name](arg);
    if (name === 'thema' && LP.marks) LP.marks.apply();
    if (name === 'thema' && S.jumpTo) { const el = document.getElementById('h-' + S.jumpTo); S.jumpTo = null; if (el) { setTimeout(() => el.scrollIntoView(), 50); route.keepScroll = true; } }
    (LP.app.after || []).forEach(f => f(name, arg));
    if (!route.keepScroll) window.scrollTo(0, 0);
    route.keepScroll = false;
  }
  function rerender() { const y = window.scrollY; route.keepScroll = true; route(); window.scrollTo(0, y); }

  // ---------- Aktionen
  const A = {};
  A.fach = el => { LP.ui.fach = el.dataset.fach; localStorage.setItem('lp.fach', LP.ui.fach); if (S.learn) S.learn.stale = true; rerender(); };
  A.read = el => {
    const id = el.dataset.id;
    if (isRead(id)) setSt('read', id, { readAt: null });
    else {
      setSt('read', id, { readAt: now() });
      log('read', id, 0);
      toast('Gelesen. Nächster Schritt: deine eigene Mindmap dazu (am Kapitel oder am ganzen Gebiet).');
    }
    rerender();
  };
  A.jump = (el, ev) => { ev.preventDefault(); const t = document.getElementById('h-' + el.dataset.id); if (t) t.scrollIntoView({ behavior: 'smooth' }); };
  A['notiz-hier'] = el => {
    $('#notizform').innerHTML = `<div class="box"><textarea id="topicnote" rows="4" placeholder="Notiz zu diesem Thema …"></textarea><div class="actions"><button class="btn primary" data-act="notiz-save" data-id="${el.dataset.id}">Speichern</button></div></div>`;
    $('#topicnote').focus();
  };
  A['notiz-save'] = el => {
    const text = $('#topicnote').value.trim(); if (!text) return;
    const t = LP.db.get(el.dataset.id);
    LP.db.put({ id: 'N:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: 'note', text, fach: t.fach, gebiet: t.gebiet, topic: t.id, status: 'zugeordnet', createdAt: now() });
    toast('Notiz gespeichert.'); rerender();
  };
  A['mm-save'] = el => {
    const fach = el.dataset.fach, title = ($('#mmtitle').value || '').trim();
    const gebiete = [...document.querySelectorAll('input[data-lvl="g"]:checked')].map(x => x.dataset.g);
    const chapters = [...document.querySelectorAll('input[name="mmch"]:checked')].map(x => x.value).filter(id => !gebiete.includes((LP.db.get(id) || {}).gebiet));
    if (!title) { toast('Bitte einen Namen eingeben.'); return; }
    if (!gebiete.length && !chapters.length) { toast('Bitte mindestens ein Thema auswählen.'); return; }
    const first = gebiete[0] || (LP.db.get(chapters[0]) || {}).gebiet;
    const old = el.dataset.key && mmLink(el.dataset.key);
    if (old) { LP.db.put(Object.assign({}, old, { title, gebiete, chapters, gebiet: first })); invalidate(); location.hash = '#/mindmap/' + old.key; return; }
    const urlv = (($('#mmlinkurl') || {}).value || '').trim(), m = urlv.match(/#m-([a-z0-9]+)/);
    if (urlv && !m) { toast('Das ist keine Werkstatt-Adresse mit #m-… am Ende.'); return; }
    const key = 'X' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const rec = { id: 'mm:' + key, kind: 'mmlink', key, mapId: m ? m[1] : 'lp' + key.toLowerCase(), title, fach, gebiet: first, gebiete, chapters, createdAt: now() };
    LP.db.put(rec);
    setSt('mm', key, { due: srs.startOfDay(now()) + srs.DAY, reps: 0, ease: 2.5, interval: 0 });
    if (!m) window.open(mmNewUrl(rec), '_blank', 'noopener');
    toast(m ? 'Mindmap verknüpft.' : 'Mindmap angelegt. Die Werkstatt öffnet sich in einem neuen Tab.');
    location.hash = '#/mindmap/' + key;
  };
  A['mm-relink'] = el => {
    const v = (($('#mmrelink') || {}).value || '').trim(), m = v.match(/#m-([a-z0-9]+)/);
    if (!m) { toast('Das ist keine Werkstatt-Adresse mit #m-… am Ende.'); return; }
    const l = mmLink(el.dataset.key); LP.db.put(Object.assign({}, l, { mapId: m[1] }));
    toast('Verknüpft. „Mindmap öffnen“ führt jetzt zu dieser Werkstatt-Mindmap.'); rerender();
  };
  A['mm-unlink'] =(el, ev) => { ev.preventDefault(); if (!confirm('Mindmap aus der App entfernen? In der Werkstatt bleibt sie erhalten.')) return; LP.db.remove('mm:' + el.dataset.key); location.hash = '#/themen'; };
  A['mm-markdone'] = el => { const m = LP.db.get(el.dataset.id); if (m) LP.db.put(Object.assign({}, m, { done: true })); rerender(); };
  A['mm-copy'] = async el => {
    const l = mmLink(el.dataset.key); const c = cache(); const set = new Set(linkChapters(l));
    const txt = c.chapters.filter(ch => set.has(ch.id)).map(ch => LP.mindmap.toSource(ch.id)).join('\n\n');
    try { await navigator.clipboard.writeText(txt); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast('Skripttext kopiert. In der Werkstatt unter „Mindmap ⇒ Material für die KI“ einfügen.');
  };
  A['mm-rate'] = el => {
    const key = el.dataset.key, g = +el.dataset.g, s = mmState(key) || {};
    const n = srs.next(s, g, 'mm'); n.lastGrade = g;
    const l = mmLink(key) || {}; setSt('mm', key, n); log('mm', key, g, { fach: l.fach, gebiet: l.gebiet });
    toast('Nächste Mindmap-Wiederholung ' + srs.label(n.interval) + '.');
    // Schwache Bewertung: passende Karten aus dem ruhenden Bestand vorschlagen
    if (g <= 2 && l.key && LP.forge) {
      const terms = linkChapters(l).map(id => (LP.db.get(id) || {}).title).filter(Boolean);
      if (terms.length && LP.forge.suggest(terms, l.gebiet, 'Mindmap „' + l.title + '“')) return;
    }
    location.hash = '#/heute';
  };
  A.setcasegebiet = el => { S.caseGebiet = el.dataset.g; };
  A.randomcase = () => { const c = pickCase(S.caseGebiet, S.onlyRead); if (c) { S.fall = null; location.hash = '#/fall/' + c.id; } else toast('Kein passender Fall.'); };
  A['case-guess'] = el => { S.fall.guess = el.dataset.g || null; S.fall.phase = 'zugeordnet'; rerender(); };
  A['case-solution'] = () => { S.fall.phase = 'loesung'; rerender(); };
  A['case-rate'] = el => {
    const g = +el.dataset.g, id = S.fall.id, c = LP.db.get(id), s = st('case', id) || {};
    const n = srs.next(s, g, 'case'); n.lastGrade = g;
    setSt('case', id, n); log('case', id, g, { zuordnung: (c.gebieteAlle || [c.gebiet]).includes(S.fall.guess) });
    toast('Gespeichert. Wiedervorlage ' + srs.label(n.interval) + '.');
    S.fall = null;
    if (g <= 2 && LP.forge) {
      const heads = (c.loesung.match(/^#{2,6}\s+.+$/gm) || []).map(x => x.replace(/^#+\s+/, ''));
      const terms = [c.meta && c.meta.verortung, ...heads].filter(Boolean);
      if (terms.length && LP.forge.suggest(terms, c.gebiet, 'Fall „' + c.title + '“')) return;
    }
    const nx = pickCase(S.caseGebiet, S.onlyRead);
    location.hash = nx && nx.id !== id ? '#/fall/' + nx.id : '#/faelle';
  };
  A.show = () => { S.learn.shown = true; rerender(); };
  A.grade = el => {
    const L = S.learn, id = L.queue[L.idx], g = +el.dataset.g, s = st('card', id);
    const n = srs.next(s, g, 'card');
    setSt('card', id, n); log('card', id, g, { neu: !s || !s.last });
    if (g === 1) { L.queue.push(id); L.again++; }
    L.idx++; L.done++; L.shown = false; rerender();
  };
  A.suspend = el => { const s = st('card', el.dataset.id) || {}; setSt('card', el.dataset.id, { suspended: !s.suspended }); rerender(); };
  A.inboxtab = el => { S.inboxTab = el.dataset.tab; rerender(); };
  A['note-add'] = () => {
    const text = $('#notetext').value.trim(); if (!text) return;
    const gebiet = $('#notegebiet').value || null; S.lastGebiet = gebiet;
    const parts = text.split(/\n\s*---+\s*\n/).map(x => x.trim()).filter(Boolean);
    parts.forEach((p, i) => LP.db.put({ id: 'N:' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 6), kind: 'note', text: p,
      fach: gebiet ? LP.gebietFach(gebiet) : (LP.ui.fach === 'alle' ? null : LP.ui.fach), gebiet, topic: null, status: 'offen', createdAt: now() + i }));
    toast(parts.length > 1 ? parts.length + ' Notizen gespeichert.' : 'Notiz gespeichert.'); S.inboxTab = 'offen'; rerender();
  };
  A['note-status'] = el => { const n = LP.db.get(el.dataset.id); n.status = el.dataset.s; LP.db.put(n); rerender(); };
  A['note-del'] = el => { if (confirm('Notiz löschen?')) { LP.db.remove(el.dataset.id); rerender(); } };
  A['note-card'] = el => {
    const n = LP.db.get(el.dataset.id); const lines = n.text.split('\n');
    LP.forge.open({ front: lines[0], back: lines.slice(1).join('\n'), gebiet: n.gebiet || (LP.db.get(n.topic) || {}).gebiet, topic: n.topic,
      onSaved: () => { n.status = 'erledigt'; LP.db.put(n); } });
  };
  function makeOwnCard(front, back, gebiet, path, topic) {
    const fach = LP.gebietFach(gebiet), sid = 'S:eigene-' + fach;
    if (!LP.db.get(sid)) LP.db.put({ id: sid, kind: 'source', key: 'eigene-' + fach, name: 'Eigene Karten ' + LP.fach(fach).name, art: 'karten', fach, gebiet, file: '(in der App erstellt)', count: 0 });
    const src = LP.db.get(sid); src.count = (src.count || 0) + 1; LP.db.put(src);
    const card = LP.db.put({ id: 'C:own' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind: 'card', source: sid, fach, gebiet, path: path || ['Eigene Karten'], front, back, topic: topic || null, order: Date.now() });
    invalidate();
    return card;
  }
  A['mark-card'] = el => { const m = LP.db.get(el.dataset.id); LP.forge.open({ back: m.text, gebiet: m.gebiet, topic: m.topic, fromText: m.text }); };
  A.markmode = el => LP.marks.setMode(el.dataset.m);
  A['deck-dormant'] = el => { const s = LP.db.get(el.dataset.id); s.dormant = !srcDormant(s) ? true : false; LP.db.put(s); invalidate(); rerender(); };
  A['card-edit'] = el => LP.forge.open({ cardId: el.dataset.id });
  A['card-activate'] = el => { setSt('card', el.dataset.id, { activated: true }); toast('Karte ist jetzt im Lernstapel.'); rerender(); };
  A.leave = async () => {
    if (!confirm('Erst abgleichen, dann die Dropbox-Verbindung trennen und alles von diesem Rechner löschen? In deiner Dropbox und auf deinen anderen Geräten bleibt alles erhalten.')) return;
    try { await runSync(); } catch (e) { if (!confirm('Abgleich fehlgeschlagen (' + e.message + '). Trotzdem löschen? Ungespeicherte Änderungen von diesem Rechner gehen dann verloren.')) return; }
    await LP.db.clearAll(); localStorage.clear(); sessionStorage.clear(); location.hash = '#/heute'; location.reload();
  };
  A.import = () => {
    const L = S.importList.filter(f => f.include);
    const res = { skript: 0, karten: 0, faelle: 0, n: 0 };
    for (const f of L) { const r = LP.importer.importFile(f); res[f.art] += r.count; res.n++; }
    invalidate(); LP.db.flush(); S.importList = null;
    toast(`${res.n} Datei(en) eingelesen: ${res.skript} Themen, ${res.karten} Karten, ${res.faelle} Fälle.`);
    rerender(); scheduleSync();
  };
  A['import-cancel'] = () => { S.importList = null; rerender(); };
  A['src-del'] = el => { if (confirm('Diese Unterlage aus der App entfernen? Deine Originaldatei bleibt unberührt.')) { LP.importer.removeSource(el.dataset.id); invalidate(); rerender(); } };
  A.backup = () => {
    const blob = new Blob([JSON.stringify({ v: 1, saved: now(), records: LP.db.raw() })], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'lernplattform-sicherung-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  A.sync = async () => { try { const r = await runSync(); toast(r && !r.skipped ? `Abgeglichen (${r.changed} Änderungen übernommen).` : 'Nicht verbunden.'); } catch (e) { toast(e.message); } rerender(); };
  A['sync-connect'] = async () => { try { await LP.sync.connect(LP.sync.cfg().appKey); } catch (e) { toast(e.message); } };
  A['sync-off'] = () => { LP.sync.disconnect(); syncBadge(); rerender(); };
  A.reset = async () => {
    if (!confirm('Wirklich alles in diesem Browser löschen? Deine Originaldateien bleiben, aber der Lernstand auf diesem Gerät ist weg (außer er ist in Dropbox oder einer Sicherung).')) return;
    await LP.db.clearAll(); localStorage.removeItem('lp.sync'); location.hash = '#/heute'; location.reload();
  };

  A.marktype = el => { S.markType = el.dataset.t; rerender(); };
  A['mark-done'] = el => { const m = LP.db.get(el.dataset.id); m.done = !m.done; LP.db.put(m); rerender(); };
  A['mark-del'] = el => { if (confirm('Markierung löschen?')) { LP.db.remove(el.dataset.id); rerender(); } };
  A['goto-mark'] = el => { S.jumpTo = el.dataset.tid; };

  const CH = {};
  CH.markdone = el => { S.markDone = el.checked; rerender(); };
  CH['mark-note'] = el => { const m = LP.db.get(el.dataset.id); m.note = el.value; LP.db.put(m); };
  CH['mark-type'] = el => { const m = LP.db.get(el.dataset.id); m.type = el.value; LP.db.put(m); rerender(); };
  CH.casegebiet = el => { S.caseGebiet = el.value; rerender(); };
  CH.onlyread = el => { S.onlyRead = el.checked; rerender(); };
  CH['note-topic'] = el => { const n = LP.db.get(el.dataset.id); const t = LP.db.get(el.value); n.topic = el.value || null; if (t) { n.gebiet = t.gebiet; n.fach = t.fach; } n.status = el.value ? 'zugeordnet' : 'offen'; LP.db.put(n); toast(el.value ? 'Zugeordnet.' : 'Zuordnung entfernt.'); rerender(); };
  CH.mmsel = el => {
    const on = el.checked, lvl = el.dataset.lvl;
    if (lvl === 'g') document.querySelectorAll(`input[data-g="${el.dataset.g}"]`).forEach(x => { x.checked = on; });
    if (lvl === 's') document.querySelectorAll(`input[data-lvl="c"][data-s="${el.dataset.s}"]`).forEach(x => { x.checked = on; });
    if (!on && lvl !== 'g') { const g = document.querySelector(`input[data-lvl="g"][data-g="${el.dataset.g}"]`); if (g) g.checked = false; }
    if (!on && lvl === 'c') { const s = document.querySelector(`input[data-lvl="s"][data-s="${el.dataset.s}"]`); if (s) s.checked = false; }
  };
  CH.pick = async el => {
    const files = [...el.files].filter(f => /\.md$/i.test(f.name));
    const list = [];
    for (const f of files) {
      const text = await f.text();
      const path = (f.webkitRelativePath || '').split('/').slice(0, -1).join('/');
      list.push(Object.assign({ name: f.name, path, text }, LP.importer.guess(f.name, path, text)));
    }
    list.sort((a, b) => (b.include - a.include) || a.name.localeCompare(b.name));
    S.importList = list; $('#importlist').innerHTML = importTable();
    if (!list.length) toast('Keine .md-Dateien gefunden.');
  };
  CH['imp-inc'] = el => { S.importList[+el.dataset.i].include = el.checked; $('#importlist').innerHTML = importTable(); };
  CH['imp-art'] = el => { S.importList[+el.dataset.i].art = el.value; };
  CH['imp-fach'] = el => { const f = S.importList[+el.dataset.i]; f.fach = el.value; f.gebiet = LP.fach(el.value).gebiete[0].id; $('#importlist').innerHTML = importTable(); };
  CH['imp-gebiet'] = el => { S.importList[+el.dataset.i].gebiet = el.value; };
  CH['src-gebiet'] = el => {
    const s = LP.db.get(el.dataset.id); s.gebiet = el.value; LP.db.put(s);
    for (const k of ['topic', 'card', 'case']) LP.db.all(k).forEach(r => { if (r.source === s.id && !(k === 'case' && r.gebietSicher)) { r.gebiet = el.value; LP.db.put(r, { silent: true }); } });
    invalidate(); toast('Gebiet geändert.');
  };
  CH.restore = async el => {
    try {
      const data = JSON.parse(await el.files[0].text()); let n = 0;
      for (const r of data.records || []) { const l = LP.db.rawGet(r.id); if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) { LP.db.put(r, { keepTime: true, silent: true }); n++; } }
      invalidate(); await LP.db.flush(); toast(n + ' Einträge übernommen.'); rerender();
    } catch (e) { toast('Datei konnte nicht gelesen werden.'); }
  };
  CH['set-new'] = el => saveSettings({ newPerDay: Math.max(0, +el.value || 0) });
  CH['set-exam'] = el => saveSettings({ examDate: el.value });

  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (el && A[el.dataset.act]) A[el.dataset.act](el, ev);
  });
  document.addEventListener('change', ev => {
    const el = ev.target.closest('[data-change]');
    if (el && CH[el.dataset.change]) CH[el.dataset.change](el, ev);
  });
  document.addEventListener('toggle', ev => { const d = ev.target; if (d.dataset && d.dataset.key) localStorage.setItem(d.dataset.key, d.open ? '1' : '0'); }, true);
  document.addEventListener('keydown', ev => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      if (ev.key === 'Enter' && ev.ctrlKey && document.activeElement.id === 'notetext') A['note-add']();
      return;
    }
    if (!location.hash.startsWith('#/lernen') || !S.learn) return;
    if (!S.learn.shown && (ev.key === ' ' || ev.key === 'Enter')) { ev.preventDefault(); A.show(); }
    else if (S.learn.shown && /^[1-4]$/.test(ev.key)) A.grade({ dataset: { g: ev.key } });
  });
  window.addEventListener('hashchange', route);

  // ---------- Abgleich
  function syncBadge(state) {
    const el = $('#syncstatus');
    if (!LP.sync.connected()) { el.textContent = ''; return; }
    const c = LP.sync.cfg();
    el.textContent = state === 'run' ? '⟳' : c.error ? '!' : '✓';
    el.title = state === 'run' ? 'Gleiche ab …' : c.error ? 'Abgleich fehlgeschlagen: ' + c.error : 'Abgeglichen ' + (c.last ? new Date(c.last).toLocaleString('de-DE') : '');
  }
  // Früher wurde der Name der Mindmap mit dem Titel des ersten Kapitels vorbelegt. Bekannte Fälle auf den
  // Namen aus der Werkstatt umstellen (einmalig, wird über Dropbox mit abgeglichen).
  const MM_TITLES = { mxmy17gsik8avm: 'Kündigungsschutzklage' };
  function fixMmTitles() {
    for (const l of LP.db.all('mmlink')) {
      const t = MM_TITLES[l.mapId] || (/^So arbeitest du mit diese/i.test(l.title || '') && /arbeit/i.test((LP.fach(l.fach) || {}).name || '') ? 'Kündigungsschutzklage' : '');
      if (t && /^So arbeitest du mit diese/i.test(l.title || '')) { LP.db.put(Object.assign({}, l, { title: t })); invalidate(); }
    }
  }
  async function runSync() {
    syncBadge('run');
    try { const r = await LP.sync.run(); if (r && r.changed) { invalidate(); if (LP.marks) LP.marks.migrate(); fixMmTitles(); } return r; }
    finally { syncBadge(); }
  }
  let syncTimer = null;
  function scheduleSync() { if (!LP.sync.connected()) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => runSync().then(r => { if (r && r.changed) rerender(); }).catch(() => {}), 20000); }
  LP.db.onChange(scheduleSync);
  document.addEventListener('visibilitychange', () => { if (document.hidden && LP.sync.connected()) runSync().catch(() => {}); });

  // ---------- Neue Fassung erkennen: version.json wird immer frisch geladen.
  // Beim Start wird sofort neu geladen, später erscheint ein Hinweis mit Knopf.
  const APP_VERSION = 13;
  async function checkVersion(onStart) {
    if (location.protocol === 'file:') return;
    try {
      const v = (await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).v;
      if (!(v > APP_VERSION)) { sessionStorage.removeItem('lp.reloaded'); return; }
      if (onStart && sessionStorage.getItem('lp.reloaded') !== String(v)) { sessionStorage.setItem('lp.reloaded', String(v)); await LP.db.flush(); location.reload(); return; }
      if (!$('#updbar')) { const b = document.createElement('div'); b.id = 'updbar'; b.innerHTML = 'Neue Fassung der App verfügbar. <button class="btn small primary" data-act="reload">Jetzt laden</button>'; document.body.appendChild(b); }
    } catch (e) { /* offline: egal */ }
  }
  A.reload = async () => { await LP.db.flush(); location.reload(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(false); });

  // ---------- Start
  (async function start() {
    try { await LP.db.load(); }
    catch (e) { app.innerHTML = '<p class="pad">Der Browser erlaubt keinen Speicher (privates Fenster?). Bitte normal öffnen.</p>'; return; }
    if (LP.marks) LP.marks.migrate();
    fixMmTitles();
    checkVersion(true);
    try { if (await LP.sync.handleRedirect()) { toast('Mit Dropbox verbunden. Daten werden geladen …'); if (location.hash === '#/verbinden') location.hash = '#/heute'; } } catch (e) { toast(e.message); }
    // Direktlink für fremde Rechner: …/lernplattform/#/verbinden
    if (location.hash === '#/verbinden') {
      if (!LP.sync.connected()) { try { await LP.sync.connect(LP.sync.cfg().appKey); return; } catch (e) { toast(e.message); } }
      location.hash = '#/heute';
    }
    // Browser bitten, den Speicher nicht automatisch zu leeren
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    route(); syncBadge();
    if (LP.sync.connected()) runSync().then(r => { if (r && r.changed) invalidate(); rerender(); }).catch(() => rerender());
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  })();

  LP.app = { route, cache, invalidate, S, rerender, toast, views, A, CH, inFach, faecher, gName, fmtDate, after: [],
    st, setSt, cardDormant, srcDormant, makeOwnCard, gebietOptions };
})(window.LP);

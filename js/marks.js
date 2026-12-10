/* Markierungen im Skript mit Werkzeugleiste.
   Modi: „Auswählen“ (erst markieren, dann entscheiden) oder ein fester Stift (Grundlegend, Wichtig, Definition,
   Prüfungspunkt/Mindmap, Nachfrage) bzw. „Karte“ (Kartenschmiede). Mit festem Stift wird jede Auswahl sofort markiert.
   Gespeichert wird der markierte Wortlaut samt Überschrift. Die Originaldatei bleibt unverändert. */
window.LP = window.LP || {};
(function (LP) {
  const TYPES = {
    grund: { label: 'Wichtig', icon: '▍', short: 'Gelb' },
    wichtig: { label: 'Sehr wichtig', icon: '!', short: 'Rot' },
    definition: { label: 'Definition', icon: 'Def', short: 'Grün' },
    mindmap: { label: 'Prüfungspunkt / Mindmap', icon: '◆', short: 'Lila' },
    frage: { label: 'Nachfrage', icon: '?', short: 'Blau' }
  };
  const MODES = [['auswahl', '✎ Auswählen'], ...Object.keys(TYPES).map(k => [k, TYPES[k].icon + ' ' + TYPES[k].label]), ['karte', '🃏 Karte']];
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const mode = () => localStorage.getItem('lp.markmode') || 'auswahl';
  const touch = () => matchMedia('(pointer: coarse)').matches;

  // Sucht den Wortlaut im Abschnitt (auch über Fettdruck o. Ä. hinweg) und umschließt ihn mit <mark>.
  function highlight(root, m) {
    if (!TYPES[m.type]) return false;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; const map = []; let full = '';
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      nodes.push(t);
      for (let k = 0; k < t.data.length; k++) {
        const ws = /\s/.test(t.data[k]);
        if (ws && (full === '' || full.endsWith(' '))) continue;
        full += ws ? ' ' : t.data[k]; map.push([nodes.length - 1, k]);
      }
    }
    const needle = norm(m.text);
    const idx = full.indexOf(needle);
    if (idx < 0 || !needle) return false;
    const [sn, so] = map[idx], [en, eo] = map[idx + needle.length - 1];
    for (let i = sn; i <= en; i++) {
      const node = nodes[i];
      const s = i === sn ? so : 0, e = i === en ? eo + 1 : node.data.length;
      if (e <= s || !node.data.slice(s, e).trim()) continue;
      let part = node;
      if (s > 0) part = node.splitText(s);
      if (e - s < part.data.length) part.splitText(e - s);
      const mk = document.createElement('mark');
      mk.className = 'hl hl-' + m.type; mk.dataset.mark = m.id; mk.title = TYPES[m.type].label + ' (antippen zum Entfernen)';
      part.parentNode.replaceChild(mk, part); mk.appendChild(part);
    }
    return true;
  }

  function apply() {
    const marks = LP.db.all('mark');
    document.querySelectorAll('article.skript section[data-tid]').forEach(sec => {
      marks.filter(m => m.topic === sec.dataset.tid).sort((a, b) => a.createdAt - b.createdAt).forEach(m => highlight(sec, m));
    });
    drawModes();
  }
  function drawModes() {
    const el = document.getElementById('markmodes');
    if (el) el.innerHTML = '<span class="muted small">Stift:</span>' + MODES.map(([k, l]) => `<button class="mode-${k} ${mode() === k ? 'on' : ''}" data-act="markmode" data-m="${k}">${l}</button>`).join('');
  }

  // ---- Auswahl-Leiste (Modus „Auswählen“, und auf dem Handy als Bestätigung des festen Stifts)
  const bar = document.createElement('div');
  bar.id = 'seltools'; bar.hidden = true;
  document.body.appendChild(bar);
  function fillBar() {
    const m = mode();
    const keys = m === 'auswahl' ? [...Object.keys(TYPES), 'karte'] : [m];
    bar.innerHTML = keys.map(k => `<button data-mark-type="${k}" class="hl-${k}">${k === 'karte' ? '🃏 Karte' : TYPES[k].icon + ' ' + TYPES[k].label}</button>`).join('');
  }

  function currentSection(sel) {
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const n = sel.getRangeAt(0).startContainer;
    const el = (n.nodeType === 1 ? n : n.parentElement);
    return el && el.closest('article.skript section[data-tid]');
  }

  function act(type) {
    const sel = window.getSelection(); const sec = currentSection(sel);
    if (!sec) return;
    const text = norm(sel.toString()).slice(0, 1500);
    if (text.length < 2) return;
    const t = LP.db.get(sec.dataset.tid);
    sel.removeAllRanges(); bar.hidden = true;
    if (type === 'karte') { LP.forge.open({ back: text, gebiet: t.gebiet, topic: t.id, fromText: text }); return; }
    LP.db.put({ id: 'M:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: 'mark', type, text,
      topic: t.id, fach: t.fach, gebiet: t.gebiet, note: '', done: false, createdAt: Date.now(), v: 2 });
    LP.app.rerender();
    LP.app.toast(TYPES[type].label + ' markiert.');
  }

  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    const sec = currentSection(sel);
    if (!sec || norm(sel.toString()).length < 2) { bar.hidden = true; return; }
    if (mode() !== 'auswahl' && !touch()) return; // am PC markiert der feste Stift beim Loslassen der Maus
    fillBar();
    const r = sel.getRangeAt(0).getBoundingClientRect();
    bar.hidden = false;
    if (window.innerWidth >= 700) { bar.style.top = Math.max(60, r.top - 48) + 'px'; bar.style.left = Math.max(8, Math.min(window.innerWidth - 640, r.left)) + 'px'; }
    else { bar.style.top = ''; bar.style.left = ''; }
  });
  // Fester Stift am PC: Auswahl ist fertig, sobald die Maustaste losgelassen wird
  document.addEventListener('mouseup', e => {
    if (touch() || mode() === 'auswahl' || (e.target.closest && e.target.closest('#seltools, dialog'))) return;
    setTimeout(() => { if (currentSection(window.getSelection())) act(mode()); }, 30);
  });
  // mousedown statt click, damit die Auswahl beim Tippen nicht verloren geht
  bar.addEventListener('mousedown', e => e.preventDefault());
  bar.addEventListener('click', e => { const b = e.target.closest('[data-mark-type]'); if (b) act(b.dataset.markType); });

  // Antippen einer Markierung im Skript: entfernen
  document.addEventListener('click', e => {
    const mk = e.target.closest('mark[data-mark]'); if (!mk) return;
    if (!window.getSelection().isCollapsed) return;
    const m = LP.db.get(mk.dataset.mark); if (!m) return;
    if (confirm(`Markierung „${TYPES[m.type].label}“ entfernen?`)) { LP.db.remove(m.id); LP.app.rerender(); }
  });

  // Frühere gelbe „Wichtig“-Markierungen (vor den Farbstiften) bleiben gelb: Typ „wichtig“ ohne v:2 ⇒ „grund“ (gelb)
  function migrate() {
    let n = 0;
    LP.db.all('mark').forEach(m => { if (m.type === 'wichtig' && m.v !== 2) { m.type = 'grund'; m.v = 2; LP.db.put(m, { silent: true }); n++; } });
    return n;
  }

  LP.marks = { TYPES, apply, migrate, highlight, mode, setMode: m => { localStorage.setItem('lp.markmode', m); drawModes(); } };
})(window.LP);

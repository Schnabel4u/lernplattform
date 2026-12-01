/* Markierungen im Skript: Textstelle auswählen, dann als „Wichtig“, „Nachfrage“ oder „Für Mindmap“ speichern.
   Gespeichert wird der markierte Wortlaut samt Überschrift, unter der er steht. Die Originaldatei bleibt unverändert. */
window.LP = window.LP || {};
(function (LP) {
  const TYPES = {
    wichtig: { label: 'Wichtig', icon: '★' },
    frage: { label: 'Nachfrage', icon: '?' },
    mindmap: { label: 'Für Mindmap', icon: '◆' }
  };
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();

  // Sucht den Wortlaut im Abschnitt (auch über Fettdruck o. Ä. hinweg) und umschließt ihn mit <mark>.
  function highlight(root, m) {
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
  }

  // ---- Werkzeugleiste bei Textauswahl
  const bar = document.createElement('div');
  bar.id = 'seltools'; bar.hidden = true;
  bar.innerHTML = Object.keys(TYPES).map(k => `<button data-mark-type="${k}" class="hl-${k}">${TYPES[k].icon} ${TYPES[k].label}</button>`).join('');
  document.body.appendChild(bar);

  function currentSection(sel) {
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const n = sel.getRangeAt(0).startContainer;
    const el = (n.nodeType === 1 ? n : n.parentElement);
    return el && el.closest('article.skript section[data-tid]');
  }
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    const sec = currentSection(sel);
    if (!sec || norm(sel.toString()).length < 2) { bar.hidden = true; return; }
    const r = sel.getRangeAt(0).getBoundingClientRect();
    bar.hidden = false;
    if (window.innerWidth >= 700) { bar.style.top = Math.max(60, r.top - 48) + 'px'; bar.style.left = Math.max(8, Math.min(window.innerWidth - 380, r.left)) + 'px'; }
    else { bar.style.top = ''; bar.style.left = ''; }
  });
  // mousedown statt click, damit die Auswahl beim Tippen nicht verloren geht
  bar.addEventListener('mousedown', e => e.preventDefault());
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-mark-type]'); if (!b) return;
    const sel = window.getSelection(); const sec = currentSection(sel);
    if (!sec) return;
    const text = norm(sel.toString()).slice(0, 1500);
    const t = LP.db.get(sec.dataset.tid);
    LP.db.put({ id: 'M:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: 'mark', type: b.dataset.markType, text,
      topic: t.id, fach: t.fach, gebiet: t.gebiet, note: '', done: false, createdAt: Date.now() });
    sel.removeAllRanges(); bar.hidden = true;
    LP.app.rerender();
    LP.app.toast(TYPES[b.dataset.markType].label + ' markiert.');
  });
  // Antippen einer Markierung im Skript: entfernen
  document.addEventListener('click', e => {
    const mk = e.target.closest('mark[data-mark]'); if (!mk) return;
    if (!window.getSelection().isCollapsed) return;
    const m = LP.db.get(mk.dataset.mark); if (!m) return;
    if (confirm(`Markierung „${TYPES[m.type].label}“ entfernen?`)) { LP.db.remove(m.id); LP.app.rerender(); }
  });

  LP.marks = { TYPES, apply, highlight };
})(window.LP);

/* Mindmap aus der Gliederung eines Skriptkapitels. Im Abdeckmodus sind die Unterpunkte verdeckt:
   erst selbst überlegen, dann antippen und aufdecken. */
window.LP = window.LP || {};
LP.MINDMAP_WERKSTATT = 'https://claude.ai/artifact/MpzUnURWj3ZofakcXq1tTN';
(function (LP) {
  const W = 230, GAPX = 46, GAPY = 12, LINE = 17, PAD = 10, CH = 30;

  function wrap(text, max) {
    const words = text.split(/\s+/); const lines = []; let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; }
      else cur = (cur + ' ' + w).trim();
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 5);
  }

  function build(rootId) {
    const topics = LP.db.all('topic');
    const kids = new Map();
    topics.forEach(t => { if (!kids.has(t.parent)) kids.set(t.parent, []); kids.get(t.parent).push(t); });
    // „Für Mindmap“-Markierungen aus dem Skript als eigene ◆-Punkte unter ihrer Überschrift
    LP.db.all('mark').filter(m => m.type === 'mindmap' && !m.done).forEach(m => {
      if (!kids.has(m.topic)) kids.set(m.topic, []);
      kids.get(m.topic).push({ id: m.id, title: '◆ ' + (m.text.length > 140 ? m.text.slice(0, 140) + ' …' : m.text), parent: m.topic, order: 1e9 + m.createdAt, isMark: true });
    });
    kids.forEach(a => a.sort((x, y) => x.order - y.order));
    const mk = (t, d) => ({ t, d, children: (kids.get(t.id) || []).map(c => mk(c, d + 1)) });
    const root = LP.db.get(rootId);
    return root ? mk(root, 0) : null;
  }

  // open: Set der aufgedeckten Knoten-IDs (deren Kinder sichtbar sind)
  function render(container, rootId, opts) {
    const tree = build(rootId);
    if (!tree) { container.innerHTML = '<p class="muted">Kapitel nicht gefunden.</p>'; return; }
    const open = opts.open, unsure = opts.unsure || {}, selected = opts.selected;
    if (container.clientWidth < 640) return renderOutline(container, tree, open, unsure, selected);
    let y = 0;
    const nodes = [], links = [];
    (function layout(n) {
      n.lines = wrap(n.t.title, CH);
      n.h = n.lines.length * LINE + PAD * 2 - 4;
      n.x = n.d * (W + GAPX);
      n.visibleKids = open.has(n.t.id) ? n.children : [];
      if (!n.visibleKids.length) { n.y = y; y += n.h + GAPY; }
      else {
        n.visibleKids.forEach(layout);
        n.y = n.visibleKids[0].y; // oben ausgerichtet, damit die Wurzel ohne Scrollen sichtbar ist
        if (n.y + n.h + GAPY > y) y = n.y + n.h + GAPY;
      }
      nodes.push(n);
      n.visibleKids.forEach(c => links.push([n, c]));
    })(tree);
    const width = Math.max(...nodes.map(n => n.x + W)) + 20, height = y + 10;
    let s = `<svg class="mm" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;
    for (const [a, b] of links) {
      const x1 = a.x + W, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2;
      s += `<path class="mm-link" d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`;
    }
    for (const n of nodes) {
      const hidden = n.children.length && !open.has(n.t.id);
      const cls = ['mm-node', 'd' + Math.min(n.d, 3), n.t.isMark ? 'mark' : '', unsure[n.t.id] ? 'unsure' : '', selected === n.t.id ? 'sel' : '', hidden ? 'closed' : ''].join(' ');
      s += `<g class="${cls}" data-act="mm-node" data-id="${n.t.id}" transform="translate(${n.x},${n.y})">`;
      s += `<rect width="${W}" height="${n.h}" rx="8"/>`;
      n.lines.forEach((l, i) => { s += `<text x="${PAD}" y="${PAD + 12 + i * LINE}">${LP.esc(l)}</text>`; });
      if (hidden) s += `<g class="mm-badge"><circle cx="${W}" cy="${n.h / 2}" r="11"/><text x="${W}" y="${n.h / 2 + 4}" text-anchor="middle">+${n.children.length}</text></g>`;
      if (unsure[n.t.id]) s += `<text class="mm-flag" x="${W - 18}" y="16">⚑</text>`;
      s += '</g>';
    }
    s += '</svg>';
    container.innerHTML = s;
    return { total: countAll(tree) };
  }
  // Schmale Bildschirme (Handy): dieselbe Mindmap als eingerückter Baum von oben nach unten
  function renderOutline(container, tree, open, unsure, selected) {
    const node = n => {
      const hidden = n.children.length && !open.has(n.t.id);
      const cls = ['mo-node', 'd' + Math.min(n.d, 3), n.t.isMark ? 'mark' : '', unsure[n.t.id] ? 'unsure' : '', selected === n.t.id ? 'sel' : '', hidden ? 'closed' : ''].join(' ');
      let h = `<li><div class="${cls}" data-act="mm-node" data-id="${n.t.id}">${LP.esc(n.t.title)}${hidden ? `<b class="mo-badge">+${n.children.length}</b>` : ''}${unsure[n.t.id] ? ' <span class="mm-flag">⚑</span>' : ''}</div>`;
      if (!hidden && n.children.length) h += '<ul>' + n.children.map(node).join('') + '</ul>';
      return h + '</li>';
    };
    container.innerHTML = '<ul class="mo">' + node(tree) + '</ul>';
    return { total: countAll(tree) };
  }
  function countAll(n) { return 1 + n.children.reduce((a, c) => a + countAll(c), 0); }

  function allIds(rootId) { const t = build(rootId); const out = []; (function w(n) { if (n.children.length) out.push(n.t.id); n.children.forEach(w); })(t); return out; }

  // Gliederung im Textformat der Mindmap-Werkstatt (zwei Leerzeichen Einrückung pro Ebene)
  const plain = t => String(t || '').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
  function toText(rootId) {
    const t = build(rootId); if (!t) return '';
    const lines = [];
    (function w(n, d) { n.children.forEach(c => { lines.push('  '.repeat(d) + plain(c.t.isMark ? c.t.title.replace(/^◆\s*/, '') : c.t.title)); w(c, d + 1); }); })(t, 0);
    return lines.join('\n');
  }
  // Skripttext des Kapitels (alle Abschnitte mit Überschrift) als Material für den KI-Check
  function toSource(rootId) {
    const t = build(rootId); if (!t) return '';
    const out = [];
    (function w(n, d) { if (!n.t.isMark) { out.push('#'.repeat(Math.min(d + 1, 6)) + ' ' + n.t.title); if (n.t.text) out.push(n.t.text); } n.children.forEach(c => w(c, d + 1)); })(t, 0);
    return out.join('\n\n');
  }

  LP.mindmap = { render, allIds, build, toText, toSource };
})(window.LP);

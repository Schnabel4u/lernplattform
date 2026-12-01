/* Kleiner Markdown-Leser für Skripte, Karten und Fälle (Überschriften, Absätze, Listen, Tabellen, Zitate). */
window.LP = window.LP || {};
(function (LP) {
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]); }

  function inline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*(?![\s*])([^*]+?)\*(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/^⚠/, '<span class="warn">⚠</span>');
    return s;
  }

  const LIST = /^\s*([-*+]|\d+[.)])\s+/;
  const isBlank = l => /^\s*$/.test(l);

  function list(lines) {
    const items = [];
    for (const l of lines) {
      if (isBlank(l)) continue;
      const m = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
      if (m) items.push({ ind: m[1].replace(/\t/g, '    ').length, ord: /\d/.test(m[2]), text: m[3] });
      else if (items.length) items[items.length - 1].text += ' ' + l.trim();
    }
    let html = '';
    const stack = [];
    for (const it of items) {
      while (stack.length && it.ind < stack[stack.length - 1].ind) html += '</li></' + (stack.pop().ord ? 'ol' : 'ul') + '>';
      if (!stack.length || it.ind > stack[stack.length - 1].ind) { stack.push({ ind: it.ind, ord: it.ord }); html += it.ord ? '<ol>' : '<ul>'; }
      else html += '</li>';
      html += '<li>' + inline(it.text);
    }
    while (stack.length) html += '</li></' + (stack.pop().ord ? 'ol' : 'ul') + '>';
    return html;
  }

  function table(rows) {
    const cells = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
    let head = null, body = rows;
    if (rows.length > 1 && /^\s*\|?\s*:?-{2,}/.test(rows[1])) { head = cells(rows[0]); body = rows.slice(2); }
    let h = '<div class="tbl"><table>';
    if (head) h += '<thead><tr>' + head.map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead>';
    h += '<tbody>' + body.map(r => '<tr>' + cells(r).map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    return h;
  }

  function render(md, opts) {
    opts = opts || {};
    const shift = opts.shift || 0;
    const lines = String(md || '').replace(/\r/g, '').split('\n');
    const out = [];
    let i = 0, m;
    while (i < lines.length) {
      const line = lines[i];
      if (isBlank(line)) { i++; continue; }
      if (/^```/.test(line)) {
        const buf = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
        i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
      }
      if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
        const l = Math.min(6, m[1].length + shift);
        out.push('<h' + l + '>' + inline(m[2]) + '</h' + l + '>'); i++; continue;
      }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (/^\s*\|/.test(line)) {
        const rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
        out.push(table(rows)); continue;
      }
      if (/^\s*>/.test(line)) {
        const buf = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
        out.push('<blockquote>' + render(buf.join('\n'), opts) + '</blockquote>'); continue;
      }
      if (LIST.test(line)) {
        const buf = [];
        while (i < lines.length && (LIST.test(lines[i]) || /^\s+\S/.test(lines[i]) ||
          (isBlank(lines[i]) && i + 1 < lines.length && (LIST.test(lines[i + 1]) || /^\s{2,}\S/.test(lines[i + 1]))))) buf.push(lines[i++]);
        out.push(list(buf)); continue;
      }
      const buf = [];
      while (i < lines.length && !isBlank(lines[i]) && !/^#{1,6}\s/.test(lines[i]) && !LIST.test(lines[i]) &&
        !/^\s*\|/.test(lines[i]) && !/^\s*>/.test(lines[i]) && !/^```/.test(lines[i])) buf.push(lines[i++]);
      out.push('<p>' + buf.map(l => inline(l.trim()) + (/ {2}$/.test(l) ? '<br>' : '')).join(' ') + '</p>');
    }
    return out.join('\n');
  }

  LP.esc = esc;
  LP.md = render;
  LP.mdInline = inline;
})(window.LP);

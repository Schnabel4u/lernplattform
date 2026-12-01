/* Einlesen der eigenen Markdown-Dateien: Skripte -> Themenbaum, RemNote-Karten -> Karten, Fallsammlungen -> Fälle.
   Die Originaldateien werden nur gelesen, nie verändert. Alles bleibt im Browser. */
window.LP = window.LP || {};
(function (LP) {
  LP.FAECHER = [
    { id: 'ipr', name: 'IPR', gebiete: [
      { id: 'ipr-grundlagen', name: 'Grundlagen IPR/IZPR' },
      { id: 'ipr-1', name: 'IPR I – Familie und Erbe' },
      { id: 'ipr-2', name: 'IPR II – Rom-VOen, Sachenrecht' },
      { id: 'ipr-cisg', name: 'CISG' },
      { id: 'ipr-izpr', name: 'Vertiefung IZPR' }
    ] },
    { id: 'ar', name: 'Arbeitsrecht', gebiete: [
      { id: 'ar-indar', name: 'Individualarbeitsrecht' },
      { id: 'ar-betrvr', name: 'Betriebsverfassungsrecht' },
      { id: 'ar-arbgv', name: 'Arbeitsgerichtsverfahren' },
      { id: 'ar-koal', name: 'Koalitions-, Tarif-, Arbeitskampfrecht' }
    ] }
  ];
  LP.fach = id => LP.FAECHER.find(f => f.id === id);
  LP.gebiet = id => { for (const f of LP.FAECHER) for (const g of f.gebiete) if (g.id === id) return g; return null; };
  LP.gebietFach = id => (id || '').split('-')[0];

  // ---- Hilfsfunktionen
  function hash(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  LP.hash = hash;

  function sourceKey(name) { return name.replace(/\.md$/i, '').replace(/^\d{4}-\d{2}-\d{2}_/, ''); }
  function displayName(key) { return key.replace(/^(IPR|Arbeitsrecht)_/, '').replace(/[-_]+/g, ' ').trim(); }

  const NAME_RULES = {
    ipr: [[/Skript-0|Grundlagen/i, 'ipr-grundlagen'], [/Skript-1|IPR-I-/i, 'ipr-1'], [/Skript-2|IPR-II/i, 'ipr-2'], [/Skript-3|CISG/i, 'ipr-cisg'], [/Skript-4|IZPR/i, 'ipr-izpr']],
    ar: [[/IndAR|Skript0/i, 'ar-indar'], [/BetrVerf|Mitbestimmung|Skript1/i, 'ar-betrvr'], [/ArbGG|ArbGV|KSchK|Skript2/i, 'ar-arbgv'], [/Koal|Tarif|Skript3/i, 'ar-koal']]
  };
  const TEXT_RULES = {
    ipr: [[/\bIPR II\b|Rom[ -]I|Rom[ -]II|Sachenrecht|Schuldverh|Gesellschaftsrecht/i, 'ipr-2'], [/\bIPR I\b|Famil|Erb|Ehe|Unterhalt|Elterlich|Abstammung|Adoption|Kind/i, 'ipr-1'],
      [/CISG|UN-Kauf/i, 'ipr-cisg'], [/IZPR|HAVÜ|Vertiefung/i, 'ipr-izpr'], [/Grundl|Allgemein/i, 'ipr-grundlagen']],
    ar: [[/Betriebsverfass|BetrVerf|Mitbestimm/i, 'ar-betrvr'], [/Arbeitsgericht|ArbGG|ArbGV|Kündigungsschutzklage/i, 'ar-arbgv'],
      [/Koalition|Tarif|Arbeitskampf|Streik/i, 'ar-koal'], [/Individual|IndAR/i, 'ar-indar']]
  };
  function ruleMatch(rules, s) { for (const [re, id] of rules) if (re.test(s)) return id; return null; }
  function gebietFromText(fach, s) { return TEXT_RULES[fach] ? ruleMatch(TEXT_RULES[fach], s || '') : null; }

  function guess(name, path, text) {
    const p = (path || '') + '/' + name;
    let fach = /IPR/i.test(p) ? 'ipr' : /Arbeitsrecht/i.test(p) ? 'ar' : (LP.ui && LP.ui.fach !== 'alle' ? LP.ui.fach : 'ipr');
    let art = 'skript';
    if (/Karten|Karteikarten/i.test(p)) art = 'karten';
    else if (/Fall|Faelle|Fälle/i.test(name)) art = 'faelle';
    else if (/Skript|Ergaenzung/i.test(p)) art = 'skript';
    else if (text && (text.match(/→|>>>/g) || []).length > 20) art = 'karten';
    const gebiet = ruleMatch(NAME_RULES[fach], name) || gebietFromText(fach, name) || LP.fach(fach).gebiete[0].id;
    const skip = /(^|\/)_Inhalt\.md$|Lernplan|Markierungssystem|Lernmaterial-Uebersicht|Examensstoff|1_Uni-Unterlagen|LIESMICH/i.test(p) || !/\.md$/i.test(name);
    return { fach, art, gebiet, include: !skip };
  }

  // ---- Skript -> Themenbaum
  function parseSkript(text, src) {
    const lines = text.replace(/\r/g, '').split('\n');
    const heads = [];
    let inCode = false;
    lines.forEach((l, i) => {
      if (/^```/.test(l)) inCode = !inCode;
      const m = !inCode && l.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
      if (m) heads.push({ level: m[1].length, title: m[2].trim(), line: i });
    });
    const rootId = 'T:' + hash(src.key + '|');
    const root = { id: rootId, kind: 'topic', source: src.id, fach: src.fach, gebiet: src.gebiet, parent: null, level: 0, order: 0, title: src.name, text: '' };
    const topics = [root];
    let firstIdx = 0;
    const lvl1 = heads.filter(h => h.level === 1);
    if (heads.length && heads[0].level === 1 && lvl1.length === 1) {
      root.title = heads[0].title; root.text = sliceText(lines, heads[0].line + 1, heads[1] ? heads[1].line : lines.length); firstIdx = 1;
    } else root.text = sliceText(lines, 0, heads.length ? heads[0].line : lines.length);
    const stack = [{ level: 0, node: root, path: '' }];
    const seen = {};
    for (let k = firstIdx; k < heads.length; k++) {
      const h = heads[k];
      while (stack.length > 1 && stack[stack.length - 1].level >= h.level) stack.pop();
      const parent = stack[stack.length - 1];
      let path = parent.path + '>' + h.title;
      seen[path] = (seen[path] || 0) + 1;
      if (seen[path] > 1) path += '#' + seen[path];
      const node = { id: 'T:' + hash(src.key + '|' + path), kind: 'topic', source: src.id, fach: src.fach, gebiet: src.gebiet,
        parent: parent.node.id, level: stack.length, order: topics.length, title: h.title,
        text: sliceText(lines, h.line + 1, heads[k + 1] ? heads[k + 1].line : lines.length) };
      topics.push(node);
      stack.push({ level: h.level, node, path });
    }
    // Kapitel = direkte Kinder der Datei (oder die Datei selbst, wenn sie keine Unterpunkte hat)
    const kids = topics.filter(t => t.parent === rootId);
    if (kids.length) kids.forEach(t => { t.chapter = true; }); else root.chapter = true;
    return topics;
  }
  function sliceText(lines, a, b) { return lines.slice(a, b).join('\n').trim(); }

  // ---- RemNote-Karten
  function parseKarten(text, src) {
    const lines = text.replace(/\r/g, '').split('\n').map(l => l.replace(/\t/g, '    '));
    const cards = [];
    const stack = [];
    const seen = {};
    const indentOf = l => l.match(/^ */)[0].length;
    const strip = l => l.trim().replace(/^[-*]\s+/, '');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim() || /^#/.test(l.trim())) { if (/^#/.test(l.trim())) { stack.length = 0; stack[0] = l.trim().replace(/^#+\s*/, ''); } continue; }
      const ind = indentOf(l), lvl = Math.round(ind / 4);
      const t = strip(l);
      let front = null, back = '';
      if (/>>>\s*$/.test(t)) {
        front = t.replace(/\s*>>>\s*$/, '');
        const buf = [];
        while (i + 1 < lines.length && (!lines[i + 1].trim() ? false : indentOf(lines[i + 1]) > ind)) {
          i++;
          const rel = Math.max(0, indentOf(lines[i]) - ind - 4);
          buf.push(' '.repeat(rel) + '- ' + strip(lines[i]));
        }
        back = buf.join('\n');
      } else if (t.includes('→')) {
        const k = t.indexOf('→');
        front = t.slice(0, k).trim(); back = t.slice(k + 1).trim();
      } else {
        stack.length = lvl; stack[lvl] = t; continue;
      }
      if (!front) continue;
      const path = stack.slice(0, lvl).filter(Boolean);
      let key = src.key + '|' + front;
      seen[key] = (seen[key] || 0) + 1;
      if (seen[key] > 1) key += '#' + seen[key];
      cards.push({ id: 'C:' + hash(key), kind: 'card', source: src.id, fach: src.fach, gebiet: src.gebiet, path, front, back, order: cards.length, emptyBack: !back });
    }
    return cards;
  }

  // ---- Fallsammlungen (Sachverhalte vorne, Lösungen hinten, Zuordnung über die Nummer)
  function parseFaelle(text, src) {
    const lines = text.replace(/\r/g, '').split('\n');
    const heads = [];
    lines.forEach((l, i) => { const m = l.match(/^(#{1,6})\s+(.*)$/); if (m) heads.push({ level: m[1].length, title: m[2].trim(), line: i }); });
    const numOf = t => { const m = t.match(/(?:Nr\.|Fall)\s*(\d+)/i); return m ? parseInt(m[1], 10) : null; };
    const bIdx = heads.findIndex(h => h.level <= 2 && /lösung/i.test(h.title) && !/^so\b/i.test(h.title));
    const boundary = bIdx >= 0 ? heads[bIdx].line : lines.length;
    const endOf = (k) => { const h = heads[k]; for (let j = k + 1; j < heads.length; j++) if (heads[j].level <= h.level) return heads[j].line; return lines.length; };
    const cases = new Map();
    let area = null;
    const firstNum = pred => { const h = heads.find(x => x.level >= 3 && pred(x) && numOf(x.title) != null); return h ? h.level : 3; };
    const caseLevel = firstNum(x => x.line < boundary);
    const solLevel = firstNum(x => x.line > boundary);
    heads.forEach((h, k) => {
      if (h.line >= boundary) return;
      if (h.level <= 2) { area = gebietFromText(src.fach, h.title); return; }
      if (h.level !== caseLevel) return;
      const n = numOf(h.title);
      if (n == null || cases.has(n)) return;
      cases.set(n, { nr: n, title: h.title, sv: sliceText(lines, h.line + 1, endOf(k)), loesung: '', meta: {}, gebiet: area || src.gebiet, gebietSicher: !!area });
    });
    let stop = false;
    heads.forEach((h, k) => {
      if (stop || h.line < boundary || k === bIdx) return;
      if (h.level <= 2 && /Teil C|Übersicht|Register|Zuordnung/i.test(h.title)) { stop = true; return; }
      if (h.level !== solLevel) return;
      const n = numOf(h.title);
      const c = n != null && cases.get(n);
      if (!c || c.loesung) return;
      let body = sliceText(lines, h.line + 1, endOf(k));
      const meta = {};
      body = body.replace(/^\s*-\s*\*\*(Quelle|Gebiet|Verortung):\*\*\s*(.*)$/gim, (all, key, val) => { meta[key.toLowerCase()] = val.trim(); return ''; }).trim();
      c.loesung = body; c.meta = meta; c.solTitle = h.title;
      if (meta.gebiet) {
        // z. B. "IZPR, IPR I – Erbrecht": vor dem Gedankenstrich stehen die Gebiete, das erste ist das Hauptgebiet
        const list = [...new Set(meta.gebiet.split('–')[0].split(',').map(x => gebietFromText(src.fach, x.trim())).filter(Boolean))];
        if (list.length) { c.gebiet = list[0]; c.gebieteAlle = list; c.gebietSicher = true; }
      }
    });
    return [...cases.values()].map((c, i) => Object.assign(c, { id: 'F:' + hash(src.key + '|' + c.nr), kind: 'case', source: src.id, fach: src.fach, order: i }));
  }

  // ---- Import in den Speicher (ersetzt eine frühere Fassung derselben Datei, Lernstand bleibt erhalten)
  function importFile(file) {
    const key = sourceKey(file.name);
    const src = { id: 'S:' + hash(key), kind: 'source', key, name: displayName(key), file: file.name, art: file.art, fach: file.fach, gebiet: file.gebiet, importedAt: Date.now() };
    let items;
    if (file.art === 'karten') items = parseKarten(file.text, src);
    else if (file.art === 'faelle') items = parseFaelle(file.text, src);
    else items = parseSkript(file.text, src);
    const kind = items.length ? items[0].kind : null;
    const newIds = new Set(items.map(x => x.id));
    for (const k of ['topic', 'card', 'case']) LP.db.all(k).forEach(r => { if (r.source === src.id && !newIds.has(r.id)) LP.db.remove(r.id); });
    src.count = items.length;
    src.warnings = file.art === 'karten' ? items.filter(c => c.emptyBack).length : 0;
    LP.db.put(src, { silent: true });
    items.forEach(it => LP.db.put(it, { silent: true }));
    return { src, count: items.length, kind };
  }

  function removeSource(id) {
    for (const k of ['topic', 'card', 'case']) LP.db.all(k).forEach(r => { if (r.source === id) LP.db.remove(r.id); });
    LP.db.remove(id);
  }

  LP.importer = { guess, parseSkript, parseKarten, parseFaelle, importFile, removeSource, gebietFromText, sourceKey };
})(window.LP);

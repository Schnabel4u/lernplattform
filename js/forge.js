/* Kartenschmiede: eigene Karte aus einer Skriptstelle anlegen oder vorhandene Karte bearbeiten,
   mit Dublettenprüfung gegen alle Karten (auch ruhende). Außerdem: Vorschläge aus dem ruhenden Bestand
   nach einer schwachen Mindmap oder einem schwachen Fall. */
(function (LP) {
  const A = LP.app, S = A.S, esc = LP.esc;
  const norm = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const STOP = new Set('aber alle allem allen aller alles also auch auf aus bei beim bereits bzw dabei damit dann darf darum dass davon dem den denen der deren des dessen die dies diese diesem diesen dieser dieses doch dort durch eine einem einen einer eines etwa fuer gegen hat haben hier ihre im in ist kann keine kein koennen muss nach nicht noch nur oder ohne sein seine sich sind so soll sowie ueber um und unter vom von vor wann war was weil wenn werden wer wie wird wo zu zum zur zwischen schon etwas immer weiter gilt fall faelle frage antwort'.split(' '));
  const tokens = s => new Set(norm(s).replace(/[^a-z0-9§ ]+/g, ' ').split(' ').filter(w => w.length >= 4 && !STOP.has(w)));

  let tokCache = null, tokFor = null;
  function cardTokens() {
    const c = A.cache();
    if (tokFor !== c) { tokCache = new Map(c.cards.map(k => [k.id, tokens(k.front + ' ' + k.back)])); tokFor = c; }
    return tokCache;
  }
  // Ähnliche Karten: Anteil gemeinsamer Fachwörter, bezogen auf die kleinere Wortmenge
  function similar(text, exceptId) {
    const a = tokens(text); if (a.size < 2) return [];
    const out = [];
    for (const [id, b] of cardTokens()) {
      if (id === exceptId || !b.size) continue;
      let inter = 0; for (const w of a) if (b.has(w)) inter++;
      const score = inter / Math.min(a.size, b.size);
      if (inter >= 3 && score >= 0.45) out.push({ id, score });
    }
    return out.sort((x, y) => y.score - x.score).slice(0, 4).map(x => LP.db.get(x.id)).filter(Boolean);
  }

  // ---- Dialog
  const dlg = document.createElement('dialog');
  dlg.id = 'forge';
  document.body.appendChild(dlg);
  let ctx = null, dupTimer = null;

  function open(o) {
    ctx = Object.assign({}, o);
    const card = o.cardId && LP.db.get(o.cardId);
    if (card) Object.assign(ctx, { front: card.front, back: card.back, gebiet: card.gebiet });
    const t = ctx.topic && LP.db.get(ctx.topic);
    const dormant = card && A.cardDormant(card);
    const src = card && LP.db.get(card.source);
    dlg.innerHTML = `<form method="dialog" class="forge">
      <h2>${card ? 'Karte bearbeiten' : '🃏 Neue Karte'}</h2>
      ${t ? `<p class="muted small">Aus: ${esc(t.title)}</p>` : ''}
      ${card && src && !String(src.id).startsWith('S:eigene') ? '<p class="muted small">Eingelesene Karte: Wenn du die Datei später neu einliest, wird diese Änderung überschrieben.</p>' : ''}
      <label>Frage<textarea id="fg-front" rows="2" placeholder="z. B. Def. Betrieb i. S. d. BetrVG?">${esc(ctx.front || '')}</textarea></label>
      <label>Antwort<textarea id="fg-back" rows="6">${esc(ctx.back || '')}</textarea></label>
      <label>Gebiet <select id="fg-gebiet">${A.gebietOptions(ctx.gebiet)}</select></label>
      ${dormant ? '<label><input type="checkbox" id="fg-activate" checked> in den Lernstapel aufnehmen</label>' : ''}
      <div id="fg-dups"></div>
      <div class="actions"><button type="button" class="btn primary" data-fg="save">${card ? 'Speichern' : 'Karte anlegen'}</button>
      <button type="button" class="btn ghost" data-fg="cancel">Abbrechen</button></div></form>`;
    dlg.showModal();
    setTimeout(() => { const f = dlg.querySelector(card ? '#fg-back' : '#fg-front'); f.focus(); }, 30);
    checkDups();
  }

  function checkDups() {
    const el = dlg.querySelector('#fg-dups'); if (!el) return;
    const text = dlg.querySelector('#fg-front').value + ' ' + dlg.querySelector('#fg-back').value;
    const list = similar(text, ctx.cardId);
    el.innerHTML = list.length ? `<div class="dups"><b>Ähnliche Karte schon vorhanden?</b>${list.map(k => {
      const s = LP.db.get(k.source);
      return `<div class="dup"><div><b>${LP.mdInline(k.front)}</b><br><small class="muted">${esc(s ? s.name : '')}${A.cardDormant(k) ? ' · ruht' : ''}</small></div>
        <div class="actions"><button type="button" class="btn small" data-fg="edit" data-id="${k.id}">Stattdessen diese bearbeiten</button>
        <button type="button" class="btn small ghost" data-fg="show" data-id="${k.id}">Im Deck zeigen</button></div></div>`;
    }).join('')}<p class="muted small">Passt keine davon, leg die neue Karte einfach an.</p></div>` : '';
  }

  dlg.addEventListener('input', () => { clearTimeout(dupTimer); dupTimer = setTimeout(checkDups, 350); });
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-fg]'); if (!b) return;
    const what = b.dataset.fg;
    if (what === 'cancel') { dlg.close(); return; }
    if (what === 'edit') { const keep = ctx; open({ cardId: b.dataset.id, topic: keep.topic }); return; }
    if (what === 'show') { const k = LP.db.get(b.dataset.id); dlg.close(); S.openCard = k.id; const h = '#/deck/' + k.source; if (location.hash === h) A.rerender(); else location.hash = h; return; }
    if (what === 'save') {
      const front = dlg.querySelector('#fg-front').value.trim(), back = dlg.querySelector('#fg-back').value.trim(), gebiet = dlg.querySelector('#fg-gebiet').value;
      if (!front) { dlg.querySelector('#fg-front').focus(); return; }
      if (ctx.cardId) {
        const k = LP.db.get(ctx.cardId); k.front = front; k.back = back; k.gebiet = gebiet; LP.db.put(k);
        const act = dlg.querySelector('#fg-activate'); if (act && act.checked) A.setSt('card', k.id, { activated: true });
        A.invalidate(); A.toast('Karte gespeichert.');
      } else {
        const t = ctx.topic && LP.db.get(ctx.topic);
        const ch = t && A.cache().chapterOf.get(t.id);
        const path = [ch && ch !== t.id ? (LP.db.get(ch) || {}).title : null, t ? t.title : null].filter(Boolean);
        A.makeOwnCard(front, back, gebiet, path.length ? path : ['Eigene Karten'], ctx.topic);
        A.toast('Karte angelegt. Sie kommt als neue Karte in deinen Lernstapel.');
      }
      if (ctx.onSaved) ctx.onSaved();
      dlg.close(); A.rerender();
    }
  });

  // ---- Vorschläge aus dem ruhenden Bestand
  function suggest(terms, gebiet, reason) {
    const kw = new Set(); terms.forEach(t => tokens(String(t).replace(/^[\d.]+\s+/, '')).forEach(w => kw.add(w)));
    if (!kw.size) return false;
    const res = [];
    for (const k of A.cache().cards) {
      if (!A.cardDormant(k)) continue;
      if (gebiet && LP.gebietFach(k.gebiet) !== LP.gebietFach(gebiet)) continue;
      const head = tokens(k.front + ' ' + k.path.join(' ')), body = cardTokens().get(k.id) || new Set();
      let score = 0; for (const w of kw) { if (head.has(w)) score += 2; else if (body.has(w)) score += 1; }
      if (k.gebiet === gebiet) score += 1;
      if (score >= 4) res.push({ k, score });
    }
    if (!res.length) return false;
    S.suggest = { reason, ids: res.sort((a, b) => b.score - a.score).slice(0, 12).map(x => x.k.id) };
    location.hash = '#/vorschlaege';
    return true;
  }

  A.views.vorschlaege = () => {
    const sg = S.suggest;
    if (!sg || !sg.ids.length) return '<p>Keine Vorschläge.</p><a class="btn" href="#/heute">Zu „Heute“</a>';
    return `<h1>Passende Karten aus deinem Bestand</h1>
      <p class="muted">Nach ${esc(sg.reason)} hat die App diese ruhenden Karten gefunden, die zum Thema passen könnten. Hak an, was du wiederholen willst. Nur die kommen in den Lernstapel.</p>
      ${sg.ids.map(id => { const k = LP.db.get(id); if (!k) return ''; const s = LP.db.get(k.source);
        return `<label class="sugg"><input type="checkbox" value="${id}"><span><b>${LP.mdInline(k.front)}</b><br><small class="muted">${esc(s ? s.name : '')} · ${esc(k.path.join(' › '))}</small></span></label>`; }).join('')}
      <div class="actions"><button class="btn primary" data-act="sugg-take">Ausgewählte in den Lernstapel</button><a class="btn ghost" href="#/heute">Keine davon</a></div>`;
  };
  A.A['sugg-take'] = () => {
    const ids = [...document.querySelectorAll('.sugg input:checked')].map(i => i.value);
    ids.forEach(id => A.setSt('card', id, { activated: true }));
    S.suggest = null;
    A.toast(ids.length ? ids.length + ' Karte(n) im Lernstapel.' : 'Nichts übernommen.');
    location.hash = '#/heute';
  };

  LP.forge = { open, suggest, similar };
})(window.LP);

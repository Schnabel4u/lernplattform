/* Wiederholungslogik (angelehnt an SM-2, wie bei klassischen Karteikarten-Programmen).
   Noten: 1 = Nochmal, 2 = Schwer, 3 = Gut, 4 = Leicht.
   Gilt für Karten, Mindmaps und Fälle; nur die Startabstände unterscheiden sich. */
window.LP = window.LP || {};
(function (LP) {
  const DAY = 86400000;
  function startOfDay(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function endOfDay(t) { return startOfDay(t) + DAY - 1; }

  const PROFILE = {
    card: { first: [0, 1, 1, 3], second: [0, 2, 3, 5], relearnMin: 10 },
    mm:   { first: [1, 2, 3, 5], second: [1, 4, 6, 10], relearnMin: 0 },
    case: { first: [2, 4, 7, 14], second: [2, 7, 14, 30], relearnMin: 0 }
  };

  // Berechnet den neuen Zustand, ohne den alten zu verändern.
  function next(st, grade, type, now) {
    now = now || Date.now();
    const p = PROFILE[type] || PROFILE.card;
    const s = Object.assign({ ease: 2.5, interval: 0, reps: 0, lapses: 0 }, st || {});
    let days;
    if (grade === 1) {
      s.lapses += 1; s.reps = 0;
      s.ease = Math.max(1.3, s.ease - 0.2);
      days = p.first[0];
    } else if (s.reps === 0) days = p.first[grade - 1];
    else if (s.reps === 1) days = p.second[grade - 1];
    else {
      const f = grade === 2 ? 1.2 : grade === 3 ? s.ease : s.ease * 1.3;
      days = Math.max(s.interval + 1, Math.round(s.interval * f));
    }
    if (grade === 2) s.ease = Math.max(1.3, s.ease - 0.15);
    if (grade === 4) s.ease = s.ease + 0.15;
    if (grade > 1) s.reps += 1;
    s.interval = days;
    s.last = now;
    s.due = days === 0 ? now + p.relearnMin * 60000 : startOfDay(now) + days * DAY;
    return s;
  }

  function label(days) {
    if (days === 0) return 'gleich nochmal';
    if (days === 1) return 'morgen';
    if (days < 31) return 'in ' + days + ' Tagen';
    if (days < 365) return 'in ' + Math.round(days / 30) + ' Mon.';
    return 'in ' + (days / 365).toFixed(1) + ' J.';
  }

  // "Kasten" 1–5 wie im klassischen Karteikasten, abgeleitet aus dem Abstand.
  function box(st) {
    if (!st || !st.reps) return 0;
    const i = st.interval || 0;
    return i < 2 ? 1 : i < 5 ? 2 : i < 14 ? 3 : i < 35 ? 4 : 5;
  }

  LP.srs = { next, label, box, startOfDay, endOfDay, DAY };
})(window.LP);

/* Synchronisierung über das eigene Dropbox-Konto (kostenlos, ohne eigenen Server).
   Die App legt in Dropbox nur einen eigenen App-Ordner an (Apps/<App-Name>) und schreibt dort zwei Dateien:
   inhalt.json.gz (Skripte, Karten, Fälle) und fortschritt.json.gz (Lernstand, Inbox, Statistik).
   Zusammenführen: Pro Eintrag gewinnt die jüngere Änderung. */
window.LP = window.LP || {};
(function (LP) {
  const LS = 'lp.sync';
  const BUCKETS = {
    inhalt: ['source', 'topic', 'card', 'case'],
    fortschritt: ['note', 'state', 'log', 'settings', 'mark', 'mmlink']
  };
  const bucketOf = kind => Object.keys(BUCKETS).find(b => BUCKETS[b].includes(kind));

  // Öffentliche Kennung der Dropbox-App „Lernplattform-Schwerpunkt“ (kein Geheimnis; Anmeldung läuft über PKCE)
  const APP_KEY = '94mg0huba8qcxf9';
  function cfg() { let c; try { c = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { c = {}; } if (!c.appKey) c.appKey = APP_KEY; return c; }
  function save(c) { localStorage.setItem(LS, JSON.stringify(c)); }
  function redirectUri() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
  function connected() { return !!cfg().refresh; }

  const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function connect(appKey) {
    if (!window.crypto || !crypto.subtle) throw new Error('Verbinden geht nur über die Internet-Adresse der App (https), nicht über eine lokal geöffnete Datei.');
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem('lp.verifier', verifier);
    const c = cfg(); c.appKey = appKey.trim(); save(c);
    const u = new URL('https://www.dropbox.com/oauth2/authorize');
    u.search = new URLSearchParams({ client_id: c.appKey, response_type: 'code', code_challenge: challenge,
      code_challenge_method: 'S256', token_access_type: 'offline', redirect_uri: redirectUri() }).toString();
    location.href = u.toString();
  }

  // Wird beim Start aufgerufen: Rückkehr von der Dropbox-Anmeldeseite abschließen.
  async function handleRedirect() {
    const q = new URLSearchParams(location.search);
    const code = q.get('code');
    if (!code) return false;
    history.replaceState(null, '', redirectUri() + location.hash);
    const verifier = sessionStorage.getItem('lp.verifier');
    const c = cfg();
    if (!verifier || !c.appKey) return false;
    const r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST',
      body: new URLSearchParams({ code, grant_type: 'authorization_code', code_verifier: verifier, client_id: c.appKey, redirect_uri: redirectUri() }) });
    if (!r.ok) throw new Error('Dropbox-Anmeldung fehlgeschlagen (' + r.status + ')');
    const j = await r.json();
    c.refresh = j.refresh_token; c.access = j.access_token; c.expires = Date.now() + (j.expires_in - 60) * 1000;
    save(c); sessionStorage.removeItem('lp.verifier');
    return true;
  }

  async function token() {
    const c = cfg();
    if (c.access && c.expires > Date.now()) return c.access;
    const r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST',
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.appKey }) });
    if (!r.ok) throw new Error('Dropbox-Zugang abgelaufen, bitte neu verbinden (' + r.status + ')');
    const j = await r.json();
    c.access = j.access_token; c.expires = Date.now() + (j.expires_in - 60) * 1000; save(c);
    return c.access;
  }

  async function gzip(str) { return new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); }
  async function gunzip(blob) { return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text(); }

  async function download(name) {
    const r = await fetch('https://content.dropboxapi.com/2/files/download', { method: 'POST',
      headers: { Authorization: 'Bearer ' + await token(), 'Dropbox-API-Arg': JSON.stringify({ path: '/' + name }) } });
    if (r.status === 409) return null; // Datei gibt es noch nicht
    if (!r.ok) throw new Error('Herunterladen fehlgeschlagen (' + r.status + ')');
    return JSON.parse(await gunzip(await r.blob()));
  }

  async function upload(name, records) {
    const r = await fetch('https://content.dropboxapi.com/2/files/upload', { method: 'POST',
      headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': JSON.stringify({ path: '/' + name, mode: 'overwrite', mute: true }) },
      body: await gzip(JSON.stringify({ v: 1, saved: Date.now(), records })) });
    if (!r.ok) throw new Error('Hochladen fehlgeschlagen (' + r.status + ')');
  }

  // Führt fremde Datensätze mit den eigenen zusammen. Gibt zurück, ob lokal etwas Neueres existiert.
  function merge(remoteRecords, bucket) {
    const remote = new Map((remoteRecords || []).map(r => [r.id, r]));
    let changedLocal = 0, needUpload = false;
    for (const r of remote.values()) {
      const l = LP.db.rawGet(r.id);
      if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) { LP.db.put(r, { keepTime: true, silent: true }); changedLocal++; }
    }
    for (const l of LP.db.raw()) {
      if (bucketOf(l.kind) !== bucket) continue;
      const r = remote.get(l.id);
      if (!r || (l.updatedAt || 0) > (r.updatedAt || 0)) { needUpload = true; break; }
    }
    return { changedLocal, needUpload };
  }

  let running = null;
  async function run() {
    if (!connected()) return { skipped: true };
    if (running) return running;
    running = (async () => {
      let changed = 0;
      for (const b of Object.keys(BUCKETS)) {
        const file = b + '.json.gz';
        const remote = await download(file);
        const res = merge(remote && remote.records, b);
        changed += res.changedLocal;
        if (res.needUpload || !remote) await upload(file, LP.db.raw().filter(r => bucketOf(r.kind) === b));
      }
      await LP.db.flush();
      const c = cfg(); c.last = Date.now(); c.error = null; save(c);
      return { changed };
    })();
    try { return await running; }
    catch (e) { const c = cfg(); c.error = e.message; save(c); throw e; }
    finally { running = null; }
  }

  function disconnect() { const c = cfg(); delete c.refresh; delete c.access; delete c.expires; delete c.last; save(c); }

  LP.sync = { connect, handleRedirect, run, connected, disconnect, cfg, redirectUri };
})(window.LP);

/* ============================================================
   HALID SHOP — cloud.js
   SYNCHRONISATION AUTOMATIQUE ENTRE APPAREILS
   ------------------------------------------------------------
   Principe : un espace de stockage en ligne gratuit sert de
   boîte aux lettres commune. Chaque appareil y dépose ses
   nouveautés dans SA propre case, et lit celles des autres.
   Personne n'écrase personne.

   Technologie : l'API REST de Firebase Realtime Database
   (offre gratuite, sans carte bancaire). Une simple adresse
   suffit, aucun identifiant à saisir.

   Organisation des données côté serveur :

     <adresse>/halid/boxes.json                 -> toutes les cases
     <adresse>/halid/boxes/<APPAREIL>.json      -> une case

   CE QUI EST ENVOYÉ : les données de gestion (comptes, rapports,
   caisse, transferts, manquants).
   CE QUI N'EST PAS ENVOYÉ : le mot de passe (jamais stocké en
   clair) ni les photos de profil (trop lourdes).

   L'adresse est le secret : elle ne doit être communiquée qu'aux
   appareils du propriétaire.
   ============================================================ */
(function () {
  'use strict';

  /* Une synchronisation automatique ne doit pas écrire sans arrêt. */
  const MIN_PUSH_INTERVAL_MS = 15 * 1000;
  const AUTO_REFRESH_MS = 90 * 1000;

  let running = false;
  let lastPush = 0;
  let lastResult = null;

  /* ---------------- Réglages enregistrés sur l'appareil ---------------- */

  function cfg(key, value) {
    try {
      if (value === undefined) return localStorage.getItem('halid_cloud_' + key);
      localStorage.setItem('halid_cloud_' + key, String(value));
    } catch (e) { /* stockage indisponible : sans conséquence */ }
    return null;
  }

  /** Nettoie l'adresse saisie : retire les espaces et la barre finale. */
  function normalizeUrl(raw) {
    if (!raw) return '';
    let u = String(raw).trim();
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u.replace(/\/+$/, '');
  }

  function getUrl() { return cfg('url') || ''; }

  function setUrl(raw) {
    const u = normalizeUrl(raw);
    cfg('url', u);
    return u;
  }

  function isConfigured() { return !!getUrl(); }

  function deviceId() {
    try { return HalidDB.syncDeviceId(); }
    catch (e) { return 'APP-INCONNU'; }
  }

  function pathFor(suffix) {
    return getUrl() + '/halid/' + suffix + '.json';
  }

  /* ---------------- Accès réseau ---------------- */

  async function httpJson(method, url, body) {
    const opts = {
      method: method,
      cache: 'no-store',
      headers: { 'Accept': 'application/json' }
    };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(url, opts);
    } catch (e) {
      // Échec réseau : le navigateur ne donne pas de détail exploitable.
      throw new Error('NETWORK');
    }

    if (res.status === 401 || res.status === 403) {
      throw new Error('REFUSE');
    }
    if (res.status === 404) {
      return null;                       // case encore vide : normal
    }
    if (!res.ok) {
      throw new Error('ERREUR_' + res.status);
    }
    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); }
    catch (e) { throw new Error('REPONSE_ILLISIBLE'); }
  }

  /** Traduit les codes d'erreur techniques en français compréhensible. */
  function explain(err) {
    const m = String((err && err.message) || err);
    if (m === 'NETWORK') return 'Pas de connexion internet, ou adresse incorrecte.';
    if (m === 'REFUSE') return 'Le serveur refuse l\'accès. Vérifiez les règles de la base (accès autorisé en lecture et écriture).';
    if (m === 'REPONSE_ILLISIBLE') return 'Le serveur a répondu quelque chose d\'inattendu. Vérifiez l\'adresse.';
    if (/^ERREUR_5/.test(m)) return 'Le serveur a un problème temporaire. Réessayez dans un instant.';
    if (/^ERREUR_/.test(m)) return 'Le serveur a répondu une erreur ' + m.replace('ERREUR_', '') + '.';
    if (/Missing or insufficient permissions/i.test(m)) {
      return 'Les règles de la base interdisent l\'accès. Autorisez la lecture et l\'écriture.';
    }
    if (/not found|404/i.test(m)) return 'Adresse introuvable. Vérifiez qu\'elle est bien copiée.';
    return m;
  }

  /* ---------------- Lecture / écriture ---------------- */

  /**
   * Récupère toutes les cases d'un coup (une seule requête).
   * @returns {Object} { APPAREIL: {pack, updated_at, ...}, ... }
   */
  async function fetchBoxes() {
    const data = await httpJson('GET', pathFor('boxes'));
    if (!data || typeof data !== 'object') return {};
    // Firebase renvoie parfois des valeurs nulles pour les cases supprimées.
    const clean = {};
    Object.keys(data).forEach(k => {
      const box = data[k];
      if (box && typeof box === 'object' && box.pack && box.pack.tables) clean[k] = box;
    });
    return clean;
  }

  /** Dépose la case de cet appareil. Les autres cases ne sont pas touchées. */
  async function writeMyBox(box) {
    await httpJson('PUT', pathFor('boxes/' + encodeURIComponent(deviceId())), box);
  }

  /* ---------------- Synchronisation ---------------- */

  /**
   * Récupère les données des autres appareils et les fusionne.
   * Ne dépose rien : utilisable seule pour un simple rafraîchissement.
   */
  async function pullMerge() {
    const me = deviceId();
    const boxes = await fetchBoxes();

    const added = {};
    let received = 0;
    let duplicates = 0;
    const devices = [];

    for (const device of Object.keys(boxes)) {
      if (device === me) continue;               // ses propres données
      try {
        const r = await HalidDB.mergeSyncPack(boxes[device].pack, { silent: true });
        received += r.totalAdded;
        duplicates += r.duplicates;
        Object.keys(r.added).forEach(k => { added[k] = (added[k] || 0) + r.added[k]; });
        devices.push(device);
      } catch (e) {
        console.warn('Paquet ignoré (' + device + ') :', e);
      }
    }

    return { received, duplicates, added, devices, deviceCount: Object.keys(boxes).length };
  }

  /** Dépose les nouveautés locales. */
  async function pushMine(force) {
    const now = Date.now();
    if (!force && now - lastPush < MIN_PUSH_INTERVAL_MS) {
      return { skipped: true, reason: 'trop-recent' };
    }
    if (!navigator.onLine) return { skipped: true, reason: 'hors-ligne' };

    const pack = HalidDB.buildSyncPack();
    const total = Object.values(pack.counts || {}).reduce((a, b) => a + b, 0);

    if (total === 0 && !force) {
      lastPush = now;
      return { skipped: true, reason: 'rien-de-neuf', total: 0 };
    }

    await writeMyBox({
      device: deviceId(),
      pack: pack,
      counts: pack.counts,
      updated_at: new Date().toISOString(),
      platform: (navigator.userAgent || '').slice(0, 120)
    });

    await HalidDB.markSyncExported();
    lastPush = now;
    return { sent: total, counts: pack.counts };
  }

  /**
   * Synchronisation complète : lire + fusionner, puis déposer.
   * @param {Object} [opts] {force:true, silent:true}
   */
  async function syncNow(opts = {}) {
    if (running) return { skipped: true, reason: 'deja-en-cours' };
    if (!isConfigured()) return { skipped: true, reason: 'non-configure' };

    running = true;
    const result = {
      ok: false, received: 0, sent: 0, added: {}, duplicates: 0,
      devices: [], error: null, at: new Date().toISOString()
    };

    try {
      const pulled = await pullMerge();
      result.received = pulled.received;
      result.duplicates = pulled.duplicates;
      result.added = pulled.added;
      result.devices = pulled.devices;
      result.deviceCount = pulled.deviceCount;

      const pushed = await pushMine(opts.force);
      if (pushed.sent) result.sent = pushed.sent;
      result.nothingToSend = !!pushed.skipped;

      result.ok = true;
    } catch (e) {
      console.error('Synchronisation :', e);
      result.error = explain(e);
    } finally {
      running = false;
      lastResult = result;
      cfg('last_at', result.at);
    }

    if (!opts.silent) notifyUi(result);
    return result;
  }

  /** Vérifie que l'adresse répond, sans rien fusionner ni déposer. */
  async function testConnection(rawUrl) {
    const previous = getUrl();
    const probe = rawUrl ? setUrl(rawUrl) : previous;
    try {
      if (!probe) return { ok: false, error: 'Aucune adresse saisie.' };
      let boxes;
      try {
        boxes = await fetchBoxes();
      } catch (e) {
        if (String(e.message) === 'REFUSE') {
          return { ok: false, url: probe, error: explain(e), hint: 'regles' };
        }
        throw e;
      }
      const devices = Object.keys(boxes);
      return {
        ok: true,
        url: probe,
        deviceCount: devices.length,
        devices: devices,
        hint: devices.length === 0 ? 'vide' : 'ok'
      };
    } catch (e) {
      return { ok: false, url: probe, error: explain(e) };
    } finally {
      if (!rawUrl) setUrl(previous);
    }
  }

  /** Enregistre l'adresse et fait une première synchronisation. */
  async function connect(rawUrl) {
    const url = setUrl(rawUrl);
    if (!url) throw new Error('Adresse vide.');
    lastPush = 0;
    const test = await testConnection();
    if (!test.ok) {
      cfg('url', '');                      // on n'enregistre pas une adresse invalide
      return { ok: false, error: test.error, url };
    }
    const res = await syncNow({ force: true, silent: true });
    return { ok: true, url, test, sync: res };
  }

  function disconnect() {
    cfg('url', '');
    cfg('last_at', '');
    lastResult = null;
  }

  function lastSyncAt() { return cfg('last_at'); }

  function status() {
    return {
      configured: isConfigured(),
      url: getUrl(),
      online: !!navigator.onLine,
      lastAt: cfg('last_at'),
      last: lastResult
    };
  }

  /* ---------------- Interface ---------------- */

  function notifyUi(result) {
    if (typeof window.HalidCloud_onSync === 'function') {
      try { window.HalidCloud_onSync(result); } catch (e) {}
    }
  }

  /* ---------------- Démarrage automatique ---------------- */

  let started = false;

  /**
   * Synchronisation au lancement, puis régulièrement, puis au retour
   * sur l'application. Volontairement discrète : aucune fenêtre.
   */
  function startAuto() {
    if (started || !isConfigured()) return;
    started = true;

    setTimeout(() => { syncNow({ silent: false }); }, 3000);

    setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        syncNow({ silent: false });
      }
    }, AUTO_REFRESH_MS);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        syncNow({ silent: false });
      }
    });

    window.addEventListener('online', () => { syncNow({ silent: false }); });
  }

  window.HalidCloud = {
    /* configuration */
    getUrl, setUrl, normalizeUrl, isConfigured, connect, disconnect, testConnection,
    status, lastSyncAt,
    /* actions */
    syncNow, pullMerge, pushMine, startAuto,
    deviceId, explain
  };
})();

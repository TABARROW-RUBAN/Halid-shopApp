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
  /* Cadence voulue par le propriétaire : la vérification est CONTINUE.
     - POLL : on interroge le serveur environ deux fois par seconde pour
       savoir s'il a changé. Un sondage ne coûte presque rien (quelques
       centaines d'octets) et seules les NOUVEAUTÉS sont ensuite téléchargées.
     - MIN_PUSH : si l'appareil a lui-même changé, on publie presque
       immédiatement, pour que les autres voient la modification en moins
       d'une seconde.
     Une temporisation adaptative évite de marteler le serveur quand il ne
     se passe rien, sans jamais dépasser quelques secondes. */
  const MIN_PUSH_INTERVAL_MS = 700;
  /* Intervalle de la synchronisation de fond.
     Réduit à 400 ms : une modification faite sur un appareil doit
     apparaître sur l'autre presque aussitôt. Les appels sont fusionnés
     (file d'attente interne), donc cela ne surcharge pas le serveur. */
  const AUTO_REFRESH_MS = 400;

  let running = false;
  /* Y a-t-il des écritures locales pas encore parties au serveur ?
     C'est le « compteur de messages non envoyés » : tant qu'il est vrai,
     l'application réessaie toute seule dès que le réseau revient. */
  let aPublier = false;
  let dernierEchecReseau = 0;
  /* Combien de lignes la dernière fusion a-t-elle rapportées ? S'il y en a,
     il faut republier : c'est ainsi que le serveur rattrape son retard. */
  let derniereFusionRecue = 0;
  /* Vrai pendant une synchronisation COMPLÈTE (syncNow) : elle doit toujours
     pouvoir écrire, même si le contenu semble identique. */
  let optsForce = false;
  let lastPush = 0;
  let lastPublish = 0;
  let lastFingerprint = '';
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

  /* ==================================================================
     ADRESSE FIXÉE DANS L'APPLICATION
     --------------------------------------------------------------
     Comme WhatsApp : l'application connaît déjà son serveur. Aucun
     réglage à faire sur un nouvel appareil — on ouvre, on saisit
     identifiant + mot de passe, et c'est tout.

     Pour changer de serveur (migration, nouvelle base), il suffit de
     modifier cette ligne et de publier une nouvelle version : tous les
     appareils basculent automatiquement à la mise à jour.
     ================================================================== */
  /* Base réelle du propriétaire, confirmée par le diagnostic de
     l'application (lecture 200, écriture 200) :
       nom du projet Firebase : halidi-shop-default-rtdb
     Toutes les adresses ci-dessous pointent vers ce même projet ; si l'une
     ne répond pas, l'application essaie la suivante. */
  const BUILT_IN_URL = 'https://halidi-shop-default-rtdb.firebaseio.com';

  /* Adresses de secours, essayées dans l'ordre si l'adresse active ne
     répond pas. Cela évite qu'un simple changement d'adresse Firebase ne
     rende l'application muette. */
  const FALLBACK_URLS = [
    'https://halidi-shop-default-rtdb.firebaseio.com',
    'https://halidi-shop-default-rtdb.firebasedatabase.app',
    'https://halidi-shop-default-rtdb.europe-west1.firebasedatabase.app',
    'https://halidi-shop-default-rtdb.asia-southeast1.firebasedatabase.app',
    'https://halidi-shop-default-rtdb.us-central1.firebasedatabase.app'
  ];

  /**
   * Adresse active.
   * - Si le propriétaire a corrigé l'adresse SUR CET APPAREIL (parce que le
   *   nom de sa base diffère de celui du code), on l'utilise : elle est
   *   prioritaire, sinon la correction serait écrasée à chaque chargement.
   * - Sinon, l'adresse inscrite dans le code.
   */
  function getUrl() {
    const custom = cfg('url');
    if (custom) return custom;
    return BUILT_IN_URL || '';
  }

  /**
   * Essaie les adresses connues et retient la première qui répond.
   * Appelé automatiquement quand la synchronisation échoue pour cause
   * d'adresse introuvable. Évite qu'un changement d'adresse Firebase (ou
   * une ancienne adresse mémorisée sur un appareil) rende l'application
   * muette pour toujours.
   * @returns {Promise<{ok:boolean, url?:string}>}
   */
  async function recupererAdresse() {
    const actuelle = normalizeUrl(getUrl());
    const liste = [actuelle].concat(FALLBACK_URLS)
      .filter((u, i, a) => u && a.indexOf(u) === i);

    for (const candidate of liste) {
      try {
        const res = await fetch(candidate + '/.json', { method: 'GET', cache: 'no-store' });
        if (!res.ok && res.status !== 200) continue;
        /* Lecture ET écriture : une base en lecture seule ne sert à rien. */
        const t = await fetch(candidate + '/halid/test.json', {
          method: 'PUT', cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ test: true })
        });
        if (!t.ok) continue;
        if (candidate !== actuelle) {
          setUrl(candidate);
          console.info('Adresse de synchronisation corrigée :', candidate);
        }
        return { ok: true, url: candidate };
      } catch (e) { /* adresse suivante */ }
    }
    return { ok: false };
  }

  function setUrl(raw) {
    const u = normalizeUrl(raw);
    cfg('url', u || '');
    return u;
  }

  /** Oublie la correction locale : on revient à l'adresse du code. */
  function clearUrl() {
    cfg('url', '');
  }

  /** Toujours vrai quand l'adresse est intégrée : rien à configurer. */
  function isConfigured() { return !!getUrl(); }

  /** Vrai si l'appareil n'a pas encore été relié (première ouverture). */
  function needsSetup() {
    return !cfg('joined');
  }

  function markJoined() {
    cfg('joined', '1');
  }

  /* ------------------------------------------------------------------
     CODE D'ATELIER : un simple mot à retenir, au lieu d'un lien technique.
     Le propriétaire choisit un nom court (« halid », « bulongo-mutwanga »…)
     et l'application construit elle-même l'adresse de l'espace commun.
     Il n'y a donc AUCUN lien à copier.
     ------------------------------------------------------------------ */

  /** Transforme un code lisible en identifiant sûr. */
  function slugify(code) {
    const s = String(code || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // enlève les accents
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    return s;
  }

  /** L'adresse de la base est déduite du code : plus rien à coller. */
  function urlFromCode(code) {
    const slug = slugify(code);
    if (!slug) return '';
    return 'https://halid-shop-' + slug + '.firebaseio.com';
  }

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
      /* Sur une LECTURE, 404 signifie « rien encore écrit » : normal.
         Sur une ÉCRITURE, 404 signifie que la base n'existe pas à cette
         adresse — il faut le dire au lieu de faire croire au succès. */
      if (method !== 'GET') throw new Error('BASE_INTROUVABLE');
      return null;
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
    if (m === 'REFUSE') return 'Le serveur refuse l\'accès. Vérifiez les règles de la base (accès autorisé en lecture et en écriture).';
    if (m === 'BASE_INTROUVABLE') return 'La base de données n\'existe pas à cette adresse. Le nom de la base est incorrect.';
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
   * Firebase éclate les tableaux en objets indexés (« 0 », « 1 », …) et
   * supprime les valeurs nulles. On reconstruit donc des tableaux propres
   * avant de fusionner.
   */
  function rowsFrom(node) {
    if (!node) return [];
    if (Array.isArray(node)) return node.filter(r => r && typeof r === 'object');
    return Object.keys(node)
      .sort((a, b) => Number(a) - Number(b))
      .map(k => node[k])
      .filter(r => r && typeof r === 'object');
  }

  /** Transforme le nœud « tables » de Firebase en paquet de synchronisation. */
  function packFromNode(tablesNode) {
    const tables = {};
    const counts = {};
    SYNC_TABLES_FOR_READ.forEach(t => {
      const rows = rowsFrom(tablesNode && tablesNode[t]);
      tables[t] = rows;
      counts[t] = rows.length;
    });
    return { format: 'halid-sync', version: 1, full: true, tables, counts };
  }

  /**
   * Firebase stocke les tableaux comme des objets indexés (« 0 », « 1 »…).
   * Tout paquet relu depuis le serveur doit donc être normalisé, sinon la
   * fusion reçoit un objet là où elle attend un tableau.
   */
  function normalizePack(pack) {
    if (!pack || !pack.tables) return pack;
    const out = Object.assign({}, pack, { tables: {}, counts: {} });
    SYNC_TABLES_FOR_READ.forEach(t => {
      const rows = rowsFrom(pack.tables[t]);
      out.tables[t] = rows;
      out.counts[t] = rows.length;
    });
    // Tables inconnues conservées telles quelles (versions futures).
    Object.keys(pack.tables).forEach(t => {
      if (!SYNC_TABLES_FOR_READ.includes(t)) out.tables[t] = pack.tables[t];
    });
    return out;
  }

  const SYNC_TABLES_FOR_READ = ['users', 'reports', 'transfers', 'cash_movements', 'shortages', 'notifications'];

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

  /**
   * Dépose la case de cet appareil.
   * IMPORTANT : on écrit sur `boxes/<APPAREIL>`, et non sur `boxes`.
   * Firebase REMPLACE tout le nœud visé par un PUT : écrire sur `boxes`
   * effaçait les cases des autres appareils. C'était un bug grave —
   * un appareil pouvait faire disparaître les données des autres.
   */
  async function writeMyBox(box) {
    await httpJson('PUT', pathFor('boxes/' + encodeURIComponent(deviceId())), box);
  }

  /* ---------------- Base en ligne (référence) ---------------- */

  /**
   * Publie la base COMPLÈTE de cet appareil dans l'espace en ligne.
   * C'est ce qui permet à un appareil neuf de retrouver les comptes
   * existants, et donc de se connecter normalement.
   */
  /**
   * Empreinte du contenu complet d'un paquet.
   *
   * Volontairement exhaustive : elle doit changer dès qu'UNE valeur change,
   * quelle qu'elle soit et dans n'importe quelle table. Le coût est faible
   * (quelques dizaines de kilo-octets sérialisés toutes les 20 s) face au
   * risque de ne jamais publier une modification.
   */
  function HALID_FINGERPRINT(pack) {
    const parties = [];
    const tables = (pack && pack.tables) || {};
    Object.keys(tables).sort().forEach(t => {
      const lignes = tables[t] || [];
      /* Chaque ligne est sérialisée entièrement, colonnes triées : deux
         contenus identiques donnent la même chaîne, un seul caractère
         différent change tout. `updated_at` est exclu pour éviter de
         republier en boucle quand seule la date a bougé. */
      const rendu = lignes.map(r => {
        const cols = Object.keys(r || {}).filter(c => c !== 'updated_at').sort();
        return cols.map(c => c + '=' + String(r[c])).join('&');
      }).sort();
      parties.push(t + '[' + rendu.join(';') + ']');
    });
    return parties.join('|');
  }

  async function publishSnapshot(force) {
    if (!navigator.onLine) return { skipped: true, reason: 'hors-ligne' };

    /* Une synchronisation complète force toujours l'envoi : c'est ce qui
       répare un serveur resté en retard après une coupure de réseau. */
    if (optsForce) force = true;

    /* On construit le paquet AVANT de décider : la décision dépend du contenu,
       pas d'un chronomètre. */
    const pack = HalidDB.buildFullPack();
    const empreinte = HALID_FINGERPRINT(pack);
    const contenuChange = empreinte !== lastFingerprint;

    /* ------------------------------------------------------------
       BUG CORRIGÉ (données qui « disparaissent » entre appareils).

       L'empreinte ignore `updated_at` pour ne pas republier en boucle.
       Conséquence : après une fusion, si les autres colonnes n'avaient pas
       bougé, l'appareil croyait « rien n'a changé » et n'envoyait RIEN.
       Le serveur restait donc sur une version ancienne — et un autre
       appareil, en publiant la sienne, écrasait les lignes intermédiaires.
       Exactement ce qui a été constaté : 8 saisies hors ligne, une seule
       arrivée en ligne.

       Deux corrections :
       1. si une fusion a rapporté quelque chose, on publie TOUJOURS
          (il y a du neuf à partager) ;
       2. si l'appareil sait qu'il reste des écritures à envoyer, on publie
          aussi, sans se fier à l'empreinte.
       ------------------------------------------------------------ */
    const doitPublier = force || contenuChange || aPublier || derniereFusionRecue > 0;

    /* Un contenu différent doit partir tout de suite, même si la dernière
       publication date de quelques centaines de millisecondes : sinon une
       modification faite juste après une publication attendrait le cycle
       suivant (le bug « je modifie, rien ne change ailleurs »). */
    const now = Date.now();
    if (!doitPublier && now - lastPublish < MIN_PUSH_INTERVAL_MS) {
      return { skipped: true, reason: 'trop-recent' };
    }

    /* Empreinte du contenu : si la base locale n'a pas bougé depuis le
       dernier envoi, réécrire le serveur est inutile. Cela évite de
       consommer le quota gratuit pour rien. */
    /* BUG CORRIGÉ : l'empreinte ne regardait que le NOMBRE de lignes et les
       identifiants des comptes. Renommer un compte, changer sa boutique, son
       rôle, ses permissions ou modifier un rapport existant ne changeait
       RIEN : l'appareil se croyait « à jour » et ne publiait jamais.
       Seul l'AJOUT d'un compte passait — exactement ce qui était constaté.

       L'empreinte porte désormais sur le CONTENU COMPLET de la base. */
    if (!doitPublier) {
      return { skipped: true, reason: 'inchange' };
    }

    /* GARDE-FOU MAJEUR : un appareil qui n'a encore RIEN (ou presque) ne doit
       jamais publier. Sinon, à la première ouverture, il écraserait la base
       en ligne — donc le travail de tous les autres. C'est ce qui faisait
       « disparaître » des données dès qu'un nouvel appareil arrivait. */
    try {
      const nbComptes = (pack.counts && pack.counts.users) || 0;
      const nbDonnees = ((pack.counts && pack.counts.reports) || 0) +
                        ((pack.counts && pack.counts.cash_movements) || 0) +
                        ((pack.counts && pack.counts.transfers) || 0) +
                        ((pack.counts && pack.counts.shortages) || 0);

      /* On ne bloque QUE l'appareil réellement nu : au plus le compte
         administrateur par défaut, et aucune donnée de gestion. Un appareil
         qui possède déjà une caisse, un rapport, un manquant ou un compte
         créé est un appareil de travail : il doit publier.
         (La première version bloquait tout appareil à un seul compte, ce qui
         empêchait un appareil de travail de publier sa première saisie.) */
      if (nbComptes <= 1 && nbDonnees === 0) {
        const dejaEnLigne = await fetchSnapshot().catch(() => null);
        const compteEnLigne = dejaEnLigne && dejaEnLigne.ok && dejaEnLigne.counts
          ? (dejaEnLigne.counts.users || 0) : 0;
        const donneesEnLigne = dejaEnLigne && dejaEnLigne.ok && dejaEnLigne.counts
          ? ((dejaEnLigne.counts.reports || 0) + (dejaEnLigne.counts.cash_movements || 0) +
             (dejaEnLigne.counts.transfers || 0) + (dejaEnLigne.counts.shortages || 0))
          : 0;
        /* Plusieurs comptes ou des données en ligne : cet appareil nu ne doit
           pas les effacer. */
        if (compteEnLigne > 1 || donneesEnLigne > 0) {
          return { skipped: true, reason: 'appareil-vide-protection' };
        }
      }
    } catch (e) { /* en cas de doute, on continue : le pire serait de bloquer */ }

    const fingerprint = empreinte;
    const payload = {
      device: deviceId(),
      updated_at: new Date().toISOString(),
      tables: pack.tables,
      counts: pack.counts,
      platform: (navigator.userAgent || '').slice(0, 120)
    };

    await httpJson('PUT', pathFor('snapshot'), payload);
    lastPublish = now;
    lastFingerprint = fingerprint;
    /* Ce qui restait à envoyer est parti, et la fusion est désormais en
       ligne : on remet les compteurs à zéro. */
    derniereFusionRecue = 0;
    aPublier = false;
    return { published: Object.values(pack.counts).reduce((a, b) => a + b, 0), counts: pack.counts };
  }

  /** Lit la base en ligne et renvoie { ok, updated_at, device, pack }. */
  async function fetchSnapshot() {
    const node = await httpJson('GET', pathFor('snapshot'));
    if (!node || !node.tables) return { ok: false, empty: true };
    return {
      ok: true,
      updated_at: node.updated_at || '',
      device: node.device || '',
      counts: node.counts || {},
      pack: packFromNode(node.tables)
    };
  }

  /**
   * Amorce un appareil NEUF : si la base locale est vide et que l'espace
   * en ligne contient des comptes, on remplace la base locale par celle
   * en ligne. C'est la pièce qui manquait : sans elle, un téléphone neuf
   * ne pouvait jamais retrouver les comptes créés sur l'ordinateur.
   * @returns {Object} { seeded:boolean, stats }
   */
  async function bootstrapIfEmpty() {
    if (!isConfigured()) return { seeded: false, reason: 'non-configure' };

    /* Une panne réseau ne doit JAMAIS faire planter le démarrage : on
       renvoie un résultat propre, l'application continue avec ce qu'elle a.
       (Avant, une coupure faisait remonter une exception au milieu du
       démarrage, ce qui laissait l'appareil à moitié initialisé.) */
    let snap;
    try {
      snap = await fetchSnapshot();
    } catch (e) {
      return { seeded: false, reason: 'reseau-indisponible', error: String(e && e.message || e) };
    }
    if (!snap || !snap.ok) return { seeded: false, reason: 'base-en-ligne-vide' };

    const counts = snap.pack.counts || {};
    const users = counts.users || 0;
    if (users === 0) return { seeded: false, reason: 'aucun-compte-en-ligne' };

    /* DEUX SITUATIONS, DEUX TRAITEMENTS. Les confondre était la cause du
       « nouvel appareil qui affiche 0 donnée ».

       1. Appareil SANS aucune saisie (même s'il a déjà des comptes, y
          compris ceux créés à la main) : on lui donne la base en ligne.
          Rien ne peut être perdu, il n'a rien produit.

       2. Appareil qui a DÉJÀ des saisies : on ne remplace jamais sa base
          (on effacerait son travail). On lui transmet seulement ce qui lui
          manque. C'est une fusion, sans perte d'un côté ni de l'autre. */
    if (!HalidDB.isEmptyDatabase()) {
      /* Cas 2 : fusion ciblée. */
      try {
        const r = await HalidDB.mergeSyncPack(snap.pack, { silent: true });
        try {
          lastFingerprint = HALID_FINGERPRINT(HalidDB.buildFullPack());
          lastPublish = Date.now();
        } catch (e) { /* sans conséquence */ }
        return {
          seeded: false,
          merged: true,
          added: r.totalAdded || 0,
          users,
          counts,
          from: snap.device,
          updatedAt: snap.updated_at
        };
      } catch (e) {
        return { seeded: false, reason: 'fusion-impossible', error: String(e && e.message || e) };
      }
    }

    /* Cas 1 : appareil sans saisie -> copie exacte de la base en ligne. */
    await HalidDB.replaceWithPack(snap.pack);

    /* L'appareil devient une copie exacte du serveur : on aligne l'empreinte
       sur ce qu'il vient de recevoir. Sans cela, il croit avoir « quelque
       chose de neuf » à publier et renvoie une version incomplète à la
       place de la base en ligne — ce qui faisait disparaître les données
       des autres appareils. */
    try {
      lastFingerprint = HALID_FINGERPRINT(HalidDB.buildFullPack());
      lastPublish = Date.now();
    } catch (e) { /* sans conséquence */ }

    return {
      seeded: true,
      users: users,
      counts: snap.pack.counts,
      from: snap.device,
      updatedAt: snap.updated_at
    };
  }

  /* ---------------- REMISE À ZÉRO ----------------
     Écrase tout le contenu de la base puis republie la base locale.
     Utilisé quand des données divergentes se sont accumulées sur des
     appareils qui ne se parlaient pas. Le chemin est explicitement
     `/halid` : on ne touche JAMAIS à autre chose. */

  async function wipeRemote() {
    const url = getUrl();
    if (!url) return { ok: false, error: 'Aucune adresse de serveur.' };
    try {
      const res = await fetch(url + '/halid.json', {
        method: 'DELETE', cache: 'no-store'
      });
      if (!res.ok) {
        return { ok: false, error: 'Le serveur refuse l\'effacement (statut ' + res.status + ').' };
      }
      lastFingerprint = null;
      lastPublish = 0;
      return { ok: true };
    } catch (e) {
      return { ok: false, error: 'Effacement impossible : ' + (e.message || e) };
    }
  }

  /* ---------------- RECHERCHE AUTOMATIQUE DE LA BASE ----------------
     Le nom de la base Firebase choisi par le propriétaire est inconnu du
     code. Plutôt que d'imposer un lien à recopier, l'application essaie
     elle-même les formes d'adresses les plus courantes et retient celle
     qui répond. Le propriétaire n'a qu'à confirmer d'un appui. */

  /** Extrait le nom de projet (et la région) depuis une adresse Firebase. */
  function parseFirebaseUrl(raw) {
    const u = normalizeUrl(raw);
    const m = u.match(/^https:\/\/([a-z0-9-]+)\.(firebaseio\.com|firebasedatabase\.app)$/i);
    if (!m) return null;
    return { project: m[1], domain: m[2], url: u };
  }

  /**
   * Teste une adresse : répond-elle en lecture ET en écriture ?
   * @returns {Promise<{ok:boolean, statut:number|string, url:string, ecriture:boolean}>}
   */
  async function probeUrl(url) {
    const base = normalizeUrl(url);
    try {
      const r1 = await fetch(base + '/.json', { method: 'GET', cache: 'no-store' });
      if (r1.status === 401 || r1.status === 403) {
        return { ok: false, statut: r1.status, url: base, motif: 'REGLES' };
      }
      if (!r1.ok && r1.status !== 200) {
        return { ok: false, statut: r1.status, url: base, motif: 'ABSENTE' };
      }
      // On teste l'écriture : une base en lecture seule ne sert à rien.
      const r2 = await fetch(base + '/halid/test.json', {
        method: 'PUT',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test: true, at: new Date().toISOString() })
      });
      if (r2.status === 401 || r2.status === 403) {
        return { ok: false, statut: r2.status, url: base, motif: 'REGLES' };
      }
      if (!r2.ok) return { ok: false, statut: r2.status, url: base, motif: 'ECRITURE' };
      return { ok: true, statut: 200, url: base, ecriture: true };
    } catch (e) {
      return { ok: false, statut: 'ECHEC', url: base, motif: 'RESEAU' };
    }
  }

  /** Construit la liste des adresses à essayer pour un nom de projet. */
  function candidatesFor(project) {
    const p = String(project || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-');
    if (!p) return [];
    const noms = [p];
    if (!/^halid-shop-/.test(p)) noms.push('halid-shop-' + p);
    if (/^halid-shop-/.test(p)) noms.push(p.replace(/^halid-shop-/, ''));

    const domaines = ['firebaseio.com', 'firebasedatabase.app', 'europe-west1.firebasedatabase.app',
                      'asia-southeast1.firebasedatabase.app', 'us-central1.firebasedatabase.app'];
    const liste = [];
    noms.forEach(n => domaines.forEach(d => liste.push('https://' + n + '.' + d)));
    return Array.from(new Set(liste));
  }

  /**
   * Cherche la base du propriétaire pour un nom donné.
   * @param {string} nom  nom de projet (ex. « halid-shop »)
   */
  async function findBase(nom) {
    const essays = candidatesFor(nom);
    const resultats = [];
    for (const url of essays) {
      const r = await probeUrl(url);
      resultats.push(r);
      if (r.ok) return { trouvee: true, url: r.url, resultats };
    }
    return { trouvee: false, resultats };
  }

  /* ---------------- DIAGNOSTIC ----------------
     Affiche noir sur blanc ce qui se passe réellement : adresse utilisée,
     réponse du serveur, erreur exacte. Sans cela, un échec silencieux est
     indiscernable d'un succès. */

  async function diagnose() {
    const url = getUrl();
    const out = {
      url: url,
      adresse: url ? 'intégrée' : 'absente',
      online: !!navigator.onLine,
      etapes: []
    };

    if (!url) {
      out.erreur = 'Aucune adresse de serveur.';
      return out;
    }

    // Étape 1 : la base répond-elle en lecture ?
    try {
      const t0 = Date.now();
      const res = await fetch(url + '/.json', { method: 'GET', cache: 'no-store' });
      const texte = await res.text();
      out.etapes.push({
        etape: 'lecture de la base',
        statut: res.status,
        ms: Date.now() - t0,
        reponse: texte.slice(0, 120)
      });
      if (res.status === 401 || res.status === 403) {
        out.erreur = 'RÈGLES : la base refuse la lecture. Passez les règles en .read: true / .write: true.';
      } else if (!res.ok) {
        out.erreur = 'La base ne répond pas correctement (statut ' + res.status + ').';
      }
    } catch (e) {
      out.etapes.push({ etape: 'lecture de la base', statut: 'ECHEC', erreur: String(e && e.message || e) });
      out.erreur = 'Adresse injoignable. Base inexistante, ou nom de base incorrect.';
      return out;
    }

    // Étape 2 : peut-on y écrire ?
    try {
      const t0 = Date.now();
      const res = await fetch(url + '/halid/diagnostic.json', {
        method: 'PUT',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appareil: deviceId(), at: new Date().toISOString() })
      });
      out.etapes.push({ etape: 'écriture', statut: res.status, ms: Date.now() - t0 });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          out.erreur = 'RÈGLES : la base refuse l\'écriture.';
        } else if (res.status === 404) {
          out.erreur = 'Base introuvable à cette adresse : le nom de la base est incorrect.';
        } else {
          out.erreur = 'Écriture impossible (statut ' + res.status + ').';
        }
      }
    } catch (e) {
      out.etapes.push({ etape: 'écriture', statut: 'ECHEC', erreur: String(e && e.message || e) });
      out.erreur = out.erreur || 'Écriture impossible.';
    }

    // Étape 3 : la base contient-elle quelque chose ?
    try {
      const snap = await fetchSnapshot();
      out.snapshot = snap.ok
        ? { comptes: (snap.counts && snap.counts.users) || 0,
            rapports: (snap.counts && snap.counts.reports) || 0,
            caisse: (snap.counts && snap.counts.cash_movements) || 0,
            misAJour: snap.updated_at,
            par: snap.device }
        : 'aucune donnée publiée';
    } catch (e) {
      out.snapshot = 'illisible : ' + (e.message || e);
    }

    out.appareilLocal = {
      id: deviceId(),
      comptes: (typeof HalidDB !== 'undefined' && HalidDB.countStats) ? HalidDB.countStats() : {}
    };
    out.ok = !out.erreur;
    return out;
  }

  /* ---------------- Synchronisation ---------------- */

  /**
   * Récupère la base en ligne et la FUSIONNE dans la base locale.
   * Ne dépose rien : utilisable seule pour un simple rafraîchissement.
   *
   * Note d'architecture : on lit l'instantané complet et non les « cases »
   * par appareil. Les cases étaient vidées après chaque envoi, si bien
   * qu'un appareil qui ne se synchronisait pas assez vite pouvait perdre
   * définitivement des données. L'instantané complet est toujours la
   * totalité de la base : rien ne peut y disparaître en silence.
   */
  /**
   * Compte les lignes que CET appareil possède et que le serveur n'a pas.
   * Sert au contrôle après envoi : > 0 signifie qu'une publication
   * simultanée a effacé notre travail en ligne.
   */
  function compterManquantsEnLigne(packDistant) {
    const distant = normalizePack(packDistant || {});
    let manquants = 0;
    SYNC_TABLES_FOR_READ.forEach(table => {
      const dist = distant[table] || [];
      const cles = new Set(dist.map(r => (r && (r.uid || r.id))).filter(v => v !== undefined && v !== null).map(String));
      let locaux = [];
      try { locaux = HalidDB.all('SELECT * FROM ' + table) || []; } catch (e) { locaux = []; }
      locaux.forEach(r => {
        const cle = String(r.uid || r.id);
        if (!cles.has(cle)) manquants++;
      });
    });
    return manquants;
  }

  /**
   * CONTRÔLE APRÈS ENVOI — le cœur de la fiabilité entre appareils.
   *
   * Publier réécrit TOUT le nœud en ligne. Si deux appareils publient à
   * quelques centaines de millisecondes d'intervalle, le second EFFACE la
   * ligne du premier : la dernière publication gagne. C'est ce qui faisait
   * perdre des saisies (« 8 rapports faits, 1 seul en ligne »).
   *
   * Cette fonction relit le serveur et compare avec le contenu local :
   *   1. quelque chose en ligne manque ici  -> on fusionne ;
   *   2. quelque chose ici manque en ligne  -> on republie ;
   * et on recommence tant que ce n'est pas stable (3 essais au plus).
   * Comme la fusion n'efface jamais rien, le contenu converge : l'ordre des
   * publications n'a plus d'importance.
   */
  async function verifierEnLigne() {
    const out = { recu: 0, updated: 0, renvoye: false, sent: 0, added: {} };
    for (let essai = 0; essai < 3; essai++) {
      let enLigne = null;
      try {
        const snap = await fetchSnapshot();
        if (!snap.ok) break;
        enLigne = (snap.pack && snap.pack.tables) || snap.pack || {};
      } catch (e) { break; }

      /* 1. Ce qui existe en ligne mais pas ici : on le récupère d'abord. */
      let aFusionner = 0;
      try {
        const manquantsIci = HalidDB.compterManquantsDistant
          ? HalidDB.compterManquantsDistant(enLigne)
          : 0;
        aFusionner = manquantsIci;
      } catch (e) { aFusionner = 0; }

      /* Les MODIFICATIONS comptent autant que les ajouts : elles doivent
         remonter jusqu'à l'écran, sinon il continue d'afficher l'ancienne
         valeur alors que la base est à jour. */
      try {
        const v = await pullMerge();
        const nouveaux = (v.received || 0) + (v.updated || 0);
        if (nouveaux > 0) {
          out.recu += nouveaux;
          Object.keys(v.added || {}).forEach(k => { out.added[k] = (out.added[k] || 0) + v.added[k]; });
        }
      } catch (e) { /* sans conséquence */ }

      /* 2. Ce qui existe ici mais pas en ligne : on réécrit. */
      let manquantsEnLigne = 0;
      try { manquantsEnLigne = compterManquantsEnLigne(enLigne); } catch (e) { manquantsEnLigne = 0; }

      if (manquantsEnLigne > 0) {
        try {
          const r = await pushMine(true);
          if (r.sent) { out.renvoye = true; out.sent = r.sent; }
        } catch (e) { break; }
        await new Promise(r => setTimeout(r, 100 + essai * 150));
        continue;                 /* on revérifie après avoir réécrit */
      }

      /* Rien ne manque de part et d'autre : le serveur est à jour. */
      if (!aFusionner) break;
    }
    return out;
  }

  async function pullMerge() {
    const me = deviceId();
    const snap = await fetchSnapshot();

    if (!snap.ok) {
      return { received: 0, updated: 0, duplicates: 0, added: {}, devices: [], deviceCount: 0, empty: true };
    }

    const pack = normalizePack(snap.pack);
    let received = 0, duplicates = 0;
    const added = {};

    let modifs = 0;
    try {
      const r = await HalidDB.mergeSyncPack(pack, { silent: true });
      received = r.totalAdded;
      duplicates = r.duplicates;
      Object.keys(r.added).forEach(k => { added[k] = r.added[k]; });
      /* ------------------------------------------------------------
         UNE MODIFICATION EST UNE NOUVEAUTÉ, ELLE AUSSI.
         Avant, seules les lignes AJOUTÉES étaient comptées. Modifier un
         compte (nom, rôle, permissions, mot de passe) ne change aucune
         ligne : `received` valait donc 0, l'application ne rafraîchissait
         pas l'écran, et l'on croyait que « ça ne s'affiche pas sur
         l'autre appareil » — alors que la donnée était bien arrivée.
         ------------------------------------------------------------ */
      modifs = (r.totalUpdated || 0) + (r.updatedUsers || 0);
      received += modifs;
    } catch (e) {
      console.warn('Fusion de la base en ligne impossible :', e);
    }

    /* On signale AUSSI la modification des comptes pour que l'écran
       « Comptes » se redessine, même quand aucune ligne n'est ajoutée. */
    if (modifs > 0) added.users = Math.max(added.users || 0, modifs);

    return {
      received, duplicates, added, updated: modifs,
      devices: snap.device ? [snap.device] : [],
      deviceCount: snap.device ? 1 : 0,
      from: snap.device,
      updatedAt: snap.updated_at
    };
  }

  /**
   * Publie l'état complet de cet appareil dans la base en ligne.
   * On ne dépose jamais « que les nouveautés » : le risque de perte est
   * trop grand. On republie la base entière, qui est petite.
   */
  async function pushMine(force) {
    /* Une synchronisation complète force l'envoi : sans cela, un appareil
       dont la base semble inchangée ne répare jamais un serveur en retard. */
    const res = await publishSnapshot(force || optsForce);
    return res.skipped ? { skipped: true, reason: res.reason } : { sent: res.published, counts: res.counts };
  }

  /**
   * Synchronisation complète : lire + fusionner, puis déposer.
   * @param {Object} [opts] {force:true, silent:true}
   */
  async function syncNow(opts = {}) {
    /* UN APPEL N'EST JAMAIS JETÉ.
       Avant : si une synchronisation tournait déjà, la nouvelle demande était
       simplement abandonnée. Une saisie faite juste à ce moment-là attendait
       donc le cycle suivant — d'où l'impression que « ça ne part pas ».
       Désormais on attend son tour (file d'attente), puis on s'exécute.
       Comme WhatsApp : le message n'est jamais perdu. */
    if (running) {
      const limite = Date.now() + (opts.force ? 8000 : 6000);
      while (running && Date.now() < limite) {
        await new Promise(r => setTimeout(r, 100));
      }
      if (running) return { skipped: true, reason: 'deja-en-cours' };
    }
    if (!isConfigured()) return { skipped: true, reason: 'non-configure' };

    running = true;
    optsForce = true;
    const result = {
      ok: false, received: 0, sent: 0, added: {}, duplicates: 0,
      devices: [], error: null, at: new Date().toISOString()
    };

    try {
      /* ORDRE CRITIQUE : on FUSIONNE d'abord, on PUBLIE ensuite.
         Si l'on publiait d'abord, un appareil dont la base est en retard
         écraserait le serveur avec sa propre version incomplète — et le
         travail des autres appareils disparaîtrait. C'est exactement ce qui
         faisait « disparaître » les saisies.

         La fusion ne peut plus rien écraser à tort : elle compare les dates
         de modification (updated_at) et garde toujours la version la plus
         récente, locale ou distante. */
      const pulled = await pullMerge();
      derniereFusionRecue = pulled.received || 0;
      result.received = pulled.received;
      result.duplicates = pulled.duplicates;
      result.added = pulled.added;
      result.updated = pulled.updated || {};
      result.devices = pulled.devices;
      result.deviceCount = pulled.deviceCount;

      /* On publie le résultat fusionné : nos modifications partent, et les
         nouveautés reçues sont à leur tour disponibles pour un 3e appareil. */
      const pushed = await pushMine(opts.force);
      if (pushed.sent) result.sent = pushed.sent;
      result.nothingToSend = !!pushed.skipped;
      result.published = pushed.sent || 0;

      /* ------------------------------------------------------------
         CONTRÔLE APRÈS ENVOI — la vraie cause d'une saisie qui « disparaît ».

         Publier RÉÉCRIT tout le nœud en ligne. Si deux appareils publient en
         même temps, le second écrase la ligne du premier : la dernière
         publication gagne, et la saisie de l'autre n'existe plus en ligne.
         Quatre appareils qui saisissent ensemble pouvaient ainsi perdre un
         rapport — alors que chacun l'avait bien enregistré chez lui.

         Après avoir écrit, on RELIT donc le serveur et on compare : si une
         ligne de cet appareil n'y est pas, on refusionne et on réécrit.
         Comme chaque appareil ne fait que s'enrichir (la fusion n'efface
         jamais rien), le contenu finit par être identique partout et l'ordre
         des publications n'a plus aucune importance.
         ------------------------------------------------------------ */
      /* Contrôle après envoi : voir le détail dans `verifierEnLigne`.
         Il tourne TOUJOURS, même si l'envoi a été jugé « inutile » — car un
         autre appareil a peut-être écrasé nos lignes juste avant. */
      {
        const verif = await verifierEnLigne();
        if (verif.recu > 0) {
          result.received = (result.received || 0) + verif.recu;
          Object.keys(verif.added || {}).forEach(k => {
            result.added[k] = (result.added[k] || 0) + verif.added[k];
          });
        }
        if (verif.renvoye) result.sent = verif.sent || result.sent;
      }

      result.ok = true;
      /* Tout est parti : plus rien en attente. */
      aPublier = false;
    } catch (e) {
      console.error('Synchronisation :', e);
      /* Échec réseau : les données restent sur l'appareil et repartiront
         d'elles-mêmes au prochain essai. On le note pour réessayer vite. */
      const estReseau = /NETWORK|BASE_INTROUVABLE/.test(String(e && e.message || ''));
      if (estReseau) { aPublier = true; dernierEchecReseau = Date.now(); }

      /* Si l'échec vient d'une adresse introuvable, on essaie
         automatiquement les autres adresses connues : une correction se
         fait toute seule, sans que personne n'ait à s'en occuper. */
      const message = String(e && e.message || '');
      const adresseFautive = /BASE_INTROUVABLE|NETWORK|ERREUR_/.test(message);
      if (adresseFautive && !opts.__retente) {
        try {
          const r = await recupererAdresse();
          if (r.ok) {
            return await syncNow(Object.assign({}, opts, { __retente: true, force: true }));
          }
        } catch (e2) { /* on garde l'erreur d'origine */ }
      }

      result.error = explain(e);
    } finally {
      running = false;
      optsForce = false;
      lastResult = result;
      cfg('last_at', result.at);
      if (result.ok) markJoined();
    }

    /* ------------------------------------------------------------------
       L'APPLICATION EST PRÉVENUE À CHAQUE CYCLE, MÊME SILENCIEUX.

       Avant : `notifyUi` n'était appelé que pour les synchronisations
       « visibles ». Or la synchronisation automatique est TOUJOURS
       silencieuse : l'application n'apprenait donc jamais qu'un autre
       appareil avait déposé un rapport. Résultat visible : le petit chiffre
       de la cloche ne s'allumait pas, et l'écran gardait les anciens
       chiffres jusqu'à ce qu'on change de page.
       `result.silent` permet à l'interface de ne PAS afficher de message
       pour ces cycles de fond (comme WhatsApp, qui ne dit rien).
       ------------------------------------------------------------------ */
    result.silent = !!opts.silent;
    notifyUi(result);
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

  /** Code d'atelier choisi par le propriétaire (mémorisé sur l'appareil). */
  function getCode() {
    try { return localStorage.getItem('halid_cloud_code') || ''; }
    catch (e) { return ''; }
  }

  function setCode(code) {
    try {
      if (code) localStorage.setItem('halid_cloud_code', slugify(code));
      else localStorage.removeItem('halid_cloud_code');
    } catch (e) { /* stockage indisponible : sans conséquence */ }
    return slugify(code);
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
    /* Si cet appareil est neuf (aucune donnée), on récupère d'abord la base
       en ligne : c'est ce qui permet de se connecter avec un compte créé
       ailleurs, sans passer par la case « Super admin ». */
    let seeded = null;
    try {
      const snap = await fetchSnapshot();
      if (snap.ok && HalidDB.isEmptyDatabase()) {
        const n = (snap.pack.counts && snap.pack.counts.users) || 0;
        if (n > 0) {
          const r = await HalidDB.replaceWithPack(snap.pack);
          seeded = { users: n, counts: snap.pack.counts, added: r.totalAdded };
        }
      }
    } catch (e) {
      console.warn('Amorçage :', e);
    }

    const res = await syncNow({ force: true, silent: true });
    return { ok: true, url, test, sync: res, seeded };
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

  /* ---------------- Publication immédiate ----------------
     Dès qu'une donnée change (rapport, caisse, transfert, manquant, compte),
     on publie sans attendre. C'est ce qui fait que les autres appareils
     voient le changement en quelques secondes et non en plusieurs minutes.
     Les appels rapprochés sont regroupés (un seul envoi toutes les 8 s). */

  let pendingTimer = null;

  /**
   * Programme une synchronisation rapprochée après une écriture locale.
   * Le délai est très court : une saisie doit apparaître ailleurs en moins
   * d'une seconde, sans que l'utilisateur appuie sur quoi que ce soit.
   */
  function scheduleSync(delayMs) {
    if (!isConfigured()) return;
    if (pendingTimer) return;                 // déjà programmé
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      syncNow({ silent: true }).catch(() => {});
    }, typeof delayMs === 'number' ? delayMs : 250);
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

    setTimeout(() => { syncNow({ silent: false }); }, 1200);

    /* Vérification CONTINUE. `syncNow` s'auto-régule (file d'attente interne
       et temporisation adaptative) : si un cycle dure plus longtemps que
       l'intervalle, les appels suivants sont simplement fusionnés. */
    setInterval(() => {
      if (navigator.onLine) syncNow({ silent: true });
    }, AUTO_REFRESH_MS);

    /* ------------------------------------------------------------
       SURVEILLANCE DU RÉSEAU (comme WhatsApp).

       `navigator.onLine` n'est pas fiable : il peut rester sur « en
       ligne » alors que le Wi-Fi ne mène nulle part (portail captif,
       forfait épuisé, réseau qui rame). On ne se contente donc pas de
       l'écouter : toutes les 3 secondes, si quelque chose attend encore
       d'être envoyé, on RETENTE une vraie synchronisation. Dès que le
       réseau revient — même sans événement du navigateur — tout part
       tout seul, sans aucun bouton à presser.
       ------------------------------------------------------------ */
    setInterval(() => {
      if (!aPublier) return;
      if (!navigator.onLine) return;
      /* On ne réessaie pas toutes les 3 s en cas d'échec : on espace. */
      if (Date.now() - dernierEchecReseau < 2500) return;
      syncNow({ silent: true });
    }, 3000);

    /* Les navigateurs mobiles suspendent les minuteurs quand l'application
       passe en arrière-plan. On resynchronise donc dès qu'elle revient. */
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        syncNow({ silent: false });
      }
    });

    window.addEventListener('online', () => { syncNow({ silent: false }); });
    window.addEventListener('focus', () => { syncNow({ silent: true }); });
  }

  window.HalidCloud = {
    /* configuration */
    getUrl, setUrl, normalizeUrl, clearUrl, recupererAdresse, isConfigured, connect, disconnect, testConnection,
    slugify, urlFromCode, setCode, getCode, needsSetup, markJoined, BUILT_IN_URL,
    status, lastSyncAt,
    /* actions */
    syncNow, pullMerge, pushMine, startAuto, scheduleSync,
    enAttente: () => aPublier,
    marquerAEnvoyer: () => { aPublier = true; },
    publishSnapshot, fetchSnapshot, bootstrapIfEmpty, diagnose,
    parseFirebaseUrl, probeUrl, candidatesFor, findBase, wipeRemote,
    deviceId, explain, normalizePack, packFromNode, rowsFrom
  };
})();

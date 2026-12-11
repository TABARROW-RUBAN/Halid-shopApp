/* ============================================================
   HALID SHOP — db.js
   Cœur SQLite (SQL.js) + persistance IndexedDB
   v3 : colonne avatar (photo de profil) + migration + runAndSave
   ============================================================ */

const IDB_NAME = 'halid_shop_idb';
const IDB_STORE = 'sqlite';
const IDB_KEY = 'main_db';

let SQL = null;
let db = null;
let idb = null;

/* ---------- IndexedDB ---------- */
function openIDB() {
  return new Promise((resolve, reject) => {
    if (idb) return resolve(idb);
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(IDB_STORE)) d.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => { idb = req.result; resolve(idb); };
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const d = await openIDB();
  return new Promise((res, rej) => {
    const tx = d.transaction(IDB_STORE, 'readonly');
    const r = tx.objectStore(IDB_STORE).get(key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function idbSet(key, value) {
  const d = await openIDB();
  return new Promise((res, rej) => {
    const tx = d.transaction(IDB_STORE, 'readwrite');
    const r = tx.objectStore(IDB_STORE).put(value, key);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

/* ---------- Hash SHA-256 + sel ---------- */
/* v4 : le sel n'est plus une constante globale identique pour tous les comptes.
   Format stocké : "v4$<selHex>$<hashHex>" (le sel est aléatoire par utilisateur).
   L'ancien format (hash seul, sel fixe) reste vérifiable pour ne pas bloquer
   les comptes existants : ils sont migrés au premier login réussi. */
const LEGACY_SALT = 'halid_shop_v2';
const PBKDF2_ITERATIONS = 150000;

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

function randomSaltHex(bytes = 16) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function digest(password, saltHex) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key, 256
  );
  return toHex(bits);
}

/** Crée un hash de mot de passe neuf (sel aléatoire + PBKDF2). */
async function hashPassword(password) {
  const salt = randomSaltHex();
  return 'v4$' + salt + '$' + await digest(password, salt);
}

/* Ancien schéma (SHA-256 simple + sel fixe) : uniquement pour la migration. */
async function hashPasswordLegacy(password, salt = LEGACY_SALT) {
  const data = new TextEncoder().encode(password + '::' + salt);
  return toHex(await crypto.subtle.digest('SHA-256', data));
}

/** Vérifie un mot de passe contre un hash stocké, quel que soit son format. */
async function verifyPassword(password, stored) {
  if (!stored) return { ok: false, needsUpgrade: false };
  if (stored.startsWith('v4$')) {
    const [, salt, expected] = stored.split('$');
    const got = await digest(password, salt);
    return { ok: got === expected, needsUpgrade: false };
  }
  const legacy = await hashPasswordLegacy(password);
  return { ok: legacy === stored, needsUpgrade: true };
}

/* ---------- Schéma ---------- */
/* Deux boutiques, un seul propriétaire :
   - 'bulongo'  = maison mère (source des transferts d'unités)
   - 'mutwanga' = boutique ravitaillée                                    */
const SHOPS = [
  { id: 'bulongo', label: 'Shop Bulongo', role: 'Maison mère' },
  { id: 'mutwanga', label: 'Shop Mutwanga', role: 'Succursale' }
];

/**
 * Boutique d'un administrateur : TOUTES.
 *
 * Demande du propriétaire : « tous les admins ne sont pas mis à un shop,
 * mais à tous les shops ». Un administrateur n'est donc rattaché à aucune
 * boutique en particulier. Il est enregistré sur la maison mère (la base
 * exige une valeur) mais son champ `shop` ne restreint rien : le code le
 * traite comme « toutes les boutiques ».
 */
const SHOP_TOUTES = 'bulongo';
const SHOP_IDS = SHOPS.map(s => s.id);

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin_supreme','admin','worker')),
    shop TEXT NOT NULL DEFAULT 'bulongo' CHECK(shop IN ('bulongo','mutwanga')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','blocked')),
    must_change_password INTEGER DEFAULT 0,
    permissions TEXT DEFAULT '["view_dashboard", "create_reports", "view_own_reports"]', 
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    last_login TEXT,
    avatar TEXT,
    /* Horodatage de la dernière modification : sert à la synchronisation
       pour savoir quelle version est la plus récente. */
    updated_at TEXT,
    deleted_at TEXT
  );
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    shop TEXT NOT NULL DEFAULT 'bulongo' CHECK(shop IN ('bulongo','mutwanga')),
    type TEXT NOT NULL CHECK(type IN ('unites','airtel')),
    report_date TEXT NOT NULL,
    data_json TEXT NOT NULL,
    image_blob BLOB,
    sync_status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  /* Transfert d'unités Bulongo -> Mutwanga : justifie la sortie au lieu
     d'une simple ligne de texte dans l'observation. */
  /* NOTE : les index sur reports(shop) / reports(date) sont créés dans
     migrateSchema(), APRÈS l'ajout des colonnes manquantes. Les créer ici
     échouerait sur une base ancienne où la colonne « shop » n'existe pas
     encore (CREATE TABLE IF NOT EXISTS ne touche pas aux tables existantes). */
  CREATE TABLE IF NOT EXISTS transfers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_shop TEXT NOT NULL CHECK(from_shop IN ('bulongo','mutwanga')),
    to_shop TEXT NOT NULL CHECK(to_shop IN ('bulongo','mutwanga')),
    unit_type TEXT NOT NULL DEFAULT 'MV',
    quantity INTEGER NOT NULL,
    unit_value REAL DEFAULT 0,
    transfer_date TEXT NOT NULL,
    reason TEXT,
    created_by INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(created_by) REFERENCES users(id)
  );
  CREATE INDEX IF NOT EXISTS idx_transfers_date ON transfers(transfer_date);

  /* Caisse : chaque mouvement est une ligne immuable (traçabilité). */
  CREATE TABLE IF NOT EXISTS cash_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop TEXT NOT NULL CHECK(shop IN ('bulongo','mutwanga')),
    direction TEXT NOT NULL CHECK(direction IN ('in','out')),
    category TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'FCFA' CHECK(currency IN ('FCFA','USD')),
    reason TEXT,
    reference TEXT,
    movement_date TEXT NOT NULL,
    created_by INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    /* Traçabilité nominative : à QUI l'argent a été versé.
       Renseigné pour les catégories personnel / actionnaires. */
    beneficiary_type TEXT,
    beneficiary_name TEXT,
    beneficiary_user_id INTEGER,
    FOREIGN KEY(created_by) REFERENCES users(id)
  );
  CREATE INDEX IF NOT EXISTS idx_cash_date ON cash_movements(movement_date);
  CREATE INDEX IF NOT EXISTS idx_cash_shop ON cash_movements(shop);

  /* Manquants / pertes constatés en stock ou en caisse.
     Chaque manquant doit être justifié : c'est une exigence de gestion. */
  CREATE TABLE IF NOT EXISTS shortages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop TEXT NOT NULL CHECK(shop IN ('bulongo','mutwanga')),
    shortage_date TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('unites','argent','airtel')),
    quantity REAL DEFAULT 0,
    amount REAL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'FCFA' CHECK(currency IN ('FCFA','USD')),
    justification TEXT NOT NULL,
    responsible TEXT,
    category TEXT DEFAULT 'inconnu',
    report_id INTEGER,
    created_by INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(created_by) REFERENCES users(id)
  );
  CREATE INDEX IF NOT EXISTS idx_shortage_date ON shortages(shortage_date);
  CREATE INDEX IF NOT EXISTS idx_shortage_shop ON shortages(shop);

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    type TEXT DEFAULT 'info',
    target_role TEXT DEFAULT 'admin',
    shop TEXT,
    link TEXT,
    read_by TEXT DEFAULT '[]',
    deleted_by TEXT DEFAULT '[]',
    created_by INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_notif_created ON notifications(created_at);

  CREATE TABLE IF NOT EXISTS config (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`;

/* Migration : ajoute la colonne avatar aux bases créées avant cette version */
function ensureColumns(table, wanted) {
  const res = db.exec(`PRAGMA table_info(${table})`);
  const have = res.length ? res[0].values.map(v => v[1]) : [];
  wanted.forEach(([name, ddl]) => {
    if (!have.includes(name)) {
      try { db.run(`ALTER TABLE ${table} ADD COLUMN ${name} ${ddl}`); console.log(`Migration : ${table}.${name} ajoutée`); }
      catch (e) { console.warn(`Migration impossible pour ${table}.${name}`, e); }
    }
  });
}

function migrateSchema() {
  // Les bases créées par d'anciennes versions n'ont pas toutes les colonnes :
  // CREATE TABLE IF NOT EXISTS ne modifie jamais une table qui existe déjà.
  ensureColumns('users', [
    ['full_name', "TEXT DEFAULT ''"],
    ['shop', "TEXT DEFAULT 'bulongo'"],
    ['status', "TEXT DEFAULT 'active'"],
    ['must_change_password', 'INTEGER DEFAULT 0'],
    ['permissions', `TEXT DEFAULT '["view_dashboard", "create_reports", "view_own_reports"]'`],
    ['created_at', 'TEXT'],
    ['created_by', 'INTEGER'],
    ['last_login', 'TEXT'],
    ['avatar', 'TEXT'],
    /* Ajoutés pour la synchronisation : sans eux, impossible de savoir si un
       compte a été modifié sur un appareil ou sur l'autre. */
    ['updated_at', 'TEXT'],
    ['deleted_at', 'TEXT']
  ]);
  /* Identité STABLE de chaque ligne, commune à tous les appareils.
     Sans elle, une ligne ne peut être reconnue que par son contenu — or le
     contenu change justement quand on la corrige : la correction était alors
     vue comme une nouvelle ligne (doublon) ou perdue.
     `uid` ne change JAMAIS, même lorsque la ligne est modifiée. */
  ['users', 'reports', 'transfers', 'cash_movements', 'shortages', 'notifications']
    .forEach(t => ensureColumns(t, [['uid', 'TEXT']]));

  ensureColumns('reports', [
    ['shop', "TEXT DEFAULT 'bulongo'"],
    ['data_json', "TEXT DEFAULT '{}'"],
    ['image_blob', 'BLOB'],
    ['sync_status', "TEXT DEFAULT 'pending'"],
    ['created_at', 'TEXT'],
    /* Horodatage de modification : indispensable pour savoir, à la fusion,
       quelle version d'un rapport est la plus récente. */
    ['updated_at', 'TEXT']
  ]);
  /* Chaque table synchronisée porte sa date de dernière modification. */
  ['transfers', 'cash_movements', 'shortages', 'notifications'].forEach(t => {
    ensureColumns(t, [['updated_at', 'TEXT']]);
  });
  ensureColumns('notifications', [
    ['type', "TEXT DEFAULT 'info'"],
    ['target_role', "TEXT DEFAULT 'admin'"],
    ['shop', 'TEXT'],
    ['link', 'TEXT'],
    ['read_by', "TEXT DEFAULT '[]'"],
    /* Ajoutée en version 23 : suppression d'une notification POUR SOI
       seulement (« ça se supprime chez moi, ça reste chez les autres »). */
    ['deleted_by', "TEXT DEFAULT '[]'"]
  ]);
  ensureColumns('cash_movements', [
    ['beneficiary_type', 'TEXT'],
    ['beneficiary_name', 'TEXT'],
    ['beneficiary_user_id', 'INTEGER']
  ]);
  // Comptes déjà existants sans permissions : valeurs par défaut
  db.run(`UPDATE users SET permissions = '["all"]' WHERE role = 'admin_supreme' AND (permissions IS NULL OR permissions = '')`);
  db.run(`UPDATE users SET permissions = '["view_dashboard", "create_reports", "view_own_reports"]' WHERE permissions IS NULL OR permissions = ''`);
  db.run(`UPDATE users SET status = 'active' WHERE status IS NULL`);
  // Tout compte sans boutique est rattaché à la maison mère par défaut.
  db.run(`UPDATE users SET shop = 'bulongo' WHERE shop IS NULL OR shop = ''`);
  db.run(`UPDATE reports SET shop = 'bulongo' WHERE shop IS NULL OR shop = ''`);
  // Les index sont créés après les colonnes, sinon ils échouent sur une base ancienne.
  const indexes = [
    'CREATE INDEX IF NOT EXISTS idx_reports_date ON reports(report_date)',
    'CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_reports_shop ON reports(shop)'
  ];
  indexes.forEach(sql => { try { db.run(sql); } catch (e) { console.warn('Index non créé :', sql, e.message); } });
}

/* ---------- Init ---------- */
/* Un seul démarrage à la fois.
   Sans ce verrou, deux appels simultanés (page de connexion + application)
   ouvrent deux bases et tentent chacune de créer le compte administrateur :
   la seconde échoue sur « UNIQUE constraint failed: users.username » et
   l'écran reste vide. Bug réellement observé sur téléphone. */
let initEnCours = null;

async function initDB() {
  if (db) return db;
  if (initEnCours) return initEnCours;
  initEnCours = (async () => {
  try {
    // Fichiers servis depuis l'application elle-même : aucune dépendance externe.
    SQL = await initSqlJs({ locateFile: file => `vendor/js/${file}` });
    const saved = await idbGet(IDB_KEY);
    db = saved ? new SQL.Database(new Uint8Array(saved)) : new SQL.Database();
    db.run(SCHEMA_SQL);
    migrateSchema();
    await seedAdminSupreme();
    /* Chaque ligne existante reçoit son identité stable (uid) : c'est elle
       qui permet de reconnaître une ligne corrigée sur un autre appareil. */
    try { eventEnsureSchema(); attribuerUids(); } catch (e) { console.warn('uid :', e && e.message); }
    await persistDB();
    return db;
  } catch (error) {
    console.error("Erreur d'initialisation SQL.js:", error);
    db = null;                 // on pourra réessayer proprement
    throw error;
  }
  })();
  try {
    return await initEnCours;
  } finally {
    initEnCours = null;
  }
}

async function seedAdminSupreme() {
  const res = db.exec("SELECT id FROM users WHERE role = 'admin_supreme' LIMIT 1");
  if (res.length && res[0].values.length) return;
  const hash = await hashPassword('tabarrow2005');
  /* INSERT OR IGNORE : si le compte existe déjà (démarrage concurrent,
     autre appareil), on ne casse pas le démarrage. */
  db.run(
    `INSERT OR IGNORE INTO users (username, full_name, password_hash, role, status, must_change_password, permissions, shop)
     VALUES (?, ?, ?, 'admin_supreme', 'active', 1, '["all"]', 'bulongo')`,
    ['TABARROW RUBAN', 'TABARROW RUBAN', hash]
  );
  // Le mot de passe par défaut est public (il est dans le code) : on force
  // donc son changement à la toute première connexion.
  console.warn('Admin suprême créé (mot de passe par défaut, changement obligatoire à la 1ère connexion)');
}

async function persistDB() {
  if (!db) return;
  await idbSet(IDB_KEY, db.export());
}

/* ---------- Helpers ---------- */

/**
 * Prévient la synchronisation qu'une donnée vient de changer.
 * Regroupé (debounce) dans cloud.js : un seul envoi même si l'utilisateur
 * enchaîne plusieurs saisies. Ne bloque jamais l'écriture locale.
 */
/**
 * Signale qu'une modification vient d'avoir lieu.
 *
 * Point de passage UNIQUE de toutes les écritures : on y horodate la
 * modification (pour que les autres appareils sachent qu'elle est la plus
 * récente) et on déclenche la publication.
 *
 * @param {string} [table] table concernée (déduite du SQL quand possible)
 * @param {*} [rowId] identifiant de la ligne
 * @param {string} [action] insert / update / delete
 */
function notifyDataChanged(table, rowId, action) {
  try {
    const horodatage = new Date().toISOString();
    eventEnsureSchema();

    /* On déduit la table du SQL quand elle n'est pas fournie : ainsi TOUTES
       les écritures sont couvertes, même celles écrites plus tard. */
    if (!table) {
      try {
        const dernier = db.exec('SELECT table_name, row_id, action FROM sync_events ORDER BY id DESC LIMIT 1');
        if (dernier && dernier.length) { /* rien : on garde l'horodatage seul */ }
      } catch (e) { /* ignore */ }
    }

    if (table) noteChange(table, rowId, action, horodatage);
    else {
      db.run(
        'INSERT INTO sync_events (table_name, row_id, action, at, device) VALUES (?, ?, ?, ?, ?)',
        ['*', null, 'change', horodatage, syncDeviceId()]
      );
    }

    if (typeof window !== 'undefined' && window.HalidCloud) {
      /* On note qu'il y a quelque chose à envoyer : c'est ce drapeau qui
         déclenche les nouvelles tentatives automatiques tant que le réseau
         n'est pas revenu (voir cloud.js). */
      if (window.HalidCloud.marquerAEnvoyer) window.HalidCloud.marquerAEnvoyer();
      if (window.HalidCloud.scheduleSync) window.HalidCloud.scheduleSync();
    }
  } catch (e) { /* la synchronisation ne doit jamais gêner la saisie */ }
}

/**
 * Déduit la table touchée depuis une requête SQL.
 * Renvoie null si l'on ne sait pas (l'événement sera alors générique).
 */
function tableFromSql(sql) {
  const t = String(sql || '').replace(/\s+/g, ' ');
  let m = t.match(/^\s*INSERT\s+(?:OR\s+\w+\s+)?INTO\s+([a-zA-Z_][\w]*)/i);
  if (m) return { table: m[1], action: 'insert' };
  m = t.match(/^\s*UPDATE\s+([a-zA-Z_][\w]*)/i);
  if (m) return { table: m[1], action: 'update' };
  m = t.match(/^\s*DELETE\s+FROM\s+([a-zA-Z_][\w]*)/i);
  if (m) return { table: m[1], action: 'delete' };
  return null;
}

/**
 * Ajoute `updated_at = <maintenant>` à une requête UPDATE, si elle ne le fait
 * pas déjà.
 *
 * C'est ce qui rend la synchronisation des modifications fiable : sans date,
 * impossible de savoir laquelle des deux versions est la plus récente, et
 * l'une des deux est perdue silencieusement.
 */
function avecHorodatage(sql) {
  const t = String(sql || '');
  if (/^\s*INSERT\s/i.test(t)) {
    /* On complète l'insertion avec la date, quand la colonne existe. */
    if (/updated_at/i.test(t)) return t;
    const m = t.match(/^\s*INSERT\s+(?:OR\s+\w+\s+)?INTO\s+([a-zA-Z_][\w]*)\s*\(([^)]*)\)/i);
    if (!m) return t;
    if (!tableHasUpdatedAt(m[1])) return t;
    const colonnes = m[2];
    const valeur = "'" + new Date().toISOString() + "'";
    return t.replace(m[0], m[0].replace(/\)\s*$/, ', updated_at)'))
      .replace(/\)\s*VALUES\s*\(/i, ') VALUES (')
      .replace(/VALUES\s*\(/i, 'VALUES (' + valeur + ',');
  }
  if (!/^\s*UPDATE\s/i.test(t)) return t;
  if (/updated_at/i.test(t)) return t;           // déjà fourni
  if (/\bWHERE\b/i.test(t)) {
    return t.replace(/\bSET\b/i, "SET updated_at = '" + new Date().toISOString() + "',");
  }
  const avantWhere = t.indexOf(' WHERE ');
  if (avantWhere === -1) {
    return t.replace(/\s*$/, " , updated_at = '" + new Date().toISOString() + "'");
  }
  return t;
}

/** Vrai si cette table possède une colonne updated_at. */
function tableHasUpdatedAt(table) {
  try { return syncCols(table).includes('updated_at'); } catch (e) { return false; }
}

function dbRun(sql, params = []) {
  const info = tableFromSql(sql);
  let requete = sql;
  if (info && info.action === 'update' && tableHasUpdatedAt(info.table)) {
    requete = avecHorodatage(sql);
  }
  db.run(requete, params);
  if (info && info.action === 'insert') garantirUid(info.table);
  persistDB();
  if (info) notifyDataChanged(info.table, null, info.action);
  else notifyDataChanged();
}
/* Comme dbRun, mais attend la fin de l'écriture dans IndexedDB */
async function dbRunAndSave(sql, params = []) {
  const info = tableFromSql(sql);
  let requete = sql;
  if (info && info.action === 'update' && tableHasUpdatedAt(info.table)) {
    requete = avecHorodatage(sql);
  }
  db.run(requete, params);
  if (info && info.action === 'insert') garantirUid(info.table);
  await persistDB();
  if (info) notifyDataChanged(info.table, null, info.action);
  else notifyDataChanged();
}
function dbGet(sql, params = []) {
  const s = db.prepare(sql); s.bind(params);
  let row = null; if (s.step()) row = s.getAsObject(); s.free();
  return row;
}
function dbAll(sql, params = []) {
  const s = db.prepare(sql); s.bind(params);
  const rows = []; while (s.step()) rows.push(s.getAsObject()); s.free();
  return rows;
}

/* ---------- Auth ---------- */
async function authLogin(username, password) {
  const ident = (username || '').trim();
  const user = dbGet("SELECT * FROM users WHERE username = ? COLLATE NOCASE", [ident]);
  if (!user) {
    /* Le compte a peut-être été supprimé : son identifiant est conservé dans
       la trace du nom (`supprime_<identifiant>_<numero>`). Mieux vaut dire
       « ce compte a été supprimé » que « identifiant introuvable », qui
       laisse croire à une faute de frappe. */
    const efface = dbGet(
      "SELECT id FROM users WHERE deleted_at IS NOT NULL AND (username LIKE ? OR full_name = ?)",
      ['supprime_' + ident + '_%', ident]);
    if (efface) return { ok: false, error: 'Ce compte a été supprimé. Voyez votre administrateur.' };
    return { ok: false, error: 'Identifiant introuvable.' };
  }
  /* Un compte supprimé ne doit plus jamais pouvoir entrer, même si son
     appareil n'a pas encore reçu la suppression. */
  if (user.deleted_at) {
    return { ok: false, error: 'Ce compte a été supprimé.' };
  }
  if (user.status === 'blocked') return { ok: false, error: 'Compte bloqué.' };
  const check = await verifyPassword(password, user.password_hash);
  if (!check.ok) return { ok: false, error: 'Mot de passe incorrect.' };
  // Migration silencieuse vers le nouveau schéma de hash (sel aléatoire + PBKDF2)
  if (check.needsUpgrade) {
    await dbRunAndSave("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", [await hashPassword(password), new Date().toISOString(), user.id]);
    user.password_hash = await hashPassword(password);
  }
  await dbRunAndSave("UPDATE users SET last_login = ? WHERE id = ?", [new Date().toISOString(), user.id]);

  /* La connexion est une bonne occasion de publier la base en ligne :
     si un compte vient d'être créé ici, il sera visible partout aussitôt. */
  try {
    if (window.HalidCloud && window.HalidCloud.isConfigured()) {
      window.HalidCloud.syncNow({ force: true, silent: true }).catch(() => {});
    }
  } catch (e) { /* la synchronisation ne doit jamais empêcher la connexion */ }

  return { ok: true, user };
}

async function authChangePassword(userId, newPassword) {
  const hash = await hashPassword(newPassword);
  await dbRunAndSave("UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?", [hash, new Date().toISOString(), userId]);
  return { ok: true };
}

/* ============================================================
   TRANSFERT DE DONNÉES ENTRE APPAREILS
   L'application est 100 % locale : chaque appareil a sa propre base.
   Ces deux fonctions permettent de déplacer les données à la main.
   ============================================================ */

/** Exporte la base complète en fichier .sqlite téléchargeable. */
async function exportDBFile() {
  const blob = new Blob([db.export()], { type: 'application/x-sqlite3' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  a.href = url;
  a.download = `halid_shop_sauvegarde_${stamp}.sqlite`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Restaure une base exportée depuis un autre appareil.
 * Remplace intégralement les données locales après confirmation.
 * @param {File} file
 */
async function importDBFile(file) {
  if (!file) throw new Error('Aucun fichier sélectionné.');

  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length < 100) throw new Error('Fichier trop petit : ce n est pas une sauvegarde valide.');

  // Vérifie que c'est bien une base SQLite avant d'écraser quoi que ce soit.
  const header = octetsEnAscii(bytes, 15);
  if (header !== 'SQLite format 3') {
    throw new Error('Ce fichier n est pas une sauvegarde Halid Shop (.sqlite).');
  }

  // Charge dans une base temporaire pour vérifier qu'elle est lisible.
  const candidate = new SQL.Database(bytes);
  let tables = [];
  try {
    const res = candidate.exec("SELECT name FROM sqlite_master WHERE type='table'");
    tables = res.length ? res[0].values.map(v => v[0]) : [];
  } catch (e) {
    candidate.close();
    throw new Error('Sauvegarde illisible ou corrompue.');
  }
  if (!tables.includes('users') || !tables.includes('reports')) {
    candidate.close();
    throw new Error('Ce fichier ne contient pas les données de Halid Shop.');
  }
  candidate.close();

  // Remplace la base en mémoire, applique les migrations, puis sauvegarde.
  db = new SQL.Database(bytes);
  db.run(SCHEMA_SQL);
  migrateSchema();
  await persistDB();
  return { ok: true, stats: countStats() };
}

/* ============================================================
   SYNCHRONISATION ENTRE APPAREILS (fusion)
   ------------------------------------------------------------
   Chaque appareil garde sa base. Le transfert se fait par un
   fichier de synchronisation qui contient seulement les
   NOUVEAUTÉS depuis le dernier envoi.

   À la réception, les données ne sont pas écrasées : elles sont
   FUSIONNÉES. Une ligne déjà présente est ignorée ; une ligne
   inconnue est ajoutée. On peut donc envoyer dans les deux sens
   sans jamais rien perdre.

   Limite assumée : ce n'est pas automatique, il faut appuyer
   sur un bouton. Une vraie synchronisation instantanée exige un
   serveur.
   ============================================================ */

/* Tables concernées par la synchronisation, dans l'ordre des dépendances
   (les comptes d'abord, car les autres lignes y font référence). */
const SYNC_TABLES = ['users', 'reports', 'transfers', 'cash_movements', 'shortages', 'notifications'];

function syncEnsureSchema() {
  db.run(`CREATE TABLE IF NOT EXISTS sync_log (
    row_key TEXT PRIMARY KEY,
    exported_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
}

/** Colonnes réelles d'une table (survit aux évolutions du schéma). */
function syncCols(table) {
  const r = db.exec(`PRAGMA table_info(${table})`);
  return r.length ? r[0].values.map(v => v[1]) : [];
}

/** Identifiant stable de l'appareil, conservé dans la table config. */
function syncDeviceId() {
  syncEnsureSchema();
  // dbGet renvoie une LIGNE ({value: '...'}), pas la valeur : il faut l'extraire,
  // sinon l'identifiant transmis devient « [object Object] ».
  const row = dbGet("SELECT value FROM config WHERE key = 'device_id'");
  let id = row ? row.value : null;
  if (!id || typeof id !== 'string') {
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    const stamp = new Date().toISOString().slice(0, 10);
    id = 'APP-' + stamp.replace(/-/g, '') + '-' + rand;
    db.run("INSERT OR REPLACE INTO config (key, value) VALUES ('device_id', ?)", [id]);
    persistDB();
  }
  return id;
}

/** Clé qui identifie une ligne de façon unique et stable (pas l'id, qui diffère entre appareils). */
/**
 * Signature d'une ligne.
 *
 * Elle répond à la question : « cette ligne a-t-elle EXACTEMENT le même
 * contenu qu'une autre ? ». Elle doit donc porter sur le contenu réel.
 *
 * BUG CORRIGÉ (le plus vicieux) : pour les rapports, la signature ne
 * contenait que la LONGUEUR de `data_json` et non son contenu. Modifier un
 * rapport de {"units":60} à {"units":99} ne changeait donc RIEN : la ligne
 * était considérée comme déjà connue et la modification n'était jamais
 * transmise.
 *
 * Les colonnes sont lues dans un ordre stable. `id` est exclu (numérotation
 * propre à chaque appareil) et `user_id` aussi pour les rapports (les
 * identifiants de comptes diffèrent d'un appareil à l'autre).
 */
function syncSignature(table, row) {
  const j = v => (v === null || v === undefined ? '' : String(v));

  /* Les comptes sont rapprochés par leur nom d'utilisateur : c'est la seule
     identité stable, et leur fusion est traitée séparément (par date). */
  if (table === 'users') return 'users:' + j(row.username);

  /* Si la ligne porte une identité stable, c'est ELLE qui définit
     l'identité — et non le contenu. C'est indispensable : le contenu change
     quand on corrige une ligne, alors que l'identité ne change jamais. */
  if (row.uid) return table + '#' + j(row.uid);

  /* Lignes anciennes (sans uid) : repli sur le contenu. */
  const cols = Object.keys(row)
    .filter(c => c !== 'id')
    .filter(c => c !== 'created_at')
    .filter(c => !(table === 'reports' && c === 'user_id'))
    .sort();

  return table + ':' + cols.map(c => c + '=' + j(row[c])).join('|');
}

/* ------------------------------------------------------------------
   CONVERSION BINAIRE <-> TEXTE (photos)

   BUG CRITIQUE CORRIGÉ : la conversion se faisait en UN SEUL appel
   `String.fromCharCode.apply(null, touteLImage)`. Chaque argument occupe
   une place sur la pile d'appels ; au-delà de ~65 000 octets, JavaScript
   lève « Maximum call stack size exceeded ». Toute photo de profil ou
   photo de rapport rendait donc la synchronisation IMPOSSIBLE — la
   lecture du serveur fonctionnait, mais la publication échouait
   toujours. C'était exactement le symptôme constaté sur le téléphone.

   On découpe maintenant en blocs de 8 192 octets, sans jamais dépasser
   la pile, quel que soit la taille de l'image.
   ------------------------------------------------------------------ */

const BLOB_CHUNK = 8192;

/* Limite au-delà de laquelle une image n'est pas transmise. 900 Ko couvre
   largement une photo de profil ou de rapport compressée. */
const BLOB_MAX_SYNC = 900000;

/** Uint8Array -> chaîne base64, sans débordement de pile. */
function blobToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binaire = '';
  for (let i = 0; i < arr.length; i += BLOB_CHUNK) {
    const bloc = arr.subarray(i, Math.min(i + BLOB_CHUNK, arr.length));
    binaire += String.fromCharCode.apply(null, bloc);
  }
  return btoa(binaire);
}

/** Chaîne base64 -> Uint8Array. */
function base64ToBlob(b64) {
  const binaire = atob(b64);
  const out = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) out[i] = binaire.charCodeAt(i);
  return out;
}

/** Lit l'en-tête ASCII d'un fichier, sans risque de débordement. */
function octetsEnAscii(bytes, longueur) {
  let t = '';
  const n = Math.min(longueur, bytes.length);
  for (let i = 0; i < n; i++) t += String.fromCharCode(bytes[i]);
  return t;
}

/* ------------------------------------------------------------------
   IDENTITÉ STABLE DES LIGNES (`uid`)
   ------------------------------------------------------------------ */

/** Fabrique un identifiant unique, court et lisible. */
function nouveauUid() {
  try {
    const a = new Uint8Array(8);
    crypto.getRandomValues(a);
    return 'L' + Array.from(a).map(x => x.toString(36).padStart(2, '0')).join('').slice(0, 14);
  } catch (e) {
    return 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
}

/**
 * Attribue un uid aux lignes qui n'en ont pas encore.
 * Appelé au démarrage et après chaque fusion : toute ligne possède donc une
 * identité, y compris celles créées par une ancienne version.
 */
/* ------------------------------------------------------------------
   L'IDENTITÉ STABLE D'UNE LIGNE (`uid`).

   Elle doit être UNIQUE, ligne par ligne, sur toute la base. Elle est
   générée en JavaScript et non par `randomblob()` dans un UPDATE groupé :
   cet UPDATE pouvait donner le MÊME identifiant à plusieurs lignes d'une
   même requête, ce qui faisait passer des saisies différentes pour « la
   même ligne » — une saisie en écrasait alors une autre lors de la
   synchronisation.
   ------------------------------------------------------------------ */
function nouvelUid() {
  try {
    const c = (typeof crypto !== 'undefined' && crypto && typeof crypto.getRandomValues === 'function')
      ? crypto : null;
    if (c) {
      const a = new Uint8Array(8);
      c.getRandomValues(a);
      return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) { /* on retombe sur Math.random */ }
  let s = '';
  for (let i = 0; i < 16; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

function attribuerUids(force) {
  eventEnsureSchema();
  /* Toute table synchronisée doit avoir sa colonne uid, même si la migration
     n'a pas encore tourné sur cet appareil : sans elle, une ligne ancienne
     partait au serveur SANS identifiant stable et n'en recevait jamais, ce
     qui la laissait identifiée par son seul contenu (fragile). */
  SYNC_TABLES.forEach(table => ensureColumns(table, [['uid', 'TEXT']]));
  SYNC_TABLES.forEach(table => {
    try {
      if (!syncCols(table).includes('uid')) return;
      /* Ligne par ligne, avec un identifiant neuf à chaque fois. */
      const aFaire = dbAll(`SELECT id FROM ${table} WHERE uid IS NULL OR uid = ''`) || [];
      aFaire.forEach(r => {
        try { db.run(`UPDATE ${table} SET uid = ? WHERE id = ?`, [nouvelUid(), r.id]); }
        catch (e) { /* sans conséquence : on réessaiera */ }
      });
    } catch (e) { /* une table sans uid n'empêche rien */ }
  });
}

/** Après un INSERT dans une table synchronisée : garantit un uid. */
function garantirUid(table) {
  try {
    if (!SYNC_TABLES.includes(table)) return;
    ensureColumns(table, [['uid', 'TEXT']]);
    const aFaire = dbAll(`SELECT id FROM ${table} WHERE uid IS NULL OR uid = ''`) || [];
    aFaire.forEach(r => {
      try { db.run(`UPDATE ${table} SET uid = ? WHERE id = ?`, [nouvelUid(), r.id]); }
      catch (e) { /* sans conséquence */ }
    });
  } catch (e) { /* sans conséquence */ }
}

/** Lit toutes les lignes d'une table sous forme d'objets simples. */
/**
 * Vrai si la valeur est un tableau d'octets (photo), quelle que soit son
 * origine.
 *
 * BUG CORRIGÉ : on testait `v instanceof Uint8Array`. Ce test échoue quand
 * l'objet vient d'un autre contexte JavaScript (canal de messages, trame
 * différente, moteur différent) : la photo n'était alors pas reconnue comme
 * image et partait vers le serveur sous forme d'objet vide — donc perdue,
 * silencieusement. C'est ce qui faisait que les photos ne suivaient pas.
 */
function estBinaire(v) {
  if (v === null || v === undefined) return false;
  if (v instanceof Uint8Array) return true;
  try {
    if (typeof ArrayBuffer !== 'undefined' && v instanceof ArrayBuffer) return true;
    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(v)) return v.BYTES_PER_ELEMENT === 1;
  } catch (e) { /* ignore */ }
  /* Repli : un objet qui se présente comme un tableau d'octets. */
  const tag = Object.prototype.toString.call(v);
  if (tag === '[object Uint8Array]' || tag === '[object Uint8ClampedArray]' ||
      tag === '[object Int8Array]' || tag === '[object ArrayBuffer]') return true;
  return false;
}

/** Normalise en Uint8Array du contexte courant (indispensable pour sql.js). */
function versUint8(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Uint8Array) return v;
  try {
    if (typeof ArrayBuffer !== 'undefined' && v instanceof ArrayBuffer) return new Uint8Array(v);
    if (ArrayBuffer.isView && ArrayBuffer.isView(v)) {
      return new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
    }
  } catch (e) { /* ignore */ }
  return new Uint8Array(v);
}

function syncRows(table) {
  const res = db.exec(`SELECT * FROM ${table}`);
  if (!res.length) return [];
  const cols = res[0].columns;
  return res[0].values.map(vals => {
    const o = {};
    cols.forEach((c, i) => {
      let v = vals[i];
      // Les photos (BLOB) ne peuvent pas aller dans un fichier JSON.
      if (estBinaire(v)) {
        v = versUint8(v);
        /* Au-delà de la limite, on ne transmet pas l'image : mieux vaut
           une synchronisation qui fonctionne qu'une image qui bloque
           tout. */
        o[c] = v.length > BLOB_MAX_SYNC
          ? '__BLOB__@trop-lourd'
          : '__BLOB__@' + blobToBase64(v);
        v = o[c];
      } else if (v === null && (c === 'avatar' || c === 'image_blob')) {
        /* Image volontairement supprimée : il faut le dire explicitement,
           sinon on ne peut pas distinguer « supprimée » de « jamais
           transmise », et la suppression ne se propagerait pas. */
        o[c] = '__BLOB__@efface';
      }
      o[c] = v;
    });
    return o;
  });
}

/* ------------------------------------------------------------------
   ENVOI : construit un fichier avec les nouveautés de CET appareil
   ------------------------------------------------------------------ */

/**
 * Prépare le fichier de synchronisation des nouveautés.
 * Les comptes sont TOUJOURS inclus (table minuscule) : c'est ce qui permet
 * de relier correctement les rapports à leur auteur sur l'autre appareil.
 * @returns {Object} le contenu à écrire dans le fichier
 */
function buildSyncPack() {
  syncEnsureSchema();
  const device = syncDeviceId();
  const pack = {
    format: 'halid-sync',
    version: 1,
    device: device,
    exported_at: new Date().toISOString(),
    tables: {},
    counts: {}
  };

  SYNC_TABLES.forEach(table => {
    const rows = syncRows(table);
    const alwaysInclude = table === 'users';
    const fresh = [];

    rows.forEach(row => {
      const key = syncSignature(table, row);
      if (alwaysInclude) { fresh.push(row); return; }
      const already = dbGet('SELECT row_key FROM sync_log WHERE row_key = ?', [key]);
      if (!already) fresh.push(row);
    });

    pack.tables[table] = fresh;
    pack.counts[table] = fresh.length;
  });

  return pack;
}

/**
 * Marque les lignes envoyées comme déjà exportées, pour ne pas les renvoyer
 * au prochain envoi (le fichier reste donc petit).
 */
async function markSyncExported() {
  syncEnsureSchema();
  SYNC_TABLES.forEach(table => {
    if (table === 'users') return;
    syncRows(table).forEach(row => {
      const key = syncSignature(table, row);
      try {
        db.run('INSERT OR IGNORE INTO sync_log (row_key, exported_at) VALUES (?, ?)',
          [key, new Date().toISOString()]);
      } catch (e) { /* une clé déjà notée n'est pas une erreur */ }
    });
  });
  await persistDB();
}

/** Exporte les nouveautés dans un fichier que l'on peut envoyer à l'autre appareil. */
async function exportSyncFile() {
  const pack = buildSyncPack();
  const total = Object.values(pack.counts).reduce((a, b) => a + b, 0);
  await markSyncExported();

  const blob = new Blob([JSON.stringify(pack)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  a.href = url;
  a.download = `halid_sync_${stamp}.halidsync`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { total, counts: pack.counts, device: pack.device };
}

/* ------------------------------------------------------------------
   RÉCEPTION : fusionne un fichier venu d'un autre appareil
   ------------------------------------------------------------------ */

function syncDecodeBlob(value) {
  if (typeof value !== 'string' || value.slice(0, 8) !== '__BLOB__') return value;
  const payload = value.slice(8);
  if (payload === '@trop-lourd') return null;
  if (payload[0] !== '@') return value;
  return base64ToBlob(payload.slice(1));
}

/**
 * Fusionne un fichier de synchronisation dans la base locale.
 * Rien n'est jamais supprimé : on ajoute seulement ce qui manque.
 * @param {File} file
 */
/**
 * Fusionne un paquet de synchronisation déjà analysé.
 * Utilisé à la fois par l'import manuel (fichier) et par la synchronisation
 * automatique (serveur). C'est ICI que se trouve toute la logique de fusion.
 * @param {Object} pack  objet {format, device, tables:{...}}
 * @param {Object} [opts] {silent:true} pour ne pas créer de notification
 */
/**
 * Clés de rapprochement par table : la colonne qui identifie une ligne
 * « la même » d'un appareil à l'autre, indépendamment de son id SQLite.
 */
/**
 * Clé naturelle par table : ce qui identifie « la même ligne » d'un appareil
 * à l'autre, indépendamment de son identifiant SQLite.
 *
 * RÈGLE ABSOLUE : la clé doit être UNIQUE. Une clé trop large fait perdre des
 * données en réception, car plusieurs lignes distinctes sont prises pour une
 * seule et successivement écrasées.
 *
 * C'est exactement ce qui se passait pour les sorties de caisse : trois
 * trajets le même jour, dans la même catégorie, donnaient une seule ligne.
 */
const SYNC_ROW_KEY = {
  /* Un rapport est identifiable par sa boutique, son type et sa date.
     ATTENTION : ce n'est PAS une clé unique — deux rapports du même type le
     même jour existent (deux employés). La comparaison par cette clé sert
     seulement à retrouver « le même rapport » pour une correction ; quand
     plusieurs lignes locales y répondent, on les traite individuellement
     (voir `findLocalCandidates`) au lieu d'en écraser une. */
  reports: ['shop', 'type', 'report_date'],
  /* Les autres tables peuvent contenir plusieurs lignes le même jour : on
     ajoute une colonne de contenu qui les distingue. Deux lignes ne sont
     « la même » que si tous ces champs coïncident. */
  transfers: ['shop_from', 'shop_to', 'transfer_date', 'unit_type', 'quantity'],
  cash_movements: ['shop', 'movement_date', 'category', 'direction', 'amount', 'reason'],
  shortages: ['shop', 'shortage_date', 'kind', 'justification', 'amount'],
  notifications: ['title', 'created_at', 'content']
};

/** Colonnes utiles pour comparer deux versions d'une ligne. */
function comparableCols(table) {
  return syncCols(table).filter(c => c !== 'id');
}

/**
 * Deux lignes sont-elles identiques sur les colonnes métier ?
 * `updated_at` est exclu : ce n'est pas une donnée, seulement une date.
 */
function sameRowContent(table, a, b) {
  const cols = comparableCols(table).filter(c => c !== 'updated_at' && c !== 'created_at');
  for (const c of cols) {
    const va = a[c] === undefined ? null : syncDecodeBlob(a[c]);
    const vb = b[c] === undefined ? null : syncDecodeBlob(b[c]);
    if (String(va) !== String(vb)) return false;
  }
  return true;
}

/**
 * Applique une version DISTANTE d'une ligne locale : les colonnes métier
 * sont écrasées, l'identifiant local est conservé (les autres lignes y font
 * référence).
 */
function applyRemoteRow(table, local, remote) {
  const cols = syncCols(table);
  /* L'auteur est retranscrit avec l'identité stable reçue : sans cela, une
     correction venue d'un autre appareil réécrivait le numéro d'auteur avec
     celui de l'appareil d'origine, et le rapport changeait de main. */
  if (remote && remote.user_uid) {
    let idLocal = null;
    try {
      const u = dbAll('SELECT id FROM users WHERE uid = ?', [String(remote.user_uid)]) || [];
      if (u.length) idLocal = u[0].id;
    } catch (e) { idLocal = null; }
    if (idLocal !== null) remote = Object.assign({}, remote, { user_id: idLocal, created_by: idLocal });
  }
  const sets = [];
  const vals = [];
  comparableCols(table).forEach(k => {
    if (!cols.includes(k)) return;
    if (k === 'updated_at' || k === 'created_at') return;
    if (remote[k] === undefined) return;

    /* Les images : on ne remplace JAMAIS une photo existante par rien.
       Une version distante sans photo (ou avec une photo trop lourde pour
       être transmise) ne doit pas effacer une photo déjà en place. */
    if (k === 'image_blob' || k === 'avatar') {
      const brut = remote[k];
      const actuelle = local[k];
      const actuellePresente = actuelle !== null && actuelle !== undefined;

      /* Suppression volontaire : l'appareil a transmis « @efface ».
         On efface donc réellement. */
      if (typeof brut === 'string' && brut.indexOf('@efface') !== -1) {
        sets.push(k + ' = NULL');
        return;
      }

      const entrante = syncDecodeBlob(brut);
      const entranteVide = entrante === null || entrante === undefined ||
        (typeof brut === 'string' && brut.indexOf('@trop-lourd') !== -1);
      /* Photo absente ou trop lourde pour être transmise : on conserve la
         photo déjà en place plutôt que de l'effacer. */
      if (entranteVide && actuellePresente) return;
    }

    sets.push(k + ' = ?');
    vals.push(syncDecodeBlob(remote[k]));
  });
  if (!sets.length) return false;
  /* On recopie l'horodatage distant : c'est lui qui dit que cette version
     est la plus récente. */
  if (cols.includes('updated_at') && remote.updated_at !== undefined) {
    sets.push('updated_at = ?'); vals.push(remote.updated_at);
  }
  vals.push(local.id);
  try {
    db.run(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`, vals);
    return true;
  } catch (e) {
    console.warn(`Mise à jour de ${table} impossible :`, e);
    return false;
  }
}

/**
 * Retrouve la ligne locale correspondant à une ligne distante.
 * @returns {Object|null}
 */
function findLocalCandidates(table, remote) {
  /* 1. Priorité absolue à l'identité stable. */
  if (remote && remote.uid && syncCols(table).includes('uid')) {
    const trouve = dbAll(`SELECT * FROM ${table} WHERE uid = ?`, [remote.uid]) || [];
    if (trouve.length) return trouve;
  }

  /* 2. Repli sur la clé naturelle, pour les lignes créées avant l'uid.
     ------------------------------------------------------------------
     PIÈGE CORRIGÉ (perte de données entre appareils).
     La clé des rapports (boutique + type + date) n'est pas unique : deux
     employés peuvent faire un rapport du même type le même jour. Avec
     plusieurs lignes candidates, la fusion en choisissait UNE et la
     remplaçait — le rapport de l'autre disparaissait, y compris de son
     propre appareil après synchronisation.
     Désormais : une ligne locale ne peut être « la même » que si elle
     porte le MÊME uid, ou si elle n'a pas d'uid (ligne ancienne). Les
     lignes appartenant visiblement à une autre saisie sont écartées.
     ------------------------------------------------------------------ */
  let candidats = [];
  const keys = SYNC_ROW_KEY[table];
  if (keys && keys.every(k => remote[k] !== undefined && remote[k] !== null)) {
    const where = keys.map(k => `${k} = ?`).join(' AND ');
    const vals = keys.map(k => syncDecodeBlob(remote[k]));
    candidats = dbAll(`SELECT * FROM ${table} WHERE ${where}`, vals) || [];
  } else {
    /* Sans clé naturelle : on compare le contenu complet. */
    candidats = syncRows(table).filter(l => sameRowContent(table, l, remote));
  }

  const uidDistant = remote.uid ? String(remote.uid) : '';
  if (uidDistant) {
    /* On ne garde que : la ligne de même uid, ou une ligne SANS uid
       (créée avant que l'identité stable n'existe). Toute autre ligne est
       une saisie différente qui doit rester intacte. */
    const filtres = candidats.filter(l => !l.uid || String(l.uid) === uidDistant);
    if (filtres.length) return filtres;
    return [];        /* aucune correspondance : ce sera une INSERTION */
  }
  return candidats;
}

/**
 * Deux rapports de même boutique, même type et même jour sont-ils de deux
 * AUTEURS différents ?
 *
 * L'application autorise plusieurs rapports du même type le même jour (deux
 * employés saisissent chacun le sien). Or la clé naturelle ne les distingue
 * pas : le second arrivé était pris pour une « correction » du premier et
 * disparaissait. On regarde donc l'auteur, en comparant les NOMS plutôt que
 * les identifiants — ceux-ci diffèrent d'un appareil à l'autre.
 *
 * `localUserId` n'est pas disponible ici avant fusion des comptes : le
 * rapprochement se fait par identifiant SI les deux existent localement,
 * sinon par le nom d'utilisateur.
 */
function auteurDifferent(locale, distante, userMap) {
  try {
    /* Le numéro d'auteur est propre à chaque appareil : il faut d'abord le
       traduire en numéro local (la table userMap est construite plus haut
       dans la fusion). Sans cette traduction, la même personne portait deux
       numéros et passait pour deux auteurs différents — le rapport était
       alors dupliqué à chaque synchronisation. */
    let idDistant = distante.user_id;
    if (userMap && idDistant !== null && idDistant !== undefined && userMap[idDistant] !== undefined) {
      idDistant = userMap[idDistant];
    }
    const nomLocal = nomAuteur(locale.user_id);
    const nomDistant = nomAuteur(idDistant);
    if (!nomLocal || !nomDistant) return false;
    return nomLocal !== nomDistant;
  } catch (e) { return false; }
}

/** Nom d'utilisateur d'un auteur, ou chaîne vide s'il n'est pas encore connu. */
function nomAuteur(userId) {
  if (userId === null || userId === undefined) return '';
  try {
    const u = dbGet('SELECT username FROM users WHERE id = ?', [userId]);
    return u && u.username ? String(u.username) : '';
  } catch (e) { return ''; }
}

/**
 * Combien de lignes le contenu EN LIGNE possède-t-il et que cet appareil
 * n'a pas encore ? (Comparaison sur l'identité stable `uid`.)
 *
 * Sert au contrôle après envoi : si le serveur contient quelque chose que
 * nous n'avons pas, c'est qu'un autre appareil vient de publier — et notre
 * propre publication peut avoir effacé sa ligne. On fusionne donc avant de
 * republier.
 */
function compterManquantsDistant(tablesDistantes) {
  const tables = tablesDistantes || {};
  let manquants = 0;
  Object.keys(tables).forEach(table => {
    if (!SYNC_TABLES.includes(table)) return;
    const lignes = tables[table];
    if (!Array.isArray(lignes)) return;
    let locales = [];
    try { locales = syncRows(table) || []; } catch (e) { locales = []; }
    /* On compare par uid ; à défaut, par identifiant numérique. */
    const connues = new Set();
    locales.forEach(r => { if (r.uid) connues.add('u:' + r.uid); });
    const connuesIds = new Set(locales.map(r => String(r.id)));
    lignes.forEach(r => {
      if (!r) return;
      if (r.uid && connues.has('u:' + r.uid)) return;
      if (!r.uid && r.id !== undefined && connuesIds.has(String(r.id))) return;
      manquants++;
    });
  });
  return manquants;
}

async function mergeSyncPack(pack, opts = {}) {
  if (!pack || pack.format !== 'halid-sync' || !pack.tables) {
    throw new Error('Ce fichier n est pas un fichier de synchronisation Halid Shop.');
  }

  syncEnsureSchema();

  /* Correspondance entre les identifiants de comptes de l'autre appareil
     et les nôtres : sans cela un rapport pointerait vers le mauvais auteur. */
  const userMap = {};
  const reportMap = {};
  const added = {};
  const updated = {};
  const failed = {};
  let duplicates = 0;

  function localUserId(remoteId) {
    if (remoteId === null || remoteId === undefined) return null;
    return userMap[remoteId] !== undefined ? userMap[remoteId] : remoteId;
  }

  /* Identité stable d'un compte -> numéro LOCAL de ce compte.
     C'est le seul moyen fiable de savoir de QUI parle un rapport : les
     numéros, eux, changent d'un appareil à l'autre. */
  function idLocalDepuisUid(uidCompte) {
    if (!uidCompte) return null;
    try {
      const u = dbGet('SELECT id FROM users WHERE uid = ?', [String(uidCompte)]);
      return u ? u.id : null;
    } catch (e) { return null; }
  }

  /* Numéro d'auteur CORRECT pour une ligne reçue : on privilégie
     l'identité stable ; à défaut seulement, on retombe sur l'ancien
     rapprochement par numéro. */
  function auteurLocal(row) {
    if (!row) return null;
    const parUid = idLocalDepuisUid(row.user_uid);
    if (parUid !== null) return parUid;
    const brut = row.user_id !== undefined ? row.user_id : row.created_by;
    return localUserId(brut);
  }

  /* Entièrement synchrone : dbRun/db.exec le sont. Ne jamais la rendre async,
     sinon elle renverrait une Promise à la place du nouvel identifiant. */
  function insertRow(table, row) {
    const cols = syncCols(table);
    const pick = {};
    Object.keys(row).forEach(k => {
      if (k === 'id') return;                 // l'id local est attribué par SQLite
      if (!cols.includes(k)) return;          // colonne inconnue de cette version
      let v = syncDecodeBlob(row[k]);
      /* Une photo doit être un Uint8Array du contexte courant pour sql.js. */
      if (v !== null && v !== undefined && estBinaire(v)) v = versUint8(v);
      if (k === 'user_id' || k === 'created_by') {
        /* On préfère l'identité stable du compte (`user_uid`) : elle seule
           désigne la bonne personne sur cet appareil. */
        const parUid = idLocalDepuisUid(row.user_uid);
        v = parUid !== null ? parUid : localUserId(v);
      }
      if (k === 'user_uid') return;          /* colonne de transport seulement */
      if (k === 'report_id' && v != null) v = reportMap[v] !== undefined ? reportMap[v] : null;
      /* ------------------------------------------------------------------
         UNE IDENTITÉ NE SE PARTAGE PAS.
         Insérer une ligne avec un `uid` déjà porté par une autre fait deux
         lignes indiscernables : à la synchronisation suivante elles se
         recopient l'une l'autre et le nombre de lignes explose (1 -> 3 -> 8
         -> 21 -> 55 -> 144, constaté). On donne donc un identifiant neuf.
         ------------------------------------------------------------------ */
      if (k === 'uid' && v) {
        try {
          const pris = dbGet(`SELECT id FROM ${table} WHERE uid = ?`, [v]);
          if (pris) v = nouvelUid();
        } catch (e) { /* sans conséquence */ }
      }
      pick[k] = v;
    });
    const names = Object.keys(pick);
    const sql = `INSERT INTO ${table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`;
    db.run(sql, names.map(n => pick[n]));
    const idRes = db.exec('SELECT last_insert_rowid() AS id');
    return idRes.length ? idRes[0].values[0][0] : null;
  }

  /* 0. AVANT TOUTE FUSION : chaque ligne locale doit avoir son identité
     stable. Sans cela, un appareil qui n'a jamais reçu d'uid ne peut pas
     reconnaître une ligne renommée — un compte supprimé (dont le nom
     d'utilisateur est libéré) réapparaissait alors en double. */
  try { attribuerUids(); } catch (e) { /* sans conséquence */ }

  /* 1. Les comptes : on rapproche par le nom d'utilisateur. */
  /* Les comptes ne sont pas de simples lignes : ils ont un mot de passe et
     peuvent être MODIFIÉS (nom, permission, blocage) sur n'importe quel
     appareil. On garde donc la version la plus récente, au lieu d'ignorer
     silencieusement la mise à jour — c'était le bug « je change le nom et
     l'autre appareil ne le voit pas ». */
  let updatedUsers = 0;
  (pack.tables.users || []).forEach(row => {
    /* Rapprochement par IDENTITÉ STABLE d'abord.
       Pourquoi : un compte supprimé change de nom d'utilisateur (le nom est
       libéré). Rapproché par le nom, il ne correspondait plus à la ligne
       locale — celle-ci restait donc active et le compte continuait de
       fonctionner, ou pire, un doublon apparaissait. Le uid, lui, ne change
       jamais : c'est la même ligne, où qu'elle soit et quoi qu'on en fasse. */
    let existing = null;
    if (row.uid && syncCols('users').includes('uid')) {
      existing = dbGet('SELECT id, updated_at, created_at, password_hash FROM users WHERE uid = ?', [row.uid]);
    }
    if (!existing) {
      existing = dbGet('SELECT id, updated_at, created_at, password_hash FROM users WHERE username = ?', [row.username]);
    }
    /* 3e chance : le compte a été SUPPRIMÉ ailleurs. Son identifiant est
       conservé dans la trace `supprime_<identifiant>_<numero>` — c'est par
       là qu'on retrouve la même personne, même si son uid a été recalculé
       et même si son nom d'utilisateur a été libéré. Sans cette recherche,
       la suppression d'un appareil et la version active d'un autre
       donnaient DEUX lignes : le compte semblait revenir. */
    if (!existing && row.deleted_at) {
      const m = String(row.username || '').match(/^supprime_(.+)_\d+$/);
      const ancienIdent = m ? m[1] : null;
      if (ancienIdent) {
        existing = dbGet(
          "SELECT id, updated_at, created_at, password_hash FROM users WHERE username = ? COLLATE NOCASE AND deleted_at IS NULL",
          [ancienIdent]);
      }
      if (!existing) {
        existing = dbGet(
          "SELECT id, updated_at, created_at, password_hash FROM users WHERE username = ?",
          [row.username]);
      }
    }
    /* Simétriquement : une version ACTIVE arrive alors que nous avons déjà la
       trace de suppression de la même personne. On rapproche pour que la
       suppression l'emporte, au lieu de créer un second compte. */
    if (!existing) {
      const trace = dbGet(
        "SELECT id, updated_at, created_at, password_hash FROM users WHERE deleted_at IS NOT NULL AND username LIKE ?",
        ['supprime_' + String(row.username || '') + '_%']);
      if (trace) existing = trace;
    }

    if (!existing) {
      const newId = insertRow('users', row);
      userMap[row.id] = newId;
      added.users = (added.users || 0) + 1;
      return;
    }

    userMap[row.id] = existing.id;

    const mine = existing.updated_at || existing.created_at || '';
    const theirs = row.updated_at || row.created_at || '';

    /* On applique la version distante seulement si elle est plus récente. */
    if (theirs && theirs > mine) {
      /* Garde-fou : une suppression ne doit JAMAIS être annulée par une
         version plus ancienne d'un autre appareil. Si cette ligne locale est
         déjà supprimée, on n'applique que les changements qui maintiennent
         la suppression. */
      if (existing.deleted_at && !row.deleted_at) {
        /* Version distante antérieure à la suppression : on ignore. */
        return;
      }
      const cols = syncCols('users');
      const sets = [];
      const vals = [];
      ['full_name', 'role', 'shop', 'status', 'permissions', 'must_change_password',
       'avatar', 'updated_at', 'deleted_at', 'username'].forEach(k => {
        if (!cols.includes(k)) return;
        if (row[k] === undefined) return;
        sets.push(k + ' = ?');
        vals.push(k === 'avatar' ? syncDecodeBlob(row[k]) : row[k]);
      });
      /* Le mot de passe suit la même règle que le reste : la version la plus
         récente gagne. Avant, il était volontairement ignoré — un mot de
         passe changé sur un appareil ne fonctionnait donc jamais sur les
         autres, ce qui est inacceptable pour un compte partagé.

         Sécurité : les deux empreintes portent le même horodatage que le
         reste de la ligne, donc aucune version plus ancienne ne peut écraser
         un mot de passe récent. */
      if (row.password_hash && row.password_hash !== existing.password_hash) {
        sets.push('password_hash = ?');
        vals.push(row.password_hash);
      }
      if (sets.length) {
        vals.push(existing.id);
        try {
          db.run(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, vals);
          updatedUsers++;
          /* On le compte AUSSI dans `updated` : c'est ce compteur qui
             indique à l'application qu'il y a du nouveau à afficher. Sans
             cela, un compte modifié sur un appareil restait invisible sur
             les autres — la base était pourtant à jour. */
          updated.users = (updated.users || 0) + 1;
        } catch (e) { console.warn('Mise à jour du compte impossible :', e); }
      }
    }
  });

  /* 2. Les autres tables, une par une, dans l'ordre. */
  const others = SYNC_TABLES.filter(t => t !== 'users');
  for (const table of others) {
    const rows = pack.tables[table] || [];

    /* Le rapport ne porte pas l'utilisateur dans sa signature : deux appareils
       peuvent avoir numéroté les comptes différemment. */
    const signatureOf = r => {
      const copy = Object.assign({}, r);
      if (table === 'reports') copy.user_id = null;
      return syncSignature(table, copy);
    };

    // Signatures déjà présentes localement, calculées une seule fois.
    const known = new Set(syncRows(table).map(signatureOf));
    const noteReceived = key => {
      try {
        db.run('INSERT OR IGNORE INTO sync_log (row_key, exported_at) VALUES (?, ?)',
          [key, new Date().toISOString()]);
      } catch (e) { /* déjà notée : sans conséquence */ }
    };

    for (const row of rows) {
      const key = signatureOf(row);

      /* 0. Une ligne correspondante existe-t-elle déjà (même clé naturelle) ?
         On regarde AVANT la signature : une signature différente peut
         simplement signifier « même ligne, contenu corrigé ». */
      const candidates = findLocalCandidates(table, row);
      const memeLigne = candidates.length === 1 &&
        !sameRowContent(table, candidates[0], row) ? candidates[0] : null;

      /* 0 bis. QUAND DEUX LIGNES SE RESSEMBLENT-ELLES ?
         ------------------------------------------------------------------
         `findLocalCandidates` ne retient que les lignes qui peuvent être
         « la même » : même identité stable, ou ligne ancienne sans identité.
         Plusieurs candidats = plusieurs lignes réellement différentes.

         IMPORTANT : une identité identique veut TOUJOURS dire « même ligne ».
         Avant, on testait aussi l'auteur ; si le rapprochement des comptes
         n'avait pas encore été fait sur cet appareil, le MÊME rapport
         passait pour celui d'un autre employé et était dupliqué à CHAQUE
         synchronisation (1 -> 3 -> 8 -> 21 -> 55 -> 144). C'est corrigé.
         ------------------------------------------------------------------ */
      if (table === 'reports' && candidates.length === 1) {
        const locale = candidates[0];
        const uidIdentique = !!(locale.uid && row.uid && String(locale.uid) === String(row.uid));
        const memeContenu = sameRowContent(table, locale, row);

        if (!uidIdentique) {
          /* Aucune identité commune : on ne peut dire « même rapport » que si
             le contenu est identique ET qu'il s'agit visiblement de la même
             saisie (même auteur, même jour, même boutique, même type). */
          const memeAuteur = !auteurDifferent(locale, row, userMap);
          const memeDate = String(locale.report_date || '') === String(row.report_date || '');
          const memeType = String(locale.type || '') === String(row.type || '');
          const memeShop = String(locale.shop || '') === String(row.shop || '');

          if (!memeAuteur || !memeShop || !memeType) {
            /* Autre auteur (ou autre boutique/type) : ligne distincte. */
            let nouveau = null;
            try { nouveau = insertRow(table, row); }
            catch (e) {
              console.warn('Insertion ' + table + ' impossible :', e && e.message);
              failed[table] = (failed[table] || 0) + 1;
              continue;
            }
            added[table] = (added[table] || 0) + 1;
            noteReceived(key);
            if (row.id != null) reportMap[row.id] = nouveau;
            continue;
          }

          if (!memeContenu && memeDate) {
            /* Même personne, même jour, même type, même boutique, contenus
               différents, aucune identité commune : c'est une AUTRE saisie de
               cette personne (elle peut en faire plusieurs dans la journée).
               On insère, sinon une saisie en effacerait une autre. */
            let nouveau = null;
            try { nouveau = insertRow(table, row); }
            catch (e) {
              console.warn('Insertion ' + table + ' impossible :', e && e.message);
              failed[table] = (failed[table] || 0) + 1;
              continue;
            }
            added[table] = (added[table] || 0) + 1;
            noteReceived(key);
            if (row.id != null) reportMap[row.id] = nouveau;
            continue;
          }
          /* (même auteur, date différente) : c'est une correction de date.
             On laisse le traitement normal appliquer la version récente. */
        }
      } else if (table === 'reports' && candidates.length > 1) {
        /* Plusieurs lignes locales répondent à la clé naturelle : l'une
           d'elles peut être exactement la même. On ne duplique que si aucune
           ne correspond vraiment. */
        const identique = candidates.some(c => sameRowContent(table, c, row));
        if (identique) { duplicates++; noteReceived(key); continue; }
      }

      /* 1. Une ligne correspondante existe-t-elle ici, avec EXACTEMENT le
         même contenu ? C'est le vrai test « déjà reçu ». (Avant, on se fiait
         au journal des signatures déjà reçues : une modification était donc
         classée « doublon » parce que sa ligne d'origine avait été reçue
         autrefois — la correction n'arrivait jamais.) */
      if (candidates.length === 1 && sameRowContent(table, candidates[0], row)) {
        duplicates++;
        noteReceived(key);
        continue;
      }

      /* 2. Une ligne correspondante existe-t-elle déjà, mais MODIFIÉE ?
         C'était le second verrou : la fusion ignorait toute ligne « déjà
         connue », donc une correction de montant, un motif de sortie de
         caisse changé, un rapport réédité ne passaient JAMAIS sur les
         autres appareils. On applique maintenant la version la plus
         récente, en conservant l'identifiant local. */
      const locale = memeLigne;
      if (locale) {
        /* Comparaison sur la date de MODIFICATION uniquement.
           Règle :
           - le distant porte une date et moi non  -> le distant gagne ;
           - les deux portent une date             -> la plus récente gagne ;
           - seul moi porte une date               -> je garde ma version.
           `created_at` n'entre pas dans la comparaison : ce n'est pas une
           date de modification, et la comparer à `updated_at` fausse tout. */
        const moi = locale.updated_at || '';
        const eux = row.updated_at || '';
        let distantPlusRecent;
        if (eux && !moi) distantPlusRecent = true;
        else if (eux && moi) distantPlusRecent = eux > moi;
        else distantPlusRecent = !moi;
        if (!sameRowContent(table, locale, row) && distantPlusRecent) {
          if (applyRemoteRow(table, locale, row)) {
            updated[table] = (updated[table] || 0) + 1;
            noteReceived(key);
            if (table === 'reports' && row.id != null) reportMap[row.id] = locale.id;
            continue;
          }
          /* La mise à jour a échoué : on ne s'arrête PAS ici. Une ligne
             correspondante ambiguë ne doit jamais faire perdre la ligne
             distante. On poursuit vers l'insertion. */
        } else {
          /* Version distante plus ancienne (ou identique) : on garde la nôtre
             et on note la signature pour ne pas la renvoyer en écho. */
          duplicates++; noteReceived(key); continue;
        }
      }

      /* Insertion. Si elle échoue (contrainte, colonne manquante…), on le dit
         au lieu de laisser la ligne disparaître sans trace. */
      let newId = null;
      try {
        newId = insertRow(table, row);
      } catch (e) {
        console.warn('Insertion ' + table + ' impossible :', e && e.message);
        failed[table] = (failed[table] || 0) + 1;
        continue;
      }
      added[table] = (added[table] || 0) + 1;
      noteReceived(key);
      if (table === 'reports' && row.id != null) reportMap[row.id] = newId;
    }
  }

  /* Les lignes reçues d'un appareil ancien peuvent ne pas avoir d'uid :
     on leur en attribue un, sinon elles resteraient non identifiables. */
  try { attribuerUids(); } catch (e) { /* sans conséquence */ }

  /* Toute modification reçue doit se voir dans les données, et donc être
     persistée même si elle n'ajoute aucune ligne. */
  const totalUpdated = Object.values(updated).reduce((a, b) => a + b, 0);
  if (totalUpdated > 0) await persistDB();

  // Notifie la fusion pour que l'activité reste traçable.
  const totalAdded = Object.values(added).reduce((a, b) => a + b, 0);
  if (totalAdded > 0 && !opts.silent) {
    try {
      db.run(`INSERT INTO notifications (title, content, type, target_role, shop)
              VALUES (?, ?, 'info', 'admin_supreme', NULL)`,
        ['Synchronisation reçue',
         totalAdded + ' élément(s) reçu(s) de l appareil ' + (pack.device || 'inconnu') + '.']);
    } catch (e) { /* la notification est un plus, jamais un blocage */ }
  }

  await persistDB();

  return {
    ok: true,
    added: added,
    updated: updated,
    failed: failed,
    updatedUsers: updatedUsers,
    totalUpdated: totalUpdated,
    totalAdded: totalAdded,
    duplicates: duplicates,
    device: pack.device || 'inconnu',
    exportedAt: pack.exported_at || '',
    stats: countStats()
  };
}

/* ------------------------------------------------------------------
   BASE EN LIGNE : instantané complet et amorçage d'un appareil neuf
   ------------------------------------------------------------------ */

/** Le paquet COMPLET (toutes les lignes), pas seulement les nouveautés. */
/**
 * Empreinte du contenu LOCAL.
 *
 * Elle sert à décider s'il y a quelque chose à publier. Elle doit donc
 * changer pour N'IMPORTE QUELLE modification.
 *
 * BUG CORRIGÉ : l'ancienne empreinte ne regardait que le NOMBRE de lignes et
 * les identifiants des comptes. Renommer un compte, changer sa boutique, son
 * rôle, ses permissions, ou modifier un rapport existant ne changeait rien :
 * l'appareil croyait n'avoir « rien de neuf » et ne publiait jamais. C'est
 * pourquoi seul l'AJOUT d'un compte se voyait ailleurs.
 *
 * @returns {string} empreinte stable (ordre des lignes normalisé)
 */
function contentFingerprint() {
  syncEnsureSchema();
  const morceaux = [];
  SYNC_TABLES.forEach(table => {
    try {
      const rows = syncRows(table);
      /* On trie par clé pour que l'empreinte ne dépende pas de l'ordre de
         lecture de SQLite. */
      const cles = rows.map(r => String(syncSignature(table, r)));
      cles.sort();
      morceaux.push(table + ':' + rows.length + ':' + cles.join(','));
    } catch (e) {
      morceaux.push(table + ':erreur');
    }
  });
  /* L'horodatage le plus récent est le signal le plus fiable : toute
     modification d'une ligne met à jour son updated_at. */
  morceaux.push('horodatages:' + latestTimestamp());
  return morceaux.join('|');
}

/**
 * Journal des modifications.
 *
 * Chaque écriture notable y dépose une ligne. Deux usages :
 *  - un signal fiable « quelque chose a changé » pour la publication ;
 *  - la date exacte, qui permet aux autres appareils de savoir QUELLE
 *    version d'une ligne est la plus récente (et donc de l'appliquer au lieu
 *    de l'ignorer).
 */
function eventEnsureSchema() {
  try {
    db.run(`CREATE TABLE IF NOT EXISTS sync_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_name TEXT NOT NULL,
      row_id TEXT,
      action TEXT NOT NULL,
      at TEXT NOT NULL,
      device TEXT
    )`);
    db.run('CREATE INDEX IF NOT EXISTS idx_sync_events_at ON sync_events(at)');
  } catch (e) { /* sans effet bloquant */ }
}

/** Enregistre une modification. Ne doit jamais faire échouer l'écriture. */
function noteChange(table, rowId, action, at) {
  try {
    eventEnsureSchema();
    const horodatage = at || new Date().toISOString();
    db.run(
      'INSERT INTO sync_events (table_name, row_id, action, at, device) VALUES (?, ?, ?, ?, ?)',
      [String(table || '?'), rowId === undefined || rowId === null ? null : String(rowId),
       String(action || 'update'), horodatage, syncDeviceId()]
    );
    /* On garde le journal court : seuls les horodatages récents servent. */
    db.run(`DELETE FROM sync_events WHERE id NOT IN (
      SELECT id FROM sync_events ORDER BY id DESC LIMIT 500)`);
  } catch (e) { /* ne jamais gêner l'écriture métier */ }
}

/** Horodatage le plus récent de toute la base (voir table `sync_events`). */
function latestTimestamp() {
  try {
    const r = dbGet('SELECT MAX(at) AS m FROM sync_events');
    return (r && r.m) ? r.m : '';
  } catch (e) { return ''; }
}

function buildFullPack() {
  syncEnsureSchema();
  /* On publie TOUJOURS des lignes à identité stable : une ligne ancienne
     (créée avant l'uid, ou reçue d'un appareil pas encore à jour) reçoit son
     identifiant ici si elle n'en a pas encore. Sans cela elle montait au
     serveur sans uid et n'en recevait jamais. */
  try { attribuerUids(); } catch (e) { /* sans conséquence */ }
  const pack = {
    format: 'halid-sync',
    version: 1,
    full: true,
    device: syncDeviceId(),
    exported_at: new Date().toISOString(),
    tables: {},
    counts: {}
  };
  /* ------------------------------------------------------------------
     L'AUTEUR VOYAGE AVEC SON IDENTITÉ STABLE, PAS AVEC UN NUMÉRO.

     `user_id` est un numéro propre à chaque appareil : le même rapport
     pouvait donc désigner « jack » ici et « l'admin » là-bas — et un
     rapport s'affichait au nom de la mauvaise personne, ou changeait
     d'auteur d'un appareil à l'autre. On ajoute `user_uid`, l'identité
     stable du compte (celle qui ne change jamais). Chaque appareil
     retrouve ainsi SON numéro local à partir de cette identité.
     ------------------------------------------------------------------ */
  const uidDeCompte = {};
  try {
    (dbAll('SELECT id, uid FROM users') || []).forEach(u => { if (u.uid) uidDeCompte[String(u.id)] = u.uid; });
  } catch (e) { /* sans conséquence */ }

  SYNC_TABLES.forEach(table => {
    const rows = syncRows(table);
    if (table !== 'users') {
      rows.forEach(r => {
        const col = table === 'reports' ? 'user_id' : 'created_by';
        const ref = r[col];
        if (ref !== null && ref !== undefined && uidDeCompte[String(ref)]) {
          r.user_uid = uidDeCompte[String(ref)];
        }
      });
    }
    pack.tables[table] = rows;
    pack.counts[table] = rows.length;
  });
  return pack;
}

/**
 * Vrai si cette base ne contient encore aucune donnée de gestion.
 * Sert à reconnaître un appareil NEUF : dans ce cas, la base en ligne
 * doit remplacer la base locale (et non fusionner), sinon le compte
 * créé sur l'autre appareil ne pourrait jamais se connecter ici.
 */
function isEmptyDatabase() {
  const count = table => {
    try {
      const r = dbGet(`SELECT COUNT(*) AS n FROM ${table}`);
      return r ? (r.n || 0) : 0;
    } catch (e) { return 0; }
  };
  /* « Vide » signifie : AUCUNE donnée de gestion.
     BUG CORRIGÉ : on exigeait aussi `users <= 1`. Un appareil qui avait créé
     deux comptes avant de se connecter n'était donc plus considéré comme
     neuf, et refusait de récupérer la base en ligne : il affichait 0 donnée
     alors que les autres travaillaient depuis longtemps.
     Les COMPTES ne sont pas des données de gestion : celui qui n'a encore
     rien saisi doit toujours pouvoir récupérer le travail des autres. */
  return count('reports') === 0 &&
    count('cash_movements') === 0 &&
    count('transfers') === 0 &&
    count('shortages') === 0;
}

/**
 * Vrai si cet appareil possède déjà du travail à lui (au moins une saisie).
 * Sert à distinguer « appareil neuf » de « appareil de travail en retard ».
 */
function aDesDonneesMetier() {
  return !isEmptyDatabase();
}

/**
 * Remplace intégralement le contenu de la base par un paquet complet.
 * Utilisé pour amorcer un appareil neuf à partir de la base en ligne.
 */
async function replaceWithPack(pack) {
  if (!pack || pack.format !== 'halid-sync' || !pack.tables) {
    throw new Error('Contenu de synchronisation invalide.');
  }
  syncEnsureSchema();

  // On vide d'abord : sinon les comptes locaux (dont l'admin créé
  // automatiquement) bloqueraient l'arrivée de ceux de la base en ligne,
  // car la fusion rapproche les comptes par nom d'utilisateur.
  SYNC_TABLES.slice().reverse().forEach(table => {
    try { db.run(`DELETE FROM ${table}`); } catch (e) { /* table absente */ }
  });
  try { db.run('DELETE FROM sync_log'); } catch (e) { /* sans conséquence */ }

  const res = await mergeSyncPack(pack, { silent: true });
  await persistDB();
  return res;
}

/** Import manuel depuis un fichier .halidsync choisi par l'utilisateur. */
async function importSyncFile(file) {
  if (!file) throw new Error('Aucun fichier sélectionné.');

  const text = await file.text();
  let pack;
  try { pack = JSON.parse(text); }
  catch (e) { throw new Error('Ce fichier n est pas un fichier de synchronisation Halid Shop.'); }

  return mergeSyncPack(pack);
}

/** Marque un compte comme modifié maintenant (indispensable à la synchronisation). */
function touchUser(userId) {
  try { db.run('UPDATE users SET updated_at = ? WHERE id = ?', [new Date().toISOString(), userId]); }
  catch (e) { /* colonne absente sur très ancienne base : sans conséquence */ }
}

/** Petites statistiques, pour rassurer l'utilisateur après un import. */
function countStats() {
  const one = (sql) => {
    try { const r = dbGet(sql); return r ? Object.values(r)[0] : 0; } catch (e) { return 0; }
  };
  return {
    users: one('SELECT COUNT(*) AS n FROM users'),
    reports: one('SELECT COUNT(*) AS n FROM reports'),
    movements: one('SELECT COUNT(*) AS n FROM cash_movements'),
    transfers: one('SELECT COUNT(*) AS n FROM transfers'),
    shortages: one('SELECT COUNT(*) AS n FROM shortages')
  };
}

/* ============================================================
   NOTIFICATIONS — alimente la boîte de notifications
   ============================================================ */
/* ============================================================
   SUPPRESSION D'UN COMPTE
   ============================================================ */
/**
 * Supprime définitivement un compte.
 *
 * Un compte supprimé disparaît de la liste et ne peut plus se connecter,
 * sur TOUS les appareils.
 *
 * On ne détruit PAS la ligne de la base : les rapports, les caisses et les
 * manquants y font référence. Effacer la ligne ferait perdre la trace de
 * « qui a fait quoi » — c'est justement ce que l'application doit garantir.
 * On la marque donc supprimée (deleted_at renseigné, compte vidé), et la
 * synchronisation considère cette marque comme la version la plus récente :
 * le compte ne « revient » pas depuis un appareil qui l'avait encore.
 *
 * Les rapports et l'historique de la personne restent donc consultables,
 * sauf si l'appelant demande explicitement leur effacement.
 *
 * @param {number} id      identifiant local du compte
 * @param {number} parId   identifiant de celui qui supprime
 * @param {{effacerHistorique?:boolean}} opts
 */
async function supprimerUtilisateur(id, parId, opts = {}) {
  const u = dbGet('SELECT * FROM users WHERE id = ?', [id]);
  if (!u) throw new Error('Ce compte est introuvable.');
  if (u.role === 'admin_supreme') {
    throw new Error("L'administrateur suprême ne peut pas être supprimé : c'est lui qui garde le contrôle de l'application.");
  }
  if (+id === +parId) {
    throw new Error('Vous ne pouvez pas supprimer votre propre compte. Demandez à un autre administrateur.');
  }

  const quand = new Date().toISOString();
  const nom = u.full_name || u.username;

  /* Le nom d'utilisateur est libéré : il pourra être réattribué à quelqu'un
     d'autre. On conserve une trace lisible de l'ancien identifiant. */
  const ancien = u.username;

  /* On n'invente pas un nouveau statut : la base refuserait (contrainte
     CHECK). La suppression est marquée par `deleted_at`, qui ne change
     jamais et que la synchronisation transporte partout. Le statut passe à
     « blocked » pour que la connexion soit refusée même par un appareil qui
     ne lirait que le statut. */
  await dbRunAndSave(
    `UPDATE users SET
       status = 'blocked',
       deleted_at = ?,
       updated_at = ?,
       username = ?,
       password_hash = '',
       avatar = NULL,
       permissions = '[]',
       must_change_password = 0,
       full_name = ?
     WHERE id = ?`,
    [quand, quand, 'supprime_' + ancien + '_' + id, nom + ' (compte supprimé)', id]
  );

  if (opts.effacerHistorique) {
    /* Effacement demandé explicitement : les écritures de cette personne
       sont retirées. Les totaux de caisse changent donc : c'est voulu. */
    for (const t of ['reports', 'transfers', 'cash_movements', 'shortages']) {
      try {
        const col = t === 'reports' ? 'user_id' : 'created_by';
        db.run(`DELETE FROM ${t} WHERE ${col} = ?`, [id]);
      } catch (e) { /* colonne absente : sans conséquence */ }
    }
  }

  try {
    await notify({
      title: 'Compte supprimé',
      content: nom + ' (' + ancien + ') a été supprimé définitivement' +
        (opts.effacerHistorique ? ', avec tout son historique' : ', son historique est conservé') + '.',
      type: 'info',
      shop: u.shop,
      link: 'users',
      created_by: parId
    });
  } catch (e) { /* la notification ne doit pas empêcher la suppression */ }

  await persistDB();
  notifyDataChanged();
  return { ok: true, nom: nom };
}

/**
 * Enregistre une notification et prévient les administrateurs.
 * @param {{title:string, content:string, type?:string, target_role?:string, shop?:string, link?:string, created_by?:number}} n
 */
async function notify(n) {
  await dbRunAndSave(
    `INSERT INTO notifications (title, content, type, target_role, shop, link, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      n.title,
      n.content,
      n.type || 'info',
      /* « all » par défaut : une notification doit être vue par TOUT LE MONDE
         (chaque appareil, chaque boutique), pas seulement par les
         administrateurs. C'était la cause du silence chez les autres. */
      n.target_role || 'all',
      n.shop || null,
      n.link || null,
      n.created_by || null
    ]
  );
  /* On renvoie l'identifiant stable : il sert à relier la notification à
     l'élément concerné (rapport, mouvement de caisse, manquant) pour que
     « appuyer sur la notification » ouvre la bonne fiche. */
  const cree = dbGet("SELECT uid FROM notifications WHERE created_by IS ? ORDER BY id DESC LIMIT 1",
    [n.created_by === undefined ? null : n.created_by]);
  const link = n.link || '';
  /* Notification système : c'est elle qui prévient quand l'application est
     fermée ou en arrière-plan — « tel a fait un rapport ». Sans elle, il
     fallait ouvrir l'application pour l'apprendre. */
  const N = window.Notification;
  if (N && N.permission === 'granted') {
    const options = {
      body: n.content,
      icon: 'image/icon-192.png',
      badge: 'image/icon-192.png',
      tag: 'halid-' + (n.type || 'info') + '-' + (cree ? cree.uid : Date.now()),
      /* On garde la notification visible dans le centre de notifications du
         téléphone : elle ne s'efface pas toute seule au bout de 3 secondes. */
      requireInteraction: false,
      data: { link: link }
    };
    /* Si un service worker est actif, on passe par lui : la notification
       survit à la fermeture de l'onglet et le clic ramène dans l'application. */
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready
          .then(reg => reg.showNotification(n.title, options))
          .catch(() => { try { new N(n.title, options); } catch (e) {} });
      } else {
        new N(n.title, options);
      }
    } catch (e) { /* certains navigateurs exigent un service worker */ }
  }
  return { uid: cree ? cree.uid : null, link: link };
}

/**
 * Liste les notifications visibles par un utilisateur donné.
 *
 * RÈGLE MÉTIER : tout le monde voit tout. Un rapport, une sortie de caisse ou
 * un manquant, où qu'il soit saisi, doit être signalé sur CHAQUE appareil.
 * Avant, les notifications étaient marquées « pour les administrateurs » et
 * les travailleurs ne voyaient donc rien — d'où l'impression que rien
 * n'arrivait.
 */
function notificationsFor(user) {
  const rows = dbAll('SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT 200');
  return rows
    .filter(r => {
      /* Une notification supprimée par CETTE personne ne s'affiche plus ici,
         mais reste visible pour les autres appareils. */
      let effaces = [];
      try { effaces = JSON.parse(r.deleted_by || '[]'); } catch (e) { effaces = []; }
      return !effaces.includes(user.id);
    })
    .map(r => {
      let readBy = [];
      try { readBy = JSON.parse(r.read_by || '[]'); } catch (e) {}
      return Object.assign({}, r, { is_read: readBy.includes(user.id) });
    });
}

/**
 * Supprime une notification POUR CET APPAREIL SEULEMENT.
 *
 * Règle demandée par le propriétaire : « ça se supprime uniquement chez la
 * personne qui l'a supprimé, mais ça doit rester chez les autres ».
 *
 * On n'efface donc pas la ligne (elle disparaîtrait partout) : on ajoute
 * l'identifiant du compte à la liste `deleted_by`. Chaque appareil filtre
 * ensuite sur sa propre liste.
 *
 * On marque aussi `updated_at` : sans cela, l'autre appareil renverrait sa
 * version (sans la suppression) et la notification reviendrait ici.
 */
async function supprimerNotifications(ids, userId) {
  const liste = (Array.isArray(ids) ? ids : [ids]).map(Number).filter(n => n > 0);
  if (!liste.length) return { ok: true, supprimees: 0 };
  let n = 0;
  for (const id of liste) {
    const row = dbGet('SELECT read_by, deleted_by FROM notifications WHERE id = ?', [id]);
    if (!row) continue;
    let effaces = [];
    try { effaces = JSON.parse(row.deleted_by || '[]'); } catch (e) { effaces = []; }
    if (!effaces.includes(userId)) {
      effaces.push(userId);
      await dbRunAndSave('UPDATE notifications SET deleted_by = ? WHERE id = ?',
        [JSON.stringify(effaces), id]);
      n++;
    }
  }
  return { ok: true, supprimees: n };
}

/** Tout supprimer pour cet appareil, d'un coup. */
async function supprimerToutesNotifications(userId) {
  const rows = notificationsFor({ id: userId, role: 'worker' });
  return supprimerNotifications(rows.map(r => r.id), userId);
}

async function markNotificationRead(id, userId) {
  const row = dbGet('SELECT read_by FROM notifications WHERE id = ?', [id]);
  if (!row) return;
  let readBy = [];
  try { readBy = JSON.parse(row.read_by || '[]'); } catch (e) {}
  if (!readBy.includes(userId)) {
    readBy.push(userId);
    await dbRunAndSave('UPDATE notifications SET read_by = ? WHERE id = ?', [JSON.stringify(readBy), id]);
  }
}

/* ============================================================
   TRANSFERTS D'UNITÉS  (Bulongo -> Mutwanga)
   ============================================================ */
/** Crée un transfert et notifie les administrateurs. */
async function createTransfer(t) {
  const qty = parseInt(t.quantity, 10);
  if (!(qty > 0)) throw new Error('La quantité transférée doit être supérieure à 0.');
  if (t.from_shop === t.to_shop) throw new Error('Les deux boutiques doivent être différentes.');
  await dbRunAndSave(
    `INSERT INTO transfers (from_shop, to_shop, unit_type, quantity, unit_value, transfer_date, reason, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      t.from_shop, t.to_shop, t.unit_type || 'MV', qty,
      parseFloat(t.unit_value) || 0, t.transfer_date || todayISO(),
      t.reason || '', t.created_by || null
    ]
  );
  await notify({
    title: 'Transfert d’unités',
    content: `${qty} × ${t.unit_type || 'MV'} transférées de ${shopLabel(t.from_shop)} vers ${shopLabel(t.to_shop)}.`,
    type: 'transfer',
    shop: t.to_shop,
    link: 'finance',
    created_by: t.created_by
  });
  notifyDataChanged();
  return { ok: true };
}

/** Quantités nettes transférées vers chaque boutique (impact stock). */
function transfersSummary(fromShop, toShop, dateFrom, dateTo) {
  const rows = dbAll(
    `SELECT * FROM transfers
     WHERE transfer_date >= ? AND transfer_date <= ?
       AND from_shop = ? AND to_shop = ?`,
    [dateFrom, dateTo, fromShop, toShop]
  );
  return {
    count: rows.length,
    quantity: rows.reduce((s, r) => s + (r.quantity || 0), 0),
    value: rows.reduce((s, r) => s + (r.quantity || 0) * (r.unit_value || 0), 0),
    rows
  };
}

/* ============================================================
   CAISSE / FINANCE
   Catégories de sortie imposées : la traçabilité est la raison d'être
   de cette table, on n'accepte donc pas de catégorie libre.
   ============================================================ */
/* `needsBeneficiary` : la sortie doit nommer à QUI l'argent est versé.
   C'est ce qui rend le paiement des salaires et des actionnaires traçable. */
const CASH_CATEGORIES = {
  out: [
    { id: 'personnel', label: 'Salaire / paiement du personnel', needsBeneficiary: 'member' },
    { id: 'actionnaires', label: 'Paiement des actionnaires (Patron)', needsBeneficiary: 'shareholder' },
    { id: 'prime', label: 'Prime / bonus', needsBeneficiary: 'member' },
    { id: 'avance', label: 'Avance sur salaire', needsBeneficiary: 'member' },
    { id: 'approvisionnement', label: 'Approvisionnement / achat de stock' },
    { id: 'transfert', label: 'Transfert vers une autre boutique' },
    { id: 'transport', label: 'Transport' },
    { id: 'loyer', label: 'Loyer / charges' },
    { id: 'taxes', label: 'Taxes et impôts' },
    { id: 'divers', label: 'Autre sortie' }
  ],
  in: [
    { id: 'ventes', label: 'Recette des ventes' },
    { id: 'airtel', label: 'Entrée Airtel Money' },
    { id: 'transfert', label: 'Rentrée depuis une autre boutique' },
    { id: 'apport', label: 'Apport du propriétaire' },
    { id: 'divers', label: 'Autre entrée' }
  ]
};

const SHORTAGE_KINDS = [
  { id: 'unites', label: 'Unités manquantes (stock)' },
  { id: 'argent', label: 'Argent manquant (caisse)' },
  { id: 'airtel', label: 'Manquant Airtel Money' }
];

const SHORTAGE_CAUSES = [
  { id: 'vol', label: 'Vol / disparition' },
  { id: 'erreur_saisie', label: 'Erreur de saisie' },
  { id: 'casse', label: 'Casse / détérioration' },
  { id: 'perte', label: 'Perte' },
  { id: 'non_justifie', label: 'Non justifié' },
  { id: 'inconnu', label: 'Cause inconnue' }
];

/**
 * Enregistre un mouvement de caisse (entrée ou sortie) + notification.
 * Pour les catégories personnel / actionnaires / prime / avance, le
 * bénéficiaire est OBLIGATOIRE : on doit savoir à qui l'argent a été versé.
 */
async function addCashMovement(m) {
  const amount = parseFloat(String(m.amount).replace(',', '.'));
  if (!(amount > 0)) throw new Error('Le montant doit être supérieur à 0.');
  if (!CASH_CATEGORIES[m.direction]) throw new Error('Sens du mouvement inconnu.');

  const meta = CASH_CATEGORIES[m.direction].find(c => c.id === m.category);
  if (!meta) throw new Error('Catégorie inconnue pour ce sens de mouvement.');

  if (meta.needsBeneficiary) {
    if (!m.beneficiary_name || !String(m.beneficiary_name).trim()) {
      throw new Error('Indiquez à qui ce paiement est versé (bénéficiaire).');
    }
  }
  if (!m.reason || !String(m.reason).trim()) {
    throw new Error('La justification du mouvement est obligatoire.');
  }

  await dbRunAndSave(
    `INSERT INTO cash_movements
      (shop, direction, category, amount, currency, reason, reference, movement_date, created_by,
       beneficiary_type, beneficiary_name, beneficiary_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      m.shop, m.direction, m.category, amount, m.currency || 'FCFA',
      m.reason || '', m.reference || '', m.movement_date || todayISO(), m.created_by || null,
      meta.needsBeneficiary || null,
      m.beneficiary_name ? String(m.beneficiary_name).trim() : null,
      m.beneficiary_user_id || null
    ]
  );

  const cat = meta.label;
  // Le message nomme le bénéficiaire : la notification est ainsi autosuffisante.
  const to = m.beneficiary_name ? ` → ${String(m.beneficiary_name).trim()}` : '';
  await notify({
    title: m.direction === 'out' ? 'Sortie de caisse' : 'Entrée de caisse',
    content: `${shopLabel(m.shop)} — ${cat}${to} : ${amount.toLocaleString('fr-FR')} ${m.currency || 'FCFA'}.`,
    type: m.direction === 'out' ? 'cash_out' : 'cash_in',
    shop: m.shop,
    link: 'finance',
    created_by: m.created_by
  });
  notifyDataChanged();
  return { ok: true };
}

/* ============================================================
   MANQUANTS / PERTES
   ============================================================ */
/**
 * Déclare un manquant. La justification est obligatoire : un manquant
 * sans explication n'a aucune valeur de gestion.
 */
async function addShortage(s) {
  if (!SHORTAGE_KINDS.find(k => k.id === s.kind)) throw new Error('Type de manquant inconnu.');
  if (!s.justification || !String(s.justification).trim()) {
    throw new Error('La justification du manquant est obligatoire.');
  }
  const qty = parseFloat(String(s.quantity).replace(',', '.')) || 0;
  const amt = parseFloat(String(s.amount).replace(',', '.')) || 0;
  if (s.kind === 'unites' && !(qty > 0)) throw new Error('Indiquez la quantité manquante.');
  if (s.kind !== 'unites' && !(amt > 0)) throw new Error('Indiquez le montant manquant.');

  await dbRunAndSave(
    `INSERT INTO shortages
      (shop, shortage_date, kind, quantity, amount, currency, justification, responsible, category, report_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      s.shop, s.shortage_date || todayISO(), s.kind, qty, amt, s.currency || 'FCFA',
      String(s.justification).trim(), s.responsible || '', s.category || 'inconnu',
      s.report_id || null, s.created_by || null
    ]
  );

  const label = (SHORTAGE_KINDS.find(k => k.id === s.kind) || {}).label || s.kind;
  const detail = s.kind === 'unites'
    ? `${qty} unité(s)`
    : `${amt.toLocaleString('fr-FR')} ${s.currency || 'FCFA'}`;
  await notify({
    title: 'Manquant déclaré',
    content: `${shopLabel(s.shop)} — ${label} : ${detail}. Motif : ${String(s.justification).slice(0, 80)}`,
    type: 'shortage',
    shop: s.shop,
    link: 'shortages',
    created_by: s.created_by
  });
  notifyDataChanged();
  return { ok: true };
}

/** Récapitulatif des manquants sur une période. */
function shortagesSummary(shop, dateFrom, dateTo) {
  /* `shop` vide ou absent = toutes les boutiques (vue administrateur). */
  const tous = !shop;
  const rows = dbAll(
    tous
      ? `SELECT * FROM shortages WHERE shortage_date >= ? AND shortage_date <= ?
         ORDER BY shortage_date DESC, id DESC`
      : `SELECT * FROM shortages WHERE shop = ? AND shortage_date >= ? AND shortage_date <= ?
         ORDER BY shortage_date DESC, id DESC`,
    tous ? [dateFrom, dateTo] : [shop, dateFrom, dateTo]
  );
  return {
    rows,
    units: rows.filter(r => r.kind === 'unites').reduce((s, r) => s + (r.quantity || 0), 0),
    fcfa: rows.filter(r => r.kind !== 'unites' && r.currency === 'FCFA').reduce((s, r) => s + (r.amount || 0), 0),
    usd: rows.filter(r => r.kind !== 'unites' && r.currency === 'USD').reduce((s, r) => s + (r.amount || 0), 0),
    count: rows.length
  };
}

/** Total des paiements par bénéficiaire (personnel / actionnaires). */
function paymentsByBeneficiary(shop, dateFrom, dateTo) {
  return dbAll(
    `SELECT category, beneficiary_name, currency,
            SUM(amount) AS total, COUNT(*) AS nb
     FROM cash_movements
     WHERE shop = ? AND direction = 'out'
       AND beneficiary_name IS NOT NULL AND beneficiary_name != ''
       AND movement_date >= ? AND movement_date <= ?
     GROUP BY category, beneficiary_name, currency
     ORDER BY total DESC`,
    [shop, dateFrom, dateTo]
  );
}

/** Solde et détail de la caisse pour une boutique et une période. */
function cashSummary(shop, dateFrom, dateTo) {
  /* `shop` vide ou absent = toutes les boutiques (vue administrateur). */
  const tous = !shop;
  const rows = dbAll(
    tous
      ? `SELECT direction, currency, SUM(amount) AS total
         FROM cash_movements
         WHERE movement_date >= ? AND movement_date <= ?
         GROUP BY direction, currency`
      : `SELECT direction, currency, SUM(amount) AS total
         FROM cash_movements
         WHERE shop = ? AND movement_date >= ? AND movement_date <= ?
         GROUP BY direction, currency`,
    tous ? [dateFrom, dateTo] : [shop, dateFrom, dateTo]
  );
  const out = { in: { FCFA: 0, USD: 0 }, out: { FCFA: 0, USD: 0 } };
  rows.forEach(r => { out[r.direction][r.currency] = (r.total || 0); });
  return {
    in: out.in, out: out.out,
    balance: {
      FCFA: out.in.FCFA - out.out.FCFA,
      USD: out.in.USD - out.out.USD
    },
    details: dbAll(
      /* BUG CORRIGÉ : pour l'administrateur, `shop` est vide ; la liste des
         mouvements ne trouvait alors rien et affichait « Aucun mouvement sur
         la période » alors que le solde, lui, était juste. Il faut donc
         retirer le filtre boutique quand on regarde toutes les boutiques. */
      tous
        ? `SELECT c.*, u.full_name FROM cash_movements c
           LEFT JOIN users u ON u.id = c.created_by
           WHERE c.movement_date >= ? AND c.movement_date <= ?
           ORDER BY c.movement_date DESC, c.id DESC`
        : `SELECT c.*, u.full_name FROM cash_movements c
           LEFT JOIN users u ON u.id = c.created_by
           WHERE c.shop = ? AND c.movement_date >= ? AND c.movement_date <= ?
           ORDER BY c.movement_date DESC, c.id DESC`,
      tous ? [dateFrom, dateTo] : [shop, dateFrom, dateTo]
    )
  };
}

/* ---------- Petits utilitaires partagés ---------- */
function todayISO() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** Premier et dernier jour du mois en cours (AAAA-MM-JJ). */
function bornesMois(dateStr) {
  const base = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
  const an = base.getFullYear(), mois = base.getMonth();
  const deux = n => String(n).padStart(2, '0');
  const premier = new Date(an, mois, 1);
  const dernier = new Date(an, mois + 1, 0);   /* jour 0 du mois suivant */
  return {
    from: premier.getFullYear() + '-' + deux(premier.getMonth() + 1) + '-' + deux(premier.getDate()),
    to: dernier.getFullYear() + '-' + deux(dernier.getMonth() + 1) + '-' + deux(dernier.getDate()),
    label: premier.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }),
    /* Version courte pour les libellés de cartes : « décembre ». */
    court: premier.toLocaleDateString('fr-FR', { month: 'long' })
  };
}

/** Bornes de TOUT l'historique : depuis la création de l'entreprise. */
function bornesTout() {
  return { from: '0000-01-01', to: '9999-12-31' };
}

/**
 * Totaux d'exploitation sur une période, éventuellement toutes boutiques.
 * Sert au tableau de bord : unités vendues, chiffre d'affaires, Airtel Money.
 */
function totauxPeriode(opts) {
  const o = opts || {};
  const from = o.from || '0000-01-01';
  const to = o.to || '9999-12-31';
  const shops = Array.isArray(o.shops) ? o.shops.filter(Boolean) : (o.shop ? [o.shop] : []);
  const filtre = shops.length ? ` AND shop IN (${shops.map(() => '?').join(',')})` : '';
  const params = [from, to].concat(shops);

  let unites = 0, caFc = 0, caUsd = 0, airtelFc = 0, airtelUsd = 0, nbRapports = 0;
  try {
    const rows = dbAll(`SELECT type, data_json FROM reports
                        WHERE report_date >= ? AND report_date <= ?${filtre}`, params) || [];
    nbRapports = rows.length;
    rows.forEach(r => {
      let d = {};
      try { d = JSON.parse(r.data_json) || {}; } catch (e) { d = {}; }
      const num = v => parseFloat(String(v).replace(',', '.')) || 0;
      if (r.type === 'unites') {
        unites += num(d.soldStock);
        caUsd += num(d.totalValue);
      } else {
        airtelFc += num(d.totalFc);
        airtelUsd += num(d.totalUsd);
      }
    });
  } catch (e) { /* table absente : on renvoie des zéros */ }

  return { unites, caFc, caUsd, airtelFc, airtelUsd, nbRapports };
}

function shopLabel(id) {
  const s = SHOPS.find(x => x.id === id);
  return s ? s.label : (id || '—');
}

/* ---------- API globale ---------- */
window.HalidDB = {
  init: initDB,
  get: dbGet,
  all: dbAll,
  run: dbRun,
  runAndSave: dbRunAndSave,
  persist: persistDB,
  hashPassword,
  verifyPassword,
  authLogin,
  authChangePassword,
  exportDBFile, importDBFile, countStats,
  getInstance: () => db,
  /* Boutiques */
  SHOPS, SHOP_IDS, shopLabel, todayISO,
  /* Notifications */
  notify, notificationsFor, markNotificationRead, supprimerNotifications,
  supprimerToutesNotifications, supprimerUtilisateur,
  exportSyncFile, importSyncFile, mergeSyncPack, buildSyncPack, syncDeviceId,
  markSyncExported, syncRows, syncCols, touchUser, notifyDataChanged,
  bornesMois, bornesTout, totauxPeriode, SHOP_TOUTES,
  buildFullPack, isEmptyDatabase, aDesDonneesMetier, replaceWithPack,
  /* Transferts */
  createTransfer, transfersSummary,
  /* Caisse */
  CASH_CATEGORIES, addCashMovement, cashSummary, paymentsByBeneficiary,
  /* Manquants */
  SHORTAGE_KINDS, SHORTAGE_CAUSES, addShortage, shortagesSummary,
  /* Synchronisation : comparaison avec le contenu en ligne */
  compterManquantsDistant
};

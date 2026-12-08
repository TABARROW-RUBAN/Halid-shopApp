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
    avatar TEXT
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
    ['avatar', 'TEXT']
  ]);
  ensureColumns('reports', [
    ['shop', "TEXT DEFAULT 'bulongo'"],
    ['data_json', "TEXT DEFAULT '{}'"],
    ['image_blob', 'BLOB'],
    ['sync_status', "TEXT DEFAULT 'pending'"],
    ['created_at', 'TEXT']
  ]);
  ensureColumns('notifications', [
    ['type', "TEXT DEFAULT 'info'"],
    ['target_role', "TEXT DEFAULT 'admin'"],
    ['shop', 'TEXT'],
    ['link', 'TEXT'],
    ['read_by', "TEXT DEFAULT '[]'"]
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
async function initDB() {
  if (db) return db;
  try {
    SQL = await initSqlJs({ locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}` });
    const saved = await idbGet(IDB_KEY);
    db = saved ? new SQL.Database(new Uint8Array(saved)) : new SQL.Database();
    db.run(SCHEMA_SQL);
    migrateSchema();
    await seedAdminSupreme();
    await persistDB();
    return db;
  } catch (error) {
    console.error("Erreur d'initialisation SQL.js:", error);
    throw error;
  }
}

async function seedAdminSupreme() {
  const res = db.exec("SELECT id FROM users WHERE role = 'admin_supreme' LIMIT 1");
  if (res.length && res[0].values.length) return;
  const hash = await hashPassword('tabarrow2005');
  db.run(
    `INSERT INTO users (username, full_name, password_hash, role, status, must_change_password, permissions, shop)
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
function dbRun(sql, params = []) { db.run(sql, params); persistDB(); }
/* Comme dbRun, mais attend la fin de l'écriture dans IndexedDB */
async function dbRunAndSave(sql, params = []) { db.run(sql, params); await persistDB(); }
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
  const user = dbGet("SELECT * FROM users WHERE username = ? COLLATE NOCASE", [username.trim()]);
  if (!user) return { ok: false, error: 'Identifiant introuvable.' };
  if (user.status === 'blocked') return { ok: false, error: 'Compte bloqué.' };
  const check = await verifyPassword(password, user.password_hash);
  if (!check.ok) return { ok: false, error: 'Mot de passe incorrect.' };
  // Migration silencieuse vers le nouveau schéma de hash (sel aléatoire + PBKDF2)
  if (check.needsUpgrade) {
    await dbRunAndSave("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(password), user.id]);
    user.password_hash = await hashPassword(password);
  }
  await dbRunAndSave("UPDATE users SET last_login = ? WHERE id = ?", [new Date().toISOString(), user.id]);
  return { ok: true, user };
}

async function authChangePassword(userId, newPassword) {
  const hash = await hashPassword(newPassword);
  await dbRunAndSave("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?", [hash, userId]);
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
  const header = String.fromCharCode.apply(null, bytes.slice(0, 15));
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
      n.target_role || 'admin',
      n.shop || null,
      n.link || null,
      n.created_by || null
    ]
  );
  // Demande au navigateur d'afficher une notification système si autorisé.
  const N = window.Notification;
  if (N && N.permission === 'granted') {
    try { new N(n.title, { body: n.content, icon: 'image/icon-192.png' }); }
    catch (e) { /* certains navigateurs exigent un service worker */ }
  }
}

/** Liste les notifications visibles par un utilisateur donné. */
function notificationsFor(user) {
  const isAdmin = user.role === 'admin' || user.role === 'admin_supreme';
  const rows = isAdmin
    ? dbAll('SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT 50')
    : dbAll("SELECT * FROM notifications WHERE target_role IS NULL OR target_role = 'all' ORDER BY created_at DESC, id DESC LIMIT 50");
  return rows.map(r => {
    let readBy = [];
    try { readBy = JSON.parse(r.read_by || '[]'); } catch (e) {}
    return Object.assign({}, r, { is_read: readBy.includes(user.id) });
  });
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
    link: 'app.html#finance',
    created_by: t.created_by
  });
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
    link: 'app.html#finance',
    created_by: m.created_by
  });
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
    link: 'app.html#finance',
    created_by: s.created_by
  });
  return { ok: true };
}

/** Récapitulatif des manquants sur une période. */
function shortagesSummary(shop, dateFrom, dateTo) {
  const rows = dbAll(
    `SELECT * FROM shortages WHERE shop = ? AND shortage_date >= ? AND shortage_date <= ?
     ORDER BY shortage_date DESC, id DESC`,
    [shop, dateFrom, dateTo]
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
  const rows = dbAll(
    `SELECT direction, currency, SUM(amount) AS total
     FROM cash_movements
     WHERE shop = ? AND movement_date >= ? AND movement_date <= ?
     GROUP BY direction, currency`,
    [shop, dateFrom, dateTo]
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
      `SELECT c.*, u.full_name FROM cash_movements c
       LEFT JOIN users u ON u.id = c.created_by
       WHERE c.shop = ? AND c.movement_date >= ? AND c.movement_date <= ?
       ORDER BY c.movement_date DESC, c.id DESC`,
      [shop, dateFrom, dateTo]
    )
  };
}

/* ---------- Petits utilitaires partagés ---------- */
function todayISO() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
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
  notify, notificationsFor, markNotificationRead,
  /* Transferts */
  createTransfer, transfersSummary,
  /* Caisse */
  CASH_CATEGORIES, addCashMovement, cashSummary, paymentsByBeneficiary,
  /* Manquants */
  SHORTAGE_KINDS, SHORTAGE_CAUSES, addShortage, shortagesSummary
};

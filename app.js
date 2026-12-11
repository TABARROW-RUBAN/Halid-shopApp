/* ============================================================
   HALID SHOP — app.js  (espace administrateur)
   Navigation responsive : sidebar sur ordinateur, bottom bar sur mobile.
   Modules : tableau de bord, rapports (+ PDF), finance/caisse,
             transferts d'unités, notifications, comptes.
   ============================================================ */
(function () {
  'use strict';

  /**
   * Récupération d'élément TOLÉRANTE.
   *
   * Avant : un seul identifiant absent du HTML (élément renommé, version de
   * cache mélangée, etc.) faisait lever une erreur dans init(), et l'écran
   * restait BLANC sans le moindre message. C'est arrivé en production.
   *
   * Maintenant : l'élément manquant renvoie un objet inerte sur lequel toute
   * opération est sans effet (affecter une propriété, appeler une méthode,
   * chaîner). L'application continue de fonctionner et l'oubli est signalé
   * dans la console sous le nom « élément introuvable ».
   */
  const EL_HORS_LIGNE = (id) => {
    const cible = { __idManquant: id };
    const piege = new Proxy(cible, {
      get(t, k) {
        if (k === '__idManquant') return id;
        if (k === 'length') return 0;
        if (k === 'value') return '';
        if (k === 'textContent' || k === 'innerHTML') return '';
        if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
        if (k === 'style') return new Proxy({}, { get: () => '', set: () => true });
        if (k === 'dataset') return {};
        if (k === 'focus' || k === 'blur' || k === 'click' || k === 'remove' || k === 'appendChild') return () => {};
        if (k === 'querySelector') return () => null;
        if (k === 'querySelectorAll') return () => [];
        return () => {};
      },
      set() { return true; }
    });
    return piege;
  };

  let __manquantsSignales = {};
  const $ = id => {
    const el = document.getElementById(id);
    if (el) return el;
    if (!__manquantsSignales[id]) {
      __manquantsSignales[id] = true;
      console.warn('[Halid Shop] élément introuvable dans le HTML : #' + id);
    }
    return EL_HORS_LIGNE(id);
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const PERMS = [
    ['view_dashboard', 'Tableau de bord'],
    ['create_reports', 'Créer des rapports'],
    ['view_own_reports', 'Voir ses propres rapports'],
    ['view_all_reports', 'Voir TOUS les rapports'],
    ['generate_pdf', 'Générer / télécharger les PDF'],
    ['manage_finance', 'Gérer la caisse et les transferts'],
    ['manage_users', 'Gérer les comptes'],
    ['manage_settings', 'Gérer les paramètres']
  ];
  const DEFAULT_PERMS = ['view_dashboard', 'create_reports', 'view_own_reports'];

  let me = null, perms = [], M = {};

  /* LE RÔLE « ADMINISTRATEUR » DONNE LE DROIT DE GÉRER — SAUF SI L'ON A
     COCHÉ DES DROITS PRÉCIS POUR LUI.

     Deux usages coexistent :
       • le compte créé sans rien cocher reçoit « tout » : c'est
         l'administrateur historique, qui peut tout faire ;
       • le compte créé avec des cases cochées n'a QUE celles-là.
     Pour le super administrateur, `all` est toujours posé : il a tout.
     Le travailleur, lui, n'a jamais de droit implicite. */
  const isSupreme = () => me.role === 'admin_supreme';
  const can = p => {
    /* `all` reste une permission explicite (super administrateur, ou
       administrateur auquel on a tout donné). */
    if (perms.includes('all')) return true;
    if (perms.includes(p)) return true;
    return false;
  };

  /* ---------- Utilitaires ---------- */
  const fmt = (n, cur) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + (cur ? ' ' + cur : '');
  const pad2 = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const todayStr = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const weekStart = s => { const d = new Date(s + 'T00:00:00'); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); return iso(d); };
  const monthStart = s => s.slice(0, 8) + '01';

  function toast(msg, type = 'success') {
    const t = document.createElement('div');
    t.className = 'toast-c ' + type;
    t.innerHTML = '<i class="fas fa-' + (type === 'success' ? 'check-circle' : 'exclamation-circle') + '"></i><span>' + esc(msg) + '</span>';
    $('toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = 0; setTimeout(() => t.remove(), 300); }, 3200);
  }

  /* ---------- Avatar & badge ---------- */
  function initials(n) { return (n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }
  function colorOf(n) { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) % 360; return 'hsl(' + h + ',45%,45%)'; }
  function avatarInner(u) { return u.avatar ? '<img alt="" src="' + u.avatar + '">' : esc(initials(u.full_name)); }
  function avatarHTML(u, s) { return '<div class="av" style="--s:' + s + 'px;' + (u.avatar ? '' : 'background:' + colorOf(u.full_name)) + '">' + avatarInner(u) + '</div>'; }
  function seal(role) { return role === 'admin_supreme' ? '<svg class="seal"><use href="#seal-gold"/></svg>' : role === 'admin' ? '<svg class="seal"><use href="#seal-blue"/></svg>' : ''; }
  function pill(role) { return role === 'admin_supreme' ? '<span class="pill gold"><svg class="seal" style="margin:0 3px 0 0"><use href="#seal-gold"/></svg>Super Admin</span>' : role === 'admin' ? '<span class="pill blue"><svg class="seal" style="margin:0 3px 0 0"><use href="#seal-blue"/></svg>Administrateur</span>' : '<span class="pill grey"><i class="fas fa-briefcase me-1"></i>Travailleur</span>'; }
  function roleLabel(r) { return r === 'admin_supreme' ? 'Super Admin' : r === 'admin' ? 'Administrateur' : 'Travailleur'; }
  function shopChip(shopId) { return '<span class="chip shop"><i class="fas fa-store me-1"></i>' + esc(HalidDB.shopLabel(shopId)) + '</span>'; }

  function paintMe() {
    document.querySelectorAll('.me-av').forEach(el => {
      el.innerHTML = avatarInner(me);
      el.style.background = me.avatar ? '' : colorOf(me.full_name);
    });
    $('dName').innerHTML = esc(me.full_name) + seal(me.role);
    $('dRole').innerHTML = roleLabel(me.role) + ' · ' + shopChip(me.shop);
    $('pName').innerHTML = esc(me.full_name) + seal(me.role);
    $('pBadge').innerHTML = pill(me.role) + ' ' + shopChip(me.shop);
    $('pUser').textContent = '@' + me.username;
    if ($('mShopName')) $('mShopName').textContent = HalidDB.shopLabel(me.shop);
    $('sideShopLabel').innerHTML = '<i class="fas fa-store me-1"></i>' + esc(HalidDB.shopLabel(me.shop));
  }

  /* ============================================================
     NAVIGATION — la même liste alimente la sidebar ET la bottom bar
     ============================================================ */
  const PAGES = {
    dashboard: { icon: 'house', label: 'Accueil', title: 'Tableau de bord' },
    reports: { icon: 'file-lines', label: 'Rapports', title: 'Rapports' },
    finance: { icon: 'wallet', label: 'Caisse', title: 'Finance & Caisse' },
    shortages: { icon: 'triangle-exclamation', label: 'Manquants', title: 'Manquants & pertes' },
    notifications: { icon: 'bell', label: 'Alertes', title: 'Notifications' },
    users: { icon: 'users', label: 'Comptes', title: 'Comptes' },
    profile: { icon: 'circle-user', label: 'Profil', title: 'Mon profil' }
  };

  /* Toutes les pages accessibles à cet utilisateur, dans l'ordre logique.
     Sert à la barre latérale (ordinateur), qui les affiche TOUTES. */
  function navItems() {
    const items = [];
    if (can('view_dashboard')) items.push('dashboard');
    if (can('view_own_reports') || can('view_all_reports') || can('create_reports')) items.push('reports');
    if (can('manage_finance') || can('view_all_reports')) { items.push('finance'); items.push('shortages'); }
    /* Les notifications ne figurent PAS ici : elles n'existent que dans
       l'en-tête (cloche). Les répéter dans la barre du bas et dans les
       actions rapides faisait trois fois le même bouton. */
    if (can('manage_users')) items.push('users');
    items.push('profile');
    return items;
  }

  /* ------------------------------------------------------------------
     BARRE DU BAS (TÉLÉPHONE) — demande du propriétaire

     Exactement cinq boutons, sans bouton « ⋯ » ni page cachée :
       Accueil · Rapports · Caisse · Manquants · Profil

     Les pages qui ne tiennent pas (Alertes, Comptes) restent accessibles
     par la cloche de l'en-tête et les actions rapides.
     ------------------------------------------------------------------ */
  const BARRE_BAS = ['dashboard', 'reports', 'finance', 'shortages', 'profile'];

  function splitNav() {
    const dispo = navItems();
    const primary = BARRE_BAS.filter(id => dispo.includes(id));
    /* Le profil est toujours en dernier, avec l'avatar. */
    const sansProfil = primary.filter(id => id !== 'profile');
    return { primary: sansProfil.concat(dispo.includes('profile') ? ['profile'] : []), overflow: [] };
  }

  let unreadCount = 0;

  function buildNav() {
    const items = navItems();
    const { primary, overflow } = splitNav();
    const badge = n => n > 0 ? '<span class="nbadge">' + (n > 9 ? '9+' : n) + '</span>' : '';
    const badgeFor = id => (id === 'notifications' ? badge(unreadCount) : '');

    // ---- Bottom bar (téléphone) : 5 boutons, dont le profil en avatar ----
    const html = primary.map(id => {
      if (id === 'profile') {
        /* Le profil montre l'avatar de la personne, pas une icône neutre. */
        return '<button data-target="profile" class="nav-profil">' +
          '<span class="nav-av" id="navAvatar"></span>Profil</button>';
      }
      return '<button data-target="' + id + '"><i class="fas fa-' + PAGES[id].icon + '"></i>' + PAGES[id].label +
        badgeFor(id) + '</button>';
    }).join('');
    $('bottomNav').innerHTML = html;
    const navAv = $('navAvatar');
    if (navAv) navAv.innerHTML = avatarHTML(me, 26);

    // Sidebar (ordinateur)
    const side = $('sideNav');
    if (side) side.innerHTML = items.map(id =>
      '<button data-target="' + id + '"><i class="fas fa-' + PAGES[id].icon + '"></i><span>' + PAGES[id].title + '</span>' +
      badgeFor(id) + '</button>').join('');

    document.querySelectorAll('#sideNav button').forEach(b => {
      b.onclick = () => show(b.dataset.target);
    });
    document.querySelectorAll('#bottomNav button[data-target]').forEach(b => {
      b.onclick = () => show(b.dataset.target);
    });
    const bd = $('notifBadge');
    if (bd) { bd.style.display = unreadCount > 0 ? 'grid' : 'none'; bd.textContent = unreadCount > 9 ? '9+' : unreadCount; }
  }

  /* Feuille « plus de pages » : s'ouvre au-dessus de la bottom bar
     et affiche les pages qui ne tiennent pas dans les 4 boutons. */
  let navMoreEl = null;

  function openNavMore(overflow) {
    closeNavMore();
    const active = (document.querySelector('.page.active') || {}).id || '';

    navMoreEl = document.createElement('div');
    navMoreEl.className = 'nav-more-sheet';
    navMoreEl.innerHTML =
      '<div class="nm-panel">' +
      '<div class="nm-grab"></div>' +
      '<p class="nm-title">Plus de pages</p>' +
      '<div class="nm-grid">' +
      overflow.map(id => {
        const isActive = active === 'section-' + id;
        const badge = id === 'notifications' && unreadCount > 0
          ? '<span class="nbadge" style="top:4px;right:14px">' + (unreadCount > 9 ? '9+' : unreadCount) + '</span>'
          : '';
        return '<button data-target="' + id + '" style="position:relative" class="' + (isActive ? 'active' : '') + '">' +
          '<i class="fas fa-' + PAGES[id].icon + '"></i>' + PAGES[id].title.replace(/^(Mon |Mes )/, '') +
          badge + '</button>';
      }).join('') +
      '</div></div>';

    document.body.appendChild(navMoreEl);

    navMoreEl.addEventListener('click', e => {
      if (e.target === navMoreEl) return closeNavMore();
      const b = e.target.closest('[data-target]');
      if (b) { closeNavMore(); show(b.dataset.target); }
    });
  }

  function closeNavMore() {
    if (navMoreEl) { navMoreEl.remove(); navMoreEl = null; }
  }

  function show(t) {
    /* Le bouton retour ferme les fenêtres ouvertes (voir ui.js). Rien à
       faire ici : les écrans ne s'empilent pas, on reste sur le même
       document, donc l'application ne se ferme plus. */
    document.querySelectorAll('.page').forEach(e => e.classList.remove('active'));
    closeNavMore();
    const s = $('section-' + t);
    if (s) s.classList.add('active');
    document.querySelectorAll('#sideNav button').forEach(b =>
      b.classList.toggle('active', b.dataset.target === t));
    // Sur téléphone : un onglet n'est actif que s'il est dans la barre ;
    // sinon on met en évidence le bouton « ⋯ ».
    const inBar = !!document.querySelector('#bottomNav button[data-target="' + t + '"]');
    document.querySelectorAll('#bottomNav button[data-target]').forEach(b =>
      b.classList.toggle('active', b.dataset.target === t));
    const moreBtn = document.querySelector('#bottomNav button[data-more]');
    if (moreBtn) moreBtn.classList.toggle('active', !inBar);
    const title = $('tbTitle');
    if (title && PAGES[t]) title.textContent = PAGES[t].title;
    window.scrollTo(0, 0);
    if (t === 'dashboard') loadDash();
    else if (t === 'reports') loadReports();
    else if (t === 'finance') loadFinance();
    else if (t === 'shortages') loadShortages();
    else if (t === 'notifications') loadNotifications();
    else if (t === 'users') loadUsers();
  }

  /* ============================================================
     DÉMARRAGE
     ============================================================ */
  async function init() {
    const s = JSON.parse(localStorage.getItem('halidShopCurrentUser') || 'null');
    if (!s || !s.role) { location.href = 'index.html'; return; }
    await HalidDB.init();
    me = HalidDB.get('SELECT * FROM users WHERE id = ?', [s.id]);
    if (!me || me.status === 'blocked') { localStorage.removeItem('halidShopCurrentUser'); location.href = 'index.html'; return; }
    try { perms = JSON.parse(me.permissions || '[]'); } catch (e) { perms = []; }
    /* Une trace « all » veut dire : tous les droits. */
    if (isSupreme() || perms.includes('all')) perms = PERMS.map(p => p[0]);
    /* Un administrateur dont aucune case n'a été cochée doit pouvoir
       travailler : il reçoit tous les droits. Dès qu'une case est cochée,
       elle seule compte — c'est le sens de « on lui donne ce qui est droit
       à lui ». */
    if (me.role === 'admin' && !perms.length) perms = PERMS.map(p => p[0]);

    M.user = new bootstrap.Modal($('userModal'));
    M.name = new bootstrap.Modal($('nameModal'));
    M.pwd = new bootstrap.Modal($('pwdModal'));
    M.cash = new bootstrap.Modal($('cashModal'));
    M.transfer = new bootstrap.Modal($('transferModal'));
    M.pdf = new bootstrap.Modal($('pdfModal'));
    M.shortage = new bootstrap.Modal($('shortageModal'));

    $('permList').innerHTML = PERMS.map(p =>
      '<div class="form-check form-switch mb-1"><input class="form-check-input" type="checkbox" id="p_' + p[0] + '"><label class="form-check-label" for="p_' + p[0] + '">' + p[1] + '</label></div>').join('');

    fillShopSelects();
    bind();
    paintMe();
    ensurePdfLogo();
    refreshNotifCount();
    buildNav();
    buildQuick();
    loadUsers(); // remplit les filtres

    $('btnCreateReport').style.display = can('create_reports') ? 'block' : 'none';
    $('btnNewMovement').style.display = can('manage_finance') ? 'inline-block' : 'none';
    $('reportsTitle').textContent = 'Tous les rapports';

    show(can('view_dashboard') ? 'dashboard' : (can('view_own_reports') || can('view_all_reports')) ? 'reports' : 'profile');

    /* Ouverture demandée par une notification (application fermée au moment
       du clic) : on arrive directement sur le rapport concerné. */
    try {
      const q = new URLSearchParams(location.search);
      const cible = q.get('go');
      if (cible) setTimeout(() => ouvrirCibleNotification(cible + (q.get('ref') ? ':' + q.get('ref') : '')), 300);
    } catch (e) { /* paramètre illisible : on reste sur l'accueil */ }

    /* Autorisation des notifications : demandée une seule fois, sans forcer.
       Sans elle, aucune alerte ne peut prévenir qu'un rapport vient d'être
       fait sur un autre appareil. */
    try { demanderNotifications(); } catch (e) { /* sans conséquence */ }

    /* BOUTON RETOUR DU TÉLÉPHONE.
       Avant : un simple appui fermait l'application d'un coup. On arme ici
       le retour pour que l'accueil demande confirmation, et pour que chaque
       fenêtre ouverte soit fermée par le retour au lieu de tout quitter. */
    if (window.UI && UI.retour) {
      UI.retour.definirAccueil(() => {
        UI.confirm({
          titre: 'Quitter l’application ?',
          texte: 'Vos données sont enregistrées. Vous pouvez fermer, ou rester pour continuer à travailler.',
          icone: 'door-open', okText: 'Quitter', annulerText: 'Rester'
        }).then(quitter => { if (quitter) window.close(); });
      });
      /* Une entrée d'historique dès le départ : sans elle, le premier retour
         sortait immédiatement du site. */
      UI.retour.pousser('accueil', () => {});
    }

    // Tout est prêt : on retire l'écran de démarrage.
    if (window.HalidSplash) window.HalidSplash.ready();

    /* Synchronisation entre appareils : démarre toute seule si cet appareil
       a déjà été connecté. Silencieuse, en arrière-plan. */
    try { refreshSyncCard(); } catch (e) { console.warn('Carte de sync :', e); }
    /* Le surveillant démarre avec l'application et ne s'arrête jamais. */
    empreinteVue = empreinteAffichage();
    if (!window.__halidSurveillant) {
      window.__halidSurveillant = setInterval(surveillerBase, 1000);
      /* Les téléphones suspendent les minuteurs en arrière-plan : au retour,
         on vérifie tout de suite au lieu d'attendre la seconde suivante. */
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') surveillerBase();
      });
      window.addEventListener('focus', surveillerBase);
    }
    if (window.HalidCloud) {
      try { HalidCloud.startAuto(); } catch (e) { console.warn('Sync auto :', e); }

      /* AVANT tout affichage de chiffres : on récupère la base en ligne.
         Un appareil qui ouvre l'application avec une base incomplète (ou
         neuve) affichait 0 partout alors que les autres travaillaient
         depuis longtemps. On force donc une synchronisation immédiate,
         puis on redessine les écrans avec les données reçues. */
      try {
        HalidCloud.syncNow({ force: true, silent: true }).then(r => {
          if (r && (r.received > 0 || Object.keys(r.added || {}).length)) {
            try {
              buildNav(); refreshNotifCount();
              const actif = document.querySelector('.page.active');
              if (actif) {
                if (actif.id === 'section-dashboard') loadDash();
                else if (actif.id === 'section-reports') loadReports();
                else if (actif.id === 'section-finance') loadFinance();
                else if (actif.id === 'section-shortages') loadShortages();
                else if (actif.id === 'section-users') loadUsers();
                else if (actif.id === 'section-notifications') loadNotifications();
              }
            } catch (e) { /* le redessin ne doit rien bloquer */ }
          }
        }).catch(() => {});
      } catch (e) { /* sans conséquence */ }
    }
  }

  /** Demande l'autorisation d'afficher des notifications système. */
  function demanderNotifications() {
    const N = window.Notification;
    if (!N || N.permission !== 'default') return;
    if (localStorage.getItem('halidNotifAsked') === '1') return;
    localStorage.setItem('halidNotifAsked', '1');
    // On attend que la page soit calme : demander pendant le chargement est
    // souvent refusé d'office par les navigateurs mobiles.
    setTimeout(() => { try { N.requestPermission(); } catch (e) {} }, 4000);
  }

  /* ------------------------------------------------------------------
     LOGIQUE DES BOUTIQUES

     Un travailleur travaille dans UNE boutique : il ne doit pas pouvoir
     saisir une caisse ou un manquant « pour » l'autre boutique par
     inadvertance. Seuls les administrateurs (qui voient tout) peuvent
     choisir. Avant, un travailleur de Mutwanga voyait « Shop Bulongo »
     sélectionné dans le formulaire de caisse : le chiffre d'affaires
     partait dans la mauvaise boutique.
     ------------------------------------------------------------------ */
  function maBoutique() { return me.shop || 'bulongo'; }

  function restreindreBoutique(idSelect, autoriserChoix) {
    const el = $(idSelect);
    if (!el) return;
    el.value = maBoutique();
    el.disabled = !autoriserChoix;
    el.title = autoriserChoix ? '' : 'Votre boutique : ' + HalidDB.shopLabel(maBoutique());
  }

  function fillShopSelects() {
    const opts = HalidDB.SHOPS.map(s => '<option value="' + s.id + '">' + s.label + '</option>').join('');
    $('repShopFilter').innerHTML = '<option value="">Toutes les boutiques</option>' + opts;
    $('finShop').innerHTML = opts;
    $('pdfShop').innerHTML = opts;
    $('cashShop').innerHTML = opts;
    $('shShop').innerHTML = opts;
    $('shKindShop').innerHTML = opts;
    /* Par défaut : la boutique de l'utilisateur connecté. Un travailleur ne
       peut pas la changer ; un administrateur, si — et il peut même choisir
       « Toutes les boutiques », faute de quoi il ne verrait jamais le travail
       de l'autre boutique. */
    const admin = can('view_all_reports');
    const avecToutes = '<option value="">Toutes les boutiques</option>' + opts;
    ['finShop', 'shShop'].forEach(id => {
      if (!$(id)) return;
      $(id).innerHTML = admin ? avecToutes : opts;
      $(id).value = admin ? '' : maBoutique();
      $(id).disabled = !admin;
    });
    restreindreBoutique('pdfShop', admin);
    restreindreBoutique('cashShop', admin);
    restreindreBoutique('shKindShop', admin);
    $('shKind').innerHTML = HalidDB.SHORTAGE_KINDS.map(k => '<option value="' + k.id + '">' + k.label + '</option>').join('');
    $('shCause').innerHTML = HalidDB.SHORTAGE_CAUSES.map(k => '<option value="' + k.id + '">' + k.label + '</option>').join('');
  }

  function buildQuick() {
    const q = [];
    if (can('create_reports')) q.push(['report', 'file-circle-plus', 'Nouveau rapport']);
    q.push(['reports', 'file-lines', 'Rapports']);
    if (can('manage_finance')) {
      q.push(['finance', 'wallet', 'Caisse']);
      q.push(['newcash', 'money-bill-transfer', 'Mouvement']);
      q.push(['transfer', 'truck-fast', 'Transfert']);
      q.push(['newshort', 'triangle-exclamation', 'Manquant']);
    }
    if (can('manage_users')) q.push(['newuser', 'user-plus', 'Utilisateur']);
    q.push(['profile', 'circle-user', 'Mon profil']);
    $('quick').innerHTML = q.map(a =>
      '<button data-a="' + a[0] + '"><i class="fas fa-' + a[1] + '"></i>' + a[2] + '</button>').join('');
    $('quick').querySelectorAll('button').forEach(b => b.onclick = () => action(b.dataset.a));
  }

  function action(a) {
    if (a === 'report') newReport();
    /* ------------------------------------------------------------------
       OUVRIR LE FORMULAIRE « UTILISATEUR » DEPUIS LE TÉLÉPHONE.

       Avant : on changeait d'écran ET on ouvrait la fenêtre dans le même
       souffle. Sur un téléphone, la fenêtre s'ouvrait avant que l'écran
       « Comptes » soit affiché : elle restait invisible, et il fallait
       rouvrir puis refermer le formulaire pour que ça marche.
       On affiche donc l'écran d'abord, puis on ouvre la fenêtre une fois
       l'écran réellement en place.
       ------------------------------------------------------------------ */
    else if (a === 'newuser') {
      show('users');
      setTimeout(() => {
        try { openUser(); } catch (e) { console.warn('Ouverture du formulaire :', e); }
      }, 150);
    }
    else if (a === 'newcash') { show('finance'); openCash(); }
    else if (a === 'transfer') { show('finance'); openTransfer(); }
    else if (a === 'newshort') { show('shortages'); openShortage(); }
    else if (a === 'photo') { show('profile'); $('avatarInput').click(); }
    else show(a);
  }

  /* ============================================================
     NOTIFICATIONS
     ============================================================ */
  function refreshNotifCount() {
    unreadCount = HalidDB.notificationsFor(me).filter(n => !n.is_read).length;
  }

  function notifIcon(type) {
    const map = {
      transfer: ['truck-fast', '#e0e7ff', '#3730a3'],
      cash_out: ['arrow-up', '#fee2e2', '#b91c1c'],
      cash_in: ['arrow-down', '#dcfce7', '#15803d'],
      report: ['file-lines', '#e6f0ff', '#1d4ed8'],
      shortage: ['triangle-exclamation', '#fef3c7', '#b45309'],
      info: ['bell', '#f1f3f8', '#495468']
    };
    return map[type] || map.info;
  }

  /* ------------------------------------------------------------------
     BOÎTE DE NOTIFICATIONS

     Trois gestes, comme demandé :
     - APPUI SIMPLE  -> ouvre ce que la notification concerne ;
     - APPUI LONG (ou clic droit) -> entre en sélection, un ou plusieurs ;
     - « Tout supprimer » -> vide la boîte pour cet appareil seulement.
     ------------------------------------------------------------------ */
  let notifSelection = new Set();
  let notifModeSelection = false;

  function majBarreSelection() {
    const bar = $('notifSelectBar');
    if (!bar) return;
    bar.style.display = notifModeSelection ? 'block' : 'none';
    const n = notifSelection.size;
    $('notifSelCount').textContent = n + ' sélectionnée' + (n > 1 ? 's' : '');
    $('notifSelDelete').disabled = n === 0;
  }

  function sortirSelection() {
    notifModeSelection = false;
    notifSelection.clear();
    majBarreSelection();
    loadNotifications();
  }

  function loadNotifications() {
    const rows = HalidDB.notificationsFor(me);
    if (!rows.length) {
      $('notifList').innerHTML = '<p class="empty">Aucune notification pour le moment.</p>';
      notifModeSelection = false; notifSelection.clear(); majBarreSelection();
      return;
    }
    $('notifList').innerHTML = rows.map(n => {
      const [icon, bg, fg] = notifIcon(n.type);
      let when = '';
      try { when = new Date(String(n.created_at).replace(' ', 'T') + 'Z').toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { when = n.created_at || ''; }
      const choisi = notifSelection.has(n.id);
      const cliquable = !!n.link;
      return '<div class="notif ' + (n.is_read ? '' : 'unread') + (choisi ? ' choisie' : '') + '" data-nid="' + n.id + '"' +
        (cliquable ? ' data-lien="1"' : '') + ' style="' + (choisi ? 'background:#fdecef;box-shadow:inset 0 0 0 2px var(--red)' : '') + '">' +
        (notifModeSelection
          ? '<div class="n-check" style="align-self:center;margin-right:8px"><i class="fas fa-' + (choisi ? 'circle-check' : 'circle') + '" style="color:' + (choisi ? 'var(--red)' : '#bbb') + '"></i></div>'
          : '') +
        '<div class="n-ico" style="background:' + bg + ';color:' + fg + '"><i class="fas fa-' + icon + '"></i></div>' +
        '<div class="n-body"><b>' + esc(n.title) + '</b><p>' + esc(n.content) + '</p>' +
        '<time>' + esc(when) + (n.shop ? ' · ' + esc(HalidDB.shopLabel(n.shop)) : '') + '</time></div>' +
        (cliquable && !notifModeSelection ? '<i class="fas fa-chevron-right" style="color:#c3c9d6;align-self:center"></i>' : '') +
        (n.is_read ? '' : '<i class="fas fa-circle" style="color:var(--red);font-size:.5rem;margin-top:6px"></i>') +
        '</div>';
    }).join('');

    $('notifList').querySelectorAll('[data-nid]').forEach(el => {
      const id = +el.dataset.nid;

      /* ---------- APPUI SIMPLE : ouvrir la cible ---------- */
      el.onclick = async () => {
        if (notifModeSelection) {
          /* En mode sélection, un appui coche/décoche. */
          if (notifSelection.has(id)) notifSelection.delete(id); else notifSelection.add(id);
          loadNotifications();
          return;
        }
        const n = HalidDB.get('SELECT * FROM notifications WHERE id = ?', [id]);
        await HalidDB.markNotificationRead(id, me.id);
        refreshNotifCount(); buildNav();
        if (n && n.link) {
          /* On laisse le temps à la boîte de se rafraîchir avant de naviguer. */
          setTimeout(() => ouvrirCibleNotification(n.link), 60);
        } else {
          loadNotifications();
          toast('Cette notification ne mène à aucune fiche.');
        }
      };

      /* ---------- APPUI LONG / CLIC DROIT : sélectionner ---------- */
      let minuteur = null;
      const entrerSelection = (ev) => {
        if (ev) ev.preventDefault();
        notifModeSelection = true;
        notifSelection.add(id);
        if (navigator.vibrate) { try { navigator.vibrate(25); } catch (e) {} }
        loadNotifications();
      };
      el.addEventListener('touchstart', () => {
        minuteur = setTimeout(entrerSelection, 420);
      }, { passive: true });
      ['touchend', 'touchmove', 'touchcancel'].forEach(ev =>
        el.addEventListener(ev, () => { if (minuteur) { clearTimeout(minuteur); minuteur = null; } }, { passive: true }));
      el.addEventListener('contextmenu', entrerSelection);
    });

    majBarreSelection();
  }

  /* ------------------------------------------------------------------
     OUVRIR CE QUE DÉSIGNE UNE NOTIFICATION

     Un lien de notification a la forme « page » ou « page:référence ».
     La référence est un identifiant stable (uid) : il désigne le même
     rapport sur n'importe quel appareil, contrairement aux numéros locaux
     qui diffèrent d'un téléphone à l'autre.

     Cette fonction DOIT rester définie : sans elle, appuyer sur une
     notification lève une erreur silencieuse et rien ne s'ouvre — ce qui
     était précisément le défaut signalé.
     ------------------------------------------------------------------ */
  function ouvrirCibleNotification(link) {
    if (!link) { show('notifications'); return; }
    const morceaux = String(link).split(':');
    const page = morceaux[0];
    const ref = morceaux[1] || '';

    /* Un rapport : on ouvre SA fiche. */
    if (page === 'reports') {
      show('reports');
      if (ref) {
        const r = HalidDB.get('SELECT id FROM reports WHERE uid = ?', [ref]);
        if (r) { ReportWizard.detail(r.id); return; }
        /* Pas encore arrivé ici : on ne laisse pas l'utilisateur devant rien. */
        toast("Ce rapport n'est pas encore arrivé sur cet appareil. Il apparaîtra en quelques secondes.");
        return;
      }
      return;
    }

    /* Les autres pages : on y va et on rafraîchit. */
    if (page === 'finance') { show('finance'); loadFinance(); return; }
    if (page === 'shortages') { show('shortages'); loadShortages(); return; }
    if (page === 'users') { show('users'); loadUsers(); return; }
    if (page === 'profile') { show('profile'); return; }
    show('notifications');
  }

  /* Boutons de la boîte de notifications (branchés une seule fois). */
  function binderNotifs() {
    if ($('btnSelAll')) $('btnSelAll').onclick = () => {
      HalidDB.notificationsFor(me).forEach(n => notifSelection.add(n.id));
      notifModeSelection = true;
      loadNotifications();
    };
    if ($('btnSelCancel')) $('btnSelCancel').onclick = sortirSelection;
    if ($('btnSelDelete')) $('btnSelDelete').onclick = async () => {
      const ids = [...notifSelection];
      if (!ids.length) return;
      const okSuppr = await UI.confirm({
        titre: 'Supprimer ' + ids.length + ' notification' + (ids.length > 1 ? 's' : '') + ' ?',
        texte: 'Elles disparaîtront seulement sur cet appareil. Elles resteront visibles sur les autres.',
        icone: 'bell-slash', danger: true,
        okText: 'Supprimer', annulerText: 'Annuler'
      });
      if (!okSuppr) return;
      await HalidDB.supprimerNotifications(ids, me.id);
      refreshNotifCount(); buildNav();
      sortirSelection();
      toast(ids.length + ' notification' + (ids.length > 1 ? 's' : '') + ' supprimée' + (ids.length > 1 ? 's' : '') + ' ici.');
    };
    if ($('btnDeleteAllNotifs')) $('btnDeleteAllNotifs').onclick = async () => {
      const total = HalidDB.notificationsFor(me).length;
      if (!total) return toast('La boîte est déjà vide.');
      const okTout = await UI.confirm({
        titre: 'Vider les ' + total + ' notifications ?',
        texte: 'Elles disparaîtront seulement sur cet appareil. Elles resteront visibles sur les autres.',
        icone: 'bell-slash', danger: true,
        okText: 'Tout supprimer', annulerText: 'Annuler'
      });
      if (!okTout) return;
      await HalidDB.supprimerToutesNotifications(me.id);
      refreshNotifCount(); buildNav();
      sortirSelection();
      toast('Boîte vidée sur cet appareil.');
    };
    if ($('btnMarkAllRead')) $('btnMarkAllRead').onclick = markAllRead;
  }

  async function markAllRead() {
    const rows = HalidDB.notificationsFor(me).filter(n => !n.is_read);
    for (const n of rows) await HalidDB.markNotificationRead(n.id, me.id);
    refreshNotifCount(); buildNav();
    if ($('section-notifications').classList.contains('active')) loadNotifications();
    toast('Notifications marquées comme lues.');
  }

  /* ------------------------------------------------------------------
     TABLEAU DE BORD

     Trois cartes, sur le MOIS EN COURS (elles se remettent à zéro au
     changement de mois, pas chaque jour) :
       - unités vendues ce mois, cumulées jour après jour ;
       - Airtel Money du mois : la boutique de l'utilisateur, ou les deux
         boutiques pour un administrateur ;
       - nombre de rapports du mois.

     Et le bloc « Total en caisse » : c'est la caisse CUMULÉE depuis la
     création de l'entreprise, pas la journée. Elle est masquée par défaut
     et ne s'affiche qu'après vérification du mot de passe de l'utilisateur.
     ------------------------------------------------------------------ */
  let amountsShown = false;

  /** Boutiques concernées par la vue de cet utilisateur. */
  function boutiquesVue() {
    if (can('view_all_reports')) return HalidDB.SHOPS.map(x => x.id);
    return [me.shop || 'bulongo'];
  }

  function loadDash() {
    const admin = can('view_all_reports');
    const mois = HalidDB.bornesMois();
    const t = HalidDB.totauxPeriode({ from: mois.from, to: mois.to, shops: boutiquesVue() });

    /* La carte est étroite (un tiers de l'écran d'un téléphone) : au-delà
       d'un million, un montant écrit en entier déborde. On l'abrège donc en
       « 1,3 M » ; la valeur exacte reste visible dans la Caisse. */
    const abrege = n => {
      const v = Number(n) || 0;
      if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1).replace('.', ',') + ' M';
      return fmt(v);
    };
    $('stat-units').textContent = fmt(t.unites);
    $('stat-am').textContent = abrege(t.airtelFc) + ' F';
    $('stat-all').textContent = fmt(t.nbRapports);

    /* Libellés courts (demandé) : le mois en cours suffit, inutile de
       répéter « 2 boutiques » ou le nom de la boutique à chaque carte. */
    $('stat-units-label').textContent = 'Unités du mois';
    $('stat-am-label').textContent = 'Airtel Money';
    $('stat-all-label').textContent = 'Rapports';


    /* Le total de caisse n'est calculé QUE s'il doit être visible : afficher
       un chiffre d'affaires ne doit pas se faire d'un simple coup d'œil. */
    if (!amountsShown) {
      $('mUsd').textContent = '••••••';
      $('mFc').textContent = '••••••';
      return;
    }

    /* Caisse cumulée depuis la création : toutes dates, sans filtre de jour. */
    const tout = HalidDB.bornesTout();
    const shops = boutiquesVue();
    let fc = 0, usd = 0;
    shops.forEach(sh => {
      const sum = HalidDB.cashSummary(sh, tout.from, tout.to);
      fc += sum.balance.FCFA || 0;
      usd += sum.balance.USD || 0;
    });
    $('mUsd').textContent = fmt(usd, 'USD');
    $('mFc').textContent = fmt(fc, 'FCFA');
  }

  /** Demande le mot de passe de l'utilisateur, puis révèle le total. */
  async function revelerCaisse() {
    if (amountsShown) {           /* appuyer de nouveau masque */
      amountsShown = false;
      $('eyeBtn').innerHTML = '<i class="fas fa-eye"></i>';
      loadDash();
      return;
    }
    const saisie = await UI.demander({
      titre: 'Total en caisse',
      texte: 'Information sensible : confirmez votre mot de passe pour afficher le montant.',
      icone: 'vault', okText: 'Afficher', annulerText: 'Annuler',
      placeholder: 'Votre mot de passe',
      /* La vérification se fait DANS la fenêtre : un mauvais mot de passe
         laisse la fenêtre ouverte avec un message rouge, au lieu de tout
         fermer et d'obliger à recommencer. */
      verifier: async (valeur) => {
        try {
          const check = await HalidDB.verifyPassword(valeur, me.password_hash);
          return check && check.ok ? true : 'Mot de passe incorrect.';
        } catch (e) {
          return 'Vérification impossible : ' + (e.message || e);
        }
      }
    });
    if (saisie === null || saisie === false) return;   /* annulé */
    amountsShown = true;
    $('eyeBtn').innerHTML = '<i class="fas fa-eye-slash"></i>';
    loadDash();
    toast('Total en caisse affiché.');
  }

  /* ============================================================
     RAPPORTS
     ============================================================ */
  let repPeriod = 'today';

  function repRange() {
    const from = $('repFrom').value, to = $('repTo').value;
    if (from || to) return { from: from || '0000-01-01', to: to || '9999-12-31', custom: true };
    const t = todayStr();
    if (repPeriod === 'today') return { from: t, to: t };
    if (repPeriod === 'week') return { from: weekStart(t), to: t };
    if (repPeriod === 'month') return { from: monthStart(t), to: t };
    return { from: '0000-01-01', to: '9999-12-31' };
  }

  function reportRows() {
    const range = repRange();
    const shop = $('repShopFilter').value;
    let sql = 'SELECT r.id,r.shop,r.type,r.report_date,r.data_json,u.full_name FROM reports r LEFT JOIN users u ON u.id = r.user_id WHERE r.report_date >= ? AND r.report_date <= ?';
    const p = [range.from, range.to];
    /* RÈGLE MÉTIER : un rapport, quel que soit son auteur, doit être visible
       par tout le monde. Avant, un travailleur ne voyait que ses propres
       rapports ; il ne pouvait donc JAMAIS voir ce que faisait l'admin, ni
       ses collègues — d'où « les rapports ne s'affichent pas partout ».
       Seul l'admin suprême avait la vision complète. */
    if (shop) { sql += ' AND r.shop = ?'; p.push(shop); }
    return HalidDB.all(sql + ' ORDER BY r.report_date DESC, r.id DESC LIMIT 200', p);
  }

  /** Nombre total de rapports visibles pour moi, toutes dates confondues. */
  function totalReportsVisibles() {
    try {
      const r = HalidDB.get('SELECT COUNT(*) AS n FROM reports');
      return (r && r.n) || 0;
    } catch (e) { return 0; }
  }

  /** Bandeau d'information au-dessus de la liste (nombre hors période). */
  function bandeauRapports(total, affiches) {
    const el = $('reportsHint');
    if (!el) return;
    if (total > affiches) {
      el.style.display = '';
      el.innerHTML = '<i class="fas fa-circle-info me-1"></i>' + total +
        ' rapport' + (total > 1 ? 's' : '') + ' au total, ' + affiches + ' affiché' + (affiches > 1 ? 's' : '') +
        ' sur la période choisie. Appuyez sur <b>Tout</b> pour voir les autres.';
    } else {
      el.style.display = 'none';
    }
  }

  function loadReports() {
    const rows = reportRows();
    const l = $('reportsListContainer');
    if (!rows.length) {
      /* Un rapport ancien n'apparaît pas parce que la période choisie est
         « Aujourd'hui » : sans le dire, on croit que le rapport est perdu.
         On annonce donc combien de rapports existent hors de cette période,
         avec un bouton pour les montrer. */
      const total = totalReportsVisibles();
      l.innerHTML = total > 0
        ? '<p class="empty">Aucun rapport sur cette période.<br>' +
          '<b>' + total + '</b> rapport' + (total > 1 ? 's' : '') + ' existe' + (total > 1 ? 'nt' : '') +
          ' à d\'autres dates. ' +
          '<button class="btn-ghost" id="btnVoirToutRapports" style="width:auto;display:inline-block;padding:4px 10px">Voir tout</button></p>'
        : '<p class="empty">Aucun rapport enregistré pour le moment.</p>';
      const b = $('btnVoirToutRapports');
      if (b) b.onclick = () => {
        repPeriod = 'all';
        document.querySelectorAll('#repPeriodSeg button').forEach(x => x.classList.toggle('on', x.dataset.p === 'all'));
        loadReports();
      };
      return;
    }
    l.innerHTML = rows.map(r => {
      const canPdf = can('generate_pdf') || can('view_all_reports');
      return '<div class="item" data-rid="' + r.id + '">' +
        '<div class="ico"><i class="fas fa-' + (r.type === 'unites' ? 'sim-card' : 'wallet') + '"></i></div>' +
        '<div class="grow" style="cursor:pointer" data-view="' + r.id + '">' +
        '<b>' + esc(ReportWizard.label(r.type)) + '</b>' +
        '<small>' + esc(HalidDB.shopLabel(r.shop)) + ' · ' + new Date(r.report_date + 'T00:00:00').toLocaleDateString('fr-FR') +
        ' · ' + esc(r.full_name || '—') + '<br>' + esc(ReportWizard.summary(r)) + '</small></div>' +
        '<div class="act-btns">' +
        '<button data-view="' + r.id + '" title="Voir le rapport"><i class="fas fa-eye"></i></button>' +
        (canPdf ? '<button class="pdf" data-pdf="' + r.id + '" title="Télécharger le PDF"><i class="fas fa-file-pdf"></i></button>' : '') +
        '</div></div>';
    }).join('');

    l.querySelectorAll('[data-view]').forEach(el => el.onclick = e => { e.stopPropagation(); ReportWizard.detail(el.dataset.view); });
    l.querySelectorAll('[data-pdf]').forEach(el => el.onclick = e => { e.stopPropagation(); downloadReportPdf(el.dataset.pdf); });
    bandeauRapports(totalReportsVisibles(), rows.length);
  }

  /* ---- PDF d'un seul rapport ---- */
  function downloadReportPdf(id) {
    ensurePdfLogo();
    const r = HalidDB.get('SELECT r.*, u.full_name FROM reports r LEFT JOIN users u ON u.id=r.user_id WHERE r.id = ?', [id]);
    if (!r) return toast('Rapport introuvable.', 'error');
    let d = {};
    try { d = JSON.parse(r.data_json); } catch (e) {}

    const amount = r.type === 'unites' ? (parseFloat(d.totalValue) || 0) : (parseFloat(d.totalFc) || 0);
    const cur = r.type === 'unites' ? 'USD' : 'FCFA';

    const doc = window.ShopPDF.period({
      shopId: r.shop,
      shopLabel: HalidDB.shopLabel(r.shop),
      kind: r.type === 'unites' ? 'unités' : 'Airtel Money',
      title: ReportWizard.label(r.type) + ' — ' + (d.date || r.report_date),
      dateFrom: r.report_date,
      dateTo: r.report_date,
      author: r.full_name || d.submittedBy || '—',
      totals: {
        entrees: { FCFA: r.type === 'airtel' ? amount : 0, USD: r.type === 'unites' ? amount : 0 },
        sorties: { FCFA: 0, USD: 0 },
        solde: { FCFA: r.type === 'airtel' ? amount : 0, USD: r.type === 'unites' ? amount : 0 }
      },
      movements: [],
      transfers: [],
      reports: [{
        type: r.type,
        type_label: ReportWizard.label(r.type),
        report_date: r.report_date,
        full_name: r.full_name,
        summary: ReportWizard.summary(r)
      }]
    });
    doc.save('rapport_' + r.type + '_' + r.shop + '_' + r.report_date + '.pdf');
    toast('PDF téléchargé.');
  }

  /* ============================================================
     FINANCE / CAISSE
     ============================================================ */
  function loadFinance() {
    /* L'administrateur voit la caisse des DEUX boutiques : un mouvement de
       Mutwanga doit apparaître chez lui, sinon il croit que rien n'arrive. */
    const choixFin = $('finShop') ? $('finShop').value : '';
    const shop = can('view_all_reports') ? (choixFin || '') : (choixFin || me.shop);
    /* BUG CORRIGÉ : la caisse s'ouvrait sur « les 30 derniers jours ».
       Passé un mois, elle affichait 0 et donnait l'impression d'avoir
       effacé les données. La caisse doit montrer TOUT depuis la création de
       l'entreprise ; les dates ne servent qu'à restreindre volontairement. */
    const from = $('finFrom').value || '0000-01-01';
    const to = $('finTo').value || '9999-12-31';
    /* On écrit en clair la période réellement affichée : sans cela, on ne
       sait pas si l'on regarde tout l'historique ou un mois précis. */
    const lblPeriode = $('finPeriode');
    if (lblPeriode) {
      const tout = from === '0000-01-01' && to === '9999-12-31';
      lblPeriode.textContent = tout
        ? 'Tout depuis le début'
        : 'Du ' + new Date(from + 'T00:00:00').toLocaleDateString('fr-FR') +
          ' au ' + new Date(to + 'T00:00:00').toLocaleDateString('fr-FR');
    }

    const sum = HalidDB.cashSummary(shop, from, to);
    $('finBalanceFc').textContent = fmt(sum.balance.FCFA, 'FCFA');
    $('finBalanceUsd').textContent = fmt(sum.balance.USD, 'USD');
    $('finInFc').textContent = 'Entrées ' + fmt(sum.in.FCFA);
    $('finOutFc').textContent = 'Sorties ' + fmt(sum.out.FCFA);
    $('kpiInFc').textContent = fmt(sum.in.FCFA);
    $('kpiOutFc').textContent = fmt(sum.out.FCFA);
    $('kpiInUsd').textContent = fmt(sum.in.USD);
    $('kpiOutUsd').textContent = fmt(sum.out.USD);

    // Mouvements
    const mv = sum.details.slice(0, 40);
    $('finMovements').innerHTML = mv.length ? mv.map(m => {
      const cat = (HalidDB.CASH_CATEGORIES[m.direction].find(c => c.id === m.category) || {}).label || m.category;
      return '<div class="mv ' + m.direction + '">' +
        '<div class="mv-ico"><i class="fas fa-arrow-' + (m.direction === 'in' ? 'down' : 'up') + '"></i></div>' +
        '<div class="mv-body"><b>' + esc(cat) + '</b>' +
        '<small>' + new Date(m.movement_date + 'T00:00:00').toLocaleDateString('fr-FR') +
        (m.reason ? ' · ' + esc(m.reason) : '') + (m.full_name ? ' · ' + esc(m.full_name) : '') + '</small></div>' +
        '<div class="mv-amt">' + (m.direction === 'in' ? '+' : '-') + ' ' + fmt(m.amount, m.currency) + '</div></div>';
    }).join('') : '<p class="empty">Aucun mouvement sur la période.</p>';

    // Transferts
    const transfers = HalidDB.all(
      'SELECT t.*, u.full_name FROM transfers t LEFT JOIN users u ON u.id=t.created_by WHERE t.transfer_date >= ? AND t.transfer_date <= ? AND t.to_shop = ? ORDER BY t.transfer_date DESC, t.id DESC',
      [from, to, shop]
    );
    $('transfersList').innerHTML = transfers.length ? transfers.map(t =>
      '<div class="item"><div class="ico"><i class="fas fa-truck-fast"></i></div>' +
      '<div class="grow"><b>' + t.quantity + ' × ' + esc(t.unit_type) + '</b>' +
      '<small>' + new Date(t.transfer_date + 'T00:00:00').toLocaleDateString('fr-FR') +
      ' · de ' + esc(HalidDB.shopLabel(t.from_shop)) + (t.reason ? ' · ' + esc(t.reason) : '') + '</small></div>' +
      '<div style="font-weight:800">' + fmt(t.quantity * (t.unit_value || 0), 'FCFA') + '</div></div>'
    ).join('') : '<p class="empty">Aucun transfert sur la période.</p>';

    // Répartition par catégorie
    const byCat = {};
    sum.details.forEach(m => {
      const key = m.direction + ':' + m.category;
      byCat[key] = byCat[key] || { direction: m.direction, category: m.category, total: 0 };
      byCat[key].total += m.amount;
    });
    const cats = Object.values(byCat).sort((a, b) => b.total - a.total);
    $('finCategories').innerHTML = cats.length ? cats.map(c => {
      const label = (HalidDB.CASH_CATEGORIES[c.direction].find(x => x.id === c.category) || {}).label || c.category;
      return '<div class="mv"><div class="mv-ico" style="background:' + (c.direction === 'in' ? '#dcfce7' : '#fee2e2') + ';color:' + (c.direction === 'in' ? '#15803d' : '#b91c1c') + '">' +
        '<i class="fas fa-arrow-' + (c.direction === 'in' ? 'down' : 'up') + '"></i></div>' +
        '<div class="mv-body"><b>' + esc(label) + '</b></div>' +
        '<div class="mv-amt">' + fmt(c.total) + '</div></div>';
    }).join('') : '<p class="empty">Aucune donnée.</p>';
  }

  function openCash() {
    /* La caisse est TOUJOURS celle de la boutique où l'on travaille. */
    $('cashShop').value = maBoutique();
    $('cashShop').disabled = !can('view_all_reports');
    $('cashAmount').value = '';
    $('cashReason').value = '';
    $('cashRef').value = '';
    $('cashDate').value = todayStr();
    $('cashCurrency').value = 'FCFA';
    $('cashBeneficiary').value = '';
    setCashDirection('out');
    M.cash.show();
  }

  let cashDirection = 'out';

  function setCashDirection(dir) {
    cashDirection = dir;
    document.querySelectorAll('#cashDirection button').forEach(b => b.classList.toggle('on', b.dataset.d === dir));
    $('cashCategory').innerHTML = HalidDB.CASH_CATEGORIES[dir]
      .map(c => '<option value="' + c.id + '">' + c.label + '</option>').join('');
    refreshBeneficiaryField();
  }

  /* Le champ « bénéficiaire » n'apparaît que pour les catégories qui
     versent de l'argent à quelqu'un (salaire, actionnaires, prime, avance). */
  function refreshBeneficiaryField() {
    const catId = $('cashCategory').value;
    const meta = (HalidDB.CASH_CATEGORIES[cashDirection] || []).find(c => c.id === catId) || {};
    const needed = !!meta.needsBeneficiary;
    $('beneficiaryBlock').classList.toggle('hidden', !needed);

    if (needed) {
      const isShareholder = meta.needsBeneficiary === 'shareholder';
      $('beneficiaryHint').textContent = isShareholder
        ? "Nom de l'actionnaire (patron) qui reçoit ce paiement."
        : 'Nom de la personne du personnel qui reçoit ce paiement.';

      // Suggestions : personnel de la boutique pour un salaire,
      // actionnaires déjà payés pour un dividende.
      let names = [];
      if (isShareholder) {
        names = HalidDB.all(
          "SELECT DISTINCT beneficiary_name FROM cash_movements WHERE category = 'actionnaires' AND beneficiary_name IS NOT NULL AND beneficiary_name != ''"
        ).map(r => r.beneficiary_name);
      } else {
        names = HalidDB.all(
          "SELECT full_name FROM users WHERE shop = ? AND status = 'active' ORDER BY full_name",
          [$('cashShop').value || me.shop]
        ).map(r => r.full_name);
      }
      $('beneficiaryList').innerHTML = names
        .map(n => '<option value="' + esc(n) + '"></option>').join('');
    } else {
      $('cashBeneficiary').value = '';
    }
  }

  async function saveCash() {
    const btn = $('saveCashBtn');
    const amount = $('cashAmount').value.trim();
    const reason = $('cashReason').value.trim();
    const beneficiary = $('cashBeneficiary').value.trim();
    if (!amount || !(parseFloat(amount.replace(',', '.')) > 0)) return toast('Montant invalide.', 'error');
    if (!reason) return toast('La justification est obligatoire.', 'error');

    const meta = (HalidDB.CASH_CATEGORIES[cashDirection] || []).find(c => c.id === $('cashCategory').value) || {};
    if (meta.needsBeneficiary && !beneficiary) {
      $('cashBeneficiary').focus();
      return toast('Indiquez à qui ce paiement est versé.', 'error');
    }
    btn.disabled = true;
    try {
      await HalidDB.addCashMovement({
        shop: $('cashShop').value,
        direction: cashDirection,
        category: $('cashCategory').value,
        amount,
        currency: $('cashCurrency').value,
        reason,
        reference: $('cashRef').value.trim(),
        movement_date: $('cashDate').value,
        beneficiary_name: beneficiary,
        created_by: me.id
      });
      M.cash.hide();
      toast('Mouvement enregistré et administrateurs notifiés.');
      refreshNotifCount(); buildNav();
      if ($('section-finance').classList.contains('active')) loadFinance();
    } catch (err) {
      console.error(err);
      toast('Erreur : ' + (err.message || err), 'error');
    } finally { btn.disabled = false; }
  }

  function openTransfer() {
    /* Le transfert part TOUJOURS de la boutique où l'on se trouve : c'est
       la seule logique que le terrain comprend. Un travailleur de Mutwanga
       qui voit « depuis Bulongo » par défaut risque d'inverser le
       mouvement. */
    const ici = me.shop || 'bulongo';
    const autre = HalidDB.SHOPS.map(s => s.id).find(id => id !== ici) || 'mutwanga';
    /* BUG CORRIGÉ : chaque liste ne contenait qu'UNE seule boutique dans le
       HTML (« De » = Bulongo seulement, « Vers » = Mutwanga seulement).
       Affecter une valeur absente de la liste laissait la liste VIDE, donc
       le transfert partait avec une boutique vide. On remplit les deux
       listes avec les deux boutiques. */
    const opts = HalidDB.SHOPS.map(x => '<option value="' + x.id + '">' + x.label + '</option>').join('');
    $('trFrom').innerHTML = opts;
    $('trTo').innerHTML = opts;
    $('trFrom').value = ici;
    $('trTo').value = autre;
    $('trFrom').disabled = false;
    $('trTo').disabled = false;
    $('trQty').value = '';
    $('trUnitValue').value = '';
    $('trReason').value = '';
    $('trDate').value = todayStr();
    M.transfer.show();
  }

  async function saveTransfer() {
    const btn = $('saveTransferBtn');
    const qty = parseInt($('trQty').value, 10);
    if (!(qty > 0)) return toast('Quantité invalide.', 'error');
    if ($('trFrom').value === $('trTo').value) return toast('Choisissez deux boutiques différentes.', 'error');
    btn.disabled = true;
    try {
      await HalidDB.createTransfer({
        from_shop: $('trFrom').value,
        to_shop: $('trTo').value,
        unit_type: $('trUnitType').value,
        quantity: qty,
        unit_value: $('trUnitValue').value,
        transfer_date: $('trDate').value,
        reason: $('trReason').value.trim(),
        created_by: me.id
      });
      M.transfer.hide();
      toast('Transfert enregistré et administrateurs notifiés.');
      refreshNotifCount(); buildNav();
      if ($('section-finance').classList.contains('active')) loadFinance();
    } catch (err) {
      console.error(err);
      toast('Erreur : ' + (err.message || err), 'error');
    } finally { btn.disabled = false; }
  }

  /* ============================================================
     MANQUANTS & PERTES
     ============================================================ */
  function loadShortages() {
    /* RÈGLE MÉTIER : l'administrateur voit les manquants des DEUX boutiques.
       Avant, l'écran se limitait à « sa » boutique : un manquant déclaré à
       Mutwanga restait invisible pour l'admin suprême de Bulongo — alors
       qu'il venait d'arriver par la synchronisation. Rien ne manquait dans
       les données : c'est l'affichage qui filtrait. */
    const choix = $('shShop') ? $('shShop').value : '';
    const toutVoir = can('view_all_reports');
    const shop = toutVoir ? (choix || '') : (choix || me.shop);

    /* Les manquants s'affichent sur TOUT l'historique par défaut : un
       manquant ne disparaît pas parce que le mois est passé. Les dates
       restent disponibles pour restreindre la vue. */
    const from = $('shFrom').value || '0000-01-01';
    const to = $('shTo').value || '9999-12-31';

    const sum = HalidDB.shortagesSummary(shop, from, to);

    /* Total du MOIS EN COURS, affiché à part (demande du propriétaire). */
    try {
      const m = HalidDB.bornesMois();
      const moisSum = HalidDB.shortagesSummary(shop, m.from, m.to);
      const el = $('shMoisResume');
      if (el) {
        el.style.display = '';
        el.innerHTML = '<i class="fas fa-calendar-days me-1"></i><b>Manquants de ' + m.label + '</b> : ' +
          moisSum.count + ' déclaration' + (moisSum.count > 1 ? 's' : '') +
          (moisSum.units ? ' · ' + fmt(moisSum.units) + ' unité(s)' : '') +
          (moisSum.fcfa ? ' · ' + fmt(moisSum.fcfa) + ' FCFA' : '') +
          (moisSum.usd ? ' · ' + fmt(moisSum.usd) + ' USD' : '');
      }
    } catch (e) { /* indicateur facultatif */ }
    $('shKpiUnits').textContent = sum.units;
    $('shKpiFc').textContent = fmt(sum.fcfa);
    $('shKpiUsd').textContent = fmt(sum.usd);
    $('shKpiCount').textContent = sum.count;

    const KIND_ICON = { unites: 'sim-card', argent: 'money-bill', airtel: 'wallet' };
    $('shortagesList').innerHTML = sum.rows.length ? sum.rows.map(r => {
      const cause = (HalidDB.SHORTAGE_CAUSES.find(c => c.id === r.category) || {}).label || r.category;
      const detail = r.kind === 'unites'
        ? r.quantity + ' unité(s)'
        : fmt(r.amount, r.currency);
      const kindLabel = (HalidDB.SHORTAGE_KINDS.find(k => k.id === r.kind) || {}).label || r.kind;
      return '<div class="item">' +
        '<div class="ico" style="background:#fee2e2;color:#b91c1c"><i class="fas fa-' + (KIND_ICON[r.kind] || 'triangle-exclamation') + '"></i></div>' +
        '<div class="grow"><b>' + esc(kindLabel) + ' — ' + esc(detail) + '</b>' +
        '<small>' + new Date(r.shortage_date + 'T00:00:00').toLocaleDateString('fr-FR') +
        ' · ' + esc(cause) + (r.responsible ? ' · ' + esc(r.responsible) : '') +
        '<br><i class="fas fa-comment-dots me-1"></i>' + esc(r.justification) + '</small></div></div>';
    }).join('') : '<p class="empty">Aucun manquant déclaré sur cette période. 👍</p>';
  }

  function openShortage() {
    $('shKindShop').value = maBoutique();
    $('shKindShop').disabled = !can('view_all_reports');
    $('shKind').value = 'unites';
    $('shQty').value = '';
    $('shAmount').value = '';
    $('shCurrency').value = 'FCFA';
    $('shCause').value = 'inconnu';
    $('shResponsible').value = '';
    $('shDate').value = todayStr();
    $('shJustification').value = '';
    refreshShortageFields();
    M.shortage.show();
  }

  /* Bascule quantité / montant selon le type de manquant. */
  function refreshShortageFields() {
    const isUnits = $('shKind').value === 'unites';
    $('shQtyBlock').classList.toggle('hidden', !isUnits);
    $('shAmountBlock').classList.toggle('hidden', isUnits);
  }

  async function saveShortage() {
    const btn = $('saveShortageBtn');
    const justification = $('shJustification').value.trim();
    const isUnits = $('shKind').value === 'unites';

    if (!justification) {
      $('shJustification').focus();
      return toast('La justification est obligatoire.', 'error');
    }
    if (isUnits && !(parseInt($('shQty').value, 10) > 0)) return toast('Indiquez la quantité manquante.', 'error');
    if (!isUnits && !(parseFloat(String($('shAmount').value).replace(',', '.') || 0) > 0)) return toast('Indiquez le montant manquant.', 'error');

    btn.disabled = true;
    try {
      await HalidDB.addShortage({
        shop: $('shKindShop').value,
        shortage_date: $('shDate').value,
        kind: $('shKind').value,
        quantity: isUnits ? $('shQty').value : 0,
        amount: isUnits ? 0 : $('shAmount').value,
        currency: $('shCurrency').value,
        justification: justification,
        responsible: $('shResponsible').value.trim(),
        category: $('shCause').value,
        created_by: me.id
      });
      M.shortage.hide();
      toast('Manquant déclaré et administrateurs notifiés.');
      refreshNotifCount(); buildNav();
      if ($('section-shortages').classList.contains('active')) loadShortages();
      if ($('section-finance').classList.contains('active')) loadFinance();
    } catch (err) {
      console.error(err);
      toast('Erreur : ' + (err.message || err), 'error');
    } finally { btn.disabled = false; }
  }

  /* ============================================================
     PDF — RAPPORTS PÉRIODIQUES
     ============================================================ */
  /* Le logo du propriétaire est lu une seule fois depuis image/
     puis réutilisé dans l'entête de tous les PDF. */
  let logoTried = false;
  function ensurePdfLogo() {
    if (logoTried || !window.ShopPDF || !window.ShopPDF.setLogo) return;
    logoTried = true;
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        window.ShopPDF.setLogo({
          dataUrl: c.toDataURL('image/png'),
          width: img.naturalWidth,
          height: img.naturalHeight
        });
      } catch (e) { console.warn('Logo PDF indisponible :', e); }
    };
    img.onerror = () => console.warn('Logo PDF introuvable : image/logo-pdf.png');
    img.src = 'image/logo-pdf.png';
  }

  function openPdfModal() {
    $('pdfShop').value = $('finShop').value || me.shop;
    $('pdfFrom').value = addDays(todayStr(), -7);
    $('pdfTo').value = todayStr();
    M.pdf.show();
  }

  function setPdfKind(kind) {
    document.querySelectorAll('#pdfKind button').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
    $('pdfRange').style.display = kind === 'daily' ? 'none' : 'flex';
    if (kind === 'daily') { $('pdfFrom').value = todayStr(); $('pdfTo').value = todayStr(); }
    if (kind === 'week') { $('pdfFrom').value = weekStart(todayStr()); $('pdfTo').value = todayStr(); }
  }

  function generatePdf() {
    ensurePdfLogo();
    const kind = (document.querySelector('#pdfKind button.on') || {}).dataset ? document.querySelector('#pdfKind button.on').dataset.k : 'week';
    const shop = $('pdfShop').value;
    let from = $('pdfFrom').value || addDays(todayStr(), -7);
    let to = $('pdfTo').value || todayStr();
    if (kind === 'daily') { from = to; }
    if (from > to) { const t = from; from = to; to = t; }

    const sum = HalidDB.cashSummary(shop, from, to);
    const transfers = HalidDB.all(
      'SELECT * FROM transfers WHERE transfer_date >= ? AND transfer_date <= ? AND to_shop = ? ORDER BY transfer_date',
      [from, to, shop]
    );
    const reports = HalidDB.all(
      'SELECT r.*, u.full_name FROM reports r LEFT JOIN users u ON u.id=r.user_id WHERE r.report_date >= ? AND r.report_date <= ? AND r.shop = ? ORDER BY r.report_date',
      [from, to, shop]
    ).map(r => ({
      type: r.type,
      type_label: ReportWizard.label(r.type),
      report_date: r.report_date,
      full_name: r.full_name,
      summary: ReportWizard.summary(r)
    }));

    // Manquants et paiements nominatifs de la période -> imprimés dans le PDF
    const shortages = HalidDB.shortagesSummary(shop, from, to).rows;
    const payments = HalidDB.paymentsByBeneficiary(shop, from, to);

    const kindLabel = kind === 'daily' ? 'journalier' : kind === 'week' ? 'hebdomadaire' : 'périodique';
    const doc = window.ShopPDF.period({
      shopId: shop,
      shopLabel: HalidDB.shopLabel(shop),
      kind: kindLabel,
      title: 'Rapport ' + kindLabel + ' de gestion',
      dateFrom: from,
      dateTo: to,
      author: me.full_name,
      totals: { entrees: sum.in, sorties: sum.out, solde: sum.balance },
      movements: sum.details,
      payments,
      shortages,
      transfers,
      reports
    });
    doc.save('rapport_' + kindLabel + '_' + shop + '_' + from + '_' + to + '.pdf');
    M.pdf.hide();
    toast('PDF généré.');
  }

  /* ============================================================
     COMPTES
     ============================================================ */
  let userShopFilter = '';

  function loadUsers() {
    if (!can('manage_users')) return;
    /* Les comptes supprimés ne figurent plus dans la liste, sur aucun
       appareil. Leur ligne reste en base uniquement pour que l'historique
       (rapports, caisses) garde le nom de son auteur. */
    let sql = "SELECT * FROM users WHERE deleted_at IS NULL " +
      "ORDER BY CASE role WHEN 'admin_supreme' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, full_name";
    const p = [];
    if (userShopFilter) {
      sql = "SELECT * FROM users WHERE shop = ? AND deleted_at IS NULL ORDER BY full_name";
      p.push(userShopFilter);
    }
    const rows = HalidDB.all(sql, p);
    $('usersListContainer').innerHTML = rows.length ? rows.map(u => {
      const editable = u.role !== 'admin_supreme' && u.id !== me.id && (isSupreme() || u.role === 'worker');
      return '<div class="item">' + avatarHTML(u, 46) +
        '<div class="grow"><b>' + esc(u.full_name) + seal(u.role) + '</b>' +
        '<small>@' + esc(u.username) + ' · ' + roleLabel(u.role) + ' · ' + esc(HalidDB.shopLabel(u.shop)) + '</small></div>' +
        '<span class="chip ' + (u.status === 'blocked' ? 'off' : 'on') + '">' + (u.status === 'blocked' ? 'Bloqué' : 'Actif') + '</span>' +
        (editable ? '<button class="btn-red" data-edit="' + u.id + '">Gérer</button>' : '') + '</div>';
    }).join('') : '<p class="empty">Aucun compte dans cette boutique.</p>';

    $('usersListContainer').querySelectorAll('[data-edit]').forEach(b =>
      b.onclick = () => openUser(HalidDB.get('SELECT * FROM users WHERE id = ?', [b.dataset.edit])));
  }

  function openUser(u) {
    let p = DEFAULT_PERMS, edit = !!u;
    if (edit) {
      try { p = JSON.parse(u.permissions || '[]'); } catch (e) { p = []; }
      if (p.includes('all')) p = PERMS.map(x => x[0]);
    }
    $('userModalTitle').textContent = edit ? 'Modifier le compte' : 'Créer un compte';
    $('editUserId').value = edit ? u.id : '';
    $('newFullName').value = edit ? u.full_name : '';
    $('newUsername').value = edit ? u.username : '';
    $('newPassword').value = '';
    $('newShop').value = edit ? u.shop : me.shop;
    /* L'option « Super administrateur » n'apparaît que pour le super
       administrateur lui-même : un simple administrateur ne peut pas créer
       quelqu'un qui aurait plus de droits que lui. */
    try {
      const opt = document.getElementById('optSupreme');
      if (opt) opt.style.display = isSupreme() ? 'block' : 'none';
    } catch (e) { /* sans conséquence */ }
    if ($('newRole')) $('newRole').value = edit ? u.role : 'worker';
    $('newShop').disabled = false;
    $('newRole').disabled = !isSupreme();
    /* Le formulaire doit refléter le rôle DÉJÀ choisi (permissions visibles
       pour un administrateur, masquées pour le super administrateur). */
    syncShopField();
    $('pwLabel').textContent = edit ? 'Nouveau mot de passe (optionnel)' : 'Mot de passe temporaire';
    $('pwHint').textContent = edit ? 'Laissez vide pour ne pas le changer.' : "L'utilisateur devra le changer à sa première connexion.";
    PERMS.forEach(x => $('p_' + x[0]).checked = p.includes(x[0]));
    const b = $('toggleBlock');
    b.style.display = edit ? 'block' : 'none';
    if (edit) {
      b.dataset.id = u.id; b.dataset.st = u.status;
      b.innerHTML = u.status === 'blocked'
        ? '<i class="fas fa-lock-open me-1"></i>Débloquer ce compte'
        : '<i class="fas fa-ban me-1"></i>Bloquer ce compte';
    }

    /* Suppression définitive : réservée à l'administrateur suprême, et
       jamais sur son propre compte ni sur lui-même. */
    const del = $('deleteUser'), opts = $('deleteOpts'), hint = $('deleteHint');
    const peutSupprimer = edit && isSupreme() && u.role !== 'admin_supreme' && u.id !== me.id;
    del.style.display = peutSupprimer ? 'block' : 'none';
    opts.style.display = peutSupprimer ? 'block' : 'none';
    hint.style.display = peutSupprimer ? 'block' : 'none';
    if (peutSupprimer) {
      del.dataset.id = u.id;
      del.dataset.nom = u.full_name || u.username;
      $('deleteHistory').checked = false;
    }

    M.user.show();
  }

  /* Un administrateur gère LES DEUX boutiques : le choix de boutique ne le
     concerne pas. Seuls les travailleurs sont rattachés à une boutique. */
  /* ------------------------------------------------------------------
     LE FORMULAIRE S'ADAPTE AU RÔLE — LISIBLEMENT

     Défaut corrigé : pour un administrateur, les permissions étaient
     simplement rendues grises, sans explication. L'écran paraissait
     « cassé ». On cache franchement la liste et on affiche une phrase qui
     dit pourquoi : un administrateur a tout, il n'y a rien à cocher.
     ------------------------------------------------------------------ */
  function syncShopField() {
    const role = $('newRole') ? $('newRole').value : 'worker';
    const isAdmin = role === 'admin' || role === 'admin_supreme';

    /* La boutique ne concerne que les travailleurs. */
    if ($('shopField')) $('shopField').style.display = isAdmin ? 'none' : 'block';
    if ($('adminShopInfo')) $('adminShopInfo').style.display = isAdmin ? 'block' : 'none';

    /* ------------------------------------------------------------------
       ON COCHE CE QU'UN ADMINISTRATEUR A LE DROIT DE FAIRE.

       Avant : la liste des permissions disparaissait dès qu'on choisissait
       « Administrateur » — un administrateur recevait forcément TOUT, comme
       le super administrateur. Impossible de donner à un administrateur
       seulement une partie du travail, alors que c'est précisément ce qui
       était demandé. Désormais la liste reste affichée, et l'on coche.
       Seul le compte SUPER ADMINISTRATEUR a tout, sans rien cocher.
       ------------------------------------------------------------------ */
    const supreme = role === 'admin_supreme';
    const permBox = $('permBox');
    const permInfo = $('permAdminInfo');
    const permLabel = $('permLabel');
    if (permListEl()) permListEl().style.display = supreme ? 'none' : 'block';
    if (permLabel) permLabel.style.display = supreme ? 'none' : 'block';
    if (permInfo) permInfo.style.display = supreme ? 'block' : 'none';
    if (permBox) permBox.style.opacity = '1';

    /* Le nom du rôle, en clair, pour éviter toute ambiguïté. */
    const aide = $('roleHelp');
    if (aide) {
      aide.textContent = supreme
        ? 'Super administrateur : tous les droits, sans exception.'
        : isAdmin
          ? "Administrateur : voit les deux boutiques. Cochez ci-dessous ce qu'il a le droit de faire."
          : 'Travailleur : rattaché à une seule boutique, avec les permissions cochées ci-dessous.';
    }
  }

  /** La liste des permissions (son conteneur peut avoir été re-rendu). */
  function permListEl() { return $('permList'); }

  async function saveUser() {
    const btn = $('saveUserBtn');
    try {
      const id = $('editUserId').value;
      const name = $('newFullName').value.trim();
      const user = $('newUsername').value.trim();
      const pw = $('newPassword').value;
      const shop = $('newShop').value;
      if (!name || !user) return toast('Nom et identifiant requis.', 'error');
      if (/\s/.test(user)) return toast("L'identifiant ne doit pas contenir d'espaces.", 'error');
      const roleSel = isSupreme() ? $('newRole').value : 'worker';
      const roleIsAdmin = roleSel === 'admin' || roleSel === 'admin_supreme';
      if (!roleIsAdmin && !shop) return toast('Choisissez la boutique du compte.', 'error');
      if (pw && pw.length < 6) return toast('Mot de passe : 6 caractères minimum.', 'error');
      const dup = HalidDB.get('SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?', [user, id || 0]);
      if (dup) return toast('Cet identifiant existe déjà.', 'error');

      const permStr = JSON.stringify(PERMS.map(x => x[0]).filter(k => $('p_' + k).checked));
      const role = isSupreme() ? $('newRole').value : 'worker';

      /* Un administrateur gère les deux boutiques : on ne lui rattache pas
         une boutique en particulier (sa boutique reste sa base de travail
         pour la saisie, mais ses droits couvrent tout). */
      const isAdminRole = role === 'admin' || role === 'admin_supreme';
      const effectiveShop = isAdminRole ? (shop || 'bulongo') : shop;
      /* Seul le SUPER ADMINISTRATEUR a « tout », d'office.
         Un administrateur reçoit exactement ce qui est coché — c'est lui
         qui peut tout faire uniquement si l'on coche tout. */
      const roleFinal = isSupreme() ? $('newRole').value : 'worker';
      const effectivePerms = roleFinal === 'admin_supreme'
        ? JSON.stringify(['all'])
        : (permStr === '[]' ? JSON.stringify(DEFAULT_PERMS) : permStr);
      btn.disabled = true;

      if (id) {
        await HalidDB.runAndSave(
          "UPDATE users SET full_name=?, username=?, permissions=?, role=?, shop=?, updated_at=? WHERE id=? AND role != 'admin_supreme'",
          [name, user, effectivePerms, role, effectiveShop, new Date().toISOString(), id]);
        if (pw) await HalidDB.runAndSave('UPDATE users SET password_hash=?, must_change_password=1, updated_at=? WHERE id=?', [await HalidDB.hashPassword(pw), new Date().toISOString(), id]);
        if (+id === me.id) { me.full_name = name; me.shop = shop; paintMe(); }
        toast('Compte mis à jour !');
      } else {
        if (!pw) return toast('Mot de passe requis pour la création.', 'error');
        await HalidDB.runAndSave(
          "INSERT INTO users (username,full_name,password_hash,role,shop,status,must_change_password,permissions,created_by,updated_at) VALUES (?,?,?,?,?,'active',1,?,?,?)",
          [user, name, await HalidDB.hashPassword(pw), role, effectiveShop, effectivePerms, me.id, new Date().toISOString()]);
        toast('Compte créé : ' + user + (roleIsAdmin ? ' — administrateur (les 2 boutiques)' : ' (' + HalidDB.shopLabel(effectiveShop) + ')'));
      }
      /* La création d'un compte doit être annoncée sur tous les appareils :
         sans cela, personne ne sait qu'un nouveau collègue existe. */
      try {
        await HalidDB.notify({
          title: 'Compte ' + (edit ? 'modifié' : 'créé'),
          content: (name || user) + ' (' + user + ') — ' +
            (roleFinal === 'admin_supreme' ? 'super administrateur (tous les droits)'
              : roleIsAdmin ? 'administrateur · ' + JSON.parse(effectivePerms).length + ' permission(s)'
              : 'travailleur · ' + HalidDB.shopLabel(effectiveShop)),
          type: 'info',
          shop: effectiveShop,
          link: 'users',
          created_by: me.id
        });
      } catch (e) { console.warn('Notification non envoyée :', e); }
      M.user.hide();
      loadUsers();

      /* Publication immédiate : le nouveau compte (ou la modification) doit
         être visible sur les autres appareils sans attendre. */
      if (window.HalidCloud && HalidCloud.isConfigured()) {
        HalidCloud.syncNow({ force: true, silent: true }).catch(() => {});
      }
    } catch (err) {
      console.error(err);
      toast('Erreur : ' + (err.message || err), 'error');
    } finally { btn.disabled = false; }
  }

  /* ============================================================
     PHOTO / MOT DE PASSE / NOM
     ============================================================ */
  function toAvatar(file) {
    return new Promise((ok, ko) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const S = 320, c = document.createElement('canvas');
        c.width = c.height = S;
        const m = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Image illisible')); };
      img.src = url;
    });
  }

  async function onAvatar(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) return toast('Choisissez une image.', 'error');
    $('avBtn').classList.add('busy');
    try {
      me.avatar = await toAvatar(f);
      paintMe();
      await HalidDB.runAndSave('UPDATE users SET avatar = ? WHERE id = ?', [me.avatar, me.id]);
      toast('Photo de profil mise à jour !');
      if (window.HalidCloud && HalidCloud.isConfigured()) {
        HalidCloud.syncNow({ force: true, silent: true }).catch(() => {});
      }
    } catch (err) {
      console.error(err);
      toast('Photo non enregistrée : ' + err.message, 'error');
    }
    $('avBtn').classList.remove('busy');
  }

  async function savePwd() {
    const o = $('pwOld').value, n = $('pwNew').value, n2 = $('pwNew2').value;
    if (!o || !n || !n2) return toast('Remplissez les trois champs.', 'error');
    const check = await HalidDB.verifyPassword(o, me.password_hash);
    if (!check.ok) return toast('Mot de passe actuel incorrect.', 'error');
    if (n.length < 6) return toast('Min. 6 caractères.', 'error');
    if (n !== n2) return toast('Les mots de passe ne correspondent pas.', 'error');
    if (n === o) return toast("Choisissez un mot de passe différent de l'ancien.", 'error');
    await HalidDB.authChangePassword(me.id, n);
    me.password_hash = await HalidDB.hashPassword(n);
    M.pwd.hide();
    toast('Mot de passe modifié !');
  }

  /* ============================================================
     ÉVÉNEMENTS
     ============================================================ */
  /* ============================================================
     SYNCHRONISATION AUTOMATIQUE (cloud.js)
     ============================================================ */

  function timeAgo(iso) {
    if (!iso) return 'jamais';
    const diff = Date.now() - new Date(iso).getTime();
    if (isNaN(diff)) return 'jamais';
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'à l’instant';
    if (min < 60) return 'il y a ' + min + ' min';
    const h = Math.floor(min / 60);
    if (h < 24) return 'il y a ' + h + ' h';
    const d = Math.floor(h / 24);
    return 'il y a ' + d + ' jour' + (d > 1 ? 's' : '');
  }

  /* ------------------------------------------------------------------
     MISE À JOUR DE LA CLOCHE APRÈS UNE SYNCHRONISATION.

     Le compteur rouge n'était recalculé qu'après une action faite SUR CET
     APPAREIL. Quand un rapport arrivait d'un autre téléphone, la page se
     rafraîchissait mais le chiffre restait absent — on ne voyait pas qu'il
     y avait du nouveau. Ce rafraîchissement est appelé à CHAQUE cycle de
     synchronisation, qu'il y ait eu fusion ou non.
     ------------------------------------------------------------------ */
  function rafraichirCloche() {
    if (!me) return;
    const avant = unreadCount;
    refreshNotifCount();
    if (unreadCount !== avant) {
      buildNav();                              /* la cloche + le chiffre */
      if (document.querySelector('.page.active') &&
          document.querySelector('.page.active').id === 'section-notifications') {
        loadNotifications();
      }
    }
  }

  /* ==================================================================
     SURVEILLANT DE LA BASE — L'ÉCRAN SUIT TOUJOURS LES DONNÉES.

     Pourquoi ce filet de sécurité ? Les données arrivent par la
     synchronisation (toutes les 500 ms), mais l'écran, lui, ne se
     redessine que si on le lui demande. Si le moindre signal se perdait,
     on lisait « ça ne s'affiche pas sur l'autre appareil » alors que la
     base était à jour.

     Ici, on regarde régulièrement l'empreinte des données affichées
     (nom du profil, nombre de comptes, montants, rapports). Dès qu'elle
     change, on redessine l'écran concerné. C'est indépendant de la
     synchronisation : même une mise à jour venue d'ailleurs finit
     toujours par s'afficher.
     ================================================================== */
  let empreinteVue = '';
  /* Exposés pour la vérification automatique et pour le diagnostic :
     `HalidApp.empreinte()` dit ce qui est affiché, `HalidApp.surveiller()`
     force un contrôle immédiat. */
  window.HalidApp = window.HalidApp || {};
  window.HalidApp.empreinte = function () { return empreinteAffichage(); };
  window.HalidApp.surveiller = function () { return surveillerBase(); };
  function empreinteAffichage() {
    try {
      const u = HalidDB.get('SELECT full_name, avatar, role, shop FROM users WHERE id = ?', [me.id]) || {};
      const n = HalidDB.get('SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL') || {};
      /* TOUS LES COMPTES ENTRENT DANS L'EMPREINTE.
         Avant, seule ma propre ligne comptait : renommer un collègue, changer
         ses droits ou le bloquer ne modifiait pas l'empreinte, donc l'écran
         « Comptes » gardait l'ancienne valeur. C'est exactement le « je
         change un profil, ça ne s'affiche pas sur l'autre appareil ». */
      const comptes = (HalidDB.all(
        'SELECT id, username, full_name, role, status, permissions FROM users ORDER BY id') || [])
        .map(x => [x.id, x.username, x.full_name, x.role, x.status, x.permissions].join('~')).join('§');
      const r = HalidDB.get('SELECT COUNT(*) AS n, MAX(updated_at) AS m FROM reports') || {};
      const c = HalidDB.get('SELECT COUNT(*) AS n, MAX(updated_at) AS m FROM cash_movements') || {};
      const t = HalidDB.get('SELECT COUNT(*) AS n, MAX(updated_at) AS m FROM transfers') || {};
      const sh = HalidDB.get('SELECT COUNT(*) AS n, MAX(updated_at) AS m FROM shortages') || {};
      const no = HalidDB.get('SELECT COUNT(*) AS n FROM notifications') || {};
      return [u.full_name, u.avatar ? 'av' : '', u.role, u.shop, n.n, comptes,
        r.n, r.m, c.n, c.m, t.n, t.m, sh.n, sh.m, no.n].join('|');
    } catch (e) { return ''; }
  }
  /* Un écran de liste doit contenir quelque chose dès lors que la base a
     des lignes. Il arrive qu'un rendu tombe au mauvais moment et laisse la
     liste VIDE alors que les données existent : on le détecte et on
     redessine. Sans ce contrôle, l'écran restait vide pour toujours. */
  function ecranVideAlorsQuIlYaDesDonnees(id) {
    try {
      /* Pour chaque écran : le conteneur à surveiller et la table qui doit
         l'alimenter. Les écrans sans liste simple (caisse, manquants) sont
         vérifiés autrement : on regarde leur total. */
      const conteneurs = {
        users: ['usersListContainer', 'users'],
        reports: ['reportsListContainer', 'reports'],
        notifications: ['notifList', 'notifications']
      };
      const c = conteneurs[id];
      if (!c) return false;
      const el = $(c[0]);
      if (!el) return false;
      const videATableau = el.children.length === 0;
      if (!videATableau) return false;
      const n = HalidDB.get('SELECT COUNT(*) AS n FROM ' + c[1]);
      return !!(n && n.n > 0);
    } catch (e) { return false; }
  }

  function surveillerBase() {
    try {
      const e = empreinteAffichage();
      const page0 = document.querySelector('.page.active');
      const id0 = page0 ? page0.id.replace('section-', '') : '';
      const vide = id0 ? ecranVideAlorsQuIlYaDesDonnees(id0) : false;

      if (!empreinteVue) { empreinteVue = e; }
      /* Rien n'a changé ET l'écran n'est pas vide : on ne touche à rien. */
      if (e === empreinteVue && !vide) return;
      empreinteVue = e;

      /* Le nom / la photo / le rôle affichés viennent de la base. */
      try {
        const maj = HalidDB.get('SELECT * FROM users WHERE id = ?', [me.id]);
        if (maj) { me = Object.assign({}, me, maj); paintMe(); }
      } catch (e2) { /* sans conséquence */ }

      /* On redessine l'écran visible, sans changer de page ni voler le
         focus : l'utilisateur peut continuer à taper. */
      const page = document.querySelector('.page.active');
      const id = page ? page.id.replace('section-', '') : '';
      const actif = document.activeElement;
      const enTrainDeSaisir = actif && /^(INPUT|SELECT|TEXTAREA)$/.test(actif.tagName);
      if (!enTrainDeSaisir) {
        if (id === 'users') loadUsers();
        else if (id === 'reports') loadReports();
        else if (id === 'finance') loadFinance();
        else if (id === 'shortages') loadShortages();
        else if (id === 'dashboard') loadDash();
        else if (id === 'notifications') loadNotifications();
      }
      try { rafraichirCloche(); } catch (e3) { /* sans conséquence */ }
    } catch (err) { /* le surveillant ne doit jamais gêner l'application */ }
  }

  function refreshSyncCard() {
    try { rafraichirCloche(); } catch (e) { /* sans conséquence */ }
    if (!window.HalidCloud || !$('scDot')) return;
    const st = HalidCloud.status();
    const dot = $('scDot'), title = $('scTitle'), sub = $('scSub');
    const last = st.last;

    if ($('scLast')) $('scLast').textContent = timeAgo(st.lastAt);

    if (last && last.error) {
      dot.className = 'sc-dot err';
      title.textContent = 'Synchronisation en attente';
      sub.textContent = last.error;
    } else if (!st.online) {
      dot.className = 'sc-dot';
      title.textContent = 'Hors ligne';
      sub.textContent = 'Les données partiront au retour du réseau';
    } else {
      dot.className = 'sc-dot on';
      title.textContent = 'Synchronisation active';
      sub.textContent = last
        ? (last.received > 0 ? last.received + ' élément(s) reçu(s)' : 'Tout est à jour')
        : 'En attente';
    }
  }

  /* cloud.js prévient ici quand une synchronisation se termine. */
  window.HalidCloud_onSync = function (result) {
    refreshSyncCard();
    if (!result) return;

    /* ------------------------------------------------------------------
       ON RAFRAÎCHIT AUSSI APRÈS UNE SIMPLE MODIFICATION.

       Avant : la condition était `received > 0`, et seules les lignes
       AJOUTÉES étaient comptées. Modifier un compte (nom, rôle,
       permissions, mot de passe) ou renommer un profil n'ajoute aucune
       ligne : l'écran gardait donc les anciennes valeurs alors que la
       base était à jour. C'est exactement le « ça ne s'affiche pas sur
       l'autre appareil » signalé.
       ------------------------------------------------------------------ */
    const nouveau = (result.received || 0) + (result.updated || 0);
    if (nouveau > 0) {
      // Une autre machine a déposé des données : on rafraîchit l'affichage.
      const page = document.querySelector('.page.active');
      const id = page ? page.id.replace('section-', '') : '';
      if (['dashboard', 'reports', 'finance', 'shortages', 'notifications', 'users'].includes(id)) {
        show(id);
      }
      /* Le nom affiché en haut (et dans le menu) vient de la base : on le
         relit, sinon un profil renommé ailleurs garde son ancien nom ici. */
      try {
        const maj = HalidDB.get('SELECT * FROM users WHERE id = ?', [me.id]);
        if (maj) {
          const change = maj.full_name !== me.full_name || maj.avatar !== me.avatar;
          me = Object.assign({}, me, maj);
          if (change) { paintMe(); loadUsers(); }
        }
      } catch (e) { /* sans conséquence */ }
      /* Pas de message pour les cycles de fond : comme WhatsApp, la
         synchronisation automatique ne dérange pas. On ne prévient que
         lors d'une synchronisation demandée (ouverture, retour sur l'app). */
      if (typeof nouveau === 'number' && !result.silent) {
        toast(nouveau + ' mise(s) à jour synchronisée(s).');
      }
    }
  };


  /* Diagnostic lisible : montre l'adresse utilisée, la réponse du serveur
     et l'erreur exacte. Indispensable quand la synchronisation échoue
     silencieusement. */
  function bind() {
    document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
    $('goProfile').onclick = () => show('profile');
    $('notifBtn').onclick = () => show('notifications');
    $('qaReport').onclick = () => action('report');
    $('logoutBtn').onclick = $('rowLogout').onclick = async () => {
      const ok = await UI.confirm({
        titre: 'Se déconnecter ?',
        texte: 'Vos données restent enregistrées sur cet appareil. Vous pourrez vous reconnecter à tout moment.',
        icone: 'arrow-right-from-bracket', okText: 'Se déconnecter', annulerText: 'Rester connecté'
      });
      if (!ok) return;
      localStorage.removeItem('halidShopCurrentUser');
      location.href = 'index.html';
    };
    $('eyeBtn').onclick = revelerCaisse;
    /* Assistant : un seul point d'entrée, dans l'en-tête. */
    if ($('assistantBtn') && window.Assistant) {
      $('assistantBtn').onclick = () => window.Assistant.open();
    }
    $('btnCreateReport').onclick = newReport;
    $('btnOpenCreateUser').onclick = () => openUser();
    $('saveUserBtn').onclick = saveUser;
    if ($('newRole')) $('newRole').onchange = syncShopField;
    $('btnNewMovement').onclick = openCash;
    $('saveCashBtn').onclick = saveCash;
    $('btnNewTransfer').onclick = openTransfer;
    $('btnNewShortage').onclick = openShortage;
    $('saveShortageBtn').onclick = saveShortage;
    $('shKind').onchange = refreshShortageFields;
    $('cashCategory').onchange = refreshBeneficiaryField;
    $('cashShop').onchange = () => { if (!$('beneficiaryBlock').classList.contains('hidden')) refreshBeneficiaryField(); };
    $('saveTransferBtn').onclick = saveTransfer;
    binderNotifs();
    $('btnPdfList').onclick = openPdfModal;
    $('btnPdfFinance').onclick = openPdfModal;
    $('pdfGenerateBtn').onclick = generatePdf;
    /* ---------- SYNCHRONISATION ENTRE APPAREILS ----------
       Envoi : télécharge un fichier .halidsync avec les nouveautés.
       Réception : fusionne un fichier reçu, sans rien effacer. */


    $('rowSyncSend').onclick = async () => {
      try {
        const res = await HalidDB.exportSyncFile();
        if (res.total === 0) {
          toast('Rien de nouveau à envoyer : cet appareil est déjà à jour.');
        } else {
          const d = [];
          if (res.counts.reports) d.push(res.counts.reports + ' rapport(s)');
          if (res.counts.cash_movements) d.push(res.counts.cash_movements + ' opération(s) de caisse');
          if (res.counts.transfers) d.push(res.counts.transfers + ' transfert(s)');
          if (res.counts.shortages) d.push(res.counts.shortages + ' manquant(s)');
          if (res.counts.users) d.push(res.counts.users + ' compte(s)');
          await UI.alert({
            titre: 'Fichier de synchronisation téléchargé',
            texte: (d.join('\n') || 'Comptes') +
              '\n\nEnvoyez ce fichier sur l’autre appareil (WhatsApp, Bluetooth, e-mail), ' +
              'puis là-bas appuyez sur « Recevoir par fichier ».',
            icone: 'paper-plane', ton: 'succes'
          });
        }
      } catch (e) {
        console.error(e);
        toast('Envoi impossible : ' + (e.message || e), 'error');
      }
    };

    $('rowSyncReceive').onclick = () => $('syncFile').click();

    $('syncFile').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const res = await HalidDB.importSyncFile(file);
        const a = res.added;
        const ligne = (n, s) => (n ? n + ' ' + s + '\n' : '');
        if (res.totalAdded === 0) {
          await UI.alert({
            titre: 'Rien de nouveau',
            texte: 'Cet appareil avait déjà toutes les données de « ' + res.device + ' ». Rien n’a été modifié.',
            icone: 'circle-check', ton: 'succes'
          });
        } else {
          await UI.alert({
            titre: 'Synchronisation réussie',
            texte: 'Reçu de l’appareil « ' + res.device + ' » :\n\n' +
              ligne(a.users, 'compte(s)') +
              ligne(a.reports, 'rapport(s)') +
              ligne(a.cash_movements, 'opération(s) de caisse') +
              ligne(a.transfers, 'transfert(s)') +
              ligne(a.shortages, 'manquant(s)') +
              ligne(a.notifications, 'notification(s)') +
              '\nAucune donnée existante n’a été effacée.',
            icone: 'circle-check', ton: 'succes'
          });
        }
        // Recharge pour que les pages affichent les nouvelles données.
        if (res.totalAdded > 0) location.reload();
      } catch (err) {
        console.error(err);
        await UI.alert({ titre: 'Synchronisation impossible', texte: (err.message || String(err)), icone: 'triangle-exclamation', ton: 'attention' });
      }
    };

    $('rowExport').onclick = () => {
      HalidDB.exportDBFile();
      toast('Sauvegarde complète téléchargée (copie de sécurité).');
    };

    /* Import : remplace les données locales par une sauvegarde
       venue d'un autre appareil. Confirmation obligatoire. */
    $('rowImport').onclick = () => $('importFile').click();
    $('importFile').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const okRestaure = await UI.confirm({
        titre: 'Restaurer cette sauvegarde ?',
        texte: 'Les données actuellement sur CET appareil seront REMPLACÉES par celles du fichier.\n\n' +
               'Pour FUSIONNER sans rien perdre, utilisez plutôt « Recevoir par fichier ».',
        icone: 'upload', danger: true, okText: 'Restaurer', annulerText: 'Annuler'
      });
      if (!okRestaure) return;
      try {
        const res = await HalidDB.importDBFile(file);
        const s2 = res.stats;
        await UI.alert({
          titre: 'Restauration terminée',
          texte: s2.users + ' compte(s)\n' +
            s2.reports + ' rapport(s)\n' +
            s2.movements + ' mouvement(s) de caisse\n' +
            s2.transfers + ' transfert(s)\n' +
            s2.shortages + ' manquant(s)\n\n' +
            'L’application va se recharger.',
          icone: 'circle-check', ton: 'succes'
        });
        localStorage.removeItem('halidShopCurrentUser');
        location.href = 'index.html';
      } catch (err) {
        console.error(err);
        toast('Import impossible : ' + (err.message || err), 'error');
      }
    };

    // Installer l'application (affiché seulement si le navigateur le permet)
    const installRow = $('rowInstall');
    if (installRow) {
      const refreshInstallRow = () => {
        const canInstall = window.HalidSplash && window.HalidSplash.canInstall && window.HalidSplash.canInstall();
        const installed = window.HalidSplash && window.HalidSplash.isStandalone && window.HalidSplash.isStandalone();
        installRow.style.display = (canInstall && !installed) ? 'flex' : 'none';
      };
      refreshInstallRow();
      window.addEventListener('beforeinstallprompt', () => setTimeout(refreshInstallRow, 50));
      installRow.onclick = async () => {
        const res = await window.HalidSplash.promptInstall();
        if (!res.ok) toast("Utilisez le menu du navigateur : « Installer l'application ».", 'error');
        else refreshInstallRow();
      };
    }

    // Segments / filtres
    document.querySelectorAll('#cashDirection button').forEach(b => b.onclick = () => setCashDirection(b.dataset.d));
    document.querySelectorAll('#pdfKind button').forEach(b => b.onclick = () => setPdfKind(b.dataset.k));
    document.querySelectorAll('#repPeriodSeg button').forEach(b => b.onclick = () => {
      repPeriod = b.dataset.p;
      document.querySelectorAll('#repPeriodSeg button').forEach(x => x.classList.toggle('on', x === b));
      $('repFrom').value = ''; $('repTo').value = '';
      loadReports();
    });
    document.querySelectorAll('#userShopFilter button').forEach(b => b.onclick = () => {
      userShopFilter = b.dataset.shop;
      document.querySelectorAll('#userShopFilter button').forEach(x => x.classList.toggle('on', x === b));
      loadUsers();
    });
    ['repShopFilter', 'repFrom', 'repTo'].forEach(id => $(id).onchange = loadReports);
    ['finShop', 'finFrom', 'finTo'].forEach(id => $(id).onchange = loadFinance);
    ['shShop', 'shFrom', 'shTo'].forEach(id => $(id).onchange = loadShortages);

    $('genPwd').onclick = () => {
      const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let p = '';
      const r = crypto.getRandomValues(new Uint32Array(8));
      r.forEach(n => p += c[n % c.length]);
      $('newPassword').value = p;
    };

    /* ------------------------------------------------------------------
       « TESTER L'APPLICATION » — un contrôle indépendant de l'assistant.
       Il s'affiche dans une fenêtre de l'application (jamais une fenêtre
       du navigateur) et donne, ligne par ligne, ce qui marche et ce qui
       ne marche pas. Utile quand quelque chose semble ne pas répondre :
       on sait tout de suite si le problème vient de l'appareil, de la
       base, ou d'un seul bouton.
       ------------------------------------------------------------------ */
    if ($('rowTest')) {
      $('rowTest').onclick = async () => {
        const lignes = [];
        const dire = (nom, bon, detail) => lignes.push({
          nom, bon, detail: detail == null ? '' : String(detail).slice(0, 90)
        });

        /* 1. Version de l'application */
        let vApp = '?';
        try {
          const c = await caches.keys();
          vApp = (c.find(k => /halid-shop/.test(k)) || 'aucun cache').replace('halid-shop-', '');
        } catch (e) { vApp = 'inconnu'; }
        dire('Version installée', true, vApp);

        /* 2. Base de données */
        try {
          const n = HalidDB.get('SELECT COUNT(*) AS n FROM users');
          dire('Base de données', !!n && n.n > 0, (n ? n.n : 0) + ' compte(s)');
        } catch (e) { dire('Base de données', false, e.message); }

        /* 3. Compte connecté */
        dire('Compte connecté', !!me, me ? me.full_name + ' (' + roleLabel(me.role) + ')' : 'aucun');

        /* 4. Synchronisation */
        try {
          const st = HalidCloud.status ? HalidCloud.status() : null;
          dire('Synchronisation réglée', !!(st && st.configured), st && st.url ? 'adresse connue' : 'adresse absente');
        } catch (e) { dire('Synchronisation réglée', false, e.message); }

        /* 5. Assistant */
        try {
          const r = window.Assistant && Assistant.repondre('combien en caisse');
          dire('Assistant', !!(r && r.texte && r.texte.length > 10),
            (r && r.texte) ? 'v' + (Assistant.VERSION || '?') + ' — répond' : 'ne répond pas');
        } catch (e) { dire('Assistant', false, e.message); }

        /* 6. Les boutons du bas */
        const bas = Array.from(document.querySelectorAll('#bottomNav button')).length;
        dire('Barre du bas', bas >= 5, bas + ' bouton(s)');

        /* 7. Écrans accessibles */
        const ecrans = ['dashboard', 'reports', 'finance', 'shortages', 'users', 'profile']
          .filter(t => !!document.getElementById('section-' + t));
        dire('Écrans présents', ecrans.length === 6, ecrans.length + ' / 6');

        /* 8. Stockage de l'appareil */
        try {
          localStorage.setItem('halidTest', '1');
          localStorage.removeItem('halidTest');
          dire('Mémoire de l\'appareil', true, 'disponible');
        } catch (e) { dire('Mémoire de l\'appareil', false, e.message); }

        const texte = lignes.map(l =>
          (l.bon ? '✓ ' : '✗ ') + l.nom + (l.detail ? ' — ' + l.detail : '')).join('\n');
        const mauvais = lignes.filter(l => !l.bon).length;

        await UI.alert({
          titre: mauvais ? 'À vérifier (' + mauvais + ')' : 'Tout fonctionne',
          texte: texte.replace(/\n/g, '\n'),
          icone: mauvais ? 'triangle-exclamation' : 'circle-check',
          okText: 'Compris'
        });
      };
    }

    $('avBtn').onclick = $('rowPhoto').onclick = () => $('avatarInput').click();
    $('avatarInput').onchange = onAvatar;
    $('rowRemove').onclick = async () => {
      if (!me.avatar) return toast('Aucune photo à supprimer.', 'error');
      me.avatar = null; paintMe();
      await HalidDB.runAndSave('UPDATE users SET avatar = NULL WHERE id = ?', [me.id]);
      toast('Photo supprimée.');
    };
    $('rowName').onclick = () => { $('editFullName').value = me.full_name; M.name.show(); };
    $('saveNameBtn').onclick = async () => {
      const n = $('editFullName').value.trim();
      if (!n) return toast('Le nom est requis.', 'error');
      /* L'horodatage est indispensable : sans lui, la synchronisation ne
         peut pas savoir que ce changement est le plus récent. */
      await HalidDB.runAndSave(
        'UPDATE users SET full_name = ?, updated_at = ? WHERE id = ?',
        [n, new Date().toISOString(), me.id]);
      me.full_name = n;
      const s = JSON.parse(localStorage.getItem('halidShopCurrentUser'));
      s.full_name = n;
      localStorage.setItem('halidShopCurrentUser', JSON.stringify(s));
      paintMe(); M.name.hide();
      toast('Nom mis à jour !');
      /* Publication immédiate : le nouveau nom doit apparaître sur les
         autres appareils sans attendre le cycle suivant. */
      if (window.HalidCloud && HalidCloud.isConfigured()) {
        HalidCloud.syncNow({ force: true, silent: true }).catch(() => {});
      }
    };
    $('rowPwd').onclick = () => {
      ['pwOld', 'pwNew', 'pwNew2'].forEach(i => $(i).value = '');
      $('pwBar').style.width = 0;
      M.pwd.show();
    };
    document.querySelectorAll('#pwdModal .tg').forEach(b => b.onclick = () => {
      const i = b.previousElementSibling;
      const h = i.type === 'password';
      i.type = h ? 'text' : 'password';
      b.innerHTML = '<i class="fas fa-eye' + (h ? '-slash' : '') + '"></i>';
    });
    $('pwNew').oninput = () => {
      const v = $('pwNew').value;
      let sc = 0;
      if (v.length >= 6) sc++;
      if (v.length >= 10) sc++;
      if (/[A-Z]/.test(v) && /[a-z]/.test(v)) sc++;
      if (/\d/.test(v) && /[^A-Za-z0-9]/.test(v)) sc++;
      $('pwBar').style.width = (v ? Math.max(sc, 1) * 25 : 0) + '%';
      $('pwBar').style.background = ['#ef4444', '#f59e0b', '#84cc16', '#10b981'][Math.max(sc, 1) - 1];
    };
    $('savePwdBtn').onclick = savePwd;

    document.addEventListener('click', async e => {
      const b = e.target.closest('#toggleBlock');
      if (!b) return;
      const next = b.dataset.st === 'blocked' ? 'active' : 'blocked';
      await HalidDB.runAndSave('UPDATE users SET status=? WHERE id=?', [next, b.dataset.id]);
      M.user.hide(); loadUsers();
      toast(next === 'blocked' ? 'Compte bloqué.' : 'Compte débloqué.');
    });

    /* ---------- Suppression définitive d'un compte ---------- */
    document.addEventListener('click', async e => {
      const b = e.target.closest('#deleteUser');
      if (!b) return;
      const id = +b.dataset.id;
      const nom = b.dataset.nom || 'ce compte';
      const effacer = $('deleteHistory') && $('deleteHistory').checked;

      /* Double confirmation : l'action est irréversible. */
      const premier = await UI.confirm({
        titre: 'Supprimer « ' + nom + ' » ?',
        texte: 'Ce compte ne pourra plus se connecter, sur aucun appareil.\n\n' +
          (effacer
            ? 'Son historique sera AUSSI effacé : ses rapports et opérations disparaîtront, et les totaux de caisse changeront.'
            : 'Ses rapports et opérations resteront consultables.'),
        icone: 'user-xmark', danger: true, okText: 'Continuer', annulerText: 'Annuler'
      });
      if (!premier) return;
      const second = await UI.confirm({
        titre: 'Dernière vérification',
        texte: 'Supprimer « ' + nom + ' » maintenant ? Cette action est irréversible.',
        icone: 'triangle-exclamation', danger: true, okText: 'Supprimer', annulerText: 'Annuler'
      });
      if (!second) return;

      b.disabled = true;
      try {
        await HalidDB.supprimerUtilisateur(id, me.id, { effacerHistorique: effacer });
        M.user.hide();
        loadUsers();
        if ($('section-reports').classList.contains('active')) loadReports();
        if ($('section-dashboard').classList.contains('active')) loadDash();
        if ($('section-finance').classList.contains('active')) loadFinance();
        refreshNotifCount(); buildNav();
        toast('Compte supprimé : ' + nom);
        /* Publication immédiate : la suppression doit être connue des autres
           appareils tout de suite, sinon le compte pourrait réapparaître. */
        if (window.HalidCloud && HalidCloud.isConfigured()) {
          HalidCloud.syncNow({ force: true, silent: true }).catch(() => {});
        }
      } catch (err) {
        toast(err.message || 'Suppression impossible.', 'error');
      } finally { b.disabled = false; }
    });
  }

  function newReport() {
    ReportWizard.open({
      user: me,
      onSaved: () => {
        refreshNotifCount(); buildNav();
        const a = document.querySelector('.page.active');
        if (a && a.id === 'section-reports') loadReports();
        if (a && a.id === 'section-dashboard') loadDash();
        if (a && a.id === 'section-finance') loadFinance();
      }
    });
  }

  /** Affiche une erreur à l'écran. Une page blanche muette est inacceptable :
      l'utilisateur doit pouvoir lire (et photographier) le problème. */
  function afficherErreurFatale(err) {
    try {
      if (window.HalidSplash) window.HalidSplash.ready();
      const deja = document.getElementById('fatalBanner');
      if (deja) return;
      const d = document.createElement('div');
      d.id = 'fatalBanner';
      d.setAttribute('style', [
        'position:fixed', 'inset:0', 'z-index:99999', 'background:#fff',
        'padding:24px 18px', 'overflow:auto', 'font-family:system-ui,sans-serif'
      ].join(';'));
      d.innerHTML =
        '<div style="max-width:520px;margin:40px auto">' +
        '<div style="font-size:20px;font-weight:800;color:#d81e2c;margin-bottom:8px">' +
        'L\'application n\'a pas pu démarrer</div>' +
        '<p style="color:#444;font-size:14px;line-height:1.5">' +
        'Photographiez ce message ou copiez-le : il indique exactement ce qui bloque.</p>' +
        '<pre style="background:#f5f5f7;border-radius:10px;padding:12px;font-size:12px;' +
        'white-space:pre-wrap;word-break:break-word;color:#222">' +
        esc(String(err && (err.stack || err.message) || err)) + '</pre>' +
        '<button onclick="location.reload()" style="margin-top:14px;width:100%;padding:14px;' +
        'background:#d81e2c;color:#fff;border:0;border-radius:999px;font-weight:700;font-size:15px">' +
        'Recharger</button>' +
        '<button onclick="localStorage.clear();location.reload()" style="margin-top:10px;width:100%;' +
        'padding:14px;background:#fff;color:#d81e2c;border:1.5px solid #d81e2c;border-radius:999px;' +
        'font-weight:700;font-size:15px">Réinitialiser cet appareil</button>' +
        '</div>';
      document.body.appendChild(d);
    } catch (_) { /* dernier recours : ne rien aggraver */ }
  }

  window.addEventListener('error', ev => {
    console.error(ev.error || ev.message);
    afficherErreurFatale(ev.error || ev.message);
  });
  window.addEventListener('unhandledrejection', ev => {
    console.error(ev.reason);
  });

  /**
   * CHIEN DE GARDE.
   *
   * Un écran blanc sans explication est le pire symptôme possible : impossible
   * à diagnostiquer, impossible à décrire. Ce surveillant vérifie, 6 secondes
   * après le démarrage, que quelque chose est réellement affiché et que
   * l'utilisateur n'est pas coincé derrière l'écran de démarrage. Sinon, il
   * affiche un écran de secours avec un bouton de réparation.
   */
  function texteVisible() {
    /* `innerText` n'existe pas partout (et dépend du rendu) : on prend le
       premier moyen disponible. Une erreur ici ne doit jamais empêcher le
       surveillant de réagir. */
    const b = document.body;
    if (!b) return '';
    let t = '';
    try { t = b.innerText || ''; } catch (e) { /* ignore */ }
    if (!t) {
      try { t = b.textContent || ''; } catch (e) { /* ignore */ }
    }
    return String(t).replace(/\s+/g, ' ').trim();
  }

  function verifierAffichage() {
    try {
      const banner = document.getElementById('fatalBanner');
      if (banner) return;

      let splashCache = false;
      try {
        splashCache = !!(window.HalidSplash && window.HalidSplash.isVisible
          && window.HalidSplash.isVisible());
      } catch (e) { splashCache = false; }

      const visible = texteVisible();
      const videoEmpty = visible.length < 30;

      if (videoEmpty || splashCache) {
        console.warn('[Halid Shop] chien de garde : écran vide détecté', { videoEmpty, splashCache });
        afficherErreurFatale(
          new Error(
            (splashCache ? 'L\'écran de démarrage ne se libère pas. ' : 'La page est restée vide. ') +
            'Causes possibles : données locales corrompues, mémoire insuffisante, ' +
            'ou chargement incomplet des scripts. Utilisez « Réinitialiser cet appareil ».'
          )
        );
      }
    } catch (e) {
      /* Dernier recours : même si la détection échoue, on n'abandonne pas
         l'utilisateur devant un écran vide. */
      afficherErreurFatale(e);
    }
  }

  document.addEventListener('DOMContentLoaded', () => init().catch(e => {
    console.error(e);
    afficherErreurFatale(e);
  }));

  setTimeout(verifierAffichage, 6000);
  window.addEventListener('load', () => setTimeout(verifierAffichage, 6000));
})();

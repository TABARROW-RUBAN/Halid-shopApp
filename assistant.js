/* ============================================================
   HALID SHOP — assistant.js
   Assistant intégré : répond en français aux questions sur
   l'application ET sur les données réelles de la base.

   POURQUOI PAS UN SERVICE D'IA EN LIGNE ?
   Un service externe (OpenAI, Gemini…) exige une clé secrète. Dans une
   application entièrement côté navigateur, cette clé serait visible par
   n'importe qui — donc inutilisable. L'assistant fonctionne donc ici :
   il lit directement la base locale (déjà synchronisée) et répond.

   API : Assistant.open() · Assistant.repondre(texte) · Assistant.montrer()
   ============================================================ */
(function () {
  'use strict';

  /* La version est écrite ICI, une seule fois : elle sert à la fois à
     l'afficher, au diagnostic et aux vérifications automatiques. */
  const VERSION = '30';

  /* ---------- Utilitaires ---------- */
  const norm = s => String(s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')   /* enlève les accents */
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9$%' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const fmt = (n, suffixe) => {
    const v = Number(n) || 0;
    const s = v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    return suffixe ? s + ' ' + suffixe : s;
  };

  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  /* Distance d'édition : sert à reconnaître un mot mal orthographié. */
  function distance(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let avant = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cour = [i];
      for (let j = 1; j <= n; j++) {
        cour[j] = Math.min(
          avant[j] + 1,
          cour[j - 1] + 1,
          avant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
      avant = cour;
    }
    return avant[n];
  }

  /* ---------- Connaissance de l'application ---------- */
  const SUJETS = [
    {
      id: 'caisse', mots: ['caisse', 'caisse', 'argent', 'solde', 'tresorerie', 'capital', 'chiffre', 'affaire'],
      reponse() {
        const tout = HalidDB.bornesTout();
        const boutiques = HalidDB.SHOPS.map(s => s.id);
        let fc = 0, usd = 0;
        boutiques.forEach(sh => {
          const s = HalidDB.cashSummary(sh, tout.from, tout.to);
          fc += s.balance.FCFA || 0;
          usd += s.balance.USD || 0;
        });
        return 'Le total en caisse, depuis la création de l\'entreprise et pour les deux boutiques, est de **' +
          fmt(fc, 'FCFA') + '** et **' + fmt(usd, 'USD') + '**.' +
          '\n\nCe chiffre est la somme de toutes les entrées moins toutes les sorties enregistrées. ' +
          'Vous le retrouvez sur l\'accueil, protégé par votre mot de passe, et dans **Caisse**.';
      }
    },
    {
      id: 'ventes', mots: ['vente', 'vendu', 'unite', 'stock', 'mv'],
      reponse(q) {
        if (/mois/.test(q)) {
          const m = HalidDB.bornesMois();
          const t = HalidDB.totauxPeriode({ from: m.from, to: m.to });
          return 'Ce mois-ci (' + m.label + '), **' + fmt(t.unites) + ' unités** ont été vendues, ' +
            'pour une valeur de **' + fmt(t.caUsd, 'USD') + '**.\n\nC\'est un cumul jour après jour ' +
            'qui repart à zéro au début du mois suivant.';
        }
        const t = HalidDB.totauxPeriode({});
        return 'Depuis le début, **' + fmt(t.unites) + ' unités** ont été vendues, ' +
          'pour **' + fmt(t.caUsd, 'USD') + '**.' +
          '\n\nLes rapports « Unités » relèvent le stock de départ, les entrées et le stock final : ' +
          'la différence donne les unités vendues.';
      }
    },
    {
      id: 'airtel', mots: ['airtel', 'money', 'sim', 'commission'],
      reponse(q) {
        const m = HalidDB.bornesMois();
        if (/mois/.test(q)) {
          const t = HalidDB.totauxPeriode({ from: m.from, to: m.to });
          return 'Airtel Money pour ' + m.label + ' : **' + fmt(t.airtelFc, 'FCFA') + '** et **' +
            fmt(t.airtelUsd, 'USD') + '**.\n\nLe rapport Airtel Money relève les espèces, les crédits, ' +
            'les soldes des deux SIM et les commissions des deux boutiques.';
        }
        const t = HalidDB.totauxPeriode({});
        return 'Depuis le début, Airtel Money totalise **' + fmt(t.airtelFc, 'FCFA') + '** et **' +
          fmt(t.airtelUsd, 'USD') + '**.';
      }
    },
    {
      id: 'rapport', mots: ['rapport', 'rapports', 'saisir', 'faire', 'remplir'],
      reponse() {
        const total = (HalidDB.get('SELECT COUNT(*) AS n FROM reports') || {}).n || 0;
        return 'Il y a **' + total + ' rapport' + (total > 1 ? 's' : '') + '** enregistré' + (total > 1 ? 's' : '') + '.' +
          '\n\nPour en créer un : **Nouveau rapport** (accueil ou écran Rapports). Deux types existent — ' +
          '**Rapport Unités** et **Rapport Airtel Money** — en quatre étapes, avec photo de preuve facultative. ' +
          'Un rapport envoyé apparaît sur tous les appareils en une seconde, et chaque appareil reçoit une notification.';
      }
    },
    {
      id: 'manquant', mots: ['manquant', 'perte', 'vol', 'ecart', 'shortage'],
      reponse() {
        const m = HalidDB.bornesMois();
        const mois = HalidDB.shortagesSummary('', m.from, m.to);
        const tout = HalidDB.shortagesSummary('', '0000-01-01', '9999-12-31');
        return 'Manquants enregistrés : **' + tout.count + ' au total**, dont **' + mois.count + ' ce mois-ci** (' +
          m.label + ').\n\nUn manquant exige toujours une **justification** : c\'est la règle de l\'application. ' +
          'Vous les retrouvez dans **Manquants**, avec leurs motifs.';
      }
    },
    {
      id: 'transfert', mots: ['transfert', 'transfere', 'transferer', 'ravitaillement'],
      reponse() {
        const n = (HalidDB.get('SELECT COUNT(*) AS n FROM transfers') || {}).n || 0;
        return 'Il y a **' + n + ' transfert' + (n > 1 ? 's' : '') + '** enregistré' + (n > 1 ? 's' : '') + '.' +
          '\n\nUn transfert **diminue le stock de la boutique de départ** et **ravitaille la boutique d\'arrivée**. ' +
          'Il part toujours de la boutique où vous travaillez, et il apparaît dans les rapports PDF.';
      }
    },
    {
      id: 'compte', mots: ['compte', 'utilisateur', 'mot', 'passe', 'connexion', 'identifiant', 'admin'],
      reponse() {
        const n = (HalidDB.get("SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL") || {}).n || 0;
        return 'Il y a **' + n + ' compte' + (n > 1 ? 's' : '') + '** actif' + (n > 1 ? 's' : '') + '.' +
          '\n\nPour créer un compte : **Comptes → Créer**. Un **administrateur** voit les deux boutiques et gère tout ; ' +
          'un **travailleur** est rattaché à une seule boutique, avec les permissions que vous cochez. ' +
          'L\'administrateur suprême peut **supprimer définitivement** un compte (bouton rouge dans sa fiche).';
      }
    },
    {
      id: 'synchro', mots: ['synchro', 'synchronisation', 'synchronise', 'appareil', 'telephone', 'autre'],
      reponse() {
        return 'La synchronisation est **automatique et permanente** : chaque appareil envoie et reçoit toutes les ' +
          'secondes, sans aucun bouton à presser.\n\nCe qui se synchronise : comptes, photos, rapports, caisse, ' +
          'transferts, manquants et notifications.\n\nSi un appareil ne reçoit rien : vérifiez qu\'il a internet, ' +
          'puis fermez complètement l\'onglet et rouvrez-le.';
      }
    },
    {
      id: 'boutique', mots: ['boutique', 'bulongo', 'mutwanga', 'shop'],
      reponse() {
        return 'Deux boutiques : **Shop Bulongo** (maison mère) et **Shop Mutwanga** (succursale).\n\n' +
          'Un **travailleur** ne voit que sa boutique et ne peut pas la changer dans les formulaires. ' +
          'Un **administrateur** voit les deux et peut choisir « Toutes les boutiques ».';
      }
    },
    {
      id: 'pdf', mots: ['pdf', 'imprimer', 'impression', 'rapport pdf', 'telecharger'],
      reponse() {
        return 'Les PDF se font depuis l\'icône PDF (à côté de chaque rapport) ou le bouton **PDF** de l\'écran Rapports ' +
          'et de l\'écran Caisse.\n\nChaque PDF porte le nom de son auteur et la boutique d\'origine, avec votre logo.';
      }
    }
  ];

  /* ---------- Correction orthographique ---------- */
  const VOCABULAIRE = [];
  SUJETS.forEach(s => s.mots.forEach(m => VOCABULAIRE.push(m)));
  ['caisse', 'argent', 'solde', 'unites', 'unite', 'vendu', 'ventes', 'rapport', 'rapports', 'airtel',
   'money', 'manquant', 'manquants', 'transfert', 'compte', 'comptes', 'utilisateur', 'mot', 'passe',
   'synchronisation', 'boutique', 'bulongo', 'mutwanga', 'pdf', 'stock', 'mois', 'aujourd', 'hui',
   'combien', 'total', 'chiffre', 'affaire', 'admin', 'administrateur', 'travailleur', 'aide', 'merci']
    .forEach(m => VOCABULAIRE.push(m));

  /** Repère les mots inconnus proches d'un mot du vocabulaire. */
  function fautes(texte) {
    const mots = norm(texte).split(' ').filter(m => m.length > 3);
    const vus = new Set(), trouves = [];
    mots.forEach(m => {
      if (vus.has(m)) return;
      vus.add(m);
      if (VOCABULAIRE.includes(m)) return;
      let meilleur = null, meilleure = 99;
      VOCABULAIRE.forEach(v => {
        if (Math.abs(v.length - m.length) > 2) return;
        const d = distance(m, v);
        if (d < meilleure) { meilleure = d; meilleur = v; }
      });
      if (meilleur && meilleure <= 2 && meilleure > 0) trouves.push({ saisie: m, voulu: meilleur });
    });
    return trouves;
  }

  /* ---------- Le moteur de réponse ---------- */
  /* ------------------------------------------------------------------
     LE MOTEUR NE DOIT JAMAIS LEVER D'EXCEPTION.

     Avant, `repondre()` appelait `norm()` puis `fautes()` avant tout
     garde-fou : si la correction orthographique échouait (donnée
     illisible, mot très long, mémoire insuffisante sur un téléphone
     modeste), l'erreur remontait. La bulle d'attente restait alors à
     l'écran pour toujours — les trois points qui tournent, sans réponse.
     Désormais le corps est enveloppé : quoi qu'il arrive, une chaîne est
     renvoyée.
     ------------------------------------------------------------------ */
  function repondre(question) {
    try {
      return repondreCore(question);
    } catch (e) {
      console.error('[Assistant] moteur :', e);
      dernierErreur = (e && (e.message || String(e))) || 'erreur inconnue';
      return { texte: phraseSecours(e) };
    }
  }

  /** Message de secours : il ne dépend d'AUCUNE donnée. */
  function phraseSecours(e) {
    const m = String((e && (e.message || e)) || '').slice(0, 120);
    return 'Je n\'ai pas pu préparer la réponse' + (m ? ' (' + m + ')' : '') + '.\n\n' +
      'Vous pouvez quand même utiliser l\'application normalement : tous les\n' +
      'écrans restent disponibles. Réessayez en une phrase courte, ou\n' +
      'appuyez sur une suggestion ci-dessous.';
  }

  function repondreCore(question) {
    const q = norm(question);
    if (!q) return { texte: 'Écrivez votre question, je vous réponds.' };

    /* La correction orthographique est un CONFORT, jamais une condition :
       si elle échoue, on répond quand même. */
    let correction = [];
    try { correction = fautes(question) || []; } catch (e) { correction = []; }

    /* Salutations et remerciements */
    if (/^(bonjour|salut|bonsoir|hello|coucou)\b/.test(q)) {
      return { texte: 'Bonjour ! Je suis l\'assistant Halid Shop. Je connais l\'application et vos données réelles. ' +
        'Demandez-moi par exemple : « combien en caisse ? », « unités vendues ce mois ? », « combien de manquants ? ».' };
    }
    if (/merci|thanks/.test(q)) {
      return { texte: 'Avec plaisir. Autre chose ?' };
    }

    /* Recherche du sujet le plus probable */
    let meilleur = null, score = 0;
    SUJETS.forEach(sujet => {
      let sc = 0;
      sujet.mots.forEach(mot => {
        const n = norm(mot);
        if (!n) return;
        if (q.includes(n)) sc += 2 + Math.min(3, n.length / 4);
        else {
          /* tolérance aux fautes de frappe */
          q.split(' ').forEach(m => {
            if (m.length > 3 && Math.abs(m.length - n.length) <= 2 && distance(m, n) <= 1) sc += 1;
          });
        }
      });
      if (sc > score) { score = sc; meilleur = sujet; }
    });

    let texte;
    if (meilleur && score >= 2) {
      try { texte = meilleur.reponse(q); }
      catch (e) { texte = 'Je n\'ai pas pu lire les données : ' + (e.message || e); }
    } else {
      texte = 'Je n\'ai pas bien compris la question. Je sais répondre sur :\n' +
        '• la **caisse** et le chiffre d\'affaires\n' +
        '• les **unités vendues**\n' +
        '• **Airtel Money**\n' +
        '• les **rapports**\n' +
        '• les **manquants** et les **transferts**\n' +
        '• les **comptes** et les **boutiques**\n' +
        '• la **synchronisation** entre appareils\n\n' +
        'Reformulez avec un de ces mots, ou appuyez sur une suggestion ci-dessous.';
    }

    /* On signale les mots mal orthographiés, sans faire la leçon. */
    if (correction.length) {
      const liste = correction.slice(0, 3).map(c => '« ' + c.saisie + ' » → « ' + c.voulu + ' »').join(', ');
      texte += '\n\n_(Petite correction : ' + liste + '.)_';
    }
    return { texte };
  }

  /* ---------- Interface ---------- */
  let racine = null;
  let dernierErreur = '';

  function construire() {
    if (racine) return racine;
    racine = document.createElement('div');
    racine.className = 'ia';
    racine.innerHTML =
      '<div class="ia-fond" data-ia="fermer"></div>' +
      '<div class="ia-panneau" role="dialog" aria-label="Assistant Halid Shop">' +
      '  <div class="ia-tete">' +
      '    <div class="ia-avatar"><i class="fas fa-robot"></i></div>' +
      '    <div class="ia-titre"><b>Assistant Halid Shop</b><small>Données réelles · v' + VERSION + '</small></div>' +
      '    <button class="ia-info" data-ia="diagnostic" aria-label="Diagnostic" title="Diagnostic">' +
      '      <i class="fas fa-circle-info"></i></button>' +
      '    <button class="ia-x" data-ia="fermer" aria-label="Fermer"><i class="fas fa-xmark"></i></button>' +
      '  </div>' +
      '  <div class="ia-corps" id="iaCorps"></div>' +
      '  <div class="ia-suggestions" id="iaSug"></div>' +
      '  <form class="ia-pied" id="iaForm">' +
      '    <input id="iaSaisie" placeholder="Posez votre question…" autocomplete="off"' +
      '      enterkeyhint="send" inputmode="text">' +
      '    <button type="button" id="iaEnvoyer" aria-label="Envoyer">' +
      '      <i class="fas fa-paper-plane"></i><span class="ia-lib">Envoyer</span></button>' +
      '  </form>' +
      '</div>';
    document.body.appendChild(racine);

    /* ------------------------------------------------------------------
       L'INTERFACE D'ABORD, LES BRANCHEMENTS ENSUITE.

       Tant que les lignes qui suivent ne sont pas toutes exécutées, les
       boutons ne font RIEN : celui du haut comme celui du bas. Si quoi que
       ce soit échouait au milieu du branchement, on obtenait exactement
       ce qui est signalé : une fenêtre qui s'ouvre, mais dont aucun bouton
       ne réagit. On branche donc chaque élément séparément, et un échec
       sur l'un n'empêche jamais les autres de fonctionner.
       ------------------------------------------------------------------ */
    const sur = (sel, quoi, faire) => {
      try {
        const el = racine.querySelector(sel);
        if (!el) return;
        if (quoi === 'pointerup') { el.addEventListener('pointerup', faire); return; }
        const motif = 'on' + quoi;
        el[motif] = faire;
      } catch (e) { console.warn('[Assistant] branchement ' + sel + ' :', e); }
    };

    const corps = racine.querySelector('#iaCorps');
    const sug = racine.querySelector('#iaSug');

    const SUGGESTIONS = ['Combien en caisse ?', 'Unités vendues ce mois ?', 'Airtel Money ce mois ?',
      'Combien de manquants ?', 'Comment faire un rapport ?', 'Ça se synchronise comment ?'];

    const afficherSuggestions = () => {
      sug.innerHTML = SUGGESTIONS.map(s =>
        '<button type="button" data-sug="' + esc(s) + '">' + esc(s) + '</button>').join('');
      sug.querySelectorAll('[data-sug]').forEach(b => {
        b.onclick = () => { demander(b.dataset.sug); };
      });
    };

    /* Toujours montrer le dernier message. Sur téléphone, le clavier peut
       apparaître APRÈS l'ajout : on redéfile donc juste après, sans quoi la
       réponse reste cachée derrière le clavier et l'on croit que
       l'assistant n'a pas répondu. */
    const defiler = () => {
      try { corps.scrollTop = corps.scrollHeight; } catch (e) {}
      setTimeout(() => { try { corps.scrollTop = corps.scrollHeight; } catch (e) {} }, 80);
      setTimeout(() => { try { corps.scrollTop = corps.scrollHeight; } catch (e) {} }, 300);
    };

    /* Écrit un texte dans une bulle, par DEUX chemins successifs :
       d'abord la mise en forme (gras, italique, sauts de ligne), et si
       quoi que ce soit échoue, le TEXTE BRUT. Une bulle ne peut donc
       jamais rester vide. */
    const remplir = (el, texte) => {
      const brut = String(texte == null ? '' : texte);
      try {
        el.innerHTML = esc(brut)
          .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
          .replace(/_(.+?)_/g, '<i>$1</i>')
          .replace(/\n/g, '<br>');
      } catch (e) {
        try { el.textContent = brut; } catch (e2) {}
      }
      /* Filet de sécurité : si la mise en forme a produit du vide, on
         affiche le texte tel quel. */
      if (!el.textContent || !el.textContent.trim()) {
        try { el.textContent = brut || 'Réponse indisponible.'; } catch (e) {}
      }
    };

    const bulle = (qui, texte) => {
      const d = document.createElement('div');
      d.className = 'ia-msg ' + qui;
      remplir(d, texte);
      corps.appendChild(d);
      defiler();
      return d;
    };

    /* ------------------------------------------------------------------
       LA RÉPONSE EST ÉCRITE DANS LA SECONDE, SANS AUCUN MINUTEUR.

       Avant : un `setTimeout` (puis un `requestAnimationFrame`) préparait
       la réponse « un peu plus tard ». Si ce minuteur n'était pas honoré
       — onglet en arrière-plan, économie d'énergie du téléphone,
       navigateur qui gèle le script — la bulle d'attente restait À
       JAMAIS. C'est exactement le symptôme : trois points qui tournent,
       puis rien.

       Le calcul de la réponse est instantané (quelques millisecondes) :
       plus aucune raison de le différer. On affiche la question, puis la
       réponse, dans le même souffle. Il n'existe plus aucun chemin par
       lequel la réponse pourrait ne pas s'afficher.
       ------------------------------------------------------------------ */
    const demander = (texte) => {
      const t = String(texte || '').trim();
      if (!t) return;
      bulle('moi', t);

      const reponse = bulle('ia', '');
      let txt = '';
      try {
        const r = repondre(t);
        if (r && typeof r.texte === 'string') txt = r.texte;
      } catch (e) {
        console.error('[Assistant] réponse impossible :', e);
        dernierErreur = (e && (e.message || String(e))) || 'erreur inconnue';
      }
      if (!txt || !txt.trim()) txt = phraseSecours(dernierErreur);
      remplir(reponse, txt);
      defiler();
    };

    /* Envoi unique, quelle que soit la manière d'appuyer :
       bouton, touche Entrée du téléphone, ou clavier « Envoyer ». */
    const envoyer = () => {
      const champ = racine.querySelector('#iaSaisie');
      const v = champ ? champ.value : '';
      if (champ) champ.value = '';
      demander(v);
    };

    /* ---- Branchements, un par un, chacun protégé ---- */
    sur('#iaForm', 'submit', (e) => { e.preventDefault(); envoyer(); });

    /* L'envoi est AUSSI attaché au doigt (pointerup) : sur certains
       téléphones, l'événement « click » n'arrive pas jusqu'au bouton du
       bas de l'écran, masqué par la barre du navigateur. */
    sur('#iaEnvoyer', 'click', (e) => { e.preventDefault(); envoyer(); });
    sur('#iaEnvoyer', 'pointerup', (e) => { e.preventDefault(); envoyer(); });

    sur('#iaSaisie', 'keydown', (e) => {
      if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); envoyer(); }
    });

    racine.querySelectorAll('[data-ia="fermer"]').forEach(function (x) {
      x.onclick = function () { try { fermer(); } catch (e) {} };
    });
    racine.querySelectorAll('[data-ia="diagnostic"]').forEach(function (x) {
      /* Le bouton doit répondre même si le diagnostic lui-même échoue. */
      const agir = function (ev) {
        try { if (ev && ev.preventDefault) ev.preventDefault(); } catch (e) {}
        try { diagnostic(); }
        catch (e) {
          try { bulle('ia', 'Diagnostic impossible : ' + (e && (e.message || e))); } catch (e2) {}
        }
      };
      x.onclick = agir;
      try { x.addEventListener('pointerup', agir); } catch (e) {}
    });

    /* Message d'accueil, une seule fois. */
    bulle('ia', 'Bonjour ! Je suis l\'assistant Halid Shop.\n\n' +
      'Je peux lire vos données : caisse, ventes, Airtel Money, manquants, comptes. ' +
      'Demandez-moi ce que vous voulez, et je vous réponds poliment.');

    try { afficherSuggestions(); } catch (e) { console.warn('[Assistant] suggestions :', e); }
    return racine;
  }

  /* --------------------------------------------------------------
     LE CLAVIER DU TÉLÉPHONE.

     Le panneau est en position fixe sur toute la hauteur de l'écran. Quand
     le clavier s'ouvre, il recouvre le bas : la dernière réponse se
     retrouvait CACHÉE DERRIÈRE LE CLAVIER. On lisait donc sa propre
     question, sans jamais voir la réponse.
     On ajuste le panneau à la partie réellement visible de l'écran.
     -------------------------------------------------------------- */
  function ajusterEcran() {
    if (!racine) return;
    const vv = window.visualViewport;
    if (!vv) { racine.style.top = ''; racine.style.height = ''; racine.style.bottom = ''; return; }
    const hauteur = Math.round(vv.height);
    const haut = Math.round(vv.offsetTop || 0);
    racine.style.top = haut + 'px';
    racine.style.height = hauteur + 'px';
    racine.style.bottom = 'auto';
    const corps = racine.querySelector('#iaCorps');
    if (corps) { try { corps.scrollTop = corps.scrollHeight; } catch (e) {} }
  }
  function suivreClavier(actif) {
    if (!window.visualViewport) return;
    const methode = actif ? 'addEventListener' : 'removeEventListener';
    try {
      window.visualViewport[methode]('resize', ajusterEcran);
      window.visualViewport[methode]('scroll', ajusterEcran);
    } catch (e) {}
  }

  function open() {
    /* Chaque étape est protégée : si l'ajustement au clavier échouait sur
       un téléphone, la fenêtre doit MALGRÉ TOUT s'ouvrir et répondre. */
    try { construire(); } catch (e) { console.error('[Assistant] construction :', e); }
    if (!racine) return;                      /* rien à afficher : on sort proprement */
    try { racine.classList.add('ouvert'); } catch (e) {}
    try { ajusterEcran(); } catch (e) {}
    try { suivreClavier(true); } catch (e) {}
    try { if (window.UI && UI.retour) UI.retour.pousser('assistant', fermer); } catch (e) {}
    /* Le curseur n'est PAS placé automatiquement sur téléphone : ouvrir le
       clavier tout de suite cacherait la moitié de l'écran. L'utilisateur
       tape quand il veut. */
  }

  function fermer(silencieux) {
    suivreClavier(false);
    if (racine) {
      racine.classList.remove('ouvert');
      racine.style.top = ''; racine.style.height = ''; racine.style.bottom = '';
    }
    if (!silencieux && window.UI && UI.retour) UI.retour.retirer('assistant');
  }
  function montrer() { open(); }

  /* --------------------------------------------------------------
     DIAGNOSTIC — pour voir sur le téléphone ce qui se passe vraiment.
     Affiche dans la conversation : navigateur, version, taille de
     l'écran, dernière erreur, et le résultat d'un aller-retour réel.
     -------------------------------------------------------------- */
  function diagnostic() {
    const vv = window.visualViewport;
    const l = [
      '**Diagnostic de l\'assistant**',
      'Version : ' + VERSION,
      'Navigateur : ' + (navigator.userAgent || '?'),
      'Écran : ' + (window.screen ? window.screen.width + '×' + window.screen.height : '?') +
        ' · fenêtre : ' + window.innerWidth + '×' + window.innerHeight +
        (vv ? ' · visible : ' + Math.round(vv.width) + '×' + Math.round(vv.height) : ' · pas de visualViewport'),
      'Base : ' + (window.HalidDB ? 'chargée' : 'ABSENTE'),
      'Dernière erreur : ' + (dernierErreur || 'aucune'),
      'Test de réponse : ' + (function () {
        try {
          const r = repondre('combien en caisse');
          return (r && r.texte) ? 'OK — « ' + String(r.texte).replace(/\s+/g, ' ').slice(0, 70) + '… »' : 'ÉCHEC (réponse vide)';
        } catch (e) { return 'ÉCHEC — ' + (e.message || e); }
      })(),
      'Boutons branchés : ' + (function () {
        try {
          return [['fermer', '#ia-x'], ['diagnostic', '.ia-info'], ['envoyer', '#iaEnvoyer']]
            .map(function (p) {
              const el = racine && racine.querySelector(p[1]);
              return p[0] + '=' + (el && el.onclick ? 'oui' : 'NON');
            }).join(' · ');
        } catch (e) { return 'ÉCHEC — ' + (e.message || e); }
      })()
    ];
    const txt = l.join('\n');
    /* On écrit directement dans la conversation : `bulle` appartient à
       l'écran, pas à cette fonction. */
    try {
      construire();
      const corps = racine && racine.querySelector('#iaCorps');
      if (corps) {
        const d = document.createElement('div');
        d.className = 'ia-msg ia';
        d.textContent = txt;
        d.style.whiteSpace = 'pre-wrap';
        corps.appendChild(d);
        corps.scrollTop = corps.scrollHeight;
      }
    } catch (e) { console.error('[Assistant] diagnostic :', e); }
    return txt;
  }

  window.Assistant = { open, fermer, montrer, repondre, diagnostic, VERSION: VERSION };

  /* ---------- Styles ---------- */
  const style = document.createElement('style');
  style.textContent = `
  .ia{position:fixed;inset:0;z-index:3000;display:none;font-family:'Segoe UI',system-ui,-apple-system,sans-serif}
  .ia.ouvert{display:block}
  .ia-fond{position:absolute;inset:0;background:rgba(15,23,42,.45);backdrop-filter:blur(2px)}
  .ia-panneau{position:absolute;right:0;bottom:0;width:100%;max-width:430px;height:88%;max-height:720px;
    background:#fff;border-radius:20px 20px 0 0;display:flex;flex-direction:column;overflow:hidden;
    box-shadow:0 -10px 40px rgba(15,23,42,.25);animation:iaIn .22s ease-out}
  @media(min-width:701px){.ia-panneau{bottom:24px;right:24px;border-radius:20px;height:76%}}
  @keyframes iaIn{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}
  .ia-tete{display:flex;align-items:center;gap:10px;padding:14px 16px;
    background:linear-gradient(160deg,#ed1c24,#c4151c);color:#fff;flex:none}
  .ia-avatar{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.22);
    display:grid;place-items:center;font-size:1.05rem;flex:none}
  .ia-titre{flex:1;min-width:0}
  .ia-titre b{display:block;font-size:.98rem;font-weight:800}
  .ia-titre small{display:block;font-size:.74rem;opacity:.92}
  .ia-x{background:rgba(255,255,255,.2);border:0;color:#fff;width:34px;height:34px;border-radius:50%;flex:none}
  .ia-info{background:rgba(255,255,255,.16);border:0;color:#fff;width:32px;height:32px;border-radius:50%;flex:none}
  .ia-corps{flex:1;overflow-y:auto;padding:14px;background:#f6f7fb;-webkit-overflow-scrolling:touch}
  .ia-msg{max-width:88%;padding:11px 14px;border-radius:16px;margin-bottom:10px;
    font-size:.94rem;line-height:1.5;word-wrap:break-word}
  .ia-msg.ia{background:#fff;color:#1c2434;border:1px solid #e6e8ee;border-bottom-left-radius:5px}
  .ia-msg.moi{background:#ed1c24;color:#fff;margin-left:auto;border-bottom-right-radius:5px}
  .ia-msg b{font-weight:800}
  .ia-suggestions{display:flex;gap:7px;overflow-x:auto;padding:9px 12px;background:#fff;
    border-top:1px solid #eef0f5;flex:none;-webkit-overflow-scrolling:touch}
  .ia-suggestions button{flex:none;border:1px solid #e2e6ef;background:#f7f8fc;color:#374151;
    border-radius:20px;padding:7px 13px;font-size:.8rem;font-weight:600;white-space:nowrap}
  .ia-pied{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));
    background:#fff;border-top:1px solid #eef0f5;flex:none}
  .ia-pied input{flex:1;min-width:0;border:1px solid #e2e6ef;border-radius:22px;padding:11px 16px;
    font-size:16px; /* 16px : sans cela, le téléphone zoome à chaque appui */
    outline:0;font-family:inherit;background:#f7f8fc}
  .ia-pied input:focus{border-color:#ed1c24;background:#fff}
  .ia-pied button{height:46px;min-width:46px;padding:0 14px;border-radius:23px;border:0;background:#ed1c24;
    color:#fff;font-size:1rem;font-weight:700;flex:none;display:flex;align-items:center;justify-content:center;gap:7px}
  .ia-pied button:active{transform:scale(.97)}
  .ia-pied button .ia-lib{font-size:.86rem}
  @media(max-width:420px){.ia-pied button .ia-lib{display:none}}
  /* Trois points qui respirent, le temps de préparer la réponse */
  .ia-attente{display:flex;gap:5px;align-items:center;padding:15px 16px}
  .ia-attente .ia-point,.ia-attente span{display:inline-block;width:7px;height:7px;border-radius:50%;background:#b9c0cf;
    animation:iaPoint 1s infinite ease-in-out}
  .ia-attente .ia-point:nth-child(2),.ia-attente span:nth-child(2){animation-delay:.15s}
  .ia-attente .ia-point:nth-child(3),.ia-attente span:nth-child(3){animation-delay:.3s}
  @keyframes iaPoint{0%,80%,100%{opacity:.35;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
  `;
  document.head.appendChild(style);
})();

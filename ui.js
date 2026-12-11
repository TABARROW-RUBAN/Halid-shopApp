/* ============================================================
   HALID SHOP — ui.js
   Fenêtres élégantes de l'application (remplace les fenêtres grises
   du navigateur).

   Pourquoi : sur un téléphone, `alert`, `confirm` et `prompt` affichent
   des boîtes système laides, écrites en anglais sur certains appareils,
   et qui bloquent tout. Elles sont ici remplacées par trois fenêtres
   dessinées par l'application elle-même, au même style que le reste.

   Usage (dans app.js, report-wizard.js, index.html) :
     UI.alert({titre, texte, icone})           -> Promise
     UI.confirm({titre, texte, danger:true})   -> Promise<boolean>
     UI.demander({titre, texte, type:'password'}) -> Promise<string|null>
     UI.toast(message, 'success' | 'error')

   Tout est en français et sans dépendance extérieure.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Style, injecté une seule fois ---------- */
  const CSS = `
  .ui-fond {
    position: fixed; inset: 0; z-index: 30000;
    background: rgba(12, 16, 26, .55);
    -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px);
    display: flex; align-items: center; justify-content: center;
    padding: 18px;
    opacity: 0; transition: opacity .18s ease;
  }
  .ui-fond.ouvert { opacity: 1; }
  .ui-boite {
    width: 100%; max-width: 380px;
    background: #fff; border-radius: 22px;
    padding: 26px 22px 18px;
    box-shadow: 0 24px 60px rgba(10, 15, 30, .35);
    text-align: center;
    transform: translateY(14px) scale(.97);
    transition: transform .22s cubic-bezier(.2, .9, .3, 1.2);
    font-family: inherit;
  }
  .ui-fond.ouvert .ui-boite { transform: none; }
  .ui-ico {
    width: 60px; height: 60px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    margin: 0 auto 14px; font-size: 1.6rem;
    background: #e8efff; color: #1d4ed8;
  }
  .ui-ico.danger { background: #ffe9ec; color: #d81e2c; }
  .ui-ico.succes { background: #e6f9ee; color: #15803d; }
  .ui-ico.attention { background: #fff6e0; color: #b45309; }
  .ui-titre {
    font-size: 1.12rem; font-weight: 800; color: #16202f;
    margin-bottom: 6px; line-height: 1.3;
  }
  .ui-texte {
    font-size: .92rem; color: #5b6472; line-height: 1.5;
    white-space: pre-line; margin-bottom: 4px;
  }
  .ui-champ {
    width: 100%; margin-top: 14px; padding: 14px 16px;
    border: 1.5px solid #dfe4ec; border-radius: 14px;
    font-size: 1rem; font-family: inherit; color: #16202f;
    background: #f7f9fc; outline: none; transition: border-color .15s;
  }
  .ui-champ:focus { border-color: #d81e2c; background: #fff; }
  .ui-err {
    color: #d81e2c; font-size: .82rem; font-weight: 600;
    margin-top: 8px; min-height: 0; display: none;
  }
  .ui-err.visible { display: block; }
  .ui-actions { display: flex; gap: 10px; margin-top: 20px; }
  .ui-btn {
    flex: 1; padding: 14px 10px; border: 0; border-radius: 999px;
    font-size: .95rem; font-weight: 700; font-family: inherit;
    cursor: pointer; transition: transform .1s, opacity .15s;
    -webkit-tap-highlight-color: transparent;
  }
  .ui-btn:active { transform: scale(.97); }
  .ui-btn:disabled { opacity: .55; }
  .ui-btn.primaire { background: #d81e2c; color: #fff; }
  .ui-btn.primaire.danger { background: #d81e2c; }
  .ui-btn.secondaire { background: #eef1f6; color: #3a4351; }
  /* Variante « feuille du bas » sur téléphone : plus naturelle au pouce. */
  @media (max-width: 520px) {
    .ui-fond { align-items: flex-end; padding: 0; }
    .ui-boite {
      max-width: 100%; border-radius: 24px 24px 0 0;
      padding-bottom: calc(18px + env(safe-area-inset-bottom, 0px));
      transform: translateY(100%);
    }
    .ui-fond.ouvert .ui-boite { transform: translateY(0); }
  }
  `;

  function injecterStyle() {
    if (document.getElementById('uiStyles')) return;
    const s = document.createElement('style');
    s.id = 'uiStyles';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  let ouvert = null;          /* la fenêtre actuellement affichée */

  /**
   * Construit une fenêtre. `opts` :
   *   titre, texte, icone (nom Font Awesome), ton ('danger'|'succes'|'attention'),
   *   champ ('text'|'password'|null), valeur, placeholder,
   *   okText, annulerText, annuler (bool : afficher le bouton d'annulation),
   *   verifier (async (valeur) => true | "message d'erreur")
   * Renvoie une promesse : true (validé), false (annulé) ou la valeur saisie.
   */
  function ouvrir(opts) {
    injecterStyle();
    if (ouvert) fermer(false);          /* une seule fenêtre à la fois */

    return new Promise(resolve => {
      const o = opts || {};
      const fond = document.createElement('div');
      fond.className = 'ui-fond';
      fond.setAttribute('role', 'dialog');
      fond.setAttribute('aria-modal', 'true');

      const aChamp = o.champ === 'text' || o.champ === 'password';
      const ton = o.ton || (o.danger ? 'danger' : 'primaire');
      const classesIco = ton === 'danger' ? 'danger' : (ton === 'succes' ? 'succes' : (ton === 'attention' ? 'attention' : ''));

      fond.innerHTML =
        '<div class="ui-boite">' +
        (o.icone ? '<div class="ui-ico ' + classesIco + '"><i class="fas fa-' + o.icone + '"></i></div>' : '') +
        (o.titre ? '<div class="ui-titre"></div>' : '') +
        (o.texte ? '<div class="ui-texte"></div>' : '') +
        (aChamp ? '<input class="ui-champ" type="' + o.champ + '" ' +
          'autocomplete="' + (o.champ === 'password' ? 'current-password' : 'off') + '" ' +
          'placeholder="' + (o.placeholder || '') + '">' : '') +
        '<div class="ui-err" id="uiErr"></div>' +
        '<div class="ui-actions">' +
        (o.annuler === false ? '' : '<button class="ui-btn secondaire" data-ui="non"></button>') +
        '<button class="ui-btn primaire ' + (ton === 'danger' ? 'danger' : '') + '" data-ui="oui"></button>' +
        '</div>' +
        '</div>';

      /* On écrit le texte avec textContent : jamais interprété comme du HTML
         (un nom de boutique contenant « < » ne doit pas casser la fenêtre). */
      if (o.titre) fond.querySelector('.ui-titre').textContent = o.titre;
      if (o.texte) fond.querySelector('.ui-texte').textContent = o.texte;
      const bOui = fond.querySelector('[data-ui="oui"]');
      const bNon = fond.querySelector('[data-ui="non"]');
      bOui.textContent = o.okText || 'D’accord';
      if (bNon) bNon.textContent = o.annulerText || 'Annuler';

      const champ = fond.querySelector('.ui-champ');
      if (champ && o.valeur) champ.value = o.valeur;

      document.body.appendChild(fond);
      ouvert = fond;
      /* Petit délai : l'animation a besoin d'une image pour démarrer. */
      requestAnimationFrame(() => requestAnimationFrame(() => fond.classList.add('ouvert')));

      let termine = false;
      function finir(valeur) {
        if (termine) return;
        termine = true;
        try {
          fond.classList.remove('ouvert');
          setTimeout(() => { if (fond.parentNode) fond.parentNode.removeChild(fond); }, 200);
        } catch (e) { /* sans conséquence */ }
        document.removeEventListener('keydown', surTouche, true);
        if (ouvert === fond) ouvert = null;
        resolve(valeur);
      }

      function surTouche(ev) {
        if (ev.key === 'Escape') { ev.preventDefault(); finir(false); }
        if (ev.key === 'Enter' && (aChamp || !o.texte || bNon === null)) {
          ev.preventDefault();
          valider();
        }
      }
      document.addEventListener('keydown', surTouche, true);

      async function valider() {
        if (termine) return;
        if (aChamp) {
          const v = champ.value;
          if (!v) {
            const err = fond.querySelector('#uiErr');
            err.textContent = o.messageVide || 'Ce champ est obligatoire.';
            err.classList.add('visible');
            champ.focus();
            return;
          }
          if (typeof o.verifier === 'function') {
            bOui.disabled = true;
            const avant = bOui.textContent;
            bOui.textContent = 'Vérification…';
            let verdict;
            try { verdict = await o.verifier(v); }
            catch (e) { verdict = (e && e.message) || 'Vérification impossible.'; }
            bOui.disabled = false;
            bOui.textContent = avant;
            if (verdict !== true) {
              const err = fond.querySelector('#uiErr');
              err.textContent = typeof verdict === 'string' ? verdict : 'Valeur incorrecte.';
              err.classList.add('visible');
              if (champ) { champ.value = ''; champ.focus(); }
              return;
            }
          }
          finir(v);
          return;
        }
        finir(true);
      }

      bOui.addEventListener('click', valider);
      if (bNon) bNon.addEventListener('click', () => finir(false));
      /* Appui hors de la boîte = annuler (comme une feuille du bas). */
      fond.addEventListener('click', ev => { if (ev.target === fond) finir(false); });
      if (champ) setTimeout(() => champ.focus(), 220);
      else setTimeout(() => { try { bOui.focus(); } catch (e) {} }, 220);
    });
  }

  /** Ferme la fenêtre ouverte (annulation). */
  function fermer() {
    if (!ouvert) return;
    const f = ouvert;
    ouvert = null;
    try { f.remove(); } catch (e) {}
  }

  /* ---------- Raccourcis ---------- */

  /** Message d'information. Renvoie une promesse résolue au clic. */
  function alerter(opts) {
    const o = typeof opts === 'string' ? { texte: opts } : (opts || {});
    return ouvrir({
      titre: o.titre || 'Information',
      texte: o.texte || '',
      icone: o.icone || 'circle-info',
      ton: o.ton || 'primaire',
      okText: o.okText || 'Compris',
      annuler: false
    });
  }

  /** Question oui / non. Renvoie true ou false. */
  function confirmer(opts) {
    const o = typeof opts === 'string' ? { texte: opts } : (opts || {});
    return ouvrir({
      titre: o.titre || 'Confirmation',
      texte: o.texte || '',
      icone: o.icone || (o.danger ? 'triangle-exclamation' : 'circle-question'),
      ton: o.danger ? 'danger' : 'primaire',
      okText: o.okText || 'Confirmer',
      annulerText: o.annulerText || 'Annuler'
    }).then(v => v === true);
  }

  /** Demande une valeur (mot de passe par défaut). Renvoie la valeur ou null. */
  function demander(opts) {
    const o = opts || {};
    return ouvrir({
      titre: o.titre || 'Mot de passe',
      texte: o.texte || '',
      icone: o.icone || 'lock',
      champ: o.champ || 'password',
      placeholder: o.placeholder || 'Votre mot de passe',
      messageVide: o.messageVide || 'Saisissez votre mot de passe.',
      okText: o.okText || 'Afficher',
      verifier: o.verifier
    });
  }

  /* ============================================================
     BOUTON RETOUR DU TÉLÉPHONE

     Problème signalé : « un simple retour ferme l'application ».
     Sur Android, le bouton retour quitte la page quand rien n'est
     empilé dans l'historique.

     Solution : chaque écran, chaque fenêtre et chaque assistant
     « pousse » une entrée dans l'historique. Le retour dépile donc
     normalement, au lieu de quitter.

     Le premier appui sur l'accueil affiche une petite question au
     lieu de tout fermer, comme le veulent les applications mobiles.
     ============================================================ */
  const Retour = (function () {
    let pile = [];              /* { nom, fermer } du plus ancien au plus récent */
    let arme = false;           /* une entrée d'historique est-elle posée ? */
    let surAccueil = null;      /* fonction appelée quand on est déjà à l'accueil */

    function pousser(nom, fermer) {
      /* On évite les doublons : réappuyer sur le même écran n'empile rien. */
      if (pile.length && pile[pile.length - 1].nom === nom) return;
      pile.push({ nom: nom, fermer: fermer });
      if (!arme) {
        arme = true;
        try { history.pushState({ halid: pile.length }, ''); } catch (e) {}
      }
    }

    function retirer(nom) {
      /* Fermeture volontaire (bouton X, valider…) : on enlève l'entrée. */
      const avant = pile.length;
      pile = pile.filter(e => e.nom !== nom);
      if (arme && pile.length < avant) {
        arme = pile.length > 0;
        /* On consomme l'entrée posée, sans déclencher notre propre retour. */
        try {
          if (!arme) history.back();
          else history.replaceState({ halid: pile.length }, '');
        } catch (e) {}
      }
    }

    function vider() {
      pile = [];
      arme = false;
    }

    /** Prévient que l'on est sur l'accueil : le retour proposera de sortir. */
    function definirAccueil(fn) { surAccueil = fn; }

    function installer() {
      window.addEventListener('popstate', async () => {
        /* 1. Une fenêtre de l'application est ouverte ? On la ferme. */
        if (window.UI && window.UI.estOuverte && window.UI.estOuverte()) {
          window.UI.fermer();
          try { history.pushState({ halid: pile.length || 0 }, ''); } catch (e) {}
          arme = true;
          return;
        }
        /* 2. Une fenêtre Bootstrap est ouverte ? On la ferme. */
        const modaleOuverte = document.querySelector('.modal.show');
        if (modaleOuverte) {
          try {
            if (window.bootstrap && bootstrap.Modal) {
              const m = bootstrap.Modal.getInstance(modaleOuverte) || new bootstrap.Modal(modaleOuverte);
              m.hide();
            } else { modaleOuverte.classList.remove('show'); }
          } catch (e) {}
          try { history.pushState({ halid: pile.length || 0 }, ''); } catch (e) {}
          arme = true;
          return;
        }
        /* 3. Un écran empilé ? On revient à l'écran précédent. */
        const dernier = pile.pop();
        if (dernier) {
          arme = pile.length > 0;
          try { if (dernier.fermer) dernier.fermer(true); } catch (e) {}
          if (arme) { try { history.pushState({ halid: pile.length }, ''); } catch (e) {} }
          return;
        }
        /* 4. Nous sommes à l'accueil : on demande confirmation au lieu de
              fermer brutalement l'application. */
        if (typeof surAccueil === 'function') {
          arme = true;
          try { history.pushState({ halid: 0 }, ''); } catch (e) {}
          surAccueil();
          return;
        }
        arme = false;
      });
    }

    return { pousser, retirer, vider, installer, definirAccueil, taille: () => pile.length };
  })();

  window.UI = {
    alert: alerter,
    confirm: confirmer,
    demander: demander,
    ouvrir: ouvrir,
    fermer: fermer,
    /* Remplacements directs, pour le code qui attendait les fenêtres du
       navigateur : `UI.alert('...')`, `await UI.confirm('...')`. */
    estOuverte: () => !!ouvert,
    retour: Retour
  };

  /* Le guetteur de retour s'installe dès que la page est prête. */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', Retour.installer);
  } else {
    Retour.installer();
  }
})();

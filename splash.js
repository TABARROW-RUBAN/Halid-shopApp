/* ============================================================
   HALID SHOP — splash.js
   Gère l'écran de démarrage et le mode « application installée ».
   Chargé en tête de chaque page, avant tout autre script.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 1. Mode application (plein écran) ---------- */
  function matches(media) {
    try {
      return !!(window.matchMedia && window.matchMedia(media).matches);
    } catch (e) { return false; }
  }

  function isStandalone() {
    try {
      return (
        matches('(display-mode: standalone)') ||
        matches('(display-mode: fullscreen)') ||
        matches('(display-mode: minimal-ui)') ||
        window.navigator.standalone === true // iOS
      );
    } catch (e) { return false; }
  }

  function markStandalone() {
    try {
      if (isStandalone()) document.documentElement.classList.add('pwa-standalone');
    } catch (e) { /* sans effet : ce n'est qu'une amélioration visuelle */ }
  }

  /* ---------- 2. Masquer le splash ---------- */
  let hidden = false;
  function hideSplash() {
    if (hidden) return;
    const el = document.getElementById('splash');
    if (!el) { hidden = true; return; }
    hidden = true;
    el.classList.add('hide');
    // Retiré du DOM après la transition pour ne pas gêner les clics.
    setTimeout(() => el.remove(), 500);
  }

  /* Filet de sécurité : si la base met trop de temps, on n'enferme
     jamais l'utilisateur sur un écran de chargement figé. */
  const MAX_SPLASH_MS = 12000;
  setTimeout(hideSplash, MAX_SPLASH_MS);

  /* ---------- 3. Enregistrement du service worker ---------- */
  function registerSW() {
    try {
      if (!('serviceWorker' in navigator)) return;
      // Sur file:// l'enregistrement échoue systématiquement : on l'ignore.
      if (location.protocol === 'file:') return;
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(err => {
          console.warn('Service worker non enregistré :', err);
        });
      });
    } catch (e) { /* le SW est une optimisation, jamais un prérequis */ }
  }

  markStandalone();
  registerSW();

  // Masquage immédiat si la page était déjà chargée (cache / retour arrière)
  if (document.readyState === 'complete') setTimeout(hideSplash, 60);

  /* ============================================================
     4. INSTALLATION DE L'APPLICATION (PWA)
     Chrome exige d'intercepter `beforeinstallprompt` et de déclencher
     l'installation depuis un geste de l'utilisateur. Sans ce code,
     « Installer l'application » peut rester bloqué sur « installation
     en cours… » et ne rien faire.
     ============================================================ */
  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', e => {
    // Empêche la mini-barre automatique de Chrome : on affiche la nôtre.
    e.preventDefault();
    deferredPrompt = e;
    showInstallBanner();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    removeInstallBanner();
    try { localStorage.setItem('halid_installed', '1'); } catch (err) {}
  });

  function installBannerEl() { return document.getElementById('installBanner'); }

  function removeInstallBanner() {
    const el = installBannerEl();
    if (el) el.remove();
  }

  function alreadyInstalledOrRefused() {
    try {
      if (localStorage.getItem('halid_install_dismissed') === '1') return true;
      if (localStorage.getItem('halid_installed') === '1') return true;
    } catch (e) {}
    return isStandalone();
  }

  function showInstallBanner() {
    if (alreadyInstalledOrRefused()) return;
    if (installBannerEl()) return;

    const el = document.createElement('div');
    el.id = 'installBanner';
    el.innerHTML =
      '<div class="ib-inner">' +
      '<img src="image/icon-192.png" alt="">' +
      '<div class="ib-text">' +
      '<b>Installer Halid Shop</b>' +
      '<span>Accès direct, plein écran, sans barre du navigateur</span>' +
      '</div>' +
      '<button class="ib-yes" type="button">Installer</button>' +
      '<button class="ib-no" type="button" aria-label="Plus tard">✕</button>' +
      '</div>';

    document.body.appendChild(el);

    el.querySelector('.ib-yes').addEventListener('click', async () => {
      if (!deferredPrompt) { removeInstallBanner(); return showIosHint(); }
      deferredPrompt.prompt();
      try {
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          try { localStorage.setItem('halid_installed', '1'); } catch (e) {}
        } else {
          try { localStorage.setItem('halid_install_dismissed', '1'); } catch (e) {}
        }
      } catch (e) { console.warn('Installation :', e); }
      deferredPrompt = null;
      removeInstallBanner();
    });

    el.querySelector('.ib-no').addEventListener('click', () => {
      try { localStorage.setItem('halid_install_dismissed', '1'); } catch (e) {}
      removeInstallBanner();
    });
  }

  /* iOS / Safari n'a pas `beforeinstallprompt` : on explique la marche à suivre. */
  function showIosHint() {
    const el = document.createElement('div');
    el.id = 'installBanner';
    el.innerHTML =
      '<div class="ib-inner ib-ios">' +
      '<div class="ib-text"><b>Installer sur iPhone</b>' +
      '<span>Appuyez sur <strong>Partager</strong> ⬆️ puis <strong>« Sur l\'écran d\'accueil »</strong>.</span></div>' +
      '<button class="ib-no" type="button" aria-label="Fermer">✕</button></div>';
    document.body.appendChild(el);
    el.querySelector('.ib-no').addEventListener('click', () => el.remove());
  }

  /* Déclenchement manuel (bouton dans le profil, par exemple). */
  async function promptInstall() {
    if (isStandalone()) return { ok: false, reason: 'already-installed' };
    if (!deferredPrompt) return { ok: false, reason: 'unavailable' };
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    removeInstallBanner();
    return { ok: true, accepted: !!(choice && choice.outcome === 'accepted') };
  }

  /* ============================================================
     5. BLOCAGE DU ZOOM
     `user-scalable=no` suffit sur Android, mais Safari sur iPhone
     l'ignore : il faut aussi bloquer les gestes à deux doigts et le
     double-tap. Sans cela l'écran se déforme et l'interface devient
     inutilisable.
     ============================================================ */
  function blockZoom() {
    // Gestes de pincement iOS
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(evt => {
      document.addEventListener(evt, e => e.preventDefault(), { passive: false });
    });

    // Défilement élastique de la page qui déclenche le zoom sur iOS
    document.addEventListener('touchmove', e => {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    }, { passive: false });

    // Double-tap : on l'annule (mais pas sur un champ de saisie)
    let lastTap = 0;
    document.addEventListener('touchend', e => {
      const now = Date.now();
      if (now - lastTap < 300) {
        const t = e.target;
        const tag = t && t.tagName ? t.tagName.toLowerCase() : '';
        if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
          e.preventDefault();
        }
      }
      lastTap = now;
    }, { passive: false });

    // Safari desktop : Cmd/Ctrl + molette
    document.addEventListener('wheel', e => {
      if (e.ctrlKey) e.preventDefault();
    }, { passive: false });
  }

  try { blockZoom(); } catch (e) { /* le zoom est un confort, jamais un blocage */ }

  window.HalidSplash = {
    hide: hideSplash,
    isVisible: () => !hidden,
    isStandalone,
    canInstall: () => !!deferredPrompt,
    promptInstall,
    showInstallBanner,
    /** À appeler quand l'application est réellement prête. */
    ready() { hideSplash(); }
  };
})();

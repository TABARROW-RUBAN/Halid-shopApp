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

  window.HalidSplash = {
    hide: hideSplash,
    isStandalone,
    /** À appeler quand l'application est réellement prête. */
    ready() { hideSplash(); }
  };
})();

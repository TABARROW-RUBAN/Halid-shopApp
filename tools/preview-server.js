#!/usr/bin/env node
/* ============================================================
   HALID SHOP — serveur de prévisualisation local
   ------------------------------------------------------------
   Sert l'application en statique pour la prévisualisation Arena.

   Pourquoi ne pas utiliser `python3 -m http.server` :
     - il ne gère pas correctement `vendor/js/sql-wasm.wasm`
       quand le type MIME n'est pas reconnu, ce qui casse le
       chargement de la base locale ;
     - il ne renvoie pas d'en-têtes `no-store`, si bien que le
       navigateur peut réutiliser un ancien fichier JS après une
       correction — très déroutant pendant la mise au point.

   Ici :
     - types MIME explicites (dont .wasm) ;
     - `Cache-Control: no-store` sur tout, pour toujours voir la
       dernière version du code ;
     - le service worker est neutralisé en local : sans cela il
       resservirait d'anciens fichiers et masquerait les
       corrections ;
     - écoute sur 0.0.0.0 pour être accessible depuis l'aperçu.
   ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'Service-Worker-Allowed': '/'
  }, headers || {}));
  res.end(body);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    return send(res, 400, 'Requête invalide');
  }

  /* Neutralisation du service worker en local : il mettrait en cache
     d'anciens fichiers et l'on croirait que les corrections ne prennent
     pas effet. En production (GitHub Pages), il reste actif. */
  if (pathname === '/sw.js') {
    return send(res, 200,
      '/* service worker désactivé en prévisualisation locale */\n' +
      'self.addEventListener("install", () => self.skipWaiting());\n' +
      'self.addEventListener("activate", async () => {\n' +
      '  const keys = await caches.keys();\n' +
      '  await Promise.all(keys.map(k => caches.delete(k)));\n' +
      '  await self.clients.claim();\n' +
      '  const cs = await self.clients.matchAll({ type: "window" });\n' +
      '  cs.forEach(c => c.navigate(c.url));\n' +
      '});\n' +
      'self.addEventListener("fetch", e => e.respondWith(fetch(e.request, { cache: "no-store" })));\n',
      { 'Content-Type': TYPES['.js'] });
  }

  if (pathname === '/') pathname = '/index.html';

  /* Empêche toute sortie de l'arborescence du projet. */
  const cible = path.resolve(ROOT, '.' + pathname);
  if (!cible.startsWith(ROOT + path.sep) && cible !== ROOT) {
    return send(res, 403, 'Accès refusé');
  }

  fs.stat(cible, (err, st) => {
    if (err || !st.isFile()) {
      /* Repli sur la page de connexion pour une adresse inconnue. */
      const repli = path.join(ROOT, 'index.html');
      return fs.readFile(repli, (e2, data) => {
        if (e2) return send(res, 404, 'Introuvable');
        send(res, 404, data, { 'Content-Type': TYPES['.html'] });
      });
    }

    const ext = path.extname(cible).toLowerCase();
    const type = TYPES[ext] || 'application/octet-stream';

    fs.readFile(cible, (e2, data) => {
      if (e2) return send(res, 500, 'Lecture impossible');
      send(res, 200, data, {
        'Content-Type': type,
        'Content-Length': data.length
      });
    });
  });
});

server.listen(PORT, HOST, () => {
  console.log('Halid Shop — prévisualisation');
  console.log('  dossier : ' + ROOT);
  console.log('  adresse : http://' + HOST + ':' + PORT + '/');
  console.log('  index   : http://' + HOST + ':' + PORT + '/index.html');
  console.log('  app     : http://' + HOST + ':' + PORT + '/app.html');
  console.log('  (cache désactivé, service worker neutralisé)');
});

server.on('error', err => {
  if (err && err.code === 'EADDRINUSE') {
    console.error('Le port ' + PORT + ' est déjà utilisé.');
  } else {
    console.error('Erreur du serveur :', err && err.message);
  }
  process.exit(1);
});

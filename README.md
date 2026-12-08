# Halid Shop — application de gestion

Application web (PWA, fonctionne hors-ligne) pour gérer **deux boutiques** :
**Shop Bulongo** (maison mère) et **Shop Mutwanga** (succursale).

> Les deux boutiques appartiennent au même propriétaire : elles partagent la
> même base de données, mais **chaque boutique a ses propres rapports, son
> propre chiffre d'affaires et sa propre caisse**.

---

## Fonctionnalités

| Module | Détail |
|---|---|
| **Rapports** | Assistant en étapes : rapport *Unités* (stock, ventes, valeur) et *Airtel Money* (espèces, crédits, SIM, commissions). Brouillon sauvegardé automatiquement, photo de preuve. |
| **Boutiques** | Chaque compte est rattaché à Bulongo ou Mutwanga. Les rapports, montants et la caisse sont filtrés par boutique. |
| **Transferts d'unités** | Sortie d'unités de Bulongo (maison mère) vers Mutwanga, avec quantité, valeur unitaire et justification. Remplace la simple note dans « Observation ». |
| **Finance / Caisse** | Entrées et sorties tracées (personnel, actionnaires/patron, approvisionnement, transport, loyer…), avec motif obligatoire, solde et répartition par catégorie. |
| **PDF** | Rapports journalier, hebdomadaire ou sur une période choisie. Le PDF porte le nom de l'auteur, la boutique d'origine et un bloc de validation. |
| **Paiements nominatifs** | Salaires, actionnaires (patron), primes et avances : le **bénéficiaire est obligatoire**. Total par personne dans le PDF. |
| **Manquants & pertes** | Déclaration des unités / argent manquants avec **justification obligatoire**, cause et responsable. |
| **Notifications** | Chaque rapport, sortie de caisse, transfert ou manquant crée une notification pour les administrateurs. |
| **Comptes & droits** | Rôles (super admin, admin, travailleur) et permissions fines, dont `generate_pdf` et `manage_finance`. |
| **Navigation** | Barre du bas **sur téléphone uniquement** ; barre latérale sur ordinateur (à partir de 992 px). |
| **Splash screen** | Écran de démarrage avec logo, fermé dès que la base est prête (filet de sécurité à 12 s). |
| **Installation mobile** | PWA installable : icône propre, ouverture **sans barre d'adresse** une fois installée. |

---

## Logos

Les deux logos sources sont `image/logorouge.jpg` et `image/logoblanche.jpg`.
Toutes les icônes et déclinaisons en sont dérivées par un script — aucun visuel
n'est dessiné à la main :

```bash
python3 tools/build-images.py     # nécessite pillow + numpy
```

Si un logo change : remplacer le fichier dans `image/`, puis relancer le script.

## Démarrage

Aucune installation, aucune compilation. L'application est un site statique.

```bash
# depuis le dossier du projet
python3 -m http.server 8080
# puis ouvrir http://localhost:8080
```

> ⚠️ **Ne pas ouvrir `index.html` par double-clic** (`file://`) : les service
> workers et IndexedDB exigent un vrai serveur HTTP.

### Installer sur le téléphone

- **Android / Chrome** : menu ⋮ → « Installer l'application »
- **iOS / Safari** : Partager → « Sur l'écran d'accueil »

Une fois installée, l'app s'ouvre en plein écran, sans barre d'adresse, avec
l'icône « H » et un écran de démarrage.

> La disparition de la barre d'adresse est décidée par le navigateur et
> n'arrive **que si l'application est installée**. Ouverte dans un simple
> onglet, la barre reste visible — c'est aussi le cas de Facebook.

### Premier compte

Au tout premier lancement, un compte **admin suprême** est créé automatiquement :

- **Identifiant :** `TABARROW RUBAN`
- **Mot de passe :** `tabarrow2005`

Il est demandé de **changer ce mot de passe dès la première connexion**
(`must_change_password = 1`). Fais-le immédiatement : ce mot de passe est
présent en clair dans le code source.

---

## Structure des fichiers

```
index.html          Connexion + changement de mot de passe (1ère connexion)
app.html            Espace administrateur (tableau de bord, rapports, caisse,
                    transferts, notifications, comptes)
worker.html         Espace travailleur (saisie de rapports, ses rapports)
db.js               Cœur de données SQLite (sql.js) + persistance IndexedDB
                    → auth, boutiques, caisse, transferts, notifications
report-wizard.js    Assistant de saisie des rapports (partagé)
pdf.js              Génération des PDF (period / daily / list)
app.js              Logique de l'espace administrateur
styles.css          Styles partagés + navigation responsive + splash
splash.js           Écran de démarrage + détection du mode application
sw.js               Service worker (hors-ligne)
manifest.json       Manifeste PWA
image/              Logos du propriétaire (logorouge.jpg, logoblanche.jpg)
                    + toutes les icônes dérivées
tools/build-images.py  Régénère les icônes depuis les 2 logos sources
docs/               Documentation
```

---

## Technologie

- **Base de données :** SQLite compilé en WebAssembly (`sql.js`), persisté dans
  IndexedDB. Entièrement côté navigateur, aucune donnée envoyée sur un serveur.
- **UI :** Bootstrap 5, Font Awesome, CSS maison.
- **PDF :** jsPDF.

### Limites à connaître

- Les données vivent **dans le navigateur de chaque appareil**. Elles ne se
  synchronisent pas entre deux téléphones. Utilise
  **Profil → Sauvegarder la base (.sqlite)** pour faire une sauvegarde.
- Le contrôle des droits s'exécute côté client : quelqu'un qui modifierait le
  code pourrait contourner les permissions. C'est acceptable pour un usage
  interne de confiance, pas pour un site public.

---

## Documentation

- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — ce qui a été corrigé et ajouté
- [`docs/GUIDE-UTILISATION.md`](docs/GUIDE-UTILISATION.md) — mode d'emploi par rôle
  (installation mobile, paiements nominatifs, manquants)
- [`docs/apercu-navigation.html`](docs/apercu-navigation.html) — comparatif visuel
  de la navigation téléphone / ordinateur
- [`docs/apercu-splash.html`](docs/apercu-splash.html) — aperçu de l'écran de démarrage

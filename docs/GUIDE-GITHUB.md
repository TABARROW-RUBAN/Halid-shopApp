# Comment retrouver ton projet sur GitHub

Guide simple, sans jargon.

---

## Le problème (et pourquoi ce n'était pas de ta faute)

Tu avais bien créé le projet **Halid-shopApp** sur GitHub. Mais tout mon travail
restait sur un espace de travail séparé — je ne l'avais **jamais envoyé** vers
GitHub. Ta page affichait donc seulement :

```
Initial commit
README.md     ← 2 lignes : « C'est une application web »
```

C'est maintenant corrigé : tout est envoyé et fusionné.

---

## Où voir ton code maintenant

### Étape 1 — Ouvre ton projet
1. Va sur **https://github.com/TABARROW-RUBAN/Halid-shopApp**
2. Tu es sur la branche `main` (c'est la branche principale).

### Étape 2 — Regarde la liste des fichiers
La page d'accueil affiche maintenant **15 entrées** :

| Nom | C'est quoi |
|---|---|
| `index.html` | La page de connexion |
| `app.html` | L'écran principal (tableau de bord, rapports, caisse) |
| `worker.html` | L'écran des travailleurs |
| `db.js` | Le cœur : accès aux données |
| `app.js` | La logique de l'application |
| `pdf.js` | La génération des PDF |
| `report-wizard.js` | L'assistant de saisie des rapports |
| `splash.js` | L'écran de démarrage |
| `styles.css` | L'apparence |
| `sw.js` | Fonctionnement hors-ligne |
| `manifest.json` | Réglages d'installation sur téléphone |
| `image/` | **Dossier** — tes logos et toutes les icônes |
| `docs/` | **Dossier** — la documentation |
| `tools/` | **Dossier** — le script des images |
| `README.md` | La page d'accueil du projet |

> Les dossiers sont cliquables. Clique sur `image/` pour voir tes logos,
> sur `docs/` pour lire la documentation.

### Étape 3 — Voir le code d'un fichier
Clique sur n'importe quel fichier (`app.js` par exemple) : le code s'affiche
dans le navigateur.

### Étape 4 — Télécharger tout le projet
Bouton vert **`< > Code`** → **Download ZIP**.
Tu obtiens un dossier compressé avec tous les fichiers.

---

## Les mots de GitHub, expliqués

| Mot | Ce que ça veut dire |
|---|---|
| **Repository** (dépôt) | Le projet. Ici : `Halid-shopApp` |
| **main** | La branche principale. C'est ce que tout le monde voit par défaut |
| **Branch** (branche) | Une copie de travail. J'ai travaillé sur `arena/5afe71d8-halid-shopapp`, puis fusionné dans `main` |
| **Commit** | Un enregistrement daté des modifications, avec un message |
| **Pull request** (PR) | Une demande de fusion d'une branche vers `main`. La n°1 a servi à intégrer tout le travail |
| **Merge** | La fusion. C'est fait : `main` contient tout |

### Ce que tu verras dans l'onglet « Pull requests »
La PR **#1** apparaîtra comme **Merged** (violet). C'est normal et c'est bon
signe : ça veut dire que le travail a été intégré.

### Ne cherche pas dans « Actions »
Cet onglet sert aux tests automatiques. Il est vide, c'est normal : ce projet
n'en a pas encore.

---

## Ce que j'ai fait exactement

```
add9195  Initial commit          ← ton projet d'origine (README seul)
1337031  Application complète    ← tout le travail (46 fichiers)
0e72431  Merge pull request #1   ← fusion dans main
```

L'ordre se lit de haut en bas : ton projet de départ, puis tout ce qui a été
ajouté, puis la fusion.

---

## Important : où vit l'application *en vrai*

GitHub sert à **stocker et partager le code**. Ce n'est **pas** un serveur qui
fait tourner l'application. Si tu ouvres le lien GitHub sur ton téléphone, tu
verras le code, pas l'application en fonctionnement.

Pour **utiliser** l'application :

1. Télécharge le projet (**Code → Download ZIP**), ou récupère le dossier depuis
   VS Code.
2. Ouvre un terminal dans ce dossier et lance :
   ```bash
   python3 -m http.server 8080
   ```
3. Ouvre **http://localhost:8080** dans ton navigateur.

> ⚠️ Ne double-clique pas sur `index.html` : ça ne fonctionne pas
> (le navigateur bloque la base de données en mode fichier).

### Pour la mettre en ligne et l'utiliser partout
GitHub peut **héberger** un site gratuitement, avec **GitHub Pages** :

1. Sur ton projet : onglet **Settings**
2. Dans le menu de gauche : **Pages**
3. Sous « Source », choisis **Deploy from a branch**
4. Branch : **main**, dossier : **/ (root)**
5. **Save**

Après une à deux minutes, ton application sera en ligne à une adresse du type :

```
https://tabarrow-ruban.github.io/halid-shopapp/
```

Tu pourras l'ouvrir depuis n'importe quel téléphone et l'installer.
Dis-le-moi si tu veux que je vérifie que tout fonctionne à cette adresse.

---

## Si tu modifies le code dans VS Code

Pense à envoyer tes changements, sinon GitHub ne les verra pas. Dans VS Code :

1. Onglet **Source Control** (icône de branche, à gauche)
2. Écris un message, par exemple « correction du bouton PDF »
3. Clique **✓ Commit**
4. Clique **Sync Changes** (ou **Push**)

C'est exactement ce que j'ai fait pour ton travail.

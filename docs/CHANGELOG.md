# Journal des modifications

## Version 23 — décembre 2026

### SYNCHRONISATION : le « nouvel appareil à 0 donnée » est corrigé

**La cause réelle.** L'application décidait qu'un appareil était « neuf » en
comptant les **comptes** (`users <= 1`). Or un appareil qui avait créé deux
comptes avant de se connecter n'était plus considéré comme neuf : il refusait
de récupérer la base en ligne et affichait **0 partout**. C'était exactement
le défaut signalé.

Corrigé sur trois plans :

1. **« Vide » ne compte plus que les données de gestion** (rapports, caisses,
   transferts, manquants). Les comptes n'en sont pas : celui qui n'a rien
   saisi doit toujours pouvoir récupérer le travail des autres.
2. **Deux traitements distincts** :
   - appareil **sans saisie** → il reçoit une copie exacte de la base en ligne ;
   - appareil qui a **déjà des saisies** → il **fusionne** (rien n'est perdu
     ni d'un côté ni de l'autre).
3. **Garantie avant connexion** : la base en ligne est récupérée *avant* de
   vérifier l'identifiant, donc plus jamais « identifiant introuvable » alors
   que le compte existe. Et au retour du réseau, un appareil ouvert hors ligne
   se remplit tout seul.

De plus, l'application **synchronise et redessine les écrans dès l'ouverture**,
avant d'afficher des chiffres : un appareil ne montre plus 0 puis les bonnes
valeurs.

### Les écrans de l'administrateur voient les DEUX boutiques

Un manquant déclaré à Mutwanga restait **invisible** pour l'admin suprême de
Bulongo, alors qu'il venait d'arriver par la synchronisation. Rien ne
manquait dans les données : c'est **l'affichage** qui filtrait.

- Manquants et Caisse : nouvel option « **Toutes les boutiques** » pour les
  administrateurs ;
- les totaux additionnent les deux boutiques.

### Notifications : suppression pour soi, sélection, et clic qui fonctionne

- **Appui simple** → ouvre ce que la notification concerne (la fiche du
  rapport, la Caisse, les Manquants, les Comptes).
- **Appui long** (ou **clic droit** sur ordinateur) → entre en sélection, une
  ou plusieurs notifications, puis **Supprimer**.
- **« Tout sélectionner »** et **« Tout supprimer »**.
- La suppression est **locale** : elle disparaît chez vous, **elle reste chez
  les autres**. Vérifié par les tests.

**Un vrai bug corrigé ici** : la fonction qui ouvre la fiche
(`ouvrirCibleNotification`) avait disparu lors d'une refonte. Appuyer sur une
notification levait une erreur silencieuse — **rien ne s'ouvrait**. C'était
exactement le « ça ne ramène toujours pas au bon endroit ».

### Formulaire de compte : plus rien de grisé

Pour un administrateur, les permissions étaient rendues **grises** sans
explication : l'écran paraissait cassé. Désormais :

- **travailleur** → boutique + permissions visibles, avec une phrase qui
  explique son rôle ;
- **administrateur** → boutique et permissions **masquées**, remplacées par
  « Un administrateur a **toutes les permissions** : rien à cocher ».

### Tailles de police uniformes dans l'assistant de rapport

L'assistant utilisait une **police différente** de l'application et des
tailles incohérentes (0,68 / 0,7 / 0,72 / 1,15 / 1,35 rem). Corrigé :
même police que le reste de l'application, base 16 px, et une échelle
cohérente. Les champs héritent de la police.

### Robustesse : plus de plantage au démarrage sans réseau

Une coupure réseau faisait remonter une exception au milieu du démarrage et
laissait l'appareil à moitié initialisé. La récupération en ligne renvoie
maintenant un résultat propre : l'application continue avec ce qu'elle a.

### Contrôle fichier par fichier

Analyse syntaxique réelle (pas une recherche de texte) de `db.js`, `cloud.js`,
`app.js`, `report-wizard.js`, `splash.js`, `pdf.js` :

- **fonctions appelées mais jamais définies** : 0 (c'est ainsi que le bug du
  clic a été trouvé) ;
- **identifiants lus mais jamais déclarés** : 0 ;
- **éléments du DOM manipulés mais absents** : 0 ;
- **pièges de compatibilité mobile** (lookbehind, `.at()`, `.flat()`,
  `replaceAll`) : **aucun** ;
- écritures en base non attendues : **aucune**.

### Tests — 450/450

| Suite | Résultat |
|---|---|
| **Endurance** : 40 cycles de synchronisation alternés, rien perdu ni doublé | **5/5** |
| **Tous les écrans** : un téléphone neuf qui ouvre l'app reçoit tout et chaque écran l'affiche (accueil, rapports, caisse, manquants, comptes, notifications) | **13/13** |
| **Appareil neuf** : page de connexion, démarrage, fusion sans perte | **16/16** |
| **Notifications (interface)** : clic qui ouvre le rapport, suppression locale, sélection multiple | **18/18** |
| **Formulaire et polices** | **17/17** |
| Synchronisation exhaustive | **21/21** |
| Suppression de compte (données + interface) | **34/34** |
| Notifications (données) | **12/12** |
| Parcours complet | **8/8** |
| Visibilité et boutiques | **15/15** |
| Audit complet | **116 vérifications** |
| 17 autres suites | **184/184** |

---

## Version 22 — décembre 2026

### Supprimer définitivement un compte (super admin)

Dans **Comptes → Gérer** une fiche, un bouton rouge
« **Supprimer définitivement ce compte** » est disponible pour
l'administrateur suprême.

**Double confirmation** avant d'agir : la première nomme le compte et explique
les conséquences, la seconde demande une dernière vérification. L'action est
irréversible.

Ce qui se passe :

- le compte **disparaît de la liste** sur tous les appareils ;
- il **ne peut plus se connecter** — le message dit « Ce compte a été
  supprimé » et non « identifiant introuvable » ;
- son **nom d'utilisateur est libéré** : « jean » peut être réattribué à
  quelqu'un d'autre ;
- son mot de passe et sa photo sont effacés ;
- une notification annonce la suppression sur tous les appareils.

### L'historique est conservé par défaut

Les rapports, caisses et manquants de la personne **restent consultables** et
gardent son nom, marqué « (compte supprimé) ». C'est volontaire : effacer la
trace rendrait impossible de savoir qui a fait quoi — exactement ce que
l'application doit garantir.

Une case à cocher, **décochée par défaut** et écrite en rouge, permet de
demander l'effacement complet : « Effacer aussi tout son historique ». Dans ce
cas les rapports et opérations disparaissent et **les totaux de caisse
changent** — la confirmation le dit explicitement.

### Protections

- **L'administrateur suprême ne peut pas être supprimé** : c'est lui qui garde
  le contrôle de l'application.
- **Nul ne peut supprimer son propre compte** : sinon un administrateur se
  verrouillerait dehors.
- Un administrateur de boutique **ne voit pas** le bouton de suppression.
- Le bouton n'apparaît pas non plus sur la fiche de l'admin suprême.

### Une suppression ne peut jamais être annulée

C'est le point délicat : un autre appareil qui n'était pas au courant possède
encore une version **active** du compte. Trois garanties ont été ajoutées :

1. la fusion des comptes se fait maintenant par **identité stable** (`uid`) et
   non par nom d'utilisateur — or la suppression libère justement ce nom ;
2. elle retrouve aussi la **trace de suppression** (`supprime_<identifiant>_<n>`),
   ce qui permet de reconnaître la même personne ;
3. une règle explicite : **une version active ne peut jamais écraser une
   suppression**. Le compte ne revient pas.

### Tests — 398/398

| Suite | Résultat |
|---|---|
| **Suppression (données)** : protections, marque, libération du nom, effacement du mot de passe et de la photo, historique conservé, connexion refusée, propagation à un 2ᵉ appareil, **appareil en retard qui ne fait pas revenir le compte**, effacement complet de l'historique, réattribution de l'identifiant | **22/22** |
| **Suppression (interface réelle)** : bouton visible pour le supreme, deux confirmations, disparition de la liste, bouton caché pour un admin simple | **12/12** |
| Synchronisation exhaustive | **21/21** |
| Notifications | **12/12** |
| Parcours complet avec clic | **8/8** |
| Visibilité et boutiques | **15/15** |
| Audit complet | **116 vérifications** |
| 16 autres suites | **192/192** |

---

## Version 21 — décembre 2026

### TOUT le monde voit TOUT

**Rapports.** Un rapport, quel que soit son auteur, est désormais visible par
tous les comptes, sur toutes les boutiques. Avant, un travailleur ne voyait
que **ses propres** rapports : il ne pouvait donc jamais voir ce que faisait
l'administrateur ni ses collègues. C'est la cause directe du « les rapports
ne s'affichent pas partout ». Seul l'admin suprême avait la vision complète.

La page des travailleurs (`worker.html`) est alignée : elle affiche les
rapports de la boutique, plus seulement les siens.

**Notifications.** Toute action produit maintenant une notification visible
sur **chaque appareil** :

| Action | Notification | Mène vers |
|---|---|---|
| Rapport soumis | « Nouveau rapport » + auteur + boutique | **la fiche du rapport** |
| Transfert d'unités | « Transfert d'unités » + quantité + sens | Caisse |
| Entrée de caisse | « Entrée de caisse » + motif | Caisse |
| Sortie de caisse | « Sortie de caisse » + bénéficiaire | Caisse |
| Manquant déclaré | « Manquant déclaré » + motif | Manquants |
| Compte créé / modifié | « Compte créé » + rôle + boutique | Comptes |

Avant, les notifications étaient marquées « pour les administrateurs » : les
travailleurs ne voyaient **rien**. Désormais elles sont adressées à tous.

### Appuyer sur une notification vous emmène au bon endroit

Le clic menait nulle part : il ne faisait que marquer comme lu. Maintenant :

- une notification de rapport porte la **référence stable** du rapport
  (`reports:<uid>`) et le clic **ouvre directement sa fiche**, avec le détail,
  la photo et le bouton PDF — sur n'importe quel appareil ;
- les autres notifications ouvrent leur page (Caisse, Manquants, Comptes) ;
- si le rapport n'est pas encore arrivé sur cet appareil, un message clair
  le dit au lieu de rester silencieux.

### Notifications système (téléphone)

L'application demande maintenant l'autorisation d'afficher des notifications,
une seule fois, sans forcer. Passées par le service worker, elles préviennent
**même application fermée** : « tel a fait un rapport ». Un clic sur cette
notification ouvre l'application sur la bonne fiche.

### Libellés

- Le tableau de bord dit « **Rapports Airtel Money** » (et non « Airtel »).
- Les noms courts des types de rapport sont ajoutés.

### Logique des boutiques

Trois défauts corrigés :

1. **La caisse et les manquants d'un travailleur de Mutwanga partaient sur
   Bulongo** si le formulaire n'était pas touché. Désormais, un travailleur
   est **verrouillé sur sa boutique** ; seuls les administrateurs choisissent.
2. **La liste des transferts ne contenait qu'une seule boutique** de chaque
   côté : impossible d'inverser le sens. Corrigé, les deux listes contiennent
   les deux boutiques.
3. **Un transfert part toujours de la boutique où l'on se trouve** : un
   responsable de Mutwanga ne peut plus envoyer « depuis Bulongo » par
   inadvertance.

### Tests — 362/362

| Suite | Résultat |
|---|---|
| **Synchronisation exhaustive** : tout modifier sur A, tout vérifier sur B (comptes, noms, photos, boutiques, rapports, transferts, caisse avec bénéficiaires, manquants justifiés, notifications), solde de caisse identique, aucun doublon après 3 synchros | **21/21** |
| **Notifications** : visibles par tous, chaque action notifie, liens corrects, lecture individuelle | **12/12** |
| **Parcours complet** (jsdom, app réelle) : le travailleur publie → l'admin reçoit → il clique → **la fiche du bon rapport s'ouvre** | **8/8** |
| **Visibilité et boutiques** : un travailleur voit le rapport de l'admin, libellés Airtel Money, boutique verrouillée, sens des transferts | **15/15** |
| Rapports anciens | **10/10** |
| Écran des rapports | **9/9** |
| Reproduction exacte du téléphone | **13/13** |
| Application réelle ouverte | **15/15** |
| Audit complet | **116 vérifications** |
| 13 autres suites | **145/145** |

---

## Version 20 — décembre 2026

### « Mes anciens rapports n'apparaissent pas »

Trois causes distinctes, toutes corrigées.

**1. Le filtre cachait les anciens rapports.** L'écran des rapports s'ouvrait
sur **« Aujourd'hui »**. Un rapport de la semaine dernière était bien enregistré
et bien synchronisé, mais invisible. La liste affichait « Aucun rapport sur
cette période », ce qui laissait croire à une perte de données.

Maintenant :
- un bandeau annonce « **N rapports au total, M affichés** sur la période
  choisie. Appuyez sur **Tout** pour voir les autres. » ;
- quand la période ne montre rien, un bouton **Voir tout** apparaît
  directement dans la liste ;
- le tableau de bord précise qu'il ne compte que le jour même.

**2. Les lignes anciennes n'avaient pas d'identifiant.** Une ligne créée avant
la version 19 (ou reçue d'un appareil pas encore à jour) montait au serveur
**sans `uid`** et n'en recevait jamais : elle restait identifiée par son seul
contenu, ce qui est fragile. Une marque du propriétaire est désormais attribuée
systématiquement avant chaque publication (`buildFullPack`).

**3. Un rapport corrigé sur un ancien rapport se propage.** Vérifié : une
correction sur un rapport de juin arrive sur les autres appareils sans créer
de doublon.

### Tests — 308/308

Nouveaux tests dans cette version :

| Suite | Résultat |
|---|---|
| **Rapports anciens** : faits avant la mise à jour, sans identifiant ; montée au serveur, réception par l'admin, retour vers le travailleur, appareil neuf, correction | **10/10** |
| **Écran des rapports ouvert pour de vrai** (jsdom) : admin suprême voit les rapports de toutes les boutiques et de toutes les dates, bandeau d'information, bouton « Tout », travailleur ne voit que les siens | **9/9** |
| Reproduction exacte du téléphone | **13/13** |
| Application réelle ouverte | **15/15** |
| Audit complet des fichiers | **116 vérifications** |
| Autres suites (13) | **145/145** |
| **TOTAL** | **308/308** |

### Ce qui est vérifié noir sur blanc

- Un travailleur fait un rapport → il apparaît chez l'admin et chez l'admin
  suprême, **toutes boutiques confondues**.
- Un admin fait un rapport → l'admin suprême le voit.
- Un rapport **ancien** (juin) est visible, et l'admin y accède par « Tout ».
- Un appareil **neuf** reçoit **tous** les rapports, anciens et récents.
- Aucun doublon après plusieurs synchronisations.
- Un travailleur ne voit que **ses** rapports.

---

## Version 19 — décembre 2026

### Le bug qui bloquait TOUT : « Maximum call stack size exceeded »

C'est LA cause des cinq heures de recherche. Le message affiché sur le
téléphone du propriétaire était la clé.

**Ce qui se passait** : pour transmettre une photo, l'application convertissait
l'image entière en texte **en un seul appel**. Chaque octet occupe une place
dans la pile d'appels ; au-delà de ~65 000 octets, JavaScript abandonne :
`Maximum call stack size exceeded`.

**Conséquence exacte** : la lecture du serveur fonctionnait (le diagnostic était
vert !), mais **toute publication échouait** dès qu'un compte avait une photo de
profil. C'est pourquoi seul l'AJOUT de comptes sans photo semblait passer.

**Correction** : conversion par blocs de 8 192 octets. Testé jusqu'à 900 Ko.

### Trois autres bugs, trouvés par les nouveaux tests

1. **Les photos n'étaient pas reconnues comme images.**
   Le test `v instanceof Uint8Array` échoue quand l'objet vient d'un autre
   contexte JavaScript : l'image partait alors sous forme d'objet vide et était
   perdue **silencieusement**. Remplacé par `estBinaire()` + `versUint8()`, qui
   reconnaissent un tableau d'octets quelle que soit son origine.

2. **Plusieurs saisies identiques le même jour n'en donnaient qu'une.**
   Trois trajets, même boutique, même date, même catégorie : une seule ligne
   arrivait chez l'autre appareil. La clé naturelle était trop large.

3. **Une correction était vue comme une nouvelle ligne.**
   Les lignes étaient identifiées par leur contenu — or le contenu change
   justement quand on le corrige. Une caisse modifiée apparaissait donc en
   double au lieu d'être mise à jour.

### Identité stable des lignes (`uid`)

Chaque ligne reçoit maintenant un identifiant **qui ne change jamais**, même
quand la ligne est modifiée. C'est ce qui rend la synchronisation des
modifications fiable :

- une ligne connue est **mise à jour**, pas dupliquée ;
- une ligne nouvelle est **ajoutée** ;
- rien n'est jamais perdu.

`uid` est attribué automatiquement à toutes les lignes existantes au démarrage,
et à chaque nouvelle ligne.

### Adresse du serveur inscrite dans le code

La base réelle du propriétaire est maintenant connue et **inscrite en dur** :
`https://halidi-shop-default-rtdb.firebaseio.com`.

Plus aucune réparation à faire, ni pour le propriétaire ni pour ses
travailleurs. En cas d'échec, l'application essaie automatiquement les autres
adresses connues (`FALLBACK_URLS`, `recupererAdresse`) : un changement
d'adresse Firebase ne rend plus l'application muette.

### Suppression de photo

« Supprimer la photo » se propage désormais ; auparavant l'ancienne photo
revenait de l'autre appareil. Une image absente n'efface plus une image
existante, mais une suppression volontaire est bien transmise (`@efface`).

### Tests — 173/173

Nouveaux tests construits sur les données RÉELLES du propriétaire :

| Suite | Résultat |
|---|---|
| Reproduction exacte du téléphone (5 comptes, photos 150 Ko, 2 rapports, 3 synchronisations) | **13/13** |
| Application réelle ouverte (vrais fichiers, vraies fonctions) | **15/15** |
| Données lourdes (photos 300 et 400 Ko, 11 saisies, 3ᵉ appareil) | **17/17** |
| Profil (nom, photo 350 Ko octet pour octet, suppression) | **5/5** |
| Audit complet (syntaxe, cache, ressources, tables, uid, adresse, cadence) | **116 vérifications** |
| Synchronisation complète | **29/29** |
| Toute modification | **20/20** |
| Scénario 3 appareils | **9/9** |
| Remise à zéro | **11/11** |
| Latence réelle sans bouton | **6/6** |
| Recherche de la base | **9/9** |
| Diagnostic | **7/7** |
| Nom d'équipe | **5/5** |
| Pages réelles (application + connexion) | **27/27** |
| **TOTAL** | **173/173** |

---

## Version 18 — décembre 2026

### TOUTE modification se synchronise, en moins d'une seconde, sans aucun bouton

**Réclamation** : « seulement un compte créé s'affiche partout ; moi je veux que
TOUTE modification ait une conséquence partout, automatiquement ».

Le propriétaire avait raison. **Quatre verrous** empêchaient les modifications
de circuler — le simple AJOUT passait, tout le reste non.

**Verrou 1 — l'empreinte de publication ne surveillait presque rien.**
`publishSnapshot()` comparait le NOMBRE de lignes et les identifiants des
comptes. Renommer un compte, changer sa boutique, corriger un rapport : rien
ne changeait. L'appareil se croyait à jour et **ne publiait jamais**.
→ L'empreinte porte maintenant sur le **contenu complet** de toutes les tables.

**Verrou 2 — la signature d'un rapport ne retenait que la LONGUEUR du contenu.**
Passer de `{"units":60}` à `{"units":99}` ne changeait pas la signature : la
ligne était vue comme « déjà connue » et la correction disparaissait.
→ La signature porte sur le **contenu réel**, colonne par colonne.

**Verrou 3 — la fusion ignorait toute ligne déjà présente.**
Une correction de montant, un motif de caisse changé, un rapport réédité
n'arrivaient **jamais** ailleurs.
→ La fusion rapproche la ligne par sa **clé naturelle** puis applique la
version la plus récente. Un doublon ambigu (deux caisses identiques le même
jour) ne fait plus perdre de ligne.

**Verrou 4 — l'appareil publiait AVANT de fusionner.**
Un appareil en retard écrasait le serveur avec sa version incomplète : les
saisies des autres **disparaissaient**.
→ **Fusion d'abord, publication ensuite.** Grâce aux horodatages, la fusion ne
peut plus écraser une version plus récente.

### Horodatage automatique

`updated_at` est désormais ajouté **automatiquement** à toute mise à jour et à
toute insertion, sur toutes les tables synchronisées (`avecHorodatage`). Aucune
partie de l'application ne peut plus oublier de dater une modification.

### Cadence continue

- Sondage du serveur toutes les **500 ms** (au lieu de 20 s).
- Publication **immédiate** dès qu'une écriture a lieu (au lieu de 8 s).
- La temporisation anti-martèlement ne bloque plus un contenu réellement
  modifié.

### Garde-fou

Un appareil **réellement nu** (au plus le compte administrateur, aucune donnée)
ne publie jamais : il ne peut donc plus effacer la base de travail des autres.

### Mesures réelles (sans aucun bouton)

| Modification | Arrivée sur l'autre appareil |
|---|---|
| Changement de nom | **509 ms** |
| Changement de boutique | **505 ms** |
| Blocage de compte | **202 ms** |
| Nouveau rapport | **304 ms** |
| Sortie de caisse | **504 ms** |
| Manquant | **503 ms** |

### Tests

| Suite | Résultat |
|---|---|
| **Toute modification** (nom, rôle, boutique, permissions, blocage, mot de passe, rapport, rapport corrigé, caisse, caisse corrigée, manquant, transfert, sens inverse, 3ᵉ appareil) | **20/20** |
| **Latence réelle** (aucun appel manuel) | **6/6** |
| Synchronisation complète | **29/29** |
| Scénario réel (3 appareils) | **9/9** |
| Remise à zéro | **11/11** |
| Recherche de la base | **9/9** |
| Diagnostic | **7/7** |
| Application, page réelle | **15/15** |
| Connexion, page réelle | **12/12** |
| Nom d'équipe | **5/5** |
| **Total** | **123/123** |

---

## Version 17 — décembre 2026

### Écran blanc sur téléphone : corrigé

La page s'ouvrait sur du vide. Deux causes réelles, trouvées par un test qui
ouvre vraiment la page dans un navigateur simulé :

1. **Un seul identifiant absent du HTML faisait tomber toute la page.**
   `$()` renvoyait `null` et l'affectation `$('x').onclick = …` levait une
   erreur dans `init()` : plus rien ne s'affichait, sans message. L'accès aux
   éléments est désormais **tolérant** (objet inerte) et l'oubli est signalé
   dans la console.
2. **Base initialisée deux fois en parallèle** → `UNIQUE constraint failed:
   users.username` → démarrage interrompu. `initDB()` possède maintenant un
   **verrou** (`initEnCours`) et le compte administrateur est créé avec
   `INSERT OR IGNORE`.

Ajouté aussi : un **chien de garde** qui vérifie après 6 s que quelque chose
est réellement affiché. Si l'écran est vide ou coincé derrière le démarrage,
il affiche un **écran de secours** avec la cause et deux boutons (Recharger,
Réinitialiser cet appareil). Plus jamais de page blanche muette.

### Bouton « Repartir de zéro »

Suite à une divergence constatée entre appareils, un effacement propre est
disponible : *Mon profil → « Repartir de zéro sur tous les appareils »*.
`DELETE` sur `/halid` uniquement (jamais ailleurs), puis republication de la
base de l'appareil. Les autres appareils adoptent cette base à leur prochaine
ouverture. **Aucune donnée locale n'est supprimée.**

### Page de connexion

- L'erreur d'initialisation affiche désormais **la cause réelle** au lieu de
  « vérifiez votre connexion ».
- `showError` ne casse plus si un identifiant manque, et `Element.animate`
  n'est plus supposé présent.

### Tests « vraie page »

Nouvelle suite qui charge `index.html` et `app.html` dans un DOM réel
(jsdom), exécute les scripts dans l'ordre du HTML et vérifie que la page
s'affiche. C'est ce test qui a révélé les deux bugs ci-dessus.

| Suite | Résultat |
|---|---|
| Application, page réelle (jsdom) | **15/15** |
| Connexion, page réelle (jsdom) | **12/12** |
| Remise à zéro (3 appareils) | **11/11** |
| Recherche de la base | **9/9** |
| Diagnostic | **7/7** |
| Scénario réel | **9/9** |
| Synchronisation complète | **29/29** |
| Nom d'équipe | **5/5** |
| Non-régression métier | **8/8** |
| **Total** | **97/97** |

---

## Version 16 — décembre 2026

### Réparation automatique de la connexion

Le diagnostic a révélé la cause exacte : **`https://halid-shop-halid-shop.firebaseio.com` renvoie 404**. Cette base n'existe pas — le nom du projet Firebase du propriétaire est différent de celui inscrit dans le code.

Jusqu'ici, une seule ligne du code était à changer, mais le propriétaire ne pouvait pas le faire lui-même. L'application s'en charge maintenant.

**Nouveau bouton : *Mon profil → « Réparer la connexion »*.**

Le propriétaire entre **une seule information** : le nom du projet Firebase (celui affiché dans la console, par exemple `halid-shop-abc12`). L'application :

1. construit toutes les adresses plausibles (`candidatesFor`) — avec ou sans préfixe `halid-shop-`, sur `firebaseio.com`, `firebasedatabase.app` et les régions courantes ;
2. les teste réellement en **lecture et en écriture** (`probeUrl`), car une base en lecture seule ne sert à rien ;
3. retient la première qui répond (`findBase`) ;
4. l'enregistre **sur l'appareil**, où elle devient prioritaire sur celle du code ;
5. relance immédiatement la synchronisation et recharge l'application.

Une adresse complète peut aussi être collée : elle est testée telle quelle.

### Messages d'erreur utiles

- Base inexistante → « Aucune base trouvée pour « nom » ».
- Base qui refuse → la marche à suivre exacte pour les règles Firebase.
- Base valide mais synchronisation en échec → l'erreur exacte.

### Tests

| Suite | Résultat |
|---|---|
| Recherche automatique (nom différent, survit au rechargement) | **9/9** |
| Diagnostic (base absente / refus / OK) | **7/7** |
| Scénario réel (nom modifié, compte créé, caisse) | **9/9** |
| Synchronisation complète | **29/29** |
| Nom d'équipe | **5/5** |
| Non-régression métier | **8/8** |

---

## Version 15 — décembre 2026

### La synchronisation échouait en SILENCE : c'est corrigé

**Symptôme** : deux appareils avec des comptes totalement différents, comme
deux applications séparées. Aucun message d'erreur, donc impossible de
diagnostiquer.

**Cause racine** : une réponse **HTTP 404** à l'écriture était traitée comme
« case encore vide, c'est normal ». Or un 404 à l'écriture signifie que **la
base n'existe pas à cette adresse** — typiquement parce que le nom de la base
ne correspond pas à celui inscrit dans le code (`BUILT_IN_URL`). L'application
croyait avoir publié ; elle n'écrivait nulle part.

Firebase a également changé le format des adresses : les bases récentes
utilisent `<nom>.firebasedatabase.app` et non `<nom>.firebaseio.com`.

**Corrections** :
- Un 404 en écriture lève désormais une erreur explicite (`BASE_INTROUVABLE`).
- **Nouveau diagnostic** : *Mon profil → « Voir l'état de la connexion »*.
  Il affiche l'adresse utilisée, le statut de lecture, le statut d'écriture,
  le contenu réel du serveur et celui de l'appareil. Un échec devient enfin
  lisible.
- Diagnostic testé sur trois mondes : base inexistante, base qui refuse
  (règles), base fonctionnelle.

### Changement de nom personnel mal synchronisé

« Modifier mon nom » écrivait dans la base sans horodater la modification :
la fusion ne pouvait pas savoir que c'était la version la plus récente.
`updated_at` est maintenant renseigné (`app.js`).

### Tests

| Suite | Résultat |
|---|---|
| Diagnostic (base inexistante / refus / OK) | **7/7** |
| Scénario réel (nom modifié, compte créé, caisse) | **9/9** |
| Synchronisation complète | **29/29** |
| Nom d'équipe | **5/5** |
| Non-régression métier | **8/8** |

---

## Version 14 — décembre 2026

### Les modifications de compte se synchronisent enfin

**Symptôme signalé** : « je change le nom du compte, ça ne change pas sur le
2e appareil ; j'ajoute un compte, il n'est pas reconnu ailleurs ».

**Cause** : lors de la fusion, un compte déjà présent localement était
**ignoré**, même si sa version distante était plus récente. Seules les
créations passaient. Les colonnes `updated_at` / `deleted_at` manquaient, il
était donc impossible de savoir quelle version était la plus récente.

**Correction** :
- Colonnes `updated_at` et `deleted_at` ajoutées à `users` (migration
  automatique).
- Chaque modification de compte est horodatée : nom, rôle, boutique,
  permissions, mot de passe, blocage/déblocage.
- À la fusion, la version la plus récente gagne (`db.js`, bloc `users`).
- Un compte créé ou modifié est publié **immédiatement**, sans attendre.

### La synchronisation ne dépend plus de l'ouverture de session

**Symptôme signalé** : « 2 espaces différents, 2 applications différentes ».

**Cause** : la synchronisation automatique ne démarrait qu'**après une
connexion réussie**, et seulement toutes les 90 secondes. Un appareil resté
sur l'écran de connexion ne publiait et ne recevait **rien**.

**Correction** :
- `scheduleSync()` : toute écriture (rapport, caisse, transfert, manquant,
  compte) déclenche une publication, regroupée sur 8 secondes.
- `dbRun()` et `dbRunAndSave()` préviennent la synchronisation
  (`notifyDataChanged`), donc **aucune saisie n'est oubliée**.
- Cadence portée de 90 s à **20 s**.
- Resynchronisation au retour au premier plan (`visibilitychange`) et au
  focus de la fenêtre — indispensable sur mobile, où les minuteurs sont
  gelés en arrière-plan.

### Tests

| Suite | Résultat |
|---|---|
| **Scénario réel** (nom modifié, compte créé, caisse saisie, 3e appareil) | **9/9** |
| Synchronisation complète (neuf, bidirectionnel, anti-perte) | **29/29** |
| Nom d'équipe | **5/5** |
| Non-régression métier | **8/8** |

---

## Version 13 — décembre 2026

### Zéro réglage : l'application connaît son serveur

C'était la demande de fond, et elle est maintenant satisfaite.

**Avant** : il fallait coller une adresse, puis un nom d'équipe, sur chaque
appareil. Aucune application normale ne fonctionne comme ça.

**Maintenant** : l'adresse du serveur est **inscrite dans le code**
(`BUILT_IN_URL` dans `cloud.js`), exactement comme WhatsApp connaît ses
serveurs. Le comportement devient :

1. On ouvre l'application — sur **n'importe quel appareil**, même tout neuf.
2. Elle se relie toute seule et récupère les comptes existants, en silence.
3. On saisit **identifiant + mot de passe**. C'est tout.

Aucun panneau de réglage, aucun lien, aucun nom d'équipe à retenir.

### Ce qui a été retiré

- Le panneau « Synchroniser cet appareil » de l'écran de connexion.
- Les champs « nom d'équipe » et « adresse » (écran de connexion et profil).
- Le guide technique qui expliquait comment créer une base.
- Les boutons « se déconnecter de la synchronisation ».

La carte de **Mon profil** n'affiche plus que l'état : point vert / rouge,
dernière synchronisation, et un bouton « Synchroniser maintenant ».

### Sécurité : point à traiter

Cette simplification **ne règle pas** la sécurité. L'adresse du serveur est
désormais publique (elle est dans le code). Tant que la base reste en mode
« Test », **quiconque lit le code peut lire les données**.

La correction prévue : activer l'authentification anonyme Firebase et des
règles qui n'autorisent l'accès qu'aux appareils authentifiés. À faire avant
mise en production.

### Tests

| Suite | Résultat |
|---|---|
| Synchronisation complète (neuf, bidirectionnel, anti-perte) | **29/29** |
| Nom d'équipe (conservé pour compatibilité) | **5/5** |
| Non-régression métier | **8/8** |

---

## Version 12 — décembre 2026

### Plus de lien à coller : un simple « nom d'équipe »

Coller une adresse technique (`https://…firebasedatabase.app`) n'était pas
acceptable : aucune application normale ne demande ça. Le champ a disparu.

Il reste **un seul champ** : le **nom d'équipe** — un mot simple que le
propriétaire choisit lui-même (« halid-shop », « bulongo-mutwanga »…).
L'application construit elle-même l'adresse (`slugify` + `urlFromCode` dans
`cloud.js`). Le même nom écrit sur deux appareils, même avec des majuscules,
des accents ou des espaces différents, donne **exactement le même espace** :

| Saisie | Espace obtenu |
|---|---|
| `halid-shop` | `halid-shop` |
| `HALID SHOP` | `halid-shop` |
| `École Sainte-Marie` | `ecole-sainte-marie` |

### Administrateur = les deux boutiques

Règle métier corrigée : **il n'existe pas d'administrateur « de Bulongo » ou
« de Mutwanga »**. Un administrateur gère les deux boutiques ; seuls les
**travailleurs** sont rattachés à une boutique.

- Le choix du **rôle** est passé avant celui de la boutique.
- Le champ « boutique » est **masqué** dès que le rôle est « Administrateur »,
  remplacé par la mention « gère les deux boutiques ».
- Un administrateur reçoit automatiquement toutes les permissions.

### Tests

| Suite | Résultat |
|---|---|
| Nom d'équipe (même nom → même espace, accents, casse) | **5/5** |
| Appareil neuf → récupération → connexion | **28/28** |
| Non-régression métier | **8/8** |

---

## Version 11 — décembre 2026

### L'application ne dépend plus d'aucun serveur externe

L'application chargeait Bootstrap, Font Awesome, sql.js et jsPDF depuis des
CDN (jsDelivr, cdnjs). **Sans ces serveurs, rien ne fonctionnait** : ni mise
en page, ni icônes, ni base de données, ni PDF.

Tous les fichiers sont maintenant **dans l'application** (`vendor/`, 2,2 Mo) :
`vendor/css/bootstrap.min.css`, `vendor/js/sql-wasm.wasm`,
`vendor/fa/webfonts/…`, etc. Seul Firebase reste joignable, et uniquement
pour la synchronisation.

Conséquence : l'application s'installe et fonctionne **sans Internet**, et
elle ne dépend plus de la survie d'un service tiers.

### Bug corrigé : « Erreur de démarrage : refreshSyncCard is not defined »

La fonction `refreshSyncCard()` avait été écrite **à l'intérieur** de
`bind()`, donc invisible depuis le démarrage de l'application. Chaque
ouverture affichait une erreur. Le bloc de synchronisation a été remonté au
niveau du module et l'appel est protégé par `try/catch`.

### Bug grave corrigé : perte de données entre appareils

L'architecture « une case par appareil » était dangereuse : après chaque
envoi, les nouveautés étaient marquées comme « déjà envoyées », donc la case
restait vide. Un appareil qui ne se synchronisait pas assez vite **perdait
définitivement** les données déposées par l'autre.

L'architecture a été simplifiée : **la base complète en ligne est l'unique
référence**. Chaque synchronisation publie l'état complet (`PUT
/halid/snapshot`) et lit l'état complet. Aucune donnée ne peut plus
disparaître en silence, et le coût reste dérisoire (la base fait quelques
centaines de kilo-octets).

Une empreinte du contenu évite les écritures inutiles : si rien n'a changé
localement, le serveur n'est pas réécrit.

### Bug corrigé : la synchronisation pouvait se bloquer définitivement

Un indicateur `running` pouvait rester à `true`, après quoi **toute**
synchronisation suivante était refusée avec « déjà en cours ». Un appel
manuel (`force`) attend désormais son tour au lieu d'être rejeté.

### Tests

| Suite | Résultat |
|---|---|
| Appareil neuf → récupération → connexion | 28/28 |
| Synchronisation bidirectionnelle + anti-doublon | ✔ |
| Aucune perte : 3e appareil retrouve tout | ✔ |
| Garde-fous (pas d'écrasement, adresse invalide) | ✔ |
| Normalisation des tableaux Firebase | ✔ |
| Non-régression métier | 8/8 |

---

## Version 10 — décembre 2026

### Un appareil NEUF peut enfin se connecter avec un compte créé ailleurs

C'était le défaut de conception le plus grave des versions précédentes.

**Le problème.** La synchronisation ne démarrait qu'**après** la connexion.
Or sur un téléphone neuf, aucun compte n'existe : impossible de se connecter,
donc la synchronisation ne démarrait jamais. L'appareil restait bloqué sur
l'écran de connexion, obligé de recréer un Super admin et de changer de mot
de passe — sans jamais voir les données de l'autre appareil.

**La correction, en trois parties :**

1. **La base en ligne devient la référence** (`cloud.js` :
   `publishSnapshot` / `fetchSnapshot`). À chaque synchronisation,
   l'application publie la base **complète** dans l'espace en ligne.
2. **Amorçage d'un appareil neuf** (`bootstrapIfEmpty`, `replaceWithPack`).
   Si la base locale est **vide** et que la base en ligne contient des
   comptes, elle est téléchargée et remplace la base locale. Un appareil qui
   contient déjà des données **n'est jamais écrasé**.
3. **Le réglage se fait depuis l'écran de connexion** (`index.html`). Un
   panneau « Synchroniser cet appareil » permet de coller l'adresse et de
   récupérer les données **avant** de se connecter. Ensuite, la connexion
   normale fonctionne, avec le mot de passe choisi sur l'autre appareil.

La synchronisation est également relancée après chaque connexion réussie :
un compte créé à l'instant devient visible partout immédiatement.

### Bugs corrigés pendant le développement

- **Firebase transforme les tableaux en objets indexés** (`{"0": {...}}`).
  `pullMerge` transmettait ces objets à la fusion, qui attend un tableau :
  chaque paquet était silencieusement ignoré. `normalizePack()` reconstruit
  désormais les tableaux avant toute fusion.
- `replaceWithPack()` vide les tables **avant** de fusionner : sinon l'admin
  créé automatiquement sur l'appareil neuf bloquait l'arrivée des comptes de
  la base en ligne (la fusion rapproche les comptes par nom d'utilisateur).
- `syncDeviceId()` renvoyait la **ligne** SQL au lieu de la valeur, produisant
  un identifiant `[object Object]` (corrigé en version 9, vérifié ici).
- Coquille CSS (`color: #4a5costs`) dans le panneau de synchronisation.

### Tests

| Suite | Résultat |
|---|---|
| Appareil neuf → récupération → connexion | **23/23** |
| Synchronisation automatique (2 appareils, faux Firebase) | **20/20** |
| Fusion par fichier | **20/20** |
| Non-régression métier | **8/8** |

Le scénario testé est exactement celui décrit par le propriétaire : comptes
créés sur l'appareil A, appareil B vierge, connexion sur B avec l'identifiant
et le mot de passe de A, sans changement de mot de passe imposé.

---

## Version 9 — décembre 2026

### Synchronisation AUTOMATIQUE entre appareils

Le transfert manuel par fichier était trop lourd à l'usage. Il est remplacé
par une vraie synchronisation automatique.

**Fonctionnement** (`cloud.js`, nouveau) : l'application utilise un espace de
stockage en ligne gratuit (Firebase Realtime Database, sans carte bancaire)
comme boîte aux lettres commune.

- Chaque appareil dépose ses nouveautés dans **sa propre case**
  (`/halid/boxes/<APPAREIL>`), donc personne n'écrase personne.
- À la lecture, les données des autres appareils sont **fusionnées** avec
  `mergeSyncPack()` — la même logique éprouvée que pour le transfert par
  fichier.
- Les cases sont lues en **une seule requête** (`/halid/boxes.json`).
- Synchronisation au lancement, toutes les 90 s, au retour sur l'application
  et au retour du réseau. Un bouton permet de forcer.

**Ce qui n'est pas envoyé** : les mots de passe (seules des empreintes non
réversibles sont stockées) et les photos de profil (trop lourdes pour
l'offre gratuite).

**Interface** : une carte « Synchronisation » dans *Mon profil*, avec un
point d'état (vert / rouge / gris), le nombre d'appareils connectés, l'heure
de la dernière synchronisation, un bouton de synchronisation immédiate et un
bouton de déconnexion. L'ancien transfert par fichier reste disponible en
dessous, en secours.

### Bugs corrigés pendant le développement

- `syncDeviceId()` renvoyait la **ligne** SQL complète au lieu de la valeur :
  l'identifiant transmis devenait `[object Object]` et toutes les cases se
  seraient écrasées entre elles. Il lit maintenant `row.value` et vérifie que
  c'est bien un texte.
- `markSyncExported()` n'était pas exposé par `window.HalidDB`, ce qui
  faisait échouer chaque envoi.
- `mergeSyncPack()` a été extrait de `importSyncFile()` pour être réutilisé
  par le transfert par fichier **et** par la synchronisation automatique.

### Tests

- Synchronisation automatique : **20/20** sur deux bases sql.js séparées avec
  un faux serveur Firebase (échange dans les deux sens, absence de doublons,
  identifiant stable, mauvaises adresses rejetées avec message en français).
- Fusion par fichier : **20/20**.
- Non-régression métier : **8/8**.

⚠️ **Sécurité** : l'adresse de la base est le seul secret. Elle ne doit être
communiquée qu'aux appareils du propriétaire. Documenté dans
`docs/GUIDE-SYNCHRONISATION.md`.

---

## Version 8 — décembre 2026

### 1. Synchronisation entre appareils : elle FUSIONNE, elle n'écrase plus
La version précédente remplaçait la base : impossible de saisir des deux
côtés. Elle est remplacée par une vraie fusion à double sens.

- **Envoyer mes données à l'autre appareil** : télécharge un fichier
  `.halidsync` contenant seulement les **nouveautés** de cet appareil.
- **Recevoir les données de l'autre appareil** : ajoute au base locale ce qui
  manque, **sans jamais rien effacer**.

Points techniques :
- Chaque ligne est identifiée par une **signature métier** (boutique, date,
  type, montant…), pas par son `id` — les identifiants diffèrent d'un appareil
  à l'autre.
- Les comptes sont rapprochés par **nom d'utilisateur**, puis les rapports
  sont reliés au bon auteur grâce à une correspondance d'identifiants.
- Une table `sync_log` note ce qui a déjà été envoyé ou reçu : les fichiers
  restent petits et un appareil ne renvoie pas en écho ce qu'il vient de
  recevoir.
- Un import répété n'ajoute **aucun doublon**.
- Bug corrigé au passage : `insertRow` était déclarée `async` alors qu'elle est
  synchrone ; elle renvoyait une `Promise` à la place du nouvel identifiant, ce
  qui faisait échouer la liaison des rapports à leur auteur.

Tests : 20/20 sur deux bases séparées simulant deux appareils.

### 2. Zoom bloqué
`user-scalable=no` ajouté sur les trois pages, plus un blocage JavaScript des
gestes à deux doigts et du double-tap (Safari sur iPhone ignore l'attribut).
Les champs de saisie restent utilisables.

### 3. Fin de page cachée par la barre du bas
**Cause** : la règle `html.pwa-standalone body` fixait
`padding-bottom: env(safe-area-inset-bottom)`, ce qui **écrasait** la marge de
84 px prévue pour la barre. En mode application installée (donc exactement le
cas signalé), les derniers boutons passaient sous la barre.

**Correction** : la marge vaut maintenant `68px + zone gestuelle + 24px`, sur
`body` comme en mode application, et retombe à zéro sur ordinateur. La barre
elle-même mesure `68px + env(safe-area-inset-bottom)`.

---

## Version 7 — décembre 2026

Trois problèmes signalés après la mise en ligne, corrigés ici.

### 1. Installation sur téléphone qui ne finissait jamais
Le navigateur affichait « Installation en cours… » puis rien. La barre du
navigateur restait visible : l'application n'était jamais réellement installée.

**Cause** : l'application ne capturait pas l'événement `beforeinstallprompt`
que Chrome envoie quand une application est installable. Sans ce traitement,
Chrome ne propose pas la vraie installation ; il restait bloqué.

**Correction** (`splash.js`, `app.html`, `app.js`) :
- `beforeinstallprompt` est maintenant intercepté et mémorisé.
- Un bandeau « Installer » apparaît en bas de l'écran sur téléphone.
- Une ligne « Installer l'application » apparaît dans Mon profil.
- Après installation, `appinstalled` masque ces deux éléments.
- Sur iPhone (Safari ne permet pas l'installation automatique), une notice
  explique le chemin : Partager → « Sur l'écran d'accueil ».

### 2. Transfert de données entre deux appareils
L'application stocke tout **dans le navigateur de l'appareil** (base SQLite
gardée dans IndexedDB). Un téléphone et un ordinateur ont donc chacun leur
propre base : rien ne circule entre eux. C'est une limite de conception, pas
un bug — il faudrait un serveur pour synchroniser en temps réel.

En attendant, un transfert manuel est disponible dans **Mon profil** :
- *Exporter mes données (.sqlite)* : télécharge un fichier de sauvegarde.
- *Importer une sauvegarde* : remplace les données de l'appareil par le
  fichier choisi, après confirmation explicite.

L'import vérifie que le fichier est bien une base SQLite de l'application
(en-tête `SQLite format 3`, tables `users` et `reports` présentes) et refuse
tout le reste avec un message clair, plutôt que de casser les données.

### 3. Barre du bas trop chargée (super admin)
Sept boutons dans une barre de téléphone étaient illisibles et tronqués.
La barre affiche maintenant les **4 premiers** boutons plus un bouton
**« ⋯ »** aligné verticalement. Un appui sur « ⋯ » ouvre une feuille qui
monte depuis le bas de l'écran et contient les pages restantes.
Le bouton « ⋯ » s'allume quand la page courante est dans la feuille.
Sur ordinateur, la barre latérale continue d'afficher **toutes** les pages.

---

## Version 4 — décembre 2026

Cette version corrige des bugs bloquants, sécurise l'authentification et
ajoute les fonctionnalités demandées : boutiques, transferts d'unités,
caisse/finance, notifications et PDF.

---

## 1. Bugs corrigés (bloquants ou à risque)

### `db.js` — les index empêchaient le démarrage sur une ancienne base
Les index `idx_reports_shop` / `idx_reports_date` étaient déclarés dans le
script de création initial. Or `CREATE TABLE IF NOT EXISTS` ne modifie pas une
table existante : sur une base de l'ancienne version, la colonne `shop`
n'existait pas encore et la création de l'index levait
`no such column: shop`, ce qui **empêchait complètement l'application de
démarrer** après mise à jour.
→ Les index sont désormais créés dans `migrateSchema()`, après l'ajout des
colonnes manquantes.

### `db.js` — `cancel` : `new Notification()` non qualifié
`notify()` testait `window.Notification` mais instançait `new Notification(...)`
via la variable globale, ce qui échoue si l'environnement ne l'expose pas.
→ Utilise maintenant une référence locale `const N = window.Notification`.

### `index.html` — faille XSS stockée
Le toast de bienvenue injectait `full_name` via `innerHTML` :
`t.innerHTML = ...${msg}`. Un utilisateur pouvait nommer un compte
`<img src=x onerror=...>` et exécuter du code chez l'administrateur.
→ Le message est maintenant inséré avec `document.createTextNode()`.

### `db.js` — mot de passe par défaut jamais renouvelé
Le compte `TABARROW RUBAN` était créé avec `must_change_password = 0`,
donc le mot de passe présent en clair dans le code restait valide
indéfiniment.
→ Créé avec `must_change_password = 1`, changement imposé à la 1ère connexion.

### `sw.js` — fichiers manquants et cache périmé
La liste de cache référençait `guest.html` (inexistant), `image/logorouge.jpg`
et `image/icon-192.png` (absents), et ne contenait aucun des nouveaux fichiers.
→ Liste mise à jour, version de cache incrémentée (`v5`), chaque fichier mis en
cache indépendamment pour qu'un fichier absent ne bloque plus l'installation.

### `manifest.json` — fichier vide (0 octet)
Le manifeste était vide, donc l'application ne pouvait **pas** être installée
comme PWA.
→ Manifeste complet + icônes 192/512/maskable générées.

### `report-wizard.js` — PDF jamais réellement produit
`sw.js` mettait `jspdf` en cache, mais aucun fichier ne le chargeait et aucune
ligne de code n'appelait jsPDF. La fonctionnalité PDF n'existait pas.
→ Nouveau module `pdf.js` + chargement de jsPDF dans `app.html` et `worker.html`.

### Caractères invalides dans les PDF
`toLocaleString('fr-FR')` produit des espaces insécables fines, et le code
utilisait `−` (U+2212) et `→` (U+2192). Les polices standard de jsPDF ne les
gèrent pas : les montants s'affichaient `250 /000`, le signe moins devenait
`"`, la flèche devenait `!'`.
→ Normalisation systématique dans `pdf.js`.

---

## 2. Sécurité de l'authentification

| Avant | Après |
|---|---|
| SHA-256 simple, sel **fixe** identique pour tous | PBKDF2-SHA256, 150 000 itérations, **sel aléatoire par utilisateur** |
| Format stocké : hash seul | Format `v4$<sel>$<hash>` |
| — | Migration silencieuse des anciens hash au premier login réussi |

Les anciens comptes continuent de fonctionner : `verifyPassword()` détecte
l'ancien format, valide, puis réécrit le hash au nouveau format.

### `detail()` — absence de contrôle d'accès
`ReportWizard.detail(id)` charge un rapport par son identifiant sans vérifier
que l'utilisateur a le droit de le voir. Un travailleur pouvait donc ouvrir un
rapport d'une autre boutique en modifiant l'identifiant.
**→ Signalé, non corrigé** (voir « Reste à faire »).

---

## 3. Fonctionnalités ajoutées

### Boutiques (Bulongo / Mutwanga)
- Colonne `shop` sur `users` et `reports` (avec contrainte `CHECK`).
- Sélection obligatoire de la boutique à la création d'un compte.
- Filtre par boutique sur les rapports et sur la caisse.
- Tous les comptes/rapports existants sont rattachés à `bulongo` par défaut
  lors de la migration (aucune perte de données).

### Transferts d'unités
Nouvelle table `transfers` : boutique source, destination, type d'unité,
quantité, valeur unitaire, date et justification. Remplace la note libre dans
« Observation » par une donnée structurée, comptabilisée et imprimée dans le PDF.

### Finance / Caisse
Nouvelle table `cash_movements` (mouvements immuables pour la traçabilité) :
- **Entrées :** ventes, Airtel Money, rentrée depuis une autre boutique.
- **Sorties :** personnel, **actionnaires (patron)**, approvisionnement,
  transport, loyer, divers.
- Motif obligatoire, référence facultative, solde FCFA/USD, répartition par
  catégorie, filtre par boutique et par période.

### Notifications
La table existait mais n'était jamais utilisée. Désormais :
- une notification est créée à chaque **rapport**, **sortie/entrée de caisse**
  et **transfert** ;
- compteur de non-lues dans les deux navigations ;
- page dédiée, marquage lu/non-lu individuel ou global ;
- notification système du navigateur si la permission est accordée.

### PDF
`pdf.js` propose trois points d'entrée :
- `ShopPDF.period({...})` — journalier, hebdomadaire ou période libre ;
- `ShopPDF.daily({...})` — raccourci journalier ;
- `ShopPDF.list({...})` — liste tabulaire de rapports.

Chaque PDF contient : en-tête boutique, auteur, période, synthèse caisse,
mouvements, transferts, rapports saisis, bloc de validation et pagination.
Boutons **Voir** et **Télécharger** sur chaque ligne de rapport.

### Navigation responsive (demande principale)
- Téléphone : barre du bas, inchangée.
- Ordinateur (≥ 992 px) : **barre latérale**, la barre du bas est masquée.
- Une seule source de vérité (`buildNav()` dans `app.js`) alimente les deux
  menus, qui restent donc synchronisés.
- Contenu élargi sur grand écran (max 1120 px au lieu de 760 px).

### Permissions
Ajout de `generate_pdf` (générer/télécharger les PDF) et `manage_finance`
(caisse et transferts), comme demandé.

---

## 4. Améliorations diverses

- `styles.css` extrait les styles dupliqués de `app.html` et `worker.html`.
- Suppression de `maximum-scale=1, user-scalable=no` (accessibilité : bloquait
  le zoom).
- Bouton **Sauvegarder la base (.sqlite)** dans le profil.
- `dbRun` non attendu corrigé en `dbRunAndSave` sur les chemins d'écriture
  critiques (login, mot de passe).

---

## 5. Reste à faire (non traité dans cette version)

| Sujet | Fichier | Pourquoi |
|---|---|---|
| Contrôle d'accès dans `detail()` | `report-wizard.js` | Un utilisateur peut ouvrir un rapport qui n'est pas le sien en changeant l'identifiant. |
| Précision monétaire | `report-wizard.js` | Les montants sont en flottants (`0.1 + 0.2`). Pour de la comptabilité, stocker des entiers en centimes. |
| `num('1,500')` → `1.5` | `report-wizard.js` | Une saisie avec séparateur de milliers est mal interprétée. |
| Tests automatisés | — | Aucun test dans le dépôt. Les vérifications faites ici étaient manuelles. |
| Synchronisation multi-appareils | — | Les données restent locales au navigateur. Un backend serait nécessaire. |
| `dbRun` non attendu | `db.js` | Reste utilisé ailleurs ; une écriture perdue est possible si l'onglet ferme aussitôt. |

---

## Version 5 — décembre 2026

### 1. Identité visuelle & logos (nouveau)

Un jeu d'images complet remplace les fichiers manquants
(`image/logorouge.jpg` et `icon-192.png` n'existaient pas : le logo était
invisible partout).

| Emplacement | Fichier utilisé |
|---|---|
| Onglet du navigateur | `image/favicon.ico` (+ `icon-32.png`, `icon-192.png`) |
| Écran d'accueil iOS | `image/apple-touch-icon.png` |
| Icône installée Android/Chrome | `icon-192`, `icon-512`, `icon-maskable-*` |
| Barre d'en-tête (mobile) | `image/logo-horizontal-blanc.png` |
| Barre latérale (bureau) | `image/logo-mark.png` |
| Écran de connexion | `image/logo-mark.png` + `image/logo-horizontal.png` |
| Splash screen | `image/logo-mark.png` |

Le manifeste déclare désormais **12 icônes** (dont 2 « maskable » pour Android)
et 2 raccourcis d'application.

### 2. Splash screen (nouveau)

`styles.css` + `splash.js` + un bloc `#splash` dans les trois pages.

- Logo, nom, sous-titre et barre de progression sur fond rouge.
- Disparaît dès que la base est prête (`HalidSplash.ready()`).
- **Filet de sécurité à 12 s** : l'utilisateur ne peut jamais rester bloqué
  sur un écran de chargement figé.
- `splash.js` est volontairement défensif : si `matchMedia`, `serviceWorker` ou
  `navigator` sont indisponibles, rien ne plante et le splash se ferme quand même.

### 3. Comportement « vraie application » (nouveau)

Comme demandé (référence Facebook), l'application installée s'ouvre **sans la
barre d'adresse du navigateur** :

- `manifest.json` : `"display": "standalone"`, plus `display_override`.
- `splash.js` détecte le mode application (`display-mode: standalone` ou
  `navigator.standalone` sur iOS) et ajoute la classe `pwa-standalone`.
- `styles.css` : en mode autonome, le « rebond » élastique est désactivé,
  la sélection de texte est bloquée hors champs de saisie, et les zones
  d'encoche (`safe-area-inset`) sont respectées.

> À installer : Android/Chrome → menu ⋮ → « Installer l'application ».
> iOS/Safari → Partager → « Sur l'écran d'accueil ».
> Une fois installée, l'icône « H » apparaît et l'ouverture est plein écran.
> **C'est le navigateur qui décide** : sans installation, la barre d'adresse
> reste visible — aucune page web ne peut la masquer.

### 4. Paiements du personnel et des actionnaires traçables (nouveau)

C'était le manque principal du module finance. Chaque sortie d'argent vers une
personne est maintenant **nominative** :

- Nouvelles colonnes `beneficiary_type`, `beneficiary_name`,
  `beneficiary_user_id` dans `cash_movements`.
- Catégories concernées : `personnel`, `actionnaires`, `prime`, `avance`.
- **Le bénéficiaire est obligatoire** : `addCashMovement()` lève une erreur si
  le nom manque. Impossible d'enregistrer un salaire sans dire à qui.
- Champ avec **auto-complétion** : noms du personnel de la boutique pour un
  salaire, actionnaires déjà payés pour un dividende.
- Nouvelle fonction `paymentsByBeneficiary()` : total par personne et par
  catégorie sur une période.
- Le PDF contient une section **« Paiements au personnel et aux actionnaires »**.
- La notification nomme le bénéficiaire (`… → Jean Mukendi : 60 000 FCFA`).

### 5. Manquants et pertes (nouveau)

Nouvelle table `shortages` et nouvelle section **Manquants & pertes**.

- Type : unités manquantes, argent manquant, manquant Airtel Money.
- Champs : quantité **ou** montant selon le type, cause (vol, erreur de saisie,
  casse, perte, non justifié, inconnu), responsable, date.
- **La justification est obligatoire** et la quantité/le montant doivent être
  supérieurs à 0 — sinon l'enregistrement est refusé.
- Indicateurs : total unités manquantes, total FCFA, total USD, nombre de
  déclarations.
- Notification automatique + section dédiée dans le PDF.

### 6. Corrections apportées en cours de route

- `splash.js` : `matchMedia` non protégé pouvait empêcher la fermeture du
  splash. Toutes les API navigateur sont désormais entourées de `try/catch`.
- `index.html` : toast XSS déjà corrigé en v4 ; le logo de connexion utilisait
  encore le fichier supprimé `logorouge.png`.
- `sw.js` : version de cache `v6`, nouveaux fichiers ajoutés, aucune référence
  morte.

### 7. Tests exécutés

| Suite | Résultat |
|---|---|
| Logique caisse / bénéficiaires / manquants | 22/22 |
| Migration d'une base v3 | 15/15 |
| Génération PDF (2 pages, sections ajoutées) | OK |
| Syntaxe de tous les JS, ids HTML, images référencées | OK |

**Non testé :** rendu visuel réel — le téléchargement d'un navigateur headless
est bloqué dans cet environnement. Le CSS a été vérifié statiquement.

---

## Version 6 — logos du propriétaire

### Ce qui change

Les logos générés précédemment ont été **supprimés**. L'application utilise
maintenant **uniquement** les deux fichiers fournis par le propriétaire :

| Fichier source | Contenu | Usage |
|---|---|---|
| `image/logorouge.jpg` | logo blanc sur fond rouge `#E20010` (3508×3508) | icônes d'application, logo sur fond rouge |
| `image/logoblanche.jpg` | logo rouge sur fond blanc (3508×3508) | monogramme, favicon, logo sur fond clair |

Aucun visuel n'est dessiné : tout est recadré, détouré et redimensionné à
partir de ces deux fichiers.

### Images dérivées (générées par `tools/build-images.py`)

| Fichier | Source | Emplacement |
|---|---|---|
| `icon-48…512.png`, `apple-touch-icon.png` | ton fichier rouge, redimensionné | icône installée sur téléphone |
| `icon-maskable-192/512.png` | ton fichier rouge sur fond rouge, logo réduit à 74 % | icône Android (zone de sécurité) |
| `favicon.ico`, `favicon-16/32/48/64.png`, `icon-32.png` | glyphe de gauche de `logoblanche` | onglet du navigateur |
| `logo-mark.png` | monogramme, encre rouge | barre latérale, login |
| `logo-mark-blanc.png` | monogramme, encre blanche | splash screen |
| `logo-complet-blanc.png` | logo + texte, encre blanche | en-tête mobile |
| `logo-texte.png` | « HALiDI Shop » seul, encre rouge | écran de connexion |
| `logo-pdf.png` (340×160, 14 Ko) | monogramme blanc compressé | en-tête des PDF |

### Détourage

Les fonds étant unis (rouge ou blanc), le détourage se fait par distance de
couleur avec une rampe douce, ce qui conserve l'anticrénelage et évite les
bords crénelés.

### Pourquoi un glyphe pour le favicon

À 16 px, le monogramme complet devient illisible (le « S » et le « H »
fusionnent). Le glyphe de gauche, seul, reste identifiable. C'est toujours
**ton logo**, simplement recadré.

### Script reproductible

`tools/build-images.py` régénère toutes les images depuis les deux sources.
Si un logo change, il suffit de remplacer le fichier dans `image/` et de lancer :

```bash
python3 tools/build-images.py
```

### Corrections liées

- **PDF : 15 Mo → 229 Ko.** Le logo était inséré sans compression
  (PNG 2837 px). Un dérivé 340×160 est désormais utilisé.
- **PDF : chevauchement du logo et du nom de boutique.** L'en-tête a été
  restructurée : logo à gauche, boutique dessous, bande rouge portée à 34 mm.
- **Splash :** le logo blanc était posé sur une pastille blanche (invisible).
  La pastille est maintenant translucide.
- **Service worker** : version `v7`, références d'images mises à jour.
- **Manifeste** : couleurs alignées sur ton rouge `#E20010`, 12 icônes.

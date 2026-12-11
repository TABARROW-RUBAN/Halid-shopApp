# Journal des modifications

## Version 29 — 8 décembre 2026

### 1. Le nom d'un collègue modifié s'affiche maintenant partout

**La vraie cause du « ça ne s'affiche pas sur l'autre appareil »** : le
surveillant qui redessine l'écran comparait seulement MA fiche (mon nom, mon
rôle) et le NOMBRE de comptes. Renommer un collègue, changer ses droits ou le
bloquer ne changeait donc rien à ses yeux : l'écran « Comptes » gardait
l'ancien nom, alors que la base était à jour. Toutes les fiches entrent
désormais dans la comparaison (nom, identifiant, rôle, état, droits).

Autres corrections du même défaut :
- une modification reçue est comptée comme du nouveau (elle ne l'était pas) ;
- la synchronisation de fond passe de 500 ms à **400 ms** ;
- le surveillant vérifie aussi l'écran au retour de l'application
  (les téléphones endorment les minuteurs en arrière-plan).

### 2. L'assistant ne peut plus rester muet

**Cause trouvée** : la réponse était préparée dans un minuteur
(`setTimeout`), et la correction orthographique pouvait lever une erreur
avant tout garde-fou. Si le minuteur n'était pas honoré (onglet en
arrière-plan, économie d'énergie, téléphone lent), **les trois points
restaient à l'écran pour toujours** — exactement le symptôme signalé.

- Le moteur **ne peut plus lever d'exception** : tout est enveloppé, et un
  message de secours est toujours renvoyé.
- **Plus aucun minuteur** : la réponse s'écrit immédiatement.
- Chaque bouton est branché **séparément et protégé** : un échec sur l'un ne
  paralyse plus les autres (c'était pourquoi ⓘ ne réagissait pas).
- Le bouton d'envoi réagit aussi au **toucher** (pointerup), pas seulement au
  clic.
- Version **v30**, affichée dans l'en-tête.

### 3. « Tester l'application » — un contrôle qui ne dépend de rien

Nouveau bouton dans **Profil → Tester l'application**. Il affiche, dans une
fenêtre de l'application, ce qui marche et ce qui ne marche pas : version
installée, base de données, compte connecté, synchronisation, **assistant**,
barre du bas, écrans présents, mémoire de l'appareil. Il fonctionne même si
l'assistant est en panne — c'est un contrôle indépendant.

## Version 28 — 8 décembre 2026

### 1. Une modification s'affiche maintenant sur les autres appareils

Le défaut signalé — « je change un profil, j'ajoute un utilisateur… ça
n'affiche pas dans un autre appareil » — venait de TROIS causes, toutes
corrigées :

- **Seules les lignes AJOUTÉES étaient comptées comme du nouveau.** Modifier
  un compte (nom, rôle, permissions, mot de passe) ou renommer un profil
  n'ajoute aucune ligne : l'application recevait bien la donnée mais croyait
  qu'il n'y avait rien de neuf, et gardait l'ancienne valeur à l'écran.
  Les modifications comptent désormais comme des nouveautés.
- **Les comptes n'étaient pas comptés dans les mises à jour.** Ils le sont.
- **L'écran ne se rafraîchissait que sur certaines pages.** Un surveillant
  vérifie maintenant chaque seconde l'empreinte des données (nom, rôle,
  comptes, rapports, caisses, transferts, manquants) et redessine l'écran dès
  qu'elle change — sans jamais voler le curseur si vous êtes en train de
  taper. Il fonctionne même si la synchronisation, elle, ne dit rien.

### 2. On coche ce qu'un administrateur a le droit de faire

Avant, la liste des permissions disparaissait dès qu'on choisissait
« Administrateur » : un administrateur recevait forcément TOUT, comme le
super administrateur. Désormais :

- **Super administrateur** : tout, d'office (rien à cocher).
- **Administrateur** : exactement les cases cochées. Tout cocher = tout faire.
- **Travailleur** : exactement les cases cochées, une seule boutique.
- Un administrateur sans aucune case cochée reçoit tous les droits (pour ne
  pas bloquer les comptes créés avant cette version).

### 3. Accès rapide « Utilisateur »

Le bouton s'appelle désormais **Utilisateur** (au lieu de « Nouveau compte »),
et le formulaire s'ouvre vraiment du premier coup : l'écran s'affiche
d'abord, la fenêtre ensuite. Sur téléphone, il fallait auparavant ouvrir un
compte puis refermer le formulaire pour que le bouton fonctionne.

### 4. Assistant : la réponse ne peut plus manquer

- **La bulle d'attente devient la réponse.** Avant, on ajoutait trois points,
  puis on les remplaçait par une nouvelle bulle. Si cet ajout échouait, les
  points restaient à l'écran et aucune réponse n'apparaissait — exactement le
  « rond blanc qui réfléchit sans jamais répondre ». Il n'y a plus d'ajout
  après coup : la bulle déjà présente est remplie.
- **Écriture par deux chemins** (mise en forme, puis texte brut) : une bulle ne
  peut plus rester vide.
- **Bouton ⓘ Diagnostic** dans l'en-tête de l'assistant : il affiche la
  version, le navigateur, la taille d'écran, la dernière erreur et le résultat
  d'un vrai test de réponse. D'un coup d'œil, on sait ce qui se passe sur
  l'appareil.
- Version **v28** affichée dans l'en-tête de l'assistant.

## Version 27 — 8 décembre 2026

### Assistant : la réponse ne peut plus rester invisible

Le défaut signalé — « le chatbot reçoit les messages mais ne répond à aucune » —
venait de l'**affichage**, pas du calcul : la réponse était bien produite, mais
elle s'affichait **derrière le clavier du téléphone**. On voyait sa question,
puis plus rien. Quatre corrections :

1. **Le panneau suit le clavier.** Il s'ajuste maintenant à la partie réellement
   visible de l'écran, et la dernière réponse reste toujours à l'écran.
2. **Trois points respirants** (« écrit… ») entre la question et la réponse :
   on voit que l'assistant travaille au lieu de croire qu'il ne fait rien.
3. **Bouton « Envoyer » visible** avec le mot écrit, plus grand (46 px), et la
   touche Entrée du clavier est écoutée directement (certains téléphones ne
   déclenchent pas l'envoi du formulaire).
4. **Aucune panne silencieuse.** Si le calcul de la réponse échoue, un message
   explicatif s'affiche quand même — jamais de conversation figée.

Détails : champ de saisie à 16 px (empêche le zoom automatique du téléphone,
qui décalait tout l'écran), un seul envoi même en cas de double appui,
défilement répété (immédiat, puis après 80 et 300 ms) pour suivre l'ouverture
du clavier, et numéro de version « v27 » affiché dans l'en-tête de l'assistant
pour vérifier d'un coup d'œil que la nouvelle version est bien chargée.

## Version 26 — décembre 2026

### Audit complet : toutes les fonctionnalités vérifiées une par une

Rien n'a été laissé de côté. Chaque écran, chaque bouton, chaque formulaire a
été exercé sur de **vraies pages**, avec un serveur partagé entre plusieurs
appareils — exactement comme sur le terrain.

**Scénarios joués**
- **3 appareils sur le MÊME compte** : un rapport sur l'un, une caisse sur le
  deuxième, un transfert sur le troisième → tout arrive aux autres **tout
  seul**, sans aucun bouton.
- **4 puis 5 appareils sur le même compte** : saisies **simultanées**,
  3 tours de coupure de réseau, appareil neuf, appareil qui ferme et rouvre.
- **6 appareils, 4 comptes différents** : chaque personne saisit de son côté ;
  chaque rapport garde **son auteur**, sur tous les appareils.
- **40 opérations de caisse d'un coup**, **20 saisies hors ligne** puis retour
  du réseau.
- Connexion (bon mot de passe, mauvais mot de passe, identifiant inconnu),
  mot de passe temporaire, compte bloqué, compte supprimé.

**Résultat : 815 vérifications par passage, 4 passages complets,
0 échec (3 260 contrôles).**

### 4 nouveaux défauts graves trouvés et corrigés

Ces défauts étaient invisibles sur un seul appareil. Ils apparaissaient dès
qu'il y en avait plusieurs.

**1. Les rapports se multipliaient tout seuls.** Un seul rapport saisi
pouvait devenir **3, puis 8, 21, 55, 144…** en quelques secondes sur tous les
appareils. Cause : une ligne pouvait recevoir l'identité d'une autre, et
certaines manipulations créaient plusieurs lignes avec la même identité.
Chaque ligne a maintenant une identité **strictement unique**, garantie à
l'insertion comme à la fusion.

**2. Un rapport pouvait changer d'auteur.** Les rapports désignaient leur
auteur par un **numéro propre à chaque téléphone** : le même rapport
s'affichait au nom de « Jack » ici et au nom de l'administrateur là-bas.
L'auteur voyage désormais avec son **identité stable**, et chaque appareil
retrouve le bon nom.

**3. Le compteur de la cloche ne s'allumait pas.** Quand un rapport arrivait
d'un autre téléphone, la page se rafraîchissait mais le petit chiffre rouge
restait absent. Les cycles de synchronisation automatique n'étaient jamais
signalés à l'application. Corrigé : la cloche et la liste se mettent à jour
toutes seules.

**4. Le retour du réseau n'était pas toujours exploité.** Une demande de
synchronisation pouvait être ignorée si un cycle était déjà en cours. Elle
attend maintenant son tour et n'est jamais perdue.

### Ce qui a été vérifié, écran par écran

- **Accueil** : 4 indicateurs du mois, total de caisse masqué, bouton compte.
- **Caisse** : mot de passe obligatoire (mauvais mot de passe → la fenêtre
  reste ouverte avec un message rouge ; bon mot de passe → montants
  affichés ; second appui → masqués de nouveau).
- **Rapports** : les 2 types de rapport, calculs justes, photo, périodes
  (jour / semaine / mois / tout / personnalisée), filtre par boutique, fiche
  détaillée, PDF.
- **Caisse** : sortie avec bénéficiaire obligatoire, entrée en dollars,
  montant nul refusé, justification obligatoire, devise et sens conservés.
- **Transferts** : deux boutiques différentes obligatoires, quantité,
  valeur, motif, arrivée sur les autres appareils.
- **Manquants** : unités **et** argent, quantité ou montant, justification
  obligatoire, historique.
- **Notifications** : tout marquer comme lu, sélection multiple, suppression
  **personnelle** (l'autre appareil garde les siennes), appui qui ouvre la
  fiche concernée.
- **Profil** : changer de nom (arrive sur les autres appareils), changer de
  mot de passe (fonctionne sur les autres appareils), mot de passe trop court
  ou différent refusé, photo de profil, déconnexion.
- **Comptes** : création, permissions cochées, travailleur limité à sa
  boutique, blocage, suppression puis **réutilisation du même identifiant**.
- **Bouton retour** : ferme l'assistant, ferme le rapport, demande
  « Quitter ? » sur l'accueil, ne ferme jamais l'application d'office.
- **Hors ligne** : la saisie reste sur l'appareil, rien ne part, tout part
  seul au retour du réseau.
- **Fichiers** : service worker et manifeste à jour, aucun bouton de
  synchronisation restant, aucune fenêtre native du navigateur.

---

## Version 25 — décembre 2026

### 1. Le bouton retour du téléphone ne ferme plus l'application

Un simple retour fermait tout. Désormais :

- s'il y a une fenêtre ouverte (mot de passe, confirmation, assistant,
  formulaire de rapport), le retour **la ferme** simplement ;
- sur l'accueil, il demande « **Quitter l'application ?** » avec les choix
  **Quitter** / **Rester** ;
- plusieurs retours d'affilée ne ferment jamais l'application d'office.

### 2. De vraies fenêtres, dans toute l'application

Les fenêtres grises du navigateur (`alert`, `confirm`, `prompt`) ont
disparu. Elles sont remplacées par des fenêtres dessinées par l'application,
au même style : icône, titre, texte, boutons ronds. Sur téléphone, elles
s'ouvrent **par le bas**, comme une feuille, près du pouce.

Concerné partout :
- mot de passe pour voir le total en caisse ;
- se déconnecter ;
- supprimer un compte (double confirmation) ;
- supprimer des notifications ;
- restaurer une sauvegarde ;
- envoyer / recevoir des données par fichier ;
- messages d'erreur du rapport et de la synchronisation.

La fenêtre du mot de passe **reste ouverte** en cas d'erreur : on réessaie
sur place, avec un message rouge, au lieu de tout recommencer.

### 3. Une vraie synchronisation automatique — plus aucun bouton

**Tous les boutons de synchronisation du profil ont été retirés**
(« Synchroniser maintenant », la roue, le diagnostic, la réparation,
« repartir de zéro »).

Le principe est celui de WhatsApp :
1. on saisit, même **sans réseau** : tout est enregistré dans l'appareil ;
2. l'application marque la donnée « à envoyer » ;
3. dès que le réseau revient — **même sans événement du téléphone** — elle
   réessaie toutes les 3 secondes et tout part **tout seul** ;
4. rien n'est jamais jeté : une saisie faite pendant une synchronisation en
   cours attend son tour et part ensuite.

### 4. Textes raccourcis

- « Total en caisse — les 2 boutiques » → **Total en caisse**
- « Unités vendues — décembre 2026 » → **Unités du mois**
- « Airtel Money (2 boutiques) — décembre 2026 » → **Airtel Money**
- « Finance & Caisse » → **Caisse** ; « Manquants & pertes » → **Manquants**
- « Depuis la création de l'entreprise (tout l'historique) » →
  **Tout depuis le début**

### 5. Trois bugs graves de synchronisation trouvés et corrigés

Ces défauts existaient depuis longtemps. Ils ont été trouvés en simulant
6 appareils avec coupures de réseau répétées.

**a) Une saisie en écrasait une autre.** Deux rapports du même type le même
jour ont la même « clé » (boutique + type + date). La fusion considérait le
second comme une correction du premier : **il disparaissait**, y compris de
l'appareil de son auteur à la synchronisation suivante. Désormais chaque
rapport garde son identité propre ; plusieurs rapports du même jour
coexistent.

**b) Le serveur restait bloqué après une coupure.** L'application comparait
une « empreinte » du contenu qui ignorait les dates de modification. Après
une fusion, croyant n'avoir rien de neuf, elle n'envoyait rien : le serveur
gardait une version ancienne. Test réel : 8 saisies hors ligne, **une seule**
arrivait en ligne. Corrigé : une synchronisation complète publie toujours.

**c) Publication simultanée.** Quand deux appareils publient au même
moment, le second réécrit tout le nœud en ligne et efface la ligne du
premier. L'application relit maintenant le serveur **après** avoir écrit,
compare dans les deux sens, fusionne ce qui manque et republie — jusqu'à ce
que serveur et appareils soient identiques.

### Essais effectués avant publication

**4 passages complets de toute la batterie : 560 vérifications × 4, 0 échec.**
Dont : 6 appareils puis 7 simultanés, 8 coupures de réseau successives, une
saisie pendant une synchronisation en cours, un appareil neuf, l'historique
ancien, le bouton retour, les vraies fenêtres, 40 cycles de synchronisation,
10 travailleurs en même temps, et chaque fichier vérifié un par un.

---

## Version 26 — décembre 2026

### 1. Un assistant intégré, qui connaît vos données

Un nouveau bouton (la petite étincelle) est dans l'en-tête, à côté de la
cloche. On lui écrit en français normal, comme on parlerait :

- « combien en caisse ? » → **il donne le vrai total**, calculé à l'instant
  depuis vos écritures, jamais un chiffre inventé ;
- « combien d'unités vendues ce mois ? », « Airtel Money ? », « combien de
  manquants ? », « combien de comptes ? » ;
- « comment faire un rapport ? », « ça se synchronise comment ? » → il
  explique la procédure pas à pas.

**Il signale les fautes d'orthographe** : si un mot est mal écrit
(« rapors », « mankant »), il propose la correction avant de répondre.

Il fonctionne **sans internet et sans clé payante** : il lit directement la
base de l'appareil. C'est ce qui garantit qu'il ne peut pas se tromper de
chiffre et que personne d'autre ne voit vos données.

### 2. Tableau de bord : des chiffres du MOIS, pas du jour

Les trois cartes comptaient la journée : elles retombaient à zéro chaque
matin. Elles comptent maintenant **tout le mois en cours, jour après jour**,
et se remettent à zéro au changement de mois :

- **unités vendues** ce mois ;
- **Airtel Money** ce mois — celui de **votre boutique** ; un administrateur
  voit les deux boutiques réunies ;
- **nombre de rapports** du mois.

Chaque carte écrit en clair le mois concerné (« — décembre 2026 »).

### 3. Le total en caisse demande maintenant votre mot de passe

Dans « Ventes du jour », le total est masqué (`••••••`). Un appui sur l'œil
**demande votre mot de passe**, le vérifie, puis affiche le chiffre
d'affaires cumulé. Un mauvais mot de passe, ou une annulation, laisse le
montant masqué. Un second appui le remasque.

### 4. Les alertes n'existent plus qu'à un seul endroit

Elles apparaissaient dans la barre du bas, dans l'en-tête et dans les
actions rapides. Il ne reste que **la cloche de l'en-tête**.

### 5. Barre du bas : cinq boutons, et la caisse ne s'efface plus

La barre du bas est désormais : **Accueil · Rapports · Caisse · Manquants ·
Profil** (le profil affiche votre photo). Le bouton « ⋯ » a disparu : ses
raccourcis sont dans **Actions rapides**.

**La caisse s'ouvrait sur « les 30 derniers jours ».** Passé un mois, elle
affichait 0 : on croyait que les données avaient été effacées. Elle montre
maintenant **tout depuis la création de l'entreprise** (FCFA et USD), et une
ligne écrit noir sur blanc la période affichée.

**Les manquants** gardent tout leur historique **et** affichent un résumé du
mois en cours en haut de la liste.

### 6. Tous les administrateurs voient toutes les boutiques

Un administrateur n'est plus rattaché à une seule boutique : il voit Bulongo
**et** Mutwanga partout (tableau de bord, caisse, manquants, rapports). Un
travailleur, lui, continue de ne voir que sa boutique.

### Corrections trouvées pendant les essais

- **Caisse d'un administrateur** : le solde était juste mais la liste
  annonçait « Aucun mouvement sur la période ». Le filtre par boutique
  n'était pas retiré quand on regardait les deux boutiques. Corrigé.
- **Airtel Money** : un montant trop long débordait de la carte. Les gros
  montants sont abrégés (« 12,5 M F »), les autres restent en toutes lettres.

### Essais effectués

Simulation de plusieurs appareils (téléphones, ordinateur, appareil neuf),
synchronisation dans les deux sens, saisies simultanées, coupures réseau,
notifications, suppressions, assistant, sécurité de la caisse : **toutes les
vérifications passent**, y compris sur 40 cycles de synchronisation
successifs et 10 travailleurs saisissant en même temps.

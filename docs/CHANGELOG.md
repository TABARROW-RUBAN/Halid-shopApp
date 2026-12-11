# Journal des modifications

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

## Version 24 — décembre 2026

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

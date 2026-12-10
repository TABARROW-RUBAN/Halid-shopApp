# Journal des modifications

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

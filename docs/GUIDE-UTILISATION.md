# Guide d'utilisation

## Se connecter

1. Ouvrir l'application, saisir l'identifiant et le mot de passe.
2. À la première connexion, l'application impose de choisir un nouveau mot de
   passe.
3. Chaque utilisateur est rattaché à **une** boutique : Shop Bulongo ou Shop
   Mutwanga. Il ne voit que les données de sa boutique (sauf permission
   « Voir tous les rapports »).

---

## Les deux boutiques

| | Shop Bulongo | Shop Mutwanga |
|---|---|---|
| Rôle | **Maison mère** | Succursale |
| Peut transférer des unités | Oui (source) | Non (destination) |
| Rapports, caisse, revenus | Séparés | Séparés |

Les données sont partagées dans une même base, mais **les rapports et les
montants restent rattachés à la boutique qui les a produits**.
Le lien entre les deux boutiques se fait par les **transferts d'unités**.

---

## Créer un compte

Menu **Comptes → Créer**.

Champs obligatoires :
- nom complet ;
- identifiant de connexion (sans espaces) ;
- **boutique** (Bulongo ou Mutwanga) ;
- mot de passe temporaire (l'utilisateur devra le changer).

Cocher ensuite les permissions, notamment :

- `Créer des rapports` — saisir des rapports ;
- `Voir TOUS les rapports` — voir au-delà de sa boutique ;
- `Générer / télécharger les PDF` — **nécessaire pour les boutons PDF** ;
- `Gérer la caisse et les transferts` — accès au module Finance.

---

## Faire un rapport

Bouton **Nouveau rapport** → choisir le type :

- **Rapport Unités** : stock initial, entrées, stock final SIM 1 et SIM 2,
  prix de vente. L'application calcule les unités vendues et la valeur.
- **Rapport Airtel Money** : espèces, crédits, soldes des SIM, commissions
  Bulongo/Mutwanga, taux d'échange.

Ajouter une photo de preuve si besoin, puis valider.
Le rapport est enregistré avec **le nom de son auteur et sa boutique**, et une
notification est envoyée aux administrateurs.

> Un brouillon est sauvegardé automatiquement. Si tu fermes l'assistant, il
> te proposera de reprendre là où tu t'étais arrêté.

---

## Transférer des unités de Bulongo vers Mutwanga

**Finance & Caisse → Transferts d'unités → Transférer.**

Renseigner : quantité, type d'unité, valeur unitaire, date, justification.

Ce transfert :
- **diminue** le stock de Bulongo ;
- **ravitaille** Mutwanga ;
- apparaît dans les rapports PDF ;
- notifie les administrateurs.

Cela remplace l'ancienne pratique consistant à écrire le transfert dans le
champ « Observation », où il n'était pas comptabilisé.

---

## Enregistrer une entrée ou une sortie de caisse

**Finance & Caisse → Mouvement.**

1. Choisir le **sens** : Entrée ou Sortie.
2. Choisir la **catégorie**. Pour une sortie : paiement du personnel, paiement
   des actionnaires (patron), approvisionnement, transport, loyer, divers.
3. Saisir le montant et la devise (FCFA ou USD).
4. **La justification est obligatoire** — c'est elle qui assure la traçabilité.
5. Enregistrer.

Le solde de caisse est recalculé et les administrateurs sont notifiés.

> Exemple : une sortie de 30 000 FCFA en catégorie « actionnaires (patron) »
> diminue le solde de la caisse de 30 000 FCFA et laisse une trace horodatée
> avec l'auteur du mouvement.

---

## Voir / générer / télécharger un PDF

**Depuis la liste des rapports :**

- icône **œil** → voir le rapport à l'écran ;
- icône **PDF** → télécharger ce rapport en PDF.

**Rapport complet sur une période :**

**Rapports → PDF** (ou **Finance → PDF**), puis choisir :

- **Journalier** — la journée en cours ;
- **Hebdomadaire** — depuis le lundi ;
- **Période** — dates de début et de fin au choix.

Choisir la boutique et générer. Le PDF contient :
en-tête boutique, nom de l'auteur, période, synthèse de caisse, mouvements,
transferts, rapports saisis et bloc de validation (signature/cachet).

---

## Notifications

L'icône **cloche** affiche le nombre de notifications non lues.

Une notification est créée à chaque :
- nouveau rapport ;
- entrée de caisse ;
- **sortie de caisse** ;
- transfert d'unités.

Cliquer sur une notification la marque comme lue. **Tout lire** les marque
toutes d'un coup.

---

## Sauvegarder les données

**Profil → Sauvegarder la base (.sqlite)** télécharge un fichier de sauvegarde.

⚠️ Les données sont stockées **dans le navigateur de l'appareil**. Elles ne se
synchronisent pas entre deux téléphones. Sauvegarder régulièrement.

---

## Bonnes pratiques

- Changer le mot de passe par défaut dès l'installation.
- Ne donner `Voir TOUS les rapports` qu'aux personnes qui en ont besoin.
- Toujours justifier une sortie de caisse : c'est la base de la traçabilité.
- Un compte = une personne (les rapports portent le nom de l'auteur).

---

## Installer l'application sur le téléphone

L'application est un site web, mais elle s'installe comme une vraie application
et s'ouvre alors **sans la barre d'adresse du navigateur**.

### Android (Chrome)
1. Ouvrir l'application dans Chrome.
2. Menu **⋮** → **Installer l'application** (ou « Ajouter à l'écran d'accueil »).
3. Confirmer. L'icône **H** rouge apparaît sur l'écran d'accueil.

### iPhone / iPad (Safari)
1. Ouvrir l'application dans **Safari** (obligatoire).
2. Bouton **Partager** → **Sur l'écran d'accueil**.
3. Confirmer.

Une fois installée : ouverture en plein écran, icône personnalisée, écran de
démarrage (splash) au lancement, et fonctionnement hors-ligne.

> ⚠️ **Important :** la disparition de la barre du navigateur dépend du fait
> que l'application est **installée**. Ouverte simplement dans un onglet, la
> barre d'adresse reste visible — c'est une règle du navigateur qu'aucun site
> ne peut contourner, y compris Facebook.

---

## Payer le personnel et les actionnaires (traçabilité)

**Finance & Caisse → Mouvement → Sortie.**

1. Catégorie : **Salaire / paiement du personnel** ou **Paiement des
   actionnaires (Patron)**. Il existe aussi *Prime / bonus* et
   *Avance sur salaire*.
2. Le champ **Bénéficiaire** apparaît automatiquement — il est **obligatoire**.
   - Pour un salaire : la liste propose le personnel de la boutique.
   - Pour un dividende : la liste propose les actionnaires déjà payés.
3. Montant, date, puis **justification obligatoire**.
4. Enregistrer.

Résultat : l'argent est **tracé nominativement**. Le PDF affiche une section
« Paiements au personnel et aux actionnaires » avec le total par personne, et
la notification indique à qui l'argent a été versé.

---

## Déclarer un manquant

**Manquants & pertes → Déclarer.**

1. Choisir la boutique et le **type de manquant** :
   - *Unités manquantes (stock)* → saisir la **quantité** ;
   - *Argent manquant (caisse)* ou *Manquant Airtel Money* → saisir le **montant**.
2. Indiquer la **cause** : vol, erreur de saisie, casse, perte, non justifié,
   cause inconnue.
3. Nommer le **responsable** si connu.
4. Écrire une **justification** détaillée — elle est **obligatoire**.

Le manquant est enregistré, les administrateurs sont notifiés, et il apparaît
dans le PDF de la période avec un total récapitulatif.

> Un manquant sans justification est refusé par l'application. C'est
> volontaire : c'est ce qui protège à la fois l'employé et le propriétaire.

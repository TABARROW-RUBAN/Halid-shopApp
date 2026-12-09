# Synchronisation automatique entre appareils

Ce guide explique comment faire en sorte que **le téléphone et l'ordinateur
partagent les mêmes données**, automatiquement.

Tout est gratuit. Aucune carte bancaire n'est demandée.

---

## En résumé

1. Vous créez **un espace de stockage gratuit** chez Google (Firebase). C'est
   une formalité de 2 minutes, à faire **une seule fois**.
2. Vous collez l'adresse de cet espace dans l'application, sur le téléphone
   **et** sur l'ordinateur.
3. À partir de là, tout ce que vous saisissez sur un appareil apparaît sur
   l'autre, sans rien faire.

---

## Étape 1 — Créer l'espace de stockage

1. Ouvrez **console.firebase.google.com** dans un navigateur, sur
   l'ordinateur de préférence.
2. Connectez-vous avec un compte Google (créez-en un gratuitement si besoin).
3. Appuyez sur **« Créer un projet »**. Donnez-lui un nom, par exemple
   `halid-shop`. Pour le reste, vous pouvez tout laisser par défaut et
   continuer.
4. Quand le projet est prêt, dans le menu de gauche, ouvrez
   **« Realtime Database »**.
5. Appuyez sur **« Créer une base de données »**. Choisissez l'emplacement
   proposé (le plus proche), puis choisissez le mode **« Test »**.
6. Ouvrez l'onglet **« Règles »** de la base, effacez tout et collez
   exactement ceci :

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

7. Appuyez sur **« Publier »**.
8. En haut de la base, il y a une adresse qui commence par `https://` et qui
   finit par `.firebasedatabase.app` ou `.firebaseio.com`.
   **Copiez-la.**

> ⚠️ **Important** : cette adresse est le seul secret de votre installation.
> Toute personne qui la connaît peut lire et écrire vos données. Ne la
> publiez nulle part, ne la mettez pas dans une discussion de groupe.

---

## Étape 2 — Connecter l'ordinateur

1. Ouvrez l'application et allez dans **Mon profil**.
2. Dans la carte **Synchronisation**, collez l'adresse copiée.
3. Appuyez sur **« Connecter cet appareil »**.
4. Un message confirme la connexion. Le point devient **vert**.

---

## Étape 3 — Connecter le téléphone

1. Sur le téléphone, ouvrez la même application.
2. **Mon profil** → carte **Synchronisation** → collez **la même adresse**.
3. Appuyez sur **« Connecter cet appareil »**.

À cet instant, le téléphone récupère tout ce que l'ordinateur avait déjà
saisi.

---

## Comment ça fonctionne ensuite

- À chaque ouverture de l'application, une synchronisation se lance seule.
- Puis toutes les **1 minute 30** environ, et à chaque retour sur
  l'application.
- Le bouton **« Synchroniser maintenant »** force une synchronisation
  immédiate.
- Le petit bouton rond en haut à droite de la carte fait la même chose.

Ce que vous voyez dans la carte :

| Indicateur | Signification |
|---|---|
| Point **vert** | Tout fonctionne, les données circulent |
| Point **rouge** | Un problème : le message affiché explique lequel |
| Point **gris** | Pas encore configuré, ou appareil hors ligne |

---

## Ce qui est synchronisé

| Donnée | Synchronisée ? |
|---|---|
| Comptes utilisateurs | Oui (sauf le mot de passe) |
| Rapports | Oui |
| Caisse (entrées / sorties) | Oui |
| Transferts entre boutiques | Oui |
| Manquants et justifications | Oui |
| Notifications | Oui |
| Photos de profil | **Non** (trop lourdes pour l'offre gratuite) |
| Mots de passe | **Jamais envoyés** (seulement une empreinte non réversible) |

---

## Les données ne s'écrasent jamais

C'est le point le plus important.

Chaque appareil dépose ses nouveautés dans **sa propre case**. Personne
n'écrase la case d'un autre. À la lecture, l'application **fusionne** : elle
ajoute ce qui manque et ignore ce qu'elle connaît déjà.

Conséquences :

- Vous pouvez saisir sur les deux appareils **en même temps**, sans risque.
- **Rien n'est effacé** par une synchronisation.
- Envoyer dix fois la même chose n'ajoute **aucun doublon**.

---

## En cas de problème

### « Le serveur refuse l'accès »
Les règles de la base ne sont pas bonnes. Reprenez l'**étape 1, point 6** et
vérifiez que vous avez bien publié.

### « Pas de connexion internet »
Vérifiez le réseau. L'application continue de fonctionner hors ligne : les
données seront envoyées dès le retour du réseau.

### « Adresse introuvable »
L'adresse est incomplète. Elle doit commencer par `https://` et se terminer
par `.firebasedatabase.app` ou `.firebaseio.com`, sans espace.

### Le téléphone ne reçoit rien
1. Vérifiez que **la même adresse** est collée sur les deux appareils.
2. Appuyez sur **« Synchroniser maintenant »** sur les deux.
3. Regardez le nombre d'**« Appareils connectés »** : il doit être de 2.

### Je veux tout arrêter
**Mon profil** → **« Déconnecter cet appareil »**. Les données restent sur
l'appareil ; il cesse simplement de partager.

---

## Limites de l'offre gratuite

Firebase gratuit offre largement de quoi tenir une petite gestion :
1 Go de stockage et 10 Go de trafic par mois. Pour des rapports et des
opérations de caisse, cela représente des années d'usage normal.

Si un jour la limite approche, Google le signale dans la console et il suffit
d'activer la formule payante (quelques dollars par mois). **Rien ne casse
entre-temps** : l'application continue de fonctionner localement.

---

## Alternative : le transfert par fichier

Sans aucune configuration, **Mon profil** propose aussi :

- **« Envoyer par fichier »** — télécharge un fichier des nouveautés.
- **« Recevoir par fichier »** — fusionne un fichier reçu.

C'est plus lent (il faut transmettre le fichier à la main) mais cela ne
demande aucun compte. La synchronisation automatique reste fortement
recommandée.

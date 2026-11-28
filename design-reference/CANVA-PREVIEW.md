# Connexion Canva personnelle

Cette connexion est réservée à la Preview de la branche `feature/cappycap-visual-redesign`. Dans Canva Developers, ouvrir l’application qui agit au nom d’un utilisateur et ajouter le callback du domaine stable de la Preview dans **Outside Canva → Redirect URLs**.

```text
https://cappycap-canva-preview.vercel.app/api/canva/callback
```

Autoriser `design:meta:read` pour la liste des designs et `design:content:write` pour la création d’un document vide. La première autorisation dans CappyCap demande la lecture. La création est une autorisation séparée. [Authentification Canva](https://www.canva.dev/docs/apps/rest-apis/authentication/) · [Scopes Canva](https://www.canva.dev/docs/apps/rest-apis/scopes/)

## Variables serveur Vercel

Créer ces variables pour l’environnement **Preview** de cette branche et relancer sa Preview après la configuration.

| Variable | Valeur |
| --- | --- |
| `CANVA_CLIENT_ID` | Identifiant de l’application Canva. |
| `CANVA_CLIENT_SECRET` | Secret de l’application Canva. |
| `CANVA_REDIRECT_URI` | URL de retour enregistrée dans Canva, à l’identique, avec `/api/canva/callback`. |
| `CANVA_OWNER_KEY` | Clé propriétaire aléatoire générée en local. C’est celle à saisir dans la fiche Canva de CappyCap. |
| `CANVA_TOKEN_KEY` | Deuxième clé aléatoire, indépendante. Elle chiffre les jetons et les tentatives OAuth. |
| `CANVA_STORE_URL` | URL HTTPS affichée dans **Connection → REST API** de la base Upstash. Copier l’URL seule, sans identifiants ni paramètres. |
| `CANVA_STORE_TOKEN` | Jeton REST avec accès en écriture de la même base Upstash. |

Générer séparément les deux clés avec la commande suivante et les conserver dans un gestionnaire de secrets. La changer pour `CANVA_OWNER_KEY` invalide les sessions en cours. Une rotation de `CANVA_TOKEN_KEY` nécessite un retrait ou une migration des jetons existants avant remplacement. [Format de l’API Redis REST](https://upstash.com/docs/redis/features/restapi)

```sh
node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url") + "\n")'
```

## Parcours et routes

1. Ouvrir la Preview avec le même nom d’hôte que le callback, et garder la protection Vercel active.
2. Dans **Paramètres → Applications connectées → Canva**, saisir la clé propriétaire, puis cliquer sur **Connecter Canva**.
3. Après consentement, la fiche se rouvre et liste les designs renvoyés par Canva. **Autoriser la création** demande un consentement supplémentaire. **Déconnecter Canva** retire les accès locaux et tente la révocation chez Canva.

| Route | Usage |
| --- | --- |
| `POST /api/canva/owner`, `DELETE /api/canva/owner` | Ouvrir ou fermer une session propriétaire. |
| `POST /api/canva/connect` | Créer une tentative OAuth liée à la session et lancer le consentement. |
| `GET /api/canva/callback` | Valider le state à usage unique, échanger le code avec PKCE S256 et revenir dans Paramètres. |
| `GET /api/canva/connection`, `DELETE /api/canva/connection` | Consulter les droits reçus et retirer la connexion. |
| `GET /api/canva/designs`, `POST /api/canva/designs` | Lister les designs ou créer un document Canva à la demande. |

La session propriétaire expire après huit heures et le cookie contient seulement un identifiant aléatoire `HttpOnly`, `Secure` et `SameSite=Lax`. Les tentatives expirent après dix minutes. Les jetons Canva sont chiffrés en AES-256-GCM et renouvelés sous verrou à la demande. En cas d’échec de révocation distant, CappyCap retire ses accès locaux et indique de révoquer l’application depuis le compte Canva. [Révocation Canva](https://www.canva.dev/docs/apps/rest-apis/reference/authentication/revoke-token/) · [Protection Vercel](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)

Les lectures des sessions, tentatives et jetons sont effectuées sur le primaire Redis par `EVAL`. Une réplique en retard pourrait sinon renvoyer un jeton déjà renouvelé ou une session déjà fermée. Ce pilote possède une connexion par origine Preview et par client OAuth. Plusieurs sessions ouvertes avec la même clé propriétaire partagent cette connexion. Une ouverture à plusieurs utilisateurs exige une identité et un stockage séparés par utilisateur. [Cohérence Upstash](https://upstash.com/docs/redis/features/consistency) · [Routage des lectures par EVAL](https://upstash.com/blog/replicated-cache-backed-by-redis)

Les redéploiements qui conservent le même domaine, le même client OAuth et la même clé de chiffrement retrouvent la connexion existante dans la même base Redis. Un changement de domaine Preview crée un espace de stockage distinct et nécessite de reconnecter Canva.

## Identifier la bonne Preview

Dans Vercel, ouvrir le dernier déploiement **Preview** de la branche `feature/cappycap-visual-redesign`, créé après l’ajout des variables. Une URL unique de déploiement continue d’afficher la version à laquelle elle est liée. Pour un callback stable, utiliser un domaine associé à la branche et accepté par Canva. Ce domaine doit être celui ouvert dans le navigateur, et l’URL de callback doit correspondre à `CANVA_REDIRECT_URI`. [Adresses Vercel](https://vercel.com/docs/deployments/generated-urls) · [Variables Vercel](https://vercel.com/docs/environment-variables)

Dans la fiche Canva, le bouton grisé **Connecter** accompagné de la liste **Autorisations** correspond à l’écran qui précédait OAuth. La fiche actuelle affiche **Accès propriétaire** lorsque la configuration est prête, ou un message avec **Vérifier** lorsqu’une variable manque ou que le stockage est indisponible.

Après une modification du callback, enregistrer l’URL complète dans Canva Developers et dans la variable Preview `CANVA_REDIRECT_URI`, puis redéployer la branche. Pour tester la connexion, ouvrir la racine du domaine configuré dans Canva et passer par la fiche **Paramètres → Applications connectées → Canva**.

## Pilote CV Canva

Le pilote CV est accessible dans **CV et candidatures → Mon profil et mes documents** avec une session propriétaire sur le domaine Preview. Les routes CV refusent l’environnement Production. Garder la protection Vercel de la Preview active.

Dans Canva Developers, ouvrir **Outside Canva → Configuration → Integration methods**, activer **Canva MCP** et conserver **Canva REST APIs**. Conserver le même callback Preview et les mêmes identifiants d’application. Si le portail demande les scopes, activer `design:meta:read`, `design:content:write` et `design:content:read`. Le bouton **Autoriser Canva pour mon CV** lance un consentement OAuth PKCE distinct de l’intégration REST de Paramètres. [Configuration Canva MCP](https://www.canva.dev/docs/apps/quickstart/) · [Accès Canva MCP](https://www.canva.dev/docs/apps/mcp/access/)

Le PDF source est lu dans le navigateur. Cappy sélectionne des passages de la source et du profil après consentement à Groq. Le CV préparé est relu avant son envoi à Canva. Le pilote conserve le texte factuel et traduit les titres de rubrique. L’option photo demande un cadre vide pour un portrait. Le mode ATS demande une colonne et du texte sélectionnable, sans garantie de compatibilité avec tous les ATS.

Canva crée et exporte le design avec ses outils officiels. Le navigateur affiche le PDF après vérification du nombre de pages et de la présence des passages retenus. Il conserve l’export en mémoire dans l’onglet. Les tâches et leur contenu sont chiffrés dans Redis et expirent après 30 minutes sans mise à jour. Une révision crée un nouveau design. Les exportations contenant des éléments payants peuvent être refusées par Canva. [Génération Canva](https://www.canva.dev/docs/apps/mcp/tools/create-design/) · [Export Canva](https://www.canva.dev/docs/apps/mcp/tools/export-design/)

Pour une validation de bout en bout sur la Preview, utiliser un parcours fictif et un CV d’une page sans photo. Ouvrir le PDF, vérifier qu’il contient les passages retenus, le télécharger, puis demander une révision et télécharger cette nouvelle version.

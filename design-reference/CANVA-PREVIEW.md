# Connexion Canva personnelle

Cette connexion est réservée à la Preview de la branche `feature/cappycap-visual-redesign`. Dans Canva Developers, ouvrir l’application qui agit au nom d’un utilisateur et ajouter exactement cette adresse dans **Outside Canva → Redirect URLs**.

```text
https://capy-cap-git-feature-cappycap-visual-redesign-penpenzepingu.vercel.app/api/canva/callback
```

Autoriser `design:meta:read` pour la liste des designs et `design:content:write` pour la création d’un document vide. La première autorisation dans CappyCap demande la lecture. La création est une autorisation séparée. [Authentification Canva](https://www.canva.dev/docs/apps/rest-apis/authentication/) · [Scopes Canva](https://www.canva.dev/docs/apps/rest-apis/scopes/)

## Variables serveur Vercel

Créer ces variables pour l’environnement **Preview** de cette branche et relancer sa Preview après la configuration.

| Variable | Valeur |
| --- | --- |
| `CANVA_CLIENT_ID` | Identifiant de l’application Canva. |
| `CANVA_CLIENT_SECRET` | Secret de l’application Canva. |
| `CANVA_REDIRECT_URI` | URL de retour ci-dessus, à l’identique. |
| `CANVA_OWNER_KEY` | Clé propriétaire aléatoire générée en local. C’est celle à saisir dans la fiche Canva de CappyCap. |
| `CANVA_TOKEN_KEY` | Deuxième clé aléatoire, indépendante. Elle chiffre les jetons et les tentatives OAuth. |
| `CANVA_STORE_URL` | URL HTTPS d’un stockage Redis persistant avec API REST acceptant les commandes en tableau JSON. |
| `CANVA_STORE_TOKEN` | Jeton serveur pour ce stockage. Le service doit prendre en charge `GET`, `SET NX EX`, `DEL` et `EVAL`. |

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

# Paramètres et applications connectées

Les préférences Animations, Sons et Localisation sont propres au navigateur. Le réglage Sons reprend le choix de sourdine du chat existant. La localisation démarre désactivée. L’autorisation dans CappyCap précède la demande du navigateur, qui conserve sa propre décision.

## Statut des connexions

| Service | Statut dans CappyCap | Capacités documentées par le fournisseur |
| --- | --- | --- |
| Google Drive | Intégration indisponible | `drive.file` limite les opérations aux fichiers sélectionnés, ouverts avec l’application ou créés par elle. Google Picker convient à la sélection. [Scopes Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) |
| Gmail | Intégration indisponible | `gmail.readonly` et `gmail.compose` sont restreints. `gmail.compose` permet aussi l’envoi côté Google. `gmail.send` est sensible. Les brouillons et l’envoi devront être séparés par des contrôles serveur et l’envoi devra être confirmé. [Scopes Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes) |
| Canva | Pilote propriétaire sur la Preview après configuration. [Configuration](./CANVA-PREVIEW.md) | Métadonnées `design:meta:read`, création `design:content:write`, import `asset:write` et export `design:content:read`. L’éditeur Canva constitue l’option pour les modifications arbitraires. Le PDF dépend des formats du design. [Scopes Canva](https://www.canva.dev/docs/apps/rest-apis/scopes/) · [Formats d’export](https://www.canva.dev/docs/apps/rest-apis/reference/designs/get-design-export-formats/) |
| LinkedIn | Intégration indisponible | OpenID Connect donne accès au profil de base. Share on LinkedIn utilise `w_member_social`. La recherche d’offres dans LinkedIn reste indisponible sans accès API approuvé. La recherche Carrière de CappyCap reste disponible. [Connexion LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2) · [Publication LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin) · [Accès Talent](https://learn.microsoft.com/en-us/linkedin/talent/job-postings/api/overview) |

## Préparer OAuth

Le dépôt stocke les données métier dans le navigateur. Les connexions exigent une authentification CappyCap côté serveur et un stockage chiffré avec des enregistrements isolés par compte. Enregistrer une application OAuth chez chaque fournisseur, configurer des URL de retour HTTPS exactes pour les environnements autorisés et définir les identifiants et secrets uniquement côté serveur. Pour Google, activer Drive et Picker en premier, puis Gmail après validation des scopes nécessaires. Selon les scopes restreints et le traitement serveur des données, Google peut exiger une évaluation de sécurité. [Validation Google](https://developers.google.com/workspace/gmail/api/auth/scopes)

Le serveur devra associer chaque tentative à une session et valider un `state` à usage unique ainsi que PKCE selon le fournisseur. Pour chaque action, il devra vérifier le compte CappyCap, le compte externe, l’expiration du jeton, les scopes reçus et le choix enregistré dans CappyCap. Prévoir un consentement progressif, le renouvellement des jetons, des confirmations et une trace minimale pour les écritures sensibles. La déconnexion devra retirer la connexion locale et révoquer les jetons quand le fournisseur le permet. Quand une révocation manuelle est requise, orienter vers les paramètres du compte fournisseur.

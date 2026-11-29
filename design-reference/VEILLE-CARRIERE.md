# Veilles Stages et emplois et Logement

Le même déclencheur lance maintenant aussi la veille Logement. Les deux veilles restent indépendantes et ont chacune leurs critères, leur fréquence, leur historique et leur récapitulatif à l’accueil.

La veille est réservée à la session propriétaire sur les domaines Vercel configurés. Les veilles et les historiques de la Preview et de Production utilisent des espaces de stockage distincts. Elle est inactive par défaut. Les autorisations, critères et offres sont stockés côté serveur et chiffrés avec le stockage Redis existant. Cappy utilise la recherche carrière existante et ne conserve que ses offres vérifiées. La lecture du profil ou d’un CV nécessite un consentement ponctuel. Les recherches suivantes utilisent les critères relus et enregistrés.

## Paramétrer le déclencheur

La première recherche depuis le chat et les recherches manuelles fonctionnent après ouverture de la session propriétaire. La publication du code en Production ne crée aucune tâche planifiée. Pour activer le déclencheur sur le domaine Production, utiliser un `CAREER_WATCH_SECRET` distinct dans l’environnement **Production** et cibler `https://capy-cap.vercel.app/api/career/watch/tick`. Ajouter le contournement Vercel uniquement si le domaine cible utilise une protection de déploiement.

### Exemple pour la Preview

1. Dans les variables **Preview** de Vercel, ajouter `CAREER_WATCH_SECRET` pour la branche. La valeur doit être un secret dédié aléatoire de 32 caractères au minimum. Par exemple, générer une valeur avec `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`. Enregistrer et redéployer la Preview.
2. Dans les réglages Vercel du projet, créer un **Protection Bypass for Automation**. Conserver la protection Vercel et garder la valeur privée. [Protection Vercel pour l’automatisation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)
3. Dans un planificateur HTTP, par exemple QStash du compte Upstash existant, créer une tâche **POST** vers `https://cappycap-canva-preview.vercel.app/api/career/watch/tick`. Programmer `*/5 * * * *` pour prendre en charge la fréquence minimale de 10 minutes. Si une tâche existe avec `*/30 * * * *`, modifier son planning. Le déclencheur vérifie si la veille est active et si la recherche est due. La fréquence choisie dans CappyCap (10 min à 24 h) détermine quand une recherche part. Le contrôle toutes les cinq minutes ne lance pas une recherche à chaque appel.
4. Configurer les en-têtes de la requête destinée à CappyCap dans le planificateur.

| En-tête de destination | Valeur |
| --- | --- |
| `Authorization` | `Bearer ` suivi de la valeur de `CAREER_WATCH_SECRET`. |
| `x-vercel-protection-bypass` | Le secret de contournement Vercel pour l’automatisation. |

Si le planning est créé par l’API QStash, utiliser les en-têtes `Upstash-Forward-Authorization` et `Upstash-Forward-x-vercel-protection-bypass`. Le corps peut être vide. Ne place pas les secrets dans l’URL. [Planifications QStash](https://upstash.com/docs/qstash/api-reference/schedules/create-a-schedule)

## Vérifier

Dans **Stages et emplois → Explorer les offres**, sélectionner **Veille** dans le panneau de recherche, ouvrir une session propriétaire, puis choisir les critères et activer la veille. Le sélecteur du panneau **Résultats** donne accès aux offres archivées et à l’activité de la veille. Le récapitulatif de l’accueil reflète les nouvelles offres et l’activité depuis la dernière lecture. La case de veille et la commande « Désactive la veille » arrêtent les prochaines recherches. Les offres restent consultables après l’arrêt, et une recherche déjà partie ne peut plus ajouter de résultats après la désactivation.

Dans le chat, « Lance une veille logement pour un studio à Lyon, 650 € maximum, toutes les 30 minutes » et « Lance une veille de stages en analyse de données à Paris toutes les heures » démarrent une veille après validation des critères et lancent une première recherche. Si la ville ou un critère nécessaire manque, répondre directement à Cappy. Dans la rubrique Logement, **Veille logement** permet de retrouver les annonces ou de décocher la veille. La veille Logement utilise une ville ou une zone publique, sans position GPS ni adresse personnelle.

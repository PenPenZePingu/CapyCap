# CapyCap

CapyCap est un tableau de bord étudiant Next.js et TypeScript. Il réunit les neuf rubriques Liquid Pop, le dossier de mobilité, sa checklist et le chat Cappy.

## 1. Déposer le code sur GitHub

1. Ouvre ton dépôt CapyCap existant sur GitHub. Pour un premier dépôt, sélectionne **New repository**, nomme-le `capycap`, choisis **Private**, puis initialise-le avec un README.
2. Décompresse le ZIP de migration. Dans le dépôt, clique sur **Add file → Upload files**. Dépose le **contenu** extrait, dossiers compris, à la racine. Vérifie que `package.json`, `app/`, `public/` et `.devcontainer/` sont au même niveau.
3. Donne au commit un nom comme « Migrer CapyCap vers le cloud ». Si le dépôt a déjà un historique, sélectionne **Create a new branch for this commit** et ouvre une pull request vers la branche principale. Si l’ancien fichier `lib/cappy-chat/ollama.ts` existe dans le dépôt, retire-le dans la même branche avant de fusionner. Les commits précédents sont conservés.

Garde les clés et les sauvegardes personnelles hors du dépôt. Le fichier `.env.example` contient uniquement les noms des variables et le modèle par défaut. [Importer des fichiers sur GitHub](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)

## 2. Obtenir les clés des services choisis

- Dans ton compte **Free** [GroqCloud](https://console.groq.com/keys), crée une clé `GROQ_API_KEY`. CapyCap utilise `openai/gpt-oss-20b` par défaut, dans les limites du compte Free. `GROQ_MODEL` permet de choisir un autre modèle disponible dans ton compte. [Limites Groq](https://console.groq.com/docs/rate-limits)
- Dans le [tableau de bord Tavily](https://app.tavily.com/), récupère une clé gratuite `TAVILY_API_KEY`. L’application demande une recherche **Basic** par question lorsque l’option Web est cochée. [Crédits Tavily](https://docs.tavily.com/documentation/api-credits)

Colle les clés directement dans les paramètres des services aux étapes suivantes. Next.js les lit uniquement côté serveur. N’utilise pas le préfixe `NEXT_PUBLIC_`. [Variables Next.js](https://nextjs.org/docs/app/guides/environment-variables)

## 3. Développer dans GitHub Codespaces

1. Dans **GitHub → Settings → Codespaces → New secret**, ajoute `GROQ_API_KEY` et `TAVILY_API_KEY`. Limite l’accès de chaque secret au dépôt CapyCap. Redémarre le Codespace s’il était ouvert avant leur création. [Secrets Codespaces](https://docs.github.com/en/codespaces/managing-your-codespaces/managing-your-account-specific-secrets-for-github-codespaces)
2. Dans ton dépôt, ouvre **Code → Codespaces → … → New with options**. Sélectionne la branche de migration et la machine **2-core**. Le conteneur utilise Node.js 22 et installe les dépendances avec `npm ci`. [Créer un Codespace](https://docs.github.com/en/codespaces/developing-in-a-codespace/creating-a-codespace-for-a-repository)
3. Dans le terminal, lance `npm run dev:codespaces`. Dans l’onglet **Ports**, ouvre le **3000** dans le navigateur et laisse sa visibilité à **Private**.
4. Dans **Capy IA**, pose une question simple, puis coche **Rechercher sur le Web** et vérifie que des liens apparaissent sous la réponse. Teste aussi **Où en suis-je de ma checklist ?**.

Utilise le quota inclus de ton compte personnel, laisse les dépenses supplémentaires désactivées et arrête le Codespace après chaque session. [Usage inclus par GitHub](https://docs.github.com/en/codespaces/troubleshooting/troubleshooting-included-usage)

## 4. Déployer sur Vercel

1. Dans Vercel, sélectionne ton équipe personnelle **Hobby** pour un usage personnel non commercial. Clique sur **Add New… → Project → Import** et autorise l’intégration GitHub pour ton dépôt CapyCap. Si ton projet Vercel existe déjà, ouvre **Settings → Git** pour le relier ou vérifier sa connexion. [Intégration GitHub](https://vercel.com/docs/git/vercel-for-github) · [Plan Hobby](https://vercel.com/docs/plans/hobby)
2. Sélectionne **Next.js** et garde la **racine du dépôt** comme *Root Directory*. Laisse les paramètres de build et de sortie par défaut. Tu peux choisir Node.js **22.x** dans les paramètres de build pour reproduire l’environnement Codespaces.
3. Ouvre **Environment Variables** et ajoute `GROQ_API_KEY` et `TAVILY_API_KEY`. `GROQ_MODEL` est facultative. Choisis **Production** pour l’adresse principale, ou **Preview** pour une branche de test. La modification de ces variables s’applique aux nouveaux déploiements. [Variables Vercel](https://vercel.com/docs/environment-variables)
4. Clique sur **Deploy**. Pour un projet déjà en ligne, déclenche **Deployments → … → Redeploy** après avoir ajouté les variables. Quand le déploiement indique **Ready**, ouvre son URL.
5. Vérifie l’accueil et la transition vers **Mobilité**. Importe ton dossier ou crée un dossier de test. Essaie le chat avec et sans **Rechercher sur le Web**, puis vérifie le compteur de checklist. Dans **Network** des outils de développement, les requêtes applicatives doivent apparaître comme `POST /api/chat` sur ton domaine Vercel.

Sur une URL de production publique, chaque visiteur peut utiliser le chat et consommer les quotas associés. Pour un essai personnel, réserve les clés à **Preview** et utilise la protection Vercel disponible sur ton projet. [Protection des déploiements](https://vercel.com/docs/deployment-protection)

## Données à transférer ou à synchroniser

Avant de changer d’adresse, ouvre CapyCap à son adresse précédente, par exemple [localhost:3000](http://localhost:3000). Dans **Mes projets → Transférer mes données**, clique sur **Exporter**. À l’adresse Codespaces ou Vercel, clique sur **Importer** et sélectionne le JSON. Le fichier reste sur ton appareil et peut contenir des informations personnelles. Garde-le hors de GitHub.

| Données | Stockage actuel | Persistance cloud à prévoir |
| --- | --- | --- |
| Dossier de mobilité et checklist | Stockage du navigateur, séparé par adresse. L’import fusionne les cases d’un même dossier et conserve un dossier différent déjà présent. | Compte utilisateur et stockage serveur des projets et tâches avec accès réservé à leur propriétaire. |
| Historique de Capy IA et sources | Les 20 derniers échanges terminés sont stockés dans le navigateur. L’import déduplique les échanges et garde en priorité ceux déjà présents. | Conversations et messages associés au compte pour les retrouver sur plusieurs appareils. |
| Discussion de l’assistant Mobilité | Réponses prédéfinies et discussion gardée pendant l’ouverture de la page. | Historique serveur si cette discussion doit également être retrouvée après navigation. |

## Discuter avec Cappy

Le chat passe par `POST /api/chat`. Groq reçoit la question, jusqu’à six échanges récents dans la limite de 4 500 caractères d’historique, ainsi qu’un résumé en lecture seule du projet. Le résumé se limite à la destination, au type de mobilité et aux deux compteurs de tâches.

Lorsque tu coches **Rechercher sur le Web**, Tavily reçoit uniquement les 400 premiers caractères de la question. Pour une recherche générale, formule ta question sans données personnelles. Les liens retournés par Tavily apparaissent sous la proposition IA. **Où en suis-je de ma checklist ?** lit les données du navigateur et fonctionne même sans clés API.

## Lancer et vérifier en local

Depuis le dossier CapyCap dans PowerShell.

```powershell
npm.cmd ci
npm.cmd run dev
```

Ouvre [http://localhost:3000](http://localhost:3000). Pour activer le chat en dev local, copie `.env.example` vers `.env.local`, remplis les clés dans ce dernier fichier et redémarre le serveur. En cas d’erreur de chaîne de certificats de npm sous Windows, utilise `$env:NODE_USE_SYSTEM_CA = '1'` dans le terminal avant de relancer `npm.cmd ci`.

```bash
npm run lint
npm run typecheck
npm run build
```

Sous Windows, utilise `npm.cmd` si PowerShell bloque `npm`. Le cache de build est `.next-capy` sous Windows et `.next` sous Linux. Le laboratoire des animations est à `/capy-lab` en développement. Échap permet de passer la transition Liquid Pop et la préférence de mouvement réduit arrête le bandeau.

## Repères dans le code

| Fichier | Rôle |
| --- | --- |
| `app/page.tsx` | Tableau de bord et parcours étudiants |
| `app/api/chat/route.ts` | Validation des requêtes et réponse de checklist |
| `lib/cappy-chat/providers.ts` | Appels Groq et Tavily côté serveur |
| `components/assistant-search.tsx` | Chat et sources Web |
| `components/browser-data-transfer.tsx` | Import et export dans le navigateur |
| `app/liquid-pop.css` | Style et transitions Liquid Pop |

## English and French

English is the default. Change the language in **Settings → Preferences**. The language cookie is separate from browser data and keeps the same URLs, document settings and saved records. Translation keys use the French source copy and English equivalents are in `lib/i18n/en.json`. Add copy at its display boundary and keep stored values, provider data and API keys canonical.

Run the localization smoke tests against a running instance.

```bash
CAPPY_TEST_ORIGIN=http://127.0.0.1:3000 node --test tests/localization.test.mjs
```

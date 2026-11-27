# CappyCap · Finition Pop Seventies

Le kit `CappyCap_Finition_Pop70s_Logo.zip` a été extrait depuis `origin/main`. Le logo provient de son dossier `brand/`. La composition reprend la démo originale `design-reference/incoming/reference.html` et les paysages de la refonte. Les captures « avant » correspondent à la branche au commit `9eac1b5`.

[Comparatif avant/après](./comparatif-pop70s.jpg) · [Essais typographiques](./comparatif-typographique-pop70s.jpg)

## Typographie et licences

Les essais utilisent les mêmes écrans React, mobile et desktop. Les textes comparés sont « Prends ton envol avec Cappy ! », « Trouve ton logement », « Cappy te rappelle ! », « Mes projets » et « CAPPYYYYYY !!! ». Le comparatif montre aussi la Mobilité et le nom CappyCap.

| Référence | Alternative essayée | Différence visible |
| --- | --- | --- |
| Ramdone Script | Pacifico | Le geste reste lié et courbe. Les capitales ont moins d’ornements et le relief vient du CSS. |
| Hippie Groovy | Bagel Fat One | Les lettres rondes prennent du volume, avec des formes plus régulières. Le titre et le cri restent lisibles en petit. |
| Groovy | Shrikhand | L’italique épais évoque une affiche. Ses empattements et ses lettres détachées s’éloignent du script de Groovy. |

- Letterhend propose une licence Webfont/E-Pub pour l’incorporation par `@font-face`. La fonderie indique une couverture multilingue et propose une variante extrudée. [Ramdone](https://www.letterhend.com/product/ramdone-retro-script/) · [Licences Letterhend](https://www.letterhend.com/licenses/)
- La version de démonstration de Hippie Groovy est réservée à l’usage personnel. La boutique de Hoperative propose un fichier WOFF dans l’offre commerciale. La couverture du français et la portée de l’incorporation méritent une confirmation auprès de la fonderie pour un usage sur CappyCap. [Notice de l’auteur](https://www.dafont.com/hippie-groovy.font) · [Boutique Hoperative](https://hoperative.gumroad.com/l/HippieGroovy)
- HP Typework propose une licence Webfont pour l’incorporation par `@font-face`. Groovy est livré en versions Script et Extrude. Son inventaire français exact reste à confirmer sur un fichier acquis sous licence. [Groovy](https://hptypework.com/font/groovy/) · [Licences HP Typework](https://hptypework.com/licenses/)

Le site charge deux fichiers WOFF2 locaux sous licence SIL Open Font License 1.1. Bagel Fat One habille les grandes accroches, les chapitres, le nom et le cri de Cappy. Syne sert aux formulaires, annonces et menus, avec une graisse limitée à 650 pour éviter d’élargir les libellés. Les tables de caractères des quatre familles essayées incluent les accents français usuels, `œ`, les apostrophes typographiques et `!`. [Bagel Fat One](../app/fonts/OFL-Bagel-Fat-One.txt) · [Syne](../app/fonts/OFL-Syne.txt) · [Pacifico](https://github.com/google/fonts/blob/main/ofl/pacifico/OFL.txt) · [Shrikhand](https://github.com/google/fonts/blob/main/ofl/shrikhand/OFL.txt)

## Logo, paysages et mouvement

- L’alpha a été nettoyé sur l’illustration officielle. La peinture, les oreilles, les lunettes, la fleur rose et le liseré crème ont été conservés. Le favicon contient les formats 16, 32 et 64 px. L’en-tête et le menu utilisent le 64 px, iOS le 180 px et le manifeste les formats 192 et 512 px.
- Une peinture responsive reste visible pendant le défilement, depuis le hero jusqu’au dernier panneau. Les paysages panoramiques et les illustrations portrait gardent leurs proportions. Les chapitres Rappels, Projets et Assistant ont leur propre peinture, avec un voile local sous les textes. Les rubriques secondaires reprennent les décors existants qui correspondent à leur thème.
- Fleurs et feuilles se balancent à des rythmes différents. Deux plans de nuages dérivent. Les rubans, papiers et lueurs ont leurs propres mouvements. Le halo et le balancement du portrait de Cappy accompagnent son bouton. Motion suspend les animations décoratives lorsqu’elles quittent l’écran. Les pétales tombent uniquement sur l’Accueil et les mouvements décoratifs respectent la préférence système.
- Le changement de route monte la bulle « CAPPYYYYYY !!! » pendant le saut, puis révèle la scène suivante par une découpe animée. Les phases totalisent environ une seconde quand la route est prête. Le retour et l’avance du navigateur réutilisent le routage existant. Rive CLI 1.11.0 est disponible. La transition et les décors utilisent Motion et CSS, les ressources fournies ne contenant aucun personnage articulé `.riv`.

Illustration du saut générée avec l’outil intégré à partir du logo et de la miniature comme références. La consigne demandait un Cappy entièrement peint à la gouache, vu en plein saut, aux deux oreilles rondes, aux lunettes et au sac violets, isolé sur un fond alpha, avec les pattes visibles et l’anatomie d’un seul tenant. [Cappy en plein saut](../public/capy/botanical/cappy-envol.webp)

## Fichiers concernés

| Zone | Fichiers |
| --- | --- |
| Marque et icônes | `app/apple-icon.png`, `app/favicon.ico`, `app/manifest.ts`, `public/capy/brand/`, `components/animated-nav.tsx` |
| Typographie | `app/fonts/`, `app/layout.tsx`, `app/globals.css`, `app/pop-seventies.css` |
| Décors et titres | `app/page.tsx`, `app/rubriques/[rubrique]/page.tsx`, `app/rubriques/mobilite/page.tsx`, `app/painted-worlds.css`, `components/botanical-artwork.tsx`, `components/botanical-decor.tsx`, `components/capy-hero.tsx`, `components/dashboard-projects.tsx`, `components/home-cappy.tsx`, `components/mobility/mobility-planner.tsx` |
| Transition | `app/liquid-pop.css`, `app/pop-seventies.css`, `components/liquid-page-transition.tsx`, `lib/liquid-motion.ts`, `public/capy/botanical/cappy-envol.webp` |
| Accessibilité du chat | `components/assistant-search.tsx` |

## Vérifications

- Next.js, TypeScript et ESLint passent avec les commandes `npm run build`, `npm run typecheck` et `npm run lint`.
- Chromium a contrôlé 13 écrans à 320, 390, 768, 1 024 et 1 440 px. Les tests couvrent le débordement horizontal, les titres, les images, les couches peintes pendant le défilement, les icônes et la préférence de mouvement réduit.
- La transition a été vérifiée à 390 et 1 440 px. Elle a été exercée avec la souris, le clavier, Échap, deux clics rapprochés, le retour, l’avance et la récupération du focus après l’arrivée.
- Axe a contrôlé six écrans mobiles sans relever de violation confirmée. Le contraste des textes sur les peintures et les dégradés requiert aussi une inspection visuelle.
- Les parcours couvrent la recherche et les filtres Logement, le comparatif, le favori et le rappel, l’offre Carrière, la création d’un dossier, le profil, un brouillon et le téléchargement d’un PDF archivé. La checklist Mobilité, le projet et la conversation ont été rouverts après rechargement.
- Les appels Logement, Carrière et Chat ont utilisé des réponses simulées conformes aux contrats de l’application. Les quotas Groq et Tavily ont été préservés.

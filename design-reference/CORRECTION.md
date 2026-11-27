# CappyCap · Correction d’après la démo originale

Référence analysée dans Chromium à partir de `design-reference/incoming/reference.html`. Le fichier et ses images proviennent de `CappyCap_Reference_Originale_Pour_Codex.zip`, ajouté au dépôt dans `34d8988`. Le ZIP a été extrait comme source de comparaison. La branche de refonte part de la version Preview `b4aa989`.

## Comparaison de l’accueil

| Démo originale | Preview b4aa989 | Adaptation |
| --- | --- | --- |
| Cadre indigo, tablette peinte de 406 px à 1 440 px et accès latéraux | Grand bandeau crème à deux colonnes, fond illustré à droite | Panorama sur toute la largeur, cadrage mobile vertical et navigation éditoriale dans la pénombre du paysage |
| Quatre accès pastel aux bords irréguliers au premier plan, dock ivoire de cinq destinations | Quatre cartes régulières sur un fond clair après le bandeau | Plaques asymétriques en relief au premier plan, dock ivoire et sélection lavande |
| Cappy au cœur de la peinture, cercle lumineux et bouton flottant avec portrait rond | La fleur et Cappy restent du côté illustré, ouverture d’une carte de résumé | Cappy repose sur la fleur en pleine scène. Le halo, le bouton avec portrait et la bulle en nuage sont à portée du clic et du clavier |
| Fenêtre de conversation indigo et bulles crème avec avatar, iris bleu au changement d’univers | Conversation en section claire et transition elliptique oblique | Fil de conversation dans un atelier peint et une lueur indigo, bulles à loge et portrait peint, iris bleu et apparition « CAPPY » |

La démo incorpore du texte et des contrôles dans les images rendues. Les sept nouveaux panoramas ont été redessinés en entier par génération d’images à partir des peintures déjà approuvées. Ils se trouvent sous `public/capy/botanical/wide/`. Les illustrations verticales de la précédente livraison restent les variantes mobiles. La peinture de l’accueil montre Cappy posé sur sa fleur, conformément à la correction demandée. Le cadrage sur ordinateur s’adapte à la largeur disponible et présente les contrôles en React.

## Interface

- `CapyHero` et `BotanicalArtwork` présentent le tableau et choisissent le bon cadrage sans charger deux images principales. `PaintedNavigation` donne accès aux différents univers, et les raccourcis d’accueil mènent aux vraies pages et sections.
- `BotanicalDecor` anime les feuillages à deux rythmes, le nuage et la fleur. Les rubans et papiers apparaissent dans les univers concernés. Les étincelles et le halo éclairent les scènes. Les pétales tombent à l’accueil. Les animations respectent le mouvement réduit et les décors continus s’arrêtent hors champ.
- `HomeCappy` projette en lecture seule les échéances, tâches, favoris, documents et données de mobilité enregistrés. Le fil du chat conserve ses réponses, citations, contrôles d’envoi et états de chargement. Les portraits, les bulles et le fond forment son nouvel habillage.
- Les formulaires Logement, Emploi et Mobilité utilisent des plaques aux bords irréguliers et des champs gravés. Les résultats gardent leurs cartes à deux plans et leurs fiches tactiles. Rappels, Projets et la conversation ont leur propre fond peint.

Les moteurs de recherche, les agents, les contrôles de filtres et de statut, les favoris, les checklists, les documents et PDF et les clés de stockage existantes servent les mêmes composants. La veille conserve son état désactivé.

## Création des panoramas

Le préambule a été associé à chacune des sept descriptions.

```text
Create a very wide LANDSCAPE full-bleed illustration around 16:9 or wider, not portrait or square. A richly layered European storybook environment for CappyCap used as a continuous website painting. The uploaded painting is an approved art direction and morphology reference. Closely preserve Cappy's orange round facial structure, short broad rounded muzzle, EXACTLY TWO equal tiny short round ears, warm pink cheeks, violet aviator goggles and rounded body. No pasted head, no double contour, no surreal anatomical changes. Highly finished detailed painterly brushwork like the input reference, depth and natural lighting, no UI, no text, logos, or framing. This is a natural scene, keep the space at left of frame organic rather than a uniform flat background.
```

### accueil

```text
Extend the approved scene in the reference to a full-screen garden. Keep the sleeping orange Cappy with goggles and violet backpack resting on the gigantic pink hibiscus as the same main subject, fully visible from both ears to feet, at x=68%, y=52%, occupying only one-third of overall width. Extend the blue sky, cream Mediterranean arches and reflective ornamental pool to both edges and above. On the LEFTMOST 38%, compose a softly shadowed teal-green garden, comparatively low local detail and darker midtones behind future type. Let a branch frame the top edge naturally. On the right keep warmly sunlit flowers and dramatic sky. Leave the bottom eighth as garden vegetation and reflections where small real navigation plaques can fit.
```

### logement

```text
Expand the approved village scene horizontally. Preserve Cappy leaning on ivory balcony in a short compact pose, on the right third facing the Mediterranean student village, cream stucco and ocher roof tiles, trailing pink bougainvillea, billowing cream curtains and golden afternoon reflections on canal. Left third quiet shaded olive garden with simple foreground and architectural silhouette, right opens to very warm and bright village and painted windows. Cappy's entire head and paws in the central horizontal strip.
```

### emploi

```text
A campus greenhouse workshop, glass vaulted ceiling, elevated timber passages with railings, thin cords with blank hanging papers among ivy, warm dusty olive, yellow light and petrol green. Cappy at x=70% seated at a worn wooden desk, attentive eyes and violet laptop, searching opportunities. Place the quiet shadowed green greenhouse wall on the left third, with warm central perspective into the greenhouse, strong illustrated foreground and depth. Entire Cappy head and paws in mid-height crop.
```

### candidatures

```text
An elegant brown-walnut and aubergine campus reading room with full bookcases, quiet lamps, little gold embellishments, creamy blank letters and papers. At x=70%, Cappy carefully preparing an envelope at a polished illustrated desk under lamp glow, violet eyewear and purple bag. Light through high arched opening on the far right. Leave the LEFT third mostly unlit dark plum library for overlay. Whole Cappy head, goggles and ears in mid-height crop.
```

### rappels

```text
An intimate and magical illustrated study near nightfall, a close wooden desk with golden brass clock on edge, small amber lamp, antique inkpot, open unlettered notebook, papers hanging above the desk on a string with tiny pegs, lush wisteria outside an arched window, warm plum shadows. Cappy at x=72%, holding a violet pencil and facing left toward empty pages, fully integrated into the same illustration. Provide most central light on the right with darker quiet brown-plum on left third.
```

### mobilite

```text
Illustrate a panoramic travel terrace overlooking a blue bay. On right Cappy stands with violet suitcase, bundled maps and a dark lilac traveling scarf, in a confident posture beside cream arches and waving fabric ribbons. Far hills perspective and sparkling morning water. Deep desaturated ocean-blue cliff foreground on the left third below an arched stone canopy, a clear right composition with bright early light and plant silhouettes for depth.
```

### projets

```text
Paint a creative artist workshop overflowing onto a garden terrace. Right side Cappy is seated at a real small wooden easel with brush in his paw, sketchbooks and a miniature wooden arch maquette in the same scene. Peach and orange flowers, iris and distant wisteria, cobalt water, warm coral afternoon reflected light. On the left quiet deep reddish cedar craft workshop shadows, low detail for type, and a slight ivy foreground. The right-side orange Cappy from purple goggles to feet should be framed by the sunlight in the center-right.
```

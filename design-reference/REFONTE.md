# CappyCap · Dream Botanical Editorial 3D

La branche `feature/cappycap-visual-redesign` part de `cea5b8b`, qui contient la fusion de la branche carrière et le dossier `DESIGN CAPPY`. Le travail se fait dans un GitHub Codespace Linux x86_64. Le dossier Windows est local à l’ordinateur de l’utilisateur. Le contenu de `DESIGN CAPPY` a été vérifié sur `origin/main`.

## Références et provenance des images

| Ressource | Usage |
| --- | --- |
| `DESIGN CAPPY/illustrations_pretes/01_accueil_conserve.webp` | Peinture fournie de Cappy sur la fleur. Affichée au premier plan de l’accueil et en portrait dans la conversation et la transition. |
| `DESIGN CAPPY/illustrations_pretes/02_logement_redessine.webp` | Peinture Logement fournie, redessinée intégralement d’après le manifeste. Le PNG est l’autre format de la même scène. |
| `DESIGN CAPPY/references_non_deployables/concept_six_ecrans_UI_dessinee.png` | Référence de composition et de palette. Les textes et contrôles y sont peints. |
| `public/capy/botanical/{emploi,candidatures,rappels,mobilite,projets}.webp` | Cinq nouvelles peintures réalisées avec l’outil Image Generation à partir des deux scènes fournies, puis optimisées en WebP. |
| `public/capy/botanical/{feuillage,hibiscus,nuage}.webp` | Trois calques transparents peints, animés indépendamment dans les bandeaux visibles. Les pétales tombants sont propres à l’accueil. |
| `public/capy/characters/`, `public/capy/animations/` | Kit historique pour les petites mascottes, les rubriques génériques et le laboratoire de développement. |

Le manifeste du dossier déclare les anciens montages de tête impropres à un usage final. Les fichiers de ces montages, les éventuels ZIP, `reference.html`, les sources avec pièces articulées et les fichiers `.riv` ou `.rev` étaient absents du dossier publié lors de l’audit. La comparaison visuelle s’appuie sur la planche de six écrans et les deux peintures, avec un cadrage horizontal propre au bureau. Les feuillages, fleurs et nuages ajoutés sont des calques autonomes. L’architecture et les drapés peints dans les sources restent solidaires de chaque image.

## Mise en œuvre

- `app/layout.tsx`, `app/globals.css` et `app/liquid-pop.css` chargent Fraunces et Nunito Sans via `next/font/google` et appliquent les couleurs, surfaces, formulaires et états de focus.
- `components/capy-hero.tsx`, `botanical-artwork.tsx` et `botanical-decor.tsx` cadrent les sources selon la rubrique et le viewport. Le défilement reste natif. Motion pilote le panneau de l’accueil, la transition et la visibilité des calques.
- `components/home-cappy.tsx` lit les données via les mécanismes existants. Les liens pointent vers le vrai dossier, les documents, les rappels, la mobilité et le chat. Ouvrir ce panneau ne déclenche aucun appel serveur.
- Motion 14.14.0 est repris de l’installation locale et enregistré dans le manifeste de la branche. Les composants utilisent Lucide 0.577.0. Lenis 1.3.29 était présent dans les modifications locales et le défilement natif est conservé.

## Matrice de non-régression

| Parcours | Code existant protégé | Vérification |
| --- | --- | --- |
| Accueil et navigation | Liens Next.js, orchestration de transition et raccourcis de rubrique | Entrée et Échap, focus, liens, déplacement réduit, menu mobile, bandeau |
| Logement | `/api/housing`, `/api/housing/suggestions`, critères, galeries, comparatif, favoris du navigateur | Recherche, filtres, photo, fiche, comparatif, favori, tactile et rechargement |
| Emploi | `/api/career`, découverte, validation, classement, workspace local | Critères, offre, checklist, échéance, statut, tâche favorite et veille à venir |
| Candidatures et documents | Profil, génération, PDF et IndexedDB | Brouillon et téléchargement, document retrouvé après rechargement |
| Favoris et rappels | Workspace partagé entre pages | Données de Logement, Emploi et tâches affichées ensemble et accessibles depuis l’accueil |
| Mobilité et projets | Profil, générateur de tâches, progression et stockage du navigateur | Création de dossier, tâche cochée, rechargement et affichage sur l’accueil |
| Chat et Web | `/api/chat`, historique, citations et réponse locale de checklist | Demande Web avec réponse de test, réponse locale servie par la vraie route et commande carrière avec Groq |

## Rive

Le CLI officiel 1.11.0 est opérationnel dans le Codespace. Un projet vierge créé sous `/tmp` passe `rive --verify` avec zéro erreur et zéro avertissement. Cette commande valide le projet et ne produit pas de fichier d’exécution. L’URL de bouclage de Rive Desktop désigne l’ordinateur Windows depuis lequel elle est configurée. Aucun outil de ce MCP Windows n’est accessible dans cette session Linux. [Guide Rive CLI](https://rive.app/cli)

Pour articuler Cappy, exporter depuis Windows un `.riv` validé accompagné du projet modifiable et des pièces dessinées séparément avec leurs chevauchements naturels. Le runtime React pourra être choisi selon les fonctionnalités effectivement utilisées par ce fichier. Les événements à relier sont le survol et le focus du personnage, le début de requête, les premières réponses, l’enregistrement réussi, l’ouverture d’un dialogue et la transition de rubrique. La préférence de mouvement réduit et la variante picturale restent gérées par l’interface. [Data Binding Rive](https://rive.app/blog/getting-started-with-data-binding)

## Prompts des ressources générées

Le préambule a été utilisé tel quel pour les cinq scènes, suivi du passage spécifique à chacune.

```text
Create one new complete vertical 3:4 environment painting for the student web app CappyCap. The attached home and housing paintings are approved visual references for CHARACTER MORPHOLOGY and BRUSHWORK only, not edit targets. Match the warm painterly 3D-gouache rendering, bold blue sky, rich botanical foliage, warm cream stone, visible diffuse brush texture, and orange capybara with wide round head, short broad snout, exactly TWO small equally short rounded ears at matching positions, violet aviator goggles, rosy cheeks and violet backpack. Paint head, neck, limbs, body, fur, eyewear and texture together in the same perspective and lighting, no pasted facial parts or ghost contours. Render the full setting and ONE character in the middle of the image, visible in a wide central crop, with distinctive pose. Deep frame layers, very large tropical blooms, realistic volumetric painterly lighting and peaceful expression. A full-bleed artwork, not a mockup. No text, no lettering, no icons, no borders, no UI or UI-shaped placeholders.
```

### stages

```text
Cappy is focused at a walnut desk with a violet laptop, open sketchbook and pencil cup in a sunlit open-air campus conservatory. Violet bougainvillea vines drape a stone colonnade, powder blue sky with clouds, canary yellow hibiscus, rich green leaves. Have Cappy facing slightly left with front paws on the keyboard, slightly raised eyebrows and a concentrated but friendly look.
```

### candidatures

```text
Cappy cheerfully assembles an application at an ivory desk in an airy botanical reading room, lifting a blank cream envelope with one paw. Blank stationery and a violet pen, pastel lavender flowers, coral hibiscus and warm peach light, with stone garden arches beyond. Big delighted smile, seated in a clear silhouette. No laptop. No readable writing on papers.
```

### rappels

```text
Cappy stands to the right of a blank notebook with simple empty geometric checkboxes at a pale stone table in a flowering courtyard. One paw holds a violet pencil, attentive gentle expression with open eyes. Visitors could remember this scene by its marble pavilion, abundant wisteria, pink hydrangeas and warm afternoon light. No text or glyphs whatsoever in the notebook.
```

### mobilite

```text
Cappy is a joyful traveler standing on a paved hilltop terrace next to a little violet wheeled suitcase, gazing out over lush terraced mountains and ivory arches crossing a cobalt-blue bay. Huge yellow hibiscus, palm leaves, blue sky and distant soft clouds; a draped ribbon on stone in the distance. Cappy wears matching violet goggles and backpack, with warm morning rim light and a confident adventurous pose.
```

### projets

```text
Cappy dreamily paints at a small wooden easel in a secluded botanical garden studio, holding a small brush. Its open violet satchel and a few blank sketchbooks sit next to a warm limestone bench. Iris, deep sea-green leaves, lilac and giant orange flowers frame a sky-lit arch and sparkling garden pool. Relaxed smile and original three-quarter pose, softly dappled afternoon sun.
```

Les calques transparents ont été réalisés avec la peinture de l’accueil comme référence.

### feuillage

```text
Paint one cropped botanical sprig of four glossy, long tropical leaves on a short curved stem, a single isolated asset with a transparent background for a webpage foreground. Delicate painted gouache brush texture like the attached approved painting, sunlit yellow-green edges, deep fern-green shadows, high quality organic silhouettes. Leaves overlap each other naturally, no extra stems breaking away, no earth or pot, no text, no cast background, no character. Whole central silhouette with air around, horizontally in the middle.
```

### hibiscus

```text
Paint one large pink hibiscus flower with 5 curved petals, warm pale pink highlights and golden stamens, on transparent background. Isolated full flower with no leaves or ground. Dream Botanical Editorial three-dimensional brushwork and sky-lit warmth matching the pink hibiscus of the attached illustration (style reference only). Can be used as a discreet decorative foreground element. No outline, no shadows on the background, no text, no character. Flower well inside frame.
```

### nuage

```text
Paint one isolated soft sky-white cloud with a distinctive sweeping wispy tail, painterly gouache with faint warm pink and periwinkle edge shadows matching the clouds of the attached illustration (reference only). Wide horizontal composition with one cloud occupying the central strip, fully transparent background outside the cloud. No blue backdrop, landscape, surrounding haze, cast shadows, characters, or lettering. The soft edge should look natural on a bright blue sky.
```

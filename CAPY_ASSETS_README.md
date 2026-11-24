# CapyCap Design Kit — fichiers fournis par l’utilisateur

Ce dossier regroupe **16 fichiers sources** : 8 WebP statiques et 8 GIF animés. Il comprend leurs exports PNG et un manifeste avec des noms et des chemins adaptés à Next.js.

## Installation
1. Dézipper le pack.
2. **Copier le contenu de `public/capy/`** dans `<votre-projet>/public/capy/` en conservant les sous-dossiers `characters/`, `animations/` et `references/`.
3. Copier `asset-manifest.json` à la racine du projet (optionnel, mais recommandé).
4. Ouvrir CapyCap et consulter le laboratoire `/capy-lab` en développement.

## Ce que tu peux utiliser immédiatement
- `public/capy/characters/*.png` : neuf Capy isolés transparents (dont studieux extrait du premier photogramme d'un GIF, et quatre extraits d'une planche).
- `public/capy/animations/*.gif` : huit animations qui doivent fonctionner avec de simples balises `<img>`.
- `public/capy/animations/*-poster.png` : images de repli et pour les utilisateurs demandant moins de mouvement.
- `public/capy/references/*.webp` : planches à ne pas afficher dans les cartes et messages de l'app ; ce sont des références de design uniquement.

## Limites importantes
- **Aucun fichier Rive `.riv` n’est présent.** Ces GIF ne possèdent pas de rig ou de machine à états Rive. Pour Rive, dessiner ou exporter des composants vectoriels indépendants, rigguer dans Rive et exporter un `.riv` dans l’éditeur.
- Les variants `explorateur` et `creatif` ne sont pas isolés en haute qualité dans cet upload : utiliser provisoirement Capy classique ou créer de futurs assets spécifiques, sans couper une planche.
- Certaines images sont visuellement proches mais pas identiques (le trait et les proportions changent). Comparer dans `capycap_contact_uploads.png`.
- Les visuels animés ne doivent pas tourner partout en permanence : animation déclenchée au bon moment, mouvement réduit pris en charge, état contrôlé par la logique réelle de l’application.

Voir `asset-manifest.json` pour l’inventaire exact.

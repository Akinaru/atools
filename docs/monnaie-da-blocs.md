# Monnaie : la DA « Blocs »

**L'idée** : l'argent du mois est fait de blocs. Chaque bloc est aussi large que ce qu'il pèse, et la couleur ne sert qu'à l'argent. Tout le reste est neutre.

## Couleurs

| Usage | Tuile (texte foncé dessus) | Trait, sombre | Trait, clair |
| --- | --- | --- | --- |
| Ce qu'il reste, revenus | `#45d3a1` | `#22b384` | `#00805f` |
| Mis de côté | `#7db0ff` | `#5792f7` | `#2a6fd6` |
| Plaisir | `#ff9468` | `#ee6b3a` | `#e0452a` |
| Charges | `#c799f5` | `#ae7bee` | `#7d45b8` |

- Un usage garde sa couleur sur tous les écrans. Boutons, onglets et sélections sont noirs ou blancs, jamais colorés.
- Les traits sont vérifiés pour le daltonisme sur le fond des cartes, dans les deux thèmes. À refaire si une couleur change.
- Dettes et avances : gris. Un compte : tuile neutre (`data-plain`).
- Rouge et vert de texte : seulement pour dire mauvais ou bon.

## Texte et formes

- Archivo, un peu élargie pour les gros montants. Une seule figure géante par écran : celle de la première tuile.
- Cartes de 22 px de rayon, sans bordure ni ombre, à 10 px les unes des autres. L'ombre est réservée à ce qui flotte (menus, bulles).
- Les graphiques sont dessinés à leur taille réelle (`useWidth`) : leurs textes restent lisibles sur téléphone.

## Comportement

- Une tuile choisie pilote toute la page du mois. Survoler montre, cliquer garde, Échap enlève.
- « D'habitude » est toujours la moyenne des 3 mois d'avant, en pointillé ou en petit repère vertical.
- La couleur pleine est ce qui est arrivé, le pointillé ce qui est estimé.
- Mouvements courts, coupés si le système demande moins d'animations.

## Mots

Tutoiement, phrases courtes, un fait par ligne : « Il te reste », « 51 € de plus », « Il te manquerait 120 € au 31 ».

## Où c'est

`ui/monnaie.css` (couleurs, boutons, champs), `ui/blocs/blocs.css` (cadre, tuiles, cartes, page du mois), `ui/Screen.tsx` (cadre commun), `ui/kit.tsx` (`Tile`, `Panel`…).

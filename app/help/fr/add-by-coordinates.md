---
title: Ajouter une géométrie d'esquisse en saisissant les coordonnées
summary: Saisissez les points exacts pendant le tracé ou dans le panneau d'esquisse : coordonnées absolues, relatives et polaires pour les lignes, arcs, cercles, ellipses, coniques et splines.
keywords: coordonnées relatives, coordonnées polaires, arc saisi, @, coordonnées, saisie au clavier, saisie numérique, position exacte, x y, coordonnées absolues, accessibilité, sans souris
from: 1586a06c
---

Quand vous connaissez les valeurs, les saisir est plus rapide que cliquer et coter. **Ajouter par coordonnées** se trouve dans le panneau de droite dès qu'une esquisse est ouverte. Il permet aussi de construire une esquisse sans pointeur.

Les coordonnées sont exprimées en millimètres, dans les axes propres à l'esquisse : x vers la droite et y vers le haut lorsque vous regardez l'esquisse, avec (0, 0) à l'origine (le cercle rouge avec une croix).

## Comment saisir un point

| Vous saisissez | Cela signifie |
|---|---|
| `x, y` ou `#x, y` | Ce point, mesuré depuis l'origine. Un espace fonctionne aussi bien que la virgule |
| `@dx, dy` | À cette distance du dernier point |
| `d<a` | Une distance `d` depuis l'origine, à `a` degrés, dans le sens antihoraire depuis l'axe X |
| `@d<a` | Identique, depuis le dernier point |

Le dernier point est celui que vous avez saisi ou cliqué précédemment. Dans le formulaire, chaque champ se calcule à partir du champ situé au-dessus. Lorsque rien n'a encore été saisi, c'est l'extrémité de la dernière ligne ou du dernier arc.

## Saisir pendant le tracé

Avec un outil de dessin choisi, vous pouvez saisir un point à l'endroit où vous cliqueriez.

- Avant le premier point, saisissez un nombre, `-`, `@` ou `#` : une zone de saisie s'ouvre au niveau du pointeur. Saisissez le point puis appuyez sur {{key:Enter}}.
- Après le premier point, un nombre ouvre la zone de dimension (longueur, rayon, etc.). Si vous saisissez une virgule ou `<` dans cette zone, la saisie est interprétée comme un point. Saisir `@` ouvre toujours la zone de point.
- Un point saisi exactement sur un point existant lui est relié.

Par exemple, avec {{ui:Ligne}} : saisissez `0,0`, puis `@30<0`, puis `@0,20`.

## Ajouter une forme depuis le panneau

1. Ouvrez une esquisse (voir [Dessiner votre première esquisse](topic:sketch-basics)).
2. Dans le panneau de droite, faites défiler jusqu'à **Ajouter par coordonnées**.
3. Choisissez la forme dans **Ajouter**.
4. Remplissez les champs :

| Forme | Champs |
|---|---|
| Ligne, Ligne d'axe | **De**, **À** |
| Rectangle | **Coin**, **Coin opposé** |
| Cercle | **Centre**, **Rayon** |
| Point | **Position** |
| Arc par trois points | **Début**, **Passe par**, **Fin** |
| Arc depuis le centre, le début et l'angle de balayage | **Centre**, **Début**, **Angle de balayage** (un angle négatif va dans le sens horaire) |
| Arc depuis le début, la fin et le rayon | **Début**, **Fin**, **Rayon** |
| Arc tangent | **Fin** : l'arc part de l'extrémité de la dernière ligne ou du dernier arc |
| Ellipse | **Centre**, **Extrémité du grand axe**, **Rayon du petit axe** |
| Conique | **Début**, **Sommet**, **Fin**, **Rho** (vide signifie 0.5, une parabole) |
| Spline | **Points**, séparés par des points-virgules : `0,0; @10,5; @10<-30` |

5. Choisissez {{ui:Ajouter}}, ou appuyez sur {{key:Enter}} dans n'importe quel champ.

La forme apparaît et la barre d'état indique à partir d'où le prochain `@` est compté. Chaque ajout correspond à une seule étape d'annulation. Un champ qui ne peut pas être lu est signalé dans la barre d'état.

## Exemple : contour d'une plaque avec fente, saisi

1. Ouvrez une esquisse sur **Plan de face**.
2. **Ajouter** : Rectangle. **Coin** : `-50, -30`. **Coin opposé** : `50, 30`. {{key:Enter}}.
3. **Ajouter** : Cercle. **Centre** : `-30, 0`. **Rayon** : `5`. {{key:Enter}}.
4. **Centre** : `30, 0`. **Rayon** : `5`. {{key:Enter}}.
5. Choisissez {{ui:Quitter l'esquisse}}, puis {{ui:Extrusion}} : une plaque de 100 × 60 avec deux trous de 10 mm.

## La géométrie saisie est placée, pas contrainte

Les coordonnées saisies placent la géométrie au bon endroit, mais elles ne sont **pas des contraintes**. Les formes restent bleues (sous-contraintes) et peuvent bouger si vous les faites glisser ou si vous modifiez une autre cote :

- un rectangle saisi possède ses propres contraintes de coin, horizontales et verticales, comme un rectangle tracé, mais rien ne le lie à l'origine ;
- une ligne saisie n'a pas de contrainte horizontale ou verticale, même si vous avez saisi une ligne horizontale ;
- le centre d'un cercle saisi reste libre.

Pour rendre l'esquisse entièrement contrainte, ajoutez ensuite des cotes et des contraintes (voir [Contraindre complètement une esquisse](topic:relations-dimensions)). Par exemple, sélectionnez un coin de rectangle et l'origine, puis choisissez {{ui:• Coïncidente}}, ou cotez les centres des cercles depuis l'origine.

:::note
Sans pointeur, vous pouvez aller jusqu'à ce point : déplacez-vous jusqu'à une ligne de plan dans l'historique avec {{key:Tab}} et les touches fléchées, appuyez sur {{key:Enter}} pour la sélectionner, appuyez sur {{key:S}} pour esquisser, ajoutez des formes ici, puis atteignez **Modifier** à côté de chaque cote et {{ui:Quitter l'esquisse}} avec {{key:Tab}}. La sélection de géométrie, donc l'ajout de contraintes ou de nouvelles cotes, nécessite encore un clic ou un toucher dans cette version.
:::

## Limites

- Les rectangles, cercles et côtés saisis ne sont pas liés à l'origine. Ajoutez des contraintes ou des cotes pour cela.
- Une extrémité saisie exactement sur un point existant lui est reliée (lorsque **Contraintes pendant le tracé** est activé dans Paramètres). Les coins d'un rectangle ne le sont pas.
- Les angles sont exprimés en degrés et les longueurs en millimètres. Les sommes comme `10+5` ne sont pas lues dans ces champs.

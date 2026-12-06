---
title: "Illustrations techniques : dessins au trait, images et feuilles"
summary: Exportez une vue quelconque en dessin au trait vectoriel (SVG ou PDF) avec trois épaisseurs de trait, arêtes cachées en pointillés ou omises, faces de coupe hachurées et remplissages facultatifs, ou en PNG ; placez plusieurs vues sur une même feuille.
keywords: illustrer, dessin au trait, illustration technique, svg, pdf, png, arêtes cachées, silhouette, hachures, feuille, export
from: d4d3d9ea
---

{{ui:Exporter}} dans le groupe {{ui:Sortie}} ouvre la boîte d'export :

- {{ui:Quoi}} : la scène telle qu'elle est, une seule vue, ou toutes les vues.
- {{ui:Au format}} : **PDF** ou **SVG** (dessin au trait vectoriel ; les deux sont écrits à partir du même dessin), **PNG du dessin au trait**, ou une **image PNG de la vue 3D** (jusqu'à 4096 pixels de large), et le [fichier 3D interactif](topic:illustrate-interactive).
- {{ui:Pages}} : une vue par page, ou toutes les vues sur une feuille, avec son nom dessous. {{ui:Papier}} : A4, A3, Letter ou Tabloid.
- {{ui:Lignes cachées}} : en pointillés ou omises. {{ui:Remplissages}} : tels que la vue les présente, aucun, couleurs unies ou ombrés. {{ui:Dessiner aussi les arêtes douces}} ajoute des traits de détail.

Le dessin au trait a trois épaisseurs : contours (silhouettes, arêtes ouvertes et contours de coupe), arêtes vives, et traits de détail. Les faces de coupe d'une section ou d'une découpe en boîte sont hachurées. Les vues éclatées reçoivent des lignes de trajectoire en traits mixtes depuis la position de chaque pièce ; les repères, les annotations, la liste des pièces et la loupe sont aussi dessinés.

Le dessin au trait est calculé à partir de la forme des pièces par la méthode des maillages (la même que celle de la feuille de dessin de PartCraft, sans le noyau exact), de sorte que les faces courbes sont dessinées par leurs facettes, telles que le modèle les contient.

## Pas encore disponible

- Les images PNG exportées ici reprennent le rendu propre à la notice. Pour une image rendue, réalisez-la dans [l'espace de travail Rendu](topic:render), puis placez-la sur une vue avec {{ui:Image calculée}}.

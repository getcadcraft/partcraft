---
title: Liste des pièces, vues éclatées et déplacement des pièces
summary: Donnez aux pièces d'un assemblage un numéro, une description et un matériau, lisez et téléchargez la nomenclature, créez des vues éclatées par étapes ou automatiquement, déplacez à la main les pièces non liées, définissez les limites des liaisons et exportez tout l'assemblage en STL, 3MF ou nomenclature.
keywords: nomenclature, liste de pièces, numéro de pièce, matériau, masse volumique, csv, vue éclatée, éclater, réduire, lignes de trajectoire, déplacer une pièce, glisser, manipulateur, translation, rotation, limites de liaison, export d'assemblage, étape d'assemblage, dessin d'assemblage, repères
from: a59001ac
---

Ces outils se trouvent dans le panneau de droite d'un assemblage (voir [Construire un assemblage](topic:build-assembly)).

## Propriétés de la pièce

Sélectionnez une pièce dans la liste à gauche. Sous **Propriétés de la pièce**, définissez :

- **Numéro de pièce** (40 caractères au maximum) et **Description** (200 au maximum).
- **Matériau** : un matériau courant avec sa masse volumique, ou **Masse volumique personnalisée…** pour la saisir en g/cm³. Le panneau affiche alors la masse de la pièce.

Les propriétés appartiennent à la pièce : chaque copie la partage. Elles sont enregistrées dans le fichier d'assemblage.

## Nomenclature

Sans sélection ({{key:Esc}}), le panneau affiche la **Nomenclature** : une ligne par pièce, avec son numéro de repère, sa quantité (le nombre de copies), son numéro de pièce, son nom, son matériau et sa masse. Les numéros de repère suivent l'ordre de première apparition des pièces dans la liste. Les masses utilisent le volume de chaque pièce (du solide facetté construit par le noyau maillage, légèrement sous-estimé pour les pièces rondes) et son matériau ; une pièce sans matériau n'a pas de masse, et il n'y a alors pas de total.

Avec des [sous-assemblages](topic:build-assembly) dans l'assemblage, **Liste** propose trois formes : **Pièces seulement (toutes les pièces)** (chaque pièce une fois, où qu'elle se trouve), **Niveau supérieur** (les pièces propres à l'assemblage, et une ligne pour chaque sous-assemblage différent avec sa quantité) et **Indentée** (chaque sous-assemblage suivi de ce qu'il contient, numéroté 2.1, 2.2 …). La masse d'un sous-assemblage est la somme de ses pièces et n'apparaît que si toutes ont un matériau.

{{ui:Télécharger le CSV}} enregistre la liste affichée dans un fichier CSV (également **Exporter › Nomenclature (CSV)**). Il s'ouvre dans n'importe quel tableur ; un texte qui commence par = ou + reçoit une apostrophe en début, pour que le tableur ne l'exécute pas comme une formule.

## Vues éclatées

Une vue éclatée écarte les pièces pour les illustrations. Elle ne modifie jamais les liaisons ni la position réelle des pièces : l'enregistrement, les vérifications de collision et les exports utilisent les positions réelles.

1. Sans sélection, choisissez {{ui:Nouvelle vue}} sous **Vues éclatées**.
2. Sous **Ajouter une étape**, cochez les pièces que l'étape déplace, choisissez une **Direction** (+X … −Z, la normale d'une face sur laquelle vous cliquez, ou **Glisser une flèche dans la vue**) et une **Distance**, puis {{ui:Ajouter l'étape}}. Avec **Glisser**, faites glisser la flèche puis relâchez : l'étape prend la direction et la distance que vous avez glissées.
3. Ajoutez d'autres étapes. Elles se jouent les unes après les autres.
4. Faites glisser le curseur entre **Assemblé** et **Éclaté** pour animer la vue. Des lignes de trajectoire en pointillés vont de la position de repos de chaque pièce à sa position actuelle.

{{ui:Auto (radial)}} écarte toutes les pièces, sauf la pièce fixe, du centre de l'assemblage. {{ui:Auto (liaisons)}} écarte chaque pièce liée (avec tout ce qui y est lié en dessous) le long de la normale de la face de sa liaison. Vous pouvez conserver plusieurs vues nommées ; choisissez-en une dans **Affichage**, ou **Assemblé** pour remettre les pièces en place. Les vues sont enregistrées dans le fichier d'assemblage.

## Déplacer une pièce à la main

Seule une pièce sans liaison avec la pièce fixe se déplace à la main (la pièce fixe reste immobile ; les liaisons placent le reste). Sélectionnez-la et, sous **Déplacer à la main** :

- Saisissez **ΔX, ΔY, ΔZ** et choisissez {{ui:Déplacement}}, ou choisissez un axe et un **Angle**, puis {{ui:Tourner}} (autour du milieu de la pièce).
- {{ui:Glisser pour déplacer}} affiche des flèches sur la pièce : faites glisser une flèche pour la déplacer selon cet axe, ou un carré pour la déplacer dans un plan. {{ui:Glisser pour tourner}} affiche des anneaux pour la faire pivoter. Chaque glissement correspond à une étape d'annulation. {{key:Esc}} masque les flèches.

## Limites de liaison

Sélectionnez une liaison qui se déplace et, sous **Limites**, cochez **Maintenir … entre les limites** pour l'une de ses valeurs, puis définissez son **Minimum** et son **Maximum**. Chaque valeur reste dans ses propres limites, son curseur ne couvre que cette plage, et **Vérifier les conflits sur toute la course du mouvement** ne balaie que ces plages. Une liaison cylindrique peut limiter son angle, son décalage ou les deux. Changer le type de liaison supprime les limites des valeurs que le nouveau type ne possède pas.

## Exporter tout l'assemblage

Dans un assemblage, le menu **Exporter** écrit l'assemblage entier avec chaque pièce à sa place :

- **Dessin (PDF)** ouvre la feuille de dessin de l'assemblage et l'enregistre : [Dessins d'assemblage, repères, liste des pièces et révisions](topic:assembly-drawing). {{ui:Feuille de dessin}}, dans la barre d'outils et sous la nomenclature, l'ouvre pour la modifier.
- **STEP AP242 / AP214** ne sont pas encore disponibles dans cette version : ils exigent un noyau exact, donc ils sont grisés. Exportez plutôt le STEP (solide exact) de chaque pièce depuis la pièce.
- **STL** : un seul maillage de toutes les pièces. **3MF** : chaque pièce une fois, placée une fois par copie.
- Pour imprimer les pièces, chacune posée à plat sur le plateau, utilisez {{ui:Exporter}} › {{ui:Pièces à imprimer (assemblage sur le plateau)…}} : voir [Imprimer les pièces d'un assemblage](topic:print-assembly-parts).
- **Nomenclature (CSV)**.
- **Description de robot (URDF, MJCF, SDF)** : voir [Exporter un assemblage comme description de robot](topic:export-robot).

## Limites

- Le STEP de l'assemblage n'est pas encore disponible dans cette version (il exige un noyau exact).
- Une vue éclatée est une illustration : à l'écran, et sur la vue isométrique du [dessin d'assemblage](topic:assembly-drawing).

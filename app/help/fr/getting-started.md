---
title: Premiers pas avec PartCraft
summary: Ce que fait PartCraft aujourd'hui, ce qu'il faut à votre navigateur, et une première pièce en dix minutes, de l'esquisse au fichier enregistré.
keywords: démarrer, premier lancement, démarrage rapide, introduction, tutoriel, première pièce, plaque, paramétrique, modeleur de pièces
from: 15ba743c
---

PartCraft est l'application paramétrique de pièces et d'assemblages de la famille CadCraft. Vous dessinez une esquisse 2D, la contraignez avec des contraintes et des cotes, la transformez en solide à l'aide de fonctions comme l'extrusion, la révolution et le trou, et modifiez ensuite n'importe quel nombre : la pièce se reconstruit à partir de son historique. Les pièces entrent ensuite dans des assemblages, où des liaisons les placent et permettent de vérifier le mouvement.

Ce que fait cette version :

| Usage | Ce que vous obtenez |
|---|---|
| Esquisses | Lignes, rectangles, cercles, arcs, points et lignes d'axe, avec contraintes et cotes, et un état en direct : sous-contrainte, entièrement contrainte ou sur-contrainte |
| Fonctions de solide | Extrusion, découpe, révolution, révolution découpée, trous simples et lamés, répétitions linéaires et circulaires, symétrie, congés et chanfreins sur arêtes droites entre faces planes, et coques et dépouilles sur faces planes. Les balayages, lissages et autres fonctions qui exigent un noyau exact ne sont pas encore construits dans cette version : voir [Ce qui n'est pas encore disponible](topic:not-built-yet) |
| Historique | Modifier les nombres de n'importe quelle fonction, désactiver, revenir en arrière, réordonner et supprimer, avec annulation |
| Assemblages | Pièces liées par des liaisons rigides, de rotation et de glissière, une vérification des collisions et une vérification du mouvement |
| Dessins | Une ou plusieurs feuilles avec vues de face, de dessus, de droite et isométrique, coupes, détails, vues auxiliaires, brisées et développements que vous pouvez déplacer, cotes d'encombrement, références, cadres de tolérancement et symboles d'état de surface, exportés en PDF |
| Fichiers | Ses propres fichiers de pièces et d'assemblages ; export en STL, 3MF, STEP exact, DXF et PDF |

Tout fonctionne dans votre navigateur, sur votre ordinateur. **Rien n'est téléversé.** Voir [Fichiers : ouvrir, enregistrer et exporter](topic:files) pour savoir où vont les fichiers.

## Ce dont vous avez besoin

- Un Chrome, Edge, Firefox ou Safari récent avec **WebGL** (graphismes 3D) et **WebAssembly** activés. Les deux le sont par défaut. La géométrie du solide est construite par un noyau maillage WebAssembly chargé avec l'application : voir [Le noyau maillage](topic:solid-kernels).
- Une souris est plus pratique. Un pavé tactile convient, et les écrans tactiles conviennent pour afficher et faire des esquisses simples : voir [Pavé tactile, écran tactile et petits écrans](topic:trackpad-and-touch).
- Un écran d'au moins 1280 pixels de large affiche toute la barre d'outils sur une seule ligne. Les fenêtres plus étroites font défiler la barre latéralement ; sur téléphone, les panneaux s'ouvrent en feuilles depuis une barre en bas.

Pour en savoir plus sur les navigateurs : [Navigateurs et ordinateurs](common:browsers).

:::note
PartCraft fonctionne dans le navigateur, et sur le bureau à l'intérieur de CadCraft Studio. L'enregistrement dans le nuage n'est pas encore disponible : vous ouvrez les pièces depuis votre ordinateur et vous les enregistrez dans celui-ci sous forme de fichiers.
:::

## Ouvrir PartCraft

1. Ouvrez PartCraft.
2. Attendez que l'écran affiche « Chargement du noyau de solides… ». La première fois, cela prend un instant.
3. Vous voyez une vue 3D vide avec trois plans de base, l'historique à gauche (« Part1 », puis Plan de face, Plan de dessus, Plan de droite) et une boîte dans la vue intitulée « Commencer une pièce ».
4. La pastille située près de l'extrémité droite de la barre d'état affiche « Noyau maillage » : PartCraft construit chaque pièce avec le noyau maillage dans cette version, donc les faces rondes sont des facettes planes. Vous pouvez commencer à modéliser immédiatement.

Si la vue indique que le navigateur ne peut pas afficher la 3D, ou que le noyau ne s'est pas chargé, voir [Dépannage](topic:troubleshooting#the-app-does-not-start).

## Votre première pièce : une plaque avec un trou

Vous allez réaliser une plaque de 60 × 40 mm, épaisse de 10 mm, avec un trou de 6 mm qui la traverse. Les unités sont des millimètres.

### Esquisser le contour

1. Cliquez sur **Plan de face** dans l'historique à gauche. Le plan se met en surbrillance dans la vue.
2. Choisissez {{ui:Esquisse}} dans la barre d'outils, ou appuyez sur {{key:S}}. La vue se tourne pour faire face au plan, et l'outil Ligne est actif.
3. Appuyez sur {{key:R}} pour l'outil Rectangle.
4. Placez le pointeur sur l'origine (le petit cercle rouge avec une croix). Un petit carré indique qu'il s'accroche. Cliquez.
5. Remontez et allez vers la droite, puis cliquez à nouveau. Vous avez un rectangle. Ses lignes sont bleues : le bleu signifie qu'elles peuvent encore bouger.

### Lui donner des dimensions

1. Appuyez sur {{key:D}} pour l'outil Cote.
2. Cliquez sur la ligne du haut, puis cliquez un peu au-dessus. Une zone de nombre s'ouvre avec la longueur actuelle.
3. Saisissez `60` et appuyez sur {{key:Enter}}. Le rectangle passe à 60 mm de large.
4. Cliquez sur la ligne de gauche, puis un peu à gauche. Saisissez `40` et appuyez sur {{key:Enter}}.

La pastille en haut à gauche de la vue indique maintenant **Entièrement contrainte**, et les lignes deviennent encre (noires sur le thème Papier, claires sur le thème Modèle). Chaque point et chaque dimension sont fixés.

:::tip
Si vous avez commencé le rectangle en dehors de l'origine, la pastille indique encore « Sous-contrainte · 2 degrés de liberté ». Appuyez sur {{key:S}} pour Sélectionner, cliquez sur un coin, faites {{key:Shift}}+clic sur l'origine, puis choisissez {{ui:• Coïncidente}} dans le panneau de droite.
:::

### L'extruder

1. Choisissez {{ui:Quitter}} dans la barre d'outils, ou appuyez sur {{key:Esc}} jusqu'à la fermeture de l'esquisse (généralement deux fois).
2. Choisissez {{ui:Extrusion}}. Un solide de 10 mm apparaît. « Extrude1 » s'ajoute à l'historique, avec « Sketch1 » en retrait dessous.
3. Le panneau de droite affiche les réglages de l'extrusion. Pour modifier l'épaisseur, saisissez un nouveau nombre dans **Profondeur (mm)** et appuyez sur {{key:Enter}} ou {{key:Tab}}. La pièce se reconstruit immédiatement.

### Ajouter le trou

1. Cliquez sur la grande face plane à l'avant de la plaque (l'extrémité de l'extrusion). Toute la face se met en surbrillance, et le panneau de droite affiche **Face**.
2. Choisissez {{ui:Esquisse sur cette face}} dans le panneau de droite.
3. Appuyez sur {{key:P}} pour l'outil Point, et cliquez près du milieu de la face.
4. Choisissez {{ui:Quitter}}.
5. Choisissez {{ui:Trou}}. Un trou de 6 mm traverse la plaque. Modifiez **Diamètre (mm)** dans le panneau de droite si vous le souhaitez.

La zone **Pièce**, en bas à gauche, affiche maintenant un volume, une aire de surface, les dimensions (60 × 40 × 10 mm) et « Trous traversants : 1 ».

### L'enregistrer

1. Appuyez sur {{key:Mod+S}} ou choisissez {{ui:Enregistrer}}.
2. Votre navigateur télécharge `Part1.partcraft.json` dans son dossier de téléchargements. Le fichier contient tout l'historique : rouvrez-le avec {{ui:Ouvrir}} pour continuer à le modifier.

Pour renommer d'abord la pièce, cliquez dans un espace vide de la vue pour ne rien sélectionner, puis saisissez un nouveau **Nom** dans le panneau de droite.

## Et ensuite

- [Dessiner votre première esquisse](topic:sketch-basics) et [Contraindre complètement une esquisse](topic:relations-dimensions) expliquent l'éditeur d'esquisse en détail.
- [Modifier une pièce par son historique](topic:edit-history) montre comment modifier ce que vous avez construit.
- [Arrondir, biseauter et évider](topic:fillet-chamfer-shell) et [Créer un dessin](topic:drawing-pdf) terminent la pièce. [Ce qui n'est pas encore disponible](topic:not-built-yet) liste ce que cette version ne fait pas, comme les balayages et les lissages.
- [Venir d'un autre modeleur paramétrique](topic:coming-from) liste les habitudes qui fonctionnent différemment ici.
- [Clavier et souris](topic:keyboard) est la liste complète des raccourcis.
- [Utiliser cette aide](common:help).

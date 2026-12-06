---
title: Venir d'un autre modeleur paramétrique
summary: Comment les habitudes des modeleurs paramétriques de pièces sur ordinateur correspondent à PartCraft, et les différences qui déroutent les utilisateurs expérimentés dans la première heure.
keywords: changement, migration, familier, gestionnaire de fonctions, arbre de conception, cote intelligente, extrusion de bossage, extrusion de découpe, assistant de trou, liaisons, détection d'interférences, barre de retour arrière, gestionnaire de propriétés, souris, différences
from: 8c4f9b5f
---

Si vous concevez des pièces dans SolidWorks, la plupart des idées de PartCraft vous seront familières : des esquisses sur les plans de face, de dessus et de droite, des contraintes et des cotes intelligentes, un historique de fonctions avec une barre de retour arrière, et des assemblages placés par des liaisons. La manière d'y accéder diffère sur certains points, et cette première version en fait moins. Cette page fait correspondre vos habitudes et liste les surprises.

## Vos habitudes, en correspondance

| Vous avez l'habitude de | Dans PartCraft |
|---|---|
| L'arbre de conception à gauche | L'historique à gauche : les plans, puis les fonctions, les esquisses en retrait sous la fonction qui les utilise |
| Les plans de face, de dessus et de droite | Les mêmes trois, passant par l'origine. Plan de face est le plan XY, Plan de dessus est XZ, Plan de droite est YZ ; Y pointe vers le haut |
| Esquisse sur un plan ou une face, puis le coin de validation pour sortir | {{ui:Esquisse}} ({{key:S}}) sur un plan ou une face plane sélectionnés ; {{ui:Quitter}} ou {{key:Esc}} jusqu'à sa fermeture |
| Cote intelligente | {{ui:Cote}} ({{key:D}}). Cliquez sur un ou deux éléments, puis à l'endroit où le nombre doit aller. L'endroit où vous le placez détermine horizontale, verticale ou alignée |
| Ajouter des relations dans le panneau des propriétés | Sélectionnez des éléments, puis les boutons de contrainte du panneau de droite (Coïncidente, Horizontale, Parallèle, Tangente, Égale, etc.) |
| Relations automatiques pendant l'esquisse | Les accrochages ajoutent des contraintes de coïncidence, de point sur courbe, horizontales et verticales |
| Couleurs d'esquisse bleu / noir / rouge | La même idée : bleu sous-contraint, noir entièrement contraint, rouge sur-contraint. La pastille indique les degrés de liberté restants |
| Ligne d'axe pour les révolutions | {{ui:Ligne d'axe}} ({{key:N}}) ; {{ui:Révolution}} utilise la première ligne d'axe, sauf si vous choisissez un autre axe |
| Congé d'esquisse | {{ui:Congé}} ({{key:F}}) dans une esquisse : cliquez sur le coin, saisissez le rayon |
| Bascule de la géométrie de construction | {{ui:Construction}} ({{key:Q}}) |
| Bossage par extrusion | {{ui:Extrusion}} : Aveugle, Plan médian, Jusqu'à la face / suivante / sommet, Décalage depuis la face, deuxième direction, dépouille, un contour (Choisir des zones) |
| Découpe par extrusion | {{ui:Couper}} : commence en Traversant ; passez à Aveugle pour une poche |
| Bossage ou découpe par révolution | {{ui:Révolution}} / {{ui:Plus}} › {{ui:Découpe par révolution}} |
| Plan, axe ou point de référence | {{ui:Plus}} › {{ui:Plan}}, {{ui:Axe}}, {{ui:Point}} (voir [Plans, axes et points de référence](topic:reference-geometry)) |
| Bossage ou découpe par balayage ou lissage, dépouille | {{ui:Plus}} › {{ui:Dépouille}} sur des faces planes (voir [Balayage, lissage et dépouille](topic:sweep-loft-draft)). {{ui:Balayage}} et {{ui:Lissage}} ne sont pas encore disponibles dans cette version (ils exigent un noyau exact) |
| Assistant de trou | {{ui:Trou}} à chaque point libre d'esquisse : simple, lamage, fraisure (90° / 82°) ou taraudage ISO métrique M2–M24, traversant ou borgne |
| Répétition linéaire ou circulaire, symétrie | {{ui:Linéaire}}, {{ui:Circulaire}}, {{ui:Symétrie}} (fonctions ou corps entier) |
| Congé et chanfrein sur arêtes | {{ui:Congé}} / {{ui:Chanfrein}} : cliquez sur une arête, {{key:Shift}}+clic pour en ajouter, puis le bouton. Un seul rayon ; chanfreins égaux, à deux distances, ou distance-angle. Dans cette version, uniquement des arêtes droites entre deux faces planes, et les arrondis qui se rencontrent à un coin sont en coupe d'onglet. Arrondissez ou biseautez les arêtes courbes dans l'esquisse ({{ui:Congé}} dans une esquisse, {{key:F}}) |
| Coque | {{ui:Coque}} : cliquez sur les faces planes à ouvrir, puis le bouton. Une épaisseur de paroi |
| Ouvrir un fichier STEP | {{ui:Ouvrir}} : lu sous forme de triangles, un corps solide sur lequel construire ([Ouvrir un fichier STEP](topic:import-step)) |
| Ouvrir vos fichiers de pièce ou d'assemblage | {{ui:Ouvrir}} lit les fichiers `.sldprt` et `.sldasm` : les formes sont importées sous forme de triangles, sans l'historique des fonctions ni les liaisons ([Ouvrir des fichiers .sldprt et .sldasm](topic:open-solidworks-files)) |
| Modifier une fonction, puis OK | Cliquez sur la fonction ; modifiez les nombres à droite ; elle se reconstruit au fur et à mesure de la saisie. Pas de OK, pas d'Annuler : utilisez {{key:Mod+Z}} |
| Modifier une esquisse | Double-cliquez sur l'esquisse dans l'historique |
| Reconstruction | Automatique après chaque modification. Il n'existe pas de touche de reconstruction |
| Supprimer / réactiver | {{ui:Désactiver}} / {{ui:Réactiver}} dans le panneau de droite |
| Faire glisser la barre de retour arrière | {{ui:Revenir ici}} sur une fonction ; cliquez sur « Barre de retour arrière · remonter » pour revenir |
| Faire glisser une fonction dans l'arbre pour la réordonner | {{ui:Monter}} / {{ui:Descendre}} ou {{key:Alt+Up}} / {{key:Alt+Down}} ; refusé avec la raison s'il casserait une dépendance |
| Modifier les cotes en double-cliquant sur le modèle | Sélectionnez la fonction : les cotes de son esquisse sont listées dans le panneau de droite |
| Liaisons : coïncidente, concentrique, distance, angle | {{ui:Liaison}} ({{key:J}}) : choisissez une face plane sur chaque pièce ; la liaison les met face à face. **Centrer sur** un axe agit comme concentrique ; **Décalage** comme distance ; **Angle** comme angle |
| Composant fixe | La première pièce est fixe ; {{ui:En faire la pièce fixe}} la change |
| Insérer un composant | {{ui:Ajouter une copie}} ou {{ui:Dupliquer}} (une autre copie) ou {{ui:Insérer}} (depuis un fichier de pièce) |
| Modifier une pièce dans l'assemblage | {{ui:Modifier la pièce}}, puis {{ui:Retour}} |
| Détection d'interférences | {{ui:Collision}} |
| Déplacer un composant pour voir le mouvement | Faites glisser le curseur d'angle ou de décalage d'une liaison de rotation ou glissière ; {{ui:Vérifier les conflits sur toute la course du mouvement}} le balaie. Pour une pièce sans liaison : **Déplacer à la main** (flèches à faire glisser, ou valeurs saisies) |
| Mesurer / inspecter | {{ui:Vues}}, puis {{ui:Mesurer}} ({{key:M}}) : distances, angles, rayons, aires ; {{ui:Propriétés de masse}} |
| Vue éclatée, nomenclature | Dans un assemblage sans sélection : **Vues éclatées** et **Nomenclature** dans le panneau de droite |
| Propriétés de masse | La zone **Pièce** : volume, aire de surface, dimensions, du solide facetté (légèrement sous-estimé pour les pièces rondes). Pas de masse : il n'y a pas encore de matériaux |
| Enregistrer, enregistrer en STEP | {{ui:Enregistrer}} télécharge un `.partcraft.json` ; {{ui:Exporter}} propose STL, 3MF, STEP exact (AP242 ou AP214), STEP facetté, DXF et un dessin PDF |
| Créer un dessin à partir de la pièce | {{ui:Dessin}} : une feuille A3 automatique avec trois vues et une isométrique ; ajoutez autant de coupes, détails, vues auxiliaires, vues partielles, vues de rupture et développements que nécessaire, déplacez-les, utilisez plusieurs feuilles, premier ou troisième dièdre, références, cadres de tolérancement et symboles d'état de surface. Le menu {{ui:Cote}} ajoute des cotes avec tolérances dimensionnelles, repères de trous et axes, et fait apparaître sur la feuille les cotes propres à la pièce ([Coter un dessin](topic:drawing-dimensions)). Le menu {{ui:Annoter}} ajoute des notes, tableaux, hachures, images, symboles de soudure et repères de révision ([Notes, tableaux, hachures, images et symboles](topic:drawing-notes)). Un assemblage a son propre dessin avec repères et liste des pièces ([Dessins d'assemblage](topic:assembly-drawing)) |
| Rotation par glissement du bouton central | **Glisser avec le bouton gauche** fait pivoter ici. Glisser avec le bouton central ou droit déplace la vue. La molette zoome au niveau du pointeur |
| Orientation de la vue, Normale à | Menu {{ui:Vues}} ; {{ui:Normale à}} pour une face, un plan ou une esquisse choisis |
| Zoom sur l'ensemble (F) | {{key:F}}, ou {{ui:Ajuster}} (dans une esquisse, {{key:F}} est l'outil Congé) |
| Menus contextuels du clic droit | Pas de menu en liste. Glisser avec le bouton droit déplace la vue ; dans une esquisse, le clic droit termine une chaîne de lignes. Activé dans les Paramètres, un clic droit ouvre un anneau de commandes autour du pointeur : voir [Menu radial](topic:marking-menu) |

:::tip
Si vos mains connaissent SolidWorks, choisissez le style de menu {{ui:Arbre des fonctions}} dans {{ui:Paramètres}} › {{ui:PartCraft}} › {{ui:Menus, touches et souris}} : un ruban avec les onglets Fonctions, Esquisse, Surfaces, Évaluer, Dessin, Assemblage et Vue ; le bouton central fait tourner, {{key:Shift}} et le bouton central déplacent la vue, et le bouton gauche ne fait que choisir. Voir [Menus, touches et souris](topic:menus-keys-and-mouse).
:::

## Différences qui déroutent

**Toute l'esquisse est le profil.** Extrusion et Révolution utilisent chaque boucle fermée de l'esquisse. Vous ne pouvez pas choisir une zone ou un contour d'une esquisse pour une fonction. Utilisez une esquisse par fonction.

**Quelle esquisse une fonction prend.** Une fonction utilise l'esquisse que vous venez de fermer ou celle sélectionnée dans l'historique. Sans sélection, elle prend la dernière esquisse qu'aucune fonction n'utilise encore. Si ce n'est pas la bonne, sélectionnez la bonne esquisse et choisissez de nouveau la fonction.

**Les modifications s'appliquent au fur et à mesure de la saisie.** Il n'y a pas de boîte de fonction avec OK et Annuler. Chaque nombre reconstruit immédiatement, et {{key:Mod+Z}} sert de retour. La liste d'annulation couvre à la fois les modifications d'esquisse, les fonctions et les réglages.

**La sur-contrainte ne passe jamais inaperçue.** Il n'existe pas de cotes de référence (pilotées). Une cote que les autres relations déterminent déjà est signalée comme sur-contrainte (« est déjà implicite. Supprimez-la. »). Une cote en conflit laisse la géométrie intacte et devient rouge. Supprimez-en une, ou annulez.

**Balayages et lissages ne sont pas encore disponibles ; congés, chanfreins, coques et dépouilles ont des limites.** Cette version de PartCraft construit chaque pièce avec un noyau maillage ; la pastille de la barre d'état affiche toujours « Noyau maillage ». Les congés et chanfreins fonctionnent sur des arêtes droites entre deux faces planes, et lorsque des arrondis se rencontrent à un coin, ils sont en coupe d'onglet plutôt que fondus. Les coques s'ouvrent, et les dépouilles n'inclinent que des faces planes. Les fonctions qui exigent un noyau exact restent cliquables, mais affichent « pas encore disponible » lorsqu'elles sont choisies. Voir [Le noyau maillage](topic:solid-kernels) et [Ce qui n'est pas encore disponible](topic:not-built-yet).

**Deux boutons nommés Congé.** Dans une esquisse, {{ui:Congé}} ({{key:F}}) arrondit un coin d'esquisse. Sur la pièce, le {{ui:Congé}} du groupe Fonctions arrondit les arêtes de solide (arêtes droites entre faces planes dans cette version). Il n'y a ni balayage ni lissage dans cette version : voir [Ce qui n'est pas encore disponible](topic:not-built-yet).

**Les trous ont besoin de points libres.** {{ui:Trou}} perce aux points créés avec l'outil Point. Les centres de cercles et les extrémités de lignes ne comptent pas.

**Traversant ne sert que pour les découpes.** Un bossage a besoin d'une profondeur, ou de l'une des options Jusqu'à la face ou au plan, Jusqu'à la face suivante, Jusqu'au sommet et Décalage depuis la face.

**Le solide est facetté.** Le noyau maillage construit les faces rondes à partir de petites facettes planes : la vue, les volumes, et les exports STL et 3MF sont tous faits de celles-ci. **Courbes** dans le panneau de la pièce les rend plus fins. L'export STEP exact ne l'est pas : il écrit les faces rondes sur leurs surfaces réelles.

**Millimètres uniquement.** Il n'y a pas encore de réglage en pouces. Multipliez les dimensions en pouces par 25.4 lorsque vous les saisissez.

**Y est vers le haut.** Le plan de face vous fait face et Dessus regarde la pièce de haut, comme vous vous y attendez, mais l'axe vertical du monde est Y. Les exports STL, 3MF et STEP exact sont tournés pour avoir Z vers le haut ; le STEP facetté garde Y vers le haut.

**Les liaisons portent sur des faces, pas sur des paires de géométries.** Une liaison part toujours de deux faces planes mises face à face. Pour une broche dans un trou, choisissez la face plane autour du trou et l'épaulement de la broche, puis réglez **Centrer sur** sur l'axe du trou et l'axe de révolution de la broche. Les pièces non atteintes par des liaisons restent là où elles ont été insérées ; vous ne pouvez pas les faire glisser. Les liaisons d'une boucle ne sont pas résolues.

**Enregistrer est un téléchargement.** Il n'existe pas de fichier que vous écrasez sans cesse. Chaque enregistrement crée un nouveau fichier dans votre dossier de téléchargements. Nommez d'abord la pièce, et conservez vos fichiers dans un dossier de projet.

**Pas de menus contextuels en liste, pas d'onglets de gestionnaire de commandes.** (Un anneau facultatif de commandes au pointeur est décrit dans [Menu radial](topic:marking-menu).) Tout se trouve dans la barre d'outils et le panneau de droite, et la barre d'outils change selon ce que vous faites : les outils d'esquisse n'apparaissent que dans une esquisse, les outils d'assemblage seulement dans un assemblage.

**Les touches sont des lettres seules dans une esquisse.** {{key:L}}, {{key:R}}, {{key:C}}, {{key:A}}, {{key:P}}, {{key:N}}, {{key:F}}, {{key:D}}, {{key:Q}} et {{key:S}} choisissent des outils sans modificateur. Voir [Clavier et souris](topic:keyboard).

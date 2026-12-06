---
title: Exporter pour l'impression, le STEP et le DXF
summary: Exportez la pièce en STL ou 3MF pour l'impression 3D, en solide STEP exact pour les autres logiciels de CAO et de FAO, et une esquisse ou une face plane en DXF pour la découpe laser et au jet d'eau.
keywords: exporter, enregistrer sous, ifc, bim, jeux de propriétés, stl, 3mf, impression 3D, logiciel de tranchage, step, stp, brep, opencascade, step exact, b-rep, ap242, ap214, fao, atelier d'usinage, fraisage, dxf, laser, jet d'eau, cnc, développement à plat, profil, maillage, facetté
from: 5ea83ae3
---

Les exports sont des copies dans d'autres formats. Conservez aussi le fichier `.partcraft.json` : c'est le seul fichier que PartCraft peut rouvrir et modifier.

Tous les exports portent sur la pièce à l'écran, en millimètres. Dans un assemblage, STL, 3MF, FBX, STEP et Dessin (PDF) exportent l'assemblage entier : voir [Liste des pièces, vues éclatées et déplacement des pièces](topic:assembly-bom-explode). Pour imprimer les pièces d'un assemblage, chacune posée sur le plateau, utilisez {{ui:Pièces à imprimer (assemblage sur le plateau)…}} : voir [Imprimer les pièces d'un assemblage](topic:print-assembly-parts). S'il n'existe pas encore de solide : « Il n'existe encore aucun solide à exporter. »

## Pour l'impression 3D : STL ou 3MF

1. Facultatif : pour des surfaces rondes lisses, cliquez dans un espace vide pour ne rien sélectionner, puis réglez **Courbes** sur **Fin (128 par tour)** ou **Très fin (256 par tour)** dans le panneau de droite. STL et 3MF sont toujours faits de triangles.
2. Choisissez {{ui:Exporter}}, puis {{ui:STL, pour l'impression 3D}} ou {{ui:3MF, pour l'impression 3D}}.
3. Le fichier se télécharge. La barre d'état indique par exemple « Exporté Part1.stl (binaire, mm, Z vers le haut, 1536 triangles). »

Les deux formats sont **Z vers le haut**, comme l'attendent les imprimantes et les logiciels de tranchage. Le monde de PartCraft est Y vers le haut : l'export fait donc pivoter la pièce. Ce qui pointe vers le haut dans PartCraft (perpendiculaire au plan de dessus) pointe vers le haut dans le logiciel de tranchage, et une pièce esquissée sur le plan de dessus repose à plat sur le plateau. Réglez l'orientation finale dans votre logiciel de tranchage si nécessaire.

Le 3MF est un format plus récent et plus léger, que les logiciels de tranchage lisent avec les unités incluses. Utilisez le STL si un programme n'accepte pas le 3MF.

Pour vérifier d'abord que la pièce est fermée, qu'elle tient sur le plateau de votre imprimante et qu'elle repose sur une face plane, utilisez {{ui:Exporter}} › {{ui:Vérifier pour l'impression 3D (STL ou 3MF)…}} : voir [Préparer une pièce pour l'impression 3D](topic:print-3d).

## Pour l'animation et les programmes de jeux : FBX

Choisissez {{ui:Exporter}} › {{ui:FBX, avec matériaux et noms (.fbx)}}. Le fichier se télécharge, et la barre d'état indique par exemple « Exporté Part1.fbx (FBX binaire 7.4, millimètres, Y vers le haut, 12 triangles, avec normales et un matériau). »

- Le fichier est un **FBX 7.4 binaire**, en millimètres avec les valeurs propres au modèle, **Y vers le haut** comme dessiné par PartCraft. L'unité et l'axe vertical sont inscrits dans le fichier, de sorte qu'un programme qui convertit vers sa propre unité obtient la bonne taille.
- Une pièce est un objet nommé unique avec ses normales (les faces planes restent planes, les faces rondes sont lisses, les arêtes vives restent vives) et un matériau nommé d'après le matériau de la pièce, d'un gris acier clair. La pièce n'a pas de coordonnées de texture, et le fichier n'en contient pas.
- Dans un assemblage, chaque placement est exporté comme un objet nommé d'après l'instance, sous un objet nommé d'après l'assemblage. Une pièce placée plusieurs fois est une forme partagée unique.

## Pour les autres logiciels de CAO : STEP

Choisissez {{ui:Exporter}}, puis {{ui:STEP AP242 (solide exact)}}. Il écrit la pièce comme un solide exact unique, en millimètres, tourné en Z vers le haut. Les faces rondes sont écrites comme de vrais cylindres, cônes, sphères et tores, avec de vrais cercles pour leurs arêtes, de sorte que l'autre logiciel peut reconnaître un trou comme un trou. Un corps ouvert depuis un fichier STEP conserve les faces planes, cylindres, cônes, sphères et tores de ce fichier, qui sortent donc aussi exacts. Les faces sans surface de ce type (le flanc d'une spline, un filetage modélisé, un corps issu d'un maillage STL, OBJ ou 3MF, une spline d'un fichier STEP, des faces balayées ou révolutionnées) restent des facettes planes dans le même solide, et la barre d'état indique combien. La barre d'état indique par exemple « Exporté Flange.step (AP242, solide exact, mm, Z vers le haut) : 14 faces sur leurs surfaces réelles (10 cylindriques, 1 conique, 0 sphérique, 0 torique), 0 courbes d'arête ajustées. » Il ne contient que le solide : ni historique, ni esquisses, ni dessin. Si l'autre logiciel ne lit que l'AP214, choisissez {{ui:STEP AP214 (solide exact)}} : le même solide dans ce schéma plus ancien.

Ce qui est exact et ce qui ne l'est pas :

- Les faces planes, cylindres (trous, bossages, congés sur arêtes droites), cônes (fraisures, dépouilles), sphères et tores sont exacts, de même que leurs arêtes droites, circulaires et elliptiques. Le réglage **Courbes** ne les modifie pas.
- Là où deux faces rondes se croisent (un trou percé à travers un arbre), l'arête est une courbe lisse ajustée aux deux surfaces à 0.00001 mm près ; « courbes d'arête ajustées » les compte.
- Une cavité fermée à l'intérieur de la pièce est écrite comme un vide du solide. Plusieurs corps distincts sont écrits comme plusieurs solides.
- Un assemblage n'est pas encore écrit en STEP exact : exportez chaque pièce.

Il a été vérifié en relisant les fichiers dans OpenCASCADE, qui signale des solides valides dont les volumes ont été calculés à la main. Il n'a pas encore été ouvert dans tous les logiciels de CAO ou de FAO ; si l'un d'eux refuse un fichier, {{ui:STEP (facetté, noyau maillage)}} écrit la même forme en faces planes (dans les axes propres à PartCraft, Y vers le haut), et signalez-le-nous par {{ui:Aide}} › {{ui:Signaler un problème}}.

Pour l'usinage, l'espace de travail Fabrication écrit aussi le solide exact dans les coordonnées de travail propres au montage : voir [Créer des parcours d'outil et du G-code](topic:manufacture#exact-step-for-the-shop).

## Pour les programmes basés sur OpenCASCADE : BREP

Choisissez {{ui:Exporter}}, puis {{ui:BREP (OpenCASCADE B-rep)}}. Il écrit le même solide exact que le STEP ci-dessus, au format texte B-rep propre à OpenCASCADE (`.brep`), en millimètres, Z vers le haut, avec les courbes sur chaque face et les coutures qu'exige ce format. [Ouvrir et enregistrer un fichier BREP OpenCASCADE](topic:brep-files) décrit ce qu'il contient et en quoi il diffère du STEP.

## Pour les logiciels BIM : IFC avec toutes les propriétés

Choisissez {{ui:Exporter}}, puis {{ui:IFC 4 (avec toutes les propriétés)}}, et choisissez la {{ui:Version IFC}} : {{ui:IFC 4.3 (ADD2)}} ou {{ui:IFC4 (ADD2 TC1)}} (le dernier choix est mis en évidence ; le {{ui:Lot de variantes…}} propose le même choix). L'IFC 4.3 est écrit en IFC4, puis passé en 4.3 avec chaque valeur vérifiée selon le schéma 4.3 ; la barre d'état indique combien de remarques ce passage a générées et affiche les premières. Il écrit la pièce comme un élément IFC 4 pour les maquettes de bâtiment et d'installations, avec sa forme en triangles (Z vers le haut, en millimètres), et ce que PartCraft connaît d'elle sous forme de jeux de propriétés :

| Jeu de propriétés | Contient |
|---|---|
| **PartCraft_Part** | Nom, matériau et sa masse volumique, la configuration active, le nombre de corps ; dans un assemblage, aussi le numéro et la description de la pièce |
| **PartCraft_Parameters** | Chaque paramètre de la pièce avec sa valeur ; l'expression d'une formule et une remarque figurent dans la description de la propriété |
| **PartCraft_TitleBlock** | Les champs du cartouche du dessin que vous avez remplis (titre, numéro de dessin, indice, société, dessiné, vérifié et approuvé par, date, état de surface, tolérance générale) et le format de la feuille |
| **Qto_BuildingElementProxyQuantities**, **PartCraft_Quantities** | Volume, aire de surface, masse (avec un matériau) et dimensions hors tout |

Le matériau est rattaché comme matériau IFC, et le numéro de dessin devient le repère de l'élément. Dans un assemblage, chaque pièce est écrite une fois comme un type qui porte ses propriétés, et chaque copie est placée là où l'assemblage la met, avec ses propres valeurs dans **PartCraft_Instance** : son nom, son numéro de repère dans la nomenclature, et si c'est la pièce fixe.

## Pour les profils laser, jet d'eau ou CNC : DXF

Deux types de DXF, en version R12 (que tout logiciel de CAO et de FAO ouvre) ou en DXF 2000 ({{ui:DXF 2000}} dans le menu Exporter, qui écrit de vraies splines et polylignes pour les logiciels récents ; un développement a son propre {{ui:Enregistrer en DXF 2000}}) :

### Une esquisse

1. Sélectionnez l'esquisse dans l'historique (ou ouvrez-la).
2. Choisissez {{ui:Exporter}}, puis {{ui:DXF de l'esquisse ou de la face plane}}. (Le panneau de droite de l'esquisse propose aussi {{ui:Exporter en DXF}}.)

Vous obtenez `<pièce> - <esquisse>.dxf` dans les coordonnées propres de l'esquisse : lignes, vrais arcs et cercles sur le calque **PROFILE**, géométrie de construction sur **CONSTRUCTION**, points isolés sur **POINTS**.

### Une face plane du solide

1. Cliquez sur une face plane dans la vue (par exemple le dessus d'une plaque percée de trous).
2. Choisissez {{ui:Exporter la face en DXF}} dans le panneau de droite, ou {{ui:Exporter}}, puis {{ui:DXF de l'esquisse ou de la face plane}}.

Vous obtenez `<pièce> - face.dxf` : le contour de la face et chacun de ses trous. Un trou rond (un cercle entier là où un cylindre rencontre la face : un trou percé, ou un trou d'un fichier STEP ouvert) est écrit comme un vrai cercle, avec le centre et le rayon propres au trou. Tout autre contour est une polyligne fermée, et ses arêtes rondes (coins arrondis, rainures, arcs) sont leurs facettes : réglez donc **Courbes** sur Fin avant l'export si la fraise les suit de près. La barre d'état indique combien de contours, combien sont de vrais cercles, et l'aire de la face.

Si ni esquisse ni face plane n'est sélectionnée : « Ouvrez ou sélectionnez une esquisse, ou choisissez une face plane, pour exporter en DXF. »

## Un dessin

Le PDF du dessin a son propre guide : [Créer une feuille de dessin](topic:drawing-pdf).

## Formats non disponibles

glTF, OBJ, IGES et Parasolid ne sont pas exportés dans cette version. Le DWG n'est écrit que par le lot de variantes, sous forme de feuille de dessin : voir [Créer un lot de variantes à partir de vos configurations](topic:variant-pack). Voir [Formats de fichiers](topic:file-formats).

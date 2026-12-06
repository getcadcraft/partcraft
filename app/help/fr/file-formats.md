---
title: Formats de fichiers
summary: Chaque fichier que PartCraft lit et écrit, avec ses extensions, ses unités, ses axes et ce qu'il conserve ou perd.
keywords: formats, types de fichiers, extensions, usd, usdz, 3dm, ifc, bim, partcraft.json, partcraft-asm.json, stl, 3mf, obj, maillage, step, stp, brep, opencascade, ap242, dxf, r12, pdf, gltf, iges, unités, Z vers le haut
from: b5c3d32c
---

| Format | Extension | Ouvrir | Enregistrer ou exporter | Unités | Axe vertical | Conserve |
|---|---|---|---|---|---|---|
| Pièce PartCraft | `.partcraft.json` | Oui | {{ui:Enregistrer}} | mm | Y | L'historique complet : esquisses, contraintes, cotes, fonctions, désactivations, retour arrière, réglage des courbes, réglages du dessin et tolérancement géométrique, texte STEP importé par une version antérieure |
| Assemblage PartCraft | `.partcraft-asm.json` | Oui | {{ui:Enregistrer}} dans un assemblage | mm | Y | Chaque pièce (intégrée), les copies et leurs positions, les liaisons |
| STL (binaire ou texte) | `.stl` | Oui, comme corps solide : [Ouvrir un STL, un OBJ ou un 3MF](topic:open-meshes) | {{ui:STL, pour l'impression 3D}} | mm (demandé à l'ouverture) | Z | Les seuls triangles du solide |
| 3MF | `.3mf` | Oui, comme corps solide | {{ui:3MF, pour l'impression 3D}} | mm (indiqué dans le fichier) | Z | Le solide sous forme d'un objet maillé unique |
| FBX | `.fbx` | Non | {{ui:FBX, avec matériaux et noms}} | mm (indiqué dans le fichier) | Y | Noms, normales, un matériau et (dans un assemblage) les placements |
| OBJ | `.obj` | Oui, comme corps solide (faces seulement) | Non | demandé à l'ouverture | Z ou Y | |
| STEP (AP203, AP214, AP242) | `.step`, `.stp` | Oui, comme corps solide lu en triangles (les faces courbes sont dessinées en facettes ; les faces planes, cylindres, cônes, sphères et tores du fichier sont conservés pour l'export exact) : [Ouvrir un fichier STEP](topic:import-step) | | mm (selon l'unité du fichier) | Z, ou Y si vous le précisez | Les solides et corps de surface, les assemblages avec chaque pièce en place ; ni couleurs, ni noms, ni arbre d'assemblage, ni PMI |
| BREP (OpenCASCADE) | `.brep` | Oui, comme corps solide lu en triangles (les faces courbes sont dessinées en facettes ; les faces planes, cylindres, cônes, sphères et tores du fichier sont conservés pour l'export exact) : [Ouvrir et enregistrer un fichier BREP OpenCASCADE](topic:brep-files) | {{ui:BREP (OpenCASCADE B-rep)}} | mm (le format n'en a pas : demandé) | Z, ou Y si vous le précisez | Les solides, coques et faces avec leurs placements et leurs vides ; ni couleurs, ni noms, ni arbre d'assemblage |
| `.3dm` | `.3dm` | Oui, comme un corps solide unique issu de ses maillages et surfaces (maillages de rendu enregistrés, sinon tessellés) : [Ouvrir un modèle .3dm](topic:open-3dm-files) | | selon l'unité du fichier | Z, ou Y si vous le précisez | Maillages, polysurfaces, extrusions et placements de blocs en un seul corps ; ni courbes, ni couleurs, ni calques, ni noms |
| Conception .sc | `.sc` `.solidcraft` | Oui, à partir des solides enregistrés dans le fichier, comme assemblage ou pièce unique, construit avec le noyau maillage (facetté, non exact) ; la géométrie exacte peut être enregistrée en STEP : [Ouvrir un fichier de conception .sc](topic:open-sc-files) | Non | mm | Z | Corps avec leurs noms et une couleur chacun, et la liste des fonctions à lire ; ni historique modifiable, ni esquisses, ni liaisons, ni dessins. Un fichier sans solides enregistrés n'affiche que sa liste de fonctions et ses fichiers importés |
| Pièce et assemblage SolidWorks | `.sldprt` `.sldasm` | Oui, comme nouvelle pièce ou nouvel assemblage, construit avec le noyau maillage (facetté, non exact) : [Ouvrir des fichiers .sldprt et .sldasm](topic:open-solidworks-files) | Non | mm | Y | Corps solides ; les pièces d'un assemblage à leur place lorsque vous choisissez aussi les fichiers de pièces ; la liste des fonctions à lire. Ni historique modifiable, ni esquisses, ni liaisons, ni couleurs, ni dessins. Tous les fichiers ne s'ouvrent pas |
| FreeCAD | `.FCStd` | Oui, comme nouvelle pièce, construit avec le noyau maillage (facetté, non exact) : [Ouvrir un fichier FreeCAD](topic:open-fcstd-files) | Non | mm | Z | Corps solides à partir de leurs formes enregistrées, esquisses, et historique des fonctions d'un corps lorsque chaque étape correspond ; ni couleurs, ni formules, ni assemblages, ni dessins |
| STEP AP242, exact | `.step` | | {{ui:STEP AP242 (solide exact)}} | mm | Z | Un solide exact : faces planes, cylindres, cônes, sphères et tores sur leurs surfaces réelles, cercles et droites réels comme arêtes ; les flancs de spline, filetages modélisés, corps issus de fichiers maillés et faces spline d'un fichier STEP restent des facettes. Le STEP à utiliser pour les autres logiciels de CAO et de FAO |
| BREP, exact | `.brep` | | {{ui:BREP (OpenCASCADE B-rep)}} | mm | Z | Le même solide exact que le STEP exact, au format texte B-rep d'OpenCASCADE : surfaces et courbes d'arête réelles, une courbe sur chaque face, coutures là où une face ronde se referme sur elle-même : [Ouvrir et enregistrer un fichier BREP OpenCASCADE](topic:brep-files) |
| STEP AP214, exact | `.step` | | {{ui:STEP AP214 (solide exact)}} | mm | Z | Le même solide exact dans le schéma plus ancien AP214, pour les logiciels qui ne lisent que celui-ci |
| STEP AP242, facetté | `.step` | | {{ui:STEP (facetté, noyau maillage)}} | mm | Y | Un solide fermé de faces planes : surfaces rondes en facettes. Pour un logiciel qui refuse le fichier exact |
| STEP AP214, facetté | `.step` | | {{ui:STEP AP214 (facetté, noyau maillage)}} | mm | Y | Le même solide dans le schéma AP214 plus ancien, pour les logiciels qui ne lisent que celui-ci |
| Paquet USD | `.usdz` | Non | {{ui:Paquet USD (.usdz)}} | m | Z | Le solide avec son matériau, son volume et sa masse ; un assemblage avec chaque pièce une fois et chaque copie placée : [Exporter en USD](topic:usd) |
| IFC 4 | `.ifc` | Non | {{ui:IFC 4 (avec toutes les propriétés)}} | mm | Z | La forme en triangles, le matériau, chaque paramètre, le cartouche, les quantités ; les pièces d'un assemblage en tant que types et ses copies placées |
| DXF, comme esquisse | `.dxf` | Oui, comme esquisse sur un plan de votre choix : lignes, arcs, cercles, polylignes, ellipses, splines, points, copies de blocs ; unités selon le fichier ou votre choix : [Ouvrir un dessin DXF comme esquisse](topic:open-dxf-sketch) | | mm (selon l'unité du fichier) | x, y du plan de l'esquisse | DXF texte et binaire ; ni texte, ni cotes, ni hachures |
| DXF 2000, esquisse ou face | `.dxf` | Non | {{ui:DXF 2000}} | mm | x, y propres à l'esquisse ou à la face | Identique au R12, avec de vraies splines (pour une esquisse) et des polylignes fermées (pour une face) |
| DXF R12, esquisse | `.dxf` | Non | {{ui:DXF de l'esquisse ou de la face plane}} avec une esquisse sélectionnée | mm | x, y propres à l'esquisse | Lignes, vrais arcs et cercles, points ; calques PROFILE, CONSTRUCTION, POINTS |
| DXF R12, face | `.dxf` | Non | {{ui:DXF de l'esquisse ou de la face plane}} avec une face plane choisie | mm | x, y propres à la face | Les contours de la face : trous ronds en vrais cercles, le reste en polylignes fermées (arêtes rondes en facettes) |
| Dessin PDF | `.pdf` | Non | {{ui:Dessin (PDF) : vues, coupe, détail, tolérancement géométrique}} | mm sur une feuille A3 | | Vues de face, de dessus, de droite, isométrique, coupe et détail tracées à partir de facettes, arêtes cachées, dimensions d'encombrement, symboles de tolérancement géométrique, cartouche |

## Les fichiers PartCraft

Les deux sont des fichiers texte simples (JSON). Le solide n'est jamais enregistré : PartCraft le reconstruit à partir de l'historique, de sorte que les fichiers restent petits et correspondent toujours à l'historique.

- Chaque fichier a un numéro de version. Cette version écrit chaque fichier de pièce avec la plus petite version qui contient ce qu'il utilise (de 2 à 5 ; un corps issu d'un maillage nécessite 5) et ouvre toutes les versions antérieures. Un fichier d'une version plus récente de PartCraft est refusé avec un message nommant les deux versions.
- Chaque valeur est vérifiée à l'ouverture. Les noms perdent leurs caractères de contrôle ; les nombres hors plage, les références à des fonctions absentes et les types de fonctions inconnus sont refusés avec une raison claire.
- Ne modifiez pas ces fichiers à la main, sauf si vous connaissez le format. Un fichier qui ne passe pas les vérifications ne s'ouvrira pas.
- Une pièce contenant un gros solide STEP importé par une version antérieure peut dépasser 50 Mo, la taille maximale qu'ouvre PartCraft comme fichier de pièce (voir [Dépannage](topic:troubleshooting#file-problems)).

## Facettes et exactitude

Les STL et 3MF sont toujours faits de facettes, au réglage **Courbes**, et il en va de même pour le DXF de face, sauf pour les trous ronds, qui sont de vrais cercles. Le DXF d'esquisse a de vrais arcs et cercles, car il vient directement de l'esquisse. Cette version construit toutes les pièces avec le noyau maillage : les vues du dessin (coupes comprises) sont donc aussi en facettes. L'export STEP exact fait exception : le noyau connaît la surface réelle de chaque face à partir de l'esquisse (ou du fichier STEP dont un corps a été ouvert), de sorte que les faces rondes sont écrites comme de vrais cylindres, cônes, sphères et tores, quel que soit le réglage **Courbes** (voir [Exporter pour l'impression, le STEP et le DXF](topic:export-files#for-other-cad-programs-step)).

## Non pris en charge dans cette version

| Format | Statut |
|---|---|
| IGES, OpenUSD, Fusion, Inventor, CATIA V5, NX, Creo, Solid Edge, ACIS, Creo View, eDrawings, Alibre, IronCAD (ouverture seulement) | Oui, comme corps solide en triangles, via le moteur de conversion (version de laboratoire) : [Ouvrir des fichiers IGES, Inventor, Fusion, CATIA et d'autres CAO](topic:open-other-cad-files). En millimètres. Ni historique, ni esquisses, ni couleurs, ni noms ; les corps qui ne sont que des surfaces ou des maillages sont omis ; le rapport de chaque lecteur indique jusqu'où il a été testé |
| glTF, Parasolid (import ou export) ; enregistrement en IGES et ACIS ; export OBJ | Pas encore disponible |
| DWG | Écrit uniquement par [le lot de variantes](topic:variant-pack), comme feuille de dessin de chaque configuration. Non lu, et aucun autre export. Exportez en DXF ; tous les logiciels de CAO ouvrent le DXF R12 |
| STEP d'assemblage et dessin d'assemblage | Pas encore disponible. Exportez chaque pièce en STEP exact ; STL, 3MF et la nomenclature s'exportent depuis un assemblage |
| Fichiers natifs de pièces et d'assemblages d'autres logiciels (sauf `.3dm`, qui s'ouvre comme un corps, `.FCStd` de FreeCAD, qui s'ouvre comme une pièce, les conceptions `.sc` / `.solidcraft`, qui s'ouvrent à partir de leurs solides enregistrés, et `.sldprt` / `.sldasm`, qui s'ouvrent comme des corps en triangles) | Pas encore disponible |

Voir [Ce qui n'est pas encore disponible](topic:not-built-yet).

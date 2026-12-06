---
title: Ouvrir un fichier STEP et construire dessus
summary: Importez un modèle STEP d'un fournisseur ou d'un autre logiciel de CAO comme corps solide, en nouvelle pièce ou ajouté à la pièce courante, réglez le sens vertical, et ajoutez-y esquisses et fonctions.
keywords: step, stp, import, ouvrir step, ap203, ap214, ap242, modèle fournisseur, solide brut, solide importé, axe vertical, Z vers le haut, Y vers le haut, triangles, facetté, STEP d'assemblage
from: b7923e59
---

PartCraft ouvre les fichiers STEP (`.step` ou `.stp`, AP203, AP214 et AP242) comme des **corps solides** sur lesquels vous pouvez esquisser, découper, percer et combiner vos propres fonctions. Le corps n'a pas d'historique propre : vous ne pouvez pas modifier les dimensions avec lesquelles il a été créé, seulement y ajouter de la matière ou en retirer.

Cette version construit chaque pièce avec le noyau maillage : un fichier STEP est donc **lu sous forme de triangles**. Les faces planes restent planes, et les faces courbes (cylindres, cônes, sphères, tores, surfaces B-spline) deviennent de nombreuses petites faces planes. Son volume reste à une fraction de pour cent près du volume exact. Conserver exactement les faces courbes exige un noyau exact, qui ne fait pas partie de cette version.

## Ouvrir un fichier STEP

1. Choisissez {{ui:Ouvrir}} ou appuyez sur {{key:Mod+O}}, puis sélectionnez le fichier `.step` ou `.stp`. Ou déposez-le sur la vue 3D.
2. PartCraft lit le fichier et indique ce qu'il a trouvé, par exemple : « Fichier AP214 : 1 solide, 10 faces, lu sous forme de triangles. » Suivent le nombre de triangles, tout ce qu'il a dû omettre ou relier, et si le résultat est fermé.
3. Vérifiez **Vers le haut dans le fichier**. Un fichier STEP indique sa propre unité (millimètres, pouces, mètres…) ; PartCraft la convertit en millimètres, donc **Unités du fichier** affiche Millimètres, « le fichier l'indique ». **Taille ici** montre les dimensions obtenues.
4. Choisissez {{ui:Ouvrir comme corps}} pour une pièce vide, ou {{ui:Ajouter à cette pièce}} / {{ui:Nouvelle pièce}} lorsque la pièce comporte déjà des fonctions. L'ajout demande ce qu'il faut faire avec **Utiliser pour** : ajouter, découper, ou ne garder que la partie commune.

Une fonction **Imported1** apparaît dans l'historique, et la barre d'état indique par exemple « plate.step est un corps solide : 57995.937 mm³, 6 faces planes sur lesquelles esquisser. »

## Un STEP d'assemblage

Un assemblage est importé comme **un seul corps**, avec chaque pièce à l'endroit où le fichier la place (« 3 pièces placées dans le fichier arrivent là où elles se trouvent »). Une pièce utilisée deux fois arrive deux fois. Les noms des pièces et l'arbre de l'assemblage ne sont pas conservés.

## Régler le sens vertical

La plupart des logiciels de CAO utilisent Z vers le haut ; PartCraft utilise Y vers le haut. Par défaut, PartCraft tourne le fichier pour que son Z pointe vers le haut ici. Si la pièce arrive couchée sur le côté, sélectionnez **Imported1** et réglez **Vers le haut dans le fichier** sur **Y vers le haut**. **Unités du fichier** et **Utiliser pour** se modifient aussi à cet endroit ; chaque modification est une étape d'annulation.

## Construire dessus

- Cliquez sur une face plane du corps et choisissez {{ui:Esquisse sur cette face}}. Les faces planes du modèle STEP gardent leur place lorsque le corps est reconstruit.
- Ajoutez découpes, trous, bossages, répétitions et symétries comme sur toute pièce.
- Vérifiez ses dimensions dans la zone **Pièce** : volume, aire de surface, dimensions.

Les congés, chanfreins et coques nécessitent le noyau exact, comme sur toute pièce de cette version ([Le noyau maillage](topic:solid-kernels)).

## Où il est conservé

Les triangles sont stockés **à l'intérieur** du fichier `.partcraft.json` : le fichier de pièce est autonome, vous n'avez plus besoin du fichier STEP.

## Messages

| Message | Signification |
|---|---|
| « part.stp » n'est pas un fichier STEP (il ne commence pas par ISO-10303-21). | Le fichier n'est pas du texte STEP brut. Demandez à l'expéditeur un fichier STEP AP203, AP214 ou AP242 |
| « Le fichier STEP n'a pas pu être lu : sa section de données est absente ou endommagée. » | Le fichier est tronqué ou endommagé. Copiez-le à nouveau |
| « Le fichier STEP ne contient aucun corps solide ou de surface : il n'y a rien à importer. » | Le fichier ne contient que des dessins, des points ou des données. Demandez un solide |
| « Ce fichier STEP est trop volumineux (plus de 60 Mo) pour être importé ici. » et les autres limites du lecteur (entrées, faces, triangles) | Simplifiez le modèle à la source, ou envoyez les pièces une à une |
| « … des lignes endommagées du fichier ont été ignorées. » | Certaines lignes n'ont pas pu être lues ; le reste a été importé. Vérifiez le corps |
| « … des faces n'ont pas pu être transformées en triangles et ont été omises. » | Ces faces laissent des trous, que PartCraft tente de combler ; si le corps n'est pas fermé, il n'est pas ajouté |
| « … des faces d'un type non lu (…) ont été ignorées. » | Un type de surface rare. Demandez le modèle avec des surfaces planes ou B-spline |
| « Il n'est pas fermé … » | Les faces ne forment pas un solide fermé (modèle de surfaces, ou faces omises). PartCraft montre les ouvertures et n'ajoute rien |

## Limites

- Les faces courbes sont dessinées et mesurées comme des facettes planes, comme dans toute pièce de cette version. PartCraft garde avec le corps les faces planes, cylindres, cônes, sphères et tores du fichier : {{ui:Exporter}} › {{ui:STEP AP242 (solide exact)}} les réécrit donc comme de vraies surfaces, les trous comme des trous, avec les fonctions que vous ajoutez. Les faces que le fichier donne comme splines, balayages ou surfaces de révolution restent des facettes à l'export. Une pièce enregistrée avant la 0.9.1 ne conserve pas ces surfaces : rouvrez le fichier STEP pour les obtenir.
- {{ui:Exporter}} › {{ui:DXF de l'esquisse ou de la face plane}}, avec une face plane choisie, écrit un trou rond du fichier comme un vrai cercle.
- Les couleurs et les PMI (tolérances du fichier) ne sont pas lus. {{ui:Ouvrir}} ne conserve pas non plus les noms de produits ni la structure de l'assemblage du fichier ; {{ui:Ouvrir plusieurs STEP}} les conserve, ainsi que l'emplacement de chaque pièce : [Ouvrir plusieurs fichiers STEP à la fois](topic:open-many-step-files).
- Outre le STEP, PartCraft ouvre les maillages STL, OBJ et 3MF ([Ouvrir un STL, un OBJ ou un 3MF](topic:open-meshes)) et les fichiers `.3dm` ([Ouvrir un modèle .3dm](topic:open-3dm-files)) comme corps solides. Les fichiers `.FCStd` de FreeCAD s'ouvrent comme nouvelle pièce ([Ouvrir un fichier FreeCAD](topic:open-fcstd-files)), et les conceptions `.sc` et `.solidcraft` à partir de leurs solides enregistrés ([Ouvrir un fichier de conception .sc](topic:open-sc-files)). Les fichiers `.sldprt` et `.sldasm` s'ouvrent aussi ([Ouvrir des fichiers .sldprt et .sldasm](topic:open-solidworks-files)). L'IGES et les autres fichiers natifs d'autres logiciels ne sont pas pris en charge.
- Une pièce contenant un solide STEP importé par une version dotée du noyau exact conserve le texte STEP ; cette version ignore cette fonction (« non construite »). Rouvrez le fichier STEP pour l'importer en triangles.

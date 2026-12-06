---
title: Construire un assemblage avec des liaisons
summary: Créez un assemblage à partir d'une pièce, insérez des copies et d'autres fichiers de pièces, reliez-les par des liaisons rigides, de rotation, glissières, cylindriques, planes, sphériques et broche dans rainure sur des faces planes, centrez des liaisons sur des axes, modifiez une pièce sur place et enregistrez l'assemblage.
keywords: motif de composants, répétition linéaire, répétition circulaire, répéter les composants, réseau de liens, répéter une pièce, assemblage, état d'assemblage, états, état nommé, instantané, état d'affichage, liaison, boucle, boucle fermée, mécanisme, quadrilatère articulé, rigide, rotation, glissière, cylindrique, plane, rotule, sphérique, broche dans rainure, insérer un composant, fixe, concentrique, coïncidente, modifier la pièce, en contexte, partcraft-asm
from: 99581878
---

Un assemblage réunit des pièces. Dans PartCraft, les **liaisons** placent les pièces : chaque liaison se situe sur une face plane de chacune de deux pièces et les met face à face. Une liaison de rotation permet à une pièce de tourner, une glissière la fait coulisser, une liaison rigide la maintient.

## Démarrer un assemblage

1. Construisez une pièce avec un solide (une pièce vide ne peut pas entrer dans un assemblage : « Construisez d'abord un solide, puis placez-le dans un assemblage. »).
2. Choisissez {{ui:Assemblage}} dans la barre d'outils.

La barre d'état indique « Assemblage démarré avec Part1 comme pièce fixe. Insérez d'autres pièces (Ajouter une copie, Insérer ou Modifier › Dupliquer), puis liez-les par des liaisons. » La liste de gauche affiche maintenant **Pièces** et **Liaisons**, et la barre d'outils présente les outils d'assemblage. Les outils d'esquisse et de fonctions se masquent.

La première pièce est **fixe** : elle ne bouge jamais, et tout le reste est placé par rapport à elle.

## Insérer des pièces

- {{ui:Ajouter une copie}} insère une autre copie de la pièce sélectionnée (ou de la dernière). Les copies partagent une même pièce : modifiez-la et chaque copie change.
- {{ui:Dupliquer}} ({{key:Mod+D}}) dans le groupe Modifier fait de même pour la pièce sélectionnée. {{key:Mod+C}} et {{key:Mod+V}} copient une pièce et la collent à côté des autres, dans cet assemblage ou un autre ; {{key:Mod+Shift+V}} la colle au même endroit. Voir [Copier, coller et dupliquer](topic:copy-paste).
- {{ui:Insérer}} insère une pièce depuis un fichier `.partcraft.json` de votre ordinateur. La pièce est copiée dans l'assemblage.

Les nouvelles pièces apparaissent à 20 mm à droite de tout ce qui existe déjà, et y restent jusqu'à ce qu'une liaison les place. Une pièce sans liaison peut aussi être déplacée à la main : valeurs saisies ou flèches à faire glisser (voir [Liste des pièces, vues éclatées et déplacement des pièces](topic:assembly-bom-explode)).

## Lier deux pièces

1. Choisissez {{ui:Liaison}} ou appuyez sur {{key:J}}. Le panneau de droite affiche **Nouvelle liaison**.
2. Cliquez sur une face plane de la première pièce. Elle se met en surbrillance.
3. Cliquez sur une face plane de la seconde pièce.

La seconde pièce se déplace pour que sa face s'appuie contre la face de la première, en lui faisant face. La liaison apparaît sous **Liaisons**, par exemple « Revolute1 », et le panneau de droite affiche ses réglages.

- Si les deux faces ont été créées par des révolutions, la liaison démarre en **rotation** ; sinon, en **rigide**. Modifiez-la ensuite.
- Les faces courbes ne peuvent pas être choisies : « Cette face est courbe. Choisissez une face plane (pour tourner autour d'un trou ou de l'axe d'une révolution, choisissez-le ensuite dans la liaison). »
- {{key:Esc}} annule une liaison commencée (ou cliquez sur une pièce dans la liste de gauche).

### Réglages de liaison

| Réglage | Effet |
|---|---|
| **Type** | Une des liaisons du tableau ci-dessous |
| **Angle (°)** | Fait tourner la seconde pièce autour de l'axe de la liaison (perpendiculaire aux faces) |
| **Décalage (mm)** | Déplace la seconde pièce le long de l'axe, en s'éloignant de la face (les valeurs négatives poussent dans la pièce) |
| **Le long de X**, **Le long de Y**, **Inclinaison autour de X**, **Inclinaison autour de Y**, **Le long de la rainure**, **Direction de la rainure** | Les autres valeurs, affichées pour les liaisons qui les utilisent |
| **Centrer sur** (pour chaque côté) | Où l'axe de la liaison traverse la face : « L'origine propre de la face », l'axe d'une révolution (« Axe de Revolve1 ») ou l'axe d'un trou (« Hole1, trou 2 ») |

Chaque valeur qu'une liaison laisse varier dispose d'un curseur de glissement sous sa zone de saisie ; les autres se règlent une seule fois.

| Liaison | Ce qui bouge | Réglé une fois |
|---|---|---|
| **Rigide** | rien | Angle, Décalage |
| **Rotation** | Angle (une charnière) | Décalage |
| **Glissière** | Décalage (un tiroir) | Angle |
| **Cylindrique** | Angle et Décalage (un arbre dans un palier lisse) | |
| **Plane** | Le long de X, Le long de Y à travers la face, et Angle (une pièce qui glisse sur une table) | |
| **Sphérique** | Angle (rotation sur elle-même), et Inclinaison autour de X et Y, autour du centre de la liaison (une rotule) | |
| **Broche dans rainure** | Le long de la rainure et Angle (une broche dans une rainure droite) | Direction de la rainure : l'angle de la rainure par rapport à X de la face |

Les X et Y d'une face sont ceux de la face de la première pièce ; le centre de la liaison se règle avec **Centrer sur**.

« L'origine propre de la face » est l'origine de la pièce projetée sur la face, ce qui n'est souvent pas l'endroit où vous voulez aligner les pièces. Pour les pièces rondes et les broches, réglez **Centrer sur** sur l'axe de la révolution ou du trou, des deux côtés : les axes s'alignent alors, comme une contrainte concentrique.

### Exemple : deux brides boulonnées face à face

1. Ouvrez la pièce bride (une révolution avec une répétition circulaire de trous) et choisissez {{ui:Assemblage}}.
2. Choisissez {{ui:Ajouter une copie}}.
3. Appuyez sur {{key:J}}, cliquez sur la face plane du disque de la première bride (celle d'où partent les trous de boulons), puis sur la même face de la seconde bride. Les faces ont été créées par la révolution, donc la liaison est de rotation.
4. Réglez **Centrer sur** sur « Axe de Revolve1 » des deux côtés. Les brides partagent désormais un axe.
5. Saisissez `22.5` dans **Angle (°)** pour aligner les trous de boulons, ou faites glisser le curseur.

## Fixations et pièces qui s'encliquettent

{{ui:Fixer}} place la vis, les rondelles et l'écrou d'un trou, et une pièce peut mémoriser la manière dont elle s'associe pour s'encliqueter à cet endroit lorsque vous la déposez : voir [Fixer un trou, et des pièces qui s'encliquettent en place](topic:fasten-and-snap).

## Sous-assemblages : un assemblage dans un assemblage

Dans un assemblage, choisissez {{ui:Sous-assemblage}} (ou {{ui:Insérer}}) et sélectionnez un fichier `.partcraft-asm.json`. PartCraft indique ce que contient le fichier et demande comment l'importer :

- {{ui:Insérer une copie}} : les pièces et liaisons deviennent une partie de cet assemblage.
- {{ui:Insérer en lien}} : également une copie, donc cet assemblage s'ouvre toujours seul, mais il retient le fichier. Après une modification de ce fichier, sélectionnez le sous-assemblage, choisissez {{ui:Mettre à jour depuis le fichier}} et sélectionnez de nouveau le fichier. **Rien ne se met à jour automatiquement :** une page web ne peut pas surveiller un fichier de votre disque.

La liste affiche un sous-assemblage sur une seule ligne, avec ses pièces en dessous, et les sous-assemblages qu'il contient (jusqu'à 12 niveaux) sous ceux-ci. Les pièces identiques présentes à plusieurs endroits forment une seule pièce dans la liste des pièces.

- **Placement.** Une liaison avec l'une quelconque de ses pièces place l'ensemble. Tant que rien ne le lie, sélectionnez-le et utilisez **Déplacer à la main** : toutes ses pièces bougent ensemble. Une pièce qu'aucune liaison ne retenait dans son propre fichier reste à côté des autres.
- **Ses liaisons propres** bougent toujours, chacune pour son occurrence : une boîte de vitesses tourne à l'intérieur d'une machine. Leurs valeurs peuvent être modifiées ici ; pour changer le type ou les faces d'une liaison, ou la supprimer, dissolvez le sous-assemblage ou modifiez son fichier.
- **La mise à jour d'un sous-assemblage lié** remet le contenu du fichier : les valeurs de liaison et les modifications de pièces faites ici sont remplacées (PartCraft demande confirmation lorsqu'une pièce a été modifiée ici ; une annulation les restaure). Les liaisons que vous avez créées vers ses pièces restent. Si le fichier ne contient plus une pièce, les liaisons qui y menaient sont supprimées et nommées. Toutes les occurrences d'une même version de ce fichier se mettent à jour ensemble. Un sous-assemblage contenu dans un autre évolue avec celui qui l'entoure.
- Le panneau propose aussi {{ui:Insérer une copie}} (une autre occurrence), {{ui:Enregistrer comme fichier propre}}, {{ui:Délier}}, {{ui:Dissoudre}} (les pièces et liaisons deviennent des éléments ordinaires) et {{ui:Retirer}}.

Un assemblage avec des sous-assemblages ou des couplages est enregistré en version 7, que les anciennes versions de PartCraft refusent d'ouvrir plutôt que de perdre ces éléments. Les fichiers sans l'un ni l'autre sont enregistrés comme avant.

## Couplages : engrenages, crémaillère, vis et cames

Un **couplage** fait piloter une valeur de liaison par une autre. Sélectionnez une liaison qui bouge et choisissez {{ui:Coupler à une autre liaison…}}, ou choisissez {{ui:Coupler}} dans la barre d'outils.

| Type | Effet | Vous saisissez |
|---|---|---|
| **Engrenage** | Une rotation entraîne une rotation : la roue menée tourne de (dents du menant ÷ dents du mené), dans l'autre sens | les deux nombres de dents |
| **Crémaillère et pignon** | Une rotation entraîne une translation : un tour déplace π × le diamètre primitif. L'un ou l'autre côté peut être celui que vous déplacez | le diamètre primitif du pignon |
| **Vis** | Une rotation entraîne une translation : un tour déplace le pas. Les deux peuvent se trouver sur une même liaison cylindrique | le pas |
| **Came** | L'angle de la came entraîne un suiveur (une translation ou une rotation) selon une table, qui se répète à chaque tour | des lignes « valeur d'angle », droites ou adoucies entre elles |

- Régler ou faire glisser l'une des valeurs d'un engrenage, d'une crémaillère ou d'une vis déplace l'autre. Le suiveur d'une came ne peut pas faire tourner la came, donc sa zone de saisie est désactivée.
- Ajouter un engrenage, une crémaillère ou une vis conserve les deux liaisons à leur place (**Valeur menée lorsque le menant vaut 0** affiche le décalage). Chaque liaison tourne autour de la direction de la face qui lui appartient : cochez **Inverser le sens** si la pièce menée tourne dans le mauvais sens.
- Les couplages peuvent s'enchaîner (un engrenage qui entraîne une vis). Une valeur ne peut être pilotée que par un seul couplage, et les couplages ne peuvent pas se piloter en boucle.
- Si une valeur menée dépasse les limites de sa liaison, la liaison est retenue à sa limite et le panneau l'indique.
- {{ui:Vérifier les conflits sur toute la course du mouvement}} et {{ui:Mouvement}} pilotent le **menant** ; les valeurs couplées suivent.

Un couplage est un calcul sur les valeurs de liaison. PartCraft ne vérifie pas que la forme de vos pièces correspond aux nombres, et il ne calcule ni contact de dents, ni jeu, ni efforts.

## Boucles fermées : mécanismes articulés

Des pièces liées en anneau (un quadrilatère articulé, une manivelle et une coulisse, un cadre contreventé des deux côtés) forment une **boucle**. PartCraft résout chaque boucle pour qu'elle se referme : les liaisons de la boucle prennent les valeurs qui referment l'anneau, en se déplaçant le moins possible par rapport à leur position initiale.

- **Réglez ou faites glisser** une valeur d'une liaison de la boucle, et le reste de la boucle suit. Pour un quadrilatère articulé, faites glisser l'**Angle** de la manivelle : la bielle et le balancier se déplacent avec lui. La valeur que vous réglez est conservée ; les autres se déduisent d'elle.
- Dans la liste, une liaison d'une boucle encore mobile est en **bleu** : une autre valeur peut encore être réglée. Une boucle qui ne peut pas bouger (un cadre contreventé) reste noire. Une boucle qui ne peut pas se fermer est en **rouge**.
- La zone **Pièce** affiche **Boucles** : le nombre de boucles fermées et le nombre de valeurs encore mobiles, par exemple « 1 fermée ; 1 valeur peut encore bouger ».
- {{ui:Vérifier les conflits sur toute la course du mouvement}} balaie une liaison d'une boucle avec la boucle qui la suit, pas à pas (voir [Vérifier un assemblage pour les conflits et le mouvement](topic:check-assembly)).

Un mécanisme plan assemblé à partir de barres plates doit concorder en profondeur : deux pièces liées face à face des deux côtés d'un anneau ont besoin de la même hauteur d'empilement dans les deux sens. Utilisez le **Décalage** d'une liaison pour soulever une pièce lorsque l'empilement ne se compense pas, sinon la boucle ne peut pas se fermer.

## Travailler avec les pièces

Cliquez sur une pièce dans la vue ou dans la liste pour la sélectionner. Le panneau de droite affiche son nom, le nombre de copies, son volume, ses liaisons, et indique si elle est fixe, placée par ses liaisons, ou « Non liée : reste à l'endroit où elle a été posée ». Boutons :

- {{ui:Modifier cette pièce}} (ou {{ui:Modifier la pièce}} dans la barre d'outils, ou double-cliquez sur la pièce dans la liste) : ouvre la pièce pour la modifier ;
- {{ui:Insérer une copie}} ;
- {{ui:En faire la pièce fixe}} ;
- {{ui:Retirer}} : supprime aussi ses liaisons, après confirmation.

Un assemblage conserve au moins une pièce : « Un assemblage conserve au moins une pièce. Fermez-le plutôt. »

### Modifier une pièce sur place

1. Sélectionnez une pièce et choisissez {{ui:Modifier la pièce}}. La pièce s'ouvre avec son historique ; le titre indique « Bracket (dans l'assemblage Bracket) ».
2. Modifiez-la comme toute pièce.
3. Choisissez {{ui:Retour}} dans la barre d'outils. L'assemblage se met à jour : chaque copie de cette pièce change, et les liaisons placées sur des faces issues d'arêtes d'esquisse suivent.

Reprendre la modification est une étape dans la liste d'annulation de l'assemblage.

## États : enregistrer l'aspect de l'assemblage et y revenir

Un **état** est un instantané nommé de l'assemblage : la position de chaque pièce, la valeur de chaque liaison (l'angle d'une charnière, le décalage d'une glissière) et les pièces affichées. Utilisez les états pour « fermé » et « ouvert », « transport » et « travail », ou « avec le capot masqué ».

1. Mettez l'assemblage dans la configuration voulue : déplacez les pièces libres, faites pivoter ou coulisser les liaisons, masquez des pièces avec l'œil.
2. Cliquez dans un espace vide pour ne rien sélectionner. Dans le panneau de droite, sous **États**, saisissez un nom et choisissez {{ui:Enregistrer comme nouvel état}}. Il apparaît sous **États** dans la liste de gauche.
3. Pour y revenir, cliquez sur sa ligne dans la liste. Un seul clic remet tout en place, en une étape d'annulation ({{key:Mod+Z}} restaure ce que vous aviez). La ligne qui correspond à l'assemblage actuel affiche « maintenant ».
4. Choisissez un état, puis utilisez le panneau de droite : {{ui:Mettre à jour avec l'état actuel}} enregistre l'assemblage tel qu'il est à la place de cet état, {{ui:Renommer l'état}} lui donne le nom saisi dans la zone, {{ui:Supprimer l'état}} le supprime (annulable). Deux états ne peuvent pas porter le même nom.

Les états sont enregistrés dans le fichier d'assemblage avec les pièces. Un fichier contenant des états porte la version 10 : PartCraft 0.12.1 et les versions antérieures le refusent avec un message indiquant qu'il est plus récent, au lieu d'ouvrir l'assemblage sans ses états.

### États et liaisons : les liaisons l'emportent toujours

Un état ne passe jamais outre une liaison. Un état enregistre la valeur de chaque liaison (son angle ou son décalage) et réécrit ces valeurs, puis l'assemblage est placé de la manière habituelle, par ses liaisons. Ainsi :

- Une pièce que des liaisons retiennent à la pièce fixe se place là où ses liaisons la mettent. Sa position enregistrée n'est pas utilisée : ce sont les valeurs de liaison qui la ramènent.
- Une pièce qu'aucune liaison ne retient (« Non liée ») revient à la position enregistrée par l'état.
- Une liaison ajoutée après l'enregistrement de l'état continue de retenir ses pièces lorsque vous passez à cet état, et l'état ne modifie pas ses valeurs. Une pièce ajoutée après l'état reste à sa place, et affichée.
- Une liaison avec limites, une boucle fermée ou un couplage est résolue comme d'habitude. Si les valeurs enregistrées ne peuvent pas toutes être respectées, le problème apparaît sous Liaisons, exactement comme si vous aviez saisi ces valeurs.
- Les états ne modifient que le placement et la visibilité propres à l'assemblage. Ce ne sont pas des vues éclatées : une vue éclatée ne déplace que ce qui est dessiné, et fonctionne sur tout état.

## Motifs de composants : répéter une pièce selon une droite ou autour d'un axe

Un **motif de composants** répète une pièce (la **source**) en plusieurs copies en une seule étape : des boulons le long d'un rail, des boulons autour d'une bride, des pieds autour d'une table. Les copies d'un motif sont de véritables pièces de l'assemblage : elles apparaissent dans la liste des pièces et la nomenclature avec la bonne quantité, et les exports et masquages les traitent comme des pièces.

1. Sélectionnez la pièce dans la liste et, dans le panneau de droite sous **Motif**, choisissez {{ui:Répétition linéaire}} ou {{ui:Répétition circulaire}}. La liste affiche une ligne pour le motif (avec son nombre, par exemple « × 4 ») et la source ainsi que ses copies dessous. Le panneau de droite affiche maintenant le motif.
2. **Linéaire :** le nombre (la source compte pour un), l'espacement en mm d'une copie à la suivante, et la direction en trois nombres (elle est ramenée à une longueur unitaire, donc 0, 2, 0 équivaut à 0, 1, 0).
3. **Circulaire :** le nombre, l'angle, la direction de l'axe et un point de l'axe, le tout dans les axes de l'assemblage. 360 degrés répartit les pièces sur tout le tour, à pas égaux. Moins de 360 les étale depuis la source sur cet angle ; ainsi, avec 4 pièces et 90 degrés, la dernière se trouve à 90 degrés de la source. Chaque copie est aussi tournée. Un axe qui passe par l'origine de la pièce source est refusé (les copies se superposeraient à la source).
4. Modifiez n'importe quel nombre et les copies suivent ; réduisez le nombre et les dernières copies disparaissent ; augmentez-le et de nouvelles copies sont ajoutées à la fin. Chaque modification est une étape d'annulation.

Ce qui suit quoi :

- **La source et la pièce.** Les copies sont des instances de la pièce source. Modifiez la pièce ({{ui:Modifier la pièce}}) et chaque copie change, comme pour toutes les copies.
- **La place de la source.** Les copies se placent à partir de l'emplacement de la source : par ses liaisons, ou à la main si rien ne la retient. Déplacez la source (ou faites pivoter sa charnière) et chaque copie suit, en conservant les directions et l'espacement du motif.
- **Liaisons.** Une copie ne peut pas être liée, déplacée à la main ni retirée seule : c'est le motif qui la place. Pour lier une copie, choisissez {{ui:Dissocier le motif}}, qui transforme les copies en pièces ordinaires à leur place. {{ui:Supprimer le motif}} supprime les copies et conserve la source. Retirer la source supprime ses copies.
- **Lorsqu'une copie a ses propres pièces.** Les pièces liées à une copie ne sont pas prises en charge : dissociez d'abord le motif.
- **États.** Un état enregistré conserve la place et la visibilité de chaque pièce, copies comprises, et passer à cet état déplace la source, donc les copies suivent. Un état n'enregistre pas le nombre ni l'espacement du motif : si vous les modifiez après, les copies nouvelles ou disparues ne font pas partie de l'état (une nouvelle copie reste où le motif la place, affichée si la source l'est). Comme le motif place chaque copie, la place enregistrée d'une copie dans un état n'est jamais utilisée : la même règle que pour une pièce retenue par des liaisons.
- **Liste des pièces et nomenclature.** La quantité d'une pièce compte la source et chaque copie (ainsi que la pièce fixe et les autres copies de la même pièce). Sous le tableau, le panneau indique combien sont des copies de motif. Le CSV de la nomenclature et la liste des pièces du dessin affichent la même quantité.
- **Limites.** Un seul motif par source ; la source est une pièce unique (ni membre d'un sous-assemblage ni copie elle-même) ; de 2 à 500 pièces dans un motif ; 200 motifs dans un assemblage. Pas de saut de copies isolées, pas de motif de motif, et pas de motif le long d'une courbe.

Un fichier contenant un motif porte la version 10, comme un fichier avec des états, de sorte que PartCraft 0.12.1 et les versions antérieures le refusent d'après sa version, au lieu d'ouvrir l'assemblage sans le sens du motif.

## Annuler, enregistrer et fermer

- L'assemblage a sa propre liste d'annulation : {{key:Mod+Z}} et {{key:Mod+Y}} agissent sur les liaisons, les insertions et les réglages.
- {{ui:Enregistrer}} ou {{key:Mod+S}} télécharge `<nom de l'assemblage>.partcraft-asm.json`, avec chaque pièce à l'intérieur. Ouvrez-le plus tard avec {{ui:Ouvrir}}.
- {{ui:Fermer}} ferme l'assemblage et revient à la pièce de départ. Si l'assemblage n'est pas enregistré, il demande : {{ui:Annuler}}, {{ui:Abandonner l'assemblage}} ou {{ui:Enregistrer d'abord}}.
- Pour renommer l'assemblage, cliquez dans un espace vide pour ne rien sélectionner, puis modifiez **Nom** dans le panneau de droite.

## Grands assemblages

Un assemblage peut compter des milliers de copies de quelques pièces. Les copies d'une même pièce sont dessinées ensemble, une liaison que vous faites tourner ne place que les pièces qui en dépendent, et la liste des pièces affiche ses premières lignes avec un bouton « Afficher plus » en dessous (la pièce sélectionnée est toujours listée).

- Pendant que vous faites tourner ou zoomer la vue, les pièces restent dessinées dans leur forme réelle. PartCraft mesure les images : seulement si votre ordinateur en dessine moins d'une vingtaine par seconde, il omet les arêtes pendant le déplacement de la vue, puis dessine à une résolution plus basse. Il ne revient à une seule boîte par pièce que si les images dépassent encore un cinquième de seconde. Un instant après l'arrêt, tout est à nouveau dessiné en entier.
- {{ui:Vues}} › {{ui:Affichage allégé}} garde les boîtes affichées en permanence. La sélection des pièces et des liaisons utilise toujours les pièces réelles.
- La vitesse de rotation dépend aussi de votre carte graphique. Les chiffres mesurés par PartCraft figurent dans les notes de version, avec la machine d'où ils proviennent.

## Problèmes de liaison

- Une pièce qu'aucune liaison n'atteint est listée comme **libre**, et le panneau indique « Bracket2 n'est pas liée à la pièce fixe, elle reste donc à l'endroit où elle a été posée. »
- Une boucle qui ne peut pas se fermer (les longueurs n'atteignent pas, une limite bloque une liaison, les faces ne concordent pas en profondeur) : « Revolute3 ferme une boucle qui ne peut pas se fermer : elle est décalée de 2.000 mm. Vérifiez les faces, les décalages et les limites des liaisons de la boucle. » Ses liaisons deviennent rouges.
- Si une face ou un axe utilisé par une liaison a disparu après la modification d'une pièce : « La face utilisée par cette liaison n'existe plus dans Bracket. » Supprimez la liaison et recréez-la.

Suite : [Vérifier un assemblage pour les conflits et le mouvement](topic:check-assembly).

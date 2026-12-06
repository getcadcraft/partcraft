---
title: Créer des parcours d'outil et du G-code (Fabrication)
summary: Définissez le brut et une origine de travail, choisissez les outils, ajoutez des opérations de surfaçage, de poche, de contour, de perçage et de chanfrein en désignant des faces, terminez tout le modèle en 3D (parallèle, à crête constante), simulez le brut par rapport au modèle pour détecter les défauts et le temps de cycle, et téléchargez le G-code depuis l'un des trois posts intégrés ou un post que vous modifiez vous-même.
keywords: step exact, step pour l'atelier, coordonnées de travail, passage FAO, parallèle, crête constante, finition 3D, finition, bout sphérique, bibliothèque d'outils, modifier le post, post personnalisé, éditeur de post, adaptatif, ébauche adaptative, engagement constant, trochoïdal, hsm, usinage grande vitesse, fabrication, FAO, parcours d'outil, G-code, NC, CNC, fraiseuse, fraisage, poche, contour, profil, surfaçage, perçage, débourrage, G83, G81, G73, chanfrein, brut, décalage d'origine, G54, post-processeur, GRBL, LinuxCNC, avances et vitesses, simulation, défaut d'usinage, temps de cycle
from: ec87b3af
---

L'espace de travail Fabrication transforme la pièce en parcours d'outil et les écrit sous forme de G-code. La plupart des opérations sont du fraisage à **2,5 axes** : l'outil reste vertical, les parois sont usinées droit vers le bas et les fonds sont plats. L'**ébauche 3D** et le **Reste** ébauchent les pièces courbes en 3D ([Ébauche 3D et usinage de reprise](topic:rough-3d)) ; **Parallélisme** et **À crête constante** les finissent ([Finition 3D](topic:finish-3d)). Sur une machine à axes rotatifs, toute opération peut avoir un outil incliné, et deux opérations déplacent les axes rotatifs pendant la coupe ([Usinage 4 et 5 axes](topic:multi-axis)). Il existe des opérations pour un tour ([Tournage](topic:turning)) et pour un palpeur ([Palpage](topic:probing)). Il travaille sur les faces nommées que le noyau maillage donne à la pièce (voir [Le noyau maillage](topic:solid-kernels)).

Version de laboratoire : vérifiez chaque programme dans le simulateur de votre commande, et exécutez-le d'abord dans le vide, au-dessus du brut.

## Préparer

1. Choisissez **Fabrication** dans le sélecteur d'espace de travail, puis {{ui:Nouvelle mise en place}}.
2. Dans l'onglet **Mise en place**, choisissez :
   - **Axe d'outil (+Z)** : le sens dans lequel l'outil pointe vers la pièce. +Y monde (le haut de PartCraft) est la valeur par défaut ; X de la machine est alors X monde, et Y de la machine est −Z monde.
   - **Origine de travail (G54)** : un coin ou le centre du brut, dessus ou dessous, le centre supérieur du modèle, ou l'origine du modèle.
   - **Brut** : une boîte ou un cylindre, soit le modèle plus des surépaisseurs (côtés, dessus, dessous), soit une taille fixe.
   - **Matériau** (règle les avances et vitesses de départ), le **{{ui:Post-processeur}}** (commande), la vitesse maximale de broche de la machine, la vitesse de déplacement rapide et le temps de changement d'outil, le lubrifiant et le numéro de programme.

## Outils

L'onglet **Outils** contient la bibliothèque : fraises à bout plat, sphérique et bombé, forets, fraises à chanfreiner et fraises à surfacer, chacune avec un numéro T, un diamètre, un nombre de dents et une longueur de dents (plus le rayon de coin, l'angle de pointe ou de chanfrein selon le cas).

Mes outils peuvent être enregistrés dans le navigateur et déplacés d'un ordinateur à l'autre sous forme de fichier : voir [La bibliothèque d'outils](topic:tool-library).

La vitesse de broche et l'avance viennent du matériau : n = 1000 × vitesse de coupe / (π × diamètre), avance = n × nombre de dents × charge par dent (forets : n × avance par tour). Les valeurs sont des points de départ prudents tirés de plages publiées, non réglées pour votre machine ; saisissez la vitesse de coupe, la charge par dent, les tr/min ou l'avance de votre fabricant d'outils pour les remplacer. Lorsque la vitesse dépasse le maximum de la machine, elle est maintenue à cette valeur et l'avance suit, en conservant la charge par dent.

## Ajouter des opérations

Chaque bouton de la barre d'outils ajoute une opération et, lorsqu'elle a besoin de géométrie, commence la désignation : cliquez sur des faces ou des arêtes dans la vue (cliquez à nouveau pour en retirer une), puis {{ui:Fin de la sélection}} ou {{key:Esc}}.

| Opération | Désignation | Ce qu'elle fait |
|---|---|---|
| {{ui:Face}} | rien | Passes en zigzag sur tout le brut, au-delà de ses bords, jusqu'au dessus du modèle |
| {{ui:Poche}} | une face plane de fond, un trou rond, ou une chaîne fermée d'arêtes | Évide la zone par passes décalées de l'intérieur vers l'extérieur, à chaque descente ; les îlots (faces qui se dressent à l'intérieur du fond) sont laissés ; un fond ouvert de tous côtés (rien de plus haut à l'extérieur) est évidé jusqu'au bord du brut |
| {{ui:Adaptative}} | la même chose que Poche | Évide la même zone en passes qui coupent chacune une largeur fixée (**Engagement**, une fraction du diamètre), de sorte que la fraise ne prend jamais une rainure pleine largeur, même dans les angles ; elle plonge par une hélice et finit les parois à chaque niveau. Les coupes étroites permettent une descente plus profonde et une avance plus élevée |
| {{ui:Contour}} | une face plane (son contour), une face ronde, ou des arêtes | Suit le contour décalé du rayon de l'outil, à l'extérieur ou à l'intérieur, avec des arcs d'entrée et de sortie et des attaches facultatives |
| {{ui:Perçage}} | des trous (cliquez sur la paroi ou le bord d'un trou) | Perce chaque trou avec un cycle fixe : débourrage (G83), perçage (G81) ou brise-copeaux (G73) ; ou donnez un diamètre pour percer tous les trous de cette taille |
| {{ui:Chanfrein}} | le contour d'une face ou des arêtes | Fait passer une fraise à chanfreiner le long de l'arête pour qu'elle coupe la largeur que vous réglez |
| {{ui:Parallélisme}} | rien (le modèle entier) | Finition 3D en lignes parallèles à n'importe quel angle, suivant la surface avec une fraise sphérique, bombée ou plate. Voir [Finition 3D](topic:finish-3d) |
| {{ui:À crête constante}} | rien (le modèle entier) | Finition 3D en passes espacées d'une distance donnée sur la surface, de sorte que la crête entre elles ait la hauteur que vous demandez |

Sélectionnez une opération dans la liste pour modifier son outil, ses hauteurs (dégagement, retrait, hauteur d'avance, dessus, dessous), sa descente, son pas, le brut à laisser, la passe de finition, l'entrée (hélice, rampe ou plongée), le fraisage en avalant, les attaches ou le cycle. {{ui:Monter}} et {{ui:Descendre}} réordonnent, {{ui:Désactiver}} l'exclut, {{ui:Supprimer}} la retire. Tout figure dans l'historique d'annulation et est enregistré dans le fichier de pièce.

Le pas d'une poche est au maximum la moitié du diamètre de l'outil, de sorte que chaque point du fond se trouve à moins d'un rayon d'outil d'une passe. Les angles rentrants conservent le rayon de l'outil.

Les **Dégagements d'angle** d'une Poche ou d'un Contour intérieur (le réglage est **Dégagements d'angle (trajectoire seulement)**, par défaut **Aucun**) surcoupent chaque angle intérieur vif par un mouvement en os de chien ou en T à chaque passe de profondeur, de sorte qu'une pièce carrée s'ajuste. Cela modifie le parcours d'outil et la simulation, pas le modèle. Voir [Dégagement d'angle](topic:corner-relief), qui précise aussi ce qui n'est pas testé.

L'**ébauche adaptative** maintient l'engagement de la fraise proche d'une valeur. Un engagement de 0.15 du diamètre correspond à un angle d'engagement d'environ 46° : l'arc du bord de la fraise dans la matière. Une poche à décalages, en revanche, coupe toute la largeur à sa première passe et s'enroule davantage dans chaque angle intérieur. Entre deux passes, l'outil reste enfoncé là où il traverse de l'air déjà coupé, et se relève et redescend dans l'air coupé ailleurs. Les passes sont calculées sur une grille fine de la zone (cellules d'environ un douzième du rayon de l'outil), de sorte que l'engagement peut dépasser d'environ une cellule la valeur réglée ; les parois sont finies exactement. Une grande zone ouverte donne un long programme avec beaucoup de petits mouvements.

## Simuler

Les parcours d'outil sont recalculés après chaque modification (celle de la pièce aussi). {{ui:Simuler}} montre aussi le brut restant après le programme entier. Le panneau affiche :

- **Temps de cycle** : les déplacements d'avance à leur avance, les déplacements rapides en lignes droites à la vitesse rapide du montage, plus le temps de changement d'outil. Les machines réelles accélèrent, donc elles prennent plus de temps.
- **Défauts d'usinage** : endroits où l'outil est descendu à plus de 0.02 mm sous la surface de la pièce. Des repères rouges les montrent dans la vue.
- **Brut restant sur la pièce**.

Le brut est une carte de hauteurs du dessus (une carte Z), donc il ne peut pas montrer de contre-dépouilles. Faites glisser **Lecture** pour déplacer l'outil le long du programme. Dans la vue, les déplacements d'avance sont pleins et les rapides en pointillés, avec une couleur par opération.

Avec **Afficher le brut simulé** activé, le brut est coloré par rapport au modèle, cellule par cellule : **vert** là où il est sur le modèle (à 0.02 mm près), **rouge** là où l'outil a pénétré dans le modèle, et là où du brut reste sur le modèle, **jaune** pour une fine peau, **orange** pour davantage, passant au **gris** du brut non usiné à partir de 1 mm. Les couleurs sont recalculées à chaque modification, à partir de la même carte de hauteurs que les chiffres du panneau, de sorte que le vert et le rouge concordent avec la ligne Défauts d'usinage. Un chanfrein pénètre volontairement dans le modèle et apparaît en rouge le long de son arête.

## Générer le G-code

Choisissez la commande sous **Post-processeur** et appuyez sur {{ui:Télécharger le G-code}} (ou {{ui:Post-processeur}} dans la barre d'outils) :

| Commande | Fichier | Remarques |
|---|---|---|
| ISO style Fanuc | .nc | %, numéro O, numéros de ligne, T M6 avec G43 H, cycles fixes |
| GRBL | .nc | Ni changeur d'outil ni cycles fixes : un changement d'outil marque une pause avec M0, le perçage est écrit en simples déplacements |
| LinuxCNC | .ngc | T M6 avec G43 H, cycles fixes, M2 |
| Tour style Fanuc | .nc | Pour les programmes de tournage : X en diamètre, avance par tour, G96 sous une limite G50, filetage G32 |
| Tour LinuxCNC | .ngc | Pour les programmes de tournage : diamètres en G7, G95, G96, filetage G33 ; n'écrit aucun mouvement de prise d'origine |
| Le vôtre | tout | Un post que vous avez écrit ou modifié : {{ui:Modifier le post…}}, {{ui:Nouveau post…}}, {{ui:Importer un fichier de post…}} |

Chaque fichier commence par des commentaires sur le programme, le brut, le décalage d'origine et les outils. Les coordonnées sont en millimètres avec 3 décimales. {{ui:Parcours d'outil en CSV}} et {{ui:Parcours d'outil en JSON}} exportent les déplacements eux-mêmes.

**Vérifiez le résultat dans le simulateur de votre machine avant de couper, et exécutez-le d'abord dans le vide, au-dessus du brut.** Les trois posts intégrés sont des points de départ qui suivent le comportement documenté des commandes ; ils n'ont été validés sur aucune machine particulière. Un post que vous modifiez relève de votre propre validation. Comment en écrire un : [Post-processeurs](topic:post-processors).

## STEP exact pour l'atelier

Sous les boutons G-code de l'onglet **Opérations**, {{ui:STEP exact (coordonnées de travail)}} télécharge `<pièce>-work.step` : la pièce comme solide exact (vrais cylindres pour les trous et bossages, vrais cercles pour leurs arêtes), avec son origine à l'origine de travail de ce montage et Z le long de l'axe d'outil. Ce sont les coordonnées qu'utilise le G-code : le logiciel FAO ou le contrôleur de l'atelier aligne donc le modèle sur le programme, sans le déplacer. Le fichier ne contient que la pièce, ni le brut ni les parcours d'outil.

{{ui:Exporter}} › {{ui:STEP AP242 (solide exact)}} écrit le même solide à la position propre de la pièce (Z vers le haut) : voir [Exporter pour l'impression, le STEP et le DXF](topic:export-files#for-other-cad-programs-step).

## Limites

- Les poches, contours, perçages et chanfreins sont à 2,5 axes. Les pièces courbes sont ébauchées et finies en 3D par leurs propres opérations ([Ébauche 3D et usinage de reprise](topic:rough-3d), [Finition 3D](topic:finish-3d)). L'ébauche adaptative est en 2D (fonds plats).
- Les outils inclinés, la finition sur 5 axes et sur le 4e axe, le tournage et le palpage existent, chacun avec ses propres limites, et **aucun n'a été exécuté sur une machine** : voir [Usinage 4 et 5 axes](topic:multi-axis), [Tournage](topic:turning) et [Palpage](topic:probing).
- Les porte-outils et les queues ne sont pas vérifiés pour les collisions ; un avertissement apparaît lorsqu'une coupe est plus profonde que la longueur des dents.
- Les avances et vitesses sont des valeurs de départ. Un post est un texte modifiable, mais il ne fait que décider de la façon dont les déplacements sont écrits ; il ne peut ni modifier le parcours d'outil, ni ajouter des axes, ni connaître votre machine ([Post-processeurs](topic:post-processors) liste ce qu'il ne peut pas faire).

## Envoyer le programme à une machine

Dans CadCraft Studio sur ordinateur, avec une machine configurée dans Studio, **Envoyer à une machine…** apparaît à côté de **Télécharger le G-code** et téléverse le même programme sur la machine de votre réseau. Il n'est jamais lancé depuis PartCraft : démarrez-le sur la machine lorsque tout est clair. Dans un navigateur, ce bouton n'est pas affiché (une page web ne peut pas atteindre une machine de votre réseau) : téléchargez le programme à la place.

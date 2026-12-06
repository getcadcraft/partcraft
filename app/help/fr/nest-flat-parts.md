---
title: Imbriquer des pièces plates sur des feuilles
summary: Disposez des pièces plates sur des plaques ou une bobine avec le moins de chutes possible, jamais plus près que l'espacement que vous indiquez, et enregistrez le calepinage en DXF pour la découpe laser, plasma, jet d'eau ou fraisage.
keywords: calepinage, imbrication, feuille, plaque, bobine, laser, plasma, jet d'eau, découpe, rendement, utilisation de la matière, chute, déchet, espacement, trait de coupe, sens du fil, sens de laminage, dxf, développement à plat, contours
from: d63b67d8
---

L'**imbrication** place de nombreuses pièces plates sur une feuille de sorte qu'il reste le moins de matière possible. PartCraft pose les pièces une à une, chacune là où elle garde la longueur utilisée de la feuille la plus courte, essaie plusieurs ordres et rotations en quelques secondes, et conserve le meilleur résultat. Les pièces peuvent s'insérer dans les trous des autres et dans le creux d'un L ou d'un U.

## L'ouvrir

- {{ui:Exporter}} › {{ui:Imbriquer les pièces plates sur des feuilles…}} l'ouvre avec le développement à plat de la pièce, ou — dans un assemblage — avec le développement à plat de chaque pièce de tôlerie, autant qu'il y a d'exemplaires.
- Sur une pièce de tôlerie, {{ui:Mettre à plat}} puis {{ui:Imbriquer sur des feuilles…}} sous le développement à plat.
- {{ui:Ajouter des contours depuis un DXF…}} ajoute comme pièce chaque contour fermé d'un fichier DXF : un dessin de CadCraft enregistré en DXF, ou un fichier du logiciel de votre découpeuse. Un contour à l'intérieur d'un autre en est un trou. Les lignes et arcs qui se rejoignent bout à bout forment un seul contour. Les fichiers en pouces, centimètres ou mètres sont convertis en millimètres.

:::note
Les pièces de tôlerie sont mises à plat comme décrit dans [Tôlerie](topic:sheet-metal). Les contours d'un fichier DXF fonctionnent aussi.
:::

## Le paramétrer

Pour chaque pièce, indiquez **combien** vous en avez besoin et son **sens du fil** : {{ui:Toute direction}}, {{ui:Dans le sens de la feuille (comme dessiné)}} pour une tôle brossée ou laminée qui doit suivre un sens, ou {{ui:En travers de la feuille}}.

Sous **Feuilles** :

- **Stock** : {{ui:Plaques}} d'une longueur et d'une largeur données (et leur nombre disponible ; 0 = autant que nécessaire), ou {{ui:Une bobine}} d'une largeur donnée, aussi longue que nécessaire.
- **Marge de bord** est réservée sur chaque bord de la feuille (pour les serre-joints, ou un bord irrégulier).
- **Espace entre les pièces** est la plus petite distance entre deux lignes de coupe : au moins le trait de coupe de votre outil, plus ce qu'exige la matière.
- **Rotations** : les angles auxquels une pièce peut être tournée, tous les 90° par défaut. Moins de rotations va plus vite ; davantage peut mieux utiliser la feuille.
- **Pièces retournables** permet de poser une pièce à l'envers. Laissez-le désactivé pour la tôlerie : un développement retourné se plie dans l'autre sens.

Appuyez sur {{ui:Imbriquer}}. L'aperçu montre chaque feuille ; les informations indiquent combien de plaques (ou quelle part de la bobine) sont utilisées, et quelle part de la matière occupent les pièces. Ce qui n'a pas pu être placé est nommé.

## L'enregistrer

{{ui:Enregistrer en DXF}} écrit le calepinage en DXF (R12, millimètres), une feuille après l'autre : les contours des feuilles sur le calque SHEET, les pièces sur PARTS (les arcs restent des arcs), et le nom de chaque pièce sur LABELS.

:::tip
Mélanger plusieurs pièces donne en général un meilleur calepinage que de nombreux exemplaires d'une seule : les petites pièces comblent les espaces entre les grandes.
:::

## Découper les feuilles (G-code)

{{ui:Exporter}} › {{ui:Panneaux calepinés vers G-code}} lit un DXF calepiné (celui-ci, ou les feuilles du module Cabinets de CadCraft) et produit un programme par feuille avec le post que vous choisissez : d'abord les trous et découpes, puis les contours, chacun décalé du rayon de l'outil à l'extérieur de la pièce, à travers la feuille et 1 mm de plus, avec des attaches si vous en demandez. La liste des posts comprend les posts intégrés et ceux de votre étude de Fabrication. Vérifiez chaque programme dans un simulateur avant de l'exécuter : le perçage et les poches ne sont pas réalisés.

## Ce qu'il faut vérifier

PartCraft vérifie à nouveau chaque calepinage sur les formes réelles (et non sur la grille qu'il a utilisée pour chercher) : aucune paire de pièces n'est plus proche que l'espacement, et rien n'empiète sur les marges. Il ne prépare pas la coupe : les amorces, l'ordre de découpe, la découpe unique des arêtes communes et la conservation de la chute relèvent du logiciel de votre découpeuse. Vérifiez le DXF là-bas avant de couper.

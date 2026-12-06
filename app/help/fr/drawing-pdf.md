---
title: Créer un dessin avec des vues, une coupe et du tolérancement géométrique
summary: Ouvrez la feuille de dessin, ajoutez des coupes, détails, vues auxiliaires, brisées et développements, déplacez-les, utilisez plusieurs feuilles, placez des symboles de tolérancement géométrique, remplissez le cartouche et les révisions, puis exportez le dessin en PDF.
keywords: coupe alignée, coupe partielle, vue auxiliaire, vue de rupture, vue brisée, vue du développement, premier dièdre, troisième dièdre, portrait, paysage, feuilles, plusieurs feuilles, déplacer une vue, aligner les vues, vue arrière, copier une vue, tableau des trous, tableau de perçage, positions des trous, repères, dessin, dessin 2D, feuille, format de feuille, A4, A3, A2, A1, A0, ANSI, cartouche, révision, bloc de révision, numéro de dessin, matériau, pdf, vues, orthographique, isométrique, vue en coupe, vue de détail, tolérancement géométrique, référence, cadre de tolérancement, tolérance, position, planéité, état de surface, rugosité, impression
from: cd3ac609
---

PartCraft crée un dessin à partir de la pièce : vues de face, de dessus et de droite, vue isométrique, dimensions d'encombrement et cartouche sur une feuille du format A4 à A0, ou ANSI A à E. Vous pouvez en plus ajouter autant de coupes et de détails que nécessaire, des vues auxiliaires, brisées et standard, d'autres feuilles et des symboles de tolérancement géométrique. Le dessin se met à jour lorsque la pièce change, et ses vues, feuilles et réglages sont enregistrés dans le fichier de pièce.

## Ouvrir la feuille de dessin

1. Construisez la pièce. (Si rien n'est construit : « Construisez d'abord un solide, puis créez son dessin. »)
2. Choisissez {{ui:Dessin}} dans la barre d'outils.

La vue 3D est remplacée par la feuille. La barre d'outils affiche {{ui:Référence}}, {{ui:Cadre}}, {{ui:État de surface}}, {{ui:Détail}}, {{ui:PDF}}, {{ui:Retour}} et le menu {{ui:Ajouter une vue}}, et le panneau de droite est intitulé **Dessin**. La barre d'état indique comment les vues ont été produites : « Dessin (les courbes sont tracées en facettes). Référence, Cadre et État de surface placent le tolérancement géométrique sur une vue ; le panneau règle une coupe et une vue de détail. » Les vues sont tracées à partir des facettes du noyau maillage : les arêtes rondes sont donc de courts segments droits. De vrais arcs nécessitent un noyau exact, que cette version ne possède pas.

Déplacez-vous sur la feuille : tournez la molette pour zoomer, faites glisser avec le bouton droit ou central pour déplacer la vue, appuyez sur {{key:F}} pour ajuster la feuille. Lorsque la feuille a le focus, {{key:Plus}} et {{key:Minus}} zooment, et {{key:Shift}} avec les touches fléchées déplace la vue.

Choisissez {{ui:Retour}}, {{ui:Retour au modèle}} ou appuyez sur {{key:Esc}} (sans sélection et sans outil actif) pour revenir au modèle 3D.

## Ce qui figure sur la feuille

- **La feuille choisie** (A3 en paysage sauf autre choix), avec un cadre et un **cartouche** : titre, société, numéro de dessin, révision, matériau, dessiné / vérifié / approuvé par, date, échelle, format de feuille, « Unités : millimètres » avec la projection (troisième ou premier dièdre), le numéro de feuille lorsqu'il y en a plusieurs, et l'indication que les vues sont exactes ou facettées.
- Un **bloc de révision** dans le coin supérieur droit dès que vous ajoutez une révision.
- **Vues de face, de dessus et de droite** : en troisième dièdre, la vue de dessus est au-dessus de la vue de face, et la vue de droite à sa droite ; en premier dièdre, elles sont en dessous et à gauche. Arêtes cachées en pointillés.
- Une **vue isométrique** lorsqu'il y a de la place.
- **Dimensions d'encombrement** : largeur et hauteur sur la vue de face, profondeur sur la vue de dessus.
- Vos **cotes**, repères de trous et axes, depuis le menu {{ui:Cote}} : voir [Coter un dessin et le garder avec la pièce](topic:drawing-dimensions), qui traite aussi de ce qui se passe lorsque la pièce change.
- Une **échelle** unique pour les vues principales, choisie dans la série ISO (1:1, 1:2, 1:5 … 2:1, 5:1, 10:1), de façon à ce qu'elles tiennent.

## Choisir le format de feuille

Sur la feuille de dessin, sans sélection, choisissez {{ui:Feuille}} dans le panneau de droite : **A4, A3, A2, A1, A0** (ISO 216) ou **ANSI A, B, C, D, E** (11 × 8.5 à 44 × 34 in). Les vues sont à nouveau disposées à la plus grande échelle ISO qui tient, de sorte qu'une feuille plus grande peut montrer la pièce plus grande.

## Remplir le cartouche

Les champs du **Cartouche** du panneau de droite s'inscrivent directement sur la feuille : {{ui:Titre}}, {{ui:N° de dessin}}, {{ui:Indice}}, {{ui:Société}}, {{ui:Dessiné par}}, {{ui:Vérifié par}}, {{ui:Approuvé par}}, {{ui:Date}} (année-mois-jour), {{ui:Tolérance générale}} et {{ui:État de surface}} (les deux derniers s'impriment juste au-dessus du cartouche). Saisissez dans une zone et appuyez sur {{key:Enter}} ou cliquez ailleurs. Une zone vide laisse sa case vide, sauf :

- **Titre** affiche le nom de la pièce tant que vous n'en saisissez pas un.
- **Date** affiche la date du jour tant que vous n'en saisissez pas une.
- **Indice** affiche la révision la plus récente de la liste tant que vous n'en saisissez pas une.

**Matériau** vient de la pièce : cliquez dans un espace vide du modèle, puis choisissez {{ui:Matériau}} dans le panneau de pièce. Le même matériau donne aux {{ui:Propriétés de masse}} leur masse volumique.

## Ajouter des révisions

Sous **Révisions**, cliquez sur {{ui:Ajouter une révision}}. Chaque nouvelle ligne prend la lettre suivante (A, B, C …, après Z vient AA) et la date du jour. Saisissez ce qui a changé et qui a fait la modification. {{ui:Supprimer}} retire une ligne. Le bloc de révision du coin supérieur droit de la feuille les liste, de la plus ancienne à la plus récente, jusqu'à 20.

Le format de feuille, le cartouche, les révisions et le matériau sont enregistrés dans le fichier de pièce, et chaque modification est une étape de {{ui:Annuler}}.

## Ajouter une vue en coupe

La pièce est coupée par un plan, et la section est hachurée. Comme les autres vues, une coupe est tracée à partir des facettes : les arêtes rondes sont donc de courts segments droits.

**La première coupe, depuis le panneau :**

1. Dans le panneau de droite, réglez **Coupe A-A** sur **Depuis la vue de face**, **Depuis la vue de dessus** ou **Depuis la vue de droite**.
2. La coupe apparaît sur la feuille, hachurée là où le plan traverse la matière, avec la ligne de coupe et ses flèches « A » sur la vue dont elle est issue.
3. Réglez **Coupe à (mm)** pour déplacer le plan de coupe. Il passe au départ par le milieu de la pièce.

Réglez **Coupe A-A** sur **Aucune** pour la supprimer (les vues qui en sont issues disparaissent aussi).

**Autant d'autres que nécessaire, en traçant la ligne de coupe :**

1. Choisissez {{ui:Ajouter une vue}}, puis {{ui:Vue en coupe}}.
2. Cliquez sur deux points d'une vue. Une ligne proche de l'horizontale ou de la verticale (à quelques degrés près) est rendue exactement horizontale ou verticale.
3. La nouvelle coupe (C-C, D-D …) est placée dans le prolongement de la vue dont elle est issue lorsqu'il y a de la place, sinon dans un espace libre.

Cliquez sur la nouvelle vue pour régler l'endroit où elle coupe (**Coupe à la hauteur (mm)** ou **Coupe en travers (mm)**, mesurées comme les coordonnées propres à la pièce dans cette vue), ou cochez **Regarder dans l'autre sens**. Une coupe peut être tracée depuis la vue de face, de dessus, de droite, ou depuis toute vue standard, en coupe ou auxiliaire.

## Ajouter une coupe alignée

Une coupe alignée a une ligne de coupe avec un coude, pour des éléments placés en angle les uns par rapport aux autres, comme des trous autour d'une bride. La seconde branche est rabattue à plat, de sorte que les deux branches apparaissent à leur longueur réelle.

Choisissez {{ui:Ajouter une vue}}, puis {{ui:Coupe alignée}}, et cliquez sur trois points : une extrémité, le coude, puis l'autre extrémité. Les deux branches doivent former un angle de moins de 90°.

## Ajouter des vues de détail

1. Choisissez {{ui:Détail}} dans la barre d'outils. Pour le premier, vous pouvez aussi régler **Détail B** dans le panneau sur la vue à agrandir.
2. Cliquez sur le centre de la zone à agrandir, sur cette vue. Un cercle la marque, et la vue agrandie apparaît avec sa propre lettre et son échelle, par exemple « Détail B (2:1) ».
3. Réglez **Rayon du détail (mm)** pour la taille du cercle et **Échelle du détail** pour l'agrandissement : 2, 4, 5 ou 10 × la feuille. Les réglages du premier détail se trouvent dans le panneau Dessin ; pour les autres, cliquez sur la vue.

Choisissez {{ui:Détail}} à nouveau pour chaque détail supplémentaire. Un détail peut être pris depuis n'importe quelle vue, sauf l'isométrique, un développement ou un autre détail.

## Ajouter une vue auxiliaire

Une vue auxiliaire regarde perpendiculairement à une arête inclinée, de sorte qu'une face inclinée montre sa vraie forme. Choisissez {{ui:Ajouter une vue}}, puis {{ui:Vue auxiliaire}}, et cliquez sur l'arête dans une vue. La nouvelle vue est placée dans le prolongement de cette vue, du côté d'où on la regarde, avec une flèche et sa lettre au niveau de l'arête. **Regarder de l'autre côté** dans son panneau la retourne.

## Ouvrir une coupe partielle

Une coupe partielle ouvre une fenêtre ronde dans une vue pour montrer l'intérieur, sans vue séparée.

1. Choisissez {{ui:Ajouter une vue}}, puis {{ui:Coupe partielle}}, et cliquez au milieu de la zone sur une vue.
2. Cliquez sur la vue pour régler le milieu de la fenêtre, **Rayon du détail (mm)** et **Couper jusqu'à (mm)** : jusqu'où la matière est conservée en direction de l'observateur, mesuré selon la direction de visée. Elle part du milieu de la pièce.

La fenêtre est hachurée là où elle coupe la matière et a un bord ondulé. La petite croix x dans le panneau la supprime.

## Raccourcir une vue longue avec une rupture

1. Choisissez {{ui:Ajouter une vue}}, puis {{ui:Rompre une vue}}.
2. Cliquez là où commence la partie omise, puis là où elle se termine, sur la même vue. Deux clics côte à côte omettent une largeur ; un clic au-dessus de l'autre, une hauteur.

La vue est dessinée avec un écart de 6 mm entre deux lignes en zigzag, et l'échelle de la feuille est choisie pour la vue la plus courte. Les cotes conservent les vraies dimensions de la pièce. Une rupture sur la vue de face est reportée sur la vue de dessus (largeurs) et sur la vue de droite (hauteurs) tant qu'elles sont alignées avec elle. Cliquez sur la vue pour saisir exactement le début et la fin, ou pour supprimer la rupture avec la petite croix. Une vue peut avoir plusieurs ruptures qui ne se chevauchent pas.

## Ajouter le développement d'une pièce de tôlerie

Choisissez {{ui:Ajouter une vue}}, puis {{ui:Vue du développement}}. La vue montre le contour à plat, avec les lignes de pliage en traits mixtes, chacune annotée de sa direction, de son angle et de son rayon, et la taille hors tout du développement sous celui-ci. C'est le même développement que dans [Tôlerie](topic:sheet-metal) : il faut donc une pièce de tôlerie. Lorsque le développement ne peut pas être produit, le dessin l'indique et ne trace aucun développement.

## Ajouter d'autres vues

Dans le panneau Dessin, **Ajouter une vue** place une vue de face, arrière, gauche, droite, de dessus, de dessous ou isométrique sur la feuille affichée. Utilisez-la pour construire d'autres feuilles.

## Déplacer, aligner et supprimer des vues

- **Faites glisser** une vue pour la déplacer. Cliquez dessus pour la sélectionner ; les touches fléchées la déplacent alors de 1 mm, et {{key:Delete}} la supprime (ainsi que les vues qui en sont issues). {{ui:Annuler}} la restaure.
- Une **vue projetée** (dessus et droite depuis la face ; une coupe ou une vue auxiliaire depuis la vue dont elle est issue) ne se déplace que le long de sa ligne de projection, et déplacer sa vue mère l'entraîne. Dans le panneau de la vue, **Aligner** peut le rompre (**Non aligné**), le rétablir (**Projetée depuis …**), ou placer la vue **À niveau avec** ou **Au-dessus ou en dessous de** une autre vue.
- **Échelle de la vue** donne à une vue sa propre échelle, inscrite sous elle. **Milieu en travers (mm)** et **Milieu en hauteur (mm)** la placent exactement.
- Une vue principale que vous supprimez est listée dans le panneau comme supprimée, avec **Afficher** pour la faire revenir.

## Utiliser plusieurs feuilles

- Choisissez {{ui:Ajouter une feuille}} (dans le panneau ou dans le menu {{ui:Ajouter une vue}}). **Affichage** choisit la feuille sur laquelle vous travaillez.
- Chaque feuille a son propre **Format**, son **Orientation** (paysage ou portrait) et son **Échelle de feuille**.
- Sélectionnez une vue et utilisez **Sur la feuille** pour la déplacer, ou **Copier vers** pour placer une seconde copie sur une feuille (la même feuille convient aussi). Une copie de coupe ou de détail conserve sa lettre : c'est la même vue affichée à nouveau, et vous pouvez lui donner sa propre échelle.
- {{ui:Supprimer la feuille}} retire une feuille ; ses vues reviennent sur la feuille 1.

## Projection en premier dièdre

Réglez **Projection** sur **Premier dièdre** dans le panneau. Les mêmes vues sont tracées, placées de l'autre côté : la vue de dessus sous la vue de face, la vue de droite à sa gauche. Les vues que vous aviez déplacées sont disposées à nouveau. Le réglage vaut pour tout le dessin, et le cartouche indique lequel est utilisé.

## Ajouter un tableau des trous

Un tableau des trous liste les trous de la pièce avec leurs positions, pour le perçage ou la CN : choisissez **Tableau des trous** › **Depuis la vue de dessus** (ou de face, ou de droite) dans le panneau.

- Chaque trou vu de bout dans cette vue reçoit un repère à côté de lui : **A1**, **A2** … pour la première dimension, **B1** … pour la suivante.
- Le tableau liste chaque repère, ses **X** et **Y** en millimètres, et sa dimension : « Ø14 TRAVERSANT », « Ø6.6 × 10 PROFOND », un lamage ou une fraisure, ou l'annotation de filetage d'un trou taraudé.
- X et Y sont mesurés depuis le coin inférieur gauche du contour de la vue, marqué **X0 Y0** sur la feuille.
- Les trous créés par des répétitions sont inclus. Les trous qui ne sont pas perpendiculaires à la vue sont comptés dans le panneau et exclus du tableau.

Le tableau se place dans une zone libre de la feuille et dans le PDF.

## Placer des symboles de tolérancement géométrique et d'état de surface

1. Choisissez {{ui:Référence}}, {{ui:Cadre}} (un cadre de tolérancement) ou {{ui:État de surface}} (un symbole d'état de surface).
2. Cliquez sur le point d'une vue où il s'attache. Il s'accroche à la ligne tracée la plus proche, à 2.5 mm près. Un symbole placé sur un coin, une arête ou une arête arrondie y reste attaché et se déplace avec elle lorsque la pièce change.
3. Le symbole apparaît avec une ligne de repère, sélectionné, et le panneau de droite affiche ses réglages.

Faites glisser un symbole pour le déplacer ; sa ligne de repère reste sur le point. Un symbole sélectionné se déplace de 1 mm avec les touches fléchées. {{key:Delete}} ou {{key:Backspace}} (ou {{ui:Supprimer}} dans le panneau) le retire ; {{ui:Terminé}} ou {{key:Esc}} le désélectionne. Chaque modification figure dans la liste d'annulation.

### Référence

**Lettre** : de A à Z, sans I, O ni Q (elles se lisent comme 1, 0 et O). Chaque nouvelle référence prend la prochaine lettre libre.

### Cadre de tolérance

| Réglage | Choix |
|---|---|
| **Tolérance** | Rectitude, Planéité, Circularité, Cylindricité, Profil d'une ligne, Profil d'une surface, Perpendicularité, Inclinaison, Parallélisme, Position, Concentricité et Symétrie (ces deux dernières sont retirées de la norme Y14.5-2018, et signalées comme telles), Battement circulaire, Battement total |
| **Zone (mm)** | La valeur de tolérance, 0.1 par défaut |
| **Zone de diamètre (⌀)** | Pour les caractéristiques à zone cylindrique ; activé par défaut pour Position |
| **Matériau** | RFS (aucun), MMC (Ⓜ), LMC (Ⓛ), lorsque la caractéristique le permet |
| **Référence primaire / secondaire / tertiaire** | Jusqu'à trois lettres de référence, chacune avec un **modificateur …** (MMB, LMB) lorsqu'il est permis |

PartCraft vérifie le cadre selon les règles de l'ASME Y14.5 et indique en haut du panneau ce qui ne va pas, par exemple « La planéité est une tolérance de forme : elle n'accepte aucune référence. » ou « La position nécessite au moins une référence. » La ligne **Lecture** explicite le cadre.

### État de surface

| Réglage | Choix | Par défaut |
|---|---|---|
| **Ra (µm)** | Rugosité moyenne | 1.6 |
| **Procédé** | tout procédé, usiné, sans enlèvement de matière | usiné |
| **Remarque** | Jusqu'à 40 caractères, comme un sens des stries ou un procédé | |
| **Valeur de rugosité**, **Sens de la structure de surface**, **Surépaisseur d'usinage** | Ra ou Rz ; le symbole de sens ; une surépaisseur en mm | Ra, non indiqué, aucune |

Les symboles se copient et se collent ({{key:Ctrl+C}}, {{key:Ctrl+V}}). Les notes, notes avec repère, tableaux, hachures, images, symboles de soudure et lignes libres se trouvent dans le menu {{ui:Annoter}} : [Notes, tableaux, hachures, images et symboles](topic:drawing-notes). Les repères de révision et {{ui:Émettre une révision}} : [Dessins d'assemblage et révisions](topic:assembly-drawing).

Sans sélection, le panneau liste les **Notes sur la feuille**, chacune avec **Sélectionner**.

## Exporter le PDF

Choisissez {{ui:PDF}} dans la barre d'outils, {{ui:Exporter en PDF}} dans le panneau, ou {{ui:Exporter}}, puis {{ui:Dessin (PDF) : vues, coupe, détail, tolérancement géométrique}} depuis le modèle. Le PDF se télécharge sous le nom `<nom de la pièce> - drawing.pdf`, avec une page par feuille, chacune à son propre format, et la barre d'état liste ce qui s'y trouve.

Imprimez à « Taille réelle » sur un papier du format de la feuille pour conserver l'échelle exacte.

## Limites

| Pas encore disponible | À faire aujourd'hui |
|---|---|
| Cotes d'ordonnée et de longueur d'arc placées par clic, et tables d'ajustement intégrées | Voir les limites de [Coter un dessin](topic:drawing-dimensions) |
| Vue en perspective ; une ligne de coupe avec plus d'un coude ou avec des décrochements (coupe décalée) ; une zone de coupe partielle d'une forme autre qu'un cercle | Utilisez deux coupes ou deux fenêtres de coupe partielle |
| Arcs réels dans les vues avec le noyau maillage | Les vues sont tracées à partir des facettes |
| Police italique ou autre dans les notes de feuille, remplissages pleins, et export DWG ou DXF des notes et tableaux de la feuille | Exportez le PDF |

Les caractères hors de l'ensemble d'Europe occidentale s'impriment en « ? » (le PDF utilise la police Helvetica intégrée au lecteur). Les symboles de tolérancement géométrique sont tracés sous forme de lignes : ils s'impriment dans n'importe quel lecteur. Un fichier de pièce contenant des vues ou des feuilles ajoutées est destiné à cette version ou à une version ultérieure : une ancienne version de PartCraft ne les affiche pas.

## Laisser la feuille faire le travail

- **Feuille › Automatique** choisit le papier pour vous : la plus grande échelle normalisée jusqu'à 1:1, sur la plus petite feuille de format A qui contient les vues à cette échelle (la liste indique celle choisie).
- **Coter les trous** cote les trous sur la vue qui en voit le plus de bout : un repère central sur chacun, une annotation par dimension (« 2× Ø6 TRAVERSANT » avec une ligne de repère), et leurs positions mesurées depuis le coin inférieur gauche de la vue. La largeur, la hauteur et la profondeur hors tout sont incluses, sauf si vous décochez {{ui:Cotes d’encombrement tracées par la feuille}}.

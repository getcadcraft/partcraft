---
title: Menus, touches et souris
summary: Choisissez un style de menu qui correspond à votre façon de travailler, attribuez votre propre touche à n'importe quelle commande, déplacez les commandes entre les onglets du ruban, et réglez l'action de la molette et de chaque bouton de souris dans la vue 3D.
keywords: style de menu, menus, ruban, barre d'outils, arbre des fonctions, raccourcis clavier, touches de raccourci, touches, personnaliser, réaffecter, souris, molette, inverser, sens du zoom, bouton central, orbite, panoramique, exporter, importer, changer, familier
from: 9ac89281
---

Les commandes de PartCraft sont les mêmes quelle que soit la façon de les atteindre. Un **style de menu** décide seulement de leur emplacement à l'écran, de leur nom et des touches qui les déclenchent. Choisissez-en un dans {{ui:Paramètres}} ({{key:Mod+,}}) › {{ui:PartCraft}} › {{ui:Menus, touches et souris}} ; le changement est immédiat, et ce navigateur le retient.

## Les deux styles

| Style | Ce que vous obtenez |
|---|---|
| {{ui:PartCraft}} | La barre d'outils propre à PartCraft : Fichier, Modifier, Affichage, le sélecteur d'espace de travail, puis Esquisse, Fonctions, Dessin et Assemblage (ou les outils de l'espace de travail courant). Touches {{key:S}} esquisse, {{key:F}} ajuster, {{key:M}} mesurer, {{key:X}} vue en coupe. Le point de départ. |
| {{ui:Arbre des fonctions}} | Un ruban disposé comme celui des logiciels de CAO mécanique à fonctions : un menu {{ui:Fichier}} (avec tous les exports), des boutons rapides, et les onglets {{ui:Fonctions}}, {{ui:Esquisse}}, {{ui:Surfaces}}, {{ui:Évaluer}}, {{ui:Dessin}}, {{ui:Assemblage}}, {{ui:Études}} (les espaces de travail et leurs outils), {{ui:Illustrer}} (les outils manuels de l'espace Illustrer ; ses outils y basculent d'abord) et {{ui:Affichage}}. {{ui:Fonctions}} commence par {{ui:Esquisse}}, puisqu'une pièce part d'une esquisse. Touches supplémentaires : {{key:E}} extrusion, {{key:H}} trou, et {{key:V}} suivi d'une lettre pour une vue : {{key:V}} {{key:F}} face, {{key:V}} {{key:B}} arrière, {{key:V}} {{key:T}} dessus, {{key:V}} {{key:O}} dessous, {{key:V}} {{key:R}} droite, {{key:V}} {{key:L}} gauche, {{key:V}} {{key:I}} isométrique, {{key:V}} {{key:N}} normale à. Dans la vue 3D, le bouton central fait tourner, {{key:Shift}} avec le bouton central ou le bouton droit déplace la vue, et le bouton gauche ne fait que choisir. |

Tous les styles conservent {{key:Mod+Z}}, {{key:Mod+Y}}, {{key:Mod+S}}, {{key:Mod+O}}, {{key:Mod+C}}, {{key:Mod+X}}, {{key:Mod+V}}, {{key:Mod+D}} et {{key:Mod+A}}.

Un outil d'un autre espace de travail y bascule d'abord ; un outil de Conception choisi dans un autre espace revient d'abord à Conception. Les outils d'esquisse attendent une esquisse, les outils de dessin la feuille de dessin, les outils d'assemblage un assemblage : la barre d'état indique ce qu'il faut faire d'abord.

:::tip
Dans une esquisse, sur la feuille de dessin, dans un assemblage et dans les autres espaces de travail, les lettres gardent leur sens propre ({{key:L}} ligne, {{key:R}} rectangle, {{key:J}} liaison …) quel que soit le style. {{key:Delete}}, {{key:Esc}}, {{key:Enter}}, {{key:Tab}}, {{key:Space}} et les flèches gardent toujours leur fonction. Une touche de la disposition propre à PartCraft que votre style a donnée à une autre commande ne fait rien, et la barre d'état indique où est passée sa commande.
:::

## Personnaliser

1. Choisissez le style le plus proche de ce que vous voulez, puis cliquez sur {{ui:Personnaliser…}}.
2. Dans {{ui:Touches et menus}}, trouvez une commande (la zone de recherche aide). {{ui:Ajouter une touche}}, puis appuyez sur la touche, ou sur deux touches à la suite. Cliquez sur une touche pour la retirer.
3. Avec le ruban, {{ui:Emplacement}} déplace la commande vers un autre onglet et un autre panneau, vers le menu {{ui:Fichier}}, ou vers {{ui:Touches seulement}}.
4. Dans {{ui:Souris}}, réglez la molette, les boutons qui déplacent une esquisse, et l'action de chaque bouton dans la vue 3D.
5. Donnez-lui un nom et cliquez sur {{ui:Enregistrer}}.

Enregistrer un style intégré crée votre propre copie (« Mon arbre des fonctions ») ; le style intégré ne change jamais. Une touche attribuée à deux commandes, ou une touche qui empêcherait de saisir une combinaison de deux lettres, s'affiche en rouge et doit être corrigée avant l'enregistrement.

## Souris

- **Molette** : {{ui:Faire défiler vers le haut zoome en avant}} (le démarrage) ou {{ui:Faire défiler vers le haut zoome en arrière}}, et la vitesse. Un pincement sur un pavé tactile zoome toujours dans le sens du mouvement de vos doigts.
- **Déplacer l'esquisse avec** : le bouton central, le bouton droit, ou les deux. Un clic droit dans une esquisse termine toujours l'étape de l'outil. Avec le [menu radial](topic:marking-menu) activé, un clic droit sans mouvement ouvre à la place un anneau de commandes (une étape d'outil d'esquisse en cours reçoit tout de même sa fin).
- **Glisser dans la vue 3D** : {{ui:Propre à chaque vue}} conserve le réglage de PartCraft ({{ui:Paramètres}} › {{ui:PartCraft}} : le bouton gauche fait tourner, ou le bouton central). Ou réglez chaque bouton sur orbite, panoramique, zoom ou rien ; {{key:Shift}} avec le bouton d'orbite déplace la vue. Un clic sans glissement choisit toujours.

## Emporter vos réglages

{{ui:Exporter}} enregistre le style utilisé dans un petit fichier `.ccinput.json` ; {{ui:Importer…}} en ajoute un, depuis un autre ordinateur ou d'un collègue. Un fichier importé ne peut désigner que les commandes propres à PartCraft : tout le reste est omis et compté dans la barre d'état. {{ui:Supprimer ce style}} retire l'un des vôtres.

:::note
Ces réglages restent dans ce navigateur. {{ui:Utiliser ce style dans toutes les applications}}, sous les cartes de style, fait ouvrir chaque application dans son style correspondant (sa propre barre d'outils, ou un ruban), avec les modifications que vous avez faites dans chacune. Choisir un autre style dans une application ne modifie que celle-ci.
:::

Voir aussi : [Clavier et souris](topic:keyboard) · [Paramètres de PartCraft](topic:settings) · [Venir d'un autre modeleur paramétrique](topic:coming-from)

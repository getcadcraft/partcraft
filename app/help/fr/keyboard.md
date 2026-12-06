---
title: Clavier et souris
summary: Chaque raccourci clavier et action de souris de PartCraft, regroupés selon l'endroit où ils fonctionnent : partout, copier et coller, sur la pièce, dans la vue 3D, dans une esquisse, dans l'historique et dans un assemblage.
keywords: clavier, souris, raccourcis, touches de raccourci, touches, orbite, rotation, panoramique, zoom, molette, clic droit, annuler, rétablir, enregistrer, ouvrir, échap, supprimer, flèche alt, copier, coller, couper, dupliquer, tout sélectionner, bouton central
from: 32b89957
---

Les touches ne font rien lorsque vous saisissez dans une zone d'un panneau, sauf {{key:Mod+S}} et {{key:Mod+O}}, qui fonctionnent toujours. Les touches de lettre fonctionnent sans modificateur.

Remarques générales sur les touches dans le navigateur, et sur les claviers sans touches de fonction : [Touches, souris et pavés tactiles](common:keys).

## Partout

| Touche | Action |
|---|---|
| {{key:Mod+S}} | Enregistre la pièce (dans un assemblage : l'assemblage). Ferme d'abord une esquisse ouverte |
| {{key:Mod+O}} | Ouvre un fichier de pièce ou d'assemblage (demande d'abord s'il y a des modifications non enregistrées) |
| {{key:Mod+Z}} | Annuler |
| {{key:Mod+Y}} ou {{key:Mod+Shift+Z}} | Rétablir |
| {{key:F1}} | Ouvre ou ferme cette aide (également {{ui:Aide}} dans la barre d'application). {{key:Esc}} la ferme aussi. Sur de nombreux ordinateurs portables et claviers Mac, maintenez Fn |
| {{key:Ctrl+Shift+F}} | Mode d'écran : normal, plein écran, plein écran avec les barres masquées. Ctrl également sur Mac, pas ⌘ |
| {{key:Esc}} | Quitte le plein écran (lorsqu'il est actif) |
| {{key:Mod+,}} | Paramètres, y compris l'onglet PartCraft (voir [Paramètres de PartCraft](topic:settings)) |

Dans une zone de nombre d'un panneau, {{key:Mod+Z}} est l'annulation de texte du navigateur. Dans la zone de nombre au-dessus d'une cote d'esquisse, il annule dans PartCraft.

Le menu Fichier (et le menu Aide des styles de menu) contient aussi {{ui:À propos de PartCraft}}, qui indique la version et l'édition utilisées, un lien vers la page de l'application et un bouton {{ui:Signaler un problème}} ; la palette de commandes le trouve aussi.

## Copier, coller et dupliquer

Ces commandes agissent sur ce avec quoi vous travaillez : la géométrie sélectionnée dans une esquisse ouverte, la fonction sélectionnée dans l'historique, ou la pièce sélectionnée dans un assemblage. Détails dans [Copier, coller et dupliquer](topic:copy-paste).

| Touche | Action |
|---|---|
| {{key:Mod+C}} | Copie la sélection |
| {{key:Mod+X}} | Couper : copie, puis supprime |
| {{key:Mod+V}} | Coller. Dans une esquisse, la copie suit le pointeur : cliquez à l'endroit voulu |
| {{key:Mod+Shift+V}} | Coller sur place : mêmes coordonnées (dans un assemblage, au même endroit) |
| {{key:Mod+D}} | Dupliquer : copie et colle en une seule étape, sans toucher au presse-papiers |
| {{key:Mod+A}} | Tout sélectionner (dans une esquisse) |
| {{key:Esc}} | Tout désélectionner (et annule un collage qui suit le pointeur) |

Dans une zone de nombre, ces touches copient et collent du texte comme d'habitude. Le texte sélectionné dans un panneau est copié par le navigateur.

## Sur la pièce (aucune esquisse ouverte)

| Touche | Action |
|---|---|
| {{key:S}} | Esquisse sur le plan ou la face plane sélectionné ; si rien n'est choisi, indiquez l'endroit en cliquant |
| {{key:F}} | Ajuste la pièce dans la vue |
| {{key:M}} | Mesure, dans tous les espaces de travail et dans un assemblage ; {{key:Esc}} efface les choix, un second {{key:Esc}} ferme l'outil (voir [Mesurer distances, angles et masse](topic:measure)) |
| {{key:X}} | Active ou désactive la vue en coupe, dans tous les espaces de travail et dans un assemblage ; {{key:Esc}} la ferme (voir [Regarder à l'intérieur avec une vue en coupe](topic:section-view)) |
| {{key:Delete}} | Supprime la fonction sélectionnée (demande si d'autres l'utilisent) |
| {{key:0}} … {{key:9}}, {{key:.}} | Avec une fonction sélectionnée : saisissez son nombre principal (la profondeur d'une extrusion, le diamètre d'un trou, le nombre d'une répétition, le rayon d'un congé…), puis {{key:Enter}}. {{key:Esc}} conserve l'ancienne valeur |
| {{key:Backspace}} | Supprime la fonction sélectionnée, lorsqu'une fonction est sélectionnée |
| {{key:Esc}} | Arrête le choix d'un plan d'esquisse, ou efface la sélection (y compris les arêtes ou faces choisies avec {{key:Shift}}) |
| {{key:Shift+F}} | Filtre de sélection : parcourt les faces, arêtes, points, corps, éléments d'esquisse, puis revient à tout. {{key:Shift+Alt+F}} le désactive. Voir [Filtre de sélection](topic:selection-filter) |
| {{key:Shift+M}} | Avec le menu radial activé dans les Paramètres : ouvre l'anneau de commandes au niveau du pointeur, dans la vue 3D et dans une esquisse. Les touches fléchées parcourent l'anneau, {{key:Enter}} lance la commande, {{key:Esc}} ferme. Voir [Menu radial](topic:marking-menu) |
| {{key:Shift+L}} | Liste tout ce qui se trouve sous le pointeur, voit à travers ce qui est masqué, et permet de le choisir (ou maintenez le bouton gauche immobile une demi-seconde). Voir [Choisir ce qui est masqué](topic:clarify-selection) |

## Dans la vue 3D

Cliquez d'abord dans la vue pour lui donner le focus du clavier.

| Touche | Action |
|---|---|
| {{key:Left}} {{key:Right}} {{key:Up}} {{key:Down}} | Fait tourner la vue de 15 degrés |
| {{key:Shift+Left}} et les autres flèches | Panoramique |
| {{key:Plus}} ou {{key:=}} | Zoom avant |
| {{key:Minus}} | Zoom arrière |

| Souris | Action |
|---|---|
| Glisser avec le bouton gauche | Fait tourner (orbite) la vue |
| Glisser avec le bouton droit ou central | Panoramique |
| {{key:Shift}}, {{key:Ctrl}} ou ⌘ maintenu pendant un glissement avec le bouton gauche | Panoramique |
| Faire tourner la molette | Zoom au niveau du pointeur (vers soi : zoom arrière ; en s'éloignant : zoom avant) |
| Glisser à deux doigts sur un pavé tactile | Fait tourner la vue ; avec {{key:Shift}}, panoramique. Le pincement zoome. Réglé par **Défilement** dans les [Paramètres de PartCraft](topic:settings) |

Avec **Rotation de la vue : bouton central** dans les [Paramètres de PartCraft](topic:settings), le bouton central fait tourner la vue, {{key:Shift}} avec le bouton central ou le bouton droit déplace la vue, et le bouton gauche ne fait que choisir.
| Clic | Choisit une face (elle se met en surbrillance entière), une arête ou un plan |
| {{key:Shift}}+clic sur une arête ou une face | Ajoute plusieurs arêtes ou faces à la sélection |
| Clic dans un espace vide | Efface le choix |

## Pendant le choix d'arêtes ou de faces pour un congé, un chanfrein ou une coque

| Touche ou souris | Action |
|---|---|
| Clic sur une arête ou une face | L'ajoute, ou la retire si elle s'y trouve déjà |
| {{key:Esc}} ou {{key:Enter}} | Termine le choix (identique à {{ui:Terminé}}) |
| {{key:F}} | Ajuster |
| Touches fléchées, avec la vue ayant le focus | Fait tourner ; avec {{key:Shift}}, panoramique |

## Sur la feuille de dessin

| Touche | Action |
|---|---|
| {{key:F}} | Ajuste la feuille |
| {{key:Plus}} / {{key:Minus}} | Zoom (feuille ayant le focus) |
| {{key:Shift+Left}} et les autres flèches | Panoramique (feuille ayant le focus) |
| {{key:Left}} {{key:Right}} {{key:Up}} {{key:Down}} | Décale le symbole de tolérancement géométrique sélectionné de 1 mm |
| {{key:Delete}} ou {{key:Backspace}} | Supprime le symbole sélectionné |
| {{key:Esc}} | Arrête le placement d'un symbole ; sinon désélectionne ; sinon revient au modèle |

| Souris | Action |
|---|---|
| Clic sur une vue, avec Référence, Cadre, État de surface ou Détail choisi | Le place à cet endroit (s'accroche à la ligne la plus proche) |
| Clic sur un symbole | Le sélectionne |
| Glisser un symbole | Le déplace (la ligne de repère reste sur son point) |
| Faire tourner la molette | Zoom au niveau du pointeur |
| Glisser avec le bouton droit ou central | Panoramique |

## Dans une esquisse

| Touche | Action |
|---|---|
| {{key:L}} | Ligne |
| {{key:R}} | Rectangle |
| {{key:C}} | Cercle |
| {{key:A}} | Arc (centre, début, fin) |
| {{key:P}} | Point |
| {{key:N}} | Ligne d'axe |
| {{key:F}} | Congé d'un coin |
| {{key:D}} | Cote |
| {{key:B}} | Spline (points de passage) |
| {{key:T}} | Ajuster |
| {{key:E}} | Prolonger |
| {{key:O}} | Décaler ({{key:B}} pendant le décalage : les deux côtés) |
| {{key:M}} | Symétrie |
| {{key:S}} | Sélectionner |
| {{key:Q}} | Bascule les courbes sélectionnées en construction, et inversement |
| {{key:Enter}} | Termine une chaîne de lignes ou une spline |
| {{key:Delete}} ou {{key:Backspace}} | Supprime la sélection |
| {{key:Mod+A}} | Sélectionne tout dans l'esquisse |
| {{key:Mod+C}} / {{key:Mod+X}} / {{key:Mod+V}} | Copie, coupe, colle la géométrie (le collage suit le pointeur) |
| {{key:Mod+Shift+V}} | Colle aux mêmes coordonnées |
| {{key:Mod+D}} | Duplique la sélection et la place d'un clic |
| {{key:Esc}} | Recule d'une étape : annule la zone de nombre ou un collage, termine la chaîne de lignes, revient à Sélectionner, efface la sélection, puis ferme l'esquisse |

| Souris | Action |
|---|---|
| Clic | Place des points avec un outil de dessin ; sélectionne avec Sélectionner |
| {{key:Shift}}+clic | Ajoute à la sélection ou en retire ({{key:Ctrl}}+clic sous Windows et Linux, ⌘+clic sur Mac, font de même) |
| Glisser dans un espace vide (Sélectionner) | Fenêtre : sélectionne tout ce qui est entièrement à l'intérieur |
| Glisser un point, une ligne ou le bord d'un cercle (Sélectionner) | Le déplace ; les contraintes sont maintenues |
| Glisser le nombre d'une cote (Sélectionner) | Déplace l'étiquette |
| Double-clic sur une cote | Modifie sa valeur |
| Double-clic ou clic droit pendant le tracé de lignes | Termine la chaîne |
| Glisser avec le bouton droit ou central | Panoramique |
| Molette | Zoom au niveau du pointeur |

### Dans la zone de nombre

| Touche | Action |
|---|---|
| {{key:Enter}} | Applique la valeur |
| {{key:Esc}} | Ferme sans modifier |

Cliquer ailleurs applique aussi la valeur.

## Dans la liste de l'historique

| Touche | Action |
|---|---|
| {{key:Tab}} | Atteint la liste |
| {{key:Up}} / {{key:Down}} | Se déplace entre les lignes |
| {{key:Enter}} ou {{key:Space}} | Sélectionne la ligne |
| {{key:Alt+Up}} / {{key:Alt+Down}} | Monte ou descend la fonction sélectionnée, lorsque l'historique le permet |
| {{key:F2}} | Modifie le nombre principal de la fonction dans sa ligne ; {{key:Enter}} le valide, {{key:Esc}} conserve l'ancien |

| Souris | Action |
|---|---|
| Clic | Sélectionne un plan ou une fonction |
| Double-clic sur une esquisse | L'ouvre |
| Double-clic sur le nombre d'une fonction | Le modifie dans la ligne |

## Dans un assemblage

| Touche | Action |
|---|---|
| {{key:J}} | Commence une liaison : cliquez ensuite sur une face plane de chacune de deux pièces |
| {{key:F}} | Ajuster |
| {{key:Esc}} | Annule la liaison commencée, ou efface la sélection |
| {{key:Delete}} | Retire la pièce ou la liaison sélectionnée |
| {{key:Backspace}} | Retire la pièce ou la liaison sélectionnée |
| {{key:Mod+Z}} / {{key:Mod+Y}} | Annuler et rétablir dans la liste propre de l'assemblage |
| {{key:Mod+D}} | Duplique la pièce sélectionnée (même pièce, à côté des autres) |
| {{key:Mod+C}}, puis {{key:Mod+V}} ou {{key:Mod+Shift+V}} | Copie une pièce, la colle à côté des autres ou au même endroit |

Souris dans la vue : comme dans la vue 3D ci-dessus. Cliquez sur une pièce pour la sélectionner. Double-cliquez sur une pièce de la liste pour la modifier.

## Dans l'espace de travail Script

| Touche | Action |
|---|---|
| {{key:F5}} | Exécute le script (dans l'éditeur, le panneau ou la vue) |
| {{key:Mod+Enter}} | Exécute les lignes sélectionnées, ou la ligne où se trouve le curseur |
| {{key:Tab}} / {{key:Shift+Tab}} | Indente / désindente les lignes sélectionnées. Pour quitter l'éditeur au clavier, appuyez sur {{key:Esc}}, puis sur {{key:Tab}} |
| {{key:Mod+/}} | Met en commentaire les lignes sélectionnées, ou les rétablit |
| {{key:Mod+F}} / {{key:Mod+H}} | Rechercher / rechercher et remplacer dans le script ; {{key:Enter}} ou {{key:F3}} pour la correspondance suivante, {{key:Shift+Enter}} ou {{key:Shift+F3}} pour la précédente, {{key:Esc}} ferme |
| {{key:Mod+Shift+[}} / {{key:Mod+Shift+]}} | Replie / déplie le bloc où se trouve le curseur (une fonction, if, for, while … end) |
| {{key:Mod+Space}} | Liste les complétions du nom saisi (la liste s'ouvre aussi après deux lettres) ; {{key:Up}} / {{key:Down}} choisissent, {{key:Enter}} ou {{key:Tab}} en prend une, {{key:Esc}} ferme |
| {{key:Enter}} dans la ligne sous la console | Exécute cette seule instruction ; {{key:Up}} et {{key:Down}} rappellent les précédentes |
| {{key:F}} | Ajuste la vue à ce que montrent les scripts |

Voir [Écrire et exécuter des scripts](topic:craftscript).

## Raccourcis que le navigateur peut intercepter

- {{key:Mod+Y}} dans Safari peut ouvrir l'historique : utilisez {{key:Mod+Shift+Z}} pour rétablir.
- {{key:Mod+D}} est la touche de favori du navigateur : PartCraft la prend lorsque l'application a le focus, et la laisse lorsque vous saisissez dans une zone.
- {{key:F11}} et {{key:Mod+Plus}} / {{key:Mod+Minus}} sont le plein écran et le zoom de page du navigateur, pas ceux de PartCraft. Utilisez {{key:Ctrl+Shift+F}} pour le plein écran, et la molette pour le modèle.
- Les touches de fonction de nombreux ordinateurs portables et Mac nécessitent la touche Fn : appuyez sur Fn+{{key:F1}} pour l'aide, ou utilisez le bouton {{ui:Aide}}.

Gestes tactiles et pavé tactile : [Pavé tactile, écran tactile et petits écrans](topic:trackpad-and-touch).

## Où se trouve Déplacer

Déplacer se trouve dans le menu {{ui:Plus}} du groupe Fonctions, sous le nom {{ui:Déplacer le corps}}, dans la zone {{ui:Déplacement}} où vous saisissez ΔX, ΔY et ΔZ, et sous forme de flèches {{ui:Glisser pour déplacer}} sur la pièce.

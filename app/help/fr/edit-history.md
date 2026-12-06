---
title: Modifier une pièce par son historique
summary: Modifiez après coup les fonctions et esquisses, désactivez, revenez en arrière, insérez des fonctions plus tôt, réordonnez, renommez et supprimez, et annulez chacune de ces opérations.
keywords: historique, arbre des fonctions, arbre de conception, modifier une fonction, modifier une esquisse, désactiver, réactiver, retour arrière, revenir en arrière, remonter, réordonner, déplacer une fonction, supprimer, renommer, annuler, rétablir, reconstruire, régénérer, parent enfant, grande pièce, nombreuses fonctions, reconstruction lente, 750 fonctions
from: ce9a398a
---

Une pièce PartCraft est son historique : la liste des plans, esquisses et fonctions à gauche. PartCraft reconstruit le solide depuis le haut de cette liste à chaque modification. Modifier un nombre au début de la liste change tout ce qui est construit à partir de lui.

## Modifier une fonction

1. Cliquez sur la fonction dans l'historique (ou sur l'esquisse en retrait sous elle).
2. Modifiez ses réglages dans le panneau de droite. Chaque modification reconstruit immédiatement.

Il n'y a ni OK ni Annuler : chaque modification est appliquée. Si elle ne vous convient pas, appuyez sur {{key:Mod+Z}}.

## Modifier les arêtes ou faces utilisées par un congé, un chanfrein ou une coque

Double-cliquez sur la fonction dans l'historique, ou sélectionnez-la et choisissez {{ui:Choisir les arêtes}} (ou {{ui:Choisir les faces}}). Cliquez sur des arêtes ou des faces pour les ajouter ou les retirer, puis {{ui:Terminé}} ou {{key:Esc}}. Voir [Arrondir, biseauter et évider](topic:fillet-chamfer-shell).

## Modifier une esquisse

1. Double-cliquez sur l'esquisse dans l'historique, ou sélectionnez-la et choisissez {{ui:Modifier l'esquisse}} dans le panneau de droite (ou {{ui:Esquisse}} dans la barre d'outils).
2. La pièce revient à son état au moment où l'esquisse a été créée : les fonctions qui suivent sont masquées pendant la modification.
3. Modifiez la géométrie, les contraintes ou les cotes.
4. Fermez l'esquisse. La pièce entière se reconstruit avec la modification.

Pour ne modifier qu'une dimension, inutile d'ouvrir l'esquisse. Sélectionnez la fonction ou l'esquisse et modifiez le nombre sous **Cotes de l'esquisse** (ou **Cotes pilotantes**) dans le panneau de droite. Voir [Modifier les dimensions sans ouvrir l'esquisse](topic:change-sizes).

## Lorsqu'une fonction échoue

Si une modification rend une fonction impossible, PartCraft construit tout le reste et signale le problème :

- la fonction affiche **⚠ erreur** dans l'historique, et son message apparaît en haut de son panneau de droite (survolez la ligne pour le lire aussi) ;
- les fonctions qui en dépendent affichent **⚠ non construit**, avec « Nécessite Extrude2, qui échoue. » ;
- la pastille de la barre d'état indique « 1 fonction en échec ».

Corrigez la cause (ou annulez), et la pièce se reconstruit. Les messages courants et ce qu'il faut faire figurent dans [Dépannage](topic:troubleshooting).

## Désactiver une fonction

Désactiver éteint une fonction sans la supprimer : pratique pour essayer une pièce sans un trou ou une répétition.

1. Sélectionnez la fonction.
2. Choisissez {{ui:Désactiver}}. Sa ligne affiche **désactivée**. Les fonctions qui en dépendent ne sont pas construites non plus.
3. Choisissez {{ui:Réactiver}} pour la rallumer.

## Revenir en arrière

Revenir en arrière ne construit la pièce que jusqu'à un certain point, pour la voir telle qu'elle était, ou pour ajouter une fonction plus tôt dans l'historique.

1. Sélectionnez une fonction et choisissez {{ui:Revenir ici}}. Cette fonction et toutes celles situées en dessous sont grisées et non construites. Une ligne **Barre de retour arrière · remonter** marque l'emplacement.
2. Toute fonction que vous ajoutez maintenant s'insère **à la barre**, avant les lignes grisées.
3. Cliquez sur **Barre de retour arrière · remonter** pour tout reconstruire.

La position de retour arrière est enregistrée dans le fichier.

## Réordonner les fonctions

1. Sélectionnez la fonction.
2. Choisissez {{ui:Monter}} ou {{ui:Descendre}}, ou, la ligne de l'historique ayant le focus, appuyez sur {{key:Alt+Up}} ou {{key:Alt+Down}}.

Une fonction ne peut jamais passer au-dessus de ce qu'elle utilise. Le bouton est grisé, et le survol (ou la touche) donne la raison, par exemple « Extrude2 utilise Sketch2, donc Sketch2 doit venir en premier. »

Ce qu'utilise une fonction : son esquisse ; la face sur laquelle repose son esquisse ; les fonctions qu'une répétition ou une symétrie copie ; une ligne d'esquisse ou une révolution utilisée comme direction ou comme axe.

## Supprimer une fonction

1. Sélectionnez la fonction et choisissez {{ui:Supprimer}} dans le panneau de droite ou dans la barre d'outils, ou appuyez sur {{key:Delete}}.
2. Si d'autres fonctions l'utilisent, PartCraft demande : « Extrude3, Hole1 utilisent Extrude1 et seront supprimées aussi. » Choisissez {{ui:Tout supprimer}} ou {{ui:Annuler}}.

Supprimer une fonction ne supprime pas son esquisse : l'esquisse réapparaît dans la vue comme esquisse inutilisée, prête pour une autre fonction. Supprimez l'esquisse séparément si vous n'en avez pas besoin.

## Renommer

Sélectionnez la fonction et saisissez un nouveau **Nom** en bas du panneau de droite (60 caractères au maximum). Le nom de la pièce figure dans le panneau de droite lorsque rien n'est sélectionné.

## Dossiers

Un long historique se lit mieux lorsque les étapes qui vont ensemble se trouvent dans un même dossier.

1. Cliquez sur une étape, puis Maj+clic sur une autre pour sélectionner les étapes entre les deux, ou Ctrl+clic (⌘+clic sur Mac) pour ajouter ou retirer des étapes isolées. Une barre au-dessus de la liste indique combien sont sélectionnées.
2. Choisissez {{ui:Grouper}}. Seules des étapes qui se suivent peuvent être groupées ; si la sélection comporte un trou, le bouton est désactivé et la barre indique l'étape intermédiaire. Une étape déjà dans un dossier ne peut pas rejoindre un autre dossier (les dossiers ne s'imbriquent pas).
3. Saisissez un nom et appuyez sur {{key:Enter}}. Pour le renommer plus tard, double-cliquez sur le dossier ou appuyez sur {{key:F2}} sur celui-ci.

La ligne du dossier comporte une flèche qui le replie, le nombre d'étapes qu'il contient, et des boutons pour désactiver ou réactiver toutes les étapes qu'il contient, dissocier (les étapes restent, le dossier disparaît) et supprimer (les étapes disparaissent aussi : PartCraft demande d'abord confirmation). Si une étape contenue présente une erreur ou un avertissement, la ligne du dossier affiche un drapeau, de sorte qu'un dossier replié ne masque jamais une défaillance. Replier et déplier fonctionnent aussi avec {{key:Left}} et {{key:Right}}.

Un dossier ne change que l'affichage de la liste. Il ne modifie jamais l'ordre de construction de la pièce, et le volume et le modèle sont identiques, dossier ouvert, replié ou supprimé. Pour déplacer une étape dans un dossier, faites-la glisser sur le dossier lorsqu'elle est juste à côté ; pour sortir la première ou la dernière étape, faites-la glisser sur son propre dossier. Déplacer, supprimer ou ajouter des étapes près d'un dossier garde celui-ci aux seules étapes qui se suivent encore. Chacune de ces opérations est une étape d'annulation ; le repli ne l'est pas.

Les dossiers sont enregistrés dans le fichier de pièce. Une ancienne version de PartCraft ouvre la pièce et affiche les étapes sans les dossiers. Si les dossiers d'un fichier ne correspondent plus à ses étapes, PartCraft laisse de côté le dossier défaillant et le signale à l'ouverture du fichier.

## Trouver des étapes

La zone au-dessus de la liste recherche des étapes par nom ; elle trouve aussi les noms des cotes de l'esquisse d'une étape. À côté, {{ui:Filtrer}} restreint la liste :

- **Erreurs et avertissements** : étapes en échec ou signalées.
- **Désactivées** : étapes éteintes.
- **Esquisses** : esquisses seulement.
- **Utilise un paramètre** : étapes dont une cote ou une équation nomme un paramètre, ou dont l'esquisse le fait. Choisissez un paramètre dans la liste pour ne voir que les étapes qui l'utilisent.

Les filtres se combinent, et avec le texte saisi : une étape doit satisfaire à tous. Lorsqu'un filtre est actif, la liste affiche « n étapes sur m », et un dossier contenant une correspondance s'affiche ouvert (son état enregistré ne change pas). Appuyez sur {{key:Esc}} pour effacer le texte et les filtres.

## Pièces comportant des centaines de fonctions

Une pièce à centaines de fonctions est testée jusqu'à 750. PartCraft conserve le solide qu'il avait à mi-chemin de l'historique, de sorte qu'une modification tardive ne reconstruit que les fonctions qui la suivent ; une modification située en haut reconstruit tout ce qui en dépend, ce qui prend le plus de temps. Annuler et rétablir ne reconstruisent qu'à partir du point où les deux états diffèrent. Pour travailler plus vite sur une grosse pièce, revenez en arrière jusqu'à l'endroit où vous travaillez (voir Revenir en arrière plus haut) ou désactivez ce dont vous n'avez pas besoin pour l'instant. Plusieurs découpes et bossages qui ne se touchent pas sont appliqués ensemble ; une pièce faite de nombreux trous et bossages séparés se construit donc plus vite que le nombre de fonctions ne le laisse supposer.

Une grosse pièce se reconstruit en arrière-plan : le témoin de construction en bas indique **Reconstruction…** avec son avancement, et la vue, les panneaux et les menus restent utilisables pendant ce temps. La pièce affichée est la dernière construite jusqu'à ce que la nouvelle soit prête. Si vous modifiez à nouveau pendant la reconstruction, PartCraft construit la version la plus récente et abandonne celle en cours. Une petite pièce se reconstruit immédiatement.

## Annuler et rétablir

- {{key:Mod+Z}} ou {{ui:Annuler}} annule la dernière modification : une fonction, un réglage, une modification d'esquisse, un glissement. La barre d'état indique laquelle, par exemple « Annulé : modification de cote. »
- {{key:Mod+Y}}, {{key:Mod+Shift+Z}} ou {{ui:Rétablir}} la rétablit.
- PartCraft conserve les 200 dernières étapes (une pièce si grosse que 200 copies utiliseraient beaucoup de mémoire en conserve moins, jamais moins que les 20 plus récentes). Les modifications de la feuille de dessin (une coupe, un symbole de tolérancement déplacé) figurent dans la même liste. L'ouverture d'un fichier ou la création d'une nouvelle pièce la vide.

:::mac
Sur Mac, utilisez ⇧⌘Z pour rétablir. Dans Safari, ⌘Y peut ouvrir l'historique du navigateur à la place.
:::

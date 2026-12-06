---
title: Scinder, combiner, déplacer, mettre à l'échelle et retirer des corps ; répétitions le long d'un chemin
summary: Avec les solides exacts, créez des corps séparés, coupez un corps en deux avec un plan, une face plane ou une ligne, puis réunissez-les, découpez-les ou intersectez-les après coup, déplacez, tournez, alignez ou copiez-les, mettez-les à l'échelle, retirez-en un de la pièce et exportez chacun séparément.
keywords: scinder, scinder un corps, couper en deux, tranche, moitiés, morceaux, corps, corps multiples, nouveau corps, combiner, booléen, joindre, découper, intersection, soustraire, union, garder les outils, déplacer le corps, copier le corps, tourner le corps, aligner, translation, mise à l'échelle, échelle non uniforme, étirer, retirer le corps, supprimer le corps, voile, paroi fine, cellules, cellules fermées, plans, corps englobant, matière brute, emballage, enveloppe, masquer le corps, exclure les corps masqués, répétition le long d'un chemin, répétition le long d'une courbe, réseau le long d'un chemin, répétition pilotée par une courbe, solides exacts
from: c00f360f
---

:::note
**Les corps nécessitent le module complémentaire Solides exacts.** Activez-le dans le menu du noyau de la barre d'état (ou {{ui:Paramètres}} › {{ui:Général}} › {{ui:Modules complémentaires}}). Le noyau par défaut conserve un seul solide : désactivé, les outils ci-dessous affichent « nécessite Solides exacts », une pièce qui les contient se construit quand même, et ces étapes sont omises. [Ce qui n'est pas encore disponible](topic:not-built-yet) liste ce que Solides exacts ne construit pas.
:::

Une pièce peut contenir plusieurs solides. Chaque solide distinct est un **corps**. La plupart des fonctions ajoutent de la matière à chaque corps qu'elles touchent, ou en retirent ; les outils de cette page agissent sur des corps entiers que vous choisissez. Ils se trouvent dans le menu {{ui:Plus}} du groupe Fonctions : {{ui:Combiner}}, {{ui:Déplacer le corps}}, {{ui:Mettre le corps à l'échelle}}, {{ui:Scinder}}, {{ui:Cellules}}, {{ui:Voile}}, {{ui:Corps englobant}} et {{ui:Retirer le corps}} (également dans le groupe Corps du ruban). {{ui:Répétition le long d'un chemin}} copie le long d'une courbe.

## Créer un corps séparé

Dans le panneau de droite d'une extrusion ou d'une révolution, réglez **Opération** sur **Nouveau corps** (les balayages et lissages l'ont aussi). Le nouveau solide reste séparé, même là où il chevauche les autres. **Intersection** ne garde que la partie commune entre la nouvelle forme et ce qui existe déjà.

Les corps portent le nom de la fonction qui les a créés : « Extrude2 ». Une copie porte le nom de son original et de la fonction qui l'a copiée : « Extrude2, copie 1 de Move1 ». Les noms restent identiques lorsque vous modifiez les dimensions en amont, si bien que les fonctions qui utilisent un corps le retrouvent toujours. Avec deux corps ou plus, le panneau de pièce (cliquez dans un espace vide) les liste avec leurs volumes.

## Renommer ou masquer un corps

Cliquez dans un espace vide de la vue pour afficher le panneau de pièce. Sa liste de corps (affichée lorsque la pièce compte deux corps ou plus) comporte, sur chaque ligne, une zone de nom et un bouton {{ui:Masquer}}.

- **Renommer :** saisissez un nouveau nom dans la zone et appuyez sur {{key:Enter}} ou cliquez ailleurs. Tous les panneaux l'utilisent alors : Combiner, Déplacer le corps, les répétitions. Videz la zone pour revenir au nom de la fonction qui a créé le corps.
- **Masquer :** cliquez sur {{ui:Masquer}} sur sa ligne. Le corps quitte la vue et les clics le traversent, ce qui permet de sélectionner les faces situées derrière. {{ui:Afficher}} le fait réapparaître ; {{ui:Tout afficher}} fait réapparaître tous les corps masqués.

Masquer ne modifie que la vue. Un corps masqué est toujours construit, compté dans le volume et les mesures, et écrit par les exports. Les noms et les corps masqués sont enregistrés dans le fichier de pièce, et chaque modification est une étape de {{ui:Annuler}}.

**Exclure les corps masqués des exports.** Sous la liste des corps se trouve une case à cocher de ce nom. Désactivée (par défaut, et comportement de tous les anciens fichiers), STL, 3MF et STEP écrivent chaque corps, masqué ou non. Activée, ces trois formats omettent les corps masqués, et la barre d'état indique combien. Seuls ces trois exports changent : l'écran, le volume, la liste des corps et les autres exports de la pièce restent inchangés. Le choix est enregistré dans le fichier de pièce (version de fichier 8) et constitue une étape de {{ui:Annuler}}.

## Combiner des corps

1. Maj+clic sur une face du corps **cible**, puis sur une face de chaque corps **outil**.
2. Choisissez {{ui:Plus}}, puis {{ui:Combiner}}.
3. Dans le panneau de droite, choisissez l'**Opération** :

| Opération | Résultat |
|---|---|
| Joindre | La cible et les outils ne forment plus qu'un seul corps |
| Couper | Les outils sont retirés de la cible |
| Intersection | Seule la partie commune à la cible et à tous les outils est conservée |

Le **corps cible** est celui qui garde son nom. Cochez ou décochez les **Corps outils**, ou utilisez {{ui:Choisir dans la vue}} et cliquez sur leurs faces. **Conserver les corps outils** laisse aussi les outils en place (pratique pour un moule et son noyau). Si un corps outil a déjà été consommé par une combinaison précédente, le panneau l'indique au lieu de choisir un autre corps.

## Scinder un corps

{{ui:Scinder}} coupe un corps en deux avec un plan et conserve les deux morceaux comme corps dans l'historique, de sorte que vous pouvez les nommer, les masquer et continuer à travailler sur l'un ou l'autre. Cela nécessite les Solides exacts. Avec le noyau par défaut, la ligne Scinder indique « Scinder nécessite Solides exacts », la fonction est omise et le reste de la pièce se construit.

1. Choisissez {{ui:Plus}}, puis {{ui:Scinder}}. Si vous faites d'abord Maj+clic sur une face, son corps est celui à scinder.
2. **Corps :** un corps, ou **Chaque corps traversé par le plan**. {{ui:Choisir}} prend un clic sur le corps dans la vue.
3. **Plan de coupe :** un plan de base, un plan de référence de la liste, une esquisse contenant une seule ligne droite de la liste, ou {{ui:Choisir}} puis un clic sur une face plane ou un plan dans la vue. Un plan de référence peut être décalé, incliné ou placé à mi-distance entre deux plans ([Plans, axes et points de référence](topic:reference-geometry)).
4. **Garder :** les deux morceaux, seulement le côté vers lequel pointe la normale du plan (sa flèche), ou seulement l'autre côté.

Le morceau 1 se trouve du côté vers lequel pointe la normale, et le morceau 2 de l'autre côté. Ils sont nommés « Extrude1, côté positif de Split1 » et « Extrude1, côté négatif de Split1 ». Chaque morceau conserve son identifiant lorsque vous modifiez une dimension en amont ou ajoutez une fonction, de sorte qu'un congé ou une découpe réalisé sur un morceau reste sur ce morceau. Les deux volumes s'additionnent exactement pour donner le volume du corps scindé, et un corps creux conserve sa cavité des deux côtés. Un corps que le plan ne traverse pas reste inchangé ; un plan qui ne traverse aucun corps est refusé avec un message explicite.

**Une esquisse comme outil de coupe.** Une esquisse qui ne contient qu'une ligne droite coupe le long de cette ligne : le plan passant par elle selon la normale de l'esquisse, le morceau 1 à gauche de la direction de la ligne lorsque vous regardez selon la normale de l'esquisse. Plusieurs lignes, arcs, cercles ou courbes d'une même esquisse ne sont pas encore coupés par Solides exacts : la pièce entière est alors construite avec le noyau par défaut, la ligne Scinder l'indique, et la barre d'état nomme l'étape.

**Exporter un morceau.** Avec deux corps ou plus, chaque ligne de la liste des corps du panneau de pièce possède un menu {{ui:Exporter…}} : choisissez STL, 3MF ou STEP et ce seul corps est écrit, nommé d'après la pièce et le morceau. Avec Solides exacts activés, le STEP contient les surfaces réelles du morceau (la barre d'état indique « en solide exact ») ; si la pièce a été construite avec le noyau par défaut, c'est un solide facetté, et la barre d'état l'indique. Les commandes {{ui:Exporter}} de la pièce entière écrivent chaque corps, masqué ou non, sauf si vous avez coché **Exclure les corps masqués des exports**.

Ce qui n'est pas pris en charge par Scinder : plusieurs lignes ou une courbe d'une esquisse comme outil de coupe, une face courbe ou un autre corps comme outil, des morceaux égaux avec des connecteurs, et la division d'une seule face (et non d'un solide). Masquer un morceau ne change que la vue. Le fichier d'une pièce contenant un Scinder est enregistré en version plus récente (8), afin qu'un PartCraft plus ancien le signale au lieu d'abandonner la fonction.

## Déplacer ou copier un corps

1. Choisissez {{ui:Plus}}, puis {{ui:Déplacer le corps}}. Le corps le plus récent est coché ; cochez ceux à déplacer.
2. Choisissez le type de **Déplacement** :

| Déplacement | Ce que vous réglez |
|---|---|
| Translation | **ΔX**, **ΔY**, **ΔZ** en millimètres |
| Point à point | **De** et **À** : cliquez près de l'extrémité d'une arête, sur un point de fonction ou sur un endroit d'une face |
| Rotation autour d'un axe | **Axe** (X, Y, Z, une fonction d'axe, ou **Choisir** : une arête droite, un cercle ou un cylindre) et **Angle (°)** |
| Aligner une face sur une face ou un plan | **Face à déplacer** (une face plane du corps), **Sur** (une face plane ou un plan) |

Aligner tourne le corps pour que sa face repose sur l'autre face, face à face, puis le fait glisser uniquement selon la normale de cette face. **Même sens** le retourne dans l'autre sens. **Copier** conserve l'original et ajoute la copie déplacée comme nouveau corps.

## Mettre un corps à l'échelle

1. Choisissez {{ui:Plus}}, puis {{ui:Mettre le corps à l'échelle}}, et cochez les corps.
2. Saisissez une **Échelle**, ou décochez **Uniforme** et saisissez **Échelle X**, **Échelle Y** et **Échelle Z** (selon les axes du repère général).
3. **Autour de** est le point qui reste fixe : le centre de la boîte des corps, ou un point que vous choisissez.

Le même facteur sur les trois axes est exact pour toute forme : un cylindre reste un cylindre, une sphère reste une sphère. Des facteurs différents sont exacts pour des corps à faces planes et arêtes droites (une boîte, un prisme, un coin). Un cercle deviendrait une ellipse, que Solides exacts ne construit pas ; un corps courbe mis à l'échelle avec des facteurs différents n'est donc pas approximé : la pièce entière est construite avec le noyau par défaut à la place, la ligne Mettre à l'échelle l'indique, et la barre d'état nomme l'étape. Les facteurs d'échelle doivent être supérieurs à zéro (pour une symétrie, utilisez {{ui:Symétrie}}).

## Corps englobant

{{ui:Corps englobant}} (Plus) crée un **nouveau corps**, une boîte ou un cylindre, autour des corps cochés, ou autour de la pièce entière si aucun n'est coché : une matière brute à découper, ou un emballage. Il est construit selon les axes X, Y et Z propres à la pièce, à partir de la boîte exacte de ces corps (une pièce ronde n'est pas mesurée par ses facettes), et il est reconstruit lorsque la pièce change, de sorte qu'il continue à l'envelopper. Les corps enveloppés restent inchangés.

- **Forme :** Boîte, ou Cylindre avec un **axe** X, Y ou Z. Le rayon d'un cylindre est la moitié de la diagonale de la boîte selon son axe, plus la marge.
- **Marge :** un seul nombre pour chaque côté, ou cochez **Marge différente sur chaque côté** et saisissez -X, +X, -Y, +Y, -Z et +Z. Un cylindre prend ses deux côtés axiaux parmi ceux-ci et son rayon à partir du premier nombre.
- Exemple : une boîte de 100 x 60 x 20 avec une marge de 5 donne une boîte de 110 x 70 x 30 = 231000 mm³ ; un cylindre autour de Z sans marge a le volume de π (50² + 30²) x 20.

Cela nécessite Solides exacts (il crée un second corps) ; le noyau par défaut affiche « nécessite Solides exacts » et omet l'étape. Le volume de la pièce compte chaque corps, y compris le corps englobant ; utilisez {{ui:Masquer}} ou {{ui:Retirer le corps}} pour l'exclure de ce que vous exportez.

## Cellules à partir de plans

{{ui:Cellules}} (Plus) découpe un corps, ou chaque corps, avec deux plans ou plus, et conserve **chaque cellule** que les plans délimitent comme corps propre. C'est l'équivalent d'une Scinder répétée plan après plan en une seule étape : les cellules partagent donc leurs faces de coupe, et leurs volumes s'additionnent pour donner celui du corps.

1. Choisissez {{ui:Plus}}, puis {{ui:Cellules}}. Un clic sur une face choisit d'abord le corps de cette face ; sans clic, tous les corps sont pris. Les plans commencent avec les deux derniers plans de référence.
2. Dans **Plans**, ajoutez-en d'autres depuis la liste (plans de base et plans de référence), ou {{ui:Choisir dans la vue}} puis cliquez sur des faces planes ou des plans (le choix reste actif pour en ajouter) ; {{ui:Retirer}} en supprime un. Jusqu'à dix plans.

Chaque cellule porte le nom « Extrude1, cellule 3 de Cells1 ». Son numéro vaut 1, plus 1 pour le plan 1, plus 2 pour le plan 2, plus 4 pour le plan 3, et ainsi de suite, pour chaque plan dont la normale (flèche) s'éloigne de la cellule. Ainsi, une cellule conserve son numéro lorsqu'une autre cellule est vide ou qu'un plan se déplace, et un numéro de cellule inexistante reste inutilisé. Exemple : une boîte de 100 x 60 x 20 coupée par ses deux plans médians donne quatre cellules de 30000 ; la cellule 1 est celle située du côté de la normale des deux plans. Un plan qui ne traverse pas un corps n'ajoute aucune cellule ; les plans qui ne traversent rien sont refusés avec un message. Cela nécessite Solides exacts ; avec le noyau par défaut, l'étape est omise et indique « nécessite Solides exacts ».

## Voile

{{ui:Voile}} (Plus) crée des parois minces à partir des lignes et arcs ouverts d'une esquisse, plusieurs à la fois : à l'intérieur d'une pièce creuse, des nervures qui vont d'une paroi à l'autre.

1. Tracez les courbes dans une esquisse sur un plan qui traverse la pièce (lignes et arcs, chaque chaîne ouverte ; plusieurs chaînes séparées conviennent). Les parois s'élèvent selon la normale de l'esquisse sur toute la pièce, comme l'épaisseur d'une nervure dans l'autre direction.
2. Sélectionnez l'esquisse et choisissez {{ui:Plus}}, puis {{ui:Voile}}. Réglez l'**Épaisseur**, et le côté de la courbe où elle se trouve : **centrée**, **à gauche**, **à droite**, ou **des deux côtés** (deux fois l'épaisseur). Une chaîne se lit depuis son extrémité inférieure gauche, de sorte que gauche et droite suivent le dessin. Les angles entre lignes sont en coupe d'onglet ; un arc doit se raccorder tangentiellement à ses voisins.
3. **Joindre au corps** ajoute les parois au corps ; désactivé, chaque paroi est un corps propre.

Chaque chaîne est prolongée au-delà de ses deux extrémités par une ligne tangente et découpée par le corps, comme une nervure : les parois sont les morceaux que le corps referme, donc une paroi se prolonge jusqu'à rencontrer les faces qui la limitent ; les morceaux qui sortiraient de la pièce sont supprimés. Une boîte de 100 x 60 x 20 évidée de 2 mm, avec une ligne en travers à x 50 et un voile centré de 4 mm, gagne 4 x 56 x 18 = 4032 mm³. Un cercle, une ellipse, une spline ou une conique dans l'esquisse n'est pas construit : la pièce entière est alors construite avec le noyau par défaut, et la barre d'état nomme l'étape. Une pièce à plusieurs corps n'est pas construite non plus. Sur un bloc plein, il n'y a aucun espace libre, et l'étape le signale. Cela nécessite Solides exacts.

## Retirer un corps

{{ui:Retirer le corps}} est une étape de l'historique qui exclut les corps choisis de tout ce qui suit et des exports, sans supprimer ce qui les a créés. Choisissez {{ui:Plus}}, puis {{ui:Retirer le corps}} (un clic sur une face choisit d'abord le corps de cette face), et cochez les **Corps à retirer**. Les fonctions placées avant l'étape construisent toujours le corps, de sorte que vous pouvez le voir en faisant reculer l'historique ou en désactivant l'étape ; supprimer ou désactiver l'étape le fait réapparaître. Retirer le corps est enregistré en version de fichier 8.

## Copier le long d'un chemin

Avec Solides exacts, le chemin est composé de lignes, arcs et cercles d'esquisse et d'arêtes droites ou circulaires de la pièce, enchaînés bout à bout (ou fermés). Un chemin comportant une spline, une ellipse ou une conique n'est pas construit : la pièce entière est alors construite avec le noyau par défaut, la ligne Répétition le long d'un chemin l'indique, et la barre d'état nomme l'étape. Les copies de corps sont de nouveaux corps ; les copies de fonctions sont jointes ou découpées comme l'original. Une répétition le long d'un chemin de fonctions d'une pièce à plusieurs corps découpe chaque corps et joint une forme ajoutée aux corps qu'elle touche.

1. Sélectionnez la fonction à copier dans l'historique, ou ne sélectionnez rien pour copier le corps le plus récent.
2. Choisissez {{ui:Plus}}, puis {{ui:Répétition le long d'un chemin}}. La dernière esquisse non utilisée est prise comme chemin.
3. Dans le panneau de droite, réglez :

| Réglage | Effet |
|---|---|
| **Copier** | Corps (chaque copie est un nouveau corps) ou Fonctions (jointes ou découpées comme l'original) |
| **Chemin** | Cochez des esquisses, ou **Choisir les arêtes du modèle** ; les morceaux doivent se rejoindre bout à bout |
| **Nombre** | Total, y compris l'original |
| **Espacement** | Égal (réparti jusqu'à l'extrémité d'un chemin ouvert, ou sur tout le tour d'un chemin fermé) ou une distance fixe |
| **Orientation** | Suivre le chemin (chaque copie tourne avec lui) ou Fixe (les copies restent parallèles) |
| **Sens inverse** | Parcourir le chemin dans l'autre sens |

Les copies commencent à l'endroit où le chemin passe au plus près de l'original et sont espacées selon la longueur le long de la courbe.

Les répétitions linéaires et circulaires copient aussi les corps, avec Solides exacts : cochez **Copier les corps** dans leur panneau et choisissez les corps ; chaque copie est un nouveau corps, nommé d'après sa source et la répétition (« Extrude1, copie 2 de LPattern1 »), même lorsque les copies se chevauchent.

## Limites

- Les corps nécessitent Solides exacts ; le noyau par défaut conserve un seul solide et l'indique.
- Solides exacts construit un Nouveau corps pour extrusion, révolution, balayage et lissage, ainsi que Combiner, Déplacer le corps, Mettre le corps à l'échelle, Scinder, Cellules, Voile, Corps englobant et Retirer le corps. Il ne construit pas une répétition le long d'un chemin de spline, d'ellipse ou de conique, un scindage par plusieurs lignes ou une courbe, une mise à l'échelle par facteurs différents d'un corps courbe, ni une découpe ou une intersection par un balayage ou un lissage lorsque la pièce compte plusieurs corps. Chacun de ces cas fait repasser toute la pièce sur le noyau par défaut, ce qui est indiqué sur l'étape et dans la barre d'état.
- Une pièce à plusieurs corps ne peut pas encore être symétrisée dans son ensemble, et une {{ui:Nervure}} nécessite une pièce à un seul corps ; symétrisez plutôt les fonctions.
- Une extrusion qui ajoute une forme restant à l'écart du corps (ou des corps) démarre un corps propre ; une forme qui touche un corps s'y joint, et une forme qui en touche deux les réunit en un seul. Choisissez **Nouveau corps** pour garder une forme séparée, même lorsqu'elle touche.
- Combiner ne fonctionne que sur des solides. Les corps de surface se joignent avec {{ui:Couture}}.

Voir aussi [Plans, axes et points de référence](topic:reference-geometry) pour les points et plans « entre des objets », et [Fonctions de répétition et de symétrie](topic:patterns-mirror).

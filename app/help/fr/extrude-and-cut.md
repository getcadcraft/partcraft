---
title: Extruder un bossage et le traverser par une découpe
summary: Transformez une esquisse en solide avec Extrusion, réglez des profondeurs aveugle, plan médian, jusqu'à ou dans deux directions, une conicité, ou un seul contour de l'esquisse, puis esquissez sur une face et utilisez Couper pour une poche ou une fente traversante.
keywords: décalage de départ, départ depuis une face, départ à une distance, plusieurs fonctions à partir d'une même esquisse, extrusion, bossage, bossage extrudé, découpe, découpe extrudée, poche, traversant, aveugle, plan médian, inverser, profondeur, découpe-extrusion, bossage-extrusion, plaque, jusqu'à la face, jusqu'à la suivante, jusqu'au sommet, décalage depuis la surface, direction 2, deux directions, dépouille pendant l'extrusion, conicité, contour, zone, contours sélectionnés
from: cae1a47f
---

{{ui:Extrusion}} pousse le profil fermé d'une esquisse hors de son plan pour créer de la matière. {{ui:Couper}} fait la même chose mais retire de la matière. Les deux sont la même fonction sous-jacente : vous pouvez basculer de l'une à l'autre plus tard.

## Extruder un bossage

1. Dessinez un profil fermé et fermez l'esquisse (voir [Dessiner votre première esquisse](topic:sketch-basics)). Elle reste sélectionnée.
2. Choisissez {{ui:Extrusion}}.

Un solide de 10 mm apparaît, « Extrude1 » rejoint l'historique avec son esquisse en retrait dessous, et la barre d'état indique « Extrude1 ajouté. Modifiez ses nombres à droite. »

**Esquisse utilisée :** l'esquisse que vous venez de fermer, ou celle sélectionnée dans l'historique. Sans sélection, PartCraft prend l'esquisse la plus récente qu'aucune fonction n'utilise encore. S'il n'y en a aucune : « Créez d'abord une esquisse : choisissez un plan, Esquisse, tracez un profil fermé, puis Quitter. »

### Régler la profondeur et la direction

Dans le panneau de droite :

| Réglage | Choix | Par défaut |
|---|---|---|
| **Opération** | Bossage (ajoute de la matière), Couper (retire de la matière), Intersection (garde la partie commune), Nouveau corps (pas encore disponible dans cette version : il exige un noyau exact) | Bossage |
| **Fin** | Aveugle (une profondeur), Plan médian (dans les deux sens), Traversant, Jusqu'à la face ou au plan, Jusqu'à la face suivante, Jusqu'au sommet, Décalage depuis la face | Aveugle |
| **Profondeur (mm)** | Toute valeur supérieure à zéro (affichée pour Aveugle et Plan médian) | 10 |
| **Inverser la direction** | Croît de l'autre côté du plan de l'esquisse (non affiché pour Plan médian) | Désactivé |
| **Départ** | Depuis le plan de l'esquisse, Décalage depuis le plan de l'esquisse, ou Depuis une face ou un plan (voir ci-dessous) | Depuis le plan de l'esquisse |

Saisissez un nombre et appuyez sur {{key:Enter}} ou {{key:Tab}} : la pièce se reconstruit immédiatement. **Plan médian** place la moitié de la profondeur de chaque côté de l'esquisse.

### Où elle commence

**Départ** indique où commence la fonction. La valeur par défaut, **Depuis le plan de l'esquisse**, démarre sur l'esquisse. Les deux autres permettent de construire plusieurs fonctions à partir d'une seule esquisse sans dessiner de plans de décalage supplémentaires :

- **Décalage depuis le plan de l'esquisse** : saisissez le **Décalage de départ (mm)**. Un nombre positif déplace le départ dans le sens où la fonction progresse (un bossage s'éloigne du plan de l'esquisse, une découpe pénètre dans le corps) ; un nombre négatif le déplace en arrière. **Inverser la direction** retourne à la fois la fonction et le sens d'un décalage positif.
- **Depuis une face ou un plan** : choisissez une face plane (Choisir, puis cliquez dessus) ou un plan de référence. Il doit être parallèle à l'esquisse. Sinon : « La face ou le plan de départ n'est pas parallèle à l'esquisse. » Le départ suit la face lorsque le modèle change.

Le profil est celui de l'esquisse, simplement déplacé au départ. Tout le reste est mesuré depuis le départ : une profondeur **Aveugle**, **Plan médian** (centré sur le départ), une **Seconde direction**, **Traversant**, et les fins « jusqu'à » ci-dessous. Une fin située derrière le départ échoue avec le même message « derrière » qu'auparavant, par exemple une face que le décalage a déjà dépassée. Avec **Jusqu'à la face suivante**, les faces que le départ a déjà dépassées ne sont pas comptées. Une révolution a les mêmes choix **Depuis le plan de l'esquisse** et **Décalage** (un décalage positif suit la normale de l'esquisse) ; elle n'a pas de départ sur une face. Les deux noyaux la construisent, avec ou sans Solides exacts.

### Jusqu'à une face, la suivante ou un sommet

Ces fins fonctionnent dans toutes les versions, avec ou sans le module complémentaire Solides exacts :

- **Jusqu'à la face ou au plan** : **Jusqu'à** prend une face plane (Choisir, puis cliquez dessus) ou un plan de référence. Une face parallèle à l'esquisse donne une profondeur exacte ; une face inclinée coupe la fin selon la pente. Si la face est derrière l'esquisse : « … Essayez Inverser la direction. »
- **Jusqu'à la face suivante** : s'arrête à la première face plane du corps que l'extrusion rencontre, devant l'esquisse (la face sur laquelle repose l'esquisse ne compte pas). Si cette face est courbe, le message le dit : utilisez une profondeur, ou Jusqu'à la face sur une face plane.
- **Jusqu'au sommet** : s'arrête au niveau d'un sommet (cliquez près de l'extrémité d'une arête) ou d'un point de fonction.
- **Décalage depuis la face** : comme Jusqu'à la face, en s'arrêtant à **Décalage (mm)** avant elle (mesuré perpendiculairement à la face).

Ces fins fonctionnent pour **Ajouter** et **Couper**, et avec **Inverser la direction**. Elles n'ont qu'une direction : une seconde direction ne va donc pas avec elles (la fonction le signale), et une conicité n'est pas construite avec elles. Jusqu'à une face courbe n'est pas encore disponible : voir [Ce qui n'est pas encore disponible](topic:not-built-yet).

### Deux directions, conicité, un seul contour

- **Seconde direction** (Aveugle) : extrude aussi une **Seconde profondeur (mm)** de l'autre côté de l'esquisse.
- **Conicité (°)** : les flancs s'inclinent au fil de la progression (négatif : vers l'extérieur), comme une dépouille ; une seule direction. Non disponible dans cette version (il exige un noyau exact) : laissez-la à 0.
- **Zones** : **Choisir les zones**, puis cliquez à l'intérieur des boucles à extruder ; seules ces zones sont utilisées (un cercle à l'intérieur d'un carré : cliquez dans le cercle pour un cylindre, entre les deux pour une plaque percée). **Tout** revient à toutes les boucles.

Sous ces réglages, **Cotes de l'esquisse** liste les cotes pilotantes de l'esquisse, pour modifier les dimensions du profil sans ouvrir l'esquisse.

:::note
**Traversant ne sert qu'aux découpes.** Un bossage réglé sur Traversant échoue avec « Traversant ne sert qu'aux découpes. Utilisez une profondeur pour un bossage. » Passer une fonction de Couper à Bossage remplace automatiquement Traversant par Aveugle.
:::

## Découper une poche

1. Cliquez sur la face plane dans laquelle vous voulez couper. Elle se met en surbrillance, et le panneau de droite affiche **Face**.
2. Choisissez {{ui:Esquisse sur cette face}} (ou {{ui:Esquisse}} dans la barre d'outils).
3. Dessinez le contour de la poche, par exemple un rectangle, et cotez-le.
4. Choisissez {{ui:Quitter}}.
5. Choisissez {{ui:Couper}}. Elle commence en **Traversant** : elle retire de la matière à travers toute la pièce.
6. Pour une poche, réglez **Fin** sur **Aveugle (une profondeur)** et saisissez la **Profondeur (mm)**.

Une découpe pénètre dans la matière, à l'opposé de la face sur laquelle vous avez esquissé. Si la barre d'état indique « Il n'y a rien à couper de ce côté de l'esquisse. Essayez l'autre direction. », cochez **Inverser la direction**.

Une esquisse posée sur le fond de la poche suit ce fond : modifiez la profondeur de la poche et l'esquisse la suit.

## Tirer ou pousser une face entière

Pour faire ressortir une face ou l'enfoncer, inutile de dessiner son contour. Cliquez sur la face plane, puis dans le panneau de droite :

- {{ui:Extruder depuis la face}} fait sortir la face : PartCraft ajoute une esquisse sur la face qui en reprend le contour (les trous de la face restent des trous) et une extrusion de 10 mm.
- {{ui:Creuser la face}} enfonce la face : la même esquisse et une découpe à mi-profondeur dans la pièce.

Les deux sont une seule étape : {{key:Mod+Z}} retire à la fois l'esquisse et la fonction. La nouvelle fonction est sélectionnée : saisissez un nombre tout de suite et appuyez sur {{key:Enter}} pour sa profondeur. Le contour est copié sous forme de lignes et d'arcs figés : il ne suit pas les modifications ultérieures de la face. Si une partie du contour ne peut pas être copiée (une courbe libre), l'esquisse s'ouvre avec ce qui a pu être copié ; terminez-la, puis choisissez {{ui:Quitter}} et {{ui:Extrusion}} ou {{ui:Couper}}.

## Profils avec îlots

Une esquisse peut contenir plusieurs boucles fermées. Les boucles côte à côte deviennent des bossages (ou des découpes) séparés ; une boucle à l'intérieur d'une autre devient un trou traversant le bossage. Par exemple, un rectangle contenant deux cercles s'extrude en une plaque percée de deux trous.

Pour n'utiliser que certaines boucles, choisissez-les avec **Zones** (ci-dessus) ; une autre fonction peut utiliser les autres boucles de la même esquisse.

## La modifier plus tard

- Cliquez sur « Extrude1 » dans l'historique pour retrouver ses réglages.
- Double-cliquez sur son esquisse (en retrait dessous) pour l'ouvrir ; fermez-la pour reconstruire.
- Voir [Modifier une pièce par son historique](topic:edit-history) pour désactiver, revenir en arrière, réordonner et supprimer.

## Messages courants

| Message | Que faire |
|---|---|
| « L'esquisse n'a pas de profil fermé à extruder. » | L'esquisse n'a pas de boucle fermée de lignes pleines. Comblez les écarts, ou désactivez la construction des lignes avec {{key:Q}} |
| « Le profil est ouvert : une extrémité en (x, y) n'est reliée à rien. » | Ouvrez l'esquisse et reliez cette extrémité à la ligne suivante |
| « Il n'y a encore rien à couper. » | Une découpe a besoin d'un solide à couper. Créez d'abord un bossage |
| « Il ne reste rien de la pièce après cela. » | La découpe a tout retiré. Vérifiez sa taille et sa direction |

Plus d'informations dans [Dépannage](topic:troubleshooting).

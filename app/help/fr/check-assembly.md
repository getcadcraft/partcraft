---
title: Vérifier un assemblage pour les conflits et le mouvement
summary: Repérez les pièces qui se chevauchent avec Collision, faites glisser les valeurs de chaque liaison pour observer le mouvement, et balayez une liaison sur toute sa plage pour trouver où les pièces entrent en collision.
keywords: interférence, détection d'interférence, collision, conflit, chevauchement, ajustement de filetage, défaut de profondeur de filetage, faces en contact, masquer, filtrer, mouvement, étude de mouvement, balayage, plage de mouvement, vérifier, assemblage lent, performance, grand assemblage, triangles, durée de construction, diagnostiquer
from: 9c39b098
---

Deux vérifications s'exécutent sur les pièces telles qu'elles sont placées : **Collision** recherche une matière qui se chevauche à l'instant présent, et la vérification du mouvement fait parcourir à une liaison toute sa plage et recherche les chevauchements en cours de route.

## Vérifier les interférences

1. Ouvrez ou construisez un assemblage (voir [Construire un assemblage](topic:build-assembly)).
2. Choisissez {{ui:Collision}}.

La barre d'état affiche le résultat :

- « Aucune interférence entre 3 pièces (… ms). » Rien ne se chevauche.
- « Interférence : Flange1 et Flange2 : chevauchement, 2.5 mm³. » Pour chaque paire : le type de résultat et le volume qu'elles partagent.

La zone **Assemblage**, à gauche, affiche **Interférence** : « Aucune », « 2 résultats » (ceux affichés) ou « Non vérifié ». Sans sélection, le panneau de droite liste chaque résultat sous **Interférence**.

Le résultat est effacé chaque fois que l'assemblage change. Relancez {{ui:Collision}} après avoir déplacé une liaison. Chaque paire de pièces est comparée à toutes les autres, donc les grands assemblages prennent plus de temps.

### Types de résultats

| Type | Signifie |
|---|---|
| **Chevauchement** | Les pièces partagent un volume : une véritable collision. |
| **Défaut de profondeur de filetage** | Le volume partagé est à l'intérieur du filetage d'une pièce mais au-delà de celui de l'autre : une vis filetée plus profondément que son trou, ou une tige lisse dans un taraudage. |
| **Ajustement de filetage (filetages cosmétiques)** | Le volume partagé est à l'intérieur des filetages des deux pièces : une vis dans un trou taraudé. Les filetages cosmétiques sont dessinés à leur taille maximale, donc ils se chevauchent toujours un peu. |
| **Faces en contact** | Aucun volume partagé, mais des faces en contact (à 0.001 mm près). |

Les filetages modélisés (voir [Filetages sur arbres et alésages, dessinés ou modélisés](topic:threads)) sont une géométrie réelle : ce qu'ils partagent est un **Chevauchement**.

### Masquer ce qui n'a pas besoin d'être vu

Sous **Interférence**, **Afficher** comporte une case pour chaque type : décochez **Ajustement de filetage** et **Faces en contact** pour ne voir que les collisions qui comptent. **Masquer cette paire**, à côté d'un résultat, masque cette paire de pièces quel que soit son type. Les résultats masqués sont comptés (« 2 résultats masqués par ces filtres »), et **Réafficher les paires masquées** les fait réapparaître. La barre d'état compte aussi les résultats masqués.

Les filtres sont enregistrés avec l'assemblage, et chaque modification correspond à une étape {{key:Mod+Z}}. **Balayer une liaison pour les collisions** (ci-dessous) les utilise aussi. Un assemblage avec filtres est enregistré en version 4, que les anciennes versions de PartCraft refusent d'ouvrir plutôt que de perdre les filtres.

## Observer le mouvement

1. Sélectionnez une liaison qui bouge (toute sauf rigide) dans la liste de gauche.
2. Faites glisser le curseur sous l'une de ses valeurs, comme **Angle (°)** ou **Décalage (mm)**. La pièce se déplace pendant le glissement.
3. Relâchez. La nouvelle position est conservée et peut être annulée avec {{key:Mod+Z}}.

Vous pouvez aussi saisir un angle ou un décalage dans la zone et appuyer sur {{key:Enter}}.

Une liaison située sur une boucle fermée (un mécanisme articulé) déplace toute la boucle : la valeur que vous faites glisser est conservée et les autres liaisons de la boucle suivent (voir [Boucles fermées : mécanismes articulés](topic:build-assembly#closed-loops-linkages)).

## Balayer une liaison pour les collisions

1. Sélectionnez une liaison qui bouge.
2. Pour une liaison à plusieurs valeurs (cylindrique, plane, sphérique, broche dans rainure), choisissez laquelle balayer dans **Vérifier les mouvements**.
3. Choisissez {{ui:Vérifier les conflits sur toute la course du mouvement}}.

PartCraft fait parcourir à cette valeur 25 positions en 24 pas égaux, les autres restant inchangées : un angle de −180° à 180° (une inclinaison de −90° à 90°), une longueur de moins à plus la taille de la plus grosse pièce. Il affiche :

- « Aucune collision pour Angle (°) de -180 à 180 (25 positions vérifiées). »
- « 6 positions sur 25 présentent une collision, la première à Angle (°) 45 (12.4 mm³). » La première position en collision et le chevauchement à cet endroit.

Une valeur pilotée par un couplage ne peut pas être balayée : balayez la valeur qui la pilote. Le bouton est grisé pour les liaisons rigides, qui ne bougent pas. Le balayage ne vérifie que les positions, pas le trajet entre elles : une pièce fine pourrait en traverser une autre entre deux pas.

:::note
Ce balayage ne s'arrête pas au contact (une étude de mouvement le peut, voir ci-dessous), et la gravité n'est pas modélisée. Sans limites, le balayage couvre toute la plage ; donnez à la valeur des **Limites** (voir [Liste des pièces, vues éclatées et déplacement des pièces](topic:assembly-bom-explode)) et le balayage ne couvre que celles-ci, donc une charnière qui s'ouvre de 90° est vérifiée sur 90°.
:::

## Une étude de mouvement

**Assemblage › Mouvement** fait varier la valeur d'une liaison d'un début à une fin, sur une durée que vous donnez (vitesse constante, adoucie, sinusoïdale, ou aller-retour). Il place l'assemblage à chaque pas avec ses liaisons et ses boucles fermées, et indique les pièces qui entrent en collision et leur proximité. **Ajouter un point** suit le milieu d'une pièce ou un point que vous cliquez dessus ; la fiche trace sa position, sa vitesse et son accélération, la valeur de la liaison et le jeu en fonction du temps. {{ui:Enregistrer en CSV}} et **Enregistrer la courbe** les exportent. La vitesse et l'accélération sont calculées à partir des positions enregistrées : un pic brusque entre deux pas apparaît donc faible ; utilisez davantage de pas.

Après **Exécuter**, la barre **Parcourir l'exécution** déplace l'assemblage à n'importe quel pas (le temps, la valeur et la présence de collisions à ce pas s'affichent à côté) ; la liaison conserve sa propre valeur, et {{ui:Retour au modèle}} remet l'assemblage en place. Les réglages de l'étude sont enregistrés dans le fichier d'assemblage ; ses résultats sont recalculés par **Exécuter**.

### Arrêter au contact des pièces

Cochez **Arrêter au contact des pièces** et choisissez **Exécuter**. L'étude examine les pièces à chaque pas. Lorsque deux pièces qui étaient séparées se touchent, ou que deux pièces qui ne faisaient que se reposer l'une sur l'autre se percutent, elle affine ce pas et **s'arrête là** : la fiche indique à quelle valeur et à quel instant, ainsi que les deux pièces concernées, et la vue reste sur cette position.

- Les pièces déjà en contact au départ (faces réunies au niveau de leurs liaisons) n'arrêtent pas l'étude.
- **Chevauchement toléré (mm³)** est la quantité dont deux pièces déjà en contact peuvent s'enfoncer l'une dans l'autre avant que cela compte (0.01 par défaut).
- **Ne pas arrêter pour cette paire, et relancer** ignore cette paire. Les paires masquées par les filtres de collision et les ajustements de filetage n'arrêtent jamais l'étude. Le commutateur et les paires ignorées sont enregistrés avec l'étude.
- Le contact n'est recherché **qu'aux pas** : une pièce fine qui passe entièrement entre deux pas est manquée ; utilisez davantage de pas pour les pièces fines.
- L'étude arrête le mouvement ; elle ne pousse, ne fait rebondir ni ne fait glisser les pièces, et ne calcule aucun effort.
- La vérification utilise les pièces facettées du noyau maillage. Deux faces rondes de même taille qui tournent l'une dans l'autre peuvent se chevaucher par de fines lamelles : tolérez davantage de chevauchement ou ignorez cette paire.

## Une étude de contact

**Assemblage › Contact** montre comment un assemblage transmet ses charges là où des pièces s'appuient les unes sur les autres. Chaque pièce apporte ses propres appuis, charges et matériau depuis sa propre étude **Simulation** (une face fixe sur une pièce, un effort sur une autre) ; ici, vous choisissez les paires. **Ajouter une paire**, puis **Choisir les faces du côté A** et cliquez sur des faces d'une pièce, **Choisir les faces du côté B** et cliquez sur des faces d'une autre pièce (un clic sur une face déjà choisie la retire ; {{key:Esc}} ou {{ui:Terminé}} termine la sélection). Une paire est **Sans frottement** (les pièces s'appuient mais glissent) ou **Collée** (elles restent ensemble) ; le facteur de rigidité règle la résistance à l'enfoncement (20 est une bonne base, 1000 pour un empilement d'acier rigide).

**Résoudre** exécute la charge par étapes et affiche l'effort de contact, l'enfoncement maximal, le plus grand déplacement et la contrainte la plus élevée. Une pièce sans paire est exclue, et la fiche l'indique. Un contact sans frottement ne retient pas une pièce latéralement : donnez à chaque pièce un appui dans sa propre étude Simulation, ou collez-la, sinon les pas peuvent ne pas converger. Les paires et les réglages sont enregistrés dans le fichier d'assemblage.

**Exporter le deck CalculiX** écrit le même modèle sous forme de fichier d'entrée CalculiX (.inp). CalculiX est un programme distinct que vous installez et exécutez vous-même ; **Lire les résultats CalculiX (.frd)** relit ensuite les déplacements sur le maillage de cet assemblage et refuse un fichier conçu pour un autre maillage. Le solveur ici sait gérer la plasticité mais pas la dynamique explicite, et rien ici n'est une analyse certifiée : faites vérifier par un ingénieur tout ce qui compte.

Les notes épinglées à une pièce (Notes sur la pièce) restent avec la pièce ; les notes des pièces placées dans un assemblage ne sont pas encore affichées dans l'assemblage.

## Qu'est-ce qui ralentit ?

Lorsqu'un assemblage devient lent à ouvrir ou à faire tourner, choisissez {{ui:Qu'est-ce qui ralentit ?}} dans le groupe Assemblage. Une fiche s'ouvre au-dessus de la vue, avec une ligne par pièce, la plus lourde en premier. Rien dans l'assemblage ne change : aucune étape d'annulation n'est ajoutée, et le fichier n'est pas marqué comme modifié.

La ligne du haut indique que les chiffres ont été mesurés sur cet ordinateur pendant cette session : les durées varient d'une exécution à l'autre, donc comparez-les seulement avec d'autres exécutions sur le même ordinateur. En dessous viennent les totaux : pièces, copies, triangles au total, temps de construction des pièces et temps mis pour placer les liaisons.

| Colonne | Signification |
|---|---|
| Pièce | Le nom de la pièce. Cliquez dessus pour sélectionner une copie de la pièce dans la vue et dans l'arbre. |
| Fonctions | Le nombre de fonctions de l'historique de la pièce. |
| Durée de construction (ms) | Le temps mis par la pièce lors de sa dernière construction. Avec le noyau Solides exacts, ce temps inclut l'attente de son processus de calcul, car il est mesuré autour de la demande. |
| Triangles par copie | Les triangles d'une copie. Un tiret signifie que le nombre n'a pas pu être lu : il n'est jamais affiché comme 0. |
| Copies | Le nombre de copies de la pièce dans l'assemblage. Les pièces d'un sous-assemblage sont des lignes distinctes, et ses membres comptent comme copies. |
| Triangles au total | Triangles par copie multiplié par le nombre de copies. |
| Quote-part | La plus grande des deux valeurs : la part de la pièce dans le temps de construction, ou sa part dans les triangles. |

Les trois lignes de plus grande quote-part portent une marque d'avertissement, avec le mot « la plus lourde » dans son info-bulle et pour les lecteurs d'écran. Avec moins de pièces, moins de lignes sont marquées. Au-delà de 300 pièces, la fiche liste les 300 premières lignes et indique combien sont omises ; {{ui:Enregistrer en CSV}} les contient toutes.

### À essayer

Sous le tableau, une phrase pour chaque règle qui s'applique, en nommant la pièce. Si aucune ne s'applique, il est écrit « Rien ne ressort. »

- **Beaucoup de triangles dans beaucoup de copies :** une pièce représente plus de 30 % de tous les triangles et compte plus de 10 copies.
- **Construction lente :** une pièce prend plus de 40 % du temps de construction et plus de 200 ms.
- **Détail dans les copies :** une pièce comptant plus de 10 copies a des congés, des chanfreins, des filetages ou des répétitions (linéaires, circulaires ou le long d'un chemin) dans son historique.
- **Copies détachées :** plus de 20 copies d'une même pièce, aucune d'elles retenue par un motif de composants.
- **Liaisons à problème :** certaines liaisons présentent des problèmes (celles marquées libres ne comptent pas).
- **Affichage allégé désactivé :** l'assemblage compte plus de 200 000 triangles au total. {{ui:Vues}} › {{ui:Affichage allégé}} dessine des boîtes pendant la rotation de la vue : voir [Grands assemblages](topic:build-assembly).

### Les boutons

- {{ui:Mesurer à nouveau}} vide les pièces construites et reconstruit chacune une fois, pour obtenir des durées fraîches. La barre d'état indique la reconstruction ; les nouvelles durées s'affichent à la fin.
- {{ui:Copier}} copie le tableau en texte ; {{ui:Enregistrer en CSV}} enregistre les mêmes lignes dans un fichier CSV avec une ligne d'en-tête et une ligne de totaux.
- {{ui:Fermer}} ferme la fiche.

### Pas encore disponible

Le rapport indique quoi essayer ; il ne modifie rien à votre place. Il n'affiche pas la durée de chaque fonction dans une pièce, ni les chiffres de mémoire, ni une comparaison entre deux exécutions ; et un sous-assemblage n'est pas ouvert d'un niveau : ses pièces sont listées comme les autres.

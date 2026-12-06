---
title: Fonctions et leurs options
summary: Chaque fonction de la barre d'outils avec ses réglages, ses valeurs par défaut et ses limites, de l'extrusion au congé, à la coque et aux solides STEP importés, les actions communes à toutes les fonctions, et les réglages de la pièce.
keywords: fonctions, non disponible, extrusion, découpe, révolution, découpe par révolution, trou, lamage, répétition linéaire, répétition circulaire, symétrie, congé, chanfrein, coque, import, options, valeurs par défaut, réglages, résolution, courbes, facettes, désactiver, retour arrière
from: d1b4be3d
---

Les fonctions sont listées dans l'historique dans l'ordre où elles ont été créées, et reconstruites de haut en bas. Chacune porte le nom de son type suivi d'un numéro : Sketch1, Extrude1, Revolve1, Hole1, LPattern1, CirPattern1, Mirror1, Fillet1, Chamfer1, Shell1, Imported1.

PartCraft construit chaque fonction avec le noyau maillage. Congé et Chanfrein fonctionnent sur des arêtes droites entre deux faces planes, et Coque ouvre des faces planes. Les solides importés nécessitent un noyau exact, que cette version ne possède pas : ils ne sont pas encore construits, et leur section ci-dessous les décrit tels qu'une pièce faite dans une version antérieure les conserve. Voir [Le noyau maillage](topic:solid-kernels) et [Ce qui n'est pas encore disponible](topic:not-built-yet).

## Esquisse

| Réglage | Remarques |
|---|---|
| Plan | Plan de face, de dessus ou de droite, ou une face plane. Affiché, non modifiable : pour déplacer une esquisse, créez-en une nouvelle |
| État | Entièrement contrainte, Sous-contrainte (avec les degrés de liberté), Sur-contrainte, ou Vide |
| Géométrie, Contraintes | Nombre de courbes, de points et de contraintes |
| Cotes pilotantes | Chaque cote de l'esquisse, modifiable |

Boutons : {{ui:Modifier l'esquisse}}, {{ui:Exporter en DXF}}.

## Extrusion et Couper

{{ui:Extrusion}} et {{ui:Couper}} créent la même fonction, avec des réglages de départ différents.

| Réglage | Choix | Extrusion commence à | Couper commence à |
|---|---|---|---|
| Opération | Bossage (ajoute de la matière), Couper (retire de la matière), Intersection (garde la partie commune), Nouveau corps (exige le module complémentaire Solides exacts) | Bossage | Couper |
| Fin | Aveugle (une profondeur), Plan médian (dans les deux sens), Traversant | Aveugle | Traversant |
| Profondeur (mm) | Supérieure à 0, jusqu'à 1,000,000 | 10 | 10 |
| Inverser la direction | Désactivé / activé | Désactivé | Désactivé |
| Départ | Depuis le plan de l'esquisse ; Décalage depuis le plan de l'esquisse (Décalage de départ en mm, positif dans le sens de la fonction) ; Depuis une face ou un plan (plan, parallèle à l'esquisse). La profondeur et toutes les fins sont mesurées depuis ce point | Depuis le plan de l'esquisse | Depuis le plan de l'esquisse |

- Profil : chaque boucle fermée de lignes pleines, de cercles et d'arcs de l'esquisse. Les boucles à l'intérieur d'autres boucles sont des trous.
- Traversant ne fonctionne que pour les découpes. Elle traverse toute la pièce du côté choisi.
- Une découpe pénètre dans la matière, à l'opposé de la face extérieure du plan de l'esquisse ; Inverser la retourne.

## Révolution et découpe par révolution

| Réglage | Choix | Par défaut |
|---|---|---|
| Opération | Bossage, Couper | Bossage ({{ui:Révolution}}), Couper ({{ui:Plus}} › {{ui:Découpe par révolution}}) |
| Angle (°) | Supérieur à 0, jusqu'à 360 | 360 |
| Axe | Première ligne d'axe, toute ligne ou ligne d'axe de l'esquisse, ou une fonction d'axe située dans le plan de l'esquisse (avec un décalage de départ, dans le plan de départ) | Première ligne d'axe |
| Départ | Depuis le plan de l'esquisse, ou Décalage depuis celui-ci (Décalage de départ en mm, positif selon la normale de l'esquisse ; le profil et son axe se déplacent ensemble) | Depuis le plan de l'esquisse |

- Le profil doit rester d'un seul côté de l'axe. Il peut le toucher.
- L'axe d'une révolution peut servir aux répétitions circulaires et aux liaisons d'assemblage.

## Trou

| Réglage | Choix | Par défaut |
|---|---|---|
| Type | Simple, Lamage | Simple |
| Diamètre (mm) | Supérieur à 0 | 6 |
| Traversant | Activé / désactivé | Activé |
| Profondeur (mm) | Lorsque Traversant est désactivé | 10 |
| Diamètre du lamage ⌀ | Plus large que le trou | 11 |
| Profondeur du lamage | Moins profond qu'un trou borgne | 6 |
| Inverser la direction | Désactivé / activé | Désactivé |

- Un trou à chaque point libre de l'esquisse (points créés avec l'outil Point). Le panneau indique combien.
- Les trous sont percés perpendiculairement au plan de l'esquisse, dans la matière.
- L'axe de chaque trou peut servir aux liaisons d'assemblage (« Hole1, trou 2 »).

## Répétition linéaire

| Réglage | Choix | Par défaut |
|---|---|---|
| Fonctions à copier | Toute fonction solide située au-dessus | La fonction sélectionnée, sinon la dernière fonction solide |
| Direction | Axe X, Y ou Z ; une ligne d'une esquisse antérieure ; l'axe d'une révolution ; une arête choisie | Axe X (ou l'arête choisie lors de l'ajout) |
| Espacement (mm) | Tout nombre | 20 |
| Nombre | De 1 à 1000, original compris | 3 |
| Inverser la direction | Désactivé / activé | Désactivé |

## Répétition circulaire

| Réglage | Choix | Par défaut |
|---|---|---|
| Fonctions à copier | Comme pour la répétition linéaire | Comme pour la répétition linéaire |
| Axe | Comme pour Direction ci-dessus | L'axe de la dernière révolution, sinon l'axe Y (ou l'arête choisie) |
| Angle (°) | Supérieur à 0, jusqu'à 360. 360 répartit les copies à intervalles égaux sur tout le tour ; une valeur inférieure les étale sur cet angle | 360 |
| Nombre | De 1 à 1000, original compris | 6 |
| Inverser la direction | Désactivé / activé | Désactivé |

## Symétrie

| Réglage | Choix | Par défaut |
|---|---|---|
| Symétrie | Le corps entier (tel que construit jusqu'ici), ou des fonctions choisies | La fonction sélectionnée, sinon le corps entier |
| Plan de symétrie | Plan de face, de dessus ou de droite ; une face plane | Plan de droite, ou la face plane choisie lors de l'ajout |

## Congé et chanfrein

Dans cette version, le noyau maillage les construit sur des arêtes droites entre deux faces planes (coins intérieurs ou extérieurs), avec un seul rayon. Une arête arrondie affiche : « Congé : dans cette version, seules les arêtes droites entre deux faces planes sont prises en charge (le noyau maillage les construit). Arrondissez ou biseautez les arêtes courbes dans l'esquisse. » Lorsque des arêtes arrondies se rencontrent à un coin, elles sont en coupe d'onglet, et la fonction avertit : « Congé par le noyau maillage : là où des arêtes arrondies se rencontrent, elles sont en coupe d'onglet, non fondues. » Tous les types de chanfrein (distance égale, deux distances, distance et angle, avec **Inverser les côtés**) fonctionnent. Voir [Arrondir, biseauter et évider](topic:fillet-chamfer-shell).

| Réglage | Choix | Par défaut |
|---|---|---|
| Rayon (mm) (Congé) | Supérieur à 0 | 2 |
| Distance (mm) (Chanfrein) | Supérieure à 0, identique sur les deux faces | 1 |
| Arêtes | Les arêtes choisies, chacune listée par les deux faces qu'elle relie (« Extrude1 face d'extrémité × Extrude1 côté »), avec **Retirer** | Les arêtes choisies lors de l'ajout |

- Choisissez les arêtes avant le bouton (Maj+clic pour plusieurs), ou choisissez-le sans rien sélectionner puis cliquez sur des arêtes ensuite.
- {{ui:Choisir les arêtes}} (ou double-cliquez sur la fonction) modifie les arêtes.
- Les arêtes sont retenues par les deux faces qu'elles relient, de sorte qu'elles survivent aux modifications de taille en amont.

## Coque

Le noyau maillage la construit. Seules les faces planes peuvent être ouvertes (« Coque : dans cette version, seules les faces planes sont ouvertes (le noyau maillage la construit). ») ; les parois d'épaisseurs différentes ne sont pas encore construites. Voir [Arrondir, biseauter et évider](topic:fillet-chamfer-shell).

| Réglage | Choix | Par défaut |
|---|---|---|
| Paroi (mm) | Supérieure à 0 | 2 |
| Parois vers l'extérieur (les faces restent à l'intérieur) | Désactivé : parois vers l'intérieur. Activé : parois vers l'extérieur | Désactivé |
| Faces ouvertes | Les faces retirées, au moins une, avec **Retirer** | Les faces choisies lors de l'ajout |

{{ui:Choisir les faces}} modifie les faces ouvertes.

## Solide importé

Créé en ouvrant un fichier STEP, STL, OBJ ou 3MF : un corps solide de triangles, sans historique propre ([Ouvrir un fichier STEP](topic:import-step), [Ouvrir un STL, un OBJ ou un 3MF](topic:open-meshes)). Il indique le fichier d'origine et ce que l'import a réparé ; **Unités du fichier**, **Vers le haut dans le fichier** et **Utiliser pour** restent modifiables. Un solide STEP importé par une version antérieure disposant du noyau exact reste dans l'historique, marqué comme non construit ; rouvrez le fichier STEP pour l'importer en triangles.

| Réglage | Choix | Par défaut |
|---|---|---|
| Vers le haut dans le fichier | Z vers le haut (la plupart des CAO), Y vers le haut | Z vers le haut |

Les répétitions et les symétries peuvent copier un solide importé, mais pas un congé, un chanfrein ou une coque.

## Hélice et Bobine

{{ui:Hélice}} est une courbe de référence (axe, point de départ, rayon, pas, nombre de tours ou hauteur, angle de départ, sens, conicité) ; {{ui:Bobine}} balaie un fil rond ou un contour d'esquisse autour d'une hélice : un ressort, une nervure, ou, avec **Couper**, une rainure hélicoïdale. Les deux sont construites par le noyau maillage ; une pièce avec une bobine reste sur celui-ci lorsque Solides exacts est activé. Voir [Hélice et bobine](topic:helix-and-coil).

## Formes prêtes

{{ui:Parallélépipède}}, {{ui:Cylindre}}, {{ui:Cône}}, {{ui:Sphère}} et {{ui:Tore}} (Fonctions, Plus) créent un solide à partir de dimensions saisies, placé sur un plan ou une face plane sans esquisse, avec Ajouter, Couper ou Intersection. Les formes rondes suivent le réglage Courbes. Voir [Formes prêtes](topic:ready-shapes).

## Dôme

{{ui:Dôme}} (Fonctions, Plus) élève un dôme sur chaque face plane choisie à partir d'une hauteur saisie, ou creuse une cuvette avec une hauteur négative ; Arrondi ou À sommet plat. Voir [Dôme](topic:dome).

{{ui:Boîte et couvercle}} et {{ui:Couvercle depuis une ouverture}} (Fonctions, Plus) créent une boîte avec un couvercle ajusté à partir de dimensions saisies, ou un couvercle à partir du bord choisi d'une pièce ouverte, comme second élément à côté, selon des styles bouchon, capuchon, deux parois ou plat, avec un ajustement serré, normal ou large. Voir [Boîte et couvercle](topic:box-and-lid).

{{ui:Emporte-pièce à partir d'un contour}} (Fonctions, Plus) crée un emporte-pièce imprimable à partir des contours fermés d'une esquisse : une paroi fine avec une arête vive sur un bord plat, avec des ponts qui maintiennent les formes intérieures, comme les yeux d'un visage. Voir [Emporte-pièce à partir d'un contour](topic:cutter-from-outline).

{{ui:Entretoise}}, {{ui:Clip à encliquetage}} et {{ui:Charnière}} (Fonctions, Plus, Quincaillerie imprimée) créent une entretoise, un clip à encliquetage en porte-à-faux dont la contrainte est calculée, et une charnière à deux lames (broche séparée ou imprimée en place) à partir de dimensions saisies, sous forme de fonctions modifiables ensuite. Voir [Quincaillerie imprimée](topic:printed-hardware).

{{ui:Grille de cellules}} (Répétition, et le groupe Fonctions de la barre d'outils) remplit le contour d'une esquisse ou une face plane de cellules rondes, carrées, hexagonales ou en fentes, et les découpe à travers la pièce en une seule étape, pour des évents, des grilles et des allègements. Voir [Grille de cellules](topic:cell-grid).

## Simplification (défeature)

Supprime les faces choisies, ou chaque trou, bossage, poche, congé et chanfrein sous une taille donnée, et referme l'écart pour que le solide reste fermé. Fonctionne sur un solide STEP que vous avez ouvert et sur vos propres pièces, et est construit par le noyau maillage (avec Solides exacts activé sur la pièce, il retombe sur lui, et l'indique). Voir [Simplification](topic:defeature).

## Dégagement d'angle

Découpe un trou rond (en os de chien ou en T) dans chaque angle rentrant d'une poche ou d'une découpe, sur toute sa profondeur, pour qu'une pièce carrée s'ajuste. C'est une fonction de l'historique : elle suit la poche lorsque vous la modifiez. Pour le seul parcours d'outil, utilisez **Dégagements d'angle** sur une opération de Fabrication. Construit par le noyau maillage (avec Solides exacts activé sur la pièce, il retombe sur lui, et l'indique). Voir [Dégagement d'angle](topic:corner-relief).

## Gaufrage

{{ui:Gaufrage}} (Fonctions, Plus) élève ou creuse les formes fermées et le texte d'une esquisse hors d'une face ou dans celle-ci : projetés sur une face plane, enroulés autour d'un cylindre ou d'un cône, avec les longueurs conservées le long de la surface. Construit par le noyau maillage (avec Solides exacts activé sur la pièce, il retombe sur lui, et l'indique). Voir [Gaufrer et graver](topic:emboss).

## Engrenages et moletage

{{ui:Engrenage droit}}, {{ui:Engrenage hélicoïdal}}, {{ui:Engrenage à chevrons}}, {{ui:Couronne dentée intérieure}} et {{ui:Crémaillère}} (Fonctions, Plus) créent un solide denté à partir d'un module, d'un nombre de dents et d'un angle de pression, avec des dents en développante, un jeu, un alésage et une largeur de denture. {{ui:Moletage}} découpe des cannelures droites ou en losange autour d'un arbre choisi. Construits par le noyau maillage (avec Solides exacts activé sur la pièce, il retombe sur lui, et l'indique). Voir [Engrenages et moletage](topic:gear-and-knurl).

## Fonctions des modules complémentaires

Certains modules complémentaires apportent leurs propres types de fonctions. Vous en créez une avec le bouton du module. Elle figure dans l'historique comme toute autre fonction : elle est reconstruite avec la pièce, ses réglages sont à droite, et elle peut être désactivée, ramenée en arrière, déplacée, renommée, répétée et supprimée, avec Annuler pour chaque modification. Une fonction qui lit une esquisse dispose d'une case **Esquisse** et suit cette esquisse ainsi que la face sur laquelle elle repose. Une fonction peut aussi prendre des **faces, arêtes ou coins** de la pièce comme entrées : sa case liste ce qui est choisi, **Choisir dans la vue** vous permet de cliquer dessus dans la vue 3D (cliquez à nouveau sur le bouton lorsque vous avez terminé), et **Effacer** vide la liste. Ce que vous choisissez est retenu par son nom, et non par sa position, de sorte que la fonction suit une modification située en amont : si vous approfondissez la plaque, une tige posée sur son arête ou un patin posé sur sa face se déplace avec elle. Un nom qui n'existe plus, par exemple lorsque la fonction qui a créé la face est désactivée, s'affiche comme **introuvable** et la fonction le signale ; réactivez cette fonction et elle retrouve son arête, sans avoir rien à choisir de nouveau. Une fonction ne peut utiliser que ce qu'une fonction antérieure a créé. Une pièce contenant une telle entrée est enregistrée dans une version de fichier plus récente, et PartCraft 0.12 indique qu'elle est trop récente au lieu d'abandonner les choix. Le noyau maillage construit ces fonctions, de sorte que les faces courbes sont faites de facettes planes. Avec le module Solides exacts activé, une pièce qui en contient une est construite par le noyau maillage, et la barre d'état l'indique.

La pièce conserve les réglages de la fonction et la forme qu'elle a construite en dernier. Lorsque le module complémentaire n'est pas ajouté ou est désactivé, la pièce s'ouvre, se construit et s'enregistre quand même, et la fonction est marquée **module complémentaire manquant** dans l'historique. Ses réglages s'affichent mais ne peuvent pas être modifiés. Vous pouvez toujours la désactiver, la déplacer, la renommer ou la supprimer. Si son esquisse change pendant que le module est absent, la forme enregistrée reste telle quelle et la fonction indique qu'elle est peut-être périmée. Réajoutez le module et la fonction est reconstruite à partir de votre esquisse et de vos réglages. Une fonction créée par une version plus récente d'un module est marquée **module complémentaire plus récent** et traitée de la même manière. Une pièce contenant une telle fonction ne s'ouvre pas dans une ancienne version de PartCraft, qui signale que le fichier est plus récent.

## Ce que possède chaque fonction

En bas du panneau de chaque fonction :

| Bouton | Effet |
|---|---|
| {{ui:Désactiver}} / {{ui:Réactiver}} | Éteint ou rallume la fonction. Les fonctions qui en dépendent ne sont pas construites pendant qu'elle est éteinte |
| {{ui:Revenir ici}} | Ne construit que les fonctions situées au-dessus de celle-ci. Les nouvelles fonctions s'insèrent à la barre de retour arrière |
| {{ui:Monter}} / {{ui:Descendre}} | Réordonne, lorsque rien de ce qu'elle utilise ne se retrouverait en dessous. Grisé avec la raison sinon |
| {{ui:Supprimer}} | La supprime, et (après confirmation) chaque fonction qui l'utilise |
| Nom | La renomme (60 caractères au maximum) |

Les fonctions avec une esquisse listent aussi **Cotes de l'esquisse**, modifiables sur place.

## États dans l'historique

| État | Affichage | Signification |
|---|---|---|
| Construit | Normal | Tout va bien |
| Avertissement | ⚠ | Construit, mais avec un point à vérifier : « Sur-contrainte : 1 contrainte n'est pas nécessaire. » ou « Il ne reste rien de la pièce après cela. » |
| Erreur | ⚠ erreur, en rouge | Impossible à construire ; le message indique pourquoi |
| Non construit | ⚠ non construit | Nécessite une fonction en échec, désactivée ou ramenée en arrière, ou un noyau exact que cette version ne possède pas (« Balayage : pas encore disponible. … ») |
| Désactivé | éteint | Éteint |
| Ramené en arrière | grisé, sous la barre de retour arrière | Non construit tant que vous ne remontez pas |

## Réglages de la pièce

Cliquez dans un espace vide pour ne rien sélectionner. Le panneau de droite affiche **Pièce** :

- **Nom** : le nom de la pièce, utilisé pour les noms de fichiers et le cartouche du dessin (120 caractères au maximum).
- **Courbes** : voir ci-dessous.

### Résolution des courbes

Le noyau maillage construit lui-même le solide à partir de facettes planes : la vue, le STL, le 3MF, le STEP facetté, le volume et les vues du dessin suivent tous **Courbes**, c'est-à-dire le nombre de facettes par tour complet.

| Réglage | Facettes par tour | Volume d'une forme ronde |
|---|---|---|
| Grossier (32 par tour) | 32 | Environ 0.64 % en dessous de la valeur réelle |
| Normal (64 par tour) | 64 | Environ 0.16 % en dessous (par défaut) |
| Fin (128 par tour) | 128 | Environ 0.04 % en dessous |
| Très fin (256 par tour) | 256 | Environ 0.01 % en dessous |

Des courbes plus fines donnent des exports et des vues plus lisses, et des reconstructions plus lentes. Le réglage est enregistré dans le fichier de pièce.

## Pas encore disponible

Les congés à rayon variable, les congés et chanfreins sur des arêtes arrondies, les coques ouvrant des faces courbes, les dépouilles sur des faces courbes, le balayage, le lissage, la nervure, les solides STEP à faces courbes exactes, les conicités et les références sur les faces et arêtes du solide exigent un noyau exact, que cette version ne possède pas. Ne sont pas non plus construits : les trous taraudés et fraisés. Voir [Ce qui n'est pas encore disponible](topic:not-built-yet).

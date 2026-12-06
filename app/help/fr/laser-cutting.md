---
title: Envoyer un dessin vers une découpeuse laser
summary: Choisissez le rôle de chaque calque (couper, marquer, graver, remplir, image), prévisualisez les déplacements de la tête, enregistrez le G-code en mode laser GRBL, ou envoyez-le depuis le navigateur après avoir cadré le travail.
keywords: amorce d'entrée, amorce de sortie, perçage, surcoupe, perforation, point de départ, sens de coupe, laser, découpeuse laser, graveur laser, GRBL, G-code, graver, remplir, tramage, gravure d'image, marquer, couper, Web Serial, Linux, cadrer le travail, puissance, vitesse, passes
from: 97728358
---

Le panneau {{ui:Laser}} transforme les calques d'un dessin en programme pour un laser piloté par GRBL (la plupart des découpeuses et graveurs à diode et CO2 de loisir ou de petit atelier). Dans PartCraft, choisissez {{ui:Exporter}} › {{ui:Programme laser…}}, puis {{ui:Ajouter des contours depuis un DXF…}} : les contours et les trous entrent sur le calque CUT. Les développements à plat des pièces de tôlerie entrent aussi, avec leurs lignes de pliage sur le calque BEND (voir [Tôlerie](topic:sheet-metal)). Les réglages sont enregistrés dans le fichier de pièce ou d'assemblage.

:::warning
Testez chaque réglage sur une chute d'abord, portez des lunettes de protection adaptées à votre laser, gardez le capot fermé lorsqu'il y en a un, et ne laissez jamais un laser en marche sans surveillance. Les valeurs de départ d'un calque sont des valeurs indicatives, et non des recommandations pour un matériau donné.
:::

## Choisir le rôle de chaque calque

Chaque calque du dessin est une ligne. {{ui:Action}} le règle sur **Couper**, **Marquer**, **Graver les lignes**, **Remplir les formes**, **Graver une image** ou **Non envoyé**, avec une {{ui:Puissance %}}, une {{ui:Vitesse mm/min}} et un nombre de {{ui:Passes}}.

- **Remplir** brûle l'intérieur des formes fermées en lignes espacées de {{ui:Espacement des lignes}}, selon un {{ui:Angle}}, dans les deux sens ou dans un seul, avec un dépassement pour que la tête soit à vitesse de croisière au moment où le laser s'allume ; le tramage croisé ajoute une seconde passe à 90°. Une forme avec un trou reste ouverte au niveau du trou.
- **Graver une image** transforme une image en points (Floyd–Steinberg, Atkinson, ordonné, ou simple noir et blanc à un seuil) ou, avec *Niveaux de gris*, en puissance variable.
- Ordre : images et remplissages d'abord, puis gravure des lignes, puis marquages, puis découpes, de sorte qu'une pièce découpée ne bouge pas pendant qu'on la grave. À l'intérieur d'un même calque, les trajets se font **de l'intérieur vers l'extérieur** (un trou avant la plaque qui le contient), le plus proche ensuite.

## Garder ce qui a fonctionné : mes réglages

Lorsque vous avez trouvé des valeurs qui fonctionnent, conservez-les sous un nom. Sur la ligne d'un calque, {{ui:Enregistrer sous…}} demande un nom et une remarque, et conserve le mode, la puissance, la vitesse et les passes de ce calque (pour les calques de remplissage et d'image, aussi l'espacement des lignes, l'angle, le dépassement et le sens). La liste {{ui:Mes réglages}} de chaque ligne la propose ensuite ; la choisir copie ses valeurs dans ce calque, en une seule étape d'annulation. Les entrées qui correspondent au type du calque apparaissent en premier.

- L'application ne fournit aucune valeur : la liste vous appartient, et elle est vide au départ. Testez sur une chute et notez ce qui fonctionne.
- {{ui:Mes réglages…}} sous le tableau renomme une entrée, modifie sa remarque, la supprime, et exporte ou importe la liste sous forme de fichier. Importer un nom déjà présent demande s'il faut conserver les deux (la nouvelle reçoit « (2) ») ou la remplacer.
- La liste est conservée dans ce navigateur, pour chaque dessin et pour CadCraft comme pour PartCraft. Elle n'est pas enregistrée dans un dessin : un dessin conserve ses propres numéros de calque, et s'ouvre donc de la même façon sur un autre ordinateur. Déplacez la liste vers un autre ordinateur par export et import.
- Pas encore essayé : les fenêtres de CadCraft Studio, et une vraie découpeuse laser.

## Trouver les valeurs pour un nouveau matériau : grilles de test

Une nouvelle feuille et aucune valeur ? Appuyez sur {{ui:Grille de test…}} sous les calques. Le panneau crée une petite grille étiquetée, à graver sur une chute. Votre dessin et ses calques ne sont pas touchés : l'aperçu, {{ui:Enregistrer le G-code…}}, {{ui:Cadrer le travail}} et {{ui:Envoyer le travail}} travaillent sur la grille tant que le bloc est ouvert, et {{ui:Fermer la grille de test}} rend le travail de votre dessin. L'envoi reste désactivé tant que la tête n'a pas cadré cette grille, comme pour tout travail. L'application ne fournit aucune valeur de matériau : chaque plage commence vide et vous la saisissez. Une puissance supérieure à 100 % ou plus de 20 lignes ou colonnes est limitée, et le panneau l'indique. Le bloc indique la taille qu'occupe la grille sur le plateau et avertit lorsqu'elle dépasse le plateau saisi sous {{ui:Machine}}.

- **Puissance et vitesse** : les lignes font varier la puissance, les colonnes la vitesse (ou le nombre de passes). Chaque case est découpée, marquée ou remplie, et les chiffres à côté des lignes et des colonnes sont gravés sous forme de traits à la puissance et à la vitesse d'étiquette (ils commencent au plus bas de vos plages). Regardez la grille, choisissez la case qui a fonctionné, puis saisissez sa ligne et sa colonne dans {{ui:Enregistrer un carré comme mon réglage}} pour la conserver dans Mes réglages.
- **Espacement des lignes** : des cases remplies à une puissance et une vitesse données, de votre espacement le plus serré à votre plus large. Choisissez le plus large qui remplit encore uniformément.
- **Trait de coupe** : une bande avec des fentes de largeurs croissantes autour d'une largeur nominale, et une bande de languettes de largeur nominale, toutes numérotées. Découpez les deux, puis cherchez la fente dans laquelle une languette entre juste : la largeur de coupe vaut environ (nominale − largeur de cette fente) ÷ 2 pour ces réglages. Cela ne mesure que le trait de coupe ; cela ne décale aucun trajet.
- **Mise au point** : des lignes parallèles numérotées à une puissance et une vitesse données. La tête marque une pause avant chaque ligne (`M0`) : déplacez-la à la main à une nouvelle hauteur, reprenez sur la commande, et la ligne la plus fine et la plus nette indique la meilleure mise au point. Sur une machine à axe Z, la grille peut aussi régler la hauteur toute seule (voir [Une machine à axe Z](topic:laser-cutting#a-machine-with-a-z-axis)).

Pas encore essayé : une vraie machine et les fenêtres de CadCraft Studio.

## Plusieurs opérations sur un même calque

Un calque peut exécuter plus d'une opération sur ses propres formes, par exemple remplir un logo puis découper autour, sans copier les formes sur un second calque. Sous un calque en Couper, Marquer, Graver les lignes ou Remplir les formes, appuyez sur {{ui:Ajouter une opération}} : une ligne en retrait apparaît avec ses propres cases {{ui:Action}}, {{ui:Puissance %}}, {{ui:Vitesse mm/min}} et {{ui:Passes}}, les réglages propres à ce mode, et sa propre liste {{ui:Mes réglages}}. Un calque peut recevoir jusqu'à trois opérations supplémentaires (quatre au total). Un calque en {{ui:Non envoyé}} ou en {{ui:Graver une image}} ne peut pas recevoir d'opérations supplémentaires : si vous basculez un tel calque vers l'un de ces modes, ses opérations supplémentaires sont retirées, et le panneau l'indique ; {{ui:Annuler}} les restaure.

- {{ui:Retirer}} retire une opération supplémentaire. {{ui:Monter}} et {{ui:Descendre}} échangent une opération avec sa voisine (la première opération supplémentaire échange avec la ligne propre du calque).
- L'aperçu dessine chaque opération, par exemple les lignes de remplissage et le contour de découpe ensemble, et le temps ainsi que la longueur de gravure s'additionnent.
- Le G-code enregistré comporte une ligne de commentaire pour chacune, par exemple `; layer A, operation 2 of 2: cut power 80% speed 300 x1`, et les mots S et F changent entre elles.
- Ordre : sauf si vous cochez {{ui:Garder ce calque ensemble}}, le travail entier exécute toujours d'abord les remplissages, puis la gravure des lignes, puis les marquages, puis les découpes, sur tous les calques. Avec la case cochée, toutes les opérations de ce calque s'enchaînent, dans l'ordre des lignes, avant le calque suivant ; le groupe prend la place de son mode le plus précoce.
- Débuts et fins (ci-dessous) : les amorces, le perçage, la surcoupe et la perforation se règlent sur chaque opération de découpe ou de marquage ; un point de départ ou un sens choisi dans l'aperçu s'applique à chaque opération de découpe ou de marquage de ce calque.
- Une opération de remplissage nécessite des formes fermées ; les lignes ouvertes du calque sont laissées aux autres opérations, et le panneau le signale.

Pas encore essayé : une vraie machine et les fenêtres de CadCraft Studio. Non disponible : les opérations supplémentaires sur un calque d'image, un décalage de trait de coupe pour chaque opération.

## Graver une image uniquement à l'intérieur d'une forme

Un calque d'image peut être masqué par des formes. Dessinez des formes fermées (un cercle pour un dessous de verre, par exemple) sur un calque à part. Sur la ligne de l'image, sous {{ui:Calque de masque}}, choisissez ce calque, puis {{ui:À l'intérieur des formes}} ou {{ui:À l'extérieur des formes}}. Seule la partie choisie est gravée, et l'aperçu, la durée et le G-code enregistré suivent.

- Une forme à l'intérieur d'une autre forme est un trou : deux cercles l'un dans l'autre forment un anneau.
- {{ui:Bord progressif (mm)}} estompe la gravure sur cette distance (0 à 20 mm) au lieu de s'arrêter au trait. Le bord progressif est appliqué avant le tramage de l'image, de sorte que l'estompage apparaît sous forme de points qui s'amincissent.
- Seules les formes fermées comptent. Les lignes ouvertes du calque de masque sont ignorées, et le panneau indique combien. Si le calque de masque n'a aucune forme fermée (ou a disparu), l'image est gravée en entier, avec une remarque.
- Le calque de masque n'est pas découpé, sauf si vous lui donnez une opération (par exemple Couper), et il est alors découpé après la gravure de l'image.

Pas encore essayé : une vraie machine et les fenêtres de CadCraft Studio. Non disponible : une seconde image comme masque, les parties transparentes d'une image comme masque.

## Graver la profondeur en paliers

Une image en niveaux de gris où le sombre signifie profond (une pièce de monnaie, une carte, un visage) peut être gravée en passes étagées : les parties sombres sont alors parcourues plus souvent que les claires. Sur la ligne de l'image, sous {{ui:Passes de profondeur (0 = désactivé)}}, saisissez le nombre de paliers (2 à 32). Huit paliers donnent huit gravures, chacune plus petite que la précédente : le palier 1 couvre tout ce qui n'est pas blanc, et chaque palier suivant ne couvre que la partie plus profonde du précédent.

- {{ui:Profond là où}} choisit {{ui:Le sombre est profond}} ou {{ui:Le clair est profond}}.
- {{ui:Puissance, premier palier %}} et {{ui:Puissance, dernier palier %}} donnent la puissance du palier 1 et du dernier palier, qui augmente régulièrement entre les deux. Des valeurs égales gravent chaque palier à la même puissance.
- {{ui:Pause entre les paliers (s)}} arrête la tête laser éteinte pendant ce nombre de secondes entre les paliers (0 à 600), par exemple pour refaire la mise au point à la main.
- Avec les passes de profondeur activées, la méthode de tramage et les niveaux de puissance ne servent pas : chaque palier est une gravure simple. Les {{ui:Passes}} du calque répètent chaque palier. Un masque du calque s'applique à chaque palier.
- {{ui:Aperçu du palier}} affiche tous les paliers superposés, ou un seul. Le G-code comporte un commentaire `; depth step k of n` avant chaque palier. Un palier sans rien à graver est sauté, et le panneau le signale.

Les passes de profondeur nécessitent un calque d'image, et le panneau Laser de PartCraft n'a pas de calque d'image : cette partie concerne donc CadCraft.

La durée est la somme des paliers et des pauses. Pas encore essayé : une vraie machine, la profondeur atteinte dans un matériau, et les fenêtres de CadCraft Studio. Non disponible : la remise au point automatique entre les paliers, une image de profondeur créée à partir d'un modèle 3D.

## Où une découpe commence et finit

Sous chaque calque **Couper** ou **Marquer** se trouve une ligne, {{ui:Débuts et fins}}, vide au départ :

- {{ui:Amorce d'entrée}} et {{ui:Amorce de sortie}} : **Droite** ou **Arc**, avec une longueur en mm. Une amorce se place du côté de la chute : à l'extérieur d'une pièce, à l'intérieur d'un trou, de sorte que la marque de perçage et la petite bavure de fin tombent sur le déchet. Un arc est un quart de cercle qui rejoint le contour en douceur ; une amorce droite le rejoint à 45°. Une amorce qui croiserait une autre ligne, ou qui heurterait la pièce (un arc trop grand pour un petit trou), est omise pour cette forme, et le panneau indique combien.
- {{ui:Temporisation de perçage (s)}} : la tête s'arrête au début de chaque trajet et le laser reste allumé pendant cette durée. Cela s'écrit `M3`, `G4 P` puis de nouveau le mot de mode, car en mode dynamique (`M4`) une tête à l'arrêt brûle à puissance nulle. Cela ajoute la temporisation à l'estimation du temps pour chaque trajet.
- {{ui:Surcoupe (mm)}} : le trajet se poursuit au-delà de son point de départ de cette longueur avant l'amorce de sortie, de sorte que la jonction est traversée par la gravure.
- {{ui:Perforation : gravure (mm)}} et {{ui:saut (mm)}} : la ligne est gravée sur la première longueur, sautée (laser éteint) sur la seconde, et ainsi de suite ; le dernier tronçon est raccourci. Cela fonctionne sur les trajets ouverts et fermés. Un contour perforé n'a ni amorces ni surcoupe.

Avec plusieurs passes, les amorces et la temporisation de perçage ne concernent que la première passe ; les passes suivantes commencent sur le contour.

Pour choisir où commence un contour et dans quel sens il parcourt, faites un clic droit dessus dans l'aperçu : {{ui:Commencer ici}}, {{ui:Parcourir dans le sens horaire}}, {{ui:Parcourir dans le sens antihoraire}}, {{ui:Comme dessiné}} ou {{ui:Réinitialiser cette forme}}. Un petit point violet accompagné d'une flèche indique chaque départ et son sens ; les amorces sont dessinées en gris plus foncé. {{ui:Réinitialiser tous les débuts}} efface tous les choix. Les choix sont enregistrés avec le travail et retrouvés grâce au contour le plus proche : si vous modifiez le dessin de sorte qu'un départ ne se trouve plus sur une forme, le panneau indique qu'il a été omis. Un appui prolongé sur un écran tactile n'ouvre pas encore le menu.

Pas encore essayé : une vraie machine, le décalage de trait de coupe avec les amorces (il n'existe pas de décalage de trait de coupe), les languettes, les amorces sur les trajets ouverts, les fenêtres de CadCraft Studio et les écrans tactiles.

## Une machine à axe Z

Si la tête de votre laser monte et descend par moteur, cochez {{ui:Cette machine a un axe Z}} sous {{ui:Machine}}. Saisissez l'{{ui:Avance Z (mm/min)}}, puis le {{ui:Z le plus bas (mm)}} et le {{ui:Z le plus haut (mm)}} que la tête peut atteindre. Deux champs apparaissent alors sur chaque calque (et sur chaque opération supplémentaire) :

- {{ui:Décalage de mise au point (mm)}} : le Z auquel le calque grave, une seule fois, par exemple pour faire la mise au point sur une planche épaisse sans cales.
- {{ui:Descente par passe (mm)}} : la tête descend de cette valeur avant chaque passe après la première, de sorte qu'un contreplaqué de 6 mm découpé en trois passes avec une descente de 2 grave à Z 0, -2 et -4, et le faisceau reste net à mesure que la coupe s'approfondit. Sous le calque, le panneau liste le Z de chaque passe.

Z 0 correspond à l'endroit où vous définissez le zéro de travail sur la machine, et un Z négatif est plus bas. Le fichier ne règle jamais lui-même le zéro de Z, et il ne déplace Z qu'avec le laser éteint (on demande d'abord `M5` à la commande, puis l'avance de la gravure suivante est réécrite). À la fin, la tête revient à Z 0, puis à X0 Y0. Si une passe dépasserait le Z le plus bas ou le plus haut que vous avez saisi, le panneau indique le calque et la passe, et rien n'est enregistré ni envoyé tant que vous n'avez pas modifié le réglage. Le cadrage ne déplace jamais Z.

Avec les paliers de profondeur activés pour une image, la descente s'applique aux passes de chaque palier. Dans {{ui:Grille de test…}}, la grille de mise au point propose {{ui:Régler Z séparément}} avec une {{ui:Descente Z (mm)}} : la ligne 1 grave à Z 0, la ligne 2 une descente plus haut, et ainsi de suite, sans pause. Essayez d'abord sur une chute. Essayé en laboratoire en relisant le fichier ; pas encore essayé sur une vraie machine.

## Un accessoire rotatif

Un accessoire rotatif fait tourner une pièce cylindrique (un gobelet, une tasse, un stylo) sous le laser. Il se branche à la place d'un moteur d'axe, de sorte que la commande compte toujours le déplacement sur cet axe, et le fichier doit en demander plus ou moins. Cochez {{ui:Accessoire rotatif (rouleau ou mandrin)}} sous {{ui:Machine}}, et les dimensions de votre dessin deviennent les dimensions en surface : un nom dessiné haut de 60 mm mesure 60 mm de haut autour du gobelet, sans être écrasé ni étiré.

- {{ui:Type d'accessoire}} : un {{ui:Sur rouleau}} fait tourner la pièce par friction, de sorte que la pièce avance à la vitesse de la surface du rouleau, et c'est le {{ui:Diamètre du rouleau (mm)}} qui compte, quelle que soit la pièce. Un {{ui:Mandrin}} tient la pièce elle-même, et c'est le {{ui:Diamètre de la pièce (mm)}} qui compte.
- {{ui:Remplace l'axe}} : l'axe que l'accessoire a pris en charge (généralement Y). Seul cet axe est mis à l'échelle.
- {{ui:Millimètres par tour (tels que les compte le contrôleur)}} : le déplacement envoyé à la commande sur cet axe pour un tour complet du rouleau (rouleau) ou du mandrin (mandrin). Pour le trouver, envoyez un court déplacement de test sur cet axe, notez la distance envoyée et l'angle dont la pièce a tourné, saisissez les deux dans {{ui:Détection automatique}} et appuyez sur le bouton : la valeur est remplie (100 mm envoyés qui font tourner de 90° donnent 400 mm par tour).

Le fichier écrit l'axe de rotation multiplié par l'échelle, et ralentit ou accélère chaque mouvement de sorte que la vitesse en surface reste celle que vous avez saisie. L'en-tête du fichier indique ce qui a été utilisé. Une grille de test passe par le même générateur, elle est donc aussi mise à l'échelle. Le panneau affiche l'échelle, le tour de la pièce, et le nombre de millimètres et de degrés couverts par le travail. Si le travail est plus long que le tour, un avertissement l'indique (une bande complète est un travail voulu, de sorte que l'enregistrement et l'envoi fonctionnent toujours). Avec un rouleau, le diamètre de la pièce est facultatif et ne sert qu'à cette vérification.

Les lignes de balayage qui suivent l'axe de rotation feraient osciller l'accessoire d'avant en arrière à la vitesse de balayage : le panneau le signale pour un calque de remplissage ou d'image ; tournez alors l'angle de balayage de 90°. La longueur du lit sur l'axe de rotation n'est pas vérifiée.

La mise au point sur une surface ronde relève de votre responsabilité, tout comme la vérification des réglages propres à l'accessoire dans la commande. Essayez tout sur une chute d'abord. Pas encore essayé : un vrai accessoire rotatif et une vraie machine, et les fenêtres de CadCraft Studio. Non disponible : la sortie sous forme d'angle sur un axe A, les cônes, et un accessoire rotatif avec une découpeuse plasma (la case n'est pas proposée dans ce cas).

## Aperçu, puis enregistrement

L'aperçu dessine ce que fait la tête : les lignes de gravure en couleur, les déplacements rapides en gris, et un cadre vert autour de tout ce qui grave. En dessous se trouvent les dimensions, la longueur de gravure et une estimation de la durée (sans accélération ; une machine réelle prend plus de temps). {{ui:Enregistrer le G-code…}} écrit du G-code en mode laser GRBL : `$32=1`, `M4` (ou `M3`) avec des valeurs S, des déplacements `G0` et `G1`, et `M5` à la fin. X0 Y0 correspond au coin inférieur gauche du travail, sauf si vous choisissez l'origine du dessin : réglez alors le zéro de travail de votre machine à cet endroit. Le G-code suit le mode laser de GRBL tel qu'il est documenté ; il n'a pas encore été essayé sur un vrai laser.

## Envoyer depuis le navigateur

Dans Chrome et Edge, {{ui:Connecter…}} demande de choisir le port USB du laser. Rien ne se connecte ni n'envoie tant que vous n'appuyez pas sur un bouton. Appuyez d'abord sur {{ui:Cadrer le travail}} : la tête trace la boîte du travail, laser **éteint** (ou à la faible puissance que vous avez réglée pour un pointeur), pour que vous voyiez où elle va graver. Ce n'est qu'alors que {{ui:Envoyer le travail}} devient disponible, et il se désactive de nouveau si vous modifiez quoi que ce soit. {{ui:Pause}} maintient la tête, {{ui:Arrêter}} la maintient aussi, réinitialise la commande (le laser s'éteint) et envoie `M5`. Là où Web Serial n'est pas disponible (Firefox, Safari, et CadCraft Studio, dont la vue web n'en dispose pas encore), enregistrez le G-code et envoyez-le avec le logiciel propre à votre laser.

Une découpeuse plasma nécessite un fichier différent (torche allumée et éteinte, une pause de perçage, trois hauteurs) : voir [Enregistrer un dessin pour une découpeuse plasma](topic:plasma-cutting).

## Pas encore disponible

Les formats d'autres commandes (Ruida, lasers Marlin, fichiers des fabricants), les languettes, les amorces sur les trajets ouverts, le décalage de trait de coupe (la grille de test mesure le trait de coupe, elle ne décale pas les trajets), les tables de matériaux (l'application n'en fournit aucune ; conservez les vôtres dans Mes réglages), la sortie sous forme d'angle sur un axe A, les cônes, et l'alignement par caméra.

---
title: "Fichiers : ouvrir, enregistrer et exporter"
summary: Les fichiers de pièces et d'assemblages que PartCraft ouvre et enregistre, chaque format d'export et ce qu'il conserve, où vont les fichiers, et ce qui change hors ligne ou d'un navigateur à l'autre.
keywords: ouvrir, enregistrer, exporter, télécharger, fichier, partcraft.json, fichier d'assemblage, stl, 3mf, step, dxf, pdf, où sont mes fichiers, hors ligne, enregistrer sous
from: b104fb50
---

PartCraft travaille sur des fichiers de votre ordinateur. Il ne téléverse jamais une pièce, et aucun compte ni stockage en nuage n'intervient. L'enregistrement dans le nuage n'est pas encore disponible.

## Ce que PartCraft ouvre

| Fichier | Extension | Comment |
|---|---|---|
| Une pièce PartCraft | `.partcraft.json` | {{ui:Ouvrir}}, {{key:Mod+O}}, ou déposez-la sur la vue 3D |
| Un assemblage PartCraft | `.partcraft-asm.json` | Pareil : PartCraft reconnaît le type |
| Un solide STEP | `.step`, `.stp` | Un corps solide lu en triangles : [Ouvrir un fichier STEP et construire dessus](topic:import-step) |

Les maillages STL, OBJ et 3MF s'ouvrent aussi comme corps solides ([Ouvrir un STL, un OBJ ou un 3MF](topic:open-meshes)), de même que les fichiers `.3dm` ([Ouvrir un modèle .3dm](topic:open-3dm-files)). Les fichiers `.FCStd` de FreeCAD s'ouvrent comme une nouvelle pièce avec leurs corps et esquisses, et un historique de fonctions lorsqu'il correspond ([Ouvrir un fichier FreeCAD](topic:open-fcstd-files)). Les fichiers de conception `.sc` et `.solidcraft` s'ouvrent à partir des solides qu'ils contiennent, comme assemblage ou pièce unique ([Ouvrir un fichier de conception .sc](topic:open-sc-files)). Un DXF s'ouvre comme une esquisse ([Ouvrir un dessin DXF comme esquisse](topic:open-dxf-sketch)). Les pièces `.sldprt` et les assemblages `.sldasm` s'ouvrent comme des corps faits de triangles ([Ouvrir des fichiers .sldprt et .sldasm](topic:open-solidworks-files)). Les fichiers IGES, OpenUSD, Fusion, Inventor, CATIA, NX, Creo, ACIS, Alibre, IronCAD et certains fichiers de pièces d'autres logiciels s'ouvrent comme corps solides via le moteur de conversion ([Ouvrir des fichiers IGES, Inventor, Fusion, CATIA et d'autres CAO](topic:open-other-cad-files)). Les autres fichiers ne peuvent pas être ouverts (voir [Ce qui n'est pas encore disponible](topic:not-built-yet)).

Règles à l'ouverture :

- Le nom d'un fichier de pièce ou d'assemblage doit se terminer par `.json`, et le fichier doit faire moins de 50 Mo.
- Les fichiers sont vérifiés avant tout affichage. Un fichier endommagé ou modifié est refusé avec une raison claire, par exemple « Ce n'est pas un fichier PartCraft. »
- Un fichier enregistré par une version plus récente de PartCraft est refusé : « Ce fichier a été enregistré par une version plus récente de PartCraft (version de fichier 3) ; celle-ci lit la version 2. » Les anciens fichiers s'ouvrent.
- Si la pièce à l'écran comporte des modifications non enregistrées, PartCraft demande d'abord : {{ui:Annuler}}, {{ui:Abandonner les modifications}} ou {{ui:Enregistrer d'abord}}.

## Enregistrer

{{ui:Fermer}} dans le groupe {{ui:Fichier}} ferme la pièce ouverte et laisse une nouvelle pièce vide, en demandant d'abord s'il y a des modifications non enregistrées.

{{ui:Enregistrer}} ou {{key:Mod+S}} enregistre ce qui est à l'écran :

- Pour une pièce : `<nom de la pièce>.partcraft.json`, avec l'historique complet (esquisses, contraintes, cotes, fonctions, position de retour arrière), les notes de coupe, de détail et de tolérancement géométrique de la feuille de dessin, et le texte intégral de tout solide STEP importé par une version antérieure. Les fonctions que cette version ne sait pas construire sont enregistrées telles quelles. Le solide lui-même n'est pas stocké : PartCraft le reconstruit à partir de l'historique à l'ouverture du fichier.
- Dans un assemblage : `<nom de l'assemblage>.partcraft-asm.json`, avec **chaque pièce à l'intérieur**. Un seul fichier contient tout l'assemblage, vous pouvez donc l'envoyer seul.

L'enregistrement est un **téléchargement**. Votre navigateur place le fichier dans son dossier de téléchargements, ou demande où le placer si vous l'avez configuré ainsi. Enregistrer à nouveau crée un nouveau téléchargement ; le navigateur peut le nommer `Part1 (1).partcraft.json` au lieu de remplacer l'ancien. Renommez ou déplacez les fichiers dans {{pick:mac=le Finder|windows=l'Explorateur de fichiers|linux=votre gestionnaire de fichiers}} comme vous le souhaitez.

Les caractères autres que les lettres, les chiffres, les espaces, `_`, `.` et `-` dans le nom de la pièce deviennent `_` dans le nom du fichier.

:::tip
La plupart des navigateurs proposent un réglage pour demander où enregistrer chaque téléchargement. Activez-le si vous voulez un choix « Enregistrer sous » à chaque fois : dans Chrome et Edge, il se trouve sous Téléchargements dans les paramètres ; dans Firefox, sous Général, Fichiers et applications ; dans Safari, sous Général, Emplacement de téléchargement des fichiers.
:::

Pour en savoir plus sur l'emplacement des téléchargements et la sécurité de vos fichiers : [Où vont vos fichiers](common:your-files).

## Exporter

Le menu {{ui:Exporter}} écrit d'autres formats. Chacun est un téléchargement, nommé d'après la pièce.

| Élément du menu | Fichier | Contenu |
|---|---|---|
| {{ui:STL, pour l'impression 3D}} | `<nom>.stl` | STL binaire des triangles du solide, en millimètres, **Z vers le haut** |
| {{ui:3MF, pour l'impression 3D}} | `<nom>.3mf` | 3MF avec le solide comme objet unique, en millimètres, **Z vers le haut** |
| {{ui:STEP AP242 (solide exact)}} | `<nom>.step` | Un solide exact, en millimètres, Z vers le haut : faces rondes en vrais cylindres, cônes, sphères et tores. Le STEP à utiliser pour les autres logiciels de CAO et de FAO |
| {{ui:STEP AP214 (solide exact)}} | `<nom>.step` | Le même solide exact dans le schéma AP214 plus ancien |
| {{ui:STEP (facetté, noyau maillage)}} | `<nom>.step` | Un solide fait de faces planes issues du maillage : **les surfaces rondes sont de nombreuses petites facettes planes**. En millimètres, dans les axes propres à PartCraft (Y vers le haut). Pour un logiciel qui refuse le fichier exact |
| {{ui:DXF de l'esquisse ou de la face plane}} | `<nom> - <esquisse>.dxf` ou `<nom> - face.dxf` | DXF R12. Une esquisse : lignes, arcs, cercles et points dans les coordonnées propres à l'esquisse, sur les calques PROFILE, CONSTRUCTION et POINTS. Une face plane choisie : ses contours en polylignes fermées (arêtes rondes en facettes) |
| {{ui:Dessin (PDF) : vues, coupe, détail, tolérancement géométrique}} | `<nom> - drawing.pdf` | La feuille de dessin A3 : trois vues, isométrique, coupe et détail si définis, dimensions d'encombrement, symboles de tolérancement géométrique, cartouche |

:::note
{{ui:STEP AP242 (solide exact)}} écrit les trous, bossages, congés, cônes, sphères et tores sur leurs surfaces réelles, de sorte qu'un autre logiciel peut sélectionner un trou comme un cylindre ; **Courbes** ne le modifie pas. Les flancs de spline, les filetages modélisés et les maillages importés n'ont pas de surface exacte et restent des facettes planes dans le même solide ; la barre d'état indique combien. {{ui:STEP (facetté, noyau maillage)}} écrit chaque face ronde en facettes.
:::

- Les exports portent sur la pièce à l'écran. L'export est désactivé dans un assemblage ; il n'existe pas encore d'export d'assemblage.
- Le STL, le 3MF, le STEP facetté et le DXF de face sont toujours faits de facettes. Le réglage **Courbes** (dans le panneau de droite, sans sélection) en fixe la finesse, de 32 à 256 facettes par tour. Choisissez Fin ou Très fin avant d'exporter un STL ou un 3MF pour une impression lisse.
- Le PDF du dessin utilise la police Helvetica intégrée au lecteur. Les caractères qu'elle ne peut pas afficher s'impriment en « ? ».

Pas à pas : [Exporter pour l'impression, le STEP et le DXF](topic:export-files) et [Créer une feuille de dessin](topic:drawing-pdf).

## Travail non enregistré

- PartCraft conserve une copie de récupération de la pièce ou de l'assemblage ouvert dans ce navigateur peu après chaque modification : un plantage ou un onglet fermé ne fait pas perdre le travail, et à la prochaine ouverture de PartCraft il demande « Récupérer votre travail ? ». Ce n'est pas un enregistrement : enregistrez dans un fichier pour conserver votre travail. Voir [Récupérer un travail non enregistré](common:recover).
- Si vous tentez de fermer l'onglet ou de recharger la page avec des modifications non enregistrées, le navigateur demande « Quitter le site ? ». C'est la fenêtre du navigateur lui-même ; PartCraft ne peut pas en modifier le texte.
- {{ui:Nouveau}}, {{ui:Ouvrir}} et la fermeture d'un assemblage demandent confirmation avant d'abandonner des modifications non enregistrées.

## En ligne et hors ligne

Tout se passe sur votre ordinateur : le noyau maillage (un programme WebAssembly) est téléchargé avec l'application et construit la géométrie localement, et les fichiers sont lus et écrits sur votre disque. Aucune donnée de pièce ne transite par le réseau. Voir [Le noyau maillage](topic:solid-kernels).

Pour travailler sans aucune connexion, enregistrez PartCraft pour une utilisation hors ligne pendant que vous êtes en ligne : choisissez {{ui:Enregistrer pour le hors ligne}} dans la barre d'application et attendez le compte (« Enregistrement 40 sur 212 ») jusqu'à ce qu'il indique **Prêt hors ligne**. La copie enregistrée comprend la bibliothèque 3D et le noyau maillage ; ensuite, la modélisation, l'enregistrement, tous les exports et les dessins fonctionnent hors ligne. Si le message est **Échec de l'enregistrement**, cliquez dessus pour réessayer en ligne ; **Hors ligne non disponible** signifie que cette fenêtre du navigateur ne peut pas conserver de copie (fenêtres privées et certains ordinateurs gérés). Une fois la copie enregistrée, cliquer sur **Prêt hors ligne** propose {{ui:Enregistrer à nouveau (obtenir la version la plus récente)}} et {{ui:Supprimer la copie hors ligne}}. Détails : [Travailler hors ligne](common:offline).

:::online
Vous êtes en ligne. Même sans enregistrer pour le hors ligne, une fois PartCraft chargé et la pastille de la barre d'état indiquant « Noyau maillage », vous pouvez continuer à travailler si la connexion est coupée. Ne rechargez simplement pas la page avant d'être de nouveau en ligne.
:::

:::offline
Vous êtes hors ligne. Si PartCraft est déjà ouvert, continuez à travailler : l'enregistrement et l'export fonctionnent toujours. Si la barre d'application indique **Prêt hors ligne**, PartCraft s'ouvre aussi depuis zéro sans connexion ; sinon, ne rechargez pas cet onglet.
:::

## Différences entre navigateurs

- **Téléchargements.** Chaque navigateur a son propre dossier de téléchargements et sa propre façon de demander. Si un navigateur demande si ce site peut télécharger des fichiers, autorisez-le, sinon l'enregistrement et l'export ne fonctionneront pas.
- **Glisser-déposer** d'un fichier sur la vue fonctionne dans Chrome, Edge, Firefox et Safari.
- **Fichiers depuis un téléphone ou une tablette.** Sur iPhone et iPad, Ouvrir affiche l'application Fichiers ; les fichiers enregistrés vont dans Fichiers, Téléchargements. Sur Android, ils vont dans le dossier Téléchargements.

Le contenu des fichiers est identique d'un navigateur ou d'un système d'exploitation à l'autre.

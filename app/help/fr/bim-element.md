---
title: Modifier un élément BimCraft et le renvoyer
summary: Une pièce envoyée depuis BimCraft s'ouvre avec le bâtiment autour d'elle, en gris et en lecture seule. Modifiez-la, puis renvoyez-la pour que BimCraft accepte la nouvelle forme.
keywords: bimcraft, solide, extrusion, csg, bim, élément, envoyer, renvoyer, lien, bâtiment, contexte, voisins, appui, équerre, ifc, accepter
from: 9f6aae6a
---

## Ce que vous allez faire

Travailler sur une pièce issue d'un modèle BimCraft, à sa place dans le bâtiment, puis renvoyer la nouvelle forme.

## Étapes

1. Dans BimCraft, choisissez un élément, puis {{ui:Liens de pièce}} › {{ui:Envoyer vers PartCraft}}. PartCraft l'ouvre comme une nouvelle pièce. La barre d'état indique qu'il s'agit d'un élément BIM.
2. Les éléments voisins (à moins de 3 m) sont dessinés en gris. Ils servent de référence de conception. Vous ne pouvez ni les sélectionner ni les modifier, et ils ne sont pas enregistrés dans le fichier de la pièce.
3. Modifiez la pièce comme toute autre : couper, ajouter, percer, symétriser. Son origine et ses axes sont ceux de l'élément, donc la pièce retourne à sa place d'origine.
4. Choisissez {{ui:Fichier}} › {{ui:Exporter}} › {{ui:Renvoyer vers BimCraft}}. La barre d'état indique la révision que vous avez envoyée.
5. Dans BimCraft, l'élément apparaît comme modifié jusqu'à ce que la personne concernée l'accepte.

## Ce que vous devez voir

- La pièce conserve son lien dans le fichier. Si vous l'ouvrez plus tard, la barre d'état indique toujours qu'il s'agit d'un élément BIM. Le bâtiment gris réapparaît tant que le navigateur conserve le paquet avec lequel il a été envoyé.
- Un nouvel envoi renvoie la révision 2, 3, et ainsi de suite. BimCraft conserve la plus récente.

## Bon à savoir

- La forme revient toujours sous forme de maillage, en millimètres, dans les axes propres à l'élément. Lorsque l'élément était un prisme droit et que vous n'avez ajouté que des extrusions et des trous, l'historique de la pièce est aussi renvoyé, sous forme de solides : BimCraft peut alors conserver l'élément comme une extrusion, avec chaque fonction ajoutée ou coupée. La barre d'état indique ce qui a été transmis.
- Les congés, chanfreins, répétitions, symétries, révolutions et le reste restent dans PartCraft, et seule la forme est renvoyée, sous forme de maillage.
- {{ui:Renvoyer vers BimCraft}} n'a aucun effet sur une pièce qui ne provient pas de BimCraft.
- Une pièce sans solide n'a rien à envoyer.
- Les deux applications doivent être ouvertes dans le même navigateur : rien n'est téléversé, les deux pages se transmettent l'élément.

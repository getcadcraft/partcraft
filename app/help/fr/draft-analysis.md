---
title: Vérifier la dépouille pour le moulage et la fonte
summary: Colorez la pièce selon son angle de dépouille par rapport à la direction de démoulage, repérez les faces qui se démoulent, celles qui ont besoin de plus de dépouille et celles qui se démoulent de l'autre demi-moule, avec la part de surface de chacune.
keywords: analyse de dépouille, dépouille, conicité, moule, moulage par injection, moulage sous pression, direction de démoulage, plan de joint, contre-dépouille, démoulage, vérifier la dépouille, moulage par injection
from: 32c57f0f
---

Les pièces fabriquées dans un moule, une matrice ou un moulage au sable ont besoin de **dépouille** : des parois légèrement inclinées pour que la pièce glisse hors du moule. **Analyse de dépouille** colore chaque face selon son inclinaison par rapport à la direction d'ouverture du moule (le **tirage**).

## Activer l'analyse

1. Ouvrez l'onglet {{ui:Évaluer}} et cliquez sur {{ui:Analyse de dépouille}} dans le groupe Inspecter. (Dans la disposition classique, ouvrez {{ui:Vues}} et choisissez-la.)
2. Réglez le **Tirage** : la direction d'ouverture du moule, selon X, Y ou Z dans un sens ou l'autre, ou **Perpendiculaire à une face choisie** : appuyez sur {{ui:Choisir une face}} et cliquez sur une face plane de la pièce.
3. Réglez la **Dépouille minimale**, en degrés : l'inclinaison minimale dont votre procédé a besoin (souvent de 1° à 3°).

La pièce est colorée :

| Couleur | Signifie |
|---|---|
| Vert : **Dépouille positive** | Inclinée vers le tirage d'au moins le minimum : se démoule de cette moitié du moule |
| Ocre : **Dépouille nécessaire** | Dans le minimum dans les deux sens, comme une paroi verticale : ajoutez de la dépouille ici |
| Rouge : **Dépouille négative** | Inclinée à l'opposé du tirage d'au moins le minimum : se démoule de l'autre moitié du moule, ou constitue une contre-dépouille si la pièce doit sortir d'une seule moitié |

La part de la surface totale de la pièce pour chaque classe est affichée à côté. **Inverser le tirage** regarde depuis l'autre moitié du moule : le vert et le rouge s'échangent.

Les faces courbes sont jugées point par point, donc un cylindre couché en travers du tirage montre une bande à renforcer sur ses flancs.

Les couleurs suivent la pièce à mesure que vous la modifiez. {{key:Esc}} ou {{ui:Fermer}} désactive l'analyse ; rien n'est enregistré dans la pièce.

:::tip
Pour ajouter de la dépouille, utilisez la fonction {{ui:Dépouille}} sur les faces ocre (voir [Balayage, lissage et dépouille](topic:sweep-loft-draft)), puis vérifiez à nouveau.
:::

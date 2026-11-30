---
title: Projetar um elemento do BimCraft e salvá-lo de volta
summary: Uma peça enviada do BimCraft abre com o edifício ao redor, em cinza e somente leitura. Altere-a e depois salve-a de volta para que o BimCraft possa aceitar a nova forma.
keywords: bimcraft, sólido, extrusão, csg, bim, elemento, enviar, salvar de volta, link, edifício, contexto, vizinhos, apoio, suporte, cantoneira, ifc, aceitar
from: b4c6904f
---

## O que você vai fazer

Trabalhar em uma peça que veio de um modelo do BimCraft, no seu lugar no edifício, e enviar a nova forma de volta para casa.

## Passos

1. No BimCraft, escolha um elemento e escolha {{ui:Links da peça}} › {{ui:Enviar para o PartCraft}}. O PartCraft o abre como uma nova peça. A barra de status diz que é um elemento BIM.
2. Os elementos ao redor (a até 3 m) são desenhados em cinza. Eles estão ali para servir de referência no projeto. Você não pode selecioná-los nem alterá-los, e eles não são salvos no arquivo da peça.
3. Altere a peça como qualquer outra: recorte, adicione, fure, espelhe. A origem e os eixos são os do próprio elemento, portanto a peça volta ao lugar onde estava.
4. Escolha {{ui:Arquivo}} › {{ui:Exportar}} › {{ui:Salvar de volta no BimCraft}}. A barra de status diz qual revisão você enviou.
5. No BimCraft, o elemento aparece como alterado até que a pessoa de lá o aceite.

## O que você deve ver

- A peça mantém o seu link no arquivo. Ao abri-la depois, a barra de status ainda diz que é um elemento BIM. O edifício cinza volta enquanto o navegador ainda tiver o pacote com o qual foi enviado.
- Salvar de volta de novo envia a revisão 2, 3 e assim por diante. O BimCraft mantém a mais recente.

## Bom saber

- A forma sempre volta como malha em milímetros, nos eixos do próprio elemento. Quando o elemento era um prisma reto e você só adicionou extrusões e furos, o histórico da peça também vai, como sólidos: o BimCraft pode então manter o elemento como uma extrusão com cada recurso adicionado ou cortado. A barra de status diz o que foi enviado.
- Arredondamentos, chanfros, matrizes, espelhamentos, revoluções e o restante permanecem no PartCraft, e a forma vai somente como malha.
- {{ui:Salvar de volta no BimCraft}} não faz nada para uma peça que não veio do BimCraft.
- Uma peça sem sólido ainda não tem o que enviar.
- Os dois aplicativos devem estar abertos no mesmo navegador: nada é enviado, as duas páginas passam o elemento entre elas.

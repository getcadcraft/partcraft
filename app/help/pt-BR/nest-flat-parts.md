---
title: Encaixar peças planas em chapas
summary: Disponha peças planas em chapas ou em um rolo com o mínimo de desperdício que o PartCraft consegue encontrar, nunca mais perto do que o espaçamento que você define, e salve o layout como DXF para laser, plasma, jato d'água ou router.
keywords: encaixe, encaixar, chapa, placa, rolo, laser, plasma, jato d'água, router, corte, aproveitamento, uso de material, sucata, desperdício, espaçamento, kerf, fibra, direção da laminação, dxf, planificação, contornos
from: d63b67d8
---

**Encaixe** dispõe muitas peças planas em uma chapa de modo que sobre o mínimo possível de material. O PartCraft coloca as peças uma a uma, cada uma onde mantém o comprimento usado da chapa o menor possível, testa várias ordens e giros em poucos segundos, e mantém o melhor. Peças podem se encaixar nos furos umas das outras e na concavidade de um L ou de um U.

## Abrir

- {{ui:Exportar}} › {{ui:Encaixar peças planas em chapas…}} o abre com a planificação da peça, ou — em uma montagem — com a planificação de cada peça de chapa metálica, tantas quantas forem as cópias.
- Em uma peça de chapa metálica, {{ui:Planificar}} e depois {{ui:Encaixar em chapas…}} sob a planificação.
- {{ui:Adicionar contornos de um DXF…}} adiciona cada contorno fechado de um arquivo DXF como uma peça: um desenho do CadCraft salvo como DXF, ou um arquivo do próprio software da sua cortadora. Um contorno dentro de outro é um furo nele. Linhas e arcos que se unem ponta a ponta contam como um contorno. Arquivos em polegadas, centímetros ou metros são convertidos para milímetros.

:::note
Peças de chapa metálica são planificadas como descrito em [Chapa metálica](topic:sheet-metal). Contornos de um arquivo DXF também funcionam.
:::

## Configure

Para cada peça, informe **quantas** você precisa e o seu **sentido de fibra**: {{ui:Qualquer direção}}, {{ui:Ao longo da chapa (como desenhada)}} para chapa escovada ou laminada que deve correr em um sentido, ou {{ui:Atravessada na chapa}}.

Em **Chapas**:

- **Estoque**: {{ui:Chapas}} de um dado comprimento e largura (e quantas você tem; 0 = quantas forem necessárias), ou {{ui:Um rolo}} de uma dada largura, do comprimento que for preciso.
- **Margem da borda** é mantida livre em cada borda da chapa (para grampos, ou uma borda irregular).
- **Espaço entre peças** é a menor distância entre duas linhas de corte: pelo menos o kerf da sua cortadora, mais o que o material exigir.
- **Giros**: os ângulos em que uma peça pode ser girada, a cada 90° por padrão. Menos giros rodam mais rápido; mais podem aproveitar melhor a chapa.
- **Peças podem ser viradas** permite que uma peça seja colocada de cabeça para baixo. Deixe desligado para chapa metálica: uma planificação virada dobra para o outro lado.

Pressione {{ui:Encaixar}}. A pré-visualização mostra cada chapa; os dados informam quantas chapas (ou quanto do rolo) foram usadas e quanto do material as peças ocupam. Qualquer coisa que não coube é indicada pelo nome.

## Salve

{{ui:Salvar DXF}} grava o layout como DXF (R12, milímetros), uma chapa abaixo da outra: os contornos das chapas na camada SHEET, as peças na PARTS (arcos mantidos como arcos), e o nome de cada peça na LABELS.

:::tip
Misturar várias peças geralmente encaixa melhor do que muitas cópias de uma só: peças pequenas preenchem os vãos entre as grandes.
:::

## Corte as chapas (G-code)

**Exportar › Chapas encaixadas para G-code** lê um DXF encaixado (este, ou as chapas do complemento Armários no CadCraft) e gera um programa por chapa pelo pós-processador que você escolher: furos e recortes primeiro, depois os contornos, cada um cortado a raio da ferramenta para fora da peça, através da chapa e mais 1 mm, com talas se você pedir. A lista de pós-processadores são os embutidos mais os do seu estudo de Fabricação. Verifique cada programa em um simulador antes de executá-lo: furação e bolsões não são feitos.

## O que verificar

O PartCraft verifica cada layout de novo com as formas reais (não a grade com que pesquisou): nenhum par de peças mais próximo que o espaçamento, nada nas margens. Ele não planeja o corte: entradas de corte, a ordem de corte, cortar arestas compartilhadas uma vez e manter a sobra da chapa são trabalho do software da sua cortadora. Confira o DXF ali antes de cortar.

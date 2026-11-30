---
title: Enviar um desenho para um laser
summary: Escolha o que cada camada faz (cortar, gravar a traço, gravar, preencher, imagem), visualize os movimentos da cabeça, salve o G-code de modo laser GRBL ou envie-o pelo navegador depois de enquadrar o trabalho.
keywords: laser, cortadora a laser, gravadora a laser, GRBL, G-code, gravar, preencher, dithering, gravação de imagem, marcar, cortar, Web Serial, Linux, enquadrar o trabalho, potência, velocidade, passadas
from: 1c17cd17
---

O painel {{ui:Laser}} transforma as camadas de um desenho em um programa para um laser que roda GRBL (a maioria dos controladores amadores e de pequenas oficinas, diodo ou CO2). No PartCraft, escolha {{ui:Exportar}} › {{ui:Programa de laser…}}, depois {{ui:Adicionar contornos de um DXF…}}: os contornos e furos entram na camada CUT. As planificações de peças de chapa metálica também entram, com suas linhas de dobra na camada BEND (veja [Chapa metálica](topic:sheet-metal)). As configurações são salvas no arquivo da peça ou da montagem.

:::warning
Teste cada configuração em sucata primeiro, use óculos de proteção adequados ao seu laser, mantenha a tampa fechada onde houver uma, e nunca deixe um laser ligado sem vigilância. Os números com que uma camada começa são provisórios, não recomendações para nenhum material.
:::

## Escolha o que cada camada faz

Cada camada do desenho é uma linha. {{ui:Faz}} a define como **Cortar**, **Marcar**, **Gravar linhas**, **Preencher formas**, **Gravar imagem** ou **Não enviar**, com uma {{ui:Potência %}}, uma {{ui:Velocidade mm/min}} e um número de {{ui:Passadas}}.

- **Preencher** queima o interior de formas fechadas em linhas, espaçadas de {{ui:Espaçamento entre linhas}}, em um {{ui:Ângulo}}, nas duas direções ou em uma só, com uma sobra para que a cabeça esteja em velocidade quando o laser ligar; a hachura cruzada acrescenta uma segunda passada a 90°. Uma forma com um furo fica aberta no furo.
- **Gravar imagem** transforma uma imagem em pontos (Floyd–Steinberg, Atkinson, ordenado, ou simples preto e branco em um limiar) ou, com *Níveis de cinza*, em potência variável.
- Ordem: imagens e preenchimentos primeiro, depois gravação de linhas, depois marcações, depois cortes, para que uma peça já cortada não se mova enquanto é gravada. Dentro de uma camada, os caminhos percorrem **de dentro para fora** (um furo antes da placa em que está), sempre o mais próximo a seguir.

## Visualize, depois salve

A visualização desenha o que a cabeça faz: linhas de queima em cor, movimentos rápidos em cinza, e uma caixa verde em volta de tudo que queima. Abaixo estão o tamanho, o comprimento de queima e uma estimativa de tempo (sem aceleração; uma máquina real leva mais tempo). {{ui:Salvar G-code…}} grava o G-code de modo laser GRBL: `$32=1`, `M4` (ou `M3`) com valores S, movimentos `G0` e `G1`, `M5` no final. X0 Y0 é o canto inferior esquerdo do trabalho, a não ser que você escolha a origem do desenho: defina o zero de trabalho da sua máquina ali. O G-code segue o modo laser documentado do GRBL; ainda não foi testado em um laser real.

## Enviar pelo navegador

No Chrome e no Edge, {{ui:Conectar…}} pede que você escolha a porta USB do laser. Nada conecta nem envia até que você pressione um botão. Pressione {{ui:Enquadrar o trabalho}} primeiro: a cabeça percorre a caixa do trabalho com o laser **desligado** (ou na potência baixa que você definir para um ponteiro), para que você veja onde ele vai queimar. Só então {{ui:Enviar trabalho}} fica disponível, e ele se desativa de novo se você alterar qualquer coisa. {{ui:Pausar}} mantém a cabeça parada, {{ui:Parar}} também a mantém, reinicia o controlador (o laser desliga) e envia `M5`. Onde o Web Serial não existe (Firefox, Safari, e o CadCraft Studio, cuja visualização web ainda não o tem), salve o G-code e envie-o com o programa do próprio laser.

## Ainda não implementado

Formatos de outros controladores (Ruida, lasers Marlin, arquivos de fabricantes), abas e entradas de corte, compensação de kerf, bibliotecas de materiais, eixos rotativos e Z, alinhamento por câmera.

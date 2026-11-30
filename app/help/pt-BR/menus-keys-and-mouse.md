---
title: Menus, teclas e mouse
summary: Escolha um estilo de menu que combine com a forma como você já trabalha, dê a qualquer comando a sua própria tecla, mova comandos entre abas da faixa de opções, e defina o que a roda e cada botão do mouse fazem na vista 3D.
keywords: estilo de menu, menus, faixa de opções, barra de ferramentas, árvore de recursos, atalhos de teclado, teclas de atalho, teclas, personalizar, remapear, redefinir, mouse, roda, inverter, sentido do zoom, botão do meio, orbitar, mover, exportar, importar, trocar, familiar
from: f92b40e5
---

Os comandos do PartCraft são os mesmos qualquer que seja o caminho para eles. Um **estilo de menu** decide apenas onde eles ficam na tela, como são chamados ali e quais teclas os executam. Escolha um em {{ui:Configurações}} ({{key:Mod+,}}) › {{ui:PartCraft}} › {{ui:Menus, teclas e mouse}}; a mudança é imediata, e este navegador a lembra.

## Os dois estilos

| Estilo | O que você obtém |
|---|---|
| {{ui:PartCraft}} | A barra de ferramentas do próprio PartCraft: Arquivo, Editar, Exibir, o seletor de ambiente, depois Esboço, Recursos, Desenho e Montagem (ou as ferramentas do ambiente em que você está). Teclas {{key:S}} esboço, {{key:F}} ajustar, {{key:M}} medir, {{key:X}} vista de corte. O início. |
| {{ui:Árvore de recursos}} | Uma faixa de opções organizada como os programas de CAD mecânico baseados em recursos organizam as suas: um menu {{ui:Arquivo}} (com todas as exportações), botões rápidos, e as abas {{ui:Recursos}}, {{ui:Esboço}}, {{ui:Superfícies}}, {{ui:Avaliar}}, {{ui:Desenho}}, {{ui:Montagem}}, {{ui:Estudos}} (os ambientes e suas ferramentas), {{ui:Illustrate}} (as ferramentas manuais do ambiente Illustrate; suas ferramentas mudam para Illustrate primeiro) e {{ui:Vista}}. {{ui:Recursos}} começa com {{ui:Esboço}}, já que uma peça começa com um esboço. Teclas extras: {{key:E}} extrudar, {{key:H}} furo, e {{key:V}} seguido de uma letra para uma vista: {{key:V}} {{key:F}} frontal, {{key:V}} {{key:B}} traseira, {{key:V}} {{key:T}} superior, {{key:V}} {{key:O}} inferior, {{key:V}} {{key:R}} direita, {{key:V}} {{key:L}} esquerda, {{key:V}} {{key:I}} isométrica, {{key:V}} {{key:N}} normal a. Na vista 3D, o botão do meio orbita, {{key:Shift}} com o botão do meio move a vista, o botão direito move a vista e o botão esquerdo apenas escolhe. |

Todo estilo mantém {{key:Mod+Z}}, {{key:Mod+Y}}, {{key:Mod+S}}, {{key:Mod+O}}, {{key:Mod+C}}, {{key:Mod+X}}, {{key:Mod+V}}, {{key:Mod+D}} e {{key:Mod+A}}.

Uma ferramenta de outro ambiente troca para ele primeiro; uma ferramenta de Projeto escolhida em outro ambiente volta primeiro ao Projeto. As ferramentas de esboço esperam por um esboço, as de desenho pela folha de desenho, as de montagem por uma montagem: a barra de status diz o que fazer primeiro.

:::tip
Dentro de um esboço, na folha de desenho, em uma montagem e nos outros ambientes, as letras mantêm o seu próprio significado ali ({{key:L}} linha, {{key:R}} retângulo, {{key:J}} junta …) em todos os estilos. {{key:Delete}}, {{key:Esc}}, {{key:Enter}}, {{key:Tab}}, {{key:Space}} e as setas sempre mantêm os seus. Uma tecla do layout próprio do PartCraft que o seu estilo deu a outro comando não faz nada, e a barra de status diz para onde foi o seu comando.
:::

## Faça do seu jeito

1. Escolha o estilo mais próximo do que você quer, depois clique em {{ui:Personalizar…}}.
2. Em {{ui:Teclas e menus}}, encontre um comando (a caixa de busca ajuda). {{ui:Adicionar uma tecla}} e pressione a tecla, ou duas teclas em sequência. Clique em uma tecla para removê-la.
3. Com a faixa de opções, {{ui:Onde fica}} move o comando para outra aba e painel, para o menu {{ui:Arquivo}}, ou para {{ui:Somente teclas}}.
4. Em {{ui:Mouse}}, defina a roda, os botões que movem um esboço, e o que cada botão faz na vista 3D.
5. Dê um nome e clique em {{ui:Salvar}}.

Salvar um estilo embutido cria a sua própria cópia ("Minha Árvore de recursos"); o embutido nunca muda. Uma tecla dada a dois comandos, ou uma que executaria antes que uma tecla de dois caracteres pudesse ser digitada, aparece em vermelho e precisa ser corrigida antes de salvar.

## Mouse

- **Roda do mouse**: {{ui:Rolar para cima aproxima}} (o início) ou {{ui:Rolar para cima afasta}}, e a velocidade. Um pinça no trackpad sempre aproxima no sentido em que os dedos se movem.
- **Mover o esboço com**: o botão do meio, o botão direito, ou ambos. Um clique direito em um esboço ainda encerra a etapa da ferramenta.
- **Arrastar na vista 3D**: {{ui:O de cada vista}} mantém a configuração do PartCraft ({{ui:Configurações}} › {{ui:PartCraft}}: o esquerdo orbita, ou o do meio orbita). Ou defina cada botão para orbitar, mover, aproximar ou nada; {{key:Shift}} com o botão de orbitar move a vista. Um clique sem arrastar ainda escolhe.

## Leve com você

{{ui:Exportar}} salva o estilo em uso como um pequeno arquivo `.ccinput.json`; {{ui:Importar…}} adiciona um, de outro computador ou de um colega. Um arquivo importado só pode apontar para os comandos do próprio PartCraft: o que houver além disso é deixado de fora e contado na barra de status. {{ui:Excluir este estilo}} remove um dos seus.

:::note
Essas configurações ficam neste navegador. {{ui:Usar este estilo em todos os aplicativos}} sob os cartões de estilo faz com que todo aplicativo abra no estilo correspondente (a própria barra de ferramentas, ou uma faixa de opções), com as alterações que você fez em cada um. Escolher outro estilo em um aplicativo altera somente esse aplicativo.
:::

Relacionados: [Teclas e mouse](topic:keyboard) · [Configurações do PartCraft](topic:settings) · [Vindo de outro modelador paramétrico](topic:coming-from)

---
title: Menus, teclas e mouse
summary: Escolha um estilo de menu que combine com o seu jeito de trabalhar, dê a qualquer comando a sua própria tecla, mova comandos entre as abas da faixa e defina o que a roda e cada botão do mouse fazem na vista 3D.
keywords: estilo de menu, menus, faixa, barra de ferramentas, árvore de recursos, atalhos de teclado, teclas de atalho, teclas, personalizar, redefinir atalho, mouse, roda, inverter, sentido do zoom, botão do meio, orbitar, deslocar, exportar, importar, troca, familiar
from: 9ac89281
---

Os comandos do PartCraft são os mesmos, não importa por onde você os acesse. Um **estilo de menu** só decide onde eles ficam na tela, como são chamados ali e quais teclas os executam. Escolha um em {{ui:Configurações}} ({{key:Mod+,}}) › {{ui:PartCraft}} › {{ui:Menus, teclas e mouse}}; a mudança é imediata, e este navegador lembra dela.

## Os dois estilos

| Estilo | O que você obtém |
|---|---|
| {{ui:PartCraft}} | A barra de ferramentas própria do PartCraft: Arquivo, Editar, Exibir, o seletor de ambientes, depois Esboço, Recursos, Desenho e Montagem (ou as ferramentas do ambiente em que você está). Teclas {{key:S}} esboço, {{key:F}} ajustar, {{key:M}} medir, {{key:X}} vista em corte. O início. |
| {{ui:Árvore de recursos}} | Uma faixa organizada como a dos programas de CAD mecânico baseados em recursos: um menu {{ui:Arquivo}} (com todas as exportações), botões rápidos e as abas {{ui:Recursos}}, {{ui:Esboço}}, {{ui:Superfícies}}, {{ui:Avaliar}}, {{ui:Desenho}}, {{ui:Montagem}}, {{ui:Estudos}} (os ambientes e as suas ferramentas), {{ui:Illustrate}} (as ferramentas manuais do ambiente Illustrate; as suas ferramentas trocam para Illustrate primeiro) e {{ui:Exibir}}. {{ui:Recursos}} começa com {{ui:Esboço}}, já que uma peça começa com um esboço. Teclas extras: {{key:E}} extrudar, {{key:H}} furo, e {{key:V}} seguida de uma letra para uma vista: {{key:V}} {{key:F}} frontal, {{key:V}} {{key:B}} traseira, {{key:V}} {{key:T}} superior, {{key:V}} {{key:O}} inferior, {{key:V}} {{key:R}} direita, {{key:V}} {{key:L}} esquerda, {{key:V}} {{key:I}} isométrica, {{key:V}} {{key:N}} normal a. Na vista 3D, o botão do meio orbita, {{key:Shift}} com o botão do meio desloca, o botão direito desloca e o botão esquerdo só seleciona. |

Todo estilo mantém {{key:Mod+Z}}, {{key:Mod+Y}}, {{key:Mod+S}}, {{key:Mod+O}}, {{key:Mod+C}}, {{key:Mod+X}}, {{key:Mod+V}}, {{key:Mod+D}} e {{key:Mod+A}}.

Uma ferramenta de outro ambiente muda para ele primeiro; uma ferramenta de Projeto escolhida em outro ambiente volta antes para Projeto. As ferramentas de esboço esperam por um esboço, as de desenho pela folha de desenho, as de montagem por uma montagem: a barra de status diz o que fazer primeiro.

:::tip
Dentro de um esboço, na folha de desenho, em uma montagem e nos outros ambientes, as letras mantêm o próprio significado ali ({{key:L}} linha, {{key:R}} retângulo, {{key:J}} junta …) em todos os estilos. {{key:Delete}}, {{key:Esc}}, {{key:Enter}}, {{key:Tab}}, {{key:Space}} e as setas sempre mantêm os seus. Uma tecla do layout próprio do PartCraft que o seu estilo deu a outro comando não faz nada, e a barra de status diz para onde o seu comando foi.
:::

## Faça do seu jeito

1. Escolha o estilo mais próximo do que você quer e depois clique em {{ui:Personalizar…}}.
2. Em {{ui:Teclas e menus}}, encontre um comando (a caixa de busca ajuda). {{ui:Adicionar uma tecla}} e pressione a tecla, ou duas teclas em sequência. Clique em uma tecla para retirá-la.
3. Com a faixa, {{ui:Onde fica}} move o comando para outra aba e outro painel, para o menu {{ui:Arquivo}}, ou para {{ui:Só por teclas}}.
4. Em {{ui:Mouse}}, defina a roda, os botões que deslocam um esboço e o que cada botão faz na vista 3D.
5. Dê um nome e clique em {{ui:Salvar}}.

Salvar um estilo embutido cria a sua própria cópia ("Minha Árvore de recursos"); o embutido nunca muda. Uma tecla atribuída a dois comandos, ou uma que executaria antes que uma tecla de duas letras pudesse ser digitada, aparece em vermelho e precisa ser corrigida antes que você possa salvar.

## Mouse

- **Roda do mouse**: {{ui:Rolar para cima aproxima}} (o início) ou {{ui:Rolar para cima afasta}}, e a velocidade. Um pinçamento no trackpad sempre dá zoom no sentido em que os seus dedos se movem.
- **Deslocar o esboço com**: o botão do meio, o botão direito, ou ambos. Um clique com o botão direito em um esboço ainda encerra a etapa da ferramenta. Com o [menu de marcação](topic:marking-menu) opcional ligado, um clique com o botão direito que não se move abre um anel de comandos (uma ferramenta de esboço em execução ainda recebe o fim da sua etapa).
- **Arrastar na vista 3D**: {{ui:Próprio de cada vista}} mantém a configuração do PartCraft ({{ui:Configurações}} › {{ui:PartCraft}}: o esquerdo orbita, ou o do meio orbita). Ou defina cada botão para orbitar, deslocar, dar zoom ou nada; {{key:Shift}} com o botão de órbita desloca. Um clique sem arrastar ainda seleciona.

## Leve com você

{{ui:Exportar}} salva o estilo em uso como um pequeno arquivo `.ccinput.json`; {{ui:Importar…}} adiciona um, de outro computador ou de um colega. Um arquivo importado só pode apontar para os comandos do próprio PartCraft: qualquer outra coisa nele é deixada de fora e contada na barra de status. {{ui:Excluir este estilo}} remove um dos seus.

:::note
Estas configurações ficam neste navegador. {{ui:Usar este estilo em todos os aplicativos}}, sob os cartões de estilo, faz cada aplicativo abrir no estilo correspondente (a sua própria barra de ferramentas, ou uma faixa), com as alterações que você fez em cada um. Escolher outro estilo em um aplicativo altera só esse aplicativo.
:::

Relacionados: [Teclas e mouse](topic:keyboard) · [Configurações do PartCraft](topic:settings) · [Vindo de outro modelador paramétrico](topic:coming-from)

---
title: Fazer um desenho com vistas, corte e GD&T
summary: Abra a folha de desenho, adicione cortes, detalhes, vistas auxiliares, de quebra e de planificação, mova-as, use mais folhas, posicione símbolos GD&T, preencha a legenda e as revisões, e exporte o desenho como PDF.
keywords: corte alinhado, corte parcial, vista auxiliar, vista de quebra, vista quebrada, vista de planificação, primeiro diedro, terceiro diedro, retrato, paisagem, folhas, várias folhas, mover vista, alinhar vistas, vista traseira, copiar vista, tabela de furos, tabela de furação, posições dos furos, etiquetas, desenho, desenho 2D, folha, tamanho da folha, a4, a3, a2, a1, a0, ansi, legenda, revisão, quadro de revisão, número do desenho, material, pdf, vistas, ortográfico, isométrica, vista em corte, vista de detalhe, gd&t, referência, quadro de controle de forma, tolerância, posição, planeza, acabamento superficial, rugosidade, imprimir
from: cd3ac609
---

O PartCraft faz um desenho a partir da peça: vistas frontal, superior e direita, uma vista isométrica, dimensões gerais e uma legenda em uma folha de A4 a A0 ou ANSI A a E. Além disso, você pode adicionar quantos cortes e detalhes precisar, vistas auxiliares, de quebra e padrão, mais folhas e símbolos GD&T. O desenho se atualiza quando a peça muda, e suas vistas, folhas e configurações são salvas no arquivo da peça.

## Abrir a folha de desenho

1. Construa a peça. (Sem nada construído: "Construa um sólido primeiro, depois faça o desenho.")
2. Escolha {{ui:Desenho}} na barra de ferramentas.

A vista 3D é substituída pela folha. A barra de ferramentas mostra {{ui:Referência}}, {{ui:Quadro}}, {{ui:Acabamento}}, {{ui:Detalhe}}, {{ui:PDF}}, {{ui:Voltar}} e o menu {{ui:Adicionar vista}}, e o painel da direita tem o título **Desenho**. A barra de status diz como as vistas foram feitas: "Desenho (as curvas são desenhadas como facetas). Referência, Quadro e Acabamento posicionam GD&T em uma vista; o painel define um corte e uma vista de detalhe." As vistas são desenhadas a partir das facetas do kernel de malha, então as bordas redondas são pequenos trechos retos; arcos verdadeiros precisam de um kernel exato, que esta versão não tem.

Navegue pela folha: role a roda para aproximar, arraste com o botão direito ou do meio para mover, pressione {{key:F}} para ajustar a folha. Com a folha em foco, {{key:Plus}} e {{key:Minus}} aproximam e afastam, e {{key:Shift}} com as setas move a vista.

Escolha {{ui:Voltar}}, {{ui:Voltar ao modelo}} ou pressione {{key:Esc}} (com nada selecionado e nenhuma ferramenta ativa) para voltar ao modelo 3D.

## O que há na folha

- **A folha que você escolhe** (A3 paisagem, a não ser que você escolha outra), com uma borda e uma **legenda**: título, empresa, número do desenho, revisão, material, desenhado / verificado / aprovado por, data, escala, tamanho da folha, "Unidades: milímetros" com a projeção (terceiro ou primeiro diedro), o número da folha quando há mais de uma, e se as vistas são exatas ou facetadas.
- Um **quadro de revisões** no canto superior direito, assim que você adiciona uma revisão.
- **Vistas frontal, superior e direita**: no terceiro diedro, a vista superior fica acima da frontal e a vista direita à sua direita; no primeiro diedro, ficam abaixo e à esquerda. Arestas ocultas tracejadas.
- Uma **vista isométrica** onde houver espaço.
- **Dimensões gerais**: largura e altura na vista frontal, profundidade na vista superior.
- Suas **cotas**, chamadas de furos e linhas de centro, pelo menu {{ui:Cota}}: veja [Cotar um desenho, e mantê-lo com a peça](topic:drawing-dimensions), que também explica o que acontece quando a peça muda.
- Uma **escala** para as vistas principais da série ISO (1:1, 1:2, 1:5 … 2:1, 5:1, 10:1), escolhida para que caibam.

## Escolher o tamanho da folha

Na folha de desenho, com nada selecionado, escolha {{ui:Folha}} no painel da direita: **A4, A3, A2, A1, A0** (ISO 216) ou **ANSI A, B, C, D, E** (11 × 8,5 a 44 × 34 pol.). As vistas são redispostas na maior escala ISO que caiba, então uma folha maior pode mostrar a peça maior.

## Preencher a legenda

Os campos **Legenda** do painel da direita vão direto para a folha: {{ui:Título}}, {{ui:Desenho nº}}, {{ui:Revisão}}, {{ui:Empresa}}, {{ui:Desenhado por}}, {{ui:Verificado por}}, {{ui:Aprovado por}}, {{ui:Data}} (ano-mês-dia), {{ui:Tolerância geral}} e {{ui:Acabamento}} (os dois últimos são impressos logo acima da legenda). Digite em uma caixa e pressione {{key:Enter}} ou clique fora. Uma caixa vazia deixa sua célula em branco, exceto:

- **Título** mostra o nome da peça até que você digite um.
- **Data** mostra a data de hoje até que você digite uma.
- **Revisão** mostra a revisão mais nova da lista até que você digite uma.

**Material** vem da peça: clique em um espaço vazio do modelo, depois escolha {{ui:Material}} no painel da Peça. O mesmo material dá às propriedades de massa da {{ui:Medir}} a sua densidade.

## Adicionar revisões

Em **Revisões**, clique em {{ui:Adicionar revisão}}. Cada nova linha recebe a próxima letra (A, B, C …, depois de Z vem AA) e a data de hoje. Digite o que mudou e quem fez a alteração. {{ui:Excluir}} remove uma linha. O quadro de revisões no canto superior direito da folha as lista, da mais antiga para a mais nova, até 20.

O tamanho da folha, a legenda, as revisões e o material são salvos no arquivo da peça, e cada alteração é uma etapa de {{ui:Desfazer}}.

## Adicionar uma vista em corte

A peça é cortada por um plano e o corte é hachurado. Como as outras vistas, um corte é desenhado a partir de facetas, então as bordas redondas são pequenos trechos retos.

**O primeiro corte, pelo painel:**

1. No painel da direita, defina **Corte A-A** como **Da vista frontal**, **Da vista superior** ou **Da vista direita**.
2. O corte aparece na folha, hachurado onde a linha de corte atravessa material, com a linha de corte e suas setas "A" na vista de onde foi tirado.
3. Defina **Cortar em (mm)** para mover o plano de corte. Ele começa pelo meio da peça.

Defina **Corte A-A** de volta para **Nenhum** para removê-lo (as vistas tiradas dele também saem).

**Quantos mais precisar, desenhando a linha de corte:**

1. Escolha {{ui:Adicionar vista}}, depois {{ui:Vista em corte}}.
2. Clique em dois pontos em uma vista. Uma linha a poucos graus da horizontal ou da vertical fica exatamente nivelada ou vertical.
3. O novo corte (C-C, D-D …) é posicionado alinhado à vista de onde foi tirado, quando há espaço; caso contrário, em área livre.

Clique na nova vista para definir onde ela corta (**Cortar na altura (mm)** ou **Cortar na largura (mm)**, medidos como as coordenadas da própria peça nessa vista) ou marque **Olhar do outro lado**. Um corte pode ser tirado da frontal, superior, direita ou de qualquer vista padrão, em corte ou auxiliar.

## Adicionar um corte alinhado

Um corte alinhado tem uma linha de corte com uma dobra, para recursos que estão em ângulo entre si, como furos em volta de uma flange. A segunda perna é girada para ficar plana, então as duas pernas aparecem em seu comprimento real.

Escolha {{ui:Adicionar vista}}, depois {{ui:Corte alinhado}}, e clique em três pontos: uma extremidade, a dobra e a outra extremidade. As duas pernas devem dobrar menos de 90°.

## Adicionar vistas de detalhe

1. Escolha {{ui:Detalhe}} na barra de ferramentas. Para o primeiro você também pode definir **Detalhe B** no painel como a vista a ampliar.
2. Clique no centro da área a ampliar, nessa vista. Um círculo a marca, e a vista ampliada aparece com sua própria letra e escala, por exemplo "Detalhe B (2:1)".
3. Defina **Raio do detalhe (mm)** para o tamanho do círculo e **Escala do detalhe** para a ampliação: 2, 4, 5 ou 10 × a folha. As configurações do primeiro detalhe ficam no painel de Desenho; para os demais, clique na vista.

Escolha {{ui:Detalhe}} de novo para cada um seguinte. Um detalhe pode ser tirado de qualquer vista, exceto a isométrica, uma planificação ou outro detalhe.

## Adicionar uma vista auxiliar

Uma vista auxiliar olha de frente para uma aresta inclinada, então uma face inclinada mostra sua forma verdadeira. Escolha {{ui:Adicionar vista}}, depois {{ui:Vista auxiliar}}, e clique na aresta em uma vista. A nova vista é posicionada alinhada a essa vista, do lado de onde é vista, com uma seta e sua letra na aresta. **Olhar do outro lado** no seu painel a gira.

## Abrir um corte parcial

Um corte parcial abre uma janela redonda em uma vista para mostrar o que está dentro, sem uma vista separada.

1. Escolha {{ui:Adicionar vista}}, depois {{ui:Corte parcial}}, e clique no centro da área em uma vista.
2. Clique na vista para definir o meio da janela, **Raio do detalhe (mm)** e **Cortar até (mm)**: até onde, em direção ao observador, o material é mantido, medido ao longo da direção de visão. Começa pelo meio da peça.

A janela é hachurada onde corta material e tem uma borda ondulada. O pequeno x no painel a remove.

## Encurtar uma vista longa com uma quebra

1. Escolha {{ui:Adicionar vista}}, depois {{ui:Quebrar uma vista}}.
2. Clique onde começa a parte omitida, depois onde ela termina, na mesma vista. Dois cliques lado a lado omitem uma largura; um acima do outro, uma altura.

A vista é desenhada com um vão de 6 mm entre duas linhas em zigue-zague, e a escala da folha é escolhida para a vista mais curta. As cotas mantêm os tamanhos reais da peça. Uma quebra na vista frontal é levada para a vista superior (larguras) e para a vista direita (alturas) enquanto estiverem alinhadas com ela. Clique na vista para digitar o início e o fim exatos, ou para remover a quebra com o pequeno x. Uma vista pode ter várias quebras que não se sobreponham.

## Adicionar a planificação de uma peça de chapa metálica

Escolha {{ui:Adicionar vista}}, depois {{ui:Vista de planificação}}. A vista mostra o contorno plano com as linhas de dobra como linhas de traço e ponto, cada uma anotada com sua direção, ângulo e raio, e o tamanho total da planificação abaixo. É a mesma planificação de [Chapa metálica](topic:sheet-metal), então precisa de uma peça de chapa metálica; quando a planificação não pode ser feita, o desenho diz por quê e não desenha planificação.

## Adicionar outras vistas

No painel de Desenho, **Adicionar uma vista** coloca uma vista frontal, traseira, esquerda, direita, superior, inferior ou isométrica na folha mostrada. Use-o para montar outras folhas.

## Mover, alinhar e remover vistas

- **Arraste** uma vista para movê-la. Clique nela para selecioná-la; as setas então a movem 1 mm, e {{key:Delete}} a remove (com as vistas feitas a partir dela). {{ui:Desfazer}} a traz de volta.
- Uma **vista projetada** (superior e direita a partir da frontal; uma vista de corte ou auxiliar a partir da vista de onde foi tirada) só se move ao longo da sua linha de projeção, e mover a vista-mãe a leva junto. No painel da vista, **Alinhar** pode quebrar isso (**Não alinhada**), restaurá-lo (**Projetada de …**), ou definir a vista **Nivelada com** ou **Acima ou abaixo de** outra vista.
- **Escala da vista** dá a uma vista sua própria escala, escrita abaixo dela. **Centro horizontal (mm)** e **Centro vertical (mm)** a posicionam exatamente.
- Uma vista principal que você excluiu aparece no painel como removida, com **Mostrar** para trazê-la de volta.

## Usar mais de uma folha

- Escolha {{ui:Adicionar folha}} (no painel ou no menu {{ui:Adicionar vista}}). **Exibindo** escolhe a folha em que você está trabalhando.
- Cada folha tem seu próprio **tamanho de folha**, **orientação** (paisagem ou retrato) e **escala da folha**.
- Selecione uma vista e use **Na folha** para movê-la, ou **Copiar para** para colocar uma segunda cópia em uma folha (a mesma folha também serve). Uma cópia de um corte ou detalhe mantém sua letra: é a mesma vista mostrada de novo, e você pode dar a ela sua própria escala.
- {{ui:Excluir folha}} remove uma folha; suas vistas voltam para a folha 1.

## Projeção no primeiro diedro

Defina **Projeção** como **Primeiro diedro** no painel. As mesmas vistas são desenhadas, posicionadas do outro lado: a vista superior abaixo da frontal, a vista direita à sua esquerda. As vistas que você arrastou são redispostas. A configuração vale para o desenho inteiro, e a legenda informa qual é.

## Adicionar uma tabela de furos

Uma tabela de furos lista as posições dos furos da peça, para furação ou CNC: escolha **Tabela de furos** › **Da vista superior** (ou frontal, ou direita) no painel.

- Cada furo visto de frente nessa vista recebe uma etiqueta ao lado: **A1**, **A2** … para o primeiro tamanho, **B1** … para o seguinte.
- A tabela lista cada etiqueta, seu **X** e **Y** em milímetros, e seu tamanho: "Ø14 PASSANTE", "Ø6,6 × 10 PROFUNDO", um rebaixo ou escareado, ou a chamada de rosca de um furo roscado.
- X e Y são medidos a partir do canto inferior esquerdo do contorno da vista, marcado **X0 Y0** na folha.
- Furos feitos por matrizes são incluídos. Furos que não estão perpendiculares à vista são contados no painel e ficam de fora da tabela.

A tabela vai para uma área livre da folha e para o PDF.

## Posicionar símbolos GD&T e de acabamento superficial

1. Escolha {{ui:Referência}}, {{ui:Quadro}} (um quadro de controle de forma) ou {{ui:Acabamento}} (um símbolo de acabamento superficial).
2. Clique no ponto de uma vista onde ele se prende. Ele se encaixa na linha desenhada mais próxima, a até 2,5 mm. Um símbolo colocado em um canto, uma aresta ou uma aresta arredondada se mantém preso a ela e se move junto quando a peça muda.
3. O símbolo aparece com uma linha de chamada, selecionado, e o painel da direita mostra suas configurações.

Arraste um símbolo para movê-lo; sua linha de chamada permanece no ponto. Com um símbolo selecionado, as setas o deslocam 1 mm. {{key:Delete}} ou {{key:Backspace}} (ou {{ui:Excluir}} no painel) o remove; {{ui:Concluir}} ou {{key:Esc}} o desseleciona. Toda alteração fica na lista de desfazer.

### Referência

**Letra**: de A a Z, sem I, O e Q (são lidos como 1, 0 e O). Cada nova referência recebe a próxima letra livre.

### Quadro de controle de forma

| Configuração | Opções |
|---|---|
| **Tolerância** | Retilineidade, Planeza, Circularidade, Cilindricidade, Perfil de uma linha, Perfil de uma superfície, Perpendicularidade, Angularidade, Paralelismo, Posição, Concentricidade e Simetria (ambas removidas na Y14.5-2018, e marcadas como tal), Batimento circular, Batimento total |
| **Zona (mm)** | O valor da tolerância, padrão 0,1 |
| **Zona de diâmetro (⌀)** | Para características com zona cilíndrica; ligado por padrão em Posição |
| **Material** | RFS (nenhum), MMC (Ⓜ), LMC (Ⓛ), onde a característica permite |
| **Referência primária / secundária / terciária** | Até três letras de referência, cada uma com um **modificador …** (MMB, LMB) onde permitido |

O PartCraft verifica o quadro contra as regras da ASME Y14.5 e diz o que está errado no topo do painel, por exemplo "Planeza é uma tolerância de forma: não recebe referências." ou "Posição precisa de pelo menos uma referência." A linha **Lê-se** explica o quadro por extenso.

### Acabamento superficial

| Configuração | Opções | Padrão |
|---|---|---|
| **Ra (µm)** | Média de rugosidade | 1,6 |
| **Processo** | qualquer processo, usinado, sem remoção de material | usinado |
| **Nota** | Até 40 caracteres, como um sentido de textura ou um processo | |
| **Valor de rugosidade**, **Sentido da textura superficial**, **Sobremetal de usinagem** | Ra ou Rz; o símbolo do sentido; uma sobra em mm | Ra, não informado, nenhum |

Símbolos são copiados e colados ({{key:Ctrl+C}}, {{key:Ctrl+V}}). Notas, notas com linha de chamada, tabelas, hachuras, imagens, símbolos de solda e linhas livres ficam no menu {{ui:Anotar}}: [Notas, tabelas, hachuras, imagens e símbolos](topic:drawing-notes). Marcas de revisão e Emitir revisão: [Desenhos de montagem e revisões](topic:assembly-drawing).

Com nada selecionado, o painel lista **Notas na folha**, cada uma com **Selecionar**.

## Exportar o PDF

Escolha {{ui:PDF}} na barra de ferramentas, {{ui:Exportar PDF}} no painel, ou {{ui:Exportar}}, depois {{ui:Desenho (PDF): vistas, corte, detalhe, GD&T}} a partir do modelo. O PDF é baixado como `<nome da peça> - desenho.pdf`, com uma página para cada folha, cada uma no seu próprio tamanho, e a barra de status lista o que há em cada uma.

Imprima em "Tamanho real", em papel do tamanho da folha, para manter a escala correta.

## Limites

| Ainda não implementado | Faça isto hoje |
|---|---|
| Cotas ordenadas e de comprimento de arco posicionadas por clique, e tabelas de ajuste integradas | Veja os limites em [Cotar um desenho](topic:drawing-dimensions) |
| Uma vista pictórica em perspectiva; uma linha de corte com mais de uma dobra ou com degraus (corte com deslocamento); uma área de corte parcial de forma diferente de um círculo | Use dois cortes ou duas janelas de corte parcial |
| Arcos verdadeiros em vistas com o kernel de malha | As vistas são desenhadas a partir das facetas |
| Fontes em itálico ou outras nas notas da folha, preenchimentos sólidos, e exportação DWG ou DXF das notas e tabelas da folha | Exporte o PDF |

Caracteres fora do conjunto da Europa Ocidental são impressos como "?" (o PDF usa a Helvetica interna do leitor). Os símbolos GD&T são desenhados como linhas, então são impressos em qualquer leitor. Um arquivo de peça com vistas ou folhas adicionadas foi feito para esta versão ou posterior: um PartCraft mais antigo não as mostra.

## Deixar a folha fazer

- **Folha › Automático** escolhe o papel para você: a maior escala padrão até 1:1, na menor folha de tamanho A que comporte as vistas nessa escala (a lista mostra qual foi escolhida).
- **Cotar os furos** cota os furos na vista que os vê de frente na maior parte: uma marca de centro em cada um, uma chamada por tamanho ("2× Ø6 PASSANTE" com uma linha de chamada), e suas posições medidas a partir do canto inferior esquerdo da vista. As dimensões gerais de largura, altura e profundidade estão lá, a não ser que você desmarque {{ui:Dimensões gerais desenhadas pela folha}}.

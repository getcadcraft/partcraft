---
title: Desenhe seu primeiro esboço
summary: Abra um esboço em um plano ou em uma face plana, desenhe linhas, retângulos, círculos, arcos, pontos e linhas de centro, arredonde um canto, selecione, arraste e exclua.
keywords: esboço, desenhar, linha, retângulo, círculo, arco, ponto, linha de centro, construção, arredondamento, arredondamento de esboço, arredondar canto, encaixe, selecionar, janela, arrastar, perfil
from: d9b6e317
---

Todo sólido começa como um esboço: um desenho plano sobre um plano. Este passo a passo cobre as ferramentas de desenho. Amarrar o esboço com relações e cotas está em [Definir totalmente um esboço com relações e cotas](topic:relations-dimensions).

## Iniciar um esboço

Você pode esboçar em um plano base ou em qualquer face plana da peça.

1. Escolha onde esboçar:
   - um plano base: clique em **Plano frontal**, **Plano superior** ou **Plano direito** no histórico, ou clique no plano na vista;
   - uma face plana: clique na face na vista. A face inteira fica destacada.
2. Escolha {{ui:Esboço}} na barra de ferramentas ou pressione {{key:S}}. (Com uma face escolhida você também pode escolher {{ui:Esboço nesta face}} no painel da direita; com um plano, {{ui:Esboçar nele}}.)

A vista gira para ficar de frente para o plano, as ferramentas de esboço aparecem na barra de ferramentas, e a ferramenta Linha fica pronta. Se você pressionar {{ui:Esboço}} com nada escolhido, os planos base aparecem e a barra de status diz "Clique em um plano ou em uma face plana para esboçar. Esc para."

:::note
Uma face curva não pode receber um esboço: "Essa face é curva. Escolha uma face plana ou um plano para esboçar."
:::

**Um esboço em uma face segue essa face.** Se a face foi criada por uma aresta de esboço ou pela extremidade de uma extrusão, o novo esboço se move quando o recurso muda (um bolsão mais fundo leva consigo o esboço do seu fundo). Se o painel disser que a face está "Fixa onde foi escolhida", o esboço permanece onde a face está agora.

## As ferramentas de desenho

Cada ferramenta tem um botão na barra e uma tecla. Escolha o mesmo botão de novo, pressione {{key:S}}, ou pressione {{key:Esc}} para voltar a Selecionar.

| Ferramenta | Tecla | Como desenhar |
|---|---|---|
| {{ui:Linha}} | {{key:L}} | Clique no início, depois clique em cada próximo ponto. As linhas se encadeiam ponta a ponta. Termine a cadeia com {{key:Esc}}, {{key:Enter}}, um clique direito ou um clique duplo. Clicar em um ponto existente também a termina |
| {{ui:Retângulo}} | {{key:R}} | Clique em um canto, depois no canto oposto. Você obtém quatro linhas unidas nos cantos, duas horizontais e duas verticais |
| {{ui:Círculo}} | {{key:C}} | Clique no centro, depois em um ponto da circunferência |
| {{ui:Arco}} | {{key:A}} | Clique no centro, depois no início, depois no fim. O arco percorre o sentido em que você move o ponteiro em volta do centro |
| {{ui:Ponto}} | {{key:P}} | Clique. Um ponto sozinho marca o centro de um furo para {{ui:Furo}} |
| {{ui:Linha de centro}} | {{key:N}} | Como uma linha, um segmento por vez. Desenhada tracejada; é geometria de construção, usada como eixo de revolução ou referência |
| {{ui:Arredondamento}} | {{key:F}} | Clique em um canto onde duas linhas se encontram, digite o raio, pressione {{key:Enter}} |
| {{ui:Spline}} | {{key:B}} | Clique nos pontos por onde a curva passa; {{key:Enter}} termina, um clique no primeiro ponto a fecha. Veja [Splines, aparar, deslocar e outras ferramentas de esboço](topic:sketch-tools) |
| {{ui:Aparar}} | {{key:T}} | Clique no trecho de uma curva a remover, até os cruzamentos mais próximos |
| {{ui:Cota}} | {{key:D}} | Veja [Definir totalmente um esboço com relações e cotas](topic:relations-dimensions) |

Enquanto você desenha, uma pequena caixa ao lado do ponteiro mostra o comprimento, o tamanho, o diâmetro ou o raio.

### Digite o tamanho enquanto desenha

Depois do primeiro clique de uma linha, retângulo, círculo ou arco, você pode digitar o tamanho em vez de clicá-lo. Digitar um número abre a caixa ao lado do ponteiro com esse número:

| Ferramenta | Caixas ({{key:Tab}} vai para a próxima) | O que acontece com {{key:Enter}} |
|---|---|---|
| {{ui:Linha}}, {{ui:Linha de centro}} | Comprimento, depois Ângulo (°) a partir do eixo X do esboço | A linha é desenhada com esse comprimento, em direção ao ponteiro ou no ângulo digitado; a cadeia continua a partir do seu fim |
| {{ui:Retângulo}} | Largura, depois Altura | O retângulo é desenhado a partir do primeiro canto em direção ao ponteiro; um tamanho que você não digitou vem do ponteiro |
| {{ui:Círculo}} | Diâmetro | O círculo é desenhado com esse diâmetro |
| {{ui:Arco}} | Raio depois do centro, depois Ângulo do arco (°) depois do início | O início fica a essa distância do centro; depois o arco percorre essa distância em volta, no sentido em que você moveu o ponteiro |

Cada tamanho que você digitou se torna uma **cota dirigida** na mesma etapa, então o esboço sai cotado: {{key:Mod+Z}} remove a forma e as suas cotas juntas. Clicar em vez de pressionar {{key:Enter}} mantém o que você digitou e obtém o resto do clique. {{key:Esc}} fecha a caixa e volta ao ponteiro.

Desative isso em {{ui:Configurações}} › {{ui:PartCraft}} › **Cotar ao desenhar** se você quiser desenhar apenas por cliques. Veja [Configurações do PartCraft](topic:settings).

{{ui:Mais}}, no fim das ferramentas de esboço, reúne a spline de pontos de controle, Estender, Deslocar, Espelhar, Polígono, Rasgo, Elipse, Arco elíptico, Arco tangente, Cônica, os padrões de esboço vinculados e Projetar aresta: veja [Splines, aparar, deslocar e outras ferramentas de esboço](topic:sketch-tools) e [Elipses, cônicas, arcos tangentes e splines](topic:sketch-curves).

### Encaixe

O encaixe adiciona relações para você, então o esboço continua unido quando se move:

- Em um **ponto final ou na origem**, aparece um pequeno quadrado. O novo ponto fica coincidente com ele.
- Em uma **linha, círculo ou arco**, aparece uma pequena cruz. O novo ponto é colocado sobre essa curva.
- Uma linha a menos de 3 graus da horizontal ou da vertical encaixa nela e recebe uma relação horizontal ou vertical. O rótulo mostra "H" ou "V".

Para evitar um encaixe, amplie a vista para que você clique mais longe do ponto ou da curva.

## Arredondar um canto

1. Pressione {{key:F}} ou escolha {{ui:Arredondamento}}.
2. Clique no ponto de canto onde duas linhas se encontram.
3. Uma caixa abre com um raio sugerido. Digite o raio e pressione {{key:Enter}}.

Ambas as linhas são aparadas e unidas por um arco tangente com uma cota de raio. Mensagens que você pode ver: "Um arredondamento precisa de um canto onde exatamente duas linhas se encontram." e "Esse raio é grande demais para estas linhas."

:::tip
Um arredondamento de esboço arredonda um canto do perfil, então a extrusão fica com arestas verticais arredondadas. Para arredondar arestas do próprio sólido (por exemplo, as arestas superiores de uma placa), use o recurso {{ui:Arredondamento}} na peça: veja [Arredondar, biselar e oco](topic:fillet-chamfer-shell). No esboço, o Arredondamento da barra é a ferramenta de esboço; na peça, é o recurso.
:::

## Geometria de construção

Linhas, círculos e arcos de construção são tracejados e cinza. Eles guiam o esboço, mas não fazem parte do perfil que é extrudado ou revolvido.

1. Selecione as linhas, círculos ou arcos.
2. Pressione {{key:Q}} ou escolha {{ui:Construção}}. Pressione de novo para voltá-los ao normal.

## Selecione, arraste e exclua

Pressione {{key:S}} (ou {{key:Esc}} até nenhuma ferramenta estar ativa) para Selecionar.

- Clique em um ponto, linha, círculo, arco, símbolo de relação ou cota para selecioná-lo. {{key:Shift}}+clique adiciona à seleção ou retira dela. No Windows e Linux, {{key:Ctrl}}+clique faz o mesmo; em um Mac, ⌘+clique.
- Arraste em um espaço vazio para desenhar uma janela: tudo que está totalmente dentro dela é selecionado.
- Arraste um ponto ou uma linha para movê-lo. O resolvedor mantém todas as relações e cotas enquanto move, então só a geometria livre se move. Arraste a borda de um círculo para alterar o seu raio.
- Arraste o número de uma cota para mover o rótulo.
- Pressione {{key:Delete}} ou {{key:Backspace}}, ou escolha {{ui:Excluir}} no painel da direita, para excluir a seleção. Excluir uma geometria exclui as relações nela.

## Zoom e movimento no esboço

- Role a roda para aproximar no ponteiro.
- Arraste com o botão do meio ou direito para mover a vista.
- {{ui:Ajustar}} na barra de ferramentas ou no painel da direita ajusta o esboço à vista. Em um esboço, a tecla {{key:F}} é a ferramenta Arredondamento, não Ajustar.

## Feche o esboço

Escolha {{ui:Sair}} na barra de ferramentas ou {{ui:Sair do esboço}} no painel da direita, ou pressione {{key:Esc}} até o esboço fechar. Cada {{key:Esc}} primeiro cancela o que está em andamento, depois volta a Selecionar, depois limpa a seleção, e o próximo fecha o esboço.

O esboço permanece selecionado, então a próxima {{ui:Extrudar}} ou {{ui:Revolução}} o usa.

## O que faz um bom perfil

{{ui:Extrudar}} e {{ui:Revolução}} usam **cada laço fechado** do sólido do esboço (linhas, círculos, arcos e splines que não são de construção). Laços dentro de laços viram furos.

- Cada extremidade deve encontrar exatamente uma outra extremidade. "O perfil está aberto: uma extremidade em (12,5; 40) não está unida a nada." aponta o lugar.
- Nenhuma três extremidades podem se encontrar em um mesmo ponto: "O perfil se ramifica em (0; 20): mais de duas extremidades se encontram ali."
- Pontos e geometria de construção são ignorados pelo perfil.

Próximo: [Definir totalmente um esboço com relações e cotas](topic:relations-dimensions).

## Um esboço a partir de uma foto

**Recursos › Mais › Esboço a partir de uma foto…** (ou o grupo Esboço na faixa da Árvore de recursos) traça uma imagem de uma peça plana sobre um fundo simples — seu contorno e seus furos — ou um desenho a caneta, em um esboço de linhas, arcos e círculos. Informe uma medida (a largura, a altura ou o maior lado) para que o esboço tenha o tamanho certo, confira o que foi encontrado na pré-visualização e escolha **Fazer o esboço**; ele também pode extrudá-lo, na mesma etapa de desfazer. É traçado neste computador. Raios de cantos voltam com cerca de 5 % de precisão, detalhes de um ou dois pixels se perdem, e uma foto tirada inclinada ou com sombras sobre a peça não é endireitada: fotografe a peça de frente, com luz uniforme.

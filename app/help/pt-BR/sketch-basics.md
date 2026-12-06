---
title: Desenhe seu primeiro esboço
summary: Abra um esboço em um plano ou em uma face plana, desenhe linhas, retângulos, círculos, arcos, pontos e linhas de centro, arredonde um canto, selecione, arraste e exclua.
keywords: esboço, desenhar, linha, retângulo, círculo, arco, ponto, linha de centro, construção, arredondamento, arredondamento de esboço, arredondar canto, encaixar, selecionar, janela, arrastar, perfil
from: 81c705a7
---

Todo sólido começa como um esboço: um desenho plano sobre um plano. Este passo a passo cobre as ferramentas de desenho. Prender o esboço com relações e cotas está em [Definir totalmente um esboço](topic:relations-dimensions).

## Iniciar um esboço

Você pode esboçar sobre um plano base ou sobre qualquer face plana da peça.

1. Escolha onde esboçar:
   - um plano base: clique em **Plano Frontal**, **Plano Superior** ou **Plano Direito** no histórico, ou clique no plano na vista;
   - uma face plana: clique na face na vista. A face inteira fica destacada.
2. Escolha {{ui:Esboço}} na barra de ferramentas ou pressione {{key:S}}. (Com uma face escolhida você também pode escolher {{ui:Esboço nesta face}} no painel direito; com um plano, {{ui:Esboçar nele}}.)

A vista gira em esquadro com o plano, as ferramentas de esboço aparecem na barra de ferramentas, e a ferramenta Linha está pronta. Se você pressionar {{ui:Esboço}} sem nada escolhido, os planos base aparecem e a barra de status diz "Clique em um plano ou em uma face plana para esboçar. Esc para.".

:::note
Uma face curva não pode receber um esboço: "Essa face é curva. Escolha uma face plana ou um plano para esboçar."
:::

**Um esboço sobre uma face segue essa face.** Se a face foi feita por uma aresta de esboço ou pelo fim de uma extrusão, o novo esboço se move quando o recurso muda (uma cavidade mais funda leva o esboço do seu fundo junto). Se o painel disser que a face está "Fixa onde foi escolhida", o esboço permanece onde a face está agora.

## As ferramentas de desenho

Cada ferramenta tem um botão na barra de ferramentas e uma tecla. Escolha o mesmo botão de novo, pressione {{key:S}}, ou pressione {{key:Esc}} para voltar a Selecionar.

| Ferramenta | Tecla | Como desenhar |
|---|---|---|
| {{ui:Linha}} | {{key:L}} | Clique no início, depois clique em cada próximo ponto. As linhas se encadeiam ponta a ponta. Termine a cadeia com {{key:Esc}}, {{key:Enter}}, um clique com o botão direito ou um duplo clique. Clicar em um ponto existente também a encerra |
| {{ui:Retângulo}} | {{key:R}} | Clique em um canto, depois no canto oposto. Você obtém quatro linhas unidas nos cantos, duas horizontais e duas verticais |
| {{ui:Círculo}} | {{key:C}} | Clique no centro, depois em um ponto do círculo |
| {{ui:Arco}} | {{key:A}} | Clique no centro, depois no início, depois no fim. O arco corre no sentido em que você move o ponteiro em volta do centro |
| {{ui:Ponto}} | {{key:P}} | Clique. Um ponto sozinho marca o centro de um furo para {{ui:Furo}} |
| {{ui:Linha de centro}} | {{key:N}} | Como uma linha, um segmento por vez. Desenhada tracejada; é geometria de construção, usada como eixo de revolução ou referência |
| {{ui:Arredondamento}} | {{key:F}} | Clique em um canto onde duas linhas se encontram, digite o raio, pressione {{key:Enter}} |
| {{ui:Spline}} | {{key:B}} | Clique nos pontos por onde a curva passa; {{key:Enter}} termina, um clique no primeiro ponto a fecha. Veja [Splines, aparar, deslocar e outras ferramentas de esboço](topic:sketch-tools) |
| {{ui:Aparar}} | {{key:T}} | Clique no pedaço de uma curva a remover, até os cruzamentos mais próximos |
| {{ui:Cota}} | {{key:D}} | Veja [Definir totalmente um esboço](topic:relations-dimensions) |

Enquanto você desenha, uma pequena caixa ao lado do ponteiro mostra o comprimento, o tamanho, o diâmetro ou o raio.

### Digitar o tamanho enquanto desenha

Depois do primeiro clique de uma linha, retângulo, círculo ou arco, você pode digitar o tamanho em vez de clicá-lo. Digitar um número abre a caixa ao lado do ponteiro com esse número dentro:

| Ferramenta | Caixas ({{key:Tab}} vai para a próxima) | O que acontece com {{key:Enter}} |
|---|---|---|
| {{ui:Linha}}, {{ui:Linha de centro}} | Comprimento, depois Ângulo (°) a partir do eixo X do esboço | A linha é desenhada com esse comprimento, em direção ao ponteiro ou no ângulo digitado; a cadeia continua a partir da sua extremidade |
| {{ui:Retângulo}} | Largura, depois Altura | O retângulo é desenhado a partir do primeiro canto em direção ao ponteiro; um tamanho que você não digitou vem do ponteiro |
| {{ui:Círculo}} | Diâmetro | O círculo é desenhado com esse diâmetro |
| {{ui:Arco}} | Raio depois do centro, depois Ângulo do arco (°) depois do início | O início fica a essa distância do centro; depois o arco vai essa distância em volta, no sentido em que você moveu o ponteiro |

Cada tamanho que você digitou se torna uma **cota dirigente** na mesma etapa, então o esboço sai dimensionado: {{key:Mod+Z}} remove a forma e as suas cotas juntas. Clicar em vez de pressionar {{key:Enter}} mantém o que você digitou e pega o resto do clique. {{key:Esc}} fecha a caixa e volta ao ponteiro.

Desligue isto em {{ui:Configurações}} › {{ui:PartCraft}} › **Cotar enquanto desenha** se você quiser desenhar só com cliques. Veja [Configurações do PartCraft](topic:settings).

{{ui:Mais}}, no fim das ferramentas de esboço, reúne a spline por pontos de controle, Estender, Deslocar, Espelhar, Polígono, Rasgo, Elipse, Arco elíptico, Arco tangente, Cônica, Texto, as matrizes de esboço vinculadas e Projetar aresta: veja [Splines, aparar, deslocar e outras ferramentas de esboço](topic:sketch-tools), [Elipses, cônicas, arcos tangentes e splines](topic:sketch-curves) e [Texto em um esboço](topic:sketch-text).

### Encaixe

O encaixe acrescenta relações por você, para que o esboço continue unido quando se move:

- Em uma **extremidade de ponto ou na origem**, um pequeno quadrado aparece. O novo ponto fica coincidente com ele.
- Em uma **linha, círculo ou arco**, uma pequena cruz aparece. O novo ponto é colocado sobre essa curva.
- Uma linha a menos de 3 graus da horizontal ou da vertical se encaixa nela e recebe uma relação horizontal ou vertical. A etiqueta mostra "H" ou "V".

Para evitar um encaixe, aproxime a vista para clicar mais longe do ponto ou da curva.

## Arredondar um canto

1. Pressione {{key:F}} ou escolha {{ui:Arredondamento}}.
2. Clique no ponto de canto onde duas linhas se encontram.
3. Uma caixa abre com um raio sugerido. Digite o raio e pressione {{key:Enter}}.

As duas linhas são aparadas e unidas por um arco tangente com uma cota de raio. Mensagens que você pode ver: "Um arredondamento precisa de um canto onde exatamente duas linhas se encontram." e "Esse raio é grande demais para essas linhas."

:::tip
Um arredondamento de esboço arredonda um canto do perfil, então a extrusão ganha arestas verticais arredondadas. Para arredondar arestas do próprio sólido (por exemplo as arestas de cima de uma placa), use o recurso {{ui:Arredondamento}} na peça: veja [Arredondar, chanfrar e tornar oco](topic:fillet-chamfer-shell). Em um esboço, o Arredondamento da barra de ferramentas é a ferramenta de esboço; na peça, é o recurso.
:::

## Geometria de construção

Linhas, círculos e arcos de construção são tracejados e cinza. Eles guiam o esboço, mas não fazem parte do perfil que é extrudado ou revolvido.

1. Selecione as linhas, círculos ou arcos.
2. Pressione {{key:Q}} ou escolha {{ui:Construção}}. Pressione de novo para trazê-los de volta.

## Selecionar, arrastar e excluir

Pressione {{key:S}} (ou {{key:Esc}} até nenhuma ferramenta estar ativa) para Selecionar.

- Clique em um ponto, linha, círculo, arco, símbolo de relação ou cota para selecioná-lo. {{key:Shift}}+clique acrescenta à seleção ou a retira. No Windows e no Linux, {{key:Ctrl}}+clique faz o mesmo; no Mac, ⌘+clique.
- Arraste em um espaço vazio para desenhar uma janela: tudo que estiver totalmente dentro dela fica selecionado.
- Arraste um ponto ou uma linha para movê-los. O solver mantém cada relação e cada cota enquanto move, então só a geometria livre se move. Arraste a borda de um círculo para mudar o raio dele.
- Arraste o número de uma cota para mover o rótulo.
- Pressione {{key:Delete}} ou {{key:Backspace}}, ou escolha {{ui:Excluir}} no painel direito, para excluir a seleção. Excluir uma geometria exclui as relações sobre ela.

## Zoom e deslocamento no esboço

- Gire a roda para dar zoom no ponteiro.
- Arraste com o botão do meio ou o direito para deslocar.
- {{ui:Ajustar}} na barra de ferramentas ou no painel direito ajusta o esboço à vista. Em um esboço, a tecla {{key:F}} é a ferramenta Arredondamento, não Ajustar.

## Fechar o esboço

Escolha {{ui:Sair}} na barra de ferramentas ou {{ui:Sair do esboço}} no painel direito, ou pressione {{key:Esc}} até o esboço fechar. Cada {{key:Esc}} primeiro cancela o que está em andamento, depois volta a Selecionar, depois limpa a seleção, e o próximo fecha o esboço.

O esboço continua selecionado, então a próxima {{ui:Extrudar}} ou {{ui:Revolução}} o usa.

## O que faz um bom perfil

{{ui:Extrudar}} e {{ui:Revolução}} usam **cada laço fechado** das linhas, círculos, arcos e splines sólidos (não de construção) do esboço. Laços dentro de laços viram furos.

- Cada extremidade precisa encontrar exatamente outra extremidade. "O perfil está aberto: uma extremidade em (12.5, 40) não está unida a nada." aponta o lugar.
- Três extremidades não podem se encontrar em um só ponto: "O perfil se ramifica em (0, 20): mais de duas extremidades se encontram ali."
- Pontos e geometria de construção são ignorados pelo perfil.

Próximo: [Definir totalmente um esboço com relações e cotas](topic:relations-dimensions).

## Um esboço a partir de uma foto

**Recursos › Mais › Esboço a partir de uma foto…** (ou o grupo Esboço na faixa da Árvore de recursos) traça a imagem de uma peça plana sobre um fundo liso — o seu contorno e os seus furos — ou um desenho a caneta, transformando-o em um esboço de linhas, arcos e círculos. Informe uma medida (a largura, a altura ou o lado mais comprido) para que o esboço tenha o tamanho certo, confira o que foi encontrado na prévia, e escolha **Fazer o esboço**; ele também pode extrudá-lo, no mesmo passo de desfazer. Ele é traçado neste computador. Os raios dos cantos voltam com cerca de 5 % de erro, detalhes de um ou dois pixels se perdem, e uma foto tirada inclinada ou com sombras sobre a peça não é endireitada: fotografe a peça de frente, com luz uniforme.

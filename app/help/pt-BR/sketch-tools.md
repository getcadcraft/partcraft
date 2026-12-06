---
title: Splines, aparar, deslocar e outras ferramentas de esboço
summary: Desenhe splines por pontos de ajuste e por pontos de controle, aparar e estender curvas, deslocar uma cadeia, espelhar em torno de uma linha de centro, acrescentar polígonos e rasgos, padronizar geometria de esboço e projetar arestas da peça.
keywords: spline, ponto de ajuste, ponto de controle, b-spline, nurbs, curva, aparar, estender, deslocar, espelhar, simétrico, matriz, matriz linear, matriz circular, projetar, projetar aresta, incluir, converter entidades
from: 6dcdcdb5
---

Estas ferramentas funcionam em um esboço aberto. Para elipses, cônicas e splines com peso, veja [Elipses, cônicas, arcos tangentes e splines](topic:sketch-curves). Para retângulos a partir do centro, em ângulo ou arredondados, mais círculos, polígonos, rasgos, chanfros de esboço e linhas de construção sem fim, veja [Mais retângulos, círculos, polígonos, rasgos, chanfros e linhas de construção](topic:sketch-shapes). Para mover, girar, escalar ou dividir o que foi desenhado, encontrar extremidades abertas ou acrescentar relações a um DXF, veja [Mover, girar, escalar, dividir e verificar um esboço](topic:sketch-edit). {{ui:Spline}} e {{ui:Aparar}} estão na barra de ferramentas. As outras estão em {{ui:Mais}}, no fim das ferramentas de esboço. Cada ferramenta é um passo de desfazer, e {{key:Esc}} a interrompe. Para as ferramentas básicas de desenho, veja [Desenhe seu primeiro esboço](topic:sketch-basics).

## Splines

Uma spline é uma curva suave. Há dois tipos.

| Ferramenta | Tecla | Como desenhar |
|---|---|---|
| {{ui:Spline}} | {{key:B}} | Clique nos pontos por onde a curva passa. Termine com {{key:Enter}}, {{key:Esc}}, um clique com o botão direito ou um duplo clique. Clique no primeiro ponto de novo para fechar a spline |
| {{ui:Spline por pontos de controle}} (em {{ui:Mais}}) | | Clique nos pontos de controle. A curva é puxada na direção deles, mas só toca o primeiro e o último. O polígono de controle tracejado aparece enquanto você desenha e depois |

- **Os pontos são pontos de esboço.** Arraste-os, ou dê a eles relações e cotas como a qualquer outro ponto. O primeiro ponto de uma spline pode se encaixar na extremidade de uma linha, o que as une com uma relação coincidente.
- **Tangente em uma extremidade.** Selecione uma linha, um arco ou uma spline que encontra uma extremidade de uma spline, depois a spline, e escolha {{ui:T Tangente}}. A direção da extremidade da spline então segue a linha. Uma tangente longe das extremidades da spline é recusada: "Uma tangente a uma spline precisa da linha, do arco ou da spline que encontra uma das extremidades dela."
- **Extremidades.** Sem uma relação de tangente, as extremidades de uma spline por pontos de ajuste são naturais (sem curvatura na ponta). A curva é cúbica e passa por cada ponto, com o espaçamento definido pelas distâncias entre os pontos.
- **Splines fechadas** formam um perfil por si mesmas. Splines abertas unem linhas e arcos em um laço fechado como qualquer outra curva.
- Apagar um ponto dentro de uma spline remove esse ponto e mantém a spline, enquanto ela ainda tiver pelo menos dois pontos (três quando fechada).

Extrusão e revolução constroem a spline com o kernel de malha a partir de pequenos trechos retos (curvas verdadeiras precisam de um kernel exato: ainda não implementado nesta versão). A exportação DXF grava uma spline como uma polilinha que fica a menos de 0,01 mm da curva, porque o DXF R12 não tem entidade de spline.

## Aparar e estender

| Ferramenta | Tecla | Como |
|---|---|---|
| {{ui:Aparar}} | {{key:T}} | Aponte para uma curva: o pedaço que seria removido fica vermelho, até os cruzamentos mais próximos. Clique para removê-lo. Uma curva que não cruza nada é removida inteira. Para remover vários pedaços de uma vez, segure o botão e arraste sobre eles: cada pedaço que o traço cruza fica vermelho, e todos saem quando você solta, como um só passo de desfazer |
| {{ui:Estender}} (em {{ui:Mais}}) | {{key:E}} | Clique em uma linha ou arco perto da extremidade para estender. Ela cresce até a próxima curva que encontrar. "Não há nada que essa extremidade possa alcançar." quando nada está no caminho |

Aparar funciona com linhas, arcos, círculos, elipses, splines e cônicas. Estender funciona com linhas e arcos.

- Um **círculo** aparado vira um arco. A cota de raio ou de diâmetro dele passa para o arco.
- Uma **elipse** aparada continua sendo uma elipse: um arco elíptico entre as novas extremidades. Uma **cônica** aparada vira uma spline por pontos de controle que a segue exatamente.
- Aparar o meio de uma linha deixa duas linhas que continuam sobre a mesma reta. Aparar o meio de um arco deixa dois arcos com o mesmo centro e uma relação de igualdade.
- Uma **spline** aparada vira uma spline por pontos de controle que segue exatamente a curva antiga. Uma relação de tangente em uma extremidade que foi mantida continua valendo.
- A nova extremidade é colocada sobre a curva que a cortou, ou fica coincidente com a extremidade dela.

**Relações que deixaram de se encaixar são removidas**, e a barra de status diz quantas. Por exemplo, uma cota de comprimento em uma linha aparada é removida, mas as relações de horizontal ou paralela permanecem.

## Deslocar

1. Escolha {{ui:Deslocar}} em {{ui:Mais}} ou pressione {{key:O}}.
2. Clique em uma linha, arco, círculo ou spline. Toda a cadeia fica destacada: todas as curvas unidas ponta a ponta, até um ponto onde três ou mais se encontram. Para deslocar só parte de uma cadeia, selecione essas curvas primeiro, depois escolha Deslocar e clique em uma delas.
3. Mova o ponteiro para o lado onde a cópia vai. Uma prévia tracejada acompanha. Pressione {{key:B}} para os dois lados.
4. Clique, digite a distância e pressione {{key:Enter}}.

Linhas e arcos são deslocados exatamente. Cantos são estendidos ou aparados até se encontrarem. A cópia tem uma cota de **Deslocamento**, e as outras peças a seguem: dê um duplo clique na cota para mudar a cópia inteira. Uma distância grande demais para a cadeia é recusada, por exemplo "Essa distância é grande demais para esta cadeia: um lado se inverteria."

Uma **spline**, **elipse** ou **cônica** é deslocada por uma nova spline por pontos de ajuste dentro de 0,001 mm do deslocamento verdadeiro. Essa cópia fica independente: ela não segue alterações posteriores e não tem cota de Deslocamento. Uma spline em uma cadeia precisa de junções suaves (tangentes) nas suas extremidades.

## Espelhar

1. Com Selecionar, escolha o que espelhar.
2. Escolha {{ui:Espelhar}} em {{ui:Mais}} ou pressione {{key:M}}.
3. Clique na linha ou linha de centro em torno da qual espelhar.

Cada ponto espelhado recebe uma relação **Simétrica** com o seu original, então a cópia segue quando o original muda. Pontos que estão sobre a linha de espelhamento são compartilhados; círculos espelhados recebem uma relação de Igual, e elipses espelhadas mantêm o mesmo raio menor. Se nada estava selecionado, clique nos itens a espelhar, pressione {{key:Enter}} e depois clique na linha de espelhamento.

## Polígonos e rasgos

| Ferramenta | Como |
|---|---|
| {{ui:Polígono}} | Clique no centro, depois em um canto, depois digite o número de lados (3 a 64). Os lados são iguais e os cantos ficam sobre um círculo de construção. Cote o círculo para dimensionar o polígono |
| {{ui:Rasgo}} | Clique no centro de uma extremidade, depois no centro da outra extremidade, depois clique para definir a largura. Duas linhas, tangentes a dois semicírculos iguais |

## Matrizes de esboço vinculadas

Selecione primeiro a geometria, depois escolha uma destas opções em {{ui:Mais}}:

| Ferramenta | Como |
|---|---|
| {{ui:Matriz linear}} | Clique em um ponto inicial, depois no lugar da primeira cópia, depois digite o número de cópias (incluindo o original) |
| {{ui:Matriz circular}} | Clique no centro, depois digite o número de cópias, espalhadas igualmente por uma volta completa. Um centro clicado sobre um ponto segue esse ponto |
| {{ui:Matriz ao longo de uma curva}} | Clique no caminho (uma linha, arco, círculo, elipse, spline ou cônica), depois digite o número de cópias |

**As cópias continuam vinculadas.** Altere o original, o seu tamanho ou as suas cotas, e cada cópia o segue. Uma cópia não tem liberdade própria: arraste uma cópia, ou coloque nela uma relação ou uma cota, e o original se move para acomodar.

Selecione o original ou qualquer cópia para ver a **Matriz vinculada** no painel direito:

- o número de cópias;
- o passo em X e Y (linear) ou o ângulo total (circular);
- ao longo de uma curva: o espaçamento ao longo da curva (0 espalha as cópias desde onde o original está até a extremidade distante, ou igualmente em um caminho fechado), **Girar as cópias com a curva**, e **Percorrer no sentido contrário ao longo da curva**. O espaçamento é medido ao longo da curva;
- **Desvincular as cópias**, que as deixa como geometria comum.

Cópias ao longo de uma curva são colocadas a partir do ponto do caminho mais próximo do original. Coloque o original sobre o caminho para que as cópias fiquem sobre ele. Uma matriz de cópias de matriz é recusada. Excluir um original libera as suas cópias. Excluir o caminho ou o centro encerra o vínculo. Copiar e colar não leva o vínculo consigo.

## Projetar arestas da peça

1. Escolha {{ui:Projetar aresta}} em {{ui:Mais}}.
2. Clique em uma aresta reta ou circular da peça atrás do esboço.

A aresta é copiada para o plano do esboço e fica fixa (relação Fixo). Ela **segue a peça**: quando um recurso anterior muda, a cópia se move com a sua aresta na próxima reconstrução. O PartCraft encontra a aresta de novo pelas duas faces que se encontram nela. Se essa aresta sumiu, ou virou outro tipo de curva, a cópia fica onde estava e o esboço mostra um aviso.

Um círculo ou arco cujo plano está inclinado em relação ao esboço se projeta como uma **elipse** ou um arco elíptico exato. Um círculo visto exatamente de perfil é recusado, assim como arestas de forma livre e arestas que apontam direto para fora do esboço. Pressione {{key:Q}} para tornar a cópia geometria de construção. Para parar de seguir uma cópia, exclua-a e desenhe a forma você mesmo. Projetar funciona no kernel de malha sempre que as faces da peça estão nomeadas.

---
title: Splines, aparar, deslocar e outras ferramentas de esboço
summary: Desenhe splines de pontos de ajuste e de pontos de controle, apare e estenda curvas, desloque uma cadeia, espelhe em torno de uma linha de centro, adicione polígonos e rasgos, padronize a geometria do esboço e projete arestas da peça.
keywords: spline, ponto de ajuste, ponto de controle, b-spline, nurbs, curva, aparar, estender, deslocar, espelhar, simétrica, polígono, hexágono, rasgo, padrão, padrão linear, padrão circular, projetar, projetar aresta, incluir, converter entidades
from: 4be423e1
---

Estas ferramentas funcionam em um esboço aberto. Para elipses, cônicas e splines ponderadas, veja [Elipses, cônicas, arcos tangentes e splines](topic:sketch-curves). {{ui:Spline}} e {{ui:Aparar}} estão na barra de ferramentas. As outras ficam em {{ui:Mais}}, no fim das ferramentas de esboço. Cada ferramenta é uma etapa de desfazer, e {{key:Esc}} a interrompe. Para as ferramentas básicas de desenho veja [Desenhe seu primeiro esboço](topic:sketch-basics).

## Splines

Uma spline é uma curva suave. Há dois tipos.

| Ferramenta | Tecla | Como desenhar |
|---|---|---|
| {{ui:Spline}} | {{key:B}} | Clique nos pontos por onde a curva passa. Termine com {{key:Enter}}, {{key:Esc}}, um clique direito ou um clique duplo. Clique de novo no primeiro ponto para fechar a spline |
| {{ui:Spline de pontos de controle}} (em {{ui:Mais}}) | | Clique nos pontos de controle. A curva é puxada em direção a eles, mas só toca o primeiro e o último. O polígono de controle tracejado aparece enquanto você desenha e depois |

- **Os pontos são pontos de esboço.** Arraste-os, ou dê a eles relações e cotas como a qualquer outro ponto. O primeiro ponto de uma spline pode encaixar na extremidade de uma linha, o que os une com uma relação coincidente.
- **Tangente em uma extremidade.** Selecione uma linha, arco ou spline que encontra uma extremidade de uma spline, depois a spline, e escolha {{ui:T Tangente}}. A direção da extremidade da spline então segue a linha. Uma tangência longe das extremidades da spline é recusada: "Uma tangente a uma spline precisa de uma linha, arco ou spline que encontre uma das suas extremidades."
- **Extremidades.** Sem uma relação tangente, as extremidades de uma spline de pontos de ajuste são naturais (sem curvatura na ponta). A curva é cúbica e passa por todos os pontos, com o espaçamento definido pelas distâncias entre os pontos.
- **Splines fechadas** formam um perfil por conta própria. Splines abertas se unem a linhas e arcos formando um laço fechado como qualquer outra curva.
- Excluir um ponto dentro de uma spline remove esse ponto e mantém a spline, enquanto ela ainda tiver pelo menos dois pontos (três se fechada).

Extrudar e revolver constroem a spline com o kernel de malha a partir de pequenos trechos retos (curvas verdadeiras precisam de um kernel exato: ainda não implementado nesta versão). A exportação DXF grava uma spline como polilinha que fica a 0,01 mm da curva, porque o DXF R12 não tem entidade spline.

## Aparar e estender

| Ferramenta | Tecla | Como |
|---|---|---|
| {{ui:Aparar}} | {{key:T}} | Aponte para uma curva: o trecho que sairia fica vermelho, até os cruzamentos mais próximos. Clique para removê-lo. Uma curva que não cruza nada é removida inteira |
| {{ui:Estender}} (em {{ui:Mais}}) | {{key:E}} | Clique em uma linha ou arco perto da extremidade para estendê-lo. Ele cresce até a próxima curva que encontrar. "Não há nada que essa extremidade possa alcançar." quando nada está no caminho |

Aparar funciona em linhas, arcos, círculos, elipses, splines e cônicas. Estender funciona em linhas e arcos.

- Um **círculo** aparado vira um arco. Sua cota de raio ou diâmetro passa para o arco.
- Uma **elipse** aparada continua sendo uma elipse: um arco elíptico entre novas extremidades. Uma **cônica** aparada vira uma spline de pontos de controle que a segue exatamente.
- Aparar o meio de uma linha deixa duas linhas que permanecem sobre a mesma reta. Aparar o meio de um arco deixa dois arcos com o mesmo centro e uma relação igual.
- Uma **spline** aparada vira uma spline de pontos de controle que segue exatamente a curva antiga. Uma relação tangente em uma extremidade que foi mantida permanece.
- A nova extremidade é colocada sobre a curva que a cortou, ou fica coincidente com a sua extremidade.

**Relações que não cabem mais são removidas**, e a barra de status diz quantas. Por exemplo, uma cota de comprimento em uma linha aparada é removida, mas as relações horizontal ou paralela permanecem.

## Deslocar

1. Escolha {{ui:Deslocar}} em {{ui:Mais}} ou pressione {{key:O}}.
2. Clique em uma linha, arco, círculo ou spline. Toda a sua cadeia fica destacada: todas as curvas unidas ponta a ponta, até um ponto onde três ou mais se encontram. Para deslocar só parte de uma cadeia, selecione essas curvas primeiro, depois escolha Deslocar e clique em uma delas.
3. Mova o ponteiro para o lado onde a cópia deve ir. Uma pré-visualização tracejada acompanha. Pressione {{key:B}} para os dois lados.
4. Clique, digite a distância e pressione {{key:Enter}}.

Linhas e arcos são deslocados com exatidão. Os cantos são estendidos ou aparados até se encontrarem. A cópia tem uma cota de **Deslocamento**, e as outras peças a acompanham: clique duplo na cota para alterar a cópia inteira. Uma distância grande demais para a cadeia é recusada, por exemplo "Essa distância é grande demais para esta cadeia: um lado se inverteria."

Uma **spline**, **elipse** ou **cônica** é deslocada por uma nova spline de pontos de ajuste a 0,001 mm da verdadeira curva deslocada. Essa cópia fica independente: ela não acompanha alterações posteriores, e não tem cota de Deslocamento. Uma spline em uma cadeia precisa de junções suaves (tangentes) nas suas extremidades.

## Espelhar

1. Com Selecionar, escolha o que espelhar.
2. Escolha {{ui:Espelhar}} em {{ui:Mais}} ou pressione {{key:M}}.
3. Clique na linha ou linha de centro em torno da qual espelhar.

Cada ponto espelhado recebe uma relação **Simétrica** com o seu original, então a cópia acompanha quando o original muda. Pontos que estão sobre a linha de espelho são compartilhados, círculos espelhados recebem uma relação Igual, e elipses espelhadas mantêm o mesmo raio menor. Se nada estava selecionado, clique nos itens a espelhar, pressione {{key:Enter}}, depois clique na linha de espelho.

## Polígonos e rasgos

| Ferramenta | Como |
|---|---|
| {{ui:Polígono}} | Clique no centro, depois em um canto, depois digite o número de lados (3 a 64). Os lados são iguais e os cantos ficam sobre um círculo de construção. Cote o círculo para dimensionar o polígono |
| {{ui:Rasgo}} | Clique no centro de uma extremidade, depois no centro da outra extremidade, depois clique para definir a largura. Duas linhas, tangentes a dois semicírculos iguais |

## Padrões de esboço vinculados

Selecione a geometria primeiro, depois escolha um destes em {{ui:Mais}}:

| Ferramenta | Como |
|---|---|
| {{ui:Padrão linear}} | Clique em um ponto inicial, depois onde vai a primeira cópia, depois digite o número de cópias (incluindo o original) |
| {{ui:Padrão circular}} | Clique no centro, depois digite o número de cópias, distribuídas igualmente em uma volta completa. Um centro clicado sobre um ponto segue esse ponto |
| {{ui:Padrão ao longo de uma curva}} | Clique no caminho (uma linha, arco, círculo, elipse, spline ou cônica), depois digite o número de cópias |

**As cópias permanecem vinculadas.** Altere o original, o seu tamanho ou as suas cotas, e cada cópia acompanha. Uma cópia não tem liberdade própria: arraste uma cópia, ou coloque nela uma relação ou cota, e o original se move para acomodar.

Selecione o original ou qualquer cópia para ver **Padrão vinculado** no painel da direita:

- o número de cópias;
- o passo em X e Y (linear) ou o ângulo total (circular);
- ao longo de uma curva: o espaçamento ao longo da curva (0 espalha as cópias desde onde o original está até a extremidade distante, ou igualmente em volta de um caminho fechado), **Girar as cópias com a curva**, e **Percorrer a curva no sentido contrário**. O espaçamento é medido ao longo da curva;
- **Desvincular as cópias**, que as deixa como geometria comum.

Cópias ao longo de uma curva são colocadas a partir do ponto do caminho mais próximo do original. Coloque o original sobre o caminho para que as cópias fiquem nele. Um padrão de cópias de padrão é recusado. Excluir um original libera as suas cópias. Excluir o caminho ou o centro encerra o vínculo. Copiar e colar não leva o vínculo.

## Projetar arestas da peça

1. Escolha {{ui:Projetar aresta}} em {{ui:Mais}}.
2. Clique em uma aresta reta ou circular da peça atrás do esboço.

A aresta é copiada para o plano do esboço e fixada (relação Fixar). Ela **acompanha a peça**: quando um recurso anterior muda, a cópia se move com a sua aresta na próxima reconstrução. O PartCraft encontra a aresta de novo pelas duas faces que se encontram nela. Se essa aresta sumiu, ou se tornou outro tipo de curva, a cópia permanece onde estava e o esboço mostra um aviso.

Um círculo ou arco cujo plano está inclinado em relação ao esboço é projetado como uma **elipse** ou arco elíptico exato. Um círculo visto exatamente de perfil é recusado, assim como arestas de forma livre e arestas que apontam diretamente para fora do esboço. Pressione {{key:Q}} para tornar a cópia geometria de construção. Para que uma cópia deixe de acompanhar, exclua-a e desenhe a forma você mesmo. Projetar funciona no kernel de malha sempre que as faces da peça estão nomeadas.

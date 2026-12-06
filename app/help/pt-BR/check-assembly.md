---
title: Verificar uma montagem quanto a colisões e movimento
summary: Encontre peças que se sobrepõem com Colisão, arraste os valores de qualquer junta para ver o movimento e percorra uma junta em toda a sua faixa para descobrir onde as peças colidem.
keywords: interferência, detecção de interferência, colisão, colisões, sobreposição, ajuste de rosca, incompatibilidade de profundidade de rosca, faces encostadas, ocultar, filtro, movimento, estudo de movimento, varredura, faixa de movimento, verificar, montagem lenta, desempenho, montagem grande, triângulos, tempo de construção, diagnosticar
from: 9c39b098
---

Duas verificações são feitas nas peças como estão posicionadas: **Colisão** procura material sobreposto agora, e a **verificação de movimento** move uma junta por toda a sua faixa e procura sobreposições durante o caminho.

## Verificar interferência

1. Abra ou construa uma montagem (veja [Construir uma montagem](topic:build-assembly)).
2. Escolha **Colisão**.

A barra de status informa o resultado:

- "Nenhuma interferência entre 3 peças (… ms)." Nada se sobrepõe.
- "Interferência: Flange1 e Flange2: Sobreposição, 2.5 mm³." Cada par, o tipo de resultado e o volume que eles compartilham.

A caixa **Montagem** à esquerda mostra **Interferência**: "Nenhuma", "2 resultados" (os exibidos) ou "Não verificado". Sem nada selecionado, o painel direito lista cada resultado em **Interferência**.

O resultado é limpo sempre que a montagem muda. Execute **Colisão** de novo depois de mover uma junta. Cada par de peças é verificado contra todos os outros, então montagens grandes levam mais tempo.

### Tipos de resultado

| Tipo | Significa |
|---|---|
| **Sobreposição** | As peças compartilham volume: uma colisão real. |
| **Incompatibilidade de profundidade de rosca** | O volume compartilhado está dentro da rosca de uma peça, mas além da rosca da outra: um parafuso com rosca mais profunda que o seu furo, ou um corpo liso em um furo roscado. |
| **Ajuste de rosca (roscas cosméticas)** | O volume compartilhado está dentro das roscas das duas peças: um parafuso em um furo roscado. Roscas cosméticas são desenhadas no tamanho total da rosca, então sempre se sobrepõem um pouco. |
| **Faces encostadas** | Nenhum volume compartilhado, mas faces em contato (dentro de 0.001 mm). |

Roscas modeladas (veja [Roscas em eixos e furos, desenhadas ou modeladas](topic:threads)) são geometria real: o que elas compartilham é uma **Sobreposição**.

### Ocultar o que você não precisa ver

Em **Interferência**, **Mostrar** tem uma caixa para cada tipo: desmarque **Ajuste de rosca** e **Faces encostadas** para ver apenas as colisões que importam. **Ocultar este par**, ao lado de um resultado, oculta esse par de peças, qualquer que seja o tipo. Resultados ocultos são contados ("2 resultados ocultos por estes filtros"), e **Mostrar os pares ocultos novamente** os traz de volta. A barra de status conta também os resultados ocultos.

Os filtros são salvos com a montagem, e cada alteração é um passo de {{key:Mod+Z}}. **Varrer uma junta em busca de colisões** (abaixo) também os usa. Uma montagem com filtros é salva como versão 4, que versões anteriores do PartCraft recusam abrir, em vez de perder os filtros.

## Observar o movimento

1. Selecione uma junta que se move (qualquer uma, exceto rígida) na lista à esquerda.
2. Arraste o controle deslizante sob um dos seus valores, como **Ângulo (°)** ou **Deslocamento (mm)**. A peça se move enquanto você arrasta.
3. Solte. A nova posição é mantida e pode ser desfeita com {{key:Mod+Z}}.

Você também pode digitar um ângulo ou deslocamento na caixa e pressionar {{key:Enter}}.

Uma junta em um laço fechado (um mecanismo articulado) move o laço inteiro: o valor que você arrasta é mantido e as outras juntas do laço seguem (veja [Laços fechados](topic:build-assembly#closed-loops-linkages)).

## Varrer uma junta em busca de colisões

1. Selecione uma junta que se move.
2. Para uma junta com vários valores (cilíndrica, planar, esférica, pino em fenda), escolha qual varrer em **Verificar movimentos**.
3. Escolha **Verificar o movimento quanto a colisões**.

O PartCraft move esse valor por 25 posições em 24 passos iguais, os outros permanecendo como estão: um ângulo de −180° a 180° (uma inclinação de −90° a 90°), ou um comprimento do negativo ao positivo do tamanho da maior peça. Ele informa:

- "Nenhuma colisão em nenhum ponto de Ângulo (°) de -180 a 180 (25 posições verificadas)."
- "6 de 25 posições colidem, a primeira em Ângulo (°) 45 (12.4 mm³)." A primeira posição que colide e a sobreposição ali.

Um valor que um acoplamento comanda não pode ser varrido: varra o valor que o comanda. O botão fica cinza em juntas rígidas, que não se movem. A varredura verifica apenas as posições, não o caminho entre elas: uma peça fina poderia passar por outra entre dois passos.

:::note
Esta varredura não para no contato (um estudo de movimento pode parar, abaixo), e a gravidade não é construída. Sem limites, a varredura cobre toda a faixa; dê ao valor **Limites** (veja [Lista de peças, vistas explodidas e peças móveis](topic:assembly-bom-explode)) e a varredura cobre apenas esses limites, então uma dobradiça que abre 90° é verificada ao longo de 90°.
:::

## Um estudo de movimento

**Montagem › Movimento** aciona o valor de uma junta do início ao fim, em um tempo que você define (velocidade constante, suavizada, senoidal, ou ida e volta), posiciona a montagem em cada passo com suas juntas e laços fechados, e informa quais peças colidem e quão próximas elas ficam. **Adicionar um ponto** segue o meio de uma peça ou um ponto em que você clicar nela, e o cartão plota sua posição, velocidade e aceleração, o valor da junta e a folga ao longo do tempo; **Salvar CSV** e **Salvar gráfico** os gravam. Velocidade e aceleração vêm das posições registradas, então um pico agudo entre passos aparece baixo: use mais passos.

Depois de **Executar**, a barra **Percorrer a execução** move a montagem para qualquer passo (o tempo, o valor e se as peças colidem ali são mostrados ao lado); a junta mantém o próprio valor, e **Voltar ao modelo** recoloca a montagem. As configurações do estudo são salvas no arquivo da montagem; os resultados são refeitos por **Executar**.

### Parar quando as peças se tocam

Marque **Parar quando as peças se tocarem** e escolha **Executar**. O estudo observa as peças em cada passo. Quando duas peças que estavam afastadas se tocam, ou duas que apenas repousavam uma sobre a outra se chocam, ele restringe esse passo e **termina ali**: o cartão indica em qual valor e tempo, e quais duas peças, e a vista fica nessa posição.

- Peças que já se tocam no início (faces juntas nas juntas) não interrompem o estudo.
- **Sobreposição permitida para crescer (mm³)** é quanto duas peças que já se tocam podem penetrar uma na outra antes de contar (0.01 para começar).
- **Não parar para este par e executar de novo** ignora esse par. Pares ocultos pelos filtros de colisão e ajustes de rosca nunca param o estudo. A chave e os pares ignorados são salvos com o estudo.
- O contato é verificado **nos passos**: uma peça fina que passou inteiramente entre dois passos é perdida, então use mais passos para peças finas.
- Ele para; não empurra, não faz quicar nem desliza as peças, e não calcula forças.
- A verificação usa as peças facetadas do kernel de malha. Duas faces redondas de mesmo tamanho girando uma na outra podem se sobrepor em lascas: permita mais sobreposição ou ignore esse par.

## Um estudo de contato

**Montagem › Contato** mostra como uma montagem transmite as cargas onde as peças pressionam umas às outras. Cada peça traz seus próprios apoios, cargas e material do seu estudo de **Simulação** (uma face fixa em uma peça, uma força em outra); aqui você escolhe os pares. **Adicionar um par**, depois **Selecionar lado A** e clique em faces de uma peça, **Selecionar lado B** e clique em faces de outra peça (um clique em uma face escolhida a retira; Esc ou **Concluir** encerra a seleção). Um par é **Sem atrito** (as peças pressionam mas deslizam) ou **Colado** (permanecem juntas); o fator de rigidez define o quanto o contato resiste a afundar (20 é um bom começo, 1000 para uma pilha de aço rígida).

**Resolver** executa a carga em passos e mostra a força de contato, o maior afundamento, o maior deslocamento e a maior tensão. Uma peça sem par fica de fora, e o cartão informa isso. Contato sem atrito não segura a peça lateralmente: dê a cada peça um apoio no seu próprio estudo de Simulação, ou cole-a, ou os passos podem não se estabilizar. Os pares e as configurações são salvos no arquivo da montagem.

**Exportar deck do CalculiX** grava o mesmo modelo como um arquivo de entrada do CalculiX (.inp). O CalculiX é um programa separado que você instala e executa por conta própria; **Ler resultados do CalculiX (.frd)** então lê os deslocamentos de volta na malha desta montagem e recusa um arquivo feito para outra malha. O solver aqui suporta plasticidade, mas não dinâmica explícita, e nada aqui é uma análise certificada: peça a um engenheiro que verifique o que importa.

Notas fixadas a uma peça (**Notas na peça**) ficam com a peça; notas em peças posicionadas em uma montagem ainda não são exibidas na montagem.

## O que deixa lento?

Quando uma montagem ficou lenta para abrir ou para girar, escolha **O que deixa lento?** no grupo Montagem. Um cartão abre sobre a vista com uma linha para cada peça, a mais pesada primeiro. Nada na montagem muda: nenhum passo de desfazer é adicionado e o arquivo não é marcado como alterado.

A linha de cima diz que os números foram medidos neste computador nesta sessão: os tempos mudam de uma execução para outra, então compare-os apenas com outras execuções no mesmo computador. Abaixo vêm os totais: peças, cópias, triângulos no total, o tempo para construir as peças e o tempo que as juntas levaram para se posicionar.

| Coluna | O que significa |
|---|---|
| Peça | O nome da peça. Clique nele para selecionar uma cópia da peça na vista e na árvore. |
| Recursos | Quantos recursos o histórico da peça tem. |
| Tempo de construção (ms) | Quanto tempo a peça levou para ser construída da última vez. Com o kernel Exact Solids, o tempo inclui a espera pelo seu worker, porque é medido em volta da solicitação. |
| Triângulos cada | Os triângulos de uma cópia. Um traço indica que o número não pôde ser lido: nunca é mostrado como 0. |
| Cópias | Quantas cópias da peça a montagem tem. As peças de uma submontagem são linhas próprias, e seus membros contam como cópias. |
| Triângulos no total | Triângulos cada, multiplicado por cópias. |
| Parcela | A maior entre a parcela da peça no tempo de construção e a sua parcela nos triângulos. |

As três linhas com a maior parcela recebem uma marca de aviso, com a palavra "mais pesada" na sua dica e para leitores de tela. Com menos peças, menos linhas são marcadas. Com mais de 300 peças, o cartão lista as primeiras 300 linhas e informa quantas ficam de fora; **Salvar CSV** tem todas elas.

### O que tentar

Abaixo da tabela, uma frase para cada regra que se aplica, citando a peça. Se nenhuma se aplica, diz "Nada se destaca."

- **Muitos triângulos em muitas cópias:** uma peça tem mais de 30 % de todos os triângulos e mais de 10 cópias.
- **Construção lenta:** uma peça leva mais de 40 % do tempo de construção e mais de 200 ms.
- **Detalhe em cópias:** uma peça com mais de 10 cópias tem arredondamentos, chanfros, roscas ou matrizes (lineares, circulares ou ao longo de um caminho) no seu histórico.
- **Cópias soltas:** mais de 20 cópias de uma mesma peça, nenhuma delas mantida por uma matriz de componente.
- **Juntas com problemas:** algumas juntas têm problemas (as marcadas como livres não contam).
- **Exibição leve desligada:** a montagem tem mais de 200,000 triângulos no total. {{ui:Vistas}} › {{ui:Exibição leve}} desenha caixas enquanto você gira a vista: veja [Montagens grandes](topic:build-assembly).

### Os botões

- {{ui:Medir novamente}} limpa as peças construídas e reconstrói cada uma delas uma vez, para obter tempos novos. A linha de status diz que está reconstruindo; os novos tempos são preenchidos ao terminar.
- {{ui:Copiar}} copia a tabela como texto; {{ui:Salvar CSV}} salva as mesmas linhas como um arquivo CSV com uma linha de cabeçalho e uma linha de totais.
- {{ui:Fechar}} fecha o cartão.

### Ainda não implementado

O relatório indica o que tentar; não muda nada por você. Ele não mostra o tempo de cada recurso dentro de uma peça, números de memória, nem uma comparação entre duas execuções, e uma submontagem não é aberta um nível abaixo: suas peças são listadas como quaisquer outras.

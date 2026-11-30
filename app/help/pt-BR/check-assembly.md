---
title: Verificar uma montagem quanto a colisões e movimento
summary: Encontre peças que se sobrepõem com Colisão, arraste os valores de qualquer junta para ver o movimento e percorra uma junta em toda a sua faixa para descobrir onde as peças colidem.
keywords: interferência, detecção de interferência, colisão, choque, sobreposição, encaixe de rosca, incompatibilidade de profundidade de rosca, faces em contato, ocultar, filtro, movimento, estudo de movimento, varredura, faixa de movimento, verificar
from: 71995d4a
---

Duas verificações rodam sobre as peças como elas estão posicionadas: **Colisão** procura material sobreposto neste instante, e a **verificação de movimento** move uma junta por toda a sua faixa e procura sobreposições ao longo do caminho.

## Verificar interferência

1. Abra ou crie uma montagem (veja [Montar uma montagem com juntas](topic:build-assembly)).
2. Escolha {{ui:Colisão}}.

A barra de status informa o resultado:

- "Nenhuma interferência entre 3 peças (… ms)." Nada se sobrepõe.
- "Interferência: Flange1 e Flange2: Sobreposição, 2,5 mm³." Cada par, o tipo de resultado e o volume que eles compartilham.

A caixa **Montagem** à esquerda mostra **Interferência**: "Nenhuma", "2 resultados" (os exibidos) ou "Não verificado". Com nada selecionado, o painel da direita lista cada resultado em **Interferência**.

O resultado é apagado sempre que a montagem muda. Execute {{ui:Colisão}} de novo depois de mover uma junta. Cada par de peças é comparado com todos os outros, então montagens grandes levam mais tempo.

### Tipos de resultados

| Tipo | Significa |
|---|---|
| **Sobreposição** | As peças compartilham volume: uma colisão real. |
| **Incompatibilidade de profundidade de rosca** | O volume compartilhado está dentro da rosca de uma peça, mas além da rosca da outra: um parafuso roscado mais fundo que o seu furo, ou um eixo liso em um furo roscado. |
| **Encaixe de rosca (roscas cosméticas)** | O volume compartilhado está dentro das roscas das duas peças: um parafuso em um furo roscado. Roscas cosméticas são desenhadas no tamanho total da rosca, então sempre se sobrepõem um pouco. |
| **Faces em contato** | Nenhum volume compartilhado, mas faces em contato (dentro de 0,001 mm). |

Roscas modeladas (veja [Roscas em eixos e furos, desenhadas ou modeladas](topic:threads)) são geometria real: o que elas compartilham é uma **Sobreposição**.

### Ocultar o que você não precisa ver

Em **Interferência**, **Mostrar** tem uma caixa para cada tipo: desmarque **Encaixe de rosca** e **Faces em contato** para ver somente as colisões que importam. **Ocultar este par** ao lado de um resultado oculta esse par de peças, qualquer que seja o tipo. Resultados ocultos são contados ("2 resultados ocultos por estes filtros"), e **Mostrar os pares ocultos novamente** os traz de volta. A barra de status conta os resultados ocultos também.

Os filtros são salvos com a montagem, e cada alteração é uma etapa de {{key:Mod+Z}}. **Varrer uma junta em busca de colisões** (abaixo) também os usa. Uma montagem com filtros é salva como versão 4, que versões anteriores do PartCraft recusam abrir em vez de perder os filtros.

## Observar o movimento

1. Selecione uma junta que se move (qualquer uma, exceto rígida) na lista à esquerda.
2. Arraste o controle deslizante sob um dos seus valores, como **Ângulo (°)** ou **Deslocamento (mm)**. A peça se move enquanto você arrasta.
3. Solte. A nova posição é mantida e pode ser desfeita com {{key:Mod+Z}}.

Você também pode digitar um ângulo ou deslocamento na caixa e pressionar {{key:Enter}}.

Uma junta em um laço fechado (uma articulação) move o laço inteiro: o valor que você arrasta é mantido e as demais juntas do laço acompanham (veja [Laços fechados](topic:build-assembly)).

## Varrer uma junta em busca de colisões

1. Selecione uma junta que se move.
2. Para uma junta com vários valores (cilíndrica, plana, esférica, pino em ranhura), escolha qual varrer em **Verificar movimentos**.
3. Escolha {{ui:Verificar o movimento quanto a colisões}}.

O PartCraft move esse valor por 25 posições em 24 passos iguais, mantendo os outros como estão: um ângulo de −180° a 180° (uma inclinação de −90° a 90°), um comprimento do negativo ao positivo do tamanho da maior peça. Ele informa:

- "Nenhuma colisão em nenhum ponto para Ângulo (°) de -180 a 180 (25 posições verificadas)."
- "6 de 25 posições colidem, a primeira em Ângulo (°) 45 (12,4 mm³)." A primeira posição que colide e a sobreposição ali.

Um valor que um acoplamento comanda não pode ser varrido: varra o valor que o comanda. O botão fica desativado para juntas rígidas, que não se movem. A varredura verifica somente as posições, não o caminho entre elas: uma peça fina poderia atravessar outra entre dois passos.

:::note
Esta varredura não para no contato (um estudo de movimento pode parar, abaixo), e a gravidade não foi implementada. Sem limites, a varredura cobre a faixa inteira; defina para o valor **Limites** (veja [Lista de peças, vistas explodidas e peças em movimento](topic:assembly-bom-explode)) e a varredura cobre apenas essa faixa, então uma dobradiça que abre 90° é verificada em 90°.
:::

## Um estudo de movimento

**Montagem › Movimento** comanda o valor de uma junta de um início até um fim, em um tempo que você define (velocidade constante, suavizada, senoidal ou de ida e volta), posiciona a montagem em cada passo com suas juntas e laços fechados, e informa quais colisões ocorrem e quão perto as peças chegam. **Adicionar um ponto** segue o meio de uma peça ou um ponto que você clicar nela, e o cartão plota sua posição, velocidade e aceleração, o valor da junta e a folga ao longo do tempo; **Salvar CSV** e **Salvar gráfico** os gravam. Velocidade e aceleração são calculadas a partir das posições registradas, então um pico agudo entre passos aparece baixo: use mais passos.

Depois de **Executar**, a barra **Percorrer a execução** move a montagem para qualquer passo (o tempo, o valor e se as peças colidem ali aparecem ao lado); a junta mantém o próprio valor, e **Voltar ao modelo** recoloca a montagem. As configurações do estudo são salvas no arquivo da montagem; seus resultados são refeitos por **Executar**.

### Parar quando as peças se tocam

Marque **Parar quando as peças se tocarem** e escolha **Executar**. O estudo observa as peças em cada passo. Quando duas peças que estavam afastadas se tocam, ou duas que estavam apenas apoiadas uma na outra se chocam, ele restringe esse passo e **termina ali**: o cartão diz em que valor e tempo e quais duas peças, e a vista fica na posição.

- Peças que já se tocam no início (faces juntas nas suas juntas) não param o estudo.
- **Sobreposição permitida a crescer (mm³)** é quanto duas peças que já se tocam podem se penetrar antes de isso contar (0,01 para começar).
- **Não parar para este par e executar de novo** ignora esse par. Pares ocultos pelos filtros de colisão e encaixes de rosca nunca param o estudo. A chave e os pares ignorados são salvos com o estudo.
- O contato é verificado **nos passos**: uma peça fina que passou inteiramente entre dois passos é perdida, então use mais passos para peças finas.
- Ele para; não empurra, não faz quicar nem desliza as peças, e não calcula forças.
- A verificação usa as peças facetadas do kernel de malha. Duas faces redondas de mesmo tamanho girando uma na outra podem se sobrepor em lascas: permita mais sobreposição ou ignore esse par.

## Um estudo de contato

**Montagem › Contato** mostra como uma montagem transmite suas cargas onde as peças se pressionam umas contra as outras. Cada peça traz seus próprios apoios, cargas e material do próprio estudo de **Simulação** (uma face fixa em uma peça, uma força em outra); aqui você escolhe os pares. **Adicionar um par**, depois **Escolher lado A** e clique em faces de uma peça, **Escolher lado B** e clique em faces de uma peça diferente (um clique em uma face escolhida a retira; Esc ou {{ui:Concluir}} encerra a escolha). Um par é **Sem atrito** (as peças se pressionam mas deslizam) ou **Colado** (permanecem juntas); o fator de rigidez define quão forte o contato resiste a afundar (20 é um bom começo; 1000 para um conjunto de aço rígido).

**Resolver** executa a carga em etapas e mostra a força de contato, a maior penetração, o maior deslocamento e a maior tensão. Uma peça sem par fica de fora e o cartão informa. Contato sem atrito não segura uma peça lateralmente: dê a cada peça um apoio no próprio estudo de Simulação, ou cole-a, senão as etapas podem não convergir. Os pares e as configurações são salvos no arquivo da montagem.

**Exportar deck do CalculiX** grava o mesmo modelo como arquivo de entrada do CalculiX (.inp). O CalculiX é um programa separado que você instala e executa por conta própria; **Ler resultados do CalculiX (.frd)** então lê os deslocamentos de volta na malha desta montagem e recusa um arquivo feito para outra malha. O solver aqui aceita plasticidade, mas não é dinâmica explícita, e nada aqui é uma análise certificada: peça a um engenheiro que verifique o que importa.

---
title: Verificar tensão e deflexão (Simulação)
summary: Escolha um material, fixe faces, acrescente forças, pressões ou o próprio peso da peça, resolva, e leia a tensão de von Mises, o deslocamento, o fator de segurança, as reações e as frequências naturais sobre o modelo, com o que o método pode e não pode dizer.
keywords: simulação, FEA, análise ao vivo, atualizar enquanto edita, quebrar, o que quebra primeiro, fator de carga, não linear, plasticidade, escoamento, deformação plástica, bilinear, contato, par de contato, penalidade, colado, contato sem atrito, CalculiX, .inp, .frd, elementos finitos, tensão, deformação, von Mises, deslocamento, deflexão, fator de segurança, escoamento, reação, carga, força, pressão, gravidade, peso próprio, fixo, sem atrito, apoio, restrição, material, aço, alumínio, titânio, ABS, PLA, náilon, frequência natural, modal, vibração, malha, tamanho do elemento, tetraédrico, tetraedros, malha tet, voxel, qualidade da malha, hexaedros, malha hexaédrica, hex, híbrido com predominância hexaédrica, tijolo, jacobiano escalonado, tensão principal, deformação equivalente, estimativa de erro, faces curvas, furos, arredondamentos, adaptativo, refinamento adaptativo, refinamento automático, h-adaptativo, convergência, convergência de malha, superfície exata, esfera, cone, toro, spline, forma livre
from: a22e8680
---

O ambiente Simulação responde à pergunta "vai dobrar ou quebrar sob esta carga?" para a peça que você está modelando. É um estudo **estático linear** (pequenas deflexões, o material permanece elástico) ou um estudo de **frequência natural**, resolvido em uma malha de tetraedros quadráticos que segue as faces da peça (ou, se você escolher, de pequenos cubos iguais). Ele trabalha sobre as faces nomeadas que o kernel de malha dá à peça (veja [O kernel de malha](topic:solid-kernels)).

Escolha **{{ui:Simulação}}** na caixa **{{ui:Ambiente}}** à esquerda da barra de ferramentas. A sua peça não muda; o estudo é salvo dentro do arquivo da peça e cada alteração nele pode ser desfeita.

## Montar um estudo

1. Pressione **{{ui:Novo estudo}}** no painel direito.
2. Escolha o **Material**. O painel mostra a sua rigidez (E), o coeficiente de Poisson, a densidade e a tensão de escoamento. Os valores são figuras típicas de manuais; os valores certificados do seu fornecedor podem diferir.
3. Escolha a **Malha**:
   - **Tetraédrica (precisa)**, o padrão: tetraedros de 10 nós cujas faces externas ficam sobre as faces da peça, com arestas curvas em furos, arredondamentos e outras faces redondas. Os nós sobre faces planas, cilíndricas, cônicas, esféricas e toroidais, faces de revolução e de extrusão, e faces de forma livre (B-spline) ficam sobre a superfície exata; qualquer outro tipo de face segue a sua malha de exibição, e a tabela de resultados diz quantas faces fizeram isso. A malha fica mais fina por conta própria perto de faces curvas, paredes finas e arestas vivas.
   - **Hexaedros (curvos, predominância hexaédrica)**, para estudos estáticos: tijolos quadráticos de 20 nós cujas faces externas ficam sobre as faces da peça, então um furo ou uma parede redonda é uma curva suave e não uma escada. Todo elemento é um hexaedro hoje (nenhum tetraedro é misturado). O PartCraft primeiro tenta uma grade regular de tijolos com os nós da superfície movidos para as faces exatas; uma peça de lados planos, ou um furo cujo tamanho se ajusta à grade, sai com tijolos limpos e quase quadrados. Quando a grade não consegue dar elementos limpos (uma peça muito curva ou fina), cada tetraedro da malha tetraédrica curva é cortado em quatro hexaedros, o que sempre funciona e segue todas as curvas. A tabela de resultados diz qual método foi usado e a qualidade dos tijolos (veja "A malha" nos limites). Estudos de frequência natural, térmicos, de flambagem e não lineares usam tetraedros: com um desses tipos a caixa mostra Tetraédrica.
   - **Cubos de voxel (rápido)**: a peça preenchida com cubos iguais. Rápido, mas as faces curvas viram degraus. Estudos salvos antes de existir a malha tetraédrica continuam com isso.
4. Deixe **Tamanho do elemento** vazio para um tamanho automático (cerca de 12.000 tetraedros, 3.000 hexaedros ou 20.000 cubos), ou digite um em milímetros. O painel mostra aproximadamente quantos elementos isso faz antes que os pontos mais finos sejam acrescentados. Com tetraedros, **Elementos menores em faces curvas** (ligado por padrão) refina furos e arredondamentos, onde a tensão costuma atingir o pico.

### Refinar automaticamente

Com tetraedros, um estudo estático ou de flambagem (sem carga térmica), um estudo de frequência natural e um estudo térmico estacionário oferecem **Refinar automaticamente (adaptativo)**. Marque-o e defina:

- **Erro alvo (%)**: a resolução para quando o erro estimado fica abaixo dele (1 % para começar).
- **Mais passadas**: o maior número de resoluções que ele pode fazer (5 para começar, no máximo 10).

Cada passada resolve, encontra os elementos com o maior erro estimado, divide-os (e os vizinhos que forem necessários para manter a malha inteira) e resolve de novo. Novos nós em faces curvas vão para a superfície exata. Os resultados então mostram uma tabela e um gráfico com, para cada passada, os elementos, as incógnitas, o erro estimado e a tensão máxima (ou temperatura) e o deslocamento (ou fluxo de calor), e uma linha dizendo por que parou: o alvo foi atingido, as passadas acabaram, a próxima malha seria grande demais, ou uma passada falhou (você então vê a última boa).

Leia a estimativa como uma estimativa. Ela (Zienkiewicz–Zhu, comparada com respostas exatas, lê cerca de 0,6 a 0,95 do erro verdadeiro) mede o erro sobre a **peça inteira**, então um pico de tensão em um furo ou em um arredondamento costuma ainda estar um pouco errado quando a estimativa parece pequena: para uma concentração de tensão, defina o alvo abaixo de 1 % e observe o pico se estabilizar de passada para passada. Em um canto interno vivo ou na borda de uma face fixa a tensão verdadeira é infinita, então a estimativa nunca chega lá: as passadas acabam.

**Frequências naturais e flambagem.** Para um estudo de frequência natural a estimativa cobre cada modo que você pediu, cada um contado do mesmo modo; a tabela e o gráfico seguem as duas primeiras frequências. Em uma peça só com faces planas, uma frequência só pode descer de passada para passada (cada malha mantém a anterior); faces curvas também se aproximam da sua forma verdadeira, o que pode mover uma frequência um pouco para qualquer lado. Para flambagem a estimativa cobre a pré-tensão e os modos de flambagem, e a tabela segue os fatores de carga. Verificado em uma barra de aço de 100 × 10 × 10 mm: a primeira frequência se estabiliza de 812,4 para 811,9 Hz em quatro passadas, 0,4 % abaixo de Euler–Bernoulli (que ignora o cisalhamento), e o fator de carga da coluna dentro de 0,5 % de Euler.

## Segurar e carregar

Todo estudo precisa de pelo menos um apoio e, para tensão, uma carga.

1. Pressione {{ui:Fixa}} na barra de ferramentas. O novo apoio fica selecionado e aguardando faces: clique nas faces que ficam paradas (clique de novo numa face para removê-la). Pressione **{{ui:Concluir seleção}}** ou {{key:Esc}} quando terminar. Cones azuis marcam as faces seguras.
2. Pressione {{ui:Força}} e clique nas faces sobre as quais a força atua. No painel, digite a **Força total** em newtons e escolha a sua **Direção**: para dentro da face, ou ao longo de um eixo. A força é dividida entre as faces escolhidas pela área. Setas laranja a mostram.
3. Pressione {{ui:Pressão}} para uma pressão em MPa (N/mm²) empurrando para dentro das faces escolhidas; uma pressão negativa puxa.

Mais tipos estão na lista **Adicionar** do painel: uma **Face sem atrito** (a face pode deslizar sobre si mesma mas não se afastar dela — use-a para planos de simetria e apoios suaves) e **Gravidade** (o peso próprio da peça, 9,81 m/s², na direção que você escolher).

Um apoio que deixa a peça livre para deslizar ou girar é recusado, dizendo qual movimento ficou livre.

## Resolver e ler os resultados

Pressione {{ui:Resolver}}. O trabalho roda em segundo plano; **{{ui:Parar}}** o cancela. Então:

- A peça é colorida pela **tensão de von Mises**; escolha **Deslocamento** ou **Fator de segurança** em **Mostrar**. A legenda dá a escala.
- Aponte para a peça para ler os valores sob o ponteiro.
- Marque **Forma deformada** para ver a peça dobrada (o movimento é ampliado pela **Escala**; o real é o da tabela).
- A tabela lista a maior tensão e onde ela está, o maior deslocamento, o menor **fator de segurança** (tensão de escoamento ÷ tensão de von Mises; abaixo de 1 o material escoa), a carga aplicada e as **reações** nos apoios (elas equilibram a carga), e a malha usada.

Para **frequências naturais**, escolha esse **Tipo**, defina quantos **Modos**, e resolva. Cada modo mostra a sua frequência e a sua forma (as formas são escaladas para 1 no seu maior movimento).

Se você alterar a peça, os resultados são marcados como desatualizados: resolva de novo.

## Escoamento e contato (estudos não lineares)

Dois outros tipos de estudo vão além de "o material permanece elástico":

- **Não linear (o material escoa)** segue a reta do material até a sua tensão de escoamento, depois uma inclinação mais plana (**Inclinação após o escoamento**, 1 % de E se deixada em branco). A carga avança em **Passos de carga**; um passo que não se estabiliza é dividido ao meio por conta própria. Os resultados acrescentam a **Deformação plástica** aos gráficos e dizem quanto da carga foi suportada. Se um passo ainda não conseguir se estabilizar, o estudo para no último passo bom e o painel ⚠ Problemas diz onde: a peça esgotou a sua resistência ali (um colapso), ou os passos são grandes demais.
- **Contato entre peças** deixa peças separadas da peça empurrarem umas às outras. Acrescente um **Par de contato**, escolha as faces do lado A (as faces que pressionam) com **{{ui:Selecionar faces}}**, depois o lado B com **{{ui:Selecionar faces do lado B}}**. Peças **sem atrito** empurram, deslizam e se separam; peças **coladas** ficam presas. Cada peça é malhada por conta própria, então uma pequena folga entre elas é aceitável. O contato é um método de penalidade: as peças afundam um pouco uma na outra (o **fator de penalidade** × E ÷ tamanho do elemento define a rigidez do contato). A tabela mostra o maior afundamento, e o painel de Problemas avisa quando passa de 1 % do tamanho do elemento: aumente o fator ou use elementos menores.

Ambos usam a malha tetraédrica. Atrito, grande deslizamento e grandes rotações não são resolvidos aqui.

## Rodar no CalculiX

**{{ui:Exportar}} › {{ui:Deck CalculiX (.inp)}}** (ou {{ui:Salvar um deck do CalculiX (.inp)}} no painel) salva o estudo como um arquivo de entrada para o CalculiX, um programa separado que você instala e roda por conta própria: a mesma malha, material, apoios, cargas e pares de contato, em mm, N e MPa. Rode-o, depois **{{ui:Exportar}} › {{ui:Resultados CalculiX (.frd)}}** lê o arquivo de resultado dele de volta na mesma malha e mostra o deslocamento (e a tensão de von Mises quando o arquivo tem tensões). Se você alterou a peça ou o tamanho do elemento no meio, a malha não é a mesma e o PartCraft diz isso: salve um novo deck.

## Quanto confiar nele

O PartCraft confere o seu solver contra fórmulas feitas à mão (a deflexão na ponta de uma viga em balanço PL³/3EI dentro de 1 %, o alongamento de uma barra PL/AE exatamente, a primeira frequência de uma viga em balanço dentro de 3 %, a tensão em volta de um furo em uma placa). Ainda assim, tenha em mente estes limites:

- **A malha.** Com tetraedros, o PartCraft confere a deflexão e a tensão de flexão de uma viga em balanço (dentro de 0,3 %), a tensão em um furo em uma placa (Kt, dentro de cerca de 1 %), um tubo grosso sob pressão (Lamé, dentro de 0,3 %) e a primeira frequência (dentro de 0,4 %). A tabela mostra a **qualidade da malha** (os menores e maiores ângulos entre as faces dos elementos; abaixo de cerca de 10° um elemento é ruim) e um **erro estimado de tensão**: se for mais de alguns por cento, resolva de novo com um tamanho de elemento menor, ou deixe o **Refinar automaticamente** fazê-lo. Em uma placa com um furo e uma barra com dois entalhes de borda, o refinamento automático chegou a 1 % do Kt do livro com cerca de um sexto das incógnitas que tornar a malha inteira mais fina exigia. Com cubos de voxel, um furo ou um arredondamento é uma escada no tamanho do cubo, então a tensão ali é grosseira.
- **A malha hexaédrica.** Verificada em laboratório contra o livro e contra os tetraedros: a deflexão na ponta de uma viga em balanço (0,10 % alta em 4.992 incógnitas; tetraedros: 0,14 % em 7.515), a tensão de pico na borda de um furo em uma placa (Kt de Heywood: 0,44 % baixa em 28.671 incógnitas; tetraedros: 2,4 % alta em cerca de 135.000) e um tubo grosso sob pressão (Lamé: tensão circunferencial 0,06 % alta e movimento radial 0,05 % alto em 27.225 incógnitas; tetraedros: 0,05 % em 17.844, então lá os hexaedros concordam mas usam mais incógnitas). A linha **Qualidade da malha hex** da tabela dá o método, o menor e o médio *jacobiano escalonado* (1 é um cubo perfeito; abaixo de cerca de 0,1 um elemento é ruim), os ângulos dos cantos, a razão entre a maior e a menor aresta, e quão longe o nó mais distante fica da sua face exata. Tijolos feitos pela grade costumam ficar entre 0,7 e 1; tijolos feitos por corte de tetraedros ficam entre 0,15 e 0,5 (ângulos de canto de cerca de 20° a 160°), o que custa um pouco de precisão para o mesmo número de incógnitas, e são mais numerosos. O tamanho do elemento é o tamanho do tijolo; o tamanho automático visa cerca de 3.000 tijolos (até o dobro quando tetraedros são cortados). A malha hexaédrica tem um só tamanho em toda parte (sem refinamento automático nem erro estimado), e o método de grade precisa de cerca de três tijolos atravessando uma parede fina.
- **Cantos internos vivos e as bordas de faces fixas não têm tensão de pico verdadeira.** O valor ali continua crescendo à medida que os elementos ficam menores. Leia as tensões um pouco afastadas desses lugares, ou arredonde o canto no modelo.
- **Resultados para ler.** Além da tensão de von Mises, deslocamento e fator de segurança, um estudo tetraédrico mostra a **tensão principal máxima e mínima** (tração e compressão) e a **deformação equivalente**. Marque **Mostrar malha** para ver os elementos.
- **Estudos estáticos são lineares e elásticos.** Para escoamento e contato use os tipos não lineares acima; grandes deflexões e fadiga não são resolvidas. Calor, tensão térmica e flambagem linear são tipos de estudo próprios: veja [Calor, tensão térmica e flambagem](topic:thermal-and-buckling).
- **Todo material é igual em todas as direções.** Plásticos impressos em 3D são mais fracos através das suas camadas, muitas vezes em um terço ou mais.
- Esta é uma versão de laboratório: confira de outra forma as peças que importam.

## Atualizar enquanto edita (Ao vivo)

Marque **{{ui:Atualizar enquanto eu edito}}** no bloco Resolver e as respostas da Simulação seguem as suas edições. Altere uma cota, uma carga, o material ou o ambiente e uma **resposta rápida** aparece de imediato, feita com elementos quatro vezes maiores que os do estudo; quando você para por um momento (um segundo, mais ou menos), a **resposta refinada** do próprio estudo substitui a rápida. Os resultados dizem qual você está vendo ("Resposta rápida" ou "Resposta refinada") e o tamanho do elemento. A resposta rápida serve para direção e ordem de grandeza: em uma viga em balanço de aço ela ficou dentro de 1 % na deflexão e cerca de 4 % na tensão da refinada. Confie na refinada para os números que você vai usar. Estudos estáticos, de frequência natural, térmicos e de flambagem funcionam assim; Ao vivo é uma configuração de exibição e não é salva na peça. Um Resolver que você mesmo pressiona fica como está até a próxima edição.

## Descobrir o que quebra primeiro (Teste de ruptura)

Para um estudo estático ou de flambagem, pressione **O que quebra primeiro?** no bloco **Teste de ruptura**. O PartCraft escala as cargas do estudo (forças, pressões e peso juntos) até a peça ceder e lista, do pior para o melhor, **o fator de carga até o primeiro escoamento** (o fator sobre as cargas de hoje em que a maior tensão de von Mises atinge a tensão de escoamento do material, com um marcador vermelho onde isso acontece) e **o fator de carga até a flambagem** para os mesmos apoios e cargas. Um fator de 4,3 significa que a peça suporta 4,3 vezes a sua carga antes de escoar; **um fator abaixo de 1 significa que ela já cede como carregada**, e isso aparece na lista de Problemas como um erro (o achado mais fraco é mostrado como uma nota mesmo quando tudo está bem). Os fatores vêm de um estudo linear em tetraedros no seu tamanho de elemento, então valem o que esse estudo vale: a tensão em um apoio fixo ou em um canto vivo não tem pico verdadeiro (veja acima), e o fator de escoamento ali fica do lado cauteloso. O seu assistente pode rodar a mesma verificação com a ferramenta `break_run`.

## Relacionados

- [Calor, tensão térmica e flambagem](topic:thermal-and-buckling)
- [Crescer uma forma a partir de cargas (Generativo)](topic:generative-design)
- [Medir distâncias, ângulos e massa](topic:measure)
- [O que ainda não está implementado](topic:not-built-yet)

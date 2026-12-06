---
title: Enviar um desenho para o laser
summary: Escolha o que cada camada faz (cortar, riscar, gravar, preencher, imagem), visualize os movimentos da cabeça, salve o G-code de modo laser GRBL, ou envie-o pelo navegador depois de percorrer o contorno do trabalho.
keywords: entrada, saída, perfuração, sobrecorte, perfuração pontilhada, ponto inicial, sentido de corte, laser, cortador a laser, gravador a laser, GRBL, G-code, gravar, preencher, tramado, gravação de imagem, riscar, cortar, Web Serial, Linux, percorrer o contorno, potência, velocidade, passadas
from: 97728358
---

O painel {{ui:Laser}} transforma as camadas de um desenho em um programa para um laser que roda GRBL (a maioria dos controladores amadores e de pequenas oficinas, de diodo e CO2). No PartCraft, escolha {{ui:Exportar}} › {{ui:Programa de laser…}}, depois {{ui:Adicionar contornos de um DXF…}}: os contornos e furos entram na camada CUT. As planificações de peças de chapa metálica também entram, com as suas linhas de dobra na camada BEND (veja [Chapa metálica](topic:sheet-metal)). As configurações são salvas no arquivo da peça ou da montagem.

:::warning
Teste cada configuração em sucata antes, use óculos de proteção adequados ao seu laser, mantenha a tampa fechada quando houver uma, e nunca deixe um laser ligado sem vigilância. Os números com que uma camada começa são marcadores, não recomendações para nenhum material.
:::

## Escolha o que cada camada faz

Cada camada do desenho é uma linha. {{ui:Faz}} a define como **Cortar**, **Riscar**, **Gravar linhas**, **Preencher formas**, **{{ui:Gravar imagem}}** ou **{{ui:Não enviada}}**, com um {{ui:Potência %}}, uma {{ui:Velocidade mm/min}} e um número de {{ui:Passadas}}.

- **Preencher** queima o interior de formas fechadas em linhas, separadas por {{ui:Espaçamento entre linhas}}, em um {{ui:Ângulo}}, nos dois sentidos ou em um só, com uma sobra para que a cabeça esteja em velocidade quando o laser ligar; o cruzado adiciona uma segunda passada a 90°. Uma forma com furo fica aberta no furo.
- **{{ui:Gravar imagem}}** transforma uma imagem em pontos (Floyd–Steinberg, Atkinson, ordenado, ou simples preto e branco com um limiar) ou, com *Níveis de cinza*, em potência variável.
- Ordem: imagens e preenchimentos primeiro, depois gravação de linhas, depois riscos, depois cortes, para que uma peça cortada não se mova enquanto é gravada. Dentro de uma camada, os caminhos vão **de dentro para fora** (um furo antes da chapa em que está), sempre o mais próximo a seguir.

## Guarde o que funcionou: as minhas configurações

Quando encontrar valores que funcionam, guarde-os com um nome. Na linha de uma camada, {{ui:Salvar como…}} pede um nome e uma nota e guarda o modo, a potência, a velocidade e as passadas dessa camada (para camadas de preenchimento e de imagem, também o espaçamento entre linhas, o ângulo, a sobra e o sentido). A lista {{ui:Minhas configurações}} em cada linha passa a oferecê-la; escolher uma copia os seus valores para a camada, como uma etapa de desfazer. As entradas que correspondem ao tipo da camada aparecem primeiro.

- O aplicativo não traz valores: a lista é sua e começa vazia. Teste em sucata e anote o que funciona.
- {{ui:Minhas configurações…}}, sob a tabela, renomeia uma entrada, edita a sua nota, a exclui, e exporta ou importa a lista como arquivo. Ao importar um nome que já existe, o aplicativo pergunta se deve manter os dois (o novo recebe "(2)") ou substituir.
- A lista fica guardada neste navegador, para todos os desenhos e para o CadCraft e o PartCraft aqui. Ela não é salva em um desenho: um desenho mantém os seus próprios números de camada, então abre igual em outro computador. Leve a lista para outro computador exportando e importando.
- Ainda não testado: as janelas do CadCraft Studio, e um laser real.

## Encontre os números para um material novo: grades de teste

Uma chapa nova e nenhum número? Pressione {{ui:Grade de teste…}} sob as camadas. O painel cria uma pequena grade rotulada própria, para queimar em sucata. O seu desenho e as suas camadas não são tocados: a visualização, {{ui:Salvar G-code…}}, {{ui:Percorrer o contorno}} e {{ui:Enviar trabalho}} funcionam todos sobre a grade enquanto o bloco estiver aberto, e {{ui:Fechar grade de teste}} devolve o trabalho do seu desenho. O envio permanece desligado até que a cabeça tenha percorrido esta grade, como para qualquer trabalho. O aplicativo não traz valores de materiais: cada faixa começa vazia e você a digita. Uma potência acima de 100 % ou mais de 20 linhas ou colunas é limitada, e o painel avisa. O bloco mostra o tamanho que a grade ocupa na mesa e avisa quando ela é maior que a mesa que você informou em {{ui:Máquina}}.

- **Potência e velocidade**: as linhas variam a potência, as colunas variam a velocidade (ou o número de passadas). Cada quadrado é cortado, riscado ou preenchido, e os números ao lado das linhas e colunas são queimados como traços com a potência e a velocidade de rótulo (começam com o menor dos seus intervalos). Observe a grade, escolha o quadrado que funcionou e digite a sua linha e coluna em {{ui:Salvar um quadrado como minha configuração}} para guardá-lo em Minhas configurações.
- **Espaçamento entre linhas**: quadrados preenchidos com uma potência e velocidade, do espaçamento mais próximo ao mais largo. Escolha o mais largo que ainda preenche de modo uniforme.
- **Kerf** (largura do corte): uma faixa com fendas de larguras escalonadas em volta de uma largura nominal, e uma faixa de lingüetas da largura nominal, ambas numeradas. Corte as duas, descubra a fenda em que uma lingueta entra justa: a largura do corte é cerca de (nominal − largura dessa fenda) ÷ 2 para essas configurações. Isso apenas mede o kerf; não desloca nenhum caminho.
- **Foco**: linhas paralelas numeradas com uma potência e velocidade. A cabeça pausa antes de cada linha (`M0`): mova-a à mão para uma nova altura, retome no controlador, e a linha mais fina e nítida mostra o melhor foco. Em uma máquina com eixo Z, a grade pode alterar a altura sozinha (veja [Uma máquina com eixo Z](topic:laser-cutting#a-machine-with-a-z-axis)).

Ainda não testado: uma máquina real e as janelas do CadCraft Studio.

## Várias operações em uma camada

Uma camada pode executar mais de uma operação sobre as suas próprias formas, por exemplo preencher um logotipo e depois cortar em volta, sem copiar as formas para uma segunda camada. Sob uma camada que é Cortar, Riscar, Gravar linhas ou Preencher formas, pressione {{ui:Adicionar operação}}: aparece uma linha recuada com as suas próprias caixas {{ui:Faz}}, {{ui:Potência %}}, {{ui:Velocidade mm/min}} e {{ui:Passadas}}, as configurações que acompanham esse modo, e a sua própria lista {{ui:Minhas configurações}}. Uma camada pode ter até três operações extras (quatro no total). Uma camada que é {{ui:Não enviada}} ou uma camada {{ui:Gravar imagem}} não pode receber operações extras: se você mudar uma dessas camadas para um desses modos, as suas operações extras são retiradas e o painel informa isso; {{ui:Desfazer}} as traz de volta.

- {{ui:Remover}} retira uma operação extra. {{ui:Mover para cima}} e {{ui:Mover para baixo}} trocam uma operação com a vizinha (a primeira extra troca com a própria linha da camada).
- A visualização desenha cada operação, por exemplo as linhas de preenchimento e o contorno de corte juntos, e o tempo e o comprimento de queima se somam.
- O G-code gravado tem uma linha de comentário para cada uma, como `; layer A, operation 2 of 2: cut power 80% speed 300 x1`, e as palavras S e F mudam entre elas.
- Ordem: a menos que você marque {{ui:Manter esta camada junta}}, o trabalho inteiro ainda executa primeiro os preenchimentos, depois a gravação de linhas, depois os riscos, depois os cortes, em todas as camadas. Com a marcação, todas as operações dessa camada são executadas uma após a outra, na ordem das linhas, antes da camada seguinte; o grupo fica na posição do seu modo mais cedo.
- Entradas e saídas (abaixo): entradas, perfuração, sobrecorte e perfuração pontilhada são definidas em cada operação de Cortar ou Riscar; um ponto inicial ou sentido que você escolher na visualização vale para cada operação de corte ou risco daquela camada.
- Uma operação de preenchimento precisa de formas fechadas; linhas abertas na camada ficam para as outras operações, e o painel informa isso.

Ainda não testado: uma máquina real e as janelas do CadCraft Studio. Não implementado: operações extras em uma camada de imagem, um deslocamento de kerf para cada operação.

## Queime uma imagem apenas dentro de uma forma

Uma camada de imagem pode ser mascarada com formas. Desenhe formas fechadas (um círculo para um porta-copos, por exemplo) em uma camada própria. Na linha da imagem, em {{ui:Camada de máscara}}, escolha essa camada e depois {{ui:Dentro das formas}} ou {{ui:Fora das formas}}. Só a parte escolhida é queimada, e a visualização, o tempo e o G-code salvo acompanham isso.

- Uma forma dentro de outra forma é um furo, então dois círculos, um dentro do outro, formam um anel.
- {{ui:Borda suave (mm)}} esmaece a queima ao longo dessa distância (de 0 a 20 mm) em vez de parar na linha. A borda suave é aplicada antes de a imagem ser tramada, então o esmaecimento aparece como pontos que afinam.
- Só formas fechadas contam. Linhas abertas na camada de máscara são ignoradas, e o painel informa quantas. Se a camada de máscara não tiver nenhuma forma fechada (ou não existir), a imagem é queimada inteira, com uma nota.
- A camada de máscara não é cortada, a menos que você lhe dê uma operação (por exemplo Cortar), e nesse caso ela é cortada depois que a imagem é gravada.

Ainda não testado: uma máquina real e as janelas do CadCraft Studio. Não implementado: uma segunda imagem como máscara, as partes transparentes de uma imagem como máscara.

## Gravação de profundidade em etapas

Uma imagem em cinza em que o escuro significa fundo (uma moeda, um mapa, um rosto) pode ser gravada em passadas escalonadas, de modo que as partes escuras sejam percorridas mais vezes que as claras. Na linha da imagem, em {{ui:Passadas de profundidade (0 = desligado)}}, digite o número de etapas (de 2 a 32). Oito etapas dão oito queimas, cada uma menor que a anterior: a etapa 1 cobre tudo que não é branco, e cada etapa seguinte cobre apenas a parte mais funda da anterior.

- {{ui:Profundo onde}} escolhe {{ui:Escuro é profundo}} ou {{ui:Claro é profundo}}.
- {{ui:Potência, primeiro degrau %}} e {{ui:Potência, último degrau %}} dão a potência da etapa 1 e da última etapa, subindo uniformemente entre elas. Valores iguais queimam cada etapa na mesma potência.
- {{ui:Pausa entre degraus (s)}} para a cabeça, com o laser desligado, por essa quantidade de segundos entre as etapas (de 0 a 600), por exemplo para refocar à mão.
- Com as passadas de profundidade ligadas, o método de imagem e os níveis de potência não são usados: cada etapa é uma queima simples. As {{ui:Passadas}} da camada repetem cada etapa. Uma máscara na camada se aplica a cada etapa.
- {{ui:Visualizar degrau}} mostra todas as etapas empilhadas ou apenas uma. O G-code tem um comentário `; depth step k of n` antes de cada etapa. Uma etapa sem nada a queimar é pulada, e o painel informa isso.

As passadas de profundidade precisam de uma camada de imagem, e o painel de Laser do PartCraft não tem camadas de imagem; por isso esta parte é para o CadCraft.

O tempo é a soma das etapas e das pausas. Ainda não testado: uma máquina real, a profundidade atingida em um material, e as janelas do CadCraft Studio. Não implementado: refocar sozinho entre etapas, uma imagem de profundidade feita a partir de um modelo 3D.

## Onde um corte começa e termina

Sob cada camada **Cortar** ou **Riscar** há uma linha, {{ui:Inícios e fins}}, vazia no começo:

- {{ui:Entrada}} e {{ui:Saída}}: **Reta** ou **Arco**, com um comprimento em mm. Uma entrada fica do lado da sucata: fora de uma peça, dentro de um furo, de modo que a marca de perfuração e a ponta final caiam no desperdício. Um arco é um quarto de círculo que se une ao contorno suavemente; uma entrada reta encontra-o a 45°. Uma entrada que cruzaria outra linha, ou que entraria na peça (um arco grande demais para um furo pequeno), é omitida para essa forma, e o painel informa quantas.
- {{ui:Atraso de perfuração (s)}}: a cabeça para no início de cada caminho e o laser fica ligado por esse tempo. Isso é escrito como `M3`, `G4 P` e a palavra de modo de novo, porque no modo dinâmico (`M4`) uma cabeça parada queima com potência zero. Ele soma o atraso à estimativa de tempo para cada caminho.
- {{ui:Sobrecorte (mm)}}: o caminho continua além do seu início por essa distância, antes da saída, para que a junção seja queimada por completo.
- {{ui:Perfuração: queimar (mm)}} e {{ui:pular (mm)}}: a linha é queimada no primeiro comprimento, pulada (laser desligado) no segundo, e assim por diante; o último trecho é encurtado. Funciona em caminhos abertos e fechados. Um contorno perfurado não tem entradas nem sobrecorte.

Com várias passadas, as entradas e o atraso de perfuração valem apenas na primeira passada; as passadas seguintes começam no contorno.

Para escolher onde um contorno começa e em que sentido percorre, clique com o botão direito nele na visualização: {{ui:Começar aqui}}, {{ui:Percorrer no sentido horário}}, {{ui:Percorrer no sentido anti-horário}}, {{ui:Como desenhado}} ou {{ui:Redefinir esta forma}}. Um pequeno ponto roxo com uma seta mostra cada início e o seu sentido; as entradas são desenhadas em cinza mais escuro. {{ui:Redefinir todos os inícios}} apaga todas as escolhas. As escolhas são salvas com o trabalho e são encontradas de novo pelo contorno mais próximo: se você alterar o desenho de modo que um início não esteja mais sobre uma forma, o painel informa que ele foi deixado de fora. Um toque longo em uma tela sensível ao toque ainda não abre o menu.

Ainda não testado: uma máquina real, compensação de kerf junto com entradas (não há compensação de kerf), abas, entradas em caminhos abertos, as janelas do CadCraft Studio e telas sensíveis ao toque.

## Uma máquina com eixo Z

Se a cabeça do seu laser sobe e desce por motor, marque {{ui:Esta máquina tem eixo Z}} em {{ui:Máquina}}. Digite o {{ui:Avanço Z (mm/min)}} e o {{ui:Z mais baixo (mm)}} e o {{ui:Z mais alto (mm)}} que a cabeça pode atingir. Então, duas caixas aparecem em cada camada (e em cada operação extra):

- {{ui:Deslocamento do foco (mm)}}: o Z em que a camada queima, uma vez, por exemplo para focar em uma tábua grossa sem calços.
- {{ui:Passo para baixo (mm)}}: a cabeça desce essa distância antes de cada passada após a primeira, de modo que uma compensado de 6 mm cortado em três passadas com passo de 2 queima em Z 0, -2 e -4, e o feixe permanece em foco conforme o corte se aprofunda. Abaixo da camada, o painel lista o Z de cada passada.

Z 0 é onde você define o zero da peça na máquina, e um Z negativo fica mais baixo. O arquivo nunca define o zero de Z por conta própria, e só move Z com o laser desligado (o controlador recebe `M5` antes, e o avanço da queima seguinte é escrito de novo). No fim, a cabeça volta a Z 0 e depois a X0 Y0. Se uma passada for para fora do Z mais baixo ou mais alto que você digitou, o painel informa a camada e a passada, e nada é salvo ou enviado até que você altere isso. Percorrer o contorno nunca move Z.

Com passos de profundidade ligados para uma imagem, o passo para baixo se aplica às passadas de cada etapa. Em {{ui:Grade de teste…}}, a grade de foco oferece {{ui:Passo em Z automático}} com um {{ui:Passo em Z (mm)}}: a linha 1 queima em Z 0, a linha 2 uma etapa acima, e assim por diante, sem pausa. Experimente em sucata antes. Testado em laboratório lendo o arquivo; não testado em uma máquina real.

## Um acessório rotativo

Um acessório rotativo gira uma peça de trabalho redonda (um copo, uma caneca, uma caneta) sob o laser. Ele é encaixado no lugar de um motor de eixo, então o controlador continua contando o percurso nesse eixo, e o arquivo precisa pedir mais ou menos dele. Marque {{ui:Acessório rotativo (rolo ou mandril)}} em {{ui:Máquina}}, e os tamanhos do seu desenho saem como os tamanhos na superfície: um nome desenhado com 60 mm de altura tem 60 mm de altura em volta do copo, sem ficar achatado ou esticado.

- {{ui:Tipo de acessório}}: um {{ui:Rolete}} gira a peça de trabalho por atrito, então a peça se move tão rápido quanto a superfície do rolete, e o {{ui:Diâmetro do rolo (mm)}} é o que conta, seja qual for a peça de trabalho. Um {{ui:Mandril}} segura a própria peça de trabalho, então o {{ui:Diâmetro da peça (mm)}} conta.
- {{ui:Substitui o eixo}}: o eixo que o acessório assumiu (geralmente Y). Só esse eixo é escalado.
- {{ui:Milímetros por volta (como o controlador conta)}}: o percurso que o controlador recebe nesse eixo para uma volta completa do rolete (rolete) ou do mandril (mandril). Para descobrir, envie um pequeno movimento de teste nesse eixo, anote a distância enviada e o ângulo que a peça girou, digite ambos em {{ui:Descobrir}} e pressione o botão: o valor é preenchido (100 mm enviados que giraram 90° dão 400 mm por volta).

O arquivo grava o eixo de giro vezes a escala, e desacelera ou acelera cada movimento para que a velocidade na superfície seja a velocidade que você digitou. O cabeçalho do arquivo informa o que foi usado. Uma grade de teste passa pelo mesmo gravador, então também é escalada. O painel mostra a escala, o sentido em volta da peça, e quantos milímetros e graus o trabalho cobre. Se o trabalho for mais longo que a volta, um aviso informa isso (uma faixa completa é um trabalho desejado, então salvar e enviar continuam funcionando). Com um rolete, o diâmetro da peça de trabalho é opcional e usado apenas para essa verificação.

Linhas de varredura que correm ao longo do eixo de giro fariam o acessório oscilar para frente e para trás na velocidade de varredura: o painel informa isso para uma camada de preenchimento ou de imagem; gire o ângulo de varredura em 90°. O comprimento da mesa no eixo de giro não é verificado.

Definir o foco sobre uma superfície redonda é tarefa sua, assim como verificar as configurações do próprio acessório no controlador. Experimente tudo em sucata antes. Não testado: um acessório rotativo real e uma máquina real, e as janelas do CadCraft Studio. Não implementado: saída como ângulo em um eixo A, cones, e um rotativo com um cortador de plasma (a marcação não é oferecida ali).

## Visualizar, depois salvar

A visualização desenha o que a cabeça faz: linhas de queima em cor, movimentos rápidos em cinza, e uma caixa verde em volta de tudo o que é queimado. Abaixo dela ficam o tamanho, o comprimento da queima e uma estimativa de tempo (sem aceleração; uma máquina real leva mais tempo). {{ui:Salvar G-code…}} grava G-code de modo laser GRBL: `$32=1`, `M4` (ou `M3`) com valores S, movimentos `G0` e `G1`, `M5` no fim. X0 Y0 é o canto inferior esquerdo do trabalho, a menos que você escolha a origem do desenho: defina o zero de trabalho da sua máquina ali. O G-code segue o modo laser documentado do GRBL; ainda não foi testado em um laser real.

## Enviar pelo navegador

No Chrome e no Edge, {{ui:Conectar…}} pede que você escolha a porta USB do laser. Nada se conecta nem envia até que você pressione um botão. Pressione {{ui:Percorrer o contorno}} primeiro: a cabeça percorre a caixa do trabalho com o laser **desligado** (ou na potência baixa que você definir para um ponteiro), para que você veja onde ela vai queimar. Só então {{ui:Enviar trabalho}} é habilitado, e ele se desabilita de novo se você alterar qualquer coisa. {{ui:Pausar}} segura a cabeça, {{ui:Parar}} a segura, reinicia o controlador (o laser se desliga) e envia `M5`. Onde falta o Web Serial (Firefox, Safari e CadCraft Studio, cujo navegador embutido ainda não o tem), salve o G-code e envie-o com o programa do próprio laser.

Um cortador de plasma precisa de um arquivo diferente (tocha ligada e desligada, uma pausa de perfuração, três alturas): veja [Salvar um desenho para um cortador de plasma](topic:plasma-cutting).

## Não implementado

Formatos de outros controladores (Ruida, lasers Marlin, arquivos de fabricantes), abas, entradas em caminhos abertos, compensação de kerf (a grade de teste mede o kerf, mas não desloca caminhos), tabelas de materiais (o aplicativo não traz nenhuma; mantenha as suas em Minhas configurações), saída como ângulo em um eixo A, cones, calibração por câmera.

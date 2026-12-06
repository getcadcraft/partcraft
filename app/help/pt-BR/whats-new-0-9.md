---
title: Novidades da versão 0.9 (anterior)
summary: O PartCraft 0.9 acrescenta concordâncias entre faces e espessamento em sólidos, montagens com milhares de peças, um cofre de Documentos com revisões, um complemento de análise de tensão sólida, dez métodos de arco, tamanhos de perfis de aço do Reino Unido, uma etapa de Impressão e complementos de impressão em resina.
keywords: novidades 0.9, versão anterior, notas de versão, concordância entre faces, rolamento de esfera, concordância de várias arestas, espessar, sólido a partir de superfícies, step shell, sólido iges, arredondamentos de escaneamento, montagem grande, exibição leve, 20000 peças, documentos, cofre, check out, revisão, lançamento, onde é usado, link rhino, grasshopper, 3dm, cursores, chão de fábrica, fila de trabalhos, solid fem, elementos finitos, von mises, frequência natural, métodos de arco, arco de 3 pontos, perfis de aço do reino unido, etapa de impressão, resina, goo, ctb, mesa, planificar, novidades, registro de alterações, 0.8, 0.8.1, versão, novos recursos, análise ao vivo, atualizar enquanto edita, quebrar, o que quebra primeiro, fator de carga, não linear, escoamento, deformação plástica, contato, calculix, estudo de movimento, folga, superfícies, nurbs, suavizar, casco, zebra, engenheiro, gerador, peça gerada, esboço a partir de uma foto, escalar para impressão, dividir para impressão, contração, chapas encaixadas, g-code, desenho, cotar os furos, assistente, mcp, idiomas, linhas da barra de ferramentas
from: 303f539d
---

Isto é o que mudou no PartCraft 0.9, em comparação com a 0.8.1. Superfícies livres agora se fecham em sólidos, montagens com milhares de peças continuam utilizáveis, um cofre de Documentos guarda revisões, e um complemento Solid FEM verifica a tensão em uma peça. Cada item diz onde encontrá-lo.

## Novo na 0.9.1

- **Exportação STEP exata.** {{ui:Exportar}} › {{ui:STEP AP242 (sólido exato)}} e {{ui:STEP AP214 (sólido exato)}} agora funcionam. Furos, saliências, arredondamentos, cones, esferas e toros são gravados em suas superfícies verdadeiras, com círculos verdadeiros como arestas, para que outro programa de CAD ou CAM possa reconhecer um furo como furo. Laterais de spline, roscas modeladas e malhas importadas continuam como facetas planas no mesmo sólido. Veja [Exportar para impressão, STEP e DXF](topic:export-files#for-other-cad-programs-step).
- **STEP entra, STEP exato sai.** Um arquivo STEP que você abre mantém as suas próprias faces planas, cilindros, cones, esferas e toros, então {{ui:Exportar}} › {{ui:STEP AP242 (sólido exato)}} os grava de volta como superfícies verdadeiras em vez de facetas: uma viga de fornecedor com furos de parafuso sai com as mesmas faces com que entrou, mais o que você cortou nela. Faces de spline, de revolução e varridas do arquivo continuam como facetas, e o mesmo vale para corpos vindos de STL, OBJ e 3MF. Abra o arquivo STEP de novo para uma peça salva antes. Veja [Abrir um arquivo STEP e construir sobre ele](topic:import-step).
- **Círculos verdadeiros no DXF da face.** {{ui:Exportar}} › {{ui:DXF do esboço ou da face plana}} com uma face plana escolhida agora grava furos redondos como círculos, com o próprio centro e raio do furo, para uma mesa de laser, de plasma ou de jato d'água. Outras arestas redondas continuam sendo facetas.
- **STEP exato para a oficina.** Em {{ui:Manufatura}}, {{ui:STEP exato (coordenadas de trabalho)}} grava a peça com a sua origem na origem de trabalho da preparação e Z ao longo do eixo da ferramenta, as coordenadas que o G-code usa. Veja [Criar trajetórias e G-code](topic:manufacture#exact-step-for-the-shop).

## Novo

### Superfícies e sólidos

- **Concordância entre faces.** Escolha {{ui:Superfícies}} na caixa {{ui:Ambiente}}, depois {{ui:Concordância entre faces}}. Escolha as duas faces de um sólido, digite o raio (e {{ui:Raio na extremidade (mm, 0 = o mesmo)}} para um raio que muda ao longo da aresta). A linha de resultado diz quão longe a concordância está da esfera de rolamento ideal, e um raio que não cabe é recusado com a face nomeada. {{ui:Concordância de várias arestas}} arredonda muitas arestas em uma só etapa; marque {{ui:Cantos (retalho esférico onde três se encontram)}} para um canto esférico onde três arestas arredondadas de faces planas se encontram. Veja [Superfícies livres (NURBS)](topic:nurbs-surfaces).
- **Espessar em um sólido.** {{ui:Dar espessura para formar um sólido}} no mesmo ambiente dá a uma superfície uma espessura; {{ui:Outro lado}} a faz crescer para o outro lado. Uma dobra ou um cruzamento que se fecha sobre si mesmo é recusado, com a superfície e o lugar nomeados.
- **Sólidos a partir de superfícies.** Superfícies aparadas podem ser unidas com união, subtração e interseção e incorporadas à peça como um só passo de desfazer. O STEP grava um sólido como uma casca fechada e o IGES como um sólido; ambos voltam como um sólido. Se as faces não se emparelham aresta a aresta, o arquivo recebe faces separadas e a linha de status diz isso. Sólidos também podem ser feitos no editor de nós; veja [Editor de nós](topic:nodes).
- **Arredondamentos de aro e variáveis em escaneamentos.** Quando você ajusta superfícies a um escaneamento, arredondamentos de aro (toros) e arredondamentos de raio variável ao longo de uma aresta bastante reta também são procurados e listados com o seu raio. Foi testado apenas em escaneamentos inventados.

### Montagens, documentos e vínculos

- **Montagens grandes.** Peças que são cópias compartilham uma malha, e {{ui:Vistas}} › {{ui:Exibição leve}} desenha caixas para que a vista continue se movendo (ela liga sozinha para montagens muito grandes; a seleção e as juntas ainda usam as peças reais). A árvore de peças mostra as suas primeiras linhas e um botão {{ui:Mostrar mais 700}} para o resto. Arquivos de montagem podem conter até 50.000 instâncias e 100.000 juntas. Veja [Montar uma montagem](topic:build-assembly).
- **Documentos.** {{ui:Documentos…}} no grupo **Arquivo** abre uma caixa de diálogo sobre uma pasta de projeto: fazer check-out e check-in, letras de revisão, estados (em andamento, para revisão, liberado, obsoleto), histórico, onde é usado e lista de materiais. Veja [Documentos e revisões (o cofre)](topic:documents-walkthrough).
- **Vínculo ao vivo com o Rhino.** Um script, `cadcraft_link.py`, observa um documento do Rhino ou do Grasshopper e envia para o PartCraft apenas o que mudou, onde um recurso importado é reconstruído com a nova forma. É em um sentido só e precisa do Studio. Veja [Vínculo .3dm ao vivo](topic:live-3dm-link).
- **Veja os cursores uns dos outros.** Em uma sessão compartilhada, o cursor de cada pessoa aparece com o seu nome e o recurso que ela selecionou. Veja [Trabalhar ao vivo com outras pessoas](topic:work-live).
- **Chão de fábrica.** Ligue o complemento Chão de fábrica em {{ui:Configurações}} › {{ui:Complementos}}. Depois de postar um programa em {{ui:Manufatura}}, a sua aba pode {{ui:Adicionar à fila de trabalhos da fábrica}} ou {{ui:Salvar como arquivo de trabalho}}. Ele nunca envia nem inicia uma máquina.

### Análise e peças

- **Complemento Solid FEM.** Ligue {{ui:Solid FEM}} em {{ui:Configurações}} › {{ui:Complementos}} (ele fica desligado até você fazer isso) e uma aba {{ui:Solid FEM}} aparece no painel direito. {{ui:Malhar a peça}}, escolha as faces fixas e as cargas na vista 3D, {{ui:Resolver}}, e desenhe o deslocamento, a tensão de von Mises ou uma forma modal com {{ui:Mostrar no modelo}}. Veja [Solid FEM: uma verificação de tensão](topic:solid-fem-check).
- **Arco em esboços, de dez formas.** A seta ao lado de {{ui:Arco}} na barra de ferramentas de esboço lista 3 Pontos, Início Centro Fim, Início Centro Ângulo, Início Centro Comprimento, Início Fim Ângulo, Início Fim Direção, Início Fim Raio, Centro Início Fim, Centro Início Ângulo, Centro Início Comprimento e Continuar. Veja [Desenhar um arco por dez métodos](topic:sketch-arc-methods).
- **Perfis de aço do Reino Unido.** Perfis estruturais podem usar 976 seções do Reino Unido (UB, UC, PFC, EA, UEA, CHS, SHS, RHS); digite um tamanho como `305x165x40 UB`. Veja [Perfis estruturais](topic:structural-members).

### Impressão

- **Etapa de impressão.** O botão {{ui:Etapa de impressão}} na barra de ferramentas (complemento Impressão 3D, ligado por padrão) põe os corpos da sua peça em uma mesa tracejada: {{ui:Planificar}}, {{ui:Girar 90°}}, {{ui:Organizar na mesa}}, {{ui:Encaixar tudo na mesa}}, {{ui:Visualizar camadas}}, depois {{ui:Enviar para a impressora 3D}} por USB, Klipper (Moonraker), OctoPrint ou PrusaLink. Nada é enviado até você confirmar, e a sua peça nunca é alterada. Para um arquivo STL ou 3MF, veja [Preparar uma peça para impressão 3D](topic:print-3d).
- **Impressão em resina.** Complementos em {{ui:Configurações}} › {{ui:Complementos}}, todos desligados até você ligá-los: um fatiador de resina, um teste de exposição e formatos de arquivo Elegoo GOO, SL1, Chitubox CBDDLP/CTB e Anycubic. O fatiamento roda em uma thread de trabalho, então a página continua responsiva.

## Em todos os aplicativos

- Toda dica ao passar o mouse é uma dica do Bootstrap.
- A dica de início tem um botão de fechar; ela continua fechada.
- Uma linha de abas de um painel que não cabe rola para o lado em vez de ser cortada.
- A aba do navegador mostra o nome do documento aberto antes de PartCraft | CadCraft.
- {{ui:Configurações}} mostra a {{ui:Disposição}} do ambiente como uma lista suspensa de opções, e a caixa de idioma lista todos os idiomas que a versão tem.
- Peso e Temperatura são tipos de unidade nas configurações de Unidades.

## Corrigido

- O menu Arco do esboço agora lista todos os métodos.
- A barra de ferramentas do complemento e o título da aba do navegador foram corrigidos em 2026-11-09.

## Limites declarados

- O STEP exato foi lido de volta no OpenCascade (sólidos válidos, volumes iguais aos calculados à mão). Ainda não foi aberto em todos os programas de CAD ou CAM, e uma montagem não é gravada como STEP exato.
- Nada foi impresso em uma impressora real. Fatiamento, G-code e arquivos de resina foram lidos de volta pelos nossos próprios programas ou por uma impressora de substituição; nenhum dos formatos de resina foi carregado em uma impressora, e os tamanhos e exposições das impressoras são pontos de partida.
- O Solid FEM é linear, isotrópico e elástico, com um material por peça, sem contato, escoamento ou flambagem. A tensão em faces fixas e cantos vivos depende da malha. É um auxílio de verificação, não revisado por um engenheiro.
- Os tempos de montagens grandes vêm de um servidor sem GPU; um quadro com detalhe total de 20.000 peças ainda leva segundos ali.
- Concordâncias funcionam em pares de faces; não há mistura geral de vértices nem concordância entre faces que não se encontram.
- O vínculo com o Rhino nunca rodou dentro do Rhino ou do Grasshopper reais. O Documentos foi testado por dois programas em uma pasta, não por duas pessoas em um compartilhamento de rede.
- A verificação manual de um ajuste de superfícies a um escaneamento real ainda não foi feita. Idiomas que não o inglês são rascunhos de máquina.
- Instaladores do Windows não são assinados digitalmente, e a imagem de disco do macOS não é notarizada. Veja [Solução de problemas](topic:troubleshooting).

Mudanças anteriores estão em [Novidades da versão 0.7](topic:whats-new-0-7).

## Anterior: 0.8 e 0.8.1

Isto é o que mudou nas versões 0.8 e 0.8.1, em comparação com a 0.7. A simulação responde enquanto você edita e diz o que quebra primeiro, montagens ganham estudos de movimento, e novos ambientes criam superfícies livres e peças dimensionadas pela física. A 0.8.1 é uma pequena versão de correções.

### Novo

**Simulação**

- **Atualizar enquanto eu edito.** Marque {{ui:Atualizar enquanto eu edito}} no bloco Resolver e as respostas seguem as suas edições. Altere uma cota, uma carga ou o material e uma resposta rápida, feita com elementos quatro vezes maiores, aparece de imediato; quando você para por cerca de um segundo, a resposta refinada do próprio estudo substitui a rápida. Os resultados dizem qual você está vendo. Em uma viga em balanço de aço, a resposta rápida ficou dentro de 1 % na deflexão e cerca de 4 % na tensão da refinada. Veja [Verificar tensão e deflexão](topic:simulation#update-while-you-edit-live).
- **O que quebra primeiro.** Para um estudo estático ou de flambagem, {{ui:O que quebra primeiro?}} no bloco **Teste de ruptura** escala as cargas até a peça ceder. Lista, do pior para o melhor, o fator de carga até o primeiro escoamento (com um marcador vermelho onde a tensão atinge o pico) e o fator de carga até a flambagem. Um fator abaixo de 1 significa que a peça já cede como carregada, e Problemas mostra um erro. Os fatores vêm de um estudo linear, então valem o que ele vale. Veja [Verificar tensão e deflexão](topic:simulation#find-out-what-breaks-first-break-it).
- **Escoamento e contato.** Dois tipos de estudo a mais: um não linear, em que o material segue a sua reta até a tensão de escoamento e depois uma inclinação mais plana, com a deformação plástica plotada; e um de contato, em que peças separadas se empurram (sem atrito) ou ficam presas (coladas). Um passo de carga que não se estabiliza, ou peças que afundam demais uma na outra, aparecem no painel de Problemas. Atrito, grande deslizamento, grandes rotações, grandes deflexões e fadiga não são resolvidos. Veja [Verificar tensão e deflexão](topic:simulation#yielding-and-contact-nonlinear-studies).
- **Decks para o CalculiX.** {{ui:Exportar}} › {{ui:Deck CalculiX (.inp)}} salva o estudo para o CalculiX, um programa separado que você instala e roda por conta própria; {{ui:Exportar}} › {{ui:Resultados CalculiX (.frd)}} lê o arquivo de resultado de volta na mesma malha. O PartCraft nunca inicia esse programa, e diz quando a peça mudou desde que o deck foi salvo.

**Montagens**

- **Estudos de movimento.** {{ui:Montagem}} › {{ui:Movimento}} comanda o valor de uma junta ao longo de um tempo que você dá (velocidade constante, suavizada, senoidal, ou de ida e volta), posiciona a montagem a cada passo com as suas juntas e laços fechados, e informa quais colisões ocorrem e quão perto as peças chegam. {{ui:Acrescentar um ponto}} plota a posição, a velocidade e a aceleração de um ponto, o valor da junta e a folga ao longo do tempo; {{ui:Salvar CSV}} e {{ui:Salvar gráfico}} os gravam. Depois de {{ui:Executar}}, a etapa na barra de execução move a montagem para qualquer passo. As configurações do estudo são salvas no arquivo da montagem. Velocidade e aceleração vêm das posições registradas, então use mais passos se um pico agudo aparecer baixo. Veja [Verificar uma montagem quanto a colisões e movimento](topic:check-assembly#a-motion-study).

**Superfícies e peças a partir da física**

- **Um ambiente Superfícies.** Escolha {{ui:Superfícies}} na caixa {{ui:Ambiente}} para curvas e superfícies NURBS ao lado da peça: {{ui:Curva}}, {{ui:Loft}}, {{ui:Varredura}}, {{ui:Casar}} e {{ui:Zebra}}, com continuidade (G0, G1 ou G2) medida sobre as superfícies exatas, e uma aresta pior do que você pediu listada em Problemas com uma correção de Casar. {{ui:Suavizar}} mede linhas de casco quanto a inflexões e saltos de curvatura, e refaz as irregulares dentro da sua tolerância. As superfícies são salvas no arquivo da peça e não mudam os recursos dela. Veja [Superfícies livres (NURBS)](topic:nurbs-surfaces).
- **O ambiente Engenheiro.** Escolha {{ui:Engenheiro}} no seletor de ambientes, escolha um gerador e clique em {{ui:Novo}}: um script dimensiona uma peça a partir do que ela precisa fazer (calor a mover, vazões, pressão, material, processo de impressão) com fórmulas clássicas e a constrói, depois devolve os números que usou com as suas fontes, as suas verificações de fabricação e arquivos para ferramentas de análise. As mesmas entradas dão a mesma peça em qualquer computador. O gerador fica guardado na peça, e abrir uma peça nunca roda um script. Veja [Peças a partir da física: geradores](topic:engineer-generators) e [Escrever um gerador](topic:write-a-generator).

**Esboços, desenhos e fabricação**

- **Um esboço a partir de uma foto.** {{ui:Recursos}} › {{ui:Mais}} › {{ui:Esboço a partir de uma foto…}} traça a imagem de uma peça plana sobre um fundo liso (contorno e furos) ou um desenho a caneta em linhas, arcos e círculos. Você dá uma medida, confere a prévia e faz o esboço. Veja [Esboço a partir de uma foto](topic:sketch-basics#a-sketch-from-a-photo).
- **Escalar e dividir para impressão.** {{ui:Exportar}} › {{ui:Escalar para impressão (STL ou 3MF)…}} escala por eixo sem alterar a peça, por exemplo por uma folga de contração. {{ui:Exportar}} › {{ui:Dividir para impressão (um zip de peças)…}} corta uma peça grande demais para a sua mesa em partes numeradas, unidas por pinos, chavetas, rabos de andorinha, furos de cavilha ou cavidades para ímãs. Veja [Imprimir em 3D](topic:print-3d).
- **Chapas encaixadas para G-code.** {{ui:Exportar}} › {{ui:Chapas encaixadas para G-code}} lê um DXF encaixado e cria um programa por chapa pelo pós que você escolher: furos e recortes primeiro, depois os contornos. Ele não planeja entradas, a ordem de corte nem as arestas compartilhadas. Veja [Encaixar peças planas em chapas](topic:nest-flat-parts#cut-the-sheets-g-code).
- **Desenhos que fazem mais sozinhos.** {{ui:Folha}} › {{ui:Automático}} escolhe a menor folha de tamanho A que comporta as vistas na maior escala padrão até 1:1. {{ui:Cotar os furos}} põe uma marca de centro em cada furo, uma chamada por tamanho e as posições a partir do canto inferior esquerdo da vista. Veja [Fazer um desenho](topic:drawing-pdf).

**Em todos os aplicativos**

- **Idiomas.** Os aplicativos vêm em 54 idiomas. Os que não são o inglês são rascunhos de máquina até que um falante nativo os revise.
- **Linhas da barra de ferramentas.** {{ui:Configurações}} › {{ui:Geral}} › {{ui:Linhas da barra de ferramentas}} escolhe Quebrar (como antes), 2 linhas ou 1 linha; uma barra que não cabe rola para o lado. A faixa de Recursos do PartCraft mostra a ferramenta mais usada em tamanho grande e esconde as variantes atrás de um botão dividido.
- **Conecte a sua IA.** O Studio é o centro para conectar um assistente de IA seu a todos os oito aplicativos, com permissão de somente leitura, sugerir ou editar para cada aplicativo. Um assistente conectado pode dimensionar uma peça a partir de uma frase, como um suporte para uma carga, mostrar o seu raciocínio e todas as verificações, e construí-la; ele informa o que não verificou (concentração de tensão, fadiga, fluência em plásticos). Veja [Usar o PartCraft com um assistente de IA](topic:use-with-ai-assistants).

### Corrigido na 0.8.1

- **Congelamento do cursor em tela cheia.** A seleção ao passar o mouse agora é limitada. A causa é a nossa melhor leitura e não foi confirmada com a pessoa que relatou.
- **Idioma em tempo de execução.** O Studio e as edições empacotadas podem trocar de idioma enquanto rodam; antes eram só em inglês. Isto ainda não foi testado em todas as plataformas: avise-nos se o idioma não mudar.

### Não nesta versão ainda

- Conectar a sua IA ainda não está concluído: conexão com um clique dentro do Studio, o conector hospedado para IA de navegador, a sua própria chave de API dentro do Studio e o pacote MCP publicado não são prometidos. O Studio não tem IA própria.
- O Studio não é assinado digitalmente: o Windows pode avisar, e o macOS pede clique com o botão direito e depois Abrir. Veja [Solução de problemas](topic:troubleshooting).
- Pilhas de tolerância ainda são em uma direção: veja [Cadeias de tolerância](topic:tolerance-stackup).
- O restante está em [O que ainda não está implementado](topic:not-built-yet).

Mudanças anteriores estão em [Novidades da versão 0.7](topic:whats-new-0-7).

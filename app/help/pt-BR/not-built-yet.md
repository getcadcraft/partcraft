---
title: O que ainda não foi implementado
summary: Tudo o que este build do PartCraft ainda não faz, de varreduras torcidas a exibição em polegadas, cotas ordenadas em desenhos e forças de contato entre peças em movimento, com o que fazer em vez disso hoje.
keywords: faltando, ainda não, limites, limitações, roteiro, kernel exato, arredondamento, chanfro, casca, varredura, loft, importação STEP, simulação, fabricação, varredura torcida, tangência final do loft, arredondamento de face, equações, polegadas, cotas de desenho, subconjuntos, nuvem, tablet, celular
from: 6e715889
---

O PartCraft é um build inicial. Esta página lista o que ele ainda não faz, para que você não procure, e o que fazer em vez disso hoje. Nada aqui tem data.

## Precisa de um kernel exato

Esta versão constrói cada peça com o kernel de malha (veja [O kernel de malha](topic:solid-kernels)). Tudo abaixo precisa de um kernel geométrico exato, que esta versão ainda não tem. Peças salvas com esses recursos ainda abrem: os recursos permanecem no histórico marcados como não implementados, e são mantidos quando você salva.

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| {{ui:Arredondamento}} e {{ui:Chanfro}} em arestas redondas; arredondamentos cujo raio muda ao longo da aresta; arredondamentos mesclados suavemente onde se encontram (o kernel de malha os chanfra em meia-esquadria) | Arredondamento e Chanfro funcionam em arestas retas entre faces planas; arredonde outros cantos no esboço antes de extrudar ({{ui:Arredondamento}} em um esboço, {{key:F}}) |
| {{ui:Casca}} abrindo faces curvas; paredes de espessuras diferentes | Abra faces planas; adicione material com extrusões onde uma parede precisar ser mais grossa |
| {{ui:Varredura}}, {{ui:Loft}}, {{ui:Saída}} em faces curvas; extrudar até uma face, a próxima face ou um vértice; extrusões cônicas | Extrude ou revolva, em etapas quando necessário; extrude até uma profundidade que você mede |
| {{ui:Nervura}} | Extrude o perfil da nervura |
| Superfícies: concluir um {{ui:Forma}} na peça, {{ui:Remendo}}, {{ui:Loft de superfície}}, {{ui:Superfície de Gordon}}, {{ui:Costurar}}, {{ui:Espessar}}, {{ui:Superfície deslocada}}, {{ui:Estender superfície}}, {{ui:Aparar superfície}} | Não disponível |
| Vários corpos: {{ui:Combinar}}, {{ui:Mover corpo}}, {{ui:Escalar corpo}}, {{ui:Matriz por caminho}}, recursos que criam um novo corpo | Um sólido; padrões e espelhos copiam recursos |
| Esboços, planos, eixos e pontos em faces que só um kernel exato consegue encontrar (uma face feita por um arredondamento, a parede de um furo, uma face de um sólido importado) | Esboce em planos base, planos de referência e nas faces planas de extrusões e revoluções |
| Um resultado de projeto generativo aberto como peça ou adicionado a ela (ele se torna um sólido importado) | Baixe o resultado como STL ou STEP |
| Editar as faces curvas de um arquivo STEP aberto como superfícies exatas; STEP exato de faces de spline, varridas e reveladas de um arquivo STEP; laterais de splines, roscas modeladas, corpos de STL / OBJ / 3MF e montagens; STEP para outros modeladores de peças | {{ui:Abrir}} lê STEP como triângulos e mantém as faces planas, cilindros, cones, esferas e toros do arquivo para a exportação ([Abrir um arquivo STEP](topic:import-step)); {{ui:Exportar}} › {{ui:STEP AP242 (sólido exato)}} grava cada face analítica exatamente e mantém essas como facetas ([Exportar](topic:export-files#para-outros-programas-de-cad-step)); a macro para outro modelador de peças ainda grava |
| Arcos verdadeiros nas vistas do desenho | Vistas e cortes são desenhados a partir das facetas |
| Volumes, áreas e distâncias exatas | {{ui:Medir}} fornece os números do sólido facetado, um pouco baixos em peças redondas; uma configuração **Curvas** mais fina os aproxima |

Algumas linhas nas tabelas abaixo sugerem um destes recursos como o caminho para contornar outra coisa. Essas sugestões valem quando um kernel exato estiver de volta.

## Recursos

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Recursos de complementos que leem o sólido da peça ou suas faces e arestas escolhidas, leem mais de um esboço, ou têm seus números dirigidos por equações | Um recurso de complemento lê suas próprias configurações e um esboço: veja [Recursos e suas opções](topic:features) |
| Arredondamentos de face, arredondamentos completos, arredondamentos com raios definidos em pontos ao longo de uma aresta | {{ui:Arredondamento}} com raio constante ou variável linear; vários recursos de arredondamento |
| Cascas com espessuras de parede diferentes | Uma espessura de {{ui:Casca}}; adicione material com extrusões onde uma parede precisar ser mais grossa |
| Saída em esboços de forma livre (splines) | {{ui:Saída}} funciona em faces planas, cilíndricas e cônicas |
| Varreduras torcidas, varreduras de parede fina e de superfície; tangência final no recurso Loft; um loft com um único trilho-guia; caminhos de spline | {{ui:Varredura}} com orientação fixa ou escala final; um loft com dois ou mais trilhos-guia: veja [Varredura, loft e saída](topic:sweep-loft-draft) |
| Nervuras a partir de arcos ou splines; nervuras crescendo perpendiculares ao esboço (a partir de uma vista superior); saída em nervuras; várias nervuras a partir de um esboço | {{ui:Nervura}} a partir de uma cadeia de linhas no próprio plano da nervura: veja [Nervuras e gussets](topic:rib) |
| "Até" uma superfície curva, "até o próximo" parando em uma face curva | Até uma face plana ou um plano de referência |
| Furos contrafurados, roscas em polegadas e de tubo, roscas cônicas, saídas de rosca e inícios de rosca chanfrados | Rebaixo com uma profundidade pequena; roscas métricas ISO e trapezoidais, cosméticas ou modeladas: veja [Roscas em eixos e furos, desenhadas ou modeladas](topic:threads) |
| Extrusões de parede fina | Desenhe as duas paredes do perfil |
| Cópias de padrão puladas uma a uma, padrões de preenchimento | Use recursos separados; padrões ao longo de uma curva: {{ui:Matriz por caminho}} |
| Copiar padrões, espelhos, arredondamentos, chanfros, cascas e sólidos importados | Copie o esboço ou o recurso em que foram construídos, ou faça um padrão dele |
| Tangência exata (G1) nos pontos extraordinários de uma forma; mesclar os remendos de uma forma em faces maiores | Aumente o Nível da forma: os remendos aproximados ficam menores; veja [Formas livres com Forma](topic:form-surfaces) |
| Uma forma feita de várias peças fechadas separadas em um único recurso; pontes entre formas | Uma peça fechada por recurso Forma; una-as com Unir |
| Escolher corpos de superfície na vista (exceto pontos de aparo e remendo); arredondamentos de superfície; desaparar; cópias G2; superfícies de Gordon tangentes a vizinhos curvos (tangentes a planos e faces planas são construídas) | Escolha-os pelo nome no painel do recurso; espesse primeiro, depois arredonde o sólido |
| Uma lista de corpos no histórico; deixar corpos ocultos fora das exportações | Renomeie e oculte corpos na lista de corpos do painel da peça; exclua ou suprima o recurso que criou um corpo para deixá-lo de fora |
| Uma escala não uniforme que mantém cilindros e cones analíticos; escala não uniforme de superfícies deslocadas | {{ui:Escalar corpo}} torna as faces curvas B-splines fechadas (dentro de 0,0000004 mm); uma escala uniforme continua exata |
| Combinar corpos de superfície; somas de Minkowski | {{ui:Costurar}} ou {{ui:Espessar}} primeiro, depois {{ui:Combinar}} |
| Análise de tolerâncias: acúmulos que fazem curvas (cadeias vetoriais 2D e 3D), sensibilidades calculadas a partir da geometria, Monte Carlo com outras distribuições, tolerâncias de tamanho em cotas de esboço, tolerância bônus pela condição do material | {{ui:Acúmulo}} em uma montagem: uma direção, pior caso e RSS, tolerâncias digitadas, a partir da tolerância geral da legenda ou de quadros GD&T: veja [Acúmulos de tolerância](topic:tolerance-stackup) |
| Encaixe: ordem de corte e entradas de corte, cortar arestas compartilhadas uma vez, peças que devem ficar juntas; sobras de rolos, estoque compartilhado entre projetos | {{ui:Encaixar peças planas em chapas…}} com espaçamento, margens, giros e fibra: veja [Encaixar peças planas em chapas](topic:nest-flat-parts); sobras de chapas são guardadas e usadas primeiro: veja [Guardar e reutilizar sobras](topic:nest-offcuts); planeje o corte no software da sua cortadora |
| Chapa metálica: ferramentas de conformação (persianas, amassados), dobras em loft, bainhas em arestas curvas, abas em uma perna de aba curva, formas de alívio que não sejam retangulares, desdobrar uma dobra selecionada na vista 3D; uma planificação exata para uma aba em aresta curva ou para um corte através de uma dobra | Abas, bainhas, degraus, abas em meia-esquadria e de contorno, dobras esboçadas, fechamentos de canto, conversão de sólido fino, tabelas de dobra e a planificação estão construídos: veja [Chapa metálica](topic:sheet-metal) |
| Análise de saída em montagens; encontrar a linha de partição; análise de espessura de parede | {{ui:Análise de ângulo de saída}} na peça, no Projeto: veja [Verificar saída para moldagem e fundição](topic:draft-analysis); abra cada peça de uma montagem para verificá-la |

## Esboços

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Estender elipses, splines e cônicas; arredondamentos de esboço entre curvas que não sejam duas linhas | Desenhe a curva até onde ela deve terminar, ou apare-a |
| Cópias por deslocamento de elipses, cônicas e splines que acompanhem alterações posteriores; deslocamentos de cadeias com cantos de spline vivos | Desloque de novo após a alteração; arredonde o canto antes |
| Relações coradiais e de perfuração; cotas ordenadas e de comprimento de arco | Concêntrica com Igual; cote a partir de um ponto de origem |
| Sólidos exatos a partir de um perfil de elipse, cônica ou spline no complemento Sólidos Exatos | A peça é construída no kernel de malha, e o complemento informa isso |
| Projetar arestas de forma livre (somente arestas retas e circulares são projetadas) | Desenhe uma spline sobre a aresta |
| Ligações de padrões, ligações de arestas projetadas e curvas ponderadas no texto de script do PartCraft além das próprias curvas (um script lista cópias de padrão como geometria simples e não guarda o que uma curva projetada segue) | Mantenha o arquivo da peça |
| Colar em outro programa (a área de transferência do sistema) | Exporte DXF, STEP, STL ou 3MF |
| Selecionar geometria sem um ponteiro | Precisa de um clique ou toque |

## Parâmetros e unidades

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Configurações que alteram materiais; uma tabela de projeto em CSV que desliga recursos | Configurações definem parâmetros e ligam e desligam recursos: veja [Configurações e tabelas de projeto](topic:design-tables); `partcraft variants` constrói configurações salvas pelo nome, com os recursos desligados inclusos: veja [Fazer um pacote de variantes a partir das suas configurações](topic:variant-pack) |
| Equações nos números dos painéis dos recursos mais novos (plano, varredura, saída e semelhantes) | Escreva-as em um script ou com `partcraft set` ([Scripts e linha de comando](topic:scripts-and-cli)) |
| Uma peça mostrada em polegadas | Os tamanhos são mostrados em milímetros; digite `2in` em uma caixa de número ou expressão e ele vira 50,8 |

## Arquivos

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Editar os recursos próprios de um sólido STEP importado (ele chega sem histórico) | Adicione ou corte material com seus próprios recursos |
| Ler cores e PMI de STEP. Nomes de produto e posicionamento na montagem são lidos somente por {{ui:Abrir vários STEP}}, achatados em um nível de peças (as subjuntas do próprio arquivo não viram subconjuntos do PartCraft) | Cores e PMI: não disponíveis. Nomes e posicionamento: [Abrir vários arquivos STEP de uma vez](topic:open-many-step-files) |
| Exportar glTF, OBJ, IGES, Parasolid; DWG de uma peça 3D (somente o pacote de variantes grava um DWG: a folha de desenho) | STL ou 3MF para malhas; STEP para sólidos; DXF para 2D |
| Abrir IGES ou arquivos próprios de outros programas (arquivos `.3dm` abrem como um corpo: [Abrir um modelo .3dm como corpo sólido](topic:open-3dm-files); arquivos `.FCStd` do FreeCAD abrem como uma peça: [Abrir um arquivo FreeCAD](topic:open-fcstd-files); projetos `.sc` abrem a partir dos sólidos salvos: [Abrir um arquivo de projeto .sc](topic:open-sc-files); um DXF abre como um esboço: [Abrir um desenho DXF como esboço](topic:open-dxf-sketch); peças `.sldprt` e montagens `.sldasm` abrem como corpos feitos de triângulos: [Abrir arquivos .sldprt e .sldasm](topic:open-solidworks-files)) | Peça STEP, ou uma malha STL, OBJ ou 3MF fechada: [Abrir um STL, OBJ ou 3MF](topic:open-meshes) |
| A partir de um arquivo `.sldprt` ou `.sldasm`: um histórico de recursos editável, esboços, equações, relações, cores e materiais; desenhos (`.slddrw`); componentes espelhados ou escalados; corpos de superfície que não fecham; algumas peças cujas faces o PartCraft não consegue fechar em um sólido | [Abrir arquivos .sldprt e .sldasm](topic:open-solidworks-files) diz o que vem; peça STEP |
| A partir de um arquivo FreeCAD (`.FCStd`): um histórico para mais de um corpo; históricos com recursos de furo, saliências até uma face, conicidades, varreduras, lofts, múltiplas transformações, recursos booleanos ou arredondamentos em arestas curvas; splines e cônicas nos seus esboços; fórmulas, planilhas, cores, cópias vinculadas, montagens e desenhos; formas guardadas em formato binário | Esses corpos chegam como as formas salvas: [Abrir um arquivo FreeCAD](topic:open-fcstd-files) |
| A partir de um projeto `.sc` ou `.solidcraft`: um histórico de recursos editável, esboços, juntas, desenhos, cores de faces isoladas; a forma final de um projeto salvo sem seus sólidos (o PartCraft não reconstrói a lista de recursos dele) | [Abrir um arquivo de projeto .sc](topic:open-sc-files) diz o que vem; salve o projeto como pacote `.sc` com seu modelo salvo, ou peça STEP |
| Estrutura de montagem (uma árvore com os nomes das peças) em STEP exportado | O STEP da montagem é um composto único dos sólidos posicionados |
| Salvar em uma pasta de sua escolha sem o download do navegador | Ative "perguntar onde salvar" nas configurações de download do navegador |

## Desenhos

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Cotas ordenadas colocadas por clique, cotas de comprimento de arco, tabelas de ajuste para códigos de ajuste, objetos de cota DWG | Cotas de nível, em cadeia e de linha de base, ou a configuração {{ui:Cotar os furos}} da folha: [Cotar um desenho](topic:drawing-dimensions) |
| Trazer ângulos de revolução, espaçamentos de padrão e a segunda profundidade de uma extrusão de dois sentidos da peça para a folha | Adicione a cota clicando |
| Uma verificação de desenho que julga se a peça está totalmente cotada ou se uma tolerância está certa | {{ui:Verificar desenho}} lista somente itens perdidos, cruzados, fora da folha e ausentes |
| Uma vista pictórica em perspectiva; uma linha de corte com mais de uma dobra ou com degraus; uma área de corte parcial que não seja um círculo | Cortes (quantos quiser, retos ou alinhados), detalhes, vistas auxiliares, de corte parcial e de quebra estão construídos: [Fazer um desenho](topic:drawing-pdf) |
| Fontes em itálico ou outras nas notas da folha, preenchimentos sólidos ou gradientes, uma hachura de desenho que siga a peça, copiar cotas, um símbolo de solda verificado contra ISO 2553 ou AWS A2.4 | Notas, tabelas, hachuras, imagens, símbolos de solda e de textura superficial e linhas livres estão construídos: [Notas, tabelas, hachuras, imagens e símbolos](topic:drawing-notes) |
| Vista de corte ao vivo: vários planos ou uma caixa de corte ao mesmo tempo, um contorno em volta do corte, salvar o corte no arquivo | Um plano por vez, em {{ui:Vistas}} › {{ui:Vista em corte}}; veja [Ver o interior com uma vista de corte](topic:section-view) |
| Em desenhos de montagem: cotas, exportação DWG ou DXF, uma lista de peças com linhas de subconjuntos ou dividida em folhas | Várias vistas, balões, a lista de peças e revisões estão construídos: [Desenhos de montagem](topic:assembly-drawing) |
| Manuais: arquivos STEP em {{ui:A partir de outro arquivo…}} do Illustrate, um modelo enviado diretamente do ModelCraft ou do BimCraft, 3D interativo dentro de um PDF | Abra o STEP no Projeto e inicie o manual com {{ui:A partir da peça aberta}}; salve o modelo como glTF (.glb); imagens PNG da vista 3D, ou imagens renderizadas do [ambiente Render](topic:render); o arquivo 3D interativo: veja [Iniciar um manual no Illustrate](topic:illustrate) |
| Renderização: seus próprios conjuntos de iluminação ou materiais salvos, um acabamento diferente em faces isoladas ou em corpos isolados de uma peça, preenchimento de cortes em uma imagem renderizada, uma volta de câmera com traçado de caminhos, acabamentos mostrados na própria vista 3D, e manter imagens renderizadas depois que a página é fechada | Um acabamento por peça (em uma montagem, por peça); salve imagens como PNG; veja [Renderizar uma peça ou uma montagem](topic:render) |

## Montagens

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Uma junta esférica limitada a um cone; juntas em faces curvas ou entre pontos; um came ou engrenagem calculado a partir das formas das peças (contato de dentes ou de superfície); contato que empurra, desliza ou faz quicar peças | Juntas rígidas, de revolução, deslizantes, cilíndricas, planas, esféricas e de pino em ranhura em faces planas, cada uma com seus próprios limites; acoplamentos de engrenagem, cremalheira e pinhão, parafuso e came a partir de números digitados; um estudo de movimento que para onde as peças se tocam: veja [Montar uma montagem com juntas](topic:build-assembly) e [Verificar uma montagem quanto a colisões e movimento](topic:check-assembly) |
| Fixar um padrão inteiro de furos em uma única etapa; pilhas de fixadores que se redimensionam quando uma peça muda; arruelas de mola e de trava, arruelas em polegadas, parafusos com outras cabeças; classes de folga de furo, verificações de torque ou resistência; encaixar em um eixo sem ressalto, ou por duas faces ao mesmo tempo | {{ui:Fixar}} um furo por vez e fixe de novo após uma alteração; uma peça lembra de uma relação: veja [Fixar um furo e peças que encaixam no lugar](topic:fasten-and-snap) |
| Passos de explosão que giram peças, e arrastar peças que as juntas posicionam | Passos de explosão retos; remova uma junta para mover uma peça à mão |
| Um subconjunto vinculado que se atualiza sozinho ou a partir de um caminho; editar juntas ou faces de um subconjunto no lugar; ler URDF, MJCF ou SDF em uma montagem | {{ui:Atualizar a partir do arquivo}} e selecione o arquivo de novo; {{ui:Salvar como arquivo próprio}} ou {{ui:Dissolver}} para alterar suas juntas ([Montar uma montagem com juntas](topic:build-assembly)); o PartCraft só grava descrições de robô ([Exportar uma descrição de robô](topic:export-robot)) |

## Fabricação

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Desbaste adaptativo 3D e desbaste por offset em 3D; acabamento waterline, pencil, radial e espiral; passes adaptativos escritos como arcos | Desbaste 3D em linhas retas e usinagem de resto: veja [Desbaste 3D e usinagem de resto](topic:rough-3d); acabamento Paralelo e Scallop: veja [Acabamento 3D](topic:finish-3d); faceamento 2,5 eixos, bolsão, adaptativo 2D, contorno, furação e chanfro: veja [Gerar trajetórias de ferramenta e G-code](topic:manufacture) |
| Código de swarf, trajetórias de desbaste de linhas de fluxo e multieixos, códigos de plano de trabalho inclinado (G68.2), verificações de colisão do porta-ferramenta e da máquina; simulação de cortes de 5 eixos e rotativos | Ferramenta inclinada para qualquer operação, acabamento de 5 eixos com fresa de topo esférica e acabamento rotativo no 4º eixo: veja [Usinagem de 4 e 5 eixos](topic:multi-axis) |
| Mandrilamento e roscas internas em torno, ciclos G71/G76, arcos em trajetórias de torneamento, ferramentas vivas, um contraeixo | Torneamento externo: faceamento, desbaste, acabamento, ranhura, corte, rosca, furação no centro: veja [Torneamento](topic:turning) |
| Apalpar um ângulo ou um canto, um ajustador de ferramenta, medir um tamanho contra uma tolerância | Apalpar uma face, um lado, um furo ou uma saliência para definir o deslocamento de trabalho: veja [Apalpamento](topic:probing) |
| Verificações de colisão do porta-ferramenta e da haste | Observe os avisos de comprimento de canal e verifique no simulador do seu comando |
| Ciclo de vida da ferramenta e ciclos de subprograma em um pós-processador; carregar arquivos de pós-processadores de outros programas | Escreva ou altere um pós-processador no formato próprio do PartCraft: veja [Pós-processadores que você pode editar](topic:post-processors) |
| G-code em polegadas (G20) | Somente milímetros (G21) |

## Simulação e projeto generativo

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Estudos não lineares: escoamento, grandes deflexões, contato entre peças, fadiga | Estática linear e frequências naturais: veja [Verificar tensão e deflexão](topic:simulation); mantenha o fator de segurança bem acima de 1 |
| Flambagem não linear (imperfeições, pós-flambagem, salto) | Fatores de carga de flambagem linear com uma margem generosa: veja [Calor, tensão térmica e flambagem](topic:thermal-and-buckling) |
| Radiação entre faces (fatores de vista), resistência de contato, materiais dependentes de temperatura, inércia na tensão térmica (ondas de choque térmico) | Radiação para o entorno, tensão térmica em regime permanente ou quase estático ao longo do tempo, propriedades constantes: veja [Calor, tensão térmica e flambagem](topic:thermal-and-buckling) |
| Refinamento automático para calor transiente e estudos com carga térmica; tornar a malha mais grossa onde o erro é pequeno; um alvo em uma grandeza local (a tensão de pico em um ponto) | **Refinar automaticamente** para estudos estáticos, de flambagem, de frequência natural e térmicos permanentes, sobre o erro na peça inteira: veja [Verificar tensão e deflexão](topic:simulation); de outra forma, reduza o tamanho do elemento |
| Cargas de rolamento e de parafuso, forças remotas, momentos, molas, deslocamentos prescritos | Forças e pressões em faces, gravidade; faces fixas e sem atrito |
| Simulação de montagens; materiais que variam com a direção (camadas impressas, compósitos) | Uma peça, um material isotrópico |
| Várias threads de solver para estudos tetraédricos, transferência de calor e projeto generativo; quaisquer threads em uma página que não seja isolada entre origens | Estudos voxel, flambagem, tensão ao longo do tempo e escoamento laminar usam as threads onde a página permite: veja [Configurações do PartCraft](topic:settings) |
| Escoamento turbulento com precisão de projeto (o modelo Spalart–Allmaras está incluído como experimental: atrito em tubo 30 a 34 % alto, recolamento em degrau 21 a 39 % curto; planejado: células mais finas perto das paredes), calor no escoamento, escoamento não estacionário (com precisão temporal), superfícies livres, fluidos não newtonianos, peças em rotação | Escoamento laminar, estacionário, isotérmico de fluido newtoniano, ou o modelo turbulento experimental para padrões qualitativos: veja [Simular escoamento de fluido](topic:flow-simulation); o painel avisa quando o número de Reynolds passa do laminar |
| Limites de tensão e regras de fabricação (saliências, direções de fresagem) no projeto generativo; vários materiais em uma forma | Forma mais rígida para um volume; verifique o resultado na Simulação: veja [Crescer uma forma a partir de cargas](topic:generative-design) |
| Um resultado como sólido editável (suave, paramétrico) | STL, STEP facetado ou uma peça com o resultado como sólido facetado importado |
| Projeto de máquinas elétricas: um rotor girando em um estator, torque em função do ângulo, aço saturando, ímãs que perdem força além do seu joelho, correntes parasitas e perdas no ferro e no cobre; campos magnéticos em 3D ou em malhas curvas | Magnetostática 2D linear em uma grade na biblioteca de análises: bobinas, ferro, ímãs permanentes na sua linha de recuo, entreferros, indutância e força de atração: veja [Campos magnéticos em 2D](topic:magnetic-fields-2d) |

## Scripts

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Ajuda ao passar o mouse, pontos de parada e passo a passo no editor de scripts | Localizar, dobrar e completar já estão (veja [Escrever e executar scripts](topic:craftscript)); para o resto, seu próprio editor: {{ui:Salvar}} e {{ui:Abrir}} no grupo Script movem scripts para dentro e para fora; as funções embutidas estão listadas em [A linguagem CraftScript](topic:craftscript-language) |
| Pontos de parada e passo a passo em um script | `disp` e `fprintf` pelo caminho; {{key:Mod+Enter}} executa algumas linhas selecionadas por vez |
| Campos e gráficos que um script mostra desenhados no ambiente Projeto; scripts que alteram os parâmetros da peça | Eles aparecem no ambiente Script; os scripts leem parâmetros com `param` (veja [Escrever e executar scripts](topic:craftscript)), e os alteram na aba {{ui:Parâmetros}} |
| Imagens e tabelas lado a lado com gráficos; editar um gráfico (zoom, limites de eixo) antes de salvá-lo | Lado a lado mostra os gráficos; salve um gráfico como PNG, SVG ou CSV e termine-o em outro lugar |
| numpy e outros pacotes Python; Python offline; dobrar Python no editor; Pascal Script | A biblioteca padrão do Python, CraftScript e Lua: veja [Scripts em Python](topic:craftscript-python) |
| Passar funções Lua para funções embutidas; chamar uma função da biblioteca a partir de Lua por um nome montado durante a execução do script | Escreva o nome da função da biblioteca no script (`cs.static_tet(…)`), ou chame-a a partir de um script CraftScript |

## O aplicativo

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Salvamento na nuvem, compartilhamento e histórico de versões | Ainda não disponível. Salve os arquivos no seu computador e mantenha as versões pelo nome |
| O PartCraft como aplicativo instalado no iPad e iPhone | Use o PartCraft no navegador do dispositivo; em Android e no desktop ele também roda no CadCraft Studio (getcadcraft.com/download) |
| Menus de contexto (clique direito) | Barra de ferramentas e painel da direita |
| Trabalhar totalmente offline a partir de um início a frio | Somente quando o aplicativo foi salvo para uso offline: veja [Trabalhar offline](common:offline) |

Informe o que mais falta a você pela página de suporte do site: isso orienta o que vem a seguir.

## Engineer (geradores e campos)

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Cabeçotes, portas e conexões no trocador de calor gerado; curvas de temperatura para a resistência do material; perdas em tês no coletor | Os geradores constroem o núcleo e os tubos; adicione conexões no Projeto; use os valores do material à temperatura ambiente com um fator de segurança |
| Adicionar geradores do diretório de complementos com um clique | {{ui:Abrir}} no ambiente Engineer adiciona um gerador a partir de um arquivo |
| Um arquivo de campo mais fino que o tamanho de voxel do próprio gerador; ler arquivos `.vdb` | Salve um campo mais fino a partir de um script; `.vdb` é gravado, não lido |
| Cálculos de código para vasos de pressão | As fórmulas clássicas de parede fina e de parede grossa, com o fator de segurança que você escolher; não é uma margem de norma |
| Geradores para os outros aplicativos | Somente o PartCraft nesta versão |

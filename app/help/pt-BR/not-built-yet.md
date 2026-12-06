---
title: O que ainda não foi implementado
summary: Tudo o que esta versão do PartCraft ainda não faz, de varreduras com torção a exibição em polegadas, cotas ordenadas em desenhos e forças de contato entre peças em movimento, com o que fazer no lugar hoje.
keywords: faltando, ainda não, limites, limitações, roteiro, kernel exato, arredondamento, chanfro, casca, varredura, loft, importação STEP, simulação, fabricação, varredura com torção, tangência no fim do loft, arredondamento de face, equações, polegadas, cotas do desenho, subconjuntos, nuvem, tablet, celular
from: b81b5bc7
---

O PartCraft é uma versão inicial. Esta página lista o que ele ainda não faz, para que você não precise procurar, e o que fazer em vez disso hoje. Nada aqui tem data prevista.

## Precisa de um kernel exato

Esta versão constrói toda peça com o kernel de malha (veja [O kernel de malha](topic:solid-kernels)). Tudo abaixo precisa de um kernel geométrico exato, que esta versão ainda não tem. Peças salvas com esses recursos continuam abrindo: os recursos permanecem no histórico, marcados como não construídos, e são mantidos ao salvar.

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| {{ui:Arredondamento}} e {{ui:Chanfro}} em arestas redondas; arredondamentos com raio que muda ao longo da aresta; arredondamentos mesclados suavemente onde se encontram (o kernel de malha os corta em esquadria) | Arredondamento e Chanfro funcionam em arestas retas entre faces planas; arredonde outros cantos no esboço antes de extrudar ({{ui:Arredondamento}} em um esboço, {{key:F}}) |
| {{ui:Casca}} abrindo faces curvas; paredes de espessuras diferentes | Abra faces planas; adicione material com extrusões onde uma parede precisa ser mais grossa |
| {{ui:Varredura}}, {{ui:Loft}}, {{ui:Saída}} em faces curvas; extrusões afiladas | Extrudar ou fazer uma revolução, em etapas quando necessário; extrude até uma profundidade que você mede |
| {{ui:Nervura}} no kernel padrão | Extrude o perfil da nervura, ou ligue Exact Solids |
| Um {{ui:Hélice}} como caminho de uma {{ui:Varredura}}; uma Bobina construída de forma exata pelo Exact Solids (a varredura helicoidal do motor é uma spline ajustada, 1.8 % abaixo em seis voltas) | {{ui:Bobina}} no kernel de malha cria molas e sulcos helicoidais; uma peça com bobina é construída pelo kernel de malha por inteiro |
| Superfícies: finalizar um {{ui:Forma}} na peça, {{ui:Remendo}}, {{ui:Loft de superfície}}, {{ui:Superfície de Gordon}}, {{ui:Costurar}}, {{ui:Espessar}}, {{ui:Superfície deslocada}}, {{ui:Estender superfície}}, {{ui:Aparar superfície}} | Não disponível |
| Vários corpos no kernel padrão: ele mantém um sólido. Com o complemento Exact Solids ligado, {{ui:Combinar}}, {{ui:Mover corpo}}, {{ui:Escalar corpo}}, {{ui:Dividir}}, {{ui:Remover corpo}} e Novo corpo são construídos ([Corpos](topic:bodies)); uma matriz por caminho ao longo de linhas, arcos e círculos, e {{ui:Nervura}} (um corpo), também são construídos; uma matriz por caminho ao longo de uma spline, uma Divisão por várias linhas ou uma curva, e uma Escala de um corpo curvo por fatores diferentes não são construídos | No kernel padrão, um sólido; matrizes e espelhos copiam recursos. Ligue Exact Solids para o resto |
| Esboços, planos, eixos e pontos em faces que só um kernel exato consegue encontrar (uma face feita por um arredondamento, uma parede de furo, uma face de um sólido importado) | Esboce em planos base, planos de referência e nas faces planas de extrusões e revoluções |
| Um resultado de projeto generativo aberto como peça ou adicionado a uma (ele se torna um sólido importado) | Baixe o resultado como STL ou STEP |
| Editar as faces curvas de um arquivo STEP aberto como superfícies exatas; STEP exato de faces em spline, varridas e de revolução de um arquivo STEP; arestas em spline, {{ui:Rosca}} modeladas, corpos STL / OBJ / 3MF e montagens; STEP para outros modeladores de peças | {{ui:Abrir}} lê STEP como triângulos e mantém as faces planas, cilindros, cones, esferas e toros do arquivo para a exportação ([Abrir um arquivo STEP](topic:import-step)); {{ui:Exportar}} › {{ui:STEP AP242 (sólido exato)}} grava exatamente toda face analítica e mantém essas como facetas ([Exportar](topic:export-files#for-other-cad-programs-step)); a macro para outro modelador de peças ainda grava |
| {{ui:Relevo}} em uma esfera, um toro ou uma face de forma livre; uma matriz através de uma cadeia de faces tangentes (plana, cilindro, plana); uma matriz envolvida além de uma volta completa; um relevo como sólido exato | Faces planas são projetadas, e cilindros e cones são envolvidos, como facetas: veja [Relevo e gravação](topic:emboss); para qualquer outra coisa, coloque as letras em uma face plana ou em um cilindro |
| Arcos verdadeiros em vistas de desenho | Vistas e vistas em corte são desenhadas a partir das facetas |
| Volumes, áreas e distâncias exatos | {{ui:Medir}} dá os números do sólido facetado, um pouco baixos em peças redondas; uma configuração de **Curvas** mais fina os aproxima |

Algumas linhas das tabelas abaixo sugerem um destes recursos como forma de contornar outra coisa. Essas sugestões valem quando um kernel exato estiver de volta.

## Recursos

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Recursos de complementos que leem todo o sólido da peça, leem mais de um esboço ou têm seus números definidos por equações | Um recurso de complemento lê as próprias configurações, um esboço e as faces, arestas e cantos que você escolhe para ele: veja [Recursos e suas opções](topic:features) |
| Arredondamentos de face, arredondamentos completos, arredondamentos com raios definidos em pontos ao longo de uma aresta | {{ui:Arredondamento}} de raio constante ou de raio variável linear; vários recursos de arredondamento |
| Cascas com espessuras de parede diferentes | Uma espessura de {{ui:Casca}}; adicione material com extrusões onde uma parede precisa ser mais grossa |
| Saída em faces em spline (livres) | {{ui:Saída}} funciona em faces planas, cilíndricas e cônicas |
| Varreduras com torção, varreduras de paredes finas e de superfície; tangência no fim do recurso Loft; um loft com um trilho-guia; caminhos em spline | {{ui:Varredura}} com orientação fixa ou uma escala no fim; um loft com dois ou mais trilhos-guia: veja [Varredura, loft e saída](topic:sweep-loft-draft) |
| Uma {{ui:Web}} de círculos, elipses, splines ou cônicas; uma Web ou uma Nervura em uma peça de vários corpos | Uma teia de linhas e arcos é construída ([Corpos](topic:bodies)); desenhe a curva como linhas e arcos |
| Nervuras de arcos ou splines; nervuras crescidas em quadrado com o esboço (a partir de uma vista superior); saída em nervuras; várias nervuras de um mesmo esboço | {{ui:Nervura}} a partir de uma cadeia de linhas no próprio plano da nervura: veja [Nervuras e chapas de ligação](topic:rib) |
| "Até" uma superfície curva; "até o próximo" parando em uma face curva | Até uma face plana ou um plano de referência |
| Furos com contrafuro, roscas polegada e de tubo, roscas afiladas, saídas de rosca e inícios de rosca chanfrados | Rebaixo com profundidade pequena; roscas métricas ISO e trapezoidais, cosméticas ou modeladas: veja [Roscas em eixos e furos, desenhadas ou modeladas](topic:threads) |
| Extrusões de paredes finas | Desenhe as duas paredes do perfil |
| Ignorar cópias de uma matriz por caminho | Cópias individuais de matrizes Linear e Circular podem ser ignoradas: veja [Recursos de matriz e espelhamento](topic:patterns-mirror). Para uma matriz por caminho, use recursos separados; matrizes ao longo de uma curva: {{ui:Matriz por caminho}} |
| {{ui:Grade de células}} com células em relevo, em uma parede curva como um tubo, ou com células aleatórias e de Voronoi | Células redondas, quadradas, hexagonais e em fenda, cortadas por um contorno plano: veja [Grade de células](topic:cell-grid) |
| Copiar matrizes, espelhos, arredondamentos, chanfros, cascas e sólidos importados | Copie o esboço ou o recurso sobre o qual foram construídos, ou faça uma matriz dele |
| Tangência exata (G1) nos pontos extraordinários de uma forma; mesclar as faces de uma forma em faces maiores | Aumente o Nível da forma: os retalhos aproximados ficam menores; veja [Formas livres com Forma](topic:form-surfaces) |
| Uma forma feita de várias peças fechadas separadas em um recurso; pontes entre formas | Uma peça fechada por recurso Forma; una-as com Unir |
| Escolher corpos de superfície na vista (exceto pontos de aparar e de remendo); arredondamentos de superfície; desaparar; remendos G2; superfícies de Gordon tangentes a vizinhas curvas (tangentes a planos e faces planas são construídas) | Escolha-os pelo nome no painel do recurso; espesse antes, depois arredonde o sólido |
| Uma lista de corpos no histórico no kernel padrão | Com Exact Solids, o painel da peça lista os corpos: renomeie, oculte, exporte um sozinho e deixe os ocultos de fora do STL, 3MF e STEP |
| Uma escala não uniforme de um corpo curvo que mantém cilindros e cones analíticos; escala não uniforme de superfícies deslocadas | {{ui:Escalar corpo}} com Exact Solids mantém corpos de faces planas exatos para quaisquer fatores e cada forma para fatores iguais; um corpo curvo escalado por fatores diferentes volta ao kernel padrão, que deixa a etapa de fora |
| Combinar corpos de superfície; somas de Minkowski | {{ui:Costurar}} ou {{ui:Espessar}} primeiro, depois {{ui:Combinar}} |
| Análise de tolerância: acúmulos que fazem curvas (laços vetoriais 2D e 3D), sensibilidades calculadas a partir da geometria, Monte Carlo com outras distribuições, tolerâncias de tamanho em cotas de esboço, tolerância de bônus pela condição de material | {{ui:Acúmulo}} em uma montagem: uma direção, pior caso e RSS, tolerâncias digitadas, a partir da tolerância geral da legenda ou de quadros GD&T: veja [Acúmulos de tolerância](topic:tolerance-stackup) |
| Aninhamento: ordem de corte e entradas de corte, corte de arestas compartilhadas uma só vez, peças que devem ficar juntas; sobras de rolos, estoque compartilhado entre projetos | {{ui:Encaixar peças planas em chapas…}} com espaçamento, margens, giros e veio: veja [Encaixar peças planas em chapas](topic:nest-flat-parts); as chapas restantes são mantidas e usadas primeiro: veja [Manter e reaproveitar retalhos](topic:nest-offcuts); planeje o corte no software da sua cortadeira |
| Chapa metálica: ferramentas de conformação (persianas, amassados), dobras em loft, dobras de bainha em bordas curvas, abas em borda curva, alívios de formato diferente do retangular, desdobrar uma dobra na vista 3D; uma planificação exata para uma aba em borda curva ou para um corte através de uma dobra | Abas, dobras de bainha, degraus, abas em esquadria e de contorno, dobras de esboço, fechamentos de canto, conversão de um sólido fino, tabelas de dobra e a planificação são construídos: veja [Chapa metálica](topic:sheet-metal) |
| {{ui:Análise de ângulo de saída}} em montagens; localizar a linha de partição; análise de espessura de parede | {{ui:Análise de ângulo de saída}} na peça, no espaço Projeto: veja [Verificar saída para moldagem e fundição](topic:draft-analysis); abra cada peça de uma montagem para verificá-la |

## Esboços

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Estender elipses, splines e cônicas; arredondamentos de esboço entre curvas que não sejam duas retas | Desenhe a curva até onde ela deve terminar, ou apare-a |
| Cópias deslocadas de elipses, cônicas e splines que acompanham mudanças posteriores; deslocamentos de cadeias com cantos agudos de spline | Desloque de novo depois da mudança; arredonde o canto antes |
| Relações coradial e perfurar; cotas ordenadas e de comprimento de arco | Concêntrica com Igual; cote a partir de um ponto de origem |
| Sólidos exatos a partir de um perfil de elipse, cônica ou spline no complemento Exact Solids | A peça é construída no kernel de malha, e o complemento informa isso |
| Projetar arestas de forma livre (só arestas retas e circulares são projetadas) | Desenhe uma spline sobre a aresta |
| Vínculos de matrizes, vínculos de arestas projetadas e curvas ponderadas no texto de script do PartCraft, além das próprias curvas (um script lista as cópias de matriz como geometria simples, não mantém o que uma curva projetada segue e não grava o texto de um esboço) | Mantenha o arquivo da peça |
| Colar em outro programa (a área de transferência do sistema) | Exporte DXF, STEP, STL ou 3MF |
| Selecionar geometria sem um ponteiro | Precisa de um clique ou toque |

## Parâmetros e unidades

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Configurações que mudam materiais; uma tabela de projeto CSV que desliga recursos | Configurações definem parâmetros e ligam e desligam recursos: veja [Configurações e tabelas de projeto](topic:design-tables); `partcraft variants` constrói configurações salvas pelo nome, incluindo recursos desligados: veja [Criar um pacote de variantes a partir das suas configurações](topic:variant-pack) |
| Equações nos números dos painéis próprios dos recursos mais novos (plano, varredura, saída e similares) | Escreva-as em um script ou com `partcraft set` ([Scripts e a linha de comando](topic:scripts-and-cli)) |
| Uma peça exibida em polegadas | Os tamanhos são exibidos em milímetros; digite `2in` em uma caixa de número ou em uma expressão, e ela vira 50.8 |

## Arquivos

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Editar os próprios recursos de um sólido STEP importado (ele chega sem histórico) | Adicione ou recorte material com os seus próprios recursos |
| Ler cores e PMI de STEP. Nomes de produto e posicionamento de montagem são lidos apenas por {{ui:Abrir vários STEP}}, achatados em um nível de peças (os subconjuntos do arquivo não viram subconjuntos do PartCraft) | Cores e PMI: não disponíveis. Nomes e posicionamento: [Abrir vários arquivos STEP de uma vez](topic:open-many-step-files) |
| BREP: a forma binária; parábolas, hipérboles e curvas de deslocamento como arestas ao abrir (desenhadas retas); uma face com um único laço redondo que não seja o vértice de um cone ou a calota de uma esfera, e um pedaço de toro, na exportação (sem costura; a linha de status informa isso); com o complemento Exact Solids ligado, um sólido cujas arestas são curvas ajustadas ou cujas faces não são planas, cilíndricas, cônicas, esféricas ou toroidais (o arquivo então é gravado a partir do modelo da peça do kernel de malha, onde uma face assim pode virar facetas planas, e a linha de status informa isso) | [Abrir e salvar um arquivo BREP do OpenCASCADE](topic:brep-files); o STEP carrega o mesmo sólido |
| glTF, OBJ, IGES, exportação Parasolid; DWG de uma peça 3D (só o pacote de variantes grava DWG: a folha de desenho) | STL ou 3MF para malhas; STEP para sólidos; DXF para 2D |
| Abrir arquivos de outros programas que não estejam nomeados em [Abrir arquivos IGES, Inventor, Fusion, CATIA e outros CAD](topic:open-other-cad-files) (IGES, Fusion, Inventor, CATIA, NX, Creo, ACIS e os demais listados ali abrem como corpos sólidos sem histórico; arquivos `.3dm` abrem como um corpo: [Abrir um modelo .3dm como corpo sólido](topic:open-3dm-files); arquivos FreeCAD `.FCStd` abrem como peça: [Abrir um arquivo do FreeCAD](topic:open-fcstd-files); projetos `.sc` abrem a partir dos sólidos salvos: [Abrir um arquivo de projeto .sc](topic:open-sc-files); um DXF abre como esboço: [Abrir um desenho DXF como esboço](topic:open-dxf-sketch); arquivos `.sldprt` e `.sldasm` abrem como corpos feitos de triângulos: [Abrir arquivos .sldprt e .sldasm](topic:open-solidworks-files)) | Peça um STEP, ou uma malha STL, OBJ ou 3MF fechada: [Abrir um STL, OBJ ou 3MF](topic:open-meshes) |
| De um arquivo `.sldprt` ou `.sldasm`: um histórico de recursos editável, esboços, equações, relações de montagem, cores e materiais; desenhos (`.slddrw`); componentes espelhados ou escalados; corpos de superfície que não fecham; algumas peças cujas faces o PartCraft não consegue fechar em um sólido | [Abrir arquivos .sldprt e .sldasm](topic:open-solidworks-files) diz o que vem; peça um STEP |
| De um arquivo FreeCAD (`.FCStd`): um histórico para mais de um corpo; históricos com recursos de furo, saliências até uma face, afilamentos, varreduras, lofts, transformações múltiplas, recursos booleanos ou arredondamentos em arestas curvas; splines e cônicas nos seus esboços; fórmulas, planilhas, cores, cópias vinculadas, montagens e desenhos; formas guardadas na forma binária | Esses corpos vêm como as formas salvas: [Abrir um arquivo do FreeCAD](topic:open-fcstd-files) |
| De um projeto `.sc` ou `.solidcraft`: um histórico de recursos editável, esboços, juntas, desenhos, cores de faces isoladas; a forma final de um projeto salvo sem seus sólidos (o PartCraft não reconstrói a lista de recursos dele) | [Abrir um arquivo de projeto .sc](topic:open-sc-files) diz o que vem; salve o projeto como pacote `.sc` com o modelo salvo, ou peça um STEP |
| Estrutura de montagem (uma árvore com nomes de peças) em STEP exportado | A montagem em STEP é um composto dos sólidos posicionados |
| Salvar em uma pasta de sua escolha sem o download do navegador | Ative "perguntar onde salvar" nas configurações de download do navegador |

## Desenhos

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Cotas ordenadas colocadas clicando, cotas de comprimento de arco, tabelas de ajuste para códigos de ajuste, objetos de cota DWG | Cotas de nível, de cadeia e de linha de base, ou a configuração da folha {{ui:Cotar os furos}}: [Cotar um desenho](topic:drawing-dimensions) |
| Trazer ângulos de revolução, espaçamentos de matriz e a segunda profundidade de uma extrusão nos dois sentidos da peça para a folha | Adicione a cota clicando |
| Uma verificação de desenho que julgue se a peça está totalmente cotada ou se uma tolerância está correta | {{ui:Verificar desenho}} lista apenas itens perdidos, cruzados, fora da folha e ausentes |
| Uma vista pictórica em perspectiva; uma linha de corte com mais de uma dobra ou com degraus; uma área recortada que não seja um círculo | Seções (quantas, retas ou alinhadas), detalhes, vistas auxiliares, vistas recortadas e de quebra são construídas: [Fazer um desenho](topic:drawing-pdf) |
| Fontes itálicas ou outras nas notas da folha, preenchimentos sólidos ou em gradiente, uma hachura de desenho que siga a peça, cópia de cotas, um símbolo de solda verificado contra ISO 2553 ou AWS A2.4 | Notas, tabelas, hachuras, imagens, símbolos de solda e de textura de superfície, e linhas livres são construídos: [Notas, tabelas, hachuras, imagens e símbolos](topic:drawing-notes) |
| Vista de seção ao vivo: vários planos ou uma caixa de seção ao mesmo tempo, um contorno em volta do corte, salvar a seção no arquivo | Um plano de cada vez por {{ui:Vistas}} › {{ui:Vista em corte}}; veja [Olhar por dentro com uma vista em corte](topic:section-view) |
| Em desenhos de montagem: cotas, exportação DWG ou DXF, uma lista de peças com linhas de subconjunto ou dividida em folhas | Várias vistas, balões, a lista de peças e revisões são construídos: [Desenhos de montagem](topic:assembly-drawing) |
| Manuais: arquivos STEP em {{ui:De outro arquivo…}} do Illustrate, um modelo entregue diretamente pelo ModelCraft ou BimCraft, 3D interativo dentro de um PDF | Abra o STEP no espaço Projeto e inicie o manual com {{ui:A partir da peça aberta}}; salve o modelo como glTF (.glb); imagens PNG da vista 3D, ou renderizadas do [espaço de renderização](topic:render); o arquivo 3D interativo: veja [Iniciar um manual no Illustrate](topic:illustrate) |
| Renderização: seus próprios conjuntos de iluminação ou materiais salvos, um acabamento diferente em faces isoladas ou em corpos isolados de uma peça, seções cortadas preenchidas em uma imagem renderizada, uma volta de câmera com path tracing, acabamentos exibidos na própria vista 3D, e manter imagens renderizadas depois de fechar a página | Um acabamento por peça (em uma montagem, por peça); salve imagens como PNG; veja [Renderizar uma peça ou uma montagem](topic:render) |

## Montagens

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Suprimir cópias isoladas de uma matriz de componentes, uma matriz de uma matriz, uma matriz ao longo de uma curva, matrizes de peças dentro de um subconjunto, e vínculos a uma cópia de matriz | Quebre a matriz para obter peças simples que você possa vincular: veja [Montar uma montagem com juntas](topic:build-assembly) |
| Uma junta esférica limitada a um cone; juntas em faces curvas ou entre pontos; uma came ou engrenagem calculada a partir das formas das peças (contato por dente ou superfície); contato que empurra, desliza ou faz quicar peças | Juntas rígidas, de revolução, deslizantes, cilíndricas, planares, esféricas e de pino em fenda em faces planas, cada uma com seus próprios limites; acoplamentos de engrenagem, cremalheira e pinhão, parafuso e came a partir de números digitados; um estudo de movimento que para onde as peças se tocam: veja [Montar uma montagem](topic:build-assembly) e [Verificar uma montagem quanto a colisões e movimento](topic:check-assembly) |
| Fixar um padrão inteiro de furos de uma vez; pilhas de fixadores que se redimensionam quando uma peça muda; arruelas de pressão e de trava, arruelas polegada, parafusos com outras cabeças; classes de folga de furo, verificações de torque ou resistência; encaixar em um eixo sem ressalto, ou por duas faces ao mesmo tempo | {{ui:Fixar}} um furo por vez e fixe de novo após uma mudança; uma peça guarda um único vínculo: veja [Fixar um furo e peças que encaixam no lugar](topic:fasten-and-snap) |
| Etapas explodidas que giram peças, e arrastar peças que as juntas posicionam | Etapas explodidas retas; remova uma junta para mover uma peça à mão |
| Um subconjunto vinculado que se atualiza sozinho ou a partir de um caminho; editar tipos ou faces das juntas de um subconjunto no lugar; ler URDF, MJCF ou SDF em uma montagem | {{ui:Atualizar a partir do arquivo}} e escolha o arquivo de novo; {{ui:Salvar como arquivo próprio}} ou {{ui:Dissolver}} para mudar as juntas dele ([Montar uma montagem](topic:build-assembly)); o PartCraft grava apenas descrições de robôs ([Exportar uma descrição de robô](topic:export-robot)) |

## Fabricação

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Desbaste adaptativo 3D e desbaste de deslocamento em 3D; acabamento por linha d'água, lápis, radial e espiral; passes adaptativos escritos como arcos | Desbaste 3D em linhas retas e usinagem de material residual: veja [Desbaste 3D e usinagem de material residual](topic:rough-3d); acabamento Paralelo e Scallop: veja [Acabamento 3D](topic:finish-3d); faceamento, cavidade, 2D adaptativo, contorno, furação e chanfro em 2.5 eixos: veja [Criar trajetórias de ferramenta e G-code](topic:manufacture) |
| Corte de swarf, trajetórias de desbaste de fluxo e multieixos, códigos de plano de trabalho inclinado (G68.2), verificações de colisão do porta-ferramenta e da máquina; uma simulação de cortes em 5 eixos e rotativos | Uma ferramenta inclinada para qualquer operação, acabamento em 5 eixos com fresa de topo esférica e acabamento rotativo no 4º eixo: veja [Usinagem em 4 e 5 eixos](topic:multi-axis) |
| Mandrilamento e roscas internas em torno, ciclos G71/G76, arcos em trajetórias de torneamento, ferramentas vivas, um subfuso | Torneamento externo: faceamento, desbaste, acabamento, ranhura, corte, rosca, furação de centro: veja [Torneamento](topic:turning) |
| Sondagem de um ângulo ou canto, um ajustador de ferramenta, medição de uma dimensão contra uma tolerância | Sondagem de uma face, lateral, furo ou ressalto para definir o deslocamento de trabalho: veja [Sondagem](topic:probing) |
| Verificações de colisão de porta-ferramenta e haste | Observe os avisos de comprimento de canal e verifique no simulador do seu comando |
| Ciclos de vida útil da ferramenta e de subprogramas em um pós-processador; carregar arquivos de pós de outros programas | Escreva ou altere um pós-processador no formato próprio do PartCraft: veja [Pós-processadores que você pode editar](topic:post-processors) |
| G-code em polegadas (G20) | Apenas milímetros (G21) |

## Simulação e projeto generativo

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Estudos não lineares: escoamento, grandes deflexões, contato entre peças, fadiga | Estática linear e frequências naturais: veja [Verificar tensão e deflexão](topic:simulation); mantenha o fator de segurança bem acima de 1 |
| Flambagem não linear (imperfeições, pós-flambagem, salto) | Cargas de flambagem linear com fatores e margem generosa: veja [Calor, tensão térmica e flambagem](topic:thermal-and-buckling) |
| Radiação entre faces (fatores de forma), resistência de contato, materiais que dependem da temperatura, inércia em tensão térmica (ondas de choque térmico) | Radiação para o entorno, tensão térmica estacionária ou quase estática ao longo do tempo, propriedades constantes: veja [Calor, tensão térmica e flambagem](topic:thermal-and-buckling) |
| Refinamento automático para calor transitório e estudos com carga térmica; tornar a malha mais grossa onde o erro é pequeno; uma meta sobre uma grandeza local (a tensão de pico em um ponto) | **Refinar automaticamente** para estudos estáticos, de flambagem, de frequência natural e térmicos em regime permanente, sobre o erro em toda a peça: veja [Verificar tensão e deflexão](topic:simulation); caso contrário, reduza o tamanho do elemento |
| Cargas de rolamento e de parafusos, forças remotas, momentos, molas, deslocamentos prescritos | Forças e pressões em faces, gravidade; faces fixas e sem atrito |
| Simulação de montagens; materiais que variam com a direção (camadas impressas, compósitos) | Uma peça, um material isotrópico |
| Malhas hexaédricas para estudos de frequência natural, calor, flambagem e não lineares; uma malha mista de hexaedros e tetraedros para peças que a grade não consegue tratar; blocos que ficam menores perto de furos ou em paredes finas, erro estimado e refinamento automático para hexaedros; hexaedros na exportação do CalculiX | Hexaedros resolvem estudos estáticos; os demais tipos de estudo, o refinamento e a exportação do CalculiX usam tetraedros: veja [Verificar tensão e deflexão](topic:simulation) |
| Várias threads de solver para estudos com tetraedros, transferência de calor e projeto generativo; qualquer thread em uma página que não seja isolada entre origens | Estudos de voxel, flambagem, tensão ao longo do tempo e escoamento laminar usam as threads quando a página permite: veja [Configurações do PartCraft](topic:settings) |
| Turbulência com precisão de projeto (o modelo Spalart–Allmaras está incluído como experimental: atrito em tubo 30 a 34 % alto, recolamento de degrau para trás 21 a 39 % curto; planejado: células mais finas perto das paredes), calor no escoamento, escoamento não estacionário, superfícies livres, fluidos não newtonianos, peças rotativas | Escoamento laminar, estacionário e isotérmico de um fluido newtoniano, ou o modelo turbulento experimental para padrões qualitativos: veja [Simular escoamento de fluidos](topic:flow-simulation); o painel avisa quando o número de Reynolds passa do laminar |
| Limites de tensão e regras de fabricação (saliências, direções de usinagem) no projeto generativo; vários materiais em uma forma | A forma mais rígida para um volume; verifique o resultado na Simulação: veja [Crescer uma forma a partir de cargas](topic:generative-design) |
| Um resultado como sólido editável (suave, paramétrico) | STL, STEP facetado, ou uma peça com o resultado como sólido facetado importado |
| Projeto de máquina elétrica: um rotor girando em um estator, torque em função do ângulo, aço saturando, ímãs que perdem força após o joelho da curva, correntes parasitas e perdas no ferro e no cobre; campos magnéticos em 3-D ou em malhas curvas | Magnetostática 2-D linear em grade na biblioteca de análise: bobinas, ferro, ímãs permanentes em sua reta de recuo, entreferros, indutância e atração: veja [Campos magnéticos em 2-D](topic:magnetic-fields-2d) |

## Scripts

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Ajuda ao passar o mouse, pontos de parada e avanço no editor de scripts | Localizar, recolher e completar já existem (veja [Escrever e executar scripts](topic:craftscript)); para o resto, use seu próprio editor: {{ui:Salvar}} e {{ui:Abrir}} no grupo Script movem scripts para dentro e para fora; as funções integradas estão listadas em [A linguagem CraftScript](topic:craftscript-language) |
| Pontos de parada e avanço passo a passo em um script | `disp` e `fprintf` ao longo do caminho; {{key:Mod+Enter}} executa algumas linhas selecionadas por vez |
| Campos e gráficos que um script mostra, desenhados no espaço Projeto; scripts que alteram os parâmetros da peça | Eles aparecem no espaço Script; scripts leem parâmetros com `param` (veja [Escrever e executar scripts](topic:craftscript)), e os alteram na aba {{ui:Parâmetros}} |
| Imagens e tabelas lado a lado com gráficos; editar um gráfico (zoom, limites de eixo) antes de salvá-lo | Lado a lado mostra os gráficos; salve um gráfico como PNG, SVG ou CSV e finalize em outro lugar |
| numpy e outros pacotes Python; Python offline; dobrar código Python no editor; Pascal Script | A biblioteca padrão do Python, CraftScript e Lua: veja [Scripts em Python](topic:craftscript-python) |
| Passar funções Lua para funções integradas; chamar uma função de biblioteca a partir do Lua por um nome criado enquanto o script roda | Escreva o nome da função de biblioteca no script (`cs.static_tet(…)`), ou chame-a a partir de um script CraftScript |

## O aplicativo

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Salvamento na nuvem, compartilhamento e histórico de versões | Ainda não disponível. Salve arquivos no seu computador e mantenha versões pelo nome |
| PartCraft como aplicativo instalado no iPad e no iPhone | Use o PartCraft no navegador do dispositivo; em Android e no desktop ele também funciona no CadCraft Studio (getcadcraft.com/download) |
| Listas de menu de contexto (clique com o botão direito) | Barra de ferramentas e painel direito. Um anel de comandos no ponteiro é construído, desligado até você ativá-lo: [Menu de marcação](topic:marking-menu) |
| Trabalhar totalmente offline a partir de um início limpo | Somente quando o aplicativo foi salvo para uso offline: veja [Trabalhar offline](common:offline) |

Informe o que você mais sente falta pela página de suporte do site: ela orienta o que vem a seguir.

## Engineer (geradores e campos)

| Ainda não implementado | Em vez disso, hoje |
|---|---|
| Cabeçotes, bocais e conexões no trocador de calor gerado; curvas de temperatura para resistência de materiais; perdas em tês no coletor | Os geradores constroem o núcleo e os tubos; adicione acessórios no espaço Projeto; use os valores à temperatura ambiente do material com um fator de segurança |
| Adicionar geradores do diretório de complementos com um clique | {{ui:Abrir}} no espaço Engineer adiciona um gerador a partir de um arquivo |
| Um arquivo de campo mais fino que o tamanho de voxel do próprio gerador; ler arquivos `.vdb` | Salve um campo mais fino a partir de um script; `.vdb` é gravado, não lido |
| Cálculos de código para vasos de pressão | As fórmulas clássicas de parede fina e de parede grossa, com o fator de segurança que você escolher; não é uma margem de norma |
| Geradores para os outros aplicativos | Apenas PartCraft nesta versão |

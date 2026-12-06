---
title: Vindo de outro modelador paramétrico
summary: Como os hábitos dos modeladores paramétricos de peças para desktop se correspondem ao PartCraft, e as diferenças que confundem usuários experientes na primeira hora.
keywords: migração, familiar, gerenciador de recursos, árvore de projeto, cota inteligente, saliência por extrusão, corte por extrusão, assistente de furo, encaixes, relações, detecção de interferência, barra de rollback, painel de propriedades, mouse, diferenças
from: 8c4f9b5f
---

Se você projeta peças no SolidWorks, a maioria das ideias do PartCraft vai parecer familiar: esboços nos planos Frontal, Superior e Direito, relações e cotas inteligentes, um histórico de recursos com uma barra de rollback, e montagens posicionadas por encaixes. A forma de chegar a elas é diferente em alguns pontos, e esta primeira versão faz menos. Esta página relaciona os seus hábitos e lista as surpresas.

## Hábitos, relacionados

| Você está acostumado com | No PartCraft |
|---|---|
| A árvore de projeto à esquerda | O histórico à esquerda: planos, depois recursos, com os esboços recuados sob o recurso que os usa |
| Planos Frontal, Superior e Direito | Os mesmos três, passando pela origem. Frontal é o plano XY, Superior é XZ, Direito é YZ; Y aponta para cima |
| Esboço em um plano ou face, depois o canto de confirmação para sair | {{ui:Esboço}} ({{key:S}}) em um plano ou face plana selecionado; {{ui:Sair}} ou {{key:Esc}} até fechar |
| Cota inteligente | {{ui:Cota}} ({{key:D}}). Clique em um ou dois itens e depois no lugar onde o número vai. Onde você o posiciona define se ela é horizontal, vertical ou alinhada |
| Adicionar relações no painel de propriedades | Selecione os itens e depois os botões de relação no painel direito (Coincidente, Horizontal, Paralela, Tangente, Igual e assim por diante) |
| Relações automáticas ao esboçar | Os encaixes adicionam relações de coincidência, ponto sobre curva, horizontal e vertical |
| Cores de esboço azul / preto / vermelho | A mesma ideia: azul sub-definido, preto totalmente definido, vermelho super-definido. O indicador mostra os graus de liberdade restantes |
| Linha de centro para revoluções | {{ui:Linha de centro}} ({{key:N}}); {{ui:Revolução}} usa a primeira linha de centro, a menos que você escolha outro eixo |
| Arredondamento de esboço | {{ui:Arredondamento}} ({{key:F}}) em um esboço: clique no canto e digite o raio |
| Alternância de geometria de construção | {{ui:Construção}} ({{key:Q}}) |
| Saliência por extrusão | {{ui:Extrudar}}: Cega, Plano médio, Até face / próxima / vértice, Deslocamento da face, segunda direção, conicidade, um contorno (Selecionar regiões) |
| Corte por extrusão | {{ui:Recortar}}: começa como Passante; mude para Cega para um bolsão |
| Saliência / corte por revolução | {{ui:Revolução}} / {{ui:Mais}} › {{ui:Corte por revolução}} |
| Plano / eixo / ponto de referência | {{ui:Mais}} › {{ui:Plano}}, {{ui:Eixo}}, {{ui:Ponto}} (veja [Planos, eixos e pontos de referência](topic:reference-geometry)) |
| Saliência ou corte por varredura / loft, ângulo de saída | {{ui:Mais}} › {{ui:Saída}} em faces planas (veja [Varredura, loft e ângulo de saída](topic:sweep-loft-draft)). {{ui:Varredura}} e {{ui:Loft}} ainda não estão implementados nesta versão (precisam de um kernel exato) |
| Assistente de furo | {{ui:Furo}} em cada ponto solto do esboço: simples, rebaixado, escareado (90° / 82°) ou roscado métrico ISO M2–M24, passante ou cego |
| Padrão linear / circular, espelhamento | {{ui:Linear}}, {{ui:Circular}}, {{ui:Espelhar}} (recursos ou o corpo inteiro) |
| Arredondamento e chanfro em arestas | {{ui:Arredondamento}} / {{ui:Chanfro}}: clique em uma aresta, {{key:Shift}}+clique para mais, depois no botão. Um raio; chanfros iguais, de duas distâncias ou de distância e ângulo. Nesta versão, apenas arestas retas entre duas faces planas, e arredondamentos que se encontram em um canto são recortados em meia-esquadria. Arredonde ou chanfre arestas curvas no esboço ({{ui:Arredondamento}} em um esboço, {{key:F}}) |
| Casca | {{ui:Casca}}: clique nas faces planas para abrir, depois no botão. Uma espessura de parede |
| Abrir um arquivo STEP | {{ui:Abrir}}: lido como triângulos, um corpo sólido sobre o qual construir ([Abrir um arquivo STEP](topic:import-step)) |
| Abrir arquivos de peça ou montagem | {{ui:Abrir}} lê arquivos `.sldprt` e `.sldasm`: as formas entram como triângulos, sem o histórico de recursos nem os encaixes ([Abrir arquivos .sldprt e .sldasm](topic:open-solidworks-files)) |
| Editar recurso, depois OK | Clique no recurso; altere os números à direita; ele é reconstruído conforme você digita. Não há OK nem Cancelar: use {{key:Mod+Z}} |
| Editar esboço | Clique duas vezes no esboço no histórico |
| Reconstruir | Automático após cada alteração. Não há tecla de reconstrução |
| Suprimir / reativar | {{ui:Suprimir}} / {{ui:Reativar}} no painel direito |
| Arrastar a barra de rollback | {{ui:Reverter até aqui}} em um recurso; clique em "Barra de rollback · avançar" para voltar |
| Arrastar um recurso na árvore para reordenar | {{ui:Mover para cima}} / {{ui:Mover para baixo}} ou {{key:Alt+Up}} / {{key:Alt+Down}}; recusado com o motivo quando quebraria uma dependência |
| Editar cotas com clique duplo no modelo | Selecione o recurso: as cotas do seu esboço são listadas no painel direito |
| Encaixes: coincidente, concêntrico, distância, ângulo | {{ui:Junta}} ({{key:J}}): selecione uma face plana em cada peça; a junta as coloca face a face. **Centralizar em** um eixo age como concêntrico; **Deslocamento** como distância; **Ângulo** como ângulo |
| Componente fixo | A primeira peça é fixa; {{ui:Tornar esta a peça fixa}} a altera |
| Inserir componente | {{ui:Adicionar cópia}} ou {{ui:Duplicar}} (outra cópia) ou {{ui:Inserir}} (de um arquivo de peça) |
| Editar peça na montagem | {{ui:Editar peça}}, depois {{ui:Voltar}} |
| Detecção de interferência | {{ui:Colisão}} |
| Mover um componente para ver o movimento | Arraste o controle deslizante de ângulo ou deslocamento de uma junta de revolução ou deslizante; {{ui:Verificar o movimento quanto a colisões}} a varre. Uma peça sem junta: **Mover manualmente** (setas para arrastar, ou valores digitados) |
| Medir / Inspecionar | {{ui:Vistas}}, depois {{ui:Medir}} ({{key:M}}): distâncias, ângulos, raios, áreas; {{ui:Propriedades de massa}} |
| Vista explodida, lista de materiais | Em uma montagem sem nada selecionado: **Vistas explodidas** e **Lista de materiais** no painel direito |
| Propriedades de massa | A caixa **Peça**: volume, área superficial, tamanho, do sólido facetado (um pouco baixo em peças redondas). Sem massa: ainda não há materiais |
| Salvar, Salvar como STEP | {{ui:Salvar}} baixa um `.partcraft.json`; {{ui:Exportar}} tem STL, 3MF, STEP exato (AP242 ou AP214), STEP facetado, DXF e um desenho em PDF |
| Criar um desenho a partir da peça | {{ui:Desenho}}: uma folha A3 automática com três vistas e uma isométrica; adicione quantos cortes e detalhes, vistas auxiliares, parciais, de interrupção e de padrão planificado quiser, mova-os, use várias folhas, primeiro ou terceiro diedro, datums, quadros de controle geométrico e símbolos de acabamento; o menu {{ui:Cota}} adiciona cotas com tolerâncias de tamanho, chamadas de furos e linhas de centro, e traz para a folha as próprias cotas da peça ([Cotar um desenho](topic:drawing-dimensions)); o menu {{ui:Anotar}} adiciona notas, tabelas, hachuras, imagens, símbolos de solda e marcas de revisão ([Notas, tabelas, hachuras, imagens e símbolos](topic:drawing-notes)); uma montagem tem o seu próprio desenho com balões e uma lista de peças ([Desenhos de montagem](topic:assembly-drawing)) |
| Girar com o botão do meio pressionado | Aqui, **arrastar com o botão esquerdo** gira. Arrastar com o botão do meio ou com o direito faz pan. A roda aproxima no ponteiro |
| Orientação da vista, Normal a | Menu {{ui:Vistas}}; {{ui:Normal a}} para uma face, plano ou esboço selecionado |
| Zoom para ajustar (F) | {{key:F}}, ou {{ui:Ajustar}} (em um esboço, {{key:F}} é a ferramenta Arredondamento) |
| Menus de clique direito | Sem menus de lista. Arrastar com o botão direito faz pan; em um esboço, o clique direito encerra uma sequência de linhas. Ativado nas Configurações, um clique direito abre um anel de comandos em volta do ponteiro: veja [Menu de marcação](topic:marking-menu) |

:::tip
Se as suas mãos já conhecem o SolidWorks, escolha o estilo de menu {{ui:Árvore de recursos}} em {{ui:Configurações}} › {{ui:PartCraft}} › {{ui:Menus, teclas e mouse}}: uma faixa de abas Recursos, Esboço, Superfícies, Avaliar, Desenho, Montagem e Exibir; o botão do meio orbita, {{key:Shift}} com o botão do meio faz pan, e o botão esquerdo apenas seleciona. Veja [Menus, teclas e mouse](topic:menus-keys-and-mouse).
:::

## Diferenças que confundem as pessoas

**O esboço inteiro é o perfil.** Extrusão e Revolução usam cada laço fechado do esboço. Você não pode escolher uma região ou um contorno de um esboço para um recurso. Use um esboço por recurso.

**Qual esboço um recurso usa.** Um recurso usa o esboço que você acabou de fechar ou o selecionado no histórico. Sem nada selecionado, ele usa o esboço mais recente que nenhum recurso usa ainda. Se pegar o errado, selecione o esboço certo e escolha o recurso novamente.

**As alterações valem conforme você digita.** Não há caixa de diálogo de recurso com OK e Cancelar. Cada número reconstrói na hora, e {{key:Mod+Z}} é o caminho de volta. A lista de desfazer cobre edições de esboço, recursos e configurações.

**Super-definido nunca fica em silêncio.** Não há cotas dirigidas (de referência). Uma cota que as outras relações já fixam é informada como super-definida ("já está implícita. Exclua-a."). Uma cota conflitante deixa a geometria intacta e fica vermelha. Exclua uma, ou desfaça.

**Varreduras e lofts ainda não estão implementados; arredondamentos, chanfros, cascas e ângulos de saída têm limites.** Esta versão do PartCraft constrói cada peça com um kernel de malha; o indicador da barra de status sempre diz "Kernel de malha". Arredondamentos e chanfros funcionam em arestas retas entre duas faces planas, e onde arredondamentos se encontram em um canto eles são recortados em meia-esquadria, não mesclados. Cascas abrem, e ângulos de saída inclinam, apenas faces planas. Recursos que exigem um kernel exato continuam clicáveis, mas dizem "ainda não implementado" quando escolhidos. Veja [O kernel de malha](topic:solid-kernels) e [O que ainda não está implementado](topic:not-built-yet).

**Dois botões chamados Arredondamento.** Em um esboço, {{ui:Arredondamento}} ({{key:F}}) arredonda um canto do esboço. Na peça, o {{ui:Arredondamento}} do grupo Recursos arredonda arestas sólidas (arestas retas entre faces planas nesta versão). Não há varredura nem loft nesta versão: veja [O que ainda não está implementado](topic:not-built-yet).

**Furos precisam de pontos soltos.** {{ui:Furo}} fura em pontos criados com a ferramenta Ponto. Centros de círculo e extremidades de linha não contam.

**Passante é apenas para cortes.** Uma saliência precisa de uma profundidade, ou de uma das opções Até face ou plano, Até a próxima face, Até vértice e Deslocamento da face.

**O sólido é facetado.** O kernel de malha constrói faces redondas a partir de facetas planas, então a vista, os volumes e as exportações STL e 3MF são feitos delas: **Curvas** no painel da peça as torna mais finas. A exportação de STEP exato não é: ela grava faces redondas em suas superfícies verdadeiras.

**Apenas milímetros.** Ainda não há configuração em polegadas. Multiplique medidas em polegadas por 25.4 ao digitá-las.

**Y é para cima.** O plano Frontal fica de frente para você e o Superior olha de cima para a peça, como você espera, mas o eixo vertical do mundo é Y. As exportações STL, 3MF e STEP exato são giradas para Z para cima; o STEP facetado mantém Y para cima.

**Encaixes são faces, não pares de geometria.** Uma junta sempre começa de duas faces planas colocadas face a face. Para um pino em um furo, selecione a face plana em volta do furo e o ombro do pino, depois defina **Centralizar em** como o eixo do furo e o eixo de revolução do pino. Peças não alcançadas por juntas permanecem onde foram inseridas; você não pode arrastá-las. Juntas em um laço não são resolvidas.

**Salvar é um download.** Não há um arquivo que você sobrescreve continuamente. Cada salvamento é um novo arquivo na sua pasta de downloads. Nomeie a peça primeiro e mantenha seus arquivos em uma pasta de projeto.

**Sem menus de contexto em lista, sem abas de gerenciador de comandos.** (Um anel opcional de comandos no ponteiro é descrito em [Menu de marcação](topic:marking-menu).) Tudo está na barra de ferramentas e no painel direito, e a barra de ferramentas muda conforme o que você está fazendo: as ferramentas de esboço aparecem só em um esboço, e as de montagem só em uma montagem.

**Dentro de um esboço, as teclas são letras isoladas.** {{key:L}}, {{key:R}}, {{key:C}}, {{key:A}}, {{key:P}}, {{key:N}}, {{key:F}}, {{key:D}}, {{key:Q}} e {{key:S}} escolhem ferramentas sem modificador. Veja [Teclas e mouse](topic:keyboard).

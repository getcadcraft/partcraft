---
title: Solução de problemas
summary: Problemas que você pode encontrar no PartCraft, desde o aplicativo não iniciar até recursos com falha, esboços que não resolvem, arquivos que não abrem e juntas que se comportam mal, com a mensagem que você vê e a correção.
keywords: problema, erro, ajuda, não funciona, falha, falhando, travamento, em branco, webgl, webassembly, kernel, não construído, superdefinido, perfil aberto, não é possível abrir, nada acontece, direção errada, lento
from: 25577c95
---

Quando algo não funciona, leia primeiro a **barra de status** na parte inferior: o PartCraft diz ali por que recusou ou o que espera a seguir. Um recurso com falha também mostra a sua mensagem no topo do painel direito e quando você passa o mouse sobre a linha dele no histórico.

## O aplicativo não inicia

### "Este navegador não consegue mostrar 3D (WebGL está desligado ou ausente), então o PartCraft não pode rodar aqui."

**Causa:** o navegador tem os gráficos 3D (WebGL) desligados, bloqueados ou não suportados pelo driver de vídeo.

**Correção:**

:::chromium
Abra `chrome://settings/system` (ou `edge://settings/system` no Edge) e ative "Usar aceleração de hardware quando disponível", depois reinicie o navegador. Se já estiver ativo, verifique `chrome://gpu` para o status do WebGL e atualize o driver de vídeo.
:::

:::firefox
Abra `about:support` e veja Gráficos, WebGL. Se estiver bloqueado, atualize o driver de vídeo. Em `about:config`, `webgl.disabled` precisa ser `false`.
:::

:::safari
O WebGL está sempre ativo no Safari atual. Atualize o macOS (o Safari é atualizado junto). Se ainda falhar, tente o Chrome ou o Firefox no mesmo Mac para descartar o hardware gráfico.
:::

Áreas de trabalho remotas e algumas máquinas virtuais não têm WebGL. Tente no próprio computador.

### "O kernel de sólidos não foi carregado: …"

**Causa:** o kernel geométrico (um programa WebAssembly) não pôde ser baixado nem iniciado. Geralmente a conexão caiu enquanto o aplicativo carregava, o WebAssembly está desligado por uma política da empresa ou por uma configuração de segurança do navegador, ou o navegador é muito antigo.

**Correção:** recarregue a página com a conexão ativa. Se continuar falhando, tente outro navegador atual. No Firefox, `javascript.options.wasm` em `about:config` precisa ser `true`. Offline, o aplicativo e o seu kernel só carregam se a barra do aplicativo dizia **Pronto para offline** antes de você perder a conexão ({{ui:Salvar para uso off-line}} com a conexão ativa; veja [Trabalhar offline](common:offline)).

### O botão offline diz "Não foi possível salvar" ou "Offline não disponível"

**Não foi possível salvar**: alguns arquivos não foram baixados. Clique para tentar de novo com a conexão ativa; uma conexão lenta ou medida pode precisar de uma segunda tentativa. **Offline não disponível**: esta janela do navegador não pode manter uma cópia offline (janelas privadas e alguns computadores gerenciados bloqueiam isso). Use uma janela normal, ou mantenha a aba aberta.

### O PartCraft está offline, mas desatualizado

Clique em **Pronto para offline** com a conexão ativa e escolha {{ui:Salvar de novo (obter a versão mais nova)}}.

### "Varredura: ainda não implementado. Precisa de um kernel exato, …"

A mensagem completa é "<Nome>: ainda não implementado. Precisa de um kernel exato, que esta versão do PartCraft não tem. Ajuda › O que ainda não foi implementado diz o que fazer no lugar." Você a vê ao escolher Varredura, Loft, Nervura, um recurso de superfície ou Matriz por caminho, e para as outras coisas que só um kernel exato faz. Combinar, Mover corpo, Escalar corpo, Dividir e Remover corpo dizem "precisa de Exact Solids" em vez disso: ligue o complemento Exact Solids no menu de kernel da barra de status e eles são construídos. Nada está errado com o seu navegador ou com a sua peça: esta versão do PartCraft constrói toda peça com o kernel de malha. Veja [O que ainda não foi implementado](topic:not-built-yet) para o que fazer no lugar, e [O kernel de malha](topic:solid-kernels).

### "Carregando o kernel de sólidos…" nunca desaparece

Espere um pouco em uma conexão lenta: o kernel e a biblioteca 3D são baixados na primeira vez. Depois recarregue. Se a própria página mostrar um erro, veja acima.

## Nada acontece quando pressiono uma tecla

- As teclas não funcionam enquanto o cursor está em uma caixa de um painel. Clique na vista 3D ou pressione {{key:Esc}} depois de digitar (ou {{key:Tab}} para sair).
- As teclas de seta e {{key:Plus}}/{{key:Minus}} giram e aproximam a vista só depois que você clica na vista.
- Uma caixa de diálogo está aberta: responda-a primeiro.
- Em um esboço, {{key:F}} é a ferramenta Arredondamento, não Ajustar. Use o botão {{ui:Ajustar}}.

## Um botão da barra de ferramentas está cinza

- Os botões de recurso ficam cinza enquanto um esboço está aberto. Feche o esboço primeiro.
- As ferramentas de esboço funcionam apenas dentro de um esboço.
- {{ui:Desfazer}} e {{ui:Refazer}} ficam cinza quando não há nada a desfazer ou refazer.
- {{ui:Montagem}} precisa de uma peça com sólido. {{ui:Junta}} precisa de duas peças na montagem. {{ui:Editar peça}} precisa de uma peça selecionada.
- {{ui:STEP AP242 (sólido exato)}} e {{ui:STEP AP214 (sólido exato)}} ficam cinza em uma montagem: exporte cada peça. Outro programa recusa o arquivo exato: tente {{ui:STEP AP214 (sólido exato)}}, depois {{ui:STEP (facetado, kernel de malha)}}, e nos avise por {{ui:Ajuda}} › {{ui:Relatar um problema}}.
- {{ui:Varredura}}, {{ui:Loft}} e os demais recursos que precisam de um kernel exato não ficam cinza: continuam clicáveis, suas dicas terminam com "ainda não implementado (precisa de um kernel exato)", e clicar em um deles informa isso na barra de status. Veja [O que ainda não foi implementado](topic:not-built-yet).
- {{ui:Desenho}} precisa de uma peça com sólido e fica cinza enquanto um esboço está aberto.
- Itens de {{ui:Exportar}} ficam cinza em uma montagem: montagens ainda não podem ser exportadas. Feche-a, ou edite uma peça, para exportar.

## Problemas com esboço

### O esboço não me deixa adicionar uma relação

"Nenhuma relação se encaixa nesta seleção. Selecione um ou dois itens (Shift+clique adiciona)." A relação precisa de uma seleção diferente. Veja [Relações e cotas de esboço](topic:sketch-relations) para o que cada uma precisa.

### "Superdefinido: … não podem ser atendidos todos ao mesmo tempo. Desfaça, ou exclua uma delas."

**Causa:** a nova relação ou cota contradiz as que já existem. O esboço não se moveu.

**Correção:** {{key:Mod+Z}}, ou exclua um dos itens vermelhos na lista do painel direito (escolha **Excluir** ao lado dele).

### "Superdefinido: … já está implícito. Exclua-o."

**Causa:** a relação não acrescenta nada: outras já a impõem (por exemplo Paralela em dois lados de um retângulo, ou uma cota que já está fixa). Não há cotas controladas nesta versão.

**Correção:** exclua-a. O recurso é construído mesmo assim, com um aviso.

### "Esses itens não podem ser cotados juntos."

Você clicou, por exemplo, em um ponto e em um círculo. Cote até o ponto central do círculo.

### "Um arredondamento precisa de um canto onde exatamente duas linhas se encontram." / "Esse raio é grande demais para estas linhas."

Clique exatamente no ponto de canto de duas linhas sólidas. Use um raio menor do que a linha mais curta permite.

### A geometria volta quando eu a arrasto

O arrasto quebraria uma relação ou cota, então o PartCraft a devolve. Apenas geometria azul (subdefinida) pode se mover.

### "Este esboço não pode abrir: Precisa de Extrude2, que está falhando."

O esboço fica em uma face de um recurso que não foi construído. Corrija esse recurso primeiro, ou reative-o, ou avance a reversão.

## Problemas com recursos

| Mensagem | Causa | Correção |
|---|---|---|
| "Faça um esboço primeiro: escolha um plano, Esboço, desenhe um perfil fechado, Sair." | Nenhum esboço não usado com curvas, e nenhum selecionado | Desenhe um esboço, ou selecione o esboço a usar no histórico |
| "O esboço não tem perfil fechado para extrudar." (ou "para revolucionar") | Nenhum laço fechado de linhas sólidas | Feche as lacunas; volte linhas de construção com {{key:Q}} |
| "O perfil está aberto: uma extremidade em (x, y) não está unida a nada." | Uma lacuna nesse ponto | Abra o esboço e arraste a extremidade até o vizinho, para que ela encaixe |
| "O perfil se ramifica em (x, y): mais de duas extremidades se encontram ali." | Três ou mais linhas se encontram em um ponto | Exclua a linha extra, ou transforme-a em construção |
| "Um laço fechado precisa de pelo menos três lados ou uma curva." | Duas linhas indo e voltando | Refaça o laço |
| "Atravessar tudo é para recortes. Use uma profundidade para uma saliência." | Uma saliência definida como Atravessar tudo | Defina Fim como Cego ou Plano médio |
| "Não há nada a recortar desse lado do esboço. Tente o outro sentido." | O corte aponta para longe do material | Marque Inverter direção |
| "Ainda não há nada a recortar." / "Ainda não há nada a furar." | Nenhum sólido antes deste recurso | Faça uma saliência primeiro, ou mova o recurso para baixo |
| "Desenhe uma linha de centro (uma linha de construção) no esboço para revolucionar em torno dela." | Revolução sem eixo | Adicione uma linha de centro, ou escolha uma linha em Eixo |
| "O perfil cruza o eixo. Mantenha-o de um lado da linha de centro." | Perfil dos dois lados do eixo | Refaça metade do perfil |
| "Coloque pontos de esboço onde os furos vão (ferramenta Ponto), depois faça o furo." | Nenhum ponto solto no esboço | Adicione pontos com {{key:P}} |
| "O rebaixo precisa ser mais largo que o furo." | ⌀ do rebaixo não maior que o Diâmetro | Torne o rebaixo mais largo |
| "O rebaixo precisa ser mais raso que o furo." | Rebaixo mais fundo que um furo cego | Torne-o mais raso, ou o furo mais fundo |
| "Escolha os recursos a copiar." | Uma matriz ou espelho sem nada marcado | Marque um recurso em Recursos a copiar |
| "Extrude2 não tem sólido a copiar." | O recurso copiado falhou ou está desligado | Corrija-o ou reative-o |
| "Precisa de Sketch3, que está falhando." | Um recurso do qual ele depende não foi construído | Corrija o recurso que ele nomeia |
| "A face em que ele fica não existe mais (Extrude1 não foi construído)." | A face do esboço não existe mais | Corrija esse recurso, ou exclua o esboço e esboce de novo |
| "Não sobrou nada da peça depois disto." | Um corte removeu todo o material | Verifique o tamanho e a direção do corte |
| "O kernel de sólidos não pôde construir isto (…)." ou "O kernel de sólidos não pôde combinar isto com o corpo." | O kernel recusou a geometria | Desfaça, ou altere um pouco os tamanhos; faces que se tocam exatamente podem causar isso |
| "Varredura: ainda não implementado. Precisa de um kernel exato, que esta versão do PartCraft não tem." (também Loft, Nervura e os demais) | Um recurso feito em uma versão anterior que só um kernel exato pode construir. Ele permanece no histórico e é salvo de volta sem alteração | Suprima ou exclua-o; veja [O que ainda não foi implementado](topic:not-built-yet) para o que fazer no lugar |
| "Um arredondamento de 5 mm não cabe aqui (…)." / "Um chanfro de 2 mm …" | O tamanho é grande demais para uma face ao lado da aresta, ou o canto não pode ser mesclado | Tamanho menor, ou menos arestas por recurso |
| "Arredondamento: nesta versão apenas arestas retas entre duas faces planas (o kernel de malha as constrói). Arredonde ou chanfre arestas curvas no esboço." (também Chanfro) | Uma aresta escolhida é redonda, como a borda de um furo, ou está em uma face curva | {{ui:Selecionar arestas}} e remova-a; arredonde ou chanfre esse canto no esboço |
| "Um arredondamento cujo raio muda ao longo da aresta: ainda não implementado (precisa de um kernel exato). Dê um raio único." | **Raio variável** está marcado | Desmarque e dê um único raio |
| "Arredondamento pelo kernel de malha: onde arestas arredondadas se encontram, são chanfradas em esquadria, não mescladas." (⚠, um aviso) | Arestas escolhidas se encontram em um canto; os arredondamentos se encontram ali num vinco agudo | Nada a corrigir: a peça está construída. Arredonde menos arestas se o vinco importar |
| "Uma aresta que ele arredonda desapareceu: a aresta entre Extrude1 e Cut2." | Uma alteração anterior removeu a aresta | {{ui:Selecionar arestas}}, remova a aresta vermelha e escolha a nova |
| "Escolha as arestas na vista, depois adicione-as." | O arredondamento ou chanfro não tem arestas | {{ui:Selecionar arestas}} |
| "Escolha as faces a remover (abertas), depois crie a casca." | A casca não tem faces abertas | {{ui:Selecionar faces}} |
| "A casca não pôde ser feita com esta espessura (…)." | A parede é mais grossa que uma parte fina do modelo ou que um raio de arredondamento | Uma parede mais fina, ou arredondamentos maiores |
| "Casca: nesta versão ela abre apenas faces planas (o kernel de malha a constrói)." | Uma face aberta é curva | {{ui:Selecionar faces}} e remova-a; abra apenas faces planas |
| "Saída: nesta versão apenas faces planas (o kernel de malha a constrói)." | Uma face com saída é um cilindro, cone ou face de forma livre | Remova-a; aplique saída apenas em faces planas |
| "Uma face que ele abre desapareceu (…)." | Uma alteração anterior removeu a face | {{ui:Selecionar faces}} de novo |
| "Fillet1 altera as arestas ou paredes do corpo; não pode ser copiado. …" | Uma matriz ou espelho copia um arredondamento, chanfro ou casca | Desmarque-o; faça a matriz dos cortes primeiro, depois o arredondamento |
| "Ele fica em uma face que só um kernel exato consegue encontrar: ainda não implementado nesta versão." | Um esboço em uma face que o kernel de malha não consegue encontrar, como uma feita em uma versão anterior | Esboce em um plano base ou em uma face plana de uma extrusão, e posicione-o com cotas |
| "Ele usa uma face ou aresta do sólido, que só um kernel exato consegue encontrar: ainda não implementado nesta versão." | Um plano, eixo ou ponto de referência em uma face ou aresta do sólido | Faça-o a partir de planos base, pontos de esboço ou coordenadas |
| "Um afilamento: ainda não implementado (precisa de um kernel exato)." | Um afilamento que só um kernel exato constrói | Deixe Afilamento em 0 |
| "A face até a qual ele vai está atrás do esboço ou cruza o perfil. Tente Inverter direção." / "A face até a qual ele vai é paralela à direção da extrusão, então a extrusão nunca a alcança." / "A próxima face que ele encontra é curva; "até a próxima" para apenas em faces planas. …" | Um fim Até cuja face está atrás do esboço, é paralela à extrusão, ou (Até a próxima) é redonda | Ligue Inverter direção, escolha uma face que cruze o caminho da extrusão, ou use uma profundidade |

## Problemas de seleção

- "Essa face é curva. Escolha uma face plana ou um plano para esboçar." Esboços precisam de uma face plana. Esboce em um plano base e posicione o esboço com cotas.
- Uma face diz "Fixa onde foi escolhida": ela não foi criada por uma aresta de esboço (por exemplo, uma face de uma cópia de matriz), então um esboço nela permanece no lugar quando a peça muda.
- Arestas são difíceis de acertar: dê zoom. Uma aresta ganha da face ao lado quando o ponteiro está exatamente sobre ela.

## Problemas com arquivos

| Mensagem | Correção |
|---|---|
| 'O PartCraft abre seus próprios arquivos .partcraft.json, exporta da macro do CadCraft para SolidWorks (.cadcraft-sw.json) e arquivos STEP. "bracket.igs" não é nenhum desses.' | Apenas esses arquivos são reconhecidos (e malhas STL, OBJ e 3MF, e arquivos `.3dm`) |
| '"part.stp" não é um arquivo STEP (não começa com ISO-10303-21).' | O arquivo não é texto STEP |
| "Esse arquivo STEP é grande demais (acima de 60 MB) para importar aqui." | Simplifique-o na origem |
| "Esse arquivo é grande demais para ser uma peça do PartCraft." em uma peça salva por você | Um sólido STEP grande importado em uma versão anterior fez o arquivo da peça passar de 50 MB. Use uma cópia anterior sem ele |
| "Esse arquivo é grande demais para ser uma peça do PartCraft." | O arquivo tem mais de 50 MB; não é um arquivo do PartCraft |
| "Este não é um arquivo do PartCraft (não é JSON)." / "Este não é um arquivo do PartCraft." | O arquivo está danificado ou é de outro programa |
| "Este arquivo foi salvo por um PartCraft mais novo (versão de arquivo …); este lê a versão …" | Abra-o no PartCraft mais novo |
| "Extrude2: a profundidade está errada." (ou outro valor) | O arquivo foi editado à mão ou danificado. Use uma cópia anterior |
| Inserir em uma montagem diz "Part1.partcraft.json não tem sólido para inserir." | O arquivo da peça não tem sólido. Abra-o, construa um sólido, salve e insira de novo |

**Meu arquivo salvo não está onde eu esperava.** Salvar é um download: procure na pasta de downloads do navegador, ou abra a lista de downloads pela barra de ferramentas do navegador. Veja [Onde seus arquivos ficam](common:your-files).

**Abri uma peça, mas a montagem ainda está na tela.** A peça carregou atrás da montagem. Escolha {{ui:Fechar}} para fechar a montagem e ver a peça. Feche montagens antes de abrir arquivos de peça.

## Problemas com desenhos

| Mensagem | Correção |
|---|---|
| "Construa um sólido primeiro, depois faça o desenho dele." | Construa a peça primeiro |
| "Não há espaço na folha para: detalhe. Torne o detalhe menor ou remova uma vista." | **Raio do detalhe** ou **Escala do detalhe** menores, ou remova a seção |
| "Uma vista não pode ser feita a partir de Isométrica." (ou de um detalhe ou planificação) | Clique em uma vista frontal, superior, direita, padrão, de seção ou auxiliar |
| "As duas pernas de uma seção alinhada devem dobrar em menos de 90 graus." | Clique nos três pontos de modo que a linha dobre suavemente |
| "Nenhuma aresta ali. Clique em uma linha desenhada de uma vista." | Para uma vista auxiliar, clique bem em cima de uma aresta |
| "Estes não puderam ser feitos a partir da peça: …" | O corte ou janela não encontra mais a peça; mova-o ou exclua-o |
| "A vista da planificação não pôde ser feita." | Precisa de uma peça de chapa metálica que construa; veja [Chapa metálica](topic:sheet-metal) |
| "Clique em uma das vistas." | O clique foi em papel vazio |
| "A posição precisa de pelo menos uma referência de datum." e outras mensagens de quadro | Defina os datums que o painel pede, ou escolha outra característica |
| "As vistas do desenho não puderam ser feitas: …" | Desfaça a última alteração. Se continuar, salve, recarregue e reabra a peça |

## Problemas com montagens

| Mensagem | Correção |
|---|---|
| "Construa um sólido primeiro, depois coloque-o em uma montagem." | A peça ainda não tem sólido |
| "Insira uma segunda peça primeiro (Adicionar cópia, Inserir, ou Editar › Duplicar)." | Uma junta precisa de duas peças |
| "Escolha uma face em uma peça diferente." | As duas faces de uma junta precisam estar em peças diferentes |
| "Essa face é curva. Escolha uma face plana …" | Juntas começam em faces planas. Então use **Centralizar em** para um furo ou eixo de revolução |
| "Bracket2 não está unido à peça fixa, então permanece onde foi colocado." | Adicione uma junta dele a uma peça que esteja posicionada |
| "Revolute3 fecha um laço que não pode fechar: está 2.000 mm fora. Verifique as faces, deslocamentos e limites das juntas do laço." | As peças não podem se encontrar todas: verifique os comprimentos, as faces que cada junta usa, os deslocamentos (peças empilhadas face a face devem concordar em profundidade) e os limites; ou remova uma junta do laço |
| "A face que esta junta usa desapareceu de Bracket." / "O eixo que esta junta usa desapareceu de Bracket." | A peça foi editada. Remova a junta e faça-a de novo |
| "O eixo corre ao longo da face, então não pode definir o centro da junta." | Escolha um eixo que cruze a face, ou "A própria origem da face" |
| "Uma montagem mantém pelo menos uma peça. Feche-a em vez disso." | Use {{ui:Fechar}} |

**As peças estão unidas, mas no lugar errado.** Defina **Centralizar em** para os dois lados da junta como os furos ou eixos de revolução que devem se alinhar, depois ajuste **Ângulo (°)** e **Deslocamento (mm)**.

## É lento

- Defina **Curvas** como Normal ou Grossa enquanto modela; mude para Fina antes de exportar.
- Contagens grandes de matriz (centenas de cópias) levam tempo para reconstruir a cada alteração. Suprima a matriz enquanto trabalha em outros recursos.
- A verificação de colisão e a verificação de movimento comparam cada par de peças; montagens grandes levam mais tempo.
- Feche outras abas pesadas. O PartCraft roda no processador e nos gráficos do seu próprio computador.

## Ainda sem solução

Salve o seu arquivo primeiro ({{key:Mod+S}}), depois recarregue a página e abra-o de novo. Se um recurso ainda falhar, selecione-o, leia a mensagem e tente {{key:Mod+Z}} para voltar ao último estado bom.

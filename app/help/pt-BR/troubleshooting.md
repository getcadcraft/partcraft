---
title: Solução de problemas
summary: Problemas que você pode encontrar no PartCraft, desde o aplicativo não iniciar até recursos que falham, esboços que não resolvem, arquivos que não abrem e juntas que se comportam mal, com a mensagem que você vê e a correção.
keywords: problema, erro, ajuda, não funciona, falha, falhando, travamento, em branco, webgl, webassembly, kernel, não implementado, sobredefinido, perfil aberto, não abre, nada acontece, sentido errado, lento
from: 971dc2ab
---

Quando algo não funciona, leia primeiro a **barra de status** na parte inferior: o PartCraft diz ali por que recusou algo ou o que espera a seguir. Um recurso que falha também mostra sua mensagem no topo do painel da direita e quando você passa o mouse sobre a linha dele no histórico.

## O aplicativo não inicia

### "Este navegador não consegue mostrar 3D (o WebGL está desativado ou ausente), então o PartCraft não pode rodar aqui."

**Causa:** o navegador tem os gráficos 3D (WebGL) desativados, bloqueados ou não suportados pelo driver da placa gráfica.

**Correção:**

:::chromium
Abra `chrome://settings/system` (ou `edge://settings/system` no Edge) e ative "Usar aceleração de hardware quando disponível", depois reinicie o navegador. Se já estiver ativo, verifique `chrome://gpu` para o status do WebGL, e atualize o driver da placa gráfica.
:::

:::firefox
Abra `about:support` e veja Gráficos, WebGL. Se estiver bloqueado, atualize o driver da placa gráfica. Em `about:config`, `webgl.disabled` deve ser `false`.
:::

:::safari
O WebGL está sempre ativo no Safari atual. Atualize o macOS (o Safari é atualizado junto). Se ainda falhar, tente o Chrome ou o Firefox no mesmo Mac para descartar o hardware gráfico.
:::

Áreas de trabalho remotas e algumas máquinas virtuais não têm WebGL. Tente no próprio computador.

### "O kernel de sólidos não foi carregado: …"

**Causa:** o kernel geométrico (um programa WebAssembly) não pôde ser obtido ou iniciado. Geralmente a conexão caiu enquanto o aplicativo carregava, o WebAssembly está desativado por uma política da empresa ou por uma configuração de segurança do navegador, ou o navegador é muito antigo.

**Correção:** recarregue a página enquanto estiver online. Se continuar falhando, tente outro navegador atual. No Firefox, `javascript.options.wasm` em `about:config` deve ser `true`. Offline, o aplicativo e o seu kernel só carregam se a barra do aplicativo disse **Pronto para offline** antes de você perder a conexão ({{ui:Salvar para uso offline}} enquanto estava online; veja [Trabalhar offline](common:offline)).

### O botão offline diz "Não foi possível salvar" ou "Offline não disponível"

**Não foi possível salvar**: alguns arquivos não foram baixados. Clique para tentar de novo enquanto estiver online; uma conexão lenta ou medida pode precisar de uma segunda tentativa. **Offline não disponível**: esta janela do navegador não pode manter uma cópia offline (janelas privativas e alguns computadores gerenciados bloqueiam isso). Use uma janela normal, ou mantenha a aba aberta.

### O PartCraft está offline, mas desatualizado

Clique em **Pronto para offline** enquanto estiver online e escolha {{ui:Salvar de novo (obter a versão mais nova)}}.

### "Varredura: ainda não implementado. Precisa de um kernel exato, que esta versão do PartCraft não tem."

A mensagem completa é "<Nome>: ainda não implementado. Precisa de um kernel exato, que esta versão do PartCraft não tem. Ajuda › O que ainda não foi implementado diz o que fazer em vez disso." Você a vê quando escolhe Varredura, Loft, Nervura, um recurso de superfície, Combinar, Mover corpo, Escalar corpo ou Matriz por caminho, e para as outras coisas que só um kernel exato faz. Nada está errado com o seu navegador ou a sua peça: esta versão do PartCraft constrói cada peça com o kernel de malha. Veja [O que ainda não foi implementado](topic:not-built-yet) para o que fazer em vez disso, e [O kernel de malha](topic:solid-kernels).

### "Carregando o kernel de sólidos…" nunca desaparece

Aguarde um pouco em uma conexão lenta: o kernel e a biblioteca 3D são baixados na primeira vez. Depois recarregue. Se a própria página mostrar um erro, veja acima.

## Nada acontece quando eu pressiono uma tecla

- As teclas não funcionam enquanto o cursor está em uma caixa de um painel. Clique na vista 3D ou pressione {{key:Esc}} depois de digitar (ou saia com {{key:Tab}}).
- As teclas de seta e {{key:Plus}}/{{key:Minus}} giram e aproximam a vista somente depois que você clica na vista.
- Uma caixa de diálogo está aberta: responda a ela primeiro.
- Em um esboço, {{key:F}} é a ferramenta Arredondamento, não Ajustar. Use o botão {{ui:Ajustar}}.

## Um botão da barra de ferramentas está desativado

- Os botões de recurso ficam desativados enquanto um esboço está aberto. Feche o esboço primeiro.
- As ferramentas de esboço funcionam somente dentro de um esboço.
- {{ui:Desfazer}} e {{ui:Refazer}} ficam desativados quando não há nada para desfazer ou refazer.
- {{ui:Montagem}} precisa de uma peça com um sólido. {{ui:Junta}} precisa de duas peças na montagem. {{ui:Editar peça}} precisa de uma peça selecionada.
- {{ui:STEP AP242 (sólido exato)}} e {{ui:STEP AP214 (sólido exato)}} ficam desativados em uma montagem: exporte cada peça. Outro programa recusa o arquivo exato: tente {{ui:STEP AP214 (sólido exato)}}, depois {{ui:STEP (facetado, kernel de malha)}}, e nos informe por {{ui:Ajuda}} › {{ui:Relatar um problema}}.
- {{ui:Varredura}}, {{ui:Loft}} e os outros recursos que precisam de um kernel exato não ficam desativados: continuam clicáveis, suas dicas terminam com "ainda não implementado (precisa de um kernel exato)", e clicar em um deles diz isso na barra de status. Veja [O que ainda não foi implementado](topic:not-built-yet).
- {{ui:Desenho}} precisa de uma peça com um sólido, e fica desativado enquanto um esboço está aberto.
- Os itens de {{ui:Exportar}} ficam desativados em uma montagem: montagens ainda não podem ser exportadas. Feche-a, ou edite uma peça, para exportar.

## Problemas com esboços

### O esboço não me deixa adicionar uma relação

"Nenhuma relação se aplica a esta seleção. Selecione um ou dois itens (Shift+clique adiciona)." A relação precisa de uma seleção diferente. Veja [Relações e cotas do esboço](topic:sketch-relations) para o que cada uma precisa.

### "Sobredefinido: … não podem ser todos atendidos. Desfaça, ou exclua uma delas."

**Causa:** a nova relação ou cota contradiz as que já existem. O esboço não se moveu.

**Correção:** {{key:Mod+Z}}, ou exclua um dos itens vermelhos na lista do painel da direita (escolha **Excluir** ao lado dele).

### "Sobredefinido: … já está implícito. Exclua-o."

**Causa:** a relação não acrescenta nada: outras já a forçam (por exemplo Paralela em dois lados de um retângulo, ou uma cota que já está fixada). Não há cotas dirigidas nesta versão.

**Correção:** exclua-a. O recurso é construído mesmo assim, com um aviso.

### "Essas entidades não podem ser cotadas juntas."

Você clicou, por exemplo, em um ponto e em um círculo. Cote até o ponto central do círculo.

### "Um arredondamento precisa de um canto onde exatamente duas linhas se encontram." / "Esse raio é grande demais para estas linhas."

Clique exatamente no ponto de canto de duas linhas sólidas. Use um raio menor do que a linha mais curta permite.

### A geometria volta quando eu a arrasto

O arrasto quebraria uma relação ou cota, então o PartCraft a devolve ao lugar. Somente geometria azul (subdefinida) pode se mover.

### "Este esboço não pode abrir: precisa de Extrusão2, que está falhando."

O esboço está sobre uma face de um recurso que não foi construído. Corrija esse recurso primeiro, ou reative-o, ou avance a reversão.

## Problemas com recursos

| Mensagem | Causa | Correção |
|---|---|---|
| "Faça um esboço primeiro: escolha um plano, Esboço, desenhe um perfil fechado, Sair." | Nenhum esboço não usado com curvas, e nenhum selecionado | Desenhe um esboço, ou selecione no histórico o esboço a usar |
| "O esboço não tem um perfil fechado para extrudar." (ou "para revolver") | Nenhum laço fechado de linhas sólidas | Feche as lacunas; volte as linhas de construção com {{key:Q}} |
| "O perfil está aberto: uma extremidade em (x, y) não está unida a nada." | Uma lacuna naquele ponto | Abra o esboço, arraste a extremidade sobre o vizinho para que encaixe |
| "O perfil se ramifica em (x, y): mais de duas extremidades se encontram ali." | Três ou mais linhas se encontram em um ponto | Exclua a linha extra, ou mude-a para construção |
| "Um laço fechado precisa de pelo menos três lados ou uma curva." | Duas linhas de vai e vem | Refaça o laço |
| "Passante de tudo é só para cortes. Use uma profundidade para uma saliência." | Uma saliência definida como Passante de tudo | Defina Fim como Cego ou Plano médio |
| "Não há nada para cortar desse lado do esboço. Tente o outro sentido." | O corte aponta para longe do material | Marque Inverter o sentido |
| "Ainda não há nada para cortar." / "Ainda não há nada para furar." | Nenhum sólido antes deste recurso | Faça uma saliência primeiro, ou mova o recurso para baixo |
| "Desenhe uma linha de centro (uma linha de construção) no esboço para revolver em torno dela." | Revolução sem eixo | Adicione uma linha de centro, ou escolha uma linha em Eixo |
| "O perfil cruza o eixo. Mantenha-o de um lado da linha de centro." | Perfil dos dois lados do eixo | Refaça metade do perfil |
| "Coloque pontos do esboço onde os furos devem ir (ferramenta Ponto), depois faça o furo." | Nenhum ponto solto no esboço | Adicione pontos com {{key:P}} |
| "O rebaixo deve ser mais largo que o furo." | Rebaixo ⌀ não maior que o Diâmetro | Torne o rebaixo mais largo |
| "A profundidade do rebaixo deve ser menor que a do furo." | Rebaixo mais fundo que um furo cego | Torne-o mais raso, ou o furo mais fundo |
| "Escolha os recursos a copiar." | Um padrão ou espelho sem nada marcado | Marque um recurso em Recursos a copiar |
| "Extrusão2 não tem sólido para copiar." | O recurso copiado falhou ou está desligado | Corrija-o ou reative-o |
| "Precisa de Esboço3, que está falhando." | Um recurso do qual ele depende não foi construído | Corrija o recurso que ele nomeia |
| "A face em que ele se apoia não existe mais (Extrusão1 não está construída)." | A face do esboço não existe mais | Corrija esse recurso, ou exclua o esboço e esboce de novo |
| "Não sobrou nada da peça depois disto." | Um corte removeu todo o material | Verifique o tamanho e o sentido do corte |
| "O kernel de sólidos não conseguiu construir isto (…)." ou "O kernel de sólidos não conseguiu combinar isto com o corpo." | O kernel recusou a geometria | Desfaça, ou altere os tamanhos um pouco; faces que se tocam exatamente podem causar isso |
| "Varredura: ainda não implementado. Precisa de um kernel exato, que esta versão do PartCraft não tem." (também Loft, Nervura e os outros) | Um recurso feito em uma versão anterior que só um kernel exato consegue construir. Ele permanece no histórico e é salvo sem alteração | Suprima ou exclua-o; veja [O que ainda não foi implementado](topic:not-built-yet) para o que fazer em vez disso |
| "Um arredondamento de 5 mm não cabe aqui (…)." / "Um chanfro de 2 mm …" | O tamanho é grande demais para uma face próxima à aresta, ou o canto não pode ser mesclado | Tamanho menor, ou menos arestas por recurso |
| "Arredondamento: nesta versão somente arestas retas entre duas faces planas (o kernel de malha as constrói). Arredonde ou bisele arestas curvas no esboço." (também Chanfro) | Uma aresta escolhida é redonda, como a borda de um furo, ou fica em uma face curva | {{ui:Escolher arestas}} e remova-a; arredonde ou bisele esse canto no esboço |
| "Um arredondamento cujo raio muda ao longo da aresta: ainda não implementado (precisa de um kernel exato). Dê um raio só." | **Raio variável** está marcado | Desmarque e dê um raio só |
| "Arredondamento pelo kernel de malha: onde arestas arredondadas se encontram, são chanfradas em meia-esquadria, não mescladas." (⚠, um aviso) | Arestas escolhidas se encontram em um canto; os arredondamentos se encontram ali em uma quina viva | Nada a corrigir: a peça está construída. Arredonde menos arestas se a quina importar |
| "Uma aresta que ele arredonda desapareceu: a aresta entre Extrusão1 e Corte2." | Uma alteração anterior removeu a aresta | {{ui:Escolher arestas}}, remova a aresta vermelha, escolha a nova |
| "Escolha as arestas na vista, depois adicione-as." | O arredondamento ou chanfro não tem arestas | {{ui:Escolher arestas}} |
| "Escolha as faces a remover (abertas), depois a casca." | A casca não tem faces abertas | {{ui:Escolher faces}} |
| "A casca não pôde ser feita com esta espessura (…)." | A parede é mais espessa que uma parte fina do modelo ou que um raio de arredondamento | Uma parede mais fina, ou arredondamentos maiores |
| "Casca: nesta versão abre somente faces planas (o kernel de malha a constrói)." | Uma face aberta é curva | {{ui:Escolher faces}} e remova-a; abra somente faces planas |
| "Saída: nesta versão somente faces planas (o kernel de malha a constrói)." | Uma face da saída é um cilindro, cone ou face de forma livre | Remova-a; aplique saída somente a faces planas |
| "Uma face que ele abre não existe mais (…)." | Uma alteração anterior removeu a face | {{ui:Escolher faces}} de novo |
| "Arredondamento1 altera as arestas ou paredes do corpo; não pode ser copiado. …" | Um padrão ou espelho copia um arredondamento, chanfro ou casca | Desmarque-o; faça o padrão dos cortes primeiro, depois arredonde |
| "Ele está sobre uma face que só um kernel exato consegue encontrar: ainda não implementado nesta versão." | Um esboço sobre uma face que o kernel de malha não consegue encontrar, como uma feita em uma versão anterior | Esboce em um plano base ou em uma face plana de uma extrusão, e posicione-o com cotas |
| "Ele usa uma face ou aresta do sólido, que só um kernel exato consegue encontrar: ainda não implementado nesta versão." | Um plano, eixo ou ponto de referência em uma face ou aresta do sólido | Faça-o a partir de planos base, pontos de esboço ou coordenadas |
| "Extrudar até uma face, a próxima face ou um vértice: ainda não implementado (precisa de um kernel exato)." / "Uma conicidade: ainda não implementada (precisa de um kernel exato)." | Uma condição de fim ou conicidade que só um kernel exato constrói | Use uma profundidade Cega ou Plano médio que você meça; deixe Conicidade em 0 |

## Problemas ao escolher

- "Essa face é curva. Escolha uma face plana ou um plano para esboçar." Esboços precisam de uma face plana. Esboce em um plano base e posicione o esboço com cotas.
- Uma face diz "Fixa onde foi escolhida": ela não foi criada por uma aresta de esboço (por exemplo, uma face de uma cópia de padrão), então um esboço sobre ela permanece no lugar quando a peça muda.
- Arestas são difíceis de acertar: amplie a vista. Uma aresta tem prioridade sobre a face ao lado quando o ponteiro está exatamente sobre ela.

## Problemas com arquivos

| Mensagem | Correção |
|---|---|
| 'O PartCraft abre seus próprios arquivos .partcraft.json, exportações da macro do CadCraft para SolidWorks (.cadcraft-sw.json) e arquivos STEP. "bracket.igs" não é nenhum desses.' | Somente esses arquivos são reconhecidos (e malhas STL, OBJ e 3MF, e arquivos `.3dm`) |
| '"peca.stp" não é um arquivo STEP (não começa com ISO-10303-21).' | O arquivo não é texto STEP |
| "Esse arquivo STEP é grande demais (acima de 60 MB) para importar aqui." | Simplifique-o na origem |
| "Esse arquivo é grande demais para ser uma peça do PartCraft." na sua peça salva | Um sólido STEP grande importado em uma versão anterior fez o arquivo da peça passar de 50 MB. Use uma cópia anterior sem ele |
| "Esse arquivo é grande demais para ser uma peça do PartCraft." | O arquivo tem mais de 50 MB; ele não é um arquivo do PartCraft |
| "Este não é um arquivo do PartCraft (não é JSON)." / "Este não é um arquivo do PartCraft." | O arquivo está danificado ou pertence a outro programa |
| "Este arquivo foi salvo por um PartCraft mais novo (versão de arquivo …); esta versão lê a versão …" | Abra-o no PartCraft mais novo |
| "Extrusão2: a profundidade está errada." (ou outro valor) | O arquivo foi editado à mão ou está danificado. Use uma cópia anterior |
| Inserir em uma montagem diz "Peca1.partcraft.json não tem sólido para inserir." | O arquivo da peça não tem sólido. Abra-o, construa um sólido, salve e insira de novo |

**Meu arquivo salvo não está onde eu esperava.** Salvar é um download: procure na pasta de downloads do navegador, ou abra a lista de downloads pela barra de ferramentas do navegador. Veja [Onde ficam os seus arquivos](common:your-files).

**Abri uma peça, mas a montagem ainda está na tela.** A peça carregou atrás da montagem. Escolha {{ui:Fechar}} para fechar a montagem e ver a peça. Feche as montagens antes de abrir arquivos de peça.

## Problemas com desenhos

| Mensagem | Correção |
|---|---|
| "Construa um sólido primeiro, depois faça o desenho dele." | Construa a peça primeiro |
| "Não há espaço na folha para: detalhe. Torne o detalhe menor ou remova uma vista." | **Raio do detalhe** ou **Escala do detalhe** menores, ou remova o corte |
| "Não é possível tirar uma vista de Isométrica." (ou de um detalhe ou planificação) | Clique em uma vista frontal, superior, direita, padrão, de corte ou auxiliar |
| "As duas pernas de um corte alinhado devem dobrar menos de 90 graus." | Clique nos três pontos de modo que a linha dobre suavemente |
| "Nenhuma aresta ali. Clique em uma linha desenhada de uma vista." | Para uma vista auxiliar, clique exatamente em uma aresta |
| "Estes não puderam ser feitos a partir da peça: …" | O corte ou a janela não encontra mais a peça; mova-o ou exclua-o |
| "A vista de planificação não pôde ser feita." | Precisa de uma peça de chapa metálica que construa; veja [Chapa metálica](topic:sheet-metal) |
| "Clique em uma das vistas." | O clique foi em um espaço vazio do papel |
| "Posição precisa de pelo menos uma referência de datum." e outras mensagens de quadro | Defina as referências que o painel pede, ou escolha outra característica |
| "As vistas do desenho não puderam ser feitas: …" | Desfaça a última alteração. Se continuar acontecendo, salve, recarregue e reabra a peça |

## Problemas com montagens

| Mensagem | Correção |
|---|---|
| "Construa um sólido primeiro, depois coloque-o em uma montagem." | A peça ainda não tem sólido |
| "Insira uma segunda peça primeiro (Adicionar cópia, Inserir, ou Editar › Duplicar)." | Uma junta precisa de duas peças |
| "Escolha uma face em uma peça diferente." | As duas faces de uma junta devem estar em peças diferentes |
| "Essa face é curva. Escolha uma face plana …" | Juntas começam em faces planas. Depois use **Centralizar em** para um furo ou eixo de revolução |
| "Suporte2 não está unido à peça fixa, então fica onde foi colocada." | Adicione uma junta dela a uma peça que esteja posicionada |
| "Revolução3 fecha um laço que não pode fechar: está fora por 2,000 mm. Verifique as faces, os deslocamentos e os limites das juntas do laço." | As peças não podem se encontrar todas: verifique os comprimentos, as faces que cada junta usa, os deslocamentos (peças empilhadas face a face precisam concordar em profundidade) e os limites; ou remova uma junta do laço |
| "A face usada por esta junta não existe mais em Suporte." / "O eixo usado por esta junta não existe mais em Suporte." | A peça foi editada. Remova a junta e refaça-a |
| "O eixo corre ao longo da face, então não pode definir o centro da junta." | Escolha um eixo que cruze a face, ou "A própria origem da face" |
| "Uma montagem mantém pelo menos uma peça. Feche-a no lugar disso." | Use {{ui:Fechar}} |

**As peças estão unidas, mas no lugar errado.** Defina **Centralizar em** para os dois lados da junta como os furos ou eixos de revolução que devem se alinhar, depois ajuste **Ângulo (°)** e **Deslocamento (mm)**.

## Está lento

- Defina **Curvas** como Normal ou Grossa enquanto modela; mude para Fina antes de exportar.
- Contagens de padrão grandes (centenas de cópias) demoram para reconstruir a cada alteração. Suprima o padrão enquanto trabalha em outros recursos.
- A colisão e a verificação de movimento comparam cada par de peças; montagens grandes levam mais tempo.
- Feche outras abas pesadas. O PartCraft roda no processador e nos gráficos do seu próprio computador.

## Ainda com dificuldades

Salve seu arquivo primeiro ({{key:Mod+S}}), depois recarregue a página e abra-o de novo. Se um recurso ainda falhar, selecione-o, leia a mensagem e tente {{key:Mod+Z}} até o último estado bom.

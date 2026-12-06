---
title: Dividir, combinar, mover, escalar e remover corpos; matrizes por caminho
summary: Com Exact Solids, crie corpos separados, divida um corpo em dois com um plano, uma face plana ou uma linha, depois una, recorte ou intersecte-os, mova, gire, alinhe ou copie-os, escale-os, remova um da peça e exporte cada um sozinho.
keywords: dividir, dividir corpo, cortar em duas partes, fatiar, metades, peças, corpo, corpos, multicorpo, novo corpo, combinar, booleana, unir, recortar, intersectar, subtrair, união, manter ferramentas, mover corpo, copiar corpo, girar corpo, alinhar, transladar, escalar, escala não uniforme, esticar, remover corpo, excluir corpo, teia, parede fina, células, células fechadas, planos, corpo envolvente, estoque, embalagem, envelope, ocultar corpo, deixar corpos ocultos de fora, matriz por caminho, matriz ao longo de curva, matriz guiada por curva, sólidos exatos
from: c00f360f
---

:::note
**Corpos precisam do complemento Exact Solids.** Ative-o no menu de kernel da barra de status (ou {{ui:Configurações}} › {{ui:Geral}} › {{ui:Complementos}}). O kernel padrão mantém um único sólido: com ele desligado, as ferramentas abaixo dizem "precisa de Exact Solids", uma peça que as tenha ainda é construída, e essas etapas são deixadas de fora. [O que ainda não foi implementado](topic:not-built-yet) lista o que o Exact Solids não constrói.
:::

Uma peça pode ter mais de um sólido. Cada sólido separado é um **corpo**. A maioria dos recursos adiciona ou recorta de cada corpo que toca; as ferramentas desta página trabalham em corpos inteiros que você escolhe. Elas estão no menu {{ui:Mais}} do grupo Recursos: {{ui:Combinar}}, {{ui:Mover corpo}}, {{ui:Escalar corpo}}, {{ui:Dividir}}, {{ui:Células}}, {{ui:Web}}, {{ui:Corpo envolvente}} e {{ui:Remover corpo}} (também no grupo Corpos da faixa de opções). {{ui:Matriz por caminho}} copia ao longo de uma curva.

## Criar um corpo separado

Defina a **Operação** de uma extrusão ou de uma revolução como **Novo corpo** no seu painel direito (varreduras e lofts também a têm). O novo sólido fica separado mesmo onde se sobrepõe aos outros. **Interseção** mantém apenas a sobreposição da nova forma com o que já existe.

Os corpos recebem o nome do recurso que os criou: "Extrude2". Uma cópia recebe o nome do original e do recurso que a copiou: "Extrude2, copy 1 of Move1". Os nomes permanecem os mesmos quando você altera tamanhos acima, para que os recursos que usam um corpo continuem encontrando-o. Com dois ou mais corpos, o painel da peça (clique em espaço vazio) os lista com seus volumes.

## Renomear ou ocultar um corpo

Clique em espaço vazio na vista para ver o painel da peça. Sua lista de corpos (exibida quando a peça tem dois ou mais corpos) tem uma caixa de nome e um botão {{ui:Ocultar}} em cada linha.

- **Renomear:** digite um novo nome na caixa e pressione {{key:Enter}} ou clique fora. Todos os painéis passam a usá-lo: Combinar, Mover corpo, as matrizes. Apague o conteúdo da caixa para voltar ao nome do recurso que criou o corpo.
- **Ocultar:** clique em {{ui:Ocultar}} na linha dele. O corpo sai da vista e os cliques passam por ele, para que você possa selecionar faces atrás dele. {{ui:Mostrar}} o traz de volta; {{ui:Mostrar tudo}} traz de volta todos os corpos ocultos.

Ocultar altera apenas a vista. Um corpo oculto continua sendo construído, é contado no volume e nas medições, e é gravado pelas exportações. Nomes e corpos ocultos são salvos no arquivo da peça, e cada alteração é uma etapa de {{ui:Desfazer}}.

**Deixar corpos ocultos fora das exportações.** Abaixo da lista de corpos há uma caixa de seleção com esse nome. Desligada (o padrão, e como se comportam todos os arquivos antigos), STL, 3MF e STEP gravam todos os corpos, ocultos ou não. Ligada, esses três deixam de fora os corpos que você ocultou, e a linha de status informa quantos. Só as três exportações mudam: a tela, o volume, a lista de corpos e as demais exportações da peça permanecem iguais. A escolha é salva no arquivo da peça (versão de arquivo 8) e é uma etapa de {{ui:Desfazer}}.

## Combinar corpos

1. {{key:Shift}}+clique em uma face do corpo **alvo**, depois em uma face de cada corpo **ferramenta**.
2. Escolha {{ui:Mais}} e depois {{ui:Combinar}}.
3. No painel direito, escolha a **Operação**:

| Operação | Resultado |
|---|---|
| Unir | O alvo e as ferramentas viram um só corpo |
| Recortar | As ferramentas são retiradas do alvo |
| Interseção | Só o que o alvo e todas as ferramentas têm em comum é mantido |

**Corpo alvo** é o que mantém o seu nome. Marque ou desmarque **Corpos ferramenta**, ou use {{ui:Selecionar na vista}} e clique nas faces deles. **Manter os corpos ferramenta** deixa as ferramentas no lugar também (útil para um molde e o seu macho). Se um corpo ferramenta já foi usado por um Combinar anterior, o painel informa isso em vez de escolher outro corpo.

## Dividir um corpo

{{ui:Dividir}} corta um corpo em dois com um plano e mantém as duas partes como corpos no histórico, para que você possa nomeá-las, ocultá-las e continuar trabalhando em qualquer uma delas. Precisa de Exact Solids. No kernel padrão, a linha Dividir diz "Dividir precisa de Exact Solids", o recurso é deixado de fora e o restante da peça continua sendo construído.

1. Escolha {{ui:Mais}}, depois {{ui:Dividir}}. Primeiro, faça {{key:Shift}}+clique em uma face: o corpo dela é o que será dividido.
2. **Corpo:** um corpo, ou **Todos os corpos que o plano cruza**. {{ui:Selecionar}} aceita um clique no corpo na vista.
3. **Plano de corte:** um plano base, um plano de referência da lista, um esboço com uma linha reta da lista, ou {{ui:Selecionar}} e depois clique em uma face plana ou em um plano na vista. Um plano de referência pode ser deslocado, inclinado ou posicionado a meio caminho entre dois planos ([Planos, eixos e pontos de referência](topic:reference-geometry)).
4. **Manter:** as duas partes, apenas o lado para onde aponta a normal do plano (a seta dele), ou apenas o outro lado.

A parte 1 fica do lado para onde aponta a normal, e a parte 2 do outro lado. Elas são nomeadas "Extrude1, positive side of Split1" e "Extrude1, negative side of Split1". Cada parte mantém o próprio id quando você altera um tamanho acima ou adiciona um recurso, então um arredondamento ou um corte feito em uma parte permanece nela. Os dois volumes somam exatamente o volume do corpo que foi dividido, e um corpo oco mantém a cavidade nos dois lados. Um corpo que o plano não cruza é deixado como está; um plano que não cruza corpo algum é recusado com uma mensagem.

**Um esboço como ferramenta de corte.** Um esboço com uma linha reta corta ao longo dessa linha: o plano que passa por ela, na direção da normal do esboço, com a parte 1 à esquerda da direção da linha quando você olha pela normal do esboço. Várias linhas, arcos, círculos ou curvas em um mesmo esboço ainda não são cortados pelo Exact Solids: a peça inteira é então construída no kernel padrão, a linha Dividir informa isso, e a linha de status indica a etapa.

**Exportar uma das partes divididas.** Com dois ou mais corpos, cada linha da lista de corpos no painel da peça tem um menu {{ui:Exportar…}}: escolha STL, 3MF ou STEP e esse corpo é gravado sozinho, com o nome da peça e da parte. Com Exact Solids ligado, o STEP guarda as superfícies verdadeiras da parte (a linha de status diz "as an exact solid"); se a peça foi construída no kernel padrão, é um sólido facetado e a linha de status diz isso. Os comandos {{ui:Exportar}} da peça inteira gravam todos os corpos, ocultos ou não, a menos que você tenha marcado **Deixar corpos ocultos fora das exportações**.

O que não está em Dividir: várias linhas ou uma curva de um esboço como ferramenta de corte, uma face curva ou outro corpo como ferramenta, peças iguais com conectores, e dividir apenas uma face (e não um sólido). Ocultar uma parte altera apenas a vista. O arquivo de uma peça com Dividir é salvo como versão mais nova (8), para que um PartCraft antigo informe isso em vez de descartar o recurso.

## Mover ou copiar um corpo

1. Escolha {{ui:Mais}}, depois {{ui:Mover corpo}}. O corpo mais recente vem marcado; marque os que quer mover.
2. Escolha o tipo de **Mover**:

| Mover | O que você define |
|---|---|
| Transladar | **ΔX**, **ΔY**, **ΔZ** em milímetros |
| Ponto a ponto | **De** e **Para**: clique perto da extremidade de uma aresta, de um recurso de ponto ou de um ponto em uma face |
| Girar em torno de um eixo | **Eixo** (X, Y, Z, um recurso de eixo, ou **Selecionar**: uma aresta reta, um círculo ou um cilindro) e **Ângulo (°)** |
| Alinhar uma face a uma face ou plano | **Face a mover** (uma face plana do corpo), **Sobre** (uma face plana ou um plano) |

Alinhar gira o corpo para que a face dele fique sobre a outra, face a face, e depois o desliza apenas ao longo da normal dessa face. **Mesmo sentido** o gira ao contrário. **Copiar** mantém o original e adiciona a cópia movida como um novo corpo.

## Escalar um corpo

1. Escolha {{ui:Mais}}, depois {{ui:Escalar corpo}}, e marque os corpos.
2. Digite uma **Escala**, ou desmarque **Uniforme** e digite **Escala X**, **Escala Y** e **Escala Z** (ao longo dos eixos do mundo).
3. **Em torno de** é o ponto que permanece fixo: o centro da caixa dos corpos, ou um ponto que você escolha.

O mesmo fator nos três eixos é exato para qualquer forma: um cilindro continua cilindro, uma esfera continua esfera. Fatores diferentes são exatos para corpos de faces planas e arestas retas (uma caixa, um prisma, uma cunha). Um círculo viraria uma elipse, que o Exact Solids não constrói; por isso um corpo curvo escalado por fatores diferentes não é aproximado: a peça inteira é construída no kernel padrão, a linha Escalar informa isso e a linha de status indica a etapa. Os fatores de escala precisam ser maiores que zero (para espelhar, use {{ui:Espelhar}}).

## Corpo envolvente

{{ui:Corpo envolvente}} (Mais) cria um **novo corpo**, uma caixa ou um cilindro, em torno dos corpos que você marcar, ou em torno de toda a peça se nenhum estiver marcado: estoque para cortar ou embalagem. Ele é construído nos eixos X, Y e Z da própria peça, a partir da caixa exata desses corpos (uma peça redonda não é medida pelas facetas), e é refeito quando a peça muda, então continua envolvendo-a. Os corpos envolvidos permanecem como estão.

- **Forma:** Caixa, ou Cilindro com um **eixo** X, Y ou Z. O raio de um cilindro é metade da diagonal da caixa ao longo do seu eixo, mais a margem.
- **Margem:** um número para todos os lados, ou marque **Margem diferente em cada lado** e digite -X, +X, -Y, +Y, -Z e +Z. Um cilindro obtém seus dois lados axiais desses valores e seu raio do primeiro número.
- Exemplo: uma caixa 100 x 60 x 20 com margem de 5 resulta em uma caixa 110 x 70 x 30 = 231000 mm³; um cilindro em torno de Z sem margem tem o volume de pi (50² + 30²) x 20.

Precisa de Exact Solids (ele cria um segundo corpo); o kernel padrão diz "precisa de Exact Solids" e deixa a etapa de fora. O volume da peça conta todos os corpos, inclusive o corpo envolvente; use {{ui:Ocultar}} ou {{ui:Remover corpo}} para tirá-lo do que você exporta.

## Células a partir de planos

{{ui:Células}} (Mais) corta um corpo, ou todos os corpos, com dois ou mais planos e mantém **cada célula** que os planos delimitam como um corpo próprio. É a Divisão repetida plano após plano em uma só etapa, então as células compartilham suas faces de corte e os seus volumes somam o do corpo.

1. Escolha {{ui:Mais}}, depois {{ui:Células}}. Um clique em uma face antes escolhe o corpo dessa face; sem seleção, pega todos os corpos. Os planos começam como os dois últimos planos de referência.
2. Em **Planos**, adicione mais da lista (planos base e planos de referência), ou {{ui:Selecionar na vista}} e clique em faces planas ou planos (a seleção permanece ativa para mais); {{ui:Remover}} tira um. Até dez planos.

Cada célula recebe o nome "Extrude1, cell 3 of Cells1". O número dela é 1, mais 1 pelo plano 1, mais 2 pelo plano 2, mais 4 pelo plano 3, e assim por diante, para cada plano cuja normal (seta) aponta para longe da célula. Assim, uma célula mantém o número quando outra célula fica vazia ou um plano se move, e uma célula que não existe deixa o número sem uso. Exemplo: uma caixa 100 x 60 x 20 cortada pelos dois planos médios resulta em quatro células de 30000; a célula 1 é a que está do lado da normal dos dois planos. Um plano que não cruza um corpo não acrescenta célula; planos que não cruzam nada são recusados com uma mensagem. Precisa de Exact Solids; no kernel padrão, a etapa é deixada de fora e diz "precisa de Exact Solids".

## Web

{{ui:Web}} (Mais) cria paredes finas a partir das linhas e arcos abertos de um esboço, vários de uma vez: dentro de uma peça oca, nervuras que vão de parede a parede.

1. Desenhe as curvas em um esboço sobre um plano que atravessa a peça (linhas e arcos, cada cadeia aberta; várias cadeias separadas são aceitáveis). As paredes sobem ao longo da normal do esboço, atravessando a peça inteira, como a espessura de uma nervura na outra direção.
2. Selecione o esboço e escolha {{ui:Mais}}, depois {{ui:Web}}. Defina a **Espessura** e de que lado da curva ela fica: **centralizada**, **à esquerda**, **à direita** ou **nos dois lados** (o dobro da espessura). Uma cadeia é lida a partir da sua extremidade inferior esquerda, então esquerda e direita seguem o desenho. Cantos entre linhas são chanfrados em esquadria; um arco precisa encontrar seus vizinhos tangencialmente.
3. **Unir ao corpo** adiciona as paredes ao corpo; com ele desligado, cada parede é um corpo próprio.

Cada cadeia é prolongada além das duas extremidades por uma linha tangente e cortada pelo corpo, como uma nervura: as paredes são os pedaços que o corpo fecha, então uma parede continua até encontrar as faces que a limitam; pedaços que sairiam da peça são descartados. Uma caixa 100 x 60 x 20 com casca de 2 mm e uma linha atravessando-a em x 50, com uma teia centralizada de 4 mm, ganha 4 x 56 x 18 = 4032 mm³. Um círculo, elipse, spline ou cônica no esboço não é construído: a peça inteira é construída no kernel padrão e a linha de status indica a etapa. Uma peça com vários corpos também não é construída. Em um bloco sólido não há espaço livre e a etapa informa isso. Precisa de Exact Solids.

## Remover um corpo

{{ui:Remover corpo}} é uma etapa do histórico que deixa os corpos escolhidos de fora de tudo o que vem depois e das exportações, sem apagar o que os criou. Escolha {{ui:Mais}}, depois {{ui:Remover corpo}} (um clique em uma face antes escolhe o corpo dessa face), e marque os **Corpos a remover**. Os recursos anteriores à etapa ainda constroem o corpo, então você pode vê-lo voltando o histórico ou suprimindo a etapa; excluir ou suprimir a etapa o traz de volta. Remover corpo é salvo como versão de arquivo 8.

## Copiar ao longo de um caminho

Com Exact Solids, o caminho é formado por linhas, arcos e círculos de esboços e por arestas retas ou circulares da peça, unidos ponta a ponta (ou fechados). Um caminho com spline, elipse ou cônica não é construído: a peça inteira é construída no kernel padrão, a linha {{ui:Matriz por caminho}} informa isso e a linha de status indica a etapa. Cópias de corpos são novos corpos; cópias de recursos são unidas ou recortadas como o original. Uma matriz por caminho de recursos de uma peça com vários corpos corta cada corpo e une uma forma adicionada aos corpos que ela toca.

1. Selecione o recurso a copiar no histórico, ou deixe nada selecionado para copiar o corpo mais recente.
2. Escolha {{ui:Mais}}, depois {{ui:Matriz por caminho}}. O esboço não usado mais recente é tomado como caminho.
3. No painel direito, defina:

| Configuração | O que faz |
|---|---|
| **Copiar** | Corpos (cada cópia um novo corpo) ou Recursos (unidos ou recortados como o original) |
| **Caminho** | Marque esboços, ou **Selecionar arestas do modelo**; as partes devem se unir ponta a ponta |
| **Contagem** | Número total, incluindo o original |
| **Espaçamento** | Igual (distribuído até o fim de um caminho aberto, ou por todo o contorno de um fechado) ou uma distância definida |
| **Orientação** | Seguir o caminho (cada cópia gira com ele) ou Fixa (as cópias permanecem paralelas) |
| **Inverter direção** | Percorre o caminho no sentido contrário |

As cópias começam onde o caminho passa mais perto do original e são espaçadas pelo comprimento ao longo da curva.

Matrizes lineares e circulares também copiam corpos, com Exact Solids: marque **Copiar corpos** no painel delas e escolha os corpos; cada cópia é um novo corpo, nomeado a partir da origem e da matriz ("Extrude1, copy 2 of LPattern1"), mesmo onde as cópias se sobrepõem.

## Limites

- Corpos precisam de Exact Solids; o kernel padrão mantém um sólido e informa isso.
- Exact Solids constrói Novo corpo em extrusão, revolução, varredura e loft, e Combinar, Mover corpo, Escalar corpo, Dividir, Células, Web, Corpo envolvente e Remover corpo. Não constrói uma matriz por caminho ao longo de spline, elipse ou cônica, uma Divisão por várias linhas ou curva, uma Escala de um corpo curvo por fatores diferentes, nem um corte ou interseção por uma varredura ou loft quando a peça tem vários corpos; cada um deles faz a peça inteira voltar ao kernel padrão, com aviso na etapa e na linha de status.
- Uma peça com vários corpos ainda não pode ser espelhada como um todo, e uma {{ui:Nervura}} precisa de uma peça com um só corpo; espelhe os recursos.
- Uma extrusão que adiciona uma forma que fica afastada do corpo (ou dos corpos) inicia um corpo próprio; uma que toca um corpo se une a ele, e uma que toca dois os une em um só. Escolha **Novo corpo** para manter uma forma separada mesmo onde ela toca.
- Combinar funciona apenas com sólidos. Corpos de superfície são unidos com {{ui:Costurar}}.

Veja também [Planos, eixos e pontos de referência](topic:reference-geometry) para pontos e planos "entre objetos", e [Recursos de matriz e espelhamento](topic:patterns-mirror).

---
title: Montar uma montagem com juntas
summary: Inicie uma montagem a partir de uma peça, insira cópias e outros arquivos de peças, una-as com juntas rígidas, de revolução, deslizantes, cilíndricas, planas, esféricas e de pino em ranhura sobre faces planas, centralize juntas em eixos, edite uma peça no lugar e salve a montagem.
keywords: padrão de componentes, matriz linear, matriz circular, padronizar componentes, matriz de link, repetir uma peça, montagem, estado da montagem, estados, estado nomeado, instantâneo, estado de exibição, encaixe, encaixes, junta, laço, laço fechado, mecanismo, mecanismo de barras, rígida, revolução, deslizante, cilíndrica, plana, esférica, junta esférica, pino em ranhura, inserir componente, fixa, concêntrica, coincidente, editar peça, no contexto, partcraft-asm
from: 99581878
---

Uma montagem reúne peças. No PartCraft, as **juntas** posicionam as peças: cada junta fica sobre uma face plana de cada uma de duas peças e as coloca face a face. Uma junta de revolução permite que uma peça gire, uma junta deslizante permite que ela deslize, e uma junta rígida a mantém presa.

## Iniciar uma montagem

1. Crie uma peça com um sólido (uma peça vazia não pode entrar em uma montagem: "Crie um sólido primeiro e depois o insira na montagem.").
2. Escolha {{ui:Montagem}} na barra de ferramentas.

A barra de status diz: "Montagem iniciada com Part1 como peça fixa. Insira mais peças ({{ui:Adicionar cópia}}, {{ui:Inserir}} ou {{ui:Editar}} › {{ui:Duplicar}}) e depois una-as com juntas." O painel esquerdo agora lista **Peças** e **{{ui:Juntas}}**, e a barra de ferramentas mostra as ferramentas de montagem. As ferramentas de esboço e de recursos ficam ocultas.

A primeira peça é a **fixa**: ela nunca se move, e todas as outras são posicionadas em relação a ela.

## Inserir peças

- {{ui:Adicionar cópia}} insere outra cópia da peça selecionada (ou da última). As cópias compartilham uma só peça: edite-a e todas as cópias mudam.
- {{ui:Duplicar}} ({{key:Mod+D}}) no grupo Editar faz o mesmo com a peça selecionada. {{key:Mod+C}} e {{key:Mod+V}} copiam uma peça e a colam ao lado das outras, nesta montagem ou em outra; {{key:Mod+Shift+V}} a cola no mesmo lugar. Veja [Copiar, colar e duplicar](topic:copy-paste).
- {{ui:Inserir}} insere uma peça de um arquivo `.partcraft.json` do seu computador. A peça é copiada para a montagem.

As peças novas aparecem a 20 mm à direita de tudo o que já está ali, e permanecem nesse lugar até que uma junta as posicione. Uma peça sem junta também pode ser movida à mão: com valores digitados ou setas que você arrasta (veja [Lista de peças, vistas explodidas e movimento manual de peças](topic:assembly-bom-explode)).

## Unir duas peças

1. Escolha {{ui:Junta}} ou pressione {{key:J}}. O painel direito mostra **Nova junta**.
2. Clique em uma face plana da primeira peça. Ela fica destacada.
3. Clique em uma face plana da segunda peça.

A segunda peça se desloca para que a sua face fique encostada na face da primeira, voltada para ela. A junta aparece em **{{ui:Juntas}}**, por exemplo "Revolute1", e o painel direito mostra as suas configurações.

- Se as duas faces foram criadas por revoluções, a junta começa como **de revolução**; caso contrário, **rígida**. Altere depois, se quiser.
- Faces curvas não podem ser selecionadas: "Esta face é curva. Selecione uma face plana (para girar em torno de um furo ou do eixo de uma revolução, escolha-o na junta depois)."
- {{key:Esc}} cancela uma junta que você começou (ou clique em uma peça na lista à esquerda).

### Configurações da junta

| Configuração | O que faz |
|---|---|
| **Tipo** | Uma das juntas da tabela abaixo |
| **Ângulo (°)** | Gira a segunda peça em torno do eixo da junta (perpendicular às faces) |
| **Deslocamento (mm)** | Move a segunda peça ao longo do eixo, afastando-a da face (valores negativos a empurram para dentro) |
| **Ao longo de X**, **Ao longo de Y**, **Inclinar em torno de X**, **Inclinar em torno de Y**, **Ao longo da ranhura**, **Direção da ranhura** | Os demais valores, mostrados para as juntas que os usam |
| **Centralizar em** (para cada lado) | Onde o eixo da junta cruza a face: "A própria origem da face", o eixo de uma revolução ("Eixo de Revolve1") ou o eixo de um furo ("Hole1, furo 2") |

Cada valor que uma junta permite mover tem um controle deslizante de arrasto abaixo da sua caixa; os demais são definidos uma só vez.

| Junta | O que se move | Definido uma vez |
|---|---|---|
| **Rígida** | nada | Ângulo, Deslocamento |
| **Revolução** | Ângulo (uma dobradiça) | Deslocamento |
| **Deslizante** | Deslocamento (uma gaveta) | Ângulo |
| **Cilíndrica** | Ângulo e Deslocamento (um eixo em um mancal liso) | |
| **Plana** | Ao longo de X, ao longo de Y sobre a face, e Ângulo (uma peça deslizando sobre uma mesa) | |
| **Esférica** | Ângulo (giro) e Inclinação em torno de X e Y, em torno do centro da junta (uma junta esférica) | |
| **Pino em ranhura** | Ao longo da ranhura e Ângulo (um pino em uma ranhura reta) | Direção da ranhura: o ângulo da ranhura em relação ao X da face |

Os eixos X e Y de uma face são os da face da primeira peça; o centro da junta é definido por **Centralizar em**.

"A própria origem da face" é a origem da peça projetada sobre a face, o que muitas vezes não é o lugar onde você quer alinhar as peças. Para peças redondas e pinos, defina **Centralizar em** como o eixo da revolução ou do furo nos dois lados: os eixos então ficam alinhados, como um encaixe concêntrico.

### Exemplo: duas flanges parafusadas face a face

1. Abra a peça da flange (uma revolução com uma matriz circular de furos) e escolha {{ui:Montagem}}.
2. Escolha {{ui:Adicionar cópia}}.
3. Pressione {{key:J}}, clique na face plana do disco da primeira flange (a face de onde partem os furos dos parafusos) e depois na mesma face da segunda flange. As faces foram criadas pela revolução, então a junta é de revolução.
4. Defina **Centralizar em** como "Eixo de Revolve1" nos dois lados. As flanges agora compartilham um eixo.
5. Digite `22,5` em **Ângulo (°)** para alinhar os furos dos parafusos, ou arraste o controle deslizante.

## Fixadores e peças que se encaixam

{{ui:Fixar}} posiciona o parafuso, as arruelas e a porca de um furo, e uma peça pode guardar como se encaixa para que se prenda ali quando você a solta: veja [Fixar um furo e peças que se encaixam no lugar](topic:fasten-and-snap).

## Submontagens: uma montagem dentro de uma montagem

Em uma montagem, escolha {{ui:Submontagem}} (ou {{ui:Inserir}}) e selecione um arquivo `.partcraft-asm.json`. O PartCraft informa o que o arquivo contém e pergunta como trazê-lo:

- {{ui:Inserir uma cópia}}: as peças e as juntas passam a fazer parte desta montagem.
- {{ui:Inserir vinculada}}: também é uma cópia, então esta montagem continua abrindo sozinha, mas guarda a referência do arquivo. Depois de alterar esse arquivo, selecione a submontagem, escolha {{ui:Atualizar a partir do arquivo}} e selecione o arquivo novamente. **Nada se atualiza sozinho:** uma página da web não pode observar um arquivo do seu disco.

A lista mostra uma submontagem como uma linha, com as suas peças abaixo dela, e as submontagens dentro dela (até 12 níveis) abaixo dessas. Peças iguais em vários lugares são uma única peça na lista de peças.

- **Posicionamento.** Uma junta a qualquer uma de suas peças posiciona o conjunto inteiro. Enquanto nada a unir, selecione-a e use **Mover manualmente**: todas as suas peças se movem juntas. Uma peça que nenhuma junta prendia no próprio arquivo fica ao lado das outras.
- **As juntas próprias** continuam se movendo, cada ocorrência por si: uma caixa de engrenagens gira dentro de uma máquina. Os valores delas podem ser alterados aqui; para mudar o tipo ou as faces de uma junta, ou removê-la, dissolva a submontagem ou edite o arquivo dela.
- **Atualizar uma submontagem vinculada** restaura o conteúdo do arquivo: os valores das juntas e as edições de peças feitas aqui são substituídos (o PartCraft pergunta antes quando uma peça foi editada aqui; um desfazer as traz de volta). As juntas que você fez com as suas peças permanecem. Se o arquivo não tiver mais uma peça, as juntas para ela são removidas e informadas. Todas as ocorrências da mesma versão desse arquivo são atualizadas juntas. Uma submontagem dentro de outra muda junto com a que a envolve.
- O painel também tem {{ui:Inserir uma cópia}} (outra ocorrência), {{ui:Salvar como arquivo próprio}}, {{ui:Desvincular}}, {{ui:Dissolver}} (as peças e as juntas continuam como comuns) e {{ui:Remover}}.

Uma montagem com submontagens ou acoplamentos é salva na versão 7 do arquivo, que versões anteriores do PartCraft recusam abrir, em vez de perder esses dados. Arquivos sem nenhum dos dois são salvos como antes.

## Acoplamentos: engrenagens, cremalheira e pinhão, parafusos e cames

Um **acoplamento** faz o valor de uma junta comandar o de outra. Selecione uma junta que se move e escolha {{ui:Acoplar a outra junta…}}, ou escolha {{ui:Acoplar}} na barra de ferramentas.

| Tipo | O que faz | Você digita |
|---|---|---|
| **Engrenagem** | Uma volta comanda uma volta: a peça comandada gira na razão dentes da comandante ÷ dentes da comandada, no sentido oposto | as duas quantidades de dentes |
| **Cremalheira e pinhão** | Uma volta comanda um deslize: uma volta move π × o diâmetro primitivo. Qualquer um dos lados pode ser o que você move | o diâmetro primitivo do pinhão |
| **Parafuso** | Uma volta comanda um deslize: uma volta move o avanço. Os dois podem estar em uma só junta cilíndrica | o avanço |
| **Came** | O ângulo do came comanda um seguidor (um deslize ou uma volta) por uma tabela, repetindo a cada volta | linhas de "valor do ângulo", retas ou suavizadas entre elas |

- Definir ou arrastar qualquer um dos valores de uma engrenagem, cremalheira ou parafuso move o outro. O seguidor de um came não pode girar o came, por isso a sua caixa fica desligada.
- Ao adicionar uma engrenagem, cremalheira ou parafuso, as duas juntas permanecem onde estão (**Valor comandado quando o comandante é 0** mostra o deslocamento). Cada junta gira em torno da direção da sua própria face, então marque **Inverter o sentido** se a peça comandada girar no sentido errado.
- Acoplamentos se encadeiam (uma engrenagem comandando um parafuso). Um valor só pode ser comandado por um acoplamento, e acoplamentos não podem comandar uns aos outros em círculo.
- Se um valor comandado ultrapassar os limites da sua junta, a junta fica presa no limite e o painel informa isso.
- {{ui:Verificar o movimento quanto a colisões}} e {{ui:Movimento}} comandam o **comandante**; os valores acoplados seguem.

Um acoplamento é uma aritmética sobre os valores das juntas. O PartCraft não verifica se as formas das suas peças correspondem aos números, e não calcula contato de dentes, folga nem forças.

## Laços fechados: mecanismos

Peças unidas em anel (um mecanismo de quatro barras, uma manivela e corrediça, um quadro contraventado dos dois lados) formam um **laço**. O PartCraft resolve cada laço para que ele feche: as juntas nele assumem os valores que fecham o anel, movendo-se o mínimo possível a partir de onde estavam.

- **Defina ou arraste** um valor de uma junta em um laço e o restante do laço segue. Em um mecanismo de quatro barras, arraste o **Ângulo** da manivela e a biela e o balancim se movem junto. O valor que você definiu é mantido; os demais são calculados a partir dele.
- Na lista, uma junta em um laço que ainda pode se mover fica **azul**: outro valor ainda pode ser definido. Um laço que não pode se mover (um quadro contraventado) permanece preto. Um laço que não pode fechar fica **vermelho**.
- A caixa **Peça** mostra **Laços**: quantos estão fechados e quantos valores ainda podem se mover, por exemplo "1 fechado; 1 valor ainda pode se mover".
- {{ui:Verificar o movimento quanto a colisões}} varre uma junta em um laço com o laço seguindo, passo a passo (veja [Verificar uma montagem quanto a colisões e movimento](topic:check-assembly)).

Um mecanismo plano feito de barras planas empilhadas precisa coincidir em profundidade: duas peças unidas face a face dos dois lados de um anel precisam da mesma altura de pilha nos dois sentidos. Use o **Deslocamento** de uma junta para elevar uma peça onde a pilha não fecha, senão o laço não pode fechar.

## Trabalhar com as peças

Clique em uma peça na vista ou na lista para selecioná-la. O painel direito mostra o nome da peça, quantas cópias existem, o seu volume, as suas juntas, e se ela é fixa, definida pelas suas juntas, ou "Não unida: permanece onde foi colocada". Botões:

- {{ui:Editar esta peça}} (ou {{ui:Editar peça}} na barra de ferramentas, ou clique duas vezes na peça na lista): abre a peça para edição;
- {{ui:Inserir uma cópia}};
- {{ui:Tornar esta a peça fixa}};
- {{ui:Remover}}: também remove as suas juntas, depois de perguntar.

Uma montagem mantém pelo menos uma peça: "Uma montagem mantém pelo menos uma peça. Feche-a em vez disso."

### Editar uma peça no lugar

1. Selecione uma peça e escolha {{ui:Editar peça}}. A peça abre com o seu histórico; o título diz "Bracket (in Bracket assembly)".
2. Altere-a como qualquer peça.
3. Escolha {{ui:Voltar}} na barra de ferramentas. A montagem é atualizada: todas as cópias dessa peça mudam, e as juntas em faces criadas por arestas de esboço acompanham a mudança.

Trazer a alteração de volta é uma etapa na lista de desfazer da montagem.

## Estados: salve como a montagem está e volte a ela

Um **estado** é um instantâneo nomeado da montagem: onde está cada peça, o valor de cada junta (o ângulo de uma dobradiça, o deslocamento de um deslizante) e quais peças estão exibidas. Use estados para "fechada" e "aberta", "transporte" e "trabalho", ou "com a tampa oculta".

1. Deixe a montagem do jeito que você quer: mova as peças livres, gire ou deslize as juntas, oculte peças com o olho.
2. Clique em um espaço vazio para não deixar nada selecionado. No painel direito, em **Estados**, digite um nome e escolha {{ui:Salvar como novo estado}}. Ele aparece em **Estados** na lista à esquerda.
3. Para voltar a ele, clique na sua linha na lista. Um clique devolve tudo ao lugar, em uma única etapa de desfazer ({{key:Mod+Z}} retorna ao que você tinha). A linha que corresponde à montagem agora diz "agora".
4. Escolha um estado e depois use o painel direito: {{ui:Atualizar para agora}} salva a montagem como está sobre esse estado, {{ui:Renomear estado}} dá a ele o nome que está na caixa, {{ui:Excluir estado}} o remove (pode ser desfeito). Dois estados não podem ter o mesmo nome.

Os estados são salvos no arquivo da montagem junto com as peças. Um arquivo com estados indica a versão 10 do arquivo, então o PartCraft 0.12.1 e versões anteriores o recusam com uma mensagem informando que é mais novo, em vez de abrir a montagem sem os seus estados.

### Estados e juntas: as juntas sempre prevalecem

Um estado nunca se sobrepõe a uma junta. Um estado salva o valor de cada junta (o seu ângulo ou deslocamento) e grava esses valores de volta; depois, a montagem é posicionada da maneira usual, pelas suas juntas. Assim:

- Uma peça que as juntas prendem à peça fixa fica onde as juntas a colocam. A posição salva dela não é usada; são os valores das juntas que a trazem de volta.
- Uma peça que nenhuma junta prende ("Não unida") volta à posição salva pelo estado.
- Uma junta adicionada depois que o estado foi salvo continua prendendo as suas peças quando você muda para esse estado, e o estado não altera os valores dessa junta. Uma peça adicionada depois do estado permanece onde está e exibida.
- Uma junta com limites, um laço fechado ou um acoplamento é resolvida como sempre. Se os valores salvos não puderem ser todos atendidos, o problema aparece em **Juntas**, exatamente como apareceria se você tivesse digitado esses valores.
- Os estados alteram apenas o posicionamento e a visibilidade da própria montagem. Eles não são vistas explodidas: uma vista explodida só move o que está desenhado e funciona em qualquer estado.

## Padrões de componentes: repetir uma peça ao longo de uma linha ou em torno de um eixo

Um **padrão de componente** repete uma peça (a **origem**) como várias cópias em uma só etapa: parafusos ao longo de um trilho, parafusos de furos em volta de uma flange, pernas em volta de uma mesa. As cópias de um padrão são peças reais da montagem, então aparecem na lista de peças e na lista de materiais com a quantidade correta, e as exportações e as ocultações as tratam como peças.

1. Selecione a peça na lista e, no painel direito, em **Padrão**, escolha {{ui:Matriz linear}} ou {{ui:Matriz circular}}. A lista mostra uma linha para o padrão (com a sua contagem, por exemplo "× 4") e a origem e as suas cópias abaixo dela. O painel direito agora mostra o padrão.
2. **Linear:** a quantidade (a origem conta como uma), o espaçamento em mm de uma cópia para a próxima e a direção como três números (ela é convertida em comprimento unitário, então 0, 2, 0 é o mesmo que 0, 1, 0).
3. **Circular:** a quantidade, o ângulo, a direção do eixo e um ponto no eixo, tudo nos eixos da montagem. 360 graus distribui as peças em toda a volta, em passos iguais. Menos de 360 as espalha a partir da origem por esse ângulo; assim, com 4 peças e 90 graus, a última fica a 90 graus da origem. Cada cópia é girada além de movida. Um eixo que passa pela origem da peça de origem é recusado (as cópias ficariam sobre a origem).
4. Altere qualquer número e as cópias se movem; reduza a quantidade e as últimas cópias são retiradas; aumente-a e novas são adicionadas no fim. Cada alteração é uma etapa de desfazer.

O que segue o quê:

- **A origem e a peça.** As cópias são instâncias da peça da origem. Edite a peça ({{ui:Editar peça}}) e todas as cópias mudam, como em qualquer cópia.
- **A posição da origem.** As cópias são posicionadas a partir de onde a origem está: pelas suas juntas, ou à mão se nada a une. Mova a origem (ou gire a sua dobradiça) e todas as cópias seguem, mantendo as direções e o espaçamento do padrão.
- **Encaixes.** Uma cópia não pode ser encaixada, movida à mão nem removida sozinha: o padrão a posiciona. Para encaixar uma cópia, escolha {{ui:Quebrar a matriz}}, que transforma as cópias em peças comuns onde estão. {{ui:Excluir a matriz}} remove as cópias e mantém a origem. Remover a origem remove as suas cópias.
- **Quando uma cópia tem peças próprias.** Peças que você encaixa em uma cópia não são suportadas: desfaça o padrão antes.
- **Estados.** Um estado salvo mantém a posição e a visibilidade de todas as peças, inclusive as cópias, e mudar para ele move a origem, então as cópias seguem. Um estado não salva a quantidade nem o espaçamento do padrão: se você mudá-los depois de salvar, as cópias novas ou removidas não fazem parte do estado (uma cópia nova permanece onde o padrão a coloca, exibida se a origem estiver exibida). Como o padrão posiciona a cópia, a posição salva de uma cópia em um estado nunca é usada: a mesma regra que vale para uma peça presa por juntas.
- **Lista de peças e lista de materiais.** A quantidade da peça conta a origem e cada cópia (e a peça fixa e outras cópias da mesma peça). Abaixo da tabela, o painel diz quantas delas são cópias de padrão. O CSV da lista de materiais e a lista de peças do desenho mostram a mesma quantidade.
- **Limites.** Um padrão por origem; a origem é uma peça única (não um membro de uma submontagem e não uma cópia); de 2 a 500 peças em um padrão; 200 padrões em uma montagem. Não há ignorar cópias individuais, nem padrão de padrão, nem padrão ao longo de uma curva.

Um arquivo com um padrão indica a versão 10 do arquivo, assim como um com estados, então o PartCraft 0.12.1 e versões anteriores o recusam pela versão, em vez de abrir a montagem sem o sentido do padrão.

## Desfazer, salvar e fechar

- A montagem tem sua própria lista de desfazer: {{key:Mod+Z}} e {{key:Mod+Y}} funcionam com juntas, inserções e configurações.
- {{ui:Salvar}} ou {{key:Mod+S}} baixa `<nome da montagem>.partcraft-asm.json`, com todas as peças dentro dele. Abra-o depois com {{ui:Abrir}}.
- {{ui:Fechar}} fecha a montagem e volta à peça de onde você começou. Se a montagem não estiver salva, ele pergunta: {{ui:Cancelar}}, {{ui:Descartar a montagem}} ou {{ui:Salvar primeiro}}.
- Para renomear a montagem, clique em um espaço vazio para não deixar nada selecionado e altere o **Nome** no painel direito.

## Montagens grandes

Uma montagem pode conter milhares de cópias de algumas peças. As cópias de uma mesma peça são desenhadas juntas, uma junta que você gira posiciona apenas as peças atrás dela, e a lista de peças mostra as primeiras linhas com um botão "Mostrar mais" abaixo delas (a peça selecionada sempre aparece na lista).

- Enquanto você gira ou aproxima a vista, as peças continuam desenhadas com as suas formas reais. O PartCraft cronometra os quadros: somente se o seu computador desenhar menos de cerca de 20 por segundo é que ele deixa de lado as linhas de borda enquanto a vista se move, desenhando então em resolução menor. Ele recorre a uma caixa por peça apenas se os quadros ainda levarem mais de um quinto de segundo. Um instante depois de parar, tudo volta a ser desenhado por completo.
- {{ui:Vistas}} › {{ui:Exibição leve}} mantém as caixas o tempo todo. Selecionar peças e juntas continua usando as peças reais.
- A velocidade de rotação também depende da sua placa de vídeo. Os números medidos pelo PartCraft estão nas notas de versão, junto com a máquina de onde vieram.

## Problemas de junta

- Uma peça que nenhuma junta alcança é listada como **livre**, e o painel diz "Bracket2 não está unida à peça fixa, então permanece onde foi colocada."
- Um laço que não pode fechar (os comprimentos não alcançam, um limite trava uma junta, as faces não concordam em profundidade): "Revolute3 fecha um laço que não pode fechar: está desalinhado em 2,000 mm. Verifique as faces, os deslocamentos e os limites das juntas do laço." As suas juntas ficam vermelhas.
- Se uma face ou eixo usado por uma junta sumir depois de editar uma peça: "A face usada por esta junta não existe mais em Bracket." Remova a junta e crie-a novamente.

Próximo: [Verificar uma montagem quanto a colisões e movimento](topic:check-assembly).

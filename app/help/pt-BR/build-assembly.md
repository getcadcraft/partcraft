---
title: Montar uma montagem com juntas
summary: Inicie uma montagem a partir de uma peça, insira cópias e outros arquivos de peças, una-as com juntas rígidas, de revolução, deslizante, cilíndrica, plana, esférica e pino em ranhura em faces planas, centralize juntas em eixos, edite uma peça no lugar e salve a montagem.
keywords: montagem, acoplamento, acoplamentos, junta, laço, laço fechado, articulação, quadrilátero articulado, mecanismo, rígida, revolução, deslizante, cilíndrica, plana, esférica, junta esférica, pino em ranhura, pino na ranhura, inserir componente, fixa, fixo, concêntrica, coincidente, editar peça, no contexto, partcraft-asm
from: e0d67cb0
---

Uma montagem reúne peças. No PartCraft, as **juntas** posicionam as peças: cada junta fica em uma face plana de cada uma de duas peças e as coloca face a face. Uma junta de revolução permite que uma peça gire, uma deslizante a deixa deslizar, uma rígida a mantém parada.

## Iniciar uma montagem

1. Construa uma peça com um sólido (uma peça vazia não pode entrar em uma montagem: "Construa um sólido primeiro, depois coloque-o em uma montagem.").
2. Escolha {{ui:Montagem}} na barra de ferramentas.

A barra de status diz "Montagem iniciada com Peça1 como peça fixa. Insira mais peças ({{ui:Adicionar cópia}}, {{ui:Inserir}} ou Editar › Duplicar), depois una-as com juntas." O painel esquerdo agora lista **Peças** e **Juntas**, e a barra de ferramentas mostra as ferramentas de montagem. As ferramentas de esboço e de recursos ficam ocultas.

A primeira peça é **fixa**: ela nunca se move, e todo o resto é posicionado em relação a ela.

## Inserir peças

- {{ui:Adicionar cópia}} insere mais uma cópia da peça selecionada (ou da última). As cópias compartilham uma única peça: edite-a e todas as cópias mudam.
- {{ui:Duplicar}} ({{key:Mod+D}}) no grupo Editar faz o mesmo para a peça selecionada. {{key:Mod+C}} e {{key:Mod+V}} copiam uma peça e a colam ao lado das outras, nesta montagem ou em outra; {{key:Mod+Shift+V}} a cola no mesmo lugar. Veja [Copiar, colar e duplicar](topic:copy-paste).
- {{ui:Inserir}} insere uma peça a partir de um arquivo `.partcraft.json` no seu computador. A peça é copiada para dentro da montagem.

Novas peças aparecem 20 mm à direita de tudo o que já está ali e permanecem lá até que uma junta as posicione. Uma peça sem junta também pode ser movida à mão: valores digitados ou setas que você arrasta (veja [Lista de peças, vistas explodidas e peças em movimento](topic:assembly-bom-explode)).

## Unir duas peças

1. Escolha {{ui:Junta}} ou pressione {{key:J}}. O painel da direita diz **Nova junta**.
2. Clique em uma face plana da primeira peça. Ela fica destacada.
3. Clique em uma face plana da segunda peça.

A segunda peça salta para que sua face fique encostada na face da primeira, voltada para ela. A junta aparece em **Juntas**, por exemplo "Revolução1", e o painel da direita mostra suas configurações.

- Se ambas as faces foram criadas por revoluções, a junta começa como **de revolução**; caso contrário, **rígida**. Altere depois, se quiser.
- Faces curvas não podem ser escolhidas: "Essa face é curva. Escolha uma face plana (para girar em torno de um furo ou do eixo de uma revolução, escolha-o depois na junta)."
- {{key:Esc}} cancela uma junta que você começou (ou clique em uma peça na lista à esquerda).

### Configurações da junta

| Configuração | O que faz |
|---|---|
| **Tipo** | Uma das juntas da tabela abaixo |
| **Ângulo (°)** | Gira a segunda peça em torno do eixo da junta (perpendicular às faces) |
| **Deslocamento (mm)** | Move a segunda peça ao longo do eixo, afastando-a da face (valores negativos a empurram para dentro) |
| **Ao longo de X**, **Ao longo de Y**, **Inclinar em torno de X**, **Inclinar em torno de Y**, **Ao longo da ranhura**, **Direção da ranhura** | Os outros valores, mostrados para as juntas que os usam |
| **Centralizar em** (para cada lado) | Onde o eixo da junta cruza a face: "A própria origem da face", o eixo de uma revolução ("Eixo de Revolução1") ou o eixo de um furo ("Furo1, furo 2") |

Todo valor que uma junta permite mover tem um controle deslizante de arrasto sob a sua caixa; os demais são definidos uma única vez.

| Junta | O que se move | Definido uma vez |
|---|---|---|
| **Rígida** | nada | Ângulo, Deslocamento |
| **De revolução** | Ângulo (uma dobradiça) | Deslocamento |
| **Deslizante** | Deslocamento (uma gaveta) | Ângulo |
| **Cilíndrica** | Ângulo e Deslocamento (um eixo em um mancal liso) | |
| **Plana** | Ao longo de X, Ao longo de Y através da face, e Ângulo (uma peça deslizando sobre uma mesa) | |
| **Esférica** | Ângulo (rotação) e Inclinar em torno de X e Y, em torno do centro da junta (uma junta esférica) | |
| **Pino em ranhura** | Ao longo da ranhura e Ângulo (um pino em uma ranhura reta) | Direção da ranhura: o ângulo da ranhura a partir do X da face |

Os eixos X e Y de uma face são os da face da primeira peça; o centro da junta é definido por **Centralizar em**.

"A própria origem da face" é a origem da peça projetada sobre a face, que muitas vezes não é onde você quer alinhar as peças. Para peças redondas e pinos, defina **Centralizar em** para o eixo da revolução ou do furo nos dois lados: os eixos então se alinham, como em um acoplamento concêntrico.

### Exemplo: duas flanges parafusadas face a face

1. Abra a peça da flange (uma revolução com uma matriz circular de furos) e escolha {{ui:Montagem}}.
2. Escolha {{ui:Adicionar cópia}}.
3. Pressione {{key:J}}, clique na face plana do disco da primeira flange (a face de onde partem os furos do parafuso), depois na mesma face da segunda flange. As faces foram criadas pela revolução, então a junta é de revolução.
4. Defina **Centralizar em** como "Eixo de Revolução1" para os dois lados. As flanges agora compartilham um eixo.
5. Digite `22.5` em **Ângulo (°)** para alinhar os furos dos parafusos, ou arraste o controle deslizante.

## Fixadores e peças que encaixam

{{ui:Fixar}} posiciona o parafuso, as arruelas e a porca para um furo, e uma peça pode lembrar como se acopla para que se encaixe ali quando você a solta: veja [Fixar um furo e peças que encaixam no lugar](topic:fasten-and-snap).

## Subconjuntos: uma montagem dentro de uma montagem

Em uma montagem, escolha {{ui:Subconjunto}} (ou {{ui:Inserir}}) e selecione um arquivo `.partcraft-asm.json`. O PartCraft informa o que o arquivo contém e pergunta como trazê-lo:

- {{ui:Inserir uma cópia}}: as peças e as juntas passam a fazer parte desta montagem.
- {{ui:Inserir vinculada}}: também uma cópia, então esta montagem ainda abre sozinha, mas lembra do arquivo. Depois de alterar esse arquivo, selecione o subconjunto, escolha {{ui:Atualizar a partir do arquivo}} e selecione o arquivo novamente. **Nada se atualiza sozinho:** uma página da web não pode observar um arquivo no seu disco.

A lista mostra um subconjunto como uma linha, com suas peças abaixo, e os subconjuntos dentro dele (até 12 níveis) abaixo destes. Peças iguais em vários lugares são uma única peça na lista de peças.

- **Posicionamento.** Uma junta com qualquer uma das suas peças posiciona o conjunto inteiro. Enquanto nada o une, selecione-o e use **Mover à mão**: todas as suas peças se movem juntas. Uma peça que nenhuma junta prendeu no próprio arquivo fica ao lado das demais.
- **Suas próprias juntas** ainda se movem, cada ocorrência por si: uma caixa de engrenagens gira dentro de uma máquina. Os valores delas podem ser alterados aqui; para alterar o tipo ou as faces de uma junta, ou removê-la, dissolva o subconjunto ou edite o arquivo dele.
- **Atualizar um vinculado** restaura o conteúdo do arquivo: valores de juntas e edições de peças feitas aqui são substituídos (o PartCraft pergunta antes quando uma peça foi editada aqui; um {{ui:Desfazer}} as traz de volta). As juntas que você fez com suas peças permanecem. Se o arquivo não tiver mais uma peça, as juntas com ela são removidas e informadas. Toda ocorrência da mesma versão desse arquivo é atualizada junto. Um subconjunto dentro de outro muda com o que o envolve.
- O painel também tem {{ui:Inserir uma cópia}} (outra ocorrência), {{ui:Salvar como arquivo próprio}}, {{ui:Desvincular}}, {{ui:Dissolver}} (as peças e as juntas permanecem como comuns) e {{ui:Remover}}.

Uma montagem com subconjuntos ou acoplamentos é salva como versão 7, que versões anteriores do PartCraft recusam abrir em vez de perder os dados. Arquivos sem nenhum dos dois são salvos como antes.

## Acoplamentos: engrenagens, cremalheira e pinhão, parafusos e cames

Um **acoplamento** faz um valor de junta comandar outro. Selecione uma junta que se move e escolha {{ui:Acoplar a outra junta…}}, ou escolha {{ui:Acoplar}} na barra de ferramentas.

| Tipo | O que faz | Você digita |
|---|---|---|
| **Engrenagem** | Uma rotação comanda uma rotação: a movida gira dentes do motor ÷ dentes da movida, na mesma distância e no sentido oposto | as duas contagens de dentes |
| **Cremalheira e pinhão** | Uma rotação comanda um deslizamento: uma volta move π × o diâmetro primitivo. Qualquer lado pode ser o que você move | o diâmetro primitivo do pinhão |
| **Parafuso** | Uma rotação comanda um deslizamento: uma volta move o avanço. Ambos podem estar em uma única junta cilíndrica | o avanço |
| **Came** | O ângulo do came comanda um seguidor (um deslizamento ou uma rotação) por uma tabela, repetindo a cada volta | linhas de "valor de ângulo", retas ou suavizadas entre elas |

- Definir ou arrastar qualquer um dos valores de uma engrenagem, cremalheira ou parafuso move o outro. O seguidor de um came não pode girar o came, então a caixa dele fica desativada.
- Adicionar uma engrenagem, cremalheira ou parafuso mantém as duas juntas onde estão (**Valor movido quando o motor está em 0** mostra o deslocamento). Cada junta gira em torno da direção da face dela, então marque **Inverter o sentido** se a peça movida for no sentido errado.
- Acoplamentos se encadeiam (uma engrenagem comandando um parafuso). Um valor pode ser comandado por um único acoplamento, e acoplamentos não podem comandar uns aos outros em círculo.
- Se um valor comandado ultrapassar os limites da sua junta, a junta fica presa no limite e o painel informa.
- {{ui:Verificar o movimento quanto a colisões}} e {{ui:Movimento}} comandam o **motor**; os valores acoplados acompanham.

Um acoplamento é uma aritmética sobre valores de juntas. O PartCraft não verifica se as formas das suas peças correspondem aos números, e não calcula contato entre dentes, folga nem forças.

## Laços fechados: articulações

Peças unidas em anel (um quadrilátero articulado, uma manivela com corrediça, um quadro escorado nos dois lados) formam um **laço**. O PartCraft resolve cada laço para que ele feche: as juntas nele assumem os valores que fecham o anel, movendo-se o mínimo possível a partir de onde estavam.

- **Defina ou arraste** um valor de uma junta em um laço e o restante do laço acompanha. Para um quadrilátero articulado, arraste o **Ângulo** da manivela e a biela e o balancim se movem com ele. O valor que você definiu é mantido; os outros são calculados a partir dele.
- Na lista, uma junta em um laço que ainda pode se mover fica **azul**: outro valor ainda pode ser definido. Um laço que não pode se mover (um quadro escorado) permanece preto. Um laço que não pode fechar fica **vermelho**.
- A caixa **Peça** mostra **Laços**: quantos estão fechados e quantos valores ainda podem se mover, por exemplo "1 fechado; 1 valor ainda pode se mover".
- {{ui:Verificar o movimento quanto a colisões}} percorre uma junta em um laço com o laço acompanhando, passo a passo (veja [Verificar uma montagem quanto a colisões e movimento](topic:check-assembly)).

Um articulado plano feito de barras planas precisa concordar em profundidade: duas peças unidas face a face dos dois lados de um anel precisam da mesma altura de empilhamento nos dois sentidos. Use o **Deslocamento** de uma junta para elevar uma peça onde o empilhamento não fecha, senão o laço não fecha.

## Trabalhar com as peças

Clique em uma peça na vista ou na lista para selecioná-la. O painel da direita mostra o nome da peça, quantas cópias há, seu volume, suas juntas e se ela é fixa, definida pelas juntas, ou "Não unida: fica onde foi colocada". Botões:

- {{ui:Editar esta peça}} (ou {{ui:Editar peça}} na barra de ferramentas, ou clique duplo na peça na lista): abre a peça para edição;
- {{ui:Inserir uma cópia}};
- {{ui:Tornar esta a peça fixa}};
- {{ui:Remover}}: também remove suas juntas, depois de perguntar.

Uma montagem mantém pelo menos uma peça: "Uma montagem mantém pelo menos uma peça. Feche-a no lugar disso."

### Editar uma peça no lugar

1. Selecione uma peça e escolha {{ui:Editar peça}}. A peça abre com seu histórico; o título diz "Suporte (na montagem Suporte)".
2. Altere-a como qualquer peça.
3. Escolha {{ui:Voltar}} na barra de ferramentas. A montagem é atualizada: toda cópia dessa peça muda, e as juntas em faces criadas por arestas de esboço acompanham.

Trazer a alteração de volta é uma etapa na lista de desfazer da montagem.

## Desfazer, salvar e fechar

- A montagem tem sua própria lista de desfazer: {{key:Mod+Z}} e {{key:Mod+Y}} funcionam em juntas, inserções e configurações.
- {{ui:Salvar}} ou {{key:Mod+S}} baixa `<nome da montagem>.partcraft-asm.json`, com cada peça dentro dele. Abra-o depois com {{ui:Abrir}}.
- {{ui:Fechar}} fecha a montagem e volta para a peça com que você começou. Se a montagem não estiver salva, ele pergunta: {{ui:Cancelar}}, {{ui:Descartar a montagem}} ou {{ui:Salvar primeiro}}.
- Para renomear a montagem, clique em um espaço vazio para que nada esteja selecionado e altere o **Nome** no painel da direita.

## Montagens grandes

Uma montagem pode conter milhares de cópias de algumas peças. Cópias de uma mesma peça são desenhadas juntas, uma junta que você gira posiciona somente as peças atrás dela, e a lista de peças mostra suas primeiras linhas com um botão "Mostrar mais" abaixo (a peça selecionada está sempre listada).

- Enquanto você gira ou aproxima a vista, as peças continuam desenhadas com suas formas reais. O PartCraft mede o tempo dos quadros: só se o seu computador desenhar menos de cerca de 20 por segundo ele deixa de lado as linhas de borda enquanto a vista se move, e então desenha em menor resolução. Ele só recorre a uma caixa por peça se os quadros ainda levarem mais de um quinto de segundo. Um momento depois de parar, tudo é desenhado por completo novamente.
- {{ui:Vistas}} › {{ui:Exibição leve}} mantém as caixas o tempo todo. Escolher uma peça e as juntas ainda usa as peças reais.
- A velocidade de rotação também depende da sua placa gráfica. Os números medidos pelo PartCraft estão nas notas de versão, com a máquina de onde vieram.

## Problemas de juntas

- Uma peça que nenhuma junta alcança é listada como **livre** e o painel diz "Suporte2 não está unido à peça fixa, então fica onde foi colocada."
- Um laço que não pode fechar (os comprimentos não chegam, um limite trava uma junta, as faces não concordam em profundidade): "Revolução3 fecha um laço que não pode fechar: está fora por 2,000 mm. Verifique as faces, os deslocamentos e os limites das juntas do laço." Suas juntas ficam vermelhas.
- Se uma face ou um eixo usado por uma junta sumir após editar uma peça: "A face usada por esta junta não existe mais em Suporte." Remova a junta e refaça-a.

Próximo: [Verificar uma montagem quanto a colisões e movimento](topic:check-assembly).

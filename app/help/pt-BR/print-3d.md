---
title: Preparar uma peça para impressão 3D
summary: Confira se uma peça ou montagem está fechada, cabe na mesa da sua impressora e se apoia em uma base, depois baixe-a como STL ou 3MF para o seu fatiador.
keywords: teste de encaixe, encaixou, impressão de teste, tolerância, teste de folga, impressão 3d, impressora, imprimir, fatiador, stl, 3mf, estanque, fechado, variedade, mesa, tamanho da mesa, placa de construção, saliência, suportes, base, milímetros, exportar, roscas, folga
from: 6ffa1d61
---

Um fatiador precisa de uma forma fechada: sem furos, com cada face apontando para fora, sem nada atravessando a si mesmo. As peças que o PartCraft constrói já são fechadas por construção, então a verificação diz principalmente o tamanho, se a peça cabe na mesa da sua impressora, se ela se apoia em uma face plana, e quanto dela fica em balanço.

## Verificar e baixar

1. Opcional, uma vez: defina a mesa da sua impressora em {{ui:Configurações}} › PartCraft › **Impressora 3D**: largura, profundidade e altura em milímetros. Deixe em branco para pular essa verificação.
2. Escolha {{ui:Exportar}}, depois {{ui:Verificar para impressão 3D (STL ou 3MF)…}}.

   A caixa diz "Pronta para imprimir" ou "Não pronta para imprimir", lista o que está errado, e dá o tamanho na mesa (X × Y × Z, em milímetros), o volume e o número de triângulos.

3. Clique em {{ui:Baixar 3MF}} ou {{ui:Baixar STL}}. O arquivo é o mesmo que {{ui:Exportar}} › {{ui:3MF, para impressão 3D}} ou {{ui:STL, para impressão 3D}}.

Em uma montagem, a verificação e os arquivos levam a montagem inteira, cada cópia onde está posicionada.

A peça é verificada da forma como a exportação a grava: o que aponta para cima no PartCraft (em esquadro com o Plano Superior) aponta para cima na mesa. Uma peça esboçada no Plano Superior fica deitada.

## O que a caixa pode dizer

**Não pronta para imprimir** (um fatiador pode recusá-la ou imprimi-la errada): furos (arestas com uma face de um só lado), arestas compartilhadas por três ou mais faces, faces apontando em sentidos opostos, um corpo invertido, ou um corpo que atravessa a si mesmo. Uma peça construída no PartCraft nunca deveria mostrar isso; se mostrar, veja [Solução de problemas](topic:troubleshooting).

**Avisos** (ela imprime, mas dê uma olhada antes):

- **Maior que a mesa da sua impressora**, mesmo girada 90° sobre ela.
- **Nada fica plano na base**: gire a peça no seu fatiador para que uma face repouse sobre a mesa, ou ela precisará de suportes ou de uma base de apoio.
- **Inclina-se mais de 45° da vertical**: essas faces precisam de suporte, na posição em que está. Outra posição pode precisar de menos.
- **Corpos separados se sobrepõem** ou **se encontram face a face**: os fatiadores normalmente os fundem. {{ui:Combinar}} em Recursos › Mais os une em um só corpo. Veja [Corpos](topic:bodies).
- **Menos de 1 mm de largura**: confira os tamanhos da peça.

## Roscas que imprimem

Uma rosca modelada imprime como uma rosca real. Dê a ela alguma **Folga** para que um parafuso impresso entre em uma porca impressa: veja [Roscas](topic:threads).

## Faces redondas suaves

STL e 3MF são feitos de triângulos. Para faces redondas mais suaves, clique em um espaço vazio para que nada fique selecionado e defina **Curvas** como **Fina (128 por volta)** ou **Muito fina (256 por volta)** no painel direito antes de exportar. Mais triângulos geram arquivos maiores.

## Maior, menor ou em partes

- **{{ui:Exportar}} › {{ui:Escalar para impressão (STL ou 3MF)…}}** salva a peça escalada por eixo sem alterá-la: uma **folga de contração** em porcentagem (tamanho × (1 + s), ou o tamanho exato ÷ (1 − s)) para um molde de fundição, ou fatores simples, em torno do meio, do canto mais baixo, do meio da base ou da origem.
- **{{ui:Exportar}} › {{ui:Dividir para impressão (um zip de peças)…}}** corta uma peça grande demais para a sua impressora em partes que cada uma cabe na mesa que você informar, unidas por pinos, chavetas, rabos de andorinha, furos de cavilha ou cavidades para ímãs (com a folga que você definir), cada parte e cada junta numeradas, e salva as partes como STL ou 3MF em um zip com uma folha de montagem. A peça em si não muda.

## Paredes finas demais para imprimir

Abaixo das verificações, **Espessura de parede** mede cada face atravessando o sólido até o outro lado. Digite a **Parede mais fina permitida** (0,8 mm para começar, que são duas linhas de um bico de 0,4 mm; de 0,2 a 10 mm). O PartCraft mantém o que você digitar.

- Faces abaixo do limite ficam **vermelhas** na peça enquanto a janela está aberta; faces abaixo de 1,5 vez o limite ficam **laranja**: elas imprimem, mas podem sair fracas. As cores somem quando você fecha a janela.
- Os lugares são listados da mais fina para a mais grossa, com o recurso que os criou. **{{ui:Mostrar}}** gira a vista para um deles.
- Em uma peça grande só algumas faces são medidas, e a linha diz quantas; as outras assumem a espessura de suas vizinhas.
- Uma peça que não está fechada não é medida: corrija primeiro o que a verificação lista.

Isso é só um aviso: STL e 3MF continuam sendo gravados com a parede fina no lugar.

## Teste o encaixe primeiro

Um suporte que leva seis horas para imprimir é uma forma ruim de descobrir que os seus furos M4 estão apertados demais. Em **{{ui:Exportar}} › {{ui:Verificar para impressão 3D (STL ou 3MF)…}}**, o botão **Peça de teste de encaixe…** faz uma pequena placa só com os lugares que precisam encaixar, para que você possa imprimi-la em minutos antes.

1. Abra **Exportar › Verificar para impressão 3D** e pressione **Peça de teste de encaixe…**. A lista mostra os lugares que o PartCraft encontrou a partir dos recursos, não por um palpite nas faces: furos e cortes redondos (um furo de teste para cada tamanho, com a quantidade, como *Furo 4.3 (2)*), furos roscados e roscas, cilindros e pinos, rasgos e aletas pequenos, e ferragens impressas como um gancho de encaixe. Para testar uma face, escolha-a na vista antes de abrir a janela e ela é acrescentada como *Face escolhida*.
2. Marque os lugares a incluir. **Margem em volta de cada lugar** (3 mm para começar) é o material mantido em volta deles. **Altura mantida de um furo passante** (4 mm) mantém só essa profundidade; uma rosca ou um gancho mantém a altura inteira. **Mesa X** e **Mesa Y** são os limites da placa. A janela diz o tamanho do teste: *O teste é 4 % da peça*.
3. Pressione **{{ui:Baixar 3MF}}** (cada parte como um objeto nomeado) ou **{{ui:Baixar STL}}**. As partes ficam lado a lado com a face de corte para baixo. Um pequeno número em relevo é colocado no topo de uma parte onde há um lugar plano livre para ele; onde não há, a linha de status diz qual parte é qual pela sua posição na placa. Um lugar que não pode ser recortado como uma parte fechada é deixado de fora e listado.

As partes são feitas apenas para o arquivo; a peça não muda e nenhuma parte se torna um corpo nela.

### A peça lembra a resposta

Depois de um download, a janela de impressão diz **Encaixe: não testado**, e a mesma linha aparece no bloco **Peça** das propriedades. Na próxima vez que você abrir **Verificar para impressão 3D**, o PartCraft pergunta **Encaixou?**: **Encaixa**, **Muito apertado** ou **Muito folgado** (escolha o lugar) ou **Ainda não testado**. A pergunta nunca interrompe a exportação; **Ainda não testado** fecha a janela, e ela volta na próxima vez. A resposta é salva no arquivo e vai junto em um script (como um estudo chamado encaixe).

Quando você altera um recurso que a peça de teste cobriu (o furo para 4,5, por exemplo), a linha volta para **não testado** e nomeia o recurso, e a peça de teste antiga não é mais a que você deve confiar: imprima uma nova ou responda de novo para a peça que você tem na mão.

O PartCraft não altera nenhuma folga com base na sua resposta, e não dá um tempo de impressão em horas: ele não tem um fatiador dentro. A verificação de laboratório cobre os arquivos, não uma impressão real. Furos feitos por uma matriz contam uma vez, e as juntas deixadas pelo Dividir para impressão não são listadas.

## Não verificado

Detalhes menores do que o seu bico consegue desenhar, folgas finas entre paredes, e como o fatiador vai posicionar os suportes. O seu fatiador mostra isso.

{{ui:Caixa e tampa}} (Recursos, {{ui:Mais}}) cria uma caixa a partir de tamanhos digitados com uma tampa que encaixa, ou uma tampa a partir da abertura de qualquer peça aberta, nos estilos plugue, tampa, ambas as paredes e plano, com um encaixe escolhido. A tampa é uma peça separada ao lado da caixa, virada da forma como imprime. Veja [Caixa e tampa](topic:box-and-lid).

{{ui:Cutter a partir do contorno}} (Recursos, {{ui:Mais}}) cria um cortador a partir de um contorno esboçado, com a borda para baixo: uma parede fina com uma borda afiada sobre uma borda plana, com pontes que prendem formas internas ao exterior. Veja [Cutter a partir do contorno](topic:cutter-from-outline).

{{ui:Espaçador}}, {{ui:Clipe de encaixe}} e {{ui:Dobradiça}} (Recursos, {{ui:Mais}}) criam ferragens impressas a partir de tamanhos digitados: espaçadores com um furo para parafuso, um clipe de encaixe com uma leitura de deformação, e uma dobradiça que imprime no lugar ou com um pino separado. Veja [Ferragens impressas](topic:printed-hardware).

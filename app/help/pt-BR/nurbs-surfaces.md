---
title: Superfícies livres (NURBS)
summary: Curvas e superfícies suaves ao lado da peça — loft, varredura, redes de curvas, retalhos de quatro arestas, concordâncias, aparos — com continuidade G0, G1 e G2 medida sobre as superfícies exatas, sólidos com união, subtração e interseção incorporados à peça, vistas de zebra e de curvatura, faces ajustadas a um escaneamento com o erro medido, e arquivos STEP ou IGES. Guardadas no arquivo da peça.
keywords: nurbs, escaneamento, engenharia reversa, ajuste, malha para superfície, nuvem de pontos, stl, aparar, aparado, furo, recortar, sólido, sólidos, booleana, união, subtrair, interseção, diferença, costurar, fechado, incorporar, livre, forma livre, superfície, superfícies, b-spline, bspline, curva, spline, loft, varredura, trilho, rede, coons, remendo, concordância, casar, continuidade, g0, g1, g2, tangente, curvatura, zebra, pontos de controle, nós, grau, step, iges, classe a, casco, suavização, isocurva, curva isoparamétrica, curva sobre superfície, extrair curva, u, v
from: f3af2c34
---

O ambiente **{{ui:Superfícies}}** cria curvas e superfícies suaves do tipo usado em carcaças de produtos, carrocerias de carros e cascos de barcos: NURBS, a mesma matemática que outros modeladores de superfície usam. Tudo é medido sobre as superfícies exatas, nunca sobre os triângulos que você vê. Os tamanhos são em milímetros, como no resto do PartCraft.

Escolha **{{ui:Superfícies}}** na caixa **{{ui:Ambiente}}**. A barra de ferramentas tem {{ui:Curva}}, {{ui:Loft}}, {{ui:Varredura}}, {{ui:Casar}} e {{ui:Zebra}}; cada comando está no painel à direita. Um comando diz o que ainda precisa: clique em curvas ou superfícies na vista (perto de uma aresta ou de uma extremidade quando ele pedir) ou escolha-as na lista; digite pontos, ou clique neles sobre as faces da peça (fora da peça eles caem no plano do chão), e depois pressione Enter.

As curvas e superfícies são salvas no arquivo da peça ao lado do sólido. Elas não mudam os recursos da peça: o painel tem o seu próprio {{ui:Desfazer}} e {{ui:Refazer}}, um passo por comando.

## Curvas

- **Curva por pontos** passa por cada ponto que você clica. **Curva por pontos de controle** segue uma gaiola de pontos.
- **Inserir nó**, **Elevar grau** e **Reduzir grau** mudam a maneira como uma curva é descrita sem movê-la (reduzir recusa quando a curva se moveria mais que a tolerância). **Refazer curva** dá a ela um novo número de pontos de controle e informa o quanto ela se moveu.
- **Casar curva** faz a extremidade de uma curva encontrar a de outra com G0 (tocando), G1 (mesma direção) ou G2 (mesma curvatura também).
  **Mesclar curva** acrescenta uma nova curva entre duas extremidades, G1 ou G2.

## Superfícies

- **Loft** através de duas ou mais curvas, **Superfície plana** a partir de curvas planas fechadas, **Superfície reglada** entre duas, **Extrudar curva**, **Revolver curva**.
- **Varredura ao longo de um trilho** leva um perfil ao longo de um caminho sem torcê-lo; **Varredura ao longo de dois trilhos** mantém as extremidades do perfil sobre os dois trilhos. As varreduras são ajustadas: o resultado informa quão perto ficou da varredura verdadeira.
- **Superfície a partir de uma rede de curvas** passa por uma grade de curvas (cada uma cruzando cada uma das outras uma vez).
  **Remendo a partir de quatro arestas** preenche quatro curvas que se encontram nos seus cantos.
- **Casar superfície** faz a aresta de uma superfície encontrar a de uma vizinha com G0, G1 ou G2; **Mesclar superfície** acrescenta uma superfície entre duas arestas.
- **{{ui:Superfície deslocada}}**, **{{ui:Estender superfície}}** (a superfície continua como estava indo), **Refazer superfície**.

## Uma superfície plana a partir de curvas fechadas

Desenhe o contorno de uma tampa, e os furos nela, como curvas fechadas, depois escolha **Superfície plana**, escolha o contorno e cada curva interna (clique nelas na vista ou na lista) e pressione **Criar**. Você obtém a face plana em uma etapa: uma curva dentro de outra curva é um furo, uma curva dentro de um furo começa uma face própria, e duas curvas lado a lado dão duas faces. A linha de status informa a área de cada face.

- Todas as curvas precisam ser fechadas e estar em um só plano (qualquer plano, não só os planos dos eixos) dentro da **Tolerância** (0,01 mm para começar). Se uma estiver aberta ou fora do plano, nada é feito e a mensagem diz qual curva é e o quanto ela está fora.
- As curvas não podem se cruzar nem se tocar, nem a si mesmas; a mensagem diz quais são as duas curvas.
- A face é aparada pelas curvas que você escolheu e aponta no sentido em que a curva externa percorre (regra da mão direita: anti-horário visto da frente). **Inverter normal** a vira.
- Ela aceita **{{ui:Deslocar}}**, **{{ui:Espessar}}**, **Juntar** e os arquivos STEP e IGES como qualquer outra superfície.
- Ela não segue as suas curvas quando você as altera depois, e não preenche curvas que não sejam planas.

## Verificando a qualidade

A tabela **Arestas compartilhadas** lista cada aresta que duas superfícies compartilham, com a folga (mm), o ângulo entre elas (°) e o salto de curvatura (1/mm), e se isso faz dela G0, G1 ou G2. Uma aresta pior do que você pediu aparece em **Problemas** com uma correção **Casar**.
Listras de **{{ui:Zebra}}** e cores de **curvatura** vêm da superfície exata: listras que passam ininterruptas por uma aresta significam G1; listras que também mantêm a sua largura significam G2.

G0 a G2 são medidos, em 33 pontos por aresta. **G3 e a qualidade "classe A" não são medidos** e não são afirmados.

### Extrair uma isocurva

**Isocurva** (no grupo Superfícies) mantém a curva de uma superfície em um lugar que você digita, como uma curva própria. Use-a como trilho ou seção para outro comando, ou para medir ao longo da superfície. Escolha a superfície, escolha as opções e pressione Executar.

- **Direção**: **Ao longo de u** gera uma curva que corre na direção u, **Ao longo de v** uma que corre na direção v, **Ambas** faz os dois conjuntos.
- **Onde (0 a 1)**: a parte do intervalo próprio da superfície na outra direção (0,5 é a metade). É usada quando **Quantas** é 1; fora de 0 a 1 é recusada com uma explicação e nada é feito.
- **Quantas** (1 a 64): com mais de uma, as curvas são espalhadas igualmente. **Incluir as arestas** ligado coloca a primeira e a última nas duas arestas; desligado deixa as arestas de fora.

As curvas são exatas (nenhum ponto é ajustado) e cada uma é uma curva livre na lista: todo comando de curva a aceita. A curva não segue a superfície quando a superfície muda depois. Em uma superfície aparada, a curva corre por toda a superfície sob o aparo, e o painel diz isso. Uma face de um sólido é permitida; o sólido não muda. Desfazer remove todas as curvas de uma execução.

Não construído: uma curva presa à superfície, um clique na superfície para dizer onde, isocurvas em um esboço do PartCraft, uma curva recortada pelo aparo.

## Aparar uma superfície

O grupo **{{ui:Aparar}}** recorta uma superfície sem mudar a sua forma: a superfície mantém todos os seus pontos de controle, e só a parte dentro do contorno é mostrada, contada e gravada. **Aparar em um retângulo** e **Aparar com um círculo** trabalham sobre uma fração (0 a 1) da superfície em cada direção, então não precisam de seleção na vista; **Aparar por uma curva** recebe uma curva fechada que fica sobre a superfície (ela é projetada na superfície, e recusada com uma explicação quando está aberta ou a mais de uma tolerância de distância). Marque **Recortar um furo** para remover o interior do contorno; deixe desmarcado para manter só o interior. Uma superfície pode ter um contorno mantido e quantos furos quiser; um contorno que cruza outro é recusado. **Remover o aparo** mostra a superfície inteira de novo. O Desfazer do painel desfaz um aparo como qualquer outro passo.

O STEP leva o aparo como os limites da face, e o IGES como uma superfície aparada (entidade 144); ambos os leem de volta.

## Sólidos e booleanas

O grupo **Sólidos** transforma superfícies em corpos fechados e os combina. Um sólido aqui é um conjunto das superfícies do próprio painel que, juntas, fecham um volume; as suas faces continuam sendo superfícies NURBS exatas com os seus aparos.

- **Sólido caixa**, **Sólido cilindro** e **Sólido esfera** criam um a partir de tamanhos digitados (em mm): uma caixa de seis faces planas, um cilindro com um lado redondo e duas extremidades planas aparadas no círculo, uma esfera de uma superfície de revolução.
- **Sólido a partir de superfícies** agrupa superfícies que você fez. Escolha-as, ou não escolha nenhuma para usar todas as superfícies mostradas que ainda não estão em um sólido. Elas são costuradas dentro da tolerância: se não fecharem, nada muda e o painel diz quantas arestas ficam abertas e quão perto elas devem se encontrar.
- **União**, **Subtrair** (o segundo sólido é retirado do primeiro) e **Interseção** (só o que os dois têm em comum) recebem dois sólidos: clique em uma face de cada um na vista, ou pressione **Selecionar** na lista **Sólidos**. Marque **Manter os dois sólidos** para deixá-los ao lado do resultado.

Uma booleana mantém cada face na sua própria superfície exata e a corta com novos contornos de aparo ao longo da interseção. A linha de resultado dá os números medidos: o quanto os pontos do motor de sólidos precisaram se mover para ficar sobre as superfícies exatas (nunca mais que a tolerância), o quão perto os pontos de interseção estão das duas superfícies (normalmente uns poucos milionésimos de milímetro), o volume, e se as novas faces fecham de novo quando são costuradas outra vez a partir das suas superfícies exatas. Volumes são medidos em triângulos dentro da tolerância (0,05 mm, salvo se você definir outra), então o volume de uma esfera ou de um cilindro sai um pouco abaixo do exato: uma tolerância menor se aproxima. Uma booleana que não pode ser feita de forma limpa (os sólidos não têm nada em comum, um contorno cruzaria a si mesmo) é recusada com uma explicação e não altera nada. Uma booleana é um passo do {{ui:Desfazer}} do painel.

Na lista **Sólidos**, **Desagrupar** mantém as faces como superfícies simples; a lixeira remove o sólido e as suas faces.

## Arredondamentos e espessamento

**{{ui:Concordância entre faces}}** arredonda a aresta onde duas faces de um mesmo sólido se encontram: escolha as duas faces (na vista, ou com **Selecionar** na lista), digite o **raio** e, para um raio que muda ao longo da aresta, o **raio na extremidade** (0 mantém um raio só). Uma esfera desse raio é rolada ao longo da aresta tocando as duas faces; o arredondamento é o arco circular exato que ela deixa em cada ponto, unido em uma única superfície, e as duas faces são aparadas onde a esfera as toca. Uma aresta externa perde material, um canto interno ganha. A linha de resultado diz o que foi medido: quão longe a superfície do arredondamento está da esfera de rolamento ideal entre os pontos a partir dos quais foi construída (pontos são acrescentados até ficar dentro de um quarto da tolerância), o maior ângulo entre o arredondamento e cada face ao longo das linhas de contato, e os mesmos números de uma União. Um raio que não cabe (a esfera deixaria uma face, ou uma face se curva mais fechada que o raio) é recusado, citando a face, e nada muda.

**{{ui:Concordância de várias arestas}}** arredonda muitas arestas em uma só etapa: escolha as duas faces da primeira aresta, depois as duas faces da próxima, e assim por diante (uma face pode estar em vários pares, por exemplo a face superior de uma caixa em quatro deles); todas as arestas recebem o raio que você digitar. Cada arredondamento é calculado sobre o sólido como ele era, depois são cortados um após o outro, então a ordem não importa. Onde duas arestas arredondadas se encontram em um canto cujas outras arestas permanecem vivas, os dois arredondamentos se encontram ao longo da sua curva de interseção (um vinco). Onde três arestas externas arredondadas de três faces planas que são perpendiculares entre si se encontram com um raio, o canto é um **retalho esférico** tangente aos três arredondamentos (desmarque **{{ui:Cantos (retalho esférico onde três se encontram)}}** para obter o canto com vinco); uma aresta precisa ter pelo menos o dobro do raio de comprimento onde as duas extremidades são esses cantos. A linha de resultado diz quantas arestas foram arredondadas e como os cantos saíram. Arestas internas também podem ser arredondadas juntas, mas um resultado que não volta a fechar é só relatado (a linha diz isso), então confira.

**{{ui:Dar espessura para formar um sólido}}** dá a uma superfície uma espessura: escolha-a, digite a **espessura** e marque **{{ui:Outro lado}}** para crescê-la para o outro lado. A face deslocada é ajustada à superfície e medida contra ela (a linha de resultado dá a maior diferença em relação à espessura); as paredes seguem cada aresta e cada contorno de aparo. Se a superfície se curva mais fechada que a espessura naquele lado, ou outra parte dela fica mais perto que a espessura, é recusada, citando a superfície e o lugar, e nada muda.

## Incorporar um sólido à peça

**Incorporar** (na barra de ferramentas de Superfícies), ou **Incorporar na peça** na lista **Sólidos**, torna o sólido um corpo da peça, do mesmo modo que um STL aberto vira um: escolha o sólido, se ele é **adicionado** à peça, **cortado** dela ou **intersectado** com ela, e a tolerância (quão longe os triângulos podem estar das superfícies exatas). É um passo do Desfazer da peça e aparece na lista de recursos como uma importação com o nome do sólido. A peça mantém os triângulos, então abre e reconstrói sem as superfícies; o sólido exato continua em Superfícies, então você pode incorporá-lo de novo depois de uma alteração.

## Arquivos

Exporte **STEP** (AP242) ou **IGES** com as curvas e superfícies exatamente como são (curvas e superfícies B-spline, nada transformado em triângulos). Cada superfície é uma face própria, com o seu aparo; um sólido é gravado como uma casca fechada, cada aresta compartilhada pelas suas duas faces como esperam outros programas de CAD (a linha de status diz quantos sólidos saíram dessa forma). No IGES o mesmo sólido é um sólido B-rep manifold (entidade 186 sobre a casca fechada 514, faces 510, laços 508, uma lista de arestas 504 e uma lista de vértices 502); um sólido cujas faces não se emparelham aresta a aresta é gravado como faces separadas, e a linha diz isso. **{{ui:Importar…}}** lê esse sólido de volta como um sólido, a partir do STEP e do IGES.

## Linhas de casco suavizadas

**{{ui:Suavizar}}** (na barra de ferramentas de Superfícies) mede cada curva sobre a sua forma exata — pontos de inflexão (onde ela muda de dobrar para um lado para dobrar para o outro), a maior curvatura, saltos de curvatura nos seus nós e a sua irregularidade — e refaz as que têm uma inflexão ou um salto com o menor número de pontos de controle que fiquem dentro da tolerância que você der e não acrescentem uma inflexão. Desenhe as seções, as linhas de flutuação e os butocks como curvas, suavize-as, depois faça o **{{ui:Loft}}** do casco através das seções e confira com **{{ui:Zebra}}**. Curvas irregulares também aparecem em **Problemas** com uma correção **{{ui:Suavizar esta curva}}**. Uma linha que deve mudar de direção (uma seção em forma de S) mantém essa uma inflexão. O deslocamento, os centros e os braços de endireitamento do casco vêm do sólido da peça: veja a ferramenta de hidrostática.

## Superfícies a partir de um escaneamento (engenharia reversa)

Abra a peça que contém a malha escaneada (um STL aberto ou um corpo incorporado), escolha **{{ui:Superfícies}}** na caixa **{{ui:Ambiente}}**, e no grupo **Escaneamento** escolha **{{ui:Ajustar superfícies ao escaneamento}}**; a malha construída da peça é o escaneamento. A ferramenta procura **planos**, **cilindros**, **esferas** e **cones** (as superfícies exatas de que uma peça usinada é feita; cada linha mostra o raio ou o semiângulo que encontrou), encontra **arredondamentos** (arestas e cantos arredondados: um pequeno cilindro ou esfera que corre tangente a duas ou mais outras faces, mostrado com o seu raio e as faces que une), **arredondamentos de aro** (um toro: a aresta arredondada onde uma face plana encontra um cilindro ou cone, mostrado com o seu raio e o raio do seu anel) e **arredondamentos variáveis** (uma aresta arredondada cujo raio muda ao longo dela, mostrado com o raio em cada extremidade), ajusta **uma remenda de forma livre** a uma peça suave e levemente curva, e corta cada face até o contorno do trecho do escaneamento do qual ela veio, então furos e cantos são mantidos. Opções: a **tolerância** (quão longe, em mm, um ponto do escaneamento pode estar de um plano ou cilindro e ainda pertencer a ele, e o alvo para uma remenda de forma livre), a **peça menor** (uma fração da área da superfície) e as **mais faces**. O mesmo escaneamento e as mesmas opções sempre dão as mesmas faces.

O resultado é uma tabela, uma linha por face: o seu tipo, quantos triângulos deram origem a ela, e o erro **medido do escaneamento até a face** (rms, o maior, e a parte dos pontos dentro da tolerância). Os pontos medidos são os vértices do escaneamento e o meio de cada triângulo. O erro não é medido no outro sentido (da face até o escaneamento), então uma face que se estende além do escaneamento não apareceria. A nota sob a tabela também diz quanto da área era pequeno demais para ser ajustado. Na vista, os pontos do escaneamento são coloridos pelo seu **mapa de desvio**: azul sobre a face, verde a meio caminho da tolerância, vermelho na tolerância ou acima (desmarque **{{ui:Mostrar o mapa de desvio}}** para escondê-lo). Peças que se dobram sobre si mesmas (um tubo fechado ajustado com remendos de forma livre, por exemplo) são listadas como não ajustadas, nunca forçadas a uma só superfície.

**{{ui:Costurar as superfícies em um sólido}}** costura em um só sólido fechado cada superfície mostrada que ainda não está em um sólido. As faces de um escaneamento só se encontram dentro do próprio erro do escaneamento, então ela tenta a menor distância de junção que fecha (nunca mais que a **distância de costura** que você definir) e recusa com uma explicação quando as faces não fecham. Ela nunca remenda uma lacuna. Uma caixa com arestas arredondadas costura quando os seus arredondamentos foram encontrados como faces próprias; a distância de junção que fechou aparece no resultado. O sólido então funciona com União, Subtração, Interseção e **{{ui:Incorporar na peça}}**.

O que ela não faz: um **arredondamento de aro** (um toro) é procurado só em volta do eixo de um cilindro ou cone já encontrado, e um **arredondamento variável** só ao longo de uma aresta bastante reta (as suas seções são cortadas em esquadro com uma direção); em outros lugares eles saem como remendos de forma livre quando são suaves o bastante e ficam de fora quando não são; esferas, cones e arredondamentos são encontrados por amostragem aleatória, então um muito pequeno (poucos triângulos) pode passar despercebido; o mapa de desvio mostra a distância do escaneamento até as faces, não o contrário; escaneamentos muito grandes (mais de 300.000 triângulos) são recusados aqui. Faces de um cilindro de volta completa são cortadas em volta de furos, com a costura colocada onde não há furo. Confira cada face contra o seu escaneamento antes de confiar nela.

## Não construído

Arredondar arestas que se encontram em um canto de faces curvas ou com raios diferentes (uma mistura de vértice), um arredondamento entre faces que não se encontram, um arredondamento interno que termina em uma face inclinada ou curva, booleanas e arredondamentos calculados sobre as superfícies sem triângulos (aqui o motor de sólidos trabalha sobre triângulos dentro da tolerância, e cada ponto é então recolocado sobre as superfícies exatas), um corpo incorporado que segue as superfícies quando elas mudam, aparar uma superfície por outra superfície fora de uma booleana, preencher furos com mais de quatro lados, projetar curvas sobre superfícies.

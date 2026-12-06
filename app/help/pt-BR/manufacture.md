---
title: Criar trajetórias e G-code (Manufatura)
summary: Prepare o material bruto e uma origem de trabalho, escolha as ferramentas, adicione operações de faceamento, bolsão, contorno, furação e chanfro escolhendo faces, acabe o modelo inteiro em 3D (paralela, crista constante), simule o material bruto contra o modelo para encontrar marcas indevidas e o tempo de ciclo, e baixe o G-code de um dos três pós-processadores integrados ou de um que você edite.
keywords: STEP exato, STEP para a oficina, coordenadas de trabalho, entrega ao CAM, paralela, crista constante, acabamento 3D, fresa de ponta esférica, biblioteca de ferramentas, editar pós-processador, pós-processador personalizado, editor de pós-processador, adaptativo, desbaste adaptativo, engajamento constante, trocoidal, usinagem em alta velocidade, manufatura, CAM, trajetória, G-code, NC, CNC, fresa, fresamento, bolsão, contorno, perfil, faceamento, furação, G83, G81, G73, chanfro, material bruto, deslocamento de origem, G54, pós-processador, GRBL, LinuxCNC, avanços e velocidades, simulação, marca indevida, tempo de ciclo
from: ec87b3af
---

O ambiente {{ui:Manufatura}} transforma a peça em trajetórias e as grava como G-code. A maioria das operações é de fresamento de **2,5 eixos**: a ferramenta fica vertical, as paredes são cortadas retas para baixo e os fundos são planos. **Desbaste 3D** e **Resto** desbastam peças curvas em 3D ([Desbaste 3D e usinagem de resto](topic:rough-3d)); **Paralela** e **Crista constante** as acabam ([Acabamento 3D](topic:finish-3d)). Em uma máquina com eixos rotativos, qualquer operação pode ter a ferramenta inclinada, e duas operações movem os eixos rotativos durante o corte ([Usinagem de 4 e 5 eixos](topic:multi-axis)). Há operações para torno ([Torneamento](topic:turning)) e para apalpador ([Apalpação](topic:probing)). Ele trabalha sobre as faces nomeadas que o kernel de malha dá à peça (veja [O kernel de malha](topic:solid-kernels)).

Versão de laboratório: verifique cada programa no simulador do próprio comando da sua máquina e execute-o no ar, acima do material bruto, antes de tudo.

## Preparar

1. Escolha **Manufatura** no seletor de ambientes e depois {{ui:Nova preparação}}.
2. Na aba **Preparação**, escolha:
   - **Eixo da ferramenta (+Z)**: para que lado a ferramenta aponta na peça. O +Y do mundo (o para cima do PartCraft) é o padrão; então o X da máquina é o X do mundo e o Y da máquina é o −Z do mundo.
   - **Origem de trabalho (G54)**: um canto ou o centro do material bruto, topo ou base, o centro superior do modelo, ou a origem do modelo.
   - **Material bruto**: uma caixa ou um cilindro, seja o modelo mais folgas (laterais, topo, base) ou um tamanho fixo.
   - **Material** (define os avanços e velocidades iniciais), o **{{ui:Pós-processador}}** (comando), a rotação máxima do eixo-árvore da máquina, a taxa de avanço rápido e o tempo de troca de ferramenta, a refrigeração e o número do programa.

## Ferramentas

A aba **Ferramentas** contém a biblioteca: fresas de topo plano, esférico e de ponta arredondada, brocas, fresas de chanfro e fresas de faceamento, cada uma com um número T, diâmetro, número de dentes e comprimento de dentes (além do raio de canto, do ângulo de ponta ou de chanfro onde se aplicam).

Minhas ferramentas podem ser salvas no navegador e levadas para outros computadores como arquivo: veja [A biblioteca de ferramentas](topic:tool-library).

A rotação e o avanço vêm do material: n = 1000 × velocidade de corte / (π × diâmetro), avanço = n × dentes × avanço por dente (brocas: n × avanço por volta). Os números são valores iniciais conservadores, tirados de faixas publicadas, não ajustados para a sua máquina; digite a velocidade de corte, o avanço por dente, a rotação ou o avanço do fabricante da sua ferramenta para substituí-los. Quando a rotação passa do máximo da máquina, ela é mantida ali e o avanço acompanha, mantendo o avanço por dente.

## Adicionar operações

Cada botão da barra de ferramentas adiciona uma operação e, quando ela precisa de geometria, começa a seleção: clique em faces ou arestas na vista (clique de novo para remover uma), depois {{ui:Concluir seleção}} ou {{key:Esc}}.

| Operação | Seleção | O que faz |
|---|---|---|
| {{ui:Face}} | nada | Passadas em zigue-zague sobre todo o material bruto, além das suas bordas, até o topo do modelo |
| {{ui:Bolsão}} | uma face plana de fundo, um furo redondo, ou uma cadeia fechada de arestas | Desbasta a região em passadas de deslocamento de dentro para fora, a cada passo de profundidade; ilhas (faces que se erguem dentro do fundo) são deixadas; um fundo aberto em toda a volta (nada mais alto do lado de fora) é desbastado até a borda do material bruto |
| {{ui:Adaptativo}} | o mesmo que Bolsão | Desbasta a mesma região em passadas que cortam cada uma uma largura definida (**Engajamento**, uma fração do diâmetro), de modo que a fresa nunca pega uma ranhura de largura total, mesmo nos cantos; entra por hélice e acaba as paredes em cada nível. Cortes estreitos permitem um passo de profundidade maior e um avanço mais alto |
| {{ui:Contorno}} | uma face plana (o seu contorno), uma face redonda, ou arestas | Segue o contorno deslocado pelo raio da ferramenta, por fora ou por dentro, com arcos de entrada e saída e abas opcionais |
| {{ui:Furação}} | furos (clique na parede ou na borda de um furo) | Fura cada furo com um ciclo fixo: bicado (G83), furação (G81) ou quebra de cavaco (G73); ou informe um diâmetro para furar todos os furos desse tamanho |
| {{ui:Chanfro}} | o contorno de uma face ou arestas | Percorre uma aresta com uma fresa de chanfro para que ela corte a largura que você definir |
| {{ui:Paralela}} | nada (o modelo inteiro) | Acabamento 3D em linhas paralelas em qualquer ângulo, seguindo a superfície com uma fresa de ponta esférica, de ponta arredondada ou plana. Veja [Acabamento 3D](topic:finish-3d) |
| {{ui:Crista constante}} | nada (o modelo inteiro) | Acabamento 3D em passadas a uma distância definida sobre a superfície, de modo que a crista entre elas tenha a altura que você pedir |

Selecione uma operação na lista para alterar a sua ferramenta, alturas (folga, recuo, altura de avanço, topo, base), passo de profundidade, passo lateral, material a deixar, passada de acabamento, entrada (hélice, rampa ou mergulho), fresamento concordante, abas ou ciclo. {{ui:Subir}} e {{ui:Descer}} reordenam, {{ui:Suprimir}} a deixa de fora, {{ui:Excluir}} a remove. Tudo fica no histórico de desfazer e é salvo no arquivo da peça.

O passo lateral de um bolsão é no máximo metade do diâmetro da ferramenta, então cada ponto do seu fundo fica a menos de um raio de ferramenta de uma passada. Cantos internos mantêm o raio da ferramenta.

**Correções de canto** em um Bolsão ou em um Contorno interno (a configuração é **Correções de canto (somente trajetória)**, padrão **Nenhuma**) fazem um sobrecorte em cada canto interno vivo com um movimento de osso de cachorro ou em T em cada passada de profundidade, para que uma peça quadrada encaixe. Altera a trajetória e a simulação, não o modelo. Veja [Correção de canto](topic:corner-relief), que também diz o que não foi testado.

O **desbaste adaptativo** mantém o engajamento da fresa perto de um valor. Um engajamento de 0,15 do diâmetro é um ângulo de engajamento de cerca de 46°: o arco da aresta da fresa no material. Um bolsão com deslocamento, em contraste, corta a largura total na primeira passada e envolve mais em cada canto interno. Entre passadas, a ferramenta permanece baixa onde se move pelo ar já cortado, e sobe e desce no ar cortado em outros lugares. As passadas são calculadas sobre uma grade fina sobre a região (células de cerca de um doze avos do raio da ferramenta), então o engajamento pode chegar a cerca de uma célula a mais que o definido; as paredes são acabadas exatamente. Uma região aberta e grande gera um programa longo com muitos movimentos curtos.

## Simular

As trajetórias são refeitas após cada alteração (as da peça também). {{ui:Simular}} também mostra o material bruto que sobra após o programa inteiro. O painel mostra:

- **Tempo de ciclo**: movimentos de avanço na sua velocidade de avanço, avanços rápidos como linhas retas na taxa rápida da preparação, mais o tempo de troca de ferramenta. Máquinas reais aceleram, então levam mais tempo.
- **Marcas indevidas**: lugares onde a ferramenta foi mais de 0,02 mm abaixo da superfície da peça. Marcas vermelhas as mostram na vista.
- **Material deixado na peça**.

O material bruto é um mapa de alturas do topo (um mapa Z), então não pode mostrar contrasalientes. Arraste **Reprodução** para mover a ferramenta ao longo do programa. Na vista, os movimentos de avanço são contínuos e os rápidos tracejados, com uma cor por operação.

Com **Mostrar o material bruto simulado** ligado, o material é colorido em relação ao modelo, célula por célula: **verde** onde está sobre o modelo (dentro de 0,02 mm), **vermelho** onde a ferramenta cortou o modelo, e onde sobra material sobre o modelo, **amarelo** para uma película fina, **laranja** para mais, desvanecendo para o **cinza** do material não cortado a 1 mm ou mais. As cores são refeitas a cada alteração, a partir do mesmo mapa de alturas dos números do painel, então o verde e o vermelho concordam com a linha de Marcas indevidas. Um chanfro corta o modelo de propósito e mostra vermelho na sua borda.

## Pós-processar o G-code

Escolha o comando em **{{ui:Pós-processador}}** e pressione {{ui:Baixar G-code}} (ou {{ui:Pós-processador}} na barra de ferramentas):

| Comando | Arquivo | Observações |
|---|---|---|
| ISO estilo Fanuc | .nc | %, número O, números de linha, T M6 com G43 H, ciclos fixos |
| GRBL | .nc | Sem trocador de ferramentas nem ciclos fixos: uma troca de ferramenta pausa com M0, a furação é gravada como movimentos simples |
| LinuxCNC | .ngc | T M6 com G43 H, ciclos fixos, M2 |
| Torno estilo Fanuc | .nc | Para programas de torneamento: X como diâmetro, avanço por volta, G96 sob um limite G50, roscamento G32 |
| Torno LinuxCNC | .ngc | Para programas de torneamento: diâmetros G7, G95, G96, roscamento G33; não grava movimento de referenciamento |
| Próprio | qualquer | Um pós-processador que você escreveu ou alterou: {{ui:Editar pós-processador…}}, {{ui:Novo pós-processador…}}, {{ui:Importar arquivo de pós-processador…}} |

Cada arquivo começa com comentários sobre o programa, o material bruto, a origem de trabalho e as ferramentas. As coordenadas são em milímetros, com 3 casas decimais. {{ui:CSV da trajetória}} e {{ui:JSON da trajetória}} exportam os próprios movimentos.

**Verifique a saída no simulador da sua própria máquina antes de cortar, e execute-a no ar, acima do material bruto, primeiro.** Os três pós-processadores integrados são pontos de partida que seguem o comportamento documentado dos comandos; eles não foram comprovados em nenhuma máquina específica. Um pós-processador que você altera é de sua responsabilidade comprovar. Como escrever um: [Pós-processadores](topic:post-processors).

## STEP exato para a oficina

Sob os botões de G-code na aba **Operações**, {{ui:STEP exato (coordenadas de trabalho)}} baixa `<peça>-work.step`: a peça como sólido exato (cilindros verdadeiros para furos e saliências, círculos verdadeiros nas arestas), com a sua origem na origem de trabalho desta preparação e Z ao longo do eixo da ferramenta. Essas são as coordenadas que o G-code usa, então o programa CAM ou o verificador da própria oficina alinha o modelo com o programa sem movê-lo. O arquivo contém apenas a peça, não o material bruto nem as trajetórias.

{{ui:Exportar}} › {{ui:STEP AP242 (sólido exato)}} grava o mesmo sólido na posição própria da peça (Z para cima): veja [Exportar para impressão, STEP e DXF](topic:export-files#for-other-cad-programs-step).

## Limites

- Bolsões, contornos, furação e chanfros são de 2,5 eixos. Peças curvas são desbastadas e acabadas em 3D por operações próprias ([Desbaste 3D e usinagem de resto](topic:rough-3d), [Acabamento 3D](topic:finish-3d)). O desbaste adaptativo é 2D (fundos planos).
- Ferramentas inclinadas, acabamento de 5 eixos e de 4º eixo, torneamento e apalpação existem, cada um com limites próprios, e **nenhum deles foi executado em uma máquina**: veja [Usinagem de 4 e 5 eixos](topic:multi-axis), [Torneamento](topic:turning) e [Apalpação](topic:probing).
- Porta-ferramentas e hastes não são verificados quanto a colisões; um aviso aparece quando um corte é mais profundo que o comprimento dos dentes.
- Avanços e velocidades são valores iniciais. Um pós-processador é um texto que você pode editar, mas ele apenas decide como os movimentos são escritos; não pode alterar a trajetória, acrescentar eixos nem conhecer a sua máquina ([Pós-processadores](topic:post-processors) lista o que ele não pode fazer).

## Enviar o programa para uma máquina

No CadCraft Studio no desktop, com uma máquina configurada no Studio, **Enviar para uma máquina…** aparece ao lado de {{ui:Baixar G-code}} e envia o mesmo programa para a máquina na sua rede. Ele nunca é iniciado pelo PartCraft: inicie-o na máquina, quando estiver claro. Em um navegador o botão não aparece (uma página da web não consegue alcançar uma máquina na sua rede): baixe o programa.

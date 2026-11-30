---
title: A tela do PartCraft
summary: Um tour por cada barra e painel: a barra de ferramentas e como ela muda, o histórico, os dados da peça, a vista 3D, o painel de propriedades e a barra de status.
keywords: tela, layout, barra de ferramentas, histórico, árvore de recursos, propriedades, painel, barra de status, interface, ui, tour, tela cheia
from: 72ee52ba
---

A tela tem cinco partes: a barra de ferramentas no topo, o histórico à esquerda, a vista 3D no centro, o painel de propriedades à direita e a barra de status ao longo da parte inferior. Acima de todas fica a barra do aplicativo do CadCraft.

## A barra do aplicativo

A barra fina no topo pertence ao site do CadCraft, não ao próprio PartCraft. Ela mostra o nome do aplicativo e onde ele roda, um menu de versões, **Sobre o PartCraft**, o botão de modo de tela e a chave de tema Papel / Modelo.

- **Papel** são linhas escuras sobre uma folha clara. **Modelo** são linhas claras sobre um fundo escuro. As cores do esboço seguem o tema.
- {{ui:Configurações}} (a engrenagem, ou {{key:Mod+,}}) tem uma aba {{ui:PartCraft}}: qual botão do mouse gira a vista, a roda ou o trackpad, e as relações ao esboçar. Veja [Configurações do PartCraft](topic:settings).
- O botão de modo de tela, ou {{key:Ctrl+Shift+F}}, percorre normal, tela cheia e tela cheia com as barras ocultas. Com as barras ocultas, mova o ponteiro para a borda superior (ou toque ali) para trazê-las de volta. {{key:Esc}} volta ao normal. Essa tecla é {{key:Ctrl+Shift+F}} também em um Mac, não ⌘.

## A barra de ferramentas

A barra de ferramentas é agrupada. {{ui:Arquivo}}, {{ui:Editar}} e {{ui:Exibir}} vêm primeiro, depois o seletor de {{ui:Ambiente}}, depois as ferramentas do ambiente em que você está: as ferramentas de outro ambiente não aparecem. Em um layout com linhas de ferramentas, Arquivo, Editar, Exibir e Ambiente ficam na primeira linha e as ferramentas do ambiente na segunda. A tabela abaixo é das ferramentas do Projeto. A barra de ferramentas muda com o que você está fazendo:

| Grupo | Botões | Mostrado |
|---|---|---|
| Arquivo | {{ui:Novo}}, {{ui:Abrir}}, {{ui:Salvar}}, {{ui:Exportar}} (um menu) | Sempre |
| Esboço | {{ui:Esboço}} | Quando nenhum esboço está aberto |
| Esboço | {{ui:Sair}}, {{ui:Linha}}, {{ui:Retângulo}}, {{ui:Círculo}}, {{ui:Arco}}, {{ui:Ponto}}, {{ui:Linha de centro}}, {{ui:Arredondamento}}, {{ui:Cota}}, {{ui:Construção}} | Somente enquanto um esboço está aberto |
| Recursos | {{ui:Extrudar}}, {{ui:Recortar}}, {{ui:Revolução}}, {{ui:Furo}}, {{ui:Linear}}, {{ui:Circular}}, {{ui:Espelhar}}, {{ui:Arredondamento}}, {{ui:Chanfro}}, {{ui:Casca}}, {{ui:Mais}} (um menu: Corte por revolução, Plano, Eixo, Ponto, Varredura, Loft, Saída) | Na peça, não enquanto um esboço ou o desenho está aberto. Arredondamento e Chanfro funcionam em arestas retas entre duas faces planas; Casca e Saída em faces planas. Varredura e Loft ainda não foram implementados nesta versão (precisam de um kernel exato); clicar em um deles diz isso |
| Recursos | {{ui:Concluir}} | Somente enquanto você escolhe arestas ou faces para um arredondamento, chanfro, casca ou saída |
| Desenho | {{ui:Desenho}} | Na peça (utilizável quando a peça tem um sólido) |
| Desenho | {{ui:Referência}}, {{ui:Quadro}}, {{ui:Acabamento}}, {{ui:Detalhe}}, {{ui:PDF}}, {{ui:Voltar}} | Somente na folha de desenho |
| Montagem | {{ui:Montagem}} | Na peça (utilizável quando a peça tem um sólido) |
| Montagem | {{ui:Adicionar cópia}}, {{ui:Inserir}}, {{ui:Junta}}, {{ui:Colisão}}, {{ui:Editar peça}}, {{ui:Fechar}} | Somente em uma montagem |
| Montagem | {{ui:Voltar}} | Enquanto você edita uma peça a partir de uma montagem |
| Editar | {{ui:Desfazer}}, {{ui:Refazer}}, {{ui:Copiar}}, {{ui:Colar}}, {{ui:Mais}} (um menu: Recortar, Copiar, Colar, Colar no mesmo local, Duplicar, Excluir, Selecionar tudo, Limpar seleção) | Sempre; cada item atua sobre o esboço, o histórico ou a montagem em que você está |
| Exibir | {{ui:Ajustar}}, {{ui:Normal a}}, {{ui:Vistas}} (um menu: Medir, Propriedades de massa, Corte, Saída, Zebra, Curvatura, {{ui:Planos base}}, depois Isométrica, Frontal, Traseira, Superior, Inferior, Direita, Esquerda) | Sempre |

Passe o mouse sobre um botão para ver o que ele faz e a sua tecla. Um botão desativado não pode ser usado agora: por exemplo, os botões de recurso enquanto um esboço está aberto, ou {{ui:Junta}} antes que a montagem tenha duas peças.

O menu {{ui:Mais}} do grupo Editar lista cada ação de edição com a sua tecla. Sobre o que copiar e colar atuam depende de onde você está; veja [Copiar, colar e duplicar](topic:copy-paste). A dica de um item desativado diz por que ele não pode atuar agora.

O menu {{ui:Exportar}} contém {{ui:STL, para impressão 3D}}, {{ui:3MF, para impressão 3D}}, {{ui:STEP AP242 (sólido exato)}}, {{ui:STEP AP214 (sólido exato)}}, {{ui:STEP (facetado, kernel de malha)}}, {{ui:STEP AP214 (facetado, kernel de malha)}}, {{ui:DXF do esboço ou da face plana}} e {{ui:Desenho (PDF): vistas, corte, detalhe, GD&T}}. Os itens STEP exatos gravam faces redondas em suas superfícies verdadeiras; os facetados as gravam como facetas planas.

## O histórico (à esquerda)

O painel à esquerda é o histórico de recursos da peça, a lista que o PartCraft reconstrói de cima para baixo.

- O título é o nome da peça ("Peça1" até você renomeá-la).
- **Plano frontal**, **Plano superior** e **Plano direito** vêm primeiro. Clique em um para selecioná-lo; ele fica destacado na vista.
- Abaixo deles estão os seus recursos, na ordem em que foram feitos. Um esboço que um recurso usa fica recuado sob esse recurso.
- Uma marca no extremo direito de uma linha informa o estado dela:

| Marca | Significado |
|---|---|
| (nenhuma) | Construído, e o esboço está totalmente definido |
| − | Um esboço subdefinido (ainda pode se mover) |
| + | Um esboço sobredefinido |
| ⚠ | Construído, com um aviso (passe o mouse para ler) |
| ⚠ erro | O recurso falhou. Passe o mouse para ver por quê, ou clique nele |
| ⚠ não construído | O recurso precisa de outro que falhou ou está desligado |
| desligado | Suprimido |

- Cada recurso mostra o seu número principal depois do nome, como "25 mm" para uma Extrusão ou "Ø6.6 passante" para um furo. Clique duplo no número, ou pressione {{key:F2}} na linha, para alterá-lo ali mesmo. Veja [Alterar tamanhos](topic:change-sizes).
- Clique em um recurso para editá-lo à direita. Clique duplo em um esboço para abri-lo.
- Ao reverter, uma linha **Barra de reversão · avançar** aparece na lista. Os recursos abaixo dela ficam cinza e não são construídos.
- Com uma linha em foco, {{key:Up}} e {{key:Down}} movem entre as linhas, e {{key:Alt+Up}} / {{key:Alt+Down}} movem o próprio recurso, onde o histórico permite.

Em uma montagem, o mesmo painel lista **Peças** (a primeira é marcada como "fixa") e **Juntas**.

### Dados da peça

Sob o histórico, a caixa **Peça** lista o **Volume**, a **Área superficial**, o **Tamanho (X × Y × Z)**, os **Furos passantes**, os **Corpos**, os **Triângulos**, o número de **Recursos** e quantos estão **Falhando**. Volumes e áreas são do sólido facetado construído pelo kernel de malha, um pouco abaixo do valor verdadeiro em formas redondas (veja [Recursos e suas opções](topic:features)).

Em uma montagem, a caixa tem o título **Montagem**: Peças, Instâncias, Juntas, Não unidas e Interferência.

## A vista 3D (no meio)

A vista mostra o sólido, os planos base e qualquer esboço ainda não usado por um recurso.

Os planos base são desenhados por inteiro enquanto a peça está vazia. Quando ela tem um sólido, eles recuam: desenhados tênues, para não cobrir a peça, e os cliques passam por eles até a peça. Eles voltam por inteiro enquanto você escolhe onde esboçar ({{ui:Esboço}} com nada escolhido) e quando você seleciona um deles no histórico. {{ui:Vistas}} › {{ui:Planos base}} os oculta por completo; eles continuam aparecendo enquanto você escolhe onde esboçar. O PartCraft lembra dessa escolha.

- Arraste para girar a peça, arraste com o botão direito ou do meio para mover, e role a roda para aproximar no ponteiro. Detalhes em [Teclas e mouse](topic:keyboard).
- Passe o mouse sobre uma face, aresta ou plano para vê-lo ser destacado. Clique para escolher. Faces são destacadas por inteiro e arestas são desenhadas e escolhidas por inteiro. {{key:Shift}}+clique reúne várias arestas ou faces. Elas permanecem marcadas.
- O cubo de vista no canto superior direito gira com a peça: clique em uma face, aresta ou canto para olhar dali, arraste-o para girar, e o botão de casa volta ao início. Veja [O cubo de vista](topic:view-cube).
- Uma Extrusão selecionada mostra uma seta laranja na sua face final, e uma Revolução uma seta curva na extremidade da volta: arraste-a para alterar a profundidade ou o ângulo, ou digite na caixa ao lado. Veja [Alterar tamanhos](topic:change-sizes#arraste-na-vista).
- Quando uma peça está vazia, uma caixa com o título **Iniciar uma peça** lista os primeiros passos.
- Solte um arquivo `.partcraft.json` ou `.partcraft-asm.json` em qualquer lugar da vista para abri-lo. Um arquivo `.step`, `.stp`, `.stl`, `.obj`, `.3mf` ou `.3dm` solto ali abre como um corpo sólido.

### Enquanto escolhe arestas ou faces

Depois de {{ui:Arredondamento}}, {{ui:Chanfro}} ou {{ui:Casca}} sem nada escolhido (ou {{ui:Escolher arestas}} em um desses recursos), a peça aparece como era antes desse recurso. Clique em arestas ou faces para adicioná-las ou removê-las; as marcas mostram o que está incluído. {{ui:Concluir}} ou {{key:Esc}} termina. Veja [Arredondar, biselar e oco](topic:fillet-chamfer-shell).

### Na folha de desenho

{{ui:Desenho}} substitui a vista 3D pela folha de desenho A3. A roda aproxima, arrastar com o botão direito ou do meio move, e {{key:F}} ajusta. Veja [Fazer um desenho](topic:drawing-pdf).

### Enquanto um esboço está aberto

A vista gira para ficar de frente para o plano do esboço e uma camada de esboço 2D aparece por cima. A peça mostra somente os recursos feitos antes deste esboço. Uma faixa no canto superior esquerdo mostra o chip de estado do esboço ("Totalmente definido", "Subdefinido · 3 graus de liberdade" e assim por diante) e o seu nome, como "Esboço2 em uma face de Extrusão1".

## O painel de propriedades (à direita)

O painel da direita mostra o que estiver selecionado, e o seu título o identifica:

- **Peça** (nada selecionado): o **Nome** da peça e a configuração **Curvas**.
- Um plano: um botão {{ui:Esboçar nele}}.
- Uma **Face**: seu tipo (Face plana, Cilindro com seu raio e eixo, Cone, Esfera ou Toro), sua área, qual recurso a criou, e, para uma face plana, {{ui:Esboço nesta face}}, {{ui:Normal a}}, {{ui:Exportar face como DXF}}, {{ui:Extrudar a partir dela}}, {{ui:Cortar nela}} e {{ui:Furo aqui}} (veja [Puxar ou empurrar uma face inteira](topic:extrude-and-cut#puxar-ou-empurrar-uma-face-inteira)).
- Uma **Aresta**: seu tipo (reta, um círculo com seu centro e raio, ou uma curva), seu comprimento e as duas faces entre as quais ela fica (como "face final de Extrusão1 e lateral de Extrusão1"), com botões {{ui:Arredondamento}} e {{ui:Chanfro}}.
- Várias arestas ou faces escolhidas com {{key:Shift}}: quantas são, com {{ui:Arredondamento}} e {{ui:Chanfro}} para arestas, e {{ui:Limpar}}.
- Um recurso: seus números e opções, as cotas do seu esboço, depois {{ui:Suprimir}}, {{ui:Reverter até aqui}}, {{ui:Mover para cima}}, {{ui:Mover para baixo}}, {{ui:Excluir}} e o seu **Nome**.
- Um esboço aberto: seu estado, as relações que você pode adicionar à seleção, a lista de relações e cotas, **Adicionar por coordenadas**, e {{ui:Sair do esboço}}, {{ui:Ajustar}} e {{ui:Exportar como DXF}}.
- Na folha de desenho: as configurações de corte e detalhe, ou o símbolo GD&T selecionado.
- Em uma montagem: a montagem, a peça selecionada ou a junta selecionada.

Cada caixa de número tem efeito quando você pressiona {{key:Enter}} ou {{key:Tab}}, ou clica fora. A peça é reconstruída de imediato; não há botão OK. Use {{key:Mod+Z}} para voltar.

## A barra de status (embaixo)

- À esquerda, as coordenadas do ponteiro no esboço (somente enquanto um esboço está aberto).
- No meio, mensagens: o que fazer a seguir, e por que algo foi recusado. Leia-a quando nada parecer acontecer.
- Perto da direita, o chip do kernel: sempre "Kernel de malha" nesta versão. Passe o mouse sobre ele para saber o que isso significa. Veja [O kernel de malha](topic:solid-kernels).
- À direita, um chip: "Reconstruindo…" enquanto a peça é reconstruída, depois "Reconstruído em … ms" quando tudo está bem, ou "1 recurso falhando". Em uma montagem, diz "Posicionado em … ms" ou conta os problemas de juntas.

Veja também [Iniciar um manual no Illustrate](topic:illustrate): o ambiente que faz manuais de montagem a partir das suas peças e montagens.

## Em uma tela estreita

Até 760 pixels de largura, como em um celular, a vista mantém a tela: a barra de ferramentas é uma linha que rola para os lados, e os painéis abrem como folhas a partir de uma barra na parte inferior. {{ui:Ferramentas}} oculta a barra de ferramentas, e {{ui:Mover}} a coloca na parte inferior. Veja [Trackpad, toque e telas pequenas](topic:trackpad-and-touch).

---
title: Teclas e mouse
summary: Todo atalho de teclado e ação de mouse do PartCraft, agrupados por onde funcionam: em todo lugar, copiar e colar, na peça, na vista 3D, em um esboço, no histórico e em uma montagem.
keywords: teclado, atalhos, teclas de atalho, teclas, mouse, orbitar, girar, mover a vista, zoom, roda, clique direito, desfazer, refazer, salvar, abrir, escape, excluir, alt seta, copiar, colar, recortar, duplicar, selecionar tudo, botão do meio
from: e92c84bf
---

As teclas não fazem nada enquanto você digita em uma caixa de um painel, exceto {{key:Mod+S}} e {{key:Mod+O}}, que sempre funcionam. As teclas de letra funcionam sem modificador.

Notas gerais sobre teclas no navegador e em teclados sem teclas de função: [Teclas, mouses e trackpads](common:keys).

## Em todo lugar

| Tecla | Ação |
|---|---|
| {{key:Mod+S}} | Salvar a peça (em uma montagem: a montagem). Fecha antes um esboço aberto |
| {{key:Mod+O}} | Abrir um arquivo de peça ou montagem (pergunta antes se há alterações não salvas) |
| {{key:Mod+Z}} | Desfazer |
| {{key:Mod+Y}} ou {{key:Mod+Shift+Z}} | Refazer |
| {{key:F1}} | Abrir ou fechar esta ajuda (também {{ui:Ajuda}} na barra do aplicativo). {{key:Esc}} também a fecha. Em muitos notebooks e teclados Mac, segure Fn |
| {{key:Ctrl+Shift+F}} | Modo de tela: normal, tela cheia, tela cheia com as barras ocultas. Control também em um Mac, não ⌘ |
| {{key:Esc}} | Sair da tela cheia (quando estiver em tela cheia) |
| {{key:Mod+,}} | Configurações, incluindo a aba PartCraft (veja [Configurações do PartCraft](topic:settings)) |

Em uma caixa de número de um painel, {{key:Mod+Z}} é o desfazer de texto do próprio navegador. Na caixa de número sobre uma cota de esboço, ele desfaz no PartCraft.

O menu Arquivo (e o menu Ajuda dos estilos de menu) também contém {{ui:Sobre o PartCraft}}, que mostra a versão e a edição em uso, um link para a página do aplicativo e um botão {{ui:Relatar um problema}}; a paleta de comandos também o encontra.

## Copiar, colar e duplicar

Elas atuam sobre onde você está trabalhando: a geometria selecionada em um esboço aberto, o recurso selecionado no histórico, ou a peça selecionada em uma montagem. Detalhes em [Copiar, colar e duplicar](topic:copy-paste).

| Tecla | Ação |
|---|---|
| {{key:Mod+C}} | Copiar a seleção |
| {{key:Mod+X}} | Recortar: copiar, depois excluir |
| {{key:Mod+V}} | Colar. Em um esboço, a cópia segue o ponteiro: clique onde ela deve ir |
| {{key:Mod+Shift+V}} | Colar no lugar: mesmas coordenadas (em uma montagem, o mesmo lugar) |
| {{key:Mod+D}} | Duplicar: copiar e colar em uma única etapa, sem alterar a área de transferência |
| {{key:Mod+A}} | Selecionar tudo (em um esboço) |
| {{key:Esc}} | Desmarcar tudo (e cancelar uma colagem que segue o ponteiro) |

Em uma caixa de número, essas teclas copiam e colam texto como de costume. Texto selecionado em um painel é copiado pelo próprio navegador.

## Na peça (sem esboço aberto)

| Tecla | Ação |
|---|---|
| {{key:S}} | Esboçar no plano ou face plana selecionada; sem nada escolhido, escolha onde clicando |
| {{key:F}} | Ajustar a peça na vista |
| {{key:M}} | Medir, em todos os ambientes e em uma montagem; {{key:Esc}} limpa as escolhas, {{key:Esc}} de novo fecha (veja [Medir distâncias, ângulos e massa](topic:measure)) |
| {{key:X}} | Vista de corte ligada ou desligada, em todos os ambientes e em uma montagem; {{key:Esc}} a fecha (veja [Ver o interior com uma vista de corte](topic:section-view)) |
| {{key:Delete}} | Excluir o recurso selecionado (pergunta se outros o usam) |
| {{key:0}} … {{key:9}}, {{key:.}} | Com um recurso selecionado: digite o seu número principal (a profundidade de uma Extrusão, o diâmetro de um Furo, a quantidade de um padrão, o raio de um arredondamento …), depois {{key:Enter}}. {{key:Esc}} mantém o antigo |
| {{key:Backspace}} | Excluir o recurso selecionado, quando há um selecionado |
| {{key:Esc}} | Parar de escolher um plano de esboço, ou limpar a seleção (incluindo arestas ou faces escolhidas com {{key:Shift}}) |

## Na vista 3D

Clique primeiro na vista para que ela tenha o foco do teclado.

| Tecla | Ação |
|---|---|
| {{key:Left}} {{key:Right}} {{key:Up}} {{key:Down}} | Girar a vista 15 graus |
| {{key:Shift+Left}} e as outras setas | Mover a vista |
| {{key:Plus}} ou {{key:=}} | Aproximar |
| {{key:Minus}} | Afastar |

| Mouse | Ação |
|---|---|
| Arrastar com o botão esquerdo | Girar (orbitar) a vista |
| Arrastar com o botão direito ou do meio | Mover a vista |
| {{key:Shift}}, {{key:Ctrl}} ou ⌘ mantidos enquanto arrasta com o botão esquerdo | Mover a vista |
| Girar a roda | Aproximar no ponteiro (afastando-se de você aproxima) |
| Deslizar dois dedos em um trackpad | Girar a vista; com {{key:Shift}}, mover. Pinça aproxima. Definido por **Rolagem** nas [configurações do PartCraft](topic:settings) |

Com **Girar a vista: botão do meio** nas [configurações do PartCraft](topic:settings), o botão do meio gira a vista, {{key:Shift}} com o botão do meio ou o botão direito move a vista, e o botão esquerdo só escolhe.

| Clique | Escolhe uma face (ela fica destacada inteira), uma aresta ou um plano |
|---|---|
| {{key:Shift}}+clique em uma aresta ou face | Reúne várias arestas ou faces |
| Clique em um espaço vazio | Limpa a escolha |

## Ao escolher arestas ou faces para um arredondamento, chanfro ou casca

| Tecla ou mouse | Ação |
|---|---|
| Clique em uma aresta ou face | Adiciona, ou remove se já estiver |
| {{key:Esc}} ou {{key:Enter}} | Termina a escolha (igual a {{ui:Concluir}}) |
| {{key:F}} | Ajustar |
| Teclas de seta, com a vista em foco | Girar; com {{key:Shift}}, mover |

## Na folha de desenho

| Tecla | Ação |
|---|---|
| {{key:F}} | Ajustar a folha |
| {{key:Plus}} / {{key:Minus}} | Aproximar / afastar (com a folha em foco) |
| {{key:Shift+Left}} e as outras setas | Mover (com a folha em foco) |
| {{key:Left}} {{key:Right}} {{key:Up}} {{key:Down}} | Deslocar 1 mm o símbolo GD&T selecionado |
| {{key:Delete}} ou {{key:Backspace}} | Excluir o símbolo selecionado |
| {{key:Esc}} | Parar de posicionar um símbolo; senão desmarcar; senão voltar ao modelo |

| Mouse | Ação |
|---|---|
| Clicar em uma vista, com Referência, Quadro, Acabamento ou Detalhe escolhido | Posicionar ali (encaixa na linha mais próxima) |
| Clicar em um símbolo | Selecioná-lo |
| Arrastar um símbolo | Movê-lo (a linha de chamada permanece no seu ponto) |
| Girar a roda | Aproximar no ponteiro |
| Arrastar com o botão direito ou do meio | Mover a vista |

## Em um esboço

| Tecla | Ação |
|---|---|
| {{key:L}} | Linha |
| {{key:R}} | Retângulo |
| {{key:C}} | Círculo |
| {{key:A}} | Arco (centro, início, fim) |
| {{key:P}} | Ponto |
| {{key:N}} | Linha de centro |
| {{key:F}} | Arredondar um canto |
| {{key:D}} | Cota |
| {{key:B}} | Spline (pontos de ajuste) |
| {{key:T}} | Aparar |
| {{key:E}} | Estender |
| {{key:O}} | Deslocar ({{key:B}} durante o deslocamento: os dois lados) |
| {{key:M}} | Espelhar |
| {{key:S}} | Selecionar |
| {{key:Q}} | Alterna as curvas selecionadas entre construção e normal |
| {{key:Enter}} | Termina uma cadeia de linhas ou uma spline |
| {{key:Delete}} ou {{key:Backspace}} | Excluir a seleção |
| {{key:Mod+A}} | Selecionar tudo no esboço |
| {{key:Mod+C}} / {{key:Mod+X}} / {{key:Mod+V}} | Copiar, recortar, colar geometria (a colagem segue o ponteiro) |
| {{key:Mod+Shift+V}} | Colar nas mesmas coordenadas |
| {{key:Mod+D}} | Duplicar a seleção e posicioná-la com um clique |
| {{key:Esc}} | Voltar um passo: cancela a caixa de número ou uma colagem, encerra a cadeia de linhas, volta a Selecionar, limpa a seleção e, por fim, fecha o esboço |

| Mouse | Ação |
|---|---|
| Clique | Coloca pontos com uma ferramenta de desenho; seleciona com Selecionar |
| {{key:Shift}}+clique | Adiciona à seleção ou retira dela ({{key:Ctrl}}+clique no Windows e Linux, ⌘+clique em um Mac, faça o mesmo) |
| Arrastar em um espaço vazio (Selecionar) | Janela: seleciona tudo que está totalmente dentro |
| Arrastar um ponto, linha ou borda de círculo (Selecionar) | Move-o; as relações se mantêm |
| Arrastar o número de uma cota (Selecionar) | Move o rótulo |
| Clique duplo em uma cota | Altera o valor |
| Clique duplo ou clique direito enquanto desenha linhas | Encerra a cadeia |
| Arrastar com o botão direito ou do meio | Mover a vista |
| Girar a roda | Aproximar no ponteiro |

### Na caixa de número

| Tecla | Ação |
|---|---|
| {{key:Enter}} | Aplicar o valor |
| {{key:Esc}} | Fechar sem alterar |

Clicar fora também aplica o valor.

## No histórico

| Tecla | Ação |
|---|---|
| {{key:Tab}} | Chegar à lista |
| {{key:Up}} / {{key:Down}} | Mover entre as linhas |
| {{key:Enter}} ou {{key:Space}} | Selecionar a linha |
| {{key:Alt+Up}} / {{key:Alt+Down}} | Mover o recurso selecionado para cima ou para baixo, onde o histórico permite |
| {{key:F2}} | Alterar o número principal do recurso na sua linha; {{key:Enter}} o define, {{key:Esc}} mantém o antigo |

| Mouse | Ação |
|---|---|
| Clique | Seleciona um plano ou recurso |
| Clique duplo em um esboço | Abre-o |
| Clique duplo no número de um recurso | Altera-o na linha |

## Em uma montagem

| Tecla | Ação |
|---|---|
| {{key:J}} | Inicia uma junta: depois clique em uma face plana em cada uma de duas peças |
| {{key:F}} | Ajustar |
| {{key:Esc}} | Cancela a junta iniciada, ou limpa a seleção |
| {{key:Delete}} | Remove a peça ou junta selecionada |
| {{key:Backspace}} | Remove a peça ou junta selecionada |
| {{key:Mod+Z}} / {{key:Mod+Y}} | Desfazer e refazer na lista própria da montagem |
| {{key:Mod+D}} | Duplica a peça selecionada (mesma peça, ao lado das outras) |
| {{key:Mod+C}}, depois {{key:Mod+V}} ou {{key:Mod+Shift+V}} | Copia uma peça, cola-a ao lado das outras ou no mesmo lugar |

Mouse na vista: igual à vista 3D acima. Clique em uma peça para selecioná-la. Clique duplo em uma peça na lista para editá-la.

## No ambiente Script

| Tecla | Ação |
|---|---|
| {{key:F5}} | Executar o script (no editor, no painel ou na vista) |
| {{key:Mod+Enter}} | Executar as linhas selecionadas, ou a linha onde está o cursor |
| {{key:Tab}} / {{key:Shift+Tab}} | Recuar / desrecuar as linhas selecionadas. Para sair do editor com o teclado, pressione {{key:Esc}}, depois {{key:Tab}} |
| {{key:Mod+/}} | Comentar as linhas selecionadas, ou descomentá-las |
| {{key:Mod+F}} / {{key:Mod+H}} | Localizar / localizar e substituir no script; {{key:Enter}} ou {{key:F3}} próxima ocorrência, {{key:Shift+Enter}} ou {{key:Shift+F3}} anterior, {{key:Esc}} fecha |
| {{key:Mod+Shift+[}} / {{key:Mod+Shift+]}} | Dobrar / desdobrar o bloco onde está o cursor (uma função, if, for, while … end) |
| {{key:Mod+Space}} | Listar completações para o nome que você está digitando (também abre após duas letras); {{key:Up}} / {{key:Down}} escolhem, {{key:Enter}} ou {{key:Tab}} aceita uma, {{key:Esc}} fecha |
| {{key:Enter}} na linha sob o console | Executa essa instrução; {{key:Up}} e {{key:Down}} trazem de volta as anteriores |
| {{key:F}} | Ajustar a vista ao que os scripts mostram |

Veja [Escrever e executar scripts](topic:craftscript).

## Atalhos que o navegador pode usar

- {{key:Mod+Y}} no Safari pode abrir o histórico: use {{key:Mod+Shift+Z}} para refazer.
- {{key:Mod+D}} é a tecla de favoritos do navegador: o PartCraft a usa enquanto o aplicativo tem o foco, e a deixa livre enquanto você digita em uma caixa.
- {{key:F11}} e {{key:Mod+Plus}} / {{key:Mod+Minus}} são a tela cheia e o zoom de página do navegador, não do PartCraft. Use {{key:Ctrl+Shift+F}} para tela cheia e a roda para o modelo.
- Teclas de função em muitos notebooks e Macs precisam da tecla Fn: pressione Fn+{{key:F1}} para ajuda, ou use o botão {{ui:Ajuda}}.

Gestos de toque e trackpad: [Trackpad, toque e telas pequenas](topic:trackpad-and-touch).

## Onde fica o Mover

Mover fica no menu {{ui:Mais}} do grupo Recursos como {{ui:Mover corpo}}, na caixa {{ui:Mover}} onde você digita ΔX, ΔY e ΔZ, e como setas {{ui:Arrastar para mover}} na peça.

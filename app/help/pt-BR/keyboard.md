---
title: Teclado e mouse
summary: Cada atalho de teclado e ação de mouse do PartCraft, agrupados por onde funcionam: em qualquer lugar, copiar e colar, na peça, na vista 3D, em um esboço, no histórico e em uma montagem.
keywords: teclado, atalhos, teclas de atalho, teclas, mouse, orbitar, girar, pan, zoom, roda, clique direito, desfazer, refazer, salvar, abrir, escape, excluir, alt seta, copiar, colar, recortar, duplicar, selecionar tudo, botão do meio
from: 32b89957
---

As teclas não fazem nada enquanto você digita em uma caixa de um painel, exceto {{key:Mod+S}} e {{key:Mod+O}}, que sempre funcionam. Teclas de letra funcionam sem modificador.

Notas gerais sobre teclas no navegador e em teclados sem teclas de função: [Teclas, mouses e trackpads](common:keys).

## Em qualquer lugar

| Tecla | Ação |
|---|---|
| {{key:Mod+S}} | Salva a peça (em uma montagem: a montagem). Fecha antes um esboço aberto |
| {{key:Mod+O}} | Abre um arquivo de peça ou montagem (pergunta antes se houver alterações não salvas) |
| {{key:Mod+Z}} | Desfazer |
| {{key:Mod+Y}} ou {{key:Mod+Shift+Z}} | Refazer |
| {{key:F1}} | Abre ou fecha esta ajuda (também {{ui:Ajuda}} na barra do aplicativo). {{key:Esc}} também a fecha. Em muitos notebooks e teclados Mac, segure Fn |
| {{key:Ctrl+Shift+F}} | Modo de tela: normal, tela cheia, tela cheia com as barras ocultas. Control também no Mac, não ⌘ |
| {{key:Esc}} | Sai da tela cheia (quando estiver nela) |
| {{key:Mod+,}} | Configurações, incluindo a aba PartCraft (veja [Configurações do PartCraft](topic:settings)) |

Em uma caixa numérica de um painel, {{key:Mod+Z}} é o desfazer de texto do próprio navegador. Na caixa numérica de uma cota de esboço, ele desfaz no PartCraft.

O menu Arquivo (e o menu Ajuda dos estilos de menu) também traz {{ui:Sobre o PartCraft}}, que mostra a versão e a edição que você está usando, um link para a página do aplicativo e um botão {{ui:Relatar um problema}}; a paleta de comandos também o encontra.

## Copiar, colar e duplicar

Elas agem sobre o que você está editando: a geometria selecionada em um esboço aberto, o recurso selecionado no histórico, ou a peça selecionada em uma montagem. Detalhes em [Copiar, colar e duplicar](topic:copy-paste).

| Tecla | Ação |
|---|---|
| {{key:Mod+C}} | Copia a seleção |
| {{key:Mod+X}} | Recorta: copia e depois exclui |
| {{key:Mod+V}} | Cola. Em um esboço a cópia segue o ponteiro: clique onde ela deve ir |
| {{key:Mod+Shift+V}} | Colar no mesmo lugar: mesmas coordenadas (em uma montagem, o mesmo lugar) |
| {{key:Mod+D}} | Duplicar: copia e cola em uma só etapa, sem alterar a área de transferência |
| {{key:Mod+A}} | Seleciona tudo (em um esboço) |
| {{key:Esc}} | Desmarca tudo (e cancela uma colagem que segue o ponteiro) |

Em uma caixa numérica, essas teclas copiam e colam texto como de costume. Texto selecionado em um painel é copiado pelo navegador.

## Na peça (sem esboço aberto)

| Tecla | Ação |
|---|---|
| {{key:S}} | Esboço no plano ou face plana selecionado; sem nada escolhido, escolha onde clicando |
| {{key:F}} | Ajusta a peça na vista |
| {{key:M}} | Medir, em todos os ambientes e em uma montagem; {{key:Esc}} limpa as seleções, outro {{key:Esc}} fecha (veja [Medir distâncias, ângulos e massa](topic:measure)) |
| {{key:X}} | Vista em corte ligada ou desligada, em todos os ambientes e em uma montagem; {{key:Esc}} fecha (veja [Ver o interior com uma vista em corte](topic:section-view)) |
| {{key:Delete}} | Exclui o recurso selecionado (pergunta se outros o usam) |
| {{key:0}} … {{key:9}}, {{key:.}} | Com um recurso selecionado: digite o seu número principal (a profundidade de uma Extrusão, o diâmetro de um Furo, a quantidade de um padrão, o raio de um arredondamento …), depois {{key:Enter}}. {{key:Esc}} mantém o antigo |
| {{key:Backspace}} | Exclui o recurso selecionado, quando um está selecionado |
| {{key:Esc}} | Para de escolher um plano de esboço, ou limpa a seleção (incluindo arestas ou faces selecionadas com {{key:Shift}}) |
| {{key:Shift+F}} | Filtro de seleção: percorre faces, arestas, pontos, corpos, itens de esboço e volta a tudo. {{key:Shift+Alt+F}} o desliga. Veja [Filtro de seleção](topic:selection-filter) |
| {{key:Shift+M}} | Com o menu de marcação ativado nas Configurações: abre o anel de comandos no ponteiro, na vista 3D e em um esboço. As teclas de seta percorrem o anel, {{key:Enter}} executa, {{key:Esc}} fecha. Veja [Menu de marcação](topic:marking-menu) |
| {{key:Shift+L}} | Lista tudo sob o ponteiro, mostra o que está oculto e permite selecioná-lo (ou mantenha o botão esquerdo parado por meio segundo). Veja [Escolher o que está oculto](topic:clarify-selection) |

## Na vista 3D

Clique primeiro na vista para que ela tenha o foco do teclado.

| Tecla | Ação |
|---|---|
| {{key:Left}} {{key:Right}} {{key:Up}} {{key:Down}} | Gira a vista 15 graus |
| {{key:Shift+Left}} e as outras setas | Pan |
| {{key:Plus}} ou {{key:=}} | Aproxima |
| {{key:Minus}} | Afasta |

| Mouse | Ação |
|---|---|
| Arrastar com o botão esquerdo | Gira (orbita) a vista |
| Arrastar com o botão direito ou do meio | Pan |
| {{key:Shift}}, {{key:Ctrl}} ou ⌘ mantidos ao arrastar com o botão esquerdo | Pan |
| Girar a roda | Zoom no ponteiro (afastando-se de você, aproxima) |
| Deslizar com dois dedos no trackpad | Gira a vista; com {{key:Shift}}, faz pan. Pinça dá zoom. Definido por **Rolagem** em [Configurações do PartCraft](topic:settings) |

Com **Girar a vista: Botão do meio** em [Configurações do PartCraft](topic:settings), o botão do meio gira a vista, {{key:Shift}} com o botão do meio ou o botão direito faz pan, e o botão esquerdo apenas seleciona.
| Clique | Seleciona uma face (ela fica destacada inteira), uma aresta ou um plano |
| {{key:Shift}}+clique em uma aresta ou face | Reúne várias arestas ou faces |
| Clique em um espaço vazio | Limpa a seleção |

## Ao selecionar arestas ou faces para um arredondamento, chanfro ou casca

| Tecla ou mouse | Ação |
|---|---|
| Clique em uma aresta ou face | Adiciona, ou remove se já estiver na seleção |
| {{key:Esc}} ou {{key:Enter}} | Termina a seleção (igual a {{ui:Concluir}}) |
| {{key:F}} | Ajustar |
| Teclas de seta, com a vista em foco | Gira; com {{key:Shift}}, faz pan |

## Na folha de desenho

| Tecla | Ação |
|---|---|
| {{key:F}} | Ajusta a folha |
| {{key:Plus}} / {{key:Minus}} | Zoom (com a folha em foco) |
| {{key:Shift+Left}} e as outras setas | Pan (com a folha em foco) |
| {{key:Left}} {{key:Right}} {{key:Up}} {{key:Down}} | Desloca o símbolo de GD&T selecionado 1 mm |
| {{key:Delete}} ou {{key:Backspace}} | Exclui o símbolo selecionado |
| {{key:Esc}} | Para de colocar um símbolo; senão desmarca; senão volta ao modelo |

| Mouse | Ação |
|---|---|
| Clique em uma vista, com Datum, Quadro, Acabamento ou Detalhe escolhido | Coloca ali (encaixa na linha mais próxima) |
| Clique em um símbolo | Seleciona-o |
| Arrastar um símbolo | Move-o (a linha de chamada permanece no seu ponto) |
| Girar a roda | Zoom no ponteiro |
| Arrastar com o botão direito ou do meio | Pan |

## Em um esboço

| Tecla | Ação |
|---|---|
| {{key:L}} | Linha |
| {{key:R}} | Retângulo |
| {{key:C}} | Círculo |
| {{key:A}} | Arco (centro, início, fim) |
| {{key:P}} | Ponto |
| {{key:N}} | Linha de centro |
| {{key:F}} | Arredonda um canto |
| {{key:D}} | Cota |
| {{key:B}} | Spline (pontos de ajuste) |
| {{key:T}} | Aparar |
| {{key:E}} | Estender |
| {{key:O}} | Deslocar ({{key:B}} durante o deslocamento: nos dois lados) |
| {{key:M}} | Espelhar |
| {{key:S}} | Selecionar |
| {{key:Q}} | Alterna as curvas selecionadas entre construção e normal |
| {{key:Enter}} | Termina uma sequência de linhas ou uma spline |
| {{key:Delete}} ou {{key:Backspace}} | Exclui a seleção |
| {{key:Mod+A}} | Seleciona tudo no esboço |
| {{key:Mod+C}} / {{key:Mod+X}} / {{key:Mod+V}} | Copia, recorta, cola geometria (a colagem segue o ponteiro) |
| {{key:Mod+Shift+V}} | Cola nas mesmas coordenadas |
| {{key:Mod+D}} | Duplica a seleção e a posiciona com um clique |
| {{key:Esc}} | Volta um passo: cancela a caixa numérica ou uma colagem, termina a sequência de linhas, volta a Selecionar, limpa a seleção, depois fecha o esboço |

| Mouse | Ação |
|---|---|
| Clique | Coloca pontos com uma ferramenta de desenho; seleciona com Selecionar |
| {{key:Shift}}+clique | Adiciona à seleção ou a retira ({{key:Ctrl}}+clique no Windows e Linux, ⌘+clique no Mac, faz o mesmo) |
| Arrastar em um espaço vazio (Selecionar) | Janela: seleciona tudo o que estiver totalmente dentro dela |
| Arrastar um ponto, linha ou borda de círculo (Selecionar) | Move-o; as relações se mantêm |
| Arrastar o número de uma cota (Selecionar) | Move o rótulo |
| Clique duplo em uma cota | Altera o seu valor |
| Clique duplo ou clique direito enquanto desenha linhas | Termina a sequência |
| Arrastar com o botão direito ou do meio | Pan |
| Girar a roda | Zoom no ponteiro |

### Na caixa numérica

| Tecla | Ação |
|---|---|
| {{key:Enter}} | Aplica o valor |
| {{key:Esc}} | Fecha sem alterar |

Clicar fora também aplica o valor.

## Na lista do histórico

| Tecla | Ação |
|---|---|
| {{key:Tab}} | Chega à lista |
| {{key:Up}} / {{key:Down}} | Move entre as linhas |
| {{key:Enter}} ou {{key:Space}} | Seleciona a linha |
| {{key:Alt+Up}} / {{key:Alt+Down}} | Move o recurso selecionado para cima ou para baixo, quando o histórico permitir |
| {{key:F2}} | Altera o número principal do recurso na sua linha; {{key:Enter}} o define, {{key:Esc}} mantém o antigo |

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
| {{key:Mod+D}} | Duplica a peça selecionada (a mesma peça, ao lado das outras) |
| {{key:Mod+C}}, depois {{key:Mod+V}} ou {{key:Mod+Shift+V}} | Copia uma peça, cola-a ao lado das outras ou no mesmo lugar |

Mouse na vista: como na vista 3D acima. Clique em uma peça para selecioná-la. Clique duplo em uma peça na lista para editá-la.

## No ambiente Script

| Tecla | Ação |
|---|---|
| {{key:F5}} | Executa o script (no editor, no painel ou na vista) |
| {{key:Mod+Enter}} | Executa as linhas selecionadas, ou a linha onde está o cursor |
| {{key:Tab}} / {{key:Shift+Tab}} | Aumenta / diminui o recuo das linhas selecionadas. Para sair do editor pelo teclado, pressione {{key:Esc}} e depois {{key:Tab}} |
| {{key:Mod+/}} | Comenta as linhas selecionadas, ou tira o comentário delas |
| {{key:Mod+F}} / {{key:Mod+H}} | Localizar / localizar e substituir no script; {{key:Enter}} ou {{key:F3}} vai à próxima ocorrência, {{key:Shift+Enter}} ou {{key:Shift+F3}} à anterior, {{key:Esc}} fecha |
| {{key:Mod+Shift+[}} / {{key:Mod+Shift+]}} | Recolhe / expande o bloco onde está o cursor (uma função, if, for, while … end) |
| {{key:Mod+Space}} | Lista completações para o nome que você está digitando (abre também depois de duas letras); {{key:Up}} / {{key:Down}} escolhem, {{key:Enter}} ou {{key:Tab}} aceitam uma, {{key:Esc}} fecha |
| {{key:Enter}} na linha abaixo do console | Executa essa instrução; {{key:Up}} e {{key:Down}} trazem as anteriores |
| {{key:F}} | Ajusta a vista ao que os scripts mostram |

Veja [Escrever e executar scripts](topic:craftscript).

## Atalhos que o navegador pode usar

- {{key:Mod+Y}} no Safari pode abrir o histórico: use {{key:Mod+Shift+Z}} para refazer.
- {{key:Mod+D}} é a tecla de favoritos do navegador: o PartCraft a usa enquanto o aplicativo tem o foco, e a deixa de lado enquanto você digita em uma caixa.
- {{key:F11}} e {{key:Mod+Plus}} / {{key:Mod+Minus}} são a tela cheia e o zoom da página do navegador, não do PartCraft. Use {{key:Ctrl+Shift+F}} para tela cheia e a roda para o modelo.
- Teclas de função em muitos notebooks e Macs precisam da tecla Fn: pressione Fn+{{key:F1}} para a ajuda, ou use o botão {{ui:Ajuda}}.

Gestos de toque e trackpad: [Trackpad, toque e telas pequenas](topic:trackpad-and-touch).

## Onde fica Mover

Mover fica no menu {{ui:Mais}} do grupo Recursos, como {{ui:Mover corpo}}, na caixa {{ui:Mover}} onde você digita ΔX, ΔY e ΔZ, e como setas {{ui:Arrastar para mover}} na peça.

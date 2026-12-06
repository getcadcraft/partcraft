---
title: Escrever e executar scripts (ambiente Script)
summary: O ambiente Script passo a passo: escreva um script em CraftScript ou Lua, execute-o com F5, leia o console, guarde resultados nas variáveis para o próximo script, mostre malhas, campos e gráficos, interrompa uma execução e salve scripts com a peça.
keywords: script, programação de scripts, script durante a modelagem, destacar, segunda tela, segundo monitor, param, params, parâmetros em scripts, CraftScript, Lua, código, programa, editor, console, REPL, linha de comando, executar, F5, executar seleção, parar, variáveis, ambiente, gráfico, campo, malha, legenda, subjanela, análise, automação, matriz, numérico
from: 9d927f68
---

**Prévia.** Os scripts são novidade do PartCraft 0.3 e estão em prévia: a linguagem, a biblioteca e a forma como os scripts são salvos ainda podem mudar, e scripts escritos agora podem precisar de pequenas edições depois. Diga-nos o que quebrar.

O ambiente Script executa seus próprios cálculos junto da peça: somas pequenas, análises completas, ou os scripts da [biblioteca de análises](topic:craftscript-library). Os scripts são escritos em **CraftScript** (uma linguagem de matrizes bem parecida com o MATLAB, veja [A linguagem CraftScript](topic:craftscript-language)), em **Lua** (veja [Scripts em Lua](topic:craftscript-lua)) ou em **Python** (veja [Scripts em Python](topic:craftscript-python)).

Escolha **Script** na caixa **Ambiente** da barra de ferramentas, depois de Arquivo, Editar e Exibir. A peça não é alterada. O painel da direita vira o painel de script (mais largo que o normal; arraste a borda para mudar o tamanho, ou mova-o para uma segunda tela pelo seu menu {{ui:⋯}}, veja [Organizar os painéis](common:arrange-panels)).

## Escrever scripts enquanto modela

Você não precisa sair do ambiente Projeto para escrever um script. No Projeto, a aba {{ui:Script}} do painel da direita tem o mesmo editor, console, variáveis e biblioteca, com os mesmos scripts. A árvore de recursos e a vista continuam funcionando: clique em um recurso para selecioná-lo, clique duplo em um esboço para editá-lo, gire a vista, depois volte para a aba {{ui:Script}} e pressione {{key:F5}}.

O que um script **mostra** (malhas, campos, gráficos, tabelas) não é desenhado sobre o seu modelo no Projeto: o console informa isso, e o ambiente Script mostra tudo quando você o abre.

{{ui:Destacar}}, ao lado de {{ui:Executar}}, move o painel inteiro para uma janela própria, por exemplo em uma segunda tela, para que o editor e a vista completa fiquem lado a lado. {{ui:Devolver}} o acopla de novo. Veja [Organizar os painéis](common:arrange-panels).

## Execute seu primeiro script

1. Digite no editor, por exemplo:

   ```
   x = linspace(0, 2*pi, 50);
   y = sin(x);
   plot(x, y, 'title', 'Uma senoide')
   disp(max(y))
   ```

2. Pressione {{key:F5}} (ou {{ui:Executar}}). O console sob o editor mostra o que o script imprimiu e "Concluído em … s". O gráfico aparece nas **subjanelas** ao longo da parte inferior da vista 3D.
3. Uma linha sem ponto e vírgula imprime o seu valor, como no MATLAB: `a = 3` imprime `a = 3`; `a = 3;` não imprime nada.
4. Para executar só parte de um script, selecione as linhas e pressione {{key:Mod+Enter}} ({{ui:Seleção}}). Com nada selecionado, executa a linha onde está o cursor.
5. A linha no fim do console (depois de `>>`) executa uma instrução a cada vez que você pressiona {{key:Enter}}. {{key:Up}} e {{key:Down}} trazem de volta linhas anteriores.

## Localizar, dobrar e completar

- **Localizar e substituir.** Pressione {{key:Mod+F}} (ou {{key:Mod+H}} para substituir também). Uma barra abre acima do código: digite o que procurar; as ocorrências ficam destacadas e a contagem mostra onde você está. Os botões ao lado da caixa respeitam maiúsculas (**Aa**), buscam somente palavras inteiras (**P**) e usam expressão regular (**.\***; na substituição, `$1` devolve o que o primeiro grupo capturou). {{ui:Substituir}} troca a ocorrência atual, {{ui:Todas}} troca todas as ocorrências como uma etapa de {{key:Mod+Z}}.
- **Dobramento.** Clique no ▾ ao lado de um número de linha, ou pressione {{key:Mod+Shift+[}} com o cursor em uma linha `function`, `if`, `for`, `while`, `switch` ou `try` (Lua: `function`, `do`, `if`, `repeat`), para recolher suas linhas internas; a linha informa quantas são. ▸ ou {{key:Mod+Shift+]}} as abre de novo. Dobrar só oculta linhas: Executar, Salvar, copiar e os números de linha ainda contam todas as linhas, e digitar em uma linha dobrada a abre primeiro.
- **Completar.** Digite duas letras de um nome, ou pressione {{key:Mod+Space}}: uma lista mostra as variáveis que você tem, as funções da linguagem (com seus argumentos), palavras-chave e nomes já usados no script. Escolha com as setas e pressione {{key:Enter}} ou {{key:Tab}}.

## Quando algo dá errado

- Um erro nomeia o problema e sua linha: a linha fica marcada em vermelho no editor, e **Linha n** no console leva você até ela.
- Um laço que nunca termina: pressione {{ui:Parar}} (barra de ferramentas ou painel). O script para na hora; as variáveis mantêm os valores que tinham antes dessa execução.
- Toda execução também tem um limite de passos (2 bilhões por padrão; altere em **Opções de execução** no painel). Uma execução que o ultrapassa para com uma mensagem.

## As variáveis passam de um script para outro

Toda variável de nível superior que um script cria aparece na aba **Variáveis** (nome, tipo, tamanho, menor e maior valor) e permanece lá para o próximo script, em qualquer linguagem. É assim que um script gera a malha, o seguinte resolve, e um terceiro plota.

- Clique em uma variável para exibi-la: malhas, campos e modelos na vista 3D, arranjos como tabela (mais um gráfico de linha para um vetor ou um mapa de cores para uma matriz) nas subjanelas.
- {{ui:Salvar como JSON}}, {{ui:Salvar como CSV}} (uma tabela de números) e {{ui:Salvar como HDF5}} baixam a variável; {{ui:Excluir}} a remove; {{ui:Limpar tudo}} esvazia o ambiente de trabalho.
- Marque **Salvar as variáveis com a peça** para mantê-las no arquivo da peça (até 32 MB; maiores ficam só para esta visita). Ao abrir essa peça, o painel oferece carregá-las.

## Malhas, campos e gráficos

- `show(m)` desenha uma malha; `show(f)` colore um campo na sua malha com uma legenda. A lista **Exibidos** no canto superior esquerdo da vista oculta ({{ui:olho}}) ou remove cada item, e oculta ou mostra a própria peça. Sob a legenda, digite um intervalo (**De**, **até**) ou pressione {{ui:Auto}}; um campo vetorial ou de tensão também oferece qual componente mostrar.
- `show(f, 'deform', u, 'scale', 50)` desenha a malha deslocada por um campo de deslocamento `u`, ampliado 50 vezes (sem `scale`, cerca de 8 % do tamanho do modelo).
- Clique em uma malha exibida: o nó mais próximo, o elemento e os valores do campo ali aparecem nas subjanelas (**Escolhido**).
- `plot`, `imagesc` e `table` põem um gráfico de linha, um mapa de cores de um arranjo 2D ou uma tabela nas subjanelas. Um gráfico com o mesmo `'id'` (ou título) de um anterior o substitui, então um laço pode atualizar um único gráfico de convergência; `'append', true` acrescenta uma curva a ele. {{ui:Limpar}} esvazia as subjanelas; a seta as recolhe.
- Com dois ou mais gráficos, {{ui:Lado a lado}} mostra todos de uma vez (os seis mais novos); clicar na aba de uma tabela ou imagem mostra só aquela novamente.
- Todo gráfico tem {{ui:PNG}}, {{ui:SVG}} e {{ui:CSV}} abaixo. PNG e SVG o imprimem sobre branco nas cores do papel, qualquer que seja o tema (PNG de 1600 × 1000 pixels; SVG escala sem perder nitidez); CSV guarda seus números com todos os dígitos: uma coluna de x e uma coluna por curva quando as curvas compartilham x, caso contrário uma linha por ponto com o nome da curva.
- {{key:F}} ou {{ui:Ajustar}} ajusta a vista ao que está exibido.

## Arquivos

- {{ui:Abrir}} no grupo Script (ou solte arquivos na vista ou no painel): arquivos `.craft`, `.lua` e `.py` abrem como novos scripts (não são executados); arquivos de dados (STL, OBJ, CSV, JSON, NPY, HDF5) são carregados nas variáveis com o nome do arquivo.
- {{ui:Salvar}} no grupo Script baixa o script atual como arquivo.
- {{ui:Novo}} no grupo Script (ou {{ui:+}} ao lado das abas) inicia outro script. Clique duplo em uma aba para renomeá-la; seu {{ui:×}} a remove (você pode desfazer isso).

## Ler os parâmetros da peça

Um script lê os parâmetros da peça (veja [Controlar uma peça com parâmetros](topic:parameters)) pelo nome:

```
w = param('width');     % o valor de um parâmetro, em mm (ou graus, ou um número puro)
p = params();           % todos eles, como struct: p.width, p.height
```

Em Lua e Python são `cs.param('width')` e `cs.params()`. Scripts só leem parâmetros: altere-os na aba {{ui:Parâmetros}}. Sob a aba do script, uma linha lista os parâmetros que ele lê com `param('…')` e marca qualquer um que a peça não tenha; a aba {{ui:Parâmetros}} lista o script sob cada um. Um nome montado durante a execução, como `param(name)`, não é listado.

## Os scripts são salvos na peça

Todo script das abas é mantido na peça, então {{ui:Salvar}} no grupo Arquivo os salva junto, e as alterações nele podem ser desfeitas. Abrir uma peça **nunca executa seus scripts**: o console informa quantos ela carrega, e eles só rodam quando você pressiona Executar. Uma peça de outra pessoa pode conter qualquer script: leia-o antes de executar. Os scripts rodam em segundo plano neste computador, sem acesso à rede, e não podem tocar na página.

## Exemplos para copiar

Os exemplos da biblioteca (example_cantilever, example_capacitor, example_channel) também estão em [github.com/getcadcraft/examples](https://github.com/getcadcraft/examples), cada um com o que deve imprimir e uma imagem da execução concluída, ao lado de rotinas LISP para o CadCraft e receitas para a linha de comando.

## Relacionados

- [A linguagem CraftScript](topic:craftscript-language)
- [Scripts em Lua](topic:craftscript-lua)
- [Scripts em Python](topic:craftscript-python)
- [A biblioteca de análises](topic:craftscript-library)
- [Escrever sua própria análise](topic:craftscript-own-analysis)

---
title: Primeiros passos com o PartCraft
summary: O que o PartCraft faz hoje, o que o seu navegador precisa e uma primeira peça em dez minutos, do esboço ao arquivo salvo.
keywords: início, primeira execução, início rápido, introdução, tutorial, primeira peça, chapa, paramétrico, modelador de peças
from: 15ba743c
---

O PartCraft é o aplicativo de peças e montagens paramétricas da família CadCraft. Você desenha um esboço 2D, o amarra com relações e cotas, transforma-o em um sólido com recursos como extrusão, revolução e furo, e altera qualquer número depois: a peça é reconstruída a partir do seu histórico. As peças então vão para montagens, onde juntas as posicionam e permitem verificar o movimento.

O que esta versão faz:

| Tarefa | O que você obtém |
|---|---|
| Esboços | Linhas, retângulos, círculos, arcos, pontos e linhas de centro, com relações e cotas, e um estado ao vivo: subdefinido, totalmente definido ou sobredefinido |
| Recursos sólidos | Extrusão, corte, revolução, corte por revolução, furos simples e rebaixados, padrões linear e circular, espelho, arredondamentos e chanfros em arestas retas entre faces planas, e cascas e saídas em faces planas. Varreduras, lofts e os outros recursos que precisam de um kernel exato ainda não foram implementados nesta versão: veja [O que ainda não foi implementado](topic:not-built-yet) |
| Histórico | Edite os números de qualquer recurso, suprima, reverta, reordene e exclua, com desfazer |
| Montagens | Peças unidas por juntas rígidas, de revolução e deslizantes, uma verificação de colisão e uma verificação de movimento |
| Desenhos | Uma ou mais folhas com vistas frontal, superior, direita e isométrica, cortes, detalhes, vistas auxiliares, de quebra e de planificação que você pode mover, dimensões gerais, referências, quadros de controle de forma e símbolos de acabamento superficial, exportados como PDF |
| Arquivos | Seus próprios arquivos de peça e montagem; STL, 3MF, STEP exato, DXF e PDF na saída |

Tudo roda no seu navegador, no seu computador. **Nada é enviado.** Veja [Arquivos: abrir, salvar e exportar](topic:files) para saber onde ficam os arquivos.

## O que você precisa

- Um Chrome, Edge, Firefox ou Safari atual com **WebGL** (gráficos 3D) e **WebAssembly** ativados. Ambos vêm ativados por padrão. A geometria sólida é construída por um kernel de malha WebAssembly que carrega com o aplicativo: veja [O kernel de malha](topic:solid-kernels).
- Um mouse é o mais fácil. Um trackpad funciona, e telas sensíveis ao toque funcionam para visualizar e para esboços simples: veja [Trackpad, toque e telas pequenas](topic:trackpad-and-touch).
- Uma tela com pelo menos 1280 pixels de largura mostra a barra de ferramentas inteira em uma linha. Janelas mais estreitas rolam a barra de ferramentas para os lados; em um celular, os painéis abrem como folhas a partir de uma barra na parte inferior.

Mais sobre navegadores: [Navegadores e computadores](common:browsers).

:::note
O PartCraft roda no navegador, e no desktop dentro do CadCraft Studio. O salvamento na nuvem ainda não está disponível: você abre peças do seu computador e as salva de volta nele como arquivos.
:::

## Abrir o PartCraft

1. Abra o PartCraft.
2. Aguarde enquanto a tela diz "Carregando o kernel de sólidos…". Isso leva um momento na primeira vez.
3. Você vê uma vista 3D vazia com três planos base, o histórico à esquerda ("Peça1", depois Plano frontal, Plano superior, Plano direito) e uma caixa na vista com o título "Iniciar uma peça".
4. O chip perto do canto direito da barra de status diz "Kernel de malha": o PartCraft constrói cada peça com o kernel de malha nesta versão, então as faces redondas são facetas planas. Você pode começar a modelar imediatamente.

Se a vista disser que o navegador não consegue mostrar 3D, ou que o kernel não carregou, veja [Solução de problemas](topic:troubleshooting).

## Sua primeira peça: uma placa com furo

Você vai fazer uma placa de 60 × 40 mm, com 10 mm de espessura, com um furo passante de 6 mm. As unidades são milímetros.

### Esboce o contorno

1. Clique em **Plano frontal** no histórico à esquerda. O plano fica destacado na vista.
2. Escolha {{ui:Esboço}} na barra de ferramentas, ou pressione {{key:S}}. A vista gira para olhar o plano de frente, e a ferramenta Linha fica ativa.
3. Pressione {{key:R}} para a ferramenta Retângulo.
4. Mova o ponteiro sobre a origem (o pequeno círculo vermelho com uma cruz). Um pequeno quadrado mostra que ele encaixa. Clique.
5. Mova para cima e para a direita e clique de novo. Você tem um retângulo. Suas linhas estão azuis: azul significa que ainda podem se mover.

### Dê os tamanhos

1. Pressione {{key:D}} para a ferramenta Cota.
2. Clique na linha de cima, depois clique um pouco acima dela. Uma caixa de número abre com o comprimento atual.
3. Digite `60` e pressione {{key:Enter}}. O retângulo passa a ter 60 mm de largura.
4. Clique na linha da esquerda, depois clique um pouco à esquerda dela. Digite `40` e pressione {{key:Enter}}.

O chip no canto superior esquerdo da vista agora diz **Totalmente definido** e as linhas viram tinta (preto no tema Papel, claro no tema Modelo). Cada ponto e cada tamanho estão fixos.

:::tip
Se você começou o retângulo longe da origem, o chip ainda diz "Subdefinido · 2 graus de liberdade". Pressione {{key:S}} para Selecionar, clique em um canto, {{key:Shift}}+clique na origem, depois escolha {{ui:• Coincidente}} no painel da direita.
:::

### Extrude

1. Escolha {{ui:Sair}} na barra de ferramentas, ou pressione {{key:Esc}} até o esboço fechar (geralmente duas vezes).
2. Escolha {{ui:Extrudar}}. Um sólido de 10 mm aparece. "Extrusão1" é adicionado ao histórico, com "Esboço1" recuado abaixo dele.
3. O painel da direita mostra as configurações da extrusão. Para mudar a espessura, digite um novo número em **Profundidade (mm)** e pressione {{key:Enter}} ou {{key:Tab}}. A peça é reconstruída de imediato.

### Adicione o furo

1. Clique na grande face plana da frente da placa (a extremidade da extrusão). A face inteira fica destacada e o painel da direita diz **Face**.
2. Escolha {{ui:Esboço nesta face}} no painel da direita.
3. Pressione {{key:P}} para a ferramenta Ponto e clique perto do meio da face.
4. Escolha {{ui:Sair}}.
5. Escolha {{ui:Furo}}. Um furo de 6 mm atravessa a placa. Altere **Diâmetro (mm)** no painel da direita, se quiser.

A caixa **Peça** no canto inferior esquerdo agora mostra um volume, uma área superficial, o tamanho (60 × 40 × 10 mm) e "Furos passantes: 1".

### Salve

1. Pressione {{key:Mod+S}} ou escolha {{ui:Salvar}}.
2. Seu navegador baixa `Peca1.partcraft.json` para a pasta de downloads. O arquivo guarda o histórico inteiro: abra-o de novo com {{ui:Abrir}} para continuar editando.

Para renomear a peça antes, clique em um espaço vazio da vista para que nada esteja selecionado, e digite um novo **Nome** no painel da direita.

## Próximos passos

- [Desenhe seu primeiro esboço](topic:sketch-basics) e [Definir totalmente um esboço com relações e cotas](topic:relations-dimensions) explicam o esboçador com calma.
- [Alterar uma peça pelo seu histórico](topic:edit-history) mostra como editar o que você construiu.
- [Arredondar, biselar e oco](topic:fillet-chamfer-shell) e [Fazer um desenho](topic:drawing-pdf) finalizam a peça. [O que ainda não foi implementado](topic:not-built-yet) lista o que esta versão não faz, como varreduras e lofts.
- [Vindo de outro modelador paramétrico](topic:coming-from) lista os hábitos que funcionam de forma diferente aqui.
- [Teclas e mouse](topic:keyboard) é a lista completa de atalhos.
- [Usando esta ajuda](common:help).

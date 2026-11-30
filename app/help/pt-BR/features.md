---
title: Recursos e suas opções
summary: Cada recurso da barra de ferramentas com suas configurações, padrões e limites, de extrusão a arredondamento, casca e sólidos STEP importados, as ações que todo recurso compartilha e as configurações da peça.
keywords: recursos, não implementado, extrusão, corte, revolução, corte por revolução, furo, rebaixo, padrão linear, padrão circular, espelho, arredondamento, chanfro, casca, importar, opções, padrões, configurações, resolução, curvas, facetas, suprimir, reversão
from: 0e21d0aa
---

Os recursos aparecem no histórico na ordem em que foram feitos, e são reconstruídos de cima para baixo. Cada um recebe o nome do seu tipo com um número: Esboço1, Extrusão1, Revolução1, Furo1, PadrãoLin1, PadrãoCirc1, Espelho1, Arredondamento1, Chanfro1, Casca1, Importado1.

O PartCraft constrói cada recurso com o kernel de malha. Arredondamento e Chanfro funcionam em arestas retas entre duas faces planas, e Casca abre faces planas. Sólidos importados precisam de um kernel exato, que esta versão não tem: eles ainda não são construídos, e a seção abaixo descreve como uma peça feita em uma versão anterior os mantém. Veja [O kernel de malha](topic:solid-kernels) e [O que ainda não foi implementado](topic:not-built-yet).

## Esboço

| Configuração | Observações |
|---|---|
| Plano | Plano Frontal, Superior ou Direito, ou uma face plana. Mostrado, não alterado: para mover um esboço, faça um novo |
| Estado | Totalmente definido, Subdefinido (com os graus de liberdade), Sobredefinido, ou Vazio |
| Geometria, Relações | Quantas curvas, pontos e relações |
| Cotas de dirigidas | Cada cota do esboço, editável |

Botões: {{ui:Editar esboço}}, {{ui:Exportar como DXF}}.

## Extrudar e Recortar

{{ui:Extrudar}} e {{ui:Recortar}} criam o mesmo recurso, começando com configurações diferentes.

| Configuração | Opções | Extrudar começa em | Recortar começa em |
|---|---|---|---|
| Operação | Saliência (adiciona material), Corte (remove material), Interseção (mantém a sobreposição), Novo corpo (ainda não implementado nesta versão) | Saliência | Corte |
| Fim | Cego (uma profundidade), Plano médio (nos dois sentidos), Através de tudo | Cego | Através de tudo |
| Profundidade (mm) | Acima de 0, até 1.000.000 | 10 | 10 |
| Inverter o sentido | Desligado / ligado | Desligado | Desligado |

- Perfil: cada laço fechado de linhas, círculos e arcos sólidos no esboço. Laços dentro de laços são furos.
- Através de tudo funciona somente em cortes. Ele atravessa a peça inteira do lado escolhido.
- Um corte entra no material, para longe do lado externo do plano do esboço; Inverter o inverte.

## Revolução e corte por revolução

| Configuração | Opções | Padrão |
|---|---|---|
| Operação | Saliência, Corte | Saliência ({{ui:Revolução}}), Corte ({{ui:Mais}} › {{ui:Corte por revolução}}) |
| Ângulo (°) | Acima de 0, até 360 | 360 |
| Eixo | Primeira linha de centro, qualquer linha ou linha de centro do esboço, ou um recurso de eixo situado no plano do esboço | Primeira linha de centro |

- O perfil deve permanecer de um lado do eixo. Ele pode tocá-lo.
- O eixo de uma revolução pode ser usado por Padrões circulares e por juntas de montagem.

## Furo

| Configuração | Opções | Padrão |
|---|---|---|
| Tipo | Simples, Rebaixado | Simples |
| Diâmetro (mm) | Acima de 0 | 6 |
| Através de tudo | Ligado / desligado | Ligado |
| Profundidade (mm) | Quando Através de tudo está desligado | 10 |
| Rebaixo ⌀ | Mais largo que o furo | 11 |
| Profundidade do rebaixo | Mais raso que um furo cego | 6 |
| Inverter o sentido | Desligado / ligado | Desligado |

- Um furo em cada ponto solto do esboço (pontos feitos com a ferramenta Ponto). O painel mostra quantos são.
- Os furos são perfurados perpendiculares ao plano do esboço, para dentro do material.
- O eixo de cada furo pode ser usado por juntas de montagem ("Furo1, furo 2").

## Padrão linear

| Configuração | Opções | Padrão |
|---|---|---|
| Recursos a copiar | Quaisquer recursos sólidos acima dele | O recurso selecionado, senão o último recurso sólido |
| Direção | Eixo X, eixo Y, eixo Z; uma linha de um esboço anterior; o eixo de uma revolução; uma aresta escolhida | Eixo X (ou a aresta escolhida ao adicioná-lo) |
| Espaçamento (mm) | Qualquer número | 20 |
| Quantidade | 1 a 1000, incluindo o original | 3 |
| Inverter o sentido | Desligado / ligado | Desligado |

## Padrão circular

| Configuração | Opções | Padrão |
|---|---|---|
| Recursos a copiar | Como no Linear | Como no Linear |
| Eixo | Como para Direção acima | O eixo da última revolução, senão o eixo Y (ou a aresta escolhida) |
| Ângulo (°) | Acima de 0, até 360. 360 espaça as cópias igualmente ao redor; menos as espalha pelo ângulo | 360 |
| Quantidade | 1 a 1000, incluindo o original | 6 |
| Inverter o sentido | Desligado / ligado | Desligado |

## Espelho

| Configuração | Opções | Padrão |
|---|---|---|
| Espelhar | O corpo inteiro (como construído até agora), ou recursos escolhidos | O recurso selecionado, senão o corpo inteiro |
| Plano de espelho | Plano Frontal, Superior ou Direito; uma face plana | Plano Direito, ou a face plana escolhida ao adicioná-lo |

## Arredondamento e Chanfro

Nesta versão, o kernel de malha os constrói em arestas retas entre duas faces planas (cantos externos ou internos), com um raio. Uma aresta arredondada diz "Arredondamento: nesta versão somente arestas retas entre duas faces planas (o kernel de malha as constrói). Arredonde ou bisele arestas curvas no esboço."; onde arestas arredondadas se encontram em um canto, elas são chanfradas em meia-esquadria, e o recurso avisa "Arredondamento pelo kernel de malha: onde arestas arredondadas se encontram, são chanfradas em meia-esquadria, não mescladas." Todos os tipos de chanfro (distância igual, duas distâncias, distância e ângulo, com **Inverter lados**) funcionam. Veja [Arredondar, biselar e oco](topic:fillet-chamfer-shell).

| Configuração | Opções | Padrão |
|---|---|---|
| Raio (mm) (Arredondamento) | Acima de 0 | 2 |
| Distância (mm) (Chanfro) | Acima de 0, a mesma nas duas faces | 1 |
| Arestas | As arestas escolhidas, cada uma listada pelas duas faces que une ("face final de Extrusão1 × lateral de Extrusão1"), com **Remover** | As arestas escolhidas ao adicioná-lo |

- Escolha as arestas antes de escolher o botão ({{key:Shift}}+clique para várias), ou escolha-o sem nada escolhido e clique nas arestas depois.
- {{ui:Escolher arestas}} (ou clique duplo no recurso) altera as arestas.
- As arestas são mantidas pelas duas faces que unem, então sobrevivem a mudanças de tamanho anteriores.

## Casca

O kernel de malha a constrói. Somente faces planas podem ser abertas ("Casca: nesta versão abre somente faces planas (o kernel de malha a constrói)."); paredes de espessuras diferentes ainda não são construídas. Veja [Arredondar, biselar e oco](topic:fillet-chamfer-shell).

| Configuração | Opções | Padrão |
|---|---|---|
| Parede (mm) | Acima de 0 | 2 |
| Paredes crescem para fora (as faces permanecem por dentro) | Desligado: paredes vão para dentro. Ligado: paredes vão para fora | Desligado |
| Faces abertas | As faces removidas, pelo menos uma, com **Remover** | As faces escolhidas ao adicioná-lo |

{{ui:Escolher faces}} altera as faces abertas.

## Sólido importado

Feito ao abrir um arquivo STEP, STL, OBJ ou 3MF: um corpo sólido de triângulos sem histórico próprio ([Abrir um arquivo STEP](topic:import-step), [Abrir um STL, OBJ ou 3MF](topic:open-meshes)). Ele mostra o arquivo de origem e o que a importação reparou; **Unidades no arquivo**, **Eixo para cima no arquivo** e **Usar para** continuam editáveis. Um sólido STEP importado por uma versão anterior que tinha o kernel exato permanece no histórico marcado como não implementado; abra o arquivo STEP de novo para trazê-lo como triângulos.

| Configuração | Opções | Padrão |
|---|---|---|
| Eixo para cima no arquivo | Z para cima (a maioria dos CAD), Y para cima | Z para cima |

Padrões e espelhos podem copiar um sólido importado, mas não um arredondamento, chanfro ou casca.

## Recursos de complementos

Alguns complementos trazem tipos de recursos próprios. Você cria um com o botão do próprio complemento. Ele fica no histórico como qualquer outro recurso: é reconstruído com a peça, suas configurações ficam à direita, e pode ser suprimido, revertido, movido, renomeado, padronizado e excluído, com Desfazer para cada alteração. Um recurso que lê um esboço tem uma caixa **Esboço** e segue esse esboço e a face em que se apoia. O kernel de malha constrói esses recursos, então superfícies curvas são feitas de facetas planas. Com o complemento Sólidos Exatos ativo, uma peça que contém um deles é construída pelo kernel de malha, e a linha de status diz isso.

A peça guarda as configurações do recurso e a forma que ele construiu por último. Quando o complemento não está adicionado ou está desligado, a peça ainda abre, constrói e salva, e o recurso fica marcado como **complemento ausente** no histórico. Suas configurações são mostradas mas não podem ser alteradas. Você ainda pode suprimir, mover, renomear ou excluir o recurso. Se o esboço dele mudar enquanto o complemento estiver ausente, a forma guardada permanece como estava e o recurso informa que pode estar desatualizado. Adicione o complemento de novo e o recurso é construído a partir do seu esboço e das suas configurações. Um recurso feito por uma versão mais nova de um complemento é marcado como **complemento mais novo** e é tratado da mesma forma. Uma peça com esse recurso não abre em um PartCraft mais antigo, que informa que o arquivo é mais novo.

## O que todo recurso tem

Na parte inferior do painel de cada recurso:

| Botão | Faz |
|---|---|
| {{ui:Suprimir}} / {{ui:Reativar}} | Desliga ou liga. Recursos que precisam dele não são construídos enquanto estiver desligado |
| {{ui:Reverter até aqui}} | Constrói somente os recursos acima deste. Novos recursos entram na barra de reversão |
| {{ui:Mover para cima}} / {{ui:Mover para baixo}} | Reordena, quando nada do que ele usa ficaria abaixo dele. Desativado, com o motivo, caso contrário |
| {{ui:Excluir}} | Exclui-o e, (depois de perguntar), cada recurso que o usa |
| Nome | Renomeia (até 60 caracteres) |

Recursos com um esboço também listam **Cotas do esboço**, editáveis no próprio lugar.

## Estados no histórico

| Estado | Mostrado como | Significado |
|---|---|---|
| Construído | Normal | Tudo certo |
| Aviso | ⚠ | Construído, com algo a verificar: "Sobredefinido: 1 relação não é necessária." ou "Não resta nada da peça depois disto." |
| Erro | ⚠ erro, vermelho | Não pôde ser construído; a mensagem diz por quê |
| Não construído | ⚠ não construído | Precisa de um recurso que falhou, está suprimido ou revertido, ou precisa de um kernel exato, que esta versão não tem ("Varredura: ainda não implementada. …") |
| Suprimido | desligado | Desligado |
| Revertido | cinza, abaixo da barra de reversão | Não construído até você avançar |

## Configurações da peça

Clique em um espaço vazio para que nada esteja selecionado. O painel da direita mostra **Peça**:

- **Nome**: o nome da peça, usado nos nomes de arquivo e na legenda do desenho (até 120 caracteres).
- **Curvas**: veja abaixo.

### Resolução das curvas

O kernel de malha constrói o sólido a partir de facetas planas, então a vista, STL, 3MF, STEP facetado, o volume e as vistas do desenho seguem **Curvas**: quantas facetas por volta completa.

| Configuração | Facetas por volta | Volume de uma forma redonda |
|---|---|---|
| Grossa (32 por volta) | 32 | Cerca de 0,64 % abaixo do valor verdadeiro |
| Normal (64 por volta) | 64 | Cerca de 0,16 % abaixo (o padrão) |
| Fina (128 por volta) | 128 | Cerca de 0,04 % abaixo |
| Muito fina (256 por volta) | 256 | Cerca de 0,01 % abaixo |

Curvas mais finas geram exportações e vistas mais suaves, e reconstruções mais lentas. A configuração é salva no arquivo da peça.

## Ainda não implementado

Arredondamentos de raio variável, arredondamentos e chanfros em arestas redondas, cascas abrindo faces curvas, saída em faces curvas, varredura, loft, nervura, sólidos STEP com faces curvas exatas, novos corpos, conicidades, "até" uma face ou vértice, e referências nas faces e arestas do sólido precisam de um kernel exato, que esta versão não tem. Também não implementados: furos roscados e escareados. Veja [O que ainda não foi implementado](topic:not-built-yet).

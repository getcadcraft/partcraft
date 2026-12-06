---
title: Recursos e suas opções
summary: Todo recurso da barra de ferramentas com suas configurações, padrões e limites, de extrusão a arredondamento, casca e sólidos STEP importados, as ações que todo recurso compartilha e as configurações da peça.
keywords: recursos, não construído, extrusão, recorte, revolução, corte por revolução, furo, rebaixo, matriz linear, matriz circular, espelhar, arredondamento, chanfro, casca, importar, opções, padrões, configurações, resolução, curvas, facetas, suprimir, reverter
from: d1b4be3d
---

Os recursos são listados no histórico na ordem em que foram criados, e reconstruídos de cima para baixo. Cada um recebe o nome do seu tipo com um número: Sketch1, Extrude1, Revolve1, Hole1, LPattern1, CirPattern1, Mirror1, Fillet1, Chamfer1, Shell1, Imported1.

O PartCraft constrói todo recurso com o kernel de malha. Arredondamento e Chanfro funcionam em arestas retas entre duas faces planas, e Casca abre faces planas. Sólidos importados precisam de um kernel exato, que esta versão não tem: eles ainda não são construídos, e a seção abaixo os descreve, pois uma peça feita em uma versão anterior os mantém. Veja [O kernel de malha](topic:solid-kernels) e [O que ainda não foi implementado](topic:not-built-yet).

## Esboço

| Configuração | Observações |
|---|---|
| Plano | Plano Frontal, Superior ou Direito, ou uma face plana. Apenas mostrado, não alterado: para mover um esboço, crie um novo |
| Estado | Totalmente definido, Subdefinido (com os graus de liberdade), Superdefinido ou Vazio |
| Geometria, Relações | Quantas curvas, pontos e relações |
| Cotas de controle | Toda cota do esboço, editável |

Botões: {{ui:Editar esboço}}, {{ui:Exportar como DXF}}.

## Extrusão e Recorte

{{ui:Extrudar}} e {{ui:Recortar}} criam o mesmo recurso, começando com configurações diferentes.

| Configuração | Opções | Extrudar começa em | Recortar começa em |
|---|---|---|---|
| Operação | Saliência (adicionar material), Recortar (remover material), Interseção (manter a sobreposição), Novo corpo (precisa do complemento Exact Solids) | Saliência | Recortar |
| Fim | Cego (uma profundidade), Plano médio (nos dois sentidos), Atravessar tudo | Cego | Atravessar tudo |
| Profundidade (mm) | Acima de 0, até 1,000,000 | 10 | 10 |
| Inverter direção | Desligado / ligado | Desligado | Desligado |
| Início | A partir do plano do esboço, Deslocamento a partir do plano do esboço (Deslocamento inicial em mm, positivo no sentido do recurso), ou A partir de uma face ou plano (plano, paralelo ao esboço); a profundidade e todos os fins são medidos a partir dele | A partir do plano do esboço | A partir do plano do esboço |

- Perfil: cada laço fechado de linhas sólidas, círculos e arcos no esboço. Laços dentro de laços são furos.
- Atravessar tudo funciona apenas para recortes. Ele atinge toda a peça no lado escolhido.
- Um recorte entra no material, afastando-se do lado externo do plano do esboço; Inverter o inverte.

## Revolução e corte por revolução

| Configuração | Opções | Padrão |
|---|---|---|
| Operação | Saliência, Recortar | Saliência ({{ui:Revolução}}), Recortar ({{ui:Mais}} › {{ui:Corte por revolução}}) |
| Ângulo (°) | Acima de 0, até 360 | 360 |
| Eixo | Primeira linha de centro, qualquer linha ou linha de centro do esboço, ou um recurso de eixo no plano do esboço (com um deslocamento inicial, no plano inicial) | Primeira linha de centro |
| Início | A partir do plano do esboço, ou Deslocamento a partir dele (Deslocamento inicial em mm, positivo ao longo da normal do esboço; o perfil e o seu eixo se movem juntos) | A partir do plano do esboço |

- O perfil deve permanecer em um lado do eixo. Pode tocá-lo.
- O eixo de uma revolução pode ser usado por Matrizes circulares e por juntas de montagem.

## Furo

| Configuração | Opções | Padrão |
|---|---|---|
| Tipo | Simples, Rebaixo | Simples |
| Diâmetro (mm) | Acima de 0 | 6 |
| Atravessar tudo | Ligado / desligado | Ligado |
| Profundidade (mm) | Quando Atravessar tudo está desligado | 10 |
| ⌀ do rebaixo | Mais largo que o furo | 11 |
| Profundidade do rebaixo | Mais raso que um furo cego | 6 |
| Inverter direção | Desligado / ligado | Desligado |

- Um furo em cada ponto solto do esboço (pontos feitos com a ferramenta Ponto). O painel mostra quantos.
- Os furos são perfurados em ângulo reto com o plano do esboço, para dentro do material.
- O eixo de cada furo pode ser usado por juntas de montagem ("Hole1, hole 2").

## Matriz linear

| Configuração | Opções | Padrão |
|---|---|---|
| Recursos a copiar | Quaisquer recursos sólidos acima dele | O recurso selecionado, senão o último recurso sólido |
| Direção | Eixo X, eixo Y, eixo Z; uma linha de um esboço anterior; o eixo de uma revolução; uma aresta escolhida | Eixo X (ou a aresta escolhida quando você a adicionou) |
| Espaçamento (mm) | Qualquer número | 20 |
| Contagem | 1 a 1000, incluindo o original | 3 |
| Inverter direção | Desligado / ligado | Desligado |

## Matriz circular

| Configuração | Opções | Padrão |
|---|---|---|
| Recursos a copiar | Como em Linear | Como em Linear |
| Eixo | Como para Direção acima | O eixo da última revolução, senão o eixo Y (ou a aresta escolhida) |
| Ângulo (°) | Acima de 0, até 360. 360 espaça as cópias igualmente em volta; menos as espalha pelo ângulo | 360 |
| Contagem | 1 a 1000, incluindo o original | 6 |
| Inverter direção | Desligado / ligado | Desligado |

## Espelhar

| Configuração | Opções | Padrão |
|---|---|---|
| Espelhar | O corpo inteiro (como construído até agora), ou recursos escolhidos | O recurso selecionado, senão o corpo inteiro |
| Plano de espelhamento | Plano Frontal, Superior ou Direito; uma face plana | Plano Direito, ou a face plana escolhida quando você a adicionou |

## Arredondamento e Chanfro

Nesta versão, o kernel de malha os constrói em arestas retas entre duas faces planas (cantos externos ou internos), com um único raio. Uma aresta arredondada diz "Arredondamento: nesta versão apenas arestas retas entre duas faces planas (o kernel de malha as constrói). Arredonde ou chanfre arestas curvas no esboço."; onde arestas arredondadas se encontram em um canto, elas são chanfradas em esquadria, e o recurso avisa "Arredondamento pelo kernel de malha: onde arestas arredondadas se encontram, são chanfradas em esquadria, não mescladas." Todos os tipos de chanfro (distância igual, duas distâncias, distância e ângulo, com **Inverter lados**) funcionam. Veja [Arredondar, chanfrar e oco](topic:fillet-chamfer-shell).

| Configuração | Opções | Padrão |
|---|---|---|
| Raio (mm) (Arredondamento) | Acima de 0 | 2 |
| Distância (mm) (Chanfro) | Acima de 0, a mesma nas duas faces | 1 |
| Arestas | As arestas escolhidas, cada uma listada pelas duas faces que une ("Extrude1 end face × Extrude1 side"), com **Remover** | As arestas escolhidas quando você o adicionou |

- Escolha as arestas antes de escolher o botão ({{key:Shift}}+clique para várias), ou escolha-o sem nada selecionado e clique nas arestas depois.
- {{ui:Selecionar arestas}} (ou clique duas vezes no recurso) altera as arestas.
- As arestas são mantidas pelas duas faces que as unem, então sobrevivem a mudanças de tamanho acima.

## Casca

O kernel de malha a constrói. Apenas faces planas podem ser abertas ("Casca: nesta versão ela abre apenas faces planas (o kernel de malha a constrói)."); paredes de espessuras diferentes ainda não são construídas. Veja [Arredondar, chanfrar e oco](topic:fillet-chamfer-shell).

| Configuração | Opções | Padrão |
|---|---|---|
| Parede (mm) | Acima de 0 | 2 |
| Paredes crescem para fora (as faces ficam por dentro) | Desligado: paredes para dentro. Ligado: paredes para fora | Desligado |
| Faces abertas | As faces removidas, pelo menos uma, com **Remover** | As faces escolhidas quando você o adicionou |

{{ui:Selecionar faces}} altera as faces abertas.

## Sólido importado

Criado ao abrir um arquivo STEP, STL, OBJ ou 3MF: um corpo sólido de triângulos, sem histórico próprio ([Abrir um arquivo STEP](topic:import-step), [Abrir um STL, OBJ ou 3MF](topic:open-meshes)). Ele mostra o arquivo de origem e o que a importação reparou; **Unidades no arquivo**, **Para cima no arquivo** e **Usar para** continuam editáveis. Um sólido STEP importado por uma versão anterior que tinha o kernel exato permanece no histórico marcado como não construído; abra o arquivo STEP de novo para trazê-lo como triângulos.

| Configuração | Opções | Padrão |
|---|---|---|
| Para cima no arquivo | Z para cima (a maioria dos CAD), Y para cima | Z para cima |

Matrizes e espelhos podem copiar um sólido importado, mas não um arredondamento, chanfro ou casca.

## Hélice e Bobina

{{ui:Hélice}} é uma curva de referência (eixo, ponto inicial, raio, passo, voltas ou altura, ângulo inicial, sentido, afilamento); {{ui:Bobina}} varre um fio redondo ou um contorno esboçado em volta de uma hélice: uma mola, uma nervura ou, com **Recortar**, um sulco helicoidal. Ambos são construídos pelo kernel de malha; uma peça com bobina permanece nele quando o Exact Solids está ligado. Veja [Hélice e Bobina](topic:helix-and-coil).

## Formas prontas

{{ui:Caixa}}, {{ui:Cilindro}}, {{ui:Cone}}, {{ui:Esfera}} e {{ui:Toro}} (Recursos, Mais) criam um sólido a partir de tamanhos digitados, posicionado em um plano ou em uma face plana, sem esboço, com Adicionar, Recortar ou Interseção. Formas redondas seguem a configuração Curvas. Veja [Formas prontas](topic:ready-shapes).

## Cúpula

{{ui:Cúpula}} (Recursos, Mais) ergue uma cúpula em cada face plana escolhida a partir de uma altura digitada, ou afunda um prato com uma altura negativa; Arredondada ou de topo plano. Veja [Cúpula](topic:dome).

{{ui:Caixa e tampa}} e {{ui:Tampa a partir da abertura}} (Recursos, Mais) criam uma caixa com uma tampa que encaixa a partir de tamanhos digitados, ou uma tampa a partir da borda escolhida de uma peça aberta, como uma segunda peça ao lado dela, nos estilos plugue, tampa, ambas as paredes e plano, com encaixe justo, normal ou folgado. Veja [Caixa e tampa](topic:box-and-lid).

{{ui:Cortador a partir do contorno}} (Recursos, Mais) cria um cortador imprimível a partir dos contornos fechados de um esboço: uma parede fina com borda afiada sobre uma borda plana, com pontes que seguram formas internas, como os olhos de um rosto. Veja [Cortador a partir do contorno](topic:cutter-from-outline).

{{ui:Espaçador}}, {{ui:Clipe de encaixe}} e {{ui:Dobradiça}} (Recursos, Mais, Ferragens impressas) criam um espaçador, um clipe de encaixe em balanço com sua deformação calculada, e uma dobradiça de duas folhas (pino separado ou impressa no lugar) a partir de tamanhos digitados, como recursos que você pode editar depois. Veja [Ferragens impressas](topic:printed-hardware).

{{ui:Grade de células}} (Matriz, e o grupo da barra Recursos) preenche um contorno de esboço ou uma face plana com células redondas, quadradas, hexagonais ou em fenda, e as corta pela peça em uma só etapa, para respiros, grades e alívio de peso. Veja [Grade de células](topic:cell-grid).

## Remover detalhes

Remove faces escolhidas, ou todo furo, saliência, cavidade, arredondamento e chanfro abaixo de um tamanho, e fecha a abertura para que o sólido continue fechado. Funciona em um sólido STEP que você abriu e em suas próprias peças, e é construído pelo kernel de malha (com Exact Solids ligado, a peça recorre a ele e informa isso). Veja [Remover detalhes](topic:defeature).

## Alívio de canto

Corta um furo redondo (dogbone ou T-bone) em cada canto interno de uma cavidade ou recorte, através da sua profundidade, para que uma peça quadrada encaixe. É um recurso no histórico e acompanha a cavidade quando você a altera; para apenas a trajetória da ferramenta, use **Alívios de canto** em uma operação de Fabricação. Construído pelo kernel de malha (com Exact Solids ligado, a peça recorre a ele e informa isso). Veja [Alívio de canto](topic:corner-relief).

## Relevo

{{ui:Relevo}} (Recursos, Mais) ergue ou afunda as formas fechadas e o texto de um esboço para fora ou para dentro de uma face: projetado em uma face plana, ou envolvido em volta de um cilindro ou cone, com os comprimentos mantidos ao longo da superfície. Construído pelo kernel de malha (com Exact Solids ligado, a peça recorre a ele e informa isso). Veja [Relevo e gravação](topic:emboss).

## Engrenagens e serrilhado

{{ui:Engrenagem cilíndrica de dentes retos}}, {{ui:Engrenagem helicoidal}}, {{ui:Engrenagem de espinha de peixe}}, {{ui:Coroa dentada}} e {{ui:Cremalheira}} (Recursos, Mais) criam um sólido dentado a partir de um módulo, uma contagem de dentes e um ângulo de pressão, com dentes evolventes, folga, furo central e largura de face. {{ui:Serrilhado}} corta sulcos retos ou em losango em volta de um eixo escolhido. Construído pelo kernel de malha (com Exact Solids ligado, a peça recorre a ele e informa isso). Veja [Engrenagens e serrilhado](topic:gear-and-knurl).

## Recursos de complementos

Alguns complementos trazem tipos de recurso próprios. Você cria um pelo botão do próprio complemento. Ele fica no histórico como qualquer outro recurso: é reconstruído com a peça, suas configurações ficam à direita, e pode ser suprimido, revertido, movido, renomeado, copiado em matriz e excluído, com Desfazer para cada alteração. Um recurso que lê um esboço tem uma caixa **Esboço** e segue esse esboço e a face em que ele fica. Um recurso também pode receber **faces, arestas ou cantos** da peça como entradas: sua caixa lista o que foi escolhido, **Selecionar na vista** permite clicá-los na vista 3D (clique no botão de novo quando terminar), e **Limpar** o esvazia. O que você escolhe é lembrado pelo nome, não pela posição, então o recurso acompanha uma edição acima dele: faça a placa mais profunda e uma haste na sua aresta, ou uma saliência na sua face, se move junto. Um nome que não existe mais, por exemplo quando o recurso que criou a face é suprimido, aparece como **não encontrado** e o recurso informa isso; traga esse recurso de volta e ele encontra a aresta novamente, sem nada a escolher. Um recurso só pode usar o que um recurso anterior criou. Uma peça que contém essa entrada é salva como versão mais nova do arquivo, e o PartCraft 0.12 informa que ela é nova, em vez de descartar as escolhas. O kernel de malha constrói esses recursos, então faces curvas são feitas de facetas planas. Com o complemento Exact Solids ligado, uma peça que contém um deles é construída pelo kernel de malha, e a linha de status informa isso.

A peça mantém as configurações do recurso e a forma que ele construiu por último. Quando o complemento não está adicionado ou está desligado, a peça ainda abre, constrói e salva, e o recurso fica marcado como **complemento ausente** no histórico. Suas configurações são exibidas, mas não podem ser alteradas. Você ainda pode suprimir, mover, renomear ou excluir o recurso. Se o esboço dele mudar enquanto o complemento estiver ausente, a forma guardada permanece como estava, e o recurso informa que pode estar desatualizado. Adicione o complemento de novo e o recurso é construído a partir do seu esboço e das suas configurações. Um recurso feito por uma versão mais nova de um complemento é marcado como **complemento mais novo** e é tratado da mesma forma. Uma peça com esse tipo de recurso não abre em um PartCraft antigo, que informa que o arquivo é mais novo.

## O que todo recurso tem

Na parte inferior do painel de cada recurso:

| Botão | Faz |
|---|---|
| {{ui:Suprimir}} / {{ui:Reativar}} | Desliga ou liga. Recursos que precisam dele não são construídos enquanto estiver desligado |
| {{ui:Reverter até aqui}} | Constrói apenas os recursos acima deste. Novos recursos entram na barra de reversão |
| {{ui:Mover para cima}} / {{ui:Mover para baixo}} | Reordena, quando nada que ele usa acabaria abaixo dele. Cinza, com o motivo, caso contrário |
| {{ui:Excluir}} | Exclui, e (após perguntar) todo recurso que o usa |
| Nome | Renomeia (até 60 caracteres) |

Recursos com um esboço também listam **Cotas do esboço**, editáveis no lugar.

## Estados no histórico

| Estado | Exibido como | Significado |
|---|---|---|
| Construído | Normal | Tudo certo |
| Aviso | ⚠ | Construído, com algo a verificar: "Superdefinido: 1 relação não é necessária." ou "Não sobrou nada da peça depois deste." |
| Erro | ⚠ erro, vermelho | Não pôde ser construído; a mensagem diz por quê |
| Não construído | ⚠ não construído | Precisa de um recurso que falhou, está suprimido ou revertido, ou precisa de um kernel exato, que esta versão não tem ("Varredura: ainda não implementado. …") |
| Suprimido | desligado | Desligado |
| Revertido | cinza, abaixo da barra de reversão | Não construído até você avançar a reversão |

## Configurações da peça

Clique em espaço vazio para que nada fique selecionado. O painel direito mostra **Peça**:

- **Nome**: o nome da peça, usado nos nomes de arquivo e na legenda do desenho (até 120 caracteres).
- **Curvas**: veja abaixo.

### Resolução de curvas

O kernel de malha constrói o sólido a partir de facetas planas, então a vista, o STL, o 3MF, o STEP facetado, o volume e as vistas do desenho seguem **Curvas**: quantas facetas por volta completa.

| Configuração | Facetas por volta | Volume de uma forma redonda |
|---|---|---|
| Grossa (32 por volta) | 32 | Cerca de 0.64 % abaixo do valor real |
| Normal (64 por volta) | 64 | Cerca de 0.16 % abaixo (o padrão) |
| Fina (128 por volta) | 128 | Cerca de 0.04 % abaixo |
| Muito fina (256 por volta) | 256 | Cerca de 0.01 % abaixo |

Curvas mais finas geram exportações e vistas mais suaves, e reconstruções mais lentas. A configuração é salva no arquivo da peça.

## Ainda não implementado

Arredondamentos de raio variável, arredondamentos e chanfros em arestas redondas, cascas que abrem faces curvas, saída em faces curvas, varredura, loft, nervura, sólidos STEP com faces curvas exatas, afilamentos, e referências nas faces e arestas do sólido precisam de um kernel exato, que esta versão não tem. Também não construídos: furos com rosca e furos escareados. Veja [O que ainda não foi implementado](topic:not-built-yet).

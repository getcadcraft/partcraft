---
title: Usar o PartCraft com um assistente de IA
summary: Deixe o seu próprio assistente de IA ou script trabalhar com a peça aberta: ler os seus recursos, parâmetros e massa, alterar um parâmetro e reconstruir, rodar um script, exportar e salvar. Desligado até que você o ligue.
keywords: ia, assistente, agente, mcp, protocolo de contexto de modelo, script, automação, parâmetros, propriedades de massa, stl, step, 3mf, permissões, desconectar, atividade, pastas
from: 1642dac9
---

## O que você vai aprender

Como deixar um assistente de IA (ou um script que você escreveu) olhar a peça que você tem aberta, alterar os seus parâmetros, rodar um script e exportá-la, e como você decide o que ele pode tocar.

O PartCraft **não tem IA própria** e não envia nada para lugar nenhum. Você traz o assistente: qualquer programa que fale o Protocolo de Contexto de Modelo (MCP). O PartCraft apenas lhe dá ferramentas, e você escolhe quais.

## Ligar

1. Abra {{ui:Configurações}} (a engrenagem na barra do aplicativo, ou {{key:Mod+,}}) e vá para a aba {{ui:PartCraft}}.
2. Em {{ui:Assistentes}}, marque **Permitir que assistentes de IA e scripts usem o PartCraft**. Ele fica desligado até você fazer isso.
3. Escolha o que ele pode fazer. **Ler** já vem marcado; marque os outros só quando precisar.
4. Para deixá-lo exportar e salvar em uma pasta, escolha {{ui:Adicionar uma pasta…}} em **Pastas que ele pode usar** e escolha a pasta na caixa de diálogo do Studio.

Os assistentes se conectam pelo **CadCraft Studio** no seu computador: o Studio mostra o endereço e o token para colar no assistente. Uma aba do navegador não consegue abrir uma conexão para um assistente.

## O que um assistente pode pedir

| Ferramenta | Permissão | O que faz |
|---|---|---|
| `part_describe`, `features_list` | Ler | Os recursos em ordem, com o que foi construído e o que falhou, o material, o volume e o tamanho do sólido |
| `params_list` | Ler | Os parâmetros e cada número que uma equação pode dirigir, com os seus valores |
| `mass_properties` | Ler | Volume, área, centro de massa, a inércia em torno dele; a massa quando a peça tem um material |
| `param_set` | Editar | Define um parâmetro ou um número de recurso e reconstrói. Uma etapa que você pode desfazer |
| `feature_get`, `feature_kinds`, `sketches_list`, `sketch_get`, `configs_list`, `bodies_list`, `faces_list`, `edges_list`, `part_rebuild` | Ler | Um recurso completo, os tipos de recurso, os esboços e a geometria, cotas e relações de um esboço, as configurações, os corpos separados com volume e caixa delimitadora, as faces e arestas que você pode escolher (com uma alça para cada uma), e uma reconstrução que informa o estado de cada recurso. `features_list` também pode devolver as entradas de cada recurso |
| `sketch_add`, `sketch_edit`, `feature_add`, `feature_edit` | Editar | Acrescenta um esboço (linhas, retângulos, círculos, arcos, cotas e relações), acrescenta um recurso de qualquer tipo que o histórico comporta com as entradas que o seu painel recebe, altera um esboço ou as entradas de um recurso. Uma alteração que deixa um recurso falhando é desfeita e o motivo é devolvido, a menos que `allow_failure` seja verdadeiro. Um passo de desfazer cada |
| `feature_rename`, `feature_suppress`, `feature_move`, `feature_delete`, `history_rollback` | Editar | Renomeia, desliga ou liga, reordena (recusado com o motivo quando algo viria antes do que ele precisa), exclui (recusado enquanto outros recursos precisam dele, a menos que `cascade` seja verdadeiro) e move a barra de reversão. Um passo de desfazer cada |
| `param_add`, `param_rename`, `param_delete`, `param_link`, `config_save`, `config_switch`, `config_delete` | Editar | Acrescenta, renomeia e exclui parâmetros (um parâmetro em uso não é excluído), dirige um número com uma equação, e acrescenta, troca e exclui configurações. Um passo de desfazer cada |
| `script_run` | Editar | Roda um script CraftScript, Lua ou Python do mesmo modo que o ambiente {{ui:Script}} faz: isolado, sem arquivos e sem rede. A peça não muda |
| `part_export` | Exportar | STL, 3MF, STEP ou OpenUSD (.usdz, .usda, .usdc), como {{ui:Arquivo}} › {{ui:Exportar}} os grava |
| `link_push` | Editar | Atualiza um modelo vinculado a partir de outro programa (veja [Manter um modelo .3dm atualizado](topic:live-3dm-link)) |
| `link_status` | Ler | Diz se um modelo vinculado ainda está aqui e quando foi atualizado pela última vez |
| `part_save` | Salvar | O {{ui:Salvar}} próprio do PartCraft |
| `illustrate_export` | Exportar | Um manual do ambiente {{ui:Illustrate}} como PDF ou desenho de linhas SVG das suas vistas, como o arquivo 3D interativo, ou as suas instruções como PDF ou uma página da web, como os menus {{ui:Exportar}} e {{ui:Instruções}} do ambiente os gravam ([Manuais](topic:illustrate)) |

Faces e arestas são nomeadas do modo como o histórico as guarda. `faces_list` e `edges_list` dão a cada uma delas uma alça como `F3` ou `E7` e uma `ref` (o nome e um ponto). Uma alça é uma posição na construção atual e vale até a próxima alteração; a `ref` é o que um arredondamento, chanfro, casca ou esboço guarda, e é encontrada de novo depois de uma reconstrução pelo seu nome e pelo ponto mais próximo. Ela sobrevive a uma alteração de tamanho ou de parâmetro. Não sobrevive à exclusão do recurso ou da linha de esboço de onde vem o nome, nem a uma alteração que remove a face.

:::note
Esta versão usa o kernel de malha: os volumes vêm dos triângulos (um pouco abaixo de um sólido curvo verdadeiro), e o STEP é gravado facetado, com triângulos no lugar de superfícies exatas.
:::

## Você continua no controle

- **Cada alteração é um passo de desfazer**, rotulado para o assistente, por exemplo "Assistente: definiu l = 45". Pressione {{key:Mod+Z}} para desfazê-la.
- **Você sabe quando um está conectado.** Um botão na barra do aplicativo mostra o nome do assistente enquanto ele está conectado. Clique nele para ver o que ele pode fazer, ou para **Desconectar** o assistente.
- **Atividade.** {{ui:Configurações}} › {{ui:PartCraft}} › {{ui:Assistentes}} › {{ui:Atividade}} lista cada chamada; {{ui:Salvar o registro}} guarda uma cópia.
- **Pastas.** Ele só lê e grava arquivos nas pastas que você adicionou; {{ui:Remover}} tira uma pasta de volta imediatamente.

## Sem abrir o PartCraft

O servidor de arquivos do CadCraft para assistentes (`npx @getcadcraft/mcp`) e a linha de comando `cadcraft` abrem peças `.partcraft.json` com o código do próprio PartCraft e o kernel de malha, sem janela: as mesmas ferramentas de leitura, definir parâmetros, scripts CraftScript, exportações (OpenUSD também) e salvar. `cadcraft convert bracket.partcraft.json bracket.stl` constrói uma peça e a grava a partir da linha de comando. Manuais (`.partcraft-manual.json`) também são exportados ali: `illustrate_export`, ou `cadcraft convert linkage.partcraft-manual.json linkage.pdf` (acrescente `--instructions` para as instruções).

## Em um servidor sem tela

O Studio pode rodar em um computador Linux sem tela: `cadcraft-studio --headless --root ~/parts --allow read,edit,save,export`. Não é preciso abrir as configurações nem escolher pasta: os aplicativos se ligam sozinhos. O seu assistente abre o PartCraft com `studio_apps_open`, cria uma peça a partir de um gerador (`design_make`: um suporte a partir de uma carga e um braço, ou um eixo), a lê (`part_describe`, `mass_properties`) e grava STEP, STL ou 3MF na pasta `--root` com `part_export`. Ele só alcança essa pasta, e só o que `--allow` nomeia. Os passos completos, a linha de comando e como um assistente se conecta estão na ajuda do Studio: **Rodar o Studio em um servidor sem tela** (na janela inicial do Studio, pressione {{key:F1}}).

## Se algo não funcionar

- **"precisa da permissão de editar":** marque **Editar** em {{ui:Assistentes}} e peça de novo.
- **"dirigido pela equação":** esse número segue um parâmetro; peça ao assistente para definir o parâmetro em vez disso.
- **A alteração dele estava errada:** pressione {{key:Mod+Z}}.

## Comece pelo que ele pode fazer, e tarefas longas

Antes de começar, um assistente conectado pelo Studio pode pedir uma visão geral: quais aplicativos estão abertos e aceitam assistentes, o que você permitiu em cada um, o que as ferramentas de cada aplicativo podem ler, alterar, salvar ou exportar (uma linha para cada), quais deles só verificam, as unidades com que o aplicativo trabalha, os fluxos prontos que acompanham e quais ferramentas funcionam juntas (por exemplo: tente uma alteração com uma prévia primeiro, depois rode uma verificação). Ela é feita a partir do que os aplicativos e os seus complementos permitidos oferecem agora, então nunca fica desatualizada.

O assistente também fica sabendo quando essa lista muda. Quando você abre um aplicativo, liga ou desliga assistentes, muda o que é permitido, ou permite ou retira as ferramentas de um complemento, um assistente conectado com o comando de conexão do Studio é avisado em alguns segundos e pede a nova lista sozinho. Um que se conecta por endereço e token vê a mudança na próxima vez que pedir.

Tarefas longas dizem quão adiantadas estão e podem ser interrompidas. Quando um assistente desiste de esperar por uma chamada longa, o Studio também para de esperar e manda o aplicativo parar. Uma alteração que já está sendo feita é concluída, nunca fica pela metade, então continua sendo uma etapa que você pode desfazer. As notas de progresso chegam aos assistentes que rodam o servidor de linha de comando; pelo Studio ainda não chegam.

## Veja também

- [Receitas para assistentes de IA](common:assistants-recipes): exemplos resolvidos, cada um com as ferramentas que chama.
